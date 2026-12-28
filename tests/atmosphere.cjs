'use strict';
const assert=require('node:assert/strict');
require('./canvas-fixture.cjs')({
  putImageData(image){
    this.canvas.rgba=Buffer.from(image.data);
    this.canvas.uploads=(this.canvas.uploads||0)+1
  }
});

// Replay a changing frame with and without a prior fog image. Capture the
// actual upload, so skipping a necessary texture update also fails the test.
const mist=Atmosphere.create(),w={home:true},p={x:0,z:0};
const width=320,height=148,heights=new Int16Array(width*height).fill(-128);
const ground={canvas:{width,height},ox:160,oy:74,mask:{heights}};
let day=1,time=0;
function draw(layer,actor=false){
  layer.begin(ground,w,day);
  if(actor){
    const stamp=layer.actor(null,101,6,0);
    stamp([1,1,0,1],[-1000,-1000,0,-1000],2,1,27,1,1,1)
  }
  let canvas;
  layer.draw({save(){},restore(){},drawImage(c){canvas=c}},ground.ox,ground.oy,p,.85,time);
  return canvas
}
function check(actor=false){
  const cached=draw(mist,actor),fresh=draw(Atmosphere.create(),actor);
  assert(cached.rgba.equals(fresh.rgba),'cached fog must match an independent draw');
  return cached.rgba
}
const start=check();
time=.05;
assert.equal(draw(mist).uploads,1,'unchanged fog reuses the uploaded image');
assert(!check(true).equals(start),'actor changes the column');
assert(check().equals(start),'the sea reappears as the actor leaves');
heights[75*width+272]=50;
assert(!check().equals(start),'a terrain edit is visible in the same tick');
p.x=5;
check(); // Previously clear pixels now need their own optical depth.
p.x=0;heights.fill(-128);
assert(check().equals(start));
day=.15;
assert(!check().equals(start));
time=.11;check();
Iso.rotate(.37);check();
ground.ox+=9;check();
ground.canvas.width=216;ground.mask.heights=new Int16Array(216*height).fill(-128);
w.home=false;check();
console.log('Fog volume, silhouettes and upload reuse passed.');
