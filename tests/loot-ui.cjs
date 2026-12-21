'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
global.window=global;
global.addEventListener=()=>{};
global.document={hidden:false};
for(const file of ['raster','world','inventory','pack-ui'])require('../src/'+file+'.js');
const I=Inventory;
function fixture(goods,manual=false){
  const events={},sounds=[],seen=[],ops=[];
  global.Sound={play:k=>sounds.push(k)};
  const grid=I.insert(I.empty('box'),goods).pack;
  const pack=I.insert(I.empty(),{wood:3,sword:1}).pack;
  const own={bag:I.totals(pack),weapon:'unarmed',storage:{},belt:I.home,raidBelt:[null,null,null,null],raidExtra:[]};
  const g={pack:()=>pack,own,p:{hp:100},mySkin:{name:'Tester'},run:{loot:{}},
    takeLoot:op=>ops.push(op),bagOp:op=>ops.push(op),container:{key:1,rev:0,name:'开箱',grid,goods,manual}};
  const panel={classList:{contains:()=>true},addEventListener:(n,f)=>events[n]=f,
    querySelector(q){
      if(q==='[data-model]')return null;
      return {style:{},classList:{add(){}},set outerHTML(html){seen.push(html)}}
    }};
  const ui=PackUI(g,panel,{render(){},notice(){},ico:k=>'['+k+']',btn:(t,cmd)=>t+' '+cmd,esc:t=>t});
  const click=(i,shiftKey=false,zone='box')=>{
    const dataset={source:zone,object:String(i.id),zone};
    events.click({shiftKey,preventDefault(){},stopPropagation(){},target:{closest:()=>({dataset,closest:()=>({dataset})})}})
  };
  ui.reset();
  return {g,grid,ui,click,seen,sounds,ops}
}

test('all items have a display quality and basic resources stay white or green',()=>{
  const ranks=new Set();
  for(const [k,d] of Object.entries(I.spec)){
    const q=I.quality(k);
    assert(q?.name&&q.wait>0&&/^#[a-f0-9]{6}$/i.test(q.color),k);
    ranks.add(d.quality)
  }
  assert.equal(ranks.size,5);
  for(const k of ['wood','stone','ironOre','iron','charcoal','block','seed','spore','herb','turnip','sulfur','wire','scrap','powder'])
    assert(I.spec[k].quality<=1,k)
});

test('each stack is revealed once, in grid order, with its own effect and sound',()=>{
  const {ui,grid,seen,sounds,ops,click}=fixture({wood:4,iron:2,core:1,whale:1,watch:1});
  const hidden=ui.search();
  assert.equal(hidden.match(/data-hidden-id=/g).length,5);
  assert(!hidden.includes('data-loot=')&&!hidden.includes('鎏金怀表'));
  click(grid.items[4],true);assert.equal(ops.length,0);
  ui.update(.12);assert.equal(sounds.length,0);
  ui.update(.04);assert.equal(sounds.length,1);
  click(grid.items[0],true);
  assert.equal(ops.length,1);assert.equal(ops[0].n,4);
  ui.reset();
  const reopened=ui.search();
  assert.equal(reopened.match(/data-loot=/g).length,1);
  assert(!reopened.includes('new-find'),'reopening does not replay an already seen effect');
  for(let j=1;j<5;j++){
    const wait=I.qualities[j-1].wait;
    ui.update(wait-.01);assert.equal(sounds.length,j);
    ui.update(.02);assert.equal(sounds.length,j+1)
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
  assert.match(details,/data-model="watch"/);assert.match(details,/鎏金怀表 · 传说/);
  ui.update(1);assert.equal(sounds.length,5)
});

test('peer changes cannot reveal a removed item or create a second discovery',()=>{
  const {g,grid,ui,sounds}=fixture({med:2,watch:1,iron:1});
  ui.search();ui.update(.2);
  grid.items.splice(1,1);
  g.container.rev++;ui.update(.5);
  assert.deepEqual(sounds,['reveal1']);
  ui.search();ui.update(.5);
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
  assert.match(view,/木材 · 普通/);assert.match(view,/丢下 ×2/);
  ui.command('leave');
  assert.deepEqual(ops,[{action:'leave',id:wood.id,k:'wood',n:2}]);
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
  g.weapon=g.own.weapon=g.tool='sword';g.own.weaponId=b.id;g.own.raidBelt[0]='sword';
  const view=ui.view();
  const tiles=view.match(/<button class="pack-item piece-sword[^]*?<\/button>/g);
  assert.equal(tiles.length,2);
  assert(!tiles[0].includes('<i></i>'));
  assert(tiles[1].includes('<i></i>'));
  assert.match(ui.weaponStatus(),/weapon-wear low/);
  assert.match(ui.weaponStatus(),new RegExp('耐久 2/'+I.spec.sword.maxDurability));
  ui.slot('1');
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
  g.run=null;g.own.storage={sword:2};g.own.storageDurability={sword:[17,10]};
  ui.command('stock-sword');
  assert.match(ui.view(),new RegExp('下一把耐久 17/'+I.spec.sword.maxDurability))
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

test('home collectibles have a separate placement action that closes the bag on success',()=>{
  for(const k of ['vase','whale','watch','scrap']){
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
    assert.match(home,/入库 ×1 pack:store/);
    if(k==='scrap'){
      assert.doesNotMatch(home,/pack:display/);
      continue
    }
    assert.match(home,/放置 pack:display/);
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
  for(const k of World.collectibles){
    const {g,ui,ops}=fixture({});
    g.container=g.run=null;
    const p=g.pack();
    Object.assign(p,I.insert(p,{[k]:1,vigor:1}).pack);
    const {id}=p.items.find(i=>i.k===k);
    g.own.bag=I.totals(p);
    g.own.raidBelt=[k,'wood','vigor','scrap'];
    g.selectCollectible=(k,id,key)=>{g.display={k,id,key,dropOnly:!!g.run};return true};
    g.cancelDisplay=()=>g.display=null;
    for(const key of ['2','3','8']){
      assert(ui.slot('1'));
      assert.deepEqual(g.display,{k,id,key:'1',dropOnly:false});
      ui.slot(key);
      assert.equal(g.display,null)
    }
    assert.equal(ops.pop().action,'drink');
    g.run={loot:{[k]:1}};
    delete g.own.bag[k];
    g.own.raidExtra=[k,null,null,null,null,null,null,null];
    assert(ui.slot('4'));
    assert.deepEqual(g.display,{k,id,key:'4',dropOnly:true});
    assert.match(ui.beltHTML(true),/class="active[^>]*data-go="slot:4"/);
    delete g.run.loot[k];
    ui.slot('4');
    assert.equal(g.display,null)
  }
});
