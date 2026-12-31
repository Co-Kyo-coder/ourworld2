'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const {tab,link}=require('./coop-fixture.cjs');
const wh=require('./warehouse-fixture.cjs'),I=Inventory;
const map={...require('../maps/01-snowpost.json'),enemies:[]};
const get=(g,k)=>g.pack().items.find(i=>i.k===k);
const row=(i,n=i.n,zone=i.pocket?'pocket':'main')=>({zone,k:i.k,id:i.id,n});
const apply=(g,rows,act='sell')=>g.batchItems(act,rows,g.batchQuote(rows).token);
function staff(g,kind='market'){
  const s=g.own,shop={kind,x:-2,z:1,y:0,built:true};
  s.objects.push(shop);s.friends.push({id:s.queue.shift(),job:'trade'});
  World.markets(s);
  return World.trader(s,shop)
}
function shelves(g){
  const a=wh.seed(g.own,{wood:5,gun:1});
  const b={...a,x:a.x+1,grid:I.insert(I.storeGrid(),{wood:3,stone:4}).pack};
  g.own.objects.push(b);
  wh.open(g);assert.equal(g.container.shelves.length,2);
  return [a,b]
}

test('only a staffed ordinary trade station on the player’s own island enables direct sales',()=>{
  for(const kind of ['market','armsMarket','supplyMarket','foodMarket']){
    const g=island(),s=g.own;
    assert(g.award({gun:1}));
    const gun=row(get(g,'gun')),wood=row(get(g,'wood'));
    assert(!g.canSellHere());assert(!apply(g,[gun]));
    const clerk=staff(g,kind);
    assert.equal(g.canSellHere(),kind==='market');
    assert.equal(g.canSellHere('wood'),kind==='market');
    assert.equal(g.canSellHere('gun'),kind==='market');
    if(kind!=='market'){
      assert(!apply(g,[gun]));
      assert(!apply(g,[gun,wood]));assert.equal(s.bag.gun,1);assert.equal(s.bag.wood,14)
    }
    if(kind==='market'){
      const {token}=g.batchQuote([gun]);clerk.job='idle';
      assert(!g.canSellHere());assert(!g.batchItems('sell',[gun],token));
      clerk.job='trade';g.start(map);assert(g.run);
      assert(!g.canSellHere());assert(!g.batchItems('sell',[gun],token));
      assert.equal(s.coins,0);assert.equal(s.bag.gun,1)
    }
  }
});

test('a staffed arms counter cannot replace an empty ordinary stall during sale confirmation',()=>{
  const g=island(),s=g.own,armorer=staff(g,'armsMarket');
  const market={kind:'market',x:2,z:1,y:0,built:true};
  s.objects.push(market);World.markets(s);
  assert(g.award({gun:1}));
  const [a]=shelves(g),bag=row(get(g,'gun')),shelf=row(a.grid.items[1],1,'shelf-0');
  const rows=[bag,shelf];
  assert(!g.canSellHere());assert(!apply(g,[bag]));assert(!apply(g,[shelf]));
  const clerk={id:s.queue.shift(),job:'trade',stall:market.stall};
  s.friends.push(clerk);
  const quote=g.batchQuote(rows);
  assert.equal(quote.sellError,null);assert.equal(quote.n,2);
  g.action('worker',s.friends.indexOf(clerk),'idle');
  assert.equal(armorer.job,'trade');assert(!World.hasTrader(s,market));
  assert(!g.canSellHere('gun'));assert(!g.batchItems('sell',rows,quote.token));
  assert.equal(s.coins,0);assert.equal(s.bag.gun,1);assert.equal(World.stored(s,'gun'),1);
  assert(!s.trade.sales[0].gun);
  g.action('worker',s.friends.indexOf(clerk),'trade',market.stall);
  assert(g.canSellHere('gun'));assert(apply(g,rows));
  assert.equal(s.coins,quote.total);assert.equal(s.trade.sales[0].gun,2);
  assert.equal(s.bag.gun,0);assert.equal(World.stored(s,'gun'),0)
});

test('one sale spans a pocket, pack and two shelves with overlapping IDs, including partial stacks',()=>{
  const g=island(),s=g.own;staff(g);
  const [a,b]=shelves(g),rev=g.container.rev;
  const jar=get(g,'med');jar.durability=31;
  const fish=Fish.roll(()=>.83,'silverSprat');
  assert(g.award({silverSprat:1},{},false,fish));
  const rows=[row(jar),row(get(g,'wood'),4),row(get(g,'silverSprat')),
    row(a.grid.items[0],3,'shelf-0'),row(b.grid.items[0],3,'shelf-1'),row(a.grid.items[1],1,'shelf-0')];
  const value=i=>World.cents(World.saleValue(World.quote(s,i.k).unit,i));
  const cents=value(jar)+10*value(get(g,'wood'))+value(fish)+value(a.grid.items[1]);
  const quote=g.batchQuote(rows);
  assert.equal(quote.sellError,null);assert.equal(quote.n,13);
  assert.equal(quote.total,cents/100);assert(g.batchItems('sell',rows,quote.token));
  assert.equal(s.coins,cents/100);assert.equal(s.bag.wood,10);assert.equal(s.bag.med,2);
  assert.equal(s.bag.silverSprat,0);assert(!s.bag.gun);
  assert.deepEqual(s.trade.sales[0],{wood:10,gun:1,med:1,silverSprat:1});
  assert.equal(g.container.rev,rev+1);assert.deepEqual(g.container.goods,{wood:2,stone:4});
  assert(I.valid(s.pack,s.bag));assert(I.valid(a.grid,{wood:2},true));assert(I.valid(b.grid,{stone:4},true));
  assert(!g.batchItems('sell',rows,quote.token));
  const loaded=Game.create().own;
  assert.equal(loaded.coins,s.coins);assert.equal(loaded.trade.sales[0].wood,10);
  assert.equal(World.stored(loaded,'wood'),2);assert.equal(loaded.bag.wood,10)
});

test('all rows, live shelf access and the daily quote are checked again before either operation',()=>{
  const g=island(),s=g.own;staff(g);
  const [a,b]=shelves(g),wood=row(get(g,'wood'),1),other=row(b.grid.items[0],1,'shelf-1');
  const rows=[wood,other],initial=g.batchQuote(rows);
  for(const bad of [wood,{...wood,zone:'pocket'},{...other,zone:'box'},{...other,zone:'shelf-2'},
    {...other,n:0},{...other,n:1.5},{...other,n:4},{...other,k:'iron'},null]){
    for(const action of ['leave','sell'])assert(!apply(g,[wood,bad],action))
  }
  s.day++;assert(!g.batchItems('sell',rows,initial.token));
  const second=g.batchQuote(rows);
  wh.open(g);
  assert(!g.batchItems('leave',rows,second.token));
  const third=g.batchQuote(rows);b.grid.items[0].n--;
  assert(!g.batchItems('sell',rows,third.token));
  b.grid.items[0].n++;g.p.x+=10;
  assert(!g.batchItems('sell',rows,third.token));
  wh.open(g);const fourth=g.batchQuote(rows);
  b.x++;assert(!g.batchItems('leave',rows,fourth.token));
  assert.equal(get(g,'wood').n,14);assert.equal(a.grid.items[0].n,5);assert.equal(b.grid.items[0].n,3);
  assert.equal(s.coins,0);assert.equal(s.drops.length,0)
});

test('an equipped copy, an item without a quote or unsafe totals cannot partially sell the selection',()=>{
  const g=island(),s=g.own;staff(g);
  assert(g.award({gun:2,cursedGold:1,dough:1}));
  const [held,spare]=g.pack().items.filter(i=>i.k==='gun');
  const rows=[row(get(g,'wood'),3),row(held)];
  g.bagOp({action:'equip',k:'gun',id:held.id});assert(!apply(g,rows));
  g.bagOp({action:'mount',k:'gun',id:held.id,mount:'sling'});
  assert(!apply(g,rows));assert(!apply(g,rows,'leave'));
  assert(!apply(g,[rows[0],row(get(g,'dough'))]));
  assert.equal(s.bag.wood,14);
  assert(apply(g,[row(spare)]));assert.equal(get(g,'gun').id,held.id);
  const gold=s.coins;assert(apply(g,[row(get(g,'cursedGold'))]));assert.equal(s.coins,gold);
  const timber=[rows[0]];
  s.trade.sales[0].wood=Number.MAX_SAFE_INTEGER;
  assert(!apply(g,timber));s.trade.sales[0].wood=0;
  s.coins=Number.MAX_SAFE_INTEGER/100;
  assert(!apply(g,timber));assert.equal(s.bag.wood,14);
  assert.equal(s.trade.sales[0].wood,0)
});

test('a jar in use, a quantity change, or an updated appraisal invalidates the original confirmation',()=>{
  const g=island();staff(g);
  const jar=get(g,'med'),wood=get(g,'wood'),rows=[row(wood,1),row(jar)];
  const {token}=g.batchQuote(rows);
  g.p.hp=50;g.heal(false,jar.id);assert(g.p.itemUse);
  assert(!g.batchItems('sell',rows,token));assert(!g.batchItems('leave',rows,token));
  g.cancelItemUse();
  jar.durability=33;assert(!g.batchItems('sell',rows,token));
  const second=g.batchQuote(rows);
  assert(g.award({wood:1}));assert(!g.batchItems('sell',rows,second.token));
  assert(!g.own.coins);assert.equal(g.own.bag.wood,15);assert.equal(g.own.bag.med,3)
});

test('mixed drops preserve instance details, empty bags, remaining goods and nearby ground positions',()=>{
  const g=island(),s=g.own;
  assert(g.award({canvasPack:1}));
  const [a,b]=shelves(g),jar=get(g,'med');
  jar.durability=18;
  const gun=a.grid.items[1];gun.quality=3;gun.durability=7;
  wh.open(g);
  const rows=[row(jar),row(get(g,'canvasPack')),row(gun,1,'shelf-0'),row(b.grid.items[0],2,'shelf-1')];
  assert(!g.canSellHere());assert(apply(g,rows,'leave'));
  assert.equal(s.drops.length,4);
  assert.equal(s.drops[0].durability,18);assert.equal(s.drops[1].packKey,'canvasPack');
  assert.deepEqual([s.drops[2].quality,s.drops[2].durability],[3,7]);
  assert.equal(s.drops[3].loot.wood,2);
  assert(new Set(s.drops.map(d=>d.x+','+d.z)).size>1);
  assert.equal(s.bag.med,2);assert.equal(s.bag.wood,14);
  assert.deepEqual(g.container.goods,{wood:6,stone:4});
  assert(I.valid(g.pack(),s.bag));assert.equal(Game.create().own.drops.length,4)
});

test('raid drops debit each find once and preserve personal ownership across mixed stacks',()=>{
  const g=island();g.start(map);
  const box=g.w.objects.find(o=>o.kind==='container');
  box.loot={wood:6,gun:1};box.grades=[3];
  const z=box.z+Number(g.w.solid(box.x,box.z));
  Object.assign(g.p,{x:box.x,z,y:g.w.floor(box.x,z)});g.interact();
  const {key,rev,grid}=g.container;
  assert.equal(g.takeLoot({action:'bulk',key,rev,put:false,stack:false,ids:grid.items.map(i=>i.id)}),7);
  const rows=[row(get(g,'wood'),10),row(get(g,'gun')),row(get(g,'med'))];
  assert(apply(g,rows,'leave'));
  const [wood,weapon,jar]=g.groundDrops();
  assert.equal(wood.personal.wood,4);assert(!weapon.grid.items[0].personal);
  assert(jar.grid.items[0].personal);
  assert.equal(g.own.bag.wood,10);assert.equal(g.own.bag.med,2);
  assert(!g.run.loot.wood&&!g.run.loot.gun);assert(I.valid(g.own.pack,g.own.bag));
  g.finish(true,'撤离');assert.equal(g.own.bag.wood,10);assert(!g.own.bag.gun)
});

test('one visitor drop request is gated by the host, replay-safe and cannot touch the island owner’s pack',()=>{
  const a=tab(),b=tab(),h=a.g,v=b.g;
  const {flush}=link(a,b);
  const rows=[row(get(v,'wood'),3),row(get(v,'stone'),1)];
  assert(!v.canSellHere());assert(!apply(v,rows,'sell'));assert(!apply(v,rows,'leave'));
  h.setVisitorPermission('drop',true);flush();
  assert(apply(v,rows,'leave'));assert.equal(b.wire.length,1);
  h.setVisitorPermission('drop',false);flush();
  assert.equal(h.groundDrops().length,0);assert.equal(v.own.bag.wood,14);
  h.setVisitorPermission('drop',true);flush();
  assert(apply(v,rows,'leave'));
  const packet=JSON.parse(b.wire[0]);flush();
  a.net.receive(packet);flush();
  assert.equal(h.groundDrops().length,2);assert.equal(v.own.bag.wood,11);assert.equal(v.own.bag.stone,9);
  assert.equal(h.own.bag.wood,14);assert.equal(h.own.bag.stone,10);
  assert.deepEqual(structuredClone(h.coop.pack),structuredClone(v.pack()))
});

test('a guest raid batch changes only the guest’s cargo and remains debited after extraction',()=>{
  const a=tab(undefined,{maps:[map]}),b=tab(undefined,{maps:[map]}),h=a.g,v=b.g;
  const {flush}=link(a,b);h.start(map);flush();
  const rows=[row(get(v,'wood'),2),row(get(v,'med'))];
  assert(apply(v,rows,'leave'));assert.equal(b.wire.length,1);
  const packet=JSON.parse(b.wire[0]);flush();a.net.receive(packet);flush();
  assert.equal(h.groundDrops().length,2);
  assert.equal(h.coop.bag.wood,12);assert.equal(h.coop.bag.med,2);
  assert.equal(h.own.bag.wood,14);assert.equal(h.own.bag.med,3);
  assert.deepEqual(structuredClone(h.coop.cargo),structuredClone(v.pack()));
  h.finish(true,'撤离');flush();
  assert.equal(v.own.bag.wood,12);assert.equal(v.own.bag.med,2)
});
