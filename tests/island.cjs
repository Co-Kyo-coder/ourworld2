'use strict';
const wh=require('./warehouse-fixture.cjs');
const {expand}=require('./game-fixture.cjs');
// Run with node tests/island.cjs. Use the real world, simulation and save format.
const assert = require('node:assert/strict');
const {test} = require('node:test');
const snow = require('../maps/01-snowpost.json');
const port = require('../maps/02-tideport.json');
const {saves,island}=require('./game-fixture.cjs').install({persist:true});
require('../src/carry.js');

const loot=require('./loot-actions.cjs');
function study(g,k){
  const item=g.pack().items.find(i=>i.k===k);
  assert(item,k);
  return g.bagOp({action:'useDiagram',k,id:item.id})
}
function place(g,x,z,y=0) {
  Object.assign(g.p,{x,z,y});
}
function work(g,tool,x,z,right=false,o=null) {
  g.select(tool);
  g.work({x,z,y:g.w.visible(x,z,10),o},right);
  // Construction and research assertions below use the post-pickup balance.
  g.finishHomeLoot();
}
function build(g,kind,x,z) {
  g.build=kind;
  g.tool='hammer';
  g.work({x,z,y:g.w.floor(x,z)});
}
function expandTo(g,level){
  while(g.own.level<level){
    wh.seed(g.own,g.expandCost());
    expand(g)
  }
}
// For tests of production or placement, start with just that building researched.
function buildKnown(g,kind,x,z){
  if(!World.knows(g.own,kind))g.own.learned.push(kind);
  if(!World.afford(g.own,World.recipes[kind]))assert(g.award(Object.fromEntries(
    Object.entries(World.originalRecipes[kind]).map(([k,n])=>[k,n*2]))));
  build(g,kind,x,z)
}
function removeStation(g,kind){
  if(kind==='factory')g.own.objects=g.own.objects.filter(o=>o.kind!==kind);
  else work(g,'pick',-2,1,false,g.w.obstacle(-2,1))
}
function addFactory(g){
  g.own.blueprints.push('blueprint');
  g.own.objects.push({kind:'factory',x:4,z:4,y:0,built:true})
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
  buildKnown(g,'smithy',-2,1);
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
  const z=o.z+Number(kind==='door'||kind==='container'&&g.w.solid(o.x,o.z));
  place(g,o.x,z,g.w.floor(o.x,z));
  return loot.collectTarget(g,o,d=>place(g,d.x,d.z,d.y),()=>loot(g,Inventory));
}
function extract(g) {
  const [x,z]=g.w.map.exit;
  for(const ally of g.run.allies)Object.assign(ally,{x,z});
  use(g,'exit');
  assert(g.run.exiting);
  advance(g,2.6);
  assert.equal(g.run,null);
  assert(g.w.home);
}

test('island upgrades spread research through level 7 and keep the starting tower and workshop usable',()=>{
  const g=island();
  assert.equal(g.own.level,0);
  assert(g.has('tower')&&g.has('workshop'));
  assert.deepEqual(World.islandLevels.slice(1,8).map(row=>Object.keys(row.nodes)),[
    ['grassNest','market','waterPurifier','recipeStand','woodDoor','fenceGate'],
    ['foodMarket','stove','pot','mill','lamp'],
    ['tower','armsMarket','factory','gym','enchant'],
    ['blastFurnace','quarry','lumberyard','oven','slotMachine'],
    ['largeCabin','accessoryBench','bench','sofa'],
    ['metallurgy','supplyMarket','sign','roulette'],
    ['loadoutStation','workshop','expeditionPost']
  ]);
  for(const [level,row] of World.islandLevels.entries()){
    for(const id of Object.keys(row.nodes))assert.equal(World.skills[id].level,level,id)
  }
});

test('only the cabin starts unlocked and all rows require the island level and their own materials',()=>{
  const g=island(),s=g.own,ids=Object.keys(World.recipes).filter(k=>k!=='cabin');
  assert.deepEqual(Object.keys(World.trees.cabin.nodes).sort(),ids.sort());
  assert(!World.buildLock(s,'cabin'));
  g.select('hammer');
  for(const [group,kinds] of Object.entries(World.buildGroups))for(const k of kinds){
    g.chooseBuild(group,k);assert.equal(g.build,k==='cabin'?k:null);
    if(k!=='cabin')assert.match(World.buildLock(s,k),/木屋科技树/)
  }
  const before=structuredClone(s);
  build(g,'smithy',-2,1);assert.deepEqual(s,before);
  for(const [i,row] of World.islandLevels.entries()){
    for(const k of Object.keys(row.nodes))wh.seed(s,World.skills[k].cost);
    if(i){
      const locked=structuredClone(s);
      for(const k of Object.keys(row.nodes))g.action('learn',k);
      g.action('expand',i+1);assert.deepEqual(s,locked);
      wh.seed(s,row.cost);expand(g,i);assert.equal(s.level,i)
    }
    for(const k of Object.keys(row.nodes)){
      const cost=World.skills[k].cost;
      const stock=Object.fromEntries(Object.keys(cost).map(id=>[id,World.available(s,id)]));
      g.action('learn',k);g.action('learn',k);
      assert.equal(World.buildLock(s,k),'',k);
      for(const [id,n] of Object.entries(cost))assert.equal(World.available(s,id),stock[id]-n)
    }
  }
  const restored=Game.create().own;
  for(const k of ids)assert(!World.buildLock(restored,k),k);
  assert.equal(restored.level,12)
});

test('removing the cabin blocks new research and expansion but never its own reconstruction',()=>{
  const g=island(),s=g.own;
  const o=s.objects.find(o=>o.kind==='cabin');
  place(g,o.x,o.z+2);g.select('pick');g.work({...o,o},false,true);
  assert(!g.has('cabin'));
  const before=structuredClone(s);
  g.action('learn','warehouse');g.action('expand');
  assert.deepEqual(s,before);assert(!World.buildLock(s,'cabin'));
  place(g,-5,-2);
  for(const z of [-1,-3])work(g,'pick',-6,z,false,g.w.obstacle(-6,z));
  place(g,-4,0);
  wh.seed(s,{wood:20,stone:12});
  g.select('hammer');g.chooseBuild('建筑','cabin');assert.equal(g.build,'cabin');
  assert(g.work({x:-4,z:-2,y:0}));assert(g.has('cabin'));
  g.action('learn','warehouse');assert(World.knows(s,'warehouse'))
});

test('the large cabin cannot be researched with full materials until the island reaches level 5',()=>{
  const g=island(),s=g.own;
  s.level=4;g.changed(true);
  wh.seed(s,g.expandCost());wh.seed(s,World.skills.largeCabin.cost);
  assert(World.afford(s,World.skills.largeCabin.cost));
  const before=structuredClone(s);
  g.action('learn','largeCabin');
  assert.deepEqual(s,before);
  assert(World.buildLock(s,'largeCabin'));
  expand(g,5);assert.equal(s.level,5);
  g.action('learn','largeCabin');
  assert(!World.buildLock(s,'largeCabin'));
  assert(World.knows(Game.create().own,'largeCabin'))
});

function buildLargeCabin(turn=0){
  const g=island(),s=g.own;
  s.level=5;
  // Level the northern ridge for the long side when the house faces east or west.
  for(let x=6;x<=10;x++)s.edits[World.key(x,-4)]=[0];
  g.changed(true);
  wh.seed(s,World.skills.largeCabin.cost);
  wh.seed(s,World.recipes.largeCabin);
  g.action('learn','largeCabin');
  // Clear the eastern flat and remove the starter cabin to isolate the new workbench.
  s.objects=s.objects.filter(o=>o.kind==='warehouse');s.plots={};g.changed(true);
  place(g,1,0);
  g.select('hammer');g.chooseBuild('建筑','largeCabin');
  assert.equal(g.build,'largeCabin');
  for(let i=0;i<turn;i++)g.rotatePlacement();
  assert(g.work({x:6,z:0,y:0}));
  return Game.create()
}

test('the large cabin follows the cabin and its doorway and workbench rotate together after saving',()=>{
  assert.deepEqual(World.parents('largeCabin'),['cabin']);
  for(const [turn,[x,z]] of [[0,1],[-1,0],[0,-1],[1,0]].entries()){
    const g=buildLargeCabin(turn),house=g.s.objects.find(o=>o.kind==='largeCabin');
    assert(house);assert(!g.s.objects.some(o=>o.kind==='cabin'));
    const depth=()=>(g.p.x-house.x)*x+(g.p.z-house.z)*z;
    let opened;
    g.menu=k=>opened=k;
    assert(!g.w.obstacle(house.x+3.75*z,house.z-3.75*x,0),'thin walls leave extra space along the sides');
    assert.equal(g.w.obstacle(house.x+3.85*z,house.z-3.85*x,0),house);
    place(g,house.x-4*x,house.z-4*z);
    g.tick(.6,{x,z});
    assert(depth()<-3,'back wall blocks walking');
    g.useNearby();g.interact(house);
    assert.equal(opened,undefined,'no workbench access through the back wall');
    place(g,house.x+4*x,house.z+4*z);
    g.tick(1.5,{x:-x,z:-z});
    assert(depth()>-1.8&&depth()<-1,'walk in through the doorway and stop at the workbench');
    assert.match(g.interaction(g.find()).text,/工作台.*管理.*科技树/);
    g.useNearby();
    assert.equal(opened,'cabin');
    g.tick(1.5,{x,z});
    assert(depth()>3.5,'walk back out')
  }
});

test('the large cabin alone supports research, building furniture and moving furniture indoors',()=>{
  const g=buildLargeCabin(),s=g.own;
  wh.seed(s,World.recipes.warehouse);wh.seed(s,g.expandCost());
  g.action('learn','chair');g.action('learn','warehouse');expand(g,6);
  assert.equal(s.level,6);
  place(g,6,4);
  g.select('hammer');g.chooseBuild('家具','chair');
  assert(g.work({x:9,z:4,y:0}));
  const chair=g.w.obstacle(9,4);
  g.select('carry');g.beginWork({o:chair});advance(g,.4);
  assert.equal(g.carry.o,chair);
  g.tick(1,{z:-1});
  assert(Carry.check(g,6,-2),'cannot move a chair onto the workbench');
  // The two new corners are available for both moved and newly built furniture.
  g.beginWork({x:9,z:2,y:0});advance(g,.6);
  assert.equal(g.w.obstacle(9,2),chair);
  g.select('hammer');g.chooseBuild('家具','chair');
  for(const [x,z] of [[6,-2],[10,0],[6,2],[6,3],[6,4]])assert(g.buildError({x,z}),'keep the workbench, wall and door clear');
  assert(g.work({x:3,z:-2,y:0}));
  const floor={x:4,z:1,y:0};
  g.chooseBuild('设施','warehouse');
  assert.equal(g.build,'warehouse');assert(World.afford(s,World.recipes.warehouse));
  assert(g.buildError(floor),'other facilities stay outdoors');
  g.select('block');assert(g.display);assert(!g.canDisplay(floor));
  g.select('pick');assert(!g.work(floor));
  const restored=Game.create();
  assert.equal(restored.w.floor(4,1),0);
  for(const [x,z] of [[3,-2],[9,2]])assert.equal(restored.w.obstacle(x,z)?.kind,'chair');
  assert(!restored.w.obstacle(9,4))
});

test('turning or removing a large cabin moves its workbench without deleting placed furniture',()=>{
  const g=buildLargeCabin(),s=g.own,house=s.objects.find(o=>o.kind==='largeCabin');
  place(g,6,4);g.select('carry');
  assert.equal(Carry.take(g,{o:house}),'');
  g.rotatePlacement();g.rotatePlacement();
  assert.equal(Carry.place(g,6,0),'');
  assert.equal(g.w.obstacle(6,2),house);
  assert(!g.w.obstacle(6,-2));
  place(g,6,-4);
  g.tick(1.4,{z:1});assert.equal(g.find(),house);
  g.action('learn','chair');
  g.select('hammer');g.chooseBuild('家具','chair');assert(g.work({x:3,z:0}));
  const chair=g.w.obstacle(3,0);
  g.tick(1.4,{z:-1});place(g,6,-4);
  g.select('pick');g.beginWork({...house,o:house});
  for(let i=0;i<65;i++)g.tick(1/30,{holdWork:true});
  assert(!g.has('cabin'));assert(!g.w.obstacle(6,2));
  assert.equal(g.w.obstacle(3,0),chair);
  assert.equal(Game.create().w.obstacle(3,0)?.kind,'chair')
});

test('loading removes obsolete 7×5 cabins without refunds and preserves furniture and 9×7 cabins',()=>{
  for(const mixed of [false,true]){
    const data=island().own,old={kind:'largeCabin',x:-5,z:0,y:0,built:true};
    data.level=5;data.plots={};data.learned=['largeCabin','chair'];
    data.objects=[old,{kind:'chair',x:-3,z:0,y:0,built:true}];
    if(mixed){
      data.cabinVersion=2;old.compact=true;
      data.objects.push({kind:'largeCabin',x:6,z:0,y:0,built:true})
    }else delete data.cabinVersion;
    wh.seed(data,World.recipes.largeCabin).x=-11;
    Game.persist(data);
    const g=Game.create();
    assert.deepEqual(g.s.objects,data.objects.filter(o=>o!==old),'only the old cabin is removed');
    assert.deepEqual(g.s.bag,data.bag);assert.deepEqual(g.s.drops,[]);
    if(!mixed){
      place(g,1,0);g.select('hammer');g.chooseBuild('建筑','largeCabin');
      assert(g.work({x:6,z:0,y:0}))
    }
    g.save();
    const restored=Game.create();
    assert.deepEqual(restored.s.objects,g.s.objects);
    assert.equal(restored.w.obstacle(-3,0)?.kind,'chair');
    assert.equal(restored.w.obstacle(6,-2)?.kind,'largeCabin','new desk');
    assert.equal(restored.w.obstacle(10,0)?.kind,'largeCabin','new side wall')
  }
});

test('version 4 preserves paid buildings, expedition unlocks and learned steel blades without unlocking scenery',()=>{
  const old=World.initial();
  old.forgeVersion=4;old.learned=['blastFurnace','saber'];old.blueprints=['blastPlan','blueprint','lens'];
  old.objects.push({kind:'smithy',x:-2,z:1,y:0,built:true});
  const migrated=Game.decode(old);
  for(const k of ['smithy','blastFurnace','factory','furnace','sword','saber'])assert(World.knows(migrated,k),k);
  assert.deepEqual(migrated.pausedGreenhouse,{learned:true,objects:[]});
  assert(!World.knows(migrated,'greenhouse'));
  assert(!World.recipeLock(migrated,'saber'));assert.equal(migrated.level,0);
  for(const k of ['tower','workshop','fence','lamp'])assert(World.buildLock(migrated,k));
  assert.deepEqual(Game.decode(structuredClone(migrated)),migrated)
});

test('level 1 saves keep relocated research and can build and rebuild without another plan',()=>{
  const old=island();
  expand(old);
  old.own.learned.push('market','supplyMarket','blastFurnace');
  wh.seed(old.own,World.recipes.blastFurnace);
  old.save();
  const g=Game.create();
  assert.equal(g.own.level,1);
  for(const k of ['supplyMarket','blastFurnace']){
    assert(World.skills[k].level>g.own.level);
    assert(World.knows(g.own,k));
    assert.equal(World.buildLock(g.own,k),'')
  }
  assert.match(World.missingSkill(g.own,'factory'),/岛屿 3 级/);
  build(g,'blastFurnace',-2,1);
  const restored=Game.create();
  assert(restored.has('blastFurnace'));
  removeStation(restored,'blastFurnace');
  assert(!restored.has('blastFurnace'));
  build(restored,'blastFurnace',-2,1);
  assert(restored.has('blastFurnace'));
  assert.equal(restored.own.level,1)
});

test('all five new facilities can be built, used, restored and dismantled',()=>{
  for(const kind of ['gym','alchemy','smithy','enchant','market']){
    const g=island(),s=g.own;
    if(kind==='market')s.friends.push({id:s.queue.pop(),job:'trade'});
    assert(g.award(World.recipes[kind]));
    const before={...s.bag};
    buildKnown(g,kind,-2,1);
    const o=g.w.obstacle(-2,1);
    assert.equal(o.kind,kind);
    place(g,-.5,1);
    let opened;
    g.menu=k=>opened=k;
    g.useNearby();
    assert.equal(opened,kind==='market'?'meet':kind);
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
    if(kind==='cabin'){
      while(g.expandCost()){assert(g.award(g.expandCost()));expand(g)}
      for(const [id,node] of Object.entries(tree.nodes)){
        assert(g.award(node.cost));g.action('learn',id);assert(World.knows(s,id))
      }
      continue
    }
    if(kind==='workshop')assert(!Object.keys(World.plans).some(k=>World.recipeStation(k)===kind));
    if(kind==='factory')addFactory(g);
    else{
      assert(g.award(World.recipes[kind]));
      build(g,kind,-2,1)
    }
    const [root,...branches]=Object.keys(tree.nodes),left=branches.find(k=>World.skills[k].requires);
    if(kind==='smithy')s.blueprints.push('softWire','sulfur');
    g.action('learn',left);
    assert(!s.learned.includes(left));
    if(kind==='gym'){
      s.coins=60;
      g.action('learn',root);
      assert(!s.learned.includes(root));
    }
    const order=[root,...branches].filter(k=>World.uncoated(k)===k);
    if(kind==='smithy'){
      order.splice(order.indexOf('fiber'),1);
      order.splice(order.indexOf('crossbow')+1,0,'fiber')
    }
    for(const k of order){
      if(World.hidden.includes(k)){
        assert(g.award({[k+'Plan']:1}));assert(study(g,k+'Plan'));continue
      }
      if(World.scrolls.includes(k+'Scroll')){
        assert(g.award({[k+'Scroll']:1}));assert(study(g,k+'Scroll'));continue
      }
      assert(g.award(tree.nodes[k].cost));
      const before={...s.bag};
      World.add(before,tree.nodes[k].cost,-1);
      g.action('learn',k);
      assert(s.learned.includes(k));
      g.action('learn',k);
      assert.deepEqual(s.bag,before);
      assert(Inventory.valid(s.pack,s.bag));
    }
    removeStation(g,kind);wh.unload(g);
  }
  assert.deepEqual(new Set(s.learned),new Set(Object.keys(World.skills).filter(k=>World.uncoated(k)===k)));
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
  assert.equal(g.p.hp,30);assert.equal(g.p.energy,0);
  advance(g,1);assert.equal(g.p.hp,45);
  advance(g,2);assert.equal(g.p.hp,75);assert.equal(g.p.itemUse.left,55);
  advance(g,3);assert.equal(g.p.hp,120);assert(!g.p.itemUse);
  g.p.energy=50;
  g.tick(.05,{attack:true,dash:true});
  assert.equal(g.p.defense,0);assert.equal(g.p.inv,.34);
  assert(Math.abs(g.p.energy-18.9)<1e-6);
  assert.equal(g.run.c.hands[0].swing,null);
  advance(g,Game.rollTime);g.tick(.01,{attack:true});
  assert.equal(g.run.c.hands[0].swing.damage,World.swordDamage);
  g.finish(false);
  assert.equal(g.p.maxHp,120);
  assert.deepEqual(Game.create().own.learned,s.learned);
});

test('gym training scales both prices through level 10 and preserves missing vitals',()=>{
  const g=island(),s=g.own;
  buildKnown(g,'gym',-2,1);
  s.coins=20000.25;
  for(const [k,stat,gain] of [['vitality','hp',20],['focus','mana',10],['endurance','energy',10]]){
    g.p[stat]-=7;
    for(const [level,scale] of [1,2,3,5,8,12,20,32,64,128].entries()){
      const cost={},balance=s.coins;
      World.add(cost,World.skills[k].cost,scale);
      assert.deepEqual(World.gymTraining(s,k),{level,cost,coins:20*scale});
      const stock=()=>Object.keys(cost).map(id=>World.available(s,id));
      const before=stock();
      wh.seed(s,cost);
      g.action('learn',k);
      assert.deepEqual(stock(),before);
      assert.equal(s.coins,balance-20*scale);
      assert.equal(World.gymLevel(s,k),level+1);
      assert.equal(g.p[stat],93+gain*(level+1))
    }
    assert.equal(World.gymTraining(s,k).cost,null);
    const full=structuredClone(s);
    g.action('learn',k);assert.deepEqual(s,full)
  }
  const {p}=Game.create();
  assert.deepEqual([p.maxHp,p.hp,p.mana,p.energy],[300,300,200,200])
});

test('legacy vitality starts at level 1 and failed gym upgrades cost nothing',()=>{
  const g=island(),s=g.own;
  buildKnown(g,'gym',-2,1);
  s.learned.push('vitality','strength','stamina');delete s.gymLevels;
  s.coins=40;g.save();
  const h=Game.create(),old=h.own;
  assert.equal(h.p.maxHp,120);
  assert.equal(World.gymLevel(old,'vitality'),1);
  assert.equal(World.gymLevel(old,'endurance'),0);
  for(const id of ['strength','stamina']){
    assert(!World.knows(old,id));
    assert(!Object.hasOwn(World.skills,id));
    const before=structuredClone(old);
    h.action('learn',id);assert.deepEqual(old,before)
  }
  h.p.energy=0;h.tick(.05,{});assert.equal(h.p.energy,.9);
  const reject=()=>{
    const before=structuredClone(old);
    h.action('learn','vitality');assert.deepEqual(old,before)
  };
  reject();
  wh.seed(old,{turnip:2,stone:4});old.coins=39.99;
  reject();
  old.coins=40;h.action('learn','vitality');
  assert.equal(h.p.maxHp,140);assert.equal(old.coins,0);
  for(const gymLevels of [null,[],{vitality:0},{vitality:11},{vitality:1.5},{focus:1},{stamina:2}]){
    assert.throws(()=>Game.decode({...old,gymLevels}),/存档格式无效/)
  }
});

test('only learned plans can be produced at their station, and the item works on an expedition',()=>{
  for(const [item,cost] of Object.entries(World.plans)){
    if(World.uncoated(item)!==item)continue; // legacy order refunds only
    const g=island(),s=g.own,id=World.planSkill(item),node=World.skills[id];
    const kind=node.building;
    if(kind==='factory'){
      addFactory(g);s.learned.push('furnace')
    }else if(kind!=='cabin'){
      assert(g.award(World.recipes[kind]));
      buildKnown(g,kind,-2,1)
    }
    if(item==='ammo')assert(wh.move(g,{id:s.pack.items.find(i=>i.k==='ammo').id}));
    assert(g.award(cost));
    const locked={...s.bag};
    g.action('craft',item);assert.deepEqual(s.bag,locked,item);
    if(item==='manaPotion')s.learned.push('book','magicBook');
    s.blueprints.push('softWire','sulfur');
    const path=[];
    function visit(k){
      for(const p of World.parents(k))visit(p);
      if(World.skills[k].anyOf)visit(World.skills[k].anyOf[0]);
      if(!path.includes(k))path.push(k)
    }
    visit(id);
    for(const k of path){
      if(World.knows(s,k))continue;
      if(World.hidden.includes(k)){
        assert(g.award({[k+'Plan']:1}));assert(study(g,k+'Plan'));continue
      }
      while(s.level<World.skills[k].level){assert(g.award(g.expandCost()));expand(g)}
      assert(g.award(World.skills[k].cost));g.action('learn',k);
    }
    assert.equal(s.bag[item],locked[item],item);
    const station=World.recipeStation(item);
    if(station!==kind){
      if(kind!=='cabin')work(g,'pick',-2,1,false,g.w.obstacle(-2,1));
      assert(g.award(World.recipes[station]));
      build(g,station,-2,1);
      assert(g.has(station))
    }
    const before={...s.bag};World.add(before,cost,-1);World.add(before,{[item]:World.count[item]||1});
    if(item==='soyMeal')World.add(before,{cookingOil:1});
    g.action('craft',item);assert.deepEqual(s.bag,before);
    if(World.weapons.includes(item))assert.equal(Game.create().own.weapon,item);
    removeStation(g,kind);
    wh.seed(s,cost);
    const refunded={...s.bag};
    g.action('craft',item);assert.deepEqual(s.bag,refunded,item);
    if(!World.weapons.includes(item)&&!World.potions.includes(item))continue;
    if(World.armory[item]?.branch==='弓弩')assert(g.award({stoneArrow:World.armory[item].pellets}));
    if(World.armory[item]?.ammo==='shell')assert(g.award({shell:1}));
    g.start({...snow,enemies:[]});
    if(World.potions.includes(item)){
      const drink=()=>g.bagOp({action:'drink',id:g.pack().items.find(i=>i.k===item)?.id});
      if(item!=='stoneSkin'&&item!=='poisonPotion'){drink();assert.equal(s.bag[item],1)}
      g.p.hp=15;g.p.energy=0;g.p.mana=20;assert(drink());
      assert.equal(s.bag[item],0);
      if(item==='manaPotion'){
        advance(g,1);assert(Math.abs(g.p.mana-(20+World.mana.potion/3+World.mana.regen))<1e-6);
        advance(g,2);assert(Math.abs(g.p.mana-(20+World.mana.potion+3*World.mana.regen))<1e-6)
      }
      if(item==='elixir'){
        advance(g,2);assert.equal(g.p.hp,55);
        advance(g,2);assert.equal(g.p.hp,95)
      }
      if(item==='vigor'){
        advance(g,1);assert(Math.abs(g.p.energy-51)<1e-6);
        advance(g,2);assert.equal(g.p.energy,100)
      }
      if(item==='poisonPotion'){
        advance(g,1.1);assert.equal(g.p.hp,10);assert.equal(g.p.poisonTicks,4)
      }
      if(item==='stoneSkin'){
        advance(g,2);assert.equal(g.p.defense,0);
        advance(g,.5);assert.equal(g.p.defense,5);
        advance(g,25);assert.equal(g.p.defense,0);
      }
    }else{
      const itemBonus=Inventory.damageBonus(Inventory.equipped(g.pack(),item,s.weaponId));
      const scaled=n=>Math.round(n*(100+itemBonus)/100);
      if(World.casters.includes(item)){g.bagOp({action:'spell',k:'frost'});assert.equal(World.spellFor(s),'pulse')}
      g.tick(1/60,{attack:true});
      const c=g.run.c;
      assert.equal(c.weapon,item);
      const spec=World.armory[item];
      if(spec?.branch==='弓弩')g.tick(1/60,{});
      if(World.casters.includes(item)){assert.equal(c.shots[0].kind,'pulse');assert.equal(c.shots[0].damage,scaled(22))}
      else if(item==='sword')assert.equal(c.hands[0].swing.damage,scaled(24));
      else if(spec.speed){
        assert.equal(c.shots.length,spec.pellets);
        assert.equal(c.shots[0].damage,scaled(spec.damage)+(spec.branch==='弓弩'?4:0));
        assert.equal(c.shots[0].kind,spec.kick?'shot':World.isKnife(item)?'knife':'bow');
      }
      else if(item==='anchor'){
        assert(c.hands[0].swing.rotating);g.tick(1/60,{});
        assert.equal(c.shots[0].damage,scaled(spec.damage))
      }else assert.equal(c.hands[0].swing.damage,scaled(spec.damage));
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
  assert(g.award({maulPlan:1}));assert(study(g,'maulPlan'));assert(World.knows(s,'maul'));learn('saber');
  assert(g.award(World.plans.manaPotion));
  for(const learned of [[],['book','magicBook'],['elixir']]){
    s.learned=learned;
    const before=structuredClone(s.pack);
    g.action('craft','manaPotion');assert.deepEqual(s.pack,before);
  }
  learn('book');learn('magicBook');learn('mend');learn('wisp');
  assert(!World.knows(s,'fireball'));assert(!World.knows(s,'wisp')&&!World.knows(s,'mend'));
  assert(g.award({mendScroll:1,wispScroll:1}));
  assert(study(g,'mendScroll'));assert(study(g,'wispScroll'));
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
  wh.seed(s,{wood:30,iron:10,herb:20,stone:10});
  const learn=k=>g.action('learn',k),make=k=>g.action('craft',k);
  learn('magicBook');learn('fireball');learn('castingUnit');
  assert.deepEqual(s.learned,[]);
  learn('book');make('book');make('book');make('book');learn('magicBook');make('magicBook');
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
  learn('staff');wh.seed(s,{castingUnit:2});make('staff');assert.equal(s.weapon,'staff');assert.equal(s.bag.castingUnit,0);
  learn('lightning');assert(!World.knows(s,'lightning'));
  const ore=s.objects.find(o=>o.kind==='ore');
  place(g,ore.x,ore.z);work(g,'pick',ore.x,ore.z,false,ore);
  assert.equal(s.bag.magicCrystal,1);
  learn('lightning');assert(!World.knows(s,'lightning'));
  assert(g.award({lightningScroll:1}));assert(study(g,'lightningScroll'));
  assert(World.knows(s,'lightning'));assert(!World.knows(s,'fireball'));
  learn('fireball');
  const pack=structuredClone(s.pack);
  for(const id of World.spells){assert(!World.plans[id]);make(id)}
  assert.deepEqual(s.pack,pack);
  assert(g.bagOp({action:'spell',tool:'magicBook',k:'fireball'}));
  assert(g.bagOp({action:'spell',tool:'staff',k:'lightning'}));
  pack.items.find(i=>i.k==='magicBook').spell='fireball';
  pack.items.find(i=>i.k==='staff').spell='lightning';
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

function studyOnce(id,k){
  const g=island(),s=g.own,before={...s.bag};
  assert(g.award({[id]:2}));
  assert(!s.blueprints.includes(id)&&!World.visibleSkill(s,k));
  assert(study(g,id));assert(!study(g,id));
  assert.deepEqual(s.bag,{...before,[id]:1});
  const saved=Game.create().own;
  assert.deepEqual(saved.learned,[k]);assert(World.visibleSkill(saved,k));
  return saved
}

test('each scroll teaches only its own spell without the book, materials or a station',()=>{
  assert.equal(World.scrolls.length,10);
  for(const k of World.spells.slice(2)){
    const saved=studyOnce(k+'Scroll',k);
    for(const other of World.spells.slice(2))assert.equal(World.visibleSkill(saved,other),other===k);
    assert(!World.canCast(saved,k));assert(!World.visibleSkill(saved,'magicBook'))
  }
});

test('full facilities, materials and unused scrolls never enable manual spell research',()=>{
  const g=island(),s=g.own;
  assert(g.award(World.recipes.enchant));
  buildKnown(g,'enchant',-2,1);assert(g.has('enchant'));
  s.learned=['book','magicBook','castingUnit','staff'];
  wh.seed(s,{stone:30,iron:30,wood:30,herb:30,core:10,magicCrystal:10,turnip:10});
  assert(g.award(Object.fromEntries(World.scrolls.map(id=>[id,1]))));
  g.action('learn','fireball');assert(World.canCast(s,'pulse')&&World.canCast(s,'fireball'));
  for(const id of World.scrolls){
    const k=World.diagramTargets[id],before=structuredClone(s);
    assert(!World.visibleSkill(s,k));g.action('learn',k);assert.deepEqual(s,before);
    assert(study(g,id));assert(World.canCast(s,k));assert(!s.bag[id])
  }
  assert.deepEqual(Game.create().own.learned,s.learned)
});

test('extraction does not reveal spells until the player uses each scroll',()=>{
  for(const [k,other] of [['slime','haste'],['haste','slime'],['gust','refresh'],['refresh','gust']]){
    const g=island(),s=g.own;
    const map={...snow,enemies:[],stage:Inventory.spec[k+'Scroll'].stage};
    s.objects.push({kind:'enchant',x:4,z:4,y:0});
    s.learned=['book','magicBook'];
    assert(g.award({magicBook:1,...World.skills[k].cost}));
    g.action('equip','magicBook');g.action('learn',k);
    assert(!World.knows(s,k));assert(!World.visibleSkill(s,k));
    assert(!g.bagOp({action:'spell',k}));
    for(const success of [false,true]){
      g.start(map);
      g.w.objects.find(o=>o.kind==='container').loot={[k+'Scroll']:1};use(g,'container');
      assert(!study(g,k+'Scroll'));g.finish(success);
      if(!success){s.pack.type='canvas';assert(g.award({magicBook:1}));g.action('equip','magicBook')}
      assert(!World.visibleSkill(s,k));assert(!s.blueprints.includes(k+'Scroll'));
      assert(!World.visibleSkill(s,other));assert(!World.knows(s,k))
    }
    assert(!g.bagOp({action:'spell',k}));
    g.action('learn',k);assert(!World.knows(s,k));
    assert(study(g,k+'Scroll'));assert(!s.bag[k+'Scroll']);
    assert(g.bagOp({action:'spell',k}));
    assert.equal(World.spellFor(Game.create().own),k);
    g.start(map);
    if(k==='refresh')g.p.energy=20;
    g.tick(.01,{attack:true});
    if(k==='slime')assert.equal(g.run.c.summons[0].kind,'slime');
    else if(k==='gust')assert.deepEqual(g.run.c.shots.map(s=>s.kind),['gust','gust','gust']);
    else if(k==='refresh')assert(g.p.energy>=50&&g.p.energy<51);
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
  for(const [id,chance] of [['container',.03],['locker',.06]]){
    const first=World.scrolls.filter(k=>Inventory.spec[k].stage===1);
    assert.equal(first.length,8);
    first.forEach((key,i)=>assert.deepEqual(roll(id,chance-.001,(i+.5)/first.length),{[key]:1}));
    for(const [i,key] of ['gustScroll','refreshScroll'].entries()){
      const rolls=[chance-.001,.99,(i+.5)/2];
      assert.deepEqual(World.magicDrop(id,()=>rolls.shift(),2),{[key]:1})
    }
    assert.deepEqual(roll(id,chance),{})
  }
});

test('ironworking needs materials and unlocks only iron sheets and charcoal',()=>{
  const g=island(),s=g.own;
  assert.equal(s.bag.iron,3);
  buildKnown(g,'smithy',-2,1);
  assert(g.award({ironOre:1},{stone:s.bag.stone}));
  const before=structuredClone(s);
  g.action('learn','furnace');
  g.action('craft','iron');g.action('craft','charcoal');
  assert.deepEqual(s,before);
  assert(g.award(World.skills.furnace.cost));
  g.action('learn','furnace');
  assert.deepEqual(s.learned,['smithy','furnace']);
  assert.deepEqual(new Set(Object.keys(World.plans).filter(k=>!World.recipeLock(s,k))),new Set(['iron','charcoal']));
  assert.deepEqual(World.plans.iron,{ironOre:1});
  assert.deepEqual(World.plans.charcoal,{wood:1});
  assert.deepEqual(World.skills.saber.cost,{steel:1,wood:1});
  assert.deepEqual(World.parents('saber'),['sword']);
  for(const id of ['knife','rapier','greatsword','ironArrow','ammo']){
    assert.equal(World.skills[id].cost.iron,1,id);
  }
  assert.equal(World.plans.knife.iron,6);
  assert.equal(World.plans.ironArrow.iron,1);
  for(const cost of [...Object.values(World.plans),...Object.values(World.skills).map(n=>n.cost)]){
    assert(!Object.hasOwn(cost,'ingot'));
  }
});

test('the two roots are independent, both are required for iron arrows and the furnaces consume real inputs',()=>{
  const g=island(),s=g.own;
  buildKnown(g,'smithy',-2,1);
  assert(g.award({ironOre:8,stone:12,wood:6}));
  const learn=k=>g.action('learn',k),craft=k=>g.action('craft',k);
  learn('stoneArrow');learn('bow');learn('ironArrow');craft('iron');
  assert.deepEqual(s.learned,['smithy','stoneArrow','bow']);assert.equal(s.bag.ironOre,8);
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
  assert(World.buildLock(s,'blastFurnace'));
  assert(!World.visibleSkill(s,'blastFurnace'));
  assert(!study(g,'blastPlan'));assert.equal(s.bag.blastPlan,1);
  expandTo(g,4);learn('blastFurnace');assert.equal(s.bag.blastPlan,0);craft('steel');
  assert.equal(s.bag.iron,iron+2);
  assert(!s.bag.steel);assert.equal(s.bag.charcoal,1);
  work(g,'pick',-2,1,false,g.w.obstacle(-2,1));
  assert(g.award(World.recipes.blastFurnace));
  build(g,'blastFurnace',-2,1);
  assert(Game.create().has('blastFurnace'));craft('steel');
  assert.equal(s.bag.charcoal,0);assert.equal(s.bag.ironOre,3);assert.equal(s.bag.steel,1);
  assert(!World.validSkills(['furnace','ironArrow']));
  assert(!World.validSkills(['stoneArrow','ironArrow']));
  assert(!World.validSkills(['furnace','saber']));
  assert.deepEqual(Game.create().own.learned,s.learned)
});

test('a cotton seed shipment grows into renewable padding and survives a reload',()=>{
  const g=island(),s=g.own;
  s.friends.push({id:s.queue.pop(),job:'trade'});
  buildKnown(g,'market',-2,1);s.coins=100;
  s.marketSeed=0; // Follow a reproducible series of shipments.
  while(s.day<60&&!World.inStock(s,'cottonSeed'))s.day++;
  g.action('buy','cottonSeed');
  assert.equal(s.bag.cottonSeed,4);
  work(g,'hoe',1,2);
  work(g,'cottonSeed',1,2);work(g,'water',1,2);
  assert.equal(s.bag.cottonSeed,3);
  const next=Game.create();
  assert.equal(next.own.plots['1,2'].plant,'cotton');
  next.tick(World.cropTime,{});work(next,'hoe',1,2);
  assert.equal(next.own.bag.cotton,2);
  assert.equal(next.own.bag.cottonSeed,4)
});

test('snake grass yields one renewable seed and enough leaves to brew a poison potion',()=>{
  const g=island(),s=g.own;
  buildKnown(g,'alchemy',-2,1);
  assert(g.award({snakeSeed:1,...World.skills.elixir.cost}));
  assert.equal(Inventory.rank('snakeSeed'),0);
  assert(!World.visibleSkill(s,'poisonPotion'));
  g.action('learn','elixir');
  assert(World.visibleSkill(s,'poisonPotion'));
  g.action('learn','poisonPotion');assert(!World.knows(s,'poisonPotion'));
  work(g,'hoe',1,2);
  for(let i=0;i<2;i++){
    work(g,'snakeSeed',1,2);work(g,'water',1,2);
    assert.equal(Game.create().own.plots['1,2'].plant,'snakeGrass');
    g.tick(World.cropTime,{});work(g,'hoe',1,2);
    assert.equal(s.bag.snakeSeed,1)
  }
  assert.equal(s.bag.snakeGrass,4);
  g.action('learn','poisonPotion');g.action('craft','poisonPotion');
  assert(!s.bag.poisonPotion);assert.equal(s.bag.snakeGrass,3);
  assert(g.award({waterJug:1}));g.action('craft','poisonPotion');
  assert(!s.bag.waterJug);
  assert.equal(s.bag.snakeGrass,1);assert.equal(s.bag.poisonPotion,1);
  const hp=g.p.hp;
  assert(g.bagOp({action:'drink',id:g.pack().items.find(i=>i.k==='poisonPotion').id}));
  assert.equal(g.p.hp,hp);assert.equal(s.bag.poisonPotion,0);
  advance(g,5.1);assert.equal(g.p.hp,hp-25);assert(!g.p.poisonTicks)
});

test('the old smithy coating recipes no longer accept research or production',()=>{
  for(const [k,parent] of [['poisonKnife','knife'],['poisonStoneArrow','stoneArrow'],['poisonIronArrow','ironArrow']]){
    const g=island(),s=g.own;
    buildKnown(g,'smithy',-2,1);
    assert(!World.visibleSkill(s,k));
    s.learned.push('furnace','stoneArrow',...(parent==='stoneArrow'?[]:[parent]));
    assert(!World.visibleSkill(s,k));
    assert(g.award(World.plans[k]));g.action('learn',k);
    assert(!World.knows(s,k));
    s.learned.push(k); // an existing island may still have studied this recipe
    assert(!World.visibleSkill(s,k));assert(!g.planCraft(k,1));
    g.action('craft',k);assert(!s.bag[k]);assert.equal(s.bag.poisonPotion,1)
  }
});

test('steel cotton can be replanted and only a harvest plus either bow path unlocks fiber',()=>{
  for(const branch of ['bow','crossbow']){
    const g=island(),s=g.own;
    buildKnown(g,'smithy',-2,1);
    assert(g.award({wireSeed:1,softWire:1,iron:4,wood:4}));
    g.action('learn','stoneArrow');
    g.action('learn',branch);
    g.action('learn','fiber');assert(!World.knows(s,'fiber'));
    work(g,'hoe',1,2);work(g,'wireSeed',1,2);
    assert.equal(Game.create().own.plots['1,2'].plant,'softWire');
    work(g,'hoe',1,2,true);
    assert.equal(s.bag.wireSeed,1);
    work(g,'hoe',1,2);work(g,'wireSeed',1,2);work(g,'water',1,2);
    g.tick(World.cropTime,{});work(g,'hoe',1,2);
    assert.equal(s.bag.wireSeed,1);assert.equal(s.bag.softWire,3);
    g.action('learn','fiber');g.action('craft','fiber');
    assert.equal(s.bag.fiber,1);assert.equal(s.bag.softWire,0);
    assert(World.knows(Game.create().own,'fiber'));
    assert(!World.validSkills(['stoneArrow','fiber']))
  }
});

test('only a rescued 芽芽 working at the market can stock sulfur seeds, and only the harvest unlocks powder',()=>{
  const g=island({rescueRandom:()=>.99}),s=g.own;
  assert.deepEqual(World.seedChoices(s),['seed','spore']);
  assert.equal(World.db.herb,'心心草');
  assert(!s.bag.sulfurSeed&&!World.plans.sulfurSeed&&!World.forgeLoot.includes('sulfurSeed'));
  assert(Object.values(s.plots).every(p=>[null,'turnip','herb'].includes(p.plant)));
  buildKnown(g,'market',-2,1);
  s.coins=90;s.marketSeed=0;
  Characters.dress(g,World.herbalist,'lagoon');
  Characters.dress(g,0,'bud');
  for(const failed of ['noRescue','abandoned','escortDied','success']){
    g.start({...snow,enemies:[]});
    const key=g.w.objects.find(o=>o.keyNpc);
    assert.equal(key.characterId,World.herbalist);
    assert.deepEqual([key.x,key.z],[217,170]);
    assert(!key.restraint);
    if(failed!=='noRescue')use(g,'friend');
    if(failed==='escortDied')g.run.allies[0].hp=0;
    g.finish(failed!=='abandoned');
    if(failed==='abandoned')s.pack.type='canvas';
    assert(!World.inStock(s,'sulfurSeed'));
    if(failed==='success')g.action('worker',0,'trade');
    assert.equal(World.inStock(s,'sulfurSeed'),failed==='success');
    g.action('buy','sulfurSeed');
    if(failed!=='success')assert(!s.bag.sulfurSeed&&s.coins===90)
  }
  assert(World.inStock(Game.create().own,'sulfurSeed'));
  assert.equal(s.bag.sulfurSeed,3);assert.equal(s.coins,(9000-World.cents(World.quote(s,'sulfurSeed').price))/100);
  work(g,'pick',-2,1,false,g.w.obstacle(-2,1));
  buildKnown(g,'smithy',-2,1);
  work(g,'hoe',1,2);work(g,'sulfurSeed',1,2);
  assert.equal(Game.create().own.plots['1,2'].plant,'sulfur');
  assert(g.award({sulfur:1}));
  g.action('learn','powder');assert(!World.knows(s,'powder'));
  work(g,'water',1,2);g.tick(World.cropTime,{});
  work(g,'hoe',1,2);
  assert.equal(s.bag.sulfur,3);assert.equal(s.bag.sulfurSeed,2);
  g.action('learn','powder');assert(!World.knows(s,'powder'));
  addFactory(g);
  g.action('learn','powder');g.action('craft','powder');
  assert.equal(s.bag.powder,1);assert.equal(s.bag.sulfur,1);
  assert(World.knows(Game.create().own,'powder'));
  work(g,'sulfurSeed',1,2);work(g,'hoe',1,2,true);
  assert.equal(s.bag.sulfurSeed,1);
});

test('the daily resident offer follows the assigned clerk without rerolling or replenishing',()=>{
  const g=island(),s=g.own;
  const [a,b,arms]=['market','market','armsMarket'].map((kind,i)=>({kind,x:-2+i*3,z:1,y:0,built:true}));
  s.objects.push(a,b,arms);s.coins=1000;s.marketSeed=0;
  const clerk={id:World.herbalist,job:'idle'};
  s.friends.push(clerk,{id:s.queue.shift(),job:'idle'});
  World.markets(s);
  const seeds=o=>World.shelf(s,o).find(lot=>lot.k==='sulfurSeed');
  const post=o=>g.action('worker',0,'trade',o.stall);
  g.action('worker',1,'trade',b.stall);
  assert(!seeds(a)&&!seeds(b));
  post(arms);
  assert(!World.activeEffects(s,clerk,arms).length&&!seeds(b));
  assert(!World.armsShelf(s,arms).some(i=>i.k==='sulfurSeed'));
  post(a);assert(g.renameResident(World.herbalist,'青芽'));
  const first=seeds(a);
  assert(first&&!seeds(b));
  assert.equal(World.shelf(s,a).length,8);
  assert.deepEqual(World.shelf(s,a).filter(l=>l.k!=='sulfurSeed'),World.shelf(s,b).slice(0,7));
  g.action('buy','sulfurSeed',null,b);
  assert.equal(s.coins,1000);
  g.action('buy','sulfurSeed',null,a);
  assert.equal(s.bag.sulfurSeed,3);
  g.action('worker',0,'farm');assert(!seeds(a));
  g.action('worker',1,'idle');post(b);
  assert(!seeds(a));assert.equal(seeds(b).left,first.left-1);
  const restored=Game.create().own;
  assert.deepEqual(World.shelf(restored,World.markets(restored)[1]),World.shelf(s,b));
  for(let i=1;i<first.limit;i++)g.action('buy','sulfurSeed',null,b);
  post(a);assert.equal(seeds(a).left,0);
  s.day=2;assert(!seeds(a));post(b);assert(!seeds(b));
  const coins=s.coins;
  g.action('buy','sulfurSeed',null,b);assert.equal(s.coins,coins);
  const hit=new Set(),miss=new Set();
  for(s.day=3;s.day<100;s.day++){
    const lot=seeds(b);
    if(lot)assert.equal(lot.left,lot.limit);
    (lot?hit:miss).add(s.day%2)
  }
  assert.equal(hit.size,2);assert.equal(miss.size,2)
});

test('firearms require both discoveries, and hidden shells gate the shotgun even with a factory',()=>{
  const g=island(),s=g.own;
  buildKnown(g,'smithy',-2,1);
  s.objects.push({kind:'factory',x:4,z:4,y:0});
  s.blueprints.push('sulfur');
  wh.seed(s,{iron:80,powder:6,stone:40,wood:40,sulfur:2});
  for(const root of ['powder','furnace']){
    s.learned=[root];
    const before=structuredClone(wh.building(s).grid);
    for(const k of ['ammo','gun','carbine','shell','shotgun']){
      g.action('learn',k);g.action('craft',k)
    }
    assert.deepEqual(s.learned,[root]);assert.equal(s.bag.ammo,12);
    assert.deepEqual(wh.building(s).grid,before)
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
  assert(!World.visibleSkill(s,'shell'));assert(!World.visibleSkill(s,'shotgun'));
  assert(study(g,'shellPlan'));
  assert(World.visibleSkill(s,'shotgun'));
  g.action('learn','shotgun');g.action('craft','shell');g.action('craft','shotgun');
  assert(!s.bag.shotgun,'a learned recipe still needs a seal ring');
  wh.seed(s,World.monsterDrop('sled',()=>.5));g.action('craft','shotgun');
  assert.equal(wh.count(s,'sealRing'),0);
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
  addFactory(g);s.blueprints.push('sulfur');
  assert(g.award({sulfur:1,powder:1}));
  g.action('learn','powder');g.action('learn','ammo');
  for(const k of ['gun','carbine'])assert(World.knows(s,k));
  assert(!World.visibleSkill(s,'rifle'));
  assert(!World.visibleSkill(s,'shotgun'));
  assert(g.award({shellPlan:1,iron:1}));assert(study(g,'shellPlan'));
  assert(World.knows(Game.create().own,'shotgun'))
});

test('only using a diagram teaches its target, even without a smithy or any parents',()=>{
  for(const id of World.diagrams.filter(id=>World.diagramTargets[id])){
    const k=World.diagramTargets[id],saved=studyOnce(id,k);
    assert.equal(World.missingSkill(saved,k),'');
    assert.equal(World.recipeLock(saved,k),'');
    if(k==='shell')assert(World.visibleSkill(saved,'shotgun'));
    if(k==='rifle')assert(!World.visibleSkill(saved,'carbine'))
  }
});

test('a rifle learned early still needs its station and materials to craft',()=>{
  const g=island(),s=g.own;
  assert(g.award({riflePlan:1}));
  g.start({...snow,enemies:[]});assert(study(g,'riflePlan'));
  assert(World.visibleSkill(s,'rifle'));assert(!s.bag.riflePlan);g.finish(false);
  assert(World.knows(Game.create().own,'rifle'));
  s.pack.type='canvas';
  wh.seed(s,World.plans.rifle);
  g.action('craft','rifle');assert(!s.bag.rifle);
  buildKnown(g,'smithy',-2,1);g.action('craft','rifle');
  assert(!s.bag.rifle);addFactory(g);g.action('craft','rifle');
  assert.equal(s.bag.rifle,1);assert.equal(wh.count(s,'core'),0);
  assert.deepEqual(Game.create().own.learned,['rifle','smithy'])
});

test('unused rifle diagrams stay hidden even after ordinary prerequisites and save migration',()=>{
  const g=island(),s=g.own;
  addFactory(g);
  s.blueprints.push('sulfur');s.learned=['furnace','powder','ammo'];
  assert(g.award({riflePlan:1,iron:12,wood:4,core:1}));
  assert(!World.visibleSkill(s,'rifle'));
  g.action('learn','rifle');assert(!World.knows(s,'rifle'));
  g.action('learn','carbine');assert(World.knows(s,'carbine'));
  assert(!World.visibleSkill(s,'rifle'));
  const old=structuredClone(s);old.forgeVersion=3;old.blueprints.push('riflePlan');
  assert(!World.visibleSkill(Game.decode(old),'rifle'));
  const iron=s.bag.iron;
  g.action('learn','rifle');
  assert(!World.knows(s,'rifle'));assert(study(g,'riflePlan'));
  assert.equal(s.bag.iron,iron);
  assert(World.knows(Game.create().own,'rifle'))
});

test('having bow and fiber and the longbow itself never reveals its hidden node',()=>{
  const g=island(),s=g.own;
  buildKnown(g,'smithy',-2,1);
  assert.deepEqual(World.parents('longbow'),['bow','fiber']);
  assert(g.award({longbow:1,softWire:1,wood:10,herb:4}));
  s.blueprints.push('softWire');
  for(const path of [['stoneArrow','bow'],['stoneArrow','crossbow','fiber']]){
    s.learned=path.slice();
    const before=structuredClone(s.pack);
    g.action('learn','longbow');g.action('craft','longbow');
    assert.deepEqual(s.learned,path);assert.deepEqual(s.pack,before)
  }
  g.action('learn','bow');g.action('learn','longbow');
  assert(!World.visibleSkill(s,'longbow'));assert(!World.knows(s,'longbow'));
  assert(g.award({longbowPlan:1}));assert(study(g,'longbowPlan'));
  assert(World.knows(Game.create().own,'longbow'))
});

test('monster rolls cover every stage-one weapon and accessory without a second guard roll',()=>{
  const roll=(kind,...values)=>World.monsterDrop(kind,()=>values.shift());
  const weapons=World.stageGear.filter(k=>Inventory.spec[k].stage===1);
  for(const [i,k] of weapons.entries()){
    assert.deepEqual(roll('crawler',.00199,(i+.5)/weapons.length),{[k]:1});
    assert.equal(Inventory.spec[k].stage,1)
  }
  assert.deepEqual(roll('drone',.002),{});
  assert.deepEqual(roll('guard',.08*1.6,0,.002),{});
  const {anchor}=Inventory.spec;
  try{
    anchor.stage=2;
    for(const [i] of weapons.entries())assert(!roll('crawler',0,(i+.5)/weapons.length).anchor)
  }finally{anchor.stage=1}
  const old=World.initial();old.forgeVersion=5;old.learned=['furnace','anchor'];old.bag.mace=1;
  const upgraded=Game.decode(old);
  assert(World.visibleSkill(upgraded,'anchor')&&!World.visibleSkill(upgraded,'mace'));
  assert(!World.visibleSkill(upgraded,'spear'))
});

test('neither recovered items, legacy discovery flags nor full prerequisites reveal unused diagrams',()=>{
  for(const k of World.hidden){
    const item=k;
    const g=island(),s=g.own;
    if(World.skills[k].building==='factory')addFactory(g);
    else buildKnown(g,'smithy',-2,1);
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
      const crate=g.w.objects.find(o=>o.kind==='container');
      crate.loot={[item]:1};
      use(g,'container');assert.equal(g.run.loot[item],1);
      g.finish(success);
      if(!success)s.pack.type='canvas';
      assert(!World.visibleSkill(s,k));assert(!s.blueprints.includes(k));assert(!s.blueprints.includes(k+'Plan'));
    }
    assert(wh.move(g,{id:s.pack.items.find(i=>i.k===item).id}));
    assert(!World.visibleSkill(Game.create().own,k));
    for(const other of World.hidden)if(other!==k)assert(!World.visibleSkill(s,other));
    s.blueprints.push(k);
    const old=structuredClone(s);old.forgeVersion=6;
    assert(!World.visibleSkill(Game.decode(old),k));
    assert(g.award({[k+'Plan']:1}));assert(!World.visibleSkill(s,k));
    const paid={...s.bag};g.action('learn',k);assert(!World.knows(s,k));assert.deepEqual(s.bag,paid);
    assert(study(g,k+'Plan'));paid[k+'Plan']--;
    assert(World.visibleSkill(Game.create().own,k));assert.deepEqual(s.bag,paid)
  }
});

test('only the boss can roll a single weapon or ammo diagram, independently of stage-one weapon drops',()=>{
  const roll=(...values)=>World.monsterDrop('frostEye',()=>values.shift());
  assert.deepEqual(roll(.9,.0448,.002),{});
  assert.deepEqual(roll(.9,0,0,0,0),{wildCrossbowPlan:1,sword:1});
  for(const [i,id] of World.weaponPlans.entries()){
    const index=(i+.5)/World.weaponPlans.length;
    assert.deepEqual(roll(.9,.044799,index,.002),{[id]:1});
    assert(!World.forgeLoot.includes(id)&&World.expeditionLoot.has(id))
  }
  for(let i=0;i<1000;i++){
    const random=()=>i/1000;
    const drops=[World.smithDrop(false,random),World.smithDrop(true,random),
      ...['crawler','drone','guard'].map(kind=>World.monsterDrop(kind,random))];
    for(const loot of drops)assert(!Object.keys(loot).some(id=>World.weaponPlans.includes(id)))
  }
});

test('smith drops keep their odds while fresh medical supplies use only the medical rules',t=>{
  const roll=x=>World.smithDrop(false,()=>x);
  assert.deepEqual(roll(.17199),{stoneArrow:6});
  assert.deepEqual(roll(.172),{wood:2});
  assert.deepEqual(roll(.37199),{wood:2});
  assert.deepEqual(roll(.372),{});
  assert.deepEqual(World.smithDrop(true,()=>.3),{});
  t.mock.method(Math,'random',()=>.3);
  const source=structuredClone(snow),fresh=World.raid(snow),restored=World.raid(snow,false);
  for(const [i,o] of source.objects.entries()){
    if(!o.loot)continue;
    if(o.kind==='firstaid'){
      const loot=fresh.objects[i].loot;
      assert.equal(loot.med,1);
      assert(Object.keys(loot).every(k=>Inventory.spec[k].tags.some(t=>['药品','医疗材料'].includes(t))));
      assert(Object.values(loot).reduce((a,b)=>a+b)>1)
    }
    assert.deepEqual(restored.objects[i].loot,o.loot)
  }
  assert.deepEqual(snow,source)
});

test('containers retain hidden equipment, and old learned diagrams survive migration',()=>{
  const roll=(...values)=>World.smithDrop(false,()=>values.shift());
  assert.deepEqual(roll(.01),{blastPlan:1});assert.deepEqual(roll(.04),{wireSeed:1});
  assert.deepEqual(roll(.5),{});
  const first=World.crateGear.filter(k=>Inventory.spec[k].stage===1);
  first.forEach((k,i)=>{
    const index=(i+.5)/first.length;
    assert.deepEqual(roll(.08,index),{[k]:1})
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
    g.tick(.01,{attack:true});g.tick(.01,{});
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
  wh.seed(g.own,{bow:1});
  delete g.own.forgeVersion;
  const save=Game.decode(g.own);
  for(const id of ['furnace','bow'])assert(World.knows(save,id));
  assert(save.blueprints.includes('gunPlan'));
  assert(!World.knows(save,'gun')&&!World.knows(save,'powder'));
  assert.equal(save.bag.gun,1);assert.equal(wh.count(save,'bow'),1);
});

test('a shotgun pushes the shooter back, and cannot push through a wall',()=>{
  for(const blocked of [false,true]){
    const g=island();
    assert(g.award({shotgun:1,shell:1}));g.action('equip','shotgun');
    g.start({...snow,enemies:[]});
    const {x,z}=g.p;
    if(blocked)g.w.solid=px=>px<x-.185;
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
  assert.deepEqual(Game.decode(s).learned,['vitality','book','magicBook','castingUnit','staff','fireball','lightning','saber','maul','elixir','stoneSkin','blastFurnace','sword','furnace']);
});

// A reproducible opening shelf with iron and wood available, and no core.
const ironMarketSeed=2845;
test('trade needs a resident on duty for buying, selling and bulk sales, even after a reassignment',()=>{
  const g=island(),s=g.own;
  s.marketSeed=ironMarketSeed;
  buildKnown(g,'market',-2,1);s.coins=500;
  const before=structuredClone([s.trade,s.coins,s.bag]);
  const blocked=()=>{
    g.action('sell','wood');g.action('sellAll','wood');g.action('buy','iron');
    assert.deepEqual([s.trade,s.coins,s.bag],before);
    assert.match(g.interaction(g.w.obstacle(-2,1)).text,/无人管理/)
  };
  blocked();
  s.friends.push({id:s.queue.pop(),job:'farm'},{id:s.queue.pop(),job:'craft'});
  g.action('worker',7,'trade');g.action('worker',1,'wood');
  assert.equal(s.friends[1].job,'craft');blocked();
  g.action('worker',0,'trade');assert(World.hasTrader(Game.create().own));
  g.action('worker',0,'idle');blocked();
  g.action('worker',1,'trade');g.action('buy','iron');assert(s.coins<500)
});

test('trade is home-only, pays once, and cannot charge for items that do not fit',()=>{
  const g=island(),s=g.own;
  s.marketSeed=ironMarketSeed;
  s.friends.push({id:s.queue.pop(),job:'trade'});
  assert(g.award({scrap:3,watch:1}));
  g.action('sell','scrap');
  assert.equal(s.coins,0);
  buildKnown(g,'market',-2,1);
  const iron=s.bag.iron;
  g.action('buy','iron');
  assert.equal(s.bag.iron,iron);
  g.action('sell','scrap');
  assert.equal(s.bag.scrap,2);
  g.action('sellAll','scrap');g.action('sell','watch');g.action('sell','watch');
  const total=(3*World.cents(World.quote(s,'scrap').unit)+World.cents(World.quote(s,'watch').unit))/100;
  assert.equal(s.coins,total);
  g.action('buy','iron');
  assert.equal(s.bag.iron,iron+2);
  assert.equal(s.coins,(World.cents(total)-World.cents(World.quote(s,'iron').price))/100);
  assert(Inventory.valid(s.pack,s.bag));
  assert.equal(Game.create().own.coins,s.coins);
  const coins=s.coins;
  g.start(snow);g.action('buy','core');g.finish(true);
  assert.equal(s.coins,coins);
  assert(g.bagOp({action:'change',type:'none'}));
  g.action('buy','wood');
  assert.equal(s.coins,coins);
  assert(Inventory.valid(s.pack,s.bag));
});

test('all tradable inventory items have stable daily bids and the limited shelf changes at midnight',()=>{
  const g=island(),s=g.own;
  s.marketSeed=ironMarketSeed;
  s.friends.push({id:s.queue.pop(),job:'trade'});
  buildKnown(g,'market',-2,1);s.coins=2000;wh.unload(g);
  const stock=World.shelf(s),lot=stock.find(o=>o.k==='iron');
  const tradable=Object.keys(Inventory.spec).filter(k=>k!=='dish'&&!Object.hasOwn(Cooking.intermediates,k));
  assert.deepEqual(Object.keys(World.sell).sort(),tradable.sort());
  for(const k of tradable)assert(k==='cursedGold'?World.quote(s,k).unit===0:World.quote(s,k).unit>0,k);
  assert(new Set(tradable.map(k=>World.quote(s,k).change)).size>10);
  for(let i=0;i<lot.limit;i++){
    g.action('buy','iron');
    if(s.bag.iron>=20)wh.unload(g)
  }
  assert(!World.inStock(s,'iron'));
  const coins=s.coins;
  g.action('buy','iron');g.action('buy','core');assert.equal(s.coins,coins);
  const h=Game.create(),r=h.own;
  assert.deepEqual(World.shelf(r),World.shelf(s));
  r.minute=1439.99;h.tick(.02,{});
  assert.equal(r.day,2);assert.notDeepEqual(World.shelf(r).map(o=>o.k),stock.map(o=>o.k));
  assert.deepEqual(r.trade.bought,{});
});

test('ordinary goods and seeds rotate in one daily draw of eight distinct items',()=>{
  const s=island().own;
  const station={kind:'market',x:-2,z:1,y:0,built:true};
  s.objects.push(station);s.friends.push({id:s.queue.pop(),job:'trade'});
  s.marketSeed=0; // Compare the same calendar day on two reproducible islands.
  const other=structuredClone(s);other.marketSeed=ironMarketSeed;
  assert.notDeepEqual(World.shelf(s).map(o=>o.k),World.shelf(other).map(o=>o.k));
  const seen=new Set(),pairs=new Set(),guaranteed=new Set(Object.keys(World.shop));
  let noneOfFormerStaples=false;
  for(s.day=1;s.day<=100;s.day++){
    const offers=World.shelf(s,station),ids=new Set(offers.map(o=>o.k));
    assert.equal(offers.length,8);assert.equal(ids.size,8);
    assert.deepEqual(offers,World.marketOffers(s,station));
    assert(!ids.has('sulfurSeed'));
    pairs.add(+ids.has('snakeSeed')*2+ids.has('seed'));
    if(!['cottonSeed','wheatSeed','cabbageSeed'].some(k=>ids.has(k)))noneOfFormerStaples=true;
    for(const k of guaranteed)if(!ids.has(k))guaranteed.delete(k);
    for(const o of offers){
      assert(o.left===o.limit&&o.limit>0);
      if(World.diagrams.includes(o.k))continue;
      seen.add(o.k);
      assert(World.cents(o.price)>World.cents(o.unit)*o.n)
    }
  }
  assert.equal(guaranteed.size,0);assert(noneOfFormerStaples);
  assert.equal(pairs.size,4,'snake grass and turnip seeds can appear separately, together, or neither');
  assert.deepEqual([...seen].sort(),Object.keys(World.shop).filter(k=>k!=='sulfurSeed'&&!World.shop[k].route).sort())
});

test('sales affect only the matching quote, with three declining days of impact after reload',()=>{
  const g=island(),s=g.own;
  s.friends.push({id:s.queue.pop(),job:'trade'});
  buildKnown(g,'market',-2,1);
  const bid=World.quote(s,'wood'),initial=s.bag.wood;
  g.action('sell','wood');g.action('sellAll','wood');
  assert.equal(s.coins,World.cents(bid.unit)*initial/100);
  assert.equal(World.quote(s,'wood').unit,bid.unit);
  const h=Game.create(),other=World.initial();
  assert.equal(World.quote(h.own,'wood').sold,initial);
  let pressure=100;
  for(let day=2;day<=5;day++){
    h.action('sleep');other.day=day;
    assert.equal(h.own.day,day);
    const a=World.quote(h.own,'wood'),b=World.quote(other,'wood');
    assert(a.pressure<pressure);
    if(day<5)assert(a.unit<b.unit);else assert.deepEqual(a,b);
    assert.deepEqual(World.quote(h.own,'stone'),World.quote(other,'stone'));
    pressure=a.pressure
  }
});

test('selling an entire type keeps equipped gear and the exact held weapon',()=>{
  const g=island(),s=g.own;
  s.friends.push({id:s.queue.pop(),job:'trade'});
  buildKnown(g,'market',-2,1);
  assert(g.award({sword:1,helmet:1}));
  const held=s.pack.items.filter(i=>i.k==='sword').at(-1);
  Inventory.selectWeapon(s,s.pack,'sword',held.id);
  const helmet=s.pack.items.find(i=>i.k==='helmet');
  assert(g.bagOp({action:'wear',slot:'head',id:helmet.id,k:helmet.k}));
  g.action('sellAll','helmet');g.action('sellAll','sword');
  assert.equal(s.bag.sword,1);assert.equal(s.pack.gear.head,'helmet');
  assert(s.pack.items.some(i=>i.id===held.id));
  assert.equal(s.coins,World.quote(s,'sword').unit);
  assert(Inventory.valid(s.pack,s.bag))
});

test('every recipe has a batch time and the correct station receives its status',()=>{
  const s=World.initial();
  assert.deepEqual(Object.keys(World.batchTime).sort(),Object.keys(World.plans).sort());
  for(const k of Object.keys(World.plans)){
    const base=World.craftTime(s,k);
    assert(Number.isSafeInteger(base)&&base>0,k);
    s.orders=[{k,base,n:2,end:50000}];
    assert.deepEqual(World.craftHeads(s),{[World.recipeStation(k)]:{end:50000,duration:2*base}})
  }
});

test('existing orders keep their old timing and yield priority to the first unclaimed item',t=>{
  t.mock.timers.enable({apis:['Date'],now:100000});
  const g=island(),s=g.own;
  buildKnown(g,'smithy',-2,1);s.learned.push('furnace','sword');
  s.orders=[{k:'sword',n:2,end:102700}];
  g.save();
  const h=Game.create();
  assert(h.planCraft('charcoal',1));
  assert.deepEqual(World.craftHeads(h.own).smithy,{end:102700,duration:2700});
  t.mock.timers.tick(2700);
  assert.equal(World.craftHeads(h.own).smithy.end,Date.now());
  assert(h.resolveOrder(h.own.orders[0]));
  assert.deepEqual(World.craftHeads(h.own).smithy,{end:104050,duration:1350});
  assert(h.resolveOrder(h.own.orders[0],true));
  assert.deepEqual(World.craftHeads(h.own),{})
});

test('craft workers change remaining work at every station without resetting progress or ready orders',t=>{
  t.mock.timers.enable({apis:['Date'],now:100000});
  const g=island(),s=g.own;
  buildKnown(g,'smithy',-2,1);s.learned.push('furnace','sword','elixir');
  s.objects.push({kind:'alchemy',x:5,z:4,y:0,built:true});
  wh.seed(s,{wood:45,iron:45,turnip:10,herb:8,waterJug:4});
  s.friends.push({id:s.queue.pop(),job:'idle'},{id:s.queue.pop(),job:'farm'});
  assert(g.planCraft('sword',1));assert(g.planCraft('sword',2));assert(g.planCraft('elixir',4));
  t.mock.timers.tick(5625);
  const remaining=()=>s.orders.map(o=>o.end-Date.now());
  assert.deepEqual(remaining(),[-1125,7875,3975]);
  g.action('worker',0,'craft');
  assert.equal(World.craftTime(s,'sword'),3600);assert.deepEqual(remaining(),[-1125,6300,3180]);
  g.action('worker',1,'craft');assert.deepEqual(remaining(),[-1125,5250,2650]);
  assert(g.planCraft('sword',1));assert(g.planCraft('sword',2));
  assert.deepEqual(remaining(),[-1125,5250,2650,8250,14250]);
  assert(g.resolveOrder(s.orders[3],true));assert.deepEqual(remaining(),[-1125,5250,2650,11250]);
  t.mock.timers.tick(450);g.action('worker',1,'trade');g.action('worker',0,'farm');
  assert.deepEqual(remaining(),[-1575,7200,3300,16200]);
  const restored=Game.create().own;
  assert.deepEqual(restored.orders,s.orders);assert.deepEqual(restored.friends,s.friends)
});

test('queued orders survive a reload, reject early claims and leave unclaimed batches when full',t=>{
  t.mock.timers.enable({apis:['Date'],now:200000});
  const g=island(),s=g.own;
  buildKnown(g,'smithy',-2,1);s.learned.push('furnace','sword');
  wh.seed(s,{wood:20,iron:20});
  for(const n of [0,-4,2.5,NaN,World.maxBatches+1])assert(!g.planCraft('sword',n));
  assert(g.planCraft('sword',3));
  const h=Game.create(),order=h.own.orders[0];
  assert.deepEqual(order,s.orders[0]);
  assert(!h.resolveOrder(order));
  t.mock.timers.tick(World.batchTime.sword*3);
  assert(!h.resolveOrder(order,true));
  h.own.pack=Inventory.empty('none');h.own.bag={};
  assert(h.resolveOrder(order));assert.equal(h.own.bag.sword,2);
  assert.equal(order.n,1);assert(!h.resolveOrder(order));
  const r=Game.create();
  assert.equal(r.own.orders[0].n,1);
  r.own.pack.type='canvas';assert(r.resolveOrder(r.own.orders[0]));
  assert.equal(r.own.bag.sword,3);assert.equal(r.own.orders.length,0);
  assert(Inventory.valid(r.pack(),r.own.bag))
});

test('retired ingots leave old saves without moving surviving stacks or losing the island',()=>{
  const s=island().own;
  s.coins=123.45;
  s.raidBelt=['ingot','iron',null,null];
  s.trade.sales[0]={ingot:2,iron:3};
  s.log=[{success:true,loot:{ingot:3,wood:1}}];
  const shelf=wh.seed(s,{goldIngot:1,steel:3}).grid;
  const bag=Inventory.insert(Inventory.bagGrid('canvas'),{ironOre:1}).pack;
  const old=grid=>grid.items.push({k:'ingot',n:4,id:grid.next++,x:5,y:5,rot:false,pocket:false});
  const before=structuredClone(s.pack.items);
  old(s.pack);old(shelf);old(bag);s.bag.ingot=4;
  s.displays=[{kind:'display',k:'ingot',x:1,z:1,y:0},{kind:'display',k:'vase',x:0,z:2,y:0}];
  s.drops=[{manual:true,x:1,z:2,y:0,loot:{ingot:1}},
    {manual:true,x:1,z:3,y:0,loot:{canvasPack:1},packKey:'canvasPack',grid:bag}];
  saves.set(Game.SAVE,JSON.stringify(s));
  const loaded=Game.create().own;
  assert.equal(loaded.coins,123.45);
  assert.deepEqual(loaded.pack.items,before);
  assert(Inventory.valid(loaded.pack,loaded.bag));
  assert.deepEqual(loaded.raidBelt,['waist','sling','iron',null]);
  assert.deepEqual(loaded.trade.sales[0],{iron:3});
  assert.deepEqual(loaded.log[0].loot,{wood:1});
  assert.deepEqual(loaded.displays.map(d=>d.k),['vase']);
  assert.equal(loaded.drops.length,1);
  assert.deepEqual(Inventory.totals(loaded.drops[0].grid),{ironOre:1});
  assert.deepEqual(Inventory.totals(wh.building(loaded).grid),{goldIngot:1,steel:3});
  assert(!JSON.stringify(loaded).includes('"ingot"'));
  assert.throws(()=>Game.decode({...loaded,bag:{...loaded.bag,unknownItem:2}}),/存档格式无效/)
});

test('old saves gain empty trade, crafting and rescue data and reject invalid new fields',()=>{
  const data=World.initial();delete data.orders;delete data.trade;
  const s=Game.decode(data);
  assert.deepEqual(s.orders,[]);assert.deepEqual(s.appearances,{});assert.deepEqual(s.trade,World.newTrade(1));
  assert.throws(()=>Game.decode({...s,orders:[{k:'iron',n:-1,end:123}]}));
  assert.throws(()=>Game.decode({...s,trade:{...s.trade,bought:{iron:-1}}}));
  assert.throws(()=>Game.decode({...s,trade:{...s.trade,sales:[{watch:1.1},{},{},{}]}}));
  assert.throws(()=>Game.decode({...s,queue:[10000]}))
});

test('trade drops use independent expedition copies and include common and valuable items',t=>{
  const sample=(guard,roll,pick)=>{const seq=[roll,pick,.99];return World.valuables(guard,()=>seq.shift())};
  assert.deepEqual(sample(false,.1,0),{scrap:3});
  assert.deepEqual(sample(true,.1,0),{vase:1});
  assert.deepEqual(sample(false,.01,.99),{watch:1});
  const g=island(),original=structuredClone(snow);
  t.mock.method(Math,'random',()=>.3);
  g.start(snow);
  const chest=use(g,'container');
  const k=Object.keys(chest.loot).find(k=>World.tradeLoot.includes(k));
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
  for(const learned of [['ward'],['ward','ward'],['bogus']])assert.throws(()=>Game.decode({...s,learned}));
  assert.throws(()=>Game.decode({...s,coins:-1}));
});

test('starting island, placement collision, demolition and full material refund',()=>{
  const g=island(),bag=g.s.bag;
  assert.equal(g.w.floor(g.p.x,g.p.z),0);
  assert.equal(g.w.floor(0,9),0);
  assert(g.has('workshop') && g.has('cabin'));
  const wood=bag.wood;
  g.s.learned.push('fence');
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
  buildKnown(g,kind,2,1);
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

test('old player classes are discarded and retired jobs become unassigned without losing residents',()=>{
  const g=island(),s=g.own;
  s.friends.push({id:World.herbalist,job:'stone'},{id:s.queue.shift(),job:'wood'},{id:s.queue.shift(),job:'farm'});
  s.learned=['vitality'];
  s.job='warden';
  g.save();
  const h=Game.create();
  assert(!Object.hasOwn(h.own,'job'));
  assert.deepEqual(h.own.friends.map(f=>f.job),['idle','idle','farm']);
  assert.equal(h.p.maxHp,120);assert.deepEqual(h.pack(),g.pack());
  h.action('job','warden');
  assert(!Object.hasOwn(h.own,'job'));assert.equal(h.p.maxHp,120)
});

test('the starter sword is usable immediately and learning its recipe produces separate ordinary swords',()=>{
  const g=island(),s=g.own;
  assert.equal(s.bag.sword,1);
  g.action('equip','sword');
  assert.equal(s.weapon,'sword');
  buildKnown(g,'smithy',-2,1);
  wh.seed(s,{iron:19,wood:20});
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
  assert.equal(wh.count(s,'iron'),wh.count(before,'iron')-1);
  assert.equal(s.bag.wood,before.bag.wood-1);
  const make=()=>{
    const count=World.available(s,'sword'),iron=World.available(s,'iron'),wood=World.available(s,'wood');
    g.action('craft','sword');
    assert.equal(World.available(s,'sword'),count+1);
    assert.equal(World.available(s,'iron'),iron-6);
    assert.equal(World.available(s,'wood'),wood-6);
    assert.equal(s.weapon,'sword');
    assert(!Object.hasOwn(s,'upgrade'));
    assert(Inventory.valid(s.pack,s.bag));
  };
  make();
  const swords=s.pack.items.filter(i=>i.k==='sword');
  assert.equal(swords.length,2);
  assert.notEqual(swords[0].id,swords[1].id);
  assert(wh.move(g,{id:swords[0].id}));
  assert.equal(s.weapon,'sword');
  assert(wh.move(g,{id:swords[1].id}));
  assert.equal(s.weapon,'unarmed');
  assert.equal(wh.count(s,'sword'),2);
  make();
  assert.equal(s.bag.sword,1);
  assert(wh.move(g,{k:'sword',one:true}));
  make();
  assert.equal(s.bag.sword,3);
  assert.equal(wh.count(s,'sword'),1);
  const exhausted=structuredClone(s);
  g.action('craft','sword');
  assert.deepEqual(s,exhausted);
});

test('the terrain gun needs both research steps and paints only on contact',()=>{
  const g=island(),s=g.own,tile={x:1,z:2,y:0},legacy=structuredClone(s);
  delete legacy.finishes;
  assert.deepEqual(Game.decode(legacy).finishes,{});
  g.select('terraform');assert.notEqual(g.tool,'terraform');
  g.action('learn','surfaceSand');assert(!World.knows(s,'surfaceSand'));
  g.action('learn','terraform');g.select('terraform');
  g.chooseFinish('sand');g.beginWork(tile);
  assert(!g.task);assert.deepEqual(s.finishes,{});
  g.action('learn','surfaceSand');assert.equal(g.finishType,'sand');
  g.chooseFinish('rock');assert.equal(g.finishType,'sand');
  const bag={...s.bag},column=[...g.w.get(1,2)];
  for(const target of [{x:2,z:1,y:0},{x:0,z:1,y:0},{x:1,z:2,y:1},{x:8,z:2,y:0}]){
    g.beginWork(target);assert(!g.task)
  }
  g.beginWork(tile);assert.equal(g.task.mode,'terraform');
  g.tick(.1,{});assert.deepEqual(s.finishes,{});
  g.select('hoe');g.tick(.3,{});assert.deepEqual(s.finishes,{});
  g.select('terraform');g.beginWork(tile);g.tick(.16,{});
  assert.equal(g.w.finish(1,2,0),'sand');
  assert.deepEqual(g.w.get(1,2),column);
  assert.deepEqual(s.edits,{});
  assert.equal(Game.create().w.finish(1,2,0),'sand');
  assert(g.finishError(tile));
  for(const finishes of [{'1,2,0':'rock'},{'1,2,0':'unknown'},{'1,2,6':'sand'}]){
    assert.throws(()=>Game.decode({...structuredClone(s),finishes}),/存档格式无效/)
  }
  g.chooseFinish('reset');g.beginWork(tile);g.tick(.4,{});
  assert.deepEqual(s.finishes,{});
  assert.deepEqual(s.bag,bag);
  g.beginWork(null,true);assert.equal(g.tool,s.weapon)
});

test('shaping locks the stair orientation at swing start and keeps each finish and layer intact',()=>{
  const g=island(),s=g.own,tile={x:1,z:2,y:0},old=structuredClone(s);
  delete old.shapes;
  assert.deepEqual(Game.decode(old).shapes,{});
  g.action('learn','shapeStairs');assert(!World.knows(s,'shapeStairs'));
  for(const k of ['shaping','shapeStairs','shapeFull','shapeSlab','terraform','surfaceSand'])g.action('learn',k);
  g.select('terraform');g.chooseFinish('sand');g.work(tile);
  const before={...s.bag};
  g.select('hammer');g.chooseBuild('塑造','stairs');
  for(const [x,z,kind] of [[0,2,'stairsX'],[2,2,'stairsNX'],[1,1,'stairsZ'],[1,3,'stairsNZ']]){
    place(g,x,z);assert.equal(g.shapeTarget(tile).kind,kind);
    const prev=g.w.shape(1,2,0);
    g.beginWork(tile);assert.equal(g.task.mode,'shape');g.tick(.12,{});
    assert.equal(g.w.shape(1,2,0),prev);
    place(g,1,1);g.tick(.38,{});
    assert.equal(g.w.shape(1,2,0),kind);
    const {dx,dz}=World.stairDirs[kind];
    assert.equal(g.w.surface(1-.25*dx,2-.25*dz,0),-.5);
    assert.equal(g.w.surface(1+.25*dx,2+.25*dz,0),0)
  }
  assert.equal(Game.create().w.shape(1,2,0),'stairsNZ');
  g.chooseBuild('塑造','slab');g.beginWork(tile);g.select('hoe');g.tick(.5,{});
  assert.equal(g.w.shape(1,2,0),'stairsNZ');
  g.work(tile);assert(!s.plots['1,2']);
  g.select('hammer');g.chooseBuild('塑造','slab');
  for(const t of [{x:0,z:1,y:0},{x:2,z:1,y:0},{x:1,z:2,y:6},{x:8,z:1,y:0},
      {...tile,face:{dx:1,dz:0,y:-1}}]){
    assert(g.buildError(t));g.beginWork(t);assert(!g.task)
  }
  assert(g.work({...tile,face:{dx:1,dz:0,y:0}}));
  assert.equal(g.w.shape(1,2,0),'slab');assert.equal(g.w.finish(1,2,0),'sand');
  for(const shapes of [{'1,2,0':'stairsQ'},{'1,2,-1':'slab'},{'1,2,1':'slab'}]){
    assert.throws(()=>Game.decode({...structuredClone(s),shapes}),/存档格式无效/)
  }
  g.chooseBuild('塑造','full');assert(g.work(tile));
  assert.deepEqual(s.shapes,{});assert.equal(g.w.finish(1,2,0),'sand');
  assert.deepEqual(s.bag,before);assert.deepEqual(s.edits,{});
  g.beginWork(null,true);assert.equal(g.tool,s.weapon)
});

test('disabled workshop recipes do not spend materials',()=>{
  const g=island(),s=g.own;
  assert(g.has('workshop'));
  buildKnown(g,'smithy',-2,1);
  g.action('learn','furnace');
  assert(World.knows(s,'furnace'));
  wh.seed(s,{ironOre:4,iron:5,wood:20,stone:10,turnip:3,core:2});
  const before=structuredClone(s);
  for(const k of ['ingot','helmet','armor','pass','seed','spore','block']){
    assert(!Object.hasOwn(World.plans,k));
    g.action('craft',k)
  }
  for(const k of ['gun','bow','ammo'])g.action('craft',k);
  assert.deepEqual(s,before);
});

test('failed run discards loot, successful return permits factory research, then ammo',t=>{
  // Keep the safe's random bonus small enough for the starter pack on both runs.
  t.mock.method(Math,'random',()=>.3);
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
    use(g,'container',o=>o.loot.blueprint);
    assert.equal(g.run.loot.blueprint,1);
    assert(!s.blueprints.includes('blueprint'));
    if(success) extract(g);
    else {
      g.p.hp=0;
      g.tick(1/30,{});
      assert(g.w.home);
      assert.deepEqual(s.bag,{});assert.equal(s.pack.type,'none');
      assert.equal(s.log[0].loot.blueprint,1);
      s.pack.type='canvas';assert(g.award(before));
      assert(!s.blueprints.includes('blueprint'));
    }
  }
  assert.equal(s.returned,1);
  assert(!s.blueprints.includes('blueprint'));
  assert(!study(g,'blueprint'));assert.equal(s.bag.blueprint,1);
  assert(World.buildLock(s,'factory'));expandTo(g,3);
  g.action('learn','factory');assert.equal(s.bag.blueprint,0);assert(!World.buildLock(s,'factory'));
  place(g,4,2);
  wh.seed(s,World.recipes.factory);wh.seed(s,World.plans.gun);
  build(g,'factory',4,4);
  assert(g.has('factory'));
  learnRanged(g,'gun');
  g.action('craft','gun');
  assert.equal(s.weapon,'gun');
  const ammo=s.bag.ammo;
  g.action('craft','ammo');
  assert.equal(s.bag.ammo,ammo);
  g.tick(World.cropTime,{});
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
  assert(World.knows(s,'factory'));
});

test('a recovered pass opens the port and its lens survives without a greenhouse recipe',()=>{
  const g=island(),s=g.s;
  assert(g.award({pass:1}));
  g.start({...port,enemies:[]});
  assert(use(g,'door').open);
  // Keep random extra loot from changing the available backpack space for the bow.
  g.w.objects.find(o=>o.loot?.lens).loot={...port.objects.find(o=>o.loot?.lens).loot};
  use(g,'container',o=>o.loot.lens);
  use(g,'npc');
  extract(g);
  clearSite(g);
  assert(World.buildLock(s,'greenhouse'));assert.equal(s.bag.lens,1);
  expandTo(g,7);
  g.action('learn','greenhouse');assert.equal(s.bag.lens,1);
  assert(!World.skills.greenhouse&&!World.recipes.greenhouse&&!World.buildingPlans.lens);
  assert(!Object.values(World.buildGroups).flat().includes('greenhouse'));
  assert(World.buildError(s,g.w,g.p,'greenhouse',4,4));
  assert.equal(Inventory.spec.lens.group,'material');
  wh.unload(g);wh.seed(s,{wood:24,herb:6-World.available(s,'herb')});
  learnRanged(g,'bow');
  g.action('craft','bow');
  assert.equal(s.weapon,'bow');
  g.action('craft','bow');
  assert.equal(s.bag.bow,2);
  assert(!World.afford(s,World.plans.bow));
  const bag={...s.bag};
  g.action('craft','bow');
  assert.deepEqual(s.bag,bag);
  work(g,'seed',4,1);
  work(g,'water',4,1);
  const plot=s.plots['4,1'];
  assert.equal(g.interaction(plot).remaining,'51 分钟后成熟');
  g.tick(World.cropTime-1,{});
  assert.equal(g.interaction(plot).remaining,'1 秒后成熟');
  work(g,'hoe',4,1);assert.equal(plot.plant,'turnip');
  g.tick(1,{});
  assert.equal(g.interaction(plot).text,'收获白萝卜');
});

test('old crop saves keep ripe crops and fractional progress exactly once',()=>{
  const old=World.initial();
  delete old.cropTime;
  old.clock=80;old.lastWork=40;
  old.plots['2,1'].age=38;old.plots['3,1'].age=18;old.plots['4,1'].age=12;
  const s=Game.decode(old);
  assert.equal(s.plots['2,1'].age,World.cropTime);
  assert.equal(s.plots['3,1'].age,World.cropTime/2);
  assert.equal(s.plots['4,1'].age,0);
  assert.deepEqual(Game.decode(structuredClone(s)).plots,s.plots);
});

test('dry plots pause growth, harvest restores seeds and a hoe can reclaim a plot',()=>{
  const g=island(),s=g.s,bag=s.bag;
  s.minute=384; // clear weather after the rain has faded, through 09:00
  const seeds=bag.seed;
  work(g,'hoe',1,2);
  work(g,'seed',1,2);
  assert.equal(bag.seed,seeds-1);
  advance(g,41);
  const plot=s.plots['1,2'];
  assert.equal(plot.age,0);
  assert.equal(g.interaction(plot).icon,'water');
  work(g,'water',1,2);
  const crop=g.interaction(plot);
  assert.equal(crop.remaining,'51 分钟后成熟');
  assert(g.label(plot).endsWith(crop.remaining));
  g.tick(1,{});
  assert.equal(g.interaction(plot).remaining,'50 分钟 59 秒后成熟');
  g.tick(51*60-2,{});
  assert.equal(g.interaction(plot).remaining,'1 秒后成熟');
  g.tick(1,{});
  assert.equal(plot.age,World.cropTime);
  assert.equal(g.interaction(plot).text,'收获'+World.db.turnip);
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
  assert.equal(bag.med,meds);
  assert.equal(g.p.hp,22);
  advance(g,3);assert.equal(g.p.hp,67);
  g.cancelItemUse();assert.equal(g.salveItem().durability,55);
  work(g,'seed',1,2);
  work(g,'pick',1,2);
  assert(!s.edits['1,2']);
  work(g,'hoe',1,2,true);
  assert(!s.plots['1,2']);
  assert.equal(bag.seed,seeds);
});

test('home obstacle probes preserve live order, rotated bounds and arbitrary padding',()=>{
  const s=World.initial();
  const gate={kind:'fenceGate',x:0,z:0},lamp={kind:'lamp',x:0,z:0};
  const rail={kind:'fence',x:2,z:1},house={kind:'cabin',x:-3.7,z:-2.1};
  s.objects=[{kind:'dock',x:0,z:0},gate,lamp,rail,{kind:'fence',x:2,z:2},house];
  const w=World.home(s);
  assert.equal(w.obstacle(0,0),gate);
  gate.open=true;
  assert.equal(w.obstacle(0,0),lamp);
  lamp.x=6;
  assert.equal(w.obstacle(0,0),undefined);
  assert.equal(w.obstacle(6,0),lamp);
  assert(w.turned.has(rail));
  assert.equal(w.obstacle(2,.6,0),rail);
  assert.equal(w.obstacle(2.4,1,0),undefined);
  assert.equal(w.obstacle(-6,-2.1,.6),house);
  s.objects.unshift({kind:'bench',x:6,z:0});
  assert.equal(w.obstacle(6,0),s.objects[0]);
  for(const pad of [-.1,0,.06,.12,.14,1,4]){
    for(let x=-8;x<=8;x+=.5)for(let z=-4;z<=4;z+=.5){
      const expected=s.objects.find(o=>o.kind!=='dock'&&World.size[o.kind]&&
        !(o.open&&World.isHomeDoor(o.kind))&&w.occupies(o,x,z,pad));
      assert.equal(w.obstacle(x,z,pad),expected)
    }
  }
});

function walkToPlot(g,goal){
  const f=g.locals[0],trail=[];
  for(let i=0;i<15*30;i++){
    const {x,z}=f;
    g.tick(1/30,{});
    assert(Math.hypot(f.x-x,f.z-z)<=1.12/30+1e-8,'no teleporting to the other side');
    assert(!g.w.obstacle(f.x,f.z,.14),'resident cannot cut through obstacles');
    assert.equal(g.w.floor(f.x,f.z),0);
    trail.push({x:f.x,z:f.z});
    if(World.dist(f,goal)<.01)return trail
  }
  assert.fail('resident failed to reach a reachable plot')
}

test('a farmer on the workshop side of the starting fence walks around its end',()=>{
  const g=island(),s=g.own,goal=s.plots['3,1'];
  s.plots={'3,1':goal};
  s.friends.push({id:1,job:'farm'});
  g.locals=[{...g.actor(3,-1),characterId:1,worker:0}];
  const trail=walkToPlot(g,goal);
  assert(trail.some(p=>Math.abs(p.z-.05)<.1&&(p.x<1.36||p.x>5.64)));
  assert.equal(g.p.x,0);assert.equal(g.p.z,1);
});

test('residents finish long detours around rotated fences and a newly dug hole',()=>{
  const g=island(),s=g.own,goal=s.plots['3,1'];
  s.plots={'3,1':goal};
  s.friends.push({id:1,job:'farm'});
  g.locals=[{...g.actor(0,1),characterId:1,worker:0}];
  g.tick(.05,{});
  s.objects=Array.from({length:5},(_,i)=>({kind:'fence',x:1,z:i-2}));
  s.edits['1,3']=[];g.changed(true);
  assert(g.w.turned.has(s.objects[2]));
  const trail=walkToPlot(g,goal);
  assert(trail.length>5*30,'keep the old destination past the next wander interval');
  assert(trail.some(p=>Math.abs(p.x-1)<.1&&(p.z>=3.5||p.z<=-2.64)));
});

test('a sealed plot becomes reachable through an opened gate and closing it reroutes a walker',()=>{
  const g=island(),s=g.own,goal=s.plots['3,1'];
  s.plots={'3,1':goal};
  s.friends.push({id:1,job:'farm'});
  const gate={kind:'fenceGate',x:2,z:1,open:false};
  s.objects=[gate];
  for(let x=2;x<=5;x++)for(let z=-1;z<=3;z++){
    if(x===gate.x&&z===gate.z)continue;
    if(x===2||x===5||z===-1||z===3)s.objects.push({kind:'fence',x,z})
  }
  g.changed(true);
  advance(g,2);
  const f=g.locals[0];
  assert(!f.moving&&f.x<gate.x&&!g.w.obstacle(f.x,f.z,.14),'wait outside instead of walking into the gate');
  place(g,1,1);g.interact(gate);assert(gate.open);
  g.tick(.05,{});assert(f.moving);
  g.interact(gate);assert(!gate.open);
  advance(g,2);
  assert(f.x<gate.x&&!f.moving);
  g.interact(gate);assert(gate.open);
  assert(walkToPlot(g,goal).some(p=>Math.abs(p.x-2)<.1&&Math.abs(p.z-1)<.1))
});

test('a sowing visit uses the route around a fence and never spends another seed',()=>{
  const g=island(),s=g.own,plot={x:3,z:1,y:0,plant:null,age:0,water:false};
  s.plots={'3,1':plot};s.friends.push({id:1,job:'farm'});
  wh.seed(s,{seed:2});g.changed(true);
  const f={...g.actor(3,-1),characterId:1,worker:0};
  g.locals=[f];
  let around=false,started=false;
  for(let i=0;i<330;i++){
    const {x,z}=f;
    g.tick(1/30,{});
    assert(Math.hypot(f.x-x,f.z-z)<=1.12/30+1e-8);
    assert(!g.w.obstacle(f.x,f.z,.14));
    if(Math.abs(f.z-.05)<.1&&(f.x<1.36||f.x>5.64))around=true;
    if(f.fieldJob?.mode){
      assert(around&&World.dist(plot,f)<=1.04&&!f.moving);
      started=true
    }
    if(started&&!f.fieldJob)break
  }
  assert(started&&!f.fieldJob);
  assert.equal(plot.plant,'turnip');assert.equal(wh.count(s,'seed'),1)
});

test('farmers water player crops without a warehouse and never repeat a wet plot',()=>{
  const g=island(),s=g.own,plot={x:1,z:1,y:0,plant:'herb',age:0,water:false};
  s.plots={'1,1':plot};s.friends.push({id:1,job:'farm'});g.changed(true);
  assert.equal(World.warehouses(s).length,0);
  g.tick(.02,{});
  const f=g.locals[0];
  assert.equal(f.fieldJob.mode,'water');assert.equal(f.fieldJob.tool,'water');
  assert(plot.water&&!f.fieldJob.hit);
  advance(g,.6);
  assert(f.fieldJob.hit&&!f.fieldJob.water&&plot.age>.6);
  advance(g,2);
  assert(!f.fieldJob&&!g.fieldJobs.size);
  assert(Math.abs(plot.age-2.62)<1e-6);
  plot.water=false;g.tick(.02,{});
  assert(f.fieldJob);
  s.friends[0].job='idle';g.tick(.02,{});
  assert(!f.fieldJob&&!g.fieldJobs.size&&plot.water)
});

test('rain and pre-watered ground skip the can but still allow sowing',()=>{
  for(const rain of [true,false]){
    const g=island(),s=g.own;
    s.minute=rain?610:480;
    assert.equal(World.weather(s).rain>=.1,rain);
    s.plots={'1,1':{x:1,z:1,y:0,plant:null,age:0,water:!rain},
      '-1,1':{x:-1,z:1,y:0,plant:'herb',age:0,water:!rain}};
    s.friends.push({id:1,job:'farm'});wh.seed(s,{seed:1});g.changed(true);
    g.tick(.02,{});
    assert.equal(g.fieldJobs.size,1);assert.equal(g.locals[0].fieldJob.mode,'seed');
    assert(!g.locals[0].fieldJob.water);
    advance(g,1.2);
    assert(!g.locals[0].fieldJob&&!g.fieldJobs.size);
    assert(Object.values(s.plots).every(p=>p.plant&&p.water))
  }
});

test('a single farmer finishes all eight starting plots in order, even after a long queue',()=>{
  const g=island(),s=g.own;
  for(const plot of Object.values(s.plots))Object.assign(plot,{plant:null,age:0,water:false});
  s.friends.push({id:1,job:'farm'});wh.seed(s,{seed:8});g.changed(true);
  const events=[];
  for(let i=0;i<30*30;i++){
    g.tick(1/30,{});
    const a=g.locals[0].fieldJob;
    if(a?.hit&&events.at(-1)!==a.id+a.mode)events.push(a.id+a.mode);
    if(!g.fieldJobs.size)break
  }
  assert.equal(events.length,16);
  for(const id of Object.keys(s.plots)){
    const i=events.indexOf(id+'seed');
    assert(i>=0&&events[i+1]===id+'water')
  }
  assert.equal(wh.count(s,'seed'),0);assert(!g.fieldJobs.size)
});

test('farmers claim separate plots and release invalid jobs',()=>{
  const g=island(),s=g.own;
  s.plots=Object.fromEntries([-1,1].map(x=>[x+',1',{x,z:1,y:0,plant:null,age:0,water:false}]));
  s.friends.push({id:1,job:'farm'},{id:2,job:'farm'});
  wh.seed(s,{seed:2});g.changed(true);g.tick(.02,{});
  const [first,second]=g.locals;
  assert.notEqual(first.fieldJob.id,second.fieldJob.id);
  delete s.plots[first.fieldJob.id];
  g.tick(.02,{});assert(!first.fieldJob&&second.fieldJob);
  assert.equal(wh.count(s,'seed'),0);
  assert(!JSON.stringify(s).includes('"fieldJob"'))
});

test('farmers sow only warehouse seeds, water, harvest and replant all four crop types',()=>{
  const g=island(),s=g.own,pack=structuredClone(g.pack());
  s.friends.push({id:World.herbalist,job:'idle'},{id:s.queue.shift(),job:'idle'});
  const empty=Object.values(s.plots).filter(p=>!p.plant);
  const stock={seed:1,spore:1,wireSeed:1,sulfurSeed:1};
  wh.seed(s,stock);
  g.tick(1,{});
  assert.equal(s.crops,0);assert(empty.every(p=>!p.plant));
  g.action('worker',0,'farm');g.action('worker',1,'farm');
  wh.open(g);
  const rev=g.container.rev;
  g.tick(.1,{});
  assert.deepEqual(empty.map(p=>p.plant),Object.keys(stock).map(k=>World.crops[k]));
  assert(Object.values(s.plots).every(p=>p.water));
  assert.equal(s.crops,2,'two initially ripe turnips, one harvest each');
  assert.equal(g.container.rev,rev+1);
  assert.deepEqual(g.container.goods,{turnip:4});
  assert.deepEqual(g.pack(),pack);
  g.tick(World.cropTime,{});
  assert.deepEqual(g.container.goods,{turnip:10,herb:6,softWire:2,sulfur:2});
  assert.equal(s.crops,10);
  assert(s.blueprints.includes('softWire')&&s.blueprints.includes('sulfur'));
  assert.deepEqual(empty.map(p=>p.plant),['turnip','herb','softWire',null]);
  assert(empty.every(p=>p.age===0&&p.water===!!p.plant));
  assert.deepEqual(g.pack(),pack);
  const restored=Game.create().own;
  assert.deepEqual(restored.plots,s.plots);
  assert.deepEqual(World.materials(restored),g.container.goods);
  g.action('worker',0,'idle');g.action('worker',1,'idle');
  wh.seed(s,{spore:1});
  g.tick(World.cropTime,{});
  assert.equal(wh.count(s,'spore'),1);assert.equal(s.crops,10);
  assert(!empty[3].plant);
});

test('farmers wait for warehouse stock and respect the sulfur planting unlock',()=>{
  const g=island(),s=g.own;
  s.friends.push({id:s.queue.pop(),job:'farm'});
  const plot=s.plots['4,1'];
  g.tick(1,{});
  assert(!plot.plant);assert.equal(s.crops,0);assert.equal(s.drops.length,0);
  wh.seed(s,{sulfurSeed:1});
  g.tick(1,{});
  assert(!plot.plant);assert.equal(wh.count(s,'sulfurSeed'),1);
  assert.equal(wh.count(s,'turnip'),4);
  s.friends.push({id:World.herbalist,job:'idle'});
  g.tick(1,{});
  assert.equal(plot.plant,'sulfur');assert(plot.water);
  assert.equal(wh.count(s,'sulfurSeed'),0);
});

test('a harvest already started by the player cannot be collected by a farmer too',()=>{
  const g=island(),s=g.own;
  s.friends.push({id:s.queue.shift(),job:'farm'});
  wh.seed(s,{spore:1});
  const plot=s.plots['2,1'],seeds=s.bag.seed;
  g.select('hoe');g.beginWork(plot);
  assert.equal(g.task.mode,'harvest');
  advance(g,.7);
  assert.equal(s.bag.turnip,2);assert.equal(s.bag.seed,seeds+1);
  assert.equal(wh.count(s,'turnip'),2);assert.equal(s.crops,2);
  assert.equal(plot.plant,'herb');assert(plot.water);
});

test('a farmer leaves a ripe crop intact until the entire yield fits across warehouses',()=>{
  const g=island(),s=g.own,pack=structuredClone(g.pack());
  s.friends.push({id:s.queue.shift(),job:'farm'});
  const plot=s.plots['2,1'];s.plots={'2,1':plot};
  const a=wh.seed(s,{core:119,turnip:7});
  const b={...a,x:-5,grid:Inventory.insert(Inventory.storeGrid(),{core:119}).pack};
  s.objects.push(b);
  const before=structuredClone([a.grid,b.grid]);
  g.tick(1,{});g.tick(1,{});
  assert.deepEqual([a.grid,b.grid],before,'produce fits but its returned seed does not');
  assert.equal(s.crops,0);assert.equal(plot.age,World.cropTime);
  assert.equal(s.drops.length,0);assert.deepEqual(g.pack(),pack);
  assert(Inventory.take(b.grid,'core'));
  g.tick(1,{});
  assert.equal(Inventory.totals(a.grid).turnip,8);
  assert.equal(Inventory.totals(b.grid).turnip,1);
  assert.equal(s.crops,1);assert.equal(World.stored(s,'seed'),0);
  assert.equal(plot.plant,'turnip');assert(plot.water&&plot.age===0);
  assert.deepEqual(g.pack(),pack);assert(!s.drops.length);
});

test('sleep reaches the next morning without advancing crop growth',()=>{
  const g=island(),s=g.s;
  const age=s.plots['3,1'].age;
  for(const minute of [480,481,1439,0,479]) {
    s.day=4;s.minute=minute;
    g.p.hp=1;g.p.energy=0;
    g.action('sleep');
    assert.equal(s.day,minute>=480 ? 5 : 4,'starting minute '+minute);
    assert.equal(s.minute,480);
    assert.equal(s.plots['3,1'].age,age);
    assert.equal(g.p.hp,g.p.maxHp);
    assert.equal(g.p.energy,100);
  }
});

test('home projects combine carried and stored ingredients without withdrawing them first',()=>{
  const g=island(),s=g.own;
  assert(wh.unload(g));
  assert.equal(s.bag.block,0);
  g.select('block');g.beginWork({x:1,z:2,y:0});
  advance(g,.6);
  assert.equal(g.w.floor(1,2),1);assert.equal(wh.count(s,'block'),11);
  work(g,'hoe',1,3);work(g,'seed',1,3);
  assert.equal(s.plots['1,3'].plant,'turnip');assert.equal(wh.count(s,'seed'),5);
  assert(wh.move(g,{k:'wood',one:true}));
  assert.equal(World.available(s,'wood'),14);
  s.objects.push({kind:'enchant',x:4,z:4,y:0});
  wh.seed(s,{herb:1});
  s.learned.push('book');
  g.action('craft','book');
  assert.equal(s.bag.book,1);assert.equal(wh.count(s,'herb'),0);
  assert.equal(s.bag.wood,0);assert.equal(wh.count(s,'wood'),12);assert.equal(wh.count(s,'iron'),3);
  s.learned.push('gym');wh.seed(s,{wood:10,stone:6,iron:2});
  assert.equal(World.buildError(s,g.w,g.p,'gym',-2,1),'');
  build(g,'gym',-2,1);
  assert(g.has('gym'));assert.equal(wh.count(s,'wood'),7);
  assert.equal(wh.count(s,'stone'),7);assert.equal(wh.count(s,'iron'),2);
  wh.seed(s,{turnip:1});s.coins=20;
  g.action('learn','vitality');assert(s.learned.includes('vitality'));
  assert.equal(wh.count(s,'turnip'),0);assert.equal(wh.count(s,'stone'),5);
  expand(g);
  assert.equal(s.level,1);assert.equal(wh.count(s,'wood'),1);assert.equal(wh.count(s,'stone'),1);
  assert.deepEqual(wh.building(Game.create().own).grid,wh.building(s).grid);
  assert(Inventory.valid(s.pack,s.bag))
});

test('failed crafting and an invalid placement spend neither stored nor carried ingredients',()=>{
  const g=island(),s=g.own;
  assert(g.bagOp({action:'change',type:'none'}));
  g.useNearby();
  assert(g.takeLoot({key:g.container.key,rev:g.container.rev,k:'iron',n:1,quick:true}));
  g.container=null;
  s.objects.push({kind:'smithy',x:-2,z:1,y:0});
  s.learned.push('stoneArrow','crossbow');
  const before=structuredClone(s);
  g.action('craft','crossbow');
  g.action('craft','pass');
  work(g,'block',0,1);
  assert.deepEqual(s,before);
  assert.equal(Inventory.totals(s.drops[0].grid).med,2);
  assert(wh.move(g,s.pack.items.find(i=>i.k==='med')));
  g.start({...snow,enemies:[]});g.p.hp=10;g.heal();
  assert.equal(g.p.hp,10);assert.equal(wh.count(s,'med'),1);
  g.action('craft','stoneArrow');assert.equal(wh.count(s,'stone'),wh.count(before,'stone'))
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
  buildKnown(g,'smithy',-2,1);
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

test('an offline expansion stays pending until its owner confirms at the cabin',t=>{
  t.mock.timers.enable({apis:['Date'],now:1800000000000});
  const g=island(),initial=g.own.bag.wood;
  g.action('confirmExpand',1);
  assert.equal(g.own.level,0);
  g.action('expand',1);
  const end=Date.now()+5000;
  assert.equal(g.own.expansionEnd,end);
  t.mock.timers.tick(2000);
  const during=Game.create();
  assert.equal(during.own.expansionEnd,end);
  during.action('sleep');
  during.action('confirmExpand',1);
  assert.equal(during.own.level,0);
  t.mock.timers.tick(9000);
  const ready=Game.create(),s=ready.own;
  assert.equal(s.level,0);
  assert.equal(s.expansionEnd,end);
  assert.equal(ready.w.tiles.length,World.landArea(0));
  assert(World.buildLock(s,'factory'));
  ready.guest=true;ready.action('confirmExpand',1);ready.guest=false;
  assert.equal(s.level,0);
  const cabin=s.objects.find(o=>o.kind==='cabin');
  s.objects.splice(s.objects.indexOf(cabin),1);
  ready.action('confirmExpand',1);
  assert.equal(s.expansionEnd,end);
  s.objects.push(cabin);
  ready.action('confirmExpand',1);
  const saved=Game.create().own;
  assert.equal(saved.level,1);
  assert.equal(saved.expansionEnd,undefined);
  assert.equal(saved.bag.wood,initial-6);
  for(const expansionEnd of [0,-1,1.5,'1',null])assert.throws(()=>Game.decode({...saved,expansionEnd}));
  assert.throws(()=>Game.decode({...saved,level:12,expansionEnd:end}))
});

test('twelve timed expansions preserve the shore, edits and pier and charge exactly once',t=>{
  t.mock.timers.enable({apis:['Date'],now:1800000000000});
  const seconds=[5,180,1200,3600,7200,10800,14400,18000,21600,25200,28800,32400];
  const g=island(),s=g.s;
  const boat=s.objects.find(o=>o.kind==='boat');
  work(g,'block',1,2);
  assert.equal(World.islandLevels.length,13);
  for(let i=0;i<12;i++) {
    const previous=g.w.tiles, cost=g.expandCost();
    assert.deepEqual(cost,{wood:3*(i+2),stone:2*(i+2),...(i?{core:i}:{})});
    wh.seed(s,cost);
    const stock=k=>World.available(s,k);
    const before=Object.fromEntries(Object.keys(cost).map(k=>[k,stock(k)]));
    g.action('expand');
    const end=Date.now()+seconds[i]*1000;
    assert.equal(s.expansionEnd,end);
    for(const [k,v] of Object.entries(cost))assert.equal(stock(k),before[k]-v);
    t.mock.timers.tick(seconds[i]*1000-1);
    g.action('expand',i+1);g.action('confirmExpand',i+1);
    assert.equal(s.expansionEnd,end);
    assert.equal(s.level,i);assert.equal(g.w.tiles,previous);
    t.mock.timers.tick(1);
    g.action('confirmExpand',i+2);g.action('expand',i+1);
    assert.equal(s.level,i);assert.equal(g.w.tiles,previous);
    g.action('confirmExpand',i+1);g.action('confirmExpand',i+1);
    assert.equal(s.expansionEnd,undefined);
    assert.equal(s.level,i+1);
    assert(g.w.tiles.length>previous.length);
    assert.equal(g.w.tiles.length,World.landArea(i+1));
    for(const {x,z,y} of previous)assert.equal(g.w.get(x,z).at(-1),y);
    for(const [k,v] of Object.entries(cost)) assert.equal(stock(k),before[k]-v);
    assert.equal(g.w.floor(1,2),1);
    assert.equal(g.w.floor(boat.x,boat.z),null,'boat stranded by expansion');
    assert.equal(Game.create().s.level,i+1)
  }
  assert.equal(g.expandCost(),undefined);
  const before=structuredClone(s);
  g.action('expand');
  assert.deepEqual(s,before);
  assert.throws(()=>Game.decode({...before,level:13}))
});

test('new island edges support construction, farming, digging, fill and save reload',()=>{
  const g=island(),s=g.s;
  s.level=12;g.changed(true);
  place(g,24,0);
  assert(!World.outside(25,0,s.level)&&World.outside(25,0,3));
  buildKnown(g,'fence',26,0);
  assert.equal(g.w.obstacle(26,0)?.kind,'fence');
  work(g,'hoe',24,1);
  assert(s.plots['24,1']);
  work(g,'pick',23,0);
  assert.equal(g.w.floor(23,0),-1);
  const edge=Math.max(...g.w.tiles.filter(t=>t.z===0).map(t=>t.x));
  place(g,edge,0);
  work(g,'block',edge+1,0);
  assert.equal(g.w.floor(edge+1,0),0);
  const restored=Game.create();
  assert.equal(restored.w.obstacle(26,0)?.kind,'fence');
  assert(restored.s.plots['24,1']);
  assert.equal(restored.w.floor(23,0),-1);
  assert.equal(restored.w.floor(edge+1,0),0);
  assert.throws(()=>Game.decode({...structuredClone(s),level:3}))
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

test('key rescue stays independently of the queue, retries until home, and stops after reload',()=>{
  const g=island(),id=World.herbalist;
  assert.throws(()=>Game.decode({...g.own,queue:[3,id,2]}));
  g.own.queue=[3,2];assert(g.renameResident(id,'青芽'));
  const h=Game.create(undefined,{rescueRandom:()=>.99});
  assert.deepEqual(h.own.queue,[3,2]);
  h.action('candidate',id);assert.deepEqual(h.own.queue,[3,2]);
  h.start(port);assert(!h.w.objects.some(o=>o.keyNpc));h.finish(true);
  h.start(snow);use(h,'friend');h.finish(false);
  const retry=Game.create(undefined,{rescueRandom:()=>.99});
  retry.start({...snow,enemies:[]});
  assert.equal(use(retry,'friend').characterId,id);extract(retry);
  assert.equal(retry.own.log[0].friend,'青芽');assert(retry.own.log[0].herbalist);
  const home=Game.create(undefined,{rescueRandom:()=>.99});
  assert.deepEqual(home.own.queue,[3,2]);
  home.start(snow);assert(!home.w.objects.some(o=>o.kind==='friend'))
});

test('two rescues travel together, block early extraction and settle only living escorts',()=>{
  for(const lost of [null,World.herbalist,2]){
    const g=island({rescueRandom:()=>0});
    g.start({...snow,enemies:[]});
    use(g,'friend',o=>!o.keyNpc);use(g,'friend',o=>o.keyNpc);
    assert.deepEqual(g.run.allies.map(a=>a.characterId),[2,World.herbalist]);
    use(g,'hatch');assert(!g.run.below);
    for(const a of g.run.allies)Object.assign(a,{x:g.w.hatch.x,z:g.w.hatch.z});
    use(g,'hatch');assert(g.run.below);
    assert(!g.w.objects.some(o=>o.kind==='friend'));
    for(const a of g.run.allies){
      assert(!g.w.solid(a.x,a.z));
      Object.assign(a,{x:g.w.exit.x,z:g.w.exit.z})
    }
    use(g,'lift');assert(!g.run.below);
    assert(g.w.objects.filter(o=>o.kind==='friend').every(o=>o.taken));
    Object.assign(g.run.allies[0],{x:g.w.exit.x,z:g.w.exit.z});
    use(g,'exit');assert(!g.run.exiting);
    if(lost)g.run.allies.find(a=>a.characterId===lost).hp=0;
    g.tick(.01,{});extract(g);
    assert.deepEqual(g.own.friends.map(f=>f.id),[1,2].filter(i=>i!==lost));
    assert.equal(g.own.log[0].herbalist,lost!==World.herbalist);
    if(!lost)assert.equal(g.own.log[0].friend,'芽芽、星铃');
    g.start(snow);assert.equal(g.w.objects.some(o=>o.keyNpc),lost===World.herbalist);
    assert.equal(g.w.objects.find(o=>o.restraint).characterId,lost===2?2:3)
  }
});

test('random rescue can be absent, move across the map and keep the queued name through extraction',()=>{
  for(const map of [snow,port]){
    let rolls=[World.rescueChance],position=0;
    const g=island({rescueRandom:()=>rolls.shift()??position});
    const regular=o=>o.kind==='friend'&&!o.keyNpc;
    const template=structuredClone(map.objects.find(o=>o.kind==='friend'));
    const resident=g.own.queue[0],original=g.skin(resident).name;
    assert(g.renameResident(resident,'  岛风  '));assert.equal(g.residentName(resident),'岛风');
    assert(!g.renameResident(resident,' '));assert(!g.renameResident(resident,'<tag>'));
    assert.equal(g.skin(resident).name,original);
    g.start(map);assert(!g.w.objects.some(regular));
    g.finish(true);assert.equal(g.own.queue[0],resident);
    const locations=new Set(),distances=[];
    for(const [i,pose] of ['suspended','caged','seated'].entries()){
      const success=i===2;
      rolls=[World.rescueChance-.001,(i+.5)/3];position=i/3;
      g.start(map);
      const o=g.w.objects.find(regular);
      assert.equal(o.restraint,pose);assert.equal(o.characterId,resident);
      assert.equal(g.interaction(o).text,World.restraints[pose]+' · 岛风');
      distances.push(World.dist(o,g.w.exit));
      assert(!o.taken&&!g.w.solid(o.x,o.z)&&!g.w.roomAt(o.x,o.z));
      assert(g.w.near(o.x,o.z,1).includes(o));
      assert(map.enemies.every(e=>World.dist(o,e)>=6));
      locations.add(o.x+','+o.z);
      use(g,'friend',regular);assert.equal(g.run.allies[0].characterId,resident);
      assert(o.taken&&!g.run.allies[0].restraint&&g.find()!==o);
      g.finish(success);
    }
    assert.equal(locations.size,3);assert(Math.max(...distances)>55);
    assert.deepEqual(map.objects.find(o=>o.kind==='friend'),template);
    const h=Game.create();assert.equal(h.own.log[0].friend,'岛风');
    assert.equal(h.residentName(h.own.friends[0].id),'岛风');
    assert(h.renameResident(resident,'云朵'));assert.equal(Game.create().residentName(resident),'云朵')
  }
});

test('character ID zero is a valid candidate and leaving the extraction circle cancels boarding',()=>{
  const g=island({rescueRandom:()=>0});
  g.action('candidate',0);
  g.start({...snow,enemies:[]});
  use(g,'friend',o=>!o.keyNpc);
  assert.equal(g.run.allies[0].characterId,0);
  const [x,z]=snow.exit;
  Object.assign(g.run.allies[0],{x,z});
  use(g,'exit');
  assert(g.run.exiting);
  place(g,...snow.spawn);
  g.tick(1/30,{});
  assert(!g.run.exiting);
  extract(g);
  assert.equal(g.s.friends[0].id,0);
});

test('custom friend must survive extraction, then waters crops without producing seeds',()=>{
  const g=island({rescueRandom:()=>0}),s=g.s;
  const custom=structuredClone(Skins.builtins[0]);
  custom.name='小潮';custom.palette.G='#345678';
  const {id}=Characters.importLook(g,custom,true,custom.name);
  assert.equal(s.queue[0],id);
  for(const alive of [false,true]) {
    g.start({...snow,enemies:[]});
    use(g,'friend',o=>!o.keyNpc);
    assert.equal(g.run.allies[0].characterId,id);
    if(!alive) {
      g.run.allies[0].hp=0;
      g.tick(1/30,{});
      assert(!g.run.allies.length);
    }
    extract(g);
    assert.equal(s.friends.length,alive?1:0);
    assert.equal(s.queue.includes(id),!alive);
  }
  const wood=s.bag.wood,stone=s.bag.stone;
  assert.equal(s.friends[0].job,'idle');
  advance(g,41);
  assert.equal(s.bag.wood,wood);
  g.action('worker',0,'craft');
  advance(g,41);
  assert.equal(s.bag.stone,stone);assert(!s.bag.craft);
  g.action('worker',0,'farm');
  work(g,'hoe',1,2);
  work(g,'seed',1,2);
  const seeds=s.bag.seed;
  s.minute=384;
  advance(g,1);
  assert(s.plots['1,2'].water);
  advance(g,81);
  assert.equal(s.bag.seed,seeds);
  g.save();
  const restored=Game.create();
  assert.notEqual(restored.mySkin.name,custom.name);
  assert.equal(restored.skin(restored.s.friends[0].id).name,custom.name);
  assert.equal(restored.s.friends[0].job,'farm');
  assert.deepEqual(restored.s.plots,s.plots);
});

test('removing a candidate keeps the outfit and permits an empty rescue list',()=>{
  const g=island(),s=g.own;
  const {id}=Characters.importLook(g,Skins.alternates.peach,true,'海盐');
  g.action('removeCandidate',id);
  assert.deepEqual(s.queue,[2,3]);
  assert.equal(g.residentName(id),'海盐');
  g.action('candidate',id);
  assert.equal(s.queue[0],id);
  for(const i of [...s.queue])g.action('removeCandidate',i);
  const restored=Game.create();
  assert.equal(restored.residentName(id),'海盐');
  restored.start(snow);
  assert.deepEqual(restored.w.objects.filter(o=>o.kind==='friend').map(o=>o.characterId),[World.herbalist]);
  restored.finish(false);restored.start(port);
  assert(!restored.w.objects.some(o=>o.kind==='friend'));
});

test('freeing outfits or removing an unused person never renumbers another character',()=>{
  const g=island(),s=g.own;
  const add=(name,color)=>{
    const m=structuredClone(Skins.builtins[1]);m.palette.G=color;
    return Characters.importLook(g,m,true,name)
  };
  const first=add('小潮','#345678'),second=add('小岛','#123456');
  s.friends.push({id:s.queue.shift(),job:'farm'});
  assert.throws(()=>Characters.removePerson(g,first.id));
  g.action('removeCandidate',first.id);
  assert.throws(()=>Characters.removeLook(g,first.look));
  Characters.removePerson(g,first.id);
  Characters.removeLook(g,first.look);
  assert.throws(()=>Characters.removePerson(g,second.id));
  assert.throws(()=>Characters.removeLook(g,second.look));
  const h=Game.create();
  assert.equal(h.own.friends[0].id,second.id);
  assert.equal(h.own.friends[0].job,'farm');
  assert.equal(h.residentName(second.id),'小岛');
  assert.equal(h.skin(second.id).palette.G,'#123456');
  assert(!h.own.appearances[first.look]);
  assert.deepEqual(h.own.queue,[2,3]);
  const next=add('海星','#987654');
  assert(next.id>second.id);
  g.start(snow);
  assert.throws(()=>Characters.dress(g,second.id,'peach'));
  assert.throws(()=>Characters.removeLook(g,next.look));
  g.action('removeCandidate',next.id);
  assert.equal(s.queue[0],next.id)
});

test('guest actions leave the island unchanged and malformed saves fall back to a fresh island',t=>{
  // Compare two fresh islands at the same real-world crop timestamp.
  t.mock.timers.enable({apis:['Date'],now:1800000000000});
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

test('researching a weapon shop requires general trade research, not a built shop',()=>{
  const g=island(),s=g.own;s.level=3;
  const cost=World.skills.armsMarket.cost;
  const before=structuredClone(s.bag);
  g.action('learn','armsMarket');assert(!World.knows(s,'armsMarket'));
  assert.deepEqual(s.bag,before);assert.match(World.missingSkill(s,'armsMarket'),/贸易站/);
  assert(!World.validSkills(['armsMarket']));
  g.action('learn','market');g.action('learn','armsMarket');
  assert(World.knows(s,'armsMarket'));assert(!g.has('market'));
  assert.equal(s.bag.iron,before.iron-cost.iron);
  assert(World.knows(Game.create().own,'armsMarket'))
});
test('staff and daily equipment purchases belong to individual stalls through saving, moving and demolition',()=>{
  const g=island(),s=g.own;s.marketSeed=532;s.coins=1000;
  s.pack.type='survey';
  const shops=[-2,3].map(x=>({kind:'armsMarket',built:true,x,z:1,y:0}));
  s.objects.push(...shops);s.friends.push({id:s.queue.shift(),job:'trade'},{id:s.queue.shift(),job:'idle'});
  World.markets(s);
  const [a,b]=shops;
  assert(World.hasTrader(s,a));assert(!World.hasTrader(s,b));
  const shelf=World.armsShelf(s,a),lot=shelf[0];
  assert.equal(new Set(shelf.map(i=>i.k)).size,6);
  assert.equal(shelf.filter(i=>World.weapons.includes(i.k)).length,4);
  assert(shelf.every(i=>Inventory.spec[i.k].stage===World.marketStage(s)));
  assert(shelf.some(i=>Inventory.spec[i.k].packType));
  assert.equal(shelf.filter(i=>Inventory.gearSlot(i.k)).length,1);
  assert(!World.armsShelf(s,b).every((i,j)=>i.k===shelf[j].k));
  g.action('buy',World.armsShelf(s,b)[0].k,null,b);assert.equal(s.coins,1000);
  g.action('worker',1,'trade',a.stall);assert.equal(s.friends[1].job,'idle');
  g.action('worker',1,'trade',b.stall);
  const initial=s.bag[lot.k]||0;
  for(let n=1;n<=lot.limit;n++){
    g.action('buy',lot.k,null,a);
    assert.equal(World.armsShelf(s,a)[0].left,lot.limit-n)
  }
  g.action('buy',lot.k,null,a);
  assert.equal(s.coins,World.cents(1000-lot.price*lot.limit)/100);
  assert.equal(s.bag[lot.k],initial+lot.limit*lot.n);
  assert.equal(World.armsShelf(s,a)[0].left,0);
  assert(World.armsShelf(s,b).every(i=>i.left===i.limit));
  a.z=2;g.changed(true);g.tick(.02,{});
  assert.equal(g.locals[0].x,a.x);assert.equal(g.locals[0].z,a.z-.24);
  const h=Game.create(),o=World.markets(h.own)[0];
  assert.deepEqual(World.armsShelf(h.own,o),World.armsShelf(s,a));
  assert.equal(World.trader(h.own,o).id,s.friends[0].id);
  h.own.day++;assert(World.armsShelf(h.own,o).every(i=>i.left===i.limit));
  assert(!h.own.trade.armSales);
  h.tool='pick';h.work({o,x:o.x,z:o.z,y:o.y},false,true);
  assert(!h.own.objects.includes(o));assert.equal(h.own.friends[0].job,'idle');
  assert.equal(h.own.friends[1].stall,b.stall)
});
test('legacy equipment purchases above the new daily limit remain sold out until tomorrow',()=>{
  const g=island(),s=g.own,o={kind:'armsMarket',built:true,x:-2,z:1,y:0};
  s.objects.push(o);s.marketSeed=532;s.coins=1000;
  s.friends.push({id:s.queue.shift(),job:'trade'});
  const {k}=World.armsShelf(s,o)[0];
  s.trade.armSales={[o.stall]:{[k]:10}};
  g.changed(true);
  const restored=Game.create(),shop=World.markets(restored.own)[0];
  assert.equal(World.armsShelf(restored.own,shop).find(i=>i.k===k).left,0);
  restored.action('buy',k,null,shop);
  assert.equal(restored.own.coins,1000);
  restored.own.day++;
  assert(World.armsShelf(restored.own,shop).every(i=>i.left===i.limit))
});
test('a failed weapon purchase preserves money, stock and quality, then the same offer fits after re-equipping',()=>{
  const g=island(),s=g.own;s.marketSeed=532;
  const shop={kind:'armsMarket',x:-2,z:1,y:0};
  s.objects.push(shop);s.friends.push({id:s.queue.shift(),job:'trade'});
  s.coins=1000;
  const lots=World.armsShelf(s,shop),lot=lots[0];
  s.pack=Inventory.insert(Inventory.empty('none'),{sword:2}).pack;s.bag=Inventory.totals(s.pack);
  g.action('buy',lot.k,null,shop);
  assert.equal(s.coins,1000);assert.deepEqual(World.armsShelf(s,shop),lots);
  const bag=lots.find(i=>Inventory.spec[i.k].packType);
  g.action('buy',bag.k,null,shop);
  assert.equal(s.pack.type,Inventory.spec[bag.k].packType);
  g.action('buy',lot.k,null,shop);
  assert.equal(World.cents(s.coins),100000-World.cents(bag.price)-World.cents(lot.price));
  assert(s.pack.items.some(i=>i.k===lot.k&&i.quality===lot.quality))
});

test('daily weapon offers cover the current pool with valid prices, grades and knife batches',()=>{
  const g=island(),s=g.s,o={kind:'armsMarket',x:-2,z:1,y:0};
  s.objects.push(o);s.marketSeed=734;
  const seen=new Set(),qualities=new Set(),limits={weapon:new Set(),gear:new Set(),bag:new Set()};
  for(s.day=1;s.day<=150;s.day++){
    const offers=World.armsShelf(s,o);
    assert.deepEqual(World.armsShelf(s,o),offers);
    for(const item of offers){
      const {k,n,quality,price,limit,left}=item;
      assert.equal(left,limit);
      limits[Inventory.spec[k].packType?'bag':Inventory.gearSlot(k)?'gear':'weapon'].add(limit);
      assert(price>0&&Number.isFinite(price));
      assert.equal(n,World.isKnife(k)?World.count[k]:1);
      if(!World.weapons.includes(k))continue;
      assert.equal(Inventory.spec[k].stage,World.marketStage(s));
      assert(Inventory.validQuality(k,quality));seen.add(k);qualities.add(quality)
    }
  }
  assert.deepEqual(seen,new Set(World.weaponDesigns.filter(k=>k!=='poisonKnife'&&Inventory.spec[k].stage===World.marketStage(s))));
  for(const values of Object.values(limits))assert.deepEqual(values,new Set([2,3]));
  assert.deepEqual([...qualities].sort(),[0,1,2,3,4])
});
