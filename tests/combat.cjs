'use strict';
// Run with node tests/combat.cjs. No DOM, assets or network required.
const assert = require('node:assert/strict');
global.window = global;
require('../src/raster.js');
require('../src/world.js');
require('../src/combat.js');

const actor = (x,z) => ({x,z,hp:100,maxHp:100,dx:1,dz:0,inv:0});
function user(x,z) {
  return {
    player:actor(x,z), weapon:'sword', level:0, bag:{ammo:2}, attack:false,
    solid:(x,z)=>x<-.5 || z<-.5 || x>=9.5 || z>=9.5,
    drops:[], sounds:[], notes:[],
    drop(x,z,loot){ this.drops.push(loot); },
    sound(id){ this.sounds.push(id); },
    notify(message){ this.notes.push(message); }
  };
}
const arena=()=>Combat.create({w:10,h:10});
function run(c,env,frames=1) {
  for(let i=0;i<frames;i++) {
    for(const a of [env.player,env.partner?.player]) if(a) a.inv=Math.max(0,a.inv-1/60);
    Combat.step(c,1/60,env);
    for(const a of [...c.enemies,env.friend].filter(Boolean)) {
      assert(Number.isFinite(a.x) && Number.isFinite(a.z));
      assert(!env.solid(a.x,a.z), 'solid cell entered');
    }
  }
}

for(const [spell,cost,damage] of [['fireball',14,[42,26,0,0]],['frost',18,[28,0,0,0]],['lightning',24,[34,34,34,0]]]){
  const c=arena(),env=user(1,2);
  env.weapon='staff';env.spell=spell;env.attack=true;
  const targets=[2,3,5,7].map(z=>Combat.spawn(c,4,z,'guard'));
  for(const e of targets)e.charge={left:3,total:3,distance:3};
  env.player.energy=7;env.player.mana=cost-1;run(c,env);
  assert.equal(c.shots.length,0);
  env.player.mana=cost;run(c,env);
  assert.equal(env.player.mana,0);assert.equal(env.player.energy,7);
  env.attack=false;run(c,env,23);
  assert.deepEqual(targets.map(e=>134-e.hp),damage);
  if(spell==='frost'){
    const left=targets[0].charge.left;run(c,env,16);
    assert.equal(targets[0].charge.left,left);
    run(c,env,60);assert(targets[0].charge.left<left);
  }
}
for(const spell of ['wisp','sentinel','slime']){
  const c=arena(),env=user(2,3);
  env.weapon='magicBook';env.spell=spell;env.attack=true;env.player.mana=100;
  const enemy=Combat.spawn(c,5,3,'guard');
  enemy.charge={left:30,total:30,distance:3};
  run(c,env,30);
  assert.equal(c.summons.length,1);assert(enemy.hp<134);
  env.player.x=1;run(c,env,90);
  assert.equal(env.player.mana,100-Combat.magic[spell].cost);
  assert.equal(c.summons[0].x===2,spell==='sentinel');
  env.attack=false;run(c,env,1100);assert.equal(c.summons.length,0);
}
{
  const c=arena(),env=user(1,1),mate=env.partner=user(2,1);
  env.weapon='staff';env.spell='mend';env.attack=true;env.player.mana=100;
  env.player.hp=50;mate.player.hp=70;env.friend=actor(1,2);env.friend.hp=0;
  run(c,env);
  assert.equal(env.player.hp,85);assert.equal(mate.player.hp,100);
  assert.equal(env.friend.hp,0);assert.equal(env.player.mana,75);
  env.attack=false;run(c,env,75);
  env.spell='barrier';env.attack=true;run(c,env);
  assert.equal(env.player.shield,40);assert.equal(mate.player.shield,40);
  assert.equal(env.player.mana,43);
  const e=Combat.spawn(c,1,2);e.dx=0;e.dz=-1;e.charge={left:.01,total:.01,distance:1};
  run(c,env);assert.equal(env.player.shield,31);assert.equal(env.player.hp,85);
}
// A fixed formation makes it possible to test the exact area and number
// of hits without enemy pursuit moving anyone into the next stroke.
{
  const c=arena(),host=user(4,4);
  host.aim={x:4,z:5.4};
  host.attack=true;
  host.solid=(x,z)=>x>2.9&&x<3.35;
  const targets=[[4,5.4],[5.35,4.35],[4,2.7],[4,5.93],[2.7,4]].map(([x,z])=>{
    const e=Combat.spawn(c,x,z,'guard');
    e.charge={left:10,total:10,distance:1};
    return e
  });
  const hp=()=>targets.map(e=>e.hp);
  run(c,host,4);
  assert.deepEqual(hp(),[134,134,134,134,134],'no contact during wind-up');
  run(c,host,15);
  assert.deepEqual(hp(),[110,110,134,134,134],'the sweep hits the front and flank');
  run(c,host,22);
  assert.deepEqual(hp(),[81,110,134,105,134],'the cleave is narrow and reaches farther');
  run(c,host,14);
  host.attack=false;
  run(c,host,27);
  assert.deepEqual(hp(),[45,74,98,69,134],'one spin hit per target, never through a wall');
  assert.deepEqual(host.sounds.filter(k=>['slash','cleave','spin'].includes(k)),['slash','cleave','spin']);
  assert.equal(host.player.attack,0);
  run(c,host,40);
  host.attack=true;run(c,host);
  assert.equal(c.hands[0].combo,0,'pause resets the chain')
}
{
  const c=arena(),host=user(4,4),guest=user(7,7);
  host.partner=guest;
  function tap(){host.attack=true;run(c,host);host.attack=false}
  tap();run(c,host,7);tap();run(c,host,20);
  assert.equal(c.hands[0].combo,1,'a second press during cooldown is buffered');
  guest.attack=true;
  tap();run(c,host,18);
  assert.equal(c.hands[0].combo,2);
  assert.equal(c.hands[1].combo,0);
  guest.attack=false;run(c,host,40);
  assert.deepEqual(host.sounds,['slash','cleave','spin']);
  assert.deepEqual(guest.sounds,['slash']);
  assert(!c.fx.some(f=>f.type==='spark'),'empty swings do not generate impact effects')
}
// One trigger, one set of projectiles or one contact per melee target.
for(const [weapon,a] of Object.entries(World.armory)){
  const c=arena(),env=user(3,4);
  env.attack=true;env.weapon=weapon;env.aim={x:7,z:4};
  let push=0;
  env.recoil=x=>push+=x;
  if(a.branch==='弓弩')env.bag.stoneArrow=a.pellets;
  if(a.ammo==='shell')env.bag.shell=1;
  if(a.motion){
    const e=Combat.spawn(c,4.14,4,'guard');
    e.charge={left:10,total:10,distance:3};
    run(c,env);env.attack=false;run(c,env,80);
    assert.equal(e.maxHp-e.hp,a.damage,weapon);
  }else{
    run(c,env);
    assert.equal(c.shots.length,a.pellets);
    assert.equal(new Set(c.shots.map(s=>s.dz)).size,a.pellets);
    assert.equal(c.shots[(a.pellets-1)/2].dz,0);
    assert.equal(env.bag.ammo,a.ammo==='ammo'?1:2);
    if(a.ammo==='shell')assert.equal(env.bag.shell,0);
    if(a.branch==='弓弩')assert.equal(env.bag.stoneArrow,0);
    assert.equal(push+a.kick,0);
  }
}
{
  const c=arena(),env=user(1,4);
  env.weapon='carbine';env.bag.ammo=20;env.attack=true;
  run(c,env);
  const initial=c.hands[0].drift;
  run(c,env,9);
  assert(c.shots.at(-1).dz>0&&c.hands[0].drift>initial);
  assert.equal(c.hands[1].drift,0);
  env.attack=false;run(c,env,120);
  assert(c.hands[0].drift<.001&&c.hands[0].kick<.001);
}
// Empty bows cannot even start a shot. Gun ammunition and a sword do not substitute.
for(const [weapon,spec] of Object.entries(World.armory)){
  if(spec.branch!=='弓弩')continue;
  const c=arena(),env=user(1,4);
  env.weapon=weapon;env.bag.sword=1;env.attack=true;
  run(c,env,90);
  assert.equal(c.weapon,weapon);
  assert.equal(env.player.attack,0);assert.equal(c.shots.length,0);
  assert.equal(env.sounds.length,0);assert.equal(env.notes.length,1);
  env.bag.ironArrow=spec.pellets;
  run(c,env);assert.equal(c.shots.length,spec.pellets);assert.equal(env.bag.ironArrow,0);
  assert(c.shots.every(shot=>shot.damage===spec.damage+10));
  run(c,env,90);assert.equal(c.shots.length,0);assert.equal(env.sounds.length,1);
}
// A short volley neither spends a partial load nor starts the cooldown.
for(const [ironArrow,stoneArrow] of [[0,1],[1,0],[1,1],[2,0],[0,2]]){
  const c=arena(),env=user(1,4);
  Object.assign(env,{attack:true,weapon:'fanbow',bag:{ironArrow,stoneArrow}});
  run(c,env,60);
  assert.deepEqual(env.bag,{ironArrow,stoneArrow});
  assert.equal(env.player.attack,0);assert.equal(c.shots.length,0);
  assert.equal(env.sounds.length,0);assert.equal(env.notes.length,1);
  env.bag.stoneArrow=3-ironArrow;
  run(c,env);
  assert.equal(c.shots.length,3);assert.equal(env.sounds.length,1);
  assert.deepEqual(env.bag,{ironArrow:0,stoneArrow:0});
  const bonuses=c.shots.map(shot=>shot.damage-World.armory.fanbow.damage);
  assert.equal(bonuses.filter(b=>b===10).length,ironArrow);
  assert.equal(bonuses.filter(b=>b===4).length,3-ironArrow);
  assert.equal(bonuses[1],ironArrow?10:4)
}
{
  const c=arena(),env=user(1,4);
  env.weapon='shotgun';env.attack=true;
  run(c,env);assert.equal(c.shots.length,0);assert.equal(env.bag.ammo,2);
}
// A jab hits only the nearby target in front, even with sword upgrades.
for(const weapon of ['unarmed','gun']){
  const c=arena(),env=user(4,4);
  Object.assign(env,{weapon,level:3,meleeBonus:5,bag:{ammo:0},attack:true,aim:{x:5,z:4}});
  const near=Combat.spawn(c,5,4),far=Combat.spawn(c,5.65,4),behind=Combat.spawn(c,3,4);
  run(c,env,12);
  assert.equal(c.weapon,'unarmed');
  assert.equal(near.hp,near.maxHp-12);
  assert.equal(far.hp,far.maxHp);assert.equal(behind.hp,behind.maxHp);
  assert(env.sounds.includes('punch'));
  assert.equal(c.shots.length,0);
  run(c,env,9);
  assert.equal(env.sounds.filter(k=>k==='punch').length,2)
}

// Two independent attack timers and ammo counters, no friendly fire.
{
  const c=arena(), host=user(1,3), guest=user(7,3);
  host.partner=guest;
  host.attack=guest.attack=true;
  guest.weapon='gun';
  guest.bag.sword=1;
  guest.aim={x:7,z:5};
  Combat.spawn(c,2,3);
  Combat.spawn(c,7,5,'drone');
  run(c,host,18);
  assert.equal(host.player.dx,1);
  assert.equal(guest.player.dz,1);
  assert.equal(host.bag.ammo,2);
  assert.equal(guest.bag.ammo,0);
  assert.equal(host.sounds.filter(k=>k==='slash').length,1);
  assert.equal(guest.sounds.filter(k=>k==='shot').length,2);
  // The host can pass this state to the guest renderer without special codecs.
  assert.deepEqual(JSON.parse(JSON.stringify(c)),c);
  run(c,host,45);
  assert.equal(c.weapon2,'sword');
  assert.equal(guest.notes.length,1);
  assert.equal(c.enemies.length,0);
  assert.equal(host.drops.length+guest.drops.length,2);
  assert.equal(host.player.hp+guest.player.hp,200);
}

// NPC follows the living player. A downed player cannot spend ammo or attack.
{
  const c=arena(), host=user(2,2), guest=user(7,7);
  host.partner=guest;
  host.friend=actor(1,1);
  host.player.hp=0; host.weapon='gun'; host.attack=true;
  host.solid=(x,z)=>Math.round(x)===4 && Math.round(z)!==1;
  run(c,host,360);
  assert.equal(host.bag.ammo,2);
  assert(World.dist(host.friend,guest.player)<1);
  Combat.spawn(c,7,6);
  run(c,host,120);
  assert(guest.player.hp<100);
  assert.equal(host.player.hp,0);
}

// Closed-room contents and heroes on the other side of a wall cannot be hit.
for(const weapon of ['sword','unarmed',...Object.keys(World.armory)]) {
  const c=arena(), host=user(2.2,3);
  host.solid=(x,z)=>Math.round(x)===3;
  host.attack=true; host.weapon=weapon;
  const e=Combat.spawn(c,3.8,3,'guard');
  run(c,host,120);
  assert.equal(e.hp,e.maxHp);
  assert.equal(host.player.hp,100);
}
{
  const c=arena(), host=user(4,5);
  host.player.inv=2;
  Combat.spawn(c,4,4,'guard');
  run(c,host,110);
  assert.equal(host.player.hp,100);
  run(c,host,150);
  assert(host.player.hp<100);
}
{
  const c=arena(), host=user(0,0);
  host.friend=actor(7,8); host.friend.hp=4;
  host.solid=(x,z)=>Math.round(x)===3;
  Combat.spawn(c,7,8,'guard');
  run(c,host,120);
  assert.equal(host.friend.hp,0);
}

// On both static maps, the friend can travel through the open one-cell door
// to the locked crate, through the same door again, and on to extraction.
for(const map of [require('../maps/01-snowpost.json'),require('../maps/02-tideport.json')]) {
  const world=World.raid(map), friend=world.objects.find(o=>o.kind==='friend');
  const box=world.objects.find(o=>o.kind==='crate' && (o.loot.lens || o.loot.blueprint));
  const c=Combat.create({...map,enemies:[]}), host=user(box.x,box.z);
  host.solid=world.solid; host.friend=actor(friend.x,friend.z);
  run(c,host,90);
  assert(World.dist(host.friend,host.player)>1);
  world.objects.find(o=>o.kind==='door').open=true;
  for(const [x,z] of [[box.x,box.z],map.spawn,map.exit]) {
    Object.assign(host.player,{x,z});
    // Scale the travel budget with the expedition dimensions. Keep the
    // same final distance requirement at all three waypoints.
    run(c,host,Math.max(900,Math.ceil((map.w+map.h)*12)));
    assert(World.dist(host.friend,host.player)<1, map.id+' escort route failed');
  }
}
console.log('Combat, co-op, collisions and both escort routes passed.');
