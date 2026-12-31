'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');

const parcels=s=>s.drops.filter(d=>d.parcel===true);
function visit(){
  const a=tab(undefined,{seed:7}),b=tab(undefined,{seed:9}),h=a.g,v=b.g;
  v.menu=page=>{v.paused=page==='result'};
  const {host,flush}=link(a,b);
  const depart=()=>h.start(a.ctx.Maps[0]);
  function recover(goods){
    depart();flush();
    assert(h.run&&v.run);
    h.run.c.enemies=[];host(.06,{});flush();
    const box=h.w.objects.find(o=>o.kind==='container'&&!o.needs&&!o.alarm&&o.y===0);
    box.loot=goods;
    for(const p of [h.peer,v.p])Object.assign(p,{x:box.x,z:box.z+1,y:0});
    v.useNearby();flush();
    assert.deepEqual({...v.container.goods},goods);
    takeAll(v);flush();
    h.finish(true,'安全撤离');flush();
    assert(v.paused&&!v.run&&!h.run);
    assert.deepEqual({...v.own.log[0].loot},goods);
    assert.equal(v.returnCargo?.count,Object.values(goods).reduce((n,m)=>n+m,0))
  }
  return {a,b,h,v,depart,recover,flush}
}
function takeAll(g){
  const {key,rev,grid}=g.container;
  g.takeLoot({action:'bulk',put:false,stack:false,key,rev,ids:grid.items.map(i=>i.id)})
}

test('two guest extractions mail separate parcels and update the host before the next departure',()=>{
  const {a,b,h,v,depart,recover,flush}=visit(),I=b.ctx.Inventory;
  const before={...I.totals(v.pack())},orders=[{wood:2,core:1,med:2},{pass:1,iron:2}];
  for(const [index,goods] of orders.entries()){
    recover(goods);
    depart();flush();
    assert(!h.run&&!v.run,'the guest is still choosing where to send the loot');
    v.transferReturn();v.transferReturn();
    depart();
    assert(!h.run,'the new guest inventory has not arrived yet');
    flush();
    assert.deepEqual({...I.totals(v.pack())},before);
    assert.deepEqual(structuredClone(h.coop.pack),structuredClone(v.pack()));
    assert.equal(parcels(h.own).length,0);
    assert.equal(parcels(v.s).length,0);
    const boxes=parcels(v.own);
    assert.equal(boxes.length,index+1);
    assert.deepEqual({...boxes[index].loot},goods);
    assert(I.valid(boxes[index].grid,goods,true))
  }
  for(const t of [a,b])t.net.state({room:null,requests:[],visits:[]});
  assert.equal(v.s,v.own);
  assert(v.find()?.drop?.parcel);
  const saved=tab(b.storage),owner=saved.g,guest=tab();
  assert.deepEqual(structuredClone(parcels(owner.own).map(d=>d.loot)),orders);
  const next=link(saved,guest);
  owner.setVisitorPermission('pickup',true);next.flush();
  assert(guest.g.visitorPermissions.pickup);
  assert.equal(parcels(guest.g.s).length,0);
  Object.assign(owner.peer,{x:0,z:1,y:0});
  assert(!owner.nearbyTargets(owner.peer).some(o=>o.drop?.parcel));
  for(let left=1;left>=0;left--){
    const box=owner.find().drop;
    assert(box.parcel);
    owner.useNearby();
    assert.deepEqual({...owner.container.goods},{...box.loot});
    takeAll(owner);
    assert.equal(parcels(owner.own).length,left);
    assert(!owner.own.drops.includes(box))
  }
  const restored=tab(b.storage).g;
  assert.equal(parcels(restored.own).length,0);
  for(const goods of orders)for(const [k,n] of Object.entries(goods))assert.equal(restored.own.bag[k],(before[k]||0)+n)
});

test('dismissing the guest result keeps the haul and releases the next voyage without a parcel',()=>{
  const {h,v,depart,recover,flush}=visit();
  recover({core:1});
  v.dismissReturn();v.paused=false;flush();
  v.transferReturn();flush();
  assert.equal(parcels(v.own).length,0);
  assert.equal(v.own.bag.core,1);
  depart();flush();
  assert(h.run&&v.run);
  assert(h.coop.cargo.items.some(i=>i.k==='core'))
});
