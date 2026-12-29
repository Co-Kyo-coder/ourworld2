'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const wh=require('./warehouse-fixture.cjs');
const {tab,link}=require('./coop-fixture.cjs');
const map={...require('../maps/01-snowpost.json'),enemies:[]};
require('../src/pack-ui.js');

const tick=(g,n)=>{for(let i=0;i<n;i++)g.tick(1/60,{})};
const item=g=>g.pack().items.find(i=>i.k==='bread');

test('bread is cooked through the kitchen, outside the workshop, shop, starter kit and loot pool',()=>{
  const g=island();
  assert.equal(World.db.bread,'烤面包');
  assert.deepEqual(Cooking.recipes.bread.steps,['knead','bake']);
  assert.equal(Inventory.spec.bread.group,'food');
  assert.match(Inventory.spec.bread.description,/体力上限增加 20 点，持续到死亡/);
  assert(!g.own.bag.bread&&!item(g));
  for(const table of [World.shop,World.fieldGoods,World.recipes,World.plans])assert(!table.bread);
  assert(!World.expeditionLoot.has('bread'));
  assert(!World.potions.includes('bread'));
  assert(World.supplies.includes('bread'))
});

test('eating from a shortcut spends one loaf, grants a bonus only on completion and cannot stack',()=>{
  const g=island(),s=g.own;
  assert(g.award({bread:3}));
  const id=item(g).id,base=World.maxEnergy(g.pack(),s);
  s.raidBelt[0]='bread';
  const events={},panel={addEventListener:(k,fn)=>events[k]=fn,classList:{contains:()=>true},querySelector:q=>q==='.pack-grid'?{}:null};
  global.addEventListener=()=>{};
  const ui=PackUI(g,panel,{notice(){},render(){},btn:(text,cmd)=>text+' '+cmd,esc:x=>x,ico:x=>x});
  delete global.addEventListener;
  ui.reset();
  assert(!g.bagOp({action:'drink',id}));
  assert(!g.bagOp({action:'eat',id:g.salveItem().id}));
  assert(ui.slot('1'));
  assert.equal(g.p.itemUse.k,'bread');
  assert(!ui.slot('1'));
  tick(g,119);
  assert(!World.hasBread(s));
  assert.equal(s.bag.bread,2);
  g.cancelItemUse();
  tick(g,2);
  assert(!World.hasBread(s));
  events.click({preventDefault(){},stopPropagation(){},target:{closest:()=>({dataset:{object:id},closest:()=>({dataset:{zone:'main'}})})}});
  assert.match(ui.view(),/食用 pack:eat/);
  ui.command('eat');
  tick(g,120);
  assert(!g.p.itemUse&&World.hasBread(s));
  assert.equal(World.maxEnergy(g.pack(),s),base+20);
  assert(!ui.slot('1'));
  assert.equal(s.bag.bread,1);
  assert.equal(item(g).n,1);
  assert(Inventory.valid(g.pack(),s.bag))
});

test('eating directly from storage takes a single loaf and checks the active effect before spending',()=>{
  const g=island(),s=g.own;
  wh.seed(s,{bread:3});
  const o=wh.open(g);
  const eat=()=>g.takeLoot({action:'consume',key:g.container.key,rev:g.container.rev,
    from:0,to:-1,id:o.grid.items.find(i=>i.k==='bread').id,k:'bread',n:3});
  assert.equal(eat(),1);
  tick(g,120);
  assert(World.hasBread(s));
  assert(!eat());
  assert.equal(wh.count(s,'bread'),2);
  assert(!s.bag.bread)
});

test('the extra energy cap survives saving, travel and extraction and ends on lethal damage',()=>{
  const g=island();
  assert(g.award({bread:1}));
  assert(g.bagOp({action:'eat',id:item(g).id}));
  tick(g,200);
  assert.equal(g.p.energy,120);
  const loaded=Game.create();
  assert.equal(loaded.p.energy,120);
  loaded.start(map);
  assert.equal(loaded.p.energy,120);
  loaded.p.energy=101;tick(loaded,80);
  assert.equal(loaded.p.energy,120);
  loaded.finish(true,'安全撤离');
  assert.equal(loaded.p.energy,120);
  loaded.start(map);
  loaded.p.hp=1;
  Combat.poison(loaded.p);tick(loaded,65);
  assert(!loaded.run&&!World.hasBread(loaded.own));
  assert.equal(loaded.p.energy,100);
  assert(!World.hasBread(Game.create().own))
});

test('the host tracks each meal separately, including a guest eating and being revived',()=>{
  const a=tab(undefined,{maps:[map]}),b=tab(undefined,{maps:[map]}),h=a.g,v=b.g;
  for(const g of [h,v])assert(g.award({bread:1}));
  assert(h.bagOp({action:'eat',id:item(h).id}));tick(h,120);
  const {host,guest,flush}=link(a,b);
  h.start(map);flush();
  assert.equal(h.p.energy,120);assert.equal(h.peer.energy,100);
  v.bagOp({action:'eat',id:item(v).id});flush();
  function step(n){
    for(let i=0;i<n;i++){
      guest(.06,{});flush();h.tick(.06,{});host(.06,{});flush()
    }
  }
  step(55);
  assert.equal(h.peer.energy,120);
  assert(World.hasBread(v.own)&&World.hasBread(h.coop));
  assert.equal(v.own.bag.bread,0);
  h.peer.hp=0;step(2);
  assert(!World.hasBread(h.coop)&&!World.hasBread(v.own));
  assert.equal(h.peer.energy,100);
  assert(World.hasBread(h.own));
  h.useNearby();assert(h.peer.hp>0);
  h.finish(true,'安全撤离');flush();
  assert(World.hasBread(h.own)&&!World.hasBread(v.own));
  assert.equal(h.p.energy,120);assert.equal(v.p.energy,100)
});

test('a guest brings a saved meal into a new party and keeps it on a safe return',()=>{
  const a=tab(undefined,{maps:[map]}),b=tab(undefined,{maps:[map]}),h=a.g,v=b.g;
  assert(v.award({bread:1}));
  assert(v.bagOp({action:'eat',id:item(v).id}));tick(v,120);
  const {flush}=link(a,b);
  h.start(map);flush();
  assert.equal(h.peer.energy,120);
  assert.equal(h.p.energy,100);
  h.finish(true,'安全撤离');flush();
  assert.equal(v.p.energy,120);
  assert.equal(b.ctx.Game.create().p.energy,120)
});
