'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const panel=require('./belt-fixture.cjs');
global.Icons={url:k=>k};
global.addEventListener=()=>{};
for(const name of ['buildings','pack-ui','roster','ui'])require('../src/'+name+'.js');

test('the smithy teaches the torch after ignition and crafts each torch from one wood and one charcoal',t=>{
  t.mock.timers.enable({apis:['Date','setTimeout'],now:100000});
  const g=island(),s=g.own,forge={kind:'smithy',x:-2,z:1,y:0,built:true};
  s.objects.push(forge);s.learned.push('smithy');
  const menu={classList:{toggle(){},remove(){}},addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[]};
  const elements={panel:menu,veil:{},inSkin:{},inResident:{},inSave:{},toasts:{replaceChildren(){}}};
  let activate;
  global.document={getElementById:id=>elements[id],querySelectorAll:()=>[],
    addEventListener(type,fn){if(type==='click')activate=fn}};
  t.after(()=>{delete global.document});
  const ui=Interface(g);
  g.notice=()=>{};
  const button=go=>menu.innerHTML.match(new RegExp('<button[^>]*data-go="'+go+'"[^>]*>'))?.[0];
  function click(go){
    const tag=button(go);
    assert(tag,go);assert.doesNotMatch(tag,/disabled/);
    activate({target:{closest:()=>({dataset:{go}})}})
  }
  ui.open('craft',forge);click('research:smithy');
  assert(!button('pattern:torch'));
  click('learn:furnace');click('pattern:torch');
  assert.match(menu.innerHTML,/照明每秒消耗 1 点耐久/);
  assert.match(menu.innerHTML,/物理伤害 16/);
  assert.match(menu.innerHTML,/燃烧伤害（魔法） 24 点 · 4 秒，每秒 6 点/);
  assert(!g.planCraft('torch',1));
  const start=s.bag.wood;
  click('learn:torch');
  assert.equal(s.bag.wood,start-1);
  assert.equal(World.recipeLock(s,'torch'),'');
  assert.equal(World.recipeStation('torch'),'smithy');
  click('production:smithy');click('craft:torch');
  assert.match(menu.innerHTML,/<h2>照明<\/h2>[^]*?data-go="craft:torch"/);
  assert.match(menu.innerHTML,/基础耐久 300/);
  assert.match(button('make:torch'),/disabled/);
  assert(g.award({charcoal:2}));
  click('craft:torch');click('batches:more');click('make:torch');
  assert.equal(s.bag.charcoal,0);assert.equal(s.bag.wood,start-3);
  assert(g.resolveOrder(s.orders[0],true));
  assert.equal(s.bag.charcoal,2);assert.equal(s.bag.wood,start-1);
  assert(g.planCraft('torch',2));
  const h=Game.create();
  t.mock.timers.tick(2*World.craftTime(h.own,'torch'));
  assert(h.resolveOrder(h.own.orders[0]));
  const copies=h.pack().items.filter(i=>i.k==='torch');
  assert.equal(copies.length,2);
  assert(copies.every(i=>i.durability===Inventory.maxLife(i)));
  assert.equal(Inventory.maxLife({k:'torch',quality:0}),300);
  assert(Inventory.valid(h.pack(),h.own.bag))
});

test('a torch is a coatable one-handed melee weapon for ordinary shortcuts and either hand',()=>{
  const g=island(),{bar,click,drag}=panel(g);
  assert.deepEqual(World.weaponTags.torch,['近战','冷兵器','单手','火把']);
  assert.equal(World.attacks.torch.mode,'melee');
  assert.match(World.weaponEffect('torch',20),/29 点魔法伤害/);
  assert(World.canCoat('torch'));
  assert(g.award({torch:1}));
  const torch=Inventory.equipped(g.pack(),'torch');
  click({object:torch.id,source:torch.pocket?'pocket':'main'});
  const html=bar.view();
  for(const slot of ['main','off','sling'])assert(html.includes('pack:mount-'+slot));
  assert.match(html,/收起即熄灭/);
  drag(torch,'3');bar.slot('3');
  assert.equal(g.own.weaponId,torch.id);
  const sword=Inventory.equipped(g.pack(),'sword');
  assert(g.bagOp({action:'mount',k:'sword',id:sword.id,mount:'main'}));
  assert(g.bagOp({action:'mount',k:'torch',id:torch.id,mount:'off'}));
  assert.equal(g.own.weaponId,sword.id);assert.equal(g.own.offhandId,torch.id);
  assert.equal(g.own.raidBelt[2],null)
});
