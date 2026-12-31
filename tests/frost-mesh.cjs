'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./canvas-fixture.cjs')();

function scene(t){
  const layer=RoyalMesh.create(),make=Iso.buffer;
  const w={solid:()=>false,heightAt:()=>0},sight={visible:()=>true};
  const burst={type:'iceBurst',source:7,skill:'nova',x:0,z:0,radius:2.55,age:.23,life:.46};
  const c={enemies:[],shots:[],fx:[burst]};
  let buf;
  t.mock.method(Iso,'buffer',(...args)=>buf=make(...args));
  function render(q=.5,quiet=false){
    burst.age=burst.life*q;
    const before=structuredClone(c);
    const shown=layer.build(c,w,sight,160,160,320,256,quiet);
    assert.deepEqual(c,before);
    return shown&&buf
  }
  return {layer,w,sight,burst,render}
}

test('only named frost-eye attacks grow ice, with a visible rise, break and thaw',t=>{
  const {burst,render,sight}=scene(t);
  delete burst.source;assert(!render());
  burst.source=7;delete burst.skill;assert(!render());
  burst.skill='frost';assert(!render());
  for(const [skill,radius,inner=0] of [['nova',2.55],['iceRing',4.9,2.3],['hail',1.15],['overload',1.8]]){
    Object.assign(burst,{skill,radius,inner});
    const sprouting=render(.11).pixels.filter(Boolean).length;
    const full=render().pixels.slice();
    assert(full.filter(Boolean).length>sprouting);
    assert(new Set(full).size>=6);
    assert.notDeepEqual(full,render(.5,true).pixels);
    const shards=render(.76).pixels.slice();
    assert.notDeepEqual(full,shards);
    assert(render(.94).pixels.filter(Boolean).length<shards.filter(Boolean).length);
    assert(!render(1))
  }
  sight.visible=()=>false;assert(!render())
});

test('ice spreads outwards inside the danger band and stops at walls',t=>{
  const {burst,w,render}=scene(t);
  Object.assign(burst,{skill:'iceRing',radius:4.9,inner:2.3});
  const buf=render();
  // Reconstruct the horizontal extent of every facet before projection.
  let far=0;
  const face=buf.face;
  buf.face=(points,color)=>{
    for(const [u,v,h] of points){
      const [x,z]=Iso.inverse(u-160,v-160,h/Iso.Y),r=Math.hypot(x,z);
      assert(r>=burst.inner&&r<=burst.radius);
      far=Math.max(far,r)
    }
    face(points,color)
  };
  render(.13);assert(far>burst.inner&&far<4);
  render(.53);assert(far>4);
  render(.8);
  w.solid=(x,z)=>Math.hypot(x,z)>2;
  assert(!render())
});

test('player pixels remain readable through foreground ice and terrain clips the mesh',t=>{
  const {layer,render}=scene(t);
  const buf=render(),index=buf.depth.findIndex(h=>h>Iso.Y*1.5);
  assert(index>=0);
  const avatar=new Uint32Array(9).fill(1),depth=new Float32Array(9);
  layer.actor(index%320,Math.floor(index/320),0,true)(avatar,depth,3,1,1,1,0,1);
  assert.equal(buf.pixels[index]>>>24,72);
  layer.draw(document.createElement('canvas').getContext('2d'),{covers:()=>true});
  assert(!buf.pixels.some(Boolean))
});
