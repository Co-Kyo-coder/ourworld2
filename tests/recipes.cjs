'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const {spoon,simmer,knifePositions}=require('./kitchen-fixture.cjs');
const wh=require('./warehouse-fixture.cjs');
function kitchen(){
  const g=island(),s=g.own;
  s.level=3;s.minute=600;s.plots={};s.objects=[];
  for(const [kind,x,z] of [['cuttingBoard',-2,1],['oven',0,-1],['stove',2,1],['pot',2,1]]){
    s.learned.push(kind);s.objects.push({kind,x,z,y:0,built:true})
  }
  g.changed(true);
  return g
}
const find=(g,k)=>g.own.objects.find(o=>o.kind===k);
const act=(g,key,a,data)=>g.kitchen.command(find(g,key),a,data);
const board='cuttingBoard';
function start(g,station,...inputs){
  assert.equal(act(g,station,'start',{inputs}),'',station+' '+inputs.join('+'));
  const h=g.own.kitchen;
  assert.equal(h.station,station);
  assert.deepEqual([...h.inputs].sort(),[...inputs].sort());
  assert(!Object.hasOwn(h,'recipe'));
  assert.equal(h.done,false);
  assert(Kitchen.step(h));
  assert(!Kitchen.result(h))
}
function movement(h,tool){
  if(tool==='knead')return [38,55,62,55];
  if(Kitchen.rolling(tool))return h.progress%2?[50,40,50,70]:[50,70,50,40];
  if(tool==='fill'){
    if(h.progress===0&&(h.inputs.includes('butter')||h.inputs.length===3))return [24,45,50,55];
    if(h.progress<2)return [76,45,50,55];
    return [h.progress===2?32:68,55,50,55]
  }
  return Kitchen.target(tool,h.progress)
}
function gesture(g,tool){
  const h=g.own.kitchen;
  assert.equal(Kitchen.motion(h),tool);
  const [x,y,u,v]=movement(h,tool);
  const path=tool==='stir'?Array.from({length:11},(_,i)=>spoon(i)):
    u==null?[[x,y]]:[[x,y],[u,v]];
  const seconds=tool==='pour'?Kitchen.pourSeconds:tool==='knead'?Cooking.steps.knead.seconds:1;
  assert.equal(act(g,h.station,'gesture',{path,seconds}),'',tool)
}
const drag=(g,from,to)=>act(g,board,'gesture',{path:[from,to],seconds:1});
function finish(g,output){
  const h=g.own.kitchen,k=h.station;
  for(let i=0;Kitchen.step(h);i++){
    assert(i<10);
    const t=Kitchen.step(h);
    assert(!Kitchen.result(h));
    if(Kitchen.motion(h)==='pour'){
      gesture(g,'pour');
      assert.equal(act(g,k,'finish'),'');
      continue
    }
    if(t==='cut'){
      const cuts=knifePositions(h.inputs[0],output);
      for(const x of cuts)assert.equal(drag(g,[x,42],[x,68]),'');
      assert.equal(act(g,k,'finish'),'');
      continue
    }
    if(!h.prep&&Kitchen.manual(t)){
      const passes={knead:8,roll:4,crush:4,layer:3,stir:3,spread:4}[t];
      assert(act(g,k,'finish'));
      for(let j=0;j<passes;j++)gesture(g,t);
      assert(!h.done);assert(act(g,k,'take'));
      assert.equal(act(g,k,'finish'),'',t);
      continue
    }
    if(!Kitchen.heating(t)){gesture(g,Kitchen.motion(h));continue}
    assert.equal(act(g,k,'fire',{level:2}),'');
    if(t==='boil')simmer(g,find(g,k));
    else for(let j=0;j<(output==='dryBread'?59:46);j++)g.kitchen.tick(find(g,k),.1);
    assert.equal(act(g,k,'finish'),'',t)
  }
  assert.equal(h.done,true)
}
function take(g,output){
  const s=g.own,h=s.kitchen;
  assert.equal(h.done,true);
  assert.equal(Kitchen.step(h),undefined);
  assert.equal(Kitchen.result(h),output);
  assert(Kitchen.valid(s),output);
  const n=Kitchen.stock(s)[output]||0;
  assert.equal(act(g,h.station,'take'),'',output);
  assert(!s.kitchen);
  assert.equal(Kitchen.stock(s)[output],n+1,output);
  assert(Inventory.valid(g.pack(),s.bag));
  if(Object.hasOwn(Cooking.intermediates,output))assert(!s.cookbook?.includes(output))
}
function prepare(g,station,inputs,output){
  if(output==='doughPortions')assert.equal(act(g,station,'start',{inputs,tool:'cut'}),'');
  else start(g,station,...inputs);
  finish(g,output);
  take(g,output)
}

test('all dishes can be made and collected by taking one output per operation',()=>{
  const g=kitchen(),s=g.own;
  const store=wh.seed(s,{...Object.fromEntries(Object.keys(World.foodGoods).map(k=>[k,20])),flour:80,waterJug:80,soyMilk:20,tomato:30,porkChop:30,cabbage:30});
  for(const k of Object.keys(Fish.species)){
    const n=Cooking.ids.filter(id=>Cooking.recipes[id].needs.includes(k)).length;
    assert(n>0,k+' must have a recipe');
    store.grid=Inventory.insert(store.grid,{[k]:n},Fish.roll(()=>.5,k)).pack;
    assert(store.grid,k)
  }
  function make(id){
    for(const p of Cooking.recipes[id].list){
      for(const key of p.inputs)if(Cooking.ids.includes(key)&&!Kitchen.stock(s)[key])make(key);
      prepare(g,p.station,p.inputs,p.output)
    }
    assert(Kitchen.stock(s)[id]>0,id);
    assert.deepEqual(Game.create().own.cookbook,s.cookbook)
  }
  for(const id of Cooking.ids){
    make(id);
    // Keep room in the pantry for the remaining raw ingredients.
    const serving=g.pack().items.find(i=>i.dish?.recipe===id);
    if(serving&&!Cooking.next(id).length)assert(g.bagOp({action:'leave',id:serving.id}),id)
  }
  assert.deepEqual(new Set(s.cookbook),new Set(Cooking.bookIds));
  assert.equal(s.cookbook.length,53);
  for(const k of ['bread','tomatoSalad',...Object.keys(Cooking.intermediates)])assert(!Kitchen.stock(s)[k],k)
});
for(const sheet of ['smallSheet','doughSheet','eggSheet'])test(sheet+' accepts every single or pair of fillings for the correct appliance',()=>{
  const bun=sheet!=='smallSheet',preset=bun?'buns':'dumplings',station=bun?'oven':'pot';
  const minces=Cooking.fillings.map(f=>f.mince),raws=new Set(),meals=new Set();
  const match=(...keys)=>Kitchen.match(board,keys);
  if(bun){
    assert.equal(match(sheet).tool,'cut');
    assert.equal(match(sheet,'appleSlices').output,'rawApplePie')
  }else{
    assert(!match(sheet));
    assert(!match(sheet,'appleSlices'))
  }
  for(const a of minces){
    assert(!match(sheet,a,a));
    assert(!match(sheet,a,'cheese'));
    assert.equal(Cooking.next(Cooking.fillings.find(f=>f.mince===a).source).filter(k=>k===preset).length,1);
    for(const b of [null,...minces.filter(k=>k!==a)]){
      const pair=b?[a,b]:[a];
      const p=match(sheet,...pair);
      assert.equal(p.tool,'fill');
      assert.equal(match(...pair,sheet),p);
      if(b){
        assert.equal(match(b,sheet,a),p);
        for(const c of minces)assert(!match(sheet,a,b,c))
      }
      const raw=p.output,dish=Kitchen.match(station,[raw]).output;
      assert(!Kitchen.match(bun?'pot':'oven',[raw]));
      assert.equal(Cooking.isRawBun(raw),bun);
      assert.equal(Cooking.isRawDumpling(raw),!bun);
      assert.equal(Cooking.bookId(dish),preset);
      const expected=pair.reduce((sum,k)=>sum+Inventory.spec[k].g,Inventory.spec[bun?'doughSheet':'smallSheet'].g);
      assert.equal(Inventory.spec[raw].g,expected);
      raws.add(raw);meals.add(dish)
    }
  }
  assert.equal(raws.size,28);assert.equal(meals.size,28);
  assert.equal(Cooking.presets[preset].variants.length,28);
  assert(!Cooking.valid({recipe:preset}))
});
test('a whole wrapper goes straight into a bun, keeping the filling, water and thickness across storage',()=>{
  for(const store of [true,false])for(const liquid of ['waterJug','egg']){
    const egg=liquid==='egg',dough=egg?'eggDough':'dough',sheet=egg?'eggSheet':'doughSheet';
    let g=kitchen();
    assert(g.award({flour:1,[liquid]:1,scallion:1}));
    assert(g.award({porkMince:1,codMince:1},{},false,2));
    const recipe=Cooking.plan('porkCodBun',liquid);
    assert(!recipe.list.some(p=>p.output==='doughPortions'||p.output==='smallSheet'));
    start(g,board,'flour',liquid);
    if(egg)finish(g,'eggFlour');
    else{
      assert.equal(act(g,board,'gesture',{path:[[50,55]],seconds:Kitchen.pourSeconds*1.5}),'');
      assert.equal(act(g,board,'finish'),'')
    }
    assert.equal(act(g,board,'continue',{inputs:[egg?'eggFlour':'wetFlour']}),'');
    finish(g,dough);
    assert.equal(act(g,board,'continue',{inputs:[dough]}),'');
    finish(g,sheet);
    assert.equal(act(g,board,'continue',{inputs:[sheet]}),'');
    assert.equal(Kitchen.step(g.own.kitchen),'cut');
    assert.equal(act(g,board,'combine',{inputs:['codMince',sheet]}),'');
    assert.equal(act(g,board,'combine',{inputs:['codMince',sheet,'porkMince']}),'');
    assert.equal(Kitchen.filling(g.own.kitchen,[[24,45],[50,55]]).grab,'mince');
    gesture(g,'fill');
    g=Game.create();
    assert.equal(g.own.kitchen.progress,1);
    finish(g,'rawPorkCodBun');
    const raw='rawPorkCodBun';
    assert.equal(Kitchen.result(g.own.kitchen),raw);
    if(store){
      take(g,raw);
      const item=g.pack().items.find(i=>i.k===raw);
      assert.equal(item.thickness,2);assert.equal(item.quality,2);
      assert.equal(item.waterLevel??100,egg?100:150);
      assert(!g.bagOp({action:'eat',id:item.id}));
      assert(wh.move(g,{id:item.id}))
    }
    g=Game.create();
    const action=store?'start':'continue',inputs=[raw];
    assert(act(g,'pot',action,{inputs}));
    assert.equal(act(g,'oven',action,{inputs,spices:['scallion']}),'');
    assert.equal(g.own.kitchen.thickness,2);
    assert.equal(g.own.kitchen.waterLevel,egg?100:150);
    assert.equal(act(g,'oven','fire',{level:2}),'');
    for(let i=0;i<19;i++)g.kitchen.tick(find(g,'oven'),.25);
    assert.equal(act(g,'oven','finish'),'');
    assert.equal(Kitchen.score(g.own,g.own.kitchen),egg?100:72);
    take(g,'porkCodBun');
    assert.deepEqual(g.own.cookbook,['buns']);
    assert.deepEqual(g.pack().items.find(i=>i.dish).dish.spices,['scallion']);
    for(const k of ['flour',liquid,'porkMince','codMince','scallion',raw])assert(!Kitchen.stock(g.own)[k])
  }
});
test('an untouched ball can change tools, and cutting it is distinct from slicing a sheet after reload',()=>{
  for(const key of ['dough','eggDough']){
    let g=kitchen();
    assert(g.award({[key]:1}));
    start(g,board,key);
    assert.equal(Kitchen.step(g.own.kitchen),'roll');
    const change=tool=>act(g,board,'combine',{inputs:[key],tool});
    assert(change('fill'));
    assert.equal(change('cut'),'');
    assert.equal(change('roll'),'');
    assert.equal(change('cut'),'');
    assert.equal(drag(g,[50,40],[50,68]),'');
    assert(change('roll'));
    g=Game.create();
    assert.deepEqual(g.own.kitchen.inputs,[key]);
    assert.deepEqual(g.own.kitchen.cuts,[50]);
    assert.equal(act(g,board,'finish'),'');
    assert.equal(act(g,'oven','continue',{inputs:['doughPortions']}),'');
    assert.equal(g.own.bag[key],1);
    finish(g,'miniBread');
    take(g,'miniBread');
    assert.equal(g.own.bag[key],0);
    assert.equal(g.pack().items.find(i=>i.dish).dish.score,100);
    assert(!g.own.bag.doughPortions)
  }
});

test('water follows a dumpling through storage or continuous work and is scored only at serving',()=>{
  function cook(seconds,store){
    let g=kitchen();
    assert(g.award({flour:1,waterJug:1}));
    assert(g.award({cabbageMince:1,porkMince:1},{},false,2));
    const level=Math.round(seconds*100/Kitchen.pourSeconds);
    function next(inputs,tool,station=board){
      const held=Kitchen.result(g.own.kitchen);
      assert.equal(g.own.kitchen.waterLevel,level);
      if(store)take(g,held);
      g=Game.create();
      assert.equal(act(g,station,store?'start':'continue',{inputs,tool}),'',held);
      assert.equal(g.own.kitchen.waterLevel,level)
    }
    start(g,board,'waterJug','flour');
    assert.equal(act(g,board,'gesture',{path:[[50,55]],seconds}),'');
    assert.equal(act(g,board,'finish'),'');
    next(['wetFlour'],'knead');finish(g,'dough');
    next(['dough'],'cut');finish(g,'doughPortions');
    next(['doughPortions'],'roll');
    for(let i=0;i<6;i++)gesture(g,'roll');
    assert.equal(act(g,board,'finish'),'');
    next(['porkMince','smallSheet'],'fill');
    assert.equal(act(g,board,'combine',{inputs:['porkMince','cabbageMince','smallSheet']}),'');
    assert.deepEqual(g.own.kitchen.inputs,['smallSheet','cabbageMince','porkMince']);
    assert.equal(g.own.kitchen.thickness,1);
    assert(drag(g,[76,45],[50,55]));
    assert.equal(drag(g,[24,45],[50,55]),'');
    g=Game.create();
    assert.equal(g.own.kitchen.progress,1);
    assert.equal(drag(g,[76,45],[50,55]),'');
    assert.equal(drag(g,[68,55],[50,55]),'');
    assert(drag(g,[68,55],[50,55]));
    assert.equal(drag(g,[32,55],[50,55]),'');
    assert.equal(Kitchen.result(g.own.kitchen),'rawCabbagePorkDumplings');
    assert.equal(Kitchen.score(g.own,g.own.kitchen),100);
    next(['rawCabbagePorkDumplings'],'boil','pot');
    assert.equal(g.own.kitchen.thickness,1);
    finish(g,'cabbagePorkDumplings');
    if(!store)for(const key of ['flour','waterJug','cabbageMince','porkMince'])assert.equal(g.own.bag[key],1);
    take(g,'cabbagePorkDumplings');
    for(const key of ['flour','waterJug','cabbageMince','porkMince','rawCabbagePorkDumplings'])assert(!g.own.bag[key]);
    return g.pack().items.find(i=>i.dish).dish.score
  }
  for(const store of [false,true]){
    const ideal=cook(2,store);
    assert.equal(ideal,100);
    assert.equal(cook(1,store),ideal-28);
    assert.equal(cook(3,store),ideal-28)
  }
});

test('a chosen catch follows its measurements across storage and never falls back to a different fish',()=>{
  let g=kitchen();
  const large=Fish.roll(()=>.75,'cod'),small=Fish.roll(()=>.25,'cod');
  for(const i of [large,small])assert(g.award({cod:1},{},false,i));
  assert(wh.move(g,{id:g.pack().items.find(i=>i.g===small.g).id}));
  assert.equal(Kitchen.catches(g.own,'cod')[0].g,small.g);
  start(g,board,'cod');
  assert.equal(g.own.kitchen.catch.g,small.g);
  assert.equal(act(g,board,'cancel'),'');
  assert(act(g,board,'start',{inputs:['cod'],catch:{...small,mm:0}}));
  assert.equal(act(g,board,'start',{inputs:['cod'],catch:large}),'');
  assert(wh.move(g,{id:g.pack().items.find(i=>i.k==='cod').id}));
  g=Game.create();
  assert.equal(g.own.kitchen.catch.g,large.g);
  const bad=structuredClone(g.own);
  bad.kitchen.catch.g=0;assert(!Kitchen.valid(bad));
  finish(g,'codFillets');take(g,'codFillets');
  assert.deepEqual(Kitchen.catches(g.own,'cod').map(i=>i.g),[small.g]);
  assert(wh.move(g,{k:'cod'}));
  start(g,board,'cod');finish(g,'codFillets');
  assert(g.bagOp({action:'leave',id:g.pack().items.find(i=>i.k==='cod').id,k:'cod'}));
  assert(g.award({cod:1},{},false,large));
  assert.match(act(g,board,'take'),/重新选料/);
  assert.equal(g.own.bag.cod,1);assert.equal(g.own.bag.codFillets,1)
});
test('drying whole or sliced bread until dark brown yields crushable bread',()=>{
  for(const bread of ['bread','breadSlices']){
    let g=kitchen();
    assert(g.award({[bread]:1}));
    start(g,'oven',bread);
    assert.equal(act(g,'oven','fire',{level:2}),'');
    for(let i=0;i<20;i++)g.kitchen.tick(find(g,'oven'),.25);
    assert.match(act(g,'oven','finish'),/深褐色/);
    assert.equal(g.own.bag[bread],1);
    for(let i=0;i<4;i++)g.kitchen.tick(find(g,'oven'),.25);
    if(bread==='bread')assert.equal(act(g,'oven','finish'),'');
    else g.kitchen.tick(find(g,'oven'),.25);
    assert.equal(g.own.kitchen.fire,0);
    g=Game.create();take(g,'dryBread');
    assert.equal(g.own.bag[bread],0);
    start(g,board,'dryBread');
    assert(act(g,board,'finish'));
    assert.equal(drag(g,[50,40],[50,55]),'');
    g=Game.create();
    assert.equal(g.own.kitchen.progress,.5);
    assert.equal(g.own.kitchen.roll,55);
    assert.equal(act(g,board,'finish'),'');
    assert.equal(g.own.kitchen.thickness,undefined);
    take(g,'breadCrumbs');
    assert.equal(g.own.bag.dryBread,0);assert.equal(g.own.bag.breadCrumbs,1);
    assert(!g.own.cookbook?.length)
  }
});
test('a plain loaf can dry on the first bake, with manual or automatic removal',()=>{
  for(const dough of ['dough','eggDough'])for(const manual of [true,false]){
    let g=kitchen();
    assert(g.award({[dough]:1},{},false,2));
    start(g,'oven',dough);assert.equal(act(g,'oven','fire',{level:2}),'');
    for(let i=0;i<(manual?23:26);i++)g.kitchen.tick(find(g,'oven'),.25);
    if(manual)assert.equal(act(g,'oven','finish'),'');
    assert.equal(g.own.kitchen.fire,0);assert.equal(g.own.bag[dough],1);
    g=Game.create();take(g,'dryBread');
    assert(!g.own.bag[dough]&&!g.own.bag.bread&&!g.own.cookbook?.length);
    prepare(g,board,['dryBread'],'breadCrumbs');
    assert.equal(g.own.bag.breadCrumbs,1)
  }
});

test('early, late and unattended dishes are collectible with low scores across all heating methods',()=>{
  for(const [station,inputs,id] of [
    ['oven',['porkChop'],'roastPork'],
    ['pot',['cutNoodles'],'noodles'],
    ['pot',['cookingOil','breadedCod'],'friedCod']
  ])for(const heat of [30,94,100]){
    const g=kitchen(),s=g.own;
    for(const key of inputs)assert(g.award({[key]:1},{},false,key==='cookingOil'?0:2));
    start(g,station,...inputs);
    const tool=Kitchen.step(s.kitchen);
    if(tool==='boil')assert.equal(act(g,station,'lid'),'');
    assert.equal(act(g,station,'fire',{level:3}),'');
    const o=find(g,station);
    for(let i=0;i<150&&s.kitchen.heat<heat;i++)g.kitchen.tick(o,.1);
    if(heat!==100)assert.equal(act(g,station,'finish'),'');
    const h=s.kitchen;
    assert(h.done&&!h.lid&&!h.fire);
    assert.equal(Kitchen.heatIssue(h),heat<65?'火候不足':'加热过久');
    assert.equal(Kitchen.result(h),id);
    const score=Kitchen.score(s,h);
    assert(score>=0&&score<=(heat===100?10:35));
    for(const key of inputs)assert.equal(s.bag[key],1);
    const loaded=Game.create();take(loaded,id);
    const dish=loaded.pack().items.find(i=>i.k==='dish').dish;
    assert.equal(dish.score,score);assert.equal(dish.quality||0,0);
    for(const key of inputs)assert(!loaded.own.bag[key]);
    assert(act(loaded,station,'take'))
  }
});

test('the frying pot rejects loose flour and crumbs even when all the ingredients are available',()=>{
  const g=kitchen();
  assert(g.award({cookingOil:1,flour:1,breadCrumbs:1,codFillets:1,squidRings:1,flouredCod:1,breadedSquid:1}));
  for(const base of ['codFillets','squidRings','flouredCod','breadedSquid']){
    for(const extra of [['flour'],['breadCrumbs'],['breadCrumbs','flour']]){
      const inputs=[base,'cookingOil',...extra];
      assert(!Kitchen.match('pot',inputs));
      assert(act(g,'pot','start',{inputs}));
      assert(!g.own.kitchen)
    }
  }
  assert(!Kitchen.match('pot',['codFillets','cookingOil']));
  assert(!Kitchen.match('pot',['squidRings','cookingOil']))
});
test('cod fillets fry with or without crumbs and carry seasoning into the burger',()=>{
  const scores=[];
  for(const coated of [false,true]){
    let g=kitchen();
    assert(g.award({cod:1},{},false,Fish.roll(()=>.4,'cod')));
    assert(g.award({flour:1,cookingOil:1,bread:2,garlic:1}));
    assert(!g.bagOp({action:'eat',id:g.pack().items.find(i=>i.k==='cod').id}));
    prepare(g,board,['cod'],'codFillets');
    prepare(g,'oven',['bread'],'dryBread');
    prepare(g,board,['dryBread'],'breadCrumbs');
    const coating=['flour','codFillets'],portion=coated?'breadedCod':'flouredCod';
    if(coated)coating.unshift('breadCrumbs');
    start(g,board,...coating);
    assert(act(g,board,'finish'));
    assert(act(g,board,'gesture',{path:[[1,1]]}));
    gesture(g,'coat');
    if(coated){
      assert(act(g,board,'take'));
      g=Game.create();
      assert.equal(g.own.kitchen.progress,1);
      gesture(g,'coat')
    }
    for(const k of coating)assert.equal(g.own.bag[k],1,k);
    take(g,portion);
    const piece=Game.create().pack().items.find(i=>i.k===portion);
    assert.equal(piece.quality,2);
    assert.equal(piece.crumbQuality,coated?2:undefined);
    const inputs=['cookingOil',portion];
    assert.equal(act(g,'pot','start',{inputs,spices:['garlic']}),'');
    assert.equal(Kitchen.step(g.own.kitchen),'fry');
    assert(!g.own.kitchen.prep);
    assert(act(g,'pot','lid'));assert(act(g,'pot','season',{item:'ginger'}));
    assert.equal(act(g,'pot','fire',{level:2}),'');
    assert.equal(g.own.bag.cookingOil,1);assert.equal(g.own.bag[portion],1);
    assert.equal(g.own.bag.breadCrumbs,coated?0:1);
    for(let i=0;i<17;i++)g.kitchen.tick(find(g,'pot'),.25);
    g.save();g=Game.create();
    assert.equal(g.own.kitchen.heat,68);
    assert.equal(act(g,'pot','finish'),'');
    take(g,'friedCod');
    for(const k of [...inputs,'flour','codFillets','garlic'])assert.equal(g.own.bag[k],0,k);
    assert.equal(g.own.bag.breadCrumbs,coated?0:1);
    scores.push(g.pack().items.find(i=>i.dish).dish.score);
    prepare(g,board,['bread'],'breadSlices');
    prepare(g,board,['friedCod','breadSlices'],'codBurger');
    g=Game.create();
    assert.deepEqual(g.own.cookbook,['friedCod','codBurger']);
    const burger=g.pack().items.find(i=>i.dish);
    assert.equal(burger.dish.recipe,'codBurger');assert.deepEqual(burger.dish.spices,['garlic']);
    assert(g.bagOp({action:'eat',id:burger.id}));
    for(let i=0;i<120;i++)g.tick(1/60,{});
    assert.deepEqual(World.activeFood(g.own),burger.dish)
  }
  assert(scores[1]>scores[0]&&scores[1]<=100)
});
test('fried squid needs crumbs, keeps the selected seasoning and consumes each ingredient once on collection',()=>{
  let g=kitchen();
  assert(g.award({squid:1},{},false,Fish.roll(()=>.4,'squid')));
  assert(g.award({flour:1,cookingOil:1,bread:1,garlic:1}));
  prepare(g,board,['squid'],'squidRings');
  const coating=['breadCrumbs','flour','squidRings'];
  for(const key of coating)assert(!Kitchen.match(board,coating.filter(k=>k!==key)));
  assert.match(act(g,board,'start',{inputs:coating}),/面包糠/);
  prepare(g,'oven',['bread'],'dryBread');
  prepare(g,board,['dryBread'],'breadCrumbs');
  start(g,board,...coating);
  gesture(g,'coat');
  assert(act(g,board,'take'));
  gesture(g,'coat');
  take(g,'breadedSquid');
  for(const k of coating)assert.equal(g.own.bag[k],0,k);
  const inputs=['cookingOil','breadedSquid'];
  for(const key of inputs)assert(!Kitchen.match('pot',[key]));
  assert.equal(act(g,'pot','start',{inputs,spices:['garlic']}),'');
  assert.equal(Kitchen.step(g.own.kitchen),'fry');
  finish(g,'friedSquid');
  g=Game.create();
  for(const k of [...inputs,'garlic'])assert.equal(g.own.bag[k],1,k);
  take(g,'friedSquid');
  for(const k of [...inputs,'garlic'])assert.equal(g.own.bag[k],0,k);
  const meal=g.pack().items.find(i=>i.dish?.recipe==='friedSquid');
  assert.deepEqual(meal.dish.spices,['garlic']);
  assert.equal(Cooking.bonus(meal.dish).damage,3);
  assert(g.bagOp({action:'eat',id:meal.id}));
  for(let i=0;i<120;i++)g.tick(1/60,{});
  assert.deepEqual(World.activeFood(g.own),meal.dish);
  assert.deepEqual(Game.create().own.cookbook,['friedSquid'])
});
test('old frying batches keep heat and seasoning and charge the original coating once at pickup',()=>{
  for(const [raw,coated,output] of [
    ['codFillets','flouredCod','friedCod'],
    ['codFillets','breadedCod','friedCod'],
    ['squidRings','breadedSquid','friedSquid']
  ]){
    let g=kitchen();
    const inputs=['flour','cookingOil',raw];
    if(coated!=='flouredCod')inputs.unshift('breadCrumbs');
    const ingredients=[...inputs,'garlic'];
    assert(g.award(Object.fromEntries(ingredients.map(k=>[k,1]))));
    const done=coated==='breadedSquid';
    g.own.kitchen={station:'pot',inputs,spices:['garlic'],done,progress:0,heat:68,fire:done?0:2,lid:false};
    g.changed();
    g=Game.create();
    const h=g.own.kitchen;
    assert.deepEqual(h.inputs,[coated,'cookingOil']);
    assert.equal(Kitchen.result(h.previous),coated);
    assert.equal(h.previous.station,board);
    assert.equal(h.heat,68);assert.equal(h.fire,done?0:2);
    assert.deepEqual(h.spices,['garlic']);
    if(!done)assert.equal(act(g,'pot','finish'),'');
    g.save();g=Game.create();
    for(const k of ingredients)assert.equal(g.own.bag[k],1,k);
    assert(!g.own.bag[coated]);
    take(g,output);
    for(const k of ingredients)assert.equal(g.own.bag[k],0,k);
    assert.deepEqual(g.pack().items.find(i=>i.dish).dish.spices,['garlic']);
    assert(act(g,'pot','take'))
  }
});
test('the board opens through F and every stage ends with an explicit pickup, even across saves',()=>{
  const g=kitchen();
  let menu;g.menu=(page,o)=>menu=[page,o.kind];g.p.x=-.5;
  g.useNearby();assert.deepEqual(menu,['kitchen',board]);
  assert(act(g,board,'start',{inputs:['flour','waterJug']}));
  assert(g.award({waterJug:1,flour:1}));
  start(g,board,'waterJug','flour');
  assert.equal(Kitchen.motion(g.own.kitchen),'pour');
  assert.deepEqual(g.own.kitchen.prep,{item:'waterJug',amount:0});
  assert(act(g,'oven','gesture',{path:[[50,68],[50,42]]}));
  assert(act(g,board,'take'));
  assert(act(g,board,'gesture',{path:[[50,55],[50,55]]}));
  assert(act(g,board,'finish'));
  gesture(g,'pour');
  assert.equal(g.own.kitchen.prep.amount,1);
  assert(!Kitchen.result(g.own.kitchen));
  assert(act(g,board,'take'));
  assert.equal(act(g,board,'finish'),'');
  assert.equal(g.own.kitchen.waterLevel,100);
  assert.equal(g.own.kitchen.liquid,'waterJug');
  assert(act(g,board,'start',{inputs:['wetFlour']}));
  assert(!g.own.bag.wetFlour);
  assert.equal(g.own.bag.flour,1);
  take(g,'wetFlour');
  assert.equal(g.own.bag.flour,0);assert.equal(g.own.bag.waterJug,0);
  assert(act(g,board,'take'));
  start(g,board,'wetFlour');
  assert(act(g,board,'gesture',{path:[[50,72],[50,38]],seconds:.05}));
  gesture(g,'knead');
  let h=Game.create();
  assert.equal(h.own.kitchen.progress,1);
  assert(drag(h,[50,55],[50,55]));
  assert(drag(h,[1,2],[15,3]));
  assert.equal(drag(h,[50,72],[50,38]),'');
  assert.equal(drag(h,[39,55],[63,55]),'');
  assert.equal(drag(h,[56,65],[42,44]),'');
  assert.equal(h.own.kitchen.progress,4);
  const early=Kitchen.score(h.own,h.own.kitchen);
  for(let i=4;i<9;i++)gesture(h,'knead');
  h=Game.create();
  assert.equal(h.own.kitchen.progress,9);
  assert(Kitchen.score(h.own,h.own.kitchen)>early);
  assert(act(h,board,'take'));
  assert.equal(act(h,board,'finish'),'');
  assert.equal(h.own.bag.wetFlour,1);
  assert(act(h,'oven','fire',{level:2}));
  assert(act(h,board,'process',{action:'bake'}));
  take(h,'dough');
  assert(!h.own.cookbook?.length);
  assert.equal(h.own.bag.wetFlour,0);
  start(h,'oven','dough');
  assert(act(h,board,'fire',{level:3}));
  assert.equal(act(h,'oven','fire',{level:3}),'');
  assert(act(h,'oven','finish'));
  for(let i=0;i<30;i++)h.kitchen.tick(find(h,'oven'),.1);
  assert.equal(act(h,'oven','finish'),'');
  assert.equal(h.own.bag.dough,1);
  take(h,'bread');
  assert.equal(h.own.bag.bread,1);assert.equal(h.own.bag.dough,0);
  assert.deepEqual(h.own.cookbook,['bread'])
});
test('egg dough can be baked directly or rolled for noodles and fillings without water',()=>{
  for(const id of ['bread','noodles','cheeseBread','butterBread']){
    const g=kitchen(),s=g.own;
    wh.seed(s,{flour:1,cheese:1,butter:1});
    assert.match(act(g,board,'start',{inputs:['flour','egg']}),/鸡蛋/);
    wh.seed(s,{egg:1});
    assert.match(act(g,board,'start',{inputs:['flour','waterJug']}),/清水/);
    start(g,board,'egg','flour');
    assert.deepEqual(s.kitchen.prep,{item:'egg',amount:0});
    gesture(g,'crack');
    assert.equal(Kitchen.motion(s.kitchen),'split');
    assert(act(g,board,'gesture',{path:[[50,55]]}));
    gesture(g,'split');
    assert.equal(s.kitchen.liquid,'egg');
    assert.equal(wh.count(s,'egg'),1);
    take(g,'eggFlour');
    assert.equal(wh.count(s,'egg'),0);
    assert.equal(wh.count(s,'flour'),0);
    prepare(g,board,['eggFlour'],'eggDough');
    if(id==='bread')prepare(g,'oven',['eggDough'],'bread');
    else prepare(g,board,['eggDough'],'eggSheet');
    if(id==='noodles'){
      prepare(g,board,['eggSheet'],'cutNoodles');
      prepare(g,'pot',['cutNoodles'],'noodles')
    }
    if(id==='cheeseBread'||id==='butterBread'){
      const filling=id==='butterBread'?'butter':'cheese';
      prepare(g,board,[filling,'eggSheet'],filling+'Dough');
      prepare(g,'oven',[filling+'Dough'],id)
    }
    assert.equal(wh.count(s,'cheese'),id==='cheeseBread'?0:1);
    assert.equal(wh.count(s,'butter'),id==='butterBread'?0:1);
    assert.deepEqual(s.cookbook,[id])
  }
});
test('rolling, adding butter, placing cheese and folding either edge are distinct actions across saves',()=>{
  let g=kitchen();
  assert(g.award({dough:1,cheese:1}));
  assert(act(g,board,'start',{inputs:['cheese','dough']}));
  start(g,board,'dough');
  assert.equal(Kitchen.step(g.own.kitchen),'roll');
  assert(drag(g,[50,55],[50,55]));
  assert(act(g,board,'gesture',{path:[[50,70],[50,40]],seconds:.05}));
  gesture(g,'roll');
  g=Game.create();
  assert.equal(g.own.kitchen.progress,1);
  assert.equal(g.own.kitchen.roll,40);
  for(let i=1;i<4;i++)gesture(g,'roll');
  assert.equal(g.own.bag.dough,1);
  assert(act(g,board,'take'));
  assert.equal(act(g,board,'finish'),'');
  assert.equal(g.own.kitchen.thickness,2);
  take(g,'doughSheet');
  assert.equal(g.own.bag.dough,0);
  start(g,board,'cheese','doughSheet');
  const butter=[24,45],cheese=[76,45],center=[50,55],left=[32,55],right=[68,55];
  const add=()=>act(g,board,'add',{item:'butter'});
  assert.equal(g.own.kitchen.progress,0);
  assert(add());
  assert(!g.own.kitchen.inputs.includes('butter'));
  wh.seed(g.own,{butter:1});
  assert(act(g,board,'add',{item:'milk'}));
  assert.equal(add(),'');
  assert(add());
  assert(drag(g,cheese,center));
  assert(drag(g,butter,[8,35]));
  assert.equal(g.own.kitchen.progress,0);
  assert.equal(drag(g,butter,center),'');
  g=Game.create();
  assert.equal(g.own.kitchen.progress,1);
  assert(g.own.kitchen.inputs.includes('butter'));
  assert(drag(g,left,center));
  assert.equal(drag(g,cheese,center),'');
  assert.equal(g.own.kitchen.progress,2);
  assert.equal(drag(g,right,center),'');
  g=Game.create();
  const s=g.own;
  assert.equal(s.kitchen.progress,3);
  assert.equal(s.kitchen.fold,1);
  assert(drag(g,right,center));
  assert(act(g,board,'take'));
  assert.equal(drag(g,left,center),'');
  assert.equal(wh.count(s,'butter'),1);
  assert.equal(s.bag.cheese,1);assert.equal(s.bag.doughSheet,1);
  take(g,'cheeseDough');
  assert.equal(wh.count(s,'butter'),0);
  assert.equal(s.bag.cheese,0);assert.equal(s.bag.doughSheet,0)
});
test('butter can be set out first, cancelled without cost or left on the shelf',()=>{
  const g=kitchen(),s=g.own;
  assert(g.award({butter:1,cheese:1,eggSheet:1}));
  const before=Kitchen.stock(s);
  start(g,board,'butter','cheese','eggSheet');
  finish(g);
  assert.equal(act(g,board,'cancel'),'');
  assert.deepEqual(Kitchen.stock(s),before);
  prepare(g,board,['eggSheet','cheese'],'cheeseDough');
  assert.equal(s.bag.butter,1);
  assert(g.award({cheese:1,eggSheet:1}));
  prepare(g,board,['cheese','eggSheet','butter'],'cheeseDough');
  assert.equal(s.bag.butter,0);assert.equal(s.bag.cheeseDough,2)
});
test('butter by itself goes straight from filling the sheet to folding a butter roll',()=>{
  const g=kitchen(),s=g.own;
  assert(g.award({butter:1,doughSheet:1}));
  start(g,board,'butter','doughSheet');
  assert(drag(g,[76,45],[50,55]));
  assert.equal(drag(g,[24,45],[50,55]),'');
  assert.equal(s.kitchen.progress,2);
  const restored=Game.create();
  finish(restored);
  take(restored,'butterDough');
  assert.equal(restored.own.bag.butter,0);
  assert.equal(restored.own.bag.doughSheet,0);
  prepare(restored,'oven',['butterDough'],'butterBread');
  assert.deepEqual(restored.own.cookbook,['butterBread'])
});
test('the same rolled thickness survives storage and earns different scores in apple pie and butter bread',()=>{
  const scores=[];
  for(const thickness of [1,2,3]){
    let g=kitchen();
    const sheet=thickness===2?'eggSheet':'doughSheet';
    assert(g.award({[sheet]:2},{},false,{thickness}));
    assert(g.award({appleFruit:1,butter:1,clove:1}));
    start(g,board,'appleFruit');
    for(const x of [43,50,57])assert.equal(act(g,board,'gesture',{path:[[x,55]]}),'');
    assert.equal(act(g,board,'finish'),'');
    take(g,'appleSlices');
    start(g,board,'appleSlices',sheet);
    assert(act(g,board,'add',{item:'butter'}));
    assert.equal(drag(g,[76,45],[50,55]),'');
    assert.equal(g.own.kitchen.progress,2);
    finish(g);
    take(g,'rawApplePie');
    const raw=g.pack().items.find(i=>i.k==='rawApplePie');
    assert.equal(raw.thickness,thickness);
    assert(wh.move(g,{id:raw.id}));
    g=Game.create();
    assert.equal(act(g,'oven','start',{inputs:['rawApplePie'],spices:['clove']}),'');
    assert.equal(g.own.kitchen.thickness,thickness);
    finish(g);
    take(g,'applePie');
    prepare(g,board,[sheet,'butter'],'butterDough');
    prepare(g,'oven',['butterDough'],'butterBread');
    const [pie,bread]=Game.create().pack().items.filter(i=>i.k==='dish').map(i=>i.dish);
    assert.equal(pie.recipe,'applePie');
    assert.equal(bread.recipe,'butterBread');
    assert.deepEqual(Cooking.bonus(pie),{energy:18+2*(pie.quality||0),hp:6,mana:4,regen:0,damage:0});
    scores.push([pie.score,bread.score])
  }
  assert.deepEqual(scores,[[100,50],[75,75],[50,100]])
});
test('half-folded two-step batches resume at the last edge without charging for butter',()=>{
  const g=kitchen();
  assert(g.award({dough:1,cheese:1}));
  g.own.kitchen={station:board,inputs:['dough','cheese'],liquid:'waterJug',progress:1,
    fire:0,heat:0,lid:false,done:false};
  g.changed();
  const restored=Game.create();
  assert.equal(restored.own.kitchen.progress,3);
  assert.equal(restored.own.kitchen.fold,-1);
  assert.equal(drag(restored,[68,55],[50,55]),'');
  take(restored,'cheeseDough');
  assert.equal(restored.own.bag.dough,0);
  assert.equal(restored.own.bag.cheese,0)
});
test('pouring is resumable, cancellation is free and pickup never silently swaps the liquid',()=>{
  let g=kitchen();
  assert(g.award({flour:1,egg:1,waterJug:1}));
  start(g,board,'flour','waterJug');
  assert(act(g,board,'choose',{item:'egg'}));
  const pour=seconds=>act(g,board,'gesture',{path:[[50,55]],seconds});
  assert(pour(0));assert(pour(-1));assert(pour(Infinity));
  assert.equal(pour(1),'');
  g=Game.create();
  const s=g.own;
  assert.deepEqual(s.kitchen.prep,{item:'waterJug',amount:.5});
  assert.equal(Kitchen.motion(s.kitchen),'pour');
  assert.equal(pour(1),'');
  assert.equal(s.kitchen.prep.amount,1);
  assert.equal(pour(60),'');
  assert.equal(s.kitchen.prep.amount,2);
  assert.equal(Kitchen.motion(s.kitchen),'pour');
  assert.equal(act(g,board,'finish'),'');
  assert.equal(s.kitchen.waterLevel,200);
  assert.equal(Kitchen.result(s.kitchen),'wetFlour');
  assert.equal(act(g,board,'cancel'),'');
  assert.equal(s.bag.waterJug,1);assert.equal(s.bag.flour,1);
  start(g,board,'flour','egg');
  gesture(g,'crack');
  const resumed=Game.create().own.kitchen;
  assert.equal(Kitchen.motion(resumed),'split');
  assert.deepEqual(resumed.prep,{item:'egg',amount:.2});
  gesture(g,'split');
  assert(Inventory.take(s.pack,'egg',1));s.bag.egg--;
  assert.match(act(g,board,'take'),/鸡蛋/);
  assert.equal(s.bag.waterJug,1);assert.equal(s.bag.flour,1);
  wh.seed(s,{egg:1});take(g,'eggFlour');
  assert.equal(s.bag.waterJug,1);assert.equal(wh.count(s,'egg'),0)
});
test('the same portion goes straight from pouring through cutting across saves, without borrowing a better stack',()=>{
  let g=kitchen();
  assert(g.award({waterJug:1,flour:1}));
  assert(g.award({dough:1},{},false,2));
  start(g,board,'flour','waterJug');
  assert.equal(act(g,board,'gesture',{path:[[50,55]],seconds:Kitchen.pourSeconds*1.5}),'');
  assert.equal(act(g,board,'finish'),'');
  for(const [input,output] of [['wetFlour','dough'],['dough','doughSheet'],['doughSheet','cutNoodles']]){
    assert.equal(act(g,board,'continue',{inputs:[input]}),'');
    g=Game.create();
    assert.equal(Kitchen.result(Kitchen.resting(g.own.kitchen)),input);
    assert.equal(g.own.kitchen.waterLevel,150);
    assert.equal(g.own.bag.flour,1);
    assert.equal(g.own.bag.waterJug,1);
    assert.equal(g.own.bag.dough,1);
    assert(!g.own.bag.wetFlour&&!g.own.bag.doughSheet);
    const forged=structuredClone(g.own);
    forged.kitchen.waterLevel=100;
    assert.throws(()=>Game.decode(forged));
    finish(g,output)
  }
  g=Game.create();
  take(g,'cutNoodles');
  const batch=g.pack().items.find(i=>i.k==='cutNoodles');
  assert.equal(batch.waterLevel,150);
  assert.equal(g.own.bag.dough,1);
  assert.equal(g.own.bag.waterJug,0);
  assert.equal(g.own.bag.flour,0);
  prepare(g,'pot',['cutNoodles'],'noodles');
  assert(g.pack().items.find(i=>i.dish?.recipe==='noodles').dish.score<=72)
});

test('a ready ingredient can be stored before the next gesture, or returned without charge',()=>{
  let g=kitchen();
  assert(g.award({waterJug:1,flour:1}));
  for(const action of ['cancel','take']){
    start(g,board,'flour','waterJug');
    assert.equal(act(g,board,'gesture',{path:[[50,55]],seconds:Kitchen.pourSeconds*.45}),'');
    assert.equal(act(g,board,'finish'),'');
    assert.equal(act(g,board,'continue',{inputs:['wetFlour']}),'');
    g=Game.create();
    assert.equal(act(g,board,action),'');
    assert.equal(g.own.bag.waterJug,action==='cancel'?1:0);
    assert.equal(g.own.bag.flour,action==='cancel'?1:0);
    assert(!g.own.kitchen)
  }
  assert.equal(g.pack().items.find(i=>i.k==='wetFlour').waterLevel,45);
  assert(!g.own.bag.dough)
});

test('water survives storage and later steps, with dry and soggy dough scoring lower only at serving',()=>{
  for(const recipe of ['bread','noodles','butterBread']){
    function cook(level){
      let g=kitchen();
      assert(g.award({flour:1,waterJug:1,butter:1}));
      const grades=[];
      for(const p of Cooking.plan(recipe).list){
        start(g,p.station,...p.inputs);
        if(p.output==='wetFlour'){
          assert.equal(act(g,board,'gesture',{path:[[50,55]],seconds:Kitchen.pourSeconds*level/100}),'');
          assert.equal(act(g,board,'finish'),'')
        }else finish(g,p.output);
        assert.equal(g.own.kitchen.waterLevel,level,p.output);
        if(p.output===recipe){
          const score=Kitchen.score(g.own,g.own.kitchen);
          take(g,recipe);
          // Ordinary bread stacks by count. Plated servings also save their exact score.
          if(recipe!=='bread'){
            const item=Game.create().pack().items.find(i=>i.dish?.recipe===recipe);
            assert.equal(item.dish.score,score)
          }
          return {score,grades}
        }
        take(g,p.output);
        const item=g.pack().items.find(i=>i.k===p.output);
        assert.equal(item.waterLevel??100,level,p.output);
        grades.push(item.quality||0);
        if(p.output==='dough')assert(wh.move(g,{id:item.id}));
        g=Game.create()
      }
    }
    const optimal=cook(100);
    for(const level of [50,150]){
      const meal=cook(level);
      assert.deepEqual(meal.grades,optimal.grades,recipe);
      assert(meal.score<optimal.score,recipe+' at '+level)
    }
  }
});
test('sliced tomatoes can be stored between cuts, then boiled with noodles from the pack in either order',()=>{
  for(const inputs of [['tomatoSlices','cutNoodles'],['cutNoodles','tomatoSlices']]){
    const g=kitchen();
    assert(g.award({tomato:1,dough:1}));
    prepare(g,board,['tomato'],'tomatoSlices');
    assert(wh.move(g,{id:g.pack().items.find(i=>i.k==='tomatoSlices').id}));
    const h=Game.create(),s=h.own;
    assert.equal(wh.count(s,'tomatoSlices'),1);
    prepare(h,board,['dough'],'doughSheet');
    prepare(h,board,['doughSheet'],'cutNoodles');
    assert(!s.cookbook?.length);
    start(h,'pot',...inputs);
    assert.equal(Kitchen.step(s.kitchen),'boil');
    finish(h);
    assert.equal(wh.count(s,'tomatoSlices'),1);
    assert.equal(s.bag.cutNoodles,1);
    assert(act(h,board,'take'));
    take(h,'tomatoNoodles');
    assert.equal(wh.count(s,'tomatoSlices'),0);
    assert.equal(s.bag.cutNoodles,0);
    assert.deepEqual(s.cookbook,['tomatoNoodles']);
    // The uneven tomato pieces and evenly cut noodles contribute equally.
    assert.deepEqual(Game.create().pack().items.find(i=>i.k==='dish').dish,{recipe:'tomatoNoodles',quality:1,score:70})
  }
});
test('sliced tomato is reusable after cancelling a soup, and finished salad can go on a sandwich',()=>{
  const g=kitchen(),s=g.own;
  assert(g.award({tomato:1,milk:1,cheese:1,bread:1}));
  prepare(g,board,['tomato'],'tomatoSlices');
  const inputs=['butter','tomatoSlices','milk'];
  assert.match(act(g,'pot','start',{inputs}),/黄油/);
  assert(g.award({butter:1}));
  start(g,'pot',...inputs);
  gesture(g,'stir');
  assert.equal(act(g,'pot','cancel'),'');
  assert.equal(s.bag.tomatoSlices,1);
  assert.equal(s.bag.tomato,0);
  assert.equal(s.bag.milk,1);assert.equal(s.bag.butter,1);
  prepare(g,board,['cheese','tomatoSlices'],'tomatoSalad');
  prepare(g,board,['bread'],'breadSlices');
  prepare(g,board,['tomatoSalad','breadSlices'],'sandwich');
  assert(!Kitchen.stock(s).tomatoSalad);
  assert.deepEqual(s.cookbook,['tomatoSalad','sandwich'])
});
test('sliced apples can be simmered into jam and the seasoned serving can be saved and spread on toast',()=>{
  let g=kitchen();
  assert(g.award({appleFruit:1,honey:1,bread:1,clove:1}));
  assert(act(g,'pot','start',{inputs:['appleFruit','honey']}));
  start(g,board,'appleFruit');
  for(const x of [43,50,57])assert.equal(act(g,board,'gesture',{path:[[x,55]]}),'');
  assert.equal(act(g,board,'finish'),'');
  take(g,'appleSlices');
  prepare(g,'pot',['honey','appleSlices'],'appleMash');
  assert(!g.own.cookbook?.length);
  assert.equal(act(g,'pot','start',{inputs:['appleMash'],spices:['clove']}),'');
  finish(g);take(g,'appleJam');
  const jam=g.pack().items.find(i=>i.dish?.recipe==='appleJam');
  assert.equal(jam.dish.score,100);
  assert.match(Cooking.describe(jam.dish),/苹果酱吐司/);
  assert(wh.move(g,{id:jam.id}));
  g=Game.create();
  prepare(g,board,['bread'],'breadSlices');
  prepare(g,board,['appleJam','breadSlices'],'appleToast');
  const toast=g.pack().items.find(i=>i.dish?.recipe==='appleToast').dish;
  assert.deepEqual(toast.spices,['clove']);
  assert.equal(Cooking.bonus(toast).mana,4);
  assert.equal(Cooking.bonus(toast).regen,3);
  assert.equal(g.own.bag.clove,0);
  assert(!Kitchen.stock(g.own).appleJam);
  assert.deepEqual(Game.create().own.cookbook,['appleJam','appleToast'])
});
test('pudding can go straight into the oven or return to the board for a saved layer of apple slices',()=>{
  let g=kitchen();
  assert(g.award({breadSlices:2,milk:2,egg:2,appleSlices:1}));
  for(let i=0;i<2;i++)prepare(g,'pot',['breadSlices','milk','egg'],'puddingMix');
  start(g,board,'puddingMix','appleSlices');
  gesture(g,'layer');
  assert.equal(act(g,board,'cancel'),'');
  assert.equal(g.own.bag.appleSlices,1);
  assert.equal(g.own.bag.puddingMix,2);
  prepare(g,'oven',['puddingMix'],'pudding');
  start(g,board,'appleSlices','puddingMix');
  assert(act(g,board,'finish'));
  gesture(g,'layer');
  g=Game.create();
  assert.equal(g.own.kitchen.progress,1);
  assert.equal(act(g,board,'finish'),'');
  take(g,'applePuddingMix');
  assert.deepEqual(g.own.cookbook,['pudding']);
  assert(wh.move(g,{id:g.pack().items.find(i=>i.k==='applePuddingMix').id}));
  g=Game.create();
  prepare(g,'oven',['applePuddingMix'],'applePudding');
  assert.deepEqual(g.own.cookbook,['pudding','applePudding']);
  assert(!Kitchen.stock(g.own).applePuddingMix);
  assert.equal(g.own.bag.appleSlices,0);
  assert.equal(g.own.bag.puddingMix,0)
});
test('a chop must be cooked before it can be eaten or put between bread slices, retaining its spices',()=>{
  let g=kitchen();
  assert(g.award({porkChop:1,bread:1,garlic:1}));
  assert(!g.bagOp({action:'eat',id:g.pack().items.find(i=>i.k==='porkChop').id}));
  prepare(g,board,['bread'],'breadSlices');
  assert(act(g,board,'start',{inputs:['breadSlices','porkChop']}));
  assert.equal(act(g,'oven','start',{inputs:['porkChop'],spices:['garlic']}),'');
  finish(g);
  take(g,'roastPork');
  const chop=g.pack().items.find(i=>i.dish?.recipe==='roastPork');
  assert.equal(chop.dish.score,100);
  assert.match(Cooking.describe(chop.dish),/猪排三明治/);
  assert(wh.move(g,{id:chop.id}));
  g=Game.create();
  prepare(g,board,['roastPork','breadSlices'],'porkSandwich');
  const meal=g.pack().items.find(i=>i.dish).dish;
  assert.deepEqual(meal.spices,['garlic']);
  assert.equal(Cooking.bonus(meal).damage,3);
  assert(!Kitchen.stock(g.own).roastPork);
  assert.equal(g.own.bag.garlic,0);
  assert.deepEqual(Game.create().own.cookbook,['roastPork','porkSandwich'])
});
test('apple chops can be stored before baking, and both preparation and oven timing affect the result',()=>{
  const scores=[];
  for(const [grade,ticks] of [[2,48],[2,41],[0,48]]){
    let g=kitchen();
    assert(g.award({porkChop:1}));
    assert(g.award({appleSlices:1},{},false,grade));
    prepare(g,board,['appleSlices','porkChop'],'applePorkPrep');
    assert(!g.own.cookbook?.length);
    g=Game.create();
    start(g,'oven','applePorkPrep');
    assert.equal(act(g,'oven','fire',{level:2}),'');
    for(let i=0;i<ticks;i++)g.kitchen.tick(find(g,'oven'),.1);
    assert.equal(act(g,'oven','finish'),'');
    take(g,'applePork');
    scores.push(g.pack().items.find(i=>i.dish).dish.score)
  }
  assert.equal(scores[0],100);
  assert(scores[1]<scores[0]&&scores[2]<scores[0])
});
test('one stroke is enough to stop and a continuous back-and-forth spread counts each pass',()=>{
  const g=kitchen(),s=g.own;
  assert(g.award({breadSlices:2},{},false,2));
  assert(g.award({dish:2},{},false,{dish:{recipe:'blueberryJam',quality:2,score:100}}));
  for(const n of [1,5]){
    start(g,board,'blueberryJam','breadSlices');
    const path=Array.from({length:n+1},(_,i)=>[i%2?66:34,55]);
    assert.equal(act(g,board,'gesture',{path}),'');
    assert.equal(s.kitchen.progress,n);
    assert.equal(act(g,board,'finish'),'');
    const score=Kitchen.score(s,s.kitchen);
    take(g,'blueberryToast');
    assert.equal(s.pack.items.filter(i=>i.dish?.recipe==='blueberryToast').at(-1).dish.score,score)
  }
  const [early,thorough]=s.pack.items.filter(i=>i.dish?.recipe==='blueberryToast');
  assert(early.dish.score<thorough.dish.score);
  assert(!early.dish.quality);
  assert.equal(thorough.dish.quality,2)
});
test('reversing a genuine mixing arc keeps the work already done, including a partial last circle',()=>{
  const g=kitchen();
  assert(g.award({strawberry:1,honey:1}));
  start(g,'pot','honey','strawberry');
  const arc=Array.from({length:6},(_,i)=>spoon(i));
  const path=[...arc,...arc.slice(0,5).reverse(),spoon(-1),spoon(-2)];
  assert.equal(act(g,'pot','gesture',{path}),'');
  const progress=g.own.kitchen.progress;
  assert(Math.abs(progress-1.2)<.001);
  assert.equal(act(g,'pot','finish'),'');
  assert.equal(Game.create().own.kitchen.progress,progress);
  take(g,'strawberryMash')
});
test('the selected appliance accepts only complete matching ingredient sets',()=>{
  const g=kitchen(),s=g.own;
  assert(g.award({flour:1,waterJug:1,tomato:2,bread:1,tomatoSlices:1,milk:1,egg:1,cutNoodles:1}));
  const before=Kitchen.stock(s);
  for(const inputs of [undefined,null,'tomato',[],['unknown'],['tomato','tomato'],['tomato','bread'],
    ['flour'],['waterJug'],['egg'],['flour','milk'],['flour','egg','waterJug'],['tomatoSlices','cutNoodles']]){
    assert(act(g,board,'start',{inputs}))
  }
  assert(act(g,board,'start',{recipe:'bread'}));
  assert(act(g,board,'start',{item:'tomato'}));
  assert(act(g,'oven','start',{inputs:['tomato']}));
  assert(act(g,'pot','start',{inputs:['tomatoSlices','milk']}));
  assert(act(g,'pot','start',{inputs:['cutNoodles','tomato']}));
  assert(act(g,'pot','start',{inputs:['cutNoodles','tomatoSlices','egg']}));
  assert(act(g,'pot','start',{inputs:['cutNoodles','cutNoodles']}));
  assert(!s.kitchen);
  assert.deepEqual(Kitchen.stock(s),before)
});
test('loading rejects invalid appliance, ingredients, progress and heating state',()=>{
  const g=kitchen(),s=g.own;
  assert(g.award({bread:1}));
  start(g,board,'bread');
  finish(g);
  for(const bad of [{station:'pot'},{inputs:['unknown']},{inputs:['bread','bread']},{inputs:[]},
    {done:1},{base:'bread'},{actions:['slice']},{recipe:'bread'},{progress:1},{fire:2},
    {lid:true},{liquid:'waterJug'},{prep:{item:'egg',amount:0}}]){
    const data=structuredClone(s);
    Object.assign(data.kitchen,bad);
    assert.throws(()=>Game.decode(data),JSON.stringify(bad))
  }
});
test('unselected legacy flour returns to the ingredient shelf without spending either liquid',()=>{
  const g=kitchen(),s=g.own;
  assert(g.award({flour:1,waterJug:1,egg:1}));
  for(const old of [{station:board,inputs:['flour'],done:false},{recipe:'bread',step:0},
    {base:'flour',actions:['knead'],step:0}]){
    const kitchen={...old,progress:0,heat:0,fire:0,lid:false,liquid:''};
    const restored=Game.decode({...structuredClone(s),kitchen});
    assert.equal(restored.kitchen,undefined);
    assert.deepEqual(restored.bag,s.bag)
  }
});
test('legacy mixing restores the selected pair and resumes the pour or cracked egg at the same point',()=>{
  for(const old of [{station:board,inputs:['flour'],done:false},{recipe:'bread',step:0},
    {base:'flour',actions:['knead'],step:0}]){
    for(const [item,amount,motion,output] of [['waterJug',.5,'pour','wetFlour'],['egg',.2,'split','eggFlour']]){
      const g=kitchen();
      assert(g.award({flour:1,waterJug:1,egg:1}));
      g.own.kitchen={...old,progress:0,heat:0,fire:0,lid:false,liquid:'',prep:{item,amount}};
      g.changed();
      const restored=Game.create(),s=restored.own;
      assert.deepEqual(s.kitchen.inputs,['flour',item]);
      assert.deepEqual(s.kitchen.prep,{item,amount});
      assert.equal(Kitchen.motion(s.kitchen),motion);
      if(motion==='pour'){
        assert.equal(act(restored,board,'gesture',{path:[[50,55]],seconds:Kitchen.pourSeconds/2}),'');
        assert.equal(act(restored,board,'finish'),'')
      }else gesture(restored,motion);
      assert.equal(s.kitchen.liquid,item);
      take(restored,output);
      assert.equal(s.bag.flour,0);assert.equal(s.bag[item],0);
      assert.equal(s.bag[item==='egg'?'waterJug':'egg'],1)
    }
  }
});
test('an old flour-only pickup keeps the added liquid and rejects mismatched pairs on reload',()=>{
  const g=kitchen(),s=g.own;
  assert(g.award({flour:1,waterJug:1,egg:1}));
  const batch={station:board,inputs:['flour'],done:true,progress:0,heat:0,fire:0,lid:false,liquid:'egg'};
  s.kitchen=Game.decode({...structuredClone(s),kitchen:batch}).kitchen;
  assert.deepEqual(s.kitchen.inputs,['flour','egg']);
  for(const bad of [{liquid:'waterJug'},{done:false,liquid:'',prep:{item:'waterJug',amount:.5}}]){
    const data=structuredClone(s);
    Object.assign(data.kitchen,bad);
    assert.throws(()=>Game.decode(data))
  }
  take(g,'eggFlour');
  assert.equal(s.bag.waterJug,1);assert.equal(s.bag.egg,0)
});
test('legacy recipe batches keep cooking progress and reject forged ingredient states',()=>{
  const s=kitchen().own;
  const load=values=>Game.decode({...structuredClone(s),kitchen:{recipe:'bread',step:0,progress:0,heat:0,fire:0,lid:false,...values}}).kitchen;
  assert.equal(load({}),undefined);
  assert.equal(load({progress:1}).liquid,'waterJug');
  for(const amount of [1,2]){
    const prep={item:'waterJug',amount};
    const pending=load({liquid:'',prep});
    assert.deepEqual(pending.prep,prep);
    assert.equal(Kitchen.motion(pending),'pour')
  }
  assert.equal(load({recipe:'noodles',step:1}).liquid,'egg');
  const oven=load({step:1,heat:58,fire:2});
  assert.equal(Kitchen.step(oven),'bake');
  assert.equal(oven.heat,58);assert.equal(oven.fire,2);
  assert(!Object.hasOwn(oven,'recipe'));
  for(const [recipe,step] of [['bread',2],['noodles',3],['tomatoSalad',1],['strawberryJam',2]]){
    const h=load({recipe,step});
    assert(!Object.hasOwn(h,'recipe'));
    assert.equal(Kitchen.result(h),recipe)
  }
  for(const bad of [{liquid:'milk'},{liquid:'',step:1},{liquid:'',progress:1},
    {liquid:'',prep:{item:'egg',amount:.9}},{liquid:'',prep:{item:'waterJug',amount:2.01}},
    {recipe:'pudding',liquid:'egg'},{liquid:'egg',prep:{item:'waterJug',amount:0}}]){
    assert.throws(()=>load(bad))
  }
});
test('legacy action histories resume unpaid work and charge raw ingredients only once',()=>{
  const g=kitchen(),s=g.own;
  assert(g.award({flour:1,egg:1,waterJug:1,tomato:1}));
  const load=values=>Game.decode({...structuredClone(s),kitchen:{
    base:'flour',actions:['knead'],step:0,progress:0,heat:0,fire:0,lid:false,...values
  }}).kitchen;
  assert.equal(load({liquid:''}),undefined);
  assert.equal(Kitchen.motion(load({liquid:'',prep:{item:'egg',amount:.2}})),'split');
  assert.equal(load({liquid:'waterJug',progress:4}).progress,4);
  assert.equal(Kitchen.result(load({base:'tomato',actions:['slice'],step:1})),'tomatoSlices');
  const bake=load({actions:['knead','bake'],step:1,liquid:'waterJug',fire:1,heat:42});
  assert.equal(Kitchen.step(bake),'bake');
  assert.equal(bake.heat,42);assert.equal(bake.fire,1);
  for(const bad of [{base:'milk'},{actions:['slice']},{actions:['knead','unknown'],step:1},
    {actions:['knead','fill','bake'],step:1},{step:2}]){
    assert.throws(()=>load(bad))
  }
  s.kitchen=load({step:1,liquid:'egg'});
  take(g,'eggDough');
  assert.equal(s.bag.flour,0);assert.equal(s.bag.egg,0);
  assert.equal(s.bag.waterJug,1);
  prepare(g,'oven',['eggDough'],'bread');
  assert.equal(s.bag.waterJug,1);
  assert.deepEqual(s.cookbook,['bread'])
});
test('taking a finished legacy dish charges its original raw inputs without requiring the new intermediate',()=>{
  const g=kitchen(),s=g.own;
  assert(g.award({tomato:1,cheese:1}));
  s.kitchen={recipe:'tomatoSalad',step:1,progress:0,heat:0,fire:0,lid:false};
  g.changed();
  const restored=Game.create();
  assert(!restored.own.bag.tomatoSlices);
  take(restored,'tomatoSalad');
  assert.equal(restored.own.bag.tomato,0);
  assert.equal(restored.own.bag.cheese,0);
  assert.deepEqual(restored.own.cookbook,['tomatoSalad'])
});
test('a ground pot can mix fruit but needs a stove to boil, and a lid speeds up heating',()=>{
  const g=kitchen(),s=g.own;
  assert(g.award({blueberry:1,honey:1}));
  const pot=find(g,'pot'),stove=find(g,'stove');
  assert.equal(g.kitchen.station(stove),pot);
  stove.z++;
  prepare(g,'pot',['honey','blueberry'],'blueberryMash');
  assert.match(act(g,'pot','start',{inputs:['blueberryMash']}),/灶台/);
  stove.z--;
  start(g,'pot','blueberryMash');
  stove.z++;
  assert(act(g,'pot','fire',{level:3}));
  stove.z--;
  assert.equal(act(g,'pot','fire',{level:1}),'');
  g.kitchen.tick(pot,.2);const open=s.kitchen.heat;
  assert.equal(act(g,'stove','lid'),'');
  g.kitchen.tick(pot,.2);assert(s.kitchen.heat>2*open);
  assert.throws(()=>Game.decode({...structuredClone(s),cookbook:['unknown']}));
  assert.equal(act(g,'pot','cancel'),'');
  assert(!s.cookbook?.length);assert.equal(s.bag.blueberryMash,1);
  assert.equal(s.bag.honey,0)
});
test('toast uses the chosen jam, and pickup into a full backpack never destroys stored food',()=>{
  const g=kitchen(),s=g.own;
  assert(g.award({dish:1},{},false,{dish:{recipe:'blueberryJam'}}));
  const shelf=wh.seed(s,{bread:1});
  prepare(g,board,['bread'],'breadSlices');
  assert(wh.move(g,{id:g.pack().items.find(i=>i.k==='breadSlices').id}));
  const inputs=['strawberryJam','breadSlices'];
  assert.match(act(g,board,'start',{inputs}),/草莓酱/);
  assert.equal(Kitchen.stock(s).blueberryJam,1);
  shelf.grid=Inventory.insert(shelf.grid,{dish:1},{dish:{recipe:'strawberryJam'}}).pack;
  start(g,board,...inputs);
  assert.equal(Kitchen.step(s.kitchen),'spread');
  finish(g);
  while(g.award({dish:1},{},false,{dish:{recipe:'tomatoSoup'}})){}
  const before=structuredClone(shelf.grid);
  assert(act(g,board,'take'));
  assert.deepEqual(shelf.grid,before);assert(s.kitchen);
  assert(!s.cookbook?.length);
  assert(Inventory.take(s.pack,'dish',1,s.pack.items.find(i=>i.dish?.recipe==='tomatoSoup').id));s.bag.dish--;
  take(g,'strawberryToast');
  assert.equal(Kitchen.stock(s).blueberryJam,1);
  assert(!Kitchen.stock(s).strawberryJam)
});
