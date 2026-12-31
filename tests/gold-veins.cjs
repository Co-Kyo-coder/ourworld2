'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
const research=require('./route-research.cjs');
const placeContents=require('./loot-actions.cjs');
const maps=require('./routes-fixture.cjs').filter(m=>m.stage===2);
function miner(map){
  const a=tab(undefined,{maps:[map],seed:117});
  const g=a.g=a.ctx.Game.create(undefined,{resume:true});
  research(g,map);
  assert(g.award({collector:1}));
  return a
}
function approach(g,o){
  for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]){
    const x=o.x+dx,z=o.z+dz;
    if(g.w.solid(x,z)||g.w.floor(x,z)!==o.y)continue;
    Object.assign(g.p,{x,z,y:o.y});
    if(g.find()===o)return
  }
  assert.fail('Cannot gather '+[g.w.map.id,o.x,o.z])
}
const durability=g=>g.pack().items.find(i=>i.k==='collector').durability;

test('every gold vein is targetable, uses one collector charge and keeps its yield across reload',()=>{
  for(const map of maps){
    const {g,ctx}=miner(map),count=map.id==='goldrealm'?3:2;
    g.start(map);g.run.c.enemies=[];g.s.minute=720;
    const veins=g.w.objects.filter(o=>o.gold);
    for(const o of veins){
      approach(g,o);
      assert.match(g.interaction(o).label,/采集金矿石/)
    }
    const ore=veins.at(-1),index=g.w.objects.indexOf(ore);
    g.useNearby();
    assert.equal(g.p.gather.index,index);
    for(let i=0;i<143;i++)g.tick(1/60,{});
    assert(!ore.gone&&g.w.solid(ore.x,ore.z));
    assert.equal(durability(g),30);
    g.tick(1/60,{});
    assert(ore.gone&&!g.w.solid(ore.x,ore.z));
    assert.equal(durability(g),29);
    const {loot}=g.run.drops.find(d=>d.loot.goldOre);
    assert.equal(loot.goldOre,count);assert(!loot.ironOre&&!loot.goldIngot);
    const h=ctx.Game.create(undefined,{resume:true});
    assert(h.w.objects[index].gone&&h.w.objects[index].gold);
    assert.equal(durability(h),29);
    assert.equal(h.run.drops.filter(d=>d.loot.goldOre).length,1);
    h.useNearby();
    assert.equal(h.container.goods.goldOre,count);
    placeContents(h,ctx.Inventory);
    h.finish(true);
    assert.equal(h.own.bag.goldOre,count);
    h.start(map);
    assert(!h.w.objects[index].gone&&h.w.objects[index].gold)
  }
});

test('main route ore uses the miner’s accessory once, including when both originals and the reel are worn',()=>{
  for(const [gear,time] of [[['windSpool'],1.2],[['prospectorLens'],2.4],[['goldReel'],1.44],
      [['goldReel','windSpool','prospectorLens'],1.2]]){
    const map=maps.find(m=>m.id==='timberland'),{g}=miner(map);
    for(const [i,k] of gear.entries()){
      assert(g.award({[k]:1}));
      assert(g.bagOp({action:'wear',slot:'acc'+(i+1),id:g.pack().items.find(item=>item.k===k).id}))
    }
    g.start(map);g.run.c.enemies=[];g.s.minute=720;
    for(const [key,n] of [['goldOre',2],['ironOre',4]]){
      const o=g.w.objects.find(o=>o.kind==='ore'&&!!o.gold===(key==='goldOre'));
      approach(g,o);assert(g.interaction(o).label.includes(time+' 秒'));
      g.useNearby();assert.equal(g.p.gather.duration,time);
      for(let i=0;i<Math.ceil(time*60);i++)g.tick(1/60,{});
      assert(o.gone);
      const {loot}=g.run.drops.find(d=>d.loot[key]);
      if(gear.includes('prospectorLens'))assert.equal(loot[key],n+1);
      else if(gear.includes('goldReel'))assert([n,n+1].includes(loot[key]));
      else assert.equal(loot[key],n)
    }
    assert.equal(durability(g),28)
  }
});

test('co-op miners at the same seam generate only one shared pile, collectible by the guest',()=>{
  const map=maps.find(m=>m.id==='goldrealm'),a=miner(map),b=miner(map);
  const h=a.g,v=b.g,{host,guest,flush}=link(a,b);
  h.start(map);flush();h.run.c.enemies=[];h.s.minute=720;
  const ore=h.w.objects.find(o=>o.gold),index=h.w.objects.indexOf(ore);
  approach(h,ore);
  Object.assign(h.peer,{x:h.p.x,y:h.p.y,z:h.p.z});
  host(.1,{});flush();
  h.useNearby();v.useNearby();flush();
  assert(h.p.gather&&h.peer.gather);
  for(let i=0;i<155;i++){
    v.tick(1/60,{});guest(1/60,{});flush();
    h.tick(1/60,{});host(1/60,{});flush()
  }
  for(const g of [h,v]){
    assert(g.w.objects[index].gone);
    assert.equal(g.run.drops.filter(d=>d.loot.goldOre===3).length,1)
  }
  assert.equal(durability(h)+durability(v),59);
  v.useNearby();flush();
  assert.equal(v.container.goods.goldOre,3);
  placeContents(v,b.ctx.Inventory,flush);
  assert.equal(h.coop.loot.goldOre,3);assert(!h.run.loot.goldOre);
  h.finish(true);flush();
  assert.equal(b.ctx.Game.create().own.bag.goldOre,3)
});

test('gold veins have distinct warm nuggets and a matching opaque pick mask in every variant',()=>{
  global.window=global;
  global.document={createElement:require('./canvas-fixture.cjs').captureCanvas};
  global.ImageData=class{constructor(w,h){this.data=new Uint8ClampedArray(w*h*4)}};
  require('../src/nature.js');
  for(let variant=0;variant<8;variant++){
    const sprite=Nature.sprite('goldVein',variant);
    assert(sprite.contains(0,-8)&&!sprite.contains(0,-45));
    assert.notDeepEqual(sprite.canvas.rgba,Nature.sprite('ore',variant).canvas.rgba);
    let gold=0;
    const pixels=sprite.canvas.rgba;
    for(let i=0;i<pixels.length;i+=4){
      if(pixels[i]>210&&pixels[i+1]>120&&pixels[i+2]<100)gold++
    }
    assert(gold>40)
  }
});
