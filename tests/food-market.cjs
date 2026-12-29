'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {island}=require('./game-fixture.cjs').install({persist:true});
const wh=require('./warehouse-fixture.cjs');
const ingredients=['flour','waterJug','milk','egg','butter','strawberry','blueberry','appleFruit','honey','cheese','tomato','cabbage','porkChop',
  'cookingOil','scallion','ginger','garlic','clove','starAnise','salt'];

test('research, build and staff a food stall, then buy its full ingredients list',()=>{
  const g=island(),s=g.own;
  s.level=1;
  assert(World.buildGroups.设施.includes('foodMarket'));
  assert.match(World.missingSkill(s,'foodMarket'),/贸易站/);
  g.action('learn','market');g.action('learn','foodMarket');
  assert(World.knows(s,'foodMarket'));
  wh.seed(s,World.recipes.foodMarket);
  g.tool='hammer';g.build='foodMarket';g.work({x:-2,z:1,y:0});
  const [a]=World.markets(s);
  assert.equal(a.kind,'foodMarket');
  s.coins=100;
  g.action('buy','milk',null,a);assert.equal(s.coins,100);
  s.friends.push({id:s.queue.pop(),job:'idle'});
  g.action('worker',0,'trade',a.stall);
  assert(World.hasTrader(s,a));
  const lots=World.marketOffers(s,a);
  assert.deepEqual(lots.map(o=>o.k),ingredients);
  assert.equal(World.db.appleFruit,'苹果');
  assert.equal(lots.find(o=>o.k==='appleFruit').price,3);
  assert.equal(World.db.porkChop,'猪排');
  assert.equal(lots.find(o=>o.k==='porkChop').price,8);
  assert.equal(World.sell.porkChop,3.2);
  assert.equal(Inventory.spec.porkChop.g,260);
  assert.equal(Inventory.spec.porkChop.group,'material');
  for(const k of ['dish',...Cooking.ids,...Object.keys(Cooking.intermediates)]){
    g.action('buy',k,null,a);
    assert(!s.bag[k]&&!World.shop[k]&&!World.foodGoods[k],k)
  }
  assert.equal(s.coins,100);
  for(const {k,n,price,limit} of lots){
    assert.equal(n,1);
    assert.equal(limit,World.stockMultiplier);
    assert(price>World.quote(s,k).unit);
    assert(!World.acceptsSale(a.kind,k));
    const coins=s.coins;
    g.action('buy',k,null,a);
    assert.equal(s.coins,coins-price);
    assert.equal(s.bag[k],1)
  }
  const saved=Game.create().own,[station]=World.markets(saved);
  assert.equal(World.trader(saved,station).id,s.friends[0].id);
  assert.deepEqual(saved.bag,s.bag);
  assert(World.marketOffers(saved,station).every(o=>o.left===o.limit-1))
});

test('ingredient stock follows a stall, survives reloading, and refills at midnight',()=>{
  const g=island(),s=g.own;
  const shops=[-2,3].map(x=>({kind:'foodMarket',built:true,x,z:1,y:0}));
  s.objects.push(...shops);s.coins=100;
  for(const o of shops)s.friends.push({id:s.queue.shift(),job:'trade'});
  const [a,b]=shops;
  const {price,limit}=World.marketOffers(s,a).find(o=>o.k==='milk');
  for(let i=0;i<=limit;i++)g.action('buy','milk',null,a);
  assert.equal(s.coins,100-price*limit);
  assert.equal(s.bag.milk,limit);
  assert(World.marketOffers(s,b).every(o=>o.left===o.limit));
  a.z++;g.changed(true);
  const next=Game.create(),day=next.own.day,[shop]=World.markets(next.own);
  const shelf=()=>World.marketOffers(next.own,shop);
  assert.equal(shelf().find(o=>o.k==='milk').left,0);
  next.own.minute=1439.99;next.tick(.02,{});
  assert.equal(next.own.day,day+1);
  assert.deepEqual(shelf().map(o=>o.k),ingredients);
  assert(shelf().every(o=>o.left===o.limit))
});

test('recipe variants and ingredients have dedicated icons and independently rotating models',()=>{
  const {captureCanvas}=require('./canvas-fixture.cjs');
  global.document={createElement(tag){
    const canvas=captureCanvas(tag);
    canvas.toDataURL=()=>canvas.rgba.toString('base64');
    return canvas
  }};
  require('../src/icons.js');require('../src/item-models.js');
  const icons=new Set([Icons.url('stone')]),models=new Set();
  function draw(k,yaw){
    let pixels;
    ItemModels.draw({drawImage(c){pixels=c.rgba}},k,0,0,{scale:3.25,yaw});
    assert(pixels?.some(Boolean),k);
    return pixels.toString('base64')
  }
  for(const k of [...ingredients,...Object.keys(Fish.species),...Object.keys(Cooking.intermediates),'dish',...Cooking.ids]){
    const icon=Icons.url(k),front=draw(k,.36);
    assert(!icons.has(icon),k);icons.add(icon);
    assert(!models.has(front),k);models.add(front);
    assert.notEqual(front,draw(k,1.45),k);
    if(ingredients.includes(k)||Fish.isFish(k)||Object.hasOwn(Cooking.intermediates,k)){
      const rig=ItemModels.ingredientRig(k);
      assert(rig.boxes.length&&rig.boxes.every(b=>b.length===7&&rig.palette[b[6]]),k)
    }
    if(!Cooking.ids.includes(k)||k==='bread')continue;
    assert(!Inventory.spec[k]&&!World.sell[k],k);
    const rig=ItemModels.dishRig(k);
    assert.equal(rig,ItemModels.dishRig(k));
    assert.notEqual(rig,ItemModels.dishRig('dish'));
    assert(rig.boxes.every(b=>b.length===7&&rig.palette[b[6]]),k)
  }
});

test('food stall artwork supports preview, clerk display and quarter turns',()=>{
  require('./canvas-fixture.cjs')();
  const normal=Iso.model('foodMarket').pixels;
  assert.deepEqual(normal,Iso.model('foodMarket:preview').pixels);
  assert.notDeepEqual(normal,Iso.model('foodMarket:display').pixels);
  for(const turn of [0,1,2,3]){
    const art=kind=>Iso.model(Buildings.homeModel(kind,turn)).pixels;
    assert(art('foodMarket').some(Boolean));
    assert.notDeepEqual(art('foodMarket'),art('market'))
  }
});
