'use strict';
const {install}=require('./game-fixture.cjs');
const pixels=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)});
// Capture the rasterizer output before any display transforms.
function captureCanvas(tag,onFrame){
  require('node:assert/strict').equal(tag,'canvas');
  const canvas={};
  const ctx={createImageData:pixels,putImageData(image){
    canvas.rgba=Buffer.from(image.data);
    onFrame?.(canvas.rgba)
  }};
  canvas.getContext=()=>ctx;
  return canvas
}
const gradient=()=>({addColorStop(){}});
module.exports=function canvasFixture(overrides={}){
  const motion={matches:false},sounds=[];
  global.innerWidth=1280;global.innerHeight=780;
  global.matchMedia=()=>motion;
  global.ImageData=class{constructor(w,h){Object.assign(this,pixels(w,h))}};
  global.document={createElement(){
    const c={width:100,height:100,toDataURL(){return ''}};
    const ctx=new Proxy({canvas:c,globalAlpha:1,measureText:t=>({width:t.length*8}),
      createImageData:pixels,getImageData:(x,y,w,h)=>pixels(w,h),
      createLinearGradient:gradient,createRadialGradient:gradient,...overrides},
      {get:(o,k)=>k in o?o[k]:()=>{}});
    c.getContext=()=>ctx;
    c.getBoundingClientRect=()=>({left:0,top:0,width:c.width,height:c.height});
    return c
  }};
  install({modules:'raster buildings nature icons skins attacks world inventory item-models vision carry ground impact reefs render machines combat characters quests tutorial phone game'.split(' ')});
  Sound.play=id=>sounds.push(id);
  return {motion,sounds}
};
module.exports.captureCanvas=captureCanvas;
