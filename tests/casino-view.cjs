'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fixture=require('./canvas-fixture.cjs');
fixture();
for(const name of ['kitchen-hands','kitchen-view','casino-view'])require('../src/'+name+'.js');
function station(kind,inside=false){
  const g=Game.create(document.createElement('canvas'));
  const o={kind,x:inside?3:-2,z:inside?0:1,turn:inside?1:0,y:0,built:true};
  g.own.objects=[o];
  if(inside)g.own.objects.push({kind:'largeCabin',x:6,z:0,y:0,built:true});
  g.changed(true);
  const c=fixture.captureCanvas('canvas');
  c.clientWidth=640;c.clientHeight=480;
  function draw(opts){
    CasinoView.draw(c,kind,{world:g.w,facility:o,progress:1,skin:g.mySkin,bet:{pick:'red'},...opts});
    return c.rgba
  }
  return {draw,c}
}
function changed(a,b){
  assert.equal(a.length,b.length);
  let n=0;
  for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])n++;
  return n
}
test('the handle moves, all three reels settle independently and the win effect clears without changing the draw',t=>{
  const {draw}=station('slotMachine');
  const result={reels:['beacon','beacon','beacon']};
  const idle=draw({result});
  assert(changed(idle,draw({result,progress:.19}))>2000);
  for(let i=0;i<3;i++){
    const reels=result.reels.slice();reels[i]='shell';
    assert(changed(idle,draw({result:{reels}}))>150)
  }
  t.mock.method(Math,'random',assert.fail);
  const full=draw({result,elapsedWin:.48,big:true});
  const quiet=draw({result,elapsedWin:.48,big:true,reduced:true});
  assert(changed(full,idle)>changed(quiet,idle));
  assert.deepEqual(draw({result}),idle)
});
test('every wheel pocket settles under the ball, only highlighted bets change, and reducing motion still displays the final result',()=>{
  const {draw,c}=station('roulette');
  const red=draw({}),black=draw({bet:{pick:'black'}});
  assert(changed(red,black)>400);
  const result={number:0};
  const landed=draw({result,reduced:true});
  assert(changed(landed,draw({result,progress:.4}))>2000);
  assert.deepEqual(draw({result}),landed);
  // The ball comes to rest at the near edge of the wheel, above the pocket.
  const x=Math.floor(c.width/2),y=Math.floor(c.height*.69);
  for(const number of Casino.wheel){
    const frame=draw({result:{number}});
    let bright=0;
    for(let v=y-9;v<=y+9;v++)for(let u=x-6;u<=x+6;u++){
      const p=4*(v*c.width+u);
      if(frame[p]>188&&frame[p+1]>188&&frame[p+2]>188)bright++
    }
    assert(bright>8,'pocket '+number)
  }
  c.clientWidth=375;c.clientHeight=395;
  draw({result});
  assert(Math.abs(c.width/c.height-375/395)<.005)
});
test('a nearby cabin wall cannot obscure the first-person machine',()=>{
  const outside=station('slotMachine'),inside=station('slotMachine',true);
  const a=outside.draw({}),b=inside.draw({}),{width,height}=inside.c;
  for(let y=Math.floor(.4*height);y<.6*height;y++){
    const start=4*(y*width+Math.floor(.43*width));
    assert.deepEqual(a.subarray(start,start+120),b.subarray(start,start+120))
  }
});
