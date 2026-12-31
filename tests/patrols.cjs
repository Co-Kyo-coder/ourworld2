'use strict';
const assert=require('node:assert/strict');
require('./game-fixture.cjs').install();
const maps=require('./routes-fixture.cjs');

// Sentries supplement quiet approaches without crowding a landing, a
// resident, a boss arena or either end of a flight of stairs.
const counts={snowpost:12,isobar:2,tideport:15,quarantine:2,timberland:10,nursery:0,millvale:0,windfarm:11,whitebay:13,goldrealm:14};
for(const map of maps.flatMap(m=>[m,m.basement]).filter(Boolean)){
  const w=World.raid(map,false),sentries=map.enemies.filter(e=>e.sentry);
  assert.equal(sentries.length,counts[map.id],map.id+' sentries');
  const clear=[...[map.spawn,map.exit,map.returnAt].filter(Boolean).map(([x,z])=>({x,z})),
    ...map.objects.filter(o=>['npc','friend','hatch','lift','exit'].includes(o.kind)),
    ...map.enemies.filter(e=>Combat.isBoss(e.kind))];
  for(const post of sentries){
    const {x,z}=post,label=[map.id,post.kind,x,z].join();
    const dist=o=>Math.hypot(x-o.x,z-o.z);
    assert(clear.every(o=>dist(o)>=12),label+' safety radius');
    assert(map.enemies.every(e=>e===post||dist(e)>=6),label+' crowded');
    for(const [u,v] of [[x,z],[x-1,z],[x+1,z],[x,z-1],[x,z+1]]){
      assert(!w.solid(u,v)&&!w.tile(u,v).incline&&w.heightAt(u,v)===w.heightAt(x,z),label+' no dodge space')
    }
  }
}

// Straight sections of previously quiet approaches. Walking down the lane
// should draw the local patrol, while boarding at the beach remains safe.
const lanes={
  snowpost:[99,164,112,164],
  tideport:[25,146,25,130],
  timberland:[87,133,95,133],
  windfarm:[76,151,76,138],
  whitebay:[184,140,197,140],
  goldrealm:[112,154,112,142]
};
for(const [id,lane] of Object.entries(lanes)){
  const map=maps.find(m=>m.id===id);
  const posts=map.enemies.filter(e=>e.patrol);
  const previous={...map,enemies:map.enemies.filter(e=>!e.sentry)};
  assert(posts.length,map.id+' patrols');
  for(let i=1;i<=64;i++){
    const seed=Math.imul(i,0x9e3779b9)>>>0;
    const run=World.voyage(map,seed),prior=World.voyage(previous,seed);
    assert.deepEqual(run.crossing,prior.crossing,map.id+' saved crossing changed');
    assert.deepEqual(run.enemies.filter(e=>!e.sentry),prior.enemies,map.id+' changed a seeded encounter');
    assert.deepEqual(run.enemies.filter(e=>e.sentry),map.enemies.filter(e=>e.sentry),map.id+' rerolled a sentry');
    const patrols=run.enemies.filter(e=>e.patrol);
    for(const post of posts)assert(patrols.some(e=>e.kind===post.kind&&e.x===post.x&&e.z===post.z),map.id+' missing post');
    assert(patrols.some(e=>Combat.elite(e.kind)&&!posts.some(p=>p.x===e.x&&p.z===e.z)),map.id+' missing mobile reinforcement');
  }
  const g=Game.create();
  require('./route-research.cjs')(g,map);
  // Use a fixed host seed without rolling for a rescue NPC.
  g.start(map,true,undefined,true,277);
  const guards=g.run.c.enemies.filter(e=>posts.some(o=>o.x===e.x&&o.z===e.z));
  assert(guards.every(e=>e.patrol)&&guards.length===posts.length);
  for(let i=0;i<30;i++)g.tick(1/30,{});
  assert(guards.every(e=>!e.alert),map.id+' landing');
  const [x,z,u,v]=lane,dx=Math.sign(u-x),dz=Math.sign(v-z);
  Object.assign(g.p,{x,z,y:g.w.heightAt(x,z)});
  for(let i=0;i<150&&!guards.some(e=>e.alert>0);i++){
    if((u-g.p.x)*dx+(v-g.p.z)*dz<=0)break;
    g.tick(1/30,{x:dx,z:dz});
  }
  assert(guards.some(e=>e.alert>0),map.id+' unguarded lane');
}
console.log('Surface patrols and roaming reinforcements passed.');
