'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
require('../src/carry.js');

const wh=require('./warehouse-fixture.cjs');
const kind='waterPurifier';
const minute=60000;
function start(t){
  t.mock.timers.enable({apis:['Date'],now:1000000});
  return island()
}
function build(g){
  g.own.level=1;
  g.action('learn',kind);
  g.select('hammer');g.chooseBuild('生产',kind);
  assert.equal(g.build,kind);
  assert(g.work({x:-2,z:1,y:0}));
  Object.assign(g.p,{x:-2,z:2});
  return g.w.obstacle(-2,1)
}

test('level one unlocks the purifier and F collects water after three minutes and salt after six',t=>{
  const g=start(t),s=g.own;
  assert.equal(World.purifierInterval,3*minute);
  assert.equal(World.saltInterval,6*minute);
  assert.equal(World.purifierCapacity,64);
  assert.equal(World.saltCapacity,32);
  assert.deepEqual(World.skills[kind].cost,{stone:2});
  assert.deepEqual(World.recipes[kind],{wood:3,stone:6,iron:3});
  g.action('learn',kind);
  assert(World.buildLock(s,kind));
  const before={...s.bag},o=build(g);
  assert.equal(s.bag.stone,before.stone-8);
  assert.equal(s.bag.wood,before.wood-3);
  assert.equal(s.bag.iron,before.iron-3);
  assert.equal(g.find(),o);
  t.mock.timers.tick(3*minute-1);
  g.interact();assert(!s.bag.waterJug&&!s.bag.salt);
  t.mock.timers.tick(1);
  assert.deepEqual(World.purifierState(o),{count:1,salt:0,full:false,remaining:3*minute});
  t.mock.timers.tick(3*minute-1);
  assert.equal(World.purifierState(o).salt,0);
  t.mock.timers.tick(1);
  assert.deepEqual(World.purifierState(o),{count:2,salt:1,full:false,remaining:3*minute});
  t.mock.timers.tick(minute);
  g.interact();g.interact();
  assert.equal(s.bag.waterJug,2);
  assert.equal(Inventory.totals(s.pack).waterJug,2);
  assert.equal(Kitchen.stock(s).waterJug,2);
  assert.equal(s.bag.salt,1);
  assert.equal(Inventory.totals(s.pack).salt,1);
  assert.equal(Kitchen.stock(s).salt,1);
  assert.equal(World.purifierState(o).salt,0);
  assert.equal(World.purifierState(o).remaining,2*minute);
  const reloaded=Game.create();
  assert.equal(reloaded.own.bag.waterJug,2);
  assert.equal(reloaded.own.bag.salt,1);
  assert.equal(World.purifierState(reloaded.w.obstacle(-2,1)).remaining,2*minute)
});

test('collecting every jug immediately still earns one portion of salt every other cycle',t=>{
  const g=start(t),o=build(g);
  for(let cycle=1;cycle<=6;cycle++){
    t.mock.timers.tick(3*minute);
    assert.deepEqual(World.purifierState(o),{count:1,salt:cycle%2?0:1,full:false,remaining:3*minute});
    g.interact(o);
    assert.equal(g.own.bag.waterJug,cycle);
    assert.equal(g.own.bag.salt||0,Math.floor(cycle/2))
  }
});

test('an odd water draw and reload preserve a half-finished salt cycle and the current water timer',t=>{
  const g=start(t),o=build(g);
  t.mock.timers.tick(10*minute);
  assert.deepEqual(World.purifierState(o),{count:3,salt:1,full:false,remaining:2*minute});
  World.drainPurifier(o,1,Date.now());g.save();
  const tank=Game.create().w.obstacle(-2,1);
  assert.deepEqual(World.purifierState(tank),{count:2,salt:1,full:false,remaining:2*minute});
  t.mock.timers.tick(2*minute-1);
  assert.equal(World.purifierState(tank).salt,1);
  t.mock.timers.tick(1);
  assert.deepEqual(World.purifierState(tank),{count:3,salt:2,full:false,remaining:3*minute})
});

test('a full tank can be collected in one interaction across several inventory stacks',t=>{
  const g=start(t),s=g.own,o=build(g);
  t.mock.timers.tick(192*minute);
  assert.deepEqual(World.purifierState(o),{count:64,salt:32,full:true,remaining:0});
  g.interact();
  assert.equal(s.bag.waterJug,64);
  assert.equal(s.bag.salt,32);
  assert.deepEqual(s.pack.items.filter(i=>i.k==='waterJug').map(i=>i.n),[20,20,20,4]);
  assert.deepEqual(s.pack.items.filter(i=>i.k==='salt').map(i=>i.n),[20,12]);
  assert.deepEqual(World.purifierState(o),{count:0,salt:0,full:false,remaining:3*minute});
  const reloaded=Game.create();
  assert.equal(reloaded.own.bag.waterJug,64);
  assert.equal(reloaded.own.bag.salt,32)
});

test('sleep does not produce water and partial pickup discards time spent at capacity',t=>{
  const g=start(t),s=g.own,o=build(g);
  const state=()=>World.purifierState(o);
  g.action('sleep');
  assert.equal(s.day,2);
  assert.deepEqual(state(),{count:0,salt:0,full:false,remaining:3*minute});
  t.mock.timers.tick((24*60+1)*minute);
  assert.deepEqual(state(),{count:64,salt:32,full:true,remaining:0});
  // No empty slots. The existing stack can still take two jugs.
  s.pack=Inventory.insert(Inventory.empty('none'),{waterJug:18,pass:5}).pack;
  s.bag=Inventory.totals(s.pack);
  g.interact();
  assert.equal(s.bag.waterJug,20);
  assert.deepEqual(state(),{count:62,salt:32,full:false,remaining:3*minute});
  t.mock.timers.tick(2*minute);
  g.interact();
  assert.equal(Inventory.totals(s.pack).waterJug,20);
  assert.equal(state().count,62);
  t.mock.timers.tick(minute);
  assert.equal(state().count,63);
  assert.equal(state().salt,32);
  // Complete an entire salt cycle at capacity. Discard it, even after a draw.
  t.mock.timers.tick(3*minute);
  assert.deepEqual(state(),{count:64,salt:32,full:true,remaining:0});
  World.drainPurifier(o,0,Date.now(),1);
  assert.deepEqual(state(),{count:64,salt:31,full:true,remaining:0});
  t.mock.timers.tick(24*60*minute);
  assert.deepEqual(state(),{count:64,salt:31,full:true,remaining:0});
  World.drainPurifier(o,2,Date.now());
  t.mock.timers.tick(6*minute-1);
  assert.deepEqual(state(),{count:63,salt:31,full:false,remaining:1});
  t.mock.timers.tick(1);
  assert.deepEqual(state(),{count:64,salt:32,full:true,remaining:0})
});

test('one free slot takes water first, then the remaining salt can be collected separately',t=>{
  const g=start(t),s=g.own,o=build(g);
  s.pack=Inventory.insert(Inventory.empty('none'),{pass:5}).pack;
  s.bag=Inventory.totals(s.pack);
  t.mock.timers.tick(7*minute);
  g.interact(o);
  assert.equal(s.bag.waterJug,2);
  assert(!s.bag.salt);
  assert.deepEqual(World.purifierState(o),{count:0,salt:1,full:false,remaining:2*minute});
  g.interact(o);
  assert.equal(World.purifierState(o).salt,1);
  const loaded=Game.create(),tank=loaded.w.obstacle(-2,1);
  assert.equal(World.purifierState(tank).salt,1);
  assert(wh.move(loaded,{id:loaded.pack().items.find(i=>i.k==='waterJug').id}));
  loaded.interact(tank);
  assert.equal(loaded.own.bag.salt,1);
  assert.equal(World.purifierState(tank).salt,0);
  assert.equal(World.purifierState(tank).remaining,2*minute)
});

test('if only salt fits, water and its cycle are untouched and no salt accrues while water is full',t=>{
  const g=start(t),s=g.own,o=build(g);
  s.pack=Inventory.insert(Inventory.empty('none'),{salt:18,pass:5}).pack;
  s.bag=Inventory.totals(s.pack);
  t.mock.timers.tick(13*minute);
  g.interact(o);
  assert.equal(s.bag.salt,20);
  assert(!s.bag.waterJug);
  assert.deepEqual(World.purifierState(o),{count:4,salt:0,full:false,remaining:2*minute});
  t.mock.timers.tick(2*minute);
  assert.deepEqual(World.purifierState(o),{count:5,salt:0,full:false,remaining:3*minute});
  t.mock.timers.tick(3*minute);
  assert.deepEqual(World.purifierState(o),{count:6,salt:1,full:false,remaining:3*minute});
  t.mock.timers.tick(24*60*minute);
  assert.deepEqual(World.purifierState(o),{count:64,salt:30,full:true,remaining:0});
  const loaded=Game.create();
  assert.equal(World.purifierState(loaded.w.obstacle(-2,1)).salt,30)
});

test('older salt stock survives a mill draw and subsequent jugs use the new rate',t=>{
  const g=start(t),s=g.own;
  s.level=2;
  s.learned.push(kind,'mill');
  s.objects.push({kind,x:-2,z:1,y:0,built:true,waterSince:Date.now()-7*minute},
    {kind:'mill',x:0,z:3,y:0,built:true});
  assert(g.award({soybean:2}));
  g.changed(true);
  const loaded=Game.create(),o=loaded.w.obstacle(-2,1);
  assert.deepEqual(World.purifierState(o),{count:2,salt:2,full:false,remaining:2*minute});
  assert(loaded.planCraft('soyMilk',2));
  assert.deepEqual(World.purifierState(o),{count:0,salt:2,full:false,remaining:2*minute});
  t.mock.timers.tick(2*minute);
  const saved=Game.create().own;
  assert.equal(World.purifierSupply(saved).count,1);
  assert.equal(World.purifierSupply(saved).salt,2);
  t.mock.timers.tick(3*minute);
  assert.equal(World.purifierSupply(saved).salt,3)
});

test('a legacy odd jug is credited once and time offline yields salt at half speed',t=>{
  const g=start(t),o=build(g);
  delete o.saltPhase;
  t.mock.timers.tick(9*minute);
  o.saltOffset=-1;
  g.save();
  t.mock.timers.tick(6*minute-1);
  const restored=Game.create().own;
  assert.equal(World.purifierSupply(restored).salt,2);
  t.mock.timers.tick(1);
  assert.equal(World.purifierSupply(restored).salt,3);
  assert.equal(World.purifierSupply(restored).count,5)
});

test('old salt overflow becomes collectible stacks once, even if all water was already used',t=>{
  const g=start(t),o=build(g);
  delete o.saltPhase;
  o.saltOffset=64;
  g.save();
  const loaded=Game.create();
  assert.equal(World.purifierSupply(loaded.own).salt,32);
  assert.equal(World.purifierSupply(loaded.own).count,0);
  assert.deepEqual(loaded.groundDrops().map(d=>d.loot.salt),[20,12]);
  assert(loaded.save());
  const again=Game.create();
  assert.deepEqual(again.groundDrops(),loaded.groundDrops());
  assert(again.find().nearby);
  assert(again.useNearby());
  require('./loot-actions.cjs')(again,Inventory);
  assert.equal(again.own.bag.salt,32);
  assert.equal(again.groundDrops().length,0);
  assert.equal(World.purifierSupply(again.own).salt,32)
});

test('save validation accepts an empty or full salt store but rejects invalid offsets and phases',t=>{
  const g=start(t),o=build(g);
  t.mock.timers.tick(192*minute);
  World.drainPurifier(o,0,Date.now(),32);
  const restore=()=>Game.decode(structuredClone(g.own)).objects.find(o=>o.kind===kind);
  assert.equal(World.purifierState(restore()).salt,0);
  o.saltOffset=0;
  World.drainPurifier(o,64,Date.now());
  assert.equal(World.purifierState(restore()).salt,32);
  for(const offset of [-33,33,.5,'1',null]){
    o.saltOffset=offset;
    assert.throws(restore)
  }
  o.saltOffset=0;
  for(const phase of [-1,2,.5,'1',null]){
    o.saltPhase=phase;
    assert.throws(restore)
  }
  delete o.saltPhase;
  for(const offset of [-65,65]){
    o.saltOffset=offset;
    assert.throws(restore)
  }
});

test('a combined draw checks the full supply before spending either resource across tanks',t=>{
  const g=start(t),s=g.own,first=build(g);
  assert(g.award(World.recipes[kind]));
  assert(g.work({x:0,z:3,y:0}));
  const second=g.w.obstacle(0,3);
  t.mock.timers.tick(13*minute);
  World.drainPurifier(first,4,Date.now());
  World.drainPurifier(second,0,Date.now(),2);
  const state=()=>[World.purifierState(first),World.purifierState(second)];
  const before=state();
  assert.deepEqual(before,[{count:0,salt:2,full:false,remaining:2*minute},
    {count:4,salt:0,full:false,remaining:2*minute}]);
  assert(!World.planPurifierDraw(s,{waterJug:4,salt:3}));
  assert(!World.planPurifierDraw(s,{waterJug:5,salt:2}));
  const draw=World.planPurifierDraw(s,{waterJug:1,salt:2});
  assert.deepEqual(state(),before);
  draw();
  assert.deepEqual(state(),[{count:0,salt:0,full:false,remaining:2*minute},
    {count:3,salt:0,full:false,remaining:2*minute}])
});

test('purifiers built at different times have independent tanks and clocks',t=>{
  const g=start(t),first=build(g);
  t.mock.timers.tick(4*minute);
  assert(g.award(World.recipes[kind]));
  assert(g.work({x:0,z:3,y:0}));
  const second=g.w.obstacle(0,3);
  t.mock.timers.tick(3*minute);
  g.interact(first);
  assert.equal(g.own.bag.waterJug,2);
  assert.equal(g.own.bag.salt,1);
  assert.deepEqual(World.purifierState(first),{count:0,salt:0,full:false,remaining:2*minute});
  assert.deepEqual(World.purifierState(second),{count:1,salt:0,full:false,remaining:3*minute})
});

test('moving and rotating a purifier preserves the current cycle and production continues offline',t=>{
  const g=start(t);
  const o=build(g);
  t.mock.timers.tick(8*minute);
  World.drainPurifier(o,0,Date.now(),1);
  g.select('carry');
  assert.equal(Carry.take(g,{o}),'');
  g.rotatePlacement();
  assert.equal(Carry.place(g,0,3),'');
  t.mock.timers.tick(9*minute);
  const restored=Game.create(),tank=restored.w.obstacle(0,3);
  assert.equal(tank.turn,1);
  assert(!restored.w.obstacle(-2,1));
  assert.deepEqual(World.purifierState(tank),{count:5,salt:1,full:false,remaining:minute})
});

test('every liquid potion costs one jug per bottle and uses stored water, salve stays dry',t=>{
  const g=start(t),s=g.own;
  s.objects.push({kind:'alchemy',x:-2,z:1,y:0,built:true});
  s.learned.push('alchemy','elixir','poisonPotion','vigor','stoneSkin','book','magicBook');
  assert(!World.plans.med.waterJug);
  for(const k of World.potions){
    assert.equal(World.recipeStation(k),'alchemy');
    const {waterJug,...solids}=World.batchCost(k,2);
    assert.equal(waterJug,2);
    wh.seed(s,solids);
    assert(!g.planCraft(k,2));
    wh.seed(s,{waterJug:1});assert(!g.planCraft(k,2));assert.equal(wh.count(s,'waterJug'),1);
    assert(g.award({waterJug:1}));assert(g.planCraft(k,2));
    assert.equal(World.available(s,'waterJug'),0);
    t.mock.timers.tick(2*World.craftTime(s,k));
    assert(g.resolveOrder(s.orders[0]));assert.equal(s.bag[k],2)
  }
});

test('cancelling a saved potion batch refunds only water that was actually spent',t=>{
  const g=start(t),s=g.own;
  s.objects.push({kind:'alchemy',x:-2,z:1,y:0,built:true});
  s.learned.push('alchemy','elixir');
  wh.seed(s,World.batchCost('elixir',4));
  assert(g.planCraft('elixir',2));assert(g.planCraft('elixir',2));
  // The first order simulates a save from before potions required water.
  delete s.orders[0].legacyCost;g.changed();
  const loaded=Game.create(),orders=loaded.own.orders;
  assert(loaded.resolveOrder(orders[0],true));
  assert.equal(World.available(loaded.own,'waterJug'),0);
  assert(loaded.resolveOrder(orders[0],true));
  assert.equal(World.available(loaded.own,'waterJug'),2);
  assert.equal(World.available(loaded.own,'turnip'),8)
});

test('a saved mill order from before the recipe change refunds beans without creating water',t=>{
  const g=start(t),s=g.own;
  s.level=2;s.learned.push('mill');
  s.objects.push({kind:'mill',x:-2,z:1,y:0,built:true});
  // Orders from the old mill already used withParts but had no cost version.
  s.orders.push({k:'soyMilk',n:2,withParts:true,base:2000,end:Date.now()+4000});
  g.changed();
  const loaded=Game.create();
  assert(loaded.resolveOrder(loaded.own.orders[0],true));
  assert.equal(World.available(loaded.own,'soybean'),2);
  assert.equal(World.available(loaded.own,'waterJug'),0)
});

test('demolition saves recoverable water, salt and building materials exactly once even during pickup',t=>{
  const g=start(t),s=g.own,o=build(g);
  t.mock.timers.tick(67*minute);
  World.drainPurifier(o,0,Date.now(),5);
  const before={...s.bag};
  g.select('pick');
  assert(g.work({...o,o}));
  assert(!g.has(kind));
  const reloaded=Game.create();
  assert(!reloaded.has(kind));
  g.finishHomeLoot();
  for(const [k,n] of Object.entries({...World.recipes[kind],waterJug:22,salt:6})){
    assert.equal(s.bag[k],(before[k]||0)+n);
    assert.equal(reloaded.own.bag[k],s.bag[k])
  }
});

function waterSources(s){
  const counts=[s.bag.waterJug||0,World.stored(s,'waterJug')];
  for(const o of s.objects)if(o.kind===kind)counts.push(World.purifierState(o).count);
  const total=counts.reduce((n,v)=>n+v,0);
  assert.equal(World.available(s,'waterJug'),total);
  assert.equal(World.available(s,'waterJug',World.materials(s)),total);
  assert.equal(Kitchen.stock(s).waterJug||0,total);
  return counts
}
function mix(g){
  const board=g.own.objects.find(o=>o.kind==='cuttingBoard');
  const act=(action,data)=>g.kitchen.command(board,action,data);
  assert.equal(act('start',{inputs:['flour','waterJug']}),'');
  assert.equal(act('gesture',{path:[[50,55]],seconds:Kitchen.pourSeconds}),'');
  assert.equal(act('finish'),'');
  return act
}

test('the kitchen can use water produced offline, after carried and stored jugs',t=>{
  const initial=start(t);
  build(initial);
  initial.own.objects.push({kind:'cuttingBoard',x:0,z:3,y:0,built:true});
  assert(initial.award({flour:4,waterJug:1}));
  wh.seed(initial.own,{waterJug:1});
  initial.changed(true);
  t.mock.timers.tick(7*minute);
  const g=Game.create(),s=g.own;
  assert.deepEqual(waterSources(s),[1,1,2]);
  for(const after of [[0,1,2],[0,0,2],[0,0,1],[0,0,0]]){
    assert.equal(mix(g)('take'),'');
    assert.deepEqual(waterSources(s),after);
    assert.equal(World.purifierSupply(s).salt,1)
  }
  assert.equal(s.bag.wetFlour,4);
  const restored=Game.create().own;
  assert.deepEqual(waterSources(restored),[0,0,0]);
  assert.equal(Kitchen.stock(restored).salt,1);
  assert.equal(World.available(restored,'salt'),1);
  assert.equal(World.available(restored,'salt',World.materials(restored)),1);
  assert.equal(World.purifierState(restored.objects.find(o=>o.kind===kind)).remaining,2*minute)
});

test('a full backpack or cancelled kitchen operation leaves the water and flour intact',t=>{
  const g=start(t),s=g.own;
  build(g);
  s.objects.push({kind:'cuttingBoard',x:0,z:3,y:0,built:true});
  s.pack=Inventory.insert(Inventory.empty('none'),{pass:6}).pack;
  s.bag=Inventory.totals(s.pack);
  wh.seed(s,{flour:1});
  g.changed(true);
  t.mock.timers.tick(3*minute);
  const act=mix(g);
  assert.deepEqual(waterSources(s),[0,0,1]);
  assert.match(act('take'),/背包/);
  assert.deepEqual(waterSources(s),[0,0,1]);
  assert.equal(act('cancel'),'');
  assert.deepEqual(waterSources(s),[0,0,1]);
  assert.equal(World.stored(s,'flour'),1)
});

test('alchemy pays on order across both tanks and refunds the paid water just once',t=>{
  const g=start(t),s=g.own;
  build(g);
  t.mock.timers.tick(3*minute);
  assert(g.award({...World.recipes[kind],waterJug:2}));
  assert(g.work({x:0,z:3,y:0}));
  s.objects.push({kind:'alchemy',x:3,z:3,y:0,built:true});
  s.learned.push('alchemy','elixir');
  wh.seed(s,{turnip:16,herb:8,waterJug:2});
  g.changed(true);
  t.mock.timers.tick(3*minute);
  assert(!g.planCraft('elixir',8));
  assert.deepEqual(waterSources(s),[2,2,2,1]);
  assert(g.planCraft('elixir',1));
  assert.deepEqual(waterSources(s),[1,2,2,1]);
  assert(g.planCraft('elixir',2));
  assert.deepEqual(waterSources(s),[0,1,2,1]);
  assert(g.planCraft('elixir',4));
  assert.deepEqual(waterSources(s),[0,0,0,0]);
  assert.equal(World.purifierSupply(s).salt,1);
  const restored=Game.create(),order=restored.own.orders.at(-1);
  assert(restored.resolveOrder(order,true));
  assert(!restored.resolveOrder(order,true));
  assert.equal(World.available(restored.own,'waterJug'),4);
  assert.equal(World.purifierSupply(restored.own).salt,1)
});
