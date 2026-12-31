'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');

function client(storage){
  const t=tab(storage);
  t.g=t.ctx.Game.create(undefined,{resume:true});
  t.net.act=()=>{};
  return t
}
function atCreel(g){
  const box=g.w.objects.find(o=>o.model==='creel');
  for(const p of [g.p,g.peer].filter(Boolean))Object.assign(p,{x:box.x,z:box.z,y:box.y});
  assert.equal(g.find(),box)
}
function transfer(g,{id,k},action='take'){
  const {key,rev}=g.container;
  return {action,key,rev,id,k,n:1,quick:true}
}
const size=({k,mm,g})=>[k,mm,g];
const catches=g=>Array.from(g.container.grid.items,i=>[i.id,...size(i)]);

test('both players see the same measured catch after reopening and a host reload, and only one can take it',()=>{
  const a=client(),b=client(),first=link(a,b),v=b.g;
  b.ctx.Fish.roll=()=>assert.fail('guest rolled a catch');
  a.g.start(a.ctx.Maps[1]);first.flush();a.g.run.c.enemies=[];
  atCreel(a.g);
  first.host(.1,{});first.flush();
  a.g.interact();v.interact();first.flush();
  const original=catches(a.g);
  assert(original.length);
  for(const i of a.g.container.grid.items)assert(a.ctx.Fish.valid(i.k,i),i.k);
  assert.deepEqual(catches(v),original);
  a.ctx.Fish.roll=()=>assert.fail('reopening rolled a new catch');
  a.g.closeSearch();v.closeSearch();
  a.g.interact();v.interact();first.flush();
  assert.deepEqual(catches(a.g),original);
  assert.deepEqual(catches(v),original);

  a.net.state({online:false,room:null,requests:[],visits:[]});
  b.net.state({online:true,room:{role:'guest',peer:{name:'partner'},away:true,remaining:180000},requests:[],visits:[]});
  const next=client(a.storage),h=next.g,{host,guest,flush}=link(next,b);
  host(.1,{});flush();guest(.1,{});flush();
  assert(h.run&&v.run&&!h.reconnect&&!v.reconnect);
  h.interact();v.interact();flush();
  assert.deepEqual(catches(h),original);
  assert.deepEqual(catches(v),original);
  const item=v.container.grid.items[0],stale=transfer(h,item);
  v.takeLoot(transfer(v,item));flush();
  assert(!h.takeLoot(stale));
  for(const g of [h,v])assert.deepEqual(catches(g),original.slice(1));
  assert.deepEqual({...h.run.loot},{});
  assert.deepEqual({...h.coop.loot},{[item.k]:1});
  assert.deepEqual({...v.run.loot},{[item.k]:1});
  h.finish(true,'安全撤离');flush();
  const home=b.ctx.Game.create();
  assert(!h.own.bag[item.k]);
  assert.equal(home.own.bag[item.k],1);
  assert.deepEqual(size(home.pack().items.find(i=>i.k===item.k)),size(item))
});

test('stage-one expeditions keep higher-stage personal gear through deposits, reloads and manual drops',()=>{
  const {g,ctx}=client(),k='goldElixir',copy=ctx.Inventory.rollAccessory(k,4);
  assert(g.award({[k]:1},{},false,copy));
  g.start(ctx.Maps[1]);
  assert(ctx.Inventory.spec[k].stage>g.w.map.stage);
  atCreel(g);g.interact();
  assert(!g.container.goods[k]);
  assert(g.takeLoot(transfer(g,g.pack().items.find(i=>i.k===k),'put')));
  assert(g.save());
  const h=ctx.Game.create(undefined,{resume:true});
  h.interact();
  assert.equal(h.container.goods[k],1);
  assert(h.takeLoot(transfer(h,h.container.grid.items.find(i=>i.k===k))));
  const recovered=h.pack().items.find(i=>i.k===k);
  assert.equal(recovered.quality,4);
  assert.deepEqual(recovered.affixes,copy.affixes);
  assert(!h.run.loot[k]&&!recovered.shared);
  assert.equal(h.own.bag[k],1);
  h.closeSearch();
  assert(h.bagOp({action:'leave',k,id:recovered.id,n:1}));
  const pile=h.run.drops.find(d=>d.loot[k]);
  assert(pile.manual);
  Object.assign(h.p,{x:pile.x,z:pile.z,y:pile.y});
  assert(h.useNearby());
  assert.deepEqual(h.pack().items.find(i=>i.k===k).affixes,copy.affixes);
  assert(!h.run.loot[k]);
  assert.equal(h.own.bag[k],1)
});
