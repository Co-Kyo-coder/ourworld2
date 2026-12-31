'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const wh=require('./warehouse-fixture.cjs');
const kind='loadoutStation',I=Inventory;

function setup(){
  const g=island(),s=g.own,station={kind,x:-2,z:1,y:0,built:true};
  s.level=7;s.learned.push(kind);s.objects.push(station);
  Object.assign(g.p,{x:-2,z:2.5});g.changed(true);
  const prepare=(...args)=>g.prepareExpedition(station,...args);
  const row=(source,k,store)=>{
    const found=Loadout.catalog(s).rows.find(r=>r.source===source&&r.item.k===k&&(!store||r.store===store));
    assert.ok(found,source+' '+k);
    return found
  };
  return {g,s,station,row,prepare}
}
function armory(s){
  const shop={kind:'armsMarket',x:4,z:1,y:0,built:true};
  // Day one includes a graded weapon and a six-knife lot.
  s.objects.push(shop);s.coins=5000;s.marketSeed=9;
  s.friends.push({id:s.queue.shift(),job:'trade'});
  World.markets(s);
  assert(World.hasTrader(s,shop));
  return shop
}

test('level seven unlocks the production rack and opens it without a resident',()=>{
  const g=island(),s=g.own,skill=World.skills[kind];
  assert.equal(skill.level,7);assert.equal(skill.building,'cabin');
  s.level=6;wh.seed(s,skill.cost);g.action('learn',kind);assert(World.buildLock(s,kind));
  s.level=7;g.action('learn',kind);assert.equal(World.buildLock(s,kind),'');
  wh.seed(s,World.recipes[kind]);
  g.select('hammer');g.chooseBuild('生产',kind);
  assert(g.work({x:-2,z:1,y:0}));
  const station=g.w.obstacle(-2,1);
  assert.equal(station.kind,kind);
  Object.assign(g.p,{x:-2,z:2.5});
  let opened;
  g.menu=(panel,target)=>opened={panel,target};
  g.interact(station);
  assert.equal(opened.panel,kind);assert.equal(opened.target,station);
  const loaded=Game.create();
  assert.equal(loaded.w.obstacle(-2,1).kind,kind);
  assert(World.knows(loaded.own,kind))
});

test('partial restocking targets the right shelf even when IDs collide, preserving salve doses on return',()=>{
  const {s,row,prepare}=setup(),a=wh.seed(s,{shell:3});
  const b={...a,x:a.x+1,grid:I.insert(I.storeGrid(),{shell:12,med:1}).pack};
  s.objects.push(b);b.grid.items[1].durability=27;
  assert.equal(a.grid.items[0].id,b.grid.items[0].id);
  const stack=row('store','shell',b);
  assert.equal(prepare(stack,'carry',7).n,7);
  assert(prepare(stack,'carry',1).error);
  assert.equal(a.grid.items[0].n,3);assert.equal(b.grid.items[0].n,5);
  assert.equal(prepare(row('pack','shell'),'deposit',2).n,2);
  assert.equal(s.bag.shell,5);assert.equal(World.stored(s,'shell'),10);
  assert.equal(prepare(row('store','med',b),'carry').n,1);
  const jar=Loadout.catalog(s).rows.find(r=>r.source==='pack'&&r.item.k==='med'&&r.item.durability===27);
  assert.equal(prepare(jar,'deposit').n,1);
  assert([a,b].some(o=>o.grid.items.some(i=>i.k==='med'&&i.durability===27)));
  assert(I.valid(s.pack,s.bag));assert(I.valid(a.grid,undefined,true)&&I.valid(b.grid,undefined,true))
});

test('weapon mounts, worn armour, backpack and accessory rolls survive a reload',()=>{
  const {s,row,prepare}=setup(),o=wh.seed(s,{rifle:1,helmet:1,gun:2,surveyPack:1});
  const pin=I.rollAccessory('nursePin',3,()=>.6);
  o.grid=I.insert(o.grid,{nursePin:1},pin).pack;
  Object.assign(o.grid.items[0],{quality:3,durability:17});
  Object.assign(o.grid.items[1],{quality:2,durability:8});
  assert.equal(prepare(row('store','gun'),'carry').n,1);
  for(const [source,k,slot] of [['pack','gun','main'],['store','gun','off'],['store','rifle','sling'],
    ['store','helmet'],['store','nursePin','acc3'],['store','surveyPack']]){
    const result=prepare(row(source,k),'equip',1,slot);
    assert.equal(result.n,1,result.error)
  }
  for(const state of [s,Game.create().own]){
    const p=state.pack,rifle=I.mounted(p,'sling');
    assert.deepEqual(state.raidBelt,['waist','sling',null,null]);
    assert.equal(I.mounted(p,'main').k,'gun');assert.equal(I.mounted(p,'off').k,'gun');
    assert.deepEqual([rifle.k,rifle.quality,rifle.durability],['rifle',3,17]);
    assert.deepEqual(I.gearItem(p,'head'),{k:'helmet',quality:2,durability:8});
    assert.deepEqual(p.accessories.acc3.affixes,pin.affixes);
    assert.equal(p.type,'survey');assert(I.valid(p,state.bag));
    assert.equal(World.stored(state,'gun'),0);assert.equal(state.bag.gun,2)
  }
});

test('station supplies bind from slot 3 onward and do not compete with empty weapon mounts',()=>{
  const {s,row,prepare}=setup();
  wh.seed(s,{vigor:1,elixir:1,gun:1});
  assert.equal(prepare(row('pack','med'),'bind').key,'3');
  assert.equal(prepare(row('store','vigor'),'bind').key,'4');
  assert.equal(prepare(row('store','elixir'),'bind').key,'5');
  assert.equal(prepare(row('store','gun'),'equip',1,'main').n,1);
  for(const state of [s,Game.create().own]){
    assert.deepEqual(state.raidBelt,['waist','sling','med','vigor']);
    assert.equal(state.raidExtra[0],'elixir');
    assert.equal(I.mounted(state.pack,'main').k,'gun')
  }
});

test('buying and equipping spends the active stall quote and stock once per lot',()=>{
  const {s,row,prepare}=setup(),shop=armory(s);
  const lots=World.marketOffers(s,shop);
  const gun=lots.find(l=>World.weapons.includes(l.k)&&l.n===1&&l.quality>0);
  const batch=lots.find(l=>l.n>1),coins=World.cents(s.coins);
  const weapon=row('market',gun.k);
  assert.equal(weapon.shop,shop);assert.equal(weapon.lot.price,gun.price);
  for(const patch of [{price:0},{quality:gun.quality+1}])
    assert(prepare({...weapon,lot:{...weapon.lot,...patch}},'carry').error);
  assert.equal(prepare(weapon,'equip',1,'sling').n,1);
  assert(prepare(weapon,'carry').error);
  const purchased=I.mounted(s.pack,'sling');
  assert.equal(purchased.k,gun.k);assert.equal(purchased.quality,gun.quality);
  assert.equal(purchased.durability,I.maxLife(purchased));
  const knives=row('market',batch.k);
  assert(prepare(knives,'carry',batch.n-1).error);
  for(let n=0;n<batch.left;n++)assert.equal(prepare(row('market',batch.k),'carry',batch.n).n,batch.n);
  assert(prepare(knives,'carry',batch.n).error);
  for(const state of [s,Game.create().own]){
    const remaining=World.marketOffers(state,World.markets(state)[0]);
    assert.equal(remaining.find(l=>l.k===gun.k).left,gun.left-1);
    assert.equal(remaining.find(l=>l.k===batch.k).left,0);
    assert.equal(World.cents(state.coins),coins-World.cents(gun.price)-batch.left*World.cents(batch.price));
    assert.equal(state.bag[batch.k],batch.left*batch.n);
    assert(state.pack.items.filter(i=>i.k===batch.k).every(i=>i.quality===batch.quality));
    assert(I.valid(state.pack,state.bag))
  }
});

test('an absent clerk, insufficient funds, full pack or expired offer never consumes coins or stock',()=>{
  const {s,prepare}=setup(),shop=armory(s),clerk=World.trader(s,shop);
  const offer=Loadout.catalog(s).rows.find(r=>r.source==='market'&&r.item.n===1&&World.weapons.includes(r.item.k));
  const bought=()=>World.marketOffers(s,shop).find(l=>l.k===offer.item.k).left;
  clerk.job='idle';
  assert(!Loadout.catalog(s).rows.some(r=>r.shop===shop));
  assert(prepare(offer,'carry').error);
  assert.equal(bought(),offer.lot.left);assert.equal(s.coins,5000);
  clerk.job='trade';s.coins=0;
  assert(prepare(offer,'carry').error);assert.equal(s.coins,0);
  s.coins=5000;s.pack=I.insert(I.empty('none'),{pass:6}).pack;s.bag=I.totals(s.pack);
  assert(prepare(offer,'carry').error);
  assert.equal(bought(),offer.lot.left);assert.equal(s.coins,5000);
  s.day++;s.pack=I.empty();s.bag={};
  assert(prepare(offer,'equip',1,'main').error);
  assert.equal(s.coins,5000);assert.deepEqual(I.totals(s.pack),{})
});

test('invalid amounts, slots, stale shelf copies and out-of-reach stations leave both inventories intact',()=>{
  const {g,s,station,row,prepare}=setup(),o=wh.seed(s,{rifle:1,shell:5});
  const ammo=row('store','shell'),rifle=row('store','rifle');
  const initial=structuredClone([o.grid,s.pack,s.bag]);
  for(const n of [0,-1,.5,6,NaN])assert(prepare(ammo,'carry',n).error);
  for(const slot of ['off','bogus'])assert(prepare(rifle,'equip',1,slot).error);
  assert(prepare(ammo,'equip',5,'main').error);
  assert(prepare(ammo,'deposit').error);
  assert(g.prepareExpedition({...station},ammo,'carry').error);
  g.p.x+=10;assert(prepare(ammo,'carry').error);g.p.x-=10;
  assert.deepEqual([o.grid,s.pack,s.bag],initial);
  assert.equal(prepare(rifle,'equip',1,'sling').n,1);
  assert(prepare(rifle,'carry').error);
  assert.equal(s.bag.rifle,1);assert.equal(World.stored(s,'rifle'),0)
});
