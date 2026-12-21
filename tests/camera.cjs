// Projection and the model renderer should be testable without a browser or native dependencies.
const assert=require('node:assert/strict');
global.window=global;
require('../src/raster.js');
require('../src/skins.js');
const near=(v,w)=>v.forEach((n,i)=>assert(Math.abs(n-w[i])<1e-8,`${n} != ${w[i]}`));
const directions=new Set();
for(let step=0;step<4;step++){
  assert.equal(Iso.turn,step);
  for(const [x,z,h] of [[0,0,0],[.5,-3.9,-5],[-7,10,6],[31,22,1]]){
    near(Iso.inverse(...Iso.project(x,z,h),h),[x,z]);
    near(Iso.world(...Iso.local(x,z)),[x,z]);
    near(Iso.movement(...Iso.heading(x,z)),[x,z]);
  }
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
  for(const [x,z,h] of [[.5,-3.9,-5],[-7,10,6],[31,22,1]]){
    near(Iso.inverse(...Iso.project(x,z,h),h),[x,z]);
    near(Iso.world(...Iso.local(x,z)),[x,z]);
    near(Iso.movement(...Iso.heading(x,z)),[x,z]);
  }
  Iso.rotate(-turn);
  assert.equal(Iso.turn,0);
}

const read=o=>Skins.parse(JSON.stringify(o));
const hand=Array(6).fill('AAAAAA');
const old={format:'tidehaven-skin-1',name:'旧衣',palette:{A:'#fedcba'},head:Array(20).fill('A'.repeat(21)),
  body:Array(15).fill('A'.repeat(12)),leftHand:hand,rightHand:hand};
const converted=read(old);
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
global.document={createElement:()=>({getContext:()=>({
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  putImageData(img){last=Buffer.from(img.data)}
})})};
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
for(const weapon of ['sword','gun','bow']){
  assert(!frame({weapon}).equals(frame({weapon,attack:.5})));
}
console.log('camera / six-part 3D models / legacy import passed');

// Project real block faces. A back object must disappear only up to the
// parapet. A foreground object at the exact same screen pixel stays visible.
require('../src/world.js');
require('../src/ground.js');
require('../src/buildings.js');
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
  for(const k of ['crate','door','radio','radioUsed']){
    const mesh=Iso.model(k);
    assert(mesh.up>0&&mesh.r>0&&mesh.elevation.some(v=>v>0));
  }
  Iso.rotate(1)
}
console.log('terrain visibility, picking and solid props at four camera angles passed');

