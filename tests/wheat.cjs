'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {island}=require('./game-fixture.cjs').install({persist:true});
const wh=require('./warehouse-fixture.cjs');

test('wheat can be bought as seed, watered, saved, harvested and sold',()=>{
  const g=island(),s=g.own;
  s.objects.push({kind:'market',x:-2,z:1,y:0,built:true});
  s.friends.push({id:s.queue.pop(),job:'trade'});
  s.coins=100;
  s.marketSeed=0; // Follow a reproducible series of shipments.
  while(s.day<60&&!World.inStock(s,'wheatSeed'))s.day++;
  g.action('buy','wheatSeed');
  assert.equal(s.bag.wheatSeed,4);
  for(const tool of ['hoe','wheatSeed','water']){
    g.select(tool);g.work({x:1,z:2,y:0})
  }
  assert.equal(s.bag.wheatSeed,3);
  const next=Game.create(),plot=next.own.plots['1,2'];
  assert.equal(plot.plant,'wheat');
  assert(plot.water);
  next.tick(World.cropTime,{});
  assert.equal(next.interaction(plot).icon,'wheat');
  next.select('hoe');next.work(plot);
  assert.equal(plot.plant,null);
  assert.equal(next.own.bag.wheat,2);
  assert.equal(next.own.bag.wheatSeed,4);
  const coins=next.own.coins;
  next.action('sellAll','wheat');
  assert(next.own.coins>coins);
  assert(!next.own.bag.wheat)
});

test('milling requires a mill, refunds cancelled wheat and saves both orders and flour',t=>{
  t.mock.timers.enable({apis:['Date'],now:100000});
  const g=island(),s=g.own;
  assert.equal(World.recipeStation('flour'),'mill');
  assert(World.recipeLock(s,'flour'));
  s.level=2;
  g.action('learn','mill');
  assert.equal(World.recipeLock(s,'flour'),'');
  assert(g.award({wheat:2,stone:3}));
  assert(!g.planCraft('flour',1));
  g.select('hammer');g.chooseBuild('生产','mill');
  assert(g.work({x:-2,z:1,y:0}));
  assert(!g.planCraft('flour',3));
  assert(g.planCraft('flour',2));
  assert.equal(World.available(s,'wheat'),0);
  assert(g.resolveOrder(s.orders[0],true));
  assert.equal(World.available(s,'wheat'),2);
  assert(g.planCraft('flour',2));
  t.mock.timers.tick(3999);
  const restored=Game.create(),order=restored.own.orders[0];
  assert.equal(order.k,'flour');
  assert(!restored.resolveOrder(order));
  t.mock.timers.tick(1);
  assert(restored.resolveOrder(order));
  assert.equal(Game.create().own.bag.flour,2);
  assert(!restored.planCraft('bread',1));
  assert(!World.plans.bread)
});

test('farmers replant the harvested wheat seed and store the grain',()=>{
  const g=island(),s=g.own;
  wh.seed(s,{wheatSeed:1});
  s.friends.push({id:s.queue.pop(),job:'farm'});
  g.tick(.1,{});
  const plot=Object.values(s.plots).find(p=>p.plant==='wheat');
  assert(plot?.water);
  g.tick(World.cropTime,{});
  assert.equal(wh.count(s,'wheat'),2);
  assert.equal(wh.count(s,'wheatSeed'),0);
  assert.equal(plot.plant,'wheat');
  assert(plot.water&&plot.age===0)
});

test('wheat has distinct seed and sheaf icons and three visible growth stages',()=>{
  const {captureCanvas}=require('./canvas-fixture.cjs');
  global.document={createElement(tag){
    const canvas=captureCanvas(tag);
    canvas.toDataURL=()=>canvas.rgba.toString('base64');
    return canvas
  }};
  global.ImageData=class{constructor(w,h){this.data=new Uint8ClampedArray(w*h*4)}};
  require('../src/icons.js');
  require('../src/nature.js');
  const icons=['stone','seed','wheatSeed','wheat','flour','mill'].map(k=>Icons.url(k));
  assert.equal(new Set(icons).size,icons.length);
  for(let v=0;v<8;v++){
    const [sprout,green,ripe]=[0,1,2].map(i=>Nature.sprite('wheat'+i,v).canvas.height);
    assert(sprout>0&&sprout<green&&green<ripe)
  }
});
