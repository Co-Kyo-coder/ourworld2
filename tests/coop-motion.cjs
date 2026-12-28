'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');

function pair(raid=true){
  const a=tab(undefined,{seed:1}),b=tab(undefined,{seed:2});
  const team=link(a,b),h=a.g,v=b.g;
  if(raid){
    h.start(a.ctx.Maps[0]);team.flush();
    h.run.c.enemies=[];
  }
  return {a,b,h,v,...team}
}

test('a batched reversal cannot redirect a roll or acknowledge unplayed time',()=>{
  const {a,b,h,v,host,guest,flush}=pair();
  host(.06,{});flush();
  const x=h.peer.x,z=h.peer.z;
  const dx=.5,dz=-1.32,len=Math.hypot(dx,dz);
  guest(.03,{x:dx,z:dz,dash:true});
  guest(.02,{x:-1});
  const [roll,turn]=b.wire.map(body=>JSON.parse(body));
  assert.equal(turn.id,roll.id+1);
  flush();
  // A retry, even with different controls, must not replace the accepted input.
  a.net.receive({...turn,x:1});
  assert.equal(h.remote.x,-1);
  h.p.dx=.123;
  host(.06,{});
  const before=JSON.parse(a.wire[0]);
  assert.equal(before.ack,0);assert.equal(before.actionId,0);
  assert.equal(h.peer.x,x);assert.equal(h.peer.z,z);
  flush();
  h.tick(.01,{});
  assert(Math.abs(h.peer.dashX-dx/len)<1e-9);
  assert(Math.abs(h.peer.dashZ-dz/len)<1e-9);
  assert(h.peer.x>x&&h.peer.z<z);
  host(.06,{});
  const partial=JSON.parse(a.wire[0]);
  assert.equal(partial.ack,roll.id);assert.equal(partial.held,.01);
  assert.equal(partial.actionId,turn.id);
  flush();
  guest(.01,{});flush();
  h.tick(.05,{});
  assert(Math.abs(v.p.x-h.peer.x)<1e-6&&Math.abs(v.p.z-h.peer.z)<1e-6);
  assert.equal(h.peer.dashBuffer,0)
});

test('recalling a visitor discards queued movement, old frames and late packets',()=>{
  const {a,b,h,v,host,guest,flush}=pair(false);
  host(.06,{});
  const original=JSON.parse(a.wire[0]);
  flush();guest(.02,{x:1,dash:true});
  const stale=JSON.parse(b.wire[0]);
  flush();h.tick(.01,{});
  assert(h.peer.dash>0);
  v.send('home');flush();
  a.net.receive({...stale,id:stale.id+1});
  h.tick(.03,{});host(.06,{});flush();
  b.net.receive(original);guest(.02,{});flush();
  for(const p of [h.peer,v.p]){
    assert.equal(p.dash,0);assert.equal(p.x,0);assert.equal(p.z,1)
  }
  guest(.02,{x:1});flush();h.tick(.02,{});
  assert(h.peer.x>0&&Math.abs(h.peer.x-v.p.x)<1e-6)
});

test('a late burst catches up gradually without extra stamina or invulnerability time',()=>{
  const {h,host,guest,flush}=pair(false),dt=.05;
  host(.06,{});flush();
  guest(dt,{z:1});flush();h.tick(dt,{});
  const z=h.peer.z;
  for(let i=0;i<5;i++){guest(dt,{z:1});h.tick(dt,{})}
  assert.equal(h.peer.z,z);
  flush();
  h.peer.inv=1;h.peer.energy=10;
  h.tick(dt,{});
  const moved=h.peer.z-z;
  assert(moved>3.95*dt&&moved<=3.95*dt*1.2+1e-7);
  assert(Math.abs(h.peer.inv-.95)<1e-7);
  assert(Math.abs(h.peer.energy-10.9)<1e-7);
  guest(dt,{});flush();
  for(let i=0;i<8;i++)h.tick(dt,{});
  assert(Math.abs(h.peer.z-z-3.95*dt*5)<1e-6)
});

test('old pushes, ice velocity and late rolls cannot cross a floor change or a revival',()=>{
  const {a,b,h,host,guest,flush}=pair();
  host(.06,{});flush();guest(.02,{x:1,dash:true});
  const stale=JSON.parse(b.wire[0]);
  flush();
  Object.assign(h.peer,{pushX:1,pushZ:-1,skateX:.4,skateZ:-.3});
  h.changeFloor(true);
  const check=()=>{
    const {x,z}=h.peer;
    a.net.receive({...stale,scene:h.w.map.id,id:stale.id+5});
    h.tick(.02,{});
    assert.equal(h.peer.x,x);assert.equal(h.peer.z,z);
    for(const key of ['pushX','pushZ','skateX','skateZ','dash'])assert.equal(h.peer[key],0)
  };
  check();
  host(.06,{});flush();guest(.02,{x:1,dash:true});
  Object.assign(stale,JSON.parse(b.wire[0]));
  flush();
  Object.assign(h.peer,{hp:0,pushX:.5,skateZ:.3});
  h.useNearby();
  assert(h.peer.hp>0);
  check()
});

test('a visitor moves on the first tick under jitter, stops promptly and converges to the host',()=>{
  const {a,b,h,v,host,guest}=pair(),dt=1/120;
  // Vary the delivery delay between 8 and 16 render ticks in both
  // directions, preserving the order of the actual relay stream.
  const queue=[],last=new Map();
  const moveAt=120,stopAt=240;
  let stopped;
  for(let i=0;i<420;i++){
    for(const {at,to,body} of queue)if(at===i)to.net.receive(JSON.parse(body));
    const walk=i>=moveAt&&i<stopAt;
    const input={z:walk?-1:0,look:{x:Math.sin(i),z:Math.cos(i)}};
    const before=v.p.z;
    host(dt,{});guest(dt,input);
    h.tick(dt,{});v.tick(dt,input);
    if(i===moveAt){
      assert.equal(h.peer.z,before);
      assert.equal(JSON.parse(b.wire[0]).z,-1);
    }
    if(walk)assert(Math.abs((before-v.p.z)/dt-3.95)<.05,'uneven movement at '+i);
    if(i===stopAt){
      stopped=before;
      assert.equal(JSON.parse(b.wire[0]).z,0);
      assert(Math.abs(v.p.z-before)<.001)
    }
    for(const [from,to] of [[a,b],[b,a]])while(from.wire.length){
      const at=Math.max(i+12+Math.round(4*Math.sin(i/7)),last.get(to)||0);
      last.set(to,at);
      queue.push({at,to,body:from.wire.shift()})
    }
  }
  assert(Math.abs(v.p.z-stopped)<.3);
  assert(Math.abs(v.p.z-h.peer.z)<1e-5)
});

test('local movement respects home walls, limits speculation and never awards a roll twice',()=>{
  const {a,b,h,v,host,guest,flush}=pair(false),dt=1/60;
  for(const z of [0,1,2])h.s.edits['2,'+z]=[-5,-4,-3,-2,-1,0,1,2];
  h.changed(true);h.share();host(.06,{});flush();
  const sounds=[];
  b.ctx.Sound.play=k=>sounds.push(k);
  const energy=h.peer.energy;
  guest(dt,{x:1,dash:true,jump:true});
  assert(v.p.x>h.peer.x&&v.p.dash>0&&v.p.lift>0);
  assert.equal(v.p.energy,energy);
  assert.equal(h.peer.dash,0);
  flush();
  for(let n=0;n<70;n++){
    h.tick(dt,{});host(dt,{});flush();guest(dt,{x:1});v.tick(dt,{});flush();
    assert(v.p.x<1.5)
  }
  assert.deepEqual(sounds.filter(k=>['roll','jump','land'].includes(k)),['jump','roll','land']);
  assert.equal(v.p.dash,0);
  assert.equal(v.p.lift,0);
  // A stalled relay cannot let the camera walk away forever.
  a.net.backlogged=b.net.backlogged=true;
  for(let n=0;n<60;n++)guest(dt,{z:1});
  const frozen=v.p.z;
  assert(frozen>1&&frozen<3);
  for(let n=0;n<60;n++)guest(dt,{z:1});
  assert.equal(v.p.z,frozen)
});

test('compact actor updates preserve stats, remove finished actions and blend only display positions',()=>{
  const {a,h,v,host,guest,flush}=pair();
  const enemy={id:42,kind:'crawler',x:h.p.x,z:h.p.z+1,hp:55,stride:0};
  h.run.c.enemies=[enemy];
  h.p.gesture={name:'鼓掌',time:0,duration:2};
  host(.06,{});flush();guest(.06,{});flush();
  assert.equal(v.peer.gesture.name,'鼓掌');
  const x=h.p.x;
  delete h.p.gesture;
  h.p.x+=.3;enemy.x+=.3;enemy.stride=1;
  host(.06,{});
  const delta=JSON.parse(a.wire[0]);
  assert.deepEqual(delta.a,{x:h.p.x,unset:['gesture']});
  flush();guest(.03,{});
  const pose=v.run.c.enemies[0];
  assert.equal(v.peer.gesture,undefined);
  assert.equal(v.peer.hp,h.p.hp);
  assert(Math.abs(v.peer.x-x-.15)<1e-6&&Math.abs(pose.x-x-.15)<1e-6);
  assert(Math.abs(pose.stride-.5)<1e-6);
  guest(.03,{});flush();
  assert.equal(pose.x,enemy.x);assert.equal(v.peer.x,h.p.x);
  h.peer.hp=0;h.peer.x+=4;
  host(.06,{});flush();guest(.01,{x:1,dash:true});
  assert.equal(v.p.x,h.peer.x);assert.equal(v.p.dash,0);
  assert.equal(v.p.hp,0);
  assert.equal(v.run.c.enemies[0].x,enemy.x)
});
