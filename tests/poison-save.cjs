'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const placeContents=require('./loot-actions.cjs');
const map={...require('../maps/01-snowpost.json'),enemies:[]};
global.Maps=[map];
const item=(g,k)=>g.pack().items.find(i=>i.k===k);
function resume(g){
  assert(g.save());
  const next=Game.create(undefined,{resume:true});
  assert(next.run);
  return next
}
function tick(g,n){while(n--)g.tick(1/60,{})}

test('a midair bottle and a partly used coating survive a raid reload without resetting the pool',()=>{
  const g=island({resume:true});
  assert(g.award({poisonPotion:3}));
  for(const [k,mount] of [['sword','main'],['poisonPotion','sling']])
    assert(g.bagOp({action:'mount',id:item(g,k).id,k,mount}));
  g.start(map);
  const bottle=item(g,'poisonPotion'),sword=item(g,'sword');
  assert(g.bagOp({action:'coat',id:bottle.id,target:sword.id}));
  const aim={x:g.p.x+3,z:g.p.z};
  assert(g.bagOp({action:'group',group:'waist'}));
  g.tick(1/60,{tap:true,aim});tick(g,60);
  assert(g.bagOp({action:'group',group:'sling'}));
  g.tick(1/60,{tap:true,aim});
  const [pool]=g.run.c.pools;
  assert(pool.at>g.run.c.clock);
  const h=resume(g);
  assert.equal(h.own.weaponId,bottle.id);
  assert.equal(h.own.weaponGroup,'sling');
  assert.equal(item(h,'sword').coating,World.poison.attacks-1);
  assert.equal(item(h,'poisonPotion').n,1);
  assert.equal(h.own.bag.poisonPotion,1);
  assert.equal(h.run.c.pools[0].at,pool.at);
  tick(h,100);
  const j=resume(h);
  assert.equal(j.run.c.pools.length,1);
  assert.equal(j.run.c.pools[0].at,pool.at);
  tick(j,Math.ceil((pool.at+pool.life-j.run.c.clock)*60));
  assert.equal(j.run.c.pools.length,0);
  assert.equal(j.own.bag.poisonPotion,1)
});

test('scavenged arrows retain their origin when coated, saved, fired, picked up and saved again',()=>{
  const g=island({resume:true});
  assert(g.award({bow:1,poisonPotion:1}));
  g.action('equip','bow');
  g.start(map);
  const start={x:g.p.x,y:g.p.y,z:g.p.z};
  const box=g.w.objects.find(o=>o.kind==='container'&&!o.needs&&!o.alarm&&o.y===0);
  box.loot={ironArrow:4};
  Object.assign(g.p,{x:box.x,z:box.z+1,y:0});
  g.interact(box);placeContents(g,Inventory);
  assert(g.bagOp({action:'coat',id:item(g,'poisonPotion').id,target:item(g,'ironArrow').id}));
  Object.assign(g.p,start);
  const h=resume(g);
  assert.equal(h.run.knifeLoot['ironArrow:p'],4);
  assert(!h.own.bag.ironArrow);
  h.tick(1/60,{tap:true,aim:{x:start.x+5,z:start.z}});
  assert(h.run.c.shots.some(s=>s.poison));
  const j=resume(h);
  tick(j,90);
  const drop=j.groundDrops().find(d=>d.loot.ironArrow);
  assert(drop);
  const {x,y,z}=drop;
  Object.assign(j.p,{x,y,z});
  assert(j.useNearby());
  const saved=resume(j);
  assert.equal(saved.run.knifeLoot['ironArrow:p'],3);
  assert.equal(saved.run.knifeLoot.ironArrow,1);
  assert.equal(saved.run.loot.ironArrow,4);
  assert(!saved.own.bag.ironArrow);
  const arrows=saved.pack().items.filter(i=>i.k==='ironArrow');
  assert.equal(arrows.find(i=>i.coating).n,3);
  assert.equal(arrows.find(i=>!i.coating).n,1)
});
