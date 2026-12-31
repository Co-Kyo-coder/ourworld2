'use strict';
const wh=require('./warehouse-fixture.cjs');
const {expand}=require('./game-fixture.cjs');
const assert=require('node:assert/strict'),{test}=require('node:test');
const {saves,island}=require('./game-fixture.cjs').install({persist:true});
const I=Inventory;
const placeContents=g=>require('./loot-actions.cjs')(g,I);
const request=(g,k,n,x,y,rot=false)=>({key:g.container.key,rev:g.container.rev,k,n,x,y,rot});
const map={...require('../maps/01-snowpost.json'),enemies:[]};
function check(g){
  const counts={...g.own.bag};World.add(counts,g.run?.loot||{});
  assert(I.valid(g.pack(),counts));
  assert(I.valid(g.own.pack,g.own.bag));
  assert(I.load(g.pack())<=I.limit)
}
function item(g,k){return g.pack().items.find(i=>i.k===k)}
function waitForUse(g,seconds){
  assert(g.p.itemUse);
  for(let i=0;i<seconds*60;i++)g.tick(1/60,{});
  assert(!g.p.itemUse)
}
function buildStore(g,x,z){
  if(!World.knows(g.own,'warehouse'))g.own.learned.push('warehouse');
  g.tool='hammer';g.build='warehouse';assert(g.work({x,z,y:0}));
  return g.own.objects.at(-1)
}
test('only constructed warehouses store items, share a view by edge and split without moving contents',()=>{
  const g=island();
  assert(g.award({wood:24,stone:12}));
  assert(!g.own.storage);assert(!g.bagOp({action:'store',id:item(g,'wood').id}));
  const a=buildStore(g,1,1),b=buildStore(g,1,2),c=buildStore(g,1,3);
  for(const o of [a,b,c])assert.deepEqual(I.totals(o.grid),{});
  assert.deepEqual(World.connected(g.own,c),[c,b,a]);
  b.y++;assert.deepEqual(World.connected(g.own,a),[a]);b.y--;
  g.useNearby();assert.equal(g.container.shelves.length,3);
  const op={key:g.container.key,rev:g.container.rev,from:-1,to:2,...item(g,'wood'),x:10,y:9};
  assert(g.takeLoot(op));assert(!g.takeLoot(op));assert.equal(I.totals(c.grid).wood,2);
  assert(g.takeLoot({...op,rev:g.container.rev,from:2,to:0,id:c.grid.items[0].id}));
  assert.equal(I.totals(a.grid).wood,2);assert(!c.grid.items.length);
  const sword=item(g,'sword');sword.durability=12;
  assert(g.takeLoot({...op,rev:g.container.rev,...sword,pocket:false,x:9,y:8}));
  g.container=null;g.tool='pick';
  assert(!g.work({...c,o:c}));assert(g.own.objects.includes(c));
  assert(g.work({...b,o:b}));assert.deepEqual(World.connected(g.own,a),[a]);
  const h=Game.create(),[first,last]=World.warehouses(h.own);
  assert.equal(last.grid.items[0].durability,12);assert(!I.totals(first.grid).sword);
  h.interact(first);assert.equal(h.container.shelves.length,1);
  assert(!h.takeLoot({...op,key:h.container.key,rev:h.container.rev,from:1,to:-1}));
  const restored=buildStore(h,1,2);assert(!restored.grid.items.length);
  assert.equal(World.connected(h.own,last).length,3);check(h)
});

test('a warehouse view expires when construction spends stored materials',()=>{
  const g=island();assert(g.award({wood:14,stone:2}));const o=buildStore(g,1,1);
  g.interact(o);
  const box=g.container,wood=item(g,'wood');
  assert(g.takeLoot({key:box.key,rev:box.rev,from:-1,to:0,...wood,quick:true}));
  const rev=box.rev,old=box.grid.items.find(i=>i.k==='wood');
  buildStore(g,1,2);
  assert(box.rev>rev);
  assert.equal(box.goods.wood,wood.n-World.recipes.warehouse.wood);
  assert(!g.takeLoot({key:box.key,rev,from:0,to:-1,...old,quick:true}));
  check(g)
});

test('only empty backpacks can be stored, with compact footprints independent of capacity',()=>{
  for(const [type,h,capacity] of [['trail',2,25],['canvas',3,36],['survey',4,48]]){
    const {w,h:rows,key:k}=I.packs[type];
    assert.equal(w*rows,capacity);
    assert.deepEqual(I.shape({k}),{w:2,h});
    assert.deepEqual(I.shape({k,rot:true}),{w:h,h:2});
    const bag=I.insert(I.bagGrid(type),{pass:1}).pack;
    assert.match(I.collectBag(I.empty(),bag).error,/先取出/);
    const src=I.insert(I.empty(),{[k]:1}).pack;
    const op={...src.items[0],quick:true};
    for(const target of [I.storeGrid(),I.bagGrid('canvas'),I.empty('box'),I.empty()]){
      assert(I.transfer(src,target,op).pack);
      const loaded=I.copy(src);loaded.items[0].contents=bag;
      assert(!I.valid(loaded));
      assert(!I.transfer(loaded,target,op).pack);
      assert(!I.transfer(loaded,target,{...op,quick:false}).pack);
      assert.equal(target.items.length,0)
    }
  }
});

test('warehouse swaps move cargo and put the empty old pack inside the new pack',()=>{
  const g=island(),o=buildStore(g,1,1);
  wh.seed(g.own,{trailPack:1,surveyPack:1});
  g.interact(o);
  const sword=item(g,'sword'),wood=item(g,'wood');sword.durability=11;
  const op={...o.grid.items.find(i=>i.k==='trailPack'),key:g.container.key,rev:g.container.rev,action:'wearStore',from:0,to:-1};
  assert(g.takeLoot(op));assert(!g.takeLoot(op));
  assert.equal(g.pack().type,'trail');assert.equal(item(g,'wood').n,wood.n);
  assert.equal(item(g,'sword').durability,11);assert.equal(item(g,'sword').id,sword.id);
  assert.deepEqual(I.totals(o.grid),{surveyPack:1});
  assert.equal(g.own.bag.canvasPack,1);assert(!item(g,'canvasPack').pocket);
  assert.equal(I.cells(o.grid),8);assert(I.valid(o.grid,null,true));
  assert(!g.groundDrops().length);check(g);check(Game.create())
});

test('unfit replacements from inventory, warehouse and ground leave both sides untouched',()=>{
  const g=island(),o=buildStore(g,1,1);
  wh.seed(g.own,{trailPack:1,surveyPack:1});
  g.own.pack=I.insert(I.empty(),{trailPack:1,pass:26}).pack;
  g.own.bag=I.totals(g.pack());
  const spare=item(g,'trailPack');
  const unchanged=fn=>{
    const before=structuredClone(g.own),rev=g.container?.rev;
    assert(!fn());assert.deepEqual(g.own,before);assert.equal(g.container?.rev,rev);check(g)
  };
  unchanged(()=>g.bagOp({action:'wear',slot:'back',id:spare.id}));
  g.interact(o);
  unchanged(()=>g.takeLoot({...o.grid.items.find(i=>i.k==='trailPack'),key:g.container.key,rev:g.container.rev,action:'wearStore',from:0,to:-1}));
  g.container=null;
  assert(g.bagOp({action:'leave',id:spare.id}));
  const pile=g.groundDrops()[0];at(g,pile);g.interact(pile);
  assert.equal(g.container.packKey,'trailPack');
  unchanged(()=>g.takeLoot({action:'wearPack',key:g.container.key,rev:g.container.rev}));
  const heavy=I.insert(I.empty('trail'),{stone:120}).pack;
  assert.match(I.swapBag(heavy,I.bagGrid('survey')).error,/超重/);
  assert.equal(heavy.type,'trail')
});

test('a loaded ground bag must fit both loads and can consolidate split stacks',()=>{
  const pack=I.insert(I.empty(),{pass:24,elixir:2}).pack;
  const full=I.insert(I.bagGrid('trail'),{pass:2}).pack;
  assert.match(I.swapBag(pack,full).error,/装不下/);
  const other=I.insert(I.bagGrid('trail'),{elixir:3}).pack;
  const plan=I.swapBag(pack,other);
  assert.deepEqual(I.totals(plan.pack),{pass:24,elixir:5});
  assert(!plan.outgoing.items.length);assert(I.valid(plan.pack));
  assert.equal(I.totals(other).elixir,3);assert.equal(I.totals(pack).elixir,2)
});
function at(g,o){
  const z=o.z+Number(o.kind==='container'&&g.w.solid(o.x,o.z));
  Object.assign(g.p,{x:o.x,z,y:g.w.floor(o.x,z)})
}
function chest(g,loot){
  const box=g.w.objects.find(o=>o.kind==='container');
  box.loot=loot;at(g,box);assert.equal(g.find(),box);return box
}
function bulk(g,put,stack=false){
  const {key,rev,grid}=g.container;
  return {key,rev,action:'bulk',put,stack,ids:grid.items.map(i=>i.id)}
}

test('bulk stacks fill only existing slots in either direction and full transfers keep personal loot separate',()=>{
  const g=island();assert(g.award({gun:2,helmet:1,sulfurSeed:2,elixir:3}));
  const [held,other]=g.pack().items.filter(i=>i.k==='gun');
  held.durability=7;other.durability=18;
  g.bagOp({action:'equip',k:'gun',id:held.id});
  g.bagOp({action:'wear',slot:'head',id:item(g,'helmet').id});
  g.start(map);
  const o=chest(g,{wood:10,elixir:4,watch:1});g.interact();
  const initial=I.totals(g.pack()),size=g.pack().items.length;
  const first=bulk(g,false,true);
  assert.equal(g.takeLoot({...first,ids:[first.ids[0]]}),6);
  assert(!g.takeLoot(first));assert.equal(g.container.rev,1);
  assert.deepEqual(g.container.goods,{wood:4,elixir:4,watch:1});
  assert.equal(g.takeLoot(bulk(g,false,true)),2);
  assert.equal(g.pack().items.length,size);
  assert.equal(g.takeLoot(bulk(g,true,true)),19);
  assert.deepEqual(g.container.goods,{wood:20,elixir:5,watch:1});
  assert.equal(o.grid.items.length,3);check(g);
  const rev=g.container.rev;
  assert(!g.takeLoot(bulk(g,true,true)));assert.equal(g.container.rev,rev);
  assert.equal(g.takeLoot(bulk(g,false)),26);
  assert.deepEqual(g.run.loot,{wood:10,elixir:4,watch:1});assert(o.used);check(g);
  assert(g.takeLoot(bulk(g,true)));
  assert.deepEqual(I.totals(g.pack()),{gun:1,helmet:1,sword:1,sulfurSeed:2});
  assert.equal(g.own.weaponId,held.id);assert.equal(item(g,'gun').durability,7);
  assert.equal(o.grid.items.find(i=>i.k==='gun').durability,18);
  assert.deepEqual(g.run.loot,{});check(g);
  assert(g.takeLoot(bulk(g,false)));assert(o.used);check(g);
  assert.deepEqual(I.totals(g.own.pack),initial);
  assert.deepEqual(g.run.loot,{wood:10,elixir:4,watch:1})
});

test('bulk deposit searches all linked shelves for partial stacks before allocating slots',()=>{
  const g=island();assert(g.award({wood:16,stone:8}));const a=buildStore(g,1,1),b=buildStore(g,1,2);
  a.grid=I.insert(a.grid,{wood:19,stone:17}).pack;
  b.grid=I.insert(b.grid,{wood:18,stone:19}).pack;
  const original=I.totals(g.pack());
  g.interact(a);
  assert.equal(g.takeLoot(bulk(g,true,true)),7);
  for(const unit of [a,b])assert.deepEqual(I.totals(unit.grid),{wood:20,stone:20});
  assert.equal(g.own.bag.wood,original.wood-3);
  const bWood=b.grid.items[0];bWood.n-=2;
  g.interact(a);
  const before=g.own.bag.wood;
  assert(g.takeLoot(bulk(g,true)));
  assert.equal(I.totals(b.grid).wood,20);
  assert.equal(I.totals(a.grid).wood,20+before-2);check(g);
  assert(g.takeLoot(bulk(g,false)));
  assert(I.valid(a.grid,null,true)&&I.valid(b.grid,null,true));check(g);
  const reloaded=Game.create();check(reloaded);
  assert.deepEqual(I.totals(reloaded.pack()),I.totals(g.pack()))
});

test('a full pack accepts partial merges, skips oversized items and never spills stack-only moves into a free slot',()=>{
  const g=island();
  g.own.pack=I.insert(I.empty('none'),{iron:13,pass:4}).pack;
  g.own.bag=I.totals(g.pack());g.start(map);
  chest(g,{armor:1,iron:10,watch:1});g.interact();
  assert.equal(g.takeLoot(bulk(g,false,true)),2);
  assert.equal(g.pack().items.length,5);
  assert.equal(g.takeLoot(bulk(g,false)),8);
  assert.deepEqual(g.container.goods,{armor:1,watch:1});
  assert(!g.takeLoot(bulk(g,false)));check(g);
  const p=I.insert(I.empty('trail'),{stone:121}).pack;
  assert.equal(I.quickInsert(p,'stone',14,undefined,true).n,1)
});

test('nearby bulk actions only collect reachable drops and refresh the original piles together',()=>{
  const g=island();
  for(const k of ['wood','wood','med'])assert(g.bagOp({action:'leave',k,id:item(g,k).id,n:1}));
  g.useNearby();assert(g.container.nearby);
  const last=g.groundDrops().at(-1);last.x+=10;
  assert(!g.takeLoot(bulk(g,true)));
  assert.equal(g.takeLoot(bulk(g,false,true)),2);
  assert(!g.container);assert.deepEqual(g.groundDrops(),[last]);
  assert.equal(g.own.bag.wood,14);assert.equal(g.own.bag.med,2);check(g)
});

test('rectangles rotate, reject overlaps and edges, split and merge only up to the stack cap',()=>{
  const {pack:p}=I.insert(I.empty(),{wood:23,core:2});
  assert.deepEqual(p.items.map(a=>a.n),[20,3,1,1]);
  const [wood,part,core,other]=p.items,initial=JSON.stringify(p);
  for(const [x,y] of [[4,0],[-1,1],[1,1.2],[5,5],[1,Infinity]]){
    assert(I.move(p,{...wood,x,y}).error);
  }
  assert(I.move(p,{...core,x:other.x,y:other.y}).error);
  assert(I.move(p,{...part,x:0,y:0}).error);
  assert.equal(JSON.stringify(p),initial);
  const split=I.move(p,{...wood,n:5,x:4,y:3,rot:true});
  assert.deepEqual(I.shape(split.pack.items.at(-1)),{w:1,h:2});
  const combined=I.move(split.pack,{...wood,n:15,x:part.x,y:part.y});
  assert.deepEqual(combined.pack.items.map(i=>i.n),[18,1,1,5]);
  const merged=I.move(combined.pack,{...combined.pack.items.at(-1),x:part.x,y:part.y});
  assert.deepEqual(merged.pack.items.map(i=>i.n),[20,1,1,3]);
  assert(I.valid(merged.pack,{wood:23,core:2}))
});

test('weapon rank probabilities, damage, durability limits and legacy defaults',()=>{
  const counts=[0,0,0,0,0];
  for(let i=0;i<10000;i++)counts[I.rollQuality(()=>(i+.5)/10000)]++;
  assert.deepEqual(counts,[5500,2700,1200,500,100]);
  const p=I.insert(I.empty('survey'),{gun:5},(()=>{let q=0;return ()=>q++})()).pack;
  assert.deepEqual(p.items.map(I.damageBonus),[0,20,50,100,200]);
  assert.deepEqual(p.items.map(I.durability),[120,156,210,300,480]);
  assert(I.valid(p,{gun:5}));
  const last=p.items.at(-1);
  last.durability++;assert(!I.valid(p));last.durability--;
  for(const invalid of [-1,5,1.5,'2',null]){last.quality=invalid;assert(!I.valid(p))}
  delete last.quality;delete last.durability;
  assert.equal(I.durability(last),120);
  assert.equal(I.damageBonus(last),0);
  assert(I.valid(p))
});

test('different knife grades stay separate through split, storage and shift-click',()=>{
  let p=I.insert(I.empty(),{knife:6},1).pack;
  p=I.insert(p,{knife:6},4).pack;
  const [a,b]=p.items;
  assert.equal(I.move(p,{...b,x:a.x,y:a.y}).error,'不同品质无法堆叠');
  const box=I.transfer(p,I.storeGrid(),{...b,n:3,quick:true,quality:0});
  assert.equal(box.pack.items[0].quality,4);
  const r=I.transfer(box.pack,box.rest,{...box.pack.items[0],quick:true,stackOnly:true});
  assert.deepEqual(r.pack.items.map(i=>[i.quality,i.n]),[[1,6],[4,6]]);
  const split=I.quickInsert(r.pack,'knife',2,b.id);
  assert.equal(split.pack.items.at(-1).quality,4)
});

test('registered item tags describe combat, ingredients and materials independently of drop eligibility',()=>{
  const has=(k,...tags)=>tags.every(tag=>I.spec[k].tags.includes(tag));
  for(const [k,d] of Object.entries(I.spec)){
    assert(d.tags.length&&d.tags.every(tag=>I.tags[tag]===tag),k);
    assert.equal(new Set(d.tags).size,d.tags.length,k);
    assert.equal(typeof d.randomDrop,'boolean',k);
    assert(Array.isArray(d.sources)&&d.sources.every(source=>typeof source==='string'&&source),k);
    if(d.randomDrop)assert(World.expeditionLoot.has(k),k);
    if(['weapon','gear','pack','accessory'].includes(d.group))assert(has(k,'战斗用品',I.groupNames[d.group]),k);
    if(['ammo','aid','tool'].includes(d.group))assert(has(k,'战斗辅助',I.groupNames[d.group]),k)
  }
  assert(!Object.hasOwn(I.tags,'杂物'));
  for(const k of ['scrap','lacquer','wire'])assert(has(k,'材料')&&!has(k,'工艺品'),k);
  for(const k of World.collectibles)assert(has(k,'工艺品')&&!has(k,'材料'),k);
  for(const k of Object.keys(Fish.species))assert(has(k,'食材','渔获')&&I.spec[k].randomDrop,k);
  assert(has('prawn','甲壳类')&&has('cod','鱼类')&&has('squid','头足类'));
  assert(has('herb','医疗材料','材料')&&has('repairKit','维修','工具'));
  for(const k of ['dish','bread','sulfurSeed','goldIngot','cursedGold','goldChart','goldElixir','brassKey','pass','wolfBell','bearing'])
    assert(!I.spec[k].randomDrop,k);
  for(const k of World.weaponPlans)assert.deepEqual(I.spec[k].sources,['frostEye','warden'],k);
  for(const [k,a] of Object.entries(World.accessories)){
    const plan=I.spec[k+'Plan'];
    assert(plan.randomDrop,k);
    assert.deepEqual(plan.sources,a.boss?[a.boss]:[],k)
  }
});

test('every item has a stage independent of its fixed, rolled or cooking quality',()=>{
  const second=new Set(['sevenTag','sevenTagPlan','goldChart','goldIngot','cursedGold','goldElixir','goldElixirPlan',
    ...['knifeMaster','lethalBelt','lookoutSling','trailBracer','rangerRing','tideSeal','goldReel',
      'patrolSling','loggersBracer','windSpool','coastGuardTab','tideEarring','prospectorLens'].flatMap(k=>[k,k+'Plan']),
    'gustScroll','refreshScroll',
    'goldOre','auricSteel','heartwood','flaxCord','reefPearl','reefHelmet','reefArmor','giltHelmet','giltArmor',
    'timberAxe','windBow','reefSpear','giltSaber','patrolRifle','reefShotgun','giltPistol','giltRound','giltShell']);
  for(const [k,def] of Object.entries(I.spec)){
    assert.equal(def.stage,second.has(k)?2:1,k);
    const rolls=k!=='poisonPotion'&&['weapon','accessory','gear'].includes(def.group);
    assert.equal(I.graded(k),rolls,k);
    if(!rolls&&!I.preparedFood(k))assert(!I.validQuality(k,4),k);
    if(!I.preparedFood(k)&&k!=='dish'){
      const grade=rolls&&!World.exclusiveWeapon(k)?'随机品质':I.quality(k).name;
      assert.equal(I.qualityLabel(k),'第 '+def.stage+' 阶段 · '+grade,k)
    }
  }
  assert.equal(I.maxLife({k:'collector'}),30);
  assert.equal(I.maxLife({k:'med'}),World.salve.capacity);
  assert.equal(I.qualityLabel('goldElixir',{quality:1}),'第 2 阶段 · 优良')
});

test('both weapon stages set per-design condition limits and retain legacy values',()=>{
  const second={timberAxe:185,windBow:170,reefSpear:165,giltSaber:210,patrolRifle:175,reefShotgun:165,giltPistol:155};
  for(const k of World.weapons){
    const spec=I.spec[k];
    assert.equal(spec.stage,second[k]?2:1,k);
    if(k==='poisonPotion'){
      assert.equal(I.rank(k,{k}),1);assert.equal(spec.maxDurability,undefined);assert.equal(spec.max,5);
      continue
    }
    assert.equal(I.rank(k,{k}),0,k);
    if(World.isKnife(k)){assert.equal(spec.maxDurability,undefined);assert.equal(spec.max,20);continue}
    const max=second[k]|| (k==='torch'?300:k==='sword'?80:k==='carbine'?240:['bow','dagger','mace','spear'].includes(k)?100:
      ['gun','crossbow','saber','glaive','maul','greataxe'].includes(k)?120:['rifle','greatsword'].includes(k)?180:150);
    assert.equal(spec.maxDurability,max,k);
    const p=I.insert(I.empty('survey'),{[k]:2}).pack;
    assert.equal(p.items.length,2,k);
    assert.equal(I.durability({k}),max);
    const [a,b]=p.items;
    assert.equal(a.durability,max,k);
    b.durability=1;
    assert.equal(I.durability(a),max);
    assert.equal(I.equipped(p,k,b.id),b);
    assert.equal(I.equipped(p,k,-1),a);
    assert.equal(I.equipped(p,'knife',a.id),undefined);
    assert(I.valid(p));
    for(const invalid of [0,-1,max+1,1.2,'1',null]){
      b.durability=invalid;assert(!I.valid(p),k)
    }
  }
  const p=I.insert(I.empty(),{knife:21}).pack;
  assert.deepEqual(p.items.map(i=>i.n),[20,1]);
  assert.equal(I.spec.knife.maxDurability,undefined);
  assert.equal(I.grams(p),21*70);
  assert.equal(I.durability(p.items[0]),undefined);
  const selected=p.items[1];
  const next=I.quickInsert(p,'knife',1,selected.id);
  assert(I.equipped(next.pack,'knife',selected.id).pocket);
  selected.durability=1;assert(!I.valid(p))
});

test('moving, rotating and resizing preserve weapon identity, wear and selection',()=>{
  const p=I.insert(I.empty(),{sword:2}).pack;
  const second=p.items[1];
  Object.assign(second,{durability:7,shared:13});
  const move=I.quickInsert(p,'sword',1,second.id);
  assert.equal(move.id,second.id);
  assert(move.pack.items[1].pocket);assert(!second.pocket);
  const turn=I.move(move.pack,{...second,x:5,y:3,rot:true,durability:80});
  assert(turn.pack);
  const small=I.change(turn.pack,'trail').pack;
  const held=I.equipped(small,'sword',second.id);
  assert.equal(held.durability,7);assert.equal(held.shared,13);assert(I.valid(small));
  const s=I.prepare({...World.initial(),pack:small,bag:I.totals(small),weapon:'sword',weaponId:second.id,raidBeltVersion:1});
  assert.equal(s.weaponId,second.id);
  assert.equal(I.equipped(s.pack,s.weapon,s.weaponId).durability,7);
  delete s.weaponId;
  assert.equal(I.prepare(s).weaponId,p.items[0].id)
});

test('moving a weapon between packs trusts only its source durability',()=>{
  for(const quick of [false,true]){
    const p=I.place(I.empty(),'gun',1,0,0,false).pack;
    const gun=p.items[0];
    assert.equal(gun.durability,I.spec.gun.maxDurability);
    Object.assign(gun,{durability:9,personal:true,shared:77});
    const box=I.insert(I.empty('box'),{gun:1}).pack;
    const moved=I.transfer(p,box,{...gun,x:2,quick,durability:119});
    assert(I.valid(moved.pack,undefined,true));
    assert.equal(moved.rest.items.length,0);
    const stored=moved.pack.items.find(i=>i.id===moved.id);
    assert.equal(stored.durability,9);
    assert(!('personal' in stored||'shared' in stored));
    const back=I.transfer(moved.pack,moved.rest,{...stored,quick:!quick,durability:99});
    assert.equal(back.pack.items[0].durability,9);
    assert.equal(back.rest.items[0].durability,I.spec.gun.maxDurability);
    assert.equal(gun.durability,9)
  }
});

test('mass uses every unit and the worn pack relief, independently of cell count',()=>{
  const p=I.insert(I.empty('trail'),{stone:120}).pack;
  assert.equal(I.grams(p),42000);
  assert.equal(I.load(p),29400);
  assert(I.cells(p)<25);
  assert.match(I.insert(p,{stone:3}).error,/负重/);
  assert.match(I.change(p,'survey').error,/超重/);
  assert.equal(p.type,'trail');
  const heavy=I.insert(I.empty('canvas'),{stone:100,seed:29}).pack;
  assert.equal(I.load(heavy),29996.5);
  assert(I.insert(heavy,{seed:1}).error);
  const full=I.insert(I.empty('survey'),{pass:54}).pack;
  assert.equal(I.cells(full,false),48);assert.equal(I.cells(full,true),6);
  assert.match(I.insert(full,{pass:1}).error,/空格/);
  assert(I.change(full,'canvas').error);
  assert.equal(full.items.length,54)
});

function loadout(g,type){
  const result=I.change(g.pack(),type);
  if(result.pack)g.own.pack=result.pack;
  return result.pack
}
test('saves preserve rotation, pack, belt and physical warehouse',()=>{
  const h=island();
  assert(loadout(h,'survey'));
  const w=item(h,'wood');
  assert(h.bagOp({...w,action:'move',n:7,x:7,y:1,rot:true}));
  assert(wh.move(h,{id:w.id}));
  h.own.belt.reverse();h.save();check(h);
  assert.deepEqual(Game.create().own,h.own);
  assert(!wh.move(h,{k:'wood',manual:true,x:7,y:5,rot:false}));
  assert.equal(wh.count(h.own,'wood'),7);
  assert(wh.move(h,{k:'wood',manual:true,x:7,y:4,rot:true}));
  assert.equal(wh.count(h.own,'wood'),0);check(h);
  const broken=JSON.parse(saves.get(Game.SAVE));
  broken.pack.items[1].id=broken.pack.items[0].id;
  assert(I.valid(Game.decode(broken).pack,broken.bag))
});


test('six permanent slots keep their layout, full weight and contents through bag changes and saves',()=>{
  const g=island(),base=g.pack();
  assert.equal(base.type,'canvas');
  assert.equal(I.cells(base,true),5);
  const iron=item(g,'iron');
  assert(!g.bagOp({...item(g,'block'),action:'move',pocket:true,x:5,y:0}));
  assert(g.bagOp({...iron,action:'move',pocket:true,x:5,y:0}));
  assert.equal(I.load(g.pack())-I.load(base),iron.n*I.spec.iron.g*.15);
  const pocket=g.pack().items.filter(i=>i.pocket);
  assert(loadout(g,'trail'));
  assert.deepEqual(g.pack().items.filter(i=>i.pocket),pocket);
  assert(g.bagOp({action:'change',type:'none'}));
  assert.deepEqual(g.pack().items,pocket);
  assert.equal(I.load(g.pack()),I.grams(g.pack()));
  assert(!wh.count(g.own,'wood'));
  assert.equal(I.totals(g.groundDrops()[0].grid).wood,14);
  assert(!wh.move(g,{k:'wood'}));
  assert(!g.bagOp({...iron,action:'move',x:0,y:0,pocket:false}));
  check(g);assert.deepEqual(Game.create().pack(),g.pack());
  assert(loadout(g,'survey'));
  assert.deepEqual(g.pack().items,pocket);check(g)
});

test('armor only fits its own slot, contributes full weight and is retained when the pack comes off',()=>{
  const g=island();
  assert(g.award({helmet:1,armor:1}));
  const first=I.load(g.pack());
  assert(!g.bagOp({action:'wear',slot:'head',id:item(g,'armor').id}));
  for(const [slot,k] of Object.entries(I.gearSlots)){
    assert(g.bagOp({action:'wear',slot,id:item(g,k).id}));
    assert(!item(g,k));assert.equal(g.pack().gear[slot],k);check(g)
  }
  assert.equal(I.load(g.pack()),first+(850+2600)*.15);
  assert.equal(I.defense(g.pack()),3);
  assert.deepEqual(Game.create().pack(),g.pack());
  assert(g.bagOp({action:'change',type:'none'}));
  assert(g.bagOp({action:'wear',slot:'body'}));
  assert.equal(I.defense(g.pack()),1);
  assert.equal(g.groundDrops()[1].loot.armor,1);check(g);
  at(g,g.groundDrops()[0]);g.useNearby();
  assert(g.takeLoot({action:'wearPack',key:g.container.key,rev:g.container.rev}));
  at(g,g.groundDrops()[0]);g.useNearby();
  assert(g.bagOp({action:'wear',slot:'body',id:item(g,'armor').id}));
  assert(g.bagOp({action:'wear',slot:'body',position:{x:3,y:4,rot:true}}));
  assert.equal(I.defense(g.pack()),1);
  assert(item(g,'armor').rot);check(g);
  g.start(map);g.tick(1/60,{});assert.equal(g.p.defense,1)
});

test('forged helmets and armour swap in place and keep their individual defenses',()=>{
  const g=island();
  assert(wh.move(g,item(g,'block')));
  assert(g.award({ironHelmet:1,ironArmor:1,steelHelmet:1,steelArmor:1}));
  const equip=(slot,k)=>g.bagOp({action:'wear',slot,id:item(g,k).id});
  assert(!equip('head','steelArmor'));
  assert(!I.valid({...g.pack(),gear:{head:'ironArmor'}}));
  assert(equip('head','ironHelmet'));assert(equip('body','ironArmor'));
  assert.equal(I.defense(g.pack()),5);check(g);
  assert(equip('body','steelArmor'));assert(item(g,'ironArmor'));
  assert.equal(I.defense(g.pack()),7);check(g);
  assert(equip('head','steelHelmet'));assert(item(g,'ironHelmet'));
  assert.equal(I.defense(g.pack()),8);assert.equal(I.defense(g.pack(),{stoneSkin:5}),13);check(g);
  const h=Game.create();assert.deepEqual(h.pack(),g.pack());
  assert(h.bagOp({action:'wear',slot:'head'}));assert(item(h,'steelHelmet'));check(h);
  h.start(map);h.tick(1/60,{});assert.equal(h.p.defense,5)
});

test('a loaded ground bag must be emptied before pickup and keeps its contents through saves',()=>{
  const g=island();
  wh.seed(g.own,{trailPack:1});assert(wh.move(g,{k:'trailPack'}));check(g);
  const spare=item(g,'trailPack');
  assert.deepEqual(I.shape(spare),{w:2,h:2});
  assert(!g.bagOp({action:'change',type:'trail'}));
  assert(g.bagOp({action:'leave',id:spare.id}));
  g.useNearby();
  assert.equal(g.container.packKey,'trailPack');assert.equal(I.area(g.container.grid).w,5);
  const sword=item(g,'sword');
  sword.durability=13;
  assert(g.takeLoot({...request(g,'sword',1,4,1,true),id:sword.id,action:'put'}));
  const op={action:'pickupPack',key:g.container.key,rev:g.container.rev};
  assert(!g.takeLoot(op));assert.equal(g.groundDrops().length,1);check(g);
  const h=Game.create();check(h);h.useNearby();
  const [a]=h.container.grid.items;
  assert.deepEqual([a.durability,a.x,a.y,a.rot],[13,4,1,true]);
  assert(h.takeLoot({...request(h,'sword',1,0,0),pocket:true}));
  assert.equal(h.groundDrops().length,1);assert.equal(item(h,'sword').durability,13);
  const pickup={action:'pickupPack',key:h.container.key,rev:h.container.rev};
  assert(h.takeLoot(pickup));assert(!h.takeLoot(pickup));assert(!h.container);
  const bag=item(h,'trailPack');assert(!bag.contents);
  assert(wh.move(h,{id:bag.id}));assert(wh.move(h,{k:bag.k}));
  assert.equal(h.groundDrops().length,0);check(h)
});

test('inventory and ground swaps both retain the old pack, cargo, and pocket IDs',()=>{
  const g=island(),pocket=item(g,'sword').id;
  wh.seed(g.own,{surveyPack:1});assert(wh.move(g,{k:'surveyPack'}));
  assert(g.bagOp({action:'wear',slot:'back',id:item(g,'surveyPack').id}));
  assert.equal(g.pack().type,'survey');assert.equal(item(g,'sword').id,pocket);
  assert.equal(g.own.bag.wood,14);assert.equal(g.groundDrops().length,0);
  assert.equal(g.own.bag.canvasPack,1);
  assert(g.bagOp({action:'leave',id:item(g,'canvasPack').id}));
  assert.equal(g.groundDrops()[0].grid.items.length,0);
  const h=Game.create();h.useNearby();
  assert(h.takeLoot({action:'wearPack',key:h.container.key,rev:h.container.rev}));
  assert(!h.groundDrops().length);assert.equal(h.own.bag.surveyPack,1);
  assert.equal(h.pack().type,'canvas');assert.equal(item(h,'sword').id,pocket);
  assert.equal(h.own.bag.wood,14);assert(!item(h,'canvasPack'));check(h)
});

test('only the empty old pack drops if cargo fits but the spare does not',()=>{
  const g=island();
  g.own.pack=I.insert(I.empty(),{trailPack:1,pass:25}).pack;
  g.own.bag=I.totals(g.pack());
  assert(g.bagOp({action:'wear',slot:'back',id:item(g,'trailPack').id}));
  assert.equal(g.pack().type,'trail');assert.equal(g.own.bag.pass,25);
  assert(!g.own.bag.canvasPack);assert.equal(g.groundDrops().length,1);
  const old=g.groundDrops()[0];assert.equal(old.packKey,'canvasPack');
  assert(!old.grid.items.length);check(g);check(Game.create())
});

test('warehouse and ground bag drops preserve identity without taking an inventory slot',()=>{
  const g=island(),s=g.own;
  const o=wh.seed(s,{trailPack:1,sword:1});
  o.grid.items.find(i=>i.k==='sword').durability=7;
  wh.open(g);
  const leave=k=>({...o.grid.items.find(i=>i.k===k),key:g.container.key,rev:g.container.rev,action:'leave',from:0,to:-1});
  const before=structuredClone(g.pack()),op=leave('sword');
  assert(g.takeLoot(op));assert(!g.takeLoot(op));
  assert.equal(g.groundDrops()[0].durability,7);assert.deepEqual(g.pack(),before);
  assert(g.takeLoot(leave('trailPack')));assert(!o.grid.items.length);
  const bag=g.groundDrops()[1];assert.equal(bag.packKey,'trailPack');
  at(g,bag);g.useNearby();
  assert(g.takeLoot({...request(g,'wood',6,0,0),action:'put',quick:true}));
  const wood={...request(g,'wood',2,0,0),id:g.container.grid.items[0].id,action:'leave'};
  assert(!g.takeLoot({...wood,n:7}));assert.equal(g.takeLoot(wood),2);assert(!g.takeLoot(wood));
  assert.equal(g.own.bag.wood,8);assert.equal(g.container.goods.wood,4);
  const h=Game.create();assert.equal(h.groundDrops()[2].loot.wood,2);
  assert.equal(I.totals(h.groundDrops()[1].grid).wood,4);check(h)
});

test('a chest drop preserves the personal part of the stack, field loot and weapon condition',()=>{
  const g=island();g.start(map);chest(g,{wood:2,gun:1});g.interact();
  const drop=(k,n)=>g.takeLoot({...request(g,k,n,0,0),action:'leave',id:g.container.grid.items.find(i=>i.k===k).id});
  assert(g.takeLoot({...request(g,'wood',4,0,0),action:'put',quick:true}));
  assert.equal(drop('wood',5),5);assert.equal(g.container.goods.wood,1);
  const original=g.container.grid.items.find(i=>i.k==='gun');
  assert.equal(drop('gun',1),1);assert.deepEqual(g.container.goods,{wood:1});
  assert(!g.run.loot.wood);assert(!g.run.loot.gun);assert.equal(g.own.bag.wood,10);
  const [wood,gun]=g.groundDrops();
  assert.equal(wood.personal.wood,4);assert.equal(gun.grid.items[0].quality,original.quality);
  assert.equal(gun.grid.items[0].durability,I.maxLife(original));
  at(g,wood);g.interact();
  if(g.container?.nearby)assert(g.takeLoot({...request(g,'wood',5,0,0),quick:true}));
  assert.equal(g.own.bag.wood,14);assert.equal(g.run.loot.wood,1);check(g)
});

test('a replacement from the market can be worn with only pockets, and the last survey column persists',()=>{
  const g=island(),s=g.own;
  assert(g.bagOp({action:'wear',slot:'back'}));
  s.objects.push({kind:'market',x:-2,z:1,y:0});
  s.friends.push({id:s.queue.shift(),job:'trade'});
  s.marketSeed=0; // Price the replacement on the first day it is available.
  while(s.day<60&&!World.inStock(s,'surveyPack'))s.day++;
  s.coins=World.quote(s,'surveyPack').price;
  g.action('buy','surveyPack');assert.equal(s.coins,0);assert.equal(g.pack().type,'survey');
  assert(g.bagOp({...item(g,'med'),action:'move',pocket:false,x:7,y:5}));
  assert(g.bagOp({action:'wear',slot:'back'}));
  const h=Game.create();at(h,h.groundDrops()[1]);h.useNearby();
  assert.equal(h.container.packKey,'surveyPack');
  assert.equal(h.container.grid.items[0].x,7);
  assert(h.takeLoot({...request(h,'med',1,3,0),pocket:true}));
  assert.equal(h.groundDrops().length,2);check(h)
});

test('all six types of armour roll per copy, with flat defence, scaled wear and grade-based repairs',()=>{
  for(const k of ['helmet','armor',...Object.keys(World.forgedGear)]){
    assert(I.graded(k));
    assert(!I.validQuality(k,I.red));assert(!I.insert(I.empty(),{[k]:1},I.red).pack);
    let rolls=0;
    const pack=I.insert(I.empty(),{[k]:5},()=>rolls++).pack;
    assert.equal(rolls,5);assert(I.valid(pack));
    const slot=I.gearSlot(k);
    for(const [q,i] of pack.items.entries()){
      const life=Math.round(I.spec[k].maxDurability*(100+I.qualities[q].life)/100);
      const defense=I.spec[k].defense+[0,0,1,1,2][q];
      assert.equal(i.quality,q);assert.equal(i.durability,life);
      const wearing=I.wear(pack,slot,i.id).pack;
      assert.equal(I.defense(wearing),defense);
      assert.equal(I.pieceDefense(I.gearItem(wearing,slot)),defense);
      assert.equal(I.gearLife(wearing,slot),life);
      assert(!I.setGearLife(wearing,slot,life+1));
      assert(I.setGearLife(wearing,slot,0));assert.equal(I.defense(wearing),0);
      const kit={k:slot==='head'?'helmetRepairKit':'armorRepairKit'};
      assert.equal(I.repairPlan(kit,I.gearItem(wearing,slot)).rate,[100,85,70,55,40][q]);
      assert(I.valid(wearing));
      assert(!I.valid({...wearing,gearQuality:{[slot]:I.red}}));
      assert(!I.valid({...wearing,gearDurability:{[slot]:life+1}}));
      const restored=I.wear(wearing,slot).pack;
      const old=restored.items.find(x=>x.quality===q);
      assert.equal(old.durability,0);assert(I.valid(restored))
    }
  }
});
test('same-model armour can be swapped by quality, stored and directly equipped from a container',()=>{
  let q=1;
  const p=I.insert(I.empty(),{steelArmor:2},()=>q+=1).pack;
  const [a,b]=p.items;
  a.durability=157;b.durability=375;
  const first=I.wear(p,'body',a.id).pack,second=I.wear(first,'body',b.id).pack;
  assert.equal(I.gearItem(first,'body').quality,2);
  assert.deepEqual(I.gearItem(second,'body'),{k:b.k,quality:3,durability:375});
  const stored=I.transfer(second,I.storeGrid(),{...second.items[0],quick:true,quality:0,durability:1});
  const original=stored.pack.items[0];
  assert.deepEqual([original.quality,original.durability],[2,157]);
  const worn=I.transfer(stored.pack,I.empty(),{...original,action:'wear',quality:4,durability:2}).pack;
  assert.deepEqual(I.gearItem(worn,'body'),{k:a.k,quality:2,durability:157});
  assert(I.valid(worn))
});
test('old armour defaults and explicit raid slot bindings survive reload',()=>{
  const g=island(),s=g.own;
  assert(g.award({ironHelmet:1,steelArmor:1,armorRepairKit:1}));
  const helmet=item(g,'ironHelmet'),kit=item(g,'armorRepairKit');
  assert(g.bagOp({action:'wear',slot:'body',id:item(g,'steelArmor').id}));
  delete s.pack.gearQuality;delete item(g,'ironHelmet').quality;
  s.raidBelt=[...I.fixedGroups,'ironHelmet','armorRepairKit'];
  s.raidCopies={ironHelmet:helmet.id,armorRepairKit:kit.id};assert(g.save());
  const h=Game.create(),p=h.pack();
  assert.equal(I.gearItem(p,'body').quality,2);
  assert.equal(item(h,'ironHelmet').quality,1);
  assert.deepEqual(h.own.raidCopies,s.raidCopies);check(h)
});
test('armour condition follows the exact piece across same-model swaps, storage and drops at zero',()=>{
  const g=island();
  assert(g.award({ironHelmet:2}));
  const [fresh,worn]=g.pack().items.filter(i=>i.k==='ironHelmet');
  worn.durability=3;
  const wear=id=>g.bagOp({action:'wear',slot:'head',id});
  assert(wear(worn.id));assert.equal(I.gearLife(g.pack(),'head'),3);
  assert(wear(fresh.id));assert.equal(I.gearLife(g.pack(),'head'),90);
  assert.equal(item(g,'ironHelmet').durability,3);
  const before=I.copy(g.pack());
  assert(I.setGearLife(g.pack(),'head',0));assert.equal(I.defense(g.pack()),0);
  assert.equal(I.gearLife(before,'head'),90);
  for(const value of [-1,.5,91])assert(!I.valid({...before,gearDurability:{head:value}}));
  assert(wear(fresh.id));assert.equal(I.gearLife(g.pack(),'head'),3);
  assert.equal(item(g,'ironHelmet').durability,0);
  assert(wh.move(g,{id:fresh.id}));
  const h=Game.create();assert(wh.move(h,{k:'ironHelmet'}));
  assert.equal(item(h,'ironHelmet').durability,0);
  assert(h.bagOp({action:'leave',id:item(h,'ironHelmet').id}));
  const restored=Game.create(),drop=restored.groundDrops()[0];
  assert.equal(drop.durability,0);at(restored,drop);restored.useNearby();
  assert.equal(item(restored,'ironHelmet').durability,0);
  assert.equal(I.gearLife(restored.pack(),'head'),3);check(restored)
});

test('each repair box occupies one cell and keeps its own remaining points',()=>{
  for(const k of ['repairKit','helmetRepairKit','armorRepairKit']){
    const g=island();assert(g.award({[k]:2}));
    const [a,b]=g.pack().items.filter(i=>i.k===k);
    assert.equal(I.maxLife(a),100);assert.equal(a.n,1);assert.equal(b.n,1);
    a.durability=19;assert.equal(I.durability(b),100);
    assert(!I.canStack(g.pack(),k));
    assert(wh.move(g,{id:a.id}));
    const h=Game.create();assert(wh.move(h,{k}));
    assert.deepEqual(h.pack().items.filter(i=>i.k===k).map(I.durability),[100,19]);
    assert(!I.validCondition({k,durability:0}));check(h)
  }
});

test('the three starter salves retain individual doses and belt selection through transfer and reload',()=>{
  const g=island(),jars=g.pack().items.filter(i=>i.k==='med');
  assert.equal(jars.length,3);assert(jars.every(i=>i.n===1&&i.durability===100));
  assert(!I.canStack(g.pack(),'med'));assert.deepEqual(I.shape(jars[0]),{w:1,h:1});
  for(const durability of [0,0.5,101])assert(!I.validCondition({k:'med',durability}));
  jars[0].durability=19;jars[1].durability=72;
  g.own.raidBelt[2]='med';g.own.raidCopies={med:jars[1].id};
  assert(wh.move(g,jars[0]));
  const h=Game.create();assert.equal(h.own.raidCopies.med,jars[1].id);
  assert(wh.move(h,{k:'med'}));
  assert.deepEqual(h.pack().items.filter(i=>i.k==='med').map(I.durability),[72,100,19]);
  check(h)
});

function oldSupplyStack(p,k,n){
  const i=p.items.find(i=>i.k===k);
  i.n=n;delete i.durability
}
for(const k of ['repairKit','med'])test(`old ${k} stacks split in place and excess is delivered exactly once when all grids are full`,()=>{
  const g=island(),s=g.own;
  s.pack=I.insert(I.empty(),{pass:41,[k]:1}).pack;
  oldSupplyStack(s.pack,k,4);s.bag=I.totals(s.pack);
  const shelf=wh.seed(s,{pass:119,[k]:1});
  oldSupplyStack(shelf.grid,k,3);
  s.drops.push({x:0,z:1,y:0,manual:true,loot:{[k]:2}});
  const bag=I.insert(I.bagGrid('canvas'),{[k]:1}).pack;
  oldSupplyStack(bag,k,5);
  s.drops.push({x:0,z:1,y:0,manual:true,loot:{canvasPack:1},packKey:'canvasPack',grid:bag});
  assert(g.save());
  for(let n=0;n<2;n++){
    const h=Game.create();
    assert.equal(h.own.bag[k],1);assert.equal(h.own.bag.pass,41);
    assert.equal(wh.count(h.own,k),1);
    assert.equal(h.groundDrops().filter(d=>d.loot[k]===1).length,7);
    const boxes=h.groundDrops().find(d=>d.packKey).grid.items;
    assert.equal(boxes.length,5);assert(boxes.every(i=>i.durability===100&&i.n===1));
    check(h);assert(h.save())
  }
});
for(const k of ['repairKit','med'])test(`a resumed raid splits personal and looted ${k} stacks without duplicating the departure kit`,()=>{
  const g=island({resume:true});
  g.own.pack=I.insert(I.empty(),{[k]:1}).pack;g.own.bag=I.totals(g.own.pack);
  g.start(map);
  oldSupplyStack(g.own.pack,k,2);oldSupplyStack(g.pack(),k,4);
  g.own.bag[k]=2;g.run.loot[k]=2;
  const o=chest(g,{[k]:3});
  o.grid=I.insert(I.empty('box'),{[k]:1}).pack;
  oldSupplyStack(o.grid,k,3);o.personal={[k]:2};
  assert(g.save());
  const previous=global.Maps;
  try{
    global.Maps=[map];
    const h=Game.create(undefined,{resume:true});assert(h.run);
    const kits=h.pack().items.filter(i=>i.k===k);
    assert.equal(kits.length,4);assert.equal(kits.filter(i=>i.shared).length,2);
    const personal=h.own.pack.items.filter(i=>i.k===k);
    assert.deepEqual(kits.filter(i=>!i.shared).map(i=>i.id),personal.map(i=>i.id));
    const store=h.w.objects.find(c=>c.kind==='container').grid;
    assert.equal(store.items.length,3);assert.equal(store.items.filter(i=>i.personal).length,2);
    check(h);h.finish(true,'test');check(h);
    assert.equal(h.own.bag[k],4);
    assert(!h.pack().items.some(i=>i.shared))
  }finally{global.Maps=previous}
});
test('looted armour can move from the host slot to the guest through the chest with its original wear',()=>{
  const g=island();g.peer=g.visitor();g.coop={bag:{},pack:I.empty(),learned:[],weapon:'unarmed'};
  g.start(map);const o=chest(g,{steelArmor:1});
  o.grid=I.insert(I.empty('box'),o.loot,I.gold).pack;o.grid.items[0].durability=11;g.interact();
  assert(useFrom(g,'steelArmor','wear'));assert.equal(I.gearLife(g.pack(),'body'),11);
  assert.equal(I.gearItem(g.pack(),'body').quality,I.gold);assert.equal(I.defense(g.pack()),7);
  const found=g.pack().gearShared.body;
  assert(found);assert.equal(g.run.loot.steelArmor,1);
  assert(!g.coop.loot.steelArmor);assert(I.valid(g.coop.cargo,{}));
  assert(g.bagOp({action:'wear',slot:'body'}));
  const i=item(g,'steelArmor');assert.equal(i.shared,found);
  assert(g.takeLoot({...request(g,i.k,1),id:i.id,action:'put',quick:true}));
  assert.equal(o.grid.items[0].durability,11);assert.equal(o.grid.items[0].quality,I.gold);
  assert(!g.coop.cargo.items.some(i=>i.k==='steelArmor'));assert(!g.run.loot.steelArmor);check(g);
  Object.assign(g.peer,{x:g.p.x,z:g.p.z,y:g.p.y});
  g.interact(null,true);
  const op={...request(g,i.k,1),id:o.grid.items[0].id,action:'wear'};
  assert(g.takeLoot(op,true));
  assert(!g.takeLoot(op));assert(!o.grid.items.length);
  assert.equal(g.coop.loot.steelArmor,1);
  assert.equal(I.gearItem(g.coop.cargo,'body').quality,I.gold);
  assert.equal(I.gearLife(g.coop.cargo,'body'),11);
  assert(g.coop.cargo.gearShared.body);
  assert(!I.totals(g.pack()).steelArmor&&!g.run.loot.steelArmor);check(g)
});
test('full grid drops armor and a loaded bag cannot be collected',()=>{
  const g=island(),p=I.insert(I.empty(),{pass:42}).pack;
  p.gear.head='helmet';p.gearQuality={head:I.gold};I.setGearLife(p,'head',0);g.own.pack=p;g.own.bag=I.totals(p);
  assert(g.bagOp({action:'wear',slot:'head'}));
  assert(!g.own.bag.helmet);assert.equal(g.groundDrops()[0].loot.helmet,1);check(g);
  assert.equal(g.groundDrops()[0].durability,0);assert.equal(g.groundDrops()[0].quality,I.gold);
  const h=island();h.own.pack=I.insert(I.empty('trail'),{stone:120}).pack;
  h.own.bag=I.totals(h.own.pack);
  assert(h.bagOp({action:'wear',slot:'back'}));
  assert(loadout(h,'survey'));h.useNearby();
  const before=JSON.stringify(h.own);
  assert(!h.takeLoot({action:'pickupPack',key:h.container.key,rev:h.container.rev}));
  assert.equal(JSON.stringify(h.own),before);check(h)
});

test('dropping an empty bag leaves loose field loot intact',()=>{
  const g=island();
  wh.seed(g.own,{trailPack:1});assert(wh.move(g,{k:'trailPack'}));
  g.start(map);chest(g,{wood:2});g.interact();
  assert(g.takeLoot({...request(g,'wood',2,0,0),quick:true}));g.container=null;
  assert(g.bagOp({action:'leave',id:item(g,'trailPack').id}));
  assert.equal(g.run.loot.wood,2);assert.equal(g.groundDrops()[0].grid.items.length,0);check(g)
});

test('field loot in a dropped backpack returns on pickup but remains at risk on failure',()=>{
  const g=island();
  g.start(map);chest(g,{gun:1});g.interact();
  assert(g.takeLoot({...request(g,'gun',1,0,0),quick:true}));g.container=null;
  item(g,'gun').durability=21;
  assert(g.bagOp({action:'wear',slot:'back'}));check(g);
  assert(!g.run.loot.gun);assert(!g.own.bag.wood);
  const pile=g.groundDrops()[0];Object.assign(g.p,{x:pile.x,z:pile.z});g.interact();
  assert(g.takeLoot({action:'wearPack',key:g.container.key,rev:g.container.rev}));
  assert.equal(g.run.loot.gun,1);assert.equal(item(g,'gun').durability,21);
  assert.equal(g.own.bag.wood,14);check(g);
  g.finish(false,'test');assert(!item(g,'gun'));assert.deepEqual(g.own.bag,{});assert.equal(g.own.log[0].loot.wood,14);check(g)
});

test('reordered presets migrate to empty slots once, without losing gear or hand-picked bindings',()=>{
  const s=World.initial();
  s.belt=['weapon','block','pick','hoe','seed','water','hammer','med','carry'];
  s.weapon='sword';
  s.raidBelt=['bow','sword','gun','med'];
  s.raidExtra=['saber','maul','spear','staff','elixir','vigor','stoneSkin','manaPotion'];
  s.raidAuto=['1','3','5','6','7'];
  I.prepare(s);
  assert.deepEqual(s.belt,['pick','hoe','water','hammer','carry']);
  assert.deepEqual([...s.raidBelt,...s.raidExtra],[...I.fixedGroups,...Array(10).fill(null)]);
  assert.equal(s.weapon,'unarmed');assert.equal(s.bag.sword,1);
  assert.equal(new Set([...I.keys.belt,...I.keys.raidBelt]).size,9);
  s.raidBelt=[...I.fixedGroups,'gun','med'];
  s.raidExtra.splice(0,2,'bow','sword');
  const restored=Game.decode(structuredClone(s));
  assert.deepEqual(restored.raidBelt,s.raidBelt);
  assert.deepEqual(restored.raidExtra,s.raidExtra);
  const custom=World.initial();
  custom.raidBelt=['rapier','sword','greatsword',null];
  I.prepare(custom);
  assert.deepEqual(custom.raidBelt,[...I.fixedGroups,'greatsword','rapier']);
  assert.equal(custom.raidExtra[0],'sword')
});

test('an empty pack can depart, return and reload without duplicating the stored starter sword',()=>{
  const g=island();
  assert(g.bagOp({...item(g,'sword'),action:'move',x:0,y:5,pocket:false}));
  assert(g.bagOp({action:'change',type:'none'}));
  for(const i of [...g.pack().items])assert(wh.move(g,{id:i.id}));
  assert.equal(g.own.weapon,'unarmed');
  const h=Game.create();
  assert.equal(h.pack().items.length,0);assert(!wh.count(h.own,'sword'));
  assert.equal(I.totals(h.groundDrops()[0].grid).sword,1);
  h.start(map);h.tick(.02,{attack:true});
  assert.equal(h.run.c.hands[0].swing.weapon,'unarmed');
  h.finish(true,'test');check(h);
  h.useNearby();
  assert(h.takeLoot({...request(h,'sword',1,0,0),quick:true}));
  assert(!h.container.goods.sword);
  assert(h.bagOp({action:'equip',k:'sword'}));
  assert(!wh.count(h.own,'sword'));assert.equal(h.own.bag.sword,1);check(h)
});

const packPanel=require('./belt-fixture.cjs');

test('home keys keep their positions and equipment has no global warehouse',()=>{
  const g=island(),{bar}=packPanel(g);
  const layout=()=>[...bar.beltHTML(true).matchAll(/data-go="slot:(.)"/g)].map(m=>m[1]).join('');
  assert.equal(layout(),'12345678X');
  const view=bar.view();
  for(const html of [bar.beltHTML(true),bar.beltHTML()]){
    const parts=[...html.matchAll(/<div class="bar-part bar-(\w+)"[^>]*>(.*?)<\/div>/gs)];
    assert.deepEqual(parts.map(m=>[m[1],[...m[2].matchAll(/<b>(.)<\/b>/g)].map(k=>k[1]).join('')]),
      [['mounts','12'],['raid','34'],['home','5678X']])
  }
  assert.equal([...view.matchAll(/data-belt="(.)"/g)].map(m=>m[1]).join(''),'345678X');
  assert.doesNotMatch(view,/pack-tabs/);
  assert.match(view,/data-go="skins"/);
  assert.match(view,/data-loadout="front"/);
  assert.equal(view.match(/data-gear=/g).length,3);
  assert.equal(view.match(/data-accessory=/g).length,6);
  assert.doesNotMatch(bar.header(),/pack:stock/);
  bar.command('bags');assert.match(bar.header(),/pack:info/);
  bar.command('info');bar.command('turnHero');assert.match(bar.view(),/data-loadout="back"/);
  g.own.raidBelt=[...I.fixedGroups,'med','sword'];
  assert.equal(layout(),'12345678X');
  bar.slot('4');assert.equal(g.own.weapon,'sword');
  for(const [key,tool] of [['5','pick'],['6','hoe'],['7','water'],['X','carry']]){
    bar.slot(key);assert.equal(g.tool,tool)
  }
  g.menu=()=>assert.fail('selecting the hammer should not open a modal');
  bar.slot('8');assert.equal(g.tool,'hammer');assert(!g.build);
  g.menu=()=>{};
  g.start(map);bar.slot('4');assert.equal(g.own.weapon,'sword')
});

test('remapped labels refresh the belt and hints without changing slot IDs or item counts',()=>{
  const g=island(),{bar,click}=packPanel(g),node={};
  g.own.raidBelt[2]='seed';
  bar.updateBelt(node);
  assert.match(node.innerHTML,/data-go="slot:1"[^>]*>\s*<b>1<\/b>/);
  for(const [action,key] of [['Digit1','Numpad1'],['Digit3','Numpad4'],['Digit8','KeyY'],['KeyR','KeyU'],['KeyF','KeyK']])
    assert(g.bindings.bind(action,key).saved);
  bar.updateBelt(node);
  assert.match(node.innerHTML,/wide-key[^>]*data-go="slot:1"[^>]*>\s*<b>小键盘1<\/b>/);
  assert.match(node.innerHTML,/wide-key[^>]*data-go="slot:3"[^>]*>\s*<b>小键盘4<\/b>/);
  assert.match(bar.view(),/data-belt="8"[^>]*>\s*<b>Y<\/b>/);
  assert.match(bar.view(),/小键盘4、4 可绑定物品/);
  bar.command('bags');
  assert.match(bar.view(),/按 Y 建造，靠近按 K 存取/);
  bar.command('info');
  const select=k=>click({object:String(item(g,k).id),source:'main'});
  select('seed');assert.match(bar.view(),/家园按 小键盘4 选中/);
  select('wood');assert.match(bar.view(),/旋转 U/);
  assert(g.award({collector:1}));
  select('collector');assert.match(bar.view(),/按 K 采集。每次采完消耗 1 点耐久/);
  g.container={name:'F 号储物箱',manual:true,key:1,rev:0,grid:I.empty('box')};
  assert.match(bar.search(),/F 号储物箱[\s\S]*Shift＋左键转移单组 · U 旋转/);
  g.bindings.reset();bar.updateBelt(node);
  assert.match(node.innerHTML,/data-go="slot:1"[^>]*>\s*<b>1<\/b>/)
});

test('the terrain gun adds 9 without disturbing custom home keys or expedition slots',()=>{
  const g=island(),s=g.own,{bar,click,drag}=packPanel(g);
  s.belt=['hammer','hoe','water','pick','carry'];
  const raid=[...s.raidBelt];
  assert.doesNotMatch(bar.beltHTML(true),/slot:9/);
  g.action('learn','terraform');
  assert.deepEqual(s.belt,['hammer','hoe','water','pick','terraform','carry']);
  assert.match(bar.beltHTML(true),/slot:9/);assert.match(bar.view(),/data-belt="9"/);
  bar.slot('9');assert.equal(g.tool,'terraform');
  click({belt:'9'});click({belt:'X'});
  assert.equal(I.homeKey(s,'terraform'),'9');
  drag('9','X');
  assert.equal(I.homeKey(s,'terraform'),'X');
  bar.slot('9');assert.equal(g.tool,'carry');
  assert.deepEqual(Game.decode(structuredClone(s)).belt,s.belt);
  assert.deepEqual(s.raidBelt,raid)
});

test('workshop tools preserve custom bindings in both unlock orders and stay off the expedition belt',()=>{
  for(const [first,second] of [['fishingRod','terraform'],['terraform','fishingRod']]){
    const g=island(),s=g.own,{bar,drag}=packPanel(g);
    s.belt=['hammer','hoe','water','pick','carry'];
    g.action('learn',first);
    assert.equal(I.homeKey(s,first),'9');
    assert.equal(I.homeKey(s,second),undefined);
    drag('9','X');
    const restored=Game.decode(structuredClone(s));
    assert.deepEqual(restored.belt,s.belt);
    g.action('learn',second);
    assert.deepEqual(s.belt,['hammer','hoe','water','pick','carry',second,first]);
    assert.equal(I.homeKey(s,first),'X');
    assert.equal(I.homeKey(s,second),'0');
    assert.match(bar.beltHTML(true),/slot:0/);
    bar.slot('0');assert.equal(g.tool,second);
    drag('0','5');
    assert.equal(I.homeKey(s,second),'5');
    assert.equal(I.homeKey(s,'hammer'),'0');
    assert.deepEqual(Game.decode(structuredClone(s)).belt,s.belt);
    g.start(map);assert(g.run);
    assert.doesNotMatch(bar.beltHTML(),/fishingRod|terraform/)
  }
});

test('retiring the seed tool upgrades default saves while preserving custom tools and seed bindings',()=>{
  const s=island().own;
  s.belt=['pick','hoe','hammer','seed','water','carry'];
  s.raidBelt=[...I.fixedGroups,'seed','spore'];
  s.raidExtra[0]='wireSeed';
  const restored=Game.decode(structuredClone(s));
  assert.deepEqual(restored.belt,['pick','hoe','water','hammer','carry']);
  assert.deepEqual(restored.raidBelt,s.raidBelt);
  assert.deepEqual(restored.raidExtra,s.raidExtra);
  s.belt=['water','hoe','seed','carry','hammer','pick'];
  const custom=Game.decode(structuredClone(s));
  assert.deepEqual(custom.belt,['water','hoe','carry','hammer','pick']);
  assert.deepEqual(Game.decode(structuredClone(custom)).belt,custom.belt);
  assert.equal(I.homeKey(custom,'seed'),undefined)
});

test('every bound seed selects its own crop and spends exactly once on contact at home',()=>{
  for(const [seed,crop] of Object.entries(World.crops)){
    const g=island(),s=g.own,{bar,drag}=packPanel(g);
    if(seed==='sulfurSeed')s.friends.push({id:World.herbalist,job:'idle'});
    if(!s.bag[seed])assert(g.award({[seed]:1}));
    const count=s.bag[seed];
    drag(item(g,seed),'3');
    assert.equal(s.raidBelt[2],seed);
    bar.slot('3');bar.slot('3');
    assert.equal(g.tool,seed);assert.equal(g.seed,seed);
    assert.match(bar.beltHTML(true),/class="active[^>]*data-go="slot:3" aria-pressed="true"/);
    assert.equal(s.bag[seed],count);
    const plot=s.plots['1,2']={x:1,z:2,y:0,plant:null,age:0,water:false};
    g.beginWork(plot);g.tick(.1,{});
    assert.equal(g.task.mode,'seed');assert.equal(g.task.tool,seed);
    assert(!plot.plant);assert.equal(s.bag[seed],count);
    g.tick(.35,{});
    assert.equal(plot.plant,crop);assert.equal(s.bag[seed]||0,count-1);
    assert.deepEqual(Game.create().own.raidBelt,s.raidBelt);check(g)
  }
});

test('nearby planting remembers the selected seed, consumes carried stock first and stops on unbinding',()=>{
  const g=island(),s=g.own,{bar,click}=packPanel(g);
  assert(g.award({wireSeed:1}));
  wh.seed(s,{wireSeed:2});s.raidBelt=[...I.fixedGroups,'seed','wireSeed'];
  assert.match(bar.beltHTML(true),/\[wireSeed\]<em>3<\/em>/);
  bar.slot('4');bar.slot('6');
  for(const [i,z] of [1,2].entries()){
    const plot={x:1,z,y:0,plant:null,age:0,water:false};
    s.plots={[World.key(1,z)]:plot};
    Object.assign(g.p,{x:1,z});
    assert.equal(g.interaction(plot).icon,'wireSeed');
    assert.equal(g.find(),plot);
    g.useNearby();g.tick(.45,{});
    assert.equal(plot.plant,'softWire');assert(!s.bag.wireSeed);
    assert.equal(wh.count(s,'wireSeed'),2-i);
    bar.slot('7');bar.slot('4');assert.equal(g.tool,'wireSeed')
  }
  click({belt:'4'});click({belt:'4'});
  assert(!s.raidBelt[3]);assert.equal(g.tool,s.weapon);assert.equal(g.seed,'seed');
  check(g)
});

test('expedition seed slots leave weapon, crops and inventory unchanged',()=>{
  const g=island(),s=g.own,{bar}=packPanel(g);
  s.raidBelt=[...I.fixedGroups,'sword','seed'];
  g.start(map);bar.slot('3');
  const bag=structuredClone(g.pack()),plots=structuredClone(s.plots);
  bar.slot('4');
  assert.equal(g.tool,'sword');assert.deepEqual(g.pack(),bag);
  assert.deepEqual(s.plots,plots)
});

test('clicks only inspect or clear a selection, even with a split amount or a compatible stack',()=>{
  const g=island(),{bar,click}=packPanel(g);
  const {id}=item(g,'wood');
  assert(g.bagOp({action:'move',id,k:'wood',x:0,y:4,rot:false,n:1}));
  const before=I.copy(g.pack()),split=before.items.at(-1);
  click({object:id});assert.match(bar.view(),/item-popover/);
  assert.doesNotMatch(bar.view(),/>移动</);
  bar.command('amount');click({cell:'30'});
  assert.doesNotMatch(bar.view(),/item-popover|class="pack-item [^"]*picked/);
  click({object:split.id});click({object:id});
  assert.match(bar.view(),/item-popover/);
  click({object:item(g,'stone').id});click({cell:'30'});
  assert.deepEqual(g.pack(),before);check(g)
});

test('prepared ingredients stack and survive a save split across the pack, warehouse and ground',()=>{
  const prepared=Object.keys(Cooking.intermediates);
  assert.equal(prepared.length,101);
  for(const k of ['appleSlices','rawApplePie','appleMash','applePuddingMix'])assert(prepared.includes(k));
  for(const k of prepared){
    const g=island(),def=I.spec[k];
    assert.equal(World.db[k],Cooking.intermediates[k]);
    assert(def.tags.includes('加工食材')&&def.tags.includes('食材')&&!def.randomDrop,k);
    assert.equal(def.quality,0);
    assert(Number.isInteger(def.g)&&def.g>0);
    assert.equal(def.max,I.spec.flour.max);
    assert(g.award({[k]:2})&&g.award({[k]:1}),k);
    assert.equal(item(g,k).n,3);
    assert(!g.bagOp({action:'eat',id:item(g,k).id}));
    assert(wh.move(g,{id:item(g,k).id,one:true}));
    assert(g.bagOp({action:'leave',id:item(g,k).id,n:1}));
    const h=Game.create(),s=h.own,[drop]=h.groundDrops();
    assert.equal(item(h,k).n,1);
    assert.equal(wh.count(s,k),1);
    assert.equal(World.available(s,k),2);
    assert.deepEqual(drop.loot,{[k]:1});
    at(h,drop);h.useNearby();
    assert(wh.move(h,{k}));
    assert.equal(item(h,k).n,3);
    assert.equal(s.bag[k],3);
    check(h)
  }
});
test('all tradable items show a description above the bid, prepared dishes show their recipe, and the two books act as materials',()=>{
  assert.equal(World.db.blueprint,'易燃易爆物质妥善存储方案书');
  assert.equal(World.db.blastPlan,'钢铁是怎样炼成的');
  for(const [k,def] of Object.entries(I.spec)){
    const g=island(),{bar,click}=packPanel(g);
    assert(def.description?.trim(),k);
    if(k==='dish'){
      const dish={recipe:'strawberryToast'};
      assert(!World.quote(g.own,k));
      assert(g.award({dish:1},{},false,{dish}));
      click({object:item(g,k).id});
      const popup=bar.view().split('class="item-popover"')[1];
      assert(popup.includes(Cooking.name(dish))&&popup.includes(Cooking.describe(dish)));
      assert(popup.includes(I.qualityLabel(k,item(g,k))));
      assert(def.tags.every(tag=>popup.includes('<span>'+tag+'</span>')));
      assert.match(popup,/data-model="strawberryToast"/);
      assert.doesNotMatch(popup,/今日收购|undefined/);
      continue
    }
    if(!item(g,k))assert(g.award({[k]:1},{},false,I.isFish(k)?Fish.roll(()=>.5,k):0),k);
    const id=item(g,k).id;
    click({object:id});
    const popup=bar.view().split('class="item-popover"')[1];
    assert(popup.includes(I.qualityLabel(k,item(g,k))),k);
    assert(def.tags.every(tag=>popup.includes('<span>'+tag+'</span>')),k);
    if(Object.hasOwn(Cooking.intermediates,k)){
      assert(!World.quote(g.own,k));
      assert(popup.includes(def.description));
      assert.match(popup,/不可出售/);
      assert.doesNotMatch(popup,/今日收购|pack:eat|undefined/);
      continue
    }
    assert(Number.isFinite(World.quote(g.own,k).unit),k);
    assert(popup?.includes(def.description)&&popup.indexOf(def.description)<popup.indexOf('今日收购'),k);
    if(I.isFish(k)){
      const fish=item(g,k);
      assert(popup.includes(Fish.size(fish)));
      assert(popup.includes('今日收购 '+World.saleValue(World.quote(g.own,k).unit,fish)+' 金币'));
      assert.doesNotMatch(popup,/pack:eat|undefined/)
    }
    if(k==='blueprint'||k==='blastPlan'){
      assert.equal(def.group,'material');
      assert(!World.diagrams.includes(k)&&!World.diagramTargets[k]&&!World.buildingPlans[k]);
      assert.doesNotMatch(popup,/使用图纸|木屋科技树 ·/);
      assert(!g.bagOp({action:'useDiagram',id,k}));assert.equal(g.own.bag[k],1)
    }
  }
});

test('the pack and warehouse consume only the selected matching diagram at home',()=>{
  const g=island(),s=g.own,{bar,click}=packPanel(g);
  assert(g.award({riflePlan:2,blastPlan:1}));
  const id=item(g,'riflePlan').id;
  assert(!g.bagOp({action:'useDiagram',id,k:'shellPlan'}));
  assert(wh.move(g,{id:item(g,'blastPlan').id}));
  assert.deepEqual(s.learned,[]);
  click({object:id});assert.match(bar.view(),/使用图纸 · 鹰眼步枪/);bar.command('useDiagram');
  assert.equal(s.bag.riflePlan,1);assert.deepEqual(s.learned,['rifle']);
  assert(wh.move(g,{k:'blastPlan'}));click({object:item(g,'blastPlan').id});assert.match(bar.view(),/钢铁是怎样炼成的/);
  bar.command('useDiagram');assert.equal(s.bag.blastPlan,1);assert(!World.knows(s,'blastFurnace'));
  s.level=3;
  g.action('learn','blastFurnace');assert.equal(s.bag.blastPlan,1);
  wh.seed(s,g.expandCost());expand(g,4);
  g.action('learn','blastFurnace');assert.equal(s.bag.blastPlan,0);
  assert.equal(wh.count(s,'blastPlan'),0);
  assert.deepEqual(Game.create().own.learned,['rifle','blastFurnace']);check(g)
});

test('using a diagram in storage needs no transfer, materials or research station',()=>{
  const g=island(),s=g.own;
  wh.seed(s,{daggerPlan:2});wh.open(g);
  const use=()=>g.takeLoot({key:g.container.key,rev:g.container.rev,from:0,to:-1,action:'consume',
    k:'daggerPlan',id:g.container.grid.items.find(i=>i.k==='daggerPlan').id,n:2});
  assert(!World.visibleSkill(s,'dagger'));assert.equal(use(),1);
  assert(!use());assert.equal(wh.count(s,'daggerPlan'),1);
  const saved=Game.create().own;
  assert(World.visibleSkill(saved,'dagger'));assert.equal(World.recipeLock(saved,'dagger'),'');
  assert.deepEqual(saved.learned,['dagger']);assert.equal(wh.count(saved,'daggerPlan'),1)
});

test('spell scrolls can be used from the bag and storage without a station',()=>{
  const g=island(),s=g.own,{bar,click}=packPanel(g);
  assert(g.award({slimeScroll:1,hasteScroll:2}));
  click({object:item(g,'slimeScroll').id});
  assert.match(bar.view(),/使用卷轴 · 史莱姆召唤/);bar.command('useDiagram');
  assert(wh.move(g,{id:item(g,'hasteScroll').id}));
  assert(wh.move(g,{k:'hasteScroll'}));click({object:item(g,'hasteScroll').id});assert.match(bar.view(),/使用卷轴 · 神行术/);
  bar.command('useDiagram');assert.equal(s.bag.hasteScroll,1);
  click({object:item(g,'hasteScroll').id});assert.match(bar.view(),/已学会神行术/);
  assert.deepEqual(Game.create().own.learned,['slime','haste']);check(g)
});

test('a shortcut remembers the chosen copy and its color after switching and reloading',()=>{
  const g=island(),{bar,drag}=packPanel(g);
  assert(g.award({gun:1}));assert(g.award({gun:1},{},false,4));
  const [white,gold]=g.pack().items.filter(i=>i.k==='gun');
  g.bagOp({action:'equip',k:'gun',id:white.id});
  drag(gold,'3');
  assert.match(bar.beltHTML(true),/data-quality="4"[^>]*data-go="slot:3"[^>]*传说/);
  bar.slot('3');assert.equal(g.own.weaponId,gold.id);
  g.bagOp({action:'equip',k:'unarmed'});
  const h=Game.create();
  packPanel(h).bar.slot('3');assert.equal(h.own.weaponId,gold.id)
});

test('raid shortcuts accept exact weapons, materials, gear and potions and can all be cleared',()=>{
  const g=island(),s=g.own,{bar,listeners,click,drag}=packPanel(g);
  assert(loadout(g,'survey'));
  assert(g.award({gun:1,carbine:1,elixir:1,helmet:1,rapier:1,saber:1,dagger:1}));
  const bind=(k,key)=>drag(item(g,k),key);
  bar.command('toggleRaid');
  const before=structuredClone(g.pack());
  const cleared=[...I.fixedGroups,...Array(10).fill(null)];
  assert.deepEqual([...s.raidBelt,...s.raidExtra],cleared);
  assert.equal(s.weapon,'unarmed');
  const emptyHud=bar.beltHTML(true);
  assert.equal(bar.beltHTML().match(/class="bar-part /g).length,2);
  assert.match(bar.beltHTML(),/bar-part bar-mounts/);
  assert.match(bar.beltHTML(),/bar-part bar-raid/);
  assert.match(emptyHud,/bar-part bar-home/);
  assert.equal(emptyHud.match(/\[unarmed\]/g).length,1);
  assert.equal(emptyHud.match(/data-group="raidBelt"/g).length,4);
  assert.equal([...bar.beltHTML().matchAll(/data-belt="(.)"/g)].map(m=>m[1]).join(''),'34567890XZ');
  assert.match(emptyHud,/data-go="slot:3"[^>]*切换空手/);
  bind('saber','3');
  assert.match(bar.beltHTML(true),/data-go="slot:4"[^>]*切换空手/);
  bind('rapier','4');
  assert.deepEqual(Game.create().own.raidBelt,[...I.fixedGroups,'saber','rapier']);
  for(const [key,k] of [['3','saber'],['4','rapier']]){
    bar.slot(key);bar.slot(key);assert.equal(s.weapon,k)
  }
  bind('dagger','4');bar.slot('4');assert.equal(s.weapon,'dagger');
  bind('saber','4');bind('saber','3');
  assert.deepEqual(s.raidBelt,[...I.fixedGroups,'saber',null]);
  bind('saber','Z');
  assert.deepEqual(s.raidBelt,[...I.fixedGroups,null,null]);assert.equal(s.raidExtra.at(-1),'saber');
  bind('saber','3');assert.equal(s.raidExtra.at(-1),null);
  const duplicate=structuredClone(s);
  duplicate.raidBelt[3]='saber';duplicate.raidExtra[0]='saber';
  const restored=Game.decode(duplicate);
  assert.deepEqual(restored.raidBelt,[...I.fixedGroups,'saber',null]);
  assert(restored.raidExtra.every(k=>k===null));
  assert.deepEqual(g.pack(),before);
  bind('carbine','3');bind('gun','4');bind('wood','5');bind('elixir','6');bind('saber','7');bind('helmet','Z');
  assert.deepEqual(g.pack(),before);
  bar.slot('3');assert.equal(s.weapon,'carbine');
  bar.slot('4');bar.slot('4');assert.equal(s.weapon,'gun');
  const reloaded=Game.create().own;
  assert.deepEqual(reloaded.raidBelt,[...I.fixedGroups,'carbine','gun']);
  assert.deepEqual(reloaded.raidExtra,s.raidExtra);
  g.start(map);g.p.hp=5;
  assert.equal([...bar.beltHTML(true).matchAll(/data-go="slot:(.)"/g)].map(m=>m[1]).join(''),'1234567Z');
  bar.slot('5');assert.deepEqual(g.pack(),before);
  bar.slot('6');assert.equal(g.p.hp,5);assert.equal(s.bag.elixir,0);
  waitForUse(g,4);assert.equal(g.p.hp,85);
  bar.slot('Z');assert.equal(g.pack().gear.head,'helmet');
  click({belt:'3'});click({belt:'Z'});
  assert.equal(s.raidBelt[2],'carbine');assert.equal(s.raidExtra.at(-1),'helmet');
  click({object:item(g,'wood').id});click({belt:'3'});assert.equal(s.raidBelt[2],'carbine');
  drag('3','Z');bar.slot('Z');assert.equal(s.weapon,'carbine');
  listeners.contextmenu({preventDefault(){},target:{closest:()=>({dataset:{belt:'Z'}})}});
  assert.equal(s.weapon,'unarmed');assert.equal(s.raidExtra.at(-1),null);
  bar.slot('4');bar.slot('Z');assert.equal(s.weapon,'unarmed');
  bar.slot('4');bar.command('clearRaid');
  assert.equal(s.weapon,'unarmed');
  assert.deepEqual(bar.beltHTML(true).match(/\[\w+\]/g),['[unarmed]']);
  g.tick(.02,{attack:true});assert.equal(g.weapon,'unarmed');
  g.finish(true,'test');
  const saved=Game.create().own;
  assert.equal(saved.weapon,'unarmed');assert.deepEqual([...saved.raidBelt,...saved.raidExtra],cleared);
  bar.slot('3');assert.equal(s.weapon,'unarmed');
  assert.deepEqual(s.belt,I.home);check(g)
});

test('Shift-click chooses the visible destination, merges stacks and preserves personal deposits',()=>{
  const g=island(),{bar,click}=packPanel(g);
  const shift=(i,source=i.pocket?'pocket':'main')=>click({source,object:i.id},true);
  shift(item(g,'iron'));assert(item(g,'iron').pocket);
  shift(item(g,'iron'));assert(!item(g,'iron').pocket);check(g);
  wh.open(g);bar.search();
  shift(item(g,'wood'));assert.equal(wh.count(g.own,'wood'),14);
  bar.search();shift(g.container.grid.items[0],'shelf-0');assert.equal(g.own.bag.wood,14);check(g);
  bar.reset();g.start(map);
  chest(g,{wood:10});g.interact();bar.search();bar.update(.2);
  shift(g.container.grid.items[0],'box');
  assert.equal(g.run.loot.wood,10);
  assert.deepEqual(g.pack().items.filter(i=>i.k==='wood').map(i=>i.n),[20,4]);
  bar.search();shift(item(g,'wood'));
  assert.equal(g.container.goods.wood,20);assert.equal(g.own.bag.wood,4);
  assert(!g.run.loot.wood);check(g);
  bar.search();shift(g.container.grid.items[0],'box');
  assert.equal(g.own.bag.wood,14);assert.equal(g.run.loot.wood,10);check(g)
});

test('quick transfer fits partial stacks, rotates when needed and respects net weight',()=>{
  const bag=I.insert(I.empty('none'),{iron:12,pass:5}).pack;
  const box=I.insert(I.empty('box'),{iron:10}).pack;
  const op={...box.items[0],quick:true};
  const moved=I.transfer(box,bag,op);
  assert.equal(moved.n,3);assert.equal(moved.rest.items[0].n,7);
  assert.equal(I.totals(moved.pack).iron,15);
  assert(I.transfer(moved.rest,moved.pack,{...op,n:7}).error);
  const rotated=I.quickInsert(I.empty('none'),'vase',1);
  assert(rotated.pack.items[0].rot);assert(I.valid(rotated.pack));
  const full=I.insert(I.empty('trail'),{stone:120}).pack;
  const partial=I.quickInsert(full,'stone',20,full.items[0].id);
  assert.equal(partial.n,5);assert.equal(I.totals(partial.pack).stone,120);
  assert(I.valid(partial.pack));assert.equal(I.load(partial.pack),29925)
});

test('manual and quick pickup work for either player when the other pack is full',()=>{
  for(const remote of [false,true])for(const quick of [false,true]){
    const g=island(),full=I.insert(I.empty('none'),{pass:6}).pack;
    assert(!I.quickInsert(full,'vase',1).pack);
    if(remote)Object.assign(g.own,{pack:full,bag:I.totals(full),weapon:'unarmed'});
    g.peer=g.visitor();
    const pack=remote?I.empty():full;
    g.coop={pack,bag:I.totals(pack),learned:[],weapon:'unarmed'};
    g.start(map);
    chest(g,{vase:1});g.interact();
    Object.assign(g.peer,{x:g.p.x,z:g.p.z,y:g.p.y});g.interact(null,true);
    const {key,rev,grid}=g.container;
    const op={action:'take',key,rev,quick,k:'vase',id:grid.items[0].id,n:1,rot:true,x:0,y:5};
    assert.equal(g.takeLoot(op,remote),1);
    assert(!g.takeLoot(op,!remote));
    assert(!g.container.goods.vase);
    assert.deepEqual(remote?g.pack():g.coop.cargo,full);
    assert.equal((remote?g.coop:g.run).loot.vase,1);
    assert(!(remote?g.run:g.coop).loot.vase);
    assert.equal(I.totals(remote?g.coop.cargo:g.pack()).vase,1);
    check(g)
  }
});

test('quick loot is capped only by the taker’s remaining stack space and rejects a stale repeat',()=>{
  const g=island();
  g.peer=g.visitor();
  g.coop={pack:I.empty(),bag:{},learned:[],weapon:'unarmed'};
  g.own.pack=I.insert(I.empty('none'),{iron:13,pass:5}).pack;
  g.own.bag=I.totals(g.own.pack);g.own.weapon='unarmed';g.start(map);
  chest(g,{iron:9});g.interact();
  const op={action:'take',quick:true,key:g.container.key,rev:g.container.rev,
    id:g.container.grid.items[0].id,k:'iron',n:9};
  const before=structuredClone([g.pack(),g.coop.cargo,g.container,g.run.loot]);
  const manual={...op,quick:false,x:0,y:5,rot:false};
  assert.equal(I.transfer(g.container.grid,g.coop.cargo,manual).n,9);
  assert(!g.takeLoot(manual));
  assert.deepEqual([g.pack(),g.coop.cargo,g.container,g.run.loot],before);
  assert.equal(g.takeLoot(op),2);
  assert(!g.takeLoot(op));
  assert.equal(g.container.goods.iron,7);assert.equal(g.run.loot.iron,2);
  assert.equal(I.totals(g.pack()).iron,15);
  assert(I.valid(g.coop.cargo,{}));assert(!g.coop.loot.iron);check(g)
});

function dragBetween(g,a,b,fields){
  const {key,rev}=g.container;
  return {key,rev,id:a.id,k:a.k,n:a.n,rot:a.rot,x:b.x,y:b.y,pocket:!!b.pocket,targetId:b.id,...fields}
}
test('chest swaps move both ownership records once and restore the original items on the return trip',()=>{
  for(const remote of [false,true]){
    const g=island();
    if(remote){
      g.peer=g.visitor();
      g.coop={pack:I.copy(g.pack()),bag:I.totals(g.pack()),learned:[],weapon:'unarmed'}
    }
    g.start(map);
    const box=chest(g,{med:1,iron:1});g.interact();
    if(remote){
      Object.assign(g.peer,{x:g.p.x,z:g.p.z,y:g.p.y});g.interact(null,true)
    }
    const owner=remote?g.coop:g.own,raid=remote?g.coop:g.run,pack=()=>remote?g.coop.cargo:g.pack();
    const carried=k=>pack().items.find(i=>i.k===k);
    const stored=k=>box.grid.items.find(i=>i.k===k);
    const seed=carried('seed'),med=stored('med');
    med.durability=17;
    const sort=dragBetween(g,med,stored('iron'),{action:'sort'});
    assert(g.takeLoot(sort,remote));
    assert.equal(stored('med').x,sort.x);
    const take=dragBetween(g,stored('med'),seed,{action:'take'});
    const before=structuredClone([pack(),box.grid,owner.bag,raid.loot]);
    assert(!g.takeLoot({...take,targetId:999},remote));
    assert(!g.takeLoot(dragBetween(g,stored('med'),carried('sword'),{action:'take'}),remote));
    assert.deepEqual([pack(),box.grid,owner.bag,raid.loot],before);
    assert(g.takeLoot(take,remote));assert(!g.takeLoot(take,remote));
    const found=pack().items.find(i=>i.shared&&i.k==='med');
    assert.equal(found.durability,17);assert.equal(found.x,seed.x);
    assert.equal(raid.loot.med,1);assert(!owner.bag.seed);
    assert.equal(box.personal.seed,seed.n);assert.equal(stored('seed').x,sort.x);
    assert.equal(g.takeLoot(dragBetween(g,found,stored('seed'),{action:'put'}),remote),1);
    assert.equal(stored('med').durability,17);assert(!stored('med').shared);
    assert(!raid.loot.med&&!box.personal.seed);assert.equal(owner.bag.seed,seed.n);
    assert(I.valid(pack(),owner.bag));assert(I.valid(box.grid,{iron:1,med:1},true));check(g)
  }
});

test('a two-cell chest exchange counts a split personal stack and a found stack only once each',()=>{
  const g=island();g.start(map);
  const box=chest(g,{iron:1});g.interact();
  const iron=item(g,'iron'),wood=item(g,'wood'),original=I.totals(g.pack());
  assert(g.takeLoot({...request(g,'iron',1,1,0),id:iron.id,action:'put'}));
  assert.equal(box.personal.iron,1);
  const put=dragBetween(g,wood,box.grid.items[0],{action:'put'});
  assert.equal(g.takeLoot(put),wood.n);
  assert.equal(g.run.loot.iron,1);
  assert.equal(g.own.bag.iron,original.iron);
  assert.equal(box.personal.wood,wood.n);
  assert.equal(box.personal.iron,0);
  assert(I.valid(box.grid,{wood:wood.n},true));check(g);
  const take=dragBetween(g,box.grid.items[0],I.at(g.pack(),wood.x,wood.y),{action:'take'});
  assert.equal(g.takeLoot(take),wood.n);
  assert(!g.run.loot.iron&&!box.personal.wood);
  assert.equal(box.personal.iron,1);
  assert.equal(g.own.bag.wood,wood.n);
  assert.equal(g.own.bag.iron,original.iron-1);
  assert(I.valid(box.grid,{iron:2},true));check(g)
});

test('warehouse exchanges update both returned items and reject stale previews atomically',()=>{
  const g=island(),s=g.own;
  wh.seed(s,{iron:2,seed:1});const store=wh.open(g);
  const [iron,seed]=store.grid.items,wood=item(g,'wood'),original=I.totals(s.pack);
  const put=dragBetween(g,wood,iron,{from:-1,to:0,targetIds:[iron.id,seed.id]});
  const before=structuredClone([s.pack,s.bag,store.grid]);
  assert(!g.takeLoot({...put,targetIds:[iron.id]}));
  assert.deepEqual([s.pack,s.bag,store.grid],before);
  assert.equal(g.takeLoot(put),wood.n);
  assert.equal(s.bag.iron,original.iron+2);assert.equal(s.bag.seed,original.seed+1);
  assert.equal(wh.count(s,'wood'),wood.n);
  assert(I.valid(store.grid,{wood:wood.n},true));check(g);
  const take=dragBetween(g,store.grid.items[0],I.at(g.pack(),wood.x,wood.y),{from:0,to:-1});
  assert.equal(g.takeLoot(take),wood.n);
  assert.deepEqual(I.totals(g.pack()),original);
  assert(I.valid(store.grid,{iron:2,seed:1},true));check(g)
});

test('warehouse drag swaps validate both footprints, amounts and carried weight before changing either grid',()=>{
  const g=island(),s=g.own;
  wh.seed(s,{wood:3,iron:2});const store=wh.open(g);
  const wood=store.grid.items.find(i=>i.k==='wood'),stone=item(g,'stone');
  const op=dragBetween(g,stone,wood,{from:-1,to:0}),before=structuredClone([s.pack,s.bag,store.grid]);
  assert(!g.takeLoot({...op,n:1}));
  assert(!g.takeLoot(dragBetween(g,wood,item(g,'seed'),{from:0,to:-1})));
  assert.deepEqual([s.pack,s.bag,store.grid],before);
  assert.equal(g.takeLoot(op),stone.n);
  assert.equal(s.bag.wood,before[1].wood+3);assert(!s.bag.stone);
  assert.equal(wh.count(s,'stone'),stone.n);assert.equal(wh.count(s,'wood'),0);check(g);
  const full=I.insert(I.empty(),{stone:100,seed:1}).pack;
  const heavy=I.insert(I.storeGrid(),{iron:15}).pack;
  const overweight=dragBetween(g,heavy.items[0],full.items.at(-1),{from:0,to:-1});
  assert.match(I.transfer(heavy,full,overweight).error,/负重/)
});

test('a chest remembers rotated and split stacks, returned supplies and empty cells',()=>{
  const g=island();g.start(map);
  const o=chest(g,{iron:2});g.interact();
  const iron=item(g,'iron');
  assert.equal(g.takeLoot(request(g,'iron',2,iron.x,iron.y)),2);assert(o.used);
  g.container=null;g.interact();assert.equal(g.container.grid.items.length,0);
  const put={...request(g,'iron',4,2,2),action:'put',id:iron.id};
  assert.equal(g.takeLoot(put),4);
  assert(!g.run.loot.iron);assert.equal(g.own.bag.iron,1);
  assert(!g.takeLoot(put));assert(!o.used);
  assert(!g.takeLoot({...request(g,'sword',1,0,0),action:'put',id:item(g,'sword').id}));
  const wood=item(g,'wood');
  assert(!g.takeLoot({...request(g,'wood',7,5,5),action:'put',id:wood.id}));
  assert.equal(g.takeLoot({...request(g,'wood',7,1,0),action:'put',id:wood.id}),7);
  assert.equal(g.own.bag.wood,7);check(g);
  const id=g.container.grid.items.find(i=>i.k==='wood').id;
  assert.equal(g.takeLoot({...request(g,'wood',3,5,4,true),id,action:'sort'}),3);
  const snapshot=structuredClone(g.container);
  g.container=null;g.interact();assert.deepEqual(g.container,snapshot);
  const split=g.container.grid.items.find(i=>i.rot);
  assert.deepEqual([split.n,split.x,split.y],[3,5,4]);
  assert.equal(g.takeLoot({...request(g,'wood',3,wood.x,wood.y),id:split.id}),3);
  assert.equal(g.own.bag.wood,10);assert(!g.run.loot.wood);
  assert.equal(g.takeLoot({...request(g,'iron',4,5,0),pocket:true}),4);
  assert.equal(g.own.bag.iron,3);assert.equal(g.run.loot.iron,2);
  assert(I.valid(o.grid,{wood:4},true));check(g);
  g.finish(false,'test');check(g);
  assert.deepEqual(g.own.bag,{});assert.equal(g.own.log[0].loot.iron,5);assert.equal(g.own.log[0].loot.wood,10)
});

test('overweight pickup and crafting failures preserve the source and all ingredients',()=>{
  const g=island();
  g.own.learned.push('smithy');
  assert(g.award(World.recipes.smithy));
  g.tool='hammer';g.build='smithy';g.work({x:-2,z:1,y:0});
  assert(g.has('smithy'));
  for(const k of ['stoneArrow','bow']){
    assert(g.award(World.skills[k].cost));g.action('learn',k);
    assert(World.knows(g.own,k));
  }
  wh.seed(g.own,World.plans.bow);
  wh.unload(g);
  assert(g.award({stone:94}));
  const before=structuredClone(g.own);
  let message;
  g.notice=text=>message=text;
  g.action('craft','bow');
  assert.match(message,/负重/);
  assert.deepEqual(g.own,before);
  const rock=g.own.objects.find(o=>o.kind==='rock');at(g,rock);
  g.interact(rock);
  g.tick(g.task.duration*g.task.impact,{holdWork:true});
  assert(g.task.hit&&!g.task.success);
  assert.deepEqual(g.own.bag,before.bag);
  assert.deepEqual(g.own.pack,before.pack);
  assert.deepEqual(g.own.objects,before.objects);
  assert.equal(g.own.harvests,before.harvests);
  g.start(map);
  const box=chest(g,{iron:2,med:1});
  g.interact();assert(!box.used);assert.deepEqual(g.run.loot,{});
  assert(!g.takeLoot(request(g,'iron',2,0,4)));
  assert.deepEqual(g.container.goods,{iron:2,med:1});
  const d={x:g.p.x,z:g.p.z,loot:{core:1}};
  g.run.drops.push(d);g.tick(.02,{});
  assert(g.run.drops.includes(d));check(g);
  g.finish(true,'test');check(g);
  assert.deepEqual(g.own.bag,before.bag);
  assert(wh.move(g,{id:item(g,'stone').id}));
  g.action('craft','bow');
  assert.equal(g.own.bag.bow,1);check(g)
});

test('opening, choosing quantities, rotating, reopening and looting leave the map template unchanged',()=>{
  const g=island();g.start(map);
  const o=chest(g,{wood:9,med:4,core:1});
  const before=structuredClone(g.pack());
  const pages=[];g.menu=page=>pages.push(page);
  g.interact();assert.equal(pages.at(-1),'search');
  assert.deepEqual(g.pack(),before);assert.deepEqual(g.run.loot,{});
  const move=request(g,'wood',3,5,4,true);
  for(const bad of [{x:6},{x:2,y:0},{k:'gun'},{n:10},{n:0},{n:-1},{n:1.5},{key:0},{rot:0}]){
    assert(!g.takeLoot({...move,...bad}));check(g)
  }
  assert.deepEqual(g.pack(),before);assert.deepEqual(g.container.goods,o.loot);
  assert.equal(g.takeLoot(move),3);
  assert.equal(g.pack().items.at(-1).rot,true);
  assert.deepEqual(g.run.loot,{wood:3});
  assert(!g.takeLoot(move),'stale revision must not repeat a transfer');
  g.container=null;g.interact();
  assert.deepEqual(g.container.goods,{wood:6,med:4,core:1});
  const med=item(g,'med');
  assert(!g.takeLoot({...request(g,'med',2,5,0),pocket:true}));
  assert.equal(g.takeLoot({...request(g,'med',1,5,0),pocket:true}),1);
  assert.equal(g.takeLoot({...request(g,'med',1,0,0),quick:true}),1);
  assert.equal(g.container.goods.med,2);
  assert(!g.takeLoot({...request(g,'med',1,med.x,med.y),pocket:true}));
  assert(!o.used);assert.deepEqual(o.loot,{wood:9,med:4,core:1});check(g);
  const stale=request(g,'core',1,1,4);
  at(g,g.w.exit);assert(!g.takeLoot(stale));
  g.finish(true,'test');check(g);
  assert.equal(g.own.bag.wood,17);assert.equal(g.own.bag.med,5);
  assert(!g.own.bag.core)
});

test('no room keeps the entire chest and can be retried after putting down loot',()=>{
  const g=island();
  g.start(map);
  const first=chest(g,{pass:24});
  g.interact();placeContents(g);assert(first.used);check(g);
  const next=g.w.objects.find(o=>o.kind==='container'&&!o.used);
  next.loot={med:1,wood:1,iron:1,lens:1};at(g,next);
  g.interact();assert(!next.used);assert.deepEqual(g.run.loot,{pass:24});check(g);
  assert(!g.takeLoot({...request(g,'lens',1,2,4),quick:true}));
  for(let n=0;n<2;n++)assert(g.bagOp({action:'leave',id:item(g,'pass').id}));
  assert.equal(g.run.loot.pass,22);
  assert(g.run.drops[0].manual);
  assert.equal(g.find(),next);
  g.interact();placeContents(g);assert(next.used);check(g);
  g.finish(true,'test');
  assert.equal(g.own.bag.pass,22);
  assert.equal(g.own.bag.med,4);
  assert.equal(g.own.bag.lens,1);assert(!World.knows(g.own,'greenhouse'));check(g)
});

test('salve follows the selected jar and H uses the least remaining first',()=>{
  const g=island();
  const [first,second]=g.pack().items.filter(i=>i.k==='med');
  const id=g.bagOp({...second,action:'move',x:4,y:4,n:1,pocket:false});
  assert(Number.isInteger(id));
  g.p.hp=10;g.heal(false,id);waitForUse(g,6);
  assert.equal(g.own.bag.med,3);
  assert.equal(g.salveItem(id).durability,10);
  assert.equal(g.salveItem(first.id).durability,100);check(g);
  g.start(map);g.p.hp=20;
  g.heal();waitForUse(g,1);assert(!g.salveItem(id));assert.equal(g.p.hp,30);
  g.finish(false,'test');
  assert(!g.own.bag.med);assert.equal(g.own.log[0].loot.med,2);check(g)
});

test('farmers tend plots and deliver to warehouses during expeditions without changing the travelling load',()=>{
  const g=island();
  g.own.friends.push({id:g.own.queue.shift(),job:'farm'});
  const plot=g.own.plots['3,1'];
  plot.water=false;g.own.minute=384;
  wh.seed(g.own,{spore:1});g.start(map);
  const carried=structuredClone(g.pack());
  for(let i=0;i<410;i++)g.tick(.1,{});
  assert(plot.water);
  assert.equal(g.own.plots['4,1'].plant,'herb');
  assert.equal(wh.count(g.own,'spore'),0);
  assert.equal(wh.count(g.own,'turnip'),4);
  assert.equal(g.own.crops,2);
  assert.deepEqual(g.pack(),carried);
  assert.equal(wh.count(g.own,'seed'),0);check(g);
  g.finish(true,'test');check(g)
});

test('two archers cannot spend the same recovered arrow or draw from island storage',()=>{
  const g=island();
  wh.seed(g.own,{ironArrow:2});
  assert(g.award({bow:1}));g.action('equip','bow');
  g.peer=g.visitor();
  g.coop={bag:{bow:1},pack:I.insert(I.empty(),{bow:1}).pack,learned:[],weapon:'bow'};
  g.start(map);
  g.remote={attack:true};
  g.tick(.01,{attack:true});assert.equal(g.run.c.shots.length,0);
  chest(g,{stoneArrow:1});g.interact();placeContents(g);
  assert(!I.totals(g.coop.cargo).stoneArrow);assert.equal(g.run.loot.stoneArrow,1);
  g.tick(.01,{attack:true});
  g.remote.attack=false;g.tick(.01,{});
  assert.equal(g.run.c.shots.length,1);
  assert.equal(g.run.c.shots[0].slot,0);assert(!g.run.loot.stoneArrow);
  assert(!I.totals(g.coop.cargo).stoneArrow);assert.equal(wh.count(g.own,'ironArrow'),2);
  check(g)
});

test('a fanbow combines carried and found arrows without using the other archer’s ammunition',()=>{
  const g=island(),gear={fanbow:1,ironArrow:1};
  assert(g.award(gear));g.action('equip','fanbow');
  g.peer=g.visitor();
  g.coop={bag:{...gear},pack:I.insert(I.empty(),gear).pack,learned:[],weapon:'fanbow'};
  g.start(map);
  chest(g,{stoneArrow:3});g.interact();placeContents(g);
  g.remote={attack:true};
  g.tick(.01,{attack:true});
  assert.equal(g.run.c.shots.length,0);
  g.remote.attack=false;g.tick(.01,{});
  assert.equal(g.run.c.shots.length,3);assert.equal(g.peer.attack,0);
  assert.equal(g.own.bag.ironArrow,0);assert.equal(g.coop.bag.ironArrow,1);
  assert.equal(g.run.loot.stoneArrow,1);
  assert(I.valid(g.coop.cargo,gear));assert(!g.coop.loot.stoneArrow);
  assert(I.valid(g.coop.pack,gear));check(g)
});

function useFrom(g,k,action){
  const {grid,key,rev,warehouse}=g.container;
  const i=grid.items.find(i=>i.k===k);
  return g.takeLoot({action,k,id:i.id,n:i.n,key,rev,...(warehouse?{from:0,to:-1}:{})})
}

test('warehouse medicine and armor skip the full pack, validate before spending and persist',()=>{
  const g=island(),s=g.own;
  wh.seed(s,{med:3,elixir:1,stoneSkin:1,vigor:2,manaPotion:1,helmet:2,armor:1});
  s.pack=I.insert(I.empty(),{pass:42}).pack;s.bag=I.totals(s.pack);
  wh.open(g);
  const rev=g.container.rev;
  assert(!useFrom(g,'med','consume'));assert(!useFrom(g,'stoneSkin','consume'));
  assert.equal(g.container.rev,rev);assert.equal(wh.count(s,'med'),3);
  g.p.hp=1;
  assert(useFrom(g,'med','consume'));assert.equal(g.p.hp,1);assert.equal(wh.count(s,'med'),3);
  assert(!useFrom(g,'elixir','consume'));assert.equal(wh.count(s,'elixir'),1);
  waitForUse(g,7);assert.equal(g.p.hp,100);
  assert.equal(g.container.grid.items.find(i=>i.k==='med').durability,1);
  g.p.hp=46;
  assert(useFrom(g,'elixir','consume'));waitForUse(g,4);assert.equal(g.p.hp,g.p.maxHp);
  g.p.energy=4;
  assert(useFrom(g,'vigor','consume'));waitForUse(g,3);assert.equal(g.p.energy,100);assert.equal(wh.count(s,'vigor'),1);
  g.p.mana=10;
  assert(useFrom(g,'manaPotion','consume'));waitForUse(g,3);
  assert(Math.abs(g.p.mana-(10+World.mana.potion+3*World.mana.regen))<1e-6);
  assert(useFrom(g,'helmet','wear'));assert(!useFrom(g,'helmet','wear'));
  assert(useFrom(g,'armor','wear'));assert.equal(wh.count(s,'helmet'),1);
  const h=Game.create();assert.equal(I.defense(h.pack()),3);assert.equal(h.own.bag.pass,42);
  assert(!h.own.bag.med);assert(!h.groundDrops().length);check(h)
});

test('direct chest actions use the selected source and respect expedition item ownership',()=>{
  const g=island();g.start(map);chest(g,{med:2,stoneSkin:2,helmet:1,gun:1});g.interact();
  g.p.hp=10;
  assert(useFrom(g,'med','consume'));waitForUse(g,6);assert.equal(g.p.hp,100);
  assert.equal(g.own.bag.med,3);assert.equal(g.container.goods.med,2);
  assert.equal(g.container.grid.items.find(i=>i.k==='med').durability,10);
  assert(useFrom(g,'stoneSkin','consume'));assert(!useFrom(g,'stoneSkin','consume'));
  assert(!g.p.stoneSkin);waitForUse(g,2.5);
  assert(g.p.stoneSkin>=25-1/60&&g.p.stoneSkin<=25);
  assert(!useFrom(g,'stoneSkin','consume'));assert.equal(g.container.goods.stoneSkin,1);
  assert(useFrom(g,'helmet','wear'));assert.equal(g.pack().gear.head,'helmet');
  assert(!g.own.bag.helmet);assert.equal(g.run.loot.helmet,1);
  assert(useFrom(g,'gun','equip'));assert.equal(g.own.weapon,'gun');
  assert.equal(g.own.weaponId,item(g,'gun').id);assert(!g.run.loot.med);check(g);
  g.finish(false,'test');assert(!g.pack().gear.head);assert(!item(g,'gun'));check(g)
});

test('nearby uses separate stack IDs, excludes distant drops and preserves the untaken amount',()=>{
  const g=island();
  for(const n of [2,3,4])assert(g.bagOp({action:'leave',k:'wood',id:item(g,'wood').id,n}));
  const [a,b,c]=g.groundDrops();c.x+=10;
  g.useNearby();assert(g.container.nearby);assert.equal(g.container.grid.items.length,2);
  assert.equal(g.container.goods.wood,5);
  const op={...g.container.grid.items.find(i=>i.n===3),key:g.container.key,rev:g.container.rev,n:1,quick:true};
  assert.equal(g.takeLoot(op),1);assert(!g.takeLoot(op));assert.equal(a.loot.wood,2);assert.equal(b.loot.wood,2);
  assert.equal(g.container.goods.wood,4);assert.equal(c.loot.wood,4);
  placeContents(g);assert(!g.container);assert.equal(g.own.bag.wood,10);
  assert.deepEqual(g.groundDrops(),[c]);check(g)
});

test('one loose stack is collected directly, multiple stacks allow use and equip on the ground',()=>{
  const g=island();assert(g.award({helmet:1}));
  g.start(map);
  const leave=k=>g.bagOp({action:'leave',id:item(g,k).id,n:1});
  assert(leave('helmet'));assert(leave('med'));g.useNearby();
  assert(g.container.nearby);assert.equal(g.container.grid.items.length,2);
  assert(useFrom(g,'helmet','wear'));assert.equal(g.pack().gear.head,'helmet');
  g.p.hp=3;assert(useFrom(g,'med','consume'));waitForUse(g,7);assert.equal(g.p.hp,100);
  assert.equal(g.container.grid.items[0].durability,3);
  g.p.hp=80;assert(useFrom(g,'med','consume'));waitForUse(g,1);assert.equal(g.p.hp,83);
  assert(!g.container);assert(!g.groundDrops().length);assert.equal(g.own.bag.med,2);check(g);
  assert(leave('wood'));g.useNearby();assert(!g.container);assert(!g.groundDrops().length);check(g)
});

test('field supplies can be consumed, put down and retrieved without duplication',()=>{
  const g=island();
  for(const i of g.pack().items.filter(i=>i.k==='med'))wh.move(g,{id:i.id});
  wh.move(g,{id:item(g,'ammo').id});
  assert(g.award({gun:1}));
  g.action('equip','gun');
  g.start(map);
  const box=chest(g,{med:2,ammo:5});
  g.interact();placeContents(g);assert(box.used);
  g.p.hp=10;g.heal();waitForUse(g,6);
  g.tick(1/60,{attack:true});
  assert.equal(g.p.hp,100);
  assert.equal(g.run.loot.med,2);
  assert.equal(g.run.loot.ammo,4);check(g);
  assert(g.bagOp({action:'leave',id:item(g,'med').id}));
  g.tick(.03,{});assert.equal(g.run.drops.length,1);
  assert.equal(g.find()?.kind,'dropped');
  g.interact();assert.equal(g.run.drops.length,0);check(g);
  assert.equal(g.run.drops.length,0);
  g.finish(true,'test');check(g);
  assert.equal(g.own.bag.med,2);
  assert.equal(g.salveItem().durability,10);
  assert.equal(g.own.bag.ammo,4)
});
