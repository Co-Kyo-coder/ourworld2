'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const wh=require('./warehouse-fixture.cjs');
require('../src/pack-ui.js');
const I=Inventory;

test('sheets stack by thickness alone, including obsolete roll grades, and survive split and transfer',()=>{
  for(const k of ['doughSheet','eggSheet']){
    let pack=I.insert(I.empty(),{[k]:1}).pack;
    for(const thickness of [1,2,3,1])pack=I.insert(pack,{[k]:1},{thickness}).pack;
    pack=I.insert(pack,{[k]:1},{thickness:1,quality:2}).pack;
    assert.equal(new Set(pack.items.map(I.stackKey)).size,4);
    assert.deepEqual(pack.items.map(i=>[i.thickness,I.rank(k,i),i.n]),[
      [undefined,0,1],[1,0,3],[2,0,1],[3,0,1]
    ]);
    const [,thin,medium]=pack.items;
    assert.match(I.move(pack,{...thin,n:1,x:medium.x,y:medium.y}).error,/厚度/);
    pack=I.quickInsert(pack,k,1,thin.id).pack;
    const split=pack.items.at(-1);
    assert(split.pocket);
    assert(I.sameStack(thin,split));
    const put=I.transfer(pack,I.storeGrid(),{...split,thickness:3,x:0,y:0,pocket:false});
    assert.equal(put.pack.items[0].thickness,1);
    const op={...put.pack.items[0],x:medium.x,y:medium.y};
    assert.match(I.transfer(put.pack,put.rest,op).error,/厚度/);
    const back=I.transfer(put.pack,put.rest,{...op,x:thin.x,y:thin.y});
    assert.equal(back.pack.items[1].n,3);
    assert(I.valid(back.pack,{[k]:6}))
  }
});

test('bag labels, warehouse saves and loose ground piles keep all three thicknesses distinct',()=>{
  let g=island();
  const k='eggSheet';
  for(const thickness of [1,2,3])assert(g.award({[k]:2},{},false,{thickness,quality:thickness-1}));
  assert(g.award({[k]:1},{},false,{thickness:3}));
  const find=t=>g.pack().items.find(i=>i.k===k&&i.thickness===t);
  assert(g.award({dough:1},{},false,2));
  const panel={addEventListener(){},classList:{contains:()=>true},querySelector:()=>null};
  global.addEventListener=()=>{};
  const ui=PackUI(g,panel,{notice(){},render(){},esc:s=>s,ico:k=>k,btn:t=>t});
  delete global.addEventListener;
  ui.reset();
  const view=ui.view();
  for(const name of ['薄','适中','厚'])assert(view.includes('鸡蛋面饼（'+name+'）'));
  assert.doesNotMatch(view,/鸡蛋面饼（.+?） · (普通|优良|稀有)/);
  assert.match(view,/aria-label="面团 ×1"[^>]*data-prepared/);
  assert.doesNotMatch(view,/piece-(dough|eggSheet)\s[^>]*data-quality/);
  assert(wh.move(g,{id:find(2).id,one:true}));
  assert(g.bagOp({action:'leave',id:find(3).id,n:1}));
  g=Game.create();
  assert.equal(wh.building(g.own).grid.items[0].thickness,2);
  assert.equal(wh.building(g.own).grid.items[0].quality,undefined);
  const [drop]=g.groundDrops();
  assert.equal(drop.thickness,3);
  assert.equal(drop.quality,undefined);
  Object.assign(g.p,{x:drop.x,z:drop.z,y:drop.y});
  g.useNearby();
  assert.equal(g.groundDrops().length,0);
  assert(wh.move(g,{k}));
  g=Game.create();
  assert.deepEqual([1,2,3].map(t=>find(t).n),[2,2,3]);
  assert([1,2,3].every(t=>!Object.hasOwn(find(t),'quality')));
  assert(I.valid(g.pack(),g.own.bag))
});

test('invalid sheet metadata is rejected on insert and load, including warehouse and loose drops',()=>{
  const g=island(),k='doughSheet';
  assert(g.award({[k]:3},{},false,{thickness:2}));
  const id=g.pack().items.find(i=>i.k===k).id;
  assert(wh.move(g,{id,one:true}));
  assert(g.bagOp({action:'leave',id,n:1}));
  for(const thickness of [null,0,-1,1.5,'1',4]){
    assert(I.insert(I.empty(),{[k]:1},{thickness}).error);
    for(const get of [s=>s.pack.items.find(i=>i.k===k),s=>wh.building(s).grid.items[0],s=>s.drops[0]]){
      const state=structuredClone(g.own);
      get(state).thickness=thickness;
      assert.throws(()=>Game.decode(state))
    }
  }
  assert(I.insert(I.empty(),{[k]:1},{thickness:1,quality:3}).error);
  assert(I.insert(I.empty(),{butter:1},{thickness:1}).error);
  const state=structuredClone(g.own);
  state.pack.items.find(i=>i.k!==k).thickness=1;
  assert.throws(()=>Game.decode(state))
});
