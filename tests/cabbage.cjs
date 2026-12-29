'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const wh=require('./warehouse-fixture.cjs');

test('cabbage seed can be bought, planted and harvested across a save',()=>{
  const g=island(),s=g.own;
  s.objects.push({kind:'market',x:-2,z:1,y:0,built:true});
  s.friends.push({id:s.queue.pop(),job:'trade'});
  s.coins=100;
  assert.equal(World.seedFor.cabbage,'cabbageSeed');
  assert(!World.seedChoices(s).includes('cabbageSeed'));
  s.marketSeed=0; // Follow a reproducible series of shipments.
  while(s.day<60&&!World.inStock(s,'cabbageSeed'))s.day++;
  g.action('buy','cabbageSeed');
  assert.equal(s.bag.cabbageSeed,4);
  assert(World.seedChoices(s).includes('cabbageSeed'));
  for(const tool of ['hoe','cabbageSeed','water']){
    g.select(tool);g.work({x:1,z:2,y:0})
  }
  assert.equal(s.bag.cabbageSeed,3);
  const next=Game.create(),plot=next.own.plots['1,2'];
  assert.equal(plot.plant,'cabbage');
  assert(plot.water);
  next.tick(World.cropTime,{});
  assert.equal(next.interaction(plot).icon,'cabbage');
  next.select('hoe');next.work(plot);
  assert.equal(plot.plant,null);
  assert.equal(next.own.bag.cabbage,2);
  assert.equal(next.own.bag.cabbageSeed,4);
  const coins=next.own.coins;
  next.action('sellAll','cabbage');
  assert(next.own.coins>coins);
  assert(!next.own.bag.cabbage)
});

test('a farmer stores cabbage and replants its seed without touching the backpack',()=>{
  const g=island(),s=g.own;
  wh.seed(s,{cabbageSeed:1});
  s.friends.push({id:s.queue.pop(),job:'farm'});
  g.tick(.1,{});
  const plot=Object.values(s.plots).find(p=>p.plant==='cabbage');
  assert(plot?.water);
  g.tick(World.cropTime,{});
  assert.equal(plot.plant,'cabbage');
  assert(plot.water&&plot.age===0);
  assert.equal(wh.count(s,'cabbage'),2);
  assert.equal(wh.count(s,'cabbageSeed'),0);
  assert(!s.bag.cabbage);
  assert.equal(World.available(Game.create().own,'cabbage'),2)
});

test('seed and cabbage have distinct icons, with three progressively larger field sprites',()=>{
  const {captureCanvas}=require('./canvas-fixture.cjs');
  global.document={createElement(tag){
    const canvas=captureCanvas(tag);
    canvas.toDataURL=()=>canvas.rgba.toString('base64');
    return canvas
  }};
  global.ImageData=class{constructor(w,h){this.data=new Uint8ClampedArray(w*h*4)}};
  require('../src/icons.js');
  require('../src/nature.js');
  const images=['stone','seed','cabbageSeed','cabbage','cabbageSlices','cabbageMince'].map(k=>Icons.url(k));
  assert.equal(new Set(images).size,images.length);
  for(let v=0;v<8;v++){
    const [sprout,green,ripe]=[0,1,2].map(i=>Nature.sprite('cabbage'+i,v).canvas);
    assert(sprout.height<green.height&&green.height<ripe.height);
    assert(sprout.width<green.width&&green.width<ripe.width)
  }
});
