'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');

// Retain the source pixels read back by the full-frame exposure pass.
require('./canvas-fixture.cjs')({
  getImageData(x,y,width,height){
    const image=this.canvas.image;
    if(!image)return this.createImageData(width,height);
    this.canvas.readbacks=(this.canvas.readbacks||0)+1;
    assert.deepEqual([x,y,width,height],[0,0,image.width,image.height]);
    return {width,height,data:image.data.slice()}
  },
  putImageData(image){this.canvas.image=image}
});

function capture(draw){
  let pixels;
  draw({drawImage(c){pixels=Buffer.from(c.image.data)}});
  assert.ok(pixels);
  return pixels
}
function island(){
  const game=Game.create(document.createElement('canvas'));
  Object.assign(game.s,{objects:[{kind:'lamp',x:1,z:0,y:0},{kind:'lamp',x:-5,z:3,y:0}],
    plots:{},edits:{'2,2':[0,1,2],'-3,-1':[0,1]},minute:0});
  game.changed(true);
  return game
}

test('outdoor light bounds preserve every sample on water, terrain and vertical faces',()=>{
  const g=island(),ground=Ground.bake(g.w,g.s,10),start=Iso.turn;
  const draw=sight=>capture(ctx=>ground.darken(ctx,sight,220,180));
  try{
    for(const [turn,left,minute] of [[0,220,0],[0,252,0],[.37,188,0],[.71,264,660],[2,200,338]]){
      Iso.rotate(turn-Iso.turn);
      g.s.minute=minute;
      ground.update(left,160,440,320);
      const field=g.sight();
      assert.ok(field.outdoorLights);
      let fast=0,full=0;
      const actual=draw({...field,at:(x,z)=>{fast++;return field.at(x,z)}});
      const reference=draw({...field,outdoorLights:null,at:(x,z)=>{full++;return field.at(x,z)}});
      assert.ok(actual.equals(reference),'light mask at '+[turn,left,minute]);
      assert.ok(fast<full/2,'fewer world samples than a full scan');
      assert.ok(draw(field).equals(reference),'return from full scan')
    }
  }finally{Iso.rotate(start-Iso.turn)}
});

test('translated daylight matches a fresh bake across turns, sun ticks, painting and resize',()=>{
  const g=island(),ground=Ground.bake(g.w,g.s,10),start=Iso.turn;
  try{
    for(const [turn,x,y,minute,width=340,paint] of [
      [0,170,135,600],[0,204,164,600],[0,150,102,600],[.3,182,144,600],
      [.3,211,116,600],[.3,177,146,606],[.3,207,118,606,340,true],[.3,170,149,606,384]
    ]){
      Iso.rotate(turn-Iso.turn);
      if(paint)g.s.finishes={'1,1,0':'sand'};
      const draw=terrain=>{
        terrain.update(x,y,width,270);
        return capture(ctx=>terrain.daylight(ctx,x,y,1,minute,true))
      };
      const actual=draw(ground),reference=draw(Ground.bake(g.w,g.s,10));
      assert.ok(actual.equals(reference),'exposure at '+[turn,x,y,minute,width])
    }
  }finally{Iso.rotate(start-Iso.turn)}
});

test('changing only the sun keeps the source colours without another canvas read',()=>{
  const g=island(),ground=Ground.bake(g.w,g.s,10);
  function light(terrain,minute){
    terrain.update(160,120,320,240);
    return capture(ctx=>terrain.daylight(ctx,160,120,1,minute,true))
  }
  const first=light(ground,600);
  for(let i=1;i<=6;i++)assert.ok(light(ground,600+i/10).equals(first));
  for(const minute of [603,606,1170,600]){
    const result=light(ground,minute);
    assert.ok(result.equals(light(Ground.bake(g.w,g.s,10),minute)))
  }
  assert.equal(ground.canvas.readbacks,1)
});

test('bridge lights and rescued companions retain their light across expedition camera changes',()=>{
  const start=Iso.turn;
  try{
    for(const name of ['01-snowpost','02-tideport']){
      const g=Game.create(document.createElement('canvas'));
      g.start(require('../maps/'+name+'.json'));
      assert.equal(g.w.map.id,name.slice(3));
      g.s.minute=0;
      const ground=Ground.bake(g.w,g.s,10),lamp=g.w.bridgeLights[0];
      g.run.allies.push({x:lamp.x+5.25,z:lamp.z+3.2,hp:100});
      const sight=g.sight();
      assert.ok(sight.outdoorLights);
      for(const turn of [0,.29,2.1]){
        Iso.rotate(turn-Iso.turn);
        const [u,v]=Iso.project(lamp.x,lamp.z);
        const x=160-Math.round(u),y=120-Math.round(v);
        ground.update(x,y,320,240);
        const draw=field=>capture(ctx=>ground.darken(ctx,field,x,y));
        assert.ok(draw(sight).equals(draw({...sight,outdoorLights:null})),name+' at '+turn)
      }
    }
  }finally{Iso.rotate(start-Iso.turn)}
});
