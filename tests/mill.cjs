'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
const maps=require('./routes-fixture.cjs'),farm=maps.find(m=>m.id==='windfarm');
require('./game-fixture.cjs').install();
function start(a){
  const g=a.g=a.ctx.Game.create(undefined,{resume:true});
  require('./route-research.cjs')(g,farm);g.start(farm);g.s.minute=740;
  assert.equal(g.w.map.id,'windfarm');g.run.c.enemies=[];
  return g
}
function go(g,o,p=g.p){
  const x=o.x,z=o.z+1;assert(!g.w.solid(x,z));
  Object.assign(p,{x,z,y:g.w.heightAt(x,z),dx:0,dz:-1});
  assert.equal(g.find(p),o)
}
test('the west mill is dormant until the brake is released downstairs and the party resurfaces',()=>{
  const a=tab(undefined,{maps}),g=start(a);
  assert(!Combat.frostEye(g.run.c));
  go(g,g.w.hatch);g.interact();assert.equal(g.w.map.id,'millvale');
  go(g,g.w.exit);g.interact();assert.equal(g.w.map.id,'windfarm');assert(!Combat.frostEye(g.run.c));
  go(g,g.w.hatch);g.interact();
  const brake=g.w.objects.find(o=>o.millBrake);
  go(g,brake);g.interact();assert(brake.used);assert(!Combat.frostEye(g.run.c));
  assert(g.save());
  const b=tab(a.storage,{maps}),h=b.ctx.Game.create(undefined,{resume:true});
  assert(h.run.millUnlatched&&h.run.below);
  go(h,h.w.exit);h.interact();
  const e=Combat.frostEye(h.run.c);assert(e);assert.equal(e.kind,'quixote');assert.deepEqual([e.x,e.z],farm.mill);
  assert.equal(e.hp,2028);assert.equal(e.mill.skill,'wake');assert.equal(h.p.y,2);
  e.hp=771;
  go(h,h.w.hatch);h.interact();go(h,h.w.exit);h.interact();
  assert.equal(h.run.c.enemies.filter(a=>a.kind==='quixote').length,1);
  assert.equal(Combat.frostEye(h.run.c).hp,771)
});
test('paired mill, brake and boss are shared and the boss stays on the main map',()=>{
  const a=tab(undefined,{maps}),b=tab(undefined,{maps});
  for(const {g} of [a,b])require('./route-research.cjs')(g,farm);
  const team=link(a,b),g=a.g,v=b.g;
  g.start(farm);team.flush();g.run.c.enemies=[];
  const sync=()=>{g.tick(.08,{});team.host(.08,{});team.flush();team.guest(.08,{});team.flush()};
  go(g,g.w.hatch);g.interact();assert(!g.run.below);
  go(g,g.w.hatch,g.peer);sync();g.interact();sync();
  assert(g.run.below&&v.run.below);
  go(g,g.w.objects.find(o=>o.millBrake));g.interact();sync();
  assert(v.w.objects.find(o=>o.millBrake).used);assert(!Combat.frostEye(v.run.c));
  go(g,g.w.exit);go(g,g.w.exit,g.peer);sync();g.interact();sync();
  for(let i=0;i<8;i++)sync();
  assert(!v.run.below&&!g.run.below);
  assert.equal(Combat.frostEye(v.run.c).hp,3042);
  assert.equal(Combat.frostEye(v.run.c).mill.skill,'wake')
});
function fight(){
  const c=Combat.create({...farm,enemies:[]}),w=World.raid(farm,false);
  const e=Mill.release(c),p={x:e.x-6,z:e.z,y:2,hp:5000,maxHp:5000,inv:0,dx:1,dz:0,energy:100};
  const env={player:p,solid:w.solid,building:w,pack:{},bag:{},weapon:'unarmed',notify(){},sound(){},drops:[],drop(x,z,loot){this.drops.push({x,z,loot})}};
  return {c,e,p,env,w}
}
test('two reap cuts, a double tether run and two pairs of hooks each use their own contacts',()=>{
  for(const fps of [15,60])for(const k of ['winch','roll','reap']){
    const {c,e,p,env}=fight();Mill.start(e,p,k);
    const hits=[],rear={...p,x:e.x+9};
    while(e.mill){
      c.clock+=1/fps;
      Mill.step(c,e,env,[p,rear],1/fps,(target,d)=>hits.push([target,c.clock,d]),()=>true);
      assert(Number.isFinite(e.spin+e.dx+e.dz))
    }
    assert(hits[0][1]>.75&&hits[0][1]<1.64,k);
    assert(hits.every(h=>h[0]===p),k);
    assert.equal(hits.length,k==='roll'?4:2,k);
    if(k==='winch'){
      assert(hits[1][2]===22&&p.x>e.x-4);
      Mill.start(e,p,k);
      const m=Mill.pose(e,0,.77);
      assert.equal(new Set([-1,1].flatMap(s=>[0,1].map(i=>Mill.rope(e,m,s,.8,i).z))).size,4)
    }
  }
});
test('the four folded spars land on perpendicular axes and sweep every gap once',()=>{
  for(const fps of [15,60]){
    const {c,e,p,env}=fight();Mill.start(e,p,'wing');
    const m=Mill.pose(e,0,Mill.wing.slam);
    const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
    const tips=Array.from({length:4},(_,i)=>Mill.sail(m,i,Mill.reach));
    for(let i=0;i<4;i++){
      assert(Math.abs(dist(e,tips[i])-Mill.wing.radius)<.01);
      assert(tips[i].y<.5);
      assert(Math.abs(dist(tips[i],tips[(i+1)%4])-Mill.wing.radius*Math.SQRT2)<.01)
    }
    const targets=Array.from({length:32},(_,j)=>({...p,lift:1.8,...Seven.at(e,e.mill.d,8*Math.cos(j*Math.PI/16),8*Math.sin(j*Math.PI/16))}));
    const hits=targets.map(()=>[]);
    while(e.mill){
      c.clock+=1/fps;
      Mill.step(c,e,env,targets,1/fps,(victim,d)=>hits[targets.indexOf(victim)].push(d),()=>true)
    }
    hits.forEach((seq,i)=>assert.deepEqual(seq,i%8===0?[23,29]:[29]))
  }
});
test('rolling through the follow-through avoids damage while jumping does not',()=>{
  for(const roll of [false,true]){
    const {c,e,p,env}=fight();Mill.start(e,p,'wing');
    p.z+=4;
    for(let i=0;i<130;i++){
      p.inv=Math.max(0,p.inv-1/60);p.dash=Math.max(0,(p.dash||0)-1/60);
      if(i===95){
        if(roll)p.inv=p.dash=Game.rollTime;
        else p.lift=1.8
      }
      Combat.step(c,1/60,env)
    }
    assert.equal(p.hp===5000,roll)
  }
});
test('three shoots lock independently, each leaving the previous marked ground fixed',()=>{
  const {c,e,p,env}=fight();
  Mill.start(e,p,'root');
  const hits=[];
  const positions=[116,112,108];
  while(e.mill){
    c.clock+=.025;
    p.z=positions[c.clock<.4?0:c.clock<.73?1:c.clock<.92?0:c.clock<1.1?2:c.clock<1.52?1:2];
    Mill.step(c,e,env,[p],.025,(victim,hp,b)=>{
      assert(Math.abs(c.clock-Mill.roots[hits.length]-Mill.burst)<.03);
      hits.push(b.z)
    },()=>true)
  }
  assert.deepEqual(hits,positions)
});
test('a live root and the one-time split survive a surface save',()=>{
  const a=tab(undefined,{maps}),g=start(a);
  const c=g.run.c,e=a.ctx.Mill.release(c);
  Object.assign(g.p,{x:38,y:2,z:116});
  e.hp=901;a.ctx.Mill.start(e,g.p,'root');
  for(let i=0;i<9;i++)g.tick(.08,{});
  assert(g.save());
  const b=tab(a.storage,{maps}),h=b.ctx.Game.create(undefined,{resume:true});
  const boss=b.ctx.Combat.frostEye(h.run.c);
  assert.deepEqual([boss.mill.burrows[0].x,boss.mill.burrows[0].z],[38,116]);
  assert.equal(boss.mill.t,e.mill.t);
  const stages=new Set();
  for(let i=0;i<84;i++){
    h.tick(.08,{});
    if(boss.mill)stages.add(boss.mill.skill)
  }
  assert.deepEqual([...stages],['root','split','roll']);
  assert(boss.enraged&&h.p.hp<h.p.maxHp)
});
test('an attack can hit the plinth, and the broken hub can be searched from the road',()=>{
  const {c,e,p,env,w}=fight();e.hp=1;p.x=e.x-1.98;
  env.attack=true;env.weapon='sword';
  for(let i=0;i<60;i++)Combat.step(c,1/60,env);
  assert(!Combat.frostEye(c));assert(c.mill.fall);
  assert.equal(env.drops.length,1);const {x,z,loot}=env.drops[0];
  assert(!w.solid(x,z)&&loot.bearing===4);
  assert(!Mill.release(c))
});
