'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const wh=require('./warehouse-fixture.cjs'),I=Inventory;
const map={...require('../maps/01-snowpost.json'),enemies:[]};

function loot(g,goods,quality=0){
  if(!g.run)g.start(map);
  const box=g.w.objects.find(o=>o.kind==='container'&&!o.needs&&!o.used);
  box.loot=goods;box.grid=I.insert(I.empty('box'),goods,quality).pack;
  box.personal={};
  const z=box.z+Number(g.w.solid(box.x,box.z));
  Object.assign(g.p,{x:box.x,z,y:g.w.floor(box.x,z)});
  assert.equal(g.find(),box);
  g.interact();
  const {key,rev,grid}=g.container;
  assert.equal(g.takeLoot({action:'bulk',key,rev,put:false,stack:false,ids:grid.items.map(i=>i.id)}),
    Object.values(goods).reduce((n,v)=>n+v,0));
  g.closeSearch()
}

test('one click stores only the haul, merges across distant warehouses and keeps exact copies',()=>{
  const g=island(),s=g.own,a=wh.building(s);
  const b={...a,x:4,z:3,grid:I.insert(I.storeGrid(),{wood:16}).pack};
  s.objects.push(b);
  assert(g.award({gun:1,knife:4},{},false,1));
  const oldGun=I.equipped(g.pack(),'gun');oldGun.durability=7;
  const before=structuredClone(g.pack().items);
  const goods={wood:9,gun:1,knife:3,med:1,goldElixir:1,cod:1};
  loot(g,goods,k=>k==='cod'?Fish.roll(Math.random,k):4);
  const find=k=>g.pack().items.find(i=>i.k===k&&i.shared);
  find('gun').durability=19;find('med').durability=37;
  const affixes=structuredClone(find('goldElixir').affixes),fish=find('cod');
  g.finish(true,'安全撤离');
  assert.deepEqual(g.transferReturn(),{moved:16,left:0,shipped:false});
  assert.deepEqual(I.totals(b.grid),{wood:20});
  assert.deepEqual(I.totals(a.grid),{...goods,wood:5});
  assert.deepEqual(g.pack().items,before);
  assert.deepEqual(s.log[0].loot,goods);
  assert(!g.transferReturn());
  const home=Game.create(),stored=World.warehouses(home.own)[0].grid;
  assert(I.valid(home.pack(),home.own.bag));
  assert.deepEqual(home.pack().items,before);
  const at=k=>stored.items.find(i=>i.k===k);
  assert.equal(at('gun').quality,4);assert.equal(at('gun').durability,19);
  assert.equal(at('med').durability,37);assert.equal(at('knife').quality,4);
  assert.deepEqual(at('goldElixir').affixes,affixes);
  assert.deepEqual([at('cod').mm,at('cod').g],[fish.mm,fish.g]);
  assert(stored.items.every(i=>!i.shared));
  assert(!home.transferReturn())
});

test('missing or full warehouses never discard cargo and partial fits stay in the pack',()=>{
  const g=island(),s=g.own;
  loot(g,{wood:6,iron:2});g.finish(true,'撤离');
  const before=structuredClone(s.pack);
  assert.match(g.transferReturn().error,/建造仓库/);
  assert.deepEqual(s.pack,before);
  const store=wh.seed(s,{wood:20,core:118});
  assert.match(g.transferReturn().error,/空间不足/);
  assert.deepEqual(s.pack,before);
  store.grid.items[0].n=18;
  assert.deepEqual(g.transferReturn(),{moved:2,left:6,shipped:false});
  assert.equal(s.bag.wood,18);assert.equal(s.bag.iron,5);
  assert.equal(wh.count(s,'wood'),20);
  assert(I.valid(s.pack,s.bag));assert(!s.drops.length);
  assert(!g.transferReturn())
});

test('newly worn gear, mounted and held weapons are left equipped',()=>{
  const g=island(),store=wh.building(g.own);
  loot(g,{gun:1,dagger:1,helmet:1,core:1});
  const id=k=>I.equipped(g.pack(),k).id;
  assert(g.bagOp({action:'mount',id:id('gun'),k:'gun',mount:'main'}));
  assert(g.bagOp({action:'wear',slot:'head',id:id('helmet')}));
  g.bagOp({action:'equip',k:'dagger',id:id('dagger')});
  g.finish(true,'撤离');
  assert.equal(g.transferReturn().moved,1);
  assert.deepEqual(I.totals(store.grid),{core:1});
  assert.equal(I.mounted(g.pack(),'main').k,'gun');
  assert.equal(g.pack().gear.head,'helmet');
  assert.equal(g.own.weapon,'dagger');
  assert(I.valid(g.pack(),g.own.bag))
});

test('a partly emptied parcel survives a reload, stays separate from loose items and rejects stale actions',()=>{
  const g=island();
  loot(g,{wood:3,med:2});
  g.guest=true;g.s=World.initial();
  g.finish(true,'安全撤离');
  assert(g.transferReturn().shipped);
  const home=Game.create(),box=home.own.drops[0];
  assert(box.parcel);
  const invalid=structuredClone(home.own);
  invalid.drops[0].loot.wood++;
  assert.throws(()=>Game.decode(invalid));
  home.useNearby();
  const {key,rev,grid}=home.container,wood=grid.items.find(i=>i.k==='wood');
  const op={key,rev,action:'take',k:'wood',id:wood.id,n:1,quick:true};
  assert(!home.takeLoot({...op,action:'bulk',stack:false,put:true}));
  assert(!home.takeLoot({...op,action:'put',id:I.equipped(home.pack(),'wood').id}));
  assert.equal(home.takeLoot(op),1);assert(!home.takeLoot(op));
  assert.deepEqual(box.loot,{wood:2,med:2});
  const loaded=Game.create();
  assert.deepEqual(loaded.own.drops[0].loot,box.loot);
  assert.equal(loaded.own.bag.wood,15);
  loaded.own.drops.push({x:0,y:0,z:1,manual:true,loot:{wood:1}},{x:.1,y:0,z:1,manual:true,loot:{iron:2}});
  loaded.useNearby();
  assert.deepEqual(loaded.container.goods,{wood:1,iron:2});
  loaded.closeSearch();loaded.interactionChoice(1);
  assert.equal(loaded.interaction(loaded.find()).text,'打开快递盒');
  loaded.useNearby();
  assert(loaded.container.parcel);
  assert.deepEqual(loaded.container.goods,box.loot);
  const panel=require('./belt-fixture.cjs')(loaded).bar,html=panel.search();
  assert.match(html,/快递盒/);assert.doesNotMatch(html,/pack:putAll|data-hidden-id/);
  panel.command('takeAll');
  assert(!loaded.container);
  assert.equal(loaded.own.drops.length,2);
  assert(!Game.create().own.drops.some(d=>d.parcel))
});

test('a full survey pack and pocket fit in a single scrollable parcel',()=>{
  const g=island();
  g.own.pack=I.empty('survey');g.own.bag={};
  loot(g,{med:36});loot(g,{med:18});
  g.guest=true;g.s=World.initial();
  g.finish(true,'安全撤离');
  assert.equal(g.transferReturn().moved,54);
  const home=Game.create();
  assert.equal(home.own.drops.length,1);
  home.useNearby();
  const {grid}=home.container;
  assert.equal(grid.items.length,54);assert.equal(I.area(grid).h,9);
  assert(grid.items.every(i=>!i.pocket));
  const panel=require('./belt-fixture.cjs')(home).bar;
  assert.match(panel.search(),/nearby-list/);
  panel.command('takeAll');
  assert.equal(home.own.bag.med,54);
  assert(!home.own.drops.length)
});

test('result buttons dispatch once for the current island and never on failure',()=>{
  global.Icons={url:k=>k};global.addEventListener=()=>{};
  for(const file of ['buildings','pack-ui','roster','ui'])require('../src/'+file+'.js');
  const panel={addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[],classList:{toggle(){},remove(){}}};
  const elements={panel,veil:{},inSkin:{},inResident:{},inSave:{},toasts:{replaceChildren(){}}};
  let click;
  global.document={getElementById:id=>elements[id],querySelectorAll:()=>[],
    addEventListener(type,fn){if(type==='click')click=fn}};
  for(const outcome of ['home','guest','failure','skip']){
    const g=island(),store=wh.building(g.own);
    loot(g,{wood:3});
    if(outcome==='guest'){g.guest=true;g.s=World.initial()}
    const ui=Interface(g);
    const press=go=>click({target:{closest:()=>({dataset:{go}})}});
    g.finish(outcome!=='failure','返航');
    assert.equal(ui.page,'result');
    if(outcome==='failure'){
      assert.doesNotMatch(panel.innerHTML,/一键入库|快递回家/);
      assert(!g.returnCargo);continue
    }
    assert.match(panel.innerHTML,outcome==='guest'?/快递回家/:/一键入库/);
    if(outcome==='skip'){
      press('close');press('transferReturn');
      assert.equal(g.own.bag.wood,17);assert(!g.returnCargo);
      continue
    }
    press('transferReturn');press('transferReturn');
    assert.doesNotMatch(panel.innerHTML,/data-go="transferReturn"/);
    assert.match(panel.innerHTML,outcome==='guest'?/已寄出 3 件/:/已入库 3 件/);
    assert.equal(g.own.bag.wood,14);
    assert.equal(g.own.drops.length,outcome==='guest'?1:0);
    assert.equal(I.totals(store.grid).wood,outcome==='guest'?undefined:3);
    press('close');assert.equal(ui.page,'')
  }
});
