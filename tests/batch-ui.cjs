'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const warehouse=require('./warehouse-fixture.cjs'),panel=require('./belt-fixture.cjs');

function setup(t,station='market'){
  const g=island(),s=g.own;
  if(station){
    s.objects.push({kind:station,x:-2,z:1,y:0,built:true});
    s.friends.push({id:s.queue.shift(),job:'trade'});
    World.markets(s)
  }
  s.pack=Inventory.empty();s.bag={};s.weapon='unarmed';
  assert(g.award({wood:4,stone:3,gun:1}));
  const {bar,click,listeners,event}=panel(g);
  const view=()=>g.container?bar.search():bar.view();
  let now=1000;
  t.mock.method(performance,'now',()=>now);
  const data=(k,source='main')=>{
    const p=source.startsWith('shelf-')?g.container.shelves[+source.slice(6)].grid:g.pack();
    return {object:String(p.items.find(i=>i.k===k).id),source}
  };
  function hold(item,duration=.5,end='pointerup',pointerType='touch'){
    const e=event(item,{button:0,pointerType});
    listeners.pointerdown(e);
    bar.update(duration);now+=duration*1000;
    listeners[end](e);
    if(end==='pointerup')listeners.click(e);
    now+=400
  }
  return {g,s,bar,view,hold,click,data}
}

test('a cancelled or short press never starts selection, a long press selects exactly once',t=>{
  const {bar,view,hold,click,data}=setup(t);
  view();hold(data('wood'),.2,'pointercancel');
  bar.update(.6);assert(!view().includes('batch-bar'));
  hold(data('wood'),.15);
  assert.match(view(),/item-popover/);
  bar.command('info');view();
  hold(data('wood'));
  assert.match(view(),/已选 1 组 · 4 件/);
  assert.doesNotMatch(view(),/item-popover/);
  click(data('stone'));assert.match(view(),/已选 2 组 · 7 件/);
  click(data('wood'));assert.match(view(),/已选 1 组 · 3 件/);
  assert(bar.cancelBatch());assert(!bar.cancelBatch());
  assert.doesNotMatch(view(),/batch-picked/)
});

test('sale confirmation tracks equal IDs in separate grids and can go back without selling anything',t=>{
  const {g,s,bar,view,hold,click,data}=setup(t);
  const a=warehouse.seed(s,{wood:3});
  const b={...a,x:a.x+1,grid:Inventory.insert(Inventory.storeGrid(),{wood:2}).pack};
  s.objects.push(b);warehouse.open(g);
  view();
  const keys=['main','shelf-0','shelf-1'].map(zone=>data('wood',zone));
  assert.equal(new Set(keys.map(i=>i.object)).size,1);
  hold(keys[1],.5,'pointerup','mouse');click(keys[0]);click(keys[2]);
  assert.match(view(),/已选 3 组 · 9 件/);
  const coins=World.cents(s.coins),unit=World.cents(World.quote(s,'wood').unit);
  bar.command('batchSell');
  const html=view();
  assert.match(html,/确认出售 9 件/);assert.equal(html.match(/class="batch-row"/g).length,3);
  assert(html.includes('合计 '+(9*unit/100)+' 金币'));
  assert(bar.cancelBatch());assert.match(view(),/已选 3 组/);
  assert.equal(s.bag.wood,4);assert.equal(World.cents(s.coins),coins);
  bar.command('batchSell');bar.command('batchConfirm');
  assert.equal(World.cents(s.coins),coins+9*unit);
  assert(!s.bag.wood);assert(!a.grid.items.length&&!b.grid.items.length);
  assert.doesNotMatch(view(),/batch-bar|batch-overlay/);
  bar.command('batchConfirm');assert.equal(World.cents(s.coins),coins+9*unit)
});

test('a partial sale from a stack leaves the rest alone in storage',t=>{
  const {g,s,bar,view,click,data}=setup(t);
  warehouse.seed(s,{stone:4});warehouse.open(g);
  view();click(data('stone','shelf-0'));bar.command('less');
  assert.match(view(),/出售 ×3/);
  bar.command('sell');assert.match(view(),/确认出售 3 件/);
  bar.command('batchConfirm');
  assert.equal(warehouse.count(s,'stone'),1);
  assert.equal(s.bag.stone,3)
});

test('staffing only the armoury never enables selling from a bag, warehouse or mixed selection',t=>{
  const {g,s,bar,view,hold,click,data}=setup(t,'armsMarket');
  warehouse.seed(s,{gun:1});warehouse.open(g);
  view();click(data('gun'));assert.doesNotMatch(view(),/pack:sell/);
  click(data('gun','shelf-0'));assert.doesNotMatch(view(),/pack:sell/);
  hold(data('gun'));click(data('gun','shelf-0'));
  assert.match(view(),/已选 2 组 · 2 件/);
  assert.doesNotMatch(view(),/pack:batchSell/);
  bar.command('batchSell');assert.doesNotMatch(view(),/batch-overlay/);
  assert.equal(warehouse.count(s,'gun'),1);assert.equal(s.bag.gun,1);
  assert.match(view(),/pack:batchLeave/)
});

test('without a trader, selected goods can still be dropped after review',t=>{
  const {g,s,bar,view,click,data}=setup(t,null);
  view();click(data('stone'));assert.doesNotMatch(view(),/pack:sell/);
  bar.command('multi');click(data('wood'));
  assert.doesNotMatch(view(),/pack:batchSell/);
  bar.command('batchLeave');assert.match(view(),/确认丢下 7 件/);
  bar.command('batchBack');assert.equal(g.groundDrops().length,0);
  bar.command('batchLeave');bar.command('batchConfirm');
  assert.equal(g.groundDrops().length,2);
  assert(!s.bag.stone&&!s.bag.wood);assert.equal(s.bag.gun,1)
});
