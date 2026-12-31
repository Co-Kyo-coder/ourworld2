'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const {simmer,knifePositions}=require('./kitchen-fixture.cjs');
const wh=require('./warehouse-fixture.cjs');

test('soybean seed rotates through the regular market and yields beans and a replacement seed after reload',()=>{
  const g=island(),s=g.own;
  s.objects.push({kind:'market',x:-2,z:1,y:0,built:true});
  s.friends.push({id:s.queue.pop(),job:'trade'});
  s.coins=100;s.marketSeed=0;
  const stocked=()=>World.inStock(s,'soybeanSeed');
  while(s.day<60&&stocked())s.day++;
  assert(!stocked());
  g.action('buy','soybeanSeed');
  assert(!s.bag.soybeanSeed);
  while(s.day<60&&!stocked())s.day++;
  assert(stocked());
  g.action('buy','soybeanSeed');
  const seeds=s.bag.soybeanSeed;
  assert(seeds>0&&World.seedChoices(s).includes('soybeanSeed'));
  for(const tool of ['hoe','soybeanSeed','water']){
    g.select(tool);g.work({x:1,z:2,y:0})
  }
  const next=Game.create(),plot=next.own.plots['1,2'];
  assert.equal(next.own.bag.soybeanSeed,seeds-1);
  assert.equal(plot.plant,'soybean');assert(plot.water);
  next.tick(World.cropTime,{});
  assert.equal(next.interaction(plot).icon,'soybean');
  next.select('hoe');next.work(plot);
  assert.equal(plot.plant,null);
  assert.equal(next.own.bag.soybean,2);
  assert.equal(next.own.bag.soybeanSeed,seeds)
});

test('a farmer uses the warehouse, replants soybeans and continues after reload',()=>{
  const g=island(),s=g.own;
  wh.seed(s,{soybeanSeed:1});
  s.friends.push({id:s.queue.pop(),job:'farm'});
  g.tick(.1,{});
  const plot=Object.values(s.plots).find(p=>p.plant==='soybean');
  assert(plot?.water);
  g.tick(World.cropTime,{});
  const next=Game.create(),saved=next.own;
  const replanted=saved.plots[plot.x+','+plot.z];
  assert.equal(replanted.plant,'soybean');
  assert(replanted.water&&replanted.age===0);
  assert.equal(wh.count(saved,'soybeanSeed'),0);
  assert.equal(wh.count(saved,'soybean'),2);
  assert(!saved.bag.soybean);
  next.tick(World.cropTime,{});
  assert.equal(wh.count(saved,'soybean'),4)
});

function kitchen(){
  const g=island(),s=g.own;
  s.level=3;s.minute=600;s.objects=[];s.plots={};
  for(const [kind,x,z] of [['mill',-2,-1],['oven',0,-1],['cuttingBoard',-2,1],['stove',2,1],['pot',2,1]]){
    s.learned.push(kind);s.objects.push({kind,x,z,y:0,built:true})
  }
  g.changed(true);
  return g
}
function purifier(g){
  const tank={kind:'waterPurifier',x:3,z:3,y:0,built:true,waterSince:Date.now(),saltPhase:0};
  g.own.learned.push(tank.kind);g.own.objects.push(tank);
  g.changed(true);
  return tank
}
function processFood(g,kind,inputs,output,spices){
  const station=g.own.objects.find(o=>o.kind===kind);
  const act=(action,data)=>assert.equal(g.kitchen.command(station,action,data),'',action+' '+output);
  act('start',{inputs,spices});
  if(kind==='cuttingBoard'){
    for(const x of knifePositions(inputs[0],output))act('gesture',{path:[[x,55]]})
  }else{
    act('fire',{level:2});
    if(kind==='pot')simmer(g,station);
    else for(let i=0;i<46;i++)g.kitchen.tick(station,.1)
  }
  act('finish');
  assert.equal(Kitchen.result(g.own.kitchen),output);
  act('take');
  assert(Inventory.valid(g.pack(),g.own.bag))
}

test('baking changes the mill input and cancelling a saved meal order returns the roasted beans',t=>{
  t.mock.timers.enable({apis:['Date'],now:100000});
  const g=kitchen(),s=g.own;
  assert.equal(World.recipeStation('soyMeal'),'mill');
  assert(g.award({soybean:1}));
  assert(!g.planCraft('soyMeal',1));
  processFood(g,'oven',['soybean'],'roastedSoybeans');
  assert.equal(s.bag.soybean,0);assert.equal(s.bag.roastedSoybeans,1);
  const roasted=game=>game.pack().items.find(i=>i.k==='roastedSoybeans');
  const quality=roasted(g).quality;
  assert(g.award({waterJug:1}));
  assert(!g.planCraft('soyMilk',1));
  assert(!g.planCraft('soyMeal',2));
  assert.equal(s.bag.roastedSoybeans,1);
  assert(g.planCraft('soyMeal',1));
  assert(!roasted(g));
  const next=Game.create();
  assert(next.resolveOrder(next.own.orders[0],true));
  assert.equal(next.own.orders.length,0);
  assert.equal(next.own.bag.roastedSoybeans,1);
  assert.equal(roasted(next).quality,quality);
  assert.equal(next.own.bag.waterJug,1);
  assert(!next.own.bag.soyMeal&&!next.own.bag.cookingOil)
});

test('each batch of meal and oil is claimed together, even across partial collection and reload',t=>{
  t.mock.timers.enable({apis:['Date'],now:100000});
  const g=kitchen(),s=g.own;
  wh.seed(s,{roastedSoybeans:2});
  s.pack=Inventory.insert(Inventory.empty('none'),{pass:5}).pack;
  s.bag=Inventory.totals(s.pack);
  assert(g.planCraft('soyMeal',2));
  assert.equal(wh.count(s,'roastedSoybeans'),0);
  const [order]=s.orders;
  assert(!g.resolveOrder(order));
  t.mock.timers.tick(order.end-Date.now());
  // Only one of the two outputs would fit. Neither may be deposited.
  const before=structuredClone(g.pack());
  assert(!g.resolveOrder(order));
  assert.deepEqual(g.pack(),before);
  assert(!s.bag.soyMeal&&!s.bag.cookingOil);
  assert.equal(order.n,2);
  // Leave room for a stack of meal but exactly one more bottle of oil.
  const max=Inventory.spec.cookingOil.max;
  assert(g.award({cookingOil:max-1},{pass:1}));
  assert(g.resolveOrder(order));
  assert.equal(order.n,1);
  assert.equal(s.bag.soyMeal,1);assert.equal(s.bag.cookingOil,max);
  assert(!g.resolveOrder(order));
  const next=Game.create(),remaining=next.own.orders[0];
  assert.equal(remaining.n,1);
  assert(next.award({},{pass:1}));
  assert(next.resolveOrder(remaining));
  assert(!next.resolveOrder(remaining));
  const saved=Game.create().own;
  assert.equal(saved.orders.length,0);
  assert.equal(saved.bag.soyMeal,2);assert.equal(saved.bag.cookingOil,max+1);
  assert(Inventory.valid(saved.pack,saved.bag))
});

test('soy milk needs one raw soybean and one jug per batch and refunds both inputs only once',t=>{
  t.mock.timers.enable({apis:['Date'],now:1000000});
  const g=kitchen(),s=g.own;
  assert.deepEqual(World.batchCost('soyMilk',3),{soybean:3,waterJug:3});
  assert(g.award({soybean:4}));
  assert(!g.planCraft('soyMilk',1));
  g.action('craft','soyMilk');
  assert.equal(s.bag.soybean,4);
  assert(!s.bag.soyMilk);
  const tank=purifier(g);
  assert(g.award({waterJug:1}));
  wh.seed(s,{waterJug:1});
  g.changed(true);
  t.mock.timers.tick(3*60000);
  const supplies=()=>[s.bag.soybean,s.bag.waterJug,wh.count(s,'waterJug'),World.purifierState(tank).count];
  assert(!g.planCraft('soyMilk',4));
  assert.deepEqual(supplies(),[4,1,1,1]);
  assert.equal(s.orders.length,0);
  assert(g.planCraft('soyMilk',1));
  assert.deepEqual(supplies(),[3,0,1,1]);
  assert(g.planCraft('soyMilk',2));
  assert.deepEqual(supplies(),[1,0,0,0]);
  const next=Game.create(),order=next.own.orders[1];
  assert(next.resolveOrder(order,true));
  assert(!next.resolveOrder(order,true));
  assert.equal(World.available(next.own,'soybean'),3);
  assert.equal(World.available(next.own,'waterJug'),2);
  t.mock.timers.tick(World.craftTime(next.own,'soyMilk'));
  assert(next.resolveOrder(next.own.orders[0]));
  assert.equal(next.own.bag.soyMilk,1)
});

test('using the first purified jug at the mill preserves the half-finished salt cycle across reload',t=>{
  t.mock.timers.enable({apis:['Date'],now:1000000});
  const initial=kitchen();
  assert(initial.award({soybean:1}));
  const {waterSince}=purifier(initial);
  t.mock.timers.tick(World.purifierInterval);
  const g=Game.create(),s=g.own;
  assert(g.planCraft('soyMilk',1));
  t.mock.timers.tick(World.craftTime(s,'soyMilk'));
  assert(g.resolveOrder(s.orders[0]));
  assert(!s.bag.waterJug&&!s.bag.salt);
  assert.equal(World.purifierSupply(s).count,0);
  assert(!Kitchen.stock(s).salt);
  t.mock.timers.tick(waterSince+World.saltInterval-Date.now());
  const next=Game.create();
  assert.equal(World.purifierSupply(next.own).count,1);
  assert.equal(Kitchen.stock(next.own).salt,1);
  processFood(next,'pot',['soyMilk','salt'],'tofu');
  const loaded=Game.create().own;
  assert.equal(loaded.bag.tofu,1);
  assert(!loaded.bag.soyMilk&&!loaded.bag.salt);
  assert.equal(World.purifierSupply(loaded).salt,0);
  assert(!Kitchen.stock(loaded).salt)
});

test('kitchen salt comes from the pack, then the warehouse, then the purifier without draining water',t=>{
  t.mock.timers.enable({apis:['Date'],now:1000000});
  const g=kitchen(),s=g.own,tank=purifier(g);
  assert(g.award({soyMilk:2,cutNoodles:1,salt:1}));
  wh.seed(s,{salt:1});
  t.mock.timers.tick(World.saltInterval);
  const supply=()=>[s.bag.salt||0,wh.count(s,'salt'),World.purifierState(tank).salt];
  assert.equal(Kitchen.stock(s).salt,3);
  processFood(g,'pot',['soyMilk','salt'],'tofu');
  assert.deepEqual(supply(),[0,1,1]);
  processFood(g,'pot',['soyMilk','salt'],'tofu');
  assert.deepEqual(supply(),[0,0,1]);
  processFood(g,'pot',['cutNoodles'],'noodles',['salt']);
  assert.deepEqual(supply(),[0,0,0]);
  assert.equal(World.purifierState(tank).count,2);
  assert.deepEqual(g.pack().items.find(i=>i.dish).dish.spices,['salt'])
});

test('a cancelled or uncollectable tofu batch leaves the purifier salt and stored milk intact',t=>{
  t.mock.timers.enable({apis:['Date'],now:1000000});
  const g=kitchen(),s=g.own,tank=purifier(g),pot=s.objects.find(o=>o.kind==='pot');
  s.pack=Inventory.insert(Inventory.empty('none'),{pass:6}).pack;
  s.bag=Inventory.totals(s.pack);
  wh.seed(s,{soyMilk:1});
  t.mock.timers.tick(World.saltInterval);
  const act=(action,data)=>g.kitchen.command(pot,action,data);
  assert.equal(act('start',{inputs:['soyMilk','salt']}),'');
  assert.equal(act('fire',{level:2}),'');
  simmer(g,pot);
  assert.equal(act('finish'),'');
  assert.match(act('take'),/背包/);
  assert.equal(World.purifierState(tank).salt,1);
  assert.equal(act('cancel'),'');
  assert.equal(wh.count(s,'soyMilk'),1);
  assert.equal(World.purifierState(tank).salt,1);
  assert(!s.bag.salt&&!s.bag.tofu)
});

test('mill fresh beans, buy salt, set tofu in the pot and cut both cubes and mince',t=>{
  t.mock.timers.enable({apis:['Date'],now:100000});
  const g=kitchen(),s=g.own;
  assert.equal(World.recipeStation('soyMilk'),'mill');
  assert(g.award({soybean:2,waterJug:3}));
  assert(!g.planCraft('soyMilk',3));
  assert(g.planCraft('soyMilk',2));
  assert.equal(s.bag.soybean,0);
  assert.equal(s.bag.waterJug,1);
  t.mock.timers.tick(s.orders[0].end-Date.now());
  assert(g.resolveOrder(s.orders[0]));
  assert.equal(s.bag.soyMilk,2);
  const shop={kind:'foodMarket',x:3,z:1,y:0,built:true};
  s.objects.push(shop);s.coins=100;
  s.friends.push({id:s.queue.pop(),job:'trade'});
  const {price}=World.marketOffers(s,shop).find(o=>o.k==='salt');
  const pot=s.objects.find(o=>o.kind==='pot');
  assert(g.kitchen.command(pot,'start',{inputs:['soyMilk','salt']}));
  assert(!s.kitchen);
  for(const output of ['tofuCubes','tofuMince']){
    g.action('buy','salt',null,shop);
    assert.equal(s.bag.salt,1);
    processFood(g,'pot',['soyMilk','salt'],'tofu');
    assert.equal(s.bag.salt,0);assert.equal(s.bag.tofu,1);
    processFood(g,'cuttingBoard',['tofu'],output);
    assert.equal(s.bag.tofu,0)
  }
  const saved=Game.create().own;
  assert.equal(saved.coins,100-2*price);
  assert(!saved.bag.soyMilk&&!saved.bag.salt);
  assert.equal(saved.bag.tofuCubes,1);assert.equal(saved.bag.tofuMince,1)
});

test('tofu uses salt as an ingredient and rejects extra seasonings without invalidating the save',()=>{
  const g=kitchen(),pot=g.own.objects.find(o=>o.kind==='pot');
  assert(g.award({soyMilk:1,salt:2,ginger:1}));
  assert.equal(g.kitchen.command(pot,'start',{inputs:['soyMilk','salt']}),'');
  for(const item of ['salt','ginger'])assert(g.kitchen.command(pot,'season',{item}));
  assert(Kitchen.valid(g.own));
  assert.deepEqual(Game.create().own.kitchen,g.own.kitchen)
});

test('salt also seasons an existing dish and is charged once',()=>{
  const g=kitchen();
  assert(g.award({cutNoodles:1,salt:2}));
  processFood(g,'pot',['cutNoodles'],'noodles',['salt']);
  const saved=Game.create().own;
  assert.equal(saved.bag.salt,1);
  const {dish}=saved.pack.items.find(i=>i.k==='dish');
  assert.equal(dish.recipe,'noodles');
  assert.deepEqual(dish.spices,['salt']);
  const plain=Cooking.bonus({recipe:dish.recipe,quality:dish.quality});
  assert.deepEqual(Cooking.bonus(dish),{...plain,mana:plain.mana+1,regen:plain.regen+2})
});

test('soybeans have three growth stages and distinct icons from seed through processing',()=>{
  const {captureCanvas}=require('./canvas-fixture.cjs');
  global.document={createElement(tag){
    const canvas=captureCanvas(tag);
    canvas.toDataURL=()=>canvas.rgba.toString('base64');
    return canvas
  }};
  global.ImageData=class{constructor(w,h){this.data=new Uint8ClampedArray(w*h*4)}};
  require('../src/nature.js');require('../src/icons.js');
  for(let v=0;v<8;v++){
    const [sprout,flower,pods]=[0,1,2].map(i=>Nature.sprite('soybean'+i,v).canvas);
    assert(sprout.height<flower.height&&flower.height<pods.height);
    assert(sprout.width<flower.width&&flower.width<pods.width)
  }
  const icons=new Set();
  for(const k of ['stone','seed','wheat','flour','milk','soybeanSeed','soybean','roastedSoybeans','soyMeal','soyMilk','salt','tofu','tofuCubes','tofuMince']){
    const icon=Icons.url(k);
    assert(!icons.has(icon),k);icons.add(icon)
  }
});
