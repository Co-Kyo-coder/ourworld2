'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const halos=[];
const {motion}=require('./canvas-fixture.cjs')({
  createRadialGradient(){
    const stops=this.canvas.halo=[];
    return {addColorStop(at,color){stops.push(color)}}
  },
  drawImage(image,x,y,w,h){
    if(image.halo&&this.globalCompositeOperation==='screen')halos.push({x:x+w/2,y:y+h/2,colors:image.halo})
  }
});

test('reduced motion and reduced flashes keep a steady flame at the grip',()=>{
  function frame(time,opts){
    let image;
    Skins.drawRig({drawImage(){}},Skins.weaponRig(),0,0,{
      weapon:'torch',time,...opts,occlude:pixels=>image=pixels.slice()
    },0,96,.65,joint=>joint('torch',0,8,3,0,1.18));
    return image
  }
  const steady=frame(0,{steady:true});
  assert.deepEqual(steady,frame(.4,{steady:true}));
  assert.deepEqual(steady,frame(.4,{reduceFlash:true}));
  assert.notDeepEqual(steady,frame(.4,{torchLit:false}));
  assert.notDeepEqual(frame(0),frame(.4))
});

function pose(options,hide=false){
  const tips=[];
  let frame;
  Skins.draw({drawImage(){}},Skins.builtins[0],0,0,{
    ...options,firelight:(x,y,rise)=>tips.push({x,y,rise}),
    occlude(pixels){
      if(hide)pixels.fill(0);
      frame=pixels.slice()
    }
  });
  return {tips,frame}
}

test('fire follows the actual hand and never lights a stowed or occluded torch',()=>{
  const mounts={main:'torch',off:'torch',sling:'torch',active:'waist',offhand:'torch'};
  const opts={weapon:'torch',gear:{mounts}};
  const pair=pose(opts);
  assert.equal(pair.tips.length,2);
  assert(pair.tips[0].x<0&&pair.tips[1].x>0);
  assert(pair.tips.every(t=>t.rise>0&&t.y<0));
  assert.equal(pose({...opts,torchLit:false}).tips.length,0);
  assert.equal(pose({...opts,tool:'pick'}).tips.length,0);
  assert.equal(pose(opts,true).tips.length,0);
  const attack={attack:.54,stroke:Combat.stroke(0,.54,'torch')};
  const main=pose({weapon:'torch',offhand:'sword',...attack});
  const off=pose({weapon:'sword',offhand:'torch',handSide:1,...attack});
  assert.equal(main.tips.length,1);assert.equal(off.tips.length,1);
  assert.equal(main.tips[0].x,-off.tips[0].x);
  assert.notDeepEqual(pair.frame,pose({...opts,time:.35}).frame)
});

test('the home scene paints a separate halo for each flame and extinguishes both when a tool is selected',()=>{
  const g=Game.create(document.createElement('canvas'));
  g.own.minute=0;
  assert(g.award({torch:2}));
  for(const mount of ['main','off']){
    const {k,id}=g.pack().items.find(i=>i.k==='torch'&&!i.mount);
    assert(g.bagOp({action:'mount',id,k,mount}))
  }
  const draw=()=>{halos.length=0;g.view.draw(g,1/60);return halos.length};
  assert.equal(draw(),2);assert.notDeepEqual(halos[0],halos[1]);
  g.own.dynamicLighting=false;motion.matches=true;
  try{
    assert.equal(draw(),2);
    g.select('pick');assert.equal(draw(),0)
  }finally{motion.matches=false}
});

test('a wisp has a separate halo from a held torch and loses it on replacement',()=>{
  const g=Game.create(document.createElement('canvas'));
  g.own.minute=0;
  assert(g.award({torch:1}));
  const {k,id}=g.pack().items.find(i=>i.k==='torch');
  assert(g.bagOp({action:'mount',id,k,mount:'main'}));
  const draw=()=>{halos.length=0;g.view.draw(g,1/60);return halos.map(h=>h.colors)};
  const torch=draw();
  assert.equal(torch.length,1);
  const c=g.practice=Combat.create({});
  c.summons=[{kind:'wisp',slot:0,x:g.p.x+.6,z:g.p.z}];
  const both=draw();
  assert.equal(both.length,2);
  assert.notDeepEqual(both[0],both[1]);
  c.summons[0].kind='slime';
  assert.deepEqual(draw(),torch)
});

test('burning changes the visible enemy surface without expanding the hit mask or revealing covered pixels',()=>{
  const pixels=new Uint32Array(48*48);
  for(let j=8;j<39;j++)pixels.fill(0xff424242,j*48+12,j*48+30);
  const render=t=>{const copy=pixels.slice();Skins.burning(copy,48,24,t);return copy};
  const fire=render(.12);
  assert.notDeepEqual(fire,pixels);
  assert.notDeepEqual(fire,render(.51));
  assert.notDeepEqual(render(null),pixels);
  assert.deepEqual(fire.map(Boolean),pixels.map(Boolean))
});
