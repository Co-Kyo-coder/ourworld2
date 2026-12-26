'use strict';
const wh=require('./warehouse-fixture.cjs');
// Exercise the station interaction, panel markup and delegated click handler together.
const assert = require('node:assert/strict');
const {test} = require('node:test');
require('./game-fixture.cjs').install();
global.Icons = {url:k=>k};
global.addEventListener=()=>{};
require('../src/buildings.js');
require('../src/pack-ui.js');
require('../src/roster.js');
require('../src/ui.js');
const workshopRecipes=['helmet','armor','med','pass','seed','spore','block'];

function station(kind,t){
  if(t)t.mock.timers.enable({apis:['setTimeout','Date'],now:100000});
  const g=Game.create(),s=g.own;
  g.originalSkin=g.skin;
  if(kind==='cabin')Object.assign(g.p,{x:-3.7,z:-.4});
  else{
    s.learned.push(kind);
    wh.seed(s,World.originalRecipes[kind]);
    assert(g.award(Object.fromEntries(Object.entries(World.originalRecipes[kind]).map(([k,v])=>[k,v*2]))));
    const factory=kind==='factory';
    if(factory){
      Object.assign(g.p,{x:4,z:3});
      for(const [x,z] of [[6,4],[4,5]])g.interact(g.w.obstacle(x,z));
      g.p.z=2
    }
    g.tool='hammer';g.build=kind;
    g.work(factory?{x:4,z:4,y:0}:{x:-2,z:1,y:0});
    if(factory)Object.assign(g.p,{x:2,z:4});
    else g.p.x=-.5;
  }
  assert.equal(g.find()?.kind,kind);

  const panel={addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[],classList:{toggle(){},remove(){}}};
  const buildBar={querySelectorAll:()=>[]};
  const hotbar={querySelector:q=>q==='.build-bar'?buildBar:{}};
  const elements={panel,hotbar,buildBar,veil:{},inSkin:{},inResident:{},inSave:{},toasts:{replaceChildren(){},append(){},children:[]}};
  let onClick;
  global.document={
    getElementById:id=>elements[id],querySelectorAll:()=>[],createElement:()=>({setAttribute(){},remove(){}}),
    addEventListener(type,fn){if(type==='click')onClick=fn}
  };
  const ui=Interface(g);
  g.notice=()=>{};
  const buttons=()=>Array.from(panel.innerHTML.matchAll(/<button\b[^>]*data-go="([^"]+)"[^>]*>/g));
  const actions=()=>buttons().map(([,id])=>id);
  const button=go=>buttons().find(([,id])=>id===go)?.[0];
  const fire=go=>onClick({target:{closest:()=>({dataset:{go}})}});
  function click(go){
    const tag=button(go);
    assert(tag,'missing '+go);
    assert.doesNotMatch(tag,/\sdisabled\b/,go);
    fire(go);
  }
  function tabs(){
    const order=actions();
    const first=order.indexOf('production:'+kind);
    assert(first>=0,'missing production tab');
    assert.equal(order[first+1],'research:'+kind,'the technology tab follows production');
  }
  function research(){
    assert.equal(ui.page,kind);
    tabs();
    assert.deepEqual(actions().filter(id=>/^(craft|equip|spell):/.test(id)),[]);
  }
  function recipes(){
    assert.equal(ui.page,'craft');
    const ids=actions();
    assert.deepEqual(ids.filter(id=>/^(learn|pattern|equip|spell):/.test(id)),[]);
    if(kind!=='workshop')assert(!ids.includes('production:workshop'));
    assert(!ids.includes('craft:ingot'));
    for(const k of workshopRecipes)assert(!ids.includes('craft:'+k),k);
    return new Set(ids.filter(id=>id.startsWith('craft:')).map(id=>id.slice(6)));
  }
  function make(id){
    click('craft:'+id);
    click('make:'+id);
    t.mock.timers.tick(World.craftTime(s,id));
    click('collectAll')
  }
  return {g,s,ui,click,fire,tabs,research,recipes,actions,button,elements,make};
}

test('sailing shows a single chart and departs for the selected destination',t=>{
  const {g,ui,actions,button,fire,click,elements:{panel}}=station('cabin');
  global.Maps=[require('../maps/01-snowpost.json'),require('../maps/02-tideport.json')];
  t.after(()=>{delete global.Maps});
  const starts=[];
  g.start=map=>starts.push(map.id);
  ui.open('sail');
  function selected(n){
    assert.match(button('destination:'+n),/aria-pressed="true"/);
    assert.deepEqual(actions().filter(id=>id.startsWith('go:')),['go:'+n]);
    assert.deepEqual([...panel.innerHTML.matchAll(/data-preview="(\d+)"/g)].map(m=>Number(m[1])),[n]);
    assert(panel.innerHTML.includes(Maps[n].hint))
  }
  selected(0);
  assert.match(panel.innerHTML,/关键 NPC · 芽芽.*217，170.*必定出现/);
  click('destination:1');selected(1);
  assert.doesNotMatch(panel.innerHTML,/关键 NPC/);
  fire('go:0');fire('destination:200');selected(1);
  assert.deepEqual(starts,[]);
  click('friends');click('priority:3');
  ui.open('sail');selected(1);
  click('go:1');assert.deepEqual(starts,[Maps[1].id])
});

test('the journal, tutorial toggle and phone have separate controls, history and progress',t=>{
  require('../src/story-ui.js');
  require('../src/quest-ui.js');
  require('../src/phone-ui.js');
  t.after(()=>{delete global.StoryUI;delete global.QuestUI;delete global.PhoneUI});
  const {g,s,ui,button,click,elements:{panel}}=station('cabin',t);
  Characters.start(g,0,4,'杏仁','小满');
  ui.open('quests');
  assert(button('questSelect:first')&&button('questSelect:cargo')&&!button('questSelect:settle'));
  assert(!button('phone')&&!button('dial:4'));
  click('toggleTips');
  assert.equal(s.tutorial.enabled,false);
  assert.equal(Quests.tracked(s).completed,0);
  click('questSelect:rescue');click('pinQuest:rescue');
  assert.equal(s.quests.track,'rescue');
  ui.open('phone');assert.equal(ui.page,'quests');
  ui.open('gift');assert.doesNotMatch(panel.innerHTML,/小满|挚友|data-cast/);
  click('keepPhone');assert(Phone.ready(s));
  const journal=structuredClone(s.quests);
  ui.open('phone');assert(!button('quests')&&!button('pinQuest:rescue'));
  click('quiet');assert(s.phone.quiet);
  click('dial:4');assert(!button('say:help'));assert(button('say:chat'));
  click('say:island');assert.match(panel.innerHTML,/位居民/);
  click('phone');click('phoneTab:recent');assert(button('redial:0'));
  assert.deepEqual(s.quests,journal);
  const phone=structuredClone(s.phone);
  s.harvests=s.raids=s.returned=1;
  ui.open('quests');click('questTab:reward');click('claimQuest:first');
  assert.equal(s.coins,30);assert.deepEqual(s.phone,phone);
  assert.equal(s.quests.track,'rescue');assert(!s.tutorial.enabled);
  click('questTab:history');assert(button('questSelect:first')&&!button('claimQuest:first'))
});

test('wardrobe previews before committing and blocks clothes assigned to any other character',t=>{
  const {g,s,ui,button,click,fire}=station('cabin',t);
  ui.open('skins');
  assert.match(button('previewLook:almond'),/aria-pressed="true"/);
  assert.match(button('previewLook:bud'),/disabled/);
  fire('previewLook:bud');assert.match(button('wearLook'),/disabled/);
  click('previewLook:lagoon');assert.equal(s.characters[0].look,'almond');
  click('wearLook');assert.equal(s.characters[0].look,'lagoon');
  assert(button('exportSkin')&&button('kit')&&button('import'));
  ui.open('friends');
  assert(!button('exportSkin')&&button('importResident'));
  click('dress:1');click('previewLook:almond');click('wearLook');
  assert.equal(g.residentName(1),'芽芽');
  assert.equal(g.skin(1).name,'杏仁');
  assert.match(button('previewLook:lagoon'),/disabled/);
  assert.doesNotMatch(button('previewLook:bud'),/disabled/)
});

test('JSON import previews a new character or an existing owner without duplicating the model',async t=>{
  const {g,s,ui,button,click,elements}=station('cabin',t);
  g.useNearby();click('manage:rescue');assert(button('importResident'));
  const load=model=>elements.inResident.onchange({target:{files:[{text:async()=>JSON.stringify(model)}]}});
  await load({...Skins.builtins[1],name:'青叶'});
  assert.deepEqual(s.queue,[2,3]);assert(button('dress:1'));assert(!button('createPerson'));
  click('close');assert(button('renameResident:1'));
  assert(!button('candidate:1')&&!button('removeCandidate:1')&&!button('priority:1'));
  const model=structuredClone(Skins.builtins[1]);model.name='海风';model.palette.G='#123456';
  await load(model);
  assert(button('storeLook'));assert(button('createPerson'));
  elements.newPersonName={value:'听潮'};
  click('createPerson');
  const id=s.queue[0];
  assert.equal(g.skin(id).name,'海风');assert.equal(g.residentName(id),'听潮');
  assert.equal(g.mySkin.name,'杏仁');
  click('removeCandidate:'+id);click('listPeople:unused');assert(button('candidate:'+id));
  click('candidate:'+id);
  await load(model);assert(button('dress:'+id));assert(!button('createPerson'));
  assert.equal(Object.keys(s.appearances).length,1);assert.equal(s.queue.filter(i=>i===id).length,1);
  assert.equal(Game.decode(structuredClone(s)).appearances.u1.name,'海风');
  click('close');ui.open('skins');assert.match(button('previewLook:u1'),/disabled/)
});

test('rename controls follow a rescue candidate into the work roster without changing the outfit',()=>{
  const {g,s,button,click,elements}=station('cabin');
  const id=s.queue[0],skin=g.skin(id).name;
  g.useNearby();click('manage:rescue');click('renameResident:'+id);
  assert.match(elements.panel.innerHTML,/id="residentName"/);
  elements.residentName={value:'听潮',select(){}};
  click('saveName');assert.match(elements.panel.innerHTML,/听潮/);
  s.friends.push({id:s.queue.shift(),job:'craft'});click('manage:jobs');
  assert.match(elements.panel.innerHTML,/听潮/);assert(button('worker:0:craft'));
  click('renameResident:'+id);elements.residentName.value='寒星';click('cancelName');
  assert.equal(g.residentName(id),'听潮');
  click('renameResident:'+id);click('saveName');assert.equal(g.residentName(id),'寒星');
  assert.equal(g.skin(id).name,skin);assert.equal(s.friends[0].job,'craft')
});

test('the cabin opens management and switches between jobs, rescue and island research',()=>{
  const {g,s,ui,click,fire,actions,button,elements:{panel}}=station('cabin');
  s.friends.push({id:World.herbalist,job:'idle'});
  assert.match(g.interaction(g.find()).text,/管理.*科技树/);
  g.useNearby();
  assert.equal(ui.page,'house');
  assert.deepEqual(actions().slice(0,2),['management:cabin','research:cabin']);
  assert.match(panel.innerHTML,/安排工作.*居民救援/s);
  assert.match(panel.innerHTML,/待安排/);assert.doesNotMatch(panel.innerHTML,/伐木|采石|务农/);
  for(const job of ['farm','craft','trade']){
    click('worker:0:'+job);assert.equal(s.friends[0].job,job);
    assert.match(button('worker:0:'+job),/aria-pressed="true"/);
    if(job==='farm')assert.match(panel.innerHTML,/从仓库取出种子.*作物存回仓库.*目前只能浇水/);
    if(job==='craft')assert.match(panel.innerHTML,/制作速度 \+25%/)
  }
  click('worker:0:trade');assert.equal(s.friends[0].job,'idle');
  click('manage:rescue');assert(!button('worker:0:farm'));
  click('priority:3');assert.equal(s.queue[0],3);
  click('removeCandidate:3');click('candidate:3');assert.equal(s.queue[0],3);
  click('research:cabin');
  assert.equal(ui.page,'cabin');
  for(const id of Object.keys(World.recipes))assert.equal(!!button('pattern:'+id),id!=='cabin',id);
  click('pattern:factory');assert.match(button('learn:factory'),/disabled/);
  assert.match(panel.innerHTML,/易燃易爆物质妥善存储方案书/);
  fire('learn:factory');assert(!s.learned.includes('factory'));
  click('level:1');click('expand:1');assert.equal(s.level,1);
  click('pattern:factory');assert.match(button('learn:factory'),/disabled/);
  wh.seed(s,{blueprint:1});click('pattern:factory');click('learn:factory');
  assert(s.learned.includes('factory'));assert.equal(wh.count(s,'blueprint'),0);
  click('management:cabin');click('manage:jobs');assert(button('worker:0:farm'));
  click('research:cabin');click('pattern:factory');click('construct:factory');
  assert.equal(ui.page,'');assert.equal(g.tool,'hammer');assert.equal(g.build,'factory');
  assert.equal(g.buildGroup,'生产')
});

test('tool hints and island unlock notices follow the saved belt order',()=>{
  const {g,s,ui,elements:{panel}}=station('smithy');
  const data=structuredClone(s);
  data.belt=['hammer','hoe','pick','carry','water','seed'];
  data.nextSeed=0;
  const restored=Game.decode(data);
  assert(!Object.hasOwn(restored,'nextSeed'));
  s.belt=restored.belt;
  ui.slot('7');assert.equal(g.tool,'pick');
  ui.slot('5');assert.equal(g.tool,'hammer');assert(!g.paused);
  ui.open('help');
  assert.match(panel.innerHTML,/搬迁已有设施按 8，拆除自建设施按 7/);
  assert.match(panel.innerHTML,/按 5 建造/);
  assert.match(panel.innerHTML,/重复按 X 切换/);
  let message;g.notice=t=>message=t;
  g.action('learn','chair');
  assert.match(message,/按 5 建造/);
  s.belt=[...Inventory.home];
  ui.open('help');
  assert.match(panel.innerHTML,/按 7 建造/);
  assert.match(panel.innerHTML,/重复按 8 切换/)
});

test('hammer navigation keeps the island live and lists each recipe once',()=>{
  const {g,ui,fire,elements:{buildBar,panel}}=station('smithy');
  const menu=()=>{ui.updateHotbar();return buildBar.innerHTML};
  g.useNearby();fire('build');
  assert(!ui.page&&!g.paused);assert.equal(g.tool,'hammer');
  const root=menu();
  assert.match(root,/buildGroup:家具/);assert.match(root,/buildGroup:生产/);
  assert.doesNotMatch(root,/data-go="build:/);
  const recipes=[];
  for(const group of Object.keys(World.buildGroups)){
    fire('buildGroup:'+group);
    const items=menu();
    assert.match(items,/返回/);
    for(const [,k] of items.matchAll(/data-go="build:(\w+)"/g))recipes.push(k);
    fire('build');assert.equal(menu(),root);assert(!g.build)
  }
  assert.deepEqual(recipes.sort(),Object.keys(World.recipes).sort());
  fire('buildGroup:生产');fire('build:smithy');assert.equal(g.build,'smithy');
  fire('build:factory');assert(!g.build);assert.equal(g.buildGroup,'生产');
  assert.equal(ui.page,'cabin');assert.match(panel.innerHTML,/易燃易爆物质妥善存储方案书/);
  ui.open('');
  assert.doesNotMatch(menu(),/aria-pressed="true"/);
  g.action('learn','chair');fire('build');fire('buildGroup:家具');fire('build:chair');
  assert.equal(g.build,'chair');assert.match(menu(),/build:chair"[^>]*aria-pressed="true"/);
  fire('build');assert.equal(menu(),root);assert(!g.build);
  fire('exitBuild');menu();assert(buildBar.hidden);assert.equal(g.tool,g.own.weapon)
});

test('one warehouse scan updates both costs and remaining construction counts',()=>{
  const {s,ui,fire,elements:{buildBar}}=station('smithy');
  s.learned.push('chair');
  const grid=World.warehouses(s)[0].grid,items=grid.items;
  let reads=0;
  Object.defineProperty(grid,'items',{get(){reads++;return items}});
  ui.open('build');fire('buildGroup:家具');ui.updateHotbar();
  assert.match(buildBar.innerHTML,/仓库 4"/);
  assert(buildBar.innerHTML.includes('椅子，可建 '+Math.floor((s.bag.wood+4)/3)+' 件'));
  assert.equal(reads,1);
  Inventory.take(grid,'wood',1);
  ui.updateHotbar();
  assert.match(buildBar.innerHTML,/仓库 3"/);
  assert(buildBar.innerHTML.includes('椅子，可建 '+Math.floor((s.bag.wood+3)/3)+' 件'))
});

test('resident bubbles offer private jobs, chat and a disabled gift, with live movement',()=>{
  const {g,s,ui,click,button,elements:{panel}}=station('cabin');
  Characters.start(g,0,4,'杏仁','小满');
  Object.assign(g.p,{x:0,z:1});g.tick(.05,{});
  g.useNearby();assert.equal(ui.page,'meet');assert(!g.paused);
  assert.match(button('later'),/disabled/);assert(!button('browse'));
  const f=g.locals[0],start=f.x;
  g.tick(.05,{x:1,z:0});assert.equal(f.x,start);assert(g.p.x>0);
  click('chatHere');assert.equal(ui.page,'talk');assert.match(panel.innerHTML,/data-speaker.*小满/s);
  ui.advanceTalk();ui.advanceTalk();assert.equal(ui.page,'meet');
  click('pickJob');click('worker:0:farm');assert.equal(s.friends[0].job,'farm');assert(!g.counter);
  g.useNearby();assert(g.counter);g.p.x+=5;ui.update(.05);assert(!g.counter&&!ui.page)
});

test('Xiaoyu at the clinic gives directions and drops medicine only after the last line',()=>{
  const {g,ui,click,elements:{panel}}=station('smithy');
  g.start(require('../maps/02-tideport.json'));
  const npc=g.w.objects.find(o=>o.kind==='npc');
  Object.assign(g.p,{x:npc.x,z:npc.z+1,y:npc.y});
  assert.equal(Skins.speaker(npc).name,'小榆');
  g.useNearby();assert.equal(ui.page,'talk');assert(!g.paused&&!panel.innerHTML.includes('pickJob'));
  g.p.z+=3;ui.update(.05);assert(!ui.page&&!g.counter&&!g.talk&&!npc.used&&!g.run.drops.length);
  g.p.z=npc.z+1;
  g.useNearby();assert.equal(ui.page,'talk');
  assert.match(panel.innerHTML,/小榆.*心心草/s);
  click('advance');assert.match(panel.innerHTML,/护士站/);
  click('close');assert(!npc.used&&!g.run.drops.length);
  g.useNearby();ui.advanceTalk();ui.advanceTalk();
  assert.match(panel.innerHTML,/救护车.*车尾.*救生艇/);
  click('advance');assert.match(panel.innerHTML,/药膏/);
  assert(!g.run.drops.length);click('advance');
  assert(npc.used&&!npc.grid&&!g.container);
  assert.deepEqual(g.run.drops.map(d=>d.loot),[{herb:5},{med:2}]);
  g.run.drops.length=0;g.useNearby();
  for(let i=0;i<3;i++)ui.advanceTalk();
  assert(!g.talk&&!g.run.drops.length)
});
test('the bridge keeper speaks before dropping two gifts, once per expedition',()=>{
  const {g,ui,click,elements:{panel}}=station('smithy');
  g.start(require('../maps/01-snowpost.json'));
  const npc=g.w.objects.find(o=>o.giftText);
  Object.assign(g.p,{x:npc.x,z:npc.z+1,y:npc.y});
  g.useNearby();
  assert.equal(ui.page,'talk');
  assert.match(panel.innerHTML,/data-speaker.*守桥人 · 阿岑.*旧气象台/s);
  assert.doesNotMatch(panel.innerHTML,/pack-grid|data-loot/);
  click('advance');assert.match(panel.innerHTML,/军械库/);
  click('close');assert(!npc.used&&!g.talk&&!g.run.drops.length);
  g.useNearby();ui.advanceTalk();ui.advanceTalk();
  assert.match(panel.innerHTML,/两份药膏/);
  assert(!g.run.drops.length&&!g.container);
  click('advance');
  assert.equal(ui.page,'');
  assert(npc.used&&!npc.grid&&!g.run.loot.brassKey);
  assert.deepEqual(g.run.drops.map(d=>d.loot),[{brassKey:1},{med:2}]);
  const carried=g.run.pack;
  g.run.pack=Inventory.insert(Inventory.empty('none'),{core:6}).pack;
  g.useNearby();assert(g.container.nearby);assert.equal(g.run.drops.length,2);
  assert.match(panel.innerHTML,/附近物资/);assert.doesNotMatch(panel.innerHTML,/pack:pickupPack/);
  const take=()=>g.takeLoot({...g.container.grid.items[0],key:g.container.key,rev:g.container.rev,quick:true});
  assert(!take());assert.equal(g.run.drops.length,2);
  g.run.pack=carried;
  assert(take());assert(take());
  assert.equal(g.run.loot.brassKey,1);assert.equal(g.run.loot.med,2);
  assert(!g.container&&!g.run.drops.length);
  g.useNearby();ui.advanceTalk();ui.advanceTalk();
  assert(!g.talk&&!g.run.drops.length)
});

for(const [kind,root,products] of [
  ['smithy','furnace',['iron','charcoal']],
  ['enchant','book',['book']],
  ['alchemy','elixir',['elixir']]
]){
  test(kind+' opens on production, with technology beside it, from F',t=>{
    const {g,s,ui,click,tabs,research,recipes,make}=station(kind,t);
    wh.seed(s,World.skills[root].cost);
    for(const id of products)wh.seed(s,World.plans[id]);
    g.useNearby();
    assert.deepEqual(recipes(),new Set());
    tabs();
    click('research:'+kind);
    research();
    click('learn:'+root);
    assert(World.knows(s,root));
    research();
    click('production:'+kind);
    assert.deepEqual(recipes(),new Set(products));
    click('research:'+kind);research();
    click('production:'+kind);
    for(const id of products){
      const before=s.bag[id]||0;
      make(id);
      assert.equal(s.bag[id],before+(World.count[id]||1));
    }
    click('research:'+kind);research();
    ui.open('');g.useNearby();
    assert.deepEqual(recipes(),new Set(products));
    tabs();
  });
}

test('selecting only previews, planning reserves materials and finished goods wait for collection',t=>{
  const {g,s,ui,button,click,fire,elements:{panel}}=station('smithy',t);
  s.learned.push('furnace','knife');
  wh.seed(s,{iron:12});
  const counts=()=>['wood','iron','knife'].map(k=>World.available(s,k));
  const [wood,iron,knives]=counts();
  g.useNearby();g.notice=ui.notice;
  click('craft:knife');click('craft:knife');click('batches:more');
  assert.match(button('craft:knife'),/aria-pressed="true"/);
  assert.match(panel.innerHTML,/制作 ×12/);
  fire('make:charcoal');
  assert.deepEqual(counts(),[wood,iron,knives]);
  click('make:knife');
  assert.match(panel.innerHTML,/制作中/);
  assert.deepEqual(counts(),[wood-6,iron-12,knives]);
  t.mock.timers.tick(World.batchTime.knife);
  fire('collect:0');assert(!button('collect:0'));
  assert.equal(s.orders.length,1);
  assert.deepEqual(counts(),[wood-6,iron-12,knives]);
  t.mock.timers.tick(World.batchTime.knife);
  assert(button('collect:0'));assert(!button('cancelCraft:0'));
  assert.deepEqual(counts(),[wood-6,iron-12,knives]);
  click('collect:0');fire('collect:0');
  assert.deepEqual(counts(),[wood-6,iron-12,knives+12]);
  assert.match(panel.innerHTML,/已收取 飞刀 ×12/);
  assert(!s.orders.length)
});

test('mixed orders advance in sequence while closed and cancellation moves the next order forward',t=>{
  const {g,s,click,button,ui,elements:{panel}}=station('smithy',t);
  s.learned.push('furnace','stoneArrow');
  const wood=World.available(s,'wood');
  g.useNearby();
  click('craft:charcoal');click('batches:more');click('make:charcoal');
  click('craft:stoneArrow');
  assert.match(panel.innerHTML,/1\.80 秒/);
  assert.match(panel.innerHTML,/--time:2700ms/,'active charcoal duration is independent of the preview');
  click('make:stoneArrow');
  click('craft:charcoal');click('make:charcoal');
  assert.deepEqual(s.orders.map(o=>o.end-Date.now()),[2700,4500,5850]);
  t.mock.timers.tick(400);click('cancelCraft:0');
  assert.deepEqual(s.orders.map(o=>o.end-Date.now()),[1800,3150]);
  assert.match(panel.innerHTML,/--time:1800ms/);
  assert.equal(World.available(s,'wood'),wood-2);
  click('research:smithy');t.mock.timers.tick(World.batchTime.stoneArrow);
  click('production:smithy');assert(button('collect:0')&&button('cancelCraft:1'));
  assert.match(panel.innerHTML,/待收取/);
  click('close');assert(!ui.page);
  t.mock.timers.tick(World.batchTime.charcoal);
  g.useNearby();
  assert(!s.bag.charcoal&&!s.bag.stoneArrow);
  click('collectAll');
  assert.equal(s.bag.stoneArrow,12);assert.equal(s.bag.charcoal,1);assert(!s.orders.length)
});

test('short supplies allow inspection only, stock is rechecked on booking and max includes warehouse',t=>{
  const {g,s,click,button,fire,elements:{panel}}=station('smithy',t);
  s.learned.push('furnace');
  g.useNearby();click('craft:iron');
  assert.match(button('make:iron'),/disabled/);
  assert.match(panel.innerHTML,/材料不足/);
  fire('make:iron');assert(!s.orders.length);
  const shelf=wh.seed(s,{ironOre:5}),before=World.available(s,'iron');
  click('craft:iron');click('batches:max');
  assert.match(panel.innerHTML,/制作 ×5/);
  Inventory.take(shelf.grid,'ironOre',1);
  click('make:iron');assert(!s.orders.length);
  click('make:iron');
  assert.equal(s.orders[0].n,4);assert.equal(wh.count(s,'ironOre'),0);
  t.mock.timers.tick(4*World.batchTime.iron);click('collectAll');
  assert.equal(World.available(s,'iron'),before+4);
  assert.match(button('make:iron'),/disabled/)
});

test('crafting preview and queue use the current worker speed',t=>{
  const {g,s,click,elements:{panel}}=station('smithy',t);
  s.friends.push({id:s.queue.pop(),job:'craft'});s.learned.push('furnace');
  wh.seed(s,{wood:10});g.useNearby();click('craft:charcoal');
  assert.match(panel.innerHTML,/1.08 秒 · 制作速度 \+25%/);
  click('make:charcoal');assert.equal(s.orders[0].end-Date.now(),1080);
  assert.match(panel.innerHTML,/--time:1080ms/);
  t.mock.timers.tick(1080);click('collectAll');assert(!s.orders.length)
});

test('resident effect status distinguishes an inactive job, a shipment, selling out and a missed day',()=>{
  const {g,s,ui,click,button,elements:{panel}}=station('market');
  s.marketSeed=0;s.coins=1000;
  s.friends.push({id:World.herbalist,job:'idle'});
  g.useNearby();
  assert.match(panel.innerHTML,/草药商 · 未生效/);
  assert.match(panel.innerHTML,/50% 概率额外上架硝磺草种子/);
  click('worker:0:trade');assert.match(panel.innerHTML,/草药商 · 已生效/);
  ui.open('');g.useNearby();click('browse');
  assert.match(panel.innerHTML,/硝磺草种子已上架/);
  const limit=World.shelf(s).find(i=>i.k==='sulfurSeed').limit;
  click('offer:sulfurSeed');
  for(let i=0;i<limit;i++)click('buy:sulfurSeed');
  assert.match(panel.innerHTML,/硝磺草种子已售罄/);
  assert.match(button('buy:sulfurSeed'),/disabled/);
  s.day++;ui.open('');g.useNearby();click('browse');
  assert.match(panel.innerHTML,/硝磺草种子今日未到货/);
  assert(!button('offer:sulfurSeed'))
});

test('unattended markets lead to work assignments, then show the manager and live quotes',()=>{
  const {g,s,ui,click,button,elements:{panel}}=station('market');
  g.useNearby();assert.equal(ui.page,'house');assert(!button('trade:quotes'));
  assert.match(panel.innerHTML,/还没有常住岛民/);ui.open('');
  s.friends.push({id:World.herbalist,job:'idle'});
  g.useNearby();assert.equal(ui.page,'house');assert.match(panel.innerHTML,/贸易站无人管理/);
  click('worker:0:trade');assert.match(panel.innerHTML,/贸易站营业中/);ui.open('');
  g.useNearby();
  assert.equal(ui.page,'meet');assert(button('chatHere'));click('chatHere');
  assert.match(panel.innerHTML,/data-speaker.*芽芽/s);
  ui.advanceTalk();ui.advanceTalk();click('browse');
  assert.equal(ui.page,'market');assert.match(panel.innerHTML,/值守　芽芽/);
  click('trade:quotes');assert(button('offer:weatherLog'));
  click('offer:wood');assert.match(panel.innerHTML,/单件收购价/);
  click('trade:sell');click('offer:wood');
  assert.equal(s.coins,0);
  click('sell:wood');assert.equal(s.coins,World.quote(s,'wood').unit);
  click('trade:shelf');click('offer:iron');
  assert.match(button('buy:iron'),/disabled/);
  assert(!button('sell:iron'));
  g.p.x+=6;ui.update(.05);assert(!ui.page&&!g.counter)
});


test('there is no global crafting page, HUD button or shortcut',()=>{
  const {g,ui,fire}=station('smithy');
  Object.assign(g.p,{x:6,z:0});
  assert.notEqual(g.find()?.kind,'smithy');
  ui.open('craft');fire('production:smithy');fire('research:smithy');
  ui.open('craft',g.w.objects.find(o=>o.kind==='cabin'));
  assert.equal(ui.page,'');assert(!g.paused);
  const read=file=>require('node:fs').readFileSync(require.resolve('../src/'+file),'utf8');
  assert.doesNotMatch(read('shell.html'),/data-go="craft"/);
  assert.doesNotMatch(read('main.js'),/Key\w+:\s*['"]craft['"]/);
  assert.match(read('main.js'),/KeyG\b.*toggleGestures/)
});

test('collector is a smithy root requiring only one steel even without either furnace',()=>{
  const {g,s,click,button,elements,recipes}=station('smithy');
  g.useNearby();click('research:smithy');click('pattern:collector');
  assert.deepEqual(World.parents('collector'),[]);
  assert.deepEqual(World.skills.collector.cost,{steel:1});
  assert.match(elements.panel.innerHTML,/起始工艺/);
  assert.match(elements.panel.innerHTML,/精钢 0\/1/);
  assert.match(button('learn:collector'),/disabled/);
  g.action('learn','collector');assert(!World.knows(s,'collector'));
  const before={...s.bag};
  wh.seed(s,{steel:1});click('pattern:collector');click('learn:collector');
  assert.deepEqual(s.learned,['smithy','collector']);
  assert(World.validSkills(s.learned));assert.equal(wh.count(s,'steel'),0);
  assert.deepEqual(s.bag,before);
  click('production:smithy');assert(recipes().has('collector'));
  assert.deepEqual(World.plans.collector,{steel:2,wood:2,iron:1})
});

test('the smithy exposes only roots and connected nodes, counts and links, even with prior discoveries',()=>{
  const {g,s,click,fire,button,actions,elements}=station('smithy');
  s.blueprints.push('rapier','longbow','softWire','blastPlan');
  wh.seed(s,{stone:30,iron:30,wood:30,softWire:8});
  g.useNearby();click('research:smithy');
  const html=()=>elements.panel.innerHTML;
  const nodes=ids=>assert.deepEqual([...html().matchAll(/aria-label="([^"]+) · (?:已学习|可学习|缺材料)"/g)].map(m=>m[1]),ids);
  const roots=['冶铁升级','石箭','简易采集装置'];
  nodes(roots);
  assert.match(html(),/已学习 0 \/ 3/);
  assert.doesNotMatch(html(),/<path |<i style=|未解锁|银质细剑|紫杉长弓|高炉/);
  assert.deepEqual(actions().filter(k=>k.startsWith('route:')),['route:工艺树']);
  fire('pattern:rapier');fire('route:其他武器');fire('learn:rapier');
  nodes(roots);assert.deepEqual(s.learned,['smithy']);
  click('pattern:stoneArrow');click('learn:stoneArrow');
  nodes([...roots,'淬毒石箭','猎弓','弩']);
  click('pattern:crossbow');click('learn:crossbow');
  assert(button('pattern:fiber'));assert(!button('pattern:longbow'));
  click('pattern:fiber');click('learn:fiber');
  assert(!button('pattern:longbow'));
  click('pattern:bow');click('learn:bow');
  assert(!button('pattern:longbow'));assert(!button('pattern:ironArrow'));
  click('learn:furnace');
  assert(button('pattern:ironArrow'));assert(!button('pattern:blastFurnace'));
  assert(button('pattern:collector'));assert(!button('pattern:rapier'));
  assert(!button('pattern:saber'));click('pattern:sword');click('learn:sword');
  click('pattern:saber');assert.match(button('learn:saber'),/disabled/);
  assert.match(html(),/武器标签[^]*?近战[^]*?冷兵器[^]*?单手[^]*?长刀/);
  assert.match(html(),/精钢 0\/1/);
  wh.seed(s,{steel:1});click('pattern:saber');click('learn:saber');
  assert(!World.knows(s,'blastFurnace'));assert.equal(wh.count(s,'steel'),0);
  s.learned.push('blastFurnace');click('pattern:sword');
  assert(button('pattern:collector'));assert(!button('pattern:rapier'));
  assert(!button('pattern:greatsword'));
  assert(!button('route:其他武器'));
  for(const k of ['maul','mace','dagger','spear','glaive','trident','halberd','greataxe','anchor']){
    assert(!button('pattern:'+k));assert(g.award({[k+'Plan']:1}));click('pattern:sword');
    assert(!button('pattern:'+k));assert(g.bagOp({action:'useDiagram',id:s.pack.items.find(i=>i.k===k+'Plan').id}));
    click('pattern:sword');assert(button('pattern:'+k));click('pattern:'+k);assert(!button('learn:'+k))
  }
});

test('the smithy excludes firearm research and production even with a factory',()=>{
  const {g,s,click,fire,actions,recipes}=station('smithy');
  s.objects.push({kind:'factory',x:4,z:4,y:0});
  s.blueprints.push('sulfur');s.learned.push('furnace','powder','ammo','gun');
  wh.seed(s,{iron:20,wood:20});
  g.useNearby();assert(!recipes().has('gun'));fire('craft:gun');assert(!s.bag.gun);
  click('research:smithy');fire('route:火器');fire('learn:carbine');
  assert(!actions().includes('route:火器'));assert(!World.knows(s,'carbine'));
  for(const k of Object.keys(World.trees.factory.nodes)){
    assert(!actions().includes('pattern:'+k));assert(!World.trees.smithy.nodes[k])
  }
});

test('factory research requires the crop discovery, both roots and each hidden recipe in turn',()=>{
  const {g,s,click,button,elements,ui}=station('factory');
  s.blueprints.push('shell','rifle');
  wh.seed(s,{stone:10,iron:15,wood:10,sulfur:1,powder:1});
  g.useNearby();click('research:factory');
  assert(!button('route:火器'));
  assert.match(elements.panel.innerHTML,/收获硝磺/);
  s.blueprints.push('sulfur');
  ui.open('');g.useNearby();click('research:factory');
  assert(!button('pattern:furnace')&&!button('learn:furnace'));
  assert.doesNotMatch(elements.panel.innerHTML,/<path |<i style=|鹰眼步枪|霰弹/);
  click('learn:powder');
  assert(!button('pattern:ammo'));assert.match(elements.panel.innerHTML,/铁匠铺完成冶铁升级/);
  s.learned.push('furnace');click('pattern:powder');
  assert(button('pattern:ammo'));assert(!button('pattern:shell'));
  click('pattern:ammo');click('learn:ammo');
  assert(!button('pattern:shell'));assert(!button('pattern:shotgun'));
  assert(!button('pattern:rifle'));
  assert(g.award({shellPlan:1,riflePlan:1}));
  assert(g.bagOp({action:'useDiagram',id:s.pack.items.find(i=>i.k==='shellPlan').id}));
  click('pattern:ammo');click('pattern:shell');assert(!button('learn:shell'));
  assert(button('pattern:shotgun'));
  click('pattern:carbine');click('learn:carbine');
  assert(!button('pattern:rifle'));
  assert(g.bagOp({action:'useDiagram',id:s.pack.items.find(i=>i.k==='riflePlan').id}));click('pattern:carbine');
  assert(button('pattern:rifle'))
});

test('a scroll opens its own isolated support node before the magic book',()=>{
  const {g,s,click,button,elements,ui}=station('enchant');
  assert(g.award({slimeScroll:1,hasteScroll:1}));
  wh.seed(s,{wood:10,iron:10,herb:10});
  g.useNearby();click('research:enchant');
  assert(!button('pattern:magicBook'));assert(!button('route:召唤与支援'));
  assert.doesNotMatch(elements.panel.innerHTML,/<path |<i style=|史莱姆召唤/);
  ui.open('');
  assert(g.bagOp({action:'useDiagram',id:s.pack.items.find(i=>i.k==='slimeScroll').id}));
  g.useNearby();click('research:enchant');click('route:召唤与支援');
  assert(button('pattern:slime'));assert(!button('learn:slime'));
  assert.match(elements.panel.innerHTML,/已通过卷轴直接学会/);
  assert.doesNotMatch(elements.panel.innerHTML,/<path |魔法书|神行术/);
  click('route:法器与攻击');
  click('learn:book');
  assert(button('pattern:magicBook'));assert(!button('pattern:fireball'));
  assert(button('route:召唤与支援'));
  click('pattern:magicBook');click('learn:magicBook');
  assert(button('pattern:fireball'));assert(!button('pattern:frost'));
  click('route:召唤与支援');
  assert(button('pattern:slime'));assert(!button('pattern:haste'));
  assert(!button('pattern:sentinel'));assert(!button('pattern:barrier'));
  assert(!button('pattern:wisp'));assert(!button('pattern:mend'));
  ui.open('');
  for(const id of World.scrolls){
    if(World.diagramKnown(s,id))continue;
    if(!s.bag[id])assert(g.award({[id]:1}));
    assert(g.bagOp({action:'useDiagram',id:s.pack.items.find(i=>i.k===id).id}))
  }
  g.useNearby();click('research:enchant');click('route:召唤与支援');
  for(const k of ['slime','haste','wisp','sentinel','mend','barrier']){
    click('pattern:'+k);assert(!button('learn:'+k));assert.doesNotMatch(elements.panel.innerHTML,/<path |NaN|undefined/)
  }
  click('route:法器与攻击');
  for(const k of ['frost','lightning']){
    click('pattern:'+k);assert(!button('learn:'+k));assert.match(elements.panel.innerHTML,/已通过卷轴直接学会/)
  }
});

for(const [kind,root,children] of [['gym','vitality',['strength','stamina']],['alchemy','elixir',['poisonPotion','vigor','stoneSkin']]]){
  test(kind+' hides successors until its root is learned',()=>{
    const {g,s,click,actions,elements}=station(kind);
    wh.seed(s,World.skills[root].cost);
    g.useNearby();if(kind==='alchemy')click('research:alchemy');
    const nodes=()=>actions().filter(k=>k.startsWith('learn:')).map(k=>k.slice(6));
    assert.deepEqual(nodes(),[root]);
    assert.doesNotMatch(elements.panel.innerHTML,/class="grid/);
    click('learn:'+root);assert.deepEqual(nodes(),[root,...children])
    assert.match(elements.panel.innerHTML,/class="grid/);
  })
}

test('learning the short sword unlocks a regular recipe even with a starter sword',t=>{
  const {g,s,click,button,research,recipes,elements,make}=station('smithy',t);
  wh.seed(s,{iron:6,wood:6});
  assert.equal(s.bag.sword,1);
  g.useNearby();
  assert(!recipes().has('sword'));
  click('research:smithy');
  assert(!button('pattern:sword'));assert(!button('learn:sword'));
  click('learn:furnace');
  click('production:smithy');
  assert.deepEqual(recipes(),new Set(['iron','charcoal']));
  click('research:smithy');
  click('pattern:sword');research();
  const materials=()=>['iron','wood'].map(k=>World.available(s,k));
  const before=materials();
  click('learn:sword');research();
  assert(World.knows(s,'sword'));
  assert.equal(s.bag.sword,1);
  assert.deepEqual(materials(),before.map(n=>n-1));
  assert.match(button('upgradeRecipe:sword'),/disabled/);
  s.coins=50;click('pattern:sword');click('upgradeRecipe:sword');
  assert.equal(s.coins,30);assert.equal(World.forgeLevel(s,'sword'),1);
  assert.match(elements.panel.innerHTML,/强化至 \+2/);
  click('production:smithy');
  assert(recipes().has('sword'));
  make('sword');
  assert.match(elements.panel.innerHTML,/武器标签[^]*?近战[^]*?冷兵器[^]*?单手[^]*?匕首/);
  assert.deepEqual(materials(),before.map(n=>n-7));
  assert.equal(s.bag.sword,2);
  assert.equal(s.pack.items.filter(i=>i.k==='sword').length,2);
  assert(!Object.hasOwn(s,'upgrade'));
  assert.doesNotMatch(elements.panel.innerHTML,/强化短剑|短剑强化|强化至/);
});

test('clicking the ready first node lights the preview once and preserves camera yaw',()=>{
  const {g,s,click,button,elements}=station('smithy');
  const frames=[];
  document.createElement=require('./canvas-fixture.cjs').captureCanvas;
  elements.swing={width:144,height:120,dataset:{},getContext:()=>({
    clearRect(){},save(){},restore(){},scale(){},drawImage:canvas=>frames.push(canvas.rgba)
  })};
  Iso.rotate(1.75);
  try{
    g.useNearby();
    click('research:smithy');
    assert.match(button('learn:furnace'),/class="pattern /);
    assert.equal(elements.swing.dataset.model,'smithy:preview');
    assert.equal(Iso.turn,1.75);
    const before={...s.bag};
    click('learn:furnace');
    assert.match(elements.swing.dataset.model,/^smithy:lit:/);
    assert.equal(Iso.turn,1.75);
    assert.equal(frames.length,2);
    assert(!frames[0].equals(frames[1]));
    World.add(before,World.skills.furnace.cost,-1);
    assert.deepEqual(s.bag,before);
    assert(!button('learn:furnace'));
    click('pattern:furnace');
    assert.deepEqual(s.bag,before)
  }finally{Iso.rotate(-Iso.turn)}
});

test('冶铁升级 is disabled without materials and its two recipes stay hidden',()=>{
  const {g,s,button,click,recipes}=station('smithy');
  const material=Object.keys(World.skills.furnace.cost)[0];
  Inventory.take(wh.building(s).grid,material,wh.count(s,material));
  if(s.bag[material])assert(g.award({},{[material]:s.bag[material]}));
  g.useNearby();
  click('research:smithy');
  assert.equal(Object.keys(World.trees.smithy.nodes)[0],'furnace');
  assert.equal(World.skills.furnace.name,'冶铁升级');
  assert.match(button('pattern:furnace'),/冶铁升级/);
  assert.match(button('learn:furnace'),/\sdisabled\b/);
  click('production:smithy');
  assert.deepEqual(recipes(),new Set());
});

test('initial and rebuilt workshops open empty production and research tabs',()=>{
  for(const built of [false,true]){
    const {g,s,ui,click,actions,button,elements:{panel}}=station(built?'workshop':'cabin');
    const workshop=g.w.objects.find(o=>o.kind==='workshop'&&!!o.built===built);
    assert(workshop);
    if(!built)assert(World.buildLock(s,'workshop'),'building research is separate from using the original workshop');
    s.learned.push('furnace','sword','elixir');
    const before=structuredClone(s);
    Object.assign(g.p,{x:workshop.x,z:workshop.z+World.size.workshop[1]/2+.2});
    assert.equal(g.find(),workshop);
    assert.equal(g.interaction(workshop).text,'工坊 · 制作 / 科技树');
    g.useNearby();
    for(const [page,tab,text] of [['craft','production','暂无可制作的物品'],['workshop','research','暂无可研究的科技'],['craft','production','暂无可制作的物品']]){
      assert.equal(ui.page,page);
      assert.deepEqual(actions(),['production:workshop','research:workshop','close']);
      assert.match(button(tab+':workshop'),/aria-pressed="true"/);
      assert(panel.innerHTML.includes(text));
      assert.match(panel.innerHTML,/data-mini="workshop"/);
      click((tab==='production'?'research':'production')+':workshop')
    }
    click('close');g.useNearby();assert.equal(ui.page,'craft');
    assert.deepEqual(s,before);
  }
});

test('F stays at one facility through research and production',()=>{
  const {g,s,ui,click,actions,recipes,fire}=station('smithy');
  s.learned.push('furnace','blastFurnace','book','collector');s.blueprints.push('blastPlan');
  g.useNearby();
  for(let i=0;i<2;i++){
    assert.deepEqual(recipes(),new Set(['charcoal','iron','collector']));
    assert(!actions().includes('production:enchant'));
    fire('production:enchant');assert(!recipes().has('book'));
    click('research:smithy');assert(actions().includes('pattern:collector'));
    click('production:smithy')
  }
  ui.open('');fire('production:enchant');assert.equal(ui.page,'');
  const furnace=station('blastFurnace');
  furnace.g.useNearby();assert.deepEqual(furnace.recipes(),new Set(['steel']));
  assert(!furnace.actions().some(a=>a.startsWith('research:')||a.startsWith('production:')))
});

test('the factory opens its own production list and requires learned recipes',t=>{
  const {g,s,ui,make,recipes}=station('factory',t);
  g.useNearby();
  assert.deepEqual(recipes(),new Set());
  wh.seed(s,World.plans.ammo);
  const before=s.bag.ammo;
  g.action('craft','ammo');
  assert.equal(s.bag.ammo,before);
  s.learned.push('furnace','powder','ammo');
  ui.open('');g.useNearby();
  assert.deepEqual(recipes(),new Set(['powder','ammo']));
  make('ammo');
  assert.equal(s.bag.ammo,before+World.count.ammo);
});

test('mana potion needs both alchemy and magic book research',()=>{
  const {g,s,ui,recipes}=station('alchemy');
  for(const learned of [[],['elixir'],['book','magicBook'],['elixir','book','magicBook']]){
    s.learned=learned;
    ui.open('');g.useNearby();
    assert.equal(recipes().has('manaPotion'),learned.includes('elixir')&&learned.includes('magicBook'));
  }
});

test('a diagram stays hidden until used and then immediately grants the recipe',()=>{
  const {g,s,ui,click,recipes,research,actions}=station('smithy');
  s.learned.push('furnace','blastFurnace');
  s.blueprints.push('blastPlan');
  g.useNearby();
  click('research:smithy');
  assert(!actions().includes('pattern:rapier'));
  ui.open('');
  assert(g.award({rapierPlan:1}));
  wh.seed(s,World.skills.rapier.cost);
  g.useNearby();
  assert(!recipes().has('rapier'));
  ui.open('');g.useNearby();
  click('research:smithy');
  assert(!actions().includes('pattern:rapier'));
  assert(g.bagOp({action:'useDiagram',id:s.pack.items.find(i=>i.k==='rapierPlan').id}));
  ui.open('');g.useNearby();click('research:smithy');
  click('pattern:rapier');assert(!actions().includes('learn:rapier'));
  research();
  click('production:smithy');
  assert(recipes().has('rapier'));
});

test('a diagram can open an isolated rifle without revealing the path to it',()=>{
  const {g,s,click,actions,elements}=station('factory');
  assert(g.award({riflePlan:1}));
  assert(g.bagOp({action:'useDiagram',id:s.pack.items.find(i=>i.k==='riflePlan').id}));
  g.useNearby();click('research:factory');click('route:火器');click('pattern:rifle');
  assert(!actions().includes('pattern:carbine'));
  assert.doesNotMatch(elements.panel.innerHTML,/<path |卡宾枪/);
  assert.match(elements.panel.innerHTML,/已通过图纸直接学会/)
});

test('owned casting tools and learned spells do not add loadout controls',()=>{
  const {g,s,click,research,recipes}=station('enchant');
  s.learned.push('book','magicBook','fireball');
  assert(g.award({magicBook:1}));
  g.useNearby();
  click('research:enchant');
  click('pattern:magicBook');research();
  click('pattern:fireball');research();
  click('production:enchant');
  assert(recipes().has('book'));
});

test('trade station sells only the selected weapon quality',()=>{
  const {g,s,click,button,elements:{panel}}=station('market');
  s.friends.push({id:World.herbalist,job:'trade'});
  assert(g.award({gun:2}));
  assert(g.award({gun:1},{},false,4));
  g.useNearby();click('browse');click('trade:sell');click('offer:gun');
  assert.match(panel.innerHTML,/传说 ×1/);
  click('saleRank:gun:4');
  assert(button('sell:gun:4'));assert(!button('sellAll:gun:4'));
  click('saleRank:gun:0');click('sellAll:gun:0');
  assert.deepEqual(g.saleItems('gun').map(i=>i.quality),[4])
});

test('queued batches keep their quality through save and pickup',t=>{
  const {g,s,click,elements}=station('factory',t);
  s.blueprints.push('sulfur');
  const storage=new Map();
  t.mock.method(localStorage,'getItem',key=>storage.get(key));
  t.mock.method(localStorage,'setItem',(key,val)=>storage.set(key,val));
  s.learned.push('furnace','powder','ammo','gun');
  wh.seed(s,{iron:30,wood:16});
  const rolls=[0,4];
  t.mock.method(Inventory,'rollQuality',()=>rolls.shift());
  g.useNearby();
  click('craft:gun');
  assert.match(elements.panel.innerHTML,/第 1 阶段 · 随机品质/);
  assert(g.planCraft('gun',2));
  const h=Game.create(),order=h.own.orders[0];
  assert.deepEqual(order.qualities,[0,4]);
  t.mock.timers.tick(2*World.craftTime(s,'gun'));
  assert(h.resolveOrder(order));
  assert.deepEqual(h.pack().items.filter(i=>i.k==='gun').map(i=>[i.quality,i.durability]),[[0,120],[4,480]])
});

test('guns can be crafted again while carried or stored',t=>{
  const {g,s,ui,make,elements}=station('factory',t);
  s.learned.push('furnace','powder','ammo','gun','knife');
  wh.seed(s,{iron:40,wood:24});
  g.useNearby();
  make('gun');
  const first=g.pack().items.find(i=>i.k==='gun');
  first.durability=4;
  make('gun');
  const guns=g.pack().items.filter(i=>i.k==='gun');
  assert.deepEqual(guns.map(Inventory.durability),[4,Inventory.maxLife(guns[1])]);
  ui.open('');
  for(const item of guns)assert(wh.move(g,{id:item.id}));
  assert.equal(wh.count(s,'gun'),2);
  g.useNearby();
  assert.doesNotMatch(elements.panel.innerHTML,/已携带|已存入仓库/);
  make('gun');
  assert.equal(s.bag.gun,1);
  assert.equal(wh.count(s,'gun'),2);
  assert.doesNotMatch(elements.panel.innerHTML,/飞刀/);
});

test('knives come in a stack at the smithy',t=>{
  const {g,s,click,elements,make}=station('smithy',t);
  s.learned.push('furnace','knife');
  wh.seed(s,{iron:20,wood:12});
  g.useNearby();
  click('craft:knife');
  assert.match(elements.panel.innerHTML,/飞刀 ×6/);
  assert.match(elements.panel.innerHTML,/每次投出消耗 1 把/);
  t.mock.method(Inventory,'rollQuality',()=>2);
  make('knife');make('knife');
  assert.equal(s.bag.knife,12);
  assert.deepEqual(g.pack().items.filter(i=>i.k==='knife').map(i=>i.n),[12])
});

test('crafting another magic book does not require storing the first one',t=>{
  const {g,s,make}=station('enchant',t);
  s.learned.push('book','magicBook');
  wh.seed(s,{book:6,herb:12});
  g.useNearby();
  make('magicBook');make('magicBook');
  assert.equal(s.bag.magicBook,2);
  assert.equal(g.pack().items.filter(i=>i.k==='magicBook').length,2)
});

test('dynamic lighting defaults on and toggles the local preference while visiting',()=>{
  const {g,s,ui,button,click}=station('smithy');
  const saved=[];
  g.save=()=>saved.push(s.dynamicLighting);
  g.guest=true;g.s={...s};
  ui.open('settings');
  assert(button('dynamicLighting').includes('aria-pressed="true"'));
  click('dynamicLighting');
  assert(button('dynamicLighting').includes('aria-pressed="false"'));
  assert.equal(g.s.dynamicLighting,true);
  click('dynamicLighting');
  assert.deepEqual(saved,[false,true])
});

test('combat settings default to full camera shake and persist independently',()=>{
  const {g,s,ui,button,click,elements}=station('smithy');
  delete s.shake;delete s.reduceFlash;
  const saved=[];
  g.save=()=>saved.push([s.shake,!!s.reduceFlash]);
  ui.open('settings');
  const levels=[0,30,60,100];
  const check=(level,flash)=>{
    for(const n of levels)assert(button('shake:'+n).includes('aria-pressed="'+(n===level)+'"'));
    assert(button('reduceFlash').includes('aria-pressed="'+flash+'"'));
    assert(elements.panel.innerHTML.includes('减少闪光 · '+(flash?'开':'关')))
  };
  check(100,false);
  click('reduceFlash');check(100,true);
  for(const n of levels){
    click('shake:'+n);check(n,true);
    assert.deepEqual(saved.at(-1),[n,true])
  }
  click('reduceFlash');check(100,false);
  assert.equal(saved.length,6);
  assert.deepEqual(saved.at(-1),[100,false])
});

test('display mode gives mouse and touch instructions, then names the item to collect',t=>{
  const touch={matches:false};
  global.matchMedia=()=>touch;
  global.Mini={draw(){}};
  global.Net={state:{requests:[],visits:[]}};
  t.after(()=>{delete global.matchMedia;delete global.Mini;delete global.Net});
  t.mock.method(Skins,'draw',()=>{});
  const {g,s,ui,fire,elements}=station('smithy');
  const bindings={},actions={},build={};
  let mounts=0;
  elements.hotbar={
    set innerHTML(html){
      mounts++;
      assert.doesNotMatch(html,/levelBlock|补平/);
      assert.match(html,/data-go="dropCollectible"[^>]*>丢下 ×1/);
      assert.match(html,/data-go="cancelDisplay"[^>]*>取消/)
    },
    querySelector:selector=>selector==='.bar-bindings'?bindings:selector==='.display-actions'?actions:build
  };
  for(const id of ['boss','hp','en','mana','clock','mini','portrait','sail','tools','prompt','target'])
    elements[id]={hidden:true,style:{},nextElementSibling:{},classList:{toggle(){}},setAttribute(){},removeAttribute(){},
      querySelector:()=>({getContext:()=>({clearRect(){}})})};
  ui.open('settings');
  g.p.x=0;
  assert(g.award({watch:1}));
  const {id}=g.pack().items.find(i=>i.k==='watch');
  assert(g.bagOp({action:'display',k:'watch',id}));
  g.menu('');
  const prompt=()=>{ui.update(.1);return elements.prompt.innerHTML};
  assert.match(prompt(),/左键放置鎏金怀表 · 剩余 1.*右键丢下.*Esc 退出/);
  assert(!actions.hidden);
  touch.matches=true;
  assert.match(prompt(),/点空地放置鎏金怀表.*点取消退出/);
  assert(g.beginWork({x:1,y:0,z:1}));
  assert.match(prompt(),/<kbd>F<\/kbd>.*收回鎏金怀表/);
  touch.matches=false;
  assert.match(prompt(),/<kbd>F<\/kbd>.*收回鎏金怀表/);
  assert(actions.hidden);
  assert(g.useNearby());
  s.raidBelt=['watch','watch','sword',null];
  ui.slot(2);
  assert.equal(g.display.key,'2');
  assert.match(prompt(),/左键放置鎏金怀表/);
  assert.equal(bindings.innerHTML.match(/class="active/g)?.length,1);
  assert.match(bindings.innerHTML,/class="active[^>]*data-go="slot:2"/);
  g.dirty();prompt();
  assert.equal(mounts,1,'inventory updates must preserve the drop and cancel buttons');
  fire('cancelDisplay');
  prompt();assert(!g.display&&actions.hidden);
  fire('slot:1');assert.equal(g.display.key,'1');
  fire('dropCollectible');prompt();
  assert(!g.display&&actions.hidden);
  assert.equal(g.own.bag.watch,0);
  assert.equal(g.groundDrops().at(-1).loot.watch,1);
  assert(g.award({watch:1}));
  ui.slot(1);
  assert(wh.move(g,{id:g.display.id}));
  prompt();assert(!g.display&&actions.hidden,'stale slot selection exits without dropping another copy');
  s.raidBelt[2]='block';ui.slot(3);
  assert.match(prompt(),/左键贴面放置/);assert(!actions.hidden);
  ui.open('bag');ui.open('');assert.equal(g.display.k,'block');
  fire('cancelDisplay');prompt();assert(actions.hidden);

  assert(g.award({watch:1}));
  g.start(require('../maps/01-snowpost.json'));
  ui.slot(1);assert(g.display.dropOnly);
  assert.match(prompt(),/鎏金怀表.*左键攻击.*右键丢下/);
  touch.matches=true;
  assert.match(prompt(),/鎏金怀表.*点下方按钮丢下/);
  assert(!actions.hidden);
  fire('dropCollectible');prompt();
  assert(!g.display&&actions.hidden);
  assert.equal(g.run.drops.at(-1).loot.watch,1)
});

test('armoury counter follows its own resident and transfers the previewed quality once',()=>{
  const {g,s,ui,click,button,elements:{panel}}=station('armsMarket');
  const shop=s.objects.find(o=>o.kind==='armsMarket');
  s.marketSeed=532;s.coins=1000;
  s.friends.push({id:World.herbalist,job:'idle'},{id:2,job:'idle'});
  const general={kind:'market',x:4,z:3,y:0,built:true};
  s.objects.push(general);
  World.markets(s);
  g.action('worker',1,'trade',general.stall);
  g.useNearby();assert.equal(ui.page,'house');
  assert.match(button('worker:0:trade:'+general.stall),/disabled/);
  click('worker:0:trade:'+shop.stall);ui.open('');
  g.useNearby();click('browse');assert.equal(ui.page,'market');
  assert.equal(g.counter.clerk,s.friends[0]);assert.equal(g.counter.station,shop);
  assert(!button('trade:sell'));assert.match(panel.innerHTML,/今日军备/);
  const lot=World.armsShelf(s,shop).find(i=>i.quality>0);assert(lot);
  click('offer:'+lot.k);
  assert.equal(g.counter.item,lot.k);
  assert.match(panel.innerHTML,new RegExp(Inventory.qualityLabel(lot.k,lot)));
  click('buy:'+lot.k);
  const got=g.pack().items.find(i=>i.k===lot.k&&i.quality===lot.quality);
  assert(got);assert.equal(got.durability,Inventory.maxLife(lot));
  assert.equal(s.coins,World.cents(1000-lot.price)/100);
  assert.equal(World.armsShelf(s,shop).find(i=>i.k===lot.k).left,9);
  click('manageClerk');assert.equal(ui.page,'house');assert(!g.counter);
  click('worker:0:trade:'+shop.stall);
  assert(!World.hasTrader(s,shop));assert(World.hasTrader(s,general))
});
