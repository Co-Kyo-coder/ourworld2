'use strict';
// Exercise the station interaction, panel markup and delegated click handler together.
const assert = require('node:assert/strict');
const {test} = require('node:test');
global.window = global;
global.View = {create:()=>({fx(){},invalidate(){}})};
global.Sound = {play(){},scene(){}};
global.Icons = {url:k=>k};
global.addEventListener=()=>{};
Object.defineProperty(global,'localStorage',{value:{getItem:()=>null,setItem(){}}});
for(const name of ['raster','buildings','skins','world','inventory','vision','combat','game','pack-ui','ui'])require('../src/'+name+'.js');
const workshopRecipes=['helmet','armor','med','pass','seed','spore','block'];

function station(kind){
  const g=Game.create(),s=g.own;
  if(World.tech[kind])s.blueprints.push(World.tech[kind]);
  World.add(s.storage,World.recipes[kind]);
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
  assert.equal(g.find()?.kind,kind);

  const panel={addEventListener(){},querySelectorAll:()=>[],classList:{toggle(){},remove(){}}};
  const elements={panel,veil:{},inSkin:{},inSave:{},toasts:{replaceChildren(){}}};
  let onClick;
  global.document={
    getElementById:id=>elements[id],querySelectorAll:()=>[],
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
    assert(!ids.includes('production:workshop'));
    assert(!ids.includes('craft:ingot'));
    for(const k of workshopRecipes)assert(!ids.includes('craft:'+k),k);
    return new Set(ids.filter(id=>id.startsWith('craft:')).map(id=>id.slice(6)));
  }
  return {g,s,ui,click,fire,tabs,research,recipes,actions,button,elements};
}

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
  assert(!g.useNearby());assert.equal(g.run.drops.length,2);
  g.run.pack=carried;
  g.useNearby();g.useNearby();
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
  test(kind+' opens on production, with technology beside it, from F and G',()=>{
    const {g,s,ui,click,tabs,research,recipes}=station(kind);
    World.add(s.storage,World.skills[root].cost);
    for(const id of products)World.add(s.storage,World.plans[id]);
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
      click('craft:'+id);
      assert.equal(s.bag[id],before+(World.count[id]||1));
    }
    click('research:'+kind);research();
    ui.open('');g.useNearby();
    assert.deepEqual(recipes(),new Set(products));
    tabs();
    ui.open('');ui.open('craft');
    assert.deepEqual(recipes(),new Set(products));
    tabs();
    click('research:'+kind);research();
    click('production:'+kind);
    click('production:'+(kind==='smithy'?'alchemy':'smithy'));
    assert.equal(recipes().size,0);
    click('production:'+kind);
    assert.deepEqual(recipes(),new Set(products));
  });
}

test('G opens production away from buildings and switches to the built station tree',()=>{
  const {g,ui,click,button,research,recipes}=station('smithy');
  Object.assign(g.p,{x:6,z:0});
  assert.notEqual(g.find()?.kind,'smithy');
  ui.open('craft');
  click('production:smithy');
  assert.deepEqual(recipes(),new Set());
  click('research:smithy');research();
  click('production:smithy');
  click('production:alchemy');
  assert.match(button('research:alchemy'),/\sdisabled\b/);
});

test('learning the short sword unlocks a regular recipe even with a starter sword',()=>{
  const {g,s,click,button,research,recipes,elements}=station('smithy');
  World.add(s.storage,{iron:6,wood:6});
  assert.equal(s.bag.sword,1);
  g.useNearby();
  assert(!recipes().has('sword'));
  click('research:smithy');
  click('pattern:sword');research();
  assert.match(button('learn:sword'),/\sdisabled\b/);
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
  assert.doesNotMatch(elements.panel.innerHTML,/强化短剑|短剑强化|强化至/);
  click('production:smithy');
  assert(recipes().has('sword'));
  click('craft:sword');
  assert.deepEqual(materials(),before.map(n=>n-3));
  assert.equal(s.bag.sword,2);
  assert.equal(s.pack.items.filter(i=>i.k==='sword').length,2);
  assert(!Object.hasOwn(s,'upgrade'));
  assert.doesNotMatch(elements.panel.innerHTML,/强化短剑|短剑强化|强化至/);
});

test('clicking the ready first node lights the preview once and preserves camera yaw',()=>{
  const {g,s,click,button,elements}=station('smithy');
  const frames=[];
  document.createElement=()=>({
    getContext(){return {
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      putImageData:img=>this.pixels=Buffer.from(img.data)
    }}
  });
  elements.swing={width:144,height:120,dataset:{},getContext:()=>({
    clearRect(){},save(){},restore(){},scale(){},drawImage:canvas=>frames.push(canvas.pixels)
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
  s.storage[material]=0;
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

test('F at the workshop does not open production and G defaults to smithing',()=>{
  const {g,ui,recipes}=station('smithy');
  const workshop=g.w.objects.find(o=>o.kind==='workshop');
  if(workshop){
    Object.assign(g.p,{x:workshop.x,z:workshop.z+World.size.workshop[1]/2+.2});
    g.useNearby();
    assert.notEqual(ui.page,'craft');
  }
  ui.open('craft');
  assert.deepEqual(recipes(),new Set());
  ui.open('');g.action('learn','furnace');
  ui.open('craft');
  assert.deepEqual(recipes(),new Set(['iron','charcoal']));
});

test('the factory opens its own ammo list and cannot bypass smithy research',()=>{
  const {g,s,ui,click,recipes}=station('factory');
  g.useNearby();
  assert.deepEqual(recipes(),new Set());
  World.add(s.storage,World.plans.ammo);
  const before=s.bag.ammo;
  g.action('craft','ammo');
  assert.equal(s.bag.ammo,before);
  s.learned.push('furnace','powder','ammo');
  ui.open('');g.useNearby();
  assert.deepEqual(recipes(),new Set(['ammo']));
  click('craft:ammo');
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

test('a weapon diagram reveals research but does not grant a recipe',()=>{
  const {g,s,ui,click,recipes,research,actions}=station('smithy');
  s.learned.push('furnace','blastFurnace');
  s.blueprints.push('blastPlan');
  g.useNearby();
  click('research:smithy');
  assert(!actions().includes('pattern:rapier'));
  ui.open('');
  assert(g.award({rapierPlan:1}));
  World.add(s.storage,World.skills.rapier.cost);
  ui.open('craft');
  assert(!recipes().has('rapier'));
  ui.open('');g.useNearby();
  click('research:smithy');
  click('pattern:rapier');click('learn:rapier');
  research();
  click('production:smithy');
  assert(recipes().has('rapier'));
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

test('weapons can be crafted again while carried or stored and knives come in a stack',()=>{
  const {g,s,ui,click,elements}=station('smithy');
  s.learned.push('furnace','powder','ammo','gun','knife');
  World.add(s.storage,{iron:20,wood:12});
  g.useNearby();
  click('craft:gun');
  const first=g.pack().items.find(i=>i.k==='gun');
  first.durability=4;
  click('craft:gun');
  const guns=g.pack().items.filter(i=>i.k==='gun');
  assert.deepEqual(guns.map(Inventory.durability),[4,Inventory.spec.gun.maxDurability]);
  ui.open('');
  for(const item of guns)assert(g.bagOp({action:'store',id:item.id}));
  assert.equal(s.storage.gun,2);
  g.useNearby();
  assert.doesNotMatch(elements.panel.innerHTML,/已携带|已存入仓库/);
  click('craft:gun');
  assert.equal(s.bag.gun,1);
  assert.equal(s.storage.gun,2);
  assert.match(elements.panel.innerHTML,/飞刀 ×6/);
  assert.match(elements.panel.innerHTML,/每次投出消耗 1 把/);
  click('craft:knife');click('craft:knife');
  assert.equal(s.bag.knife,12);
  assert.deepEqual(g.pack().items.filter(i=>i.k==='knife').map(i=>i.n),[12])
});

test('crafting another magic book does not require storing the first one',()=>{
  const {g,s,click}=station('enchant');
  s.learned.push('book','magicBook');
  World.add(s.storage,{book:2,herb:4});
  g.useNearby();
  click('craft:magicBook');click('craft:magicBook');
  assert.equal(s.bag.magicBook,2);
  assert.equal(g.pack().items.filter(i=>i.k==='magicBook').length,2)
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
  const bindings={},actions={};
  let mounts=0;
  elements.hotbar={
    set innerHTML(html){
      mounts++;
      assert.match(html,/data-go="dropCollectible"[^>]*>丢下 ×1/);
      assert.match(html,/data-go="cancelDisplay"[^>]*>取消/)
    },
    querySelector:selector=>selector==='.bar-bindings'?bindings:actions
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
  assert.match(prompt(),/左键放置鎏金怀表.*右键丢下.*Esc 或 F 取消/);
  assert(!actions.hidden);
  touch.matches=true;
  assert.match(prompt(),/点空地放置鎏金怀表.*F 取消/);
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
  assert(g.bagOp({action:'store',id:g.display.id}));
  prompt();assert(!g.display&&actions.hidden,'stale slot selection exits without dropping another copy');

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
