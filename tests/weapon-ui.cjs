'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const panel=require('./belt-fixture.cjs'),I=Inventory;

function mount(g,k,slot){
  assert(g.award({[k]:1}));
  const {id}=g.pack().items.find(i=>i.k===k&&!i.mount);
  assert(g.bagOp({action:'mount',k,id,mount:slot}));
  return id
}

test('the home belt puts the expedition button above item slots and the home title above tools',()=>{
  const {bar}=panel(island());
  assert.match(bar.beltHTML(),/全部出征格[^]*?<small>[^]*?拖动换位<\/small><strong>家园快捷栏<\/strong>/);
  bar.command('toggleRaid');
  assert.match(bar.beltHTML(),/<strong>出征物品<\/strong>[^]*?返回家园栏[^]*?清空/)
});

test('mounting releases only the chosen copy’s shortcut and clearing items keeps both weapon groups',()=>{
  const g=island(),s=g.own,{bar,drag}=panel(g);
  assert(g.award({gun:2}));
  const [first,second]=g.pack().items.filter(i=>i.k==='gun');
  bar.view();drag(first,'3');
  assert.equal(s.raidCopies.gun,first.id);
  g.bagOp({action:'mount',k:'gun',id:second.id,mount:'main'});
  assert.deepEqual(s.raidBelt,['waist','sling','gun',null]);
  g.bagOp({action:'mount',k:'gun',id:first.id,mount:'off'});
  assert(!s.raidCopies?.gun);
  assert.deepEqual(s.raidBelt,['waist','sling',null,null]);
  mount(g,'rifle','sling');
  drag(I.mounted(g.pack(),'off'),'3');
  assert.deepEqual(s.raidBelt,['waist','sling',null,null]);
  assert.equal(bar.beltHTML(true).match(/data-weapon-group="waist"/g).length,1);
  bar.slot('1');assert.equal(s.weaponId,second.id);assert.equal(s.offhandId,first.id);
  bar.slot('2');assert.equal(s.weapon,'rifle');assert(!s.offhand);
  drag(I.equipped(g.pack(),'sword'),'3');assert.equal(s.raidBelt[2],'sword');
  bar.command('clearRaid');assert.deepEqual(s.raidBelt,['waist','sling',null,null]);
  assert.equal(s.weapon,'rifle');assert.equal(g.pack().items.filter(i=>i.mount).length,3);
  bar.slot('3');assert.equal(s.weapon,'unarmed')
});

test('only the backpack mounts can change slots 1 and 2, including after other slots have been bound',()=>{
  const g=island(),s=g.own,{bar,drag,click,event,listeners}=panel(g);
  assert(g.award({gun:1,rifle:1}));
  const editor=bar.beltHTML();
  assert.doesNotMatch(editor,/data-belt="[12]"/);
  for(const group of I.fixedGroups)assert.match(editor,new RegExp('data-go="pack:draw-'+group+'"[^>]*disabled'));
  drag(I.equipped(g.pack(),'gun'),{mount:'main'});
  drag(I.equipped(g.pack(),'rifle'),{mount:'sling'});
  drag(I.equipped(g.pack(),'sword'),'3');
  assert.deepEqual(s.raidBelt,['waist','sling','sword',null]);
  const before=I.copy(g.pack());
  for(const [key,group] of [['1','waist'],['2','sling']]){
    const wood=g.pack().items.find(i=>i.k==='wood');
    drag(wood,{weaponGroup:group});drag('3',{weaponGroup:group});
    // Stale controls with a data-belt attribute must not be able to replace
    // a mount, exchange it with a normal slot, or clear it by either gesture.
    drag(wood,key);drag('3',key);drag(key,'4');
    click({belt:key});click({belt:key});listeners.contextmenu(event({belt:key}));
    assert.deepEqual(s.raidBelt,['waist','sling','sword',null]);
    assert.deepEqual(g.pack(),before);
    bar.slot(key);assert.equal(s.weaponGroup,group)
  }
  drag(I.equipped(g.pack(),'sword'),{mount:'main'});
  assert.equal(I.mounted(g.pack(),'main').k,'sword');
  assert.deepEqual(s.raidBelt,['waist','sling',null,null]);
  const loaded=Game.create(),controls=panel(loaded).bar;
  controls.slot('1');assert.equal(loaded.own.weapon,'sword');
  controls.slot('2');assert.equal(loaded.own.weapon,'rifle')
});

for(const k of ['saber','giltSaber'])test(k+' fills both waist slots, survives a reload, and can still move to the sling',()=>{
  const g=island(),{bar}=panel(g);
  mount(g,'dagger','main');mount(g,'gun','off');
  assert.match(bar.view(),/data-mount="off"/);
  const id=mount(g,k,'main');
  assert.doesNotMatch(bar.view(),/data-mount="off"/);
  assert.equal(g.own.weaponId,id);assert(!g.own.offhandId);
  for(const weapon of ['dagger','gun'])assert(!I.equipped(g.pack(),weapon).mount);
  g.save();
  const h=Game.create();
  assert.equal(h.own.weaponId,id);
  assert(!h.bagOp({action:'mount',k,id,mount:'off'}));
  assert(h.bagOp({action:'mount',k,id,mount:'sling'}));
  assert.equal(I.mounted(h.pack(),'sling').k,k);
  assert.match(panel(h).bar.view(),/data-mount="off"/)
});

test('a single ground weapon opens nearby loot when the player has no backpack and can be mounted directly',()=>{
  const g=island(),{x,y,z}=g.p;
  g.own.pack=I.empty('none');g.own.bag={};
  g.own.drops.push({x,y,z,manual:true,loot:{rifle:1},durability:19});
  g.interact();
  const box=g.container;
  assert(box?.nearby);
  const {id,k}=box.grid.items[0];
  g.takeLoot({key:box.key,rev:box.rev,id,k,action:'mount',mount:'sling'});
  assert.equal(I.mounted(g.pack(),'sling').durability,19);
  assert.equal(I.cells(g.pack()),0);assert.equal(g.own.bag.rifle,1);
  assert(!g.groundDrops().length)
});

test('repairing a damaged offhand pistol does not spend the repair on the identical main hand',()=>{
  const g=island();
  mount(g,'gun','main');const target=mount(g,'gun','off');
  assert(g.award({repairKit:1}));
  I.mounted(g.pack(),'main').durability=18;
  I.mounted(g.pack(),'off').durability=12;
  const {k,id}=I.equipped(g.pack(),'repairKit');
  g.bagOp({action:'field',k,id,target});
  assert.equal(g.p.itemUse?.targetId,target);
  for(let i=0;i<500&&g.p.itemUse;i++)g.tick(.02,{});
  assert.equal(I.mounted(g.pack(),'main').durability,18);
  assert(I.mounted(g.pack(),'off').durability>12)
});
