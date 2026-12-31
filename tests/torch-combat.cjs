'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./game-fixture.cjs').install();

const arena=()=>Combat.create({w:16,h:12});
function player(weapon='torch'){
  return {weapon,weaponId:1,player:{x:2,z:5,y:0,hp:100,maxHp:100,dx:1,dz:0,mana:0},
    aim:{x:7,z:5},pack:{accessories:{}},bag:{},solid:()=>false,sound(){},drop(){},notify(){}}
}
function target(c,x=3,z=5){
  return Object.assign(Combat.spawn(c,x,z,'guard'),{frozen:20,hp:500,maxHp:500})
}
function step(c,env,frames=1){
  for(let i=0;i<frames;i++)Combat.step(c,.01,env)
}
function hit(c,env,e,attacker=env,key='tap'){
  attacker[key]=true;step(c,env);attacker[key]=false;
  for(let i=0;i<50&&!e.burn;i++)step(c,env);
  assert.ok(e.burn)
}
const numbers=c=>c.fx.filter(f=>f.type==='number').map(f=>[f.damageType,f.damage]);

test('a torch lands one physical hit, then four magic ticks even after the torch is put away',()=>{
  const c=arena(),env=player(),e=target(c),wear=[];
  env.wearWeapon=(k,id)=>wear.push([k,id]);
  hit(c,env,e);
  assert.deepEqual(numbers(c),[['physical',16]]);
  assert.equal(WeaponDamage.typeOf('burn'),'spell');
  env.weapon='unarmed';
  for(let i=0;i<4;i++){
    step(c,env,99);
    assert.equal(e.maxHp-e.hp,16+i*6);
    step(c,env);
    assert.deepEqual(numbers(c),[['spell',6]]);
    assert.equal(c.fx.find(f=>f.type==='number').kind,'burn')
  }
  assert.ok(!e.burn);
  step(c,env,100);
  assert.equal(e.maxHp-e.hp,40);
  assert.equal(env.player.mana,0);
  assert.deepEqual(wear,[['torch',1]])
});

test('torch inspection and actual damage agree for magic, melee and quality after saving mid-burn',()=>{
  for(const [quality,stat,physical,burn] of [[0,'magic',16,25],[0,'physical',17,24],[0,'melee',17,24],[2,'magic',24,38]]){
    let c=arena();
    const env=player(),copy={k:'torch',quality};
    env.pack.accessories.acc1={k:'runShoes',affixes:[{stat,value:5}]};
    env.damageBonus=()=>Inventory.damageBonus(copy);
    const {lines,conditions}=WeaponDamage.describe('torch',{pack:env.pack,copy});
    assert.deepEqual(lines.map(l=>[l.type,parseInt(l.value)]),[['physical',physical],['spell',burn]]);
    assert.match(lines[1].label,/燃烧/);
    assert.match(conditions.join(' '),/刷新.*不叠加/);
    hit(c,env,target(c));
    assert.deepEqual(numbers(c),[['physical',physical]]);
    env.pack.accessories={};
    step(c,env,150);
    c=JSON.parse(JSON.stringify(c));
    step(c,env,250);
    assert.equal(c.enemies[0].hp,500-physical-burn);
    assert.ok(!c.enemies[0].burn)
  }
});

test('repeated attacks refresh one burn without delaying its next tick or stacking extra ticks',()=>{
  const c=arena(),env=player(),e=target(c);
  let strikes=0;
  env.wearWeapon=()=>{strikes++};
  env.attack=true;
  step(c,env,250);
  assert.ok(strikes>=4);
  assert.equal(e.maxHp-e.hp,16*strikes+12);
  assert.equal(e.burn.ticks,4);
  env.attack=false;
  step(c,env,450);
  assert.equal(e.maxHp-e.hp,16*strikes+36);
  assert.ok(!e.burn)
});

test('a coated offhand torch lights every contacted enemy once and respects walls',()=>{
  const c=arena(),env=player('sword'),wear=[];
  env.offhand='torch';env.offhandId=7;
  env.useCoating=(k,id)=>k==='torch'&&id===7;
  env.wearWeapon=(k,id)=>wear.push([k,id]);
  env.solid=x=>x>=3.3;
  const left=target(c,3,4.8),right=target(c,3,5.2),behind=target(c,3.55);
  hit(c,env,left,env,'altTap');
  step(c,env,120);
  for(const e of [left,right]){
    assert.ok(e.burn&&e.poisonTicks);
    assert.equal(e.maxHp-e.hp,16+6+5)
  }
  assert.deepEqual(wear,[['torch',7]]);
  assert.equal(behind.hp,behind.maxHp);
  assert.ok(!behind.burn&&!behind.poisonTicks)
});

test('a guest burn credits one kill and spreads the host’s existing poison on death',()=>{
  const c=arena(),host=player('sword'),guest=host.partner=player(),kills=[];
  host.pack.accessories.acc1={k:'sampleVial',affixes:[]};
  host.drop=()=>assert.fail('the host did not land the finishing hit');
  guest.drop=(...args)=>kills.push(args);
  const e=target(c),near=target(c,4.7);
  e.hp=22;
  hit(c,host,e,guest);
  assert.equal(e.burn.slot,1);
  Combat.poison(e,0);
  step(c,host,101);
  assert.equal(e.hp,0);
  assert.equal(near.poisonSlot,0);
  assert.ok(!near.burn);
  assert.equal(c.enemies.length,1);
  step(c,host,400);
  assert.equal(kills.length,1);
  assert.equal(kills[0][4],e.id)
});
