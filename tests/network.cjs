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
  server = createServer({dataDir, pulseMs:300});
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
  let requests = 0;
  const window = {addEventListener:(name, fn) => { events[name] = fn; }};
  vm.runInNewContext(script, {
    window, location:{protocol}, console, TextEncoder, TextDecoder, AbortController,
    localStorage:{getItem:k => storage.get(k), setItem:(k, v) => storage.set(k, v)},
    setTimeout, clearTimeout,
    fetch:(route, opts) => {
      requests++;
      return fetch(base + route, {...opts, headers:{...opts.headers, Origin:base}});
    }
  });
  const net = window.Net;
  assert.equal(net.state.online, false);
  net.start(s => states.push(s), m => messages.push(m), m => notices.push(m));
  const page = {net, notices, messages, states, storage, get state(){ return net.state; },
    get requests(){ return requests; }, close(){ events.pagehide?.(); }};
  tabs.push(page);
  return page;
}
async function run() {
  const offline = tab(new Map(), 'file:');
  offline.net.act('add', '1234567');
  assert.equal(offline.requests, 0);
  await launch();
  if (fs.existsSync(path.join(__dirname, '../index.html'))) {
    const home = await fetch(base + '/');
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-type'), /html/);
    await home.arrayBuffer();
  }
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
    a.net.act('allow', second);
    await until(() => a.state.room?.role === 'host' && guest.state.room?.role === 'guest', '房主同意');
    assert.equal(a.state.room.peer.id, second);
    assert.equal(guest.state.room.peer.id, first);
  }
  await pair(b);
  for (let i = 0; i < 24; i++) {
    a.net.send({seq:i, text:'潮汐'.repeat(600)});
    b.net.send({seq:i, text:'按键'.repeat(220)});
  }
  await until(() => a.messages.length === 24 && b.messages.length === 24, '双向连续发送');
  for (let i = 0; i < 24; i++) {
    assert.equal(a.messages[i].seq, i);
    assert.equal(b.messages[i].seq, i);
    assert.equal(b.messages[i].text, '潮汐'.repeat(600));
  }
  const full = 'a'.repeat(128 * 1024 - 2);
  a.net.send(full);
  await until(() => b.messages[24] === full, '128 KiB 消息');
  a.net.send(full + 'a');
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
  b2.close();
  await until(() => !a.state.room && !a.state.friends[0].online, '断线解散');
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
