'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const {simmer,knifePositions}=require('./kitchen-fixture.cjs');
const wh=require('./warehouse-fixture.cjs');
require('../src/pack-ui.js');
const board='cuttingBoard';
function kitchen(goods){
  const g=island(),s=g.own;
  s.level=3;s.minute=600;s.plots={};s.objects=[];
  for(const [kind,x] of [[board,-2],['stove',2],['pot',2]]){
    s.learned.push(kind);s.objects.push({kind,x,z:1,y:0,built:true})
  }
  g.changed(true);
  assert(g.award(goods));
  return g
}
const station=(g,kind)=>g.own.objects.find(o=>o.kind===kind);
const act=(g,action,data,kind=board)=>g.kitchen.command(station(g,kind),action,data);
const tap=(g,x,y=55)=>act(g,'gesture',{path:[[x,y]]});
const item=(g,k)=>g.pack().items.find(i=>i.k===k);
function start(g,key){
  assert.equal(act(g,'start',{inputs:[key]}),'');
  assert.deepEqual(g.own.kitchen.cuts,[])
}
function slice(g,key,positions){
  start(g,key);
  for(const x of positions)assert.equal(tap(g,x),'');
  assert.equal(act(g,'finish'),'');
  const output=Kitchen.result(g.own.kitchen);
  assert.equal(act(g,'take'),'');
  assert(Inventory.valid(g.pack(),g.own.bag));
  return output
}
function boil(g,...inputs){
  assert.equal(act(g,'start',{inputs},'pot'),'');
  assert.equal(act(g,'fire',{level:2},'pot'),'');
  simmer(g,station(g,'pot'));
  assert.equal(act(g,'finish',{},'pot'),'');
  assert.equal(act(g,'take',{},'pot'),'');
  return item(g,'dish')
}

test('taps can cut in any order, measured widths follow the board and undo follows the knife across saves',()=>{
  let g=kitchen({eggSheet:1});
  start(g,'eggSheet');
  assert.equal(tap(g,61,66),'');
  assert.equal(tap(g,39,41),'');
  assert.equal(tap(g,44.14),'');
  g=Game.create();
  const h=g.own.kitchen;
  assert.deepEqual(h.cuts,[61,39,44.1]);
  assert.equal(act(g,'undo'),'');
  assert.deepEqual(h.cuts,[61,39]);
  assert.equal(h.progress,2);
  assert.deepEqual(Kitchen.cutInfo(h).widths,[11,22,11]);
  assert.equal(tap(g,50),'');
  assert.deepEqual(Kitchen.cutInfo(h).widths,[11,11,11,11]);
  assert.equal(Kitchen.step(h),'cut');
  assert(act(g,'take'));
  assert.equal(act(g,'finish'),'');
  assert.equal(g.own.bag.eggSheet,1);
  g=Game.create();
  assert.equal(Kitchen.result(g.own.kitchen),'cutNoodles');
  assert.equal(act(g,'take'),'');
  assert.equal(g.own.bag.eggSheet,0);
  assert.equal(item(g,'cutNoodles').quality,2)
});

test('all three noodle widths take sliced pork in any order, and uneven knife work affects the bowl',()=>{
  for(const strips of ['wideStrips','cutNoodles','fineStrips']){
    for(const cuts of [[39,50,61],[31,64]]){
      let g=kitchen({porkChop:1,tomato:1});
      assert(g.award({[strips]:1},{},false,2));
      assert.equal(slice(g,'porkChop',cuts),'porkSlices');
      const meat=item(g,'porkSlices');
      assert(!g.bagOp({action:'eat',id:meat.id}));
      assert(wh.move(g,{id:meat.id}));
      g=Game.create();
      assert.equal(slice(g,'tomato',[43,50,57]),'tomatoSlices');
      assert(act(g,'start',{inputs:['porkSlices','tomatoSlices']},'pot'));
      const inputs=cuts.length===3?['porkSlices',strips,'tomatoSlices']:['tomatoSlices','porkSlices',strips];
      const {dish}=boil(g,...inputs);
      assert.equal(dish.recipe,'tomatoPorkNoodles');
      assert.equal(dish.quality,cuts.length===3?2:1);
      assert.equal(wh.count(g.own,'porkSlices'),0)
    }
  }
});
test('only strokes on the food count, and cancelling tight cuts returns the original ingredient',()=>{
  const g=kitchen({bread:1});
  start(g,'bread');
  assert(act(g,'finish'));assert(act(g,'undo'));
  for(const [x,y] of [[8,50],[28,55],[72,55],[50,5],[NaN,55]])assert(tap(g,x,y));
  assert.deepEqual(g.own.kitchen.cuts,[]);
  const cuts=[31,31,31.1,30,28.1,71.9];
  for(const x of cuts)assert.equal(tap(g,x),'');
  assert.deepEqual(Game.create().own.kitchen.cuts,cuts);
  assert.equal(act(g,'cancel'),'');
  assert.equal(g.own.bag.bread,1);
  assert(!item(g,'breadSlices'))
});

test('only vegetables and meat mince, and a cluster of cuts never chops the entire ingredient',()=>{
  const examples={porkChop:'porkMince',tomato:'tomatoMince',cabbage:'cabbageMince',cod:'codMince',
    goldenTuna:'tunaMince',squid:'squidMince',doughSheet:'fineStrips',eggSheet:'fineStrips',
    appleFruit:'appleSlices',bread:'breadSlices',dough:'doughPortions',eggDough:'doughPortions'};
  for(const [key,expected] of Object.entries(examples)){
    const output=cuts=>Kitchen.cutInfo({inputs:[key],cuts}).output;
    const cluster=Array.from({length:51},(_,i)=>48+i*.1);
    assert(!Cooking.isMince(output(cluster)),key);
    assert(!Cooking.isMince(output(Array(100).fill(50))),key);
    const dense=knifePositions(key,'cabbageMince');
    assert.equal(output(dense),expected,key);
    assert.equal(output([...dense.reverse(),50,50]),expected,key)
  }
});

test('undo can recover cabbage strips from mince, then recutting and saving yields a single filling',()=>{
  let g=kitchen({cabbage:1});
  start(g,'cabbage');
  for(const x of knifePositions('cabbage','cabbageMince'))assert.equal(tap(g,x),'');
  const info=()=>Kitchen.cutInfo(g.own.kitchen).output;
  assert.equal(info(),'cabbageMince');
  for(let i=0;i<3;i++)assert.equal(act(g,'undo'),'');
  assert.equal(info(),'cabbageSlices');
  for(const x of knifePositions('cabbage','cabbageMince').slice(-3))assert.equal(tap(g,x),'');
  assert.equal(act(g,'finish'),'');
  g=Game.create();
  assert.equal(Kitchen.result(g.own.kitchen),'cabbageMince');
  assert.equal(act(g,'take'),'');
  assert(!g.own.bag.cabbage&&!g.own.bag.cabbageSlices);
  assert.equal(item(g,'cabbageMince').n,1);
  assert.equal(item(g,'cabbageMince').quality,2)
});

test('dense cuts and repeated strokes save and undo independently without affecting the grade twice',()=>{
  let g=kitchen({doughSheet:1});
  start(g,'doughSheet');
  const cuts=Array.from({length:87},(_,i)=>28+(i+1)*.5);
  for(const x of cuts)assert.equal(tap(g,x),'');
  const info=Kitchen.cutInfo(g.own.kitchen);
  assert.equal(info.score,100);
  assert.deepEqual(info.widths,Array(88).fill(.5));
  for(const x of [50,50])assert.equal(tap(g,x),'');
  g=Game.create();
  const h=g.own.kitchen;
  assert.deepEqual(h.cuts,[...cuts,50,50]);
  for(let count=89;count>=87;count--){
    assert.equal(h.progress,count);
    assert.deepEqual(Kitchen.cutInfo(h),info);
    assert.equal(act(g,'undo'),'')
  }
  assert.deepEqual(h.cuts,cuts.slice(0,-1));
  assert.equal(tap(g,71.5),'');
  assert.equal(act(g,'finish'),'');
  g=Game.create();
  assert.equal(Kitchen.result(g.own.kitchen),'fineStrips');
  assert.equal(act(g,'take'),'');
  assert.equal(g.own.bag.doughSheet,0);
  assert.equal(item(g,'fineStrips').n,1);
  assert.equal(item(g,'fineStrips').quality,2)
});

test('old fixed slices resume or finish, while forged cut positions and counts fail to load',()=>{
  const g=kitchen({dough:1});
  assert.equal(act(g,'start',{inputs:['dough']}),'');
  const old=structuredClone(g.own);
  delete old.kitchen.roll;
  const load=extra=>{
    const s=structuredClone(old);
    Object.assign(s.kitchen,extra);
    return Game.decode(s).kitchen
  };
  assert.deepEqual(load({progress:2}).cuts,[39,50]);
  const ready=load({done:true});
  assert.deepEqual(ready.cuts,[39,50,61]);
  assert.equal(Kitchen.result(ready),'cutNoodles');
  assert.deepEqual(ready.inputs,['doughSheet']);
  g.own.kitchen=ready;
  assert.equal(act(g,'take'),'');
  assert.equal(g.own.bag.dough,0);
  assert.equal(g.own.bag.cutNoodles,1);
  for(const extra of [{cuts:[28],progress:1},{cuts:[50,72],progress:2},{cuts:[NaN],progress:1},{cuts:[50],progress:0},
    {cuts:['39'],progress:1},{cuts:[],done:true},{cuts:[50],progress:1,done:true}]){
    assert.throws(()=>load(extra))
  }
});

test('the spacing of individual cuts determines width and quality independently',()=>{
  for(const [raw,cuts,result,grade] of [
    ['doughSheet',[57.3,42.7],'wideStrips','稀有'],
    ['eggSheet',[50,61,39,44.5,66.5,55.5,33.5],'fineStrips','稀有'],
    ['doughSheet',[36,50,61],'cutNoodles','优良'],
    ['doughSheet',[31,34,37],'fineStrips','普通'],
    ['tomato',[50,43,57],'tomatoSlices','稀有'],
    ['bread',[38,41,43],'breadSlices','普通']
  ]){
    const g=kitchen({[raw]:1});
    assert.equal(slice(g,raw,cuts),result);
    const held=item(Game.create(),result);
    assert.equal(Inventory.qualityLabel(result,held),'第 1 阶段 · '+grade);
    assert.equal(held.n,1)
  }
});

test('ending a rolling pass halfway sets the sheet thickness and changes the grade of identical fine cuts',()=>{
  const cuts=[33.5,39,44.5,50,55.5,61,66.5];
  for(const [passes,thickness,grade] of [[2,3,0],[4,2,1],[6,1,2]]){
    let g=kitchen({});
    assert(g.award({eggDough:1},{},false,2));
    assert.equal(act(g,'start',{inputs:['eggDough']}),'');
    assert(act(g,'finish'));
    let y=70;
    for(let i=0;i<=passes;i++){
      const end=i===passes?55:110-y;
      assert.equal(act(g,'gesture',{path:[[50,y],[50,end]],seconds:.7}),'');
      y=end
    }
    g=Game.create();
    assert.equal(g.own.kitchen.progress,passes+.5);
    assert.equal(act(g,'finish'),'');
    assert.equal(act(g,'take'),'');
    g=Game.create();
    const sheet=item(g,'eggSheet');
    assert.equal(sheet.thickness,thickness);
    assert(!Object.hasOwn(sheet,'quality'));
    assert.equal(slice(g,'eggSheet',cuts),'fineStrips');
    assert.equal(Inventory.rank('fineStrips',item(g,'fineStrips')),grade);
    assert.equal(Inventory.rank('dish',boil(g,'fineStrips')),grade)
  }
});

test('rare strips and the cooked dish keep their grade through storage, drops and pickups',()=>{
  let g=kitchen({doughSheet:1});
  assert.equal(slice(g,'doughSheet',[50]),'wideStrips');
  for(const key of ['wideStrips','dish']){
    if(key==='dish')assert.deepEqual(boil(g,'wideStrips').dish,{recipe:'wideNoodles',quality:2,score:100});
    assert(wh.move(g,{id:item(g,key).id}));
    g=Game.create();
    const stored=wh.building(g.own).grid.items.find(i=>i.k===key);
    assert.equal(Inventory.rank(key,stored),2);
    assert(wh.move(g,{k:key}));
    assert(g.bagOp({action:'leave',id:item(g,key).id}));
    g=Game.create();
    const [drop]=g.groundDrops();
    assert.equal(Inventory.rank(key,drop),2);
    Object.assign(g.p,{x:drop.x,z:drop.z,y:drop.y});
    g.useNearby();
    assert.equal(g.groundDrops().length,0);
    assert.equal(Inventory.rank(key,item(g,key)),2);
    assert(Inventory.valid(g.pack(),g.own.bag))
  }
});

test('grades stack separately and the pot prefers the best available ingredient even from storage',()=>{
  const g=kitchen({doughSheet:3});
  for(const x of [34,50,50])assert.equal(slice(g,'doughSheet',[x]),'wideStrips');
  const stacks=()=>g.pack().items.filter(i=>i.k==='wideStrips');
  assert.deepEqual(stacks().map(i=>[Inventory.rank(i.k,i),i.n]),[[0,1],[2,2]]);
  assert(wh.move(g,{id:stacks()[1].id}));
  assert.equal(boil(g,'wideStrips').dish.quality,2);
  assert.equal(wh.count(g.own,'wideStrips'),1);
  assert.deepEqual(stacks().map(i=>[Inventory.rank(i.k,i),i.n]),[[0,1]])
});

test('eating a better bowl of the same recipe upgrades its energy bonus without stacking',()=>{
  let g=kitchen({doughSheet:3});
  const base=World.maxEnergy(g.pack(),g.own),normal=Cooking.recipes.wideNoodles.buff.energy;
  const events={},panel={addEventListener:(k,f)=>events[k]=f,classList:{contains:()=>true},
    querySelector:q=>q==='.pack-grid'?{}:null};
  for(const [x,quality,extra] of [[34,0,0],[45,1,2],[50,2,4]]){
    const strips=slice(g,'doughSheet',[x]);
    const meal=boil(g,strips);
    assert.equal(meal.dish.recipe,'wideNoodles');
    assert.equal(Inventory.rank('dish',meal),quality);
    // The bag must offer the upgrade even when a lower grade is already active.
    global.addEventListener=()=>{};
    const ui=PackUI(g,panel,{notice(){},render(){},esc:s=>s,ico:k=>k,
      btn:(label,cmd,cls,disabled)=>disabled?'':label+' '+cmd});
    delete global.addEventListener;
    ui.reset();
    const target={dataset:{object:meal.id,zone:'main',source:'main'},closest:q=>q==='[data-belt]'?null:target};
    events.click({preventDefault(){},stopPropagation(){},target});
    assert.match(ui.view(),/食用 pack:eat/);
    ui.command('eat');
    for(let i=0;i<120;i++)g.tick(1/60,{});
    assert.equal(World.maxEnergy(g.pack(),g.own),base+normal+extra);
    g=Game.create();
    assert.equal(World.maxEnergy(g.pack(),g.own),base+normal+extra);
    assert(!item(g,'dish'))
  }
});
