'use strict';
const assert=require('node:assert/strict');
global.window=global;
global.innerWidth=1280;global.innerHeight=780;
const pixels=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)});
global.ImageData=class{constructor(w,h){Object.assign(this,pixels(w,h))}};
let ink;
global.document={createElement(){
  const c={width:100,height:100};
  const gradient=()=>({addColorStop(){}});
  const ctx=new Proxy({canvas:c,globalAlpha:1,measureText:t=>({width:t.length*8}),
    createImageData:pixels,getImageData:(x,y,w,h)=>pixels(w,h),
    createLinearGradient:gradient,createRadialGradient:gradient,
    fillRect(x,y,w,h){
      if(!ink)return;
      for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++)ink.push([i,j])
    }},{get:(o,k)=>k in o?o[k]:()=>{}});
  c.getContext=()=>ctx;
  c.getBoundingClientRect=()=>({left:0,top:0,width:c.width,height:c.height});
  return c
}};
Object.defineProperty(global,'localStorage',{value:{getItem(){return null},setItem(){}}});
global.Sound={play(){},scene(){}};
for(const file of 'raster buildings nature icons skins world inventory item-models vision carry ground impact reefs render machines combat game'.split(' '))require('../src/'+file+'.js');

const dt=1/60;
function shooter(weapon,ammo,z=6){
  return {weapon,bag:{[ammo]:3},player:{x:3,z,hp:100,dx:1,dz:0,inv:0},
    attack:true,aim:{x:8,z},solid:()=>false,drop(){},notify(){},sound(){}}
}
function shoot(weapon,ammo,target=false){
  const c=Combat.create({w:12,h:12}),env=shooter(weapon,ammo);
  if(target)Combat.spawn(c,7,6,'guard').frozen=1;
  Combat.step(c,dt,env);
  env.attack=false;
  if(target)for(let j=0;j<30&&c.shots.length;j++)Combat.step(c,dt,env);
  return c
}
const ctx=document.createElement('canvas').getContext('2d');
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
