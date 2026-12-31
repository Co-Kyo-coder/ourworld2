'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
require('./game-fixture.cjs').install({persist:true});
require('../src/carry.js');
const {tab,link}=require('./coop-fixture.cjs');
const piece=(k,x,z)=>({kind:'display',k,x,z,y:0});
const legacy=(...displays)=>({...World.initial(),displayVersion:undefined,displays});

test('legacy displays expand in place without taking another original tile',()=>{
  const globe=piece('starGlobe',-2,1),watch=piece('watch',-1,2);
  assert.deepEqual(Game.decode(legacy({...globe})).displays,[globe]);
  for(const order of [[globe,watch],[watch,globe]]){
    const s=Game.decode(legacy(...structuredClone(order)));
    assert.deepEqual(s.displays,order.map(o=>o===globe?{...o,packed:true}:o));
    assert.deepEqual(Game.decode(structuredClone(s)).displays,s.displays)
  }
});

test('the first display keeps contested expansion space without moving either piece',()=>{
  const whale=piece('whale',-2,1),lamp=piece('portLamp',-1,0);
  for(const [a,b] of [[whale,lamp],[lamp,whale]]){
    const s=Game.decode(legacy({...a},{...b}));
    assert.deepEqual(s.displays,[a,{...b,packed:true}])
  }
});

test('a later loose drop near a display does not run the old layout conversion again',()=>{
  const globe=piece('starGlobe',-2,1);
  for(const island of [Game.decode(legacy({...globe})),{...World.initial(),displays:[{...globe}]}]){
    island.drops.push({x:-.34,z:1.65,y:0,manual:true,loot:{wood:1}});
    assert.deepEqual(Game.decode(island).displays,[globe])
  }
});

test('legacy pieces use one tile when an adjacent cell cannot support the new footprint',()=>{
  for(const [item,extra] of [
    [piece('whale',1,1),{}], // Starter farm at (2,1).
    [piece('whale',1,0),{}], // Fence at (2,0).
    [piece('vase',0,0),{}], // Protected spawn at (0,1).
    [piece('barometer',-2,1),{edits:{'-1,2':[0,1]}}],
    [piece('barometer',-2,1),{edits:{'-1,2':[]}}],
    [piece('barometer',-2,1),{drops:[{x:-1,z:2,y:0,manual:true,loot:{wood:1}}]}]
  ]){
    const s=Game.decode({...legacy({...item}),...extra});
    assert.deepEqual(s.displays,[{...item,packed:true}])
  }
});

test('an obstructed piece stays boxed until its original item fits back into the pack',()=>{
  const globe=piece('starGlobe',-1,2);
  IslandSave.persist(legacy(globe,piece('watch',0,3)));
  const before=Game.create();
  assert.deepEqual(before.own.displays[0],{...globe,packed:true});
  before.own.displays.pop();
  assert(before.save());
  const g=Game.create(),packed=g.own.displays[0],{pack,bag}=g.own;
  assert.deepEqual(packed,{...globe,packed:true});
  assert.equal(g.find(),packed);
  g.own.pack=Inventory.insert(Inventory.empty('none'),{pass:6}).pack;
  g.own.bag={pass:6};
  g.useNearby();
  assert.deepEqual(g.own.displays,[{...globe,packed:true}]);
  assert.deepEqual(g.own.bag,{pass:6});
  Object.assign(g.own,{pack,bag});
  assert(g.useNearby());
  assert.deepEqual(g.own.displays,[]);
  assert.equal(g.own.bag.starGlobe,1);
  const item=g.pack().items.find(i=>i.k==='starGlobe');
  assert.deepEqual(Inventory.shape(item),{w:2,h:2});
  assert(!item.packed);
  assert(g.selectCollectible(item.k,item.id));
  assert(!g.canDisplay({x:1,z:1,y:0}));
  assert(g.beginWork(globe));
  assert.deepEqual(Game.create().own.displays,[globe])
});

test('invalid display packaging flags are rejected before migration',()=>{
  for(const packed of [1,'false',null,{}]){
    assert.throws(()=>Game.decode(legacy({...piece('whale',1,1),packed})),/存档格式无效/)
  }
});

test('moving the case keeps it boxed across reload and a co-op visit until the owner retrieves it',()=>{
  const original=piece('starGlobe',1,1);
  IslandSave.persist(legacy(original));
  const g=Game.create();
  assert.equal(Carry.take(g,original),'');
  assert.equal(g.hand().held.packed,true);
  assert.equal(Carry.place(g,-1,2),'');
  const moved={...original,x:-1,z:2,packed:true};
  assert.deepEqual(Game.create().own.displays,[moved]);
  const host=tab(new Map([[Game.SAVE,JSON.stringify(g.own)]])),guest=tab();
  const {flush}=link(host,guest);
  assert.deepEqual(structuredClone(guest.g.s.displays),[moved]);
  guest.g.interact(guest.g.s.displays[0]);flush();
  assert.equal(host.g.own.displays.length,1);
  assert(host.g.useNearby());host.tick(.06,{});flush();
  assert.equal(host.g.own.bag.starGlobe,1);
  assert(!guest.g.own.bag.starGlobe);
  assert.equal(guest.g.s.displays.length,0)
});
