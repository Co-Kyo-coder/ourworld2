'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

function load(name, globals) {
  const file = path.join(__dirname, '..', 'src', name + '.js'), window = {};
  vm.runInNewContext(fs.readFileSync(file,'utf8'), {
    window, TextEncoder, AbortSignal, setTimeout, clearTimeout, ...globals
  }, {filename:file});
  return window;
}

async function profile(statuses = []) {
  const saves = [], uploads = [], work = {stringify:0, parse:0};
  const {Cloud} = load('cloud', {
    JSON:{
      stringify(value) { work.stringify++; return JSON.stringify(value); },
      parse(value) { work.parse++; return JSON.parse(value); }
    },
    async fetch(route, {body,keepalive}) {
      if (!body) return {ok:true,json:() => ({revision:0,island:null})};
      const data = JSON.parse(Buffer.from(body).toString());
      if (route.endsWith('/character')) {
        uploads.push(data);
        return {ok:true,json:() => ({id:'model-' + uploads.length})};
      }
      saves.push({...data,keepalive});
      const status = statuses.shift() || 200;
      return {status,ok:status === 200,json:() => ({revision:data.revision+1})};
    }
  });
  return {store:await Cloud.open({id:'island'}), saves, uploads, work};
}

test('ordinary cloud saves serialize once and queued writes keep only the last frozen island', async () => {
  const {store,saves,work} = await profile();
  const data = {appearances:{},bag:{stone:1},name:'潮生岛'};
  store.save(data);
  assert(await store.flush());
  assert.deepEqual(work,{stringify:1,parse:0});
  for (let n = 2; n <= 4; n++) {
    data.bag.stone = n;
    store.save(data,n === 4);
  }
  data.bag.stone = 5;
  assert(await store.flush());
  assert.deepEqual(saves.map(({revision,island,keepalive}) => [revision,island.bag.stone,keepalive]),
    [[0,1,false],[1,2,false],[2,4,true]]);
  assert.equal(saves[2].island.name,data.name);
});

test('lost acknowledgements retry the same JSON and missing assets refresh IDs without reading live state', async () => {
  const {store,saves,uploads} = await profile([503,422,200]);
  const model = {name:'小满'}, data = {appearances:{one:model},coins:7};
  store.save(data);
  data.appearances.one = {name:'new'};
  data.coins++;
  assert.equal(await store.flush(),false);
  assert.equal(await store.flush(),false);
  assert(await store.flush());
  assert.deepEqual(saves[0],saves[1]);
  assert.deepEqual(uploads,[model,model]);
  assert.deepEqual(saves[2].island,{appearances:{one:'model-2'},coins:7});
});

test('small packets skip byte counting and multibyte packets still respect the exact wire limit', async t => {
  let encodes = 0, close;
  const events = {}, reader = new ReadableStream({start(controller) {
    close = () => controller.close();
    for (const event of [{type:'ready',session:'s'},{type:'state',room:'r',state:{online:true,friends:[],room:{role:'guest',mode:'relay'}}}])
      controller.enqueue(new TextEncoder().encode('data: ' + JSON.stringify(event) + '\n\n'));
  }});
  const window = load('network', {
    TextEncoder:class extends TextEncoder { encode(data) { encodes++; return super.encode(data); } },
    TextDecoder, AbortController, location:{protocol:'http:'},
    async fetch(route) {
      if (route === '/net/connect') return new Response(reader,{headers:{'content-type':'text/event-stream'}});
      return {ok:true,headers:new Headers(),json:() => ({})};
    }
  });
  window.addEventListener = (name,fn) => { events[name] = fn; };
  const {Net} = window;
  t.after(() => { events.pagehide(); close(); });
  await new Promise(resolve => Net.start(s => { if (s.online) resolve(); }));
  assert(Net.send({type:'input',x:1,z:0}));
  assert.equal(encodes,0);
  const full = '潮'.repeat((128 * 1024 - 2) / 3); // JSON also includes two quotes.
  assert(Net.send(full));
  assert.equal(Net.send(full + 'x'),false);
  assert.equal(Net.send('🌊'.repeat(32768)),false);
});
