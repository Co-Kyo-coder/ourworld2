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
require('../src/loadout-ui.js');
require('../src/roster.js');
require('../src/ui.js');
const workshopRecipes=['helmet','armor','pass','seed','spore','block'];

function station(kind,t){
  if(t)t.mock.timers.enable({apis:['setTimeout','Date'],now:100000});
  const g=Game.create(),s=g.own;
  g.originalSkin=g.skin;
  if(kind==='cabin')Object.assign(g.p,{x:-3.7,z:-.4});
  else if(kind==='tower')Object.assign(g.p,{x:-7,z:3.2});
  else{
    s.learned.push(kind);
    if(!World.originalRecipes[kind])wh.seed(s,World.recipes[kind]);
    else{
      wh.seed(s,World.originalRecipes[kind]);
      assert(g.award(Object.fromEntries(Object.entries(World.originalRecipes[kind]).map(([k,v])=>[k,v*2]))))
    }
    const factory=kind==='factory';
    if(factory){
      Object.assign(g.p,{x:4,z:3});
      for(const [x,z] of [[6,4],[4,5]]){
        g.interact(g.w.obstacle(x,z));
        g.tick(g.task.duration,{holdWork:true})
      }
      g.p.z=2
    }
    g.tool='hammer';g.build=kind;
    g.work(factory?{x:4,z:4,y:0}:{x:-2,z:1,y:0});
    if(factory)Object.assign(g.p,{x:2,z:4});
    else g.p.x=-.5;
  }
  assert.equal(g.find()?.kind,kind);

  const panel={addEventListener(type,fn){if(type==='input')this.oninput=fn},querySelector:()=>null,querySelectorAll:()=>[],classList:{toggle(){},remove(){}}};
  const buildBar={querySelectorAll:()=>[]};
  const hotbar={querySelector:q=>q==='.build-bar'?buildBar:{}};
  const elements={panel,hotbar,buildBar,craftFlags:{children:[]},veil:{},inSkin:{},inResident:{},inSave:{},toasts:{replaceChildren(){},append(){},children:[]}};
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
    if(kind!=='alchemy')assert(!ids.includes('craft:med'));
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

test('the grass nest panel handles hatching, selection, sleep and empty nest recovery',t=>{
  const {g,s,click,ui,button,elements}=station('grassNest',t);
  const {panel}=elements;
  const o=g.find();
  g.useNearby();
  assert.equal(ui.page,'grassNest');
  assert.match(button('pet:incubate'),/disabled/);
  assert.equal((panel.innerHTML.match(/data-pet="/g)||[]).length,5);
  assert.doesNotMatch(panel.innerHTML,/导入/);
  assert(g.award({petEgg:1}));
  ui.open('grassNest',o);click('pet:incubate');
  assert.match(panel.innerHTML,/孵化中.*30:00/);
  assert(!button('renamePet:1'));
  t.mock.timers.tick(Pets.hatchTime);ui.open('grassNest',o);
  assert.match(panel.innerHTML,/在草窝附近活动/);
  click('renamePet:1');
  assert.match(panel.innerHTML,/aria-label="宠物名字"/);
  elements.residentName={value:'  ',select(){}};
  click('saveName');assert(!s.pets[0].name);
  elements.residentName.value='  小麦  ';click('saveName');
  assert.equal(s.pets[0].name,'小麦');
  click('renamePet:1');elements.residentName.value='青团';click('cancelName');
  assert.equal(s.pets[0].name,'小麦');
  click('pet:follow');assert.equal(s.petFollower,o.petId);
  assert.match(panel.innerHTML,/当前携带 · 小麦/);
  s.minute=1260;ui.open('grassNest',o);
  assert.match(panel.innerHTML,/正在窝里睡觉/);
  click('pet:rest');assert(!s.petFollower);
  Pets.detach(s,o);ui.open('grassNest',o);
  assert.match(button('pet:settle:1'),/button/);
  t.mock.timers.tick(Pets.grace);ui.open('grassNest',o);
  assert.match(panel.innerHTML,/小麦/);
  assert.match(panel.innerHTML,/已离岛/);
  click('pet:settle:1');
  assert.equal(o.petId,1);
  assert.equal(s.pets[0].name,'小麦');
  assert.equal(s.pets.length,1)
});

test('all research stations share the diagram, selected node, legend and inspection pane',t=>{
  global.Maps=require('./routes-fixture.cjs');
  t.after(()=>{delete global.Maps});
  for(const kind of [...Object.keys(World.trees),'tower']){
    const {g,s,ui,click,elements:{panel}}=station(kind);
    if(kind==='accessoryBench'){
      assert(g.award({runShoesPlan:1}));
      assert(g.bagOp({action:'useDiagram',id:s.pack.items.find(i=>i.k==='runShoesPlan').id}))
    }
    if(kind==='factory')s.blueprints.push('sulfur');
    s.coins=12345.67;
    g.useNearby();
    if(ui.page!==kind)click('research:'+kind);
    assert.equal(ui.page,kind);
    assert.match(panel.innerHTML,/<header>.*class="forge-balance".*金币 <b>12,345\.67<\/b>.*<\/header>/,kind);
    for(const name of ['forge-board','forge-map','forge-key','forge-detail','forge-art','forge-copy'])
      assert(panel.innerHTML.includes('class="'+name),kind+' '+name);
    assert.equal((panel.innerHTML.match(/<button class="pattern [^>]*aria-pressed="true"/g)||[]).length,1,kind);
    assert.doesNotMatch(panel.innerHTML,/undefined|NaN|skill-tree|surface-research|route-tree/,kind)
  }
});

test('research shows the current balance and the button price without a forecast or shortfall',()=>{
  const {g,s,click,button,elements:{panel}}=station('smithy');
  s.learned.push('furnace','sword');
  s.coins=45.99;
  g.useNearby();
  assert.doesNotMatch(panel.innerHTML,/forge-balance/);
  click('research:smithy');click('pattern:sword');
  assert.match(panel.innerHTML,/金币 <b>45\.99<\/b>/);
  assert.match(panel.innerHTML,/强化至 \+1　20 金币/);
  assert.doesNotMatch(panel.innerHTML,/强化后剩余|还差/);
  click('upgradeRecipe:sword');
  assert.equal(s.coins,25.99);
  assert.match(panel.innerHTML,/金币 <b>25\.99<\/b>/);
  assert.match(panel.innerHTML,/强化至 \+2　26 金币/);
  assert.doesNotMatch(panel.innerHTML,/强化后剩余|还差/);
  assert.match(button('upgradeRecipe:sword'),/disabled/);
  s.forgeLevels.sword=World.maxForgeLevel-1;
  s.coins=World.upgradeCost(s,'sword');
  click('pattern:sword');
  click('upgradeRecipe:sword');
  assert.match(panel.innerHTML,/金币 <b>0<\/b>/);
  assert.match(panel.innerHTML,/已强化至上限/);
});

test('the lighthouse accepts either document first and spends each route cost only once',t=>{
  global.Maps=require('./routes-fixture.cjs');
  t.after(()=>{delete global.Maps});
  const {g,s,ui,button,click,fire,elements:{panel}}=station('tower');
  g.useNearby();assert.equal(ui.page,'tower');
  assert.match(panel.innerHTML,/航线科技树/);
  assert.match(panel.innerHTML,/开通新航线后，商铺立即进货/);
  assert.match(button('chartRoute:weatherLog'),/disabled/);
  wh.seed(s,{weatherLog:1,portLog:1});
  assert(g.award({portLog:1,goldChart:2}));
  g.useNearby();
  click('routeNode:goldChart');assert.match(button('chartRoute:goldChart'),/disabled/);
  fire('chartRoute:goldChart');assert.equal(s.bag.goldChart,2);
  click('routeNode:portLog');assert.equal(s.bag.portLog,1);
  click('chartRoute:portLog');assert(!s.bag.portLog);assert.equal(wh.count(s,'portLog'),1);
  fire('chartRoute:portLog');assert.equal(wh.count(s,'portLog'),1);
  for(const id of World.storyRoutes){click('routeNode:'+id);assert.match(button('chartSail:'+id),/disabled/)}
  click('routeNode:weatherLog');
  click('chartRoute:weatherLog');assert.equal(wh.count(s,'weatherLog'),0);
  for(const id of World.storyRoutes){click('routeNode:'+id);assert.doesNotMatch(button('chartSail:'+id),/disabled/)}
  click('routeNode:atlas');
  assert.match(panel.innerHTML,/远征招募站也能带回第二阶段物资。武器贸易站每天另售 1 件二阶段饰品/);
  click('routeNode:goldChart');
  assert.match(panel.innerHTML,/普通贸易站上架金锭/);
  click('chartRoute:goldChart');fire('chartRoute:goldChart');assert.equal(s.bag.goldChart,1);
  click('routeNode:goldrealm');click('chartSail:goldrealm');assert.equal(ui.page,'sail');
  assert.match(button('destination:'+Maps.findIndex(m=>m.id==='goldrealm')),/aria-pressed="true"/)
});

test('sailing shows a single chart and departs for the selected destination',t=>{
  const {g,ui,actions,button,fire,click,elements:{panel}}=station('cabin');
  global.Maps=require('./routes-fixture.cjs');
  t.after(()=>{delete global.Maps});
  const starts=[];
  g.start=map=>starts.push(map.id);
  g.s.minute=420;
  ui.open('sail');
  function selected(n){
    assert.match(button('destination:'+n),/aria-pressed="true"/);
    assert.deepEqual(actions().filter(id=>id.startsWith('go:')),['go:'+n]);
    assert.deepEqual([...panel.innerHTML.matchAll(/data-preview="(\d+)"/g)].map(m=>Number(m[1])),[n]);
    assert(panel.innerHTML.includes(Maps[n].hint));
    assert(panel.innerHTML.includes('id="destinationWeather">'+World.weather(g.s,Maps[n]).name+'</b>'))
  }
  selected(0);
  assert.deepEqual(actions().filter(id=>id.startsWith('destination:')),Maps.map((_,i)=>'destination:'+i));
  assert.match(panel.innerHTML,/aria-label="阶段 1"[\s\S]*雪松哨站[\s\S]*青苔旧港[\s\S]*aria-label="阶段 2"[\s\S]*落叶林场[\s\S]*风车农庄[\s\S]*白沙渔村/);
  assert.doesNotMatch(panel.innerHTML,/route-threat/);
  assert.match(panel.innerHTML,/关键 NPC · 芽芽.*217，170.*必定出现/);
  click('destination:1');selected(1);
  assert.doesNotMatch(panel.innerHTML,/关键 NPC/);
  fire('go:0');fire('destination:200');selected(1);
  assert.deepEqual(starts,[]);
  click('friends');click('priority:3');
  ui.open('sail');selected(1);
  click('go:1');assert.deepEqual(starts,[Maps[1].id]);
  assert.deepEqual(g.s.cleared,[]);
  for(const [n,map] of Maps.entries())if(map.stage===2){
    click('destination:'+n);
    if(g.routeAccess(map).lock){
      assert.match(button('go:'+n),/disabled/);
      assert.match(panel.innerHTML,map.id==='goldrealm'?/航线图纸/:/封存航线图/);
      fire('go:'+n);assert(!starts.includes(map.id));
      require('./route-research.cjs')(g,map);click('destination:'+n)
    }
    selected(n);
    assert.match(panel.innerHTML,/敌人生命 \+30%　伤害 \+20%/);
    click('go:'+n);assert.equal(starts.at(-1),map.id)
  }
});

test('the route chart shows local tide creatures only during the warning or storm',t=>{
  global.Maps=require('./routes-fixture.cjs');
  t.after(()=>{delete global.Maps});
  const {g,ui,click,elements:{panel}}=station('cabin');
  ui.open('sail');
  for(const [n,map] of Maps.entries()){
    const local=map.stage>=2?'缝脊猎犬、肉蕊花和抱臂巨躯':'幽帆鳐、鸣灯水母和裂潮螯';
    const setTime=t=>Object.assign(g.s,{day:1+Math.floor(t/1440),minute:t%1440});
    let t=0;
    for(;t<4320;t++)if(World.weather(setTime(t),map).kind==='tideWarning')break;
    assert(t<4320);
    for(const offset of [-1,0,45]){
      setTime(t+offset);click('destination:'+n);
      assert.equal(panel.innerHTML.includes(local),offset>=0,map.id+' '+offset)
    }
  }
});

test('toggling god mode on the route screen refreshes chart locks and underground shortcuts',t=>{
  const before=global.location;
  global.location={protocol:'file:'};
  global.Maps=require('./routes-fixture.cjs');
  t.after(()=>{delete global.Maps;if(before)global.location=before;else delete global.location});
  const {g,ui,button,click,fire,elements:{panel}}=station('cabin',t);
  const n=Maps.findIndex(m=>m.id==='goldrealm');
  ui.open('sail');click('destination:'+n);
  assert.match(button('go:'+n),/disabled/);
  click('godMode');
  assert.doesNotMatch(button('go:'+n),/disabled/);
  assert.match(panel.innerHTML,/临时出航/);
  click('godMode');fire('go:'+n);
  assert(!g.run);assert.match(button('go:'+n),/disabled/);
  click('destination:0');
  assert.equal(button('below:0'),undefined);
  click('godMode');
  assert(button('below:0'));
  click('destination:'+n);click('go:'+n);
  assert.equal(g.w.map.id,'goldrealm');
  assert(!World.diagramKnown(g.own,'goldChart'))
});

test('standalone trial panel pauses combat, covers the roster and supports mixed waves',t=>{
  global.location={protocol:'file:'};
  global.TIDEHAVEN_OFFLINE=true;
  global.Maps=[...require('./routes-fixture.cjs'),require('../maps/offline/trial.json')];
  t.after(()=>{delete global.Maps;delete global.location;delete global.TIDEHAVEN_OFFLINE});
  const {g,ui,actions,button,click,fire,elements:{panel}}=station('cabin',t);
  const i=Maps.length-1;
  ui.open('sail');click('destination:'+i);
  assert.match(panel.innerHTML,/aria-label="离线"[\s\S]*试炼大厅/);
  assert.doesNotMatch(panel.innerHTML,/失败或放弃/);
  click('go:'+i);
  assert(g.run&&!g.godMode);
  ui.open('summoner');assert(!ui.page);
  Object.assign(g.p,{x:24,z:31});
  g.interact();assert.equal(ui.page,'summoner');assert(g.paused);
  const choices=[];
  for(const tab of actions().filter(k=>k.startsWith('monsterTab:'))){
    click(tab);
    choices.push(...actions().filter(k=>k.startsWith('summon:')).map(k=>k.split(':')[1]))
  }
  assert.deepEqual(choices.sort(),Object.keys(Combat.types).sort());
  click('summon:goldLord');
  assert.match(button('summon:warden'),/disabled/);
  click('monsterTab:0');click('summon:crawler');click('summon:crawler');
  assert.match(panel.innerHTML,/场上 3 \/ 12/);
  click('close');assert(!g.paused);
  fire('summon:guard');assert.equal(g.run.c.enemies.length,3);
  g.interact();click('clearMonsters');assert(!g.run.c.enemies.length);
  click('endTrial');assert(!g.run&&!g.paused&&g.w.home)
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

test('the wardrobe downloads the character kit only once per explicit confirmation',t=>{
  const {ui,click,button,fire,elements}=station('cabin',t),downloads=[];
  global.SKIN_KIT='data:application/zip;base64,UEs=';
  t.after(()=>{delete global.SKIN_KIT});
  t.mock.method(document,'createElement',tag=>{
    assert.equal(tag,'a');
    return {click(){downloads.push([this.download,this.href])}}
  });
  ui.open('skins');click('previewLook:lagoon');click('kit');
  assert.match(elements.panel.innerHTML,/要下载角色开发包吗？/);
  assert(button('downloadKit'));assert.deepEqual(downloads,[]);
  click('cancelKit');fire('downloadKit');
  assert.match(button('previewLook:lagoon'),/aria-pressed="true"/);
  click('kit');click('close');fire('downloadKit');
  ui.open('skins');fire('downloadKit');assert.deepEqual(downloads,[]);
  click('kit');click('downloadKit');fire('downloadKit');
  assert.deepEqual(downloads,[['Tidehaven-SkinKit.zip',global.SKIN_KIT]]);
  assert(button('kit')&&!button('downloadKit'))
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

test('the cabin opens management and switches between jobs, rescue and island research',t=>{
  const {g,s,ui,click,fire,actions,button,elements:{panel}}=station('cabin',t);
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
  for(const id of Object.keys(World.recipes))assert(button('pattern:'+id),id);
  click('pattern:factory');assert.match(button('learn:factory'),/disabled/);
  assert.match(panel.innerHTML,/易燃易爆物质妥善存储方案书/);
  fire('learn:factory');assert(!s.learned.includes('factory'));
  click('level:1');click('expand:1');
  assert.equal(s.level,0);
  assert.match(panel.innerHTML,/data-go="level:1"[^>]*><img[^>]*><span>00:05<\/span>/);
  assert.match(panel.innerHTML,/class="forge-detail".*剩余 5 秒/s);
  assert.match(button('confirmExpand:1'),/disabled/);
  assert(!button('expand:1'));
  t.mock.timers.tick(4999);
  fire('confirmExpand:1');assert.equal(s.level,0);
  t.mock.timers.tick(1);
  assert.match(panel.innerHTML,/待确认/);
  assert.equal(s.level,0);
  click('confirmExpand:1');assert.equal(s.level,1);
  wh.seed(s,{blueprint:1});click('pattern:factory');
  assert.match(button('learn:factory'),/disabled/);
  assert.match(button('pattern:factory'),/需要岛屿 3 级/);
  fire('learn:factory');assert.equal(wh.count(s,'blueprint'),1);
  for(const level of [2,3]){
    wh.seed(s,g.expandCost());click('level:'+level);click('expand:'+level);
    t.mock.timers.tick(World.islandLevels[level].duration);click('confirmExpand:'+level)
  }
  click('pattern:factory');click('learn:factory');
  assert(s.learned.includes('factory'));assert.equal(wh.count(s,'blueprint'),0);
  click('management:cabin');click('manage:jobs');assert(button('worker:0:farm'));
  click('research:cabin');click('pattern:factory');click('construct:factory');
  assert.equal(ui.page,'');assert.equal(g.tool,'hammer');assert.equal(g.build,'factory');
  assert.equal(g.buildGroup,'生产')
});

test('the expanding island node and its details count down even with the tree header out of view',t=>{
  const {g,s,ui,click,button,elements}=station('cabin',t);
  mockHUD(t,elements);
  s.level=11;
  wh.seed(s,g.expandCost());
  g.useNearby();click('research:cabin');click('expand:12');
  const {panel}=elements,clock={};
  assert.match(button('level:12'),/aria-describedby="expansionStatus"/);
  assert.match(panel.innerHTML,/data-go="level:12"[^>]*><img[^>]*><span>9:00:00<\/span>/);
  assert.match(panel.innerHTML,/class="forge-detail".*扩建中.*剩余 9 小时/s);
  panel.querySelector=q=>q==='.milestone[aria-describedby="expansionStatus"] span'?clock:null;
  elements.expansionStatus={};
  elements.expansionRemaining={};
  t.mock.timers.tick(1000);ui.update(.1);
  assert.equal(clock.textContent,'8:59:59');
  assert.equal(elements.expansionRemaining.textContent,'剩余 8 小时 59 分钟 59 秒');
  click('pattern:cabin');
  assert.doesNotMatch(panel.innerHTML,/id="expansionRemaining"/);
  delete elements.expansionRemaining;
  t.mock.timers.tick(s.expansionEnd-Date.now()-1);ui.update(.1);
  assert.equal(clock.textContent,'00:01');
  click('level:12');
  assert.match(panel.innerHTML,/class="forge-detail".*剩余 1 秒/s);
  assert.match(button('confirmExpand:12'),/disabled/);
  t.mock.timers.tick(1);
  assert.doesNotMatch(panel.innerHTML,/id="expansionRemaining"|00:00/);
  assert.match(panel.innerHTML,/class="forge-detail".*待确认/s);
  assert.doesNotMatch(button('confirmExpand:12'),/disabled/);
  assert.equal(s.level,11)
});

test('the cabin unlocks the water purifier without a shop and directs the hammer to production',t=>{
  const {g,s,ui,click,button,elements:{panel}}=station('cabin',t);
  g.useNearby();click('research:cabin');click('pattern:waterPurifier');
  assert.match(button('learn:waterPurifier'),/disabled/);
  assert.match(panel.innerHTML,/现实.*3 分钟.*6 分钟.*64 壶.*32 份盐/);
  click('level:1');click('expand:1');
  ui.open('');t.mock.timers.tick(10000);
  assert.equal(s.level,0);
  g.useNearby();assert.match(panel.innerHTML,/请到科技树确认/);
  click('research:cabin');click('confirmExpand:1');
  click('pattern:waterPurifier');click('learn:waterPurifier');
  assert(!World.knows(s,'market'));
  click('construct:waterPurifier');
  assert.equal(g.buildGroup,'生产');assert.equal(g.build,'waterPurifier')
});

test('both worksites unlock at island level four and send the hammer to production',t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:100000});
  for(const k of ['quarry','lumberyard']){
    const {g,s,button,click,ui,elements:{panel,buildBar}}=station('cabin');
    s.level=3;
    wh.seed(s,g.expandCost());
    wh.seed(s,World.skills[k].cost);
    g.useNearby();click('research:cabin');click('pattern:'+k);
    assert.match(button('learn:'+k),/disabled/);
    click('level:4');click('expand:4');
    t.mock.timers.tick(World.islandLevels[4].duration);click('confirmExpand:4');
    click('pattern:'+k);
    const {main,bonuses}=World.worksiteRecipes[k];
    for(const id of [main,...Object.keys(bonuses)])assert(panel.innerHTML.includes(World.db[id]),id);
    click('learn:'+k);click('construct:'+k);
    assert.equal(g.buildGroup,'生产');assert.equal(g.build,k);
    ui.updateHotbar();
    assert(buildBar.innerHTML.includes(World.db[main]+'上限 256 份 · 12.5% 额外收获'));
    ui.open('help');
    assert.match(panel.innerHTML,/主产物存满 256 份.*每产出 1 份主产物，都有 12\.5%/s);
    for(const [id,weight] of Object.entries(bonuses))assert(panel.innerHTML.includes(World.db[id]+' '+weight+'%'),id)
  }
});

test('level seven unlocks the expedition post, loadout station and workshop with no greenhouse prompts',t=>{
  const {g,s,ui,button,click,elements:{panel,buildBar}}=station('cabin',t);
  s.level=6;
  wh.seed(s,g.expandCost());
  wh.seed(s,World.skills.expeditionPost.cost);
  g.useNearby();click('research:cabin');click('pattern:expeditionPost');
  assert.match(button('learn:expeditionPost'),/disabled/);
  assert.match(button('pattern:expeditionPost'),/需要岛屿 7 级/);
  click('level:7');
  for(const id of ['loadoutStation','workshop','expeditionPost'])assert(World.islandLevels[7].nodes[id],id);
  assert.doesNotMatch(panel.innerHTML,/温室|greenhouse/);
  click('expand:7');t.mock.timers.tick(World.islandLevels[7].duration);click('confirmExpand:7');
  click('pattern:expeditionPost');
  assert.match(panel.innerHTML,/1 名居民驻扎.*3 小时.*8 批/);
  click('learn:expeditionPost');click('construct:expeditionPost');
  assert.equal(g.buildGroup,'生产');assert.equal(g.build,'expeditionPost');
  ui.updateHotbar();
  assert.match(buildBar.innerHTML,/2×2 格 · 驻扎 1 人 · 每 3 小时远征一次 · 上限 8 批/);
  ui.open('help');
  assert.doesNotMatch(panel.innerHTML,/温室|greenhouse/);
  assert.match(panel.innerHTML,/远征招募站<\/strong>　岛屿 7 级.*离线也计时.*存满 8 批物资后暂停/);
  assert.match(panel.innerHTML,/灯塔已开放阶段.*稀有及以上.*概率减半.*不会带回专属物品/);
  assert.match(panel.innerHTML,/合成饰品.*两件指定饰品.*暗器大师.*成功撤离后.*致命毒刀带.*不需要开通黄金乡/);
});

test('the loadout panel follows gun, shotgun and bow ammunition and moves only the selected quantity',t=>{
  const {g,s,ui,click,actions,elements:{panel}}=station('loadoutStation',t);
  wh.seed(s,{rifle:1,shotgun:1,bow:1,shell:6,giltShell:3,ammo:10,giltRound:4,armorRound:5,stoneArrow:8,blastArrow:2});
  g.useNearby();assert.equal(ui.page,'loadoutStation');
  for(const group of Loadout.groups)assert(actions().includes('fit:group:'+group));
  const list=()=>panel.innerHTML.split('class="fit-list">')[1].split('</section>')[0];
  assert.match(panel.innerHTML,/选取适配弹药/);
  click('fit:equip');
  assert.equal(Inventory.mounted(s.pack,'main').k,'rifle');
  assert.match(list(),/穿甲弹.*鎏金弹.*简易弹丸/s);
  assert.doesNotMatch(list(),/霰弹|石箭/);
  click('fit:count:one');click('fit:count:more');click('fit:carry');
  assert.equal(s.bag.armorRound,2);assert.equal(wh.count(s,'armorRound'),3);
  click('fit:group:weapon');click('fit:slot:sling');click('fit:equip');
  assert.equal(Inventory.mounted(s.pack,'sling').k,'shotgun');
  assert.match(list(),/鎏金霰弹.*简易霰弹子弹/s);
  assert.doesNotMatch(list(),/弹丸|穿甲弹|石箭/);
  click('fit:carry');assert.equal(s.bag.giltShell,3);
  click('fit:ammo:rifle');assert.doesNotMatch(list(),/霰弹/);
  click('fit:group:weapon');click('fit:ammo:bow');
  assert.match(list(),/高爆箭.*石箭/s);assert.doesNotMatch(list(),/弹丸|霰弹/);
  click('fit:ammo:all');assert.match(list(),/简易弹丸/);
  assert(Inventory.valid(s.pack,s.bag))
});

test('the loadout panel buys from a staffed arms market and reserves free shortcuts for medicine',t=>{
  const {g,s,ui,click,button,elements:{panel}}=station('loadoutStation',t);
  const shelf=wh.seed(s,{med:1,elixir:2});
  shelf.grid.items.find(i=>i.k==='med').durability=19;
  const shop={kind:'armsMarket',x:4,z:1,y:0,built:true};
  s.objects.push(shop);s.coins=0;s.marketSeed=9;s.raidBelt[2]='seed';
  g.useNearby();click('fit:source:market');assert.match(panel.innerHTML,/暂无店员/);
  s.friends.push({id:s.queue.shift(),job:'trade'});
  click('fit:source:market');assert.match(button('fit:equip'),/disabled/);
  s.coins=1000;click('fit:source:market');
  const lot=World.marketOffers(s,shop).find(l=>World.weapons.includes(l.k));
  click('fit:equip');
  assert.equal(Inventory.mounted(s.pack,'main').k,lot.k);
  assert.equal(World.cents(s.coins),100000-World.cents(lot.price));
  click('fit:group:aid');click('fit:source:store');
  click('fit:bind');
  assert.equal(s.raidBelt[2],'seed');assert.equal(s.raidBelt[3],'med');
  assert.equal(g.salveItem(s.raidCopies.med).durability,19);
  click('fit:bind');assert.equal(s.raidExtra[0],'elixir');
  assert.equal(s.bag.elixir,2);assert(Inventory.valid(s.pack,s.bag));
  click('close');assert.equal(ui.page,'')
});

test('the cabin shows a live return timer, pending cargo and pauses for a vacant or full expedition post',t=>{
  const {g,s,ui,button,click,elements}=station('cabin',t);
  mockHUD(t,elements);
  const {panel}=elements,post={kind:'expeditionPost',built:true,x:0,z:3,y:0};
  s.objects.push(post);
  g.changed(true);
  Object.assign(g.p,{x:post.x,z:post.z-1.5});
  g.useNearby();assert.equal(ui.page,'house');
  assert.match(panel.innerHTML,/还没有常住岛民.*远征招募站空岗时暂停远征/);
  ui.open('');
  s.friends.push({id:World.herbalist,job:'idle'},{id:2,job:'idle'});
  g.changed(true);g.useNearby();
  const job=i=>'worker:'+i+':expeditionPost:'+post.site;
  assert.match(button(job(0)),/focus-post/);
  assert.match(panel.innerHTML,/远征招募站.*空岗 · 暂停远征，请安排 1 人驻扎.*待领取 0\/8 批/);
  click(job(0));assert.match(button(job(1)),/disabled/);
  assert.match(panel.innerHTML,/驻扎 · .*距返程 3 小时/);
  const end=panel.innerHTML.match(/data-return-at="(\d+)"/)[1],timer={dataset:{returnAt:end}};
  panel.querySelectorAll=q=>q==='[data-return-at]'?[timer]:[];
  t.mock.timers.tick(World.expeditionInterval/2);ui.update(.1);
  assert.equal(timer.textContent,'距返程 1 小时 30 分钟');
  panel.querySelectorAll=()=>[];
  click(job(0));assert.doesNotMatch(panel.innerHTML,/data-return-at/);
  t.mock.timers.tick(World.expeditionInterval);click(job(1));
  assert.match(panel.innerHTML,/驻扎 · .*距返程 1 小时 30 分钟/);
  t.mock.timers.tick(World.expeditionInterval/2);ui.update(.1);
  assert.match(panel.innerHTML,/待领取 1\/8 批 · 到招募站按 F 领取/);
  assert.match(panel.innerHTML,/<details class="post-cargo" open><summary>物资清单/);
  t.mock.timers.tick(World.expeditionInterval*8);ui.update(.1);
  assert.match(panel.innerHTML,/已满，暂停远征.*待领取 8\/8 批/);
  assert.match(panel.innerHTML,/<details class="post-cargo"><summary>物资清单/);
  assert.doesNotMatch(panel.innerHTML,/data-return-at|undefined|NaN/);
  for(const [k,n] of Object.entries(World.siteState(post).goods))assert(panel.innerHTML.includes(World.db[k]+' ×'+n),k);
});

test('an empty worksite focuses that post and its worker can move without affecting a matching stall ID',t=>{
  const {g,s,ui,click,button,actions,elements}=station('cabin',t);
  mockHUD(t,elements);
  const [shop,other,site]=['market','quarry','quarry'].map((kind,i)=>({kind,x:-6+i*3,z:3,y:0,built:true}));
  s.objects.push(shop,other,site);
  s.friends.push({id:World.herbalist,job:'idle'},{id:2,job:'idle'});
  g.changed(true);
  g.useNearby();click('manage:rescue');ui.open('');
  Object.assign(g.p,{x:site.x,z:site.z-1.5});
  assert.equal(g.find(),site);g.useNearby();
  assert.equal(ui.page,'house');
  assert.equal(shop.stall,other.site);
  const work=(i,o)=>'worker:'+i+':'+o.kind+':'+o.site;
  assert.match(button(work(0,site)),/focus-post/);
  assert(actions().indexOf(work(0,site))<actions().indexOf(work(0,other)));
  assert(!actions().some(k=>k.endsWith(':quarry')||k.includes('lumberyard')));
  click('worker:1:trade');click(work(0,other));
  assert.equal(World.trader(s,shop),s.friends[1]);
  assert.equal(World.siteWorker(s,other),s.friends[0]);
  assert.match(button(work(1,other)),/disabled/);
  assert.match(button(work(0,other)),/aria-pressed="true"/);
  click(work(0,site));
  assert(!World.siteWorker(s,other));assert.equal(World.siteWorker(s,site),s.friends[0]);
  assert.doesNotMatch(button(work(1,other)),/disabled/);
  t.mock.timers.tick(World.siteInterval*8);ui.update(.1);
  assert.match(elements.panel.innerHTML,/石材 8\/256/);
  click(work(0,site));assert.equal(s.friends[0].job,'idle');
  assert(!s.friends[0].site);assert.equal(World.trader(s,shop),s.friends[1]);
  assert.deepEqual(World.worksites(s),[other,site])
});

test('the cabin lists each stocked byproduct on a wrapping line, hiding empty bins',()=>{
  const {g,s,elements:{panel}}=station('cabin');
  const quarry={stone:256,ironOre:14,sulfur:6,magicCrystal:0};
  const yard={wood:171,pineSeed:7,appleSeed:3,bushSeed:2,appleFruit:5,honey:4};
  s.objects.push({kind:'quarry',built:true,x:-5,y:0,z:3,siteStock:quarry},
    {kind:'lumberyard',built:true,x:2,y:0,z:3,siteStock:yard});
  s.friends.push({id:World.herbalist,job:'idle'});
  g.changed(true);g.useNearby();
  const roster=panel.innerHTML.split('class="work-summary roster">')[1].split('</div>')[0];
  assert.match(roster,/石材 256\/256 · 已满<br>/);
  assert.match(roster,/木材 171\/256<br>/);
  for(const [k,n] of Object.entries({...quarry,...yard})){
    if(k==='stone'||k==='wood')continue;
    assert.equal(roster.includes(World.db[k]+' ×'+n),n>0,k)
  }
  assert.doesNotMatch(roster,/undefined|NaN/)
});

test('the resident bubble assigns a built lumberyard and hides missing quarries',()=>{
  const {g,s,ui,click,button,actions}=station('cabin');
  Characters.start(g,0,4,'杏仁','小满');
  const yard={kind:'lumberyard',x:-5,z:3,y:0,built:true};
  s.objects.push(yard);g.changed(true);
  Object.assign(g.p,{x:0,z:1});g.tick(.05,{});
  g.useNearby();assert.equal(ui.page,'meet');click('pickJob');
  const job='worker:0:lumberyard:'+yard.site;
  assert(button(job));assert(!actions().some(k=>k.includes('quarry')));
  click(job);
  assert.equal(ui.page,'');assert.equal(World.siteWorker(s,yard),s.friends[0]);
  ui.open('house');assert.match(button(job),/aria-pressed="true"/);
  click('worker:0:farm');assert.equal(s.friends[0].job,'farm');
  assert(!World.siteWorker(s,yard))
});

test('each island facility appears once on its research row with the matching level preview',()=>{
  const {g,click,actions,button,elements:{panel}}=station('cabin');
  g.useNearby();click('research:cabin');
  assert.match(panel.innerHTML,/class="forge-map" style="--rows:9"/);
  const position=go=>button(go).match(/left:([\d.]+)%;top:([\d.]+)%/);
  const expected=['pattern:cabin'];
  const occupied=new Set();
  for(const [level,row] of World.islandLevels.entries()){
    click('level:'+level);
    const ids=Object.keys(row.nodes);
    expected.push(...ids.map(id=>'pattern:'+id));
    if(ids.length)assert(panel.innerHTML.includes('可研究「'+ids.map(id=>World.db[id]).join('、')+'」'));
    else assert.doesNotMatch(panel.innerHTML,/可研究「/);
    const [,x,y]=position('level:'+level);
    for(const id of level?ids:['cabin',...ids]){
      const [pos,left,top]=position('pattern:'+id);
      assert.equal(top,y,id);
      assert(+left>+x&&+left<100,id);
      assert(!occupied.has(pos),id);occupied.add(pos)
    }
  }
  assert.deepEqual(actions().filter(id=>id.startsWith('pattern:')),expected)
});

test('specialist stalls link back to the general market even before their island level',()=>{
  const {g,click,button,elements:{panel}}=station('cabin');
  g.useNearby();click('research:cabin');
  for(const [id,level] of [['foodMarket',2],['armsMarket',3],['supplyMarket',6]]){
    click('pattern:'+id);
    assert.match(button('pattern:'+id),new RegExp('需要岛屿 '+level+' 级'));
    assert(panel.innerHTML.includes('查看前置 · '+World.db.market));
    click('island:market');
    assert.match(button('pattern:market'),/aria-pressed="true"/)
  }
});

test('jumping to an island prerequisite reveals the new row without resetting the board on refresh',()=>{
  const {g,click,actions,button,elements:{panel}}=station('cabin');
  g.useNearby();click('research:cabin');click('pattern:supplyMarket');
  const movements=[];
  panel.querySelector=selector=>{
    if(selector==='.island-tree .forge-board')return {scrollTop:310,scrollTo:(x,y)=>movements.push(y)};
    if(selector==='.island-tree .pattern[aria-pressed="true"]'){
      const go=actions().find(k=>k.startsWith('pattern:')&&button(k).includes('aria-pressed="true"'));
      return {dataset:{go},scrollIntoView:()=>movements.push(go)}
    }
    return null
  };
  click('island:market');
  click('pattern:market');
  assert.deepEqual(movements,[310,'pattern:market',310])
});

test('the large cabin is reached from island level five or the hammer',t=>{
  const {g,s,ui,click,fire,button,elements:{panel}}=station('cabin',t);
  g.useNearby();click('research:cabin');
  assert.match(button('pattern:largeCabin'),/大木屋 · 需要岛屿 5 级/);
  click('pattern:cabin');
  assert(button('construct:cabin'));assert(!button('learn:cabin'));
  click('level:0');assert.doesNotMatch(panel.innerHTML,/可研究「[^」]*大木屋/);
  wh.seed(s,World.skills.largeCabin.cost);
  for(let i=1;i<=5;i++){
    wh.seed(s,g.expandCost());
    if(i===5){
      ui.open('');fire('build');fire('buildGroup:建筑');fire('build:largeCabin');
      assert.equal(ui.page,'cabin');assert.match(button('pattern:largeCabin'),/aria-pressed="true"/)
    }else click('pattern:largeCabin');
    assert.match(button('learn:largeCabin'),/disabled/);
    assert.match(panel.innerHTML,/data-go="level:5"[^>]*>岛屿 5 级/);
    assert.match(panel.innerHTML,new RegExp('data-go="level:'+i+'"[^>]*>查看下一次扩建'));
    fire('learn:largeCabin');assert(!World.knows(s,'largeCabin'));
    click('level:'+i);
    if(i===5)assert.match(panel.innerHTML,/可研究「[^」]*大木屋/);
    click('expand:'+i);t.mock.timers.tick(World.islandLevels[i].duration);
    click('confirmExpand:'+i);assert.equal(s.level,i)
  }
  click('island:largeCabin');assert.match(panel.innerHTML,/9×7 格.*工作台/);
  assert.doesNotMatch(panel.innerHTML,/查看前置 · 木屋|查看下一次扩建/);
  click('learn:largeCabin');click('construct:largeCabin');
  assert.equal(g.build,'largeCabin');assert.equal(g.buildGroup,'建筑');
  // Keep just the new house and supplies, then approach the desk on foot.
  s.objects=[];s.plots={};wh.seed(s,World.recipes.largeCabin);wh.seed(s,World.skills.chair.cost);
  Object.assign(g.p,{x:6,z:4});g.changed(true);
  assert(g.work({x:6,z:0,y:0}));
  g.select(s.weapon);
  g.tick(1.6,{z:-1});g.useNearby();
  assert.equal(ui.page,'house');assert.match(panel.innerHTML,/<h1>大木屋<\/h1>/);
  click('research:cabin');click('pattern:chair');click('learn:chair');
  assert(World.knows(s,'chair'));
  click('management:cabin');assert.equal(ui.page,'house');
  assert.doesNotMatch(panel.innerHTML,/重建木屋|undefined|NaN/)
});

test('all twelve cabin expansions have distinct nodes, reachable costs and natural land totals',t=>{
  const {g,s,click,button,elements:{panel}}=station('cabin',t);
  g.useNearby();click('research:cabin');
  const positions=new Set();
  for(let level=0;level<=12;level++){
    if(level)wh.seed(s,g.expandCost());
    click('level:'+level);
    const pos=button('level:'+level).match(/left:([\d.]+)%;top:([\d.]+)%/);
    assert(pos&&+pos[1]>0&&+pos[1]<100&&+pos[2]>0&&+pos[2]<100);
    positions.add(pos[0]);
    assert.doesNotMatch(panel.innerHTML,/Infinity|NaN|undefined|「」/);
    if(level){
      click('expand:'+level);
      t.mock.timers.tick(World.islandLevels[level].duration);
      assert.equal(s.level,level-1);
      click('confirmExpand:'+level)
    }
    assert.equal(s.level,level);
    assert(panel.innerHTML.includes('天然陆地 '+g.w.tiles.length+' 格'))
  }
  assert.equal(positions.size,13);
  assert(!button('level:13')&&!button('expand:12'))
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
  assert.match(panel.innerHTML,/6 开垦，X 浇水/);
  let message;g.notice=t=>message=t;
  g.action('learn','chair');
  assert.match(message,/按 5 建造/);
  s.belt=[...Inventory.home];
  ui.open('help');
  assert.match(panel.innerHTML,/按 8 建造/);
  assert.match(panel.innerHTML,/6 开垦，7 浇水.*出征格 3、4/);
  assert.doesNotMatch(panel.innerHTML,/undefined 播种|再按换种/)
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
  assert.match(menu(),/data-go="rotatePlacement"/);fire('rotatePlacement');
  assert.equal(g.buildTurn,1);assert.match(menu(),/90°<\/span>/);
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
  assert.deepEqual(g.run.drops.map(d=>d.loot),[{herb:5},{med:1}]);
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
  assert.match(panel.innerHTML,/这罐药膏/);
  assert(!g.run.drops.length&&!g.container);
  click('advance');
  assert.equal(ui.page,'');
  assert(npc.used&&!npc.grid&&!g.run.loot.brassKey);
  assert.deepEqual(g.run.drops.map(d=>d.loot),[{brassKey:1},{med:1}]);
  const carried=g.run.pack;
  g.run.pack=Inventory.insert(Inventory.empty('none'),{core:6}).pack;
  g.useNearby();assert(g.container.nearby);assert.equal(g.run.drops.length,2);
  assert.match(panel.innerHTML,/附近物资/);assert.doesNotMatch(panel.innerHTML,/pack:pickupPack/);
  const take=()=>g.takeLoot({...g.container.grid.items[0],key:g.container.key,rev:g.container.rev,quick:true});
  assert(!take());assert.equal(g.run.drops.length,2);
  g.run.pack=carried;
  assert(take());assert(take());
  assert.equal(g.run.loot.brassKey,1);assert.equal(g.run.loot.med,1);
  assert(!g.container&&!g.run.drops.length);
  g.useNearby();ui.advanceTalk();ui.advanceTalk();
  assert(!g.talk&&!g.run.drops.length)
});

for(const [kind,root,products] of [
  ['smithy','furnace',['iron','charcoal']],
  ['enchant','book',['book']],
  ['alchemy','elixir',['med','elixir']]
]){
  test(kind+' opens on production, with technology beside it, from F',t=>{
    const {g,s,ui,click,tabs,research,recipes,make,elements:{panel}}=station(kind,t);
    wh.seed(s,World.skills[root].cost);
    for(const id of products)wh.seed(s,World.plans[id]);
    g.useNearby();
    assert.deepEqual(recipes(),new Set(kind==='alchemy'?['med']:[]));
    if(kind==='alchemy'){
      click('craft:med');
      assert.match(panel.innerHTML,/每罐 100 点药量.*每秒消耗 15 点/);
      assert.doesNotMatch(panel.innerHTML,/耐久 100/);
    }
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

test('the mill offers flour, soy milk and pressing, and batches wheat from the bag and warehouse',t=>{
  const {g,s,click,button,recipes,elements:{panel}}=station('mill',t);
  assert.equal(g.interaction(g.find()).icon,'mill');
  g.useNearby();
  assert.deepEqual(recipes(),new Set(['flour','soyMilk','soyMeal']));
  assert.match(button('make:flour'),/disabled/);
  assert(g.award({wheat:1}));
  wh.seed(s,{wheat:2});
  click('craft:flour');click('batches:max');
  assert.match(panel.innerHTML,/研磨 ×3/);
  assert.match(panel.innerHTML,/小麦<b>3 \/ 3/);
  click('make:flour');
  assert.equal(World.available(s,'wheat'),0);
  assert.equal(s.orders[0].n,3);
  assert.match(panel.innerHTML,/making-tool wheat/);
  t.mock.timers.tick(3*World.batchTime.flour);
  click('collectAll');
  assert.equal(s.bag.flour,3);
  assert.equal(s.orders.length,0)
});

test('the mill updates soy milk availability and its batch limit when a purifier fills',t=>{
  const {g,s,ui,click,button,elements}=station('mill',t);
  mockHUD(t,elements);
  const tank={kind:'waterPurifier',x:0,z:3,y:0,built:true,waterSince:Date.now(),saltPhase:0};
  s.objects.push(tank);
  wh.seed(s,{soybean:4});
  g.useNearby();click('craft:soyMilk');
  assert.match(elements.panel.innerHTML,/清水<b>0 \/ 1/);
  assert.match(button('make:soyMilk'),/disabled/);
  t.mock.timers.tick(2*World.purifierInterval);ui.update(.1);
  assert.doesNotMatch(button('make:soyMilk'),/disabled/);
  assert.match(elements.panel.innerHTML,/含净化器 2 壶/);
  click('batches:max');
  assert.match(elements.panel.innerHTML,/清水<b>2 \/ 2/);
  assert.match(elements.panel.innerHTML,/研磨 ×2/);
  click('make:soyMilk');
  assert.equal(s.orders[0].n,2);
  assert.equal(wh.count(s,'soybean'),2);
  assert.equal(World.purifierState(tank).count,0);
  assert.match(button('make:soyMilk'),/disabled/)
});

test('the mill previews both products of pressing and reports the actual batch totals on collection',t=>{
  const {g,s,click,ui,elements:{panel}}=station('mill',t);
  wh.seed(s,{roastedSoybeans:2});
  g.useNearby();g.notice=ui.notice;
  click('craft:soyMeal');click('batches:max');
  assert.match(panel.innerHTML,/豆粕 ×2.*食用油 ×2/);
  assert.match(panel.innerHTML,/榨油 ×2/);
  click('make:soyMeal');
  assert.match(panel.innerHTML,/豆粕 ×2　食用油 ×2/);
  t.mock.timers.tick(2*World.batchTime.soyMeal);
  click('collectAll');
  assert.match(panel.innerHTML,/已收取 豆粕 ×2　食用油 ×2/);
  assert.equal(s.bag.soyMeal,2);assert.equal(s.bag.cookingOil,2)
});

test('the level-six furnace links to the level-four blast furnace and opens both casting recipes',t=>{
  const {g,s,click,button,elements:{panel}}=station('cabin',t);
  wh.seed(s,{goldOre:6,steel:4,core:2,blastPlan:1});
  g.useNearby();click('research:cabin');click('pattern:metallurgy');
  assert.match(button('learn:metallurgy'),/disabled/);
  assert.match(panel.innerHTML,/需要岛屿 6 级/);
  assert.match(panel.innerHTML,/查看前置 · 高炉/);
  click('island:blastFurnace');
  assert.match(button('pattern:blastFurnace'),/需要岛屿 4 级.*aria-pressed="true"/);
  s.level=6;
  click('level:6');click('island:metallurgy');
  assert.match(panel.innerHTML,/查看前置 · 高炉/);
  click('island:blastFurnace');click('learn:blastFurnace');
  click('pattern:metallurgy');click('learn:metallurgy');
  click('construct:metallurgy');
  assert.equal(g.build,'metallurgy');assert.equal(g.buildGroup,'生产');
  wh.seed(s,World.recipes.metallurgy);
  Object.assign(g.p,{x:-.5,z:1});
  assert(g.work({x:-2,z:1,y:0}));
  g.select(s.weapon);
  wh.seed(s,{goldOre:3,charcoal:2,steel:2,magicCrystal:1});
  g.useNearby();
  assert(button('craft:goldIngot')&&button('craft:auricSteel')&&!button('craft:steel'));
  assert(!button('research:metallurgy'));
  click('craft:goldIngot');click('make:goldIngot');
  t.mock.timers.tick(10000);click('collectAll');
  assert.equal(s.bag.goldIngot,1);
  click('craft:auricSteel');click('make:auricSteel');
  t.mock.timers.tick(14000);click('collectAll');
  assert.equal(s.bag.auricSteel,1);assert.equal(s.bag.goldIngot,0);
  assert.doesNotMatch(panel.innerHTML,/NaN|undefined/)
});

test('blast furnace counts ore and plates together, needs charcoal and uses ore first',t=>{
  const {g,s,click,button,elements:{panel}}=station('blastFurnace',t);
  wh.unload(g);
  const shelf=wh.building(s);
  shelf.grid.items=shelf.grid.items.filter(i=>i.k!=='iron');
  wh.seed(s,{ironOre:1});assert(g.award({iron:3}));
  g.useNearby();
  assert.match(button('make:steel'),/disabled/);
  assert(!g.planCraft('steel',1));
  wh.seed(s,{charcoal:3});click('craft:steel');click('batches:max');
  assert.match(panel.innerHTML,/铁矿或铁片<b>4 \/ 4/);
  assert.match(panel.innerHTML,/制作 ×2/);
  click('make:steel');
  assert.equal(s.orders[0].ironPaid,3);
  assert.equal(World.available(s,'ironOre'),0);
  assert.equal(World.available(s,'iron'),0);
  assert.equal(World.available(s,'charcoal'),1);
  t.mock.timers.tick(2*World.batchTime.steel);click('collectAll');
  assert.equal(s.bag.steel,2);
  wh.seed(s,{ironOre:1});assert(g.award({iron:2}));
  g.action('craft','steel');
  assert.equal(World.available(s,'ironOre'),0);
  assert.equal(World.available(s,'iron'),1);
  assert.equal(s.bag.steel,3)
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

test('resident effect status distinguishes an inactive job, a shipment, selling out and a missed day',t=>{
  const {g,s,ui,click,button,actions,elements}=station('market');
  const {panel}=elements;
  mockHUD(t,elements);
  s.marketSeed=0;s.coins=1000; // The herbalist receives seeds today and misses tomorrow.
  s.friends.push({id:World.herbalist,job:'idle'});
  g.useNearby();
  assert.match(panel.innerHTML,/草药商 · 未生效/);
  assert.match(panel.innerHTML,/50% 概率上架硝磺草种子/);
  click('worker:0:trade');assert.match(panel.innerHTML,/草药商 · 已生效/);
  ui.open('');g.useNearby();click('browse');
  assert.match(panel.innerHTML,/硝磺草种子已上架/);
  const offers=()=>actions().filter(id=>id.startsWith('offer:'));
  assert.equal(offers().length,8);
  const limit=World.shelf(s).find(i=>i.k==='sulfurSeed').limit;
  click('offer:sulfurSeed');
  for(let i=0;i<limit;i++)click('buy:sulfurSeed');
  assert.match(panel.innerHTML,/硝磺草种子已售罄/);
  assert.match(button('buy:sulfurSeed'),/disabled/);
  s.day++;ui.update(.05);
  assert.equal(offers().length,8);
  assert.deepEqual(offers(),World.shelf(s).map(o=>'offer:'+o.k));
  assert.match(panel.innerHTML,/硝磺草种子今日未到货/);
  assert(!button('offer:sulfurSeed'))
});

test('unattended markets lead to work assignments, then show the manager and live quotes',()=>{
  const {g,s,ui,click,button,elements:{panel}}=station('market');
  s.marketSeed=2845; // This opening shelf includes iron for the insufficient coins check.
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


test('nurse pin materials show full salve jars only',()=>{
  const {g,s,click,button,elements:{panel}}=station('accessoryBench');
  assert(g.award({nursePinPlan:1}));
  assert(g.bagOp({action:'useDiagram',id:s.pack.items.find(i=>i.k==='nursePinPlan').id}));
  wh.seed(s,{iron:3,herb:4});
  const jars=s.pack.items.filter(i=>i.k==='med');
  jars[0].durability=99;jars[1].durability=1;
  g.useNearby();click('craft:nursePin');
  assert.match(panel.innerHTML,/满罐药膏<b>1 \/ 2<\/b>/);
  assert.match(button('make:nursePin'),/disabled/);
  wh.seed(s,{med:1});click('craft:nursePin');
  assert.match(panel.innerHTML,/满罐药膏<b>2 \/ 2<\/b>/);
  assert.doesNotMatch(button('make:nursePin'),/disabled/)
});

test('the market quotes the next salve jar and totals all remaining doses by jar',()=>{
  const {g,s,click,elements:{panel}}=station('market');
  s.friends.push({id:World.herbalist,job:'trade'});
  const jars=s.pack.items.filter(i=>i.k==='med');
  jars[1].durability=25;
  jars[2].durability=51;
  World.markets(s);g.useNearby();click('browse');click('trade:sell');click('offer:med');
  const {unit}=World.quote(s,'med');
  const total=jars.reduce((sum,i)=>sum+World.cents(World.saleValue(unit,i)),0)/100;
  assert(panel.innerHTML.includes('满罐 '+unit+' 金'));
  assert(panel.innerHTML.includes('这罐收购价 <b>'+World.saleValue(unit,jars[1])+' 金币'));
  assert(panel.innerHTML.includes('全卖 +'+total));
  assert.match(panel.innerHTML,/药量 25\/100/);
  click('sell:med');
  assert.equal(s.coins,World.saleValue(unit,jars[1]));
  assert.match(panel.innerHTML,/药量 51\/100/);
  click('sellAll:med');
  assert.equal(s.coins,total);
  assert.match(panel.innerHTML,/满罐收购价/);
});

for(const [k,piece] of [['coralBream','条'],['octopus','只'],['swimmingCrab','只']])
test('the market quotes the least valuable catch first and pays individual prices for '+k,()=>{
  const {g,s,click,elements:{panel}}=station('market');
  s.friends.push({id:World.herbalist,job:'trade'});
  const fish=[.9,.1,.5].map(n=>Fish.roll(()=>n,k));
  for(const i of fish)assert(g.award({[k]:1},{},false,i));
  World.markets(s);g.useNearby();click('browse');click('trade:sell');click('offer:'+k);
  const {unit}=World.quote(s,k),price=i=>World.saleValue(unit,i);
  const total=fish.reduce((sum,i)=>sum+World.cents(price(i)),0)/100;
  assert(panel.innerHTML.includes(Fish.size(fish[1])));
  if(k==='swimmingCrab')assert.match(panel.innerHTML,/甲宽/);
  assert(panel.innerHTML.includes('卖 1 '+piece));
  assert(panel.innerHTML.includes('这'+piece+'收购价 <b>'+price(fish[1])+' 金币'));
  assert(panel.innerHTML.includes('全卖 +'+total));
  click('sell:'+k);
  assert.equal(s.coins,price(fish[1]));assert(panel.innerHTML.includes(Fish.size(fish[2])));
  click('sellAll:'+k);
  assert.equal(s.coins,total);assert.equal(s.bag[k],0)
});

test('market quote searches separate collectibles and seafood from recipe parts',()=>{
  const {g,s,click,actions,elements}=station('market');
  s.friends.push({id:World.herbalist,job:'trade'});
  World.markets(s);g.useNearby();click('browse');click('trade:quotes');
  const {panel}=elements;
  const target=elements.findQuote={id:'findQuote',value:'工艺品',focus(){},setSelectionRange(){}};
  panel.querySelector=q=>q==='.lots'?{}:null;
  panel.oninput({target});
  const offers=()=>actions().filter(k=>k.startsWith('offer:')).map(k=>k.slice(6)).sort();
  assert.deepEqual(offers(),[...World.collectibles].sort());
  assert(!actions().includes('offer:ingot'));
  click('offer:vase');assert.match(panel.innerHTML,/工艺品 · 基准价 85 金币/);
  assert.match(panel.innerHTML,/class="trade-detail[^]*?第 1 阶段 · 稀有[^]*?<span>工艺品<\/span>/);
  for(const term of ['海鲜','渔获','鱼获']){
    target.value=term;panel.oninput({target});
    assert.deepEqual(offers(),Object.keys(Fish.species).sort())
  }
  target.value='甲壳类';panel.oninput({target});
  assert.deepEqual(offers(),['lobster','prawn','swimmingCrab']);
  target.value='机械材料';panel.oninput({target});
  assert(offers().includes('scrap')&&offers().includes('wire')&&!offers().includes('vase'));
  target.value='铁片';panel.oninput({target});assert.deepEqual(offers(),['iron'])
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

test('collector research takes one iron and crafting takes one wood and eight iron without steel',t=>{
  const {g,s,click,button,elements,recipes}=station('smithy',t);
  wh.unload(g);
  const shelf=wh.building(s);
  shelf.grid.items=shelf.grid.items.filter(i=>i.k!=='iron'&&i.k!=='wood');
  assert.equal(World.available(s,'steel'),0);
  g.useNearby();click('research:smithy');click('pattern:collector');
  assert.deepEqual(World.parents('collector'),[]);
  assert.deepEqual(World.skills.collector.cost,{iron:1});
  assert.match(elements.panel.innerHTML,/起始工艺/);
  assert.match(elements.panel.innerHTML,/铁片 0\/1/);
  assert.doesNotMatch(elements.panel.innerHTML,/精钢可在高炉/);
  assert.match(button('learn:collector'),/disabled/);
  g.action('learn','collector');assert(!World.knows(s,'collector'));
  const before={...s.bag};
  wh.seed(s,{iron:1});click('pattern:collector');click('learn:collector');
  assert.deepEqual(s.learned,['smithy','collector']);
  assert(World.validSkills(s.learned));assert.equal(wh.count(s,'iron'),0);
  assert.deepEqual(s.bag,before);
  assert.doesNotMatch(elements.panel.innerHTML,/精钢可在高炉/);
  click('production:smithy');assert(recipes().has('collector'));
  assert.deepEqual(World.plans.collector,{wood:1,iron:8});
  wh.seed(s,{wood:1,iron:7});click('craft:collector');
  assert.match(button('make:collector'),/disabled/);
  assert(!g.planCraft('collector',1));
  wh.seed(s,{iron:1});click('craft:collector');click('make:collector');
  assert.equal(World.available(s,'iron'),0);
  assert.equal(World.available(s,'wood'),0);
  t.mock.timers.tick(World.batchTime.collector);click('collect:0');
  assert.equal(World.available(s,'collector'),1)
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
  nodes([...roots,'猎弓','弩']);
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
  assert.match(html(),/武器标签[^]*?近战[^]*?冷兵器[^]*?双手[^]*?长刀/);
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

test('iron and steel armour follow two independent branches and need cotton',t=>{
  const {g,s,click,button,recipes,elements:{panel},make}=station('smithy',t);
  wh.unload(g); // Leave room in the pack for all four pieces.
  wh.seed(s,{iron:30,steel:18,stone:5});
  g.useNearby();click('research:smithy');
  assert(!button('route:防具'));
  click('learn:furnace');click('route:防具');
  assert.match(panel.innerHTML,/棉花种子/);
  assert(!button('pattern:steelHelmet')&&!button('pattern:steelArmor'));
  const ids=['ironHelmet','steelHelmet','ironArmor','steelArmor'];
  for(const k of ids){
    assert.equal(World.recipeStation(k),'smithy');
    assert(World.recipeLock(s,k));
    click('pattern:'+k);
    assert(panel.innerHTML.includes('基础减伤 '+Inventory.spec[k].defense+' 点'));
    assert(panel.innerHTML.includes('基础耐久 '+Inventory.spec[k].maxDurability));
    assert.match(panel.innerHTML,/随机品质/);
    click('learn:'+k);assert(!World.recipeLock(s,k));
    assert(button('upgradeRecipe:'+k));
    if(k==='ironHelmet')assert(!button('pattern:steelArmor'))
  }
  click('production:smithy');
  for(const k of ids){
    assert(recipes().has(k));
    click('craft:'+k);
    assert.match(panel.innerHTML,/棉花/);assert.match(button('make:'+k),/disabled/);
    assert(!g.planCraft(k,1));
    const cost=World.plans[k];
    assert(cost.cotton>0&&cost[k.startsWith('iron')?'iron':'steel']>0);
    wh.seed(s,{cotton:cost.cotton});
    make(k);
    assert.equal(World.available(s,'cotton'),0);
    assert.equal(s.bag[k],1)
  }
});

test('the smithy exposes second-stage weapons and both armour branches through research',t=>{
  const {g,s,click,button,recipes,elements:{panel}}=station('smithy',t);
  s.level=6;
  s.learned.push('furnace','blastFurnace','stoneArrow','bow','sword','saber','ironHelmet','ironArmor','steelHelmet','steelArmor');
  g.useNearby();click('research:smithy');click('route:二阶段武器');
  assert(!button('pattern:giltSaber'));
  assert(button('pattern:timberAxe')&&button('pattern:windBow')&&button('pattern:reefSpear'));
  click('route:防具');
  assert(button('pattern:reefArmor')&&!button('pattern:giltHelmet'));
  s.learned.push('metallurgy');
  const ids=['reefHelmet','reefArmor','giltHelmet','giltArmor','timberAxe','windBow','reefSpear','giltSaber'];
  const supplies={};
  for(const k of ids)World.add(supplies,World.skills[k].cost);
  wh.seed(s,supplies);
  for(const k of ids){
    if(k==='timberAxe')click('route:二阶段武器');
    click('pattern:'+k);
    assert(panel.innerHTML.includes(World.db[k]));
    assert.doesNotMatch(panel.innerHTML,/undefined|NaN/);
    click('learn:'+k);
    assert(World.canForge(k)&&World.knows(s,k)&&button('upgradeRecipe:'+k))
  }
  click('production:smithy');
  for(const k of ids){
    assert(recipes().has(k));
    click('craft:'+k);
    for(const id of Object.keys(World.plans[k]))assert(panel.innerHTML.includes(World.db[id]),id)
  }
});

test('armour grades stay hidden until completion, then survive batch collection',t=>{
  const {g,s,ui,click,elements:{panel}}=station('smithy',t);
  s.learned.push('furnace','ironHelmet','ironArmor');
  s.coins=50;wh.seed(s,{iron:40,cotton:16});
  g.useNearby();g.notice=ui.notice;
  click('research:smithy');click('route:防具');click('pattern:ironHelmet');
  click('upgradeRecipe:ironHelmet');
  assert.equal(s.coins,30);assert.equal(World.forgeLevel(s,'ironHelmet'),1);
  assert.equal(World.forgeLevel(s,'ironArmor'),0);
  click('production:smithy');click('craft:ironHelmet');
  assert.match(panel.innerHTML,/配方 \+1 · 每件独立抽取品质/);
  assert.match(panel.innerHTML,/传说<br>1\.5%/);
  assert.doesNotMatch(panel.innerHTML,/class="item-name"[^>]+>铁头盔/);
  assert.doesNotMatch(panel.innerHTML,/腐蚀涂层/);
  const rolls=[0,4,3],levels=[];
  t.mock.method(Inventory,'rollQuality',(random,level)=>{levels.push(level);return rolls.shift()});
  click('batches:more');click('make:ironHelmet');
  click('craft:ironArmor');click('make:ironArmor');
  assert.deepEqual(levels,[1,1,0]);
  const queue=()=>panel.innerHTML.split('class="order-list"').at(-1);
  assert.match(queue(),/制作中/);assert.match(queue(),/排队中/);
  assert.doesNotMatch(queue(),/传说|普通|史诗/);
  t.mock.timers.tick(2*World.craftTime(s,'ironHelmet'));
  assert.match(queue(),/传说 ×1/);assert.match(queue(),/普通 ×1/);
  assert.doesNotMatch(queue(),/史诗/);
  t.mock.timers.tick(World.craftTime(s,'ironArmor'));
  assert.match(queue(),/史诗 ×1/);
  click('collectAll');
  assert.match(panel.innerHTML,/已收取 铁头盔 ×2 · 普通 ×1、传说 ×1/);
  assert.match(panel.innerHTML,/已收取 铁甲 ×1 · 史诗 ×1/);
  assert.deepEqual(g.saleItems('ironHelmet').map(i=>i.quality),[0,4]);
  const body=g.saleItems('ironArmor')[0];assert.equal(body.quality,3);
  assert.equal(body.durability,Inventory.maxLife(body))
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

test('factory unlocks and produces both second-stage cartridge families and their guns',t=>{
  const {g,s,click,button,recipes,make,elements:{panel}}=station('factory',t);
  s.level=6;
  s.blueprints.push('sulfur');
  s.learned.push('blastFurnace','furnace','powder','ammo','gun','carbine');
  const items=['giltRound','giltPistol','patrolRifle','giltShell','reefShotgun'];
  const study={};
  for(const k of ['metallurgy','shotgun',...items])World.add(study,World.skills[k].cost);
  wh.seed(s,study);
  g.useNearby();click('research:factory');
  assert(!button('route:二阶段火器'));
  assert.match(panel.innerHTML,/冶金炉/);
  for(const k of items){
    g.action('learn',k);
    assert(!World.knows(s,k))
  }
  g.action('learn','metallurgy');
  click('pattern:ammo');click('route:二阶段火器');
  assert(!button('pattern:giltShell')&&!button('pattern:patrolRifle')&&!button('pattern:giltPistol'));
  function learn(k){
    click('pattern:'+k);
    assert(panel.innerHTML.includes(World.db[k]));
    assert.doesNotMatch(panel.innerHTML,/undefined|NaN/);
    click('learn:'+k);
    assert(World.knows(s,k))
  }
  learn('giltRound');learn('patrolRifle');learn('giltPistol');
  assert(!button('pattern:giltShell'));
  assert(g.award({shellPlan:1}));
  assert(g.bagOp({action:'useDiagram',id:s.pack.items.find(i=>i.k==='shellPlan').id}));
  click('pattern:giltRound');learn('giltShell');
  assert(!button('pattern:reefShotgun'));
  click('route:火器');learn('shotgun');click('route:二阶段火器');learn('reefShotgun');
  click('production:factory');
  for(const k of items){
    assert(recipes().has(k));
    assert(World.plans[k].auricSteel);
    wh.seed(s,World.plans[k]);
    make(k);
    assert.equal(World.available(s,'auricSteel'),0);
    assert.equal(s.bag[k],World.count[k]||1,k);
    if(World.armory[k]){
      assert(World.canForge(k));
      assert(wh.move(g,{id:g.pack().items.find(i=>i.k===k).id}))
    }
  }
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
  for(const k of ['slime','haste','wisp','sentinel','mend','barrier','refresh']){
    click('pattern:'+k);assert(!button('learn:'+k));assert.doesNotMatch(elements.panel.innerHTML,/<path |NaN|undefined/)
  }
  click('route:法器与攻击');
  for(const k of ['frost','lightning','gust']){
    click('pattern:'+k);assert(!button('learn:'+k));assert.match(elements.panel.innerHTML,/已通过卷轴直接学会/)
  }
});

for(const [kind,root,children] of [['gym','vitality',['focus','endurance']],['alchemy','elixir',['poisonPotion','vigor','stoneSkin']]]){
  test(kind+' hides successors until its root is learned',()=>{
    const {g,s,click,actions,elements}=station(kind);
    if(kind==='gym')s.coins=20;
    wh.seed(s,World.skills[root].cost);
    g.useNearby();if(kind==='alchemy')click('research:alchemy');
    const nodes=()=>actions().filter(k=>k.startsWith('pattern:')).map(k=>k.slice(8));
    assert.deepEqual(nodes(),[root]);
    assert.doesNotMatch(elements.panel.innerHTML,/<path /);
    click('learn:'+root);assert.deepEqual(nodes(),[root,...children]);
    assert.equal(elements.panel.innerHTML.match(/<path class="lit"/g).length,children.length);
    for(const id of children){
      click('pattern:'+id);
      assert(elements.panel.innerHTML.includes(World.skills[id].effect));
      assert(actions().includes('learn:'+id))
    }
  })
}

test('gym previews each new limit, charges materials and coins, and stops at level 10',()=>{
  const {g,s,click,button,elements:{panel}}=station('gym');
  wh.seed(s,{turnip:1,stone:2,herb:2,wood:1});
  g.useNearby();
  assert.match(button('learn:vitality'),/disabled/);
  assert.match(panel.innerHTML,/金币不足/);
  s.coins=80;
  click('pattern:vitality');click('learn:vitality');
  assert.match(panel.innerHTML,/强身 1\/10/);
  assert.match(panel.innerHTML,/升至 2 级　40 金币/);
  assert.match(button('learn:vitality'),/disabled/);
  click('pattern:focus');click('learn:focus');
  assert.equal(s.coins,40);
  assert.match(panel.innerHTML,/凝神 1\/10/);
  assert.match(panel.innerHTML,/心心草 0\/4/);
  assert.match(button('learn:focus'),/disabled/);
  wh.seed(s,{herb:4,wood:2});
  click('pattern:focus');click('learn:focus');
  assert.equal(g.p.mana,120);
  assert.equal(s.coins,0);
  assert.match(panel.innerHTML,/当前上限 <b>120<\/b> → <b class="gym-next">130<\/b>/);
  s.gymLevels.focus=10;click('pattern:focus');
  assert.match(panel.innerHTML,/凝神 10\/10 · 已满级/);
  assert(!button('learn:focus'));
  assert.doesNotMatch(panel.innerHTML,/升至 11 级|undefined|NaN/);
  assert.doesNotMatch(panel.innerHTML,/臂力|吐纳|pattern:stamina|pattern:strength/);
  assert.match(panel.innerHTML,/已点亮 2 \/ 3/)
});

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

test('both workshops offer the terrain gun first, then each finish independently',()=>{
  for(const built of [false,true]){
    const {g,s,ui,click,fire,actions,button,elements:{panel,buildBar}}=station(built?'workshop':'cabin');
    const workshop=g.w.objects.find(o=>o.kind==='workshop'&&!!o.built===built);
    assert(workshop);
    if(!built)assert(World.buildLock(s,'workshop'),'building research is separate from using the original workshop');
    wh.seed(s,{iron:3,stone:4,wood:4,block:2});
    Object.assign(g.p,{x:workshop.x,z:workshop.z+World.size.workshop[1]/2+.2});
    assert.equal(g.find(),workshop);
    assert.equal(g.interaction(workshop).text,'工坊 · 制作 / 科技树');
    g.useNearby();assert.equal(ui.page,'workshop');
    assert.match(button('research:workshop'),/aria-pressed="true"/);
    assert.deepEqual(actions().filter(k=>k.startsWith('pattern:')),Object.keys(World.trees.workshop.nodes).map(k=>'pattern:'+k));
    click('pattern:surfaceSand');
    assert.match(button('learn:surfaceSand'),/disabled/);
    const before=structuredClone(s);
    fire('learn:surfaceSand');assert.deepEqual(s,before);
    click('pattern:terraform');click('learn:terraform');assert(!button('learn:terraform'));
    click('pattern:surfaceSand');click('learn:surfaceSand');assert(!button('learn:surfaceSand'));
    assert(!World.knows(s,'surfaceStone'));
    click('production:workshop');assert.equal(ui.page,'craft');
    assert.match(panel.innerHTML,/data-mini="workshop"/);
    assert(!actions().some(k=>k.startsWith('craft:')));
    click('research:workshop');click('close');
    ui.slot(9);ui.updateHotbar();assert.equal(g.tool,'terraform');
    assert.equal(buildBar.hidden,false);
    assert.match(buildBar.innerHTML,/data-go="finish:sand" aria-pressed="true"/);
    fire('finish:reset');fire('finish:rock');assert.equal(g.finishType,'reset');
    fire('finish:sand');assert.equal(g.finishType,'sand');
    fire('exitBuild');ui.updateHotbar();assert(buildBar.hidden);
    g.useNearby();assert.equal(ui.page,'workshop')
  }
});

test('the workshop teaches fishing directly and shows the saved rod key in the tree and handbook',()=>{
  const {g,s,ui,click,button,elements:{panel}}=station('cabin');
  g.menu('workshop',g.w.objects.find(o=>o.kind==='workshop'));
  click('pattern:fishingRod');
  assert.match(panel.innerHTML,/左键点击水面抛竿/);
  assert.match(panel.innerHTML,/移动鼠标.*水面上的圆圈套住浮标.*多次点击左键收线/);
  assert(!s.belt.includes('fishingRod'));
  const {wood,iron}=s.bag;
  click('learn:fishingRod');
  assert.equal(s.bag.wood,wood-2);assert.equal(s.bag.iron,iron-1);
  assert(!button('learn:fishingRod'));
  assert(!World.knows(s,'terraform'));assert(!World.knows(s,'shaping'));
  assert.match(panel.innerHTML,/按 9 选鱼竿/);
  click('close');ui.slot(9);assert.equal(g.tool,'fishingRod');
  s.belt.reverse();
  ui.open('help');
  assert.match(panel.innerHTML,/按 6 选鱼竿/);
  assert.match(panel.innerHTML,/圆圈套住浮标/);
  assert.match(panel.innerHTML,/离浮标太远会自动收回鱼钩/);
  assert.doesNotMatch(panel.innerHTML,/挣脱度|距离度/)
});

test('the shaping branch unlocks hammer choices independently from the terrain gun',()=>{
  const {g,s,ui,click,fire,button,elements:{buildBar}}=station('cabin');
  const menu=()=>{ui.updateHotbar();return buildBar.innerHTML};
  ui.slot(8);assert.match(menu(),/buildGroup:塑造/);
  fire('buildGroup:塑造');assert.equal(g.buildGroup,'');
  g.menu('workshop',g.w.objects.find(o=>o.kind==='workshop'));
  for(const k of ['shapeFull','shapeStairs','shapeSlab']){
    click('pattern:'+k);assert.match(button('learn:'+k),/disabled/)
  }
  click('pattern:shaping');click('learn:shaping');
  click('pattern:shapeStairs');click('learn:shapeStairs');click('close');
  assert(!World.knows(s,'terraform'));assert(!s.belt.includes('terraform'));
  ui.slot(8);fire('buildGroup:塑造');
  assert.equal(g.buildGroup,'塑造');
  assert.match(menu(),/build:stairs/);assert.match(menu(),/build:slab/);assert.match(menu(),/build:full/);
  fire('build:slab');assert.equal(g.build,null);
  fire('build:stairs');assert.equal(g.build,'stairs');
  assert.match(menu(),/build:stairs" aria-pressed="true"/);
  fire('build');assert(!g.build);assert.match(menu(),/buildGroup:塑造/);
  fire('exitBuild');menu();assert(buildBar.hidden)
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

test('the alchemy table explains where to get missing water and limits batches by jugs',t=>{
  const {g,s,click,button,elements:{panel}}=station('alchemy',t);
  s.learned.push('elixir');wh.seed(s,{turnip:10,herb:5});
  g.useNearby();click('craft:elixir');
  assert.match(panel.innerHTML,/清水.*海水净化器.*食品售货铺/);
  assert.match(button('make:elixir'),/disabled/);
  wh.seed(s,{waterJug:2});click('craft:elixir');
  assert.doesNotMatch(panel.innerHTML,/海水净化器/);
  click('make:elixir');assert.equal(wh.count(s,'waterJug'),1)
});

test('an open alchemy table refreshes its water count and maximum batches from the purifier alone',t=>{
  const {g,s,ui,click,button,elements}=station('alchemy',t);
  mockHUD(t,elements);
  const tank={kind:'waterPurifier',x:0,z:3,y:0,built:true,waterSince:Date.now(),saltPhase:0};
  s.objects.push(tank);s.learned.push('elixir');
  wh.seed(s,{turnip:10,herb:5});
  g.useNearby();click('craft:elixir');
  const panel=elements.panel;
  t.mock.timers.tick(World.purifierInterval-1);ui.update(.1);
  assert.match(panel.innerHTML,/清水<b>0 \/ 1/);
  assert.match(button('make:elixir'),/disabled/);
  t.mock.timers.tick(1);ui.update(.1);
  assert.match(panel.innerHTML,/清水<b>1 \/ 1/);
  assert.doesNotMatch(button('make:elixir'),/disabled/);
  t.mock.timers.tick(2*World.purifierInterval);ui.update(.1);
  assert.match(panel.innerHTML,/随身 0 · 仓库 0 · 海水净化器 3/);
  click('batches:max');
  assert.match(panel.innerHTML,/清水<b>3 \/ 3/);
  assert.match(panel.innerHTML,/制作 ×3/);
  click('make:elixir');
  assert.equal(s.orders[0].n,3);
  assert.equal(World.purifierState(tank).count,0);
  assert.match(button('make:elixir'),/disabled/)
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

test('the god mode switch is only available in standalone settings',t=>{
  const {g,ui,button,click,fire}=station('smithy',t);
  const before=global.location;
  t.after(()=>{if(before)global.location=before;else delete global.location});
  global.location={protocol:'file:'};
  ui.open('settings');
  assert.match(button('godMode'),/aria-pressed="false"/);
  click('godMode');
  assert.equal(g.godMode,true);
  assert.match(button('godMode'),/aria-pressed="true"/);
  click('godMode');
  assert.equal(g.godMode,false);
  ui.open('');
  location.protocol='https:';
  ui.open('settings');
  assert.equal(button('godMode'),undefined);
  fire('godMode');
  assert.equal(g.godMode,false);
  const net=global.Net;
  t.after(()=>{if(net)global.Net=net;else delete global.Net});
  global.Net={standalone:true,state:{online:false}};
  ui.open('');
  ui.open('settings');
  assert.match(button('godMode'),/aria-pressed="false"/);
  click('godMode');
  assert.equal(g.godMode,true);
  global.Net.state.online=true;
  g.tick(1/60,{});
  assert.equal(g.godMode,false)
});

function saveScreen(t){
  const f=station('smithy'),{ui,elements}=f;
  const old={location:global.location,Net:global.Net,PortraitStore:global.PortraitStore};
  const store=new Map([[Game.SAVE,'old island'],['tidehaven.account.v1','identity']]);
  const discarded=[];
  let reloads=0;
  global.Net={state:{room:null},auth:{account:null}};
  global.location={protocol:'file:',reload(){reloads++}};
  global.PortraitStore={discard:art=>discarded.push(art),snapshot:x=>x};
  elements.clearStatus={};
  localStorage.removeItem=k=>store.delete(k);
  t.mock.method(localStorage,'setItem',(k,v)=>store.set(k,v));
  t.after(()=>{
    delete localStorage.removeItem;
    for(const [k,v] of Object.entries(old))if(v===undefined)delete global[k];else global[k]=v
  });
  ui.open('settings');
  return {...f,store,discarded,reloads:()=>reloads}
}

test('guest reset requires confirmation, clears only this save and blocks late autosaves',async t=>{
  const {g,s,ui,click,fire,button,store,elements,discarded,reloads}=saveScreen(t);
  s.appearances.u1={portrait:{image:'local art'}};
  fire('confirmClear');
  click('clearSave');assert.equal(ui.page,'clearSave');
  assert.match(elements.panel.innerHTML,/本机游客存档/);assert(button('save'));
  click('settings');fire('confirmClear');
  assert.equal(store.get(Game.SAVE),'old island');assert.equal(reloads(),0);
  click('clearSave');click('confirmClear');fire('confirmClear');
  await new Promise(setImmediate);
  assert.deepEqual([...store],[['tidehaven.account.v1','identity']]);
  assert.deepEqual(discarded,[s.appearances.u1.portrait]);
  assert.equal(reloads(),1);assert(g.restoring);assert(elements.panel.inert);
  assert.equal(g.save(true),false);assert(!store.has(Game.SAVE))
});

test('clear action rechecks guest, co-op, reconnect and voyage states before committing',t=>{
  const {g,ui,button,fire,click,store}=saveScreen(t);
  for(const [obj,key] of [[g,'run'],[g,'peer'],[g,'guest'],[g,'reconnect'],[Net.state,'room']]){
    click('clearSave');
    const old=obj[key];obj[key]={};
    fire('confirmClear');
    ui.open('settings');assert.match(button('clearSave'),/disabled/);
    fire('clearSave');assert.equal(ui.page,'settings');
    obj[key]=old;ui.open('settings')
  }
  assert(!g.restoring);assert.equal(store.get(Game.SAVE),'old island')
});

test('a rejected local reset leaves the island usable and its portraits intact',async t=>{
  const {g,click,elements,store,discarded,reloads}=saveScreen(t);
  localStorage.removeItem=()=>{throw Error('blocked')};
  click('clearSave');click('confirmClear');await new Promise(setImmediate);
  assert(!g.restoring&&!elements.panel.inert);assert.equal(reloads(),0);
  assert.equal(store.get(Game.SAVE),'old island');assert.deepEqual(discarded,[]);
  assert.match(elements.clearStatus.textContent,/未能清空/);assert(g.save())
});

test('account reset commits a fresh playable island, never deleting the guest save on failure or success',async t=>{
  const {g,click,elements,store,discarded,reloads}=saveScreen(t);
  let calls=0;
  Net.auth.account={label:'甲<&乙'};
  g.profile={message:'已同步',replace:async island=>{
    calls++;assert(g.restoring);
    const fresh=Game.decode(structuredClone(island));
    assert.equal(fresh.day,1);assert.equal(fresh.level,0);assert.equal(fresh.playerId,null);
    assert(!fresh.story);assert.deepEqual(fresh.appearances,{});assert(!fresh.learned.length);
    return calls===2
  }};
  click('clearSave');assert.match(elements.panel.innerHTML,/甲&lt;&amp;乙.*云存档/);
  click('confirmClear');await new Promise(setImmediate);
  assert(!g.restoring&&!elements.panel.inert);assert.equal(reloads(),0);
  assert.match(elements.clearStatus.textContent,/未能确认/);
  click('confirmClear');await new Promise(setImmediate);
  assert.equal(calls,2);assert.equal(reloads(),1);
  assert.equal(store.get(Game.SAVE),'old island');assert.deepEqual(discarded,[])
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

test('music and effect levels persist separately, with a single preview at the new level',t=>{
  const original=global.Sound,events=[],saves=[];
  global.Sound={levels:(fx,music)=>events.push([fx,music]),set:on=>events.push(on),play:id=>events.push(id)};
  t.after(()=>{global.Sound=original});
  const {g,s,ui,button,click,fire}=station('cabin');
  assert.deepEqual(events,[[100,100]]);
  g.save=()=>saves.push(structuredClone(g.homeSnapshot()));
  ui.open('settings');
  function check(fx,music){
    for(const [key,value] of [['effectsVolume',fx],['musicVolume',music]])
      for(const n of [0,25,50,75,100])
        assert(button(key+':'+n).includes('aria-pressed="'+(n===value)+'"'));
  }
  check(100,100);events.length=0;
  click('musicVolume:0');click('effectsVolume:50');check(50,0);
  click('effectsVolume:0');click('audio');click('effectsVolume:25');click('musicVolume:75');click('audio');
  fire('musicVolume:110');fire('effectsVolume:-1');
  check(25,75);
  assert.deepEqual(events,[[100,0],[50,0],'click',[0,0],false,[25,0],[25,75],true]);
  assert.equal(saves.length,7);
  const restored=Game.decode(saves.at(-1));
  assert.deepEqual([restored.audio,restored.effectsVolume,restored.musicVolume],[true,25,75]);
  g.own=restored;Interface(g);
  assert.deepEqual(events.at(-1),[25,75])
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

function mockHUD(t,elements){
  global.Mini={draw(){}};
  global.Net={state:{requests:[],visits:[]}};
  t.after(()=>{delete global.matchMedia;delete global.Mini;delete global.Net});
  t.mock.method(Skins,'draw',()=>{});
  for(const id of ['boss','hp','en','mana','clock','mini','portrait','sail','tools','prompt','target'])
    elements[id]={hidden:true,style:{},nextElementSibling:{},classList:{toggle(){}},setAttribute(){},removeAttribute(){},
      querySelector:()=>({getContext:()=>({clearRect(){}})})}
}

test('the purifier flag updates salt separately from water and keeps the cycle progress',t=>{
  const {g,ui,elements}=station('cabin',t);
  mockHUD(t,elements);
  global.innerWidth=1280;global.innerHeight=720;
  t.after(()=>{delete global.innerWidth;delete global.innerHeight});
  const flag={dataset:{},style:{},lastElementChild:{style:{}},setAttribute(k,v){this[k]=v}};
  elements.craftFlags.children.push(flag);
  const tank={kind:'waterPurifier',x:.4,y:.5,waterSince:Date.now(),saltPhase:0};
  g.view.craftSigns=[tank];
  t.mock.timers.tick(2.5*World.purifierInterval);
  ui.update(.1);
  assert.match(flag.innerHTML,/src="waterJug">2.*src="salt">1/);
  World.drainPurifier(tank,0,Date.now(),1);
  ui.update(.1);
  assert.match(flag.innerHTML,/src="waterJug">2.*src="salt">0/);
  assert.match(flag['aria-label'],/清水 2 壶.*盐 0 份/);
  assert.equal(flag.lastElementChild.style.transform,'scaleX(0.5)');
  t.mock.timers.tick(World.purifierCapacity*World.purifierInterval);
  ui.update(.1);
  assert.match(flag.innerHTML,/src="waterJug">64.*src="salt">31/);
  assert.equal(flag.className,'craft-flag ready')
});

test('fishing cues change with the phase and leave the water clear of prompts and meters',t=>{
  const touch={matches:false};
  global.matchMedia=()=>touch;
  const {g,ui,elements}=station('cabin');
  mockHUD(t,elements);
  const status=()=>{ui.update(.1);return elements.target.innerHTML};
  g.action('learn','fishingRod');g.select('fishingRod');
  assert.match(status(),/左键点击水面抛竿/);
  assert.match(elements.prompt.innerHTML,/<kbd>F<\/kbd>/);
  g.fishing={phase:'waiting'};
  assert.match(status(),/等鱼上钩.*右键或 Esc/);
  assert.equal(elements.prompt.innerHTML,'');
  g.fishing.phase='hooked';
  assert.match(status(),/圈住浮标.*多次点击/);
  assert.doesNotMatch(status(),/挣脱|距离|progress|meter|%/);
  assert.equal(elements.prompt.innerHTML,'');
  touch.matches=true;
  assert.match(status(),/多次点按浮标收线/);
  ui.open('help');
  assert.match(elements.panel.innerHTML,/点水面抛竿.*直接多次点按浮标收线/)
});

test('the salve progress display shows actual doses left and can stop without wasting the rest',t=>{
  const {g,ui,fire,elements}=station('smithy',t);
  mockHUD(t,elements);
  const parts={img:{dataset:{}},strong:{},i:{style:{}},b:{}};
  elements.itemUse={hidden:true,querySelector:key=>parts[key]};
  const jar=g.salveItem();
  jar.durability=55;g.p.hp=g.p.maxHp-30;
  ui.open('bag');assert(g.inputLocked);
  g.heal();
  g.tick(1,{});ui.update(.1);
  assert.equal(ui.page,'');assert(!g.inputLocked);
  assert(!elements.itemUse.hidden);
  assert.match(parts.strong.textContent,/药量 40\/100.*1\.0 秒/);
  assert.equal(parts.i.style.transform,'scaleX(0.5)');
  assert.match(parts.b.textContent,/停止/);
  fire('stopUse');ui.update(.1);
  assert(elements.itemUse.hidden);
  assert.equal(g.salveItem().durability,40);
  ui.open('help');
  assert.match(elements.panel.innerHTML,/用药和维修.*半速移动.*不能攻击、跳跃或翻滚/);
  assert.match(elements.panel.innerHTML,/按 Esc 或点击进度条可停止，受击也会中断/);
});

test('F expands the sign in the HUD and leaves readable directions in the journal',t=>{
  const {g,ui,elements}=station('smithy',t);
  mockHUD(t,elements);
  g.start(require('../maps/01-snowpost.json'));
  const o=g.w.objects.find(o=>o.kind==='sign'&&o.name==='白帆湾地面站');
  Object.assign(g.p,{x:o.x,y:o.y,z:o.z});
  const prompt=()=>{ui.update(.1);return elements.prompt.innerHTML};
  assert.match(prompt(),/查看 · 白帆湾地面站/);
  g.useNearby();
  assert(!ui.page&&!g.inputLocked&&prompt().includes(o.text));
  assert.match(prompt(),/收起/);
  g.useNearby();assert(!prompt().includes(o.text));
  g.useNearby();assert(prompt().includes(o.text));
  g.p.x+=4;assert(!prompt().includes(o.text));
  g.p.x-=4;assert(!prompt().includes(o.text));
  g.useNearby();assert(prompt().includes(o.text));
  g.interruptMenu();assert(!prompt().includes(o.text));
  ui.open('journal');assert(elements.panel.innerHTML.includes(o.name+'<br>'+o.text.replaceAll('\n','<br>')));
  ui.open('');
  const radio=g.w.objects.find(o=>o.grant==='well');
  Object.assign(g.p,{x:radio.x,y:radio.y,z:radio.z});
  g.useNearby();assert.equal(ui.page,'search');
  assert(elements.panel.innerHTML.includes(radio.text))
});

test('display mode gives mouse and touch instructions, then names the item to collect',t=>{
  const touch={matches:false};
  global.matchMedia=()=>touch;
  const {g,s,ui,fire,elements}=station('smithy');
  mockHUD(t,elements);
  const bindings={},actions={},parts={'.bar-bindings':bindings,'.display-actions':actions,'.build-bar':{},'.spell-bar':{}};
  let mounts=0;
  elements.hotbar={
    set innerHTML(html){
      mounts++;
      assert.doesNotMatch(html,/levelBlock|补平/);
      assert.match(html,/data-go="dropCollectible"[^>]*>丢下 ×1/);
      assert.match(html,/data-go="cancelDisplay"[^>]*>取消/)
    },
    querySelector:selector=>parts[selector]
  };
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
  s.raidBelt=['waist','sling','watch','watch'];
  ui.slot(4);
  assert.equal(g.display.key,'4');
  assert.match(prompt(),/左键放置鎏金怀表/);
  assert.equal(bindings.innerHTML.match(/class="active/g)?.length,1);
  assert.match(bindings.innerHTML,/class="active[^>]*data-go="slot:4"/);
  g.dirty();prompt();
  assert.equal(mounts,1,'inventory updates must preserve the drop and cancel buttons');
  fire('cancelDisplay');
  prompt();assert(!g.display&&actions.hidden);
  fire('slot:3');assert.equal(g.display.key,'3');
  fire('dropCollectible');prompt();
  assert(!g.display&&actions.hidden);
  assert.equal(g.own.bag.watch,0);
  assert.equal(g.groundDrops().at(-1).loot.watch,1);
  assert(g.award({watch:1}));
  ui.slot(3);
  assert(wh.move(g,{id:g.display.id}));
  prompt();assert(!g.display&&actions.hidden,'stale slot selection exits without dropping another copy');
  s.raidBelt[3]='block';ui.slot(4);
  assert.match(prompt(),/左键贴面放置/);assert(!actions.hidden);
  ui.open('bag');ui.open('');assert.equal(g.display.k,'block');
  fire('cancelDisplay');prompt();assert(actions.hidden);

  assert(g.award({watch:1}));
  g.start(require('../maps/01-snowpost.json'));
  ui.slot(3);assert(g.display.dropOnly);
  assert.match(prompt(),/鎏金怀表.*左键攻击.*右键丢下/);
  touch.matches=true;
  assert.match(prompt(),/鎏金怀表.*点下方按钮丢下/);
  assert(!actions.hidden);
  fire('dropCollectible');prompt();
  assert(!g.display&&actions.hidden);
  assert.equal(g.run.drops.at(-1).loot.watch,1)
});

test('food stall links its clerk to a buy-only counter with ingredients and optional spices',()=>{
  const {g,s,ui,click,button,elements:{panel}}=station('foodMarket');
  const [shop]=World.markets(s);
  s.coins=100;s.friends.push({id:s.queue.pop(),job:'idle'});
  g.useNearby();assert.equal(ui.page,'house');
  click('worker:0:trade');ui.open('');
  g.useNearby();click('browse');assert.equal(ui.page,'market');
  assert.match(panel.innerHTML,/食品售货铺 · 食材与香料/);
  assert(!button('trade:sell')&&!button('trade:quotes'));
  for(const {k} of World.marketOffers(s,shop))assert(button('offer:'+k));
  assert(!button('offer:bread')&&!button('offer:dish')&&!button('offer:strawberryJam'));
  click('offer:egg');
  assert(panel.innerHTML.includes(Inventory.spec.egg.description));
  click('buy:egg');assert.equal(s.bag.egg,1);
  click('offer:garlic');assert.match(panel.innerHTML,/番茄面.*攻击力 \+1%/);
  click('buy:garlic');assert.equal(s.bag.garlic,1);
  assert.match(panel.innerHTML,/今日余量 9 \/ 10 份/);
  assert.doesNotMatch(panel.innerHTML,/上架图纸|草药商/)
});

test('the four counters show new shipments after charting, including the exact catch and shared gold limit',t=>{
  global.Maps=require('./routes-fixture.cjs');
  t.after(()=>{delete global.Maps});
  for(const kind of ['market','armsMarket','supplyMarket','foodMarket']){
    const {g,s,ui,click,button,elements:{panel}}=station(kind);
    s.coins=2000;s.marketSeed=532;
    s.friends.push({id:s.queue.pop(),job:'trade'});
    const [shop]=World.markets(s);
    const browse=()=>{g.useNearby();click('browse');return World.marketOffers(s,shop)};
    wh.seed(s,{weatherLog:1,portLog:1,goldChart:1});
    g.action('chartRoute','weatherLog');
    const initial=browse();
    assert.doesNotMatch(panel.innerHTML,/来货/);
    if(kind==='armsMarket')assert.match(panel.innerHTML,/第 1 阶段 · 今日军备/);
    ui.open('');g.action('chartRoute','portLog');
    const lots=browse();
    assert(lots.length>initial.length,kind);
    if(kind==='armsMarket')assert.match(panel.innerHTML,/第 2 阶段 · 今日军备/);
    else assert(panel.innerHTML.includes(lots.length+' 种'));
    for(const {route,k} of lots.filter(lot=>lot.route)){
      assert(button('offer:'+k));
      assert(panel.innerHTML.includes((route==='story'?'白鸥号':Maps.find(m=>m.id===route).name)+'来货'));
      click('offer:'+k);
      assert.doesNotMatch(panel.innerHTML,/undefined|NaN/);
    }
    if(kind==='armsMarket'){
      const offer=lots.find(l=>l.accessory);
      assert(offer&&offer.limit===1);
      click('offer:'+offer.k);
      assert(panel.innerHTML.includes(World.accessories[offer.k].description));
      if(offer.accessory.affixes.length)assert.match(panel.innerHTML,/附加属性/);
      click('buy:'+offer.k);
      assert.match(button('buy:'+offer.k),/disabled/);
      const item=g.pack().items.find(i=>i.k===offer.k);
      assert.equal(item.quality,offer.accessory.quality);
      assert.deepEqual(item.affixes,offer.accessory.affixes)
    }
    if(kind==='foodMarket'){
      const fish=lots.find(lot=>lot.catch);
      click('offer:'+fish.k);
      assert(panel.innerHTML.includes(Fish.size(fish.catch)));
      assert.match(panel.innerHTML,/渔获每种限购 1 份/);
      click('buy:'+fish.k);
      assert.match(button('buy:'+fish.k),/disabled/);
      const item=s.pack.items.find(i=>i.k===fish.k);
      assert.equal(item.mm,fish.catch.mm);assert.equal(item.g,fish.catch.g)
    }
    if(kind==='market'){
      assert(!button('offer:goldIngot'));
      ui.open('');g.action('chartRoute','goldChart');browse();
      click('offer:goldIngot');
      assert.match(panel.innerHTML,/黄金乡来货/);
      assert.match(panel.innerHTML,/全岛共享库存/);
      click('buy:goldIngot');
      assert.match(panel.innerHTML,/今日余量 2 \/ 3 锭/);
      assert.equal(s.bag.goldIngot,1)
    }
  }
});

test('armoury counter follows its own resident and transfers the previewed quality once',()=>{
  const {g,s,ui,click,fire,button,elements:{panel}}=station('armsMarket');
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
  assert(!button('trade:sell')&&!button('trade:quotes'));assert.match(panel.innerHTML,/今日军备/);
  const lot=World.armsShelf(s,shop).find(i=>World.weapons.includes(i.k)&&i.quality>0);assert(lot);
  click('offer:'+lot.k);
  assert.equal(g.counter.item,lot.k);
  assert.match(panel.innerHTML,new RegExp(Inventory.qualityLabel(lot.k,lot)));
  click('buy:'+lot.k);
  const got=g.pack().items.find(i=>i.k===lot.k&&i.quality===lot.quality);
  assert(got);assert.equal(got.durability,Inventory.maxLife(lot));
  assert.equal(s.coins,World.cents(1000-lot.price)/100);
  assert.equal(World.armsShelf(s,shop).find(i=>i.k===lot.k).left,lot.limit-1);
  assert.match(panel.innerHTML,/每款装备 2～3 件/);
  assert(panel.innerHTML.includes('今日余量 '+(lot.limit-1)+' / '+lot.limit+' 件'));
  const piece=World.armsShelf(s,shop).find(i=>Inventory.gearSlot(i.k));
  click('offer:'+piece.k);
  assert(panel.innerHTML.includes(Inventory.qualityLabel(piece.k,piece)+'<br>减伤 '+Inventory.pieceDefense(piece)+' 点'));
  assert(panel.innerHTML.includes('耐久 '+Inventory.maxLife(piece)+'/'+Inventory.maxLife(piece)));
  click('buy:'+piece.k);
  const bought=g.saleItems(piece.k)[0];
  assert.equal(bought.quality,piece.quality);
  assert.equal(bought.durability,Inventory.maxLife(piece));
  const spare=piece.quality===4?1:4;
  fire('trade:sell');assert(button('buy:'+piece.k));
  click('manageClerk');assert.equal(ui.page,'house');assert(!g.counter);
  click('worker:0:trade:'+shop.stall);
  assert(!World.hasTrader(s,shop));assert(World.hasTrader(s,general));
  ui.open('');Object.assign(g.p,{x:general.x-1,z:general.z});
  ui.open('market',general);click('trade:sell');
  click('offer:'+lot.k);click('sell:'+lot.k+':'+lot.quality);
  assert(!g.pack().items.some(i=>i.id===got.id));
  assert(g.award({[piece.k]:1},{},false,spare));
  click('offer:'+piece.k);click('saleRank:'+piece.k+':'+piece.quality);
  click('sell:'+piece.k+':'+piece.quality);
  assert.deepEqual(g.saleItems(piece.k).map(i=>i.quality),[spare]);
  click('trade:shelf');assert(button('trade:sell'))
});

require('./hold-input.cjs');
