'use strict';
const assert=require('node:assert/strict');
let ink;
require('./canvas-fixture.cjs')({
  fillRect(x,y,w,h){
    if(!ink)return;
    for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++)ink.push([i,j])
  }
});

const dt=1/60;
function shooter(weapon,ammo,z=6){
  return {weapon,bag:{[ammo]:3},player:{x:3,z,hp:100,dx:1,dz:0,inv:0},
    attack:true,aim:{x:8,z},solid:()=>false,drop(){},notify(){},sound(){}}
}
function shoot(weapon,ammo,target=false){
  const c=Combat.create({w:12,h:12}),env=shooter(weapon,ammo);
  if(target)Combat.spawn(c,7,6,'guard').frozen=1;
  env.attack=false;env.tap=true;
  Combat.step(c,dt,env);
  env.tap=false;
  if(target)for(let j=0;j<30&&c.shots.length;j++)Combat.step(c,dt,env);
  return c
}
const ctx=document.createElement('canvas').getContext('2d');
// Simulation time drives the charge. Holding never spends or auto-fires.
for(const weapon of ['bow','longbow','fanbow','crossbow','wildCrossbow']){
  const {charge}=World.attacks[weapon],spec=World.armory[weapon];
  for(const hz of [30,60,120]){
    const speeds=[];
    for(const ratio of [.25,.5,1,2]){
      const env=shooter(weapon,'ironArrow'),c=Combat.create({w:12,h:12});
      let wear=0;env.wearWeapon=()=>{wear++};
      const frames=Math.round(charge.seconds*ratio*hz);
      for(let n=0;n<frames;n++)Combat.step(c,1/hz,env);
      assert.equal(c.shots.length,0);assert.equal(env.bag.ironArrow,3);assert.equal(wear,0);
      if(ratio>1)assert.equal(c.hands[0].charge.level,1);
      assert.deepEqual(JSON.parse(JSON.stringify(c)),c);
      env.aim={x:3,z:9};env.attack=false;Combat.step(c,1/hz,env);
      assert.equal(c.shots.length,spec.pellets);assert.equal(wear,1);
      assert.equal(env.bag.ironArrow,3-spec.pellets);
      assert(!c.hands[0].charge);
      for(const s of c.shots){
        assert(s.dz>.9&&s.damage===spec.damage+10&&s.range===spec.reach);
        const fraction=Math.min(1,frames/hz/charge.seconds);
        assert(Math.abs(s.speed-spec.speed*(1+.6*fraction))<1e-7,weapon+' at '+hz+' Hz')
      }
      speeds.push(c.shots[0].speed);
      for(let n=0;n<2*hz;n++)Combat.step(c,1/hz,env);
      assert.equal(wear,1)
    }
    assert(speeds[0]<speeds[1]&&speeds[1]<speeds[2]&&speeds[2]===speeds[3])
  }
}
for(const reason of ['cancel','switch','copy','roll','death','floor']){
  const c=Combat.create({w:12,h:12}),env=shooter('bow','stoneArrow');
  env.weaponId=7;
  for(let i=0;i<60;i++)Combat.step(c,dt,env);
  assert.equal(c.hands[0].charge.level,1);
  env.attack=false;
  if(reason==='cancel')env.cancelAttack=true;
  if(reason==='switch')env.weapon='crossbow';
  if(reason==='copy')env.weaponId=8;
  if(reason==='roll')env.player.dash=.2;
  if(reason==='death')env.player.hp=0;
  if(reason==='floor')Combat.resetHands(c);
  Combat.step(c,dt,env);
  assert.equal(env.bag.stoneArrow,3,reason);
  assert(!c.hands[0].charge&&!c.shots.length,reason)
}
for(const [weapon,speed] of Object.entries({bow:12.075,fanbow:13.8,longbow:23,crossbow:17,wildCrossbow:19})){
  for(const ammo of ['stoneArrow','ironArrow']){
    const c=shoot(weapon,ammo),n=weapon==='fanbow'?3:1;
    assert.equal(c.shots.length,n);
    for(const s of c.shots){
      assert.equal(s.speed,speed);
      assert(Math.abs(s.travel-speed*dt)<1e-8)
    }
    const before=structuredClone(c),parts=[];
    Combat.eachArrow(c,o=>parts.push(o));
    assert.equal(parts.length,n*2);
    for(const o of parts)Combat.drawArrow(ctx,o,Iso.project,true);
    ink=[];
    Combat.drawFX(ctx,c,Iso.project,c.clock,undefined,undefined,undefined,true,true);
    assert.equal(ink.length,0,'sorted arrows, trails and release flashes must not repeat on the overlay');
    ink=null;
    assert.deepEqual(c,before)
  }
}
{
  const c=Combat.create({w:12,h:12}),env=shooter('gun','ammo'),parts=[],overlay=[];
  env.partner=shooter('bow','ironArrow',7);
  env.partner.attack=false;env.partner.tap=true;
  Combat.step(c,dt,env);
  Combat.eachArrow(c,o=>parts.push(o));
  assert.deepEqual(parts.map(o=>o.type||o.slot),[1,'flash']);
  Combat.drawFX(ctx,c,Iso.project,c.clock,f=>overlay.push(f.kind),undefined,undefined,false,true);
  assert.deepEqual(overlay,['shot','shot'],'only the other player’s bullet and muzzle flash stay on the overlay')
}
{
  const c=shoot('bow','stoneArrow',true),shown=[];
  assert.equal(c.shots.length,0);
  Combat.eachArrow(c,()=>assert.fail('an impact must not be hidden behind an enemy'));
  Combat.drawFX(ctx,c,Iso.project,c.clock,f=>shown.push(f.type),undefined,undefined,false,true);
  assert(shown.includes('spark')&&shown.includes('number'))
}

// Use the real scene sorter, projectile pixels and character mesh. The same
// shot switches sides with the camera, with no change to its world position.
const g=Game.create(document.createElement('canvas'));
assert(g.award({bow:1,stoneArrow:3}));
assert(g.bagOp({action:'equip',k:'bow'}));
g.start({...require('../maps/01-snowpost.json'),enemies:[]});
const [dx,dz]=Iso.movement(0,-1);
g.tick(dt,{attack:true,aim:{x:g.p.x+dx*5,z:g.p.z+dz*5}});
for(let i=1;i<5;i++)g.tick(dt,{});
assert.equal(g.run.c.shots.length,1);
const skin=Skins.draw,arrow=Combat.drawArrow;
let order,arrows,overlap;
Combat.drawArrow=(ctx,o,...args)=>{
  order.push(o.type||'arrow');
  ink=[];
  arrow(ctx,o,...args);
  arrows.push(...ink);
  ink=null
};
Skins.draw=(ctx,s,x,y,opt)=>{
  const pose=skin(ctx,s,x,y,opt);
  if(opt.weapon==='bow'){
    order.push('player');
    for(const [u,v] of arrows)overlap.add(pose.pick(u,v)?.[0])
  }
  return pose
};
for(const turn of [0,.25,2,2.25,3.2,4]){
  order=[];arrows=[];overlap=new Set();
  if(turn===4)g.s.minute=0; // The night renderer composites lit sprites through a scratch canvas.
  g.view.rotate(g,turn-Iso.turn);
  assert.equal(order.length,3);
  assert(order.includes('flash')&&order.includes('arrow'));
  const behind=Iso.project(dx,dz)[1]<0;
  assert.equal(order.indexOf('player'),behind?2:0,'camera-relative depth at turn '+turn);
  if(turn===0||turn===4)assert(overlap.has('head'),'arrow pixels pass under the head');
  if(turn===3.2)assert(overlap.has('body')&&overlap.has('leftHand'),'oblique view covers the torso and bow arm')
}
console.log('Arrow speeds, camera-relative occlusion, release flashes, trails and impact overlays passed.');
