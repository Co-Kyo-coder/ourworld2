'use strict';
// Exercise the real projection, rasterizers and game state. The canvas sink
// accepts draw calls without a browser, and storage always starts empty.
const assert=require('node:assert/strict');
const {motion,sounds}=require('./canvas-fixture.cjs')();
const map={...require('../maps/01-snowpost.json'),enemies:[]};
const scene=document.createElement('canvas'),g=Game.create(scene),v=g.view;
const renders=[],items=[],depict=Skins.draw,show=ItemModels.draw;
Skins.draw=(ctx,skin,x,y,opt)=>{renders.push({...opt,x,y,skin});return depict(ctx,skin,x,y,opt)};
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
for(let i=0;i<17&&!g.run.c.hands[0].impact;i++)g.tick(1/60,{attack:true});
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

// Pick the painted face, including the middle of a tall wall after a camera turn.
{
  const home=Game.create(document.createElement('canvas')),view=home.view;
  home.s.objects=[];home.s.plots={};
  home.s.edits['1,1']=[-5,-4,-3,-2,-1,0,1,2,3];
  home.changed(true);
  home.select('block');
  const hit=(x,z,y)=>view.pointer(event(...view.screen(x,z,y)));
  const initial=Iso.turn;
  for(const turn of [0,1,2,3,.15,1.15,2.15,3.15]){
    view.rotate(home,turn-Iso.turn);
    assert.deepEqual(home.blockTarget(hit(1,1,3)),{x:1,z:1,y:4});
    const [vx,vz]=Iso.world(10/22,1);
    for(const [dx,dz] of [[Math.sign(vx),0],[0,Math.sign(vz)]]){
      for(const y of [1,2,3]){
        const tile=hit(1+dx*.5,1+dz*.5,y-.5);
        assert.deepEqual(tile.face,{dx,dz,y},'turn '+turn+' layer '+y);
        assert.deepEqual(home.blockTarget(tile),{x:1+dx,z:1+dz,y})
      }
    }
  }
  view.rotate(home,-Iso.turn);
  const before=home.s.bag.block;
  const side=hit(1.5,1,1.5);
  assert(home.beginWork(side));
  assert.equal(home.s.bag.block,before-1);
  assert.deepEqual(home.w.get(2,1).slice(-2),[0,2]);
  assert.equal(home.w.get(1,1).at(-1),3);
  assert(!home.canDisplay(side));
  view.draw(home,1/60);
  assert.deepEqual(home.blockTarget(hit(2.5,1,1.5)),{x:3,z:1,y:2});
  assert.equal(hit(2.5,1,.5).face,undefined,'empty space below the extension has no wall');
  view.rotate(home,initial-Iso.turn)
}

// Digging keeps the normal camera and the actual floor under the pointer.
{
  const canvas=document.createElement('canvas'),home=Game.create(canvas),view=home.view;
  home.s.objects=[];home.s.plots={};home.changed(true);
  Object.assign(home.p,{x:1,z:2,y:0});home.select('pick');
  view.draw(home,1/60);
  const size=[canvas.width,canvas.height],initial=Iso.turn;
  for(let depth=0;depth<=5;depth++){
    const y=home.p.y;
    assert.equal(y,depth?-depth:0);
    assert.equal(home.sight().outdoors,depth<2);
    let tile;
    for(const angle of [0,.32,1,2,3]){
      view.rotate(home,angle-Iso.turn);
      assert.deepEqual([canvas.width,canvas.height],size);
      tile=view.pointer(event(...view.screen(1,2,y)),y);
      assert.deepEqual([tile.x,tile.z,tile.y,tile.face],[1,2,y,undefined]);
      if(depth>=3&&angle===0){
        const wall=view.pointer(event(...view.screen(.5,2,y+1.5)),y,true);
        assert.deepEqual([wall.x,wall.z,wall.face?.y],[0,2,y+2])
      }
    }
    if(depth<5)assert(home.work(tile))
  }
  home.action('home');view.rotate(home,initial-Iso.turn);
  assert(home.sight().outdoors);
  assert.deepEqual([canvas.width,canvas.height],size)
}

// Let the clock move while the terrain remains cached. Sample the same
// two patches of grass on opposite sides of the tower after each turn.
{
  const canvas=document.createElement('canvas'),home=Game.create(canvas),initial=Iso.turn;
  home.s.objects=[{x:0,z:0,y:0,kind:'tower'}];home.changed(true);
  const ground=Ground.bake(home.w,home.s,10),ctx=canvas.getContext('2d');
  const morning=Iso.sunAt(480),noon=Iso.sunAt(720),evening=Iso.sunAt(990);
  const length=s=>Math.hypot(s.x,s.z);
  assert(morning.x<0&&evening.x>0);
  assert(length(noon)<length(morning)&&length(noon)<length(evening));
  try{
    for(const angle of [0,.65,2]){
      Iso.rotate(angle-Iso.turn);
      ground.update(155,100,310,200);
      const tile=ground.at(0,0);
      for(const s of [morning,noon,evening,morning]){
        const light=ground.daylight(ctx,155,100,1,s.minute);
        function sample({x,z},y=0){
          const data=new Uint8ClampedArray([160,200,90,255]);
          light.expose(data,1,[0],.5,.5,x*2.7,z*2.7,y);
          return data[0]
        }
        assert.equal(sample(morning)<160,s===morning);
        assert.equal(sample(evening)<160,s===evening);
        assert(sample(s,6)>160,'a receiver above the tower stays sunlit');
        assert.equal(ground.at(0,0),tile,'sun travel leaves picking intact')
      }
    }
  }finally{Iso.rotate(initial-Iso.turn)}
}

// A shallow pit does not open the near wall when the player steps in.
{
  const home=Game.create(document.createElement('canvas')),initial=Iso.turn;
  home.s.objects=[];home.s.plots={};
  home.s.edits['1,2']=[-5,-4,-3,-2,-1];home.changed(true);
  const outside=home.actor(0,1),ground=Ground.bake(home.w,home.s,10);
  Object.assign(home.p,{x:1,z:2,y:-1});
  try{
    for(const angle of [0,.23,1,2,3]){
      Iso.rotate(angle-Iso.turn);
      const [u,v]=Iso.project(1,2,-1);
      ground.update(160,100,320,240,null,outside,home.sight(outside));
      const rim=ground.at(u,v);
      assert.equal(rim.y,0);
      ground.update(160,100,320,240,null,home.p,home.sight());
      assert.equal(ground.at(u,v),rim,'outside terrain is independent of player height');
      home.select('pick');home.view.draw(home,1);
      const mouse=event(...home.view.screen(1,2,-1));
      assert.equal(home.view.pointer(mouse,-1).y,-1,'the pick can still dig underfoot');
      home.select('block');
      assert.equal(home.view.pointer(mouse,-1).y,0,'building uses the visible face')
    }
  }finally{Iso.rotate(initial-Iso.turn)}
}

// A 2x2 pit with one extra dig used to split into two diamonds. Check the
// floor beneath the player from every side, plus the landing behind them.
{
  const home=Game.create(document.createElement('canvas')),initial=Iso.turn;
  home.s.objects=[];home.s.plots={};home.changed(true);home.select('pick');
  const cells=[[1,1],[1,2],[2,1],[2,2]];
  for(const [x,z] of cells)assert(home.work({x,z,y:0}));
  Object.assign(home.p,{x:2,z:2,y:-1});
  assert(home.work({x:2,z:2,y:-1}));
  assert.equal(home.p.y,-2);
  const ground=Ground.bake(home.w,home.s,10);
  try{
    for(const angle of [0,.23,1,1.23,2,2.23,3,3.23]){
      Iso.rotate(angle-Iso.turn);
      ground.update(160,100,320,240,null,home.p,home.sight());
      const [u,v]=Iso.project(2,2,-2);
      const feet=ground.at(u,v);
      assert.deepEqual([feet?.x,feet?.z,feet?.y,feet?.face],[2,2,-2,undefined]);
      if(angle===.23){
        for(const [x,z] of cells.slice(0,3)){
          const step=ground.at(...Iso.project(x,z,-1));
          assert.deepEqual([step?.x,step?.z,step?.y,step?.face],[x,z,-1,undefined])
        }
        for(let j=1;j<=40;j++)assert(ground.at(u,v-j),'gap above player at '+j);
      }
    }
  }finally{Iso.rotate(initial-Iso.turn)}
}

// Home attacks share the expedition poses and projectiles but never alter inventory.
for(const k of ['sword','fanbow','gun','knife','anchor']){
  const home=Game.create(document.createElement('canvas'));
  Characters.start(home,0,4,'杏仁','小满');
  if(!home.own.bag[k])assert(home.award({[k]:1}));
  home.bagOp({action:'equip',k});
  const inventory=structuredClone(home.own.pack),aim={x:0,z:5};
  home.tick(.02,{tap:true,attack:true,aim});
  renders.length=0;home.view.draw(home,.02);
  const hero=renders.find(o=>o.weapon===k);
  assert(hero);
  assert(home.view.guideBounds('resource',home.p));
  if(k==='sword')assert(hero.stroke);
  if(k==='fanbow')assert(hero.charge);
  if(k==='gun')assert(hero.kick>0);
  home.tick(.02,{aim});home.view.draw(home,.02);
  const shots=home.practice.shots;
  if(k==='fanbow')assert.equal(shots.filter(o=>o.kind==='bow').length,3);
  else if(k!=='sword')assert.equal(shots[0].kind,k==='gun'?'shot':k);
  assert.deepEqual(home.own.pack,inventory);
  assert.equal(home.own.drops.length,0);
  assert(!home.run);
  home.select('pick');home.tick(.02,{tap:true,attack:true,aim});
  assert(!home.practice?.hands[0].charge&&!home.practice?.hands[0].swing);
  Phone.give(home.s);home.start(map);assert(!home.practice);assert(!home.run.c.shots.length)
}

// Exercise close-up terrain, both body sprites, and outfit-derived face variants.
{
  const skin=Skins.parse(JSON.stringify(Skins.guide)),original=JSON.stringify(skin);
  assert.equal(Skins.avatar(skin).width,64);
  assert.equal(Skins.avatar(skin),Skins.avatar(skin));
  assert.notEqual(Skins.avatar(skin),Skins.avatar(skin,true));
  assert.equal(JSON.stringify(skin),original);
  const unusual=structuredClone(skin);unusual.parts.head=unusual.parts.head.slice(0,3);
  assert.equal(Skins.avatar(unusual),Skins.avatar(unusual,true))
}
for(const route of [null,map,require('../maps/02-tideport.json')]){
  const canvas=document.createElement('canvas'),game=Game.create(canvas);
  Characters.start(game,0,4,'杏仁','小满');game.tick(.05,{});
  let person=game.locals[0];person.x=1;
  if(route){
    Phone.give(game.s);game.start(route);
    person=game.w.objects.find(o=>o.kind==='npc');
    Object.assign(game.p,{x:person.x,z:person.z+1,y:person.y})
  }
  game.counter={station:person,world:game.w};
  for(const [w,h] of [[1280,780],[390,844]]){
    global.innerWidth=w;global.innerHeight=h;
    renders.length=0;game.view.draw(game,.8);
    const {x,head,hero}=game.view.counterLayout;
    assert(x>0&&x<1&&head>0&&head<.65);
    assert.deepEqual(hero,game.view.screen(game.p.x,game.p.z,game.p.y));
    assert(hero[0]>0&&hero[0]<x*canvas.width-Math.min(canvas.height,canvas.width)*.12);
    const player=renders.find(o=>o.x===hero[0]&&o.y===hero[1]&&o.skin===game.mySkin);
    const speaker=renders.find(o=>o.measure==='full');
    assert(player.pitch<.15&&player.dy<0&&speaker.dy>0);
    assert.equal(player.scale,speaker.scale);
    assert.equal(typeof player.occlude,'function');
    assert.equal(typeof speaker.occlude,'function')
  }
  global.innerWidth=1280;global.innerHeight=780;
  // Walk through the same screen column on both sides of the speaker.
  for(const depth of [-1,1]){
    const [dx,dz]=game.view.movement(0,depth);
    Object.assign(game.p,{x:person.x+dx,z:person.z+dz,y:person.y});
    renders.length=0;game.view.draw(game,.1);
    const {hero,head}=game.view.counterLayout;
    const player=renders.findIndex(o=>o.x===hero[0]&&o.y===hero[1]&&o.skin===game.mySkin);
    const speaker=renders.findIndex(o=>o.measure==='full');
    assert(player>=0&&speaker>=0);
    assert.equal(Math.sign(player-speaker),depth);
    assert(Math.abs(hero[0]-renders[speaker].x)<=1);
    assert(head>0&&head<.65)
  }
  game.counter=null;game.view.draw(game,.55);assert.equal(game.view.counterLayout,null)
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
  renders.length=items.length=0;
  view.draw(home,.7);
  const clerk=renders.find(o=>o.measure==='full');
  const player=renders.find(o=>o.skin===home.mySkin&&!o.measure);
  assert.equal(player.scale,clerk.scale);
  assert.deepEqual([player.x,player.y],view.screen(home.p.x,home.p.z,home.p.y));
  assert.equal(view.counterLayout.amount,1);
  assert.equal(Iso.turn,start.at(-1));
  const [x,y]=view.screen(post.x,post.z,1.4);
  const [hx,hy]=view.counterLayout.hero;
  assert(hx<x&&hx>0&&x<canvas.width&&hy>view.screen(post.x,post.z,0)[1]);
  assert(Math.abs((hx+x)/2-canvas.width/2)<=1);
  const [rightX,rightZ]=view.movement(1,0);
  assert(view.screen(post.x+rightX,post.z+rightZ,1.4)[0]>x);
  assert(Math.abs(view.screen(home.p.x,home.p.z,1.4)[1]-y)<(y-view.screen(post.x,post.z,2.4)[1])*.35);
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
