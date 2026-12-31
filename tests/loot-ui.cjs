'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
global.window=global;
global.addEventListener=()=>{};
global.document={hidden:false};
for(const file of ['raster','attacks','world','inventory','damage','pack-ui'])require('../src/'+file+'.js');
const I=Inventory;
function fixture(goods,manual=false,render=()=>{}){
  const events={},sounds=[],seen=[],ops=[],rings=[];
  global.Sound={play:k=>sounds.push(k)};
  const grid=I.insert(I.empty('box'),goods).pack;
  const pack=I.insert(I.empty(),{wood:3,sword:1}).pack;
  const own={day:1,trade:World.newTrade(1),bag:I.totals(pack),weapon:'unarmed',storage:{},belt:I.home,raidBelt:['waist','sling',null,null],raidExtra:[]};
  const g={pack:()=>pack,own,p:{hp:100},mySkin:{name:'Tester'},run:{loot:{}},
    takeLoot:op=>ops.push(op),bagOp:op=>ops.push(op),container:{key:1,rev:0,name:'开箱',grid,goods,manual}};
  const panel={classList:{contains:()=>true},addEventListener:(n,f)=>events[n]=f,
    querySelector(q){
      if(q==='[data-model]')return null;
      return {style:{setProperty(k,v){rings.push([q,k,v])}},classList:{add(){}},set outerHTML(html){seen.push(html)}}
    }};
  const ui=PackUI(g,panel,{render,notice(){},ico:k=>'['+k+']',btn:(t,cmd,cls,disabled)=>t+' '+cmd+(disabled?' disabled':''),esc:t=>t});
  const click=(i,shiftKey=false,zone='box')=>{
    const dataset={source:zone,object:String(i.id),zone};
    events.click({shiftKey,preventDefault(){},stopPropagation(){},target:{closest:()=>({dataset,closest:()=>({dataset})})}})
  };
  ui.reset();
  return {g,grid,ui,click,seen,sounds,ops,rings,panel,events}
}

test('all items have a display quality and basic resources stay white or green',()=>{
  const ranks=new Set();
  for(const [k,d] of Object.entries(I.spec)){
    const q=I.quality(k);
    assert(q?.name&&q.wait>0&&/^#[a-f0-9]{6}$/i.test(q.color),k);
    ranks.add(I.rank(k))
  }
  assert.equal(ranks.size,5);
  for(const k of ['wood','stone','ironOre','iron','charcoal','block','seed','spore','herb','turnip','sulfur','wire','scrap','powder'])
    assert(I.spec[k].quality<=1,k)
});

test('item details include the combat catalogue traits alongside general tags',()=>{
  assert.deepEqual(Object.keys(World.weaponTags).sort(),[...World.weapons].sort());
  assert.deepEqual(World.weaponTags.sword,['近战','冷兵器','单手','匕首']);
  assert.deepEqual(World.weaponTags.poisonPotion,['远程','炼金','单手','投掷物']);
  for(const k of World.weapons){
    const traits=World.weaponTags[k],tags=I.spec[k].tags;
    const potion=k==='poisonPotion'?['战斗辅助','药品','特殊药品','药水']:[];
    assert.deepEqual(new Set(tags),new Set([...traits,'武器','战斗用品',...potion]),k);
    assert.equal(traits.length,4,k);
    assert.equal(traits[0],World.attacks[k].mode==='melee'?'近战':'远程',k);
    assert.equal(traits[1],k==='poisonPotion'?'炼金':World.casters.includes(k)?'法器':World.armory[k]?.ammo?'热兵器':'冷兵器',k);
    assert(['单手','双手'].includes(traits[2])&&traits[3].trim(),k);
    const {grid,ui,click}=fixture({[k]:1},true);
    ui.search();click(grid.items[0]);
    const group=ui.search().match(/class="item-tags"[^>]*>(.*?)<\/div>/);
    assert(group,k);
    assert.deepEqual([...group[1].matchAll(/<span>(.*?)<\/span>/g)].map(m=>m[1]),tags,k)
  }
  const {grid,ui,click}=fixture({wood:1},true);
  ui.search();click(grid.items[0]);
  assert.match(ui.search(),/aria-label="物品标签"><span>材料<\/span><span>基础材料<\/span>/)
});

test('each stack is revealed once, in grid order, with its own effect and sound',()=>{
  const {ui,grid,seen,sounds,ops,click}=fixture({wood:4,iron:2,core:1,whale:1,watch:1});
  const hidden=ui.search();
  assert.equal(hidden.match(/data-hidden-id=/g).length,5);
  assert(!hidden.includes('data-loot=')&&!hidden.includes('鎏金怀表'));
  click(grid.items[4],true);assert.equal(ops.length,0);
  ui.update(.12);assert.equal(sounds.length,0);
  ui.update(.03);assert.equal(sounds.length,1);
  click(grid.items[0],true);
  assert.equal(ops.length,1);assert.equal(ops[0].n,4);
  ui.reset();
  const reopened=ui.search();
  assert.equal(reopened.match(/data-loot=/g).length,1);
  assert(!reopened.includes('new-find'),'reopening does not replay an already seen effect');
  for(let j=1;j<5;j++){
    const wait=I.qualities[j].wait;
    ui.update(wait-.01);assert.equal(sounds.length,j);
    ui.update(.01);assert.equal(sounds.length,j+1)
  }
  assert.deepEqual(sounds,['reveal0','reveal1','reveal2','reveal3','reveal4']);
  for(const [i,html] of seen.entries()){
    assert(html.includes('data-quality="'+i+'"')&&html.includes('new-find')&&html.includes('find-fx'))
  }
  ui.update(.8);ui.reset();
  const done=ui.search();
  assert(!done.includes('data-hidden-id')&&!done.includes('new-find'));
  click(grid.items[4]);
  const details=ui.search();
  assert.match(details,/data-model="watch"/);assert.match(details,/鎏金怀表<\/strong>\s*<small class="item-grade">第 1 阶段 · 传说/);
  ui.update(1);assert.equal(sounds.length,5)
});

test('the first stack takes its own time, even for a one-item cache or exclusive weapon',()=>{
  const waits=[.15,.24,.36,.52,.74,.98];
  assert.deepEqual(I.qualities.map(q=>q.wait),waits);
  const weapon=World.armory.gun,recipe=weapon.make;
  // No exclusive weapon currently drops. Exercise the same rule as a future drop-only weapon.
  try{
    delete weapon.make;
    for(const [rank,k] of ['wood','iron','core','whale','goldChart','gun'].entries()){
      const {ui,grid,sounds,seen,rings}=fixture({[k]:1});
      assert.equal(I.rank(k,grid.items[0]),rank);
      assert.doesNotMatch(ui.search(),/data-loot=/);
      ui.update(waits[rank]/2);
      assert.deepEqual(rings.at(-1),['[data-hidden-id="1"]','--scanned','50.00%']);
      ui.update(waits[rank]/2-.001);
      assert.equal(sounds.length+seen.length,0);
      ui.update(.001);
      assert.deepEqual(sounds,['reveal'+rank]);
      assert.equal(seen.length,1);
      assert.match(seen[0],new RegExp('data-loot="'+k+'"'));
      ui.update(2);assert.equal(sounds.length,1)
    }
  }finally{weapon.make=recipe}
});

test('a long frame carries its remainder across stacks and the current ring survives closing, hiding and redrawing',()=>{
  const {ui,grid,g,sounds,rings}=fixture({watch:1,wood:1,iron:1,core:1});
  ui.search();ui.update(.37);
  assert.deepEqual(sounds,[]);
  assert.match(ui.search(),/--scanned:50.00%/);
  ui.reset();ui.update(2);
  assert.match(ui.search(),/--scanned:50.00%/);
  try{document.hidden=true;ui.update(2)}finally{document.hidden=false}
  assert.deepEqual(sounds,[]);
  g.container.rev++;
  ui.search();ui.update(.37+.15+.12);
  assert.deepEqual(sounds,['reveal4','reveal0']);
  assert.deepEqual(rings.at(-1),['[data-hidden-id="'+grid.items[2].id+'"]','--scanned','50.00%']);
  ui.update(.12+.36);
  assert.deepEqual(sounds,['reveal4','reveal0','reveal1','reveal2'])
});

test('a rolled accessory uses its own quality, even when it follows a common material',()=>{
  const {ui,grid,sounds}=fixture({wood:1,mageSeal:1});
  Object.assign(grid.items[1],I.rollAccessory('mageSeal',4));
  ui.search();ui.update(.15+.73);assert.deepEqual(sounds,['reveal0']);
  ui.update(.01);assert.deepEqual(sounds,['reveal0','reveal4'])
});

test('different copies of a weapon reveal their own grade, stats and sound',()=>{
  const {ui,grid,click,sounds}=fixture({gun:2});
  const item=grid.items[1];item.quality=4;item.durability=479;
  assert.doesNotMatch(ui.search(),/传说|480/);
  ui.update(.2);ui.update(.68);assert.deepEqual(sounds,['reveal0']);
  ui.update(.01);click(item);
  const details=ui.search();
  assert.deepEqual(sounds,['reveal0','reveal4']);
  assert.match(details,/第 1 阶段 · 传说/);
  assert.match(details,/耐久 479\/480/);
  assert.match(details,/伤害 75/);
  assert.match(details,/基础伤害 \+200% · 耐久上限 \+300%/)
});

test('warehouse refresh checks identity and revision without serializing the shelves',()=>{
  let renders=0;
  const {g,ui}=fixture({},true,()=>renders++);
  const grid=I.insert(I.storeGrid(),{wood:1}).pack;
  grid.toJSON=()=>assert.fail('should not serialize a warehouse grid');
  g.run=null;
  Object.assign(g.container,{warehouse:true,grid,shelves:[{x:1,z:1,grid}],used:1});
  ui.search();ui.refresh();assert.equal(renders,0);
  g.container.rev++;ui.refresh();assert.equal(renders,1);
  ui.search();g.container.key++;ui.refresh();assert.equal(renders,2);
  ui.search();g.p.hp--;ui.refresh();assert.equal(renders,3)
});

test('organizing the pack clears selection and drag without restarting a search',()=>{
  let renders=0;
  const {g,ui,grid,click,ops,sounds,events,panel}=fixture({wood:1,watch:1},false,()=>renders++);
  g.takeLoot=assert.fail;
  const html=ui.search();
  assert.match(html,/personal-grid.*整理背包 pack:organize/s);
  assert.doesNotMatch(html,/整理仓库/);
  ui.update(.15+.37);
  click(grid.items[0]);
  assert.match(ui.search(),/item-popover/);
  events.pointerdown({pointerId:1,target:{closest:()=>({dataset:{source:'box',object:'1'},getBoundingClientRect:()=>({})})}});
  ui.command('organizeStore');
  ui.command('organize');
  assert.deepEqual(ops.splice(0),[{action:'organize'}]);
  const after=ui.search();
  assert.doesNotMatch(after,/item-popover|\bpicked\b/);
  assert.match(after,/--scanned:50.00%/);
  ui.update(.37);
  assert.deepEqual(sounds,['reveal0','reveal4']);
  renders=0;g.p.hp--;ui.refresh();assert.equal(renders,1);
  g.container=null;ui.reset();ui.command('bags');
  assert.match(ui.view(),/bag-picker.*整理背包/s);
  ui.command('organize');
  assert.doesNotMatch(ui.view(),/bag-picker/);
  assert.deepEqual(ops.splice(0),[{action:'organize'}]);
  g.guest=true;
  for(const type of ['canvas','none']){
    g.packPreview=I.place(I.empty(type),'wood',1,0,0,false,true).pack;
    assert.match(ui.view(),/整理背包 pack:organize disabled/);
    ui.command('organize')
  }
  g.packPreview=null;panel.classList.contains=()=>false;
  ui.command('organize');assert.equal(ops.length,0)
});

test('one warehouse command covers linked shelves, returns to the first and rejects stale views',()=>{
  const {g,ui,click,ops,panel}=fixture({},true);
  const first=I.storeGrid(),last=I.insert(I.storeGrid(),{wood:1}).pack;
  g.run=null;g.bagOp=assert.fail;
  g.container={warehouse:true,key:7,rev:3,grid:first,used:2,shelves:[{x:1,z:1,grid:first},{x:2,z:1,grid:last}]};
  const html=ui.search();
  assert.equal(html.match(/整理仓库 pack:organizeStore/g).length,1);
  assert.match(html,/2 座相连.*整理仓库.*整理背包/s);
  const list={dataset:{},scrollHeight:900,addEventListener(k,fn){this[k]=fn}};
  const query=panel.querySelector;
  panel.querySelector=q=>q==='.shelves,.nearby-list'?list:query(q);
  ui.positionDetails();list.scrollTop=440;list.scroll();
  click(last.items[0],false,'shelf-1');
  assert.match(ui.search(),/item-popover/);
  ui.command('organizeStore');
  assert.deepEqual(ops.splice(0),[{action:'organize',key:7,rev:3}]);
  assert.doesNotMatch(ui.search(),/item-popover/);
  list.dataset={};ui.positionDetails();assert.equal(list.scrollTop,0);
  g.container.rev++;ui.command('organizeStore');
  last.items=[];g.container.used=0;
  assert.match(ui.search(),/整理仓库 pack:organizeStore disabled/);
  ui.command('organizeStore');assert.equal(ops.length,0)
});

test('both bulk directions work without selection and search only sends revealed IDs',()=>{
  const {ui,grid,ops,g}=fixture({wood:4,watch:1});
  const html=ui.search();
  assert.match(html,/取到背包.*一键转移 pack:takeAll.*一键堆叠 pack:stackTake/s);
  assert.match(html,/存入容器.*一键转移 pack:putAll.*一键堆叠 pack:stackPut/s);
  const commands=['takeAll','stackTake','putAll','stackPut'];
  for(const key of commands)ui.command(key);
  assert.equal(ops.length,0);
  ui.update(.2);
  for(const key of commands)ui.command(key);
  const request={action:'bulk',key:1,rev:0,put:false,ids:[grid.items[0].id]};
  assert.deepEqual(ops.splice(0),[{...request,stack:false},{...request,stack:true}]);
  ui.update(.69);
  for(const key of commands.slice(2))ui.command(key);
  assert.deepEqual(ops.splice(0),[false,true].map(stack=>({action:'bulk',key:1,rev:0,put:true,stack})));
  g.container.rev++;
  ui.command('takeAll');assert(!ops.length);
  g.container.nearby=true;
  assert.doesNotMatch(ui.search(),/pack:putAll|pack:stackPut/);
  ui.command('putAll');ui.command('stackPut');assert(!ops.length)
});

test('peer changes cannot reveal a removed item or create a second discovery',()=>{
  const {g,grid,ui,sounds}=fixture({med:1,watch:1,iron:1});
  ui.search();ui.update(.24+.5);
  grid.items.splice(1,1);
  g.container.rev++;ui.update(.5);
  assert.deepEqual(sounds,['reveal1']);
  ui.search();ui.update(.23);assert.deepEqual(sounds,['reveal1']);
  ui.update(.01);
  assert.deepEqual(sounds,['reveal1','reveal1']);
  ui.reset();g.run={loot:{}};
  assert.equal(ui.search().match(/data-hidden-id=/g).length,2,'a new trip may reuse box IDs');
  ui.reset();ui.update(2);assert.equal(sounds.length,2);
});

test('a manually dropped pile is visible immediately and dropping honors the selected amount',()=>{
  const {g,ui,click,sounds,ops}=fixture({watch:1},true);
  assert.match(ui.search(),/data-loot="watch"/);
  ui.update(1);assert.deepEqual(sounds,[]);
  ui.reset();g.container=null;g.run=null;
  const wood=g.pack().items[0];
  click(wood,false,'main');ui.command('less');
  const view=ui.view();
  assert.match(view,/木材<\/strong>\s*<small class="item-grade">第 1 阶段 · 普通/);assert.match(view,/丢下 ×2/);
  ui.command('leave');
  assert.deepEqual(ops,[{action:'leave',id:wood.id,k:'wood',n:2}]);
});

test('one container page shares item actions, routes drops by source and reserves bag controls for bags',()=>{
  const {g,grid,ui,click,ops}=fixture({wood:8},true);
  const mine=g.pack().items[0],theirs=grid.items[0];
  assert.equal(mine.id,theirs.id);
  assert.doesNotMatch(ui.search(),/pack-buttons|pack:wearPack|pack:pickupPack/);
  click(mine,false,'main');ui.command('less');
  assert.match(ui.search(),/存入 pack:transfer.*丢下 ×2 pack:leave/s);
  ui.command('leave');
  assert.deepEqual(ops.pop(),{action:'leave',id:mine.id,k:'wood',n:2});
  click(theirs);ui.command('less');
  assert.match(ui.search(),/取出 pack:transfer.*丢下 ×7 pack:leave/s);
  ui.command('leave');
  assert.deepEqual(ops.pop(),{key:1,rev:0,id:theirs.id,k:'wood',n:7,action:'leave'});
  grid.packType='canvas';g.container.packKey='canvasPack';
  assert.match(ui.search(),/pack-buttons.*pack:pickupPack.*pack:wearPack/s);
  click(g.pack().items[1],false,'main');
  assert.match(ui.search(),/手持 pack:equip.*丢下 ×1 pack:leave/s);
  ui.reset();g.container=null;g.run=null;
  const pack=g.pack();Object.assign(pack,I.insert(pack,{trailPack:1}).pack);
  click(pack.items.find(i=>i.k==='trailPack'),false,'main');
  assert.match(ui.view(),/丢下 ×1 pack:leave/);
  assert.doesNotMatch(ui.view(),/放到地上|pack-buttons/)
});

test('container equipment and medicines target the selected external stack even with matching local IDs',()=>{
  const {g,grid,ui,click,ops}=fixture({helmet:1,med:3,vigor:2,gun:1,trailPack:1},true);
  g.p.hp=10;ui.search();
  for(const [k,key,action] of [['helmet','wear','wear'],['med','heal','consume'],['vigor','drink','consume'],['gun','equip','equip'],['trailPack','wearStore','wearStore']]){
    const i=grid.items.find(i=>i.k===k);
    click(i);assert(ui.search().includes('pack:'+key));ui.command(key);
    assert.deepEqual(ops.pop(),{key:1,rev:0,id:i.id,k,n:i.n,action})
  }
});

test('salve details, shortcuts and the live dose meter follow individual jars',()=>{
  const {g,grid,ui,click,ops}=fixture({med:1},true);
  Object.assign(g.p,{hp:20,maxHp:100});
  const external=grid.items[0];
  external.durability=22;
  ui.search();click(external);
  const info=ui.search();
  assert.match(info,/药量 22\/100/);
  assert.doesNotMatch(info,/耐久 22\/100/);
  assert(info.includes('今日收购 '+World.saleValue(World.quote(g.own,'med').unit,external)+' 金币 / 罐'));
  assert.match(info,/涂抹药膏 pack:heal/);
  ui.command('heal');
  assert.deepEqual(ops.pop(),{key:1,rev:0,id:external.id,k:'med',n:1,action:'consume'});
  ui.reset();g.container=null;
  const p=g.pack();
  Object.assign(p,I.insert(p,{med:2}).pack);
  g.own.bag=I.totals(p);
  const [a,b]=p.items.filter(i=>i.k==='med');
  b.durability=17;
  g.heal=(remote,id)=>ops.push({remote,id});
  g.salveItem=id=>id==null?b:p.items.find(i=>i.k==='med'&&i.id===id);
  g.own.raidBelt[2]='med';
  click(a,false,'main');ui.command('heal');
  assert.deepEqual(ops.pop(),{remote:false,id:a.id});
  ui.slot('3');assert.deepEqual(ops.pop(),{remote:false,id:b.id});
  const meter={style:{setProperty(k,v){this[k]=v}},parentElement:{dataset:{}}};
  const hud={querySelector:q=>q==='.salve-level'?meter:null};
  ui.updateBelt(hud);
  assert.match(hud.innerHTML,/药量 17\/100[^]*?<em>2<\/em><i class="salve-level" style="--left:17%"/);
  b.durability=16;ui.updateBelt(hud);
  assert.equal(meter.style['--left'],'16%');
  assert.equal(meter.parentElement.dataset.name,'药膏 · 药量 16/100');
  g.own.raidCopies={med:a.id};
  ui.slot('3');assert.deepEqual(ops.pop(),{remote:false,id:a.id});
  ui.updateBelt(hud);assert.match(hud.innerHTML,/药量 100\/100/)
});

test('the marked copy, item details, combat meter and shortcut follow the selected weapon ID',()=>{
  const {g,ui,click,ops,grid}=fixture({sword:1},true);
  grid.items[0].durability=7;
  assert.match(ui.search(),new RegExp('耐久 7/'+I.spec.sword.maxDurability));
  ui.reset();g.container=null;
  const p=g.pack();
  Object.assign(p,I.insert(p,{sword:1}).pack);
  const [a,b]=p.items.filter(i=>i.k==='sword');
  a.durability=18;b.durability=2;
  g.weapon=g.own.weapon=g.tool='sword';g.own.weaponId=b.id;g.own.raidBelt[2]='sword';
  const view=ui.view();
  const tiles=view.match(/<button class="pack-item piece-sword[^]*?<\/button>/g);
  assert.equal(tiles.length,2);
  assert(!tiles[0].includes('<i></i>'));
  assert(tiles[1].includes('<i></i>'));
  assert.match(ui.weaponStatus(),/weapon-wear low/);
  assert.match(ui.weaponStatus(),new RegExp('耐久 2/'+I.spec.sword.maxDurability));
  ui.slot('3');
  assert.deepEqual(ops.pop(),{action:'equip',k:'sword',id:b.id});
  g.run.loot.sword=1;b.shared=1;
  click(a,false,'main');
  const selected=ui.view();
  assert.match(selected,/丢下的自带物品须在撤离前取回/);
  assert.match(selected,/手持 pack:equip/);
  assert.match(selected,new RegExp('耐久 18/'+I.spec.sword.maxDurability));
  ui.command('equip');
  assert.equal(ops.at(-1).id,a.id);
  g.own.weaponId=a.id;
  assert.match(ui.view(),/空手 pack:unarmed/);
  click(b,false,'main');
  assert.doesNotMatch(ui.view(),/丢下的自带物品须在撤离前取回/);
  assert.doesNotMatch(ui.weaponStatus(),/weapon-wear low/);
  g.run=null;ui.reset();
  const store=I.insert(I.storeGrid(),{sword:2}).pack;
  store.items[0].durability=17;store.items[1].durability=10;
  g.container={warehouse:true,grid:store,shelves:[{x:1,z:1,grid:store}],used:6};
  const html=ui.search();
  assert.match(html,/17\//);assert.match(html,/10\//)
});

test('throwing knives display a remaining count in combat and never a durability bar',()=>{
  const {g,ui}=fixture({knife:6},true);
  const result=ui.search();
  assert.doesNotMatch(result.match(/<button class="pack-item piece-knife[^]*?<\/button>/)[0],/耐久|weapon-wear/);
  g.own.bag.knife=2;g.run.loot.knife=3;
  g.weapon=g.own.weapon='knife';
  assert.match(ui.weaponStatus(),/飞刀<b>×5/);
  assert.doesNotMatch(ui.weaponStatus(),/耐久|weapon-wear/)
});

test('grass and collectibles share a placement action that closes the bag on success',()=>{
  for(const k of [...World.placeables,'scrap']){
    const {g,ui,click,ops}=fixture({});
    g.container=null;
    const p=g.pack();
    Object.assign(p,I.insert(p,{[k]:1}).pack);
    const i=p.items.find(item=>item.k===k);
    click(i,false,'main');
    assert.doesNotMatch(ui.view(),/pack:display/);
    g.run=null;g.guest=true;
    assert.doesNotMatch(ui.view(),/pack:display/);
    g.guest=false;
    const home=ui.view();
    assert.match(home,/丢下 ×1 pack:leave/);
    assert.doesNotMatch(home,/pack:store/);
    if(k==='scrap'){
      assert.doesNotMatch(home,/pack:display/);
      continue
    }
    assert.match(home,/放置 pack:display/);
    assert.equal(home.includes('<span>工艺品</span>'),World.collectibles.includes(k),k);
    let next='bag';
    g.menu=page=>next=page;
    const bagOp=g.bagOp;
    g.bagOp=()=>false;
    ui.command('display');assert.equal(next,'bag');
    g.bagOp=bagOp;
    ui.command('display');assert.equal(next,'');
    assert.deepEqual(ops,[{action:'display',k,id:i.id}])
  }
});

test('collectible shortcuts choose the carried instance and release it before switching items',()=>{
  for(const k of World.placeables){
    const {g,ui,ops}=fixture({});
    g.container=g.run=null;
    const p=g.pack();
    Object.assign(p,I.insert(p,{[k]:1,vigor:1}).pack);
    const {id}=p.items.find(i=>i.k===k);
    g.own.bag=I.totals(p);
    g.own.raidBelt=['waist','sling',k,null];
    g.selectCollectible=(k,id,key)=>{g.display={k,id,key,dropOnly:!!g.run};return true};
    g.cancelDisplay=()=>g.display=null;
    for(const other of ['wood','vigor','scrap']){
      g.own.raidBelt[3]=other;
      assert(ui.slot('3'));
      assert.deepEqual(g.display,{k,id,key:'3',dropOnly:false});
      ui.slot('4');
      assert.equal(g.display,null)
    }
    assert.equal(ops.pop().action,'drink');
    g.run={loot:{[k]:1}};
    delete g.own.bag[k];
    g.own.raidExtra=[k,null,null,null,null,null,null,null];
    assert(ui.slot('5'));
    assert.deepEqual(g.display,{k,id,key:'5',dropOnly:true});
    assert.match(ui.beltHTML(true),/class="active[^>]*data-go="slot:5"/);
    delete g.run.loot[k];
    ui.slot('5');
    assert.equal(g.display,null)
  }
});
