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
    player:actor(x,z), weapon:'sword', job:'scout', level:0, bag:{ammo:2}, attack:false,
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

// Two independent attack timers and ammo counters, no friendly fire.
{
  const c=arena(), host=user(1,3), guest=user(7,3);
  host.partner=guest;
  host.attack=guest.attack=true;
  guest.weapon='gun'; guest.job='gunner';
  guest.aim={x:7,z:5};
  Combat.spawn(c,2,3);
  Combat.spawn(c,7,5,'drone');
  run(c,host,15);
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
for(const weapon of ['sword','gun','bow']) {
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
    run(c,host,900);
    assert(World.dist(host.friend,host.player)<1, map.id+' escort route failed');
  }
}
console.log('Combat, co-op, collisions and both escort routes passed.');
