'use strict';
const assert=require('node:assert/strict');
global.window=global;
require('../src/raster.js');
require('../src/attacks.js');
require('../src/world.js');
require('../src/damage.js');
require('../src/combat.js');

// The host advances both adventurers. Never substitute the host's gear when
// handling a guest projectile, an enemy strike, or an effect that outlives a cast.
const arena=()=>Combat.create({w:20,h:12});
function user(weapon,...items){
  const accessories={};
  items.forEach((k,i)=>{accessories['acc'+(i+1)]={k,quality:0,n:1,affixes:[]}});
  return {
    pack:{accessories},player:{x:2,z:3,dx:1,dz:0,hp:100,maxHp:100,mana:100,energy:60,inv:0},
    weapon,bag:{stoneArrow:10,ammo:8,knife:4,poisonKnife:4},aim:{x:11,z:3},
    solid:()=>false,sound(){},drop(){},notify(){}
  }
}
function affix(env,stat,value){
  const i=env.pack.accessories.acc1;
  i.quality=i.affixes.push({stat,value})
}
function step(c,env,n=1){
  for(let i=0;i<n;i++){
    for(const a of [env.player,env.partner?.player])if(a)a.inv=Math.max(0,a.inv-1/60);
    Combat.step(c,1/60,env)
  }
}
function target(c,x,z=3,kind='guard'){
  const foe=Combat.spawn(c,x,z,kind);
  foe.charge={skill:'wait',left:30,total:30,distance:1};
  return foe
}
function pulse(c,env,actor,damage){
  actor.inv=0;
  c.fx.push({type:'hazard',damage,x:actor.x,z:actor.z,radius:.1,life:.025,age:0});
  step(c,env)
}
for(const weapon of ['bow','crossbow'])for(const late of [false,true]){
  const c=arena(),env=user(weapon,'hunterRing');
  const foes=[4,6,8].map(x=>target(c,x));
  env.attack=true;
  step(c,env,Math.round(World.attacks[weapon].charge.seconds*60)+(late?60:0));
  env.attack=false;
  step(c,env,40);
  const d=World.armory[weapon].damage+World.arrows.stoneArrow;
  assert.deepEqual(foes.map(e=>e.maxHp-e.hp),[Math.round(d*1.8),0,0],weapon+' keeps full draw bonus but cannot pierce');
  assert.equal(env.bag.stoneArrow,9)
}
{
  const c=arena(),host=user('sword'),guest=host.partner=user('knife','climbClip','knifeBadge');
  host.player.z=7;
  affix(guest,'ranged',-5);affix(guest,'energy',8);
  Object.assign(guest.player,{clipTime:2,energy:99});
  const e=target(c,4);
  guest.attack=true;step(c,host);
  assert.equal(c.hands[1].cooldown,World.armory.knife.delay/1.25);
  step(c,host,10);
  assert.equal(e.maxHp-e.hp,18);
  assert.equal(guest.player.energy,99,'an old clip timer no longer refunds stamina');
  assert.equal(host.player.energy,60);
  guest.player.energy=40;
  step(c,host,20);
  assert.equal(guest.player.energy,40);
  assert.equal(guest.bag.knife,1)
}
{
  const c=arena(),env=user('poisonKnife','knifeBadge');
  env.attack=true;step(c,env);
  assert.equal(c.hands[0].cycle,World.armory.poisonKnife.delay/1.25);
  assert.equal(c.shots[0].poison,true)
}
function fireWithRolls(c,env,...rolls){
  const original=Math.random;
  let calls=0;
  try{
    Math.random=()=>rolls[calls++];
    step(c,env)
  }finally{Math.random=original}
  assert.equal(calls,rolls.length,'one roll per eligible knife')
}
for(const gear of [['knifeStrap','toxinBelt'],['knifeMaster','lethalBelt'],
  ['knifeMaster','knifeStrap','knifeBadge','toxinBelt','lethalBelt']]){
  const c=arena(),host=user('sword'),guest=host.partner=user('knife',...gear);
  const foes=[2.1,3,3.9].map(z=>target(c,7,z));
  guest.attack=true;guest.bag.knife=1;
  const rate=gear.includes('toxinBelt')?.3:.25;
  fireWithRolls(c,host,rate-.0001,rate,.8);
  assert.equal(guest.bag.knife,0);
  assert.equal(guest.bag.poisonKnife,4);
  assert.equal(host.bag.knife,4);
  assert.equal(c.hands[1].cycle,World.armory.knife.delay/(gear.includes('knifeBadge')?1.25:gear.includes('knifeMaster')?1.2:1));
  assert.deepEqual(c.shots.map(s=>s.weapon),['poisonKnife','knife','knife']);
  const [left,middle,right]=c.shots;
  assert.equal(middle.dz,0);
  assert(left.dz<0&&left.dz===-right.dz);
  assert(c.shots.every(s=>s.kind==='knife'&&s.slot===1&&s.volley===middle.volley));
  guest.attack=false;step(c,host,24);
  const side=gear.includes('knifeStrap')?11:10;
  assert.deepEqual(foes.map(e=>e.maxHp-e.hp),[side,19,side]);
  assert.deepEqual(foes.map(e=>e.poisonSlot),[1,undefined,undefined])
}
{
  const c=arena(),env=user('poisonKnife','knifeMaster','lethalBelt','toxinBelt');
  env.attack=true;
  fireWithRolls(c,env);
  assert.equal(env.bag.poisonKnife,3);
  assert.equal(env.bag.knife,4);
  assert.equal(c.shots.length,3);
  assert(c.shots.every(s=>s.poison&&s.weapon==='poisonKnife'));
  assert.equal(c.hands[0].cycle,World.armory.poisonKnife.delay/1.2)
}
for(const [weapon,gear,damage] of [
  ['knife',['lethalBelt'],27],['knife',['toxinBelt'],19],
  ['knife',['sampleVial','lethalBelt'],27],
  ['gun',['lethalBelt','knifeMaster','toxinBelt'],25],['gun',['sampleVial','lethalBelt'],30]
]){
  const c=arena(),env=user(weapon,...gear),e=target(c,4);
  Combat.poison(e,0);
  env.attack=true;fireWithRolls(c,env,...(weapon==='knife'?[.99]:[]));
  assert.equal(c.shots.length,1);
  assert.equal(c.hands[0].cycle,World.armory[weapon].delay);
  env.attack=false;step(c,env,11);
  assert.equal(e.maxHp-e.hp,damage)
}
// A different weapon id and damage, with only its fourth tag identifying it as a knife.
{
  const id='testDart';
  World.weaponTags[id]=['远程','冷兵器','单手','飞刀'];
  World.armory[id]={...World.armory.knife,damage:30,delay:.5};
  World.attacks[id]=AttackAnimations.resolve(id,World.weaponTags[id]);
  try{
    assert(World.isKnife(id));
    assert(!World.isKnife('dagger')&&!World.isKnife('anchor'));
    for(const gear of [['knifeBadge','knifeStrap','toxinBelt'],['knifeMaster','lethalBelt']]){
      const c=arena(),env=user(id,...gear),foes=[2.1,3,3.9].map(z=>target(c,7,z));
      Combat.poison(foes[2],0);
      env.bag[id]=2;env.attack=true;
      fireWithRolls(c,env,.05,.8,.7);
      assert.equal(env.bag[id],1);
      assert.equal(env.bag.knife,4);
      assert.equal(c.hands[0].cycle,.5/(gear.includes('knifeBadge')?1.25:1.2));
      assert.deepEqual(c.shots.map(s=>s.weapon),['poisonKnife',id,id]);
      env.attack=false;step(c,env,24);
      assert.equal(foes[0].poisonSlot,0);
      assert.deepEqual(foes.map(e=>e.maxHp-e.hp),gear.includes('lethalBelt')?[15,30,21]:[18,30,18])
    }
  }finally{
    delete World.weaponTags[id];delete World.armory[id];delete World.attacks[id]
  }
}
for(const watch of [false,true]){
  const c=arena(),env=user('saber',...(watch?['slowWatch']:[]));
  env.attack=true;step(c,env);env.attack=false;step(c,env,13);
  assert.equal(c.fx.some(f=>f.type==='afterimage'),watch);
  for(let n=18;n>0;n--){env.player.dash=n/60;step(c,env)}
  env.player.dash=0;
  step(c,env,48);
  env.attack=true;step(c,env);
  assert.equal(c.hands[0].combo,0,'a roll resets the combo with or without a watch');
  env.attack=false;step(c,env,120);
  env.player.dash=.2;step(c,env);env.player.dash=0;
  env.attack=true;step(c,env);
  assert.equal(c.hands[0].combo,0,'a later roll cannot resurrect an expired combo')
}
{
  const c=arena(),env=user('sword','captainTassel');
  const e=target(c,3);e.frozen=12;e.hp=e.maxHp=1000;
  affix(env,'melee',5);affix(env,'haste',3);
  env.attack=true;
  const hits=[];
  for(let frame=0;frame<210&&hits.length<7;frame++){
    const before=e.hp;step(c,env);
    if(before!==e.hp)hits.push(before-e.hp)
  }
  assert.deepEqual(hits,[25,26,28,29,30,31,31]);
  assert.equal(c.hands[0].tassel,5);
  env.attack=false;step(c,env,130);
  const before=e.hp;
  env.attack=true;step(c,env,18);
  assert.equal(before-e.hp,25,'two idle seconds clear the bonus')
}
{
  const c=arena(),env=user('gun','beaconLens');
  c.hands[0].drift=.2;env.attack=true;step(c,env);
  assert.equal(c.shots[0].damage,50);
  assert.equal(c.shots[0].dz,0);
  assert.equal(c.hands[0].drift,0);
  step(c,env,16);
  assert.equal(c.shots.at(-1).damage,25);
  env.attack=false;step(c,env,179);
  env.attack=true;step(c,env);
  assert.equal(c.shots.at(-1).damage,50)
}
{
  const c=arena(),env=user('staff','frostPupil','luxPendant');
  affix(env,'magic',5);
  // The pupil is independent of a spell cast and the equipped staff.
  env.spell='barrier';
  assert.equal(Combat.spellCost('barrier',env.pack),25.6);
  env.attack=true;step(c,env);
  assert.equal(env.player.mana,74.4);
  assert.equal(env.player.frostMana,undefined);
  env.attack=false;
  const first=target(c,4),near=target(c,4,4.8,'warden'),far=target(c,4,7);
  step(c,env,11);
  assert.equal(first.maxHp-first.hp,19);
  assert(first.frozen>.8&&first.frozen<=1);
  assert(!near.frozen);
  assert(!far.frozen);
  assert.equal(env.player.mana,74.4)
}
{
  const c=arena(),host=user('sword'),guest=host.partner=user('staff','pocketHeater','brokenCuffs');
  guest.player.z=6;guest.player.hp=35;
  const p=guest.player,e=target(c,3.3,6),far=target(c,5.5,6);
  World.addWard(p,'pinWard',8);World.addWard(p,'ticketWard',12);p.shield=5;
  pulse(c,host,p,15);
  assert.deepEqual([p.hp,p.ticketWard,p.pinWard,p.shield],[35,0,5,5]);
  assert.equal(e.maxHp-e.hp,20,'even a fully shielded hit releases the shockwave');
  pulse(c,host,p,10);
  assert.equal(p.hp,35);
  pulse(c,host,p,10);
  assert.equal(p.hp,25);
  assert.equal(e.maxHp-e.hp,20);assert.equal(far.hp,far.maxHp);
  assert(p.cuffsCd>4.9);
  assert.equal(host.player.cuffsCd,undefined);
  step(c,host,301);
  assert.equal(p.hp,27);
  assert(e.x>3.3,'shockwave pushes living targets back');
  pulse(c,host,p,10);pulse(c,host,p,10);
  assert.equal(e.maxHp-e.hp,40);
  assert.equal(p.hp,7)
}
{
  const c=arena(),env=user('sword','pocketHeater'),p=env.player;
  p.hp=31;Combat.poison(p);Combat.tickPoison(p,1,c,undefined,env.pack);
  assert.equal(p.hp,26);
  Combat.tickAccessories(null,env,1);
  assert.equal(p.hp,26);
  Combat.tickAccessories(null,env,1);
  assert.equal(p.hp,27,'passive healing continues outside combat');
  p.hp=0;step(c,env,80);
  assert.equal(p.hp,0,'the heater never revives a teammate')
}
{
  const c=arena(),host=user('sword'),guest=host.partner=user('gun','rescueWhistle');
  const resident={x:2,z:4,dx:1,dz:0,hp:70,maxHp:70,inv:0};
  host.allies=[resident];guest.player.z=7;
  pulse(c,host,resident,20);assert.equal(resident.hp,60);
  pulse(c,host,host.player,20);assert.equal(host.player.hp,80);
  host.pack=guest.pack;resident.inv=0;pulse(c,host,resident,20);
  assert.equal(resident.hp,50,'two whistles do not quarter incoming damage')
}
for(const cause of ['tick','direct','teammate'])for(const gear of ['sampleVial','lethalBelt']){
  const c=arena(),host=user('sword'),guest=host.partner=user('poisonKnife',gear);
  host.player.z=8;
  const e=target(c,4),near=target(c,4,5),far=target(c,4,5.01);
  e.frozen=4;
  guest.attack=true;step(c,host,12);
  assert.equal(e.poisonSlot,1);
  assert.equal(e.maxHp-e.hp,19);
  guest.attack=false;
  if(cause==='tick'){
    e.hp=5;e.poisonTicks=1;
    step(c,host,60)
  }else if(cause==='teammate'){
    e.hp=1;
    Object.assign(host.player,{x:3,z:3});host.attack=true;
    step(c,host,18)
  }else{
    guest.attack=true;step(c,host,19);
    assert.equal(e.maxHp-e.hp,19+(gear==='lethalBelt'?27:23));
    e.hp=1;step(c,host,19)
  }
  assert.equal(e.hp,0);
  assert.equal(near.poisonTicks,5,cause+' death infects neighbours');
  assert.equal(near.poisonSlot,1);
  assert(!far.poisonTicks)
}
function coopPair(){
  const {tab,link}=require('./coop-fixture.cjs');
  const map={...require('../maps/01-snowpost.json'),enemies:[]};
  const a=tab(new Map(),{maps:[map]}),b=tab(new Map(),{maps:[map]});
  return {map,h:a.g,v:b.g,connect:()=>link(a,b)}
}
{
  const {map,h,v,connect}=coopPair();
  assert(v.award({rescueWhistle:1,elixir:1}));
  assert(v.bagOp({action:'wear',slot:'acc1',id:v.pack().items.find(i=>i.k==='rescueWhistle').id}));
  const {host,guest,flush}=connect();
  h.start(map);flush();
  const ally={...h.p,hp:20,maxHp:70,characterId:1};
  h.run.allies.push(ally);h.p.hp=20;h.peer.hp=60;
  const dose=v.pack().items.find(i=>i.k==='elixir');
  v.bagOp({action:'drink',k:'elixir',id:dose.id});flush();assert.equal(h.peer.itemUse.k,'elixir');
  for(let i=0;i<260;i++){
    guest(1/60,{});flush();h.tick(1/60,{});host(1/60,{});flush()
  }
  assert.equal(h.peer.hp,100);assert.equal(h.p.hp,40);
  assert.equal(ally.hp,40,'only actual self-healing is shared with the escort');
  assert.equal(v.p.hp,100)
}
{
  // The last high quality knife is free in practice. On a voyage the host
  // snapshots its damage before the guest switches away from the empty stack.
  const {map,h,v,connect}=coopPair();
  assert(v.award({knifeMaster:1}));
  assert(v.bagOp({action:'wear',slot:'acc1',id:v.pack().items.find(i=>i.k==='knifeMaster').id}));
  assert(v.award({knife:1},{},false,4));
  assert(v.bagOp({action:'equip',k:'knife'}));
  v.tick(1/60,{attack:true,aim:{x:0,z:5}});
  assert.equal(v.practice.shots.length,3);
  assert.equal(v.own.bag.knife,1);
  const {host,guest,flush}=connect();
  h.start(map);flush();
  guest(.06,{tap:true,attack:true,aim:{x:h.peer.x,z:h.peer.z-5}});flush();
  h.tick(1/60,{});host(.06,{});flush();
  for(const g of [h,v]){
    const shots=g.run.c.shots;
    assert.equal(shots.length,3);
    assert(shots.every(s=>s.slot===1));
    assert.deepEqual(Array.from(shots,s=>s.damage),[29,57,29])
  }
  assert.equal(v.own.bag.knife,0)
}
{
  // Cross the real co-op boundary with a full set of worn accessories.
  const {map,h,v,connect}=coopPair();
  const gear=['beaconLens','pocketHeater','mageSeal','luxPendant','nursePin','climbClip'];
  for(const [i,k] of gear.entries()){
    assert(v.award({[k]:1}));
    assert(v.bagOp({action:'wear',slot:'acc'+(i+1),id:v.pack().items.find(item=>item.k===k).id}))
  }
  assert(v.award({gun:1,ammo:5}));
  assert(v.bagOp({action:'equip',k:'gun'}));
  const {host,guest,flush}=connect();
  h.start(map);flush();
  const advance=input=>{
    guest(1/60,input);flush();h.tick(1/60,{});host(1/60,{});flush()
  };
  advance({tap:true,aim:{x:h.peer.x,z:h.peer.z-4}});
  for(let n=0;n<8;n++)advance({});
  for(const g of [h,v])assert.equal(g.run.c.shots[0].damage,50,'the host resolves the guest lens');
  h.peer.hp=90;v.heal();flush();
  for(let n=0;n<60;n++)advance({});
  assert.equal(h.peer.hp,100);assert.equal(h.peer.ward,5);
  for(let n=0;n<190;n++)advance({}); // allow the final dose to reach the guest
  assert.equal(h.peer.ward,49);assert.equal(v.p.ward,49);
  assert(!h.p.ward&&h.p.hp===100);
  h.peer.mana=h.p.mana=0;
  advance({dash:true});
  for(let n=0;n<59;n++)advance({});
  assert(Math.abs(h.peer.mana-4.6)<1e-6&&Math.abs(h.p.mana-4)<1e-6);
  assert(Math.abs(h.peer.energy-(100-24+59*18/60))<1e-6,'guest pays 24 stamina when rolling');
  assert.equal(h.p.energy,100);
  assert.deepEqual(Object.values(v.pack().accessories).map(i=>i.k),gear)
}
console.log('Accessory combat, roll chains, wards, co-op, spell costs and poison propagation passed.');
