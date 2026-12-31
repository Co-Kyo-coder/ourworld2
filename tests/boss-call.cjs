'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {tab,link}=require('./coop-fixture.cjs');
const {island}=require('./game-fixture.cjs').install({persist:true});
const routes=global.Maps=require('./routes-fixture.cjs');
const groups={
  frostEye:['sled','sniper','plow'],
  warden:['sweeper','fork','medic'],
  goldLord:['goldGuardian','goldDigger','goldRider']
};
const phases={frostEye:'overload',warden:'overheat',goldLord:'coronation'};
const called=(c,b)=>c.enemies.filter(e=>e.calledBy===b.id);
const calling=b=>b.charge?.skill==='reinforce';
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const dt=1/60;
function prime(b,p){
  b.cooldown=0;b.hp=Math.round(b.maxHp*.7);
  Object.assign(p,{x:b.x,z:b.z+3,inv:100,dx:0,dz:-1})
}
function fight(kind,map){
  const c=Combat.create(map||{id:'arena',w:40,h:40});
  const b=map?Combat.frostEye(c):Combat.spawn(c,20,20,kind);
  const w=map&&World.raid(map,false);
  const p={hp:1000,maxHp:1000};
  prime(b,p);
  if(w)p.y=w.heightAt(p.x,p.z);
  const drops=[];
  const env={player:p,weapon:'unarmed',bag:{},solid:w?.solid||(()=>false),building:w,
    sound(){},notify(){},drop(x,z,loot,corpse){drops.push({loot,corpse})}};
  const tick=(n=1)=>{for(let i=0;i<n;i++)Combat.step(c,dt,env)};
  const waitCall=(limit=60)=>{
    for(let i=0;i<limit&&!calling(b);i++)tick();
    assert(calling(b),kind+' must signal a call');
    return b.charge
  };
  const release=()=>{
    const q=b.charge;
    assert(calling(b));
    for(let i=0;i<90&&b.charge===q;i++)tick();
    assert.notEqual(b.charge,q)
  };
  return {b,c,p,env,drops,tick,waitCall,release}
}

for(const route of routes){
  const map=route.basement||route,kind=map.enemies?.find(e=>Combat.isBoss(e.kind))?.kind;
  if(!kind||kind==='seven')continue; // Seven fights alone, covered by seven.cjs.
  test(kind+' warns before calling two or three different local guards in its own chamber',()=>{
    const {b,c,p,env,tick,waitCall,release}=fight(kind,map);
    const firstId=c.serial;
    const q=waitCall();
    assert.equal(q.total,1.25);
    const sites=structuredClone(q.sites);
    assert([2,3].includes(sites.length));
    assert.equal(new Set(sites.map(s=>s.kind)).size,sites.length);
    for(const s of sites){
      assert(groups[kind].includes(s.kind));
      assert(!env.solid(s.x,s.z)&&Combat.royalReach(b,s,env.solid));
      assert(distance(s,p)>=2.1&&distance(s,b)>=2.6-1e-6);
      assert(sites.every(a=>a===s||distance(s,a)>=2.3))
    }
    tick(68);
    assert.deepEqual(q.sites,sites);
    assert.equal(called(c,b).length,0);
    release();
    const guards=called(c,b);
    assert.equal(guards.length,sites.length);
    assert.equal(new Set(c.enemies.map(e=>e.id)).size,c.enemies.length);
    for(const s of sites){
      const e=guards.find(e=>e.kind===s.kind);
      assert(e&&e.id>firstId&&distance(s,e)<.1);
      assert(!Combat.isBoss(e.kind));
      assert.equal(e.maxHp,Math.round(Combat.types[e.kind].hp*Combat.stageStats(c.stage).hp));
      if(kind==='goldLord')assert(e.goldCurse>0&&!b.goldCurse)
    }
  })
}

test('each phase can call once, the living cap is shared, and boss death leaves normal enemies',()=>{
  for(const kind of Object.keys(groups)){
    const {b,c,tick,waitCall,release,drops}=fight(kind);
    waitCall();release();
    const first=called(c,b);
    assert(first.length>=2);
    // Keep the survivor from walking over a new sign or healing the boss.
    first[0].frozen=45;
    const kill=e=>{e.hp=1;Combat.poison(e);e.poisonNext=0;tick()};
    for(const e of first.slice(1))kill(e);
    assert.equal(drops.length,first.length-1);
    assert(drops.every(d=>d.corpse.kind!==kind&&Object.keys(d.loot).length));
    for(let i=0;i<60*16;i++){tick();assert(!calling(b))}
    b.hp=Math.round(b.maxHp*.28);
    tick();
    assert.equal(b.charge?.skill,phases[kind]);
    const q=waitCall(60*13);
    assert.equal(q.sites.length,2,'one survivor leaves room for two');
    release();
    assert.equal(called(c,b).length,3,kind);
    kill(b);
    assert(!Combat.frostEye(c));
    assert.equal(called(c,b).length,3);
    assert.equal(drops.filter(d=>d.corpse.kind===kind).length,1)
  }
});

test('a prolonged fight can trigger a call above the health threshold and the half-health transition cancels it',()=>{
  for(const kind of Object.keys(groups)){
    const {b,c,tick,waitCall}=fight(kind);
    b.hp=b.maxHp;
    for(let i=0;i<11*60;i++){tick();assert(!calling(b))}
    waitCall(60*13);
    assert(c.clock>=12-1e-6);
    b.hp=b.maxHp/2;
    tick();
    assert.equal(b.charge?.skill,phases[kind]);
    assert.equal(called(c,b).length,0)
  }
});

test('a call requires a live visible explorer, two safe sites and two open slots',()=>{
  for(const kind of Object.keys(groups))for(const block of ['dead','wall','ledge','crowded','limit']){
    const {b,c,p,env,tick}=fight(kind);
    if(block==='dead')p.hp=0;
    if(block==='wall')env.solid=(x,z)=>z>b.z+1;
    if(block==='ledge')env.solid.connected=(x,z,u,v)=>v<=b.z+1;
    if(block==='crowded')env.solid=(x,z)=>Math.abs(x-20)>.5||z<19.5||z>23.5;
    if(block==='limit')env.enemyLimit=2;
    for(let i=0;i<90;i++){tick();assert(!calling(b),kind+' / '+block)}
    assert.equal(called(c,b).length,0)
  }
});

test('a blocked call is deferred and can be retried without spawning through a new wall',t=>{
  let roll=.25;
  t.mock.method(Math,'random',()=>roll);
  const {c,b,env,waitCall,release}=fight('goldLord');
  const q=waitCall();
  assert.equal(q.sites.length,2);
  env.solid=(x,z)=>q.sites.slice(1).some(s=>Math.hypot(x-s.x,z-s.z)<.95);
  release();
  assert.equal(called(c,b).length,0);
  env.solid=()=>false;
  roll=.75;
  waitCall(180);release();
  assert.deepEqual(new Set(called(c,b).map(e=>e.kind)),new Set(groups.goldLord))
});

test('the offline trial shares the twelve slots with the device and never calls only one guard',t=>{
  const map=require('../maps/offline/trial.json'),panel=map.objects.find(o=>o.summoner);
  global.TIDEHAVEN_OFFLINE=true;
  global.Net={standalone:true};
  t.after(()=>{delete global.TIDEHAVEN_OFFLINE;delete global.Net});
  const g=island();
  g.start(map);
  Object.assign(g.p,{x:panel.x+1,z:panel.z});
  const boss=g.summonMonster('warden'),c=g.run.c;
  for(let i=0;i<10;i++)g.summonMonster('crawler').frozen=20;
  assert.equal(c.enemies.length,g.trialLimit-1);
  prime(boss,g.p);
  for(let i=0;i<90;i++){g.tick(dt,{});assert(!calling(boss))}
  c.enemies.at(-1).hp=0;
  for(let i=0;i<300&&!called(c,boss).length;i++)g.tick(dt,{});
  assert.equal(c.enemies.length,g.trialLimit);
  assert.equal(called(c,boss).length,2);
  assert(called(c,boss).every(e=>groups.warden.includes(e.kind)));
  Object.assign(g.p,{x:panel.x+1,z:panel.z});
  g.clearMonsters();
  assert.equal(c.enemies.length,0)
});

test('saving in the middle of a call retains the announced sites, then the same guard identities',()=>{
  const g=island({resume:true});
  g.start(routes[0]);g.changeFloor(true);
  const b=Combat.frostEye(g.run.c);
  prime(b,g.p);g.p.y=g.w.heightAt(g.p.x,g.p.z);
  for(let i=0;i<30;i++)g.tick(dt,{});
  assert(calling(b));
  g.save();
  const h=Game.create(undefined,{resume:true}),loaded=Combat.frostEye(h.run.c);
  assert.deepEqual(loaded.charge,b.charge);
  for(let i=0;i<60;i++)h.tick(dt,{});
  const guards=called(h.run.c,loaded);
  assert.equal(guards.length,b.charge.sites.length);
  h.save();
  const j=Game.create(undefined,{resume:true});
  assert.deepEqual(called(j.run.c,loaded),guards);
  assert.equal(j.run.c.serial,h.run.c.serial)
});

for(const mode of ['relay','p2p'])test(mode+' guests receive the host marks and exactly one wave of matching enemy IDs',()=>{
  const a=tab(undefined,{seed:3}),b=tab(undefined,{seed:7});
  for(const client of [a,b]){
    const {g,ctx,net}=client;
    client.tick=ctx.Coop(g,{state:{room:{mode}},start:(...args)=>net.start(...args),send:m=>net.send(m)})
  }
  const {host,guest,flush}=link(a,b),h=a.g,v=b.g;
  h.start(a.ctx.Maps[1]);flush();h.changeFloor(true);
  const boss=a.ctx.Combat.frostEye(h.run.c);
  for(const p of [h.p,h.peer]){
    prime(boss,p);p.y=h.w.heightAt(p.x,p.z)
  }
  const tick=()=>{h.tick(dt,{});host(dt,{});flush();guest(dt,{});flush()};
  for(let i=0;i<30;i++)tick();
  assert(calling(boss));
  const sites=structuredClone(boss.charge.sites);
  assert.deepEqual(structuredClone(b.ctx.Combat.frostEye(v.run.c).charge.sites),sites);
  for(let i=0;i<75;i++)tick();
  const roster=c=>Array.from(called(c,boss),e=>[e.id,e.kind,e.calledBy]);
  assert.equal(roster(h.run.c).length,sites.length);
  assert.deepEqual(roster(v.run.c),roster(h.run.c))
});
