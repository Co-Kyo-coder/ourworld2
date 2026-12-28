'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const script = new vm.Script(fs.readFileSync(path.join(__dirname,'../src/peer-link.js'),'utf8'));
const flush = () => new Promise(resolve => setImmediate(resolve));

// Set up two independent browser contexts. Simulate trickle ICE arriving
// before the SDP and let tests choose exactly when each endpoint opens.
function endpoint(role, options = {}) {
  const timers = new Set();
  const schedule = (fn,ms) => { const id = {fn,ms}; timers.add(id); return id; };
  const cancel = id => timers.delete(id);
  const side = {timers, sent:[], calls:[], errors:[], data:[], signals:[], opens:0};
  side.fire = ms => {
    const timer = [...timers].find(t => t.ms === ms);
    assert(timer, 'missing timer '+ms);
    timer.fn();
  };
  const dc = side.dc = {
    label:'ourworld2-v1', ordered:true, readyState:'connecting', bufferedAmount:0,
    send(data) {
      assert.equal(this.readyState, 'open');
      side.sent.push(typeof data === 'string' ? data : data.slice().buffer);
    },
    close() { this.readyState = 'closed'; this.onclose?.(); }
  };
  class PC {
    constructor(config) {
      side.pc = this;
      this.config = config;
      this.sctp = {maxMessageSize:options.maxMessageSize || 65536};
    }
    createDataChannel(label,config) {
      assert.equal(label, dc.label);
      assert.equal(config.ordered, true);
      return dc;
    }
    async createOffer() { return options.offer || {type:'offer',sdp:'offer-sdp'}; }
    async createAnswer() { return {type:'answer',sdp:'answer-sdp'}; }
    async setLocalDescription(desc) {
      side.calls.push('local '+desc.type);
      this.onicecandidate({candidate:{candidate:'direct',toJSON:() => ({candidate:'direct',sdpMid:'0'})}});
      this.onicecandidate({candidate:null});
    }
    async setRemoteDescription(desc) { side.calls.push('remote '+desc.type); }
    async addIceCandidate(c) { side.calls.push('add '+c.candidate); }
    close() { this.connectionState = 'closed'; this.onconnectionstatechange?.(); }
  }
  const window = {RTCPeerConnection:options.unsupported ? undefined : PC};
  script.runInNewContext(vm.createContext({window, TextEncoder, TextDecoder, ArrayBuffer, Uint8Array,
    setTimeout:schedule, clearTimeout:cancel, setInterval:schedule, clearInterval:cancel}));
  side.link = window.PeerLink({
    role, iceServers:[{urls:['stun:example.org','turn:example.net']},{urls:'turns:example.org'}],
    signal(s) { side.signals.push(s); return !options.reject; },
    onData:text => side.data.push(text),
    onOpen() { side.opens++; if (options.first) assert(side.link.send(options.first)); },
    onFail:reason => side.errors.push(reason)
  });
  return side;
}
function deliver(a,b) {
  while (a.sent.length) b.dc.onmessage({data:a.sent.shift()});
}
async function pair(options = {}) {
  const host = endpoint('host', options), guest = endpoint('guest', options);
  assert.equal(host.pc, undefined);
  assert.equal(host.link.send('{}'), false);
  await flush();
  for (const s of host.signals) guest.link.receive(s);
  await flush();
  for (const s of guest.signals) host.link.receive(s);
  await flush();
  // The guest sees the datachannel event before the host sees 'open'.
  guest.dc.readyState = 'open';
  guest.pc.ondatachannel({channel:guest.dc});
  guest.dc.onopen();
  deliver(guest,host);
  assert.equal(guest.opens + host.opens,0);
  host.dc.readyState = 'open';
  host.dc.onopen();
  deliver(host,guest);
  deliver(guest,host);
  assert.equal(guest.opens,1);
  assert.equal(host.opens,1);
  return {host,guest};
}

test('direct handshake queues candidates before descriptions and orders initial game data after both hellos', async () => {
  const first = '{"type":"ready"}', {host,guest} = await pair({first});
  assert.deepEqual(host.calls,['local offer','remote answer','add direct']);
  assert.deepEqual(guest.calls,['remote offer','add direct','local answer']);
  for (const s of [host,guest]) {
    assert.deepEqual([...s.pc.config.iceServers[0].urls],['stun:example.org']);
    assert.deepEqual(s.data,[first]);
    assert.deepEqual(s.errors,[]);
    assert.equal(s.dc.binaryType,'arraybuffer');
    assert.equal(s.link.backlogged,false);
    s.link.close();
    assert.equal(s.timers.size,0);
    assert.equal(s.errors.length,0);
  }
});

test('ordered fragments split a multibyte character and deliver exactly 128 KiB without partial packets', async () => {
  for (const maxMessageSize of [65536, 4096]) {
    const {host,guest} = await pair({maxMessageSize});
    const large = JSON.stringify('a'+'潮'.repeat(43689)+'bb');
    assert.equal(Buffer.byteLength(large),128*1024);
    assert(host.link.send(large));
    assert(host.sent.length>1);
    assert(host.sent.every(b=>b.byteLength<=Math.min(16384,maxMessageSize)));
    const last = host.sent.pop();
    deliver(host,guest);
    assert.equal(guest.data.length,0);
    host.sent.push(last);
    assert.equal(host.link.send(large+'a'),false);
    assert(host.link.send('{"type":"end"}'));
    deliver(host,guest);
    assert.deepEqual(guest.data,[large,'{"type":"end"}']);
    assert.equal(guest.errors.length,0);
  }
});

test('backpressure pauses snapshot traffic before the hard limit and failure closes exactly once', async () => {
  const {host,guest} = await pair();
  host.dc.bufferedAmount = 65536;
  assert(host.link.backlogged);
  assert(host.link.send('{"type":"pack"}'));
  deliver(host,guest);
  assert.equal(guest.data.length,1);
  host.dc.bufferedAmount = 0;
  assert(!host.link.backlogged);
  host.dc.bufferedAmount = 524289;
  assert(!host.link.send('{}'));
  host.dc.onerror();
  host.dc.onopen();
  assert.equal(host.dc.readyState,'closed');
  assert.equal(host.opens,1);
  assert.equal(host.errors.length,1);
  assert.equal(host.timers.size,0);
});

test('unsupported, timed out or rejected handshakes report failure without trying another transport', async () => {
  const old = endpoint('guest',{unsupported:true}), refused = endpoint('host',{reject:true});
  const stalled = endpoint('guest'), blocked = endpoint('guest');
  assert.equal(old.errors.length,0);
  blocked.link.receive({type:'candidate',candidate:{candidate:'candidate:0 1 udp 1 1.1.1.1 20 typ relay'}});
  blocked.link.receive({type:'offer',sdp:'a=candidate:1 1 udp 1 1.1.1.1 20 typ relay'});
  await flush();
  stalled.fire(15000);
  for (const s of [old,refused,stalled,blocked]) {
    assert.equal(s.errors.length,1);
    assert.equal(s.opens,0);
    assert.equal(s.timers.size,0);
  }
  assert.deepEqual(blocked.calls,[]);
});

test('closing while creating an offer suppresses stale descriptions, failure notifications and timers', async () => {
  const offer = Promise.withResolvers();
  const host = endpoint('host',{offer:offer.promise});
  await flush();
  host.link.receive({type:'answer',sdp:'late reply'});
  host.link.close();
  offer.resolve({type:'offer',sdp:'late offer'});
  await flush();
  assert.deepEqual(host.calls,[]);
  assert.deepEqual(host.signals,[]);
  assert.deepEqual(host.errors,[]);
  assert.equal(host.timers.size,0);
});

test('a short ICE gap recovers, a silent peer or a malformed fragment closes the link', async () => {
  const {host,guest} = await pair();
  host.pc.connectionState = 'disconnected'; host.pc.onconnectionstatechange();
  host.pc.connectionState = 'connected'; host.pc.onconnectionstatechange();
  assert(![...host.timers].some(t=>t.ms===4000));
  host.fire(2500);host.fire(2500);host.fire(2500);
  deliver(host,guest);deliver(guest,host);
  assert.deepEqual(host.errors,[]);
  assert.deepEqual(guest.data,[]);
  const fragment = new Uint8Array(16384); fragment[0]=1;
  for(let i=0;i<9;i++)guest.dc.onmessage({data:fragment.buffer});
  assert.equal(guest.errors.length,1);
  assert.equal(guest.link.send('{}'),false);
  for(let i=0;i<4;i++)host.fire(2500);
  assert.equal(host.errors.length,1);
  assert.equal(host.timers.size,0);
});
