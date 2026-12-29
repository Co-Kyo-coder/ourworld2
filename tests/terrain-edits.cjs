'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./canvas-fixture.cjs')({
  putImageData(img){this.canvas.img=img},
  getImageData(x,y,width,height){
    const img=this.canvas.img;
    if(!img)return this.createImageData(width,height);
    const data=new Uint8ClampedArray(4*width*height);
    for(let j=0;j<height;j++){
      const start=4*((y+j)*img.width+x);
      data.set(img.data.subarray(start,start+width*4),j*width*4)
    }
    return {width,height,data}
  }
});

function compare(a,b,minute,label){
  function draw(terrain){
    terrain.update(285,160,570,350);
    let lit;
    terrain.daylight({drawImage(c){lit=c.img.data}},285,160,1,minute,true);
    return lit
  }
  const left=draw(a),right=draw(b);
  assert.ok(Buffer.from(a.canvas.img.data).equals(Buffer.from(b.canvas.img.data)),label+' terrain');
  assert.ok(Buffer.from(a.mask.heights.buffer).equals(Buffer.from(b.mask.heights.buffer)),label+' depth');
  assert.ok(Buffer.from(left).equals(Buffer.from(right)),label+' sunlight');
  assert.deepEqual(a.foam,b.foam);
  for(let j=-160;j<190;j+=7)for(let i=-285;i<285;i+=7){
    const x=a.at(i,j),y=b.at(i,j);
    assert.equal(x?.id,y?.id);
    assert.equal(x?.kind,y?.kind);
    assert.deepEqual(x?.face,y?.face)
  }
}

test('local edits and replicated columns keep picking, water, shadow and terrain equal to a fresh bake',()=>{
  const s=Object.assign(World.initial(),{objects:[{kind:'lamp',x:-1,z:-3}],plots:{'2,3':{x:2,z:3,y:0}}});
  const a=Ground.bake(World.home(s),s,10),turn=Iso.turn;
  try{
    a.update(285,160,570,350);
    const heights=a.mask.heights;
    const edits=[
      ()=>{s.edits['1,2']=[0,1]},
      ()=>{s.shapes['1,2,1']='stairsZ';s.finishes['1,2,1']='sand'},
      ()=>{s.edits['1,2'].push(3);s.finishes['1,2,3']='path'},
      ()=>{s.edits=structuredClone({...s.edits,'-3,8':[0],'-3,7':[0]})},
      ()=>{s.edits['-3,8']=[];s.plots['2,3'].water=true},
      ()=>{s.edits={'-3,8':[-2],'2,2':[-3,0,1,2]};s.shapes={};s.finishes={'2,2,1':'paving'}},
      ()=>{s.edits['-3,8']=[-2,-1,0];s.plots['2,3'].water=false},
      ()=>{s.edits={};s.finishes={}}
    ];
    for(const [i,change] of edits.entries()){
      change();Iso.rotate(.19);
      const w=World.home(s);
      assert.ok(a.rebuild(w,s,10));
      compare(a,Ground.bake(w,s,10),600+3*i,'change '+i);
      assert.equal(a.mask.heights,heights)
    }
  }finally{Iso.rotate(turn-Iso.turn)}
});

test('live view uses the same terrain for a block edit, replacing it for a different island or building',t=>{
  const game=Game.create(document.createElement('canvas'));
  const bake=t.mock.method(Ground,'bake'),buffers=t.mock.method(Iso,'buffer');
  game.view.draw(game,1/60);
  const allocations=buffers.mock.callCount();
  assert.ok(allocations>0);
  game.s.edits['1,2']=[0,1];game.changed(true);
  game.view.draw(game,1/60);
  assert.equal(bake.mock.callCount(),1);
  assert.equal(buffers.mock.callCount(),allocations,'the shadow map and actor buffers are reused');
  game.s.objects.push({kind:'lamp',x:1,z:2,y:1});game.changed(true);
  game.view.draw(game,1/60);
  assert.equal(bake.mock.callCount(),2);
  game.s.level++;game.changed(true);
  game.view.draw(game,1/60);
  assert.equal(bake.mock.callCount(),3)
});
