'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
const {building}=require('./warehouse-fixture.cjs');

const surface=w=>Array.from(w.tiles,t=>[t.x,t.z,t.y]);

test('a visitor follows each expansion from level 3 to 12 using level-only layout deltas',()=>{
  const a=tab(),b=tab(),h=a.g,v=b.g;
  const store=building(h.own);
  h.own.level=3;h.changed(true);
  const {host,flush}=link(a,b),island=v.s;
  assert.equal(island.level,3);
  for(let level=4;level<=12;level++){
    const before=v.w.tiles.length;
    const result=a.ctx.Inventory.insert(store.grid,h.expandCost());
    assert(result.pack,result.error);store.grid=result.pack;
    h.action('expand',level);
    host(.06,{});flush();
    assert.equal(v.s.level,level-1);
    assert.equal(v.w.tiles.length,before);
    assert(h.own.expansionEnd);
    h.own.expansionEnd=1;
    host(.06,{});flush();
    assert.equal(v.s.level,level-1);
    h.action('confirmExpand',level);
    assert.equal(h.own.level,level);
    host(.06,{});
    const patches=a.wire.map(s=>JSON.parse(s)).filter(m=>m.type==='island');
    assert.equal(patches.length,1);
    const [patch]=patches;
    assert.equal(patch.level,level);
    assert(!patch.full&&!patch.objects&&!patch.edits&&!patch.plots);
    flush();
    assert.equal(v.s,island);
    assert.equal(v.s.level,level);
    assert(v.w.tiles.length>before);
    assert.deepEqual(surface(v.w),surface(h.w));
    assert.equal(v.own.level,0)
  }
});

test('a new visitor receives level 12 terrain and keeps it after malformed full or partial updates',()=>{
  const a=tab(),b=tab(),h=a.g,v=b.g;
  h.own.level=12;h.changed(true);
  link(a,b);
  assert.equal(v.s.level,12);
  assert.deepEqual(surface(v.w),surface(h.w));
  const island=v.s,world=v.w,day=island.day;
  v.fieldJobs.set('pending',{});
  for(const full of [true,false]){
    for(const level of [-1,3.5,13,Number.MAX_SAFE_INTEGER,'12',null,NaN,Infinity]){
      b.net.receive({...(full?island:{}),type:'island',full,level,day:day+1});
      assert.equal(v.s,island);
      assert.equal(v.s.level,12);
      assert.equal(v.s.day,day);
      assert.equal(v.w,world);
      assert(v.fieldJobs.has('pending'))
    }
  }
  // An omitted level is valid in a delta and inherits the last accepted value.
  b.net.receive({type:'island',day:day+1});
  assert.equal(v.s.day,day+1);
  assert.equal(v.s.level,12);
  assert.equal(v.w,world);
  assert.equal(v.own.level,0)
});
