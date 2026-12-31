'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const wh=require('./warehouse-fixture.cjs');
const I=Inventory;
const organize=g=>g.bagOp({action:'organize'});
const request=({key,rev})=>({action:'organize',key,rev});
const items=(grid,k)=>grid.items.filter(i=>i.k===k);
const byId=(grid,id)=>grid.items.find(i=>i.id===id);
function place(p,k,n,x,y,q=0,rot=false,pocket=false){
  const result=I.place(p,k,n,x,y,rot,pocket,q);
  assert(result.pack,result.error);
  return result.pack
}
function carry(g,p){
  assert(I.valid(p));
  Object.assign(g.own,{pack:p,bag:I.totals(p)})
}
function buildStores(g){
  assert(g.award({wood:24,stone:12}));
  g.own.learned.push('warehouse');g.tool='hammer';
  return [1,2,3].map(z=>{
    g.build='warehouse';assert(g.work({x:1,z,y:0}));
    return g.own.objects.at(-1)
  })
}

test('bag organization merges compatible stacks, preserves worn items, pockets and selected copies across reload',()=>{
  const g=island(),s=g.own;
  let p=I.insert(I.empty(),{helmet:1,hunterRing:1},3).pack;
  p=I.wear(I.wear(p,'head',1).pack,'acc1',2).pack;
  I.setGearLife(p,'head',19);
  p=place(p,'ammo',4,5,0,0,false,true);
  p=place(p,'ammo',5,5,5);
  p=place(p,'ammo',6,3,3);
  p=place(p,'knife',5,0,5,1);
  p=place(p,'knife',3,4,3,3);
  p=place(p,'knife',7,0,4,3);
  p=place(p,'gun',1,1,1,4);
  p=place(p,'med',1,5,0);
  const knife=items(p,'knife').at(-1),[jar]=items(p,'med'),[gun]=items(p,'gun');
  jar.durability=22;gun.durability=47;
  carry(g,p);
  assert(g.bagOp({action:'equip',k:'knife',id:knife.id}));
  s.raidBelt=['waist','sling','knife','med'];s.raidExtra[0]='gun';
  s.raidCopies={knife:items(p,'knife')[1].id,med:jar.id,gun:gun.id};
  const old=I.copy(p),belt=[...s.raidBelt];
  organize(g);
  const next=g.pack();
  assert(I.valid(next,I.totals(old)));
  assert.equal(I.load(next),I.load(old));
  assert.deepEqual(next.items.filter(i=>i.pocket),old.items.filter(i=>i.pocket));
  assert.equal(items(next,'ammo').find(i=>!i.pocket).n,11);
  assert(next.items.some(i=>!i.pocket&&i.x===0&&i.y===0));
  assert.deepEqual(items(next,'knife').map(i=>[i.quality,i.n]).sort(),[[1,5],[3,10]]);
  for(const key of ['gear','gearDurability','gearQuality','accessories'])assert.deepEqual(next[key],old[key]);
  for(const state of [s,Game.create().own]){
    assert.deepEqual(state.pack,next);
    assert.deepEqual(state.raidBelt,belt);
    assert.equal(state.weapon,'knife');
    assert.equal(state.weaponId,knife.id);
    assert.equal(state.raidCopies.knife,state.weaponId);
    assert.equal(byId(state.pack,state.raidCopies.med).durability,22);
    assert.equal(byId(state.pack,state.raidCopies.gun).durability,47)
  }
  const once=I.copy(next);organize(g);
  assert.deepEqual(g.pack(),once)
});

test('organizing while using one of two jars keeps consuming the selected copy only',()=>{
  const g=island();
  let p=place(I.empty(),'med',1,5,5);
  p=place(p,'med',1,0,3);
  const [first,second]=p.items;
  first.durability=30;second.durability=60;
  carry(g,p);g.p.hp=85;
  assert(g.heal(false,second.id));
  g.tick(.2,{});
  organize(g);
  for(let j=0;j<70;j++)g.tick(1/60,{});
  assert.equal(g.p.hp,100);
  assert.equal(byId(g.pack(),first.id).durability,30);
  assert.equal(byId(g.pack(),second.id).durability,45)
});

test('warehouse organization starts at the opened unit, fills linked shelves in order and rejects stale views',()=>{
  const g=island(),s=g.own,detached=wh.seed(s,{med:2,pass:1});
  const [a,b,c]=buildStores(g);
  for(const [o,pass,iron,life] of [[a,111,8,27],[b,0,8,40],[c,11,3,71]]){
    o.grid=I.insert(o.grid,{med:1,iron,...(pass?{pass}:{})}).pack;
    o.grid.items[0].durability=life
  }
  const untouched=I.copy(detached.grid),before=I.copy(g.pack());
  g.interact(b);
  const box=g.container,op=request(box),grids=()=>[b.grid,c.grid,a.grid];
  assert.deepEqual(box.shelves.map(o=>o.z),[2,3,1]);
  assert(!g.takeLoot({...op,key:op.key+1}));
  assert(g.takeLoot(op));
  assert(!g.takeLoot(op));
  assert(g.container.rev>op.rev);
  assert.deepEqual(grids().map(p=>I.cells(p)),[120,7,0]);
  assert.deepEqual(grids().flatMap(p=>items(p,'iron').map(i=>i.n)).sort((a,b)=>a-b),[4,15]);
  assert.deepEqual(grids().flatMap(p=>items(p,'med').map(i=>i.durability)).sort(),[27,40,71]);
  assert(grids().every(p=>I.valid(p,null,true)));
  assert.deepEqual(g.container.shelves.map(o=>o.grid),grids());
  assert.deepEqual(g.container.goods,{pass:122,iron:19,med:3});
  assert.equal(g.container.used,127);
  assert.deepEqual(g.pack(),before);assert.deepEqual(detached.grid,untouched);
  const once=grids().map(I.copy);
  g.takeLoot(request(g.container));
  assert.deepEqual(grids(),once);
  assert.deepEqual(World.warehouses(Game.create().own).map(o=>o.grid),[untouched,a.grid,b.grid,c.grid])
});

test('a jar being applied follows its new shelf and ID without consuming another jar with the old ID',()=>{
  const g=island(),[a,b,c]=buildStores(g);
  a.grid=place(a.grid,'med',1,0,0);
  c.grid=place(c.grid,'med',1,7,8);
  const [other]=a.grid.items,[selected]=c.grid.items;
  assert.equal(other.id,selected.id);
  other.durability=50;selected.durability=85;
  g.p.hp=85;g.interact(a);
  const {key,rev}=g.container;
  assert(g.takeLoot({action:'consume',key,rev,from:2,to:-1,k:'med',id:selected.id,n:1}));
  g.tick(.2,{});
  assert(selected.durability<85);
  assert(g.takeLoot(request(g.container)));
  assert.equal(b.grid.items.length+c.grid.items.length,0);
  const id=g.p.itemUse.id;
  assert.notEqual(id,selected.id);
  assert.equal(byId(a.grid,id).durability,selected.durability);
  const once=I.copy(a.grid);
  assert(g.takeLoot(request(g.container)));
  assert.deepEqual(a.grid,once);
  assert.equal(g.p.itemUse.id,id);
  for(let j=0;j<70;j++)g.tick(1/60,{});
  assert.equal(g.p.hp,100);
  for(const grid of [a.grid,g.container.grid,World.warehouses(Game.create().own)[0].grid]){
    assert.equal(byId(grid,other.id).durability,50);
    assert.equal(byId(grid,id).durability,70)
  }
});

test('linked storage keeps individual catches, meals, accessory rolls and preparation variants',()=>{
  const g=island(),[a,b,c]=buildStores(g);
  const fish=Fish.roll(()=>.4,'silverSprat'),ring=I.rollAccessory('hunterRing',3,()=>.8);
  const dish={recipe:'applePie',quality:2,score:100,spices:['clove']};
  a.grid=place(a.grid,'doughSheet',3,10,8,{thickness:1});
  b.grid=place(b.grid,'doughSheet',5,11,9,{thickness:1});
  b.grid=place(b.grid,'doughSheet',2,5,5,{thickness:2});
  b.grid=place(b.grid,'doughSheet',4,0,8,{thickness:1,waterLevel:160});
  c.grid=place(c.grid,fish.k,1,3,1,fish);
  c.grid=place(c.grid,ring.k,1,5,6,ring);
  c.grid=place(c.grid,'dish',1,4,9,{dish});
  g.interact(a);assert(g.takeLoot(request(g.container)));
  assert.equal(b.grid.items.length+c.grid.items.length,0);
  assert.deepEqual(items(a.grid,'doughSheet').map(i=>[i.thickness,i.waterLevel??100,i.n]).sort(),
    [[1,100,8],[1,160,4],[2,100,2]]);
  const [catchItem]=items(a.grid,fish.k);
  assert.deepEqual([catchItem.g,catchItem.mm],[fish.g,fish.mm]);
  assert.deepEqual(items(a.grid,ring.k)[0].affixes,ring.affixes);
  assert.deepEqual(items(a.grid,'dish')[0].dish,dish);
  assert(I.valid(a.grid,null,true))
});

test('a full 5x5 pack with four interlocking 2x3 items cannot lose or duplicate an item on repeated organization',()=>{
  const g=island();
  let p=I.empty('trail');
  for(const [x,y,rot] of [[0,0,false],[2,0,true],[3,2,false],[0,3,true]]){
    p=place(p,'armor',1,x,y,p.items.length,rot);
    p.items.at(-1).durability=17+p.items.length
  }
  p=place(p,'pass',1,2,2);
  carry(g,p);
  const contents=p=>p.items.map(i=>[i.id,i.k,i.n,i.quality,i.durability]).sort();
  const original=contents(p);
  organize(g);
  assert(I.valid(g.pack(),{armor:4,pass:1}));
  assert.deepEqual(contents(g.pack()),original);
  assert.equal(I.cells(g.pack(),false),25);
  assert(!g.groundDrops().length);
  const once=I.copy(g.pack());organize(g);
  assert.deepEqual(g.pack(),once)
});
