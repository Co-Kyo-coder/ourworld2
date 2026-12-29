'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {sounds}=require('./canvas-fixture.cjs')();
const rod='fishingRod',water={x:-2,z:11};

function dock(){
  const canvas=document.createElement('canvas'),g=Game.create(canvas);
  g.action('learn',rod);g.select(rod);
  Object.assign(g.p,{x:0,z:8});
  g.messages=[];
  g.notice=(text,cue,brief)=>g.messages.push(brief||text);
  return {canvas,g}
}
function frames(g,n,input={}){
  for(let i=0;i<n;i++)g.tick(1/60,{...input})
}
function hooked(g){
  g.beginWork(water);
  const f=g.fishing;
  assert.equal(f.phase,'waiting');
  frames(g,Math.ceil(f.wait*60)+1);
  assert.equal(f.phase,'hooked');
  return f
}

test('only a learned home rod can cast, on visible water within reach',()=>{
  const locked=Game.create(document.createElement('canvas'));
  locked.select(rod);assert.notEqual(locked.tool,rod);
  const {g}=dock();
  g.own.edits['-3,9']=[-2];g.own.edits['-4,9']=[0];g.own.edits['-2,6']=[-2];g.changed(true);
  for(const tile of [{x:0,z:4},{x:0,z:9},{x:2.62,z:8.2},{x:0,z:15},
    {x:-2,z:6},{x:-4,z:9},{x:NaN,z:9},{...water,sea:null}]){
    g.beginWork(tile);assert.equal(g.fishing,null)
  }
  g.guest=true;g.beginWork(water);assert(!g.fishing);g.guest=false;
  g.run={};g.beginWork(water);assert(!g.fishing);g.run=null;
  g.task={mode:'chop'};g.beginWork(water);assert(!g.fishing);g.cancelWork();
  assert(g.beginWork({x:-3,z:9}),'submerged offshore blocks leave the sea surface intact');
  g.beginWork(water,true);assert(!g.fishing);
  assert.equal(g.tool,rod)
});

test('walking preserves the cast, leaving the float or switching tools retracts it',()=>{
  const {g}=dock();
  g.beginWork(water);const f=g.fishing;
  frames(g,25,{z:-1});
  assert(g.p.z<7&&g.fishing===f);
  assert.deepEqual([f.x,f.z],[water.x,water.z]);
  g.beginWork(water);assert.equal(g.fishing,f,'a click before the bite cannot catch or recast');
  frames(g,60,{z:-1});assert(!g.fishing);
  assert.match(g.messages.at(-1),/离浮标太远/);
  g.p.z=8;g.beginWork(water);g.select('hoe');assert(!g.fishing);
  g.select(rod);hooked(g);
  assert(g.bagOp({action:'equip',k:'unarmed'}));assert(!g.fishing);
  assert(!g.pack().items.some(i=>Fish.isFish(i.k)))
});

test('only the float must be inside, even when the fish is on the opposite side of the rim',()=>{
  const {g}=dock(),f=hooked(g),item=f.item;
  assert(!('fishing' in g.homeSnapshot()));
  const hand=g.hand().fishing;
  for(const key of ['distance','escape','pulls','item','radius'])assert(!Object.hasOwn(hand,key));
  frames(g,28,{z:-1});
  assert(g.fishing===f&&g.p.z<7&&f.distance>0);
  const before=f.distance;
  f.fish.x=f.x+f.radius*.5;f.fish.z=f.z;
  g.beginWork({x:f.x+f.radius*1.1,z:f.z});
  assert.equal(f.pulls,0);assert(f.escape>0);
  g.beginWork({x:f.x-f.radius*.95,z:f.z});
  assert.equal(f.pulls,1);assert(f.distance<before);
  for(let i=1;i<f.needed;i++){
    frames(g,18);
    g.beginWork({x:f.x,z:f.z})
  }
  assert.equal(g.fishing,null);
  assert.equal(g.own.bag[item.k],1);
  const result=g.pack().items.find(i=>i.k===item.k);
  assert.deepEqual([result.mm,result.g],[item.mm,item.g]);
  assert(g.messages.at(-1).includes(Fish.size(item)));
  g.view.draw(g,.016);frames(g,24);g.view.draw(g,.016);
  assert.equal(g.own.bag[item.k],1)
});

test('misses and an unattended float each lose a fish independently',()=>{
  const {g}=dock(),f=hooked(g),before=structuredClone(g.own.bag);
  for(let i=0;i<6&&g.fishing;i++)g.beginWork({x:0,z:0});
  assert(!g.fishing&&f.escape>=1&&f.distance<1);
  assert.match(g.messages.at(-1),/挣脱/);
  const other=hooked(g);
  let farthest=0;
  for(let i=0;i<60;i++){
    g.tick(1/60,{});
    farthest=Math.max(farthest,World.dist(other,other.origin))
  }
  assert(farthest>.25,'the fish tows the float away from the cast point');
  frames(g,420);
  assert(!g.fishing&&other.distance>=1&&!other.escape);
  assert.match(g.messages.at(-1),/游得太远/);
  assert.deepEqual(g.own.bag,before)
});

test('a larger, rarer bite swims harder, gives less leeway and needs more pulls',t=>{
  const a=dock().g,b=dock().g;
  const roll=Fish.roll;
  const items=[roll(()=>0,'silverSprat'),roll(()=>1,'goldenTuna')];
  t.mock.method(Fish,'roll',()=>items.shift());
  const easy=hooked(a),hard=hooked(b);
  easy.swim=hard.swim=0;
  frames(a,12);frames(b,12);
  assert(hard.radius<easy.radius&&hard.needed>easy.needed);
  assert(hard.swim>easy.swim&&hard.distance>easy.distance);
  a.beginWork({x:0,z:0});b.beginWork({x:0,z:0});
  assert(hard.escape>easy.escape)
});

test('each new catch reaches the bag with the measurements from the bite',t=>{
  const {g}=dock(),roll=Fish.roll;
  const catches=['prawn','squid','octopus','swimmingCrab','yellowCroaker','lobster','cod'].map(k=>roll(()=>.5,k));
  const queue=catches.slice();
  t.mock.method(Fish,'roll',()=>queue.shift());
  for(const item of catches){
    const f=hooked(g),k=item.k;
    assert.equal(f.item.k,k);
    const pose=g.hand().fishing;
    assert.equal(pose.fish.shape,Fish.species[k].shape);
    assert(!pose.item);
    g.view.draw(g,.016);
    for(let i=0;i<f.needed;i++){
      frames(g,12);
      g.beginWork({x:f.x,z:f.z})
    }
    assert(!g.fishing);
    const landed=g.pack().items.find(i=>i.k===k);
    assert.deepEqual([landed.mm,landed.g],[item.mm,item.g]);
    assert(g.messages.at(-1).includes(World.db[k]+' · '+Fish.size(item)));
    frames(g,12);g.view.draw(g,.016)
  }
});

test('the sea cursor and real mouse clicks agree after camera turns, zoom and CSS scaling',()=>{
  const {canvas,g}=dock(),v=g.view,turn=Iso.turn;
  canvas.getBoundingClientRect=()=>({left:-20,top:7,width:canvas.width*2.1,height:canvas.height*2.1});
  const point=(x,z,h=World.seaLevel)=>{
    const [u,y]=v.screen(x,z,h);
    return {clientX:u*2.1-20,clientY:y*2.1+7}
  };
  try{
    v.draw(g,0);
    const onLand=v.pointer(point(-2,6,0));
    assert.equal(onLand.sea,null);
    const cast=v.pointer(point(water.x,water.z));
    assert(World.dist(cast.sea,water)<.06);
    assert(g.beginWork(cast));frames(g,45);v.draw(g,.25);
    const f=g.fishing;frames(g,Math.ceil((f.wait-f.age)*60)+3);
    assert(sounds.includes('fishBite'));
    for(const step of [.37,1.2,-.75]){
      v.zoom(1.13);v.rotate(g,step);
      g.pointerEvent=point(f.x,f.z);v.draw(g,0);
      const under=v.pointer(g.pointerEvent);
      assert(World.dist(under.cursor,f)<.06);
      const prior=f.pulls;
      g.beginWork(under);
      assert.equal(f.pulls,prior+1);
      frames(g,12)
    }
  }finally{Iso.rotate(turn-Iso.turn)}
});

test('the ring follows visible water, bank and dry ground at the same world radius',()=>{
  const s=World.initial(),w=World.home(s),ground=Ground.bake(w,s,10);
  const ox=290,oy=160,width=580,height=390;
  ground.update(ox,oy,width,height);
  const marked=[],ctx={canvas:{width,height},fillRect(x,y,n){
    for(let i=0;i<n;i++)marked.push([x+i-ox,y-oy,this.fillStyle])
  }};
  const state={fishing:{x:-3,z:6.6,phase:'hooked',radius:1}};
  FishingView.aim(ctx,ground,ox,oy,state,{cursor:{x:-3,z:6.6}});
  const layers=new Set();
  for(const [u,v,c] of marked){
    const tile=ground.at(u,v);
    layers.add(!tile?'water':tile.face?'side':'top');
    const p=FishingView.cursor(ground,u+.5,v+.5,tile);
    const dist=World.dist(state.fishing,p);
    assert(dist<1.12);
    if(c==='#67ffd1')assert(Math.abs(dist-1)<.06)
  }
  assert.deepEqual(layers,new Set(['water','side','top']));
  marked.length=0;
  const cursor={x:-2,z:13};
  FishingView.aim(ctx,ground,ox,oy,state,{cursor});
  const extent=axis=>Math.max(...marked.map(q=>q[axis]))-Math.min(...marked.map(q=>q[axis]));
  assert(extent(0)>extent(1)*1.5,'a circle on the sea is foreshortened by the camera')
});
