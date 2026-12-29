'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const {tab,link}=require('./coop-fixture.cjs');
const source=new vm.Script(readFileSync(require.resolve('../src/coop-trace.js'),'utf8'));
test('an old custom F9 assignment does not reset the keyboard layout',()=>{
  const {g}=tab(new Map([['tidehaven.keys.v1',JSON.stringify({KeyJ:'F9',KeyB:'KeyI',KeyI:'KeyB'})]]));
  assert.equal(g.bindings.code('F9'),'KeyJ');
  assert.equal(g.bindings.code('KeyJ'),'F9');
  assert.equal(g.bindings.code('KeyI'),'KeyB')
});
function setup(){
  const a=tab(),b=tab();
  let t=0,observer;
  a.ctx.performance={now:()=>t};
  a.ctx.PerformanceObserver=class {
    static supportedEntryTypes=['longtask'];
    constructor(callback){observer=callback}
    observe(){}
    disconnect(){observer=null}
  };
  source.runInContext(a.ctx);
  const net=a.ctx.Coop(a.g);
  a.tick=net;
  const d=a.g.trace;
  assert(!d.recording&&!d.available&&!d.mark());
  link(a,b);
  assert(d.recording&&d.active);
  return {a,b,d,time:n=>t=n,monitor:()=>observer,tasks:tasks=>observer({getEntries:()=>tasks})}
}

test('disabling instantly stops collection through focus and room changes; resuming keeps the same visit',()=>{
  const {a,d,time,monitor,tasks}=setup(),old=monitor();
  d.begin(a.g);d.packet(false,{type:'frame',time:0},90);
  time(20);assert(d.mark());assert(d.enabled&&d.setEnabled(false));
  assert(!d.enabled&&!d.recording&&!d.active&&d.available&&d.joined);
  assert.equal(monitor(),null);
  const stopped=JSON.stringify(d.report());
  time(3000);d.visibility(true);d.visibility(false);
  a.net.state({online:false});
  a.net.state({room:{role:'host',peer:{name:'partner'}},requests:[],visits:[]});
  d.begin(a.g);d.phase('sim');d.count('hidden');d.cost('save',10);d.maximum('rttMs',100);
  d.playing(a.g,{x:1});d.packet(false,{type:'frame',time:1},150);
  assert(!d.mark());assert.equal(monitor(),null);
  assert.equal(JSON.stringify(d.report()),stopped);
  assert(d.setEnabled(true)&&d.active&&d.recording);
  assert(monitor()&&monitor()!==old);
  old({getEntries:()=>[{startTime:3010,duration:82}]});
  tasks([{startTime:2010,duration:85}]);
  d.begin(a.g);d.packet(false,{type:'frame',time:2},150);assert(d.mark());
  const report=d.report();
  assert.equal(report.slowFrames,0);
  assert.deepEqual([...report.markers],[20,3000]);
  assert(!report.timeline.some(r=>r.longTaskMs||r.arrivalMs))
});

test('the recorder preference stays on this device and disabled visits cannot overwrite a report',()=>{
  const {a,b,d,monitor}=setup();
  d.mark();assert(d.setEnabled(false));
  const previous=JSON.stringify(d.report());
  for(const p of [a,b])p.net.state({room:null,requests:[],visits:[]});
  assert(!d.joined);
  link(a,b);
  assert(d.joined&&!d.active&&!d.recording&&!monitor());
  assert.equal(JSON.stringify(d.report()),previous);
  assert.doesNotMatch(JSON.stringify(a.g.homeSnapshot()),/coopTrace/);
  const c=tab(a.storage);
  c.ctx.performance={now:()=>20};
  source.runInContext(c.ctx);link(tab(),c);
  const off=c.g.trace;
  assert(!off.enabled&&!off.available&&!off.recording&&!off.mark());
  assert.equal(off.report(),undefined);
  assert(off.setEnabled(true)&&off.active&&off.mark());
  assert.equal(off.report().role,'guest');
  assert.equal(c.ctx.CoopTrace().enabled,true);
  assert(d.setEnabled(true)&&d.active);
  assert.equal(d.report().markers.length,0);
  d.stop();d.setEnabled(false);d.setEnabled(true);
  assert(!d.joined&&!d.recording&&!d.active&&!monitor())
});

test('blocked browser storage still allows stopping and restarting collection',()=>{
  const {a,d}=setup();
  a.ctx.localStorage.setItem=()=>{throw Error('blocked')};
  assert.equal(d.setEnabled(false),false);
  assert(!d.active&&!d.mark());
  assert.equal(d.setEnabled(true),false);
  assert(d.active&&d.mark())
});

test('the longest frame is attributed to its preceding work and hidden tabs are excluded',()=>{
  const {a,d,time,tasks}=setup();
  d.begin(a.g);time(2);d.phase('input');time(7);d.phase('sim');
  time(68);d.phase('draw');time(70);d.phase('ui');
  tasks([{startTime:0,duration:70,name:'not-logged'}]);
  time(82);d.begin(a.g);assert(d.mark());
  time(92);d.begin(a.g);
  d.visibility(true);time(20000);d.begin(a.g);assert(!d.mark());
  d.visibility(false);d.begin(a.g);
  const r=d.report();
  assert.equal(r.slowFrames,1);assert.equal(r.markers[0],82);
  assert.equal(r.timeline[0].frameMs,82);assert.equal(r.timeline[0].longTaskMs,70);
  assert.deepEqual({...r.timeline[0].previousMs},{input:2,sim:5,draw:61,ui:2});
  assert.equal(r.timeline.at(-1).frames,1);
  assert(!JSON.stringify(r).includes('not-logged'))
});

test('a 200 ms clock-only update is idle, a late burst registers excess delivery time',()=>{
  const {a,d,time}=setup();
  d.packet(false,{type:'frame',time:5,seq:1,full:true},4096);
  time(200);d.packet(false,{type:'frame',time:5.2,seq:2},56);
  assert(!d.report().timeline[0].excessMs);
  time(360);d.packet(false,{type:'frame',time:5.24,seq:3},128);
  d.packet(true,{type:'chat',text:'secret',id:9876543},50);
  d.maximum('rttMs',61);d.maximum('bufferedBytes',127);
  d.count('emptyBufferTicks');
  a.g.select('block');assert(a.g.beginWork({x:-1,z:1,y:0}));
  const r=d.report(),row=r.timeline[0];
  assert.equal(row.excessMs,120);assert.equal(row.arrivalMs,200);
  assert.equal(row.sentBytes,50);assert.equal(row.receivedBytes,4280);
  assert.equal(row.lastSeq,3);assert.equal(row.fullBytes,4096);
  assert.equal(row.bufferedBytes,127);assert.equal(row.rttMs,61);
  assert.equal(row.placeBlock,1);assert.equal(row.emptyBufferTicks,1);
  assert.doesNotMatch(JSON.stringify(r),/secret|9876543|partner|session|islandKey|appearances/);
  assert.doesNotMatch(JSON.stringify(a.g.homeSnapshot()),/emptyBufferTicks/)
});

test('recording rolls over, survives leaving and resets at the next visit',()=>{
  const {a,b,d,time}=setup();
  d.mark();d.begin(a.g);
  for(let i=1;i<=630;i++){time(i*1000);d.begin(a.g)}
  assert.equal(d.report().timeline.length,600);assert.equal(d.report().timeline[0].sec,31);
  assert.equal(d.report().markers.length,0);
  d.mark();
  for(const p of [a,b])p.net.state({room:null,requests:[],visits:[]});
  assert(!d.active&&!d.recording&&d.available);
  time(2000000);d.begin(a.g);assert.equal(d.report().markers[0],630000);
  link(a,b);
  assert.equal(d.report().timeline.length,1);
  assert.equal(d.report().markers.length,0);
  assert.equal(d.report().slowFrames,0)
});
