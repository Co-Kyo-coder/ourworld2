// Projection and the model renderer should be testable without a browser or native dependencies.
const assert=require('node:assert/strict');
global.window=global;
require('../src/raster.js');
require('../src/skins.js');
const near=(v,w)=>v.forEach((n,i)=>assert(Math.abs(n-w[i])<1e-8,`${n} != ${w[i]}`));
function checkProjection(){
  for(const [x,z,h] of [[0,0,0],[.5,-3.9,-5],[-7,10,6],[31,22,1]]){
    near(Iso.inverse(...Iso.project(x,z,h),h),[x,z]);
    near(Iso.world(...Iso.local(x,z)),[x,z]);
    near(Iso.movement(...Iso.heading(x,z)),[x,z]);
  }
}
const directions=new Set();
for(let step=0;step<4;step++){
  assert.equal(Iso.turn,step);
  checkProjection();
  const up=Iso.movement(0,-1);
  near(Iso.heading(...up),[0,-1]);
  directions.add(up.join(','));
  Iso.rotate(1);
}
assert.equal(directions.size,4);
assert.equal(Iso.turn,0);
Iso.rotate(-1);assert.equal(Iso.turn,3);Iso.rotate(1);
for(const turn of [.003,.175,.897,1.25,2.537,3.985,-.215]){
  Iso.rotate(turn);
  near([Iso.turn],[(turn+4)%4]);
  checkProjection();
  Iso.rotate(-turn);
  assert.equal(Iso.turn,0);
}

Iso.rotate(.71);
const orientation=Iso.turn,originalY=Iso.Y;
for(const amount of [.04,.52,1]){
  Iso.withLens(-1.33*amount,amount,1+amount*2,()=>{
    checkProjection();
    assert(Iso.Y>originalY);
    near(Iso.captureProjection()(3,-7,1),Iso.project(3,-7,1))
  });
  assert.equal(Iso.turn,orientation);
  assert.equal(Iso.Y,originalY);
  checkProjection()
}
assert.throws(()=>Iso.withLens(.4,.6,2,()=>{throw Error('interrupted frame')}),/interrupted/);
assert.equal(Iso.projection(),orientation);
checkProjection();
Iso.rotate(-.71);

const read=o=>Skins.parse(JSON.stringify(o));
const hand=Array(6).fill('AAAAAA');
const old={format:'tidehaven-skin-1',name:'旧衣',palette:{A:'#fedcba'},head:Array(20).fill('A'.repeat(21)),
  body:Array(15).fill('A'.repeat(12)),leftHand:hand,rightHand:hand};
const converted=read(old);
for(const model of [old,converted]){
  assert.equal(read({...model,name:' 旧衣 '}).name,'旧衣');
  assert.throws(()=>read({...model,name:'!'}),/名称/);
  assert.throws(()=>read({...model,palette:{...model.palette,S:'#fff'}}),/调色板/);
  assert.throws(()=>read({...model,extra:'岛'.repeat(22000)}),/64 KiB/);
}
assert.throws(()=>Skins.parse(' '.repeat(Skins.maxFile+1)),/3 MiB/);
assert.equal(converted.format,'tidehaven-model-2');
assert(converted.parts.head.some(b=>b[5]>8));
for(const model of [converted,...Skins.builtins]){
  assert.deepEqual(read(model),model);
  assert.equal(Object.keys(model.parts).length,6);
}
const bad=read(converted);
bad.parts.leftLeg[0][5]=0;
assert.throws(()=>read(bad));
assert.throws(()=>read({...old,head:[]}));
for(const [i,file] of [[0,'template'],[2,'example']]){
  assert.deepEqual(read(require('../skin-kit/'+file+'.json')),Skins.builtins[i]);
}

let last;
const {captureCanvas}=require('./canvas-fixture.cjs');
global.document={createElement:tag=>captureCanvas(tag,frame=>last=frame)};
function frame(opts){
  const picked=Skins.draw({drawImage(){}},Skins.builtins[0],36,54,{time:.36,...opts});
  const visible=new Set();
  for(let y=0;y<72;y++)for(let x=0;x<72;x++){
    const hit=picked.pick(x,y);
    if(hit)visible.add(hit[0]);
  }
  assert(visible.has('head')&&visible.has('body'));
  assert.equal(picked.pick(-1,40),null);
  return last
}
const front=frame({pitch:.27});
const clips=Skins.actionList(converted);
assert.equal(clips.length,7);
for(const c of clips){
  const gesture=c.name,gestureTime=c.frames[1].t*c.duration;
  const start=frame({pitch:.27,gesture,gestureTime:0});
  assert(!start.equals(frame({pitch:.27,gesture,gestureTime})),gesture);
  assert(start.equals(frame({pitch:.27,gesture,gestureTime:c.duration})),gesture);
}
const custom={name:'点头',duration:1,frames:[{t:0},{t:.5,head:[0,1,0,0,10,0]},{t:1}]};
const withClips=actions=>read({...converted,actions});
assert.deepEqual(Skins.actionList(withClips([custom]))[0],custom);
assert.equal(Skins.actionList(withClips([custom])).length,7);
near(Skins.actionPose(custom,.25).head,[0,.5,0,0,5,0]);
for(const actions of [[custom,custom],[{...custom,duration:7}],Array(9).fill(custom),
   ...[{t:.5,root:[0,0,0,0,0,0]},{t:0},{t:1},{t:.1,head:[0,0,0,181,0,0]}]
      .map(f=>[{...custom,frames:[{t:0},f,{t:1}]}])])assert.throws(()=>withClips(actions));
assert(!front.equals(frame({pitch:.27,dy:-1})));
assert(!front.equals(frame({pitch:.27,dx:1,dy:0})));
assert(!front.equals(frame({pitch:.27,moving:true})));
const strafe=frame({pitch:.27,moving:true,forward:0,side:1});
assert(!strafe.equals(frame({pitch:.27,moving:true,forward:0,side:-1})));
for(const skin of Skins.builtins){
  const crown=Math.max(14,...skin.parts.head.map(b=>b[1]+b[4]));
  const [,y]=Skins.carryPoint(skin,{tool:'carry',pitch:0});
  const gap=-y/1.425-13.28-crown;
  assert(gap>=0&&gap<2,'load rests just above the crown');
}
for(const dx of [-1,0,1]){
  const drilling=work=>frame({tool:'collector',work,dx,dy:1});
  assert(!drilling(0).equals(drilling(.38)));
  assert(!drilling(.38).equals(drilling(.5)))
}
for(const weapon of ['unarmed','sword','gun','bow','saber','maul','crossbow','staff','magicBook']){
  assert(!frame({weapon}).equals(frame({weapon,attack:.5})));
}
require('../src/attacks.js');
require('../src/world.js');
require('../src/damage.js');
require('../src/combat.js');
for(const turn of [0,.58,1.7,3.1]){
  const dx=Math.sin(turn),dy=Math.cos(turn),seen=new Set();
  for(const [stage,kind] of ['sweep','cleave','spin'].entries()){
    const attack=.34,stroke=Combat.stroke(stage,attack,'saber');
    assert.equal(stroke.kind,kind);
    const image=frame({dx,dy,weapon:'saber',attack,stroke});
    assert(image.some((n,i)=>i%4===3&&n>0&&n<255),'fading trail behind the blade');
    seen.add(image.toString('base64'))
  }
  assert.equal(seen.size,3,'different poses for each saber stroke')
}
console.log('camera / six-part 3D models / legacy import passed');

// A flat bar along the gaze axis and a thin vertical torso make joint angles
// measurable from actual projected geometry without depending on a hairstyle.
const rig={palette:{A:'#ffffff'},parts:{
  head:[[0,2,0,1,.6,12,'A']],body:[[0,0,0,1,7,1,'A']]
}};
function pose(forward,side=0){
  const view=Skins.draw({drawImage(){}},rig,108,162,{
    scale:3,pitch:0,dx:side?0:1,dy:side?1:0,forward,side,moving:!!(forward||side),time:.36
  });
  const rows={head:new Set(),body:[]};
  for(let y=60;y<162;y++)for(let x=40;x<175;x++){
    const part=view.pick(x,y)?.[0];
    if(part==='head')rows.head.add(y);
    if(part==='body')rows.body.push(x);
  }
  assert(rows.head.size>=2&&rows.head.size<=3,'head stays level in profile');
  return Math.max(...rows.body)-Math.min(...rows.body)
}
const idle=pose(0),walking=pose(1);
assert(walking>idle+7&&pose(-1)>idle+7&&pose(0,1)>idle+7,'torso leans into movement');
assert(pose(1.6)>walking+3,'dash leans farther');
console.log('level gaze, walking and strafing passed');

// Measure the actual projected head against the boots in a side view.
function rollPose(roll,steady=false){
  const view=Skins.draw({drawImage(){}},Skins.builtins[0],48,64,{
    pitch:0,dx:1,dy:0,roll,steady,gear:{back:'canvas'}
  });
  const lowest={};
  for(let y=0;y<70;y++)for(let x=0;x<96;x++){
    const part=view.pick(x,y)?.[0];
    if(part)lowest[part]=y
  }
  const bottom=Math.max(...Object.values(lowest));
  assert(bottom>=62&&bottom<=64,'roll stays grounded');
  return lowest.head-Math.max(lowest.leftLeg??0,lowest.rightLeg??0)
}
assert(rollPose(0)<0&&rollPose(.5)>0&&rollPose(1)<0);
assert(rollPose(.5,true)<0,'reduced motion avoids inversion');

// Project real block faces. A back object must disappear only up to the
// parapet. A foreground object at the exact same screen pixel stays visible.
const silhouettes=new Set();
for(const [weapon,spec] of Object.entries(World.armory)){
  const attack=.47,opts={weapon,dx:.91,dy:.48,attack,kick:spec.kick*.48,
    stroke:World.attacks[weapon].mode==='melee'?Combat.stroke(0,attack,weapon):null};
  const image=frame(opts);
  silhouettes.add(image.toString('base64'));
  if(spec.kick)assert(!image.equals(frame({...opts,kick:0})),weapon);
}
assert.equal(silhouettes.size,Object.keys(World.armory).length);
require('../src/lighting.js');
require('../src/ground.js');
require('../src/buildings.js');
require('../src/nature.js');
// Thin roof strips still cover pixel centres even when the two long
// edges are almost parallel. Compare against an unclipped per-pixel test.
{
  const w=152,h=110;
  for(const [ux,uy,vx,vy] of [[161,94,0,.76],[-154,82,.5,-.1],[153,-83,151,-81],[-.28,1,144,97]]){
    const x=75.5-(ux+vx)/2,y=54.5-(uy+vy)/2,d=ux*vy-vx*uy;
    const a=[x,y,0],b=[x+ux,y+uy,0],c=[x+vx,y+vy,0],end=[x+ux+vx,y+uy+vy,0];
    for(const quad of [false,true]){
      const buf=Iso.buffer(w,h),expected=new Uint32Array(w*h);
      buf.face(quad?[a,b,end,c]:[a,b,c],1,quad);
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const u=i+.5-x,v=j+.5-y,l=(u*vy-v*vx)/d,m=(v*ux-u*uy)/d;
        if(l>=-.00001&&m>=-.00001&&(quad?l<=1.00001&&m<=1.00001:l+m<=1.00001))expected[j*w+i]=1
      }
      assert.deepEqual(buf.pixels,expected)
    }
  }
  const key='house:2:0:6:books:ivy:1',m=Iso.model(key);
  assert.equal(Iso.visibleModel(key,100+m.ox,0,100,100),null);
  assert.equal(Iso.visibleModel(key,100-m.r+1,50,100,100),m);
  const current=Iso.sunShadow(key,Iso.sunAt(720)),next=Iso.sunShadow(key,Iso.sunAt(723),true);
  assert.equal(Iso.sunShadow(key,Iso.sunAt(720)),current);
  assert.equal(Iso.sunShadow(key,Iso.sunAt(723)),next);
  assert.equal(Iso.sunShadow(key,Iso.sunAt(900)).minute,900)
}
// Compare the actual front-facing raster. Only an active hearth should glow.
{
  const warm=(model,pixels)=>{
    const [u,v]=Iso.project(.42,.52,.9).map(Math.round);
    let n=0;
    for(let y=v-8;y<=v+8;y++)for(let x=u-11;x<=u+11;x++){
      const i=4*((y+model.oy)*model.canvas.width+x+model.ox);
      if(pixels[i]>200&&pixels[i+1]>135&&pixels[i+2]<135)n++
    }
    return n
  };
  const cold=Iso.model(Buildings.smithyModel(false,10));
  assert.equal(warm(cold,last),0);
  const flames=new Set();
  for(let i=0;i<8;i++){
    const model=Iso.model(Buildings.smithyModel(true,i/10));
    assert(warm(model,last)>10);
    assert.equal(model.r,cold.r);
    flames.add(last.toString('base64'));
    assert.equal(Iso.model(Buildings.smithyModel(true,(i+8)/10)),model)
  }
  assert.equal(flames.size,8);
}
for(const kind of ['snowpine','pine','apple']){
  const silhouettes=new Set();
  for(let variant=0;variant<(kind==='apple'?8:16);variant++){
    const key=Nature.treeKey(kind,variant);
    const mesh=Iso.model(key),first=mesh.elevation.slice();
    assert(mesh.up>32&&mesh.r>5&&first.some(h=>h>30));
    assert.equal(Iso.model(key),mesh,'shared model cache');
    silhouettes.add(first.join(','));
    const shadow=Iso.treeShadow(key);
    assert(shadow.canvas.width>0&&last.some(n=>n),'nonempty shadow');
    Iso.rotate(.63);
    assert.notDeepEqual(Iso.model(key).elevation,first,'visible branches change during a turn');
    assert.equal(Iso.treeShadow(key),shadow,'sun projection is fixed in world space');
    Iso.rotate(-.63);
    assert.deepEqual(Iso.model(key).elevation,first,'turning back restores the model');
  }
  assert.equal(silhouettes.size,kind==='apple'?8:16);
}
console.log('3D trees, variants and world-space shadow cache passed');
// Wind bends the actual mesh. A second instance with a different bend
// must not change the first instance's rendered shape or picking depths.
for(const kind of ['pine','snowpine','apple','bush','rock']){
  const key=Nature.modelKey(kind,3),still=Iso.model(key),original=still.elevation.slice();
  const left=Iso.model(key,-3),depth=left.elevation.slice(),right=Iso.model(key,3);
  if(kind==='rock')assert.equal(left,right);
  else assert.notDeepEqual(left.elevation,right.elevation,kind+' responds to wind');
  assert.deepEqual(left.elevation,depth);
  assert.deepEqual(still.elevation,original);
  Iso.rotate(.71);
  assert.notDeepEqual(Iso.model(key).elevation,original,kind+' has rotating geometry');
  Iso.rotate(-.71);
  assert.deepEqual(Iso.model(key).elevation,original)
}
const breeze=Array.from({length:60},(_,i)=>Nature.wind({x:3,z:2},i/10,{}));
assert(Math.min(...breeze)<0&&Math.max(...breeze)>0);
// Two overlapping joints can swap depth within one sprite. A cached patch of
// ground must not retain the previous frame's people or counter.
{
  const mask=Ground.surface(Iso.buffer(64,64),32,32,0);
  const draw=(a,b)=>{
    const pixels=new Uint32Array(16),depth=new Float32Array(16);
    pixels[5]=pixels[6]=1;depth[5]=a;depth[6]=b;
    mask.actor(0,0,0,false,Infinity,true)(pixels,depth,4,2,2,1,.125,Math.sqrt(1-.125**2));
    return [pixels[5],pixels[6]]
  };
  mask.beginCloseUp();
  assert.deepEqual(draw(1,-1),[1,1]);
  assert.deepEqual(draw(-1,1),[0,1]);
  mask.beginCloseUp();
  assert.deepEqual(draw(-1,-1),[1,1]);
  mask.beginCloseUp();
  const counter={canvas:{width:2},ox:1,oy:1,elevation:[2,-128]};
  mask.paint({},0,0,0,0,0,1,1,0,()=>{},counter,false,true);
  assert.deepEqual(draw(0,0),[0,1]);
  assert.equal(mask.actor(0,0,0,false),null)
}
for(let turn=0;turn<4;turn++){
  const buf=Iso.buffer(128,128),h=1.35;
  const point=(x,y,z)=>Iso.coords(x,y,z,64,64);
  const top=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]];
  buf.face(top.map(([x,z])=>point(x,h,z)),1);
  for(let i=0;i<4;i++){
    const [x,z]=top[i],[a,b]=top[(i+1)%4];
    buf.face([point(x,h,z),point(a,h,b),point(a,0,b),point(x,0,z)],1);
  }
  const mask=Ground.surface(buf,64,64,h);
  assert(mask.covers(0,-21,-14,0),'back foot under wall top');
  assert(mask.covers(0,-6,-14,0),'back foot behind wall face');
  assert(!mask.covers(0,-21,14,0),'foreground trunk');
  assert(!mask.covers(0,-38,-14,0),'exposed foliage');
  assert(!mask.covers(0,-21,-26,h),'object on the wall');
  const sprite=()=>new Uint32Array(64*64).fill(0xffffffff);
  const pixels=sprite(),depth=new Float32Array(64*64);
  for(let j=0;j<64;j++)depth.fill((48-j)*.6/.8,j*64,(j+1)*64);
  mask.actor(0,-14,0,false)(pixels,depth,64,32,48,1,.6,.8);
  assert.equal(pixels[41*64+32],0);
  assert.equal(pixels[24*64+32],0xffffffff);
  const hero=sprite();
  mask.actor(0,-14,0,true,Infinity,false,true)(hero,depth,64,32,48,1,.6,.8);
  assert.equal(hero[41*64+32],0x39ffebb0,'outdoor cover shows even a partially hidden player');
  assert.equal(hero[24*64+32],0xffffffff,'visible pixels keep their normal colours');
  for(const kind of ['woodDoor','fenceGate'])for(const facing of [0,1]){
    const closed=Iso.model(kind+':closed:'+facing),open=Iso.model(kind+':open:'+facing);
    assert(closed.up>0&&open.up>0);
    assert.notDeepEqual(open.elevation,closed.elevation);
  }
  for(const k of ['container:files:0:closed','door','radio','radioUsed','gym','alchemy','smithy','enchant','market']){
    const mesh=Iso.model(k);
    assert(mesh.up>0&&mesh.r>0&&mesh.elevation.some(v=>v>0));
  }
  Iso.rotate(1)
}
console.log('terrain visibility, picking and solid props at four camera angles passed');

// At the old port a fixed over-shoulder shot looked through the clinic.
// Count the actual visible pixels after terrain and actor depth testing.
{
  require('./canvas-fixture.cjs')();
  const game=Game.create(document.createElement('canvas'));
  game.start(require('../maps/02-tideport.json'));
  const person=game.w.objects.find(o=>o.kind==='npc'),draw=Skins.draw;
  const visible=[];
  Skins.draw=function(ctx,skin,x,y,options){
    const clip=options.occlude;
    if(clip&&(options.measure==='full'||skin===game.mySkin)){
      if(options.measure==='full')assert(options.dy>.45,'the speaker turns towards the lens');
      options.occlude=(pixels,...rest)=>{
        let before=0,after=0;
        for(const c of pixels)if(c>>>31)before++;
        clip(pixels,...rest);
        for(const c of pixels)if(c>>>31)after++;
        visible.push(after/before)
      }
    }
    return draw.apply(this,arguments)
  };
  try{
    for(const [dx,dz] of [[0,-1],[1,0],[.94,-.94],[0,0]]){
      Object.assign(game.p,{x:person.x+dx,z:person.z+dz,y:person.y});
      const turn=Iso.turn;
      game.counter={station:person,world:game.w};
      visible.length=0;
      game.view.draw(game,.8);
      const {hero}=game.view.counterLayout;
      const [x]=game.view.screen(person.x,person.z,person.y);
      assert.equal(visible.length,2);
      if(dx||dz){
        assert(Math.abs(hero[0]-x)>40,'the two speakers have separate screen positions');
        assert(visible.every(v=>v>.95),'the wall and parked cars do not hide either speaker')
      }else{
        assert(game.view.movement(0,1)[1]>0,'a coincident pair does not face the clinic wall')
      }
      game.counter=null;game.view.draw(game,.6);
      assert.equal(game.view.counterLayout,null);
      assert.equal(Iso.turn,turn);
      near(game.view.movement(0,1),Iso.movement(0,1))
    }
  }finally{Skins.draw=draw}
}

