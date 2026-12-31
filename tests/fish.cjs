'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const wh=require('./warehouse-fixture.cjs');
const I=Inventory;
const catchOf=(k,length,weight=length)=>{
  const rolls=[length,weight];
  return Fish.roll(()=>rolls.shift(),k)
};
const award=(g,i,overflow=false)=>g.award({[i.k]:1},{},overflow,i);
const same=(i,expected)=>assert.deepEqual([i.mm,i.g],[expected.mm,expected.g]);

test('rarity, length and weight change the fight and appraisal from the same bite',()=>{
  const counts={};
  for(let j=0;j<100;j++){
    const i=Fish.roll(()=>(j+.5)/100);
    assert(Fish.valid(i.k,i));
    counts[i.k]=(counts[i.k]||0)+1
  }
  const catalog=Object.entries(Fish.species).sort(([,a],[,b])=>a.price-b.price);
  assert.equal(catalog.length,13);
  assert.equal(catalog.reduce((sum,[,f])=>sum+f.chance,0),100);
  let previous=-1;
  for(const [k,f] of catalog){
    assert.equal(counts[k],f.chance);
    assert.equal(World.db[k],f.name);
    assert(World.expeditionLoot.has(k)&&I.spec[k].tags.includes('渔获'));
    assert.equal(I.rank(k),f.quality);
    const small=catchOf(k,0),large=catchOf(k,1),thin=catchOf(k,.5,0),heavy=catchOf(k,.5,1);
    assert.equal(thin.mm,heavy.mm);assert(thin.g<heavy.g);
    assert(Fish.difficulty(small)>=0&&Fish.difficulty(large)<=1);
    assert(Fish.difficulty(thin)>previous);
    assert(Fish.difficulty(small)<Fish.difficulty(thin));
    assert(Fish.difficulty(thin)<Fish.difficulty(heavy));
    assert(Fish.difficulty(heavy)<Fish.difficulty(large));
    assert(World.saleValue(f.price,large)>World.saleValue(f.price,small));
    previous=Fish.difficulty(thin)
  }
});

test('a mixed catch survives a reload and each kind sells for its own appraisal',()=>{
  const g=island(),s=g.own;
  s.objects.push({kind:'market',x:-2,z:1,y:0,built:true});
  s.friends.push({id:s.queue.pop(),job:'trade'});
  const catches=Object.keys(Fish.species).map(k=>catchOf(k,.45));
  for(const i of catches)assert(award(g,i),i.k);
  g.save();
  const next=Game.create();
  for(const i of catches){
    const {k}=i,item=next.pack().items.find(o=>o.k===k);
    same(item,i);
    assert.equal(I.mass(item),i.g);
    const coins=World.cents(next.own.coins),value=World.saleValue(World.quote(next.own,k).unit,item);
    next.action('sell',k);
    assert.equal(next.own.bag[k],0,k);
    assert.equal(World.cents(next.own.coins),coins+World.cents(value),k)
  }
  assert(I.valid(next.pack(),next.own.bag))
});

test('a fish retains its measurements across pocket, warehouse, ground and save operations',()=>{
  const g=island(),k='blueBass',a=catchOf(k,.4),b=catchOf(k,.8);
  assert(award(g,a));assert(award(g,b));
  const [first,second]=g.pack().items.filter(i=>i.k===k);
  assert.equal(I.mass(first),a.g);
  assert(g.bagOp({action:'quickMove',id:first.id,k}));
  assert(g.pack().items.find(i=>i.id===first.id).pocket);
  assert(wh.move(g,{id:first.id,manual:true,x:1,y:1,rot:false}));
  assert(g.bagOp({action:'leave',id:second.id,k}));
  const h=Game.create();
  same(h.own.drops[0],b);
  same(wh.building(h.own).grid.items[0],a);
  assert(h.useNearby());assert(wh.move(h,{k}));
  const copies=h.pack().items.filter(i=>i.k===k);
  assert.equal(copies.length,2);
  same(copies[0],b);same(copies[1],a);
  assert(I.valid(h.pack(),h.own.bag))
});

test('actual weight governs bag relief, pocket moves and automatic delivery',()=>{
  const k='goldenTuna',large=catchOf(k,1),bag=I.empty();
  const pair=I.insert(bag,{[k]:2},large).pack;
  assert.equal(I.grams(pair),2*large.g);
  assert.equal(I.load(pair),2*large.g*85/100);
  const one=I.quickInsert(pair,k,1,pair.items[0].id).pack;
  assert.equal(I.load(one),large.g*185/100);
  assert.match(I.quickInsert(one,k,1,one.items[1].id).error,/负重/);
  assert.match(I.transfer(pair,one,{k,id:1,n:1,quick:true,g:1,mm:1}).error,/负重/);
  for(const store of [true,false]){
    const g=island();
    g.own.pack=one;g.own.bag=I.totals(one);
    g.own.weapon='unarmed';delete g.own.weaponId;
    if(store)wh.building(g.own);
    const extra=catchOf(k,.7);
    assert(award(g,extra,true));g.save();
    const s=Game.create().own;
    assert.equal(s.bag[k],2);
    same(store?wh.building(s).grid.items[0]:s.drops[0],extra)
  }
});

test('invalid measurements cannot enter bags, warehouses or saved drops',()=>{
  const g=island(),k='coralBream',i=catchOf(k,.5);
  for(const bad of [undefined,{}, {...i,g:0},{...i,g:1e6},{...i,mm:-2},{...i,mm:280.5},{...i,k:'wood'}]){
    assert(I.insert(g.pack(),{[k]:1},bad).error);
    assert(I.quickInsert(I.storeGrid(),k,1,undefined,false,bad).error);
    assert(I.place(I.empty(),k,1,0,0,false,false,bad).error)
  }
  assert(award(g,i));
  const item=g.pack().items.find(a=>a.k===k);
  item.g=0;assert.throws(()=>Game.decode(structuredClone(g.own)));
  item.g=i.g;assert(g.bagOp({action:'leave',id:item.id,k}));
  delete g.own.drops[0].mm;
  assert.throws(()=>Game.decode(structuredClone(g.own)))
});
