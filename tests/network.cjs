'use strict';
// Uses the actual browser transport and HTTP server. All test accounts live in a temp directory.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const {once} = require('node:events');
const {setTimeout: wait} = require('node:timers/promises');
const {createServer} = require('../server.cjs');
const script = fs.readFileSync(path.join(__dirname,'../src/network.js'), 'utf8');
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tide-test-'));
const tabs = [];
let server, base, port = 0;
async function launch() {
  server = createServer({env:{}, dataDir, pulseMs:300, graceMs:1100});
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  port = server.address().port;
  base = 'http://127.0.0.1:' + port;
}
async function until(predicate, label) {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > 6500) throw Error('超时 ' + label);
    await wait(10);
  }
}
function tab(storage = new Map(), protocol = 'http:') {
  const notices = [], messages = [], events = {}, states = [];
  let requests = 0, gate;
  const window = {addEventListener:(name, fn) => { events[name] = fn; }};
  vm.runInNewContext(script, {
    window, location:{protocol}, console, TextEncoder, TextDecoder, AbortController,
    localStorage:{getItem:k => storage.get(k), setItem:(k, v) => storage.set(k, v)},
    setTimeout, clearTimeout,
    fetch:async (route, opts) => {
      requests++;
      if (gate && route === '/net/send') await gate(opts);
      return fetch(base + route, {...opts, headers:{...opts.headers, Origin:base}});
    }
  });
  const net = window.Net;
  assert.equal(net.state.online, false);
  net.start(s => states.push(s), m => messages.push(m), m => notices.push(m));
  const page = {net, notices, messages, states, storage, get state(){ return net.state; },
    set sendGate(fn){ gate = fn; },
    get requests(){ return requests; }, close(){ events.pagehide?.(); }, resume(){ events.pageshow(); }};
  tabs.push(page);
  return page;
}
async function run() {
  const offline = tab(new Map(), 'file:');
  offline.net.act('add', '1234567');
  assert.equal(offline.requests, 0);
  await launch();
  if (fs.existsSync(path.join(__dirname, '../index.html'))) {
    const html = fs.readFileSync(path.join(__dirname, '../index.html'));
    const home = await fetch(base + '/', {headers:{'Accept-Encoding':'gzip'}});
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-type'), /html/);
    assert.equal(home.headers.get('content-encoding'), 'gzip');
    assert.equal(home.headers.get('vary'), 'Accept-Encoding');
    assert.equal(home.headers.get('cache-control'), 'no-cache');
    assert(Number(home.headers.get('content-length')) < html.length / 2);
    assert.deepEqual(Buffer.from(await home.arrayBuffer()), html);
    const tag = home.headers.get('etag');
    assert(tag);
    const unchanged = await fetch(base + '/index.html', {headers:{'If-None-Match':tag}});
    assert.equal(unchanged.status, 304);
    assert.equal(await unchanged.text(), '');
    const head = await fetch(base + '/', {method:'HEAD', headers:{'Accept-Encoding':'gzip;q=0'}});
    assert.equal(head.headers.get('content-encoding'), null);
    assert.equal(Number(head.headers.get('content-length')), html.length);
    assert.equal(await head.text(), '');
    const plain = await fetch(base + '/', {headers:{'Accept-Encoding':'identity','If-None-Match':'"old"'}});
    assert.equal(plain.status, 200);
    assert.equal(plain.headers.get('content-encoding'), null);
    assert.deepEqual(Buffer.from(await plain.arrayBuffer()), html);
  }
  // Exercise both event types together, including previously pending requests.
  const applicant=tab(),recipient=tab(),another=tab(),alerts=[],sounds=[];
  const app={window:{},Net:recipient.net,Sound:{play:s=>sounds.push(s)}};
  for (const name of ['coop-sync','coop'])
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/'+name+'.js'),'utf8'),app);
  app.window.Coop({own:{},notice:text=>alerts.push(text),dirty(){}});
  await until(()=>[applicant,recipient,another].every(p=>p.state.online),'申请测试上线');
  applicant.net.act('add',recipient.state.id);
  await until(()=>recipient.state.requests.length===1,'第一条申请');
  assert.equal(alerts.length,1);assert.match(alerts[0],/好友/);
  another.net.act('add',recipient.state.id);
  await until(()=>recipient.state.requests.length===2,'第二条申请');
  recipient.net.act('accept',applicant.state.id);
  await until(()=>recipient.state.friends.length&&applicant.state.friends.length,'部分处理');
  assert.equal(alerts.length,2);
  applicant.net.act('visit',recipient.state.id);
  await until(()=>recipient.state.visits.length,'收到拜访');
  assert.equal(alerts.length,3);assert.match(alerts[2],/来访|房间/);
  assert.deepEqual(sounds,['friend','friend','friend']);
  recipient.net.act('deny',applicant.state.id);
  await until(()=>!recipient.state.visits.length,'拒绝拜访');
  assert.equal(alerts.length,3);
  recipient.close();
  await until(()=>!applicant.state.friends[0].online,'接收方暂时离线');
  recipient.resume();
  await until(()=>recipient.state.online&&recipient.state.requests.length===1,'重连保留待处理申请');
  assert.equal(alerts.length,3);
  recipient.net.act('decline',another.state.id);
  await until(()=>!recipient.state.requests.length,'清空好友申请');
  assert.equal(alerts.length,3);
  recipient.close();
  await until(()=>!applicant.state.friends[0].online,'离线后可接收新申请');
  const sent=()=>another.notices.filter(t=>t==='已发送好友申请').length;
  another.net.act('add',recipient.state.id);
  await until(()=>sent()===2,'离线期间再次申请');
  const returning=tab(recipient.storage);
  app.Net=returning.net;
  app.window.Coop({own:{},notice:text=>alerts.push(text),dirty(){}});
  await until(()=>returning.state.requests.length===1,'首次登录提示未处理申请');
  assert.equal(alerts.length,4);assert.match(alerts.at(-1),/好友/);
  assert.equal(sounds.length,4);
  for(const p of [applicant,returning,another])p.close();
  const a = tab(), b = tab();
  await until(() => a.state.online && b.state.online, '两名玩家首次登录');
  const first = a.state.id, second = b.state.id;
  assert.match(first, /^\d{7}$/);
  assert.notEqual(first, second);
  assert(!('session' in a.state || 'token' in a.state));
  a.net.act('rename', '雨渡');
  b.net.act('rename', '苏打');
  await until(() => a.state.name === '雨渡' && b.state.name === '苏打', '昵称');
  b.net.act('visit', first);
  await until(() => b.notices.includes('请先成为好友'), '非好友不能申请来访');
  a.net.act('add', second);
  await until(() => b.state.requests[0]?.id === first, '收到好友申请');
  assert.equal(b.state.friends.length, 0);
  b.net.act('decline', first);
  await until(() => !b.state.requests.length, '拒绝好友申请');
  b.net.act('add', first);
  await until(() => a.state.requests[0]?.id === second, '重新申请');
  a.net.act('accept', second);
  await until(() => a.state.friends[0]?.online && b.state.friends[0]?.online, '双向好友确认');
  assert.equal(a.state.friends[0].name, '苏打');
  b.net.act('visit', first);
  await until(() => a.state.visits.length, '收到来访申请');
  a.net.act('deny', second);
  await until(() => !a.state.visits.length && b.notices.some(t => t.includes('拒绝')), '拒绝来访');
  assert.equal(b.state.room, null);
  async function pair(guest) {
    guest.net.act('visit', first);
    await until(() => a.state.visits[0]?.id === second, '申请加入');
    a.net.act('allow', second, 'relay');
    await until(() => a.state.room?.role === 'host' && guest.state.room?.role === 'guest', '房主同意');
    assert.equal(a.state.room.peer.id, second);
    assert.equal(guest.state.room.peer.id, first);
  }
  await pair(b);
  // Hold request 1 in the browser while 2–4 actually reach the relay.
  // No partial inventory op or frame may pass the missing request.
  let release;
  const blocked = new Promise(resolve => { release = resolve; });
  const received = [];
  const record = req => {
    if (req.url === '/net/send') received.push(Number(req.headers['x-send-seq']));
  };
  server.on('request', record);
  a.sendGate = opts => opts.headers['X-Send-Seq'] === '1' ? blocked : undefined;
  try {
    for (let i = 0; i < 24; i++) a.net.send({seq:i, text:'潮汐'.repeat(600)});
    await until(() => received.length >= 3, '连续帧并行上传');
    assert.deepEqual(received.sort(), [2,3,4]);
    assert.equal(b.messages.length, 0);
    assert(a.net.backlogged);
  } finally {
    a.sendGate = null;
    server.off('request', record);
    release();
  }
  for (let i = 0; i < 24; i++) b.net.send({seq:i, text:'按键'.repeat(220)});
  assert(a.net.backlogged && b.net.backlogged);
  await until(() => a.messages.length === 24 && b.messages.length === 24 &&
    !a.net.backlogged && !b.net.backlogged, '双向连续发送');
  for (let i = 0; i < 24; i++) {
    assert.equal(a.messages[i].seq, i);
    assert.equal(b.messages[i].seq, i);
    assert.equal(b.messages[i].text, '潮汐'.repeat(600));
  }
  const full = 'a'.repeat(128 * 1024 - 2);
  a.net.send(full);
  await until(() => b.messages[24] === full, '128 KiB 消息');
  assert.equal(a.net.send(full + 'a'), false);
  assert(a.notices.at(-1).includes('大小限制'));
  b.net.act('leave');
  await until(() => !a.state.room && !b.state.room, '访客离开');
  await pair(b);
  a.net.act('leave');
  await until(() => !a.state.room && !b.state.room, '房主离开');
  await pair(b);
  const b2 = tab(b.storage);
  await until(() => !b.state.online && b2.state.online && !a.state.room, '重复登录解散房间');
  assert.equal(b2.state.id, second);
  assert(b.notices.some(t => t.includes('另一页面')));
  await pair(b2);
  const key=a.state.room.key;
  a.net.send({type:'start',map:'snowpost'});
  await until(()=>b2.state.room?.expedition==='snowpost','同步本局');
  for(const [lost,other] of [[b2,a],[a,b2]]){
    lost.close();
    await until(()=>other.state.room?.away,'保留断线席位');
    assert.equal(other.state.room.key,key);
    lost.resume();
    await until(()=>lost.state.online&&!other.state.room?.away,'重连原房间');
    assert.equal(lost.state.room.key,key);
    assert.equal(lost.state.room.expedition,'snowpost');
    const seq=other.messages.length;
    lost.net.send({type:'rejoined'});
    await until(()=>other.messages[seq]?.type==='rejoined','重连后传输')
  }
  b2.close();
  await until(()=>a.state.room?.away,'结算时访客离线');
  const before=b2.messages.length;
  a.net.send({type:'end',success:true});
  await until(()=>!a.state.room.expedition,'结算已记录');
  b2.resume();
  await until(()=>b2.messages[before]?.type==='end','补发撤离结果');
  assert.equal(b2.messages[before].success,true);
  a.net.send({type:'start',map:'snowpost'});
  await until(()=>b2.state.room?.expedition==='snowpost','再次出航');
  b2.close();
  await until(() => !a.state.room && !a.state.friends[0].online, '重连超时解散');
  await server.stop();
  await until(() => !a.state.online, '停服');
  await launch();
  const b3 = tab(b.storage);
  await until(() => a.state.friends[0]?.online && b3.state.friends[0]?.online, '重启、自动重连与好友持久化');
  assert.equal(a.state.id, first);
  assert.equal(b3.state.name, '苏打');
  assert.equal(b.state.online, false);
  await pair(b3);
  a.net.act('remove', second);
  await until(() => !a.state.friends.length && !b3.state.friends.length && !a.state.room && !b3.state.room, '解除好友并关闭房间');
  console.log('联机测试通过：好友、来访、双向有序消息、退出、断连、重复登录、服务重启。');
}
run().catch(err => { console.error(err); process.exitCode = 1; }).finally(async () => {
  for (const p of tabs) p.close();
  if (server?.listening) await server.stop();
  fs.rmSync(dataDir, {recursive:true, force:true});
});
