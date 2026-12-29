'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const {tab,link}=require('./coop-fixture.cjs');
const wh=require('./warehouse-fixture.cjs');
const map={...require('../maps/01-snowpost.json'),enemies:[]};
require('../src/pack-ui.js');

function tick(g,n=120){for(let j=0;j<n;j++)g.tick(1/60,{})}
const make=(g,recipe)=>assert(g.award({dish:1},{},false,{dish:{recipe}}));
const serving=(g,recipe)=>g.pack().items.find(i=>i.dish?.recipe===recipe);
function eat(g,recipe){
  const item=recipe==='bread'?g.pack().items.find(i=>i.k==='bread'):serving(g,recipe);
  assert(g.bagOp({action:'eat',id:item.id}));tick(g)
}

test('every recipe has distinct effects, even after varying quality and seasoning',()=>{
  const seen=new Map();
  for(const recipe of Cooking.ids){
    const options=Cooking.spices.filter(k=>Cooking.spiceBuff(recipe,k));
    const mixes=options.reduce((sets,k)=>sets.concat(sets.map(list=>[...list,k])),[[]]);
    for(const quality of recipe==='bread'?[0]:[0,1,2])for(const spices of mixes){
      const stats=Cooking.bonusText(Cooking.bonus({recipe,quality,spices}));
      assert(stats);
      const other=seen.get(stats);
      assert(!other||other===recipe,recipe+' and '+other+' share '+stats);
      seen.set(stats,recipe)
    }
  }
});

test('every seasoned dish and plain bread replace each other as one complete effect across saves',()=>{
  let g=island();
  for(const recipe of Cooking.ids.filter(id=>id!=='bread')){
    const dish={recipe,quality:2,score:100,spices:[...Cooking.spices]};
    assert(g.award({dish:1},{},false,{dish}));
    eat(g,recipe);
    g=Game.create();
    assert.deepEqual(World.activeFood(g.own),dish);
    assert.equal(g.own.breadBuff,undefined);
    assert.deepEqual(World.foodBonus(g.own),Cooking.bonus(dish));
    assert(g.award({bread:1}));
    eat(g,'bread');
    g=Game.create();
    assert.equal(World.activeFood(g.own).recipe,'bread');
    assert.equal(g.own.dishBuff,undefined);
    assert.deepEqual(World.foodBonus(g.own),{energy:20,hp:0,mana:0,regen:0,damage:0})
  }
});

test('only known cooked recipes can enter inventory, storage and saved food effects',()=>{
  const g=island();
  for(const recipe of Cooking.ids.filter(k=>k!=='bread')){
    const dish={recipe},p=Inventory.insert(Inventory.empty(),{dish:1},{dish}).pack;
    assert(Inventory.valid(p));assert.deepEqual(p.items[0].dish,dish);
    assert.equal(Inventory.spec.dish.max,1);
    const copy=Inventory.copy(p);copy.items[0].dish.recipe='unknown';
    assert(!Inventory.valid(copy));assert(Inventory.valid(p));
    const transfer=Inventory.transfer(p,Inventory.storeGrid(),{id:1,k:'dish',n:1,quick:true,dish:{recipe:'forged'}});
    assert.deepEqual(transfer.pack.items[0].dish,dish);
    assert(Inventory.valid(transfer.pack,{dish:1},true))
  }
  for(const dish of [undefined,{}, {recipe:'unknown'}, {recipe:'bread'}, {recipe:'pudding',hp:999},
    {recipe:'noodles',score:-1},{recipe:'noodles',score:100},{recipe:'noodles',score:54.5},
    {recipe:'noodles',quality:2,score:101},{recipe:'noodles',quality:1,score:40}]){
    assert(Inventory.insert(g.pack(),{dish:1},{dish}).error);
    assert(Inventory.quickInsert(g.pack(),'dish',1,undefined,false,{dish}).error);
    if(dish)assert.throws(()=>Game.decode({...structuredClone(g.own),dishBuff:dish}))
  }
  assert.throws(()=>Game.decode({...structuredClone(g.own),breadBuff:true,dishBuff:{recipe:'blueberryToast'}}))
});

test('a dish retains its recipe on pocket moves, storage, dropped piles, reloading and retrieval',()=>{
  const g=island();
  make(g,'strawberryJam');make(g,'blueberryJam');
  const first=serving(g,'strawberryJam');
  assert(g.bagOp({action:'quickMove',id:first.id,k:'dish'}));
  assert(serving(g,'strawberryJam').pocket);
  assert(wh.move(g,{id:first.id}));
  assert(g.bagOp({action:'leave',id:serving(g,'blueberryJam').id,k:'dish'}));
  const h=Game.create();
  assert.equal(h.own.drops[0].dish.recipe,'blueberryJam');
  assert(h.useNearby());
  assert(!h.own.drops.length);
  assert(serving(h,'blueberryJam'));
  assert(wh.move(h,{k:'dish'}));
  assert(serving(h,'strawberryJam'));
  assert(Inventory.valid(h.pack(),h.own.bag))
});

test('right-click and a saved shortcut eat the selected recipe, never a different serving',()=>{
  const g=island(),events={};
  make(g,'blueberryToast');make(g,'strawberryToast');
  const panel={addEventListener:(k,f)=>events[k]=f,classList:{contains:()=>true},querySelector:q=>q==='.pack-grid'?{}:null};
  function bar(g){
    global.addEventListener=()=>{};
    const ui=PackUI(g,panel,{notice(){},render(){},btn:(s,c)=>s+' '+c,esc:x=>x,ico:x=>'['+x+']'});
    delete global.addEventListener;ui.reset();return ui
  }
  function click(dataset,event='click'){
    const target={dataset,closest:q=>q==='[data-belt]'&&!dataset.belt?null:target};
    events[event]({preventDefault(){},stopPropagation(){},target})
  }
  const ui=bar(g),id=serving(g,'strawberryToast').id;
  click({object:id,zone:'main',source:'main'});
  assert.match(ui.view(),/草莓酱吐司/);
  click({belt:'1'});
  const h=Game.create(),restored=bar(h);
  assert.equal(h.own.raidCopies.dish,id);
  assert.match(restored.beltHTML(true),/草莓酱吐司/);
  assert(restored.slot('1'));tick(h);
  assert.equal(h.own.dishBuff.recipe,'strawberryToast');
  assert(!restored.slot('1'));
  assert(!h.p.itemUse);
  click({object:serving(h,'blueberryToast').id,zone:'main',source:'main'});
  assert.match(restored.view(),/吃完后将替换「草莓酱吐司」的增益/);
  click({object:serving(h,'blueberryToast').id,zone:'main',source:'main'},'contextmenu');
  tick(h);
  assert.equal(h.own.dishBuff.recipe,'blueberryToast');
  assert.equal(h.own.bag.dish,0)
});

test('food replaces the previous effect on completion, clamps caps and ends on death',()=>{
  const g=island(),s=g.own;
  for(const id of ['strawberryToast','blueberryToast','pudding','pudding','cheeseToast'])make(g,id);
  assert(g.award({bread:1}));eat(g,'bread');
  const eatBerry=()=>g.bagOp({action:'eat',id:serving(g,'strawberryToast').id});
  assert(eatBerry());tick(g,119);g.cancelItemUse();
  assert(World.hasBread(s));assert(!s.dishBuff);
  eat(g,'blueberryToast');tick(g,90);
  assert.equal(g.p.mana,105);assert.equal(g.p.energy,120);
  assert(!World.hasBread(s));
  eat(g,'pudding');
  assert.equal(g.p.maxHp,105);assert.equal(g.p.mana,100);assert.equal(g.p.energy,115);
  g.p.energy=0;tick(g,60);assert(Math.abs(g.p.energy-18.9)<1e-5);
  assert(!g.bagOp({action:'eat',id:serving(g,'pudding').id}));
  assert(serving(g,'pudding'));
  eat(g,'cheeseToast');
  assert.equal(g.p.maxHp,100);
  assert.equal(World.foodBonus(s).damage,2);
  assert.equal(WeaponDamage.spellDamage(100,0,g.pack(),s),102);
  assert.equal(WeaponDamage.ranged('bow',0,g.pack(),false,s).bonus,2);
  assert.equal(WeaponDamage.melee('saber',0,g.pack(),0,{power:1},s),37);
  assert(WeaponDamage.describe('saber',{profile:s,pack:g.pack()}).bonuses.includes('料理攻击力 +2%'));
  const h=Game.create();
  assert.equal(h.own.dishBuff.recipe,'cheeseToast');
  h.start(map);h.p.hp=1;Combat.poison(h.p);tick(h,65);
  assert(!h.run&&!h.own.dishBuff);assert.equal(h.p.energy,100);
  assert(!Game.create().own.dishBuff)
});

test('changing only the seasoning updates a guest’s active meal and saved bonus',()=>{
  const a=tab(undefined,{maps:[map]}),b=tab(undefined,{maps:[map]}),h=a.g,v=b.g;
  make(v,'tomatoNoodles');eat(v,'tomatoNoodles');
  assert(v.award({dish:1},{},false,{dish:{recipe:'tomatoNoodles',spices:['starAnise']}}));
  const {host,guest,flush}=link(a,b);
  h.start(map);flush();
  assert.equal(h.peer.maxHp,108);
  v.bagOp({action:'eat',id:serving(v,'tomatoNoodles').id});flush();
  for(let i=0;i<60;i++){
    guest(.06,{});flush();h.tick(.06,{});host(.06,{});flush()
  }
  assert.equal(h.peer.maxHp,112);assert.equal(v.own.dishBuff.spices[0],'starAnise');
  h.finish(true,'安全撤离');flush();
  assert.equal(b.ctx.Game.create().own.dishBuff.spices[0],'starAnise')
});

test('a guest brings a dish, switches to the correct serving and keeps it through extraction',()=>{
  const a=tab(undefined,{maps:[map]}),b=tab(undefined,{maps:[map]}),h=a.g,v=b.g;
  for(const recipe of ['strawberryToast','blueberryToast','pudding'])make(v,recipe);
  eat(v,'strawberryToast');
  const {host,guest,flush}=link(a,b);
  h.start(map);flush();
  assert.equal(h.peer.maxHp,105);assert.equal(h.p.maxHp,100);
  v.bagOp({action:'eat',id:serving(v,'blueberryToast').id});flush();
  for(let i=0;i<60;i++){
    guest(.06,{});flush();h.tick(.06,{});host(.06,{});flush()
  }
  assert.equal(h.coop.dishBuff.recipe,'blueberryToast');
  assert.equal(v.own.dishBuff.recipe,'blueberryToast');
  assert.equal(h.peer.maxHp,100);assert.equal(h.peer.mana,105);
  assert.equal(v.own.bag.dish,1);
  assert(!h.own.dishBuff);assert(serving(v,'pudding'));
  h.finish(true,'安全撤离');flush();
  const resumed=b.ctx.Game.create();
  assert.equal(resumed.own.dishBuff.recipe,'blueberryToast');
  assert.equal(resumed.p.mana,105);assert(serving(resumed,'pudding'))
});

test('a visitor has full meal-adjusted vitals on arrival and after returning with a different meal',()=>{
  const a=tab(undefined,{maps:[map]}),b=tab(undefined,{maps:[map]}),h=a.g,v=b.g;
  assert(v.award({dish:1},{},false,{dish:{recipe:'applePie',spices:['clove']}}));
  make(v,'tomatoNoodles');eat(v,'applePie');
  const {host,guest,flush}=link(a,b);
  function step(n){
    for(let i=0;i<n;i++){
      guest(.06,{});flush();h.tick(.06,{});host(.06,{});flush()
    }
  }
  const vitals=p=>[p.maxHp,p.hp,p.energy,p.mana];
  assert.deepEqual(vitals(h.peer),[106,106,118,104]);
  step(4);
  assert.deepEqual(vitals(v.p),[106,106,118,104]);
  // Inventory updates use the same packet as arrival and must not heal or refill.
  Object.assign(h.peer,{hp:90,energy:61,mana:70});
  v.share();flush();
  assert.deepEqual(vitals(h.peer),[106,90,61,70]);
  h.start(map);flush();
  v.bagOp({action:'eat',id:serving(v,'tomatoNoodles').id});flush();
  step(40);
  assert.deepEqual(vitals(h.peer),[108,106,115,100]);
  h.finish(true,'安全撤离');flush();
  assert.deepEqual(vitals(h.peer),[108,108,115,100]);
  step(4);
  assert.deepEqual(vitals(v.p),[108,108,115,100]);
  assert.equal(v.own.dishBuff.recipe,'tomatoNoodles');
  assert.deepEqual(vitals(h.p),[100,100,100,100])
});
