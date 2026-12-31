'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');

function expedition(mode='p2p',give={}){
  const a=tab(undefined,{seed:7}),b=tab(undefined,{seed:9}),h=a.g,v=b.g;
  if(Object.keys(give).length)assert(v.award(give));
  for(const client of [a,b]){
    const {g,net,ctx}=client;
    client.packets=[];
    client.tick=ctx.Coop(g,{state:{room:{mode}},start:(...args)=>net.start(...args),
      send:m=>{net.send(m);client.packets.push(JSON.parse(client.wire.at(-1)))},
      act:action=>client.action=action})
  }
  const pair=link(a,b);
  assert.equal(packet(a,'owner').protocol,28);
  assert.equal(packet(b,'ready').protocol,28);
  h.start(a.ctx.Maps[0]);pair.flush();h.run.c.enemies=[];
  pair.host(.06,{});pair.flush();
  return {a,b,h,v,...pair}
}
const packet=(t,type)=>t.packets.findLast(m=>m.type===type);
const item=(g,k)=>g.pack().items.find(i=>i.k===k);
const count=(g,k)=>g.pack().items.reduce((n,i)=>n+(i.k===k?i.n:0),0);
function open({h,v,flush},goods){
  const box=h.w.objects.find(o=>o.kind==='container'&&!o.needs&&!o.alarm&&o.y===0);
  box.loot=goods;
  for(const p of [h.p,h.peer,v.p])Object.assign(p,{x:box.x,z:box.z+1,y:0});
  h.useNearby();v.useNearby();flush();
  for(const g of [h,v])assert.deepEqual({...g.container.goods},goods);
  return box
}
function take(g,k,n){
  const {key,rev,grid}=g.container,i=grid.items.find(i=>i.k===k);
  g.takeLoot({action:'take',key,rev,id:i.id,k,n:n??i.n,quick:true})
}
function bulk(g){
  const {key,rev,grid}=g.container;
  g.takeLoot({action:'bulk',put:false,stack:false,key,rev,ids:grid.items.map(i=>i.id)})
}
function leave(g,k,n){
  g.bagOp({action:'leave',k,id:item(g,k).id,n})
}
function balloon(g,k,n){
  g.bagOp({action:'field',id:item(g,'balloon').id,k:'balloon',target:item(g,k).id,good:k,n})
}

for(const mode of ['p2p','relay'])test(mode+' simultaneous requests, bulk pickup, floor changes and extraction keep one copy',()=>{
  const pair=expedition(mode),{a,b,h,v,flush,host}=pair;
  open(pair,{gun:1,knife:3,wood:2});
  take(v,'gun'); // Request in flight when the host takes the only gun.
  take(h,'gun');flush();
  assert.equal(count(h,'gun'),1);assert.equal(count(v,'gun'),0);
  assert.deepEqual(packet(a,'contents').loot,{});
  assert.deepEqual({...v.container.goods},{knife:3,wood:2});
  bulk(v);flush();
  const expected={knife:3,wood:2};
  assert.deepEqual({...h.run.loot},{gun:1});
  assert.deepEqual({...h.coop.loot},expected);
  assert.deepEqual(packet(a,'contents').loot,expected);
  assert.equal(Object.values(v.run.knifeLoot)[0],3);
  assert.deepEqual({...h.run.knifeLoot},{});
  for(const below of [true,false]){
    h.changeFloor(below);host(.08,{});flush();
    const frame=packet(a,'frame');
    assert(frame.full);assert.equal(v.run.below,below);
    assert.deepEqual(frame.run.loot,expected);
    assert.deepEqual(frame.run.knifeLoot,{...h.coop.knifeLoot});
    assert.deepEqual({...v.run.loot},expected);
    assert.deepEqual(structuredClone(v.pack()),structuredClone(h.coop.cargo));
    assert.equal(count(v,'gun'),0);assert.equal(count(h,'knife'),0)
  }
  h.finish(true,'撤离');flush();
  const end=packet(a,'end');
  assert.deepEqual(end.loot,expected);
  assert.deepEqual({...v.own.log[0].loot},expected);
  assert.deepEqual({...h.own.log[0].loot},{gun:1});
  assert.equal(v.own.bag.wood,16);assert.equal(h.own.bag.wood,14);
  assert.equal(count(v,'gun'),0);assert.equal(count(h,'knife'),0);
  b.net.receive(structuredClone(end)); // A replay cannot settle the trip again.
  assert.equal(v.own.log.length,1);assert.equal(count(v,'knife'),3);
  h.start(a.ctx.Maps[0]);flush();host(.06,{});flush();
  b.net.receive(structuredClone(end));
  assert.equal(v.own.log.length,1);
  assert.deepEqual({...v.run.loot},{});assert.deepEqual({...h.run.loot},{});
  assert.deepEqual({...v.run.knifeLoot},{});assert.equal(count(v,'knife'),3)
});

test('a guest pickup spent before the next sparse frame cannot leave an extra item on screen',()=>{
  const pair=expedition('p2p',{vigor:1}),{h,v,host,flush}=pair;
  const before=JSON.stringify(v.pack());
  open(pair,{vigor:1});
  take(v,'vigor');flush();
  assert.equal(count(v,'vigor'),2);
  h.peer.energy=1;
  v.bagOp({action:'drink',k:'vigor',id:item(v,'vigor').id});flush();
  assert.equal(JSON.stringify(h.coop.cargo),before);
  host(.06,{});flush();
  assert.equal(JSON.stringify(v.pack()),before);
  assert.equal(v.own.bag.vigor,0);assert.equal(v.run.loot.vigor,1);
  assert(!h.run.loot.vigor);assert(!h.own.bag.vigor);
  h.finish(true,'撤离');flush();
  assert.equal(v.own.bag.vigor,1);assert.equal(count(v,'vigor'),1)
});

test('extraction contains the last deposit and pickup even without an intervening frame or reply',()=>{
  const pair=expedition(),{a,b,h,v,flush}=pair;
  open(pair,{core:1});take(v,'core');flush();
  leave(v,'wood',4);
  while(b.wire.length)a.net.receive(JSON.parse(b.wire.shift()));
  assert.equal(h.coop.bag.wood,10);
  assert.equal(v.own.bag.wood,14);
  a.wire.length=0;
  h.finish(true,'撤离');flush();
  assert.equal(v.own.bag.wood,10);assert.equal(count(v,'wood'),10);
  assert.equal(h.own.bag.wood,14);
  assert.deepEqual({...v.own.log[0].loot},{core:1});
  assert.equal(v.own.bag.core,1);assert(!h.own.bag.core);
  assert(!v.own.drops.some(d=>d.loot.core))
});

for(const success of [false,true])test('only the sender receives secured goods after a reconnect and '+(success?'extraction':'wipe'),()=>{
  const pair=expedition(),{a,b,h,v,host,flush}=pair;
  open(pair,{balloon:2,core:1,pass:1});
  take(h,'balloon',1);take(h,'core');flush();
  bulk(v);flush();
  h.closeSearch();v.closeSearch();flush();
  const [x,z]=h.w.map.spawn;
  for(const p of [h.p,h.peer,v.p])Object.assign(p,{x,z,y:0});
  balloon(h,'core',1);balloon(v,'pass',1);
  while(b.wire.length)a.net.receive(JSON.parse(b.wire.shift()));
  assert.equal(h.run.recovered[0].k,'core');
  assert.deepEqual(packet(a,'loadout').recovered,[{k:'pass',n:1}]);
  a.wire.length=0; // The guest missed the balloon response.
  for(const away of [true,false]){
    for(const [t,role] of [[a,'host'],[b,'guest']])
      t.net.state({online:true,requests:[],visits:[],room:{role,peer:{name:'partner'},away,remaining:180000}});
    flush()
  }
  assert.equal(packet(a,'resume').protocol,28);
  assert.deepEqual(packet(a,'resume').recovered,[{k:'pass',n:1}]);
  host(.06,{});flush();
  assert.deepEqual(structuredClone(v.run.recovered),[{k:'pass',n:1}]);
  assert.deepEqual(packet(a,'frame').run.recovered,[{k:'pass',n:1}]);
  h.finish(success,'结束');flush();
  assert.deepEqual(packet(a,'end').recovered,[{k:'pass',n:1}]);
  b.net.receive(structuredClone(packet(a,'end')));
  for(const [g,k] of [[h,'core'],[v,'pass']]){
    const deliveries=g.own.drops.filter(d=>d.delivery);
    assert.equal(deliveries.length,1);
    assert.deepEqual({...deliveries[0].loot},{[k]:1});
    assert(!g.own.bag.core&&!g.own.bag.pass&&!g.own.bag.balloon);
    assert.equal(g.own.log.length,1);
    assert(!g.own.log[0].loot.core&&!g.own.log[0].loot.pass)
  }
});

test('a host without separate offhand spells cannot replace a guest pack on reconnect',()=>{
  const {b,v}=expedition(),before=JSON.stringify(v.pack());
  b.net.receive({type:'resume',protocol:27,pack:b.ctx.Inventory.empty('none'),base:b.ctx.Inventory.empty('none')});
  assert.equal(b.action,'leave');
  assert.equal(JSON.stringify(v.pack()),before)
});
