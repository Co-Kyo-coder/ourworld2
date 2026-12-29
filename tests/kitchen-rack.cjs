'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fixture=require('./canvas-fixture.cjs');
fixture();
require('../src/kitchen-food.js');
require('../src/kitchen-hands.js');
require('../src/kitchen-view.js');

const canvas=(width=120,height=96)=>Object.assign(fixture.captureCanvas('canvas'),{width,height});
const tools=['cut','roll','spread','stir','hand','lid','fire','mitt','fry'];
test('the kitchen rack frames distinct shaded tools and furniture on transparent backgrounds',()=>{
  const renders=new Set();
  for(const key of [...tools,...World.buildGroups.厨房家具]){
    const c=canvas(),{width:w,height:h}=c;
    KitchenView.tool(c,key);
    const colors=new Set();
    let count=0,l=w,r=0,t=h,b=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const index=(y*w+x)*4;
      if(!c.rgba[index+3])continue;
      colors.add(c.rgba.readUInt32LE(index));
      count++;
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
    }
    assert.ok(l>0&&r<w-1&&t>0&&b<h-1,key+' fits inside the frame');
    assert.ok(Math.max((r-l)/w,(b-t)/h)>.8&&count>w*h*.14,key+' uses the available space');
    assert.ok(colors.size>12,key+' has distinct shaded surfaces');
    const signature=c.rgba.toString('base64');
    assert(!renders.has(signature),key);renders.add(signature)
  }
});

test('redrawing a rack on a new canvas reuses pixels and resizing refreshes them',()=>{
  const first=canvas(),copy=canvas(),smaller=canvas(60,48);
  KitchenView.tool(first,'stir');
  copy.getContext('2d').createImageData=()=>assert.fail('repeated rack draw rebuilt the mesh');
  KitchenView.tool(copy,'stir');
  assert.deepEqual(copy.rgba,first.rgba);
  KitchenView.tool(smaller,'stir');
  assert.equal(smaller.rgba.length,60*48*4);
  assert(smaller.rgba.some(Boolean));
  KitchenView.tool(first,'stir');
  assert.deepEqual(first.rgba,copy.rgba)
});

test('heating equips a matched pair of mitts or a right-hand skimmer without hiding the food',()=>{
  const g=Game.create(document.createElement('canvas')),skin=g.mySkin;
  for(const [tool,station,inputs] of [['bake','oven',['dough']],['fry','pot',['flouredCod','cookingOil']]]){
    const facility={kind:station,x:-2,z:1,y:0,built:true};
    g.own.objects=[facility];g.changed(true);
    const batch={inputs,station,progress:0,heat:55};
    const frame={skin,station,tool,batch,world:g.w,facility,fire:2,counter:true,supported:true,
      transition:1,output:Kitchen.operation(batch).output,time:1.2};
    const rigs=[];
    KitchenHands.draw({rig(boxes,palette,x,y,z){rigs.push({boxes,palette,x,y,z})}},frame);
    if(tool==='bake'){
      assert.equal(rigs.length,2);
      for(const [i,{boxes,palette,x}] of rigs.entries()){
        assert(x*(2*i-1)>.25);
        assert.equal(palette.fabric,'#f25738');
        assert(boxes.filter(b=>b[6]==='seam').length>10)
      }
    }else{
      const [left,basket,right]=rigs;
      assert.equal(left.palette,skin.palette);
      assert.equal(right.palette,skin.palette);
      assert(basket.x>.2&&basket.x<right.x&&basket.z<right.z);
      assert(basket.boxes.some(b=>b[6]==='w'&&b[2]>200))
    }
    const c=canvas(448,252);
    KitchenView.draw(c,frame);
    const before=c.rgba;
    KitchenView.draw(c,{...frame,active:true});
    assert(!before.equals(c.rgba));
    for(let y=100;y<158;y++){
      const start=(y*c.width+177)*4,end=start+94*4;
      assert(before.subarray(start,end).equals(c.rgba.subarray(start,end)),tool+' centre stays clear')
    }
  }
});
