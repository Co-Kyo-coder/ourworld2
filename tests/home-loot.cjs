'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
require('../src/carry.js');
const takeAll=require('./loot-actions.cjs');
const pineYield={wood:5,seed:1,pineSeed:1};
const blockYield={block:1,stone:1};

function frames(g,count,controls={}){
  for(let i=0;i<count;i++)g.tick(1/60,{...controls})
}
function inventory(g,base,...batches){
  const expected={...base};
  for(const items of batches)World.add(expected,items);
  assert.deepEqual(g.own.bag,expected);
  assert.deepEqual(Inventory.totals(g.pack()),expected)
}
function nearPine(g){
  const o=g.own.objects.find(o=>o.kind==='pine'&&o.x===0);
  Object.assign(g.p,{x:o.x,z:o.z+1,y:o.y});
  g.select('pick');
  return {...o,o}
}
function fillPack(g){
  const before=g.own.bag.iron;
  // Fill by weight using the normal inventory transaction.
  for(let n=Inventory.spec.iron.max;n>0;n--)while(g.award({iron:n})){}
  return g.own.bag.iron-before
}

test('chopping scatters all products at impact, then credits the moving player exactly once',t=>{
  const g=island(),tree=nearPine(g),before={...g.own.bag};
  g.beginWork(tree);
  assert.equal(g.task.mode,'chop');
  frames(g,25,{holdWork:true});
  frames(g,1);
  assert(!g.task&&g.own.objects.includes(tree.o)&&!g.homeLoot.length);
  const sounds=[];
  t.mock.method(Sound,'play',id=>sounds.push(id));
  g.beginWork(tree);
  frames(g,86,{holdWork:true});
  assert(g.own.objects.includes(tree.o)&&!g.homeLoot.length);
  frames(g,1,{holdWork:true});
  assert(!g.own.objects.includes(tree.o));
  assert.deepEqual(sounds.filter(id=>id==='chop'||id==='dig'),Array(4).fill('chop'));
  assert.equal(g.homeLoot.length,1);
  const {x,z,y,items}=g.homeLoot[0];
  assert.deepEqual([x,z,y],[tree.x,tree.z,tree.y]);
  assert.deepEqual(items,pineYield);
  assert(!g.groundDrops().length&&!g.nearbyTargets().some(o=>o.kind==='dropped'));
  frames(g,60,{x:1});
  assert.notEqual(g.p.x,x);
  inventory(g,before);
  frames(g,6);
  assert(!g.homeLoot.length);
  inventory(g,before,pineYield);
  frames(g,90);
  inventory(g,before,pineYield)
});

test('an apple tree yields fruit alongside its resources and a seed for replanting',()=>{
  const g=island(),before={...g.own.bag},o=g.own.objects.find(o=>o.kind==='apple');
  Object.assign(g.p,{x:o.x,z:o.z+1,y:o.y});
  g.select('pick');
  assert(g.work({...o,o}));
  const yieldItems={wood:4,turnip:1,appleFruit:2,appleSeed:1};
  assert.deepEqual(g.homeLoot[0].items,yieldItems);
  assert(!g.own.objects.includes(o));
  frames(g,66);
  inventory(g,before,yieldItems);
  inventory(Game.create(),before,yieldItems)
});

test('a demolished smithy returns the actual build cost only after the flight',()=>{
  const g=island();
  g.own.learned.push('smithy');
  assert(g.award({wood:8,stone:12,iron:4}));
  const original={...g.own.bag};
  g.tool='hammer';g.build='smithy';
  assert(g.work({x:-2,z:1,y:0}));
  const before={...g.own.bag},o=g.own.objects.find(o=>o.kind==='smithy');
  g.select('pick');g.beginWork({...o,o});
  assert.equal(g.task.mode,'demolish');
  frames(g,108,{holdWork:true});
  assert(!g.has('smithy'));
  assert.deepEqual(g.homeLoot[0].items,World.recipes.smithy);
  frames(g,60);
  inventory(g,before);
  frames(g,6);
  inventory(g,original);
  assert(!g.homeLoot.length&&!g.groundDrops().length)
});

test('digging scatters on the new floor and staggered breaks arrive independently',()=>{
  const g=island(),before={...g.own.bag};
  g.select('pick');
  assert(g.work({x:1,z:1,y:0}));
  assert.equal(g.w.floor(1,1),-1);
  assert.equal(g.homeLoot[0].y,-1);
  assert.deepEqual(g.homeLoot[0].items,blockYield);
  frames(g,30);
  assert(g.work({x:1,z:2,y:0}));
  assert.equal(g.homeLoot.length,2);
  inventory(g,before);
  frames(g,36);
  inventory(g,before,blockYield);
  assert.equal(g.homeLoot.length,1);
  frames(g,30);
  inventory(g,before,blockYield,blockYield);
  assert(!g.homeLoot.length)
});

test('saving during flight settles the saved copy without advancing the live inventory',()=>{
  const g=island(),tree=nearPine(g),before={...g.own.bag};
  assert(g.work(tree));
  frames(g,20);
  assert(g.save());assert(g.save(true));
  inventory(g,before);
  assert.equal(g.homeLoot.length,1);
  const restored=Game.create();
  assert(!restored.own.objects.some(o=>o.kind===tree.kind&&o.x===tree.x&&o.z===tree.z));
  assert(!restored.homeLoot.length&&!restored.groundDrops().length);
  inventory(restored,before,pineYield);
  frames(restored,90);
  inventory(restored,before,pineYield)
});

test('departing during flight packs the yield before copying supplies into the expedition',()=>{
  const g=island(),before={...g.own.bag};
  g.select('pick');
  assert(g.work({x:1,z:1,y:0}));
  frames(g,12);
  inventory(g,before);
  g.start({...require('../maps/01-snowpost.json'),enemies:[]});
  assert(g.run&&!g.homeLoot.length);
  inventory(g,before,blockYield);
  assert(!g.run.loot.block&&!g.run.loot.stone);
  g.finish(true,'test');
  frames(g,90);
  inventory(g,before,blockYield)
});

test('a full pack blocks destruction before a resource or terrain cell is removed',()=>{
  const g=island(),tree=nearPine(g);
  fillPack(g);
  const before={...g.own.bag};
  assert(!g.work(tree));
  assert(g.own.objects.includes(tree.o));
  Object.assign(g.p,{x:0,z:1,y:0});
  assert(!g.work({x:1,z:1,y:0}));
  assert.equal(g.w.floor(1,1),0);
  assert(!g.homeLoot.length&&!g.groundDrops().length);
  inventory(g,before)
});

test('a second break cannot claim capacity already reserved for a flying batch',()=>{
  const g=island();
  g.select('pick');
  fillPack(g);
  assert(g.award({},{iron:3}));
  const before={...g.own.bag};
  assert(g.work({x:1,z:1,y:0}));
  assert(!g.work({x:1,z:2,y:0}));
  assert.equal(g.w.floor(1,2),0);
  assert.equal(g.homeLoot.length,1);
  frames(g,66);
  inventory(g,before,blockYield);
  assert(!g.groundDrops().length)
});

test('overflow near a freshly dug pit uses distinct, reachable drop points even after reload',()=>{
  const g=island();
  g.select('pick');
  assert(g.work({x:1,z:1,y:0}));
  fillPack(g);
  assert(g.save());
  const restored=Game.create();
  frames(g,66);
  for(const player of [g,restored]){
    const [a,b]=player.groundDrops();
    assert(a&&b&&Math.hypot(a.x-b.x,a.z-b.z)>.6);
    assert(player.find().nearby);
    player.useNearby();
    assert.deepEqual(player.container.goods,blockYield)
  }
});

test('filling the pack after impact leaves the whole batch available for F pickup',()=>{
  const g=island(),tree=nearPine(g),before={...g.own.bag};
  assert(g.work(tree));
  frames(g,10);
  const iron=fillPack(g);
  frames(g,60);
  inventory(g,before,{iron});
  assert(!g.homeLoot.length);
  assert(g.groundDrops().every(d=>d.manual));
  assert(g.award({},{iron}));
  assert(g.find().nearby);
  g.useNearby();
  assert(g.container.nearby);
  assert.deepEqual(g.container.goods,pineYield);
  takeAll(g,Inventory);
  assert(!g.groundDrops().length);
  inventory(g,before,pineYield)
});
