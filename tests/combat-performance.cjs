'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./game-fixture.cjs').install();

function player(x,z){
  return {player:{x,z,hp:100,maxHp:100,dx:1,dz:0,inv:0},weapon:'unarmed',
    bag:{},solid:()=>false,sound(){},notify(){},drop(){}}
}
const dt=1/60;

test('idle frames reuse the roster and a second player wakes enemies on the box boundary',()=>{
  const c=Combat.create({w:96,h:96}),env=player(4,4);
  const sentry=Combat.spawn(c,48,48,'guard');
  sentry.cooldown=0;
  env.partner=player(59.01,59);
  const {enemies,shots,fx}=c;
  Combat.step(c,dt,env);
  assert.equal(c.enemies,enemies);
  assert.equal(c.shots,shots);
  assert.equal(c.fx,fx);
  assert.equal(sentry.cooldown,0);
  env.partner.player.x=59;
  Combat.step(c,dt,env);
  assert.equal(sentry.cooldown,-dt);
});

test('the projectile box preserves anchor reach, circular hit tests and roster order',()=>{
  const c=Combat.create({w:96,h:96}),env=player(10,10);
  const corner=Combat.spawn(c,11,10.9,'warden');
  const first=Combat.spawn(c,10.1,11,'warden');
  const second=Combat.spawn(c,10.1,10,'guard');
  for(const e of c.enemies)e.frozen=1;
  c.shots.push({kind:'anchor',x:10,z:10,dx:1,dz:0,speed:6,range:1,travel:0,damage:5,slot:0});
  Combat.step(c,dt,env);
  assert.equal(corner.hp,corner.maxHp);
  assert.equal(first.hp,first.maxHp-5);
  assert.equal(second.hp,second.maxHp);
  assert.equal(c.shots.length,0);
});

test('a piercing shot skips its prior victim and removes casualties in the same turn',()=>{
  const c=Combat.create({w:96,h:96}),env=player(10,10);
  const first=Combat.spawn(c,10.1,10),second=Combat.spawn(c,10.2,10);
  first.frozen=second.frozen=1;
  second.hp=1;
  c.shots.push({kind:'bow',x:10,z:10,dx:1,dz:0,speed:12,range:1,travel:0,damage:10,slot:0,through:true});
  Combat.step(c,dt,env);
  assert.equal(first.hp,first.maxHp-10);
  assert.equal(second.hp,0);
  assert.deepEqual(c.enemies,[first]);
  assert.equal(c.shots.length,0);
});

test('a pursuit checks the predicted body path once and falls back when only the sight line fits',()=>{
  for(const blocked of [false,true]){
    const c=Combat.create({w:96,h:96}),env=player(25,20.05);
    const guard=Combat.spawn(c,20,20,'guard');
    guard.alert=1;
    guard.track={x:25,z:20,at:0,vx:0,vz:3,slot:0};
    const probes=new Set();
    env.solid=(x,z)=>{
      // Only the outer corners of the body reach this band.
      if(z<=21.9)return false;
      const key=x+','+z;
      assert(!probes.has(key),'duplicate path probe '+key);
      probes.add(key);
      return blocked
    };
    Combat.step(c,dt,env);
    assert(probes.size>0);
    assert(guard.x>20);
    assert(blocked ? guard.z<20.001 : guard.z>20.01);
  }
});
