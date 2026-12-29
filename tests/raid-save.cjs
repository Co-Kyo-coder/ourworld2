'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');

function client(){
  const t=tab(undefined,{seed:20891});
  t.g=t.ctx.Game.create(undefined,{resume:true});
  return t
}
function checkpoint(t){
  t.g.save();
  return JSON.parse(t.storage.get(t.ctx.Game.SAVE))
}
function resume(t,data){
  t.storage.set(t.ctx.Game.SAVE,JSON.stringify(data));
  return t.ctx.Game.create(undefined,{resume:true})
}
function suspended(){
  const a=client(),b=client(),{flush}=link(a,b);
  a.g.start(a.ctx.Maps[0]);flush();
  return {a,data:checkpoint(a),I:a.ctx.Inventory}
}
function oldSupplies(pack,n){
  const med=pack.items.find(i=>i.k==='med');
  delete med.durability;med.n=n;
  return pack
}

test('suspended personal finds migrate stacked supplies, worn gear and retired cargo independently',()=>{
  const {a,data,I}=suspended(),{run,coop}=data.expedition;
  data.bag={helmet:1};data.pack=I.insert(I.empty(),data.bag).pack;
  coop.bag={};coop.pack=I.empty();
  run.loot={med:2};
  run.pack=oldSupplies(I.insert(data.pack,{med:1}).pack,2);
  coop.loot={med:1,helmet:1,ingot:1};
  const guest=I.insert(coop.pack,{med:1,helmet:1}).pack;
  coop.cargo=oldSupplies(I.wear(guest,'head',guest.items.find(i=>i.k==='helmet').id).pack,1);
  coop.cargo.items.push({k:'ingot',n:1});
  coop.recovered=[{k:'ingot',n:1},{k:'repairKit',n:2}];
  const h=resume(a,data);
  assert.deepEqual({...h.run.loot},{med:2});
  assert.deepEqual({...h.coop.loot},{med:1,helmet:1});
  assert.deepEqual(Array.from(h.coop.recovered,i=>[i.k,i.n]),[['repairKit',1],['repairKit',1]]);
  assert(!h.run.recovered);
  assert(!h.run.pack.items.find(i=>i.k==='helmet').shared);
  const meds=[...h.run.pack.items,...h.coop.cargo.items].filter(i=>i.k==='med');
  assert.equal(meds.length,3);assert(meds.every(i=>i.durability&&i.shared));
  assert(h.coop.cargo.gearShared.head);
  assert.equal(new Set([...meds.map(i=>i.shared),h.coop.cargo.gearShared.head]).size,4);
  assert(I.valid(h.coop.cargo,h.coop.loot));
  assert(!h.run.drops.length)
});

test('old mirrored checkpoints keep credited items and split their ledgers on the first resume',()=>{
  const {a,data,I}=suspended(),{run,coop}=data.expedition;
  delete coop.loot;delete coop.knifeLoot;
  data.bag={};data.pack=I.empty();coop.bag={};coop.pack=I.empty();
  run.loot={med:2,knife:3};
  run.pack=oldSupplies(I.insert(I.empty(),{med:1,knife:3}).pack,2);
  const key=I.stackKey(run.pack.items.find(i=>i.k==='knife'));
  run.knifeLoot={[key]:3};run.recovered=[{k:'wood',n:2}];
  coop.cargo=I.copy(run.pack);
  const h=resume(a,data);
  assert(I.valid(h.run.pack,h.run.loot));assert(I.valid(h.coop.cargo,h.coop.loot));
  assert.equal(h.coop.loot.med,2);assert.equal(h.coop.knifeLoot[key],3);
  assert.equal(h.coop.recovered[0].n,2);
  assert.notEqual(h.coop.loot,h.run.loot);assert.notEqual(h.coop.knifeLoot,h.run.knifeLoot);
  assert.notEqual(h.coop.recovered[0],h.run.recovered[0]);
  h.coop.loot={};h.coop.knifeLoot={};h.coop.cargo=I.empty();h.coop.recovered=[];
  h.save();
  const again=a.ctx.Game.create(undefined,{resume:true});
  assert.deepEqual({...again.coop.loot},{});
  assert.deepEqual({...again.run.loot},{med:2,knife:3});
  assert.equal(again.coop.recovered.length,0);assert.equal(again.run.recovered.length,1)
});

test('each local timeout delivers only that player’s balloon cargo, exactly once',()=>{
  const a=client(),b=client(),h=a.g,v=b.g;
  for(const g of [h,v])assert(g.award({balloon:1}));
  const {flush}=link(a,b);
  h.start(a.ctx.Maps[0]);flush();
  const chest=h.w.objects.find(o=>o.kind==='container');
  chest.loot={gun:1,helmet:1};
  for(const p of [h.p,h.peer,v.p])Object.assign(p,{x:chest.x,z:chest.z+1,y:h.w.floor(chest.x,chest.z+1)});
  h.interact();v.interact();flush();
  for(const [g,p,k] of [[h,h.p,'gun'],[v,h.peer,'helmet']]){
    const {key,rev,grid}=g.container,id=grid.items.find(i=>i.k===k).id;
    g.takeLoot({key,rev,id,k,n:1,quick:true});flush();
    Object.assign(p,{x:h.w.map.spawn[0],z:h.w.map.spawn[1]});
    const find=k=>g.pack().items.find(i=>i.k===k);
    g.bagOp({action:'field',k:'balloon',id:find('balloon').id,target:find(k).id,good:k,n:1});flush()
  }
  for(const [t,k] of [[a,'gun'],[b,'helmet']]){
    const data=checkpoint(t),trip=data.expedition;
    assert.deepEqual(trip.run.recovered.map(i=>i.k),[k]);
    if(t===a)assert.deepEqual(trip.coop.recovered.map(i=>i.k),['helmet']);
    trip.until=Date.now()-1;
    const g=resume(t,data);
    assert(g.expiredRaid&&!g.run);
    for(const after of [g,t.ctx.Game.create(undefined,{resume:true})]){
      const deliveries=after.own.drops.filter(d=>d.delivery);
      assert.equal(deliveries.length,1);assert.deepEqual({...deliveries[0].loot},{[k]:1});
      assert.equal(deliveries[0].durability,trip.run.recovered[0].durability)
    }
  }
});
