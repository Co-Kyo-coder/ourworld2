'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fixture=require('./canvas-fixture.cjs');
fixture();
require('../src/kitchen-food.js');
require('../src/kitchen-view.js');

const canvas=fixture.captureCanvas('canvas');
canvas.width=290;canvas.height=185;
const g=Game.create(document.createElement('canvas'));
const facility={kind:'cuttingBoard',x:-2,z:1,y:0,built:true};
g.own.objects=[facility];g.changed(true);
function draw(station,batch,extra={}){
  KitchenView.draw(canvas,{world:g.w,facility,station,batch,time:.42,...extra});
  return canvas.rgba
}

test('every tofu recipe shows each ingredient arriving, independently of selection order',()=>{
  for(const output of ['roastedSoybeans','tofu','tomatoTofu','cabbageTofu','porkTofu','prawnTofu','friedTofu','tofuPatties']){
    const {inputs,station,tool}=Cooking.processes.find(p=>p.output===output);
    const atRest=draw(station,{inputs});
    assert(atRest.equals(draw(station,{inputs:[...inputs].reverse()})),output);
    assert(atRest.equals(draw(station,{inputs,heat:0},{tool})),output);
    for(const added of inputs){
      const partial=inputs.filter(k=>k!==added);
      assert(!atRest.equals(draw(station,{inputs:partial})),output+' without '+added);
      assert(!atRest.equals(draw(station,{inputs},{added,transition:.35})),output+' dropping '+added)
    }
  }
});

test('salt disperses in soy milk and curds gather before the finished block is lifted out',()=>{
  const frame=heat=>draw('pot',{inputs:['soyMilk','salt'],heat},{tool:'boil'});
  const phases=[0,25,52,75].map(frame);
  for(let i=1;i<phases.length;i++)assert(!phases[i-1].equals(phases[i]));
  assert(phases.at(-1).equals(draw('pot',{inputs:['tofu'],heat:75})))
});

test('only distinct strokes across the slab turn tofu into mince, which settles into its stored shape',()=>{
  const inputs=['tofu'],cut=(cuts,done=false)=>draw('cuttingBoard',{inputs,cuts},{tool:'cut',done});
  const fine=Array.from({length:10},(_,i)=>32+4*i);
  const coarse=[40,52,64];
  assert(!cut([]).equals(cut(coarse)));
  assert(cut(coarse).equals(cut([...coarse,40,52,64])));
  assert(!cut(coarse,true).equals(cut(fine,true)));
  assert(cut(fine,true).equals(draw('cuttingBoard',{inputs:['tofuMince']})))
});
