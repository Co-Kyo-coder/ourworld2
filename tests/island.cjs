'use strict';
// Run with node tests/island.cjs. Use the real world, simulation and save format.
const assert = require('node:assert/strict');
const {test} = require('node:test');
const snow = require('../maps/01-snowpost.json');
const port = require('../maps/02-tideport.json');
global.window = global;
global.View = {create: () => ({fx(){}, invalidate(){}})};
global.Sound = {play(){}, scene(){}};
const saves = new Map();
Object.defineProperty(global, 'localStorage', {configurable:true, value:{
  getItem: key => saves.get(key) ?? null,
  setItem: (key,value) => saves.set(key,String(value))
}});
for (const name of ['raster','skins','world','inventory','vision','combat','game']) require('../src/'+name+'.js');

function island() {
  saves.clear();
  return Game.create();
}
function place(g,x,z,y=0) {
  Object.assign(g.p,{x,z,y});
}
function work(g,tool,x,z,right=false,o=null) {
  g.select(tool);
  g.work({x,z,y:g.w.visible(x,z,10),o},right);
}
function build(g,kind,x,z) {
  g.build=kind;
  g.tool='hammer';
  g.work({x,z,y:g.w.floor(x,z)});
}
function learnRanged(g,k){
  g.action('craft',k);assert(!g.own.bag[k]);
  const {x,z}=g.p;
  place(g,0,1);
  if(k==='gun'){
    g.own.blueprints.push('sulfur');
    for(const id of ['furnace','powder'])assert(g.award(World.skills[id].cost))
  }
  const root=World.skills[k].requires;
  for(const cost of [World.recipes.smithy,World.skills[root].cost,World.skills[k].cost])assert(g.award(cost));
  build(g,'smithy',-2,1);
  if(k==='gun')for(const id of ['furnace','powder'])g.action('learn',id);
  g.action('learn',root);
  g.action('learn',k);
  place(g,x,z);
}
function advance(g,seconds) {
  for(let n=0;n<Math.round(seconds*30);n++) g.tick(1/30,{});
}
function clearSite(g) {
  // Free a real plot south of the starting vegetable patch.
  place(g,4,3);
  work(g,'pick',6,4,false,g.w.obstacle(6,4));
  work(g,'pick',4,5,false,g.w.obstacle(4,5));
  assert.equal(g.s.harvests,2);
  place(g,4,2);
}
function use(g,kind,match=()=>true) {
  const o=g.w.objects.find(o=>o.kind===kind && match(o));
  assert(o,kind);
  const z=o.z+(kind==='door'?1:0);
  place(g,o.x,z,g.w.floor(o.x,z));
  assert.equal(g.find(),o);
  g.interact();
  if(o.giftText){
    assert.equal(g.talk,o);
    g.endTalk(true);
    for(const d of [...g.run.drops].filter(d=>d.gift)){
      place(g,d.x,d.z,d.y);assert(g.useNearby())
    }
  }
  if(o.sourceId&&g.container?.key===o.sourceId)require('./loot-actions.cjs')(g,Inventory);
  return o;
}
function extract(g) {
  const [x,z]=g.w.map.exit;
  if(g.ally) Object.assign(g.ally,{x,z});
  use(g,'exit');
  assert(g.run.exiting);
  advance(g,2.6);
  assert.equal(g.run,null);
  assert(g.w.home);
}

test('all five new facilities can be built, used, restored and dismantled',()=>{
  for(const kind of ['gym','alchemy','smithy','enchant','market']){
    const g=island(),s=g.own;
    assert(g.award({core:1}));
    const before={...s.bag};
    build(g,kind,-2,1);
    const o=g.w.obstacle(-2,1);
    assert.equal(o.kind,kind);
    place(g,-.5,1);
    let opened;
    g.menu=k=>opened=k;
    g.useNearby();
    assert.equal(opened,kind);
    assert(Game.create().has(kind));
    work(g,'pick',-2,1,false,o);
    assert(!g.has(kind));
    assert.deepEqual(s.bag,before);
  }
});

test('research requires the facility, prerequisites and materials, and persists after removing the facility',()=>{
  const g=island(),s=g.own;
  g.action('learn','vitality');
  assert.deepEqual(s.learned,[]);
  for(const [kind,tree] of Object.entries(World.trees)){
    assert(g.award(World.recipes[kind]));
    build(g,kind,-2,1);
    const [root,...branches]=Object.keys(tree.nodes),left=branches.find(k=>World.skills[k].requires);
    if(kind==='smithy')s.blueprints.push(...World.diagrams,'softWire','sulfur');
    if(kind==='enchant')s.blueprints.push(...World.scrolls);
    g.action('learn',left);
    assert(!s.learned.includes(left));
    if(kind==='gym'){
      g.action('learn',root);
      assert(!s.learned.includes(root));
    }
    const order=[root,...branches];
    if(kind==='smithy'){
      order.splice(order.indexOf('fiber'),1);
      order.splice(order.indexOf('crossbow')+1,0,'fiber')
    }
    for(const k of order){
      assert(g.award(tree.nodes[k].cost));
      const before={...s.bag};
      World.add(before,tree.nodes[k].cost,-1);
      g.action('learn',k);
      assert(s.learned.includes(k));
      g.action('learn',k);
      assert.deepEqual(s.bag,before);
      assert(Inventory.valid(s.pack,s.bag));
    }
    work(g,'pick',-2,1,false,g.w.obstacle(-2,1));
  }
  assert.equal(s.learned.length,Object.keys(World.skills).length);
  assert.equal(g.p.maxHp,120);
  assert.equal(Game.create().p.maxHp,120);
  assert(g.award({turnip:1}));
  const med=s.bag.med,blocks=s.bag.block;
  g.action('craft','med');g.action('craft','block');
  assert.equal(s.bag.med,med);
  assert.equal(s.bag.block,blocks);
  g.action('equip','sword');
  g.start({...snow,enemies:[]});
  assert.equal(g.p.maxHp,120);
  g.p.hp=30;g.p.energy=0;g.heal();
  assert.equal(g.p.hp,75);assert.equal(g.p.energy,0);
  g.p.energy=50;
  g.tick(.05,{attack:true,dash:true});
  assert.equal(g.p.defense,0);assert.equal(g.p.inv,.34);
  assert(Math.abs(g.p.energy-19.3)<1e-6);
  assert.equal(g.run.c.hands[0].swing,null);
  advance(g,Game.rollTime);g.tick(.01,{attack:true});
  assert.equal(g.run.c.hands[0].swing.damage,29);
  g.finish(false);
  assert.equal(g.p.maxHp,120);
  assert.deepEqual(Game.create().own.learned,s.learned);
});

test('only learned plans can be produced at their station, and the item works on an expedition',()=>{
  for(const [item,cost] of Object.entries(World.plans)){
    const g=island(),s=g.own,id=World.planSkill(item),node=World.skills[id];
    const kind=node.building;
    assert(g.award(World.recipes[kind]));
    build(g,kind,-2,1);
    if(item==='ammo')assert(g.bagOp({action:'store',id:s.pack.items.find(i=>i.k==='ammo').id}));
    assert(g.award(cost));
    const locked={...s.bag};
    g.action('craft',item);assert.deepEqual(s.bag,locked,item);
    if(item==='manaPotion')s.learned.push('book','magicBook');
    s.blueprints.push(...World.diagrams,'softWire','sulfur');
    const path=[];
    function visit(k){
      for(const p of World.parents(k))visit(p);
      if(World.skills[k].anyOf)visit(World.skills[k].anyOf[0]);
      if(!path.includes(k))path.push(k)
    }
    visit(id);
    for(const k of path){
      assert(g.award(World.skills[k].cost));g.action('learn',k);
    }
    assert.equal(s.bag[item],locked[item],item);
    const before={...s.bag};World.add(before,cost,-1);World.add(before,{[item]:World.count[item]||1});
    g.action('craft',item);assert.deepEqual(s.bag,before);
    if(World.weapons.includes(item))assert.equal(Game.create().own.weapon,item);
    work(g,'pick',-2,1,false,g.w.obstacle(-2,1));
    assert(g.award(cost));
    const refunded={...s.bag};
    g.action('craft',item);assert.deepEqual(s.bag,refunded,item);
    if(!World.weapons.includes(item)&&!World.potions.includes(item))continue;
    if(World.armory[item]?.branch==='弓弩')assert(g.award({stoneArrow:World.armory[item].pellets}));
    if(item==='shotgun')assert(g.award({shell:1}));
    g.start({...snow,enemies:[]});
    if(World.potions.includes(item)){
      const drink=()=>g.bagOp({action:'drink',id:g.pack().items.find(i=>i.k===item)?.id});
      if(item!=='stoneSkin'){drink();assert.equal(s.bag[item],1)}
      g.p.hp=15;g.p.energy=0;g.p.mana=20;drink();
      if(item==='manaPotion')assert.equal(g.p.mana,80);
      assert.equal(s.bag[item],0);
      if(item==='elixir')assert.equal(g.p.hp,95);
      if(item==='vigor')assert.equal(g.p.energy,100);
      if(item==='stoneSkin'){
        g.tick(.01,{});assert.equal(g.p.defense,30);
        advance(g,25);assert.equal(g.p.defense,0);
      }
    }else{
      if(World.casters.includes(item)){g.bagOp({action:'spell',k:'frost'});assert.equal(World.spellFor(s),'pulse')}
      g.tick(1/60,{attack:true});
      const c=g.run.c;
      assert.equal(c.weapon,item);
      const spec=World.armory[item];
      if(World.casters.includes(item))assert.equal(c.shots[0].kind,'pulse');
      else if(item==='sword')assert.equal(c.hands[0].swing.damage,24);
      else if(spec.speed){
        assert.equal(c.shots.length,spec.pellets);
        assert.equal(c.shots[0].kind,spec.kick?'shot':item==='knife'?'knife':'bow');
      }
      else assert.equal(c.hands[0].swing.damage,spec.damage);
    }
    g.finish(false);
    assert(Inventory.valid(s.pack,s.bag));
    assert.equal(Game.create().own.bag[item],s.bag[item]);
  }
});

test('the magic book opens independent branches, and mana brewing needs the book and elixir',()=>{
  const g=island(),s=g.own;
  for(const k of ['smithy','alchemy','enchant'])s.objects.push({kind:k,x:4,z:4,y:0});
  const learn=k=>{assert(g.award(World.skills[k].cost));g.action('learn',k)};
  learn('crossbow');learn('saber');learn('mend');learn('wisp');learn('fireball');
  assert.deepEqual(s.learned,[]);
  learn('furnace');learn('crossbow');
  assert.deepEqual(s.learned,['furnace']);
  learn('stoneArrow');learn('crossbow');
  assert.deepEqual(s.learned,['furnace','stoneArrow','crossbow']);
  assert(!World.knows(s,'saber'));
  learn('maul');assert(World.knows(s,'maul'));learn('saber');
  assert(g.award(World.plans.manaPotion));
  for(const learned of [[],['book','magicBook'],['elixir']]){
    s.learned=learned;
    const before=structuredClone(s.pack);
    g.action('craft','manaPotion');assert.deepEqual(s.pack,before);
  }
  learn('book');learn('magicBook');learn('mend');learn('wisp');
  assert(!World.knows(s,'fireball'));assert(World.knows(s,'wisp')&&World.knows(s,'mend'));
  g.action('craft','manaPotion');assert.equal(s.bag.manaPotion,1);
  assert(g.award(World.plans.magicBook));g.action('craft','magicBook');
  g.start({...snow,enemies:[]});
  assert.equal(g.p.mana,100);
  g.tick(.01,{attack:true});assert.equal(g.p.mana,92);assert.equal(g.p.energy,100);
  advance(g,1);assert(Math.abs(g.p.mana-96)<1e-6);
  advance(g,2);assert.equal(g.p.mana,100);
  g.tick(.01,{dash:true});assert.equal(g.p.energy,68);assert.equal(g.p.mana,100);
});

test('a recovered monster core unlocks the staff route without learning fireball first',t=>{
  const g=island(),s=g.own;
  s.objects.push({kind:'enchant',x:4,z:4,y:0});
  Object.assign(s.storage,{wood:30,iron:10,herb:20,stone:10});
  const learn=k=>g.action('learn',k),make=k=>g.action('craft',k);
  learn('magicBook');learn('fireball');learn('castingUnit');
  assert.deepEqual(s.learned,[]);
  learn('book');make('book');learn('magicBook');make('magicBook');
  assert.equal(s.weapon,'magicBook');assert.equal(s.bag.book,0);
  learn('castingUnit');make('castingUnit');learn('staff');learn('lightning');
  assert(!s.bag.castingUnit&&!World.knows(s,'staff')&&!World.knows(s,'lightning'));
  g.start({...snow,enemies:[]});
  const e=Combat.spawn(g.run.c,g.p.x+.8,g.p.z,'crawler');
  e.hp=1;
  t.mock.method(Math,'random',()=>.1);
  g.tick(.02,{attack:true,aim:e});advance(g,.16);
  const drop=g.run.drops.find(o=>o.corpse);
  assert.equal(drop.loot.castingCore,1);
  place(g,drop.x,drop.z);g.interact();require('./loot-actions.cjs')(g,Inventory);
  g.finish(true);assert.equal(s.bag.castingCore,1);
  make('castingUnit');assert.equal(s.bag.castingUnit,1);
  learn('staff');make('staff');assert.equal(s.weapon,'staff');assert.equal(s.bag.castingUnit,0);
  learn('lightning');assert(!World.knows(s,'lightning'));
  const ore=s.objects.find(o=>o.kind==='ore');
  place(g,ore.x,ore.z);work(g,'pick',ore.x,ore.z,false,ore);
  assert.equal(s.bag.magicCrystal,1);
  learn('lightning');assert(World.knows(s,'lightning'));assert(!World.knows(s,'fireball'));
  learn('fireball');
  const pack=structuredClone(s.pack);
  for(const id of World.spells){assert(!World.plans[id]);make(id)}
  assert(g.bagOp({action:'spell',tool:'magicBook',k:'fireball'}));
  assert(g.bagOp({action:'spell',tool:'staff',k:'lightning'}));
  assert.deepEqual(s.pack,pack);
  const loaded=Game.create();
  for(const [tool,spell] of [['magicBook','fireball'],['staff','lightning']]){
    loaded.action('equip',tool);loaded.start({...snow,enemies:[]});
    loaded.tick(.01,{attack:true});
    assert.equal(loaded.run.c.shots[0].kind,spell);
    assert.equal(loaded.p.mana,100-Combat.magic[spell].cost);
    loaded.finish(true)
  }
});

test('each spell scroll requires extraction and only reveals its own learnable spell',()=>{
  for(const [k,other] of [['slime','haste'],['haste','slime']]){
    const g=island(),s=g.own;
    s.objects.push({kind:'enchant',x:4,z:4,y:0});
    s.learned=['book','magicBook'];
    assert(g.award({magicBook:1,...World.skills[k].cost}));
    g.action('equip','magicBook');g.action('learn',k);
    assert(!World.knows(s,k));assert(!World.visibleSkill(s,k));
    assert(!g.bagOp({action:'spell',k}));
    for(const success of [false,true]){
      g.start({...snow,enemies:[]});
      g.w.objects.find(o=>o.kind==='crate').loot={[k+'Scroll']:1};use(g,'crate');
      assert(!World.visibleSkill(s,k));g.finish(success);
      assert.equal(World.visibleSkill(s,k),success);
      assert(!World.visibleSkill(s,other));assert(!World.knows(s,k))
    }
    assert(!g.bagOp({action:'spell',k}));
    s.learned=['book'];g.action('learn',k);assert(!World.knows(s,k));
    s.learned.push('magicBook');g.action('learn',k);
    assert(g.bagOp({action:'spell',k}));
    assert.equal(World.spellFor(Game.create().own),k);
    g.start({...snow,enemies:[]});g.tick(.01,{attack:true});
    if(k==='slime')assert.equal(g.run.c.summons[0].kind,'slime');
    else{
      assert.equal(g.p.haste,8);const from=g.p.x;
      g.tick(.02,{x:1});const fast=g.p.x-from;
      advance(g,.55);const remaining=g.p.mana;
      g.tick(.01,{attack:true});assert(g.p.mana>=remaining);
      advance(g,8);assert.equal(g.p.haste,0);
      const x=g.p.x;g.tick(.02,{x:1});
      assert(Math.abs(fast/(g.p.x-x)-1.5)<1e-6)
    }
  }
});

test('magic drops use independent rolls for monsters, ore and expeditions',()=>{
  const roll=(source,...values)=>World.magicDrop(source,()=>values.shift());
  for(const [id,chance] of [['crawler',.18],['drone',.18],['guard',.4],['ore',.3]]){
    assert.deepEqual(roll(id,chance-.001),{[id==='ore'?'magicCrystal':'castingCore']:1});
    assert.deepEqual(roll(id,chance),{})
  }
  for(const [id,chance] of [['crate',.03],['locker',.06]]){
    assert.deepEqual(roll(id,0,.1),{slimeScroll:1});
    assert.deepEqual(roll(id,chance-.001,.9),{hasteScroll:1});
    assert.deepEqual(roll(id,chance),{})
  }
});

test('ironworking needs materials and unlocks only iron sheets and charcoal',()=>{
  const g=island(),s=g.own;
  assert.equal(s.bag.iron,3);
  build(g,'smithy',-2,1);
  assert(g.award({ironOre:1},{stone:s.bag.stone}));
  const before=structuredClone(s);
  g.action('learn','furnace');
  g.action('craft','iron');g.action('craft','charcoal');
  assert.deepEqual(s,before);
  assert(g.award(World.skills.furnace.cost));
  g.action('learn','furnace');
  assert.deepEqual(s.learned,['furnace']);
  assert.deepEqual(new Set(Object.keys(World.plans).filter(k=>!World.recipeLock(s,k))),new Set(['iron','charcoal']));
  assert.deepEqual(World.plans.iron,{ironOre:1});
  assert.deepEqual(World.plans.charcoal,{wood:1});
  for(const id of ['knife','saber','rapier','greatsword','blastFurnace','ironArrow','ammo']){
    assert.equal(World.skills[id].cost.iron,id==='blastFurnace'?2:1,id);
  }
  assert.equal(World.plans.knife.iron,2);
  assert.equal(World.plans.ironArrow.iron,1);
  for(const cost of [...Object.values(World.plans),...Object.values(World.skills).map(n=>n.cost)]){
    assert(!Object.hasOwn(cost,'ingot'));
  }
});

test('the two roots are independent, both are required for iron arrows and the furnaces consume real inputs',()=>{
  const g=island(),s=g.own;
  build(g,'smithy',-2,1);
  assert(g.award({ironOre:8,stone:12,wood:6}));
  const learn=k=>g.action('learn',k),craft=k=>g.action('craft',k);
  learn('stoneArrow');learn('bow');learn('ironArrow');craft('iron');
  assert.deepEqual(s.learned,['stoneArrow','bow']);assert.equal(s.bag.ironOre,8);
  learn('furnace');
  const iron=s.bag.iron;
  for(let i=0;i<3;i++)craft('iron');
  assert.equal(s.bag.iron,iron+3);assert.equal(s.bag.ironOre,5);
  learn('ironArrow');assert(World.knows(s,'ironArrow'));
  assert.equal(s.bag.iron,iron+2);
  const wood=s.bag.wood;
  craft('charcoal');assert.equal(s.bag.charcoal,1);assert.equal(s.bag.wood,wood-1);
  learn('blastFurnace');learn('saber');craft('steel');
  assert(!s.bag.steel&&!World.knows(s,'blastFurnace')&&!World.knows(s,'saber'));
  assert(g.award({blastPlan:1}));
  learn('blastFurnace');craft('steel');
  assert.equal(s.bag.iron,iron);
  assert.equal(s.bag.charcoal,0);assert.equal(s.bag.ironOre,3);assert.equal(s.bag.steel,1);
  assert(!World.validSkills(['furnace','ironArrow']));
  assert(!World.validSkills(['stoneArrow','ironArrow']));
  assert(!World.validSkills(['furnace','saber']));
  assert.deepEqual(Game.create().own.learned,s.learned)
});

test('steel cotton can be replanted and only a harvest plus either bow path unlocks fiber',()=>{
  for(const branch of ['bow','crossbow']){
    const g=island(),s=g.own;
    build(g,'smithy',-2,1);
    assert(g.award({wireSeed:1,softWire:1,iron:4,wood:4}));
    g.action('learn','stoneArrow');
    g.action('learn',branch);
    g.action('learn','fiber');assert(!World.knows(s,'fiber'));
    work(g,'hoe',1,2);work(g,'wireSeed',1,2);
    assert.equal(Game.create().own.plots['1,2'].plant,'softWire');
    work(g,'hoe',1,2,true);
    assert.equal(s.bag.wireSeed,1);
    work(g,'hoe',1,2);work(g,'wireSeed',1,2);work(g,'water',1,2);
    advance(g,37);work(g,'hoe',1,2);
    assert.equal(s.bag.wireSeed,1);assert.equal(s.bag.softWire,3);
    g.action('learn','fiber');g.action('craft','fiber');
    assert.equal(s.bag.fiber,1);assert.equal(s.bag.softWire,0);
    assert(World.knows(Game.create().own,'fiber'));
    assert(!World.validSkills(['stoneArrow','fiber']))
  }
});

test('only a living rescued 芽芽 unlocks sulfur seeds, and only the crop harvest unlocks powder',()=>{
  const g=island(),s=g.own;
  assert.deepEqual(World.seedChoices(s),['seed','spore']);
  assert.equal(World.db.herb,'心心草');
  assert(!s.bag.sulfurSeed&&!World.plans.sulfurSeed&&!World.forgeLoot.includes('sulfurSeed'));
  assert(Object.values(s.plots).every(p=>[null,'turnip','herb'].includes(p.plant)));
  build(g,'market',-2,1);
  s.coins=90;
  g.action('skin',World.herbalist);
  for(const failed of ['noRescue','abandoned','escortDied','success']){
    g.start({...snow,enemies:[]});
    if(failed!=='noRescue')use(g,'friend');
    if(failed==='escortDied')g.ally.hp=0;
    g.finish(failed!=='abandoned');
    assert.equal(World.inStock(s,'sulfurSeed'),failed==='success');
    g.action('buy','sulfurSeed');
    if(failed!=='success')assert(!s.bag.sulfurSeed&&s.coins===90)
  }
  assert(World.inStock(Game.create().own,'sulfurSeed'));
  assert.equal(s.bag.sulfurSeed,3);assert.equal(s.coins,81);
  work(g,'pick',-2,1,false,g.w.obstacle(-2,1));
  build(g,'smithy',-2,1);
  work(g,'hoe',1,2);work(g,'sulfurSeed',1,2);
  assert.equal(Game.create().own.plots['1,2'].plant,'sulfur');
  assert(g.award({sulfur:1}));
  g.action('learn','powder');assert(!World.knows(s,'powder'));
  work(g,'water',1,2);g.action('sleep');
  work(g,'hoe',1,2);
  assert.equal(s.bag.sulfur,3);assert.equal(s.bag.sulfurSeed,2);
  g.action('learn','powder');g.action('craft','powder');
  assert.equal(s.bag.powder,1);assert.equal(s.bag.sulfur,1);
  assert(World.knows(Game.create().own,'powder'));
  work(g,'sulfurSeed',1,2);work(g,'hoe',1,2,true);
  assert.equal(s.bag.sulfurSeed,1);
});

test('firearms require both discoveries, and hidden shells gate the shotgun even with a factory',()=>{
  const g=island(),s=g.own;
  build(g,'smithy',-2,1);
  s.objects.push({kind:'factory',x:4,z:4,y:0});
  s.blueprints.push('sulfur');
  Object.assign(s.storage,{iron:80,powder:6,stone:40,wood:40,sulfur:2});
  for(const root of ['powder','furnace']){
    s.learned=[root];
    const before=structuredClone(s.storage);
    for(const k of ['ammo','gun','carbine','shell','shotgun']){
      g.action('learn',k);g.action('craft',k)
    }
    assert.deepEqual(s.learned,[root]);assert.equal(s.bag.ammo,12);
    assert.deepEqual(s.storage,before)
  }
  g.action('learn','powder');g.action('learn','ammo');
  for(const k of ['gun','carbine']){
    g.action('learn',k);assert(World.knows(s,k))
  }
  for(const k of ['shell','shotgun','rifle']){
    assert(!World.visibleSkill(s,k));
    g.action('learn',k);g.action('craft',k);
    assert(!World.knows(s,k)&&!s.bag[k])
  }
  assert(g.award({shellPlan:1}));
  assert(World.visibleSkill(s,'shell'));assert(!World.visibleSkill(s,'shotgun'));
  g.action('learn','shell');
  assert(World.visibleSkill(s,'shotgun'));
  g.action('learn','shotgun');g.action('craft','shell');g.action('craft','shotgun');
  assert.equal(s.bag.shell,World.count.shell);assert.equal(s.weapon,'shotgun');
  const rounds=s.bag.ammo;
  g.start({...snow,enemies:[]});g.tick(.01,{attack:true});
  assert.equal(g.run.c.shots.length,5);
  assert.equal(s.bag.shell,World.count.shell-1);assert.equal(s.bag.ammo,rounds);
  g.finish(true);assert(Inventory.valid(s.pack,s.bag));
  assert(World.knows(Game.create().own,'shotgun'));
});

test('older firearms restore paid research only after the new parent is learned',()=>{
  const old=World.initial();
  old.forgeVersion=2;old.learned=['furnace','gun','carbine','rifle','shotgun'];
  saves.set(Game.SAVE,JSON.stringify(old));
  const g=Game.create(),s=g.own;
  assert.deepEqual(s.learned,['furnace']);
  assert(!World.visibleSkill(s,'shell')&&!World.visibleSkill(s,'shotgun'));
  build(g,'smithy',-2,1);s.blueprints.push('sulfur');
  assert(g.award({sulfur:1,powder:1,ingot:1}));
  g.action('learn','powder');g.action('learn','ammo');
  for(const k of ['gun','carbine'])assert(World.knows(s,k));
  assert(!World.visibleSkill(s,'rifle'));
  assert(!World.visibleSkill(s,'shotgun'));
  assert(g.award({shellPlan:1,iron:1}));g.action('learn','shell');
  assert(World.knows(Game.create().own,'shotgun'))
});

test('a recovered rifle diagram reveals the node but carbine does not pay for it',()=>{
  const g=island(),s=g.own;
  build(g,'smithy',-2,1);
  s.blueprints.push('sulfur');s.learned=['furnace','powder','ammo'];
  assert(g.award({riflePlan:1,iron:12,wood:4,core:1}));
  assert(World.visibleSkill(s,'rifle'));
  assert.match(World.missingSkill(s,'rifle'),/卡宾枪/);
  g.action('learn','rifle');assert(!World.knows(s,'rifle'));
  g.action('learn','carbine');assert(World.knows(s,'carbine'));
  assert(!World.knows(s,'rifle'));assert.equal(World.missingSkill(s,'rifle'),'');
  const iron=s.bag.iron;
  g.action('learn','rifle');
  assert.equal(s.bag.iron,iron-World.skills.rifle.cost.iron);
  assert(World.knows(Game.create().own,'rifle'))
});

test('the longbow needs a real bow branch as well as fiber even after recovery',()=>{
  const g=island(),s=g.own;
  build(g,'smithy',-2,1);
  assert.deepEqual(World.parents('longbow'),['bow','fiber']);
  assert(g.award({longbowPlan:1,softWire:1,wood:10,herb:4}));
  s.blueprints.push('softWire');
  for(const path of [['stoneArrow','bow'],['stoneArrow','crossbow','fiber']]){
    s.learned=path.slice();
    const before=structuredClone(s.pack);
    g.action('learn','longbow');g.action('craft','longbow');
    assert.deepEqual(s.learned,path);assert.deepEqual(s.pack,before)
  }
  g.action('learn','bow');g.action('learn','longbow');
  assert(World.knows(Game.create().own,'longbow'))
});

test('each secret requires its own recovered weapon or diagram as well as its parent',()=>{
  for(const k of World.hidden)for(const item of [k,k+'Plan']){
    const g=island(),s=g.own;
    build(g,'smithy',-2,1);
    const parent=World.skills[k].requires;
    const path=World.parents(k).includes('fiber')?['stoneArrow','bow','fiber']:parent==='ammo'?['furnace','powder','ammo']:
      parent==='carbine'?['furnace','powder','ammo','carbine']:['furnace','blastFurnace'];
    s.blueprints.push('softWire','blastPlan','sulfur');
    s.learned=path;
    assert(g.award(World.skills[k].cost));
    const before=structuredClone(s.bag);
    assert(!World.visibleSkill(s,k));
    g.action('learn',k);assert(!World.knows(s,k));assert.deepEqual(s.bag,before);
    for(const success of [false,true]){
      g.start({...snow,enemies:[]});
      const crate=g.w.objects.find(o=>o.kind==='crate');
      crate.loot={[item]:1};
      use(g,'crate');assert.equal(g.run.loot[item],1);
      g.finish(success);
      assert.equal(World.visibleSkill(s,k),success);
    }
    assert(g.bagOp({action:'store',id:s.pack.items.find(i=>i.k===item).id}));
    assert(World.visibleSkill(Game.create().own,k));
    for(const other of World.hidden)if(other!==k)assert(!World.visibleSkill(s,other));
    s.learned=[];g.action('learn',k);assert(!World.knows(s,k));
    s.learned=path;g.action('learn',k);assert(World.knows(Game.create().own,k))
  }
});

test('every rare item is in the drop table, and old learned diagrams survive migration',()=>{
  const roll=(...values)=>World.smithDrop(false,()=>values.shift());
  assert.deepEqual(roll(.01),{blastPlan:1});assert.deepEqual(roll(.04),{wireSeed:1});
  assert.deepEqual(roll(.5),{});
  World.hidden.forEach((k,i)=>{
    const index=(i+.5)/World.hidden.length;
    assert.deepEqual(roll(.08,index),{[k+'Plan']:1});
    assert.deepEqual(roll(.11,index),{[k]:1})
  });
  const old=World.initial();old.forgeVersion=1;old.learned=['furnace','fanbow','rapier'];
  const s=Game.decode(old);
  for(const k of ['fiber','blastFurnace','stoneArrow','fanbow','rapier'])assert(World.knows(s,k));
  assert(!World.visibleSkill(s,'greatsword'));
  assert.deepEqual(Game.decode(structuredClone(s)),s);
  assert.throws(()=>Game.decode({...s,blueprints:[]}))
});

test('fanbow consumes three arrows per volley, iron first, and leaves a short load untouched',()=>{
  const g=island(),s=g.own;
  assert(g.award({fanbow:1,ironArrow:4,stoneArrow:4}));
  g.action('equip','fanbow');g.start({...snow,enemies:[]});
  for(const [iron,stone,bonuses] of [[1,4,[10,10,10]],[0,2,[4,10,4]]]){
    g.tick(.01,{attack:true});
    assert.deepEqual(g.run.c.shots.map(a=>a.damage-World.armory.fanbow.damage),bonuses);
    assert.equal(s.bag.ironArrow,iron);assert.equal(s.bag.stoneArrow,stone);
    assert(Inventory.valid(g.pack(),s.bag));
    advance(g,1)
  }
  g.tick(.01,{attack:true});assert.equal(g.run.c.shots.length,0);
  assert.equal(g.p.attack,0);assert.equal(s.bag.stoneArrow,2);
  g.finish(false);assert(Inventory.valid(s.pack,s.bag))
});

test('legacy bows and revolvers in the pack or storage keep their diagrams',()=>{
  const g=island();
  assert(g.award({gun:1}));
  g.own.storage.bow=1;
  delete g.own.forgeVersion;
  const save=Game.decode(g.own);
  for(const id of ['furnace','bow'])assert(World.knows(save,id));
  assert(save.blueprints.includes('gunPlan'));
  assert(!World.knows(save,'gun')&&!World.knows(save,'powder'));
  assert.equal(save.bag.gun,1);assert.equal(save.storage.bow,1);
});

test('a shotgun pushes the shooter back, and cannot push through a wall',()=>{
  for(const blocked of [false,true]){
    const g=island();
    assert(g.award({shotgun:1,shell:1}));g.action('equip','shotgun');
    g.start({...snow,enemies:[]});
    const {x,z}=g.p;
    if(blocked)g.w.solid=(px,pz)=>px<x-.185;
    g.tick(1/60,{attack:true,aim:{x:x+3,z}});
    advance(g,.4);
    assert.equal(g.p.z,z);
    if(blocked)assert(g.p.x>=x-.005);
    else assert(g.p.x<x-.2);
  }
});

test('old passive nodes migrate to the matching plans and spells without charging twice',()=>{
  const s=World.initial();delete s.forgeVersion;
  s.learned=['vitality','book','magicBook','castingUnit','staff','ward','flame','masonry','loading','potency','tonic'];
  assert.deepEqual(Game.decode(s).learned,['vitality','book','magicBook','castingUnit','staff','fireball','lightning','saber','maul','elixir','stoneSkin','blastFurnace','furnace']);
});

test('trade is home-only, pays once, and cannot charge for items that do not fit',()=>{
  const g=island(),s=g.own;
  assert(g.award({scrap:3,watch:1}));
  g.action('sell','scrap');
  assert.equal(s.coins,0);
  build(g,'market',-2,1);
  const iron=s.bag.iron;
  g.action('buy','iron');
  assert.equal(s.bag.iron,iron);
  g.action('sell','scrap');
  assert.equal(s.bag.scrap,2);
  g.action('sellAll','scrap');g.action('sell','watch');g.action('sell','watch');
  const total=3*World.sell.scrap+World.sell.watch;
  assert.equal(s.coins,total);
  g.action('buy','iron');
  assert.equal(s.bag.iron,iron+2);
  assert.equal(s.coins,total-World.shop.iron.price);
  assert(Inventory.valid(s.pack,s.bag));
  assert.equal(Game.create().own.coins,s.coins);
  const coins=s.coins;
  g.start(snow);g.action('buy','core');g.finish(false);
  assert.equal(s.coins,coins);
  assert(g.bagOp({action:'change',type:'none'}));
  g.action('buy','wood');
  assert.equal(s.coins,coins);
  assert(Inventory.valid(s.pack,s.bag));
});

test('trade drops use independent expedition copies and include common and valuable items',()=>{
  const sample=(guard,roll,pick)=>{const seq=[roll,pick,.99];return World.valuables(guard,()=>seq.shift())};
  assert.deepEqual(sample(false,.1,0),{scrap:3});
  assert.deepEqual(sample(true,.1,0),{vase:1});
  assert.deepEqual(sample(false,.01,.99),{watch:1});
  const g=island(),original=structuredClone(snow);
  g.start(snow);
  const chest=use(g,'crate');
  const k=Object.keys(chest.loot).find(k=>World.sell[k]);
  assert(k&&g.run.loot[k]);
  g.interact();assert.equal(g.container.grid.items.length,0);
  g.finish(false);
  assert(!g.own.bag[k]);
  assert.deepEqual(snow,original);
});

test('a found staff can be held before studying it, but cannot cast a known book spell',()=>{
  const g=island();
  g.own.learned=['book','magicBook'];
  assert(g.award({staff:1}));
  assert(g.bagOp({action:'equip',k:'staff'}));
  assert.equal(g.heldWeapon(),'staff');
  assert.equal(Game.decode(structuredClone(g.own)).weapon,'staff');
  assert(!g.bagOp({action:'spell',k:'pulse'}));
  g.start(snow);
  g.tick(1/60,{attack:true});
  assert.equal(g.weapon,'staff');
  assert.equal(g.run.c.shots.length,0);
  assert.equal(g.p.mana,100)
});

test('older saves default to no skills or coins and invalid progression is rejected',()=>{
  const old=World.initial();
  delete old.coins;delete old.learned;
  const s=Game.decode(old);
  assert.equal(s.coins,0);assert.deepEqual(s.learned,[]);
  assert.throws(()=>Game.decode({...s,spell:'frost'}));
  assert.throws(()=>Game.decode({...s,bookSpell:'slime'}));
  assert.equal(Game.decode({...s,bookSpell:undefined}).bookSpell,'pulse');
  for(const learned of [['flame'],['ward','ward'],['bogus']])assert.throws(()=>Game.decode({...s,learned}));
  assert.throws(()=>Game.decode({...s,coins:-1}));
});

test('starting island, placement collision, demolition and full material refund',()=>{
  const g=island(),bag=g.s.bag;
  assert.equal(g.w.floor(g.p.x,g.p.z),0);
  assert.equal(g.w.floor(0,9),0);
  assert(g.has('workshop') && g.has('cabin'));
  const wood=bag.wood;
  for(const [x,z] of [[0,1],[2,1],[4,-3],[14,12]]) build(g,'fence',x,z);
  assert.equal(bag.wood,wood);
  g.peer=g.actor(1,2);
  build(g,'fence',1,2);
  assert.equal(bag.wood,wood);
  g.peer=null;
  build(g,'fence',1,2);
  const fence=g.s.objects.find(o=>o.built && o.kind==='fence');
  assert(fence);
  assert.equal(g.w.obstacle(1,2),fence);
  assert.equal(bag.wood,wood-World.recipes.fence.wood);
  work(g,'pick',1,2,false,fence);
  assert(!g.s.objects.includes(fence));
  assert.equal(bag.wood,wood);
  build(g,'fence',1,2);
  work(g,'pick',1,2,true,g.w.obstacle(1,2));
  assert(!g.w.obstacle(1,2));
  assert.equal(bag.wood,wood);
  const original=g.s.objects.find(o=>o.kind==='cabin');
  place(g,-4,0);
  work(g,'pick',-4,-2,true,original);
  assert(g.has('cabin'));
});

for(const kind of ['woodDoor','fenceGate'])test(kind+' closes a room, opens both ways and saves its state',()=>{
  const g=island(),wood=g.s.bag.wood;
  Object.assign(g.s,{objects:[],plots:{},edits:{}});
  // Leave the middle of the east wall clear for a player-built door.
  for(let x=-2;x<=2;x++)for(let z=-1;z<=3;z++){
    if((Math.abs(x)===2||Math.abs(z-1)===2)&&!(x===2&&z===1))g.s.edits[World.key(x,z)]=[0,1,2];
  }
  g.changed(true);
  assert(g.sight().full);
  build(g,kind,2,1);
  const door=g.w.obstacle(2,1);
  assert.equal(door.kind,kind);
  assert(g.w.turned.has(door));
  assert.equal(g.s.bag.wood,wood-World.recipes[kind].wood);
  assert.equal(g.sight().sun,1/3);
  assert.equal(g.sight().visible({x:3,z:1}),kind==='fenceGate');
  g.interact(door);
  assert(!door.open,'out of reach');
  g.tick(.5,{x:1});
  assert(g.p.x<1.5,'closed door blocks movement');
  assert.equal(g.find(),door);
  g.s.minute=0;
  assert.equal(g.sight().at(2,1),0);
  g.useNearby();
  assert(door.open,'can leave in the dark');
  assert(!g.w.obstacle(2,1));
  assert(!Game.create().w.obstacle(2,1),'open state survives reload');
  g.s.minute=480;
  assert.equal(g.sight().sun,1/3,'opening the door keeps the room indoors');
  assert(g.sight().visible({x:3,z:1}));
  g.tick(.16,{x:1});
  assert.equal(Math.round(g.p.x),2);
  g.useNearby();
  assert(door.open,'cannot close on a player');
  g.tick(.25,{x:1});
  assert(g.p.x>2.64&&g.sight().full);
  g.peer=g.actor(2,1);
  g.useNearby();
  assert(door.open,'cannot close on a visitor');
  g.peer=null;
  g.useNearby();
  assert.equal(Game.create().w.obstacle(2,1)?.kind,kind,'closed state survives reload');
  g.useNearby();
  g.tick(.5,{x:-1});
  assert(g.p.x<1.5&&!g.sight().full);
  work(g,'pick',2,1,false,door);
  assert.equal(g.s.bag.wood,wood);
  assert(g.sight().full,'demolishing the door breaks the ring');
});

test('old player classes are discarded without changing residents, progression or equipment',()=>{
  const g=island(),s=g.own;
  s.friends.push({skin:1,job:'stone'});
  s.learned=['vitality'];
  s.job='warden';
  g.save();
  const h=Game.create();
  assert(!Object.hasOwn(h.own,'job'));
  assert.equal(h.own.friends[0].job,'stone');
  assert.equal(h.p.maxHp,120);assert.deepEqual(h.pack(),g.pack());
  h.action('job','warden');
  assert(!Object.hasOwn(h.own,'job'));assert.equal(h.p.maxHp,120)
});

test('the starter sword is usable immediately and learning its recipe produces separate ordinary swords',()=>{
  const g=island(),s=g.own;
  assert.equal(s.bag.sword,1);
  g.action('equip','sword');
  assert.equal(s.weapon,'sword');
  build(g,'smithy',-2,1);
  Object.assign(s.storage,{iron:7,wood:8});
  const locked=structuredClone(s);
  g.action('learn','sword');g.action('craft','sword');
  assert.deepEqual(s,locked);
  g.action('learn','furnace');
  assert.equal(World.recipeLock(s,'sword'),'先学习短剑');
  const before=structuredClone(s);
  g.action('craft','sword');
  assert.deepEqual(s,before);
  g.action('learn','sword');
  assert.equal(World.recipeLock(s,'sword'),'');
  assert.equal(s.bag.sword,1);
  assert.equal(s.storage.iron,before.storage.iron-1);
  assert.equal(s.bag.wood,before.bag.wood-1);
  const make=()=>{
    const count=World.available(s,'sword'),iron=World.available(s,'iron'),wood=World.available(s,'wood');
    g.action('craft','sword');
    assert.equal(World.available(s,'sword'),count+1);
    assert.equal(World.available(s,'iron'),iron-2);
    assert.equal(World.available(s,'wood'),wood-2);
    assert.equal(s.weapon,'sword');
    assert(!Object.hasOwn(s,'upgrade'));
    assert(Inventory.valid(s.pack,s.bag));
  };
  make();
  const swords=s.pack.items.filter(i=>i.k==='sword');
  assert.equal(swords.length,2);
  assert.notEqual(swords[0].id,swords[1].id);
  assert(g.bagOp({action:'store',id:swords[0].id}));
  assert.equal(s.weapon,'sword');
  assert(g.bagOp({action:'store',id:swords[1].id}));
  assert.equal(s.weapon,'unarmed');
  assert.equal(s.storage.sword,2);
  make();
  assert.equal(s.bag.sword,1);
  assert(g.bagOp({action:'withdraw',k:'sword',one:true}));
  make();
  assert.equal(s.bag.sword,3);
  assert.equal(s.storage.sword,1);
  const exhausted=structuredClone(s);
  g.action('craft','sword');
  assert.deepEqual(s,exhausted);
});

test('disabled workshop recipes do not spend materials',()=>{
  const g=island(),s=g.own;
  assert(g.has('workshop'));
  build(g,'smithy',-2,1);
  g.action('learn','furnace');
  assert(World.knows(s,'furnace'));
  Object.assign(s.storage,{ironOre:4,iron:5,wood:20,stone:10,turnip:3,core:2});
  const before=structuredClone(s);
  for(const k of ['ingot','helmet','armor','med','pass','seed','spore','block']){
    assert(!Object.hasOwn(World.plans,k));
    g.action('craft',k)
  }
  for(const k of ['gun','bow','ammo'])g.action('craft',k);
  assert.deepEqual(s,before);
});

test('failed run discards loot, successful return unlocks factory, then ammo',()=>{
  const g=island(),s=g.s;
  clearSite(g);
  g.award({iron:3,core:1});
  assert.match(World.buildError(s,g.w,g.p,'factory',4,4),/科技|图纸/);
  build(g,'factory',4,4);
  assert(!g.has('factory'));
  const before={...s.bag};
  for(const success of [false,true]) {
    g.start({...snow,enemies:[]});
    assert(!use(g,'door').open);
    use(g,'npc');
    use(g,'npc');
    assert.equal(g.run.loot.brassKey,1);
    assert(use(g,'door').open);
    use(g,'crate',o=>o.loot.blueprint);
    assert.equal(g.run.loot.blueprint,1);
    assert(!s.blueprints.includes('blueprint'));
    if(success) extract(g);
    else {
      g.p.hp=0;
      g.tick(1/30,{});
      assert(g.w.home);
      assert.deepEqual(s.bag,before);
      assert(!s.blueprints.includes('blueprint'));
    }
  }
  assert.equal(s.returned,1);
  assert(s.blueprints.includes('blueprint'));
  place(g,4,2);
  build(g,'factory',4,4);
  assert(g.has('factory'));
  learnRanged(g,'gun');
  g.action('craft','gun');
  assert.equal(s.weapon,'gun');
  const ammo=s.bag.ammo;
  g.action('craft','ammo');
  assert.equal(s.bag.ammo,ammo);
  g.action('sleep');
  work(g,'hoe',3,2);
  assert.equal(s.bag.herb,2);
  g.action('craft','ammo');assert.equal(s.bag.ammo,ammo);
  assert(g.award({powder:1}));
  g.action('craft','ammo');
  assert.equal(s.bag.ammo,ammo+World.count.ammo);
  assert.equal(s.bag.herb,2);assert.equal(s.bag.powder,0);
  const saved=Game.create();
  assert(saved.has('factory'));
  assert.equal(saved.s.weapon,'gun');
  work(g,'pick',4,4,true,s.objects.find(o=>o.kind==='factory'));
  assert(!g.has('factory'));
  assert(s.blueprints.includes('blueprint'));
});

test('a recovered pass opens the port, lens enables greenhouse',()=>{
  const g=island(),s=g.s;
  assert(g.award({pass:1}));
  g.start({...port,enemies:[]});
  assert(use(g,'door').open);
  use(g,'crate',o=>o.loot.lens);
  use(g,'npc');
  extract(g);
  clearSite(g);
  build(g,'greenhouse',4,4);
  assert(g.has('greenhouse'));
  learnRanged(g,'bow');
  g.action('craft','bow');
  assert.equal(s.weapon,'bow');
  const bag={...s.bag};
  g.action('craft','bow');
  assert.deepEqual(s.bag,bag);
  work(g,'seed',4,1);
  work(g,'water',4,1);
  advance(g,23);
  assert(s.plots['4,1'].age>=36);
});

test('dry plots pause growth, harvest restores seeds and a hoe can reclaim a plot',()=>{
  const g=island(),s=g.s,bag=s.bag;
  const seeds=bag.seed;
  work(g,'hoe',1,2);
  work(g,'seed',1,2);
  assert.equal(bag.seed,seeds-1);
  advance(g,41);
  const plot=s.plots['1,2'];
  assert.equal(plot.age,0);
  work(g,'water',1,2);
  advance(g,37);
  assert(plot.age>=36);
  work(g,'hoe',1,2);
  assert.equal(bag.seed,seeds);
  assert.equal(bag.turnip,2);
  assert.equal(s.crops,1);
  assert(!plot.water && !plot.plant);
  g.action('craft','med');
  assert.equal(bag.turnip,2);
  const meds=bag.med;
  g.p.hp=22;
  g.heal();
  assert.equal(bag.med,meds-1);
  assert.equal(g.p.hp,67);
  work(g,'seed',1,2);
  work(g,'pick',1,2);
  assert(!s.edits['1,2']);
  work(g,'hoe',1,2,true);
  assert(!s.plots['1,2']);
  assert.equal(bag.seed,seeds);
});

test('sleep lands at the next morning without skipping or repeating a day',()=>{
  const g=island(),s=g.s;
  for(const minute of [480,481,1439,0,479]) {
    s.day=4;s.minute=minute;
    g.p.hp=1;g.p.energy=0;
    g.action('sleep');
    assert.equal(s.day,minute>=480 ? 5 : 4,'starting minute '+minute);
    assert.equal(s.minute,480);
    assert.equal(g.p.hp,g.p.maxHp);
    assert.equal(g.p.energy,100);
  }
});

test('home projects combine carried and stored ingredients without withdrawing them first',()=>{
  const g=island(),s=g.own;
  assert(g.bagOp({action:'unload'}));
  assert.equal(s.bag.block,0);
  g.select('block');g.beginWork({x:1,z:2,y:0});
  advance(g,.6);
  assert.equal(g.w.floor(1,2),1);assert.equal(s.storage.block,11);
  work(g,'hoe',1,3);work(g,'seed',1,3);
  assert.equal(s.plots['1,3'].plant,'turnip');assert.equal(s.storage.seed,5);
  assert(g.bagOp({action:'withdraw',k:'wood',one:true}));
  assert.equal(World.available(s,'wood'),14);
  s.objects.push({kind:'enchant',x:4,z:4,y:0});
  s.storage.herb=1;
  s.learned.push('book');
  g.action('craft','book');
  assert.equal(s.bag.book,1);assert.equal(s.storage.herb,0);
  assert.equal(s.bag.wood,0);assert.equal(s.storage.wood,12);assert.equal(s.storage.iron,3);
  assert.equal(World.buildError(s,g.w,g.p,'gym',-2,1),'');
  build(g,'gym',-2,1);
  assert(g.has('gym'));assert.equal(s.storage.wood,7);
  assert.equal(s.storage.stone,7);assert.equal(s.storage.iron,2);
  s.storage.turnip=1;
  g.action('learn','vitality');assert(s.learned.includes('vitality'));
  assert.equal(s.storage.turnip,0);assert.equal(s.storage.stone,5);
  g.action('expand');
  assert.equal(s.level,1);assert.equal(s.storage.wood,1);assert.equal(s.storage.stone,1);
  assert.deepEqual(Game.create().own.storage,s.storage);
  assert(Inventory.valid(s.pack,s.bag))
});

test('failed crafting and an invalid placement spend neither stored nor carried ingredients',()=>{
  const g=island(),s=g.own;
  assert(g.bagOp({action:'change',type:'none'}));
  assert(g.bagOp({action:'withdraw',k:'iron',one:true}));
  s.objects.push({kind:'smithy',x:-2,z:1,y:0});
  s.learned.push('stoneArrow','crossbow');
  const before=structuredClone(s);
  g.action('craft','crossbow');
  g.action('craft','pass');
  work(g,'block',0,1);
  assert.deepEqual(s,before);
  assert(g.bagOp({action:'store',id:s.pack.items.find(i=>i.k==='med').id}));
  g.start({...snow,enemies:[]});g.p.hp=10;g.heal();
  assert.equal(g.p.hp,10);assert.equal(s.storage.med,3);
  g.action('craft','stoneArrow');assert.equal(s.storage.stone,before.storage.stone)
});

test('mining yields raw ore and only the smithy can turn it into iron sheets after research',()=>{
  const g=island(),initial=g.s.bag.iron;
  for(const [kind,n] of [['ore',4],['rock',1]]){
    const o=g.s.objects.find(a=>a.kind===kind),before=g.s.bag.ironOre||0;
    place(g,o.x,o.z);
    work(g,'pick',o.x,o.z,false,o);
    assert.equal(g.s.bag.ironOre,before+n);
    assert.equal(g.s.bag.iron,initial)
  }
  g.action('craft','iron');
  assert.equal(g.s.bag.ironOre,5);assert.equal(g.s.bag.iron,initial);
  place(g,0,1);
  build(g,'smithy',-2,1);
  g.action('craft','iron');
  assert.equal(g.s.bag.ironOre,5);
  g.action('learn','furnace');
  const iron=g.s.bag.iron;
  g.action('craft','iron');
  assert.equal(g.s.bag.ironOre,4);assert.equal(g.s.bag.iron,iron+1);
  assert(Inventory.valid(g.pack(),g.s.bag))
});

test('terracing, shaft, traversable tunnel, cutaway, bedrock and protection',()=>{
  const g=island(),s=g.s;
  const blocks=s.bag.block;
  const iron=s.bag.iron;
  work(g,'block',0,1);
  work(g,'pick',0,1);
  assert.equal(s.bag.block,blocks);
  work(g,'block',1,2);
  assert.equal(g.w.floor(1,2),1);
  assert.equal(s.bag.block,blocks-1);
  work(g,'pick',1,2);
  assert.equal(s.bag.block,blocks);
  place(g,1,2);
  for(let depth=1;depth<=3;depth++) {
    work(g,'pick',1,2);
    assert.equal(g.p.y,-depth);
  }
  work(g,'pick',1,3,true);
  assert.equal(g.w.floor(1,3),0);
  assert.equal(g.w.floor(1,3,-3),-3);
  assert(g.w.roof(1,3,-3));
  assert.equal(g.w.visible(1,3,-1),-3);
  for(let i=0;i<15;i++) g.tick(1/60,{z:1});
  assert.equal(Math.round(g.p.z),3);
  assert.equal(g.p.y,-3);
  const restored=Game.create();
  assert.deepEqual(restored.w.get(1,3),g.w.get(1,3));
  assert(restored.w.roof(1,3,-3));
  g.action('home');
  assert.deepEqual([g.p.x,g.p.y,g.p.z],[0,0,1]);
  place(g,1,2,-3);
  for(let i=0;i<6;i++) work(g,'pick',1,2);
  assert.equal(g.p.y,World.bottom);
  assert.deepEqual(g.w.get(1,2),[World.bottom]);
  assert.equal(s.bag.iron,iron);
  assert(s.bag.ironOre>0);
});

test('island expansion preserves terrain edits, charges once and stops at level three',()=>{
  const g=island(),s=g.s;
  const boat=s.objects.find(o=>o.kind==='boat');
  work(g,'block',1,2);
  g.award({wood:40,stone:30,core:3});
  for(let i=0;i<3;i++) {
    const count=g.w.tiles.length, cost=g.expandCost(), before={...s.bag};
    g.action('expand');
    assert.equal(s.level,i+1);
    assert(g.w.tiles.length>count);
    for(const [k,v] of Object.entries(cost)) assert.equal(s.bag[k],before[k]-v);
    assert.equal(g.w.floor(1,2),1);
    assert.equal(g.w.floor(boat.x,boat.z),null,'boat stranded by expansion');
  }
  const before={...s.bag};
  g.action('expand');
  assert.equal(s.level,3);
  assert.deepEqual(s.bag,before);
  assert.equal(Game.create().s.level,3);
});

test('shoreline reclamation is contiguous and cannot bury a player',()=>{
  const g=island(),s=g.s,stock=s.bag.block;
  place(g,-3,6);
  work(g,'block',-3,6);
  work(g,'block',-3,8);
  assert.equal(s.bag.block,stock);
  assert.equal(g.w.floor(-3,8),null);
  work(g,'block',-3,7);
  work(g,'block',-3,8);
  assert.equal(g.w.floor(-3,7),0);
  assert.equal(g.w.floor(-3,8),0);
  assert.equal(s.bag.block,stock-2);
});

test('skin index zero is a valid candidate and leaving the extraction circle cancels boarding',()=>{
  const g=island();
  g.action('candidate',0);
  g.start({...snow,enemies:[]});
  use(g,'friend');
  assert.equal(g.ally.skin,0);
  const [x,z]=snow.exit;
  Object.assign(g.ally,{x,z});
  use(g,'exit');
  assert(g.run.exiting);
  place(g,...snow.spawn);
  g.tick(1/30,{});
  assert(!g.run.exiting);
  extract(g);
  assert.equal(g.s.friends[0].skin,0);
});

test('custom friend must survive extraction, then gathers resources or waters plots',()=>{
  const g=island(),s=g.s;
  const custom=Skins.parse(JSON.stringify({...Skins.builtins[0],name:'小潮'}));
  const id=Skins.builtins.length;
  s.custom.push(custom);
  g.action('skin',id);
  g.action('candidate',id);
  assert.equal(s.queue[0],id);
  for(const alive of [false,true]) {
    g.start({...snow,enemies:[]});
    use(g,'friend');
    assert.equal(g.ally.skin,id);
    if(!alive) {
      g.ally.hp=0;
      g.tick(1/30,{});
      assert(!g.ally);
    }
    extract(g);
    assert.equal(s.friends.length,alive?1:0);
    assert.equal(s.queue.includes(id),!alive);
  }
  const wood=s.bag.wood,stone=s.bag.stone;
  advance(g,41);
  assert.equal(s.bag.wood,wood+2);
  g.action('worker',0);
  advance(g,41);
  assert.equal(s.bag.stone,stone+2);
  g.action('worker',0);
  work(g,'hoe',1,2);
  work(g,'seed',1,2);
  advance(g,1);
  assert(s.plots['1,2'].water);
  g.save();
  const restored=Game.create();
  assert.equal(restored.mySkin.name,custom.name);
  assert.equal(restored.skin(restored.s.friends[0].skin).name,custom.name);
  assert.equal(restored.s.friends[0].job,'farm');
  assert.deepEqual(restored.s.plots,s.plots);
});

test('removing a candidate keeps the outfit and permits an empty rescue list',()=>{
  const g=island(),s=g.own,id=Skins.builtins.length;
  s.custom.push({...Skins.builtins[1],name:'海盐'});
  g.action('skin',id);
  g.action('candidate',id);
  g.action('removeCandidate',id);
  assert.deepEqual(s.queue,[1,2,3]);
  assert.equal(g.mySkin.name,'海盐');
  g.action('candidate',id);
  assert.equal(s.queue[0],id);
  for(const i of [...s.queue])g.action('removeCandidate',i);
  const restored=Game.create();
  assert.equal(restored.mySkin.name,'海盐');
  restored.start(snow);
  assert.equal(restored.run.candidate,null);
  assert(restored.w.objects.find(o=>o.kind==='friend').taken);
});

test('skin deletion remaps the queue, outfit and workers without changing identities',()=>{
  const g=island(),s=g.own,id=Skins.builtins.length;
  for(const name of ['小潮','海盐','小岛','海星'])s.custom.push({...Skins.builtins[1],name});
  s.friends.push({skin:id+2,job:'farm'});
  s.queue=[id+1,3,id+3,id,0];
  g.action('skin',id+3);
  g.tick(1/60,{});
  for(const bad of [0,id-1,id+.5,id+4,NaN])g.action('deleteSkin',bad);
  assert.equal(s.custom.length,4);
  g.action('deleteSkin',id+1);
  assert.deepEqual(s.queue,[3,id+2,id,0]);
  assert.equal(g.mySkin.name,'海星');
  assert.equal(g.skin(g.locals[0].skin).name,'小岛');
  g.action('deleteSkin',id+1);
  assert.equal(g.skin(g.locals[0].skin).name,'小岛');
  g.action('deleteSkin',id+1);
  assert.equal(g.mySkin,Skins.builtins[0]);
  assert.deepEqual(s.queue,[3,id,0]);
  const restored=Game.create(),f=restored.own.friends[0];
  assert.equal(restored.own.skin,0);
  assert.deepEqual(restored.own.custom.map(m=>m.name),['小潮']);
  assert.deepEqual(restored.own.queue,[3,id,0]);
  assert.equal(f.job,'farm');
  restored.own.custom.push({...Skins.builtins[2],name:'小岛'});
  restored.action('skin',id+1);
  assert.deepEqual(restored.mySkin.parts,Skins.builtins[2].parts);
  assert.deepEqual(restored.skin(f.skin).parts,Skins.builtins[1].parts);
  restored.action('candidate',f.skin);
  assert(!restored.own.queue.includes(f.skin));
  restored.start(snow);
  restored.action('deleteSkin',id);
  restored.action('removeCandidate',3);
  assert.equal(restored.own.custom.length,2);
  assert.equal(restored.own.queue[0],3);
});

test('guest actions leave the island unchanged and malformed saves fall back to a fresh island',()=>{
  const g=island(),before=JSON.stringify(g.s);
  g.guest=true;
  g.action('removeCandidate',1);
  g.action('craft','stoneArrow');
  g.action('expand');
  g.action('sleep');
  work(g,'hoe',1,2);
  build(g,'lamp',1,2);
  assert.equal(JSON.stringify(g.s),before);
  saves.set(Game.SAVE,'{broken');
  assert.equal(JSON.stringify(Game.create().s),before);
});
