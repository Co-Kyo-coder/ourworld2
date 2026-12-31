
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const wh=require('./warehouse-fixture.cjs');
const {island}=require('./game-fixture.cjs').install({persist:true});
const map={...require('../maps/01-snowpost.json'),enemies:[]};
function complete(g){
  assert(g.p.itemUse);
  for(let i=0;i<180&&g.p.itemUse;i++)g.tick(.05,{});
  assert(!g.p.itemUse)
}
function use(g,k,fields={}){
  const item=g.pack().items.find(i=>i.k===k);
  return g.bagOp({action:'field',k,id:item?.id,...fields})
}
test('the alchemy table makes full jars of salve without potion research',t=>{
  t.mock.timers.enable({apis:['Date'],now:100000});
  const g=island(),s=g.s,initial=s.bag.med;
  assert.deepEqual(World.plans.med,{herb:4,cotton:2});
  assert.equal(World.recipeStation('med'),'alchemy');
  assert(World.recipeLock(s,'med'));
  s.learned.push('alchemy');
  assert(g.award({herb:4,cotton:1}));
  wh.seed(s,{cotton:1});
  assert(!g.planCraft('med',1));
  s.objects.push({kind:'alchemy',x:-2,z:1,y:0,built:true});
  assert(!g.planCraft('med',2));
  assert(g.planCraft('med',1));
  assert.equal(World.available(s,'herb'),0);
  assert.equal(World.available(s,'cotton'),0);
  assert(g.resolveOrder(s.orders[0],true));
  assert.equal(World.available(s,'herb'),4);
  assert.equal(World.available(s,'cotton'),2);
  assert(g.planCraft('med',1));
  const restored=Game.create();
  t.mock.timers.tick(World.craftTime(s,'med'));
  assert(restored.resolveOrder(restored.s.orders[0]));
  assert.equal(restored.s.bag.med,initial+1);
  assert(restored.pack().items.filter(i=>i.k==='med').every(i=>i.n===1&&i.durability===World.salve.capacity))
});
test('salve trades by the jar and pays for only the remaining doses',()=>{
  const g=island(),s=g.s,shop={kind:'market',x:-2,z:1,y:0,built:true};
  s.objects.push(shop);s.friends.push({id:s.queue.shift(),job:'trade'});s.coins=100;
  assert.deepEqual(World.shop.med,{n:1,price:30});
  assert.equal(World.sell.med,12);
  assert.equal(World.saleValue(12,{k:'sword',durability:1}),12);
  s.marketSeed=0; // Use the quote for a real shipment on this island.
  while(s.day<60&&!World.inStock(s,'med',shop))s.day++;
  const lot=World.marketOffers(s,shop).find(o=>o.k==='med');
  assert.equal(lot.n,1);
  const jars=()=>s.pack.items.filter(i=>i.k==='med');
  jars()[0].durability=37;jars()[1].durability=1;
  g.action('buy','med',null,shop);
  assert.equal(s.bag.med,4);
  assert.equal(jars().at(-1).durability,100);
  const balance=10000-World.cents(lot.price),bid=World.cents(lot.unit);
  assert.equal(World.cents(s.coins),balance);
  g.action('sell','med',null,shop);
  assert.deepEqual(jars().map(i=>i.durability),[37,100,100]);
  assert.equal(World.cents(s.coins),balance+Math.round(bid/100));
  g.action('sellAll','med',null,shop);
  assert.equal(s.bag.med,0);
  assert.equal(World.cents(s.coins),balance+Math.round(bid/100)+Math.round(bid*.37)+2*bid);
  assert(Inventory.valid(s.pack,s.bag))
});
test('crafting a nurse pin takes full jars only, leaving used ones intact on cancellation',()=>{
  const g=island(),s=g.s;
  s.objects.push({kind:'accessoryBench',x:-2,z:1,y:0,built:true});
  s.level=1;s.learned.push('accessoryBench');
  assert(g.award({nursePinPlan:1,herb:4}));
  assert(g.bagOp({action:'useDiagram',k:'nursePinPlan',id:g.pack().items.find(i=>i.k==='nursePinPlan').id}));
  const jars=()=>s.pack.items.filter(i=>i.k==='med');
  jars()[0].durability=1;jars()[1].durability=50;
  const shelf=wh.seed(s,{med:1});
  shelf.grid.items[0].durability=30;
  assert.equal(World.available(s,'med'),1);
  assert.equal(World.available(s,'med',World.materials(s)),1);
  assert.equal(World.stored(s,'med'),1);
  assert(!g.planCraft('nursePin',1));
  wh.seed(s,{med:1});
  assert(g.planCraft('nursePin',1));
  assert.deepEqual(jars().map(i=>i.durability),[1,50]);
  assert.deepEqual(shelf.grid.items.map(i=>i.durability),[30]);
  assert(g.resolveOrder(s.orders[0],true));
  assert.deepEqual(jars().map(i=>i.durability),[1,50,100,100]);
  assert.equal(shelf.grid.items[0].durability,30);
  assert(Inventory.valid(s.pack,s.bag))
});
test('old knife assembly orders refund only the components paid while new ones also return their new material',t=>{
  t.mock.timers.enable({apis:['Date'],now:1800000000000});
  for(const [k,material,n] of [['knifeMaster','flaxCord',2],['lethalBelt','auricSteel',1]]){
    for(const legacy of [true,false]){
      const g=island(),s=g.own;
      s.level=5;s.learned.push('accessoryBench');
      s.objects.push({kind:'accessoryBench',x:-2,z:1,y:0,built:true});
      g.applyDiagram(k+'Plan');
      const cost=World.batchCost(k,1);
      assert.equal(cost[material],n);
      wh.seed(s,cost);
      assert(g.planCraft(k,1));
      const order=s.orders[0],parts=structuredClone(order.parts),grade=structuredClone(order.accessories);
      assert.equal(order.legacyCost,false);
      if(legacy)delete order.legacyCost;
      g.save();
      const loaded=Game.create(),pending=loaded.own.orders[0];
      assert.equal(pending.legacyCost,legacy);
      assert(World.knows(loaded.own,k));
      assert.deepEqual(pending.accessories,grade);
      assert(loaded.resolveOrder(pending,true));
      for(const [id,items] of Object.entries(parts)){
        const item=loaded.pack().items.find(x=>x.k===id);
        assert.equal(item.quality,items[0].quality);assert.deepEqual(item.affixes,items[0].affixes)
      }
      assert.equal(World.available(loaded.own,material),legacy?0:n)
    }
  }
});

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
test('each smithy armour pattern upgrades independently and rolls the same grades as a weapon',t=>{
  t.mock.timers.enable({apis:['Date'],now:100000});
  t.mock.method(Math,'random',()=>.9999);
  const patterns=Object.keys(World.forgedGear);
  assert.equal(patterns.length,8);
  for(const k of patterns){
    const g=island(),s=g.s;
    s.objects.push({kind:'smithy',x:-2,z:1,y:0,built:true});
    s.coins=10000;
    assert(World.canForge(k));
    assert.equal(World.upgradeCost(s,k),null);
    s.level=6;
    s.learned.push('smithy','furnace','sword','blastFurnace','metallurgy',...patterns);
    assert(g.award(World.batchCost(k,2)));
    function craft(){
      assert(g.planCraft(k,1));
      assert(!g.resolveOrder(s.orders[0]));
      t.mock.timers.tick(World.craftTime(s,k));
      assert(g.resolveOrder(s.orders[0]));
      return g.pack().items.filter(i=>i.k===k).at(-1)
    }
    const first=craft();
    assert.equal(first.quality,3);
    for(let level=0;level<World.maxForgeLevel;level++){
      const price=World.upgradeCost(s,k),coins=s.coins;
      assert.equal(price,World.upgradeCost({...s,forgeLevels:{sword:level}},'sword'));
      g.action('upgradeRecipe',k);assert.equal(s.coins,coins-price)
    }
    assert.equal(World.forgeLevel(s,k),20);
    assert.equal(World.upgradeCost(s,k),null);
    assert(patterns.every(id=>id===k||World.forgeLevel(s,id)===0));
    const second=craft();
    assert.equal(second.quality,4);
    assert.equal(Inventory.durability(second),Inventory.maxLife(second));
    assert.equal(Inventory.pieceDefense(second),World.forgedGear[k].defense+2);
    const loaded=Game.create();
    assert.deepEqual(loaded.pack().items.filter(i=>i.k===k).map(i=>i.quality),[3,4]);
    assert.equal(World.forgeLevel(loaded.s,k),20);
    assert(!Inventory.validQuality(k,Inventory.red))
  }
});
test('merchants keep rare daily plans and distinct daily stock limits through reload',()=>{
  const g=island(),s=g.s;
  const shops=['market','armsMarket','supplyMarket'].map((kind,i)=>({x:-2+3*i,z:1,y:0,kind,built:true}));
  s.objects.push(...shops);s.marketSeed=532;s.coins=50000;
  s.friends.push(...[1,2,3].map(id=>({id,job:'trade'})));s.queue=[];
  World.markets(s);
  const [regular,arms,merchant]=shops;
  assert(World.shelf(s,regular).every(o=>o.limit>=10&&o.limit%10===0));
  for(let i=0;i<11;i++)g.action('buy','stimulant',null,merchant);
  assert.equal(s.bag.stimulant,10);assert.equal(s.coins,49700);
  const restored=Game.create().s;
  assert.equal(World.marketOffers(restored,World.markets(restored)[2]).find(o=>o.k==='stimulant').left,0);
  const plans=[0,0,0],grades=new Set(),supplies=new Set(),armour=new Set(),armourGrades=new Set();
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
      if(shop===merchant){
        const goods=lots.filter(o=>World.fieldGoods[o.k]);
        assert.equal(goods.length,6);
        assert.equal(new Set(goods.map(o=>o.k)).size,6);
        assert.equal(lots.length,plan?7:6);
        for(const {k,n,base,limit,left} of goods){
          supplies.add(k);assert.equal(n,World.fieldGoods[k].n||1);
          assert.equal(base,World.fieldGoods[k].price);
          assert.equal(limit,World.fieldGoods[k].repairSlot?2:10);
          assert.equal(left,limit)
        }
      }
      if(shop===arms){
        const pieces=lots.filter(o=>Inventory.gearSlot(o.k));
        assert.equal(pieces.length,1);
        const piece=pieces[0];
        assert(Number.isInteger(piece.quality)&&Inventory.validQuality(piece.k,piece.quality));
        armour.add(piece.k);armourGrades.add(piece.quality);
        const equipment=lots.filter(o=>o!==plan);
        assert.equal(equipment.length,6);
        for(const lot of equipment){
          assert([2,3].includes(lot.limit));
          assert.equal(lot.left,lot.limit)
        }
        assert.equal(piece.base,Math.round(Math.ceil(World.sell[piece.k]*1.75)*[1,1.5,3,7,20][piece.quality]));
        assert.equal(World.armsShelf(s,shop).find(o=>o.k===piece.k).quality,piece.quality);
        assert.equal(lots.find(o=>Inventory.spec[o.k].packType).quality,undefined)
      }
      if(shop===arms)for(const lot of lots)if(lot.quality!=null){
        grades.add(lot.quality);assert(lot.quality<=4);
        if(lot.quality===4)assert.equal(lot.base,Math.ceil(World.sell[lot.k]*lot.n*1.75)*20)
      }
    })
  }
  assert.deepEqual(supplies,new Set(Object.keys(World.fieldGoods)));
  assert.deepEqual(armour,new Set(['helmet','armor',...Object.keys(World.forgedGear).filter(k=>Inventory.spec[k].stage===1)]));
  assert.equal(grades.size,5);
  assert.deepEqual(armourGrades,new Set([0,1,2,3,4]));
  assert(plans.every(n=>n>8&&n<45))
});
test('a plan and the herbalist share the eight regular slots and retain their own purchase counts',()=>{
  const g=island(),s=g.own;
  const [a,b]=[-2,1].map(x=>({kind:'market',x,z:1,y:0,built:true}));
  s.objects.push(a,b);
  s.friends.push({id:World.herbalist,job:'trade'},{id:s.queue.shift(),job:'trade'});
  s.coins=5000;s.marketSeed=0; // Reproduce both special shipments at the first stall.
  const plan=o=>World.diagrams.includes(o.k);
  const regular=o=>!plan(o)&&o.k!=='sulfurSeed';
  let lots,plain;
  for(;s.day<=365;s.day++){
    lots=World.marketOffers(s,a);plain=World.marketOffers(s,b);
    if(lots.some(plan)&&lots.some(o=>o.k==='sulfurSeed')&&plain.every(regular))break
  }
  assert(s.day<=365);
  assert.equal(lots.length,8);assert.equal(plain.length,8);
  assert.deepEqual(World.shelf(s,a),lots);
  assert.deepEqual(lots.filter(regular),plain.slice(0,6));
  const diagram=lots.find(plan),special=lots.find(o=>o.k==='sulfurSeed');
  const shared=lots.find(o=>regular(o)&&!Inventory.spec[o.k].packType);
  for(const {k} of plain.slice(6)){
    assert(!World.inStock(s,k,a));
    g.action('buy',k,null,a);
    assert.equal(s.coins,5000)
  }
  for(const lot of [diagram,special,shared]){
    g.action('buy',lot.k,null,a);
    assert.equal(World.shelf(s,a).find(o=>o.k===lot.k).left,lot.limit-1)
  }
  assert.deepEqual(s.trade.bought,{sulfurSeed:1,[shared.k]:1});
  assert.deepEqual(s.trade.armSales,{[a.stall]:{[diagram.k]:1}});
  assert.equal(World.shelf(s,b).find(o=>o.k===shared.k).left,shared.limit-1);
  assert.equal(s.bag[diagram.k],1);assert.equal(s.bag.sulfurSeed,special.n);
  const restored=Game.create().own;
  assert.deepEqual(World.shelf(restored,World.markets(restored)[0]),World.shelf(s,a));
  restored.day++;
  assert(World.shelf(restored).every(o=>o.left===o.limit));
  assert.deepEqual(restored.trade.bought,{});assert.equal(restored.trade.armSales,undefined)
});
test('supply rotation is local to each stall and unshelved purchases are rejected',()=>{
  const g=island(),s=g.s;
  const shops=[-2,3].map(x=>({kind:'supplyMarket',built:true,x,z:1,y:0}));
  s.marketSeed=532;s.coins=5000;s.objects.push(...shops);
  for(const shop of shops)s.friends.push({id:s.queue.shift(),job:'trade'});
  const goods=shop=>World.marketOffers(s,shop).filter(o=>World.fieldGoods[o.k]);
  const [a,b]=shops,today=goods(a);
  const missing=goods(b).find(l=>!today.some(o=>o.k===l.k));
  assert(missing);
  g.action('buy',missing.k,null,a);
  assert.equal(s.coins,5000);
  g.action('buy',missing.k,null,b);
  assert.equal(s.coins,5000-missing.price);
  const after=goods(b);
  assert.equal(after.find(o=>o.k===missing.k).left,missing.limit-1);
  b.z++;assert.deepEqual(goods(b),after);
  assert.deepEqual(goods(a),today);
  s.day++;
  assert.notDeepEqual(goods(a).map(o=>o.k),today.map(o=>o.k));
  assert(goods(b).every(o=>o.left===o.limit))
});
test('all three repair boxes sell individually, two per stall, with saved stock and independent durability',()=>{
  const g=island(),s=g.s;
  const shop={kind:'supplyMarket',x:-2,z:1,y:0,built:true};
  s.objects.push(shop);s.friends.push({id:s.queue.shift(),job:'trade'});
  s.marketSeed=532;s.coins=2000;
  assert.equal(Object.keys(World.fieldGoods).length,11);
  for(const [k,slot] of [['repairKit','weapon'],['helmetRepairKit','head'],['armorRepairKit','body']]){
    const lot=()=>World.marketOffers(s,shop).find(i=>i.k===k);
    for(let days=0;days<30&&!lot();days++)s.day++;
    assert(lot(),k);
    assert.equal(World.fieldGoods[k].repairSlot,slot);
    assert.equal(lot().price,100);assert.equal(lot().n,1);
    const coins=s.coins;
    for(let i=0;i<3;i++)g.action('buy',k,null,shop);
    assert.equal(s.coins,coins-200);assert.equal(lot().left,0);
    const boxes=g.pack().items.filter(i=>i.k===k);
    assert.equal(boxes.length,2);
    assert(boxes.every(i=>i.n===1&&Inventory.durability(i)===100));
    boxes[0].durability=31;
    assert(g.save());
    const loaded=Game.create(),other=World.markets(loaded.s)[0];
    assert.equal(World.marketOffers(loaded.s,other).find(i=>i.k===k).left,0);
    assert.deepEqual(loaded.pack().items.filter(i=>i.k===k).map(Inventory.durability),[31,100])
  }
});
test('the arms counter still sells weapons but cannot buy anything with or without a staffed trade station',()=>{
  const g=island(),s=g.s;
  const [arms,market]=['armsMarket','market'].map((kind,i)=>({kind,x:-2+4*i,z:1,y:0,built:true}));
  s.marketSeed=532;s.coins=50000;s.objects.push(arms,market);
  s.friends.push({id:s.queue.shift(),job:'trade'});
  World.markets(s);assert(World.hasTrader(s,arms));assert(!World.hasTrader(s,market));
  for(const k of Object.keys(World.sell))assert(!World.acceptsSale('armsMarket',k),k);
  const offer=World.marketOffers(s,arms).find(lot=>World.weapons.includes(lot.k)&&!s.bag[lot.k]);
  assert(offer);
  const {k,quality,n,price,left}=offer;
  g.action('buy',k,null,arms);
  assert.equal(s.bag[k],n);assert.equal(World.cents(s.coins),5000000-World.cents(price));
  assert.equal(World.marketOffers(s,arms).find(lot=>lot.k===k).left,left-1);
  const balance=s.coins;
  for(const action of ['sell','sellAll'])for(const station of [arms,market,undefined])g.action(action,k,quality,station);
  assert.equal(s.bag[k],n);assert.equal(s.coins,balance);assert(!s.trade.sales[0][k]);
  s.friends.push({id:s.queue.shift(),job:'trade',stall:market.stall});assert(World.hasTrader(s,market));
  for(const action of ['sell','sellAll'])g.action(action,k,quality,arms);
  assert.equal(s.bag[k],n);assert.equal(s.coins,balance);assert(!s.trade.sales[0][k]);
  g.action('sellAll',k,quality,market);
  assert.equal(s.bag[k],0);assert.equal(s.trade.sales[0][k],n);
  assert.equal(World.cents(s.coins),World.cents(balance)+n*World.cents(World.quote(s,k).unit))
});
test('only the ordinary trade station buys back spare armor purchased at the arms counter',()=>{
  const g=island(),s=g.s,o={kind:'armsMarket',x:-2,z:1,y:0,built:true};
  const market={kind:'market',x:2,z:1,y:0,built:true};
  s.marketSeed=532;s.coins=50000;s.objects.push(o,market);
  s.blueprints.push('weatherLog','portLog','goldChart');
  for(const shop of [o,market])s.friends.push({id:s.queue.shift(),job:'trade'});
  for(const k of ['helmet','armor',...Object.keys(World.forgedGear)]){
    let offer;
    for(let i=0;i<100&&!offer;i++){
      s.day++;offer=World.marketOffers(s,o).find(lot=>lot.k===k)
    }
    assert(offer,k);
    g.action('buy',k,null,o);
    assert.equal(s.bag[k],1);
    assert(!World.knows(s,k));
    const item=g.pack().items.find(i=>i.k===k),slot=Inventory.gearSlot(k);
    assert.equal(item.quality,offer.quality);
    assert.equal(Inventory.durability(item),Inventory.maxLife(offer));
    assert(g.bagOp({action:'wear',slot,id:item.id}));
    const before=s.coins;
    g.action('sell',k,offer.quality,market);g.action('sellAll','wood',null,o);
    assert.equal(s.coins,before);
    assert.equal(g.pack().gear[slot],k);
    assert(g.bagOp({action:'wear',slot}));
    g.action('sell',k,offer.quality,o);
    assert.equal(s.bag[k],1);assert.equal(s.coins,before);
    g.action('sell',k,offer.quality,market);
    assert.equal(s.bag[k],0);
    assert.equal(World.cents(s.coins),World.cents(before)+World.cents(World.quote(s,k).unit));
    assert.equal(World.marketOffers(s,o).find(l=>l.k===k).left,offer.limit-1)
  }
});
test('medicines, field repair, air drop and temporary extraction use the real raid',()=>{
  const g=island();
  assert(g.award({traumaKit:1,repairKit:1,stimulant:2,adrenaline:1,flare:1,beacon:1}));
  g.action('equip','sword');
  g.pack().items.find(i=>i.k==='sword').durability=10;
  g.start(map);
  assert(!use(g,'traumaKit'));g.p.hp=9;assert(use(g,'traumaKit'));assert.equal(g.p.hp,9);
  complete(g);assert.equal(g.p.hp,100);
  assert(use(g,'repairKit'));complete(g);
  assert.equal(Inventory.equipped(g.pack(),'sword').durability,80);
  assert.equal(Inventory.equipped(g.pack(),'repairKit').durability,30);
  assert(use(g,'stimulant'));assert(!use(g,'stimulant'));assert.equal(g.s.bag.stimulant,1);
  complete(g);assert.equal(g.p.stimulant,30);
  g.p.slow=10;assert(use(g,'adrenaline'));complete(g);assert.equal(g.p.slow,0);
  g.p.energy=0;
  assert(use(g,'flare'));g.tick(.1,{});assert(g.p.energy>2.6);
  for(let i=0;i<81;i++)g.tick(.1,{});
  assert(g.run.drops.some(d=>d.airdrop&&d.loot.core&&d.loot.med===1&&d.loot.ammo===18));
  g.p.x+=3;
  assert(!use(g,'beacon'));assert(!g.run.beacon);assert.equal(g.s.bag.beacon,1);
  g.p.x-=6; // Shoreline, clear of the supply drop.
  assert(use(g,'beacon'));assert.equal(g.find(),g.run.beacon);
  g.useNearby();assert(g.run.exiting);
  for(let i=0;i<26;i++)g.tick(.1,{});
  assert(!g.run);assert(g.s.log[0].success);
  assert.equal(Inventory.equipped(g.pack(),'sword').durability,80)
});
test('field repair uses the exact selected box on the equipped copy and stops at full',()=>{
  const g=island();
  assert(g.award({rapier:2,repairKit:3}));
  const [spare,held]=g.pack().items.filter(i=>i.k==='rapier');
  assert.equal(Inventory.maxLife(held),150);
  spare.durability=12;held.durability=78;
  assert(g.bagOp({action:'equip',k:held.k,id:held.id}));
  g.start(map);
  const life=i=>Inventory.equipped(g.pack(),i.k,i.id).durability;
  const boxes=g.pack().items.filter(i=>i.k==='repairKit');
  assert(use(g,'repairKit',{id:boxes[1].id}));complete(g);assert.equal(life(held),150);
  assert(!use(g,'repairKit'));assert.equal(g.s.bag.repairKit,3);
  assert.deepEqual(boxes.map(life),[100,28,100]);
  assert.equal(life(spare),12)
});
test('planting each woody species creates a harvestable object once clear',()=>{
  for(const [seed,kind] of Object.entries(World.saplings)){
    const g=island(),s=g.s,target=s.objects.find(o=>o.kind===kind);
    Object.assign(g.p,{x:target.x,z:target.z});g.interact(target);g.tick(g.task.duration,{holdWork:true});
    g.tick(1.1,{});
    assert.equal(s.bag[seed],1);
    const plot=s.plots['4,1'];Object.assign(g.p,{x:4,z:1});
    g.select(seed);g.work(plot);g.select('water');g.work(plot);
    assert.equal(plot.plant,kind);
    g.tick(World.cropTime,{});assert(s.plots['4,1']);
    g.p.x=3;g.tick(.05,{});assert(!s.plots['4,1']);
    const grown=g.w.obstacle(4,1);
    assert(grown.resource&&grown.kind===kind);
    assert(Game.create().w.obstacle(4,1).resource);
    g.interact(grown);g.tick(g.task.duration,{holdWork:true});g.tick(1.1,{});assert.equal(s.bag[seed],1);
    assert(!g.w.obstacle(4,1))
  }
});

test('special ammunition is spent first and affects actual hits',()=>{
  for(const weapon of ['gun','bow']){
    const g=island();
    assert(g.award({[weapon]:1,armorRound:2,blastArrow:2,ironArrow:1}));
    g.action('equip',weapon);g.start(map);
    g.p.z-=2; // Both targets must stand on the pier.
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



test('trade art is searchable, weighted by grade and sellable at the daily bid',()=>{
  const g=island(),s=g.s,shop={x:-2,z:1,y:0,kind:'market',built:true};
  s.objects.push(shop);s.friends.push({id:s.queue.shift(),job:'trade'});
  World.markets(s);
  const pieces=Object.keys(World.tradeArt);
  const total=pieces.reduce((sum,k)=>sum+5-Inventory.rank(k),0);
  const samples={};
  for(let i=0;i<total;i++){
    const rolls=[.059,(i+.5)/total];
    World.add(samples,World.valuables(false,()=>rolls.shift()))
  }
  assert.equal(Object.keys(samples).length,pieces.length);
  assert.equal(pieces.length,27);
  for(const k of pieces){
    const spec=Inventory.spec[k],bid=World.quote(s,k);
    assert.equal(samples[k],5-Inventory.rank(k),k);
    assert(World.placeables.includes(k)&&World.tradeLoot.includes(k)&&World.expeditionLoot.has(k));
    assert(!World.plans[k]&&!World.shop[k]&&bid.price===null);
    assert(spec.tags.includes('工艺品'));assert.equal(spec.max,1);
    assert(spec.description.includes('出售')&&spec.g>0&&bid.unit>0);
    assert(g.award({[k]:2}),k);
    const before=World.cents(s.coins);
    g.action('sell',k,null,shop);
    assert.equal(s.bag[k],1);assert.equal(World.cents(s.coins),before+World.cents(bid.unit));
    g.action('sellAll',k,null,shop);
    assert.equal(s.bag[k],0);assert.equal(World.cents(s.coins),before+2*World.cents(bid.unit))
  }
  const restored=Game.create().s;
  assert.equal(restored.coins,s.coins);
  for(const k of pieces)assert.equal(World.quote(restored,k).sold,2,k)
});

test('sale-only collectibles exclude retired items, crafting materials and quest items',()=>{
  const k='ingot';
  for(const table of [World.db,World.sell,World.shop,World.plans,Inventory.spec])assert(!Object.hasOwn(table,k));
  assert(!World.placeables.includes(k)&&!World.tradeLoot.includes(k)&&!World.expeditionLoot.has(k));
  assert.equal(World.collectibles.length,31);
  for(const key of World.collectibles){
    assert(Inventory.spec[key].description.includes('可摆放或出售'));
    assert(World.sell[key]>0&&!Object.values(World.skills).some(node=>node.cost?.[key]));
    assert(!Object.values(World.plans).some(plan=>plan[key]))
  }
  for(const key of ['scrap','wire','lacquer','magicCrystal']){
    assert(!World.collectibles.includes(key));
    assert(Object.values(World.plans).some(plan=>plan[key]))
  }
  assert(!World.collectibles.includes('quarantineLog'))
});

test('same-day sales ignore weapon grade and rotating seeds can be purchased',()=>{
  const g=island(),s=g.s,shop={x:-2,z:1,y:0,kind:'market',built:true};
  s.objects.push(shop);s.friends.push({id:s.queue.shift(),job:'trade'});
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


test('the metallurgical furnace requires island level six, blast furnace research and gold ore',()=>{
  const g=island(),s=g.own;
  const k='metallurgy',cost={goldOre:6,steel:4,core:2};
  assert.deepEqual(World.skills[k].cost,cost);
  assert.deepEqual(World.parents(k),['blastFurnace']);
  assert.equal(World.skills[k].level,6);
  assert(World.buildGroups['生产'].includes(k));
  wh.seed(s,{...cost,goldOre:5,blastPlan:1});
  for(let level=1;level<=6;level++){
    wh.seed(s,g.expandCost());g.action('expand',level);
    s.expansionEnd=1;g.action('confirmExpand',level);
    assert.equal(s.level,level);
    g.action('learn',k);
    assert(!World.knows(s,k));
    assert.equal(World.available(s,'goldOre'),5);
    assert.match(World.missingSkill(s,k),level<6?/岛屿 6 级/:/高炉/)
  }
  assert(!g.planCraft('goldIngot',1));
  g.action('learn','blastFurnace');
  assert(World.visibleSkill(s,k));
  g.action('learn',k);
  assert(!World.knows(s,k));
  assert.equal(World.available(s,'goldOre'),5);
  assert(g.award({goldOre:1}));
  g.action('learn',k);
  assert(World.knows(s,k));
  for(const id of Object.keys(cost))assert.equal(World.available(s,id),0,id);
  assert(!g.planCraft('goldIngot',1));
  assert.deepEqual(World.recipes[k],{stone:24,steel:6,goldOre:3});
  wh.seed(s,World.recipes[k]);
  g.select('hammer');g.chooseBuild('生产',k);
  assert(g.work({x:-2,z:1,y:0}));
  assert(g.has(k));
  const restored=Game.create();
  assert(restored.has(k)&&World.knows(restored.own,k));
  assert.equal(World.available(restored.own,'goldOre'),0);
  assert.throws(()=>Game.decode({...structuredClone(restored.own),level:5}));
  assert.throws(()=>Game.decode({...structuredClone(restored.own),learned:[k]}))
});

test('gold smelting and alloy casting use a shared queue, separate from steel, with exact refunds',t=>{
  t.mock.timers.enable({apis:['Date'],now:100000});
  const g=island(),s=g.own;
  s.level=6;s.learned.push('blastFurnace','metallurgy');
  s.objects.push({kind:'blastFurnace',x:-2,z:1,y:0,built:true});
  wh.seed(s,{goldOre:5,charcoal:5,ironOre:2,steel:4,cursedGold:1,magicCrystal:2});
  assert(g.award({goldOre:1}));
  assert(!g.planCraft('goldIngot',1));
  s.objects.push({kind:'metallurgy',x:3,z:1,y:0,built:true});
  assert.deepEqual(World.plans.goldIngot,{goldOre:3,charcoal:2});
  assert.deepEqual(World.plans.auricSteel,{steel:2,goldIngot:1,magicCrystal:1});
  assert(g.planCraft('steel',1));
  assert(g.planCraft('goldIngot',2));
  assert.equal(World.available(s,'goldOre'),0);
  assert.equal(World.available(s,'charcoal'),0);
  assert(!g.planCraft('goldIngot',1));
  assert(g.planCraft('auricSteel',1));
  const [steel,gold,alloy]=s.orders;
  assert.equal(steel.end,107500);assert.equal(gold.end,120000);assert.equal(alloy.end,134000);
  assert.deepEqual(World.ordersAt(s,'metallurgy'),[gold,alloy]);
  assert.equal(alloy.cursedPaid,1);
  const h=Game.create(),[ironOrder,goldOrder,alloyOrder]=h.own.orders;
  assert(h.resolveOrder(alloyOrder,true));
  assert.equal(h.own.bag.cursedGold,1);assert(!h.own.bag.goldIngot);
  t.mock.timers.tick(20000);
  assert(h.resolveOrder(goldOrder));assert.equal(h.own.bag.goldIngot,2);
  assert(h.planCraft('auricSteel',2));
  assert.equal(h.own.bag.goldIngot,1);assert.equal(h.own.bag.cursedGold,0);
  assert.equal(h.own.orders[1].cursedPaid,1);
  t.mock.timers.tick(28000);
  assert(h.resolveOrder(h.own.orders[1]));assert.equal(h.own.bag.auricSteel,2);
  assert.deepEqual(h.own.orders,[ironOrder]);
  assert.equal(Game.create().own.bag.auricSteel,2)
});

test('steel orders remember mixed or all-plate payments across saves and cancellation',t=>{
  t.mock.timers.enable({apis:['Date'],now:100000});
  const g=island(),s=g.s;
  s.objects.push({kind:'blastFurnace',x:-2,z:1,y:0,built:true});
  s.learned.push('blastFurnace');
  assert(g.award({ironOre:1,charcoal:2}));
  const stock=s=>['ironOre','iron','charcoal'].map(k=>World.available(s,k));
  const before=stock(s);
  assert(g.planCraft('steel',1));
  assert(g.planCraft('steel',1));
  assert.deepEqual(s.orders.map(o=>o.ironPaid),[1,2]);
  assert.deepEqual(stock(s),[0,0,0]);
  localStorage.setItem(Game.SAVE,JSON.stringify(s));
  const h=Game.create();
  const bad=structuredClone(h.s);bad.orders[0].ironPaid=3;
  assert.throws(()=>Game.decode(bad));
  assert(h.resolveOrder(h.s.orders[1],true));
  assert.deepEqual(stock(h.s),[0,2,1]);
  assert(h.resolveOrder(h.s.orders[0],true));
  assert.deepEqual(stock(h.s),before)
});

test('collector cancellations after loading refund the recipe paid at booking',t=>{
  t.mock.timers.enable({apis:['Date'],now:100000});
  const g=island(),s=g.s;
  s.objects.push({kind:'smithy',x:-2,z:1,y:0,built:true});
  s.learned.push('smithy','collector');
  s.orders.push({k:'collector',n:1,withParts:true,base:9500,end:109500});
  assert(g.award({iron:8}));
  assert(g.planCraft('collector',1));
  localStorage.setItem(Game.SAVE,JSON.stringify(s));
  const h=Game.create();
  const stock=()=>['wood','iron','steel'].map(k=>World.available(h.s,k));
  const [wood,iron,steel]=stock();
  assert(h.resolveOrder(h.s.orders[0],true));
  assert.deepEqual(stock(),[wood+2,iron+1,steel+2]);
  assert(h.resolveOrder(h.s.orders[0],true));
  assert.deepEqual(stock(),[wood+3,iron+9,steel+2])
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
