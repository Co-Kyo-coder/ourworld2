'use strict';
// Keep per-file globals isolated. Deployment exercises a built EC2 archive
// with Bash, so it has a separate entry point after packaging.
const {readdirSync}=require('node:fs');
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const helpers=new Set(['loot-actions.cjs','route-research.cjs','deploy.cjs']);
const suites=readdirSync(path.join(root,'tests'))
  .filter(name=>name.endsWith('.cjs')&&!name.endsWith('-fixture.cjs')&&!helpers.has(name))
  .sort().map(name=>'tests/'+name);
if(!suites.length)throw Error('No test suites found');
// Several map suites each hold a full terrain and lighting buffer.
const result=spawnSync(process.execPath,['--test','--test-concurrency=3',...suites],
  {cwd:root,stdio:'inherit'});
if(result.error)throw result.error;
process.exitCode=result.status??1;
