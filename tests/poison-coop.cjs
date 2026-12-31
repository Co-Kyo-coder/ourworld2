'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
const map={...require('../maps/01-snowpost.json'),enemies:[]};
const find=(p,k)=>p.items.find(i=>i.k===k);

function expedition(weapon='sword',goods={}){
  const a=tab(undefined,{maps:[map],seed:7}),b=tab(undefined,{maps:[map],seed:8}),h=a.g,v=b.g;
  // Give both players the same item IDs. Only the guest's copies should change.
  for(const g of [h,v]){
    assert(g.award({poisonPotion:2,...goods},{},false,3));
    assert(g.bagOp({action:'mount',k:weapon,id:find(g.pack(),weapon).id,mount:'main'}))
  }
  const {host,guest,flush}=link(a,b);
  function step(input={}){
    guest(1/60,input);flush();
    h.tick(1/60,{});host(1/60,{});flush()
  }
  function idle(n=6){while(n--)step()}
  h.start(map);flush();idle();
  const aim={x:h.peer.x+5,z:h.peer.z};
  const bottle={k:'poisonPotion',id:find(v.pack(),'poisonPotion').id};
  function coat(k){
    v.bagOp({...bottle,action:'coat',target:find(v.pack(),k).id});flush()
  }
  function check(){
    assert.deepEqual(structuredClone(v.pack()),structuredClone(h.coop.cargo));
    assert.deepEqual(structuredClone(v.own.pack),structuredClone(h.coop.pack));
    assert.deepEqual({...v.run.loot},{...h.coop.loot});
    assert.deepEqual({...v.run.knifeLoot},{...h.coop.knifeLoot});
    assert.equal(h.own.bag.poisonPotion,2);
    assert(!h.pack().items.some(i=>i.coating))
  }
  return {a,b,h,v,aim,step,idle,flush,coat,check}
}

test('guest coating uses a single bottle, spends one charge per swing and survives extraction',()=>{
  const {b,h,v,aim,step,idle,coat,check,flush}=expedition();
  const {attacks}=b.ctx.World.poison;
  coat('sword');coat('sword');idle();check();
  assert.equal(v.own.bag.poisonPotion,1);
  assert.equal(find(v.pack(),'sword').coating,attacks);
  step({tap:true,attack:true,aim});idle();check();
  assert.equal(find(v.pack(),'sword').coating,attacks-1);
  assert.equal(find(v.own.pack,'sword').coating,attacks-1);
  h.finish(true,'安全撤离');flush();
  const saved=b.ctx.Game.create();
  assert.equal(find(saved.pack(),'sword').coating,attacks-1);
  assert.equal(saved.own.bag.poisonPotion,1);
  assert.equal(h.own.bag.poisonPotion,2)
});

test('guest attacks with an equipped bottle and both players see the pool damage and expiry',()=>{
  const {a,h,v,aim,step,idle,check}=expedition('poisonPotion');
  const enemy=a.ctx.Combat.spawn(h.run.c,aim.x,aim.z);
  enemy.frozen=20;enemy.hp=enemy.maxHp=200;
  step({tap:true,attack:true,aim});idle();check();
  assert.equal(v.own.bag.poisonPotion,1);
  const [pool]=h.run.c.pools;
  assert.equal(pool.slot,1);
  assert.deepEqual([pool.x,pool.z],[aim.x,aim.z]);
  assert.deepEqual(structuredClone(v.run.c.pools),[structuredClone(pool)]);
  idle(105);
  assert.equal(enemy.hp,200-pool.damage);
  assert.equal(v.run.c.enemies.find(e=>e.id===enemy.id).hp,enemy.hp);
  idle(pool.life*60);check();
  assert.equal(enemy.hp,200-pool.damage*pool.life);
  for(const g of [h,v]){
    assert.equal(g.run.c.pools.length,0);
    assert.equal(g.p.hp,g.p.maxHp)
  }
});

test('a guest can coat the main hand from the offhand and throw the last bottle with secondary attack',()=>{
  const {a,h,v,aim,step,idle,coat,check,flush}=expedition();
  const {id,k}=find(v.pack(),'poisonPotion');
  v.bagOp({action:'mount',id,k,mount:'off'});flush();idle();
  assert.equal(v.own.offhandId,id);
  coat('sword');idle();check();
  assert.equal(find(v.pack(),k).n,1);
  step({altTap:true,altAttack:true,aim});idle();check();
  assert.equal(h.run.c.pools.length,1);
  assert.equal(v.own.weapon,'sword');
  assert(!v.own.offhand&&!h.coop.offhand);
  assert(!v.own.bag[k]&&!find(v.pack(),k));
  assert.equal(find(v.pack(),'sword').coating,a.ctx.World.poison.attacks)
});

test('coating a mixed guest stack keeps the personal arrows and ships only the finds',()=>{
  const {h,v,b,coat,check,flush,idle}=expedition('sword',{ironArrow:2});
  const chest=h.w.objects.find(o=>o.kind==='container'&&!o.needs&&!o.alarm&&o.y===0);
  chest.loot={ironArrow:4,poisonPotion:1};
  for(const p of [h.peer,v.p])Object.assign(p,{x:chest.x,z:chest.z+1,y:0});
  v.useNearby();flush();
  const {key,rev,grid}=v.container;
  v.takeLoot({key,rev,action:'bulk',put:false,stack:false,ids:grid.items.map(i=>i.id)});flush();
  assert.equal(find(v.pack(),'ironArrow').n,6);
  coat('ironArrow');idle();check();
  assert.equal(v.run.knifeLoot['ironArrow:p'],4);
  assert.equal(v.own.bag.ironArrow,2);
  assert.equal(find(v.own.pack,'ironArrow').coating,1);
  assert(!v.run.loot.poisonPotion);
  assert.equal(v.own.bag.poisonPotion,2);
  h.finish(true,'安全撤离');flush();
  v.transferReturn();flush();
  const saved=b.ctx.Game.create(),parcel=saved.own.drops.find(d=>d.parcel);
  assert.equal(saved.own.bag.ironArrow,2);
  assert.equal(find(saved.pack(),'ironArrow').coating,1);
  assert.equal(parcel.loot.ironArrow,4);
  assert.equal(find(parcel.grid,'ironArrow').coating,1);
  assert(!h.own.drops.some(d=>d.parcel))
});

for(const [weapon,k] of [['knife','knife'],['bow','ironArrow']]){
  test('a guest can recover an uncoated '+k+' without changing either remaining stack',()=>{
    const goods={[k]:3};
    if(weapon!==k)goods[weapon]=1;
    const {h,v,aim,step,idle,coat,check,flush}=expedition(weapon,goods);
    coat(k);idle();check();
    step({tap:true,attack:true,aim});idle();check();
    assert(h.run.c.shots.some(s=>s.slot===1&&s.poison));
    assert.equal(find(v.pack(),k).n,2);
    assert.equal(find(v.pack(),k).coating,1);
    assert.equal(h.own.bag[k],3);
    // Fire down the clear departure lane so the projectile lands intact.
    idle(60);
    const [drop]=h.groundDrops().filter(d=>d.loot[k]);
    assert(drop);
    assert.equal(find(drop.grid,k).coating,undefined);
    if(k==='knife')assert.equal(find(drop.grid,k).quality,3);
    assert(v.groundDrops().some(d=>d.sourceId===drop.sourceId));
    const {x,y,z}=drop;
    for(const p of [h.peer,v.p])Object.assign(p,{x,y,z});
    v.useNearby();flush();idle();check();
    assert(!h.groundDrops().some(d=>d.loot[k]));
    assert.equal(v.own.bag[k],3);
    assert(!v.run.loot[k]);
    const stacks=v.pack().items.filter(i=>i.k===k);
    assert.equal(stacks.length,2);
    assert.equal(stacks.find(i=>i.coating).n,2);
    assert.equal(stacks.find(i=>!i.coating).n,1);
    if(k==='knife')assert(stacks.every(i=>i.quality===3))
  })
}
