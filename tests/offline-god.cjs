'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
const {island,saves}=require('./game-fixture.cjs').install({persist:true});
const maps=global.Maps=require('./routes-fixture.cjs');
const realm=maps.find(m=>m.id==='goldrealm');
global.location={protocol:'file:'};
const step=(g,input={})=>g.tick(1/60,input);

function hit(g,damage=20){
  const {x,z}=g.p;
  g.run.c.fx.push({type:'hazard',damage,x,z,radius:.5,life:.025,age:0});
  step(g)
}

test('only a standalone local player may enable god mode',()=>{
  function denied(g){
    assert.equal(g.canGodMode(),false);
    g.setGodMode(true);
    assert.equal(g.godMode,false)
  }
  try{
    for(const protocol of ['http:','https:']){
      location.protocol=protocol;
      denied(island())
    }
  }finally{location.protocol='file:'}
  denied(island({profile:{save(){}}}));
  const g=island();
  assert.equal(g.canGodMode(),true);
  assert.equal(g.godMode,false);
  g.reconnect={local:true};
  denied(g)
});

test('joining a room revokes existing protection for host and guest',()=>{
  const host=tab(),guest=tab();
  for(const {ctx,g} of [host,guest]){
    ctx.location={protocol:'file:'};
    g.setGodMode(true);
    assert(g.godMode)
  }
  link(host,guest);
  for(const {g} of [host,guest]){
    assert(!g.canGodMode());
    step(g);
    assert.equal(g.godMode,false);
    g.setGodMode(true);
    assert.equal(g.godMode,false)
  }
});

test('every surface route can be sailed offline without learning or granting a chart',()=>{
  const g=island();
  g.setGodMode(true);
  for(const map of maps){
    assert(g.w.home);
    g.start(map);
    assert(g.run,map.id);
    assert.equal(g.w.map.id,map.id);
    assert(!World.diagramKnown(g.own,'goldChart'));
    assert(!Inventory.totals(g.pack()).goldChart);
    g.finish(true);
    assert(!g.own.bag.goldChart)
  }
  g.setGodMode(false);
  g.start(realm);
  assert(!g.run);
  assert.equal(g.own.raids,maps.length)
});

for(const map of maps.filter(m=>m.basement)){
  test('direct descent to '+map.basement.id+' is offline-only and the lift works after reloading',()=>{
    const g=island({resume:true});
    g.startBelow(map);
    assert(!g.run);
    assert.equal(g.own.raids,0);
    g.setGodMode(true);
    g.startBelow(map);
    assert(g.run.below);
    assert.equal(g.w.map.id,map.basement.id);
    assert.deepEqual([g.p.x,g.p.z],map.basement.spawn);
    assert(g.save());

    const restored=Game.create(undefined,{resume:true});
    assert(!restored.godMode);
    assert(restored.run.below);
    assert.equal(restored.w.map.id,map.basement.id);
    const lift=restored.w.objects.find(o=>o.kind==='lift'&&!o.requires);
    Object.assign(restored.p,{x:lift.x,z:lift.z,y:lift.y});
    assert.equal(restored.find(),lift);
    restored.interact();
    assert(!restored.run.below);
    assert.equal(restored.w.map.id,map.id);
    assert.deepEqual([restored.p.x,restored.p.z],map.returnAt);
    restored.finish(true);
    restored.startBelow(map);
    assert(!restored.run);
    assert.equal(restored.own.raids,1)
  })
}

test('a carried chart survives the bypass and still needs lighthouse research',()=>{
  const g=island();
  assert(g.award({goldChart:1}));
  const chart=g.pack().items.find(i=>i.k==='goldChart');
  g.setGodMode(true);
  g.start(realm);
  assert(g.run);
  assert.equal(Inventory.totals(g.pack()).goldChart,1);
  g.setGodMode(false);
  g.finish(true);
  assert(!World.diagramKnown(g.own,'goldChart'));
  assert.equal(g.own.bag.goldChart,1);
  g.start(realm);
  assert(!g.run);
  assert(!g.bagOp({action:'useDiagram',id:chart.id,k:chart.k}));
  assert(!World.storyOpen(g.own));
  assert(g.award({weatherLog:1,portLog:1}));
  for(const id of World.routeItems)g.action('chartRoute',id);
  g.start(realm);
  assert.equal(g.w.map.id,realm.id)
});

test('an unfinished offline visit can resume without unlocking another departure or restoring immunity',()=>{
  const g=island({resume:true});
  g.setGodMode(true);
  g.start(realm);
  assert(g.run);
  step(g);
  assert(g.save());
  const restored=Game.create(undefined,{resume:true});
  assert(restored.run);
  assert.equal(restored.w.map.id,realm.id);
  assert.equal(restored.run.seed,g.run.seed);
  assert.equal(restored.godMode,false);
  hit(restored);
  assert(restored.p.hp<restored.p.maxHp);
  restored.finish(true);
  assert(!World.diagramKnown(restored.own,'goldChart'));
  restored.start(realm);
  assert(!restored.run)
});

test('a host cannot bring an offline route bypass into co-op before the first tick',()=>{
  const host=tab(undefined,{maps}),guest=tab(undefined,{maps});
  host.ctx.location={protocol:'file:'};
  host.g.setGodMode(true);
  assert(host.g.godMode);
  const team=link(host,guest);
  host.g.start(realm);
  team.flush();
  assert(!host.g.run&&!guest.g.run);
  host.g.start(maps[0]);
  team.flush();
  assert(host.g.run&&guest.g.run)
});

test('protection spans departure and blocks lethal hits, curses and poison until disabled',()=>{
  const g=island();
  require('./route-research.cjs')(g,realm);
  g.setGodMode(true);
  g.start(realm);
  assert.equal(g.godMode,true);
  const p=g.p;
  p.shield=4;
  hit(g,1000);
  assert(g.run);
  assert.equal(p.shield,4);
  assert.equal(p.hp,p.maxHp);
  assert(!p.goldCurse);
  Combat.poison(p);
  for(let i=0;i<60;i++)step(g);
  assert.equal(p.poisonTicks,World.poison.seconds-1);
  assert.equal(p.hp,p.maxHp);
  g.setGodMode(false);
  hit(g);
  assert(p.hp<p.maxHp);
  assert.equal(p.goldCurse,1);
  const hp=p.hp;
  for(let i=0;i<59;i++)step(g);
  assert.equal(p.hp,hp-World.poison.damage)
});

test('enabling during a raid restores depleted resources before the next frame',()=>{
  const g=island();
  g.start(maps[0]);
  const p=g.p;
  Object.assign(p,{hp:1,mana:0,energy:0});
  g.setGodMode(true);
  assert.deepEqual([p.hp,p.mana,p.energy],[p.maxHp,World.maxMana(g.pack()),World.maxEnergy(g.pack())])
});

test('both modes allow rolls and spell casts, only normal mode pays stamina and mana',()=>{
  for(const enabled of [true,false]){
    const g=island();
    g.own.learned.push('book','magicBook');
    assert(g.award({magicBook:1}));
    assert(g.bagOp({action:'equip',k:'magicBook'}));
    g.start(maps[0]);
    const p=g.p;
    p.hp-=25;
    g.setGodMode(enabled);
    step(g,{tap:true});
    assert.equal(g.run.c.shots.length,1);
    assert.equal(p.hp,enabled?p.maxHp:p.maxHp-25);
    assert.equal(p.mana,World.maxMana(g.pack())-(enabled?0:Combat.spellCost('pulse',g.pack())));
    step(g,{dash:true});
    assert(p.dash>0);
    assert.equal(p.energy,World.maxEnergy(g.pack())-(enabled?0:32))
  }
});

test('resuming a local expedition never restores god mode or residual immunity',()=>{
  const g=island({resume:true});
  g.start(maps[0]);
  g.setGodMode(true);
  step(g);
  assert(g.save());
  assert(!saves.get(Game.SAVE).includes('"godMode"'));
  const restored=Game.create(undefined,{resume:true});
  assert(restored.run);
  assert.equal(restored.godMode,false);
  hit(restored);
  assert(restored.p.hp<restored.p.maxHp)
});
