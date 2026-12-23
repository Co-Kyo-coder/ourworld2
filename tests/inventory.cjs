'use strict';
const wh=require('./warehouse-fixture.cjs');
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
  const pack=I.insert(I.empty(),{pass:24,med:2}).pack;
  const full=I.insert(I.bagGrid('trail'),{pass:2}).pack;
  assert.match(I.swapBag(pack,full).error,/装不下/);
  const other=I.insert(I.bagGrid('trail'),{med:3}).pack;
  const plan=I.swapBag(pack,other);
  assert.deepEqual(I.totals(plan.pack),{pass:24,med:5});
  assert(!plan.outgoing.items.length);assert(I.valid(plan.pack));
  assert.equal(I.totals(other).med,3);assert.equal(I.totals(pack).med,2)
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
  const g=island();assert(g.award({gun:2,helmet:1,sulfurSeed:2}));
  const [held,other]=g.pack().items.filter(i=>i.k==='gun');
  held.durability=7;other.durability=18;
  g.bagOp({action:'equip',k:'gun',id:held.id});
  g.bagOp({action:'wear',slot:'head',id:item(g,'helmet').id});
  g.start(map);
  const o=chest(g,{wood:10,med:4,watch:1});g.interact();
  const initial=I.totals(g.pack()),size=g.pack().items.length;
  const first=bulk(g,false,true);
  assert.equal(g.takeLoot({...first,ids:[first.ids[0]]}),6);
  assert(!g.takeLoot(first));assert.equal(g.container.rev,1);
  assert.deepEqual(g.container.goods,{wood:4,med:4,watch:1});
  assert.equal(g.takeLoot(bulk(g,false,true)),2);
  assert.equal(g.pack().items.length,size);
  assert.equal(g.takeLoot(bulk(g,true,true)),19);
  assert.deepEqual(g.container.goods,{wood:20,med:5,watch:1});
  assert.equal(o.grid.items.length,3);check(g);
  const rev=g.container.rev;
  assert(!g.takeLoot(bulk(g,true,true)));assert.equal(g.container.rev,rev);
  assert.equal(g.takeLoot(bulk(g,false)),26);
  assert.deepEqual(g.run.loot,{wood:10,med:4,watch:1});assert(o.used);check(g);
  assert(g.takeLoot(bulk(g,true)));
  assert.deepEqual(I.totals(g.pack()),{gun:1,helmet:1,sword:1,sulfurSeed:2});
  assert.equal(g.own.weaponId,held.id);assert.equal(item(g,'gun').durability,7);
  assert.equal(o.grid.items.find(i=>i.k==='gun').durability,18);
  assert.deepEqual(g.run.loot,{});check(g);
  assert(g.takeLoot(bulk(g,false)));assert(o.used);check(g);
  assert.deepEqual(I.totals(g.own.pack),initial);
  assert.deepEqual(g.run.loot,{wood:10,med:4,watch:1})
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

test('all current weapons are stage one while condition limits remain compatible with older saves',()=>{
  for(const k of World.weapons){
    const spec=I.spec[k];
    assert.equal(spec.stage,1,k);
    assert.equal(I.rank(k,{k}),0,k);
    if(World.isKnife(k)){assert.equal(spec.maxDurability,undefined);assert.equal(spec.max,20);continue}
    const max=k==='sword'?80:k==='carbine'?240:['bow','dagger','mace','spear'].includes(k)?100:
      ['gun','crossbow','saber','glaive','maul','greataxe'].includes(k)?120:['rifle','greatsword'].includes(k)?180:150;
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
  assert.equal(I.defense(g.pack()),30);
  assert.deepEqual(Game.create().pack(),g.pack());
  assert(g.bagOp({action:'change',type:'none'}));
  assert(g.bagOp({action:'wear',slot:'body'}));
  assert.equal(I.defense(g.pack()),10);
  assert.equal(g.groundDrops()[1].loot.armor,1);check(g);
  at(g,g.groundDrops()[0]);g.useNearby();
  assert(g.takeLoot({action:'wearPack',key:g.container.key,rev:g.container.rev}));
  at(g,g.groundDrops()[0]);g.useNearby();
  assert(g.bagOp({action:'wear',slot:'body',id:item(g,'armor').id}));
  assert(g.bagOp({action:'wear',slot:'body',position:{x:3,y:4,rot:true}}));
  assert.equal(I.defense(g.pack()),10);
  assert(item(g,'armor').rot);check(g);
  g.start(map);g.tick(1/60,{});assert.equal(g.p.defense,10)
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

test('a chest drop preserves the personal part of the stack, shared loot and weapon condition',()=>{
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
  s.coins=World.quote(s,'surveyPack').price;
  g.action('buy','surveyPack');assert.equal(s.coins,0);assert.equal(g.pack().type,'survey');
  assert(g.bagOp({...item(g,'med'),action:'move',pocket:false,x:7,y:5}));
  assert(g.bagOp({action:'wear',slot:'back'}));
  const h=Game.create();at(h,h.groundDrops()[1]);h.useNearby();
  assert.equal(h.container.packKey,'surveyPack');
  assert.equal(h.container.grid.items[0].x,7);
  assert(h.takeLoot({...request(h,'med',3,3,0),pocket:true}));
  assert.equal(h.groundDrops().length,2);check(h)
});

test('full grid drops armor and a loaded bag cannot be collected',()=>{
  const g=island(),p=I.insert(I.empty(),{pass:42}).pack;
  p.gear.head='helmet';g.own.pack=p;g.own.bag=I.totals(p);
  assert(g.bagOp({action:'wear',slot:'head'}));
  assert(!g.own.bag.helmet);assert.equal(g.groundDrops()[0].loot.helmet,1);check(g);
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
  assert.deepEqual(s.belt,['pick','hoe','seed','water','hammer','carry']);
  assert.deepEqual([...s.raidBelt,...s.raidExtra],Array(12).fill(null));
  assert.equal(s.weapon,'unarmed');assert.equal(s.bag.sword,1);
  assert.equal(new Set([...I.keys.belt,...I.keys.raidBelt]).size,10);
  s.raidBelt=['bow','sword','gun','med'];
  assert.deepEqual(Game.decode(structuredClone(s)).raidBelt,s.raidBelt);
  const custom=World.initial();
  custom.raidBelt=['rapier','sword','greatsword',null];
  I.prepare(custom);
  assert.deepEqual(custom.raidBelt,['rapier','sword','greatsword',null])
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

function packPanel(g){
  const listeners={};
  require('../src/pack-ui.js');
  global.addEventListener=()=>{};
  const ui={classList:{contains:k=>k==='packing'},querySelector:q=>q==='[data-model]'?null:{style:{},classList:{add(){}}},
    addEventListener:(k,fn)=>listeners[k]=fn};
  const bar=PackUI(g,ui,{render(){},notice(){},ico:k=>'['+k+']',btn:t=>t,esc:t=>t});
  delete global.addEventListener;
  const click=(dataset,shiftKey=false)=>listeners.click({shiftKey,preventDefault(){},stopPropagation(){},
    target:{closest:()=>({dataset,closest:()=>({dataset:{zone:'main'}})})}});
  bar.reset();
  return {bar,listeners,click}
}

test('home keys keep their positions and equipment has no global warehouse',()=>{
  const g=island(),{bar}=packPanel(g);
  const layout=()=>[...bar.beltHTML(true).matchAll(/data-go="slot:(.)"/g)].map(m=>m[1]).join('');
  assert.equal(layout(),'123456789X');
  const view=bar.view();
  assert.equal([...view.matchAll(/data-belt="(.)"/g)].map(m=>m[1]).join(''),layout());
  assert.doesNotMatch(view,/pack-tabs/);
  assert.match(view,/data-go="skins"/);
  assert.match(view,/data-loadout="front"/);
  assert.equal(view.match(/data-gear=/g).length,3);
  assert.equal(view.match(/data-accessory=/g).length,6);
  assert.doesNotMatch(bar.header(),/pack:stock/);
  bar.command('bags');assert.match(bar.header(),/pack:info/);
  bar.command('info');bar.command('turnHero');assert.match(bar.view(),/data-loadout="back"/);
  g.own.raidBelt=[null,'med',null,'sword'];
  assert.equal(layout(),'123456789X');
  bar.slot('4');assert.equal(g.own.weapon,'sword');
  for(const [key,tool] of [['5','pick'],['6','hoe'],['8',g.seed],['9','water'],['X','carry']]){
    bar.slot(key);assert.equal(g.tool,tool)
  }
  g.menu=()=>assert.fail('selecting the hammer should not open a modal');
  bar.slot('7');assert.equal(g.tool,'hammer');assert(!g.build);
  g.menu=()=>{};
  g.start(map);bar.slot('4');assert.equal(g.own.weapon,'sword')
});

test('placing a selected stack releases it, including after splitting and merging',()=>{
  const g=island(),{bar,click}=packPanel(g);
  const wood=item(g,'wood'),id=wood.id;
  click({object:id});assert.match(bar.view(),/item-popover/);
  click({cell:'24'});
  assert.equal(item(g,'wood').y,4);
  assert.doesNotMatch(bar.view(),/item-popover|class="pack-item [^"]*picked/);
  click({cell:'30'});assert.equal(item(g,'wood').y,4);
  click({object:id});bar.command('amount');bar.command('moveItem');
  assert.doesNotMatch(bar.view(),/item-popover/);
  click({cell:'30'});
  const split=g.pack().items.find(i=>i.k==='wood'&&i.id!==id);
  assert.equal(split.n,1);
  click({cell:'32'});assert.equal(g.pack().items.find(i=>i.id===split.id).x,0);
  click({object:split.id});click({object:id});
  assert.equal(item(g,'wood').n,wood.n);
  assert.doesNotMatch(bar.view(),/item-popover/);check(g)
});

test('every item has a description above its current price, and the two books act as ordinary materials',()=>{
  assert.equal(World.db.blueprint,'易燃易爆物质妥善存储方案书');
  assert.equal(World.db.blastPlan,'钢铁是怎样炼成的');
  for(const [k,def] of Object.entries(I.spec)){
    const g=island(),{bar,click}=packPanel(g);
    assert(def.description?.trim(),k);
    assert(Number.isFinite(World.quote(g.own,k).unit),k);
    if(!item(g,k))assert(g.award({[k]:1}),k);
    const id=item(g,k).id;
    click({object:id});
    const popup=bar.view().split('class="item-popover"')[1];
    assert(popup?.includes(def.description)&&popup.indexOf(def.description)<popup.indexOf('今日收购'),k);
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
  g.action('expand');g.action('learn','blastFurnace');assert.equal(s.bag.blastPlan,0);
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
  const g=island(),{bar,click}=packPanel(g);
  assert(g.award({gun:1}));assert(g.award({gun:1},{},false,4));
  const [white,gold]=g.pack().items.filter(i=>i.k==='gun');
  g.bagOp({action:'equip',k:'gun',id:white.id});
  click({object:gold.id});click({belt:'1'});
  assert.match(bar.beltHTML(true),/data-quality="4"[^>]*data-go="slot:1"[^>]*传说/);
  bar.slot('1');assert.equal(g.own.weaponId,gold.id);
  g.bagOp({action:'equip',k:'unarmed'});
  const h=Game.create();
  packPanel(h).bar.slot('1');assert.equal(h.own.weaponId,gold.id)
});

test('raid shortcuts accept exact weapons, materials, gear and potions and can all be cleared',()=>{
  const g=island(),s=g.own,{bar,listeners,click}=packPanel(g);
  assert(loadout(g,'survey'));
  assert(g.award({gun:1,carbine:1,elixir:1,helmet:1,rapier:1,saber:1,dagger:1}));
  const bind=(k,key)=>{click({object:item(g,k).id});click({belt:key})};
  bar.command('toggleRaid');
  const before=structuredClone(g.pack());
  assert.deepEqual([...s.raidBelt,...s.raidExtra],Array(12).fill(null));
  assert.equal(s.weapon,'unarmed');
  const emptyHud=bar.beltHTML(true);
  assert.equal(emptyHud.match(/\[unarmed\]/g).length,1);
  assert.equal(emptyHud.match(/data-group="raidBelt"/g).length,4);
  assert.equal([...bar.beltHTML().matchAll(/data-belt="(.)"/g)].map(m=>m[1]).join(''),'1234567890XZ');
  bind('saber','1');bind('rapier','2');bind('dagger','3');
  assert.match(bar.beltHTML(true),/data-go="slot:4"[^>]*切换空手/);
  assert.deepEqual(Game.create().own.raidBelt,['saber','rapier','dagger',null]);
  for(const [key,k] of [['1','saber'],['2','rapier'],['3','dagger']]){
    bar.slot(key);bar.slot(key);assert.equal(s.weapon,k)
  }
  bind('saber','2');bind('saber','3');
  assert.deepEqual(s.raidBelt,[null,null,'saber',null]);
  bind('saber','Z');
  assert(s.raidBelt.every(k=>k===null));assert.equal(s.raidExtra.at(-1),'saber');
  bind('saber','3');assert.equal(s.raidExtra.at(-1),null);
  const duplicate=structuredClone(s);
  duplicate.raidBelt[1]='saber';duplicate.raidExtra[0]='saber';
  const restored=Game.decode(duplicate);
  assert.deepEqual(restored.raidBelt,[null,'saber',null,null]);
  assert(restored.raidExtra.every(k=>k===null));
  assert.deepEqual(g.pack(),before);
  bind('carbine','1');bind('gun','2');bind('wood','3');bind('elixir','4');bind('saber','5');bind('helmet','Z');
  assert.deepEqual(g.pack(),before);
  bar.slot('1');assert.equal(s.weapon,'carbine');
  bar.slot('2');bar.slot('2');assert.equal(s.weapon,'gun');
  bar.slot('3');assert.deepEqual(g.pack(),before);
  assert.deepEqual(Game.create().own.raidBelt,['carbine','gun','wood','elixir']);
  g.start(map);g.p.hp=5;
  assert.equal([...bar.beltHTML(true).matchAll(/data-go="slot:(.)"/g)].map(m=>m[1]).join(''),'12345Z');
  bar.slot('4');assert.equal(g.p.hp,85);assert.equal(s.bag.elixir,0);
  bar.slot('Z');assert.equal(g.pack().gear.head,'helmet');
  click({belt:'1'});click({belt:'Z'});bar.slot('Z');assert.equal(s.weapon,'carbine');
  listeners.contextmenu({preventDefault(){},target:{closest:()=>({dataset:{belt:'Z'}})}});
  assert.equal(s.weapon,'unarmed');assert.equal(s.raidExtra.at(-1),null);
  bar.slot('2');bar.slot('Z');assert.equal(s.weapon,'unarmed');
  bar.slot('2');bar.command('clearRaid');
  assert.equal(s.weapon,'unarmed');
  assert.deepEqual(bar.beltHTML(true).match(/\[\w+\]/g),['[unarmed]']);
  g.tick(.02,{attack:true});assert.equal(g.weapon,'unarmed');
  g.finish(true,'test');
  const saved=Game.create().own;
  assert.equal(saved.weapon,'unarmed');assert([...saved.raidBelt,...saved.raidExtra].every(k=>k===null));
  bar.slot('2');assert.equal(s.weapon,'unarmed');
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

test('manual and quick pickup both rotate loot into an empty teammate pocket',()=>{
  for(const quick of [false,true]){
    const g=island();g.start(map);
    g.peer=g.actor(g.p.x,g.p.z);
    g.coop={cargo:I.empty('none')};
    chest(g,{vase:1});g.interact();
    const {key,rev,grid}=g.container;
    const op={action:'take',key,rev,quick,k:'vase',id:grid.items[0].id,n:1,rot:true,x:0,y:5};
    assert(I.transfer(grid,g.pack(),op).pack);
    assert.equal(g.takeLoot(op),1);
    assert(!g.container.goods.vase);
    assert(I.valid(g.coop.cargo,{vase:1}));
    assert(g.coop.cargo.items[0].rot&&g.coop.cargo.items[0].pocket);
    check(g)
  }
});

test('quick loot is capped by the teammate’s available stack space and rejects a stale repeat',()=>{
  const g=island();g.start(map);
  g.peer=g.actor(g.p.x,g.p.z);
  g.coop={cargo:I.insert(I.empty('none'),{iron:13,pass:5}).pack};
  chest(g,{iron:9});g.interact();
  const op={action:'take',quick:true,key:g.container.key,rev:g.container.rev,
    id:g.container.grid.items[0].id,k:'iron',n:9};
  const before=structuredClone([g.pack(),g.coop.cargo,g.container,g.run.loot]);
  const manual={...op,quick:false,x:0,y:5,rot:false};
  assert.equal(I.transfer(g.container.grid,g.pack(),manual).n,9);
  assert(!g.takeLoot(manual));
  assert.deepEqual([g.pack(),g.coop.cargo,g.container,g.run.loot],before);
  assert.equal(g.takeLoot(op),2);
  assert(!g.takeLoot(op));
  assert.equal(g.container.goods.iron,7);assert.equal(g.run.loot.iron,2);
  assert.equal(I.totals(g.coop.cargo).iron,15);check(g)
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
  assert.deepEqual(g.own,before);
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
  assert.equal(g.takeLoot({...request(g,'med',4,med.x,med.y),pocket:true}),2);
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
  const first=chest(g,{pass:26});
  g.interact();placeContents(g);assert(first.used);check(g);
  const next=g.w.objects.find(o=>o.kind==='container'&&!o.used);
  next.loot={med:1,wood:1,iron:1,lens:1};at(g,next);
  g.interact();assert(!next.used);assert.deepEqual(g.run.loot,{pass:26});check(g);
  assert(!g.takeLoot(request(g,'lens',1,2,4)));
  assert(g.bagOp({action:'leave',id:item(g,'pass').id}));
  assert.equal(g.run.loot.pass,25);
  assert(g.run.drops[0].manual);
  assert.equal(g.find(),next);
  g.interact();placeContents(g);assert(next.used);check(g);
  g.finish(true,'test');
  assert.equal(g.own.bag.pass,25);
  assert.equal(g.own.bag.med,4);
  assert.equal(g.own.bag.lens,1);assert(!World.knows(g.own,'greenhouse'));check(g)
});

test('medicine follows the chosen stack and belt shortcuts never duplicate its contents',()=>{
  const g=island();
  const first=item(g,'med');
  const id=g.bagOp({...first,action:'move',x:4,y:4,n:1,pocket:false});
  assert(Number.isInteger(id));
  g.p.hp=10;g.heal(false,first.id);
  assert.equal(g.own.bag.med,2);
  assert.equal(g.pack().items.find(i=>i.id===id).n,1);
  assert.equal(item(g,'med').n,1);check(g);
  g.start(map);g.p.hp=20;
  g.heal(false,id);assert(!g.pack().items.some(i=>i.id===id));
  g.finish(false,'test');
  assert(!g.own.bag.med);assert.equal(g.own.log[0].loot.med,1);check(g)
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
  assert.equal(I.totals(g.coop.cargo).stoneArrow,1);
  g.tick(.01,{attack:true});
  g.remote.attack=false;g.tick(.01,{});
  assert.equal(g.run.c.shots.length,1);
  assert.equal(g.run.loot.stoneArrow,0);
  assert(!I.totals(g.coop.cargo).stoneArrow);assert.equal(wh.count(g.own,'ironArrow'),2);
  check(g)
});

test('a fanbow can combine carried and shared arrows, with no partial payment by the second shooter',()=>{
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
  assert(I.valid(g.coop.cargo,{...gear,stoneArrow:1}));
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
  g.p.hp=1;g.p.energy=4;g.p.mana=10;
  assert(useFrom(g,'med','consume'));assert.equal(g.p.hp,46);assert.equal(wh.count(s,'med'),2);
  assert(useFrom(g,'elixir','consume'));assert.equal(g.p.hp,g.p.maxHp);
  assert(useFrom(g,'vigor','consume'));assert.equal(g.p.energy,100);assert.equal(wh.count(s,'vigor'),1);
  assert(useFrom(g,'manaPotion','consume'));assert.equal(g.p.mana,10+World.mana.potion);
  assert(useFrom(g,'helmet','wear'));assert(!useFrom(g,'helmet','wear'));
  assert(useFrom(g,'armor','wear'));assert.equal(wh.count(s,'helmet'),1);
  const h=Game.create();assert.equal(I.defense(h.pack()),30);assert.equal(h.own.bag.pass,42);
  assert(!h.own.bag.med);assert(!h.groundDrops().length);check(h)
});

test('direct chest actions use the selected source and respect expedition item ownership',()=>{
  const g=island();g.start(map);chest(g,{med:2,stoneSkin:2,helmet:1,gun:1});g.interact();
  g.p.hp=10;
  assert(useFrom(g,'med','consume'));assert.equal(g.p.hp,55);
  assert.equal(g.own.bag.med,3);assert.equal(g.container.goods.med,1);
  assert(useFrom(g,'stoneSkin','consume'));assert(!useFrom(g,'stoneSkin','consume'));
  assert.equal(g.p.stoneSkin,25);assert.equal(g.container.goods.stoneSkin,1);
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
  g.p.hp=3;assert(useFrom(g,'med','consume'));assert.equal(g.p.hp,48);
  assert(!g.container);assert(!g.groundDrops().length);assert.equal(g.own.bag.med,2);check(g);
  assert(leave('wood'));g.useNearby();assert(!g.container);assert(!g.groundDrops().length);check(g)
});

test('field supplies can be consumed, put down and retrieved without duplication',()=>{
  const g=island();
  wh.move(g,{id:item(g,'med').id});
  wh.move(g,{id:item(g,'ammo').id});
  assert(g.award({gun:1}));
  g.action('equip','gun');
  g.start(map);
  const box=chest(g,{med:2,ammo:5});
  g.interact();placeContents(g);assert(box.used);
  g.p.hp=10;g.heal();
  g.tick(1/60,{attack:true});
  assert.equal(g.p.hp,55);
  assert.equal(g.run.loot.med,1);
  assert.equal(g.run.loot.ammo,4);check(g);
  assert(g.bagOp({action:'leave',id:item(g,'med').id}));
  g.tick(.03,{});assert.equal(g.run.drops.length,1);
  assert.equal(g.find()?.kind,'dropped');
  g.interact();assert.equal(g.run.drops.length,0);check(g);
  assert.equal(g.run.drops.length,0);
  g.finish(true,'test');check(g);
  assert.equal(g.own.bag.med,1);
  assert.equal(g.own.bag.ammo,4)
});
