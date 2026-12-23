'use strict';
// Exercise the real projection, rasterizers and game state. The canvas sink
// accepts draw calls without a browser, and storage always starts empty.
const assert=require('node:assert/strict');
const {motion,sounds}=require('./canvas-fixture.cjs')();
const map={...require('../maps/01-snowpost.json'),enemies:[]};
const scene=document.createElement('canvas'),g=Game.create(scene),v=g.view;
const renders=[],items=[],depict=Skins.draw,show=ItemModels.draw;
Skins.draw=(ctx,skin,x,y,opt)=>{renders.push(opt);return depict(ctx,skin,x,y,opt)};
ItemModels.draw=(ctx,k,x,y,opt)=>{items.push({k,...opt});return show(ctx,k,x,y,opt)};
const draw=()=>{renders.length=items.length=0;v.draw(g,1/60)};
const event=(clientX,clientY)=>({clientX,clientY});
g.s.objects.push({x:-2,z:1,y:0,kind:'blastFurnace',built:true});
g.changed(true);
for(const minute of [0,320,552,600,732,760,912,1150,480]){g.s.minute=minute;draw()}
assert(Iso.model('blastFurnace').up>45);
assert.equal(v.craftSigns.length,0);
const steelEnd=Date.now()+7500;
g.own.orders.push({k:'steel',base:World.batchTime.steel,n:1,end:steelEnd});
draw();
assert.equal(v.craftSigns.length,1);
assert.equal(v.craftSigns[0].kind,'blastFurnace');
assert.equal(v.craftSigns[0].end,steelEnd);
assert.equal(v.craftSigns[0].duration,7500);
const [stationX,stationY]=v.screen(-2,1,0);
assert.equal(v.craftSigns[0].x,stationX/scene.width);
assert.equal(v.craftSigns[0].y,(stationY-Iso.model('blastFurnace').up)/scene.height);
g.own.orders=[];draw();assert.equal(v.craftSigns.length,0);
for(const kind of Object.keys(World.recipes)){
  const preview=Iso.model(kind+':preview');
  assert(preview.r>0&&preview.up>0,'missing hammer preview for '+kind)
}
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
g.select('carry');draw();
const [artX,artY]=v.screen(1,1,0),art=v.pointer(event(artX,artY-7));
assert.equal(art.o,g.own.displays[0]);
g.beginWork(art);draw();assert.equal(items.filter(i=>i.k==='vase').length,1);
for(let i=0;i<9;i++)g.tick(.05,{});
g.pointerEvent=event(...v.screen(-1,1,0));draw();
assert.equal(items.filter(i=>i.k==='vase').length,2);
g.cancelWork();g.pointerEvent=null;draw();assert.equal(items.length,1);
assert(g.useNearby());draw();assert.equal(items.length,0);
g.select('block');g.pointerEvent=event(...v.screen(1,1,0));draw();assert(g.display);
g.cancelWork();g.pointerEvent=null;

assert(g.bagOp({action:'equip',k:'sword'}));
g.start(map);
for(const minute of [0,552,600,732,760,912,480]){g.s.minute=minute;draw()}
g.p.gather={kind:'rock',progress:.45,dx:0,dz:1};
draw();
assert(renders.some(o=>o.tool==='collector'&&!o.weapon&&o.work===.45&&o.drillPitch<0));
g.p.gather=null;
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
// A captive uses the selected pose until rescued, then walks without the prop.
for(const restraint of Object.keys(World.restraints)){
  const rolls=[0,(Object.keys(World.restraints).indexOf(restraint)+.5)/3];
  const test=Game.create(scene,{rescueRandom:()=>rolls.shift()??0});
  test.start(map);
  const captive=test.w.objects.find(o=>o.restraint);
  Object.assign(test.p,{x:captive.x,z:captive.z+1});
  renders.length=0;test.view.draw(test,1/60);
  assert(renders.some(o=>o.restraint===restraint&&!o.wave));
  test.interact();assert(captive.taken);
  renders.length=0;test.view.draw(test,1/60);
  assert(!renders.some(o=>o.restraint));
  assert.equal(test.run.allies[0].characterId,captive.characterId)
}
console.log('Placement, camera turns, enemy picking, impact, steady aim, motion options and floor reset passed.');

// Both sprite-based resources and buildings can carry a tracked pennant.
{
  const home=Game.create(document.createElement('canvas'));
  Characters.start(home,0,4,'杏仁','小满');
  home.questMark=Quests.target(home);
  assert(home.questMark.point.resource);
  home.view.draw(home,1/60);
  home.own.harvests=1;
  home.questMark=Quests.target(home);
  assert.equal(home.questMark.label,'出航码头');
  home.view.draw(home,1/60)
}

// The live counter uses the island camera, including when the player reverses mid-pan.
{
  const canvas=document.createElement('canvas'),home=Game.create(canvas),view=home.view;
  const post={kind:'market',x:-2,z:1,y:0,built:true};
  home.s.objects.push(post);
  home.s.friends.push({id:World.herbalist,job:'trade'});
  World.markets(home.s);
  home.changed(true);
  view.rotate(home,.45,true);view.zoom(1.25);
  view.draw(home,.02);
  const framing=()=>[canvas.width,canvas.height,...view.screen(post.x,post.z,1.4),Iso.turn];
  const start=framing();
  const counter={station:post,clerk:World.trader(home.s,post),item:'sword'};
  assert(counter.clerk);
  home.counter=counter;
  view.draw(home,.26);
  const partial=view.counterLayout.amount;
  assert(partial>0&&partial<1);
  assert.notDeepEqual(framing(),start);
  items.length=0;
  view.draw(home,.7);
  assert.equal(view.counterLayout.amount,1);
  assert.equal(Iso.turn,start.at(-1));
  const [x,y]=view.screen(post.x,post.z,1.4);
  assert(Math.abs(x-canvas.width/2)<=1);
  assert(Math.abs(view.screen(post.x,post.z+1,1.4)[0]-x)<=1);
  assert(Math.abs(view.screen(post.x,post.z+1,1.4)[1]-y)<(y-view.screen(post.x,post.z,2.4)[1])*.2);
  assert(items.some(o=>o.k==='sword'));
  home.counter=null;
  view.draw(home,.2);
  const returning=view.counterLayout.amount;
  assert(returning>0&&returning<1);
  home.counter=counter;view.draw(home,.05);
  assert(view.counterLayout.amount>returning&&view.counterLayout.amount<1);
  home.counter=null;view.draw(home,.55);
  assert.equal(view.counterLayout,null);
  assert.deepEqual(framing(),start);
  motion.matches=true;
  home.counter=counter;view.draw(home,.01);
  assert.equal(view.counterLayout.amount,1);
  home.counter=null;view.draw(home,.01);
  assert.deepEqual(framing(),start);
  motion.matches=false;
  view.rotate(home,-.45,true)
}
