'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./canvas-fixture.cjs')();
require('../src/kitchen-food.js');
require('../src/kitchen-view.js');

// Inspect the pot without the ladle or the stove obscuring its contents.
// Leave the burner off between samples to exclude steam and bubbles.
const point=KitchenView.camera(400,300,'pot').point;
function contents(inputs,heat,extra={}){
  const pieces=[],surface=[];
  KitchenFood.draw({
    box(x,y,z,w,h,d,color,transform){
      const center=[x,y+h/2,z];
      pieces.push({center:transform?transform(center):center,w,h,d,color})
    },
    face(points,color){surface.push({points,color})}
  },{station:'pot',point,batch:{inputs,heat},tool:Kitchen.match('pot',inputs).tool,...extra});
  return {pieces,surface}
}

test('the broth current moves solids in either direction independently of the ladle angle',()=>{
  for(const inputs of [['strawberry','honey'],['breadSlices','milk','egg'],['tomatoSlices','milk','butter'],
    ['blueberryMash'],['appleSlices','honey'],['appleMash'],['tomatoBase'],['cutNoodles','tomatoSlices'],
    ['wideStrips','tomatoSlices','porkSlices']]){
    const sample=(swirl,x)=>contents(inputs,0,{swirl,pointer:{down:true,x,y:55}}).pieces;
    assert.deepEqual(sample(.6,36),sample(.6,64));
    assert.notDeepEqual(sample(.6,36),sample(-.6,36));
    assert.notDeepEqual(sample(.6,36),sample(0,36))
  }
});

test('a passing ladle submerges local ingredients without dragging the whole pot',()=>{
  const inputs=['strawberry','honey'];
  const before=contents(inputs,0).pieces;
  const after=contents(inputs,0,{active:true,pointer:{down:true,x:55,y:55}}).pieces;
  let moved=0;
  for(const [i,{center:[x,y,z]}] of before.entries()){
    const [u,v,w]=after[i].center;
    assert.equal(u,x);assert.equal(w,z);
    if(v<y)moved++
  }
  assert(moved>0&&moved<before.length)
});

test('pulp and tomato pieces shrink progressively as they colour the broth, even without a spoon',()=>{
  for(const inputs of [['strawberryMash'],['blueberryMash'],['appleMash'],['tomatoBase'],['tomatoSlices','wideStrips']]){
    let volume=Infinity,tint;
    for(const heat of [0,20,42,65]){
      const {pieces,surface}=contents(inputs,heat);
      const next=pieces.reduce((sum,p)=>sum+p.w*p.h*p.d,0);
      assert(next<volume,inputs.join('+')+' at '+heat);
      assert.notEqual(surface[0].color,tint);
      volume=next;tint=surface[0].color
    }
  }
});

test('each ribbon width bends during boiling and follows the current',()=>{
  for(const key of ['fineStrips','cutNoodles','wideStrips']){
    const noodles=(heat,swirl)=>contents([key],heat,{swirl}).surface
      .filter(({points})=>points.some(p=>p[1]!==points[0][1])).map(f=>f.points);
    const raw=noodles(0,0),hot=noodles(60,0);
    assert.notDeepEqual(raw,hot);
    assert.notDeepEqual(hot,noodles(60,1))
  }
});
