'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const {setImmediate:flush}=require('node:timers/promises');
require('./game-fixture.cjs').install();
global.Icons={url:k=>k};
global.Mini={draw(){}};
global.addEventListener=()=>{};
for(const name of ['buildings','pack-ui','roster','ui'])require('../src/'+name+'.js');
const network=new vm.Script(readFileSync(require.resolve('../src/network.js'),'utf8'));

// Use the real HUD refresh path and probe code with a controlled clock and
// packet delivery. No timers, remote peers or connection to an external site.
async function visit(t,mode){
  let time=0,link,stream;
  const direct=[],relay=[],peer={id:'1234567',name:'小满'};
  const window={performance:{now:()=>time},addEventListener(){},PeerLink(options){
    link=options;
    return {send(text){direct.push(JSON.parse(text));return true},close(){}}
  }};
  const body=new ReadableStream({start(c){stream=c}});
  network.runInNewContext({window,location:new URL('https://island.test'),console,
    TextEncoder,TextDecoder,AbortController,setTimeout(){},clearTimeout(){},
    fetch:async (route,opts)=>{
      if(route==='/api/auth/session')return Response.json({});
      if(route==='/net/connect')return new Response(body,{headers:{'Content-Type':'text/event-stream'}});
      if(route==='/net/send')relay.push(JSON.parse(opts.body));
      return new Response()
    }});
  const net=global.Net=window.Net;
  const preferences=new Map();
  vm.runInNewContext(readFileSync(require.resolve('../src/coop-trace.js'),'utf8'),{window,performance:window.performance,
    localStorage:{getItem:key=>preferences.get(key),setItem:(key,value)=>preferences.set(key,value)}});
  const trace=window.CoopTrace();
  net.start(null,null,null,trace);await flush();
  t.after(()=>{stream.close();delete global.Net});
  async function event(data){
    stream.enqueue(new TextEncoder().encode('data: '+JSON.stringify(data)+'\n\n'));
    await flush()
  }
  await event({type:'ready',session:'test',iceServers:[]});
  const state=room=>event({type:'state',room:room?'room':'',state:{
    online:true,requests:[],visits:[],friends:[peer],room:room&&{role:'host',mode,peer,...room}
  }});
  const reply=async id=>{
    const data={type:'echo',id};
    if(mode==='p2p')link.onData(JSON.stringify(data));
    else await event({type:'message',room:'room',data})
  };
  const panel={addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[],classList:{toggle(){},remove(){}}};
  const els={panel,veil:{},inSkin:{},inResident:{},inSave:{},toasts:{replaceChildren(){}},
    hotbar:{querySelector:()=>({querySelectorAll:()=>[]})},linkLatency:{},hudLatency:{hidden:true}};
  for(const id of ['boss','hp','en','mana','clock','mini','portrait','sail','tools','prompt','target'])
    els[id]={hidden:true,style:{},nextElementSibling:{},classList:{toggle(){}},setAttribute(){},removeAttribute(){},
      querySelector:()=>({getContext:()=>({clearRect(){}})})};
  let click;
  global.document={getElementById:id=>els[id],querySelectorAll:()=>[],addEventListener(type,fn){if(type==='click')click=fn}};
  t.mock.method(Skins,'draw',()=>{});
  const g=Game.create(),ui=Interface(g);
  const draw=ms=>{time=ms;ui.update(.1);return els.hudLatency.hidden?null:els.hudLatency.textContent};
  assert.equal(draw(0),null);
  await state({generation:0});
  g.peer=g.visitor();
  const open=()=>{if(mode==='p2p')link.onOpen()};
  if(mode==='p2p')assert.equal(draw(0),null);
  open();
  g.trace=trace;trace.start('host',mode,24);
  return {state,open,ui,draw,els,trace,press:go=>click({target:{closest:()=>({dataset:{go}})}}),
    async echo(id,ms){time=ms;await reply(id)},
    sent:mode==='p2p'?direct:relay,unused:mode==='p2p'?relay:direct}
}

test('the settings switch pauses the local recorder without disabling the latency HUD or export',async t=>{
  const {draw,ui,els,echo,sent,unused,trace,press}=await visit(t,'p2p');
  draw(0);assert(trace.mark());
  ui.open('settings');
  assert.match(els.panel.innerHTML,/data-go="coopTrace"[^>]+aria-pressed="true">开启/);
  press('coopTrace');
  assert.match(els.panel.innerHTML,/data-go="coopTrace"[^>]+aria-pressed="false">关闭/);
  assert(!trace.enabled&&!trace.recording&&!trace.mark());
  const before=JSON.stringify(trace.report());
  await echo(sent[0].id,65);
  assert.equal(draw(100),'65 ms');
  ui.open('net');
  assert.match(els.panel.innerHTML,/记录已关闭/);
  assert.doesNotMatch(els.panel.innerHTML,/data-go="markTrace"/);
  let file;
  t.mock.method(global,'setTimeout',()=>{});
  document.createElement=tag=>{assert.equal(tag,'a');return {click(){file=this}}};
  press('exportTrace');
  assert.equal(await (await fetch(file.href)).text(),before);
  URL.revokeObjectURL(file.href);
  ui.open('settings');press('coopTrace');ui.open('net');
  assert(trace.active&&trace.enabled&&trace.mark());
  assert.match(els.panel.innerHTML,/data-go="markTrace"/);
  assert.equal(sent.length,1);assert.equal(unused.length,0)
});

for(const mode of ['p2p','relay'])test(mode+' records the existing probe and exports locally even after the room closes',async t=>{
  const {draw,state,ui,els,echo,sent,unused,trace,press}=await visit(t,mode);
  draw(0);
  await echo(sent[0].id,72);
  draw(100);ui.open('net');
  assert.match(els.panel.innerHTML,/导出卡顿记录/);
  t.mock.method(global,'setTimeout',()=>{});
  document.createElement=()=>({setAttribute(){},remove(){}});
  Object.assign(els.toasts,{append(){},children:[]});
  press('markTrace');
  trace.stop();await state(null);
  ui.open('');ui.open('net');
  assert.match(els.panel.innerHTML,/上次联机/);
  let file;
  document.createElement=tag=>{assert.equal(tag,'a');return {click(){file=this}}};
  press('exportTrace');
  assert(file.download.startsWith('OurWorld2-'+mode+'-host-'));
  const report=await (await fetch(file.href)).json();URL.revokeObjectURL(file.href);
  assert.deepEqual(report.markers,[100]);
  assert.equal(report.timeline[0].rttMs,72);
  assert.equal(report.timeline[0].received,1);
  assert.equal(report.timeline[0].sent,1);
  assert.equal(sent.length,1);assert(!unused.length);
  assert.doesNotMatch(JSON.stringify(report),/1234567|小满|roomKey|auth|session/)
});

for(const mode of ['p2p','relay'])test(mode+' latency is visible during play and cleared across visits',async t=>{
  const {draw,state,open,ui,els,echo,sent,unused}=await visit(t,mode);
  assert.equal(draw(0),'-- ms');
  assert.equal(sent[0].type,'probe');
  await echo(sent[0].id,47);
  assert.equal(draw(100),'47 ms');
  ui.open('net');
  for(let i=200;i<3000;i+=100)draw(i);
  assert.equal(els.linkLatency.textContent,'往返 47 ms');
  assert.equal(sent.length,1);
  ui.open('');
  assert.equal(draw(3000),'47 ms');
  await flush();
  assert.equal(draw(6000),'-- ms','a missed reply expires the old value');
  assert.equal(sent.length,3);
  await state({generation:0,away:true});
  assert.equal(draw(6100),null);
  await state({generation:1});open();
  assert.equal(draw(6200),'-- ms');
  await echo(sent[0].id,6250);
  assert.equal(draw(6300),'-- ms','late echo from the old link');
  await echo(sent.at(-1).id,6416);
  assert.equal(draw(6500),'216 ms');
  assert.equal(draw(20000),'-- ms','background tab');
  await state(null);
  assert.equal(draw(20100),null);
  assert.equal(unused.length,0)
});
