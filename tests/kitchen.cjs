'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
require('../src/carry.js');

const kitchen=['oven','cuttingBoard','pot','stove','recipeStand'];
function site(){
  const g=island();
  Object.assign(g.own,{level:5,objects:[],plots:{},learned:[...kitchen,'mill']});
  g.changed(true);
  assert(g.award({iron:15,wood:10,stone:16}));
  return g
}
function choose(g,k){
  g.select('hammer');g.chooseBuild(k==='mill'?'生产':'厨房家具',k);
  assert.equal(g.build,k)
}
const tile=(x,z=1,o)=>({x,z,y:0,o});
const advance=g=>{for(let i=0;i<12;i++)g.tick(.05,{})};

test('the kitchen and production menus each offer their own buildable, refundable pieces',()=>{
  assert.deepEqual(World.buildGroups.厨房家具,kitchen);
  assert(World.buildGroups.生产.includes('mill'));
  for(const k of [...kitchen,'mill']){
    const g=site(),before={...g.own.bag};
    choose(g,k);g.rotatePlacement();
    assert(g.work(tile(3)));
    const o=g.w.obstacle(3,1);
    assert.equal(o.kind,k);assert.equal(o.turn,1);
    for(const [id,n] of Object.entries(World.recipes[k]))assert.equal(g.own.bag[id],before[id]-n);
    assert.deepEqual(Game.create().w.obstacle(3,1),o);
    g.select('pick');assert(g.work(tile(3,1,o)));g.finishHomeLoot();
    assert.deepEqual(g.own.bag,before);
    assert(!g.w.obstacle(3,1))
  }
});

test('a level-one island can research, build and relocate a wooden recipe stand',()=>{
  const g=island(),s=g.own;
  g.action('learn','recipeStand');assert(!World.knows(s,'recipeStand'));
  s.level=1;
  g.action('learn','recipeStand');assert(World.knows(s,'recipeStand'));
  assert.deepEqual(Object.keys(World.recipes.recipeStand),['wood']);
  choose(g,'recipeStand');assert(g.work(tile(-2)));
  const stand=g.w.obstacle(-2,1);
  assert.equal(stand.kind,'recipeStand');
  g.select('carry');assert.equal(Carry.take(g,{o:stand}),'');
  g.rotatePlacement();assert.equal(Carry.place(g,0,3),'');
  assert.equal(stand.turn,1);
  assert.deepEqual(Game.create().w.obstacle(0,3),stand)
});

test('a pot targets the clicked stove instead of the ground behind it, with one pot per stove',()=>{
  const g=site(),s=g.own;
  choose(g,'stove');assert(g.work(tile(2)));
  const stove=s.objects[0],hit=tile(1,0,stove);
  choose(g,'pot');assert.equal(g.buildError(hit),'');
  g.beginWork(hit);
  assert.equal(g.task.x,2);assert.equal(g.task.z,1);
  advance(g);
  const pot=s.objects[1];
  assert.deepEqual(pot,{kind:'pot',x:2,z:1,y:0,built:true});
  const before={...s.bag};
  for(const target of [hit,tile(2),tile(1,0,pot)]){
    assert(g.buildError(target));assert(!g.work(target))
  }
  assert.deepEqual(s.bag,before);
  assert.deepEqual(Game.create().s.objects,s.objects);
  g.select('carry');
  assert.equal(Carry.take(g,{o:pot}),'');
  assert.equal(Carry.place(g,3,1),'');
  assert.equal(g.w.obstacle(3,1),pot);
  assert.equal(g.w.obstacle(2,1),stove);
  choose(g,'cuttingBoard');assert(g.buildError(tile(2)));
  choose(g,'pot');assert(g.work(tile(2)));
  assert.equal(Carry.take(g,{o:pot}),'');
  assert(Carry.place(g,2,1));assert.equal(pot.x,3);
  Carry.cancel(g)
});

test('carried pot snaps onto a stove and stays at floor level if the stove is moved or removed',()=>{
  const g=site(),s=g.own;
  choose(g,'pot');assert(g.work(tile(3)));
  choose(g,'stove');assert(g.work(tile(2)));
  const [pot,stove]=s.objects;
  g.select('carry');g.beginWork({o:pot});advance(g);
  const hit=tile(1,0,stove);
  assert.deepEqual(Carry.destination(g,hit),{x:2,z:1,y:0});
  g.beginWork(hit);advance(g);
  assert.equal(pot.x,2);assert.equal(pot.z,1);assert(!g.carry);
  for(const o of [pot,stove]){
    assert.equal(Carry.take(g,{o}),'');
    g.rotatePlacement();
    assert.equal(Carry.place(g,2,1),'');
    assert.equal(o.turn,1)
  }
  assert.equal(Carry.take(g,{o:stove}),'');
  assert.equal(Carry.place(g,4,1),'');
  assert.equal(g.w.obstacle(2,1),pot);
  assert.equal(Carry.take(g,{o:pot}),'');
  assert.equal(Carry.place(g,4,1),'');
  g.p.x=2;
  g.select('pick');assert(g.work(tile(4,1,stove)));
  assert.deepEqual(s.objects,[pot]);
  assert.equal(Game.create().w.obstacle(4,1).kind,'pot')
});

test('kitchen furniture fits inside a rotated large cabin while the desk, doorway and mill stay clear',()=>{
  for(let turn=0;turn<4;turn++){
    const g=site(),cabin={kind:'largeCabin',x:5,z:0,y:0,turn};
    g.own.objects.push(cabin);g.changed(true);
    Object.assign(g.p,{x:5,z:0});
    const target=(a,b)=>{
      const [x,z]=World.offset(turn,a,b);
      return tile(cabin.x+x,cabin.z+z)
    };
    for(const k of kitchen){
      choose(g,k);
      assert.equal(g.buildError(target(2,0)),'',k);
      for(const [u,v] of [[0,-2],[0,2],[0,3],[4,0]])assert(g.buildError(target(u,v)),k)
    }
    choose(g,'mill');assert(g.buildError(target(2,0)));
    for(const k of ['stove','pot']){choose(g,k);assert(g.work(target(2,0)))}
  }
});
