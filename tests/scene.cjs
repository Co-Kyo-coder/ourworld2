'use strict';
// Exercise the real projection, rasterizers and game state. The canvas sink
// accepts draw calls without a browser, and storage always starts empty.
const assert=require('node:assert/strict');
global.window=global;
global.innerWidth=1280;global.innerHeight=780;
const motion={matches:false};
global.matchMedia=()=>motion;
const pixels=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)});
global.ImageData=class{constructor(w,h){Object.assign(this,pixels(w,h))}};
global.document={createElement(){
  const c={width:100,height:100,toDataURL(){return ''}};
  const gradient=()=>({addColorStop(){}});
  const ctx=new Proxy({canvas:c,globalAlpha:1,measureText:t=>({width:t.length*8}),
    createImageData:pixels,getImageData:(x,y,w,h)=>pixels(w,h),
    createLinearGradient:gradient,createRadialGradient:gradient},
    {get:(o,k)=>k in o?o[k]:()=>{}});
  c.getContext=()=>ctx;
  c.getBoundingClientRect=()=>({left:0,top:0,width:c.width,height:c.height});
  return c
}};
Object.defineProperty(global,'localStorage',{value:{getItem(){return null},setItem(){}}});
const sounds=[];
global.Sound={play(id){sounds.push(id)},scene(){}};
for(const file of 'raster buildings nature icons skins world inventory item-models vision carry ground impact reefs render machines combat game'.split(' '))require('../src/'+file+'.js');
const map={...require('../maps/01-snowpost.json'),enemies:[]};
const g=Game.create(document.createElement('canvas')),v=g.view;
const renders=[],items=[],depict=Skins.draw,show=ItemModels.draw;
Skins.draw=(ctx,skin,x,y,opt)=>{renders.push(opt);return depict(ctx,skin,x,y,opt)};
ItemModels.draw=(ctx,k,x,y,opt)=>{items.push({k,...opt});return show(ctx,k,x,y,opt)};
const draw=()=>{renders.length=items.length=0;v.draw(g,1/60)};
const event=(clientX,clientY)=>({clientX,clientY});
assert(g.award({vase:1}));
assert(g.bagOp({action:'display',k:'vase',id:g.pack().items.find(i=>i.k==='vase').id}));
draw();
g.pointerEvent=event(...v.screen(1,1,0));
const hover=v.pointer(g.pointerEvent);
assert(g.canDisplay(hover));draw();assert.equal(items[0].k,'vase');
assert(g.beginWork(hover));g.pointerEvent=null;
draw();assert(items[0].grounded);const fixed=items[0].yaw;
g.tick(.05,{});draw();assert.equal(items[0].yaw,fixed);
for(let i=0;i<4;i++){v.rotate(g,1);draw();assert.equal(items[0].k,'vase')}
assert(g.useNearby());draw();assert.equal(items.length,0);

assert(g.bagOp({action:'equip',k:'sword'}));
g.start(map);
const enemy=Combat.spawn(g.run.c,g.p.x,g.p.z-1.2,'guard');
enemy.hp=1;enemy.frozen=1;
const pos=()=>v.screen(g.p.x,g.p.z,g.p.y);
for(let i=0;i<4;i++){
  v.rotate(g,1);draw();
  const [x,y]=v.screen(enemy.x,enemy.z,g.w.heightAt(enemy.x,enemy.z));
  const onBody=event(x,y-16);
  assert.deepEqual(v.pointer(onBody).aim,{x:enemy.x,z:enemy.z});
  assert.deepEqual(v.look(onBody,g.p),{x:0,z:-1})
}
const cursor=event(450,171),aiming=()=>[v.pointer(cursor).aim,v.look(cursor,g.p)];
const aim=aiming(),rest=pos();
for(let i=0;i<12&&!g.run.c.hands[0].impact;i++)g.tick(1/60,{attack:true});
assert.equal(enemy.hp,0);draw();
assert(renders.some(opt=>opt.impact?.melee&&opt.impact.dead));
assert.notDeepEqual(pos(),rest);
assert.deepEqual(aiming(),aim,'the kick must not steer the next shot');
assert(Math.hypot(...rest.map((n,i)=>n-pos()[i]))<=10);
const time=g.t,clock=g.run.c.clock;
g.tick(1/60,{});assert(g.t-time>.016&&g.run.c.clock-clock<.005);
for(let i=0;i<20;i++)draw();
assert.deepEqual(pos(),rest,'kick decays in real time with the simulation stopped');
g.run.c.hands[0].impact.at+=.02;
motion.matches=true;draw();assert.deepEqual(pos(),rest);
g.run.c.hands[0].impact.at+=.02;
motion.matches=false;g.own.shake=0;draw();assert.deepEqual(pos(),rest);
const fall=g.run.c.fx.find(f=>f.type==='fall');
assert(fall&&fall.target===enemy.id&&fall.age<fall.contact);
assert.equal(g.run.drops.length,1);
const wreck=g.run.drops[0];
assert.equal(wreck.target,enemy.id);assert(wreck.z<enemy.z);
for(let i=0;i<65;i++){g.tick(1/60,{});draw()}
assert.equal(sounds.filter(k=>k==='wreckHeavy').length,1);
assert(!g.run.c.fx.some(f=>f.type==='fall'));
assert.equal(g.run.drops[0],wreck);
g.changeFloor(true);
const below=g.run.c.clock;
g.tick(1/60,{});assert(g.run.c.clock-below>.016);
console.log('Placement, camera turns, enemy picking, impact, steady aim, motion options and floor reset passed.');
