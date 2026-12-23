
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const {island}=require('./game-fixture.cjs').install({persist:true});
const map={...require('../maps/01-snowpost.json'),enemies:[]};
function use(g,k,fields={}){
  const item=g.pack().items.find(i=>i.k===k);
  return g.bagOp({action:'field',k,id:item?.id,...fields})
}
test('recipe upgrades scale independently, are paid once and never change queued rolls',t=>{
  const g=island(),s=g.s;
  s.objects.push({kind:'smithy',x:-2,z:1,y:0,built:true});
  s.learned.push('smithy','furnace','sword');
  s.coins=19.99;
  g.action('upgradeRecipe','sword');assert.equal(s.coins,19.99);
  s.coins=10000;g.action('upgradeRecipe','bow');assert.equal(s.coins,10000);
  assert(g.award({wood:12,iron:12}));
  t.mock.method(Math,'random',()=>.9999);
  assert(g.planCraft('sword',1));
  assert.deepEqual(s.orders[0].qualities,[3]);
  let previous=0;
  for(let level=0;level<=20;level++){
    const samples=Array(5).fill(0);
    for(let n=0;n<10000;n++)samples[Inventory.rollQuality(()=>(n+.5)/10000,level)]++;
    assert.equal(samples[4],150*level);
    assert.deepEqual(samples,Inventory.qualityChances(level).map(n=>Math.round(n*100)));
    assert.equal(World.forgeLevel(s,'sword'),level);
    if(level===20)break;
    const price=World.upgradeCost(s,'sword'),coins=s.coins;
    assert(price>previous);previous=price;
    g.action('upgradeRecipe','sword');assert.equal(s.coins,coins-price)
  }
  const before=s.coins;
  g.action('upgradeRecipe','sword');assert.equal(s.coins,before);
  assert.equal(World.upgradeCost(s,'sword'),null);
  assert(g.planCraft('sword',1));
  assert.deepEqual(s.orders.map(o=>o.qualities),[[3],[4]]);
  assert.equal(World.forgeLevel(Game.create().s,'sword'),20);
  assert(!Inventory.validQuality('sword',Inventory.red));
  assert.equal(Inventory.rollQuality(()=>.9999),4);
  assert.throws(()=>Game.decode({...structuredClone(s),forgeLevels:{sword:21}}))
});
test('all three merchants keep rare daily plans and tenfold inventory through reload',()=>{
  const g=island(),s=g.s;
  const shops=['market','armsMarket','supplyMarket'].map((kind,i)=>({x:-2+3*i,z:1,y:0,kind,built:true}));
  s.objects.push(...shops);s.marketSeed=532;s.coins=50000;
  s.friends.push(...[1,2,3].map(skin=>({skin,job:'trade'})));s.queue=[];
  World.markets(s);
  const [regular,arms,merchant]=shops;
  assert(World.shelf(s,regular).every(o=>o.limit>=10&&o.limit%10===0));
  for(let i=0;i<11;i++)g.action('buy','stimulant',null,merchant);
  assert.equal(s.bag.stimulant,10);assert.equal(s.coins,49700);
  const restored=Game.create().s;
  assert.equal(World.marketOffers(restored,World.markets(restored)[2]).find(o=>o.k==='stimulant').left,0);
  const plans=[0,0,0],grades=new Set();
  for(s.day=2;s.day<=501;s.day++){
    shops.forEach((shop,i)=>{
      const lots=World.marketOffers(s,shop);
      const plan=lots.find(o=>World.diagrams.includes(o.k));
      if(plan){
        plans[i]++;assert.equal(plan.left,10);
        assert.equal(World.marketOffers(s,shop)[0].k,plan.k);
        if(i===2&&plans[i]===1){
          g.action('buy',plan.k,null,shop);
          assert.equal(s.bag[plan.k],1);assert(!World.diagramKnown(s,plan.k));
          assert.equal(World.marketOffers(s,shop)[0].left,9)
        }
      }
      if(shop===merchant)assert.equal(lots.filter(o=>World.fieldGoods[o.k]).length,9);
      if(shop===arms)for(const lot of lots)if(lot.quality!=null){
        grades.add(lot.quality);assert(lot.quality<=4);
        if(lot.quality===4)assert.equal(lot.base,Math.ceil(World.sell[lot.k]*lot.n*1.75)*20)
      }
    })
  }
  assert.equal(grades.size,5);
  assert(plans.every(n=>n>8&&n<45))
});
test('medicines, field repair, air drop and temporary extraction use the real raid',()=>{
  const g=island();
  assert(g.award({traumaKit:1,repairKit:1,stimulant:2,adrenaline:1,flare:1,beacon:1}));
  g.action('equip','sword');
  g.pack().items.find(i=>i.k==='sword').durability=10;
  g.start(map);
  assert(!use(g,'traumaKit'));g.p.hp=9;assert(use(g,'traumaKit'));assert.equal(g.p.hp,100);
  assert(use(g,'repairKit'));assert.equal(Inventory.equipped(g.pack(),'sword').durability,50);
  assert(use(g,'stimulant'));assert(!use(g,'stimulant'));assert.equal(g.s.bag.stimulant,1);
  g.p.energy=0;g.p.slow=10;assert(use(g,'adrenaline'));assert.equal(g.p.slow,0);
  assert(use(g,'flare'));g.tick(.1,{});assert(g.p.energy>2.6);
  for(let i=0;i<81;i++)g.tick(.1,{});
  assert(g.run.drops.some(d=>d.airdrop&&d.loot.core));
  g.p.x+=3;
  assert(use(g,'beacon'));assert.equal(g.find(),g.run.beacon);
  g.useNearby();assert(g.run.exiting);
  for(let i=0;i<26;i++)g.tick(.1,{});
  assert(!g.run);assert(g.s.log[0].success);
  assert.equal(Inventory.equipped(g.pack(),'sword').durability,50)
});
test('planting each woody species creates a harvestable object once clear',()=>{
  for(const [seed,kind] of Object.entries(World.saplings)){
    const g=island(),s=g.s,target=s.objects.find(o=>o.kind===kind);
    Object.assign(g.p,{x:target.x,z:target.z});g.interact(target);
    assert.equal(s.bag[seed],1);
    const plot=s.plots['4,1'];Object.assign(g.p,{x:4,z:1});
    g.select(seed);g.work(plot);g.select('water');g.work(plot);
    assert.equal(plot.plant,kind);
    g.tick(World.cropTime,{});assert(s.plots['4,1']);
    g.p.x=3;g.tick(.05,{});assert(!s.plots['4,1']);
    const grown=g.w.obstacle(4,1);
    assert(grown.resource&&grown.kind===kind);
    assert(Game.create().w.obstacle(4,1).resource);
    g.interact(grown);assert.equal(s.bag[seed],1);
    assert(!g.w.obstacle(4,1))
  }
});

test('special ammunition is spent first and affects actual hits',()=>{
  for(const weapon of ['gun','bow']){
    const g=island();
    assert(g.award({[weapon]:1,armorRound:2,blastArrow:2,ironArrow:1}));
    g.action('equip',weapon);g.start(map);
    const {x,z}=g.p;
    const target=Combat.spawn(g.run.c,x+1.5,z,'guard');
    const other=Combat.spawn(g.run.c,x+1.5,z+1,'guard');
    const hp=target.hp;
    g.tick(.01,{attack:true,aim:target});
    for(let i=0;i<10;i++)g.tick(.016,{});
    assert.equal(g.s.bag.ammo,12);assert.equal(g.s.bag.ironArrow,1);
    assert.equal(g.s.bag[weapon==='gun'?'armorRound':'blastArrow'],1);
    assert.equal(hp-target.hp,weapon==='gun'?40:37);
    assert.equal(hp-other.hp,weapon==='gun'?0:26)
  }
});


test('old orders refund their original materials and old stalls retain purchases',t=>{
  t.mock.timers.enable({apis:['Date'],now:100000});
  const g=island(),s=g.s;
  s.objects.push({kind:'smithy',x:-2,z:1,y:0,built:true});
  s.learned.push('smithy','furnace','sword');
  s.orders.push({k:'sword',n:1,end:101000,base:1350,qualities:[2]});
  s.trade.armSales={1:['sword']};
  delete s.forgeLevels;
  localStorage.setItem(Game.SAVE,JSON.stringify(s));
  const h=Game.create(),restored=h.s;
  assert.equal(restored.objects.find(o=>o.kind==='smithy').legacyCost,true);
  assert.deepEqual(restored.trade.armSales,{1:{sword:1}});
  assert(h.resolveOrder(restored.orders[0],true));
  assert.equal(restored.bag.iron,s.bag.iron+2);assert.equal(restored.bag.wood,s.bag.wood+2);
  assert.deepEqual(World.plans.sword,{wood:6,iron:6});
  assert.deepEqual(World.plans.ammo,{powder:1,iron:1});
  for(const [k,cost] of Object.entries(World.originalRecipes))
    for(const [id,n] of Object.entries(cost))assert.equal(World.recipes[k][id],3*n)
});



test('same-day sales ignore weapon grade and rotating seeds can be purchased',()=>{
  const g=island(),s=g.s,shop={x:-2,z:1,y:0,kind:'market',built:true};
  s.objects.push(shop);s.friends.push({skin:s.queue.shift(),job:'trade'});
  s.marketSeed=532;World.markets(s);
  assert(g.award({gun:1},{},false,4));assert(g.award({gun:1}));
  const unit=World.quote(s,'gun').unit;
  g.action('sell','gun',4,shop);
  assert.equal(s.coins,unit);assert.equal(g.saleItems('gun',0).length,1);
  g.action('sell','gun',0,shop);
  assert.equal(s.coins,2*unit);assert.equal(s.bag.gun,0);
  s.coins=1000;
  for(s.day=1;s.day<=14;s.day++)for(const lot of World.marketOffers(s,shop)){
    if(!World.saplings[lot.k]||s.bag[lot.k])continue;
    g.action('buy',lot.k,null,shop);
    assert.equal(World.marketOffers(s,shop).find(o=>o.k===lot.k).left,lot.limit-1)
  }
  for(const seed of Object.keys(World.saplings))assert.equal(s.bag[seed],3)
});


test('queued crossbows pay for recovered parts and only refund the parts actually paid',t=>{
  t.mock.timers.enable({apis:['Date'],now:100000});
  const g=island(),s=g.s;
  s.objects.push({kind:'smithy',x:-2,z:1,y:0,built:true});
  s.learned.push('smithy','stoneArrow','crossbow');
  const oldCost=World.batchCost('crossbow',1,false,false);
  assert(g.award(oldCost));assert(!g.planCraft('crossbow',1));
  assert(g.award(World.monsterDrop('repair',()=>.5)));
  assert(g.planCraft('crossbow',1));assert(!s.bag.bearing);
  localStorage.setItem(Game.SAVE,JSON.stringify(s));
  const h=Game.create();
  assert(h.resolveOrder(h.s.orders[0],true));assert.equal(h.s.bag.bearing,1);
  assert(h.planCraft('crossbow',1));delete h.s.orders[0].withParts;
  assert(h.resolveOrder(h.s.orders[0],true));assert(!h.s.bag.bearing)
});
