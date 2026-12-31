'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
require('./game-fixture.cjs').install();
require('../src/coop-sync.js');
require('../src/coop.js');
const snow={...require('../maps/01-snowpost.json'),enemies:[]};
const dt=1/60;
function run(g,n,input={}){
  for(let i=0;i<n;i++)g.tick(dt,{...input})
}
function terrain(row){
  const g=Game.create();
  g.start({...snow,w:row.length,h:9,objects:[],spawn:[6,4],exit:[1,1],
    grid:Array(9).fill('.'.repeat(row.length)),elevation:Array(9).fill(row)});
  return g
}
function platform(height){
  const g=Game.create();
  for(const z of [1,2])g.s.edits['1,'+z]=Array.from({length:height+6},(_,i)=>i-5);
  g.changed(true);
  return g
}
const grounded=p=>assert.deepEqual([p.lift,p.vy],[0,0]);
test('jumping over either upstairs rail lands on the flight without crossing the back wall',()=>{
  const g=Game.create();g.start(snow);
  const p=g.p,{top,half,front,railHeight}=World.flight;
  for(const h of g.w.houses.filter(h=>h.floors===2)){
    const edge=h.z-h.d+front;
    Object.assign(p,{x:h.x,z:edge+.6,y:top,lift:0,vy:0});
    run(g,20,{z:-1});
    assert(p.z>edge&&p.y===top);
    const start=p.z;
    for(let i=0;i<60;i++){
      g.tick(dt,{jump:i===0,z:-1});
      if(i<5)assert.equal(p.z,start);
      if(i===10)assert(p.z<edge&&p.y===top/2&&p.y+p.lift>top+railHeight);
      if(i<38){
        const t=(i+1)*dt;
        assert(Math.abs(p.y+p.lift-(top+9*t-15.75*t*t))<1e-7)
      }
    }
    grounded(p);assert.equal(p.y,top/2);assert(p.z>=h.z-h.d+.68);
    run(g,25,{z:1});assert(p.z<edge&&p.y===top/2);
    Object.assign(p,{x:h.x-half-.5,z:edge-.75,y:top});
    run(g,15,{x:1});assert(p.x<h.x-half&&p.y===top);
    g.tick(dt,{x:1,jump:true});run(g,19,{x:1});run(g,45);
    assert(p.x>h.x-half&&p.y>0&&p.y<top);grounded(p);
    assert(Math.abs(p.y-(p.x-h.x+half)*top/(2*half))<1e-7)
  }
});

test('a jump near the top can clear the rail back onto the loft, but a low jump cannot',()=>{
  const g=Game.create();g.start(snow);
  const h=g.w.houses.find(h=>h.floors===2),{top,half,front}=World.flight;
  const edge=h.z-h.d+front,p=g.p;
  for(const dx of [0,half-.3]){
    Object.assign(p,{x:h.x+dx,z:edge-.6,y:(dx+half)*top/(2*half)});
    g.tick(dt,{jump:true,z:1});run(g,18,{z:1});run(g,36);
    grounded(p);
    if(dx)assert(p.z>edge&&p.y===top);
    else assert(p.z<edge&&p.y===top/2)
  }
});

test('stairs let players walk up and down two half-steps, but not through the high end',()=>{
  const g=platform(1),p=g.p;
  g.s.shapes['1,1,1']='stairsX';g.changed(true);
  const height=()=>g.w.surface(p.x,p.z,p.y)+p.lift;
  run(g,11,{x:1});grounded(p);assert.equal(height(),.5);
  run(g,8,{x:1});grounded(p);assert.equal(height(),1);
  run(g,8,{x:-1});grounded(p);assert.equal(height(),.5);
  run(g,11,{x:-1});grounded(p);assert.equal(height(),0);
  g.s.shapes['1,1,1']='stairsNX';g.changed(true);
  run(g,20,{x:1});assert(p.x<.5);grounded(p);assert.equal(height(),0)
});

test('a slab supports walking, jumping and landing at the half-block height',()=>{
  const g=platform(1),p=g.p;
  g.s.shapes['1,1,1']='slab';g.changed(true);
  run(g,14,{x:1});grounded(p);
  assert.equal(g.w.surface(p.x,p.z,p.y),.5);
  g.tick(dt,{jump:true});assert(p.lift>0);
  run(g,70);grounded(p);assert.equal(g.w.surface(p.x,p.z,p.y),.5);
  run(g,11,{x:-1});grounded(p);assert.equal(p.y,0)
});

test('a roll travels the same distance at 30, 60 and 120 Hz, even when the aim reverses',()=>{
  for(const hz of [30,60,120]){
    const g=Game.create();g.start(snow);
    const p=g.p,{x,z}=p;
    g.tick(1/hz,{dash:true,x:1});
    assert.equal(p.energy,68);
    for(let i=1;i<hz/2;i++)g.tick(1/hz,{look:{x:-1,z:0}});
    assert(Math.abs(p.x-x-2.1)<.00001);
    assert.equal(p.z,z);assert.equal(p.dx,-1);assert.equal(p.dash,0);
    assert.equal(p.inv,0)
  }
});
test('jumps across terrain cells keep a continuous arc on level ground',()=>{
  const g=terrain('00000000000000');
  const p=g.p,feet=()=>g.w.heightAt(p.x,p.z)+p.lift;
  for(const direction of [1,-1])for(const approach of [.02,.23,.5,1.15,1.7]){
    p.x=6.5-direction*approach;p.y=g.w.heightAt(p.x,p.z);
    const start=feet();
    let landed=false;
    for(let i=0;i<46;i++){
      const t=dt*(i+1);
      g.tick(dt,{jump:i===0,x:direction});
      if(!p.vy&&!p.lift)landed=true;
      if(landed){grounded(p);continue}
      assert(Math.abs(feet()-(start+9*t-15.75*t*t))<1e-7,'world height must not jump at the tile edge')
    }
    assert(landed);assert.equal(p.y,0);
  }
});
test('one early jump or dash is remembered briefly without repeating or crossing a reset',()=>{
  for(const hz of [30,60,120]){
    const g=Game.create(),p=g.p,step=1/hz;
    Object.assign(p,{lift:.12,vy:-4});
    g.tick(step,{jump:true});
    for(let i=0;i<Math.ceil(.075*hz);i++)g.tick(step,{});
    assert(p.vy>0&&p.lift>0);
    for(let i=0;i<hz;i++)g.tick(step,{});
    grounded(p);
    p.dash=.071;
    g.tick(step,{dash:true,x:1});
    for(let i=0;i<Math.ceil(.08*hz);i++)g.tick(step,{x:1});
    assert(p.dash>0&&p.energy<72);
    g.tick(step,{dash:true});
    for(let i=0;i<Math.ceil(Game.rollTime*hz);i++)g.tick(step,{});
    assert.equal(p.dash,0);assert(p.energy>70);
    Object.assign(p,{lift:.12,vy:-4,dash:.07});
    g.tick(step,{jump:true,dash:true});
    g.action('home');g.tick(step,{});grounded(p);assert.equal(p.dash,0)
  }
});
test('a full block has a vertical edge and cannot be climbed by walking',()=>{
  const g=terrain('00000001111111');
  assert.equal(g.w.heightAt(6.4999,4),0);
  assert.equal(g.w.heightAt(6.5001,4),1);
  run(g,25,{x:1});
  assert(g.p.x<6.5);grounded(g.p);
  g.tick(dt,{x:1,jump:true});
  run(g,45,{x:1});
  assert(g.p.x>7);assert.equal(g.p.y,1);grounded(g.p);
});
test('gaze is independent of strafing, reversing, braking and a dash',()=>{
  const g=platform(0),p=g.p;
  const look={x:0,z:-1};
  run(g,12,{x:1,look});
  assert.deepEqual([p.dx,p.dz],[0,-1]);
  assert(p.x>.75&&p.leanX>.85&&p.leanZ===0);
  run(g,12,{z:1,look});
  assert(p.z>1.75&&p.leanZ>.85&&p.dz===-1);
  run(g,30,{look});
  assert.equal(p.leanX,0);assert.equal(p.leanZ,0);
  const z=p.z;
  g.tick(dt,{x:-1,dash:true,look});
  run(g,5,{look:{x:1,z:0}});
  assert(p.dx===1&&p.leanX<-1.35&&p.x<0&&p.z===z);
  const wall=platform(2);
  run(wall,50,{x:1,look});
  assert(wall.p.x<.5&&wall.p.leanX===0);
});
test('walking and dashing stop at a step; only a manual jump reaches its top',()=>{
  for(const dash of [false,true]){
    const g=platform(1),p=g.p;
    g.tick(dt,{x:1,dash});run(g,34,{x:1});
    assert(p.x<.5&&p.x>.4);assert.equal(p.y,0);grounded(p);
    g.tick(dt,{x:1,jump:true});run(g,17,{x:1});
    assert(p.x>.5&&p.x<1.5);assert.equal(p.y,1);assert(p.lift>0&&p.lift<.4);
    run(g,20);grounded(p);assert.equal(p.y,1);
    // Stepping off the same ledge preserves foot height at the edge.
    for(let i=0;p.x>=.5&&i<30;i++)g.tick(dt,{x:-1});
    assert.equal(p.y,0);assert(p.lift>.95);
    g.tick(dt,{});assert(p.lift<1&&p.vy<0);
    run(g,20);grounded(p)
  }
});
test('two-level wall blocks a jumping dash and there is no air jump',()=>{
  const g=platform(2),p=g.p;
  let peak=0;
  for(let i=0;i<50;i++){
    g.tick(dt,{x:1,jump:i===0||i===17||i===27,dash:i===10});
    assert.equal(p.y,0);assert(p.x<.5);
    peak=Math.max(peak,p.lift)
  }
  assert(peak>1.25&&peak<1.3);grounded(p);
  g.tick(dt,{jump:true});assert(p.vy>0)
});
test('two-cell passages stop ascent; an extra cell permits a low hop only',()=>{
  const g=platform(0),p=g.p;
  g.s.edits['1,1']=[-5,-4,-3,0];
  g.s.edits['1,2']=[-5,-4,-3,1];g.changed(true);
  Object.assign(p,{x:1,z:1,y:-3});
  g.tick(dt,{jump:true});grounded(p);
  run(g,15,{z:1});assert.equal(Math.round(p.z),2);
  g.tick(dt,{jump:true});
  let peak=0;
  for(let i=0;i<12;i++){
    g.tick(dt,{z:-1});assert(p.z>1.5);
    peak=Math.max(peak,p.lift)
  }
  assert(peak>.98&&peak<=1);run(g,28);grounded(p);
  run(g,12,{z:-1});assert(p.z<1.5)
});
test('terrain edits never embed airborne players; recall resets jump and dash',()=>{
  const g=platform(0),p=g.p;
  g.tick(dt,{jump:true,dash:true});assert(p.dash>0&&p.lift>0);
  const blocks=g.s.bag.block;g.select('block');
  g.work({x:1,z:1,y:0});assert.equal(g.s.bag.block,blocks);
  g.action('home');grounded(p);assert.equal(p.dash,0);
  g.peer=g.actor(1,1);g.peer.lift=1.25;
  g.work({x:1,z:1,y:0});assert.equal(g.s.bag.block,blocks)
});
test('walls, closed doors and trees stay solid while jumping in raids',()=>{
  const g=Game.create();
  g.tick(dt,{jump:true});g.start(snow);grounded(g.p);
  for(const kind of ['wall','door','pine']){
    const list=kind==='wall'?g.w.tiles:g.w.objects;
    const o=list.find(o=>o.kind===kind&&!g.w.solid(o.x,o.z+1));assert(o);
    Object.assign(g.p,g.actor(o.x,o.z+1));
    g.tick(dt,{jump:true});run(g,8);
    g.tick(dt,{z:-1,dash:true});run(g,12,{z:-1});
    assert(g.p.lift>0);assert(g.p.z>o.z+.5,kind)
  }
  g.finish(false,'测试');grounded(g.p)
});
test('co-op retains taps between packets, applies each once and clears them on recall',()=>{
  const g=Game.create(),wire=[];
  global.Net={start(state,receive){this.state=state;this.receive=receive},send(m){wire.push(structuredClone(m))}};
  const net=Coop(g),room=role=>({room:role?{role,peer:{name:'peer'}}:null,requests:[],visits:[]});
  Net.state(room('guest'));
  net(.008,{jump:true});net(.008,{dash:true});net(.04,{});
  const packet=wire.find(m=>m.type==='input');assert(packet.jump&&packet.dash);
  net(.055,{});
  const released=wire.at(-1);assert(!released.jump&&!released.dash);
  Net.state(room(null));Net.state(room('host'));
  Net.receive(packet);Net.receive(released);
  g.tick(dt,{});assert(g.peer.lift>0&&g.peer.dash>0);
  assert(!g.remote.jump&&!g.remote.dash);
  run(g,42);grounded(g.peer);
  Net.receive(packet);g.tick(dt,{});assert(g.peer.vy>0);
  Net.receive({type:'home'});grounded(g.peer);assert.equal(g.peer.dash,0)
  Net.receive({type:'input',x:0,z:1,look:{x:-1,z:0}});
  run(g,10);
  assert(g.peer.dx===-1&&g.peer.dz===0&&g.peer.leanZ>.8);
});
