'use strict';
// Exercise the real projection, rasterizers and game state. The canvas sink
// accepts draw calls without a browser, and storage always starts empty.
const assert=require('node:assert/strict');
let halos;
const {motion,sounds}=require('./canvas-fixture.cjs')({
  createRadialGradient(){
    this.canvas.radial=true;
    return {addColorStop(){}}
  },
  drawImage(image,x,y,w,h){
    if(halos&&image.radial&&this.globalCompositeOperation==='screen')
      halos.push({image,x:x+w/2,y:y+h/2,power:this.globalAlpha})
  }
});
const map={...require('../maps/01-snowpost.json'),enemies:[]};
const scene=document.createElement('canvas'),g=Game.create(scene),v=g.view;
const renders=[],items=[],depict=Skins.draw,show=ItemModels.draw;
Skins.draw=(ctx,skin,x,y,opt)=>{renders.push({...opt,x,y,skin});return depict(ctx,skin,x,y,opt)};
ItemModels.draw=(ctx,k,x,y,opt)=>{
  const pose=show(ctx,k,x,y,opt);
  items.push({k,x,y,...opt,height:pose.height});
  return pose
};
const draw=()=>{renders.length=items.length=0;v.draw(g,1/60)};
const event=(clientX,clientY)=>({clientX,clientY});
// Running dust follows travel even when aiming backwards. Repainting a
// paused frame or rotating the camera must never emit extra particles.
{
  const runner=Game.create(document.createElement('canvas')),p=runner.p;
  const puff=Impact.puff,clouds=[];
  runner.own.objects=[];runner.own.plots={};runner.own.minute=720;runner.changed(true);
  const frame=dt=>{
    runner.t+=dt;clouds.length=0;runner.view.draw(runner,dt);
    return clouds.map(c=>c.x)
  };
  Impact.puff=(ctx,x,y,o,snow)=>{clouds.push(o);puff(ctx,x,y,o,snow)};
  try{
    Object.assign(p,{x:0,z:0,y:0,dx:-1,dz:0,leanX:1,leanZ:0,moving:true,running:false});
    frame(.1);assert.deepEqual(frame(.1),[]);
    p.running=true;frame(.01);p.x+=.4;
    const first=frame(.09);
    assert(first.length>=2&&first.every(x=>x<p.x));
    assert(clouds.some(c=>c.z<0)&&clouds.some(c=>c.z>0));
    assert.deepEqual(frame(0),first);
    p.moving=false;assert(frame(.1).length);assert.deepEqual(frame(.6),[]);
    p.moving=true;
    for(const key of ['dash','lift']){
      p[key]=.2;frame(.2);p.x+=.1;assert.deepEqual(frame(.2),[]);p[key]=0
    }
    motion.matches=true;frame(.2);p.x+=.1;assert.deepEqual(frame(.2),[])
  }finally{Impact.puff=puff;motion.matches=false}
}
// The amber halo sits at the opening, not on the back wall, and shares
// its cached texture with the two-sided blast furnace.
{
  const home=Game.create(document.createElement('canvas')),start=Iso.turn;
  const forge={x:-2,z:1,y:0,kind:'smithy',built:true};
  Object.assign(home.s,{objects:[forge],minute:480,plots:{}});
  home.changed(true);
  const frame=()=>{halos=[];home.view.draw(home,1/60);return halos};
  assert.equal(frame().length,0);
  home.s.learned.push('furnace');home.s.minute=0;
  const [lit]=frame(),[x,y]=home.view.screen(forge.x+.42,forge.z+.61,.91);
  assert(Math.abs(lit.x-x)<=1&&Math.abs(lit.y-y)<=1);
  home.s.minute=480;
  const [day]=frame();
  assert(day.power>0&&day.power<lit.power);
  assert.equal(day.image,lit.image);
  Iso.rotate(2);
  assert.equal(frame().length,0);
  forge.turn=2;home.changed(true);
  const [turned]=frame(),[tx,ty]=home.view.screen(forge.x-.42,forge.z-.61,.91);
  assert(Math.abs(turned.x-tx)<=1&&Math.abs(turned.y-ty)<=1);
  forge.kind='blastFurnace';home.changed(true);
  assert.equal(frame()[0].image,lit.image);
  forge.kind='metallurgy';home.changed(true);
  assert.equal(frame()[0].image,lit.image);
  assert(Iso.model('metallurgy').up>45);
  Iso.rotate(start-Iso.turn);halos=null
}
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
{
  const home=Game.create(document.createElement('canvas')),view=home.view;
  Object.assign(home.s,{objects:[],plots:{}});home.changed(true);
  home.s.learned.push('bench');home.select('hammer');home.chooseBuild('家具','bench');
  view.draw(home,.05);home.pointerEvent=event(...view.screen(3,1));
  const draw=Iso.draw,seen=[];
  Iso.draw=(ctx,key,...args)=>{seen.push(key);return draw(ctx,key,...args)};
  try{
    for(let turn=1;turn<=4;turn++){
      seen.length=0;home.rotatePlacement();view.draw(home,.05);
      assert(seen.includes(Buildings.homeModel('bench',turn)),'hammer preview turn '+turn)
    }
    home.rotatePlacement();assert(home.work(view.pointer(home.pointerEvent)));
    const bench=home.s.objects[0];assert.equal(bench.turn,1);
    home.select('carry');home.beginWork({o:bench});home.tick(.4,{});
    seen.length=0;home.rotatePlacement();view.draw(home,.05);
    assert.equal(seen.filter(key=>key===Buildings.homeModel('bench',2)).length,2,'held and ghost share a turn');
    assert.equal(bench.turn,1)
  }finally{Iso.draw=draw}
}
// The same bench overlaps the factory from both sides of the island.
// Only the real building should be pickable through the preview.
{
  const canvas=document.createElement('canvas'),home=Game.create(canvas,{vision:false}),view=home.view;
  const factory={kind:'factory',x:2,z:0,y:0,built:true};
  Object.assign(home.s,{objects:[factory],plots:{},dynamicLighting:false,learned:['bench']});
  home.p.x=-1;home.changed(true);home.select('hammer');home.chooseBuild('家具','bench');
  view.draw(home,.05);
  const bench=Iso.model('bench').canvas,building=Iso.model('factory').canvas,order=[];
  const ctx=canvas.getContext('2d');
  ctx.drawImage=function(image){
    if(image===building)order.push('factory');
    if(image===bench&&this.globalAlpha<1)order.push('ghost')
  };
  function checkBothSides(){
    for(const front of [true,false]){
      home.pointerEvent=event(...view.screen(3,2));
      order.length=0;view.draw(home,.05);
      assert.deepEqual(order,front?['factory','ghost']:['ghost','factory'],home.tool);
      assert.equal(view.pointer(home.pointerEvent).o,front?undefined:factory);
      view.rotate(home,2,true)
    }
  }
  checkBothSides();
  const seat={kind:'bench',x:-2,z:0,y:0,built:true};
  home.s.objects.push(seat);home.changed(true);home.select('carry');
  assert.equal(Carry.take(home,{o:seat}),'');
  checkBothSides();

  // Aim at the exposed end of a tile behind a two-block ledge. The same
  // pixels of the bench must be clipped before and after committing it.
  home.select('hammer');home.chooseBuild('家具','bench');
  home.s.objects=[];home.s.edits[World.key(4,3)]=[0,1,2];home.changed(true);
  home.pointerEvent=null;view.draw(home,.05);
  const clips=[];
  let path,clip;
  ctx.beginPath=()=>path=[];
  ctx.rect=(...rect)=>path.push(rect);
  ctx.clip=()=>clip=path;
  ctx.restore=()=>clip=null;
  ctx.drawImage=image=>{if(image===bench)clips.push(clip)};
  home.pointerEvent=event(...view.screen(2.7,2));
  view.draw(home,.05);
  assert(home.work(view.pointer(home.pointerEvent)));
  home.pointerEvent=null;view.draw(home,.05);
  assert.equal(clips.length,2);
  assert(clips[0]?.length>1);
  assert.deepEqual(clips[0],clips[1])
}
// The expedition cutaway follows the camera in the building's local axes.
// Walk across the threshold both ways so a cached frame cannot leak props.
{
  const home=Game.create(document.createElement('canvas')),view=home.view;
  const cabin={kind:'largeCabin',x:6,z:0,y:0,built:true},chair={kind:'chair',y:0,built:true};
  const street=Buildings.street,initial=Iso.turn;
  let cutaway;
  const frame=inside=>{
    cutaway=false;view.draw(home,.4);
    assert.equal(cutaway,inside);
    assert.equal(!!view.guideBounds('largeCabin',home.p),!inside,'only show the facade outdoors');
    assert.equal(!!view.guideBounds('chair',home.p),inside,'only show the chair indoors');
    const target=inside?chair:cabin;
    const hit=view.pointer(event(...view.screen(target.x,target.z,.5)));
    assert.equal(hit.o,target,'pick the visible object at its projected position')
  };
  Buildings.street=(b,snow,open,vx,vz,draw)=>{
    if(b.style==='largeCabin'&&open){
      const [dx,dy]=Iso.project(...World.offset(cabin.turn,vx,vz));
      assert(Math.abs(dx)<1e-6&&dy>0,'cut the walls facing the camera');
      cutaway=true
    }
    return street(b,snow,open,vx,vz,draw)
  };
  try{
    Object.assign(home.s,{level:5,objects:[cabin,chair],plots:{},minute:480});
    for(let x=6;x<=10;x++)home.s.edits[World.key(x,-4)]=[0];
    home.select('carry');
    for(const turn of [0,1,2,3]){
      cabin.turn=turn;
      const [x,z]=World.offset(turn,0,1);
      Object.assign(chair,{x:cabin.x+3*z,z:cabin.z-3*x});
      Object.assign(home.p,{x:cabin.x+4*x,z:cabin.z+4*z});
      home.changed(true);frame(false);
      home.tick(1,{x:-x,z:-z});frame(true);
      assert(home.sight().visible({x:cabin.x+5*z,z:cabin.z-5*x,y:0}),'the island remains visible beyond the walls');
      for(const step of [.37,.63,1,1,1]){
        view.rotate(home,step,true);frame(true)
      }
      home.tick(1,{x,z});frame(false)
    }
  }finally{Buildings.street=street;Iso.rotate(initial-Iso.turn)}
}
// The ground, pickup and pointer use the same piece, even for local specialties
// without a World.tradeArt entry. Packing changes only the displayed model.
{
  const home=Game.create(document.createElement('canvas')),view=home.view;
  const piece={kind:'display',x:-2,y:0,z:1},loose={x:2,y:0,z:1};
  Object.assign(home.s,{objects:[],plots:{},minute:720,displays:[piece],drops:[loose]});
  home.changed(true);
  const frame=()=>{
    items.length=0;view.draw(home,0);
    return items.find(o=>o.grounded)
  };
  const scales=new Map(),heights={};
  for(const k of World.collectibles){
    piece.k=k;loose.loot={[k]:1};
    const art=frame(),{w,h}=Inventory.spec[k],shape=w+'x'+h;
    const [x,y]=view.screen(piece.x+(w-1)/2,piece.z+(h-1)/2,0);
    assert.equal(art.x,x,k);
    assert.equal(art.scale,items.find(o=>!o.grounded).scale,k);
    if(scales.has(shape))assert.equal(art.scale,scales.get(shape),k);
    scales.set(shape,art.scale);
    heights[k]=y-art.y+art.height;
    assert.equal(view.pointer(event(x,y-heights[k])).o,piece,k);
    assert(!view.pointer(event(x,y-heights[k]-3)).o,k)
  }
  for(const shape of ['1x2','2x1']){
    assert(scales.get('1x1')<scales.get(shape)&&scales.get(shape)<scales.get('2x2'))
  }
  assert(heights.watch<heights.glassBeacon&&heights.whale<heights.glassBeacon&&heights.glassBeacon<heights.starGlobe);
  piece.k='starGlobe';piece.packed=true;
  const box=frame();
  assert.equal(box.k,'packedArt');
  assert.equal(box.x,view.screen(piece.x,piece.z)[0]);
  assert(box.scale<scales.get('2x2'));
  assert.match(home.label(piece),/拆箱收回星轨仪/);
  assert.equal(Carry.take(home,piece),'');
  assert.equal(home.hand().held.packed,true);
  home.pointerEvent=event(...view.screen(0,2));
  frame();
  assert.equal(items.filter(o=>o.grounded&&o.k==='packedArt'&&o.scale===box.scale).length,2)
}
assert(g.award({vase:1}));
assert(g.bagOp({action:'display',k:'vase',id:g.pack().items.find(i=>i.k==='vase').id}));
draw();
g.pointerEvent=event(...v.screen(1,1,0));
const hover=v.pointer(g.pointerEvent);
assert(g.canDisplay(hover));draw();assert.equal(items[0].k,'vase');
const vaseScale=items[0].scale;
assert(g.beginWork(hover));g.pointerEvent=null;
draw();assert(items[0].grounded);const fixed=items[0].yaw;
g.tick(.05,{});draw();assert.equal(items[0].yaw,fixed);
for(let i=0;i<4;i++){
  v.rotate(g,1);draw();assert.equal(items[0].k,'vase');assert.equal(items[0].scale,vaseScale);
  assert.equal(items[0].x,v.screen(1,1.5,0)[0])
}
g.select('carry');draw();
const [artX,artY]=v.screen(1,1,0),art=v.pointer(event(artX,artY-7));
assert.equal(art.o,g.own.displays[0]);
g.beginWork(art);draw();assert.equal(items.filter(i=>i.k==='vase').length,1);
for(let i=0;i<9;i++)g.tick(.05,{});
g.pointerEvent=event(...v.screen(-1,1,0));draw();
assert.equal(items.filter(i=>i.k==='vase').length,2);
assert(items.every(i=>i.k!=='vase'||i.scale===vaseScale));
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

// A full weather front attenuates outdoor sunlight without disabling it.
{
  const game=Game.create(document.createElement('canvas')),bake=Ground.bake;
  const calls=[];
  Ground.bake=(...args)=>{
    const ground=bake(...args),daylight=ground.daylight;
    ground.daylight=(...params)=>{calls.push(params[3]);return daylight(...params)};
    return ground
  };
  function sunlight(minute,weather,enabled=true){
    game.s.minute=minute;game.own.dynamicLighting=enabled;
    assert.equal(World.weather(game.s,game.w.map),World.climates[weather]);
    calls.length=0;
    game.view.draw(game,1/60);
    if(!enabled)assert.equal(calls.length,0);
    else assert(calls[0]>0,weather+' should retain daylight');
    return calls[0]
  }
  try{
    const clear=sunlight(480,'clear');
    assert(sunlight(564,'rain')<clear);
    assert(sunlight(924,'fog')<clear);
    sunlight(924,'fog',false);
    sunlight(480,'clear',false);
    game.start(map);
    assert(sunlight(564,'snow')<clear)
  }finally{Ground.bake=bake}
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

// Check the actual footprint before the sprite is composited over its feet.
// An upright box must project to a solid shape even when only the cap faces us.
{
  const create=document.createElement,initial=Iso.turn;
  try{
    document.createElement=tag=>{
      const canvas=create(tag);
      canvas.getContext('2d').putImageData=img=>canvas.image=img;
      return canvas
    };
    const canvas=create('canvas'),game=Game.create(canvas);
    game.s.objects=[];game.s.plots={};game.changed(true);
    const ground=Ground.bake(game.w,game.s,10),ctx=canvas.getContext('2d');
    const box={parts:{body:[[0,0,0,7,24,7,'a']]},palette:{a:'#ffcc33'}};
    function footprint(time,lift=0,skin=box,pose={}){
      ground.update(150,100,300,200);
      const sun=ground.daylight(ctx,150,100,1,time);
      const points=new Set();
      const target={globalAlpha:1,drawImage(c,u,v,w,h,x,y){
        for(let j=0;j<h;j++)for(let i=0;i<w;i++){
          if(c.image.data[((v+j)*c.width+u+i)*4+3])points.add((y+j)*1024+x+i)
        }
      }};
      const occlude=sun.actor(target,ground.mask,{x:0,z:0},0,0,0,0,0,lift,1);
      if(skin===box)Skins.drawRig(ctx,box,0,0,{occlude},0,90,.7,joint=>joint('body',0,0,0,0,0));
      else Skins.draw(ctx,skin,0,0,{...pose,occlude});
      return points
    }
    for(const yaw of [0,.65,1,2,3]){
      Iso.rotate(yaw-Iso.turn);
      for(const time of [480,720,990]){
        const {x,z}=Iso.sunAt(time),[dx,dy]=Iso.project(x,z);
        const shadow=footprint(time);
        for(let k=0;k<=32;k++){
          const h=1.55*k/32;
          assert(shadow.has(Math.floor(dx*h)+1024*Math.floor(dy*h)),'unbroken shadow from feet to head')
        }
        const airborne=footprint(time,1);
        assert(airborne.has(Math.floor(dx)+1024*Math.floor(dy)),'jump follows light direction');
        if(time!==720)assert(!airborne.has(0),'jump leaves no second shadow at the feet');
        assert.deepEqual(footprint(time),shadow,'an earlier pose cannot leave a shadow behind')
      }
    }
    Iso.rotate(-Iso.turn);
    const idle=footprint(990,0,game.mySkin,{dx:1,dy:-1,gear:{back:'trail'}});
    assert(idle.has(0)||idle.has(1));
    const roll=footprint(990,0,game.mySkin,{dx:1,dy:-1,roll:.5});
    assert(roll.size>30&&roll.size!==idle.size,'the shadow uses the animated pose')
  }finally{document.createElement=create;Iso.rotate(initial-Iso.turn)}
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

// A fog sample belongs to a world point. Rotation, scrolling the camera and
// sampling that point above an unrelated patch of sea must not move the fog.
{
  const mist=Atmosphere.create(),w={home:true},p={x:0,z:0,y:0};
  const width=382,height=224,ox=191,oy=112;
  const ground={canvas:{width,height},objects:[],dynamic:false,ox,oy,
    mask:{heights:new Int16Array(width*height).fill(-128)}};
  let image;
  const original=document.createElement,turn=Iso.turn;
  const sample=(x,z,h=0)=>{
    const [u,v]=Iso.project(x,z,h);
    return 4*((Math.round(v)+oy)*width+Math.round(u)+ox)
  };
  const ctx=scene.getContext('2d');
  const draw=(t=0)=>mist.draw(ctx,ox,oy,p,1,t);
  try{
    document.createElement=tag=>{
      const c=original(tag);
      c.getContext('2d').putImageData=img=>image=img.data;
      return c
    };
    for(const a of [0,.7,2]){
      Iso.rotate(a-Iso.turn);
      ground.mask={heights:ground.mask.heights};
      mist.begin(ground,w,1);draw();
      const near=image[sample(1,0)+3],mid=image[sample(4,0)+3],far=image[sample(7,0)+3];
      assert.equal(near,0);
      assert(near<mid&&mid<far);
      p.x=4;
      mist.begin(ground,w,1);draw();
      assert.equal(image[sample(4,0)+3],0);
      p.x=0;
      const [u,v]=Iso.project(1,0,3);
      const high=sample(1,0,3);
      mist.begin(ground,w,1);
      mist.model({r:1,up:0,down:1,ox:0,oy:0,canvas:{width:1},
        pixels:[1],elevation:[Math.round(3*Iso.Y)]},Math.round(u),Math.round(v),0);
      draw();
      assert.equal(image[high+3],0,'a nearby treetop stays clear');
      assert.equal(ground.mask.heights[high/4],-128,'fog leaves terrain picking unchanged');
      mist.begin(ground,w,1);draw();
      assert(image[high+3]>0,'the distant surface reappears when the tree moves')
    }
    // A raised surface shortens the column of air, even at the same
    // horizontal distance. The banks drift without moving the player.
    Iso.rotate(-Iso.turn);
    const floor=sample(6,0),roof=sample(6,0,4);
    ground.mask.heights[roof/4]=Math.round(4*Iso.Y);
    mist.begin(ground,w,1);draw();
    assert(image[roof+3]<image[floor+3],'less fog above the roof than at sea level');
    const start=image.slice();
    ground.objects=[{kind:'lamp',x:6,z:0,y:0}];ground.dynamic=true;
    mist.begin(ground,w,1);draw();
    assert.deepEqual(image,start,'lights and shadows do not paint beams into the fog');
    draw(10);
    assert(image.some((c,i)=>i%4===3&&Math.abs(c-start[i])>10),'the fog drifts through the world');
    assert.equal(image[sample(0,0)+3],0);
    draw(0);
    assert.deepEqual(image,start,'the volume is repeatable at a fixed time');
    mist.begin(ground,w,0);draw();
    assert.equal(image[floor+3],start[floor+3]);
    assert(image[floor]<start[floor],'night changes the fog colour');
  }finally{document.createElement=original;Iso.rotate(turn-Iso.turn)}
}

{
  const home=Game.create(document.createElement('canvas'));
  home.s.edits['1,1']=[-2,-1,0,1];home.changed(true);home.select('pick');
  const ring=Impact.progress,frames=[];
  Impact.progress=(fill,job,x,y)=>{
    const colors=[];
    ring((...args)=>{colors.push(args[4]);fill(...args)},job,x,y);
    frames.push({gold:colors.filter(c=>c==='#ffc657').length,done:colors.includes('#90f1be')})
  };
  try{
    home.beginWork({x:1,z:1,y:1});
    const poses=[];
    for(let i=1;i<=27;i++){
    home.tick(.04,{holdWork:true});
      if(![5,11,16,22,27].includes(i))continue;
      renders.length=0;home.view.draw(home,1/30);
      poses.push(renders.find(o=>o.tool==='pick').work);
      assert.equal(home.w.get(1,1).at(-1),i<27?1:0)
    }
    assert(poses[0]>.4&&poses[1]<.1&&poses[2]>.4&&poses[3]<.1&&Math.abs(poses[4]-.5)<1e-6,'three distinct pick strikes');
    assert(frames.slice(0,4).every((f,i)=>!f.done&&(!i||f.gold>frames[i-1].gold)));
    assert.equal(frames[4].done,true);
    home.tick(.2,{});home.view.draw(home,1/30);
    assert.equal(frames.length,5,'the finished ring clears during recovery')
  }finally{Impact.progress=ring}
}

// Sowing and watering use the resident's hands. Soil changes as the stream lands.
{
  const home=Game.create(document.createElement('canvas')),s=home.s;
  const plot={x:1,z:1,y:0,plant:null,age:0,water:false};
  const wh=require('./warehouse-fixture.cjs');
  s.plots={'1,1':plot};s.objects=[];
  s.friends=[{id:s.queue.shift(),job:'farm'}];
  wh.seed(s,{seed:1});home.changed(true);
  const bag={...s.bag};
  for(let i=0;i<24;i++)home.tick(.02,{});
  const farmer=home.locals[0];
  assert.equal(farmer.fieldJob?.mode,'seed');
  assert.equal(home.task,null);
  assert.equal(wh.count(s,'seed'),0);
  assert.equal(plot.plant,'turnip');
  renders.length=0;home.view.draw(home,.02);
  assert(renders.some(o=>o.tool===World.seedFor.turnip&&o.work>0&&o.work<1));
  for(let i=0;i<22;i++)home.tick(.02,{});
  assert(farmer.fieldJob.hit);home.view.draw(home,.02);
  const bake=Ground.bake,drawImpact=Impact.draw,layers=[],splashes=[];
  try{
    Ground.bake=(...args)=>{
      const layer=bake(...args);
      layers.push(layer);return layer
    };
    Impact.draw=(ctx,task,...args)=>{
      if(task?.mode==='water')splashes.push([task.x,task.z]);
      return drawImpact(ctx,task,...args)
    };
    for(let i=0;i<30;i++)home.tick(.02,{});
    assert.equal(farmer.fieldJob.mode,'water');
    assert(!farmer.fieldJob.hit&&plot.water);
    home.view.invalidate();renders.length=0;home.view.draw(home,.02);
    assert(renders.some(o=>o.tool==='water'&&o.work>.35&&o.work<.52&&o.waterReach===1));
    const tile=layers[0].at(...Iso.project(1,1));
    assert.equal(tile.kind,'dirt');assert.equal(splashes.length,0);
    const dry=tile.tex.slice();
    for(let i=0;i<13;i++)home.tick(.02,{});
    assert(farmer.fieldJob.hit);home.view.draw(home,.02);
    assert.equal(layers.length,1,'watering reuses the terrain cache');
    assert.equal(tile.kind,'wet');assert(tile.tex.every((c,i)=>c&&c!==dry[i]));
    assert.deepEqual(splashes,[[1,1]]);
    assert.equal(home.task,null)
  }finally{Ground.bake=bake;Impact.draw=drawImpact}
  for(let i=0;i<23;i++)home.tick(.02,{});
  assert(!farmer.fieldJob);assert.deepEqual(s.bag,bag);
  assert(!Object.hasOwn(s.friends[0],'fieldJob'));
  plot.age=World.cropTime-.01;home.tick(.02,{});
  assert(farmer.fieldJob);
  s.friends[0].job='idle';home.tick(.02,{});
  assert(!farmer.fieldJob)
}

// The night-time prop compositor uses a 170 × 195 stamp. All rotating
// blades, roof peaks and feet have to fit, including at intermediate yaw.
{
  const start=Iso.turn,frames=new Set();
  const mill={model:'windmill',x:0,z:0};
  for(let i=0;i<32;i++)frames.add(Buildings.propModel(mill,i/10));
  assert.equal(frames.size,16);
  try{
    for(const key of [...frames,'prop:lighthouse','prop:lighthouse:0:lit','prop:sawmill']){
      for(let i=0;i<16;i++){
        const m=Iso.model(key);
        assert(m.up>45&&m.up<=155&&m.down<=40&&m.r<=85,key+' clipped at '+Iso.turn);
        Iso.rotate(.25)
      }
    }
  }finally{Iso.rotate(start-Iso.turn)}
  assert.notDeepEqual(Iso.model('prop:lighthouse').pixels,Iso.model('prop:lighthouse:0:lit').pixels);
  assert.notDeepEqual(Iso.model(Buildings.propModel(mill)).pixels,Iso.model(Buildings.propModel(mill,.5)).pixels)
}

// Enter each live landmark district with the same camera and lighting
// implementation as the offline build, including the co-op radio flag.
{
  const routes=require('./routes-fixture.cjs');
  for(const [id,model] of [['timberland','sawmill'],['windfarm','windmill'],['whitebay','lighthouse']]){
    const map=routes.find(m=>m.id===id);
    const visit=Game.create(document.createElement('canvas'));
    require('./route-research.cjs')(visit,map);
    visit.start({...map,enemies:[]});
    const {w,p,view}=visit;
    const prop=w.objects.find(o=>o.model===model);
    Object.assign(p,{x:prop.x,z:prop.z+3,y:w.heightAt(prop.x,prop.z+3)});
    visit.s.minute=0;
    view.draw(visit,.1);
    if(id==='timberland'){
      for(const k of ['pine','apple'])assert.notEqual(Nature.species(w,k),k)
    }
    if(id==='whitebay'){
      const radio=w.beaconRadio,before=visit.sight();
      assert(radio&&!radio.used);
      radio.used=true;
      assert(visit.sight().light(radio)>before.light(radio));
      view.draw(visit,.1);
      radio.used=false;
      assert.equal(visit.sight().light(radio),before.light(radio))
    }
  }
}
