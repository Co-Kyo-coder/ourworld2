'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const wh=require('./warehouse-fixture.cjs');
const I=Inventory;
function setup(kind='roulette'){
  const g=island(),s=g.own,o={kind,x:-2,z:1,y:0,built:true};
  Object.assign(s,{level:6,learned:['market','slotMachine','roulette'],objects:[o],plots:{},coins:100.13});
  Object.assign(g.p,{x:-2,z:2.5});
  g.changed(true);
  assert(g.nearCasino(o));
  return {g,s,o}
}
function signature(g,o,bet){
  const item=g.own.pack.items.find(i=>i.id===bet.id);
  const quote=Casino.preview(g.own,o.kind,bet,item);
  assert(!quote.error,quote.error);
  return quote.signature
}
function play(g,o,bet){
  const result=g.playCasino(o,bet,signature(g,o,bet));
  assert(!result.error,result.error);
  assert(I.valid(g.own.pack,g.own.bag));
  return result
}
const coins={type:'coins',amount:50,pick:'red'};
const find=(s,k)=>s.pack.items.find(i=>i.k===k);
const savedMachine=s=>s.objects.find(o=>World.isCasino(o.kind));

test('F opens the nearby machine only for the owner on their home island',t=>{
  const {g,s,o}=setup(),key=signature(g,o,coins);
  let opened;
  g.menu=(panel,machine)=>{opened={panel,machine}};
  g.useNearby();
  assert.equal(opened.panel,o.kind);assert.equal(opened.machine,o);
  assert.match(g.interaction(o).text,/船长轮盘/);
  t.mock.method(Math,'random',assert.fail);
  function reject(target=o){
    assert(!g.nearCasino(target));
    assert(g.playCasino(target,coins,key).error);
    assert.equal(s.coins,100.13);
    assert(!o.casinoLast)
  }
  reject({...o});
  g.p.x=3;reject();g.p.x=-2;
  g.p.y=2;reject();g.p.y=0;
  g.carry={o};reject();g.carry=null;
  g.restoring=true;reject();g.restoring=false;
  g.p.hp=0;reject();g.p.hp=100;
  for(const flag of ['run','guest']){
    g[flag]=true;reject();
    assert.deepEqual(g.casinoItems('weapon'),[]);
    g[flag]=false
  }
  assert(g.nearCasino(o))
});

test('coin bets check the live balance and odds, then save net winnings or loss before any animation',t=>{
  const {g,s,o}=setup(),key=signature(g,o,coins);
  let number=32;
  const random=t.mock.method(Math,'random',()=>(number+.5)/37);
  assert(g.playCasino(o,{...coins,amount:100},key).error);
  assert(g.playCasino(o,{...coins,pick:'black'},key).error);
  s.coins=49.99;
  assert(g.playCasino(o,coins,key).error);
  assert.equal(random.mock.callCount(),0);
  assert.equal(s.coins,49.99);
  s.coins=100.13;
  const won=play(g,o,coins);
  assert.equal(won.coins,90);assert.equal(s.coins,140.13);
  const loaded=Game.create().own;
  assert.equal(loaded.coins,140.13);
  assert.deepEqual(savedMachine(loaded).casinoLast,{number:32,label:won.label});
  number=0;
  assert.equal(play(g,o,coins).code,'loss');
  assert.equal(s.coins,90.13);
  assert.equal(Game.create().own.coins,90.13);
  assert.equal(random.mock.callCount(),2)
});

test('a changed item, target or day invalidates a confirmed bet without consuming anything',t=>{
  const {g,s,o}=setup();
  assert(g.award({whale:1}));
  const item=find(s,'whale'),bet={type:'art',id:item.id,pick:'dozen:0',target:'runShoes'};
  const key=signature(g,o,bet);
  const sword=find(s,'sword'),weapon={type:'weapon',id:sword.id,pick:'red'};
  const before=signature(g,o,weapon);
  t.mock.method(Math,'random',assert.fail);
  assert(g.playCasino(o,bet).error);
  assert(g.playCasino(o,{...bet,target:'nursePin'},key).error);
  sword.durability--;
  assert(g.playCasino(o,weapon,before).error);
  s.day++;
  assert(g.playCasino(o,bet,key).error);
  assert.equal(find(s,'whale'),item);
  assert.equal(find(s,'sword'),sword);
  assert.equal(s.coins,100.13);
  assert(!o.casinoLast)
});

test('the wager list omits held, mounted, damaged and stored copies and never spends them',t=>{
  const {g,s,o}=setup('slotMachine');
  assert(g.award({gun:4,watch:1,wolfBell:1}));
  const [held,mounted,worn,spare]=s.pack.items.filter(i=>i.k==='gun');
  worn.durability=71;spare.durability=72;
  s.pack=I.mountWeapon(s.pack,mounted.id,'sling').pack;
  I.selectWeapon(s,s.pack,'gun',held.id);
  wh.seed(s,{gun:1,watch:1});
  assert.deepEqual(g.casinoItems('weapon').filter(i=>i.k==='gun').map(i=>i.id),[spare.id]);
  assert.deepEqual(g.casinoItems('art').map(i=>i.k),['watch']);
  assert.deepEqual(g.casinoItems('coins'),[]);
  const bet={type:'weapon',id:spare.id},key=signature(g,o,bet);
  I.selectWeapon(s,s.pack,'gun',spare.id);
  assert(g.playCasino(o,bet,key).error);
  I.selectWeapon(s,s.pack,'gun',held.id);
  t.mock.method(Math,'random',()=>.01);
  assert.equal(play(g,o,bet).code,'loss');
  assert.equal(s.bag.gun,3);
  assert(!s.pack.items.some(i=>i.id===spare.id));
  assert.equal(s.weaponId,held.id);assert.equal(I.mounted(s.pack,'sling').id,mounted.id);
  assert.equal(wh.count(s,'gun'),1);assert.equal(wh.count(s,'watch'),1);
  assert.equal(Game.create().own.bag.gun,3)
});

test('an exact pair refunds the same weapon and a later win keeps its identity, binding and coating',t=>{
  const {g,s,o}=setup('slotMachine');
  const weapon=find(s,'sword'),bet={type:'weapon',id:weapon.id};
  Object.assign(weapon,{durability:49,coating:3});
  s.raidBelt[2]='sword';s.raidCopies={sword:weapon.id};
  const before=structuredClone(s.pack);
  let roll=.5;
  t.mock.method(Math,'random',()=>roll);
  assert.equal(play(g,o,bet).code,'refund');
  assert.deepEqual(s.pack,before);
  roll=.81;
  const win=play(g,o,bet);
  assert.deepEqual(win.reels,['shell','shell','shell']);
  for(const state of [s,Game.create().own]){
    assert.deepEqual(find(state,'sword'),{...weapon,quality:1,durability:63});
    assert.equal(state.raidCopies.sword,weapon.id);
    assert.deepEqual(savedMachine(state).casinoLast.reels,win.reels);
    assert.equal(state.coins,100.13)
  }
});

test('a selected collectible pays out the specified accessory without teaching its recipe',t=>{
  const {g,s,o}=setup();
  assert(g.award({whale:2}));
  const [kept,staked]=g.casinoItems('art');
  t.mock.method(Math,'random',()=>13.5/37);
  const win=play(g,o,{type:'art',id:staked.id,pick:'dozen:1',target:'runShoes'});
  assert.equal(win.pending,false);
  for(const state of [s,Game.create().own]){
    assert.equal(state.bag.whale,1);assert.deepEqual(find(state,'whale'),kept);
    const shoes=find(state,'runShoes');
    assert.equal(shoes.quality,3);assert.deepEqual(shoes.affixes,win.rewards[0].affixes);
    assert(!World.knows(state,'runShoes'));assert.equal(state.coins,100.13)
  }
});

test('a full pack holds the complete jackpot at the machine through reload until one successful claim',t=>{
  const {g,s,o}=setup();
  assert(g.award({watch:1}));
  // The watch frees one cell. A matching accessory and plan need two.
  const capacity=[I.area(s.pack),I.pocket].reduce((sum,{w,h})=>sum+w*h,0);
  assert(g.award({med:capacity-I.cells(s.pack)}));
  t.mock.method(Math,'random',()=>.01);
  const win=play(g,o,{type:'art',id:find(s,'watch').id,pick:'zero',target:'runShoes'});
  assert(win.pending);assert.equal(win.rewards.length,2);
  assert(!s.bag.watch&&!s.bag.runShoes&&!s.bag.runShoesPlan);
  assert.deepEqual(o.casinoPending,win.rewards);
  const h=Game.create(),state=h.own,m=savedMachine(state);
  assert.deepEqual(m.casinoPending,win.rewards);
  assert.match(h.interaction(m).text,/领取奖励/);
  assert(h.playCasino(m,coins,signature(h,m,coins)).error);
  h.select('pick');assert(!h.work({...m,o:m}));
  assert(state.objects.includes(m));assert.equal(state.coins,100.13);
  assert(h.collectCasino(m).error);
  assert(!state.bag.runShoes&&!state.bag.runShoesPlan);
  assert(h.award({},{med:1}));
  h.guest=true;assert(h.collectCasino(m).error);h.guest=false;
  const blocked=t.mock.method(localStorage,'setItem',()=>{throw Error('quota')});
  assert.match(h.collectCasino(m).error,/存档/);
  blocked.mock.restore();
  assert(!state.bag.runShoes&&!state.bag.runShoesPlan);
  assert.deepEqual(m.casinoPending,win.rewards);
  assert(h.collectCasino(m).ok);
  assert(h.collectCasino(m).error);
  for(const check of [state,Game.create().own]){
    assert(!savedMachine(check).casinoPending);
    assert.equal(check.bag.runShoes,1);assert.equal(check.bag.runShoesPlan,1);
    assert.deepEqual(find(check,'runShoes').affixes,win.rewards[0].affixes);
    assert(I.valid(check.pack,check.bag))
  }
  assert(h.award({},{med:12}));
  h.select('pick');assert(h.work({...m,o:m}));
  assert(!state.objects.includes(m));assert(!h.nearCasino(m))
});

test('a failed save rolls back coins, inventory and the last displayed round',t=>{
  const {g,s,o}=setup();
  t.mock.method(Math,'random',()=>.01);
  play(g,o,coins);
  const previous=structuredClone(o.casinoLast),before=structuredClone(s.pack);
  t.mock.method(localStorage,'setItem',()=>{throw Error('quota')});
  const bet={type:'weapon',id:find(s,'sword').id,pick:'zero'};
  for(const stake of [coins,bet]){
    assert.match(g.playCasino(o,stake,signature(g,o,stake)).error,/存档/);
    assert.equal(s.coins,50.13);
    assert.deepEqual(o.casinoLast,previous);
    assert.deepEqual(s.pack,before);
    assert(I.valid(s.pack,s.bag))
  }
});
