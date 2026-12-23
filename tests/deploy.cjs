'use strict';
// Run after npm run package:ec2. Exercise the real ZIP, checksums, smoke test, backup and
// directory switches in a sandbox. All service and proxy operations are simulated.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const assert = require('node:assert/strict');
const base = path.join(__dirname,'..');
const bash = process.platform==='win32' ? path.join(process.env.ProgramFiles,'Git','bin','bash.exe') : 'bash';
const dir = fs.mkdtempSync(path.join(os.tmpdir(),'ow2-release-test-'));
const at = file => path.join(dir,file);
const read = file => fs.readFileSync(at(file),'utf8');
const name = 'OurWorld2-EC2.zip';
const release = fs.readFileSync(process.argv[2] || path.join(base,'dist',name));
const shims = `
sandbox=$PWD
export TMPDIR=$sandbox/tmp HOME=$sandbox
flock() { [[ $MODE != busy ]]; }
npm() {
  [[ $1 == ci && $MODE != bad_npm ]] || return 1
  cp -R "$sandbox/deps" node_modules
}
sudo() {
  case "$1" in
    systemctl)
      [[ "$3" == ourworld2.service || "$4" == ourworld2.service ]] || return 2
      case "$2" in
        is-active) return 0 ;;
        show) echo "$current" ;;
        stop|start|restart) echo "$2" >> "$sandbox/events" ;;
        *) return 2 ;;
      esac ;;
    chown|chmod) return 0 ;;
    install) mkdir -p "$root/backups" ;;
    test|mktemp|mkdir|mv|cp)
      if [[ $1 == cp && $2 == -a && $MODE == bad_backup ]]; then return 1; fi
      "$@" ;;
    *) return 2 ;;
  esac
}
curl() {
  case "$*" in
    *api/auth/session*) echo '{"google":true,"account":null}' ;;
    *served.html*)
      if [[ $MODE == stale ]]; then echo old > served.html
      else cp "$current/index.html" served.html; fi ;;
    *) return 2 ;;
  esac
}
`;
function run(action, mode='ok', expected=true) {
  fs.writeFileSync(at('events'),'');
  const result = spawnSync(bash,['--noprofile','--norc','ow2',action],{
    cwd:dir, env:{...process.env, MODE:mode}, encoding:'utf8', timeout:60000
  });
  if (result.error) throw result.error;
  assert.equal(result.status===0,expected,[action,mode,result.stdout,result.stderr].join('\n'));
  assert.equal(read('data/users.json'),'original users');
  assert.equal(read('site.env'),'original settings');
  return read('events').trim().split('\n').filter(Boolean);
}
try {
  const script = fs.readFileSync(path.join(base,'deploy/ow2'),'utf8').replace(/\r\n/g,'\n')
    .replace('root=/srv/ourworld2',shims+'\nroot=$sandbox/app')
    .replace('envfile=/etc/ourworld2/ourworld2.env','envfile=$sandbox/site.env')
    .replace('data=/var/lib/ourworld2','data=$sandbox/data')
    .replace('((EUID != 0))','true');
  assert.ok(script.includes('sudo()') && !script.includes('/srv/ourworld2'));
  fs.writeFileSync(at('ow2'),script);
  for (const folder of ['tmp','app/current','data']) fs.mkdirSync(at(folder),{recursive:true});
  fs.cpSync(path.join(base,'node_modules/jose'),at('deps/jose'),{recursive:true});
  fs.writeFileSync(at('app/current/server.cjs'),'old program');
  fs.writeFileSync(at('site.env'),'original settings');
  fs.writeFileSync(at('data/users.json'),'original users');
  fs.writeFileSync(at(name),release);
  fs.writeFileSync(at(name+'.sha256'),'obsolete sidecar');
  assert.deepEqual(run('prepare'),[]);
  assert.deepEqual(run('check'),[]);
  assert.deepEqual(run('update','busy',false),[]);
  assert.deepEqual(run('update','bad_npm',false),[]);
  assert.deepEqual(run('update','bad_backup',false),['stop','start']);
  assert.equal(read('app/current/server.cjs'),'old program');
  assert.deepEqual(run('update','stale',false),['stop','start','stop','start']);
  assert.equal(read('app/current/server.cjs'),'old program');
  assert.deepEqual(run('update'),['stop','start']);
  assert.ok(read('app/current/server.cjs').includes('createServer'));
  const saved = fs.readdirSync(at('app/backups')).map(n=>'app/backups/'+n+'/')
    .find(prefix=>fs.existsSync(at(prefix+'previous/server.cjs')));
  assert.equal(read(saved+'previous/server.cjs'),'old program');
  assert.equal(read(saved+'data/users.json'),'original users');
  assert.equal(read(saved+'site.env'),'original settings');
  fs.writeFileSync(at(name),release.subarray(0,100));
  assert.deepEqual(run('update','truncated',false),[]);
  assert.deepEqual(run('restart'),['restart']);
  console.log('OW2 checks passed: prepare, preflight, lock, dependency failure, backup failure, rollback, update, broken ZIP, restart.');
} finally {
  fs.rmSync(dir,{recursive:true,force:true});
}
