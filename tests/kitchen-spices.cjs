'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const {simmer,spoon}=require('./kitchen-fixture.cjs');
const wh=require('./warehouse-fixture.cjs');
const spices=['scallion','ginger','garlic','clove','starAnise','salt'];
const board='cuttingBoard';
function kitchen(goods){
  const g=island(),s=g.own;
  s.level=3;s.minute=600;s.plots={};s.objects=[];
  for(const [kind,x,z] of [[board,-2,1],['oven',0,-1],['stove',2,1],['pot',2,1]]){
    s.learned.push(kind);s.objects.push({kind,x,z,y:0,built:true})
  }
  g.changed(true);
  assert(g.award(goods));
  return g
}
const station=(g,kind)=>g.own.objects.find(o=>o.kind===kind);
const act=(g,action,data,kind='pot')=>g.kitchen.command(station(g,kind),action,data);
const item=(g,k='dish')=>g.pack().items.find(i=>i.k===k);
function heat(g){
  assert.equal(act(g,'fire',{level:2}),'');
  simmer(g,station(g,'pot'));
  assert.equal(act(g,'finish'),'')
}
function take(g,kind='pot'){
  assert(Kitchen.valid(g.own));
  assert.equal(act(g,'take',{},kind),'');
  assert(Inventory.valid(g.pack(),g.own.bag));
  return item(g).dish
}
function boil(g,inputs,spices){
  assert.equal(act(g,'start',{inputs,spices}),'');
  heat(g);
  return take(g)
}
function eat(g){
  assert(g.bagOp({action:'eat',id:item(g).id}));
  for(let i=0;i<120;i++)g.tick(1/60,{});
  assert(!item(g));
  return World.foodBonus(g.own)
}

test('a batch accepts all six spices in any order and spends each once, even if it gives no bonus',()=>{
  let g=kitchen({cutNoodles:1});
  wh.seed(g.own,Object.fromEntries(spices.map(k=>[k,2])));
  const picks=[...spices].reverse();
  assert.equal(act(g,'start',{inputs:['cutNoodles'],spices:picks}),'');
  assert.deepEqual(g.own.kitchen.spices,spices);
  picks.length=0;
  g=Game.create();
  assert.deepEqual(g.own.kitchen.spices,spices);
  heat(g);
  for(const k of spices)assert.equal(wh.count(g.own,k),2);
  g=Game.create();
  assert.deepEqual(take(g),{recipe:'noodles',score:40,spices});
  for(const k of spices)assert.equal(wh.count(g.own,k),1);
  assert.deepEqual(g.own.cookbook,['noodles']);
  assert.deepEqual(Cooking.bonus({recipe:'noodles',spices:['clove']}),Cooking.bonus({recipe:'noodles'}))
});

test('only an open boiling pot accepts extra spices and the fire keeps its progress',()=>{
  let g=kitchen({cutNoodles:1,tomatoSlices:1,garlic:2,starAnise:1,strawberry:1,honey:1});
  const season=item=>act(g,'season',{item});
  assert.equal(act(g,'start',{inputs:['strawberry','honey']}),'');
  assert(season('garlic'));
  assert.equal(act(g,'cancel'),'');
  assert.equal(act(g,'start',{inputs:['cutNoodles','tomatoSlices'],spices:['starAnise']}),'');
  assert.equal(act(g,'fire',{level:2}),'');
  g.kitchen.tick(station(g,'pot'),.25);
  const {heat:initial}=g.own.kitchen;
  assert(initial>0);
  assert.equal(act(g,'lid'),'');
  assert(season('garlic'));
  assert.deepEqual(g.own.kitchen.spices,['starAnise']);
  assert.equal(act(g,'lid'),'');
  for(const key of ['starAnise','ginger','tomato'])assert(season(key));
  assert.equal(season('garlic'),'');
  assert(season('garlic'));
  g=Game.create();
  assert.deepEqual(g.own.kitchen.spices,['garlic','starAnise']);
  assert.equal(g.own.kitchen.heat,initial);
  assert.equal(g.own.kitchen.fire,2);
  assert.equal(g.own.bag.garlic,2);
  simmer(g,station(g,'pot'));
  assert.equal(act(g,'finish'),'');
  assert(season('garlic'));
  assert.deepEqual(take(g),{recipe:'tomatoNoodles',score:40,spices:['garlic','starAnise']});
  assert.equal(g.own.bag.garlic,1);
  assert.equal(g.own.bag.starAnise,0)
});

test('cancellation is free and a missing spice leaves the entire batch available for retry',()=>{
  const g=kitchen({cutNoodles:1,ginger:1}),s=g.own;
  const order={inputs:['cutNoodles'],spices:['ginger','scallion']};
  assert(act(g,'start',order));assert(!s.kitchen);
  wh.seed(s,{scallion:1});
  const stock=Kitchen.stock(s);
  assert.equal(act(g,'start',order),'');
  heat(g);
  assert.equal(act(g,'cancel'),'');
  assert.deepEqual(Kitchen.stock(s),stock);
  assert.equal(act(g,'start',order),'');
  heat(g);
  assert(g.bagOp({action:'leave',id:item(g,'ginger').id}));
  const before=structuredClone([g.pack(),wh.building(s).grid,s.kitchen,s.bag]);
  assert(act(g,'take'));
  assert.deepEqual([g.pack(),wh.building(s).grid,s.kitchen,s.bag],before);
  assert(!s.cookbook?.length);
  assert(g.award({ginger:1}));
  assert.deepEqual(take(g),{recipe:'noodles',score:40,spices:['scallion','ginger']});
  assert.equal(s.bag.cutNoodles,0);assert.equal(s.bag.ginger,0);
  assert.equal(wh.count(s,'scallion'),0)
});

test('a rare bowl retains its seasoning through storage, drops, pickup, eating and reloading',()=>{
  let g=kitchen({scallion:1,ginger:1});
  assert(g.award({cutNoodles:1},{},false,2));
  const expected={recipe:'noodles',quality:2,score:100,spices:['scallion','ginger']};
  const bonus={energy:22,hp:7,mana:0,regen:3,damage:0};
  assert.deepEqual(boil(g,['cutNoodles'],['ginger','scallion']),expected);
  assert.deepEqual(Cooking.bonus(item(g).dish),bonus);
  Inventory.copy(g.pack()).items.find(i=>i.k==='dish').dish.spices.pop();
  assert.deepEqual(item(g).dish,expected);
  assert(wh.move(g,{id:item(g).id}));
  g=Game.create();
  assert.deepEqual(wh.building(g.own).grid.items.find(i=>i.k==='dish').dish,expected);
  assert(wh.move(g,{k:'dish'}));
  assert(g.bagOp({action:'leave',id:item(g).id}));
  g=Game.create();
  const [drop]=g.groundDrops();
  assert.deepEqual(drop.dish,expected);
  Object.assign(g.p,{x:drop.x,z:drop.z,y:drop.y});
  g.useNearby();
  assert.deepEqual(item(g).dish,expected);
  assert.deepEqual(eat(g),bonus);
  g=Game.create();
  assert.deepEqual(g.own.dishBuff,expected);
  assert.deepEqual(World.foodBonus(g.own),bonus);
  assert.equal(World.maxEnergy(g.pack(),g.own),122)
});

test('garlic and star anise add attack and health to tomato noodles without changing their quality',()=>{
  const g=kitchen({garlic:1,starAnise:1});
  assert(g.award({tomatoSlices:1,cutNoodles:1},{},false,1));
  const dish=boil(g,['tomatoSlices','cutNoodles'],['starAnise','garlic']);
  assert.deepEqual(dish,{recipe:'tomatoNoodles',quality:1,score:70,spices:['garlic','starAnise']});
  const expected={energy:17,hp:12,mana:0,regen:0,damage:1};
  assert.deepEqual(Cooking.bonus(dish),expected);
  assert.deepEqual(eat(g),expected);
  assert.equal(g.p.maxHp,112);
  assert.equal(WeaponDamage.spellDamage(100,0,g.pack(),g.own),101)
});

test('stirring through more of the boil improves the bowl while the scallion bonus stays constant',()=>{
  let previous=-1;
  for(const [frames,grade] of [[0,0],[40,1],[80,2]]){
    const g=kitchen({scallion:1}),pot=station(g,'pot');
    assert(g.award({cutNoodles:1},{},false,2));
    assert.equal(act(g,'start',{inputs:['cutNoodles'],spices:['scallion']}),'');
    assert.equal(act(g,'fire',{level:2}),'');
    simmer(g,pot,frames);
    for(let i=frames;i<80;i++)g.kitchen.tick(pot,.1,[[62,55],[62,55]]);
    assert.equal(act(g,'finish'),'');
    const dish=take(g);
    assert(dish.score>previous);
    previous=dish.score;
    assert.equal(dish.quality||0,grade);
    assert.deepEqual(dish.spices,['scallion']);
    assert.deepEqual(eat(g),{energy:15+2*grade,hp:7,mana:0,regen:3,damage:0})
  }
});

test('slow and fast circles both work, but rocking, holding and stirring under a lid do not',()=>{
  const cook=(motion,covered=false)=>{
    const g=kitchen({}),pot=station(g,'pot');
    assert(g.award({wideStrips:1},{},false,2));
    assert.equal(act(g,'start',{inputs:['wideStrips']}),'');
    if(covered)assert.equal(act(g,'lid'),'');
    assert.equal(act(g,'fire',{level:2}),'');
    for(let i=0;g.own.kitchen.heat<71;i++)g.kitchen.tick(pot,.1,[motion(i),motion(i+1)]);
    assert.equal(act(g,'finish'),'');
    return take(g)
  };
  const slow=cook(i=>spoon(-i*.45)),fast=cook(spoon);
  assert.equal(slow.quality,2);
  assert.equal(fast.quality,2);
  assert(slow.score<fast.score);
  const idle=cook(()=>spoon(0));
  assert(!idle.quality);
  assert.deepEqual(cook(i=>spoon(i%2*2.5)),idle);
  assert.deepEqual(cook(spoon,true),idle);
  assert(!cook(i=>spoon(Math.min(i,10))).quality)
});

test('hot stirring survives a save and overheating keeps the finished bowl',()=>{
  let g=kitchen({fineStrips:1});
  assert.equal(act(g,'start',{inputs:['fineStrips']}),'');
  assert.equal(act(g,'fire',{level:2}),'');
  simmer(g,station(g,'pot'),30);
  const before=structuredClone(g.own.kitchen);
  assert(before.stirred>0&&before.turns>0);
  g.changed();
  g=Game.create();
  assert.deepEqual(g.own.kitchen,before);
  for(const extra of [{turns:-1},{turns:Infinity},{stirred:before.heat+1},{stirred:NaN}]){
    assert.throws(()=>Game.decode({...structuredClone(g.own),kitchen:{...before,...extra}}))
  }
  for(let i=0;i<40&&g.own.kitchen.fire;i++)g.kitchen.tick(station(g,'pot'),.25);
  const h=g.own.kitchen;
  assert.deepEqual([h.heat,h.fire,h.done],[100,0,true]);
  assert(h.stirred>0&&h.turns>0);
  assert.equal(g.own.bag.fineStrips,1);
  const dish=take(g);
  assert.equal(dish.recipe,'fineNoodles');assert(dish.score<=10);
  assert(!g.own.bag.fineStrips)
});

test('changing the seasonings replaces the active buff and an identical bowl cannot stack',()=>{
  const g=kitchen({cutNoodles:3,ginger:1,scallion:2});
  boil(g,['cutNoodles'],['ginger']);
  assert.equal(eat(g).energy,18);
  boil(g,['cutNoodles'],['scallion']);
  const bonus=eat(g);
  assert.equal(bonus.energy,15);assert.equal(bonus.regen,3);
  boil(g,['cutNoodles'],['scallion']);
  assert(!g.bagOp({action:'eat',id:item(g).id}));
  assert(item(g));
  assert.deepEqual(World.foodBonus(g.own),bonus)
});

test('clove in strawberry jam follows it onto toast and is never charged twice',()=>{
  let g=kitchen({strawberryMash:1,breadSlices:1,clove:1});
  const jam=boil(g,['strawberryMash'],['clove']);
  assert.equal(Cooking.bonus(jam).mana,4);
  assert.equal(g.own.bag.clove,0);
  assert(wh.move(g,{id:item(g).id}));
  g=Game.create();
  assert.equal(act(g,'start',{inputs:['breadSlices','strawberryJam']},board),'');
  for(let i=0;i<3;i++)assert.equal(act(g,'gesture',{path:[[37,49],[65,54]]},board),'');
  assert.equal(act(g,'finish',{},board),'');
  assert.deepEqual(take(g,board),{recipe:'strawberryToast',quality:1,score:64,spices:['clove']});
  assert.equal(wh.count(g.own,'dish'),0);
  assert.equal(eat(g).mana,4)
});

test('a new seasoning can join the one in a prepared ingredient but cannot duplicate it',()=>{
  const g=kitchen({strawberryMash:1,breadSlices:1,clove:2,ginger:1});
  boil(g,['strawberryMash'],['clove']);
  const inputs=['strawberryJam','breadSlices'];
  assert(act(g,'start',{inputs,spices:['clove']},board));
  assert.equal(act(g,'start',{inputs,spices:['ginger']},board),'');
  for(let i=0;i<3;i++)assert.equal(act(g,'gesture',{path:[[37,49],[65,54]]},board),'');
  assert.equal(act(g,'finish',{},board),'');
  assert.deepEqual(take(g,board),{recipe:'strawberryToast',quality:1,score:64,spices:['ginger','clove']});
  assert.equal(g.own.bag.clove,1);
  assert.equal(g.own.bag.ginger,0)
});

test('unseasoned saves keep scores on new meals and accept legacy dishes without them',()=>{
  let g=kitchen({cutNoodles:1});
  assert.equal(act(g,'start',{inputs:['cutNoodles']}),'');
  g=Game.create();
  assert(!Object.hasOwn(g.own.kitchen,'spices'));
  heat(g);
  assert.deepEqual(take(g),{recipe:'noodles',score:40});
  const legacy=structuredClone(g.own);
  delete legacy.pack.items.find(i=>i.k==='dish').dish.score;
  assert.deepEqual(Game.decode(legacy).pack.items.find(i=>i.k==='dish').dish,{recipe:'noodles'});
  g=Game.create();
  assert.deepEqual(eat(g),Cooking.bonus({recipe:'noodles'}));
  assert.deepEqual(Game.create().own.dishBuff,{recipe:'noodles',score:40})
});

test('only finished dishes accept valid, distinct seasonings and saved spice lists cannot forge buffs',()=>{
  const g=kitchen({cutNoodles:1,dough:1,ginger:2,scallion:1});
  for(const kind of [board,'oven']){
    assert(act(g,'start',{inputs:['dough'],spices:['ginger']},kind));
    assert(!g.own.kitchen)
  }
  const malformed=['ginger',{},['ginger','ginger'],['onion'],['toString'],[null],['ginger',42]];
  for(const list of malformed){
    assert(act(g,'start',{inputs:['cutNoodles'],spices:list}));
    assert(!g.own.kitchen)
  }
  assert.equal(act(g,'start',{inputs:['cutNoodles'],spices:['ginger']}),'');
  for(const list of [...malformed,[],['ginger','scallion']]){
    const s=structuredClone(g.own),dish={recipe:'noodles',spices:list};
    s.kitchen.spices=list;
    assert.throws(()=>Game.decode(s));
    assert(!World.validDish(dish));
    assert(Inventory.insert(g.pack(),{dish:1},{dish}).error);
    assert.throws(()=>Game.decode({...structuredClone(g.own),dishBuff:dish}))
  }
});
