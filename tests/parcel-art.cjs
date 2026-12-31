'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./canvas-fixture.cjs')();

test('the parcel has a compact, distinct silhouette in every island view',()=>{
  const start=Iso.turn;
  try{
    for(let turn=0;turn<4;turn++){
      const m=Iso.model('parcel');
      assert.ok(m.r>9&&m.r<=16&&m.up>14&&m.up<=22);
      assert.ok(m.pixels.filter(Boolean).length>200);
      assert.ok(m.up<Iso.model('warehouse').up);
      Iso.rotate(1)
    }
  }finally{Iso.rotate(start-Iso.turn)}
});

test('each unopened parcel draws once without spilling its contents into the loose loot view',t=>{
  const g=Game.create(document.createElement('canvas'));
  const parcel=x=>({x,y:0,z:1,parcel:true,loot:{wood:2,iron:1}});
  const loose={x:0,y:0,z:2,loot:{stone:1}};
  Object.assign(g.s,{objects:[],plots:{},minute:720,drops:[parcel(-1),parcel(1),loose]});
  g.changed(true);
  const models=t.mock.method(Iso,'draw'),items=t.mock.method(ItemModels,'draw');
  function frame(){
    models.mock.resetCalls();items.mock.resetCalls();
    g.view.draw(g,0);
    assert.deepEqual(items.mock.calls.map(c=>c.arguments[1]),['stone']);
    return models.mock.calls.filter(c=>c.arguments[1]==='parcel').map(c=>c.arguments.slice(2))
  }
  assert.deepEqual(frame(),[g.view.screen(-1,1,0),g.view.screen(1,1,0)]);
  g.s.drops.shift();
  assert.deepEqual(frame(),[g.view.screen(1,1,0)]);
  g.s.drops.shift();
  assert.deepEqual(frame(),[])
});
