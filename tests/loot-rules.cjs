'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {island}=require('./game-fixture.cjs').install({persist:true});
const maps=global.Maps=require('./routes-fixture.cjs');
const I=Inventory,W=World;
const tags=k=>I.spec[k].tags;
const sample=(n,draw)=>{
  const counts={};
  for(let i=0;i<n;i++){
    const result=draw(()=>(i+.5)/n);
    counts[result]=(counts[result]||0)+1
  }
  return counts
};
const fixed=()=>assert.fail('an empty pool or fixed grade must not consume randomness');

test('rules combine unordered tags, filter sources and deduplicate IDs before weighting',()=>{
  const rules=[
    {weight:1000,any:['任务物品','武器图纸']},
    {weight:1,any:['武器','远程'],all:['战斗用品','双手'],exclude:['法器','热兵器']},
    {weight:3,all:['材料','医疗材料']}
  ];
  const ids=['goldChart','riflePlan','staff','sword','bow','bow','herb','iron','carbine'];
  assert.deepEqual(sample(100,random=>W.rollLootItem(rules,{ids,stage:2,random})),{bow:25,herb:75});
  assert.deepEqual(sample(100,random=>W.rollLootItem([rules[1]],{ids:[...ids,'crossbow'],random})),{bow:50,crossbow:50});
  const only=['goldChart','riflePlan','goldElixirPlan','goldElixir','goldIngot','cursedGold','barometer'];
  const plans=[{weight:1,any:['图纸','饰品','任务物品','材料','工艺品']}];
  const from=(kind,stage)=>W.rollLootItem(plans,{ids:only,stage,source:{kind},random:fixed});
  assert.equal(from('container',3),undefined);
  assert.equal(from('frostEye',1),'riflePlan');
  assert.equal(from('goldLord',1),undefined);
  assert.equal(from('goldLord',2),'goldElixirPlan');
  assert.equal(W.rollLootItem([],{random:fixed}),undefined);
  assert.equal(W.rollLootItem([{weight:1,any:['渔获'],exclude:['食材']}],{random:fixed}),undefined);
  assert.deepEqual(W.containerLoot({kind:'container',model:'unknown',loot:{ammo:4}},1,fixed),{})
});

test('stage tickets are independent of item counts, ignore future gear and redistribute empty tiers',()=>{
  const ids=['gun','sword','bow','staff'],rules=[{weight:1,any:['武器']}];
  const draw=(stage,list=ids)=>random=>I.spec[W.rollLootItem(rules,{ids:list,stage,random})].stage;
  try{
    I.spec.bow.stage=2;I.spec.staff.stage=3;
    assert.deepEqual(sample(100,draw(1)),{1:100});
    assert.deepEqual(sample(100,draw(2)),{1:35,2:65});
    assert.deepEqual(sample(100,draw(3)),{1:10,2:30,3:60});
    assert.deepEqual(sample(70,draw(3,['staff','gun','sword'])),{1:10,3:60});
    assert.deepEqual(sample(100,random=>{
      const rolls=[0,random(),0,.99];
      const result=W.monsterDrop('crawler',()=>rolls.shift(),2);
      return I.spec[Object.keys(result)[0]].stage
    }),{1:35,2:65})
  }finally{I.spec.bow.stage=I.spec.staff.stage=1}
});

test('expedition quality uses the exact stage gap distribution without changing fixed grades or forge odds',()=>{
  const odds=[[55,27,12,5,1],[35,30,22,10,3],[18,27,30,19,6],[8,20,35,27,10]];
  for(const gap of [0,1,2,3,4]){
    for(const k of ['helmet','knife','gun','goldElixir']){
      const counts=sample(100,random=>I.lootQuality(k,I.spec[k].stage+gap,random));
      assert.deepEqual(Object.values(counts),odds[Math.min(gap,3)],k)
    }
    for(const k of ['watch','scrap','goldChart','silverSprat','prawn','canvasPack'])
      assert.equal(I.lootQuality(k,1+gap,fixed),I.rank(k))
  }
  assert.deepEqual(I.qualityChances(0),[56,27,12,5,0]);
  assert.deepEqual(I.qualityChances(),odds[0])
});

test('each model uses only its weighted rules for random rolls, misplaced presets and event supplies',()=>{
  for(const [model,weights] of Object.entries({
    meds:{药品:80,医疗材料:20},gear:{武器:60,弹药:35,维修:5},
    safe:{工艺品:60,图纸:25,饰品:15},creel:{渔获:100}
  })){
    const counts=sample(100,random=>{
      const item=W.rollLootItem(W.lootRules[model],{random});
      return Object.keys(weights).find(tag=>tags(item).includes(tag))
    });
    assert.deepEqual(counts,weights)
  }
  for(const model of ['meds','aid','ambulance','trolley','creel']){
    const o={model,kind:model==='ambulance'?'vehicle':'container',loot:{ammo:12,med:5},eventLoot:{shell:6,vigor:2}};
    for(const r of [0,.35,.75,.999]){
      const loot=W.containerLoot(o,1,()=>r);
      assert(Object.keys(loot).length);
      if(model!=='creel')assert.equal(loot.med,1);
      for(const k in loot)assert(tags(k).some(t=>model==='creel'?t==='渔获':['药品','医疗材料'].includes(t)),k);
      assert(Object.keys(loot).reduce((sum,k)=>sum+(tags(k).includes('药品')?loot[k]:0),0)<=1)
    }
  }
  const fish=I.insert(I.empty('box'),{cod:2},k=>I.lootQuality(k,1));
  assert.equal(fish.pack.items.length,2);
  for(const item of fish.pack.items)assert(Fish.valid('cod',item));
  assert.equal(W.lootProfile({model:'trolley',name:'退役工具车'}),'work');
  assert.equal(W.lootProfile({model:'trolley',name:'轻便播种车'}),'seeds');
  assert.deepEqual(W.containerLoot({kind:'vehicle',model:'sedan',lootProfile:'creel',loot:{ammo:18}},1,()=>0),{silverSprat:1});
  assert.equal(W.containerLoot({kind:'container',model:'meds',sourceName:'低温药柜',name:'增援物资 · 低温药柜',loot:{med:1}},1,()=>0).pocketHeaterPlan,1)
});

test('all authored storage models and every event have a pool, and protected caches retain their rewards',()=>{
  const vaults=new Set(['哨长的保险柜','灯塔维修台','巡山队封条箱','封蜡种箱','白鸥号救生柜','尘封的授勋匣','风暴档案柜','航线图档案柜 · 封存航线图']);
  for(const map of maps.flatMap(m=>[m,m.basement].filter(Boolean))){
    const templates=map.objects.filter(o=>o.loot&&o.kind!=='npc'&&o.kind!=='recorder');
    for(const v of map.vehicles||[])templates.push({...v,kind:'vehicle'});
    for(const o of templates){
      const rules=W.lootRules[W.lootProfile(o)];
      assert(rules?.length,o.name||o.model);
      const event=map.events?.find(e=>e.x===o.x&&e.z===o.z);
      const loot=W.containerLoot({...o,eventLoot:event?.loot},map.stage,()=>.99);
      const vault=vaults.delete(o.name);
      for(const [k,n] of Object.entries(o.loot)){
        if(vault||!I.spec[k].randomDrop)assert(loot[k]>=n,o.name+' '+k)
      }
      for(const k of Object.keys(loot)){
        assert(I.spec[k].stage<=(map.stage??1),k);
        if(!vault&&!o.loot[k])assert(rules.some(rule=>W.matchesLoot(k,rule)),o.name+' '+k)
      }
    }
  }
  assert.equal(vaults.size,0);
  const box=maps[2].objects.find(o=>o.loot?.goldChart);
  assert(!W.containerLoot(box,1).goldChart);
  assert(!W.monsterDrop('goldLord',()=>0,1).goldElixirPlan);
  assert.equal(W.monsterDrop('goldLord',()=>0,2).goldElixirPlan,1)
});

test('every second-stage island supplies the new gear and materials through its own containers',()=>{
  const equipment=['timberAxe','windBow','reefSpear','giltSaber','reefHelmet','reefArmor','giltHelmet','giltArmor',
    'patrolRifle','reefShotgun','giltPistol'];
  const supplies=['goldOre','auricSteel','heartwood','flaxCord','reefPearl','giltRound','giltShell','gustScroll','refreshScroll'];
  const progress={blueprints:['weatherLog','portLog'],cleared:['whitebay']};
  const accessories=Object.keys(W.accessories).filter(k=>I.spec[k].stage===2&&!W.accessories[k].exclusive);
  assert.equal(accessories.length,13);
  const expected=new Set([...equipment,...supplies,...accessories,...accessories.map(k=>k+'Plan')]);
  for(const k of expected){
    assert(I.spec[k].randomDrop&&W.expeditionLoot.has(k)&&I.spec[k].stage===2,k);
    assert.equal(I.graded(k),equipment.includes(k)||W.isAccessory(k),k)
  }
  for(const map of maps.filter(m=>m.stage===2)){
    const found=new Set();
    for(const profile of ['gear','closet','work','pack','files','safe']){
      const o=map.objects.find(o=>o.kind==='container'&&W.lootProfile(o)===profile&&!o.loot?.goldChart);
      assert(o,map.id+' '+profile);
      let ticket=0;
      for(let n=0;n<(profile==='safe'?1400:350);n++){
        const loot=W.containerLoot(o,map.stage,()=>Iso.hash(n,++ticket,134),progress);
        for(const k of Object.keys(loot))if(I.spec[k].stage===2)found.add(k)
      }
      assert(!W.rollLootItem(W.lootRules[profile],{stage:1,source:o,ids:expected,random:fixed}))
    }
    assert.deepEqual(found,expected,map.id)
  }
  const pool=W.stageGear.filter(k=>I.spec[k].stage===2);
  assert.deepEqual(new Set(pool),new Set([...equipment,...accessories]));
  const weight=k=>W.isAccessory(k)&&Object.keys(W.plans[k]).some(W.isAccessory)?1:4;
  const total=pool.reduce((n,k)=>n+weight(k),0);
  let i=0;
  for(const k of pool)for(let n=0;n<weight(k);n++){
    const rolls=[.001,.99,(i+.5)/total,.99];
    i++;
    assert.deepEqual(W.monsterDrop('crawler',()=>rolls.shift(),2,progress),{[k]:1})
  }
});

test('every second-stage accessory plan has a main island source and three have optional gold sources',()=>{
  const progress={blueprints:['weatherLog','portLog'],cleared:['windfarm']};
  const primary=new Set(),bonus=new Set();
  for(const [k,a] of Object.entries(W.accessories)){
    if(a.stage!==2||a.boss)continue;
    for(const name of [a.source,a.extraSource].filter(Boolean)){
      const sources=maps.flatMap(map=>map.objects.filter(o=>o.name===name&&o.loot).map(o=>({map,o})));
      assert.equal(sources.length,1,name);
      const [{map,o}]=sources;
      assert.equal(o.kind,'container');
      assert.equal(map.stage,2);
      if(name===a.source){
        assert(W.storyRoutes.includes(map.id));primary.add(k)
      }else{
        assert.equal(map.id,'goldrealm');bonus.add(k)
      }
      const plan=k+'Plan';
      assert.equal(I.rank(plan),3);
      assert.deepEqual(W.accessoryDrop(o,()=>.179999,2,progress),{[plan]:1});
      assert.deepEqual(W.accessoryDrop(o,()=>.18,2,progress),{});
      assert.deepEqual(W.accessoryDrop(o,fixed,1,progress),{});
      assert(W.containerLoot(o,2,()=>0,progress)[plan],name);
      assert(!W.containerLoot(o,1,()=>0,progress)[plan])
    }
  }
  assert.equal(primary.size,13);
  assert.deepEqual(bonus,new Set(['lethalBelt','prospectorLens','goldReel']));
  for(const name of ['值班室 · 装备柜','密封药柜'])
    assert.deepEqual(W.accessoryDrop({kind:'container',name},fixed,1,progress),{})
});

test('both knife upgrades gate direct and random drops on chart and successful main island return',()=>{
  const progress={blueprints:['weatherLog'],cleared:[]};
  function check(k,open){
    const plan=k+'Plan',source={kind:'container',name:W.accessories[k].source};
    assert.deepEqual(W.accessoryDrop(source,()=>0,2,progress),open?{[plan]:1}:{});
    for(const id of [k,plan]){
      const pick=stage=>W.rollLootItem(W.lootRules.safe,{stage,progress,ids:[id],random:fixed});
      assert.equal(pick(1),undefined);
      assert.equal(pick(2),open?id:undefined)
    }
  }
  check('knifeMaster',false);check('lethalBelt',false);
  progress.blueprints.push('portLog');
  check('knifeMaster',true);check('lethalBelt',false);
  progress.cleared=['tideport','goldrealm'];check('lethalBelt',false);
  for(const id of W.storyRoutes){progress.cleared=[id];check('lethalBelt',true)}
});

test('only a successful main island return unlocks the poison belt on newly generated voyages, including after reload',t=>{
  const g=island(),map=maps.find(m=>m.id==='whitebay');
  g.own.blueprints.push('weatherLog','portLog');
  t.mock.method(Math,'random',()=>.01);
  const enter=game=>{
    game.start(map);
    const o=game.w.objects.find(o=>(o.sourceName??o.name)===W.accessories.lethalBelt.source);
    return o.loot.lethalBeltPlan
  };
  assert(!enter(g));g.finish(false);
  assert(!enter(g));g.finish(true);
  const saved=Game.create();
  assert.deepEqual(saved.own.cleared,['whitebay']);
  assert(!W.charted(saved.own,'goldChart'));
  assert.equal(enter(saved),1)
});

test('accessory designs keep stage odds, quarter weight for finished composites and full blueprint weight',()=>{
  const progress={blueprints:['weatherLog','portLog'],cleared:['whitebay']};
  const draw=(ids,random)=>W.rollLootItem(W.lootRules.safe,{stage:2,ids,progress,random});
  assert.deepEqual(sample(100,r=>draw(['hunterRing','coastGuardTab'],r)),{hunterRing:35,coastGuardTab:65});
  assert.deepEqual(sample(100,r=>draw(['coastGuardTab','rangerRing'],r)),{coastGuardTab:80,rangerRing:20});
  assert.deepEqual(sample(100,r=>draw(['coastGuardTabPlan','rangerRingPlan'],r)),{coastGuardTabPlan:50,rangerRingPlan:50})
});

test('the first-stage cap covers gifts, enemy trophies, airdrops and gathering',()=>{
  const g=island(),map=structuredClone(maps[0]);
  const npc=map.objects.find(o=>o.giftText);
  npc.loot={...npc.loot,cursedGold:1,elixir:2};
  try{
    for(const k of ['stone','bearing','watch','whale'])I.spec[k].stage=2;
    assert.deepEqual(W.monsterDrop('repair',()=>.5,1),{});
    assert.equal(W.monsterDrop('repair',()=>.5,2).bearing,1);
    assert.deepEqual(W.containerLoot({kind:'airdrop',loot:{med:1,ammo:18,core:1}},1),{med:1,ammo:18,core:1});
    assert(g.award({collector:1}));
    g.start({...map,enemies:[]});
    const enemy=Combat.spawn(g.run.c,g.p.x,g.p.z-1,'crawler');
    enemy.goldCurse=1;enemy.hp=1;Combat.poison(enemy);enemy.poisonNext=0;
    g.tick(1/60,{});
    const wreck=g.run.drops.find(d=>d.corpse);
    assert(wreck&&!wreck.loot.cursedGold);
    const source=g.w.objects.find(o=>o.name===npc.name);
    Object.assign(g.p,{x:source.x,z:source.z,y:source.y});
    g.interact();g.endTalk(true);
    assert(g.run.drops.some(d=>d.gift&&d.loot.med));
    assert(!g.run.drops.some(d=>d.loot.cursedGold||d.loot.elixir));
    const rock=g.w.objects.find(o=>{
      if(o.kind!=='rock'||g.w.floor(o.x,o.z+1)!==o.y)return false;
      Object.assign(g.p,{x:o.x,z:o.z+1,y:o.y});
      return g.find()===o
    });
    g.useNearby();
    for(let i=0;i<130;i++)g.tick(1/60,{});
    assert(rock.gone&&g.run.drops.some(d=>d.loot.ironOre));
    assert(!g.run.drops.some(d=>d.loot.stone))
  }finally{for(const k of ['stone','bearing','watch','whale'])I.spec[k].stage=1}
});

test('saving before the first search preserves catch sizes, grades and accessory affixes',t=>{
  const g=island({resume:true});
  t.mock.method(Math,'random',()=>.99);
  t.mock.method(I,'rollQuality',()=>assert.fail('shop or forge roll used for an expedition'));
  g.start(maps[1]);
  const creel=g.w.objects.find(o=>o.model==='creel');
  const safe=g.w.objects.find(o=>o.model==='safe'&&o.rolls);
  assert(creel.rolls&&safe.rolls);
  const open=(game,o)=>{
    Object.assign(game.p,{x:o.x,z:o.z+Number(game.w.solid(o.x,o.z)),y:o.y});
    assert.equal(game.find(),o);game.interact();
    const items=game.container.grid.items;
    game.closeSearch();return items
  };
  const sample=Object.values(safe.rolls)[0][0];
  assert.equal(sample.quality,4);assert(I.validAccessory(sample));
  assert(g.save());
  t.mock.method(I,'lootQuality',fixed);t.mock.method(Fish,'roll',fixed);
  const h=Game.create(undefined,{resume:true});
  assert(h.run);
  for(const box of [creel,safe]){
    const saved=h.w.objects[g.w.objects.indexOf(box)];
    assert.deepEqual(saved.rolls,box.rolls);
    const items=open(h,saved);
    assert.deepEqual(items,open(g,box));
    assert.deepEqual(items,open(h,saved))
  }
});
