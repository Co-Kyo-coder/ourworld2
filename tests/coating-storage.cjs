'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const wh=require('./warehouse-fixture.cjs');
const I=Inventory;

test('cut grade and breadcrumb grade are independent through stacking, splitting and transfers',()=>{
  for(const k of ['breadedCod','breadedSquid']){
    let pack=I.empty();
    for(const quality of [0,1,2])for(const crumbQuality of [undefined,1,2]){
      const source=crumbQuality?{quality,crumbQuality}:quality;
      pack=I.insert(pack,{[k]:1},source).pack;
      pack=I.quickInsert(pack,k,1,undefined,false,source).pack
    }
    assert.equal(new Set(pack.items.map(I.stackKey)).size,9);
    assert(pack.items.every(i=>i.n===2));
    const [plain,good,best]=pack.items;
    assert.equal(I.rank(k,best),0);
    assert(!Object.hasOwn(plain,'crumbQuality'));
    assert.match(I.move(pack,{...good,x:best.x,y:best.y,n:1}).error,/面包糠/);
    const split=I.quickInsert(pack,k,1,best.id).pack;
    const pocket=split.items.at(-1);
    assert(pocket.pocket&&I.sameStack(best,pocket));
    // A destination request may not change the original stack's grades.
    const put=I.transfer(split,I.storeGrid(),{...pocket,quality:2,crumbQuality:1,x:0,y:0,pocket:false});
    const stored=put.pack.items[0];
    assert(I.sameStack(stored,best));
    assert(I.transfer(put.pack,put.rest,{...stored,x:plain.x,y:plain.y}).error);
    const back=I.transfer(put.pack,put.rest,{...stored,quick:true});
    assert.equal(back.pack.items.find(i=>I.sameStack(best,i)).n,2);
    assert(I.valid(back.pack,{[k]:18}))
  }
});

test('water follows dough, pastry and noodles separately from crust thickness and quality',()=>{
  for(const k of ['wetFlour','dough','doughSheet','cheeseDough','butterDough','rawApplePie','cutNoodles','wideStrips','fineStrips']){
    let pack=I.empty();
    const source=Cooking.hasCrust(k)?{quality:1,thickness:2}:{quality:1};
    for(const waterLevel of [undefined,100,1,99,101,200,1])
      pack=I.insert(pack,{[k]:1},{...source,waterLevel}).pack;
    assert.deepEqual(pack.items.map(i=>[i.waterLevel,i.n]),[[undefined,2],[1,2],[99,1],[101,1],[200,1]]);
    assert.equal(new Set(pack.items.map(I.stackKey)).size,5);
    assert(pack.items.every(i=>i.thickness===source.thickness&&I.rank(k,i)===(k==='doughSheet'?0:1)));
    const [,dry,other]=pack.items;
    assert.match(I.move(pack,{...dry,x:other.x,y:other.y,n:1}).error,/用水量/);
    if(source.thickness){
      pack=I.insert(pack,{[k]:1},{quality:1,thickness:1,waterLevel:1}).pack;
      assert(!I.sameStack(dry,pack.items.at(-1)));
      assert.notEqual(I.stackKey(dry),I.stackKey(pack.items.at(-1)))
    }
  }
});

test('warehouse, loose drops and pickup preserve preparation data across saves',()=>{
  for(const [k,source] of [
    ['flouredCod',2],['breadedSquid',{quality:2,crumbQuality:1}],['breadedCod',{quality:0,crumbQuality:2}],
    ['rawApplePie',{quality:2,thickness:1,waterLevel:76}],['wideStrips',{quality:1,waterLevel:140}]
  ]){
    let g=island();
    assert(g.award({[k]:3},{},false,source));
    const original=g.pack().items.find(i=>i.k===k);
    assert(wh.move(g,{id:original.id,one:true}));
    assert(g.bagOp({action:'leave',id:original.id,n:1}));
    g=Game.create();
    assert(I.sameStack(wh.building(g.own).grid.items[0],original));
    const [drop]=g.groundDrops();
    assert(I.sameStack({...drop,k},original));
    Object.assign(g.p,{x:drop.x,y:drop.y,z:drop.z});
    g.useNearby();
    assert.equal(g.groundDrops().length,0);
    assert(wh.move(g,{k}));
    g=Game.create();
    assert.equal(g.pack().items.find(i=>I.sameStack(i,original)).n,3);
    assert(I.valid(g.pack(),g.own.bag))
  }
});

test('overflow stacks only matching preparations before and after warehouse delivery',()=>{
  const g=island(),full=I.insert(I.empty('none'),{med:6}).pack;
  assert(full);
  const deliver=(k,source)=>g.award({[k]:1},{},true,source,full);
  for(const crumbQuality of [1,2,2])assert(deliver('breadedCod',{quality:1,crumbQuality}));
  for(const waterLevel of [80,110,80])assert(deliver('butterDough',{quality:2,thickness:2,waterLevel}));
  const drops=g.groundDrops();
  assert.deepEqual(drops.filter(d=>d.loot.breadedCod).map(d=>[d.quality,d.crumbQuality,d.loot.breadedCod]),
    [[1,1,1],[1,2,2]]);
  assert.deepEqual(drops.filter(d=>d.loot.butterDough).map(d=>[d.quality,d.thickness,d.waterLevel,d.loot.butterDough]),
    [[2,2,80,2],[2,2,110,1]]);
  assert(!deliver('breadedCod',{quality:1,crumbQuality:3}));
  const warehouse=wh.building(g.own);
  assert(deliver('breadedSquid',{quality:2,crumbQuality:1}));
  assert.equal(warehouse.grid.items[0].crumbQuality,1);
  assert.equal(warehouse.grid.items[0].quality,2);
  assert.equal(Game.decode(structuredClone(g.own)).drops.length,4)
});

test('ineligible and malformed metadata cannot enter inventory, warehouse or loose-drop saves',()=>{
  for(const [k,invalid] of [
    ['breadedCod',[...[null,-1,0,1.5,'1',3].map(crumbQuality=>({crumbQuality})),{crumbQuality:2,quality:3},
      {waterLevel:100},{thickness:1}]],
    ['doughSheet',[...[null,-1,0,1.5,'1',201].map(waterLevel=>({waterLevel})),{waterLevel:1,crumbQuality:2}]],
    ['flouredCod',[{crumbQuality:1}]],['eggSheet',[{waterLevel:45}]],['butter',[{crumbQuality:2},{waterLevel:1}]]
  ]){
    const g=island();
    assert(g.award({[k]:3}));
    const {id}=g.pack().items.find(i=>i.k===k);
    assert(wh.move(g,{id,one:true}));
    assert(g.bagOp({action:'leave',id,n:1}));
    for(const fields of invalid){
      assert(I.insert(I.empty(),{[k]:1},fields).error);
      assert(I.quickInsert(I.empty(),k,1,undefined,false,fields).error);
      assert(I.place(I.empty(),k,1,0,0,false,false,fields).error);
      for(const get of [s=>s.pack.items.find(i=>i.k===k),s=>wh.building(s).grid.items[0],s=>s.drops[0]]){
        const save=structuredClone(g.own);
        Object.assign(get(save),fields);
        assert.throws(()=>Game.decode(save))
      }
    }
  }
});
