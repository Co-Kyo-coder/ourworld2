'use strict';
const assert=require('node:assert/strict');
const trails=[],models=[];
const {motion}=require('./canvas-fixture.cjs')({
  fillRect(x,y,w,h){
    if(w===h&&['#ffc363','#84e3ff','#93ffae'].includes(this.fillStyle))
      trails.push([x,y,w,h,this.globalAlpha])
  }
});
const g=Game.create(document.createElement('canvas')),view=g.view;
g.own.objects=[];g.own.minute=720;g.changed(true);
const drawItem=ItemModels.draw;
ItemModels.draw=(ctx,k,x,y,opt)=>{
  models.push({k,x,y,scale:opt.scale,yaw:opt.yaw});
  drawItem(ctx,k,x,y,opt)
};
const batch={x:2,y:0,z:1,items:{wood:5,pineSeed:1,stone:1},duration:1.1,age:0};
g.homeLoot.push(batch);
function frame(t){
  batch.age=t*batch.duration;
  trails.length=models.length=0;
  view.draw(g,0);
  assert(models.every(({x,y,scale,yaw})=>Number.isFinite(x+y+scale+yaw)));
  return models.slice()
}
const coords=items=>new Set(items.map(o=>[o.x,o.y].join(',')));
assert.equal(coords(frame(0)).size,1);
const toss=frame(.13),land=frame(.40);
assert.equal(land.length,7);
assert.equal(coords(land).size,7);
assert(toss.reduce((a,o)=>a+o.y,0)<land.reduce((a,o)=>a+o.y,0));
assert.deepEqual(frame(.41),land);
const flight=frame(.71);
assert(trails.length>10);
assert(trails.some(a=>a[2]===1)&&trails.some(a=>a[2]>1));
assert.deepEqual(frame(.71),flight);
assert(!g.groundDrops().length);
g.p.x=-1;g.p.z=.4;g.p.lift=.5;
view.rotate(g,.8);
const end=frame(.99);
const [bx,by]=view.screen(g.p.x-g.p.dx*.28,g.p.z-g.p.dz*.28,1.36);
assert.equal(end.length,1);
assert(Math.hypot(end[0].x-bx,end[0].y-by)<6);
assert(end[0].scale<.3);
assert.equal(frame(1).length,0);
motion.matches=true;
assert.deepEqual([...coords(frame(.15))],[...coords(frame(.65))]);
assert(!trails.some(a=>a[2]>1),'reduced motion leaves only stationary landing dots');
motion.matches=false;
g.own.reduceFlash=true;
frame(.75);
assert(trails.length&&trails.every(a=>a[4]<=.42));
models.length=0;
g.homeLoot[0]={...batch,items:{wood:500,stone:300,iron:1},age:.45};
view.draw(g,0);
assert(models.length<=10);
assert(models.some(o=>o.k==='iron'));
g.guest=true;
assert.equal(frame(.5).length,0);
console.log('Home loot: scatter, bounce, stack limits, trails, motion preferences, camera and pack tracking passed.');
