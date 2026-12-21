'use strict';
const assert=require('node:assert/strict');
global.window=global;
global.document={createElement(tag){
  assert.equal(tag,'canvas');
  const canvas={};
  canvas.getContext=()=>({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData(img){canvas.rgba=img.data}
  });
  return canvas
}};
for(const file of ['raster','skins','world','inventory','item-models'])require('../src/'+file+'.js');

function draw(k,yaw,scale=1,hide=false){
  let image,count=0,near=-Infinity,far=Infinity;
  const ctx={drawImage(canvas,x,y){
    assert(Number.isFinite(x)&&Number.isFinite(y));
    image=Buffer.from(canvas.rgba)
  }};
  ItemModels.draw(ctx,k,0,0,{yaw,scale,occlude(pixels,depth,w,ox,oy,unit){
    for(let n=0;n<pixels.length;n++){
      if(!pixels[n])continue;
      const x=n%w,y=Math.floor(n/w);
      assert(x>0&&x<w-1&&y>0&&y<w-1,k+' clipped on canvas');
      assert(Math.abs(x-ox)<=16*scale&&y-oy>=-30*scale&&y-oy<=3*scale,k+' exceeds item slot');
      if(depth[n]<-1e7)continue; // one-pixel outline
      assert(Number.isFinite(depth[n]));
      near=Math.max(near,depth[n]*unit);
      far=Math.min(far,depth[n]*unit);
      count++
    }
    if(hide)pixels.fill(0)
  }});
  // A narrow shaft can be nearly parallel to the screen at a quarter turn.
  assert(count>=10&&near-far>(scale>1?2:.5),k+' missing model surface at '+yaw);
  assert(image&&image.some(Boolean)!==hide,k+' ignored the terrain mask');
  return image
}

const images=new Set();
for(const k of Object.keys(Inventory.spec)){
  const front=draw(k,.36,3.25);
  assert(!images.has(front.toString('base64')),k+' repeats an existing model');
  images.add(front.toString('base64'));
  assert(!front.equals(draw(k,1.45,3.25)),k+' does not turn');
  for(let i=0;i<16;i++)draw(k,i*Math.PI/8);
  draw(k,.36,.8,true)
}
console.log(images.size+' unique 3D items, preview rotation, bounds, depth and occlusion passed.');
