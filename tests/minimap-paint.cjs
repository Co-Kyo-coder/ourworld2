'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
// Capture the north-up texture before the camera follows or rotates it.
require('./canvas-fixture.cjs')({
  putImageData({data,width,height},x,y){
    const c=this.canvas;
    c.rgba??=Buffer.alloc(c.width*c.height*4);
    (c.writes??=[]).push([width,height]);
    for(let row=0;row<height;row++){
      const i=row*width*4;
      c.rgba.set(data.subarray(i,i+width*4),((y+row)*c.width+x)*4)
    }
  },
  drawImage(texture){this.canvas.texture=texture}
});
require('../src/minimap.js');

function draw(s,w=World.home(s),large=false){
  const canvas=document.createElement('canvas');
  Mini.draw(canvas,{w,s,p:{x:0,z:1,y:0}},large);
  return canvas.texture
}

test('the minimap patches visible tops once and shares them with the enlarged map',()=>{
  const s=World.initial();
  s.edits['1,2']=[0,1,2];
  const w=World.home(s),texture=draw(s,w),base=Buffer.from(texture.rgba);
  texture.writes.length=0;
  s.finishes={'1,2,1':'rock'};
  assert.equal(draw(s,w),texture);
  assert.deepEqual(texture.writes,[],'a painted side is hidden from above');
  s.finishes={...s.finishes,'1,2,2':'planks'};
  assert.equal(draw(s,w),texture);
  assert.equal(draw(s,w,true),texture);
  assert.deepEqual(texture.writes,[[10,10]]);
  assert.notEqual(Buffer.compare(texture.rgba,base),0);
  assert.equal(w.byCell['1,2'].kind,'grass');
  s.finishes={};
  assert.equal(draw(s,w,true),texture);
  assert.deepEqual(texture.writes,[[10,10],[10,10]]);
  assert.equal(Buffer.compare(texture.rgba,base),0)
});

test('batch updates and resets match a fresh texture at the shore, dock and raised ground',()=>{
  const s=World.initial();
  s.level=World.islandLevels.length-1;
  // An object outside the land can shift the texture origin by half a pixel.
  s.objects.push({x:-16.85,z:-12.45,kind:'lamp'});
  const w=World.home(s),texture=draw(s,w),materials=Object.keys(World.surfaces);
  for(let pass=0;pass<3;pass++){
    s.finishes={};
    if(pass<2)for(const [i,{x,z,y}] of w.tiles.entries()){
      if(!pass||i%3)s.finishes[World.finishKey(x,z,y)]=materials[(i+pass)%materials.length]
    }
    assert.equal(draw(s,w),texture);
    assert.equal(Buffer.compare(texture.rgba,draw(s).rgba),0,'pass '+pass)
  }
});

test('turning and opening the atlas keep remote exits without rescanning scenery',()=>{
  let probes=0,markers=0;
  const tree={get kind(){probes++;return 'pine'},x:1,z:1};
  const map={w:3,h:3,grid:['~~~','...','~~~'],elevation:['000','012','000'],
    objects:[tree,{kind:'exit',x:2,z:1}]};
  // Nothing in the local query supplies this exit. It must come from the chart.
  const g={w:{map,objects:[]},p:{x:0,z:1,dx:1,dz:0}};
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  ctx.fillRect=function(){if(this.fillStyle==='#33ff8c77')markers++};
  Mini.draw(canvas,g);
  assert.ok(probes);
  probes=0;
  const turn=Iso.turn;
  try{
    Iso.rotate(.25);
    Mini.draw(canvas,g);
    Mini.draw(canvas,g,true)
  }finally{Iso.rotate(turn-Iso.turn)}
  assert.equal(markers,3);
  assert.equal(probes,0)
});
