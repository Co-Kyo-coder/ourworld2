'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
require('./game-fixture.cjs').install();
const g=Game.create();
g.start(require('../maps/01-snowpost.json'));
const {w}=g, ramp=w.map.inclines.find(r=>r.kind==='ramp');
const at=i=>({x:ramp.x+i*ramp.dx,z:ramp.z+i*ramp.dz});
const low=at(-2),high=at(ramp.length+1);
const ctx={save(){},restore(){},fillRect(){}};
function setup(from,to,weapon='gun'){
  const c=Combat.create({...w.map,enemies:[]});
  const env={player:{...from,y:w.heightAt(from.x,from.z),hp:100,inv:0,dx:1,dz:0},
    weapon,bag:{ammo:1,stoneArrow:3,knife:1,poisonKnife:1},tap:true,aim:to,building:w,solid:w.solid,sound(){},notify(){}};
  const tick=()=>{Combat.step(c,1/60,env);env.tap=false};
  return {c,env,tick}
}

for(const weapon of ['gun','bow','crossbow','knife','poisonKnife']){
  // Knives have a shorter reach. Both endpoints are still on flat ground.
  const [bottom,top]=World.armory[weapon].reach<7?[at(-1.3),at(ramp.length+.3)]:[low,high];
  for(const [direction,from,to] of [['up',bottom,top],['down',top,bottom]])
  test(weapon+' and its trail stay on one line '+direction+' a ramp',()=>{
    const {c,tick}=setup(from,to,weapon);
    const guard=Combat.spawn(c,to.x,to.z,'guard');
    guard.frozen=2;
    const start=w.heightAt(from.x,from.z)+.64,end=w.heightAt(to.x,to.z)+.64;
    const points=[];
    function project(x,z,h,absolute){
      const y=absolute?h:h+w.heightAt(x,z);
      const t=Math.hypot(x-from.x,z-from.z)/Math.hypot(to.x-from.x,to.z-from.z);
      assert(Math.abs(y-(start+(end-start)*t))<1e-8,'projectile, trail and flash share the firing line');
      points.push(t);
      return Iso.project(x,z,y)
    }
    tick();
    for(let i=0;i<60&&c.shots.length;i++){
      Combat.drawFX(ctx,JSON.parse(JSON.stringify(c)),project,c.clock);
      tick()
    }
    assert(points.length>20&&Math.min(...points)<.1&&Math.max(...points)>.9);
    assert(guard.hp<guard.maxHp);
    assert.equal(c.shots.length,0)
  })
}

for(const weapon of ['gun','bow','crossbow','knife'])test(weapon+' stops at rising ground even with no wall',()=>{
  const {c,tick}=setup(low,high,weapon);
  tick();
  for(let i=0;i<20&&c.shots.length;i++)tick();
  assert.equal(c.shots.length,0);
  const spark=c.fx.find(f=>f.type==='spark');
  assert(spark);
  assert.equal(spark.worldY,ramp.low+.64);
  assert(Math.abs(w.heightAt(spark.x,spark.z)-spark.worldY)<.1)
});

test('a fully drawn ring shot follows the original ramp line and stops at the first target',()=>{
  const {c,env,tick}=setup(low,high,'bow');
  env.pack={accessories:{acc1:{k:'hunterRing',affixes:[]}}};
  env.tap=false;
  env.attack=true;
  for(let i=0;i<50;i++)tick();
  env.attack=false;
  const targets=[at(1.5),high].map(p=>{
    const guard=Combat.spawn(c,p.x,p.z,'guard');
    guard.frozen=2;
    return guard
  });
  tick();
  const arrow=c.shots[0];
  assert(!arrow.through);
  const damage=Math.round((World.armory.bow.damage+World.arrows.stoneArrow)*1.8);
  assert.equal(arrow.damage,damage);
  const line={...arrow.flight};
  for(let i=0;i<40&&c.shots.length;i++)tick();
  assert.deepEqual(arrow.flight,line);
  assert.deepEqual(targets.map(e=>e.maxHp-e.hp),[damage,0])
});

test('a fan of knives shares the firing elevation while keeping its spread',()=>{
  const from=at(ramp.length),to=at(-1);
  const {c,env,tick}=setup(from,to,'knife');
  env.pack={accessories:{acc1:{k:'knifeStrap',affixes:[]}}};
  Combat.spawn(c,to.x,to.z,'guard').frozen=2;
  tick();
  assert.equal(c.shots.length,3);
  assert.equal(new Set(c.shots.map(s=>s.dz)).size,3);
  for(const s of c.shots){
    assert.equal(s.kind,'knife');
    assert(Math.abs(Combat.bulletY(s,ramp.length+1)-(ramp.low+.64))<1e-8)
  }
});

test('a bullet fired over a drop cannot turn down to hit a new target',()=>{
  const {c,tick}=setup(high,low);
  tick();
  const guard=Combat.spawn(c,low.x,low.z,'guard');
  guard.frozen=2;
  for(let i=0;i<30;i++)tick();
  assert.equal(guard.hp,guard.maxHp);
  assert(c.shots[0].travel>ramp.length+3)
});

test('enemy fire keeps its locked elevation through a saved wind-up',()=>{
  const from=at(-1),to=at(ramp.length);
  const {c,env,tick}=setup(to,from);
  env.tap=false;
  const drone=Combat.spawn(c,from.x,from.z,'drone');
  drone.cooldown=0;
  tick();
  assert.equal(drone.charge.skill,'bolt');
  Object.assign(c,JSON.parse(JSON.stringify(c)));
  for(let i=0;i<60&&!c.shots.length;i++)tick();
  const s=c.shots[0];
  assert.equal(s.kind,'zap');
  assert.equal(Combat.bulletY(s,ramp.length+1),ramp.high+.64);
  for(let i=0;i<60&&c.shots.length;i++)tick();
  assert(env.player.hp<100)
});
