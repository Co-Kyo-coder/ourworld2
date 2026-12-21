'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
global.window = global;
global.View = {create:()=>({fx(){},invalidate(){}})};
global.Sound = {play(){},scene(){}};
let saved;
Object.defineProperty(global,'localStorage',{configurable:true,value:{
  getItem:()=>saved, setItem:(_,value)=>{saved=value}
}});
for(const name of ['raster','skins','world','combat','carry','game'])require('../src/'+name+'.js');

function island(){
  saved=null;
  return Game.create();
}
function move(g,x,z){Object.assign(g.p,{x,z,y:g.w.floor(x,z)})}
function cell(g,x,z){return {x,z,y:g.w.get(x,z)?.at(-1)}}
function reject(g,x,z){
  const before=JSON.stringify(g.s),c=g.carry,rev=g.rev;
  const reason=Carry.check(g,x,z);
  assert.ok(reason,`unexpectedly allowed ${x},${z}`);
  assert.equal(Carry.place(g,x,z),reason);
  assert.equal(g.carry,c);
  assert.equal(g.rev,rev);
  assert.equal(JSON.stringify(g.s),before);
}
function commit(g,x,z){
  const rev=g.rev,bag={...g.s.bag};
  assert.equal(Carry.check(g,x,z),'');
  assert.equal(Carry.place(g,x,z),'');
  assert.equal(g.rev,rev+1);
  assert.equal(g.carry,null);
  assert.deepEqual(g.s.bag,bag);
  assert.deepEqual(JSON.parse(saved),g.s);
}

test('moving natural resources preserves the exact object, attributes and saved state',()=>{
  const g=island(),tree=g.s.objects.find(o=>o.kind==='apple');
  const initial=JSON.stringify(g.s),count=g.s.objects.length;
  const variant=Math.round(Math.abs(tree.x*5+tree.z*7))%8;
  assert.equal(Carry.take(g,{o:tree}),'');
  assert.equal(g.carry.o,tree);
  assert.ok(Carry.take(g,cell(g,1,1)));
  assert.equal(JSON.stringify(g.s),initial);
  g.save();
  assert.equal(saved,initial);
  assert.equal(JSON.stringify(Game.create().s),initial);
  Carry.cancel(g);
  Carry.cancel(g);
  assert.equal(JSON.stringify(g.s),initial);
  assert.equal(Carry.take(g,{o:tree}),'');
  reject(g,2,1); // tilled
  reject(g,2,0); // fence
  reject(g,0,1); // spawn
  reject(g,7,4); // out of range
  commit(g,1,2);
  assert.equal(g.s.objects.length,count);
  assert.deepEqual(tree,{kind:'apple',x:1,z:2,y:0,resource:true,variant});
  assert.equal(g.w.obstacle(1,2),tree);
  assert.ok(Carry.place(g,-1,2));
  assert.equal(Game.create().w.obstacle(1,2).kind,'apple');
});

test('can relocate every original and crafted kind except dock and boat',()=>{
  const g=island();
  for(const o of g.s.objects){
    move(g,o.x+1,o.z);
    const fixed=['dock','boat'].includes(o.kind);
    assert.equal(Carry.canTake(o),!fixed);
    assert.equal(Carry.take(g,{o})==='',!fixed,o.kind);
    Carry.cancel(g);
  }
  assert.equal(Carry.canTake({kind:'worker'}),false);
  assert.equal(Carry.canTake(null),false);
  for(const kind of Object.keys(World.recipes)){
    if(!Object.hasOwn(World.size,kind))continue;
    const o={kind,x:-3,z:0,built:true};
    g.s.objects=[o];
    g.s.plots={};
    g.changed(true);
    move(g,0,1);
    assert.equal(Carry.take(g,{o}),'');
    commit(g,3,0);
    assert.deepEqual(o,{kind,x:3,z:0,y:0,built:true});
  }
});

test('large buildings require flat, dry, available land across the whole footprint',()=>{
  const g=island(),cabin=g.s.objects.find(o=>o.kind==='cabin');
  g.s.objects=[cabin];
  g.changed(true);
  assert.equal(Carry.take(g,{o:cabin}),'');
  reject(g,3,0); // plot on the edge
  g.s.plots={};
  g.s.edits['5,1']=[0,1];
  g.changed(true);
  reject(g,3,0); // raised corner
  delete g.s.edits['5,1'];
  g.changed(true);
  g.locals=[{x:4,z:1}];
  reject(g,3,0);
  g.locals=[];
  g.peer={x:3,z:0};
  reject(g,3,0);
  g.peer=null;
  move(g,4,4);
  reject(g,5,6); // coastline
  move(g,3,4);
  commit(g,3,0);
  assert.equal(g.w.obstacle(3,0),cabin);
});

test('one top voxel moves, preserving gaps, other layers, inventory and cancellation',()=>{
  const g=island();
  g.s.edits['1,1']=[-5,-4,-3,0];
  g.changed(true);
  const initial=JSON.stringify(g.s);
  assert.ok(Carry.take(g,{x:1,z:1,y:-3}));
  assert.equal(Carry.take(g,cell(g,1,1)),'');
  assert.deepEqual(g.carry,{kind:'block',x:1,z:1,y:0});
  assert.equal(JSON.stringify(g.s),initial);
  reject(g,1,1);
  reject(g,0,1);
  reject(g,2,2);
  reject(g,2,0);
  reject(g,1.5,1);
  reject(g,1,5);
  Carry.cancel(g);
  assert.equal(JSON.stringify(g.s),initial);
  assert.equal(Carry.take(g,cell(g,1,1)),'');
  commit(g,1,2);
  assert.deepEqual(g.w.get(1,1),[-5,-4,-3]);
  assert.deepEqual(g.w.get(1,2),[-5,-4,-3,-2,-1,0,1]);
  assert.deepEqual(Game.create().s.edits,g.s.edits);
});

test('source and destination both protect actors, supports, spawn, dock and farmland',()=>{
  const g=island();
  move(g,1,2);
  for(const [x,z] of [[1,2],[0,1],[2,1],[2,0],[0,5],[0,6],[7,3]]){
    assert.ok(Carry.take(g,cell(g,x,z)));
  }
  assert.equal(Carry.take(g,cell(g,0,2)),'');
  for(const [x,z] of [[1,2],[0,1],[2,1],[2,0],[0,5],[0,6]])reject(g,x,z);
  for(const [x,z] of [[0,2],[-1,2]]){
    g.peer={x,z};
    reject(g,-1,2);
    g.peer=null;
    g.locals=[{x,z}];
    reject(g,-1,2);
    g.locals=[];
  }
  move(g,0,2);
  reject(g,-1,2);
  move(g,0,1);
  commit(g,-1,2);
});

test('shore reclamation permits one row beside natural land but no chains at sea',()=>{
  const g=island();
  move(g,-4,6);
  assert.equal(Carry.take(g,cell(g,-3,6)),'');
  reject(g,-3,8);
  commit(g,-3,7);
  assert.deepEqual(g.w.get(-3,7),[0]);
  assert.equal(Carry.take(g,cell(g,-2,6)),'');
  reject(g,-3,8);
  Carry.cancel(g);
  assert.equal(Carry.take(g,cell(g,-3,7)),'');
  commit(g,-3,6);
  assert.equal(g.w.get(-3,7),undefined);
  assert.deepEqual(Game.create().s.edits['-3,7'],[]);
});

test('ground limits, airborne actions, visitors and stale previews cannot alter the world',()=>{
  const g=island();
  g.s.edits['1,2']=[-5];
  g.s.edits['-1,1']=[0,1,2,3,4,5,6];
  g.changed(true);
  assert.ok(Carry.take(g,cell(g,1,2)));
  for(const [name,flag] of [['guest',true],['run',{}]]){
    g[name]=flag;
    assert.ok(Carry.take(g,cell(g,1,1)));
    g[name]=false;
  }
  g.p.lift=1;
  assert.ok(Carry.take(g,cell(g,1,1)));
  g.p.lift=0;
  assert.equal(Carry.take(g,cell(g,1,1)),'');
  reject(g,-1,1);
  g.p.vy=2;
  reject(g,-1,2);
  g.p.vy=0;
  g.s.edits['1,1']=[-5,-4,-3,-2,-1];
  g.changed(true);
  reject(g,-1,2);
  Carry.cancel(g);
  const lamp=g.s.objects.find(o=>o.kind==='lamp');
  assert.equal(Carry.take(g,{o:lamp}),'');
  g.s.objects.splice(g.s.objects.indexOf(lamp),1);
  g.changed(true);
  reject(g,-1,2);
});

test('the animated tool rechecks at impact and never commits a cancelled action',()=>{
  const g=island(),from=cell(g,1,1),to=cell(g,1,2);
  const wait=n=>{for(let i=0;i<n;i++)g.tick(1/30,{})};
  g.select('carry');
  g.beginWork(from);
  assert.equal(g.task.mode,'take');
  assert.deepEqual(g.hand().held,{...from,kind:'block'});
  wait(12);
  g.beginWork(to);
  assert.equal(g.task.mode,'put');
  wait(4);
  g.beginWork(to,true);
  wait(20);
  assert.equal(g.carry,null);
  assert.deepEqual(g.s.edits,{});
  g.beginWork(from);
  wait(12);
  g.beginWork(to);
  g.peer=g.actor(1,2);
  wait(16);
  assert.equal(g.carry.kind,'block');
  assert.deepEqual(g.s.edits,{});
  g.peer=null;
  g.beginWork(to);
  wait(8);
  assert.deepEqual(g.s.edits,{});
  wait(8);
  assert.equal(g.carry,null);
  assert.equal(cell(g,1,1).y,-1);
  assert.equal(cell(g,1,2).y,1);
});

function advance(g,seconds){
  for(let i=0;i<Math.ceil(seconds*30);i++)g.tick(1/30,{});
}
test('either pick button demolishes a built facility exactly once at impact',()=>{
  for(const right of [false,true]){
    const g=island(),bag={...g.s.bag},spot=cell(g,1,2);
    g.tool='hammer';g.build='lamp';
    g.beginWork(spot);advance(g,.6);
    const o=g.w.obstacle(1,2);
    assert(o.built);
    g.select('pick');
    g.beginWork({...spot,o},right);
    assert.equal(g.task.mode,'demolish');
    advance(g,.12);
    assert(g.s.objects.includes(o));
    g.beginWork({...spot,o},right);
    advance(g,.6);
    assert(!g.s.objects.includes(o));
    assert.deepEqual(g.s.bag,bag);
    assert(!Game.create().w.obstacle(1,2));
  }
});
test('starter buildings require prompt confirmation and return their rebuild costs',()=>{
  for(const kind of ['cabin','workshop','tower']){
    const g=island(),o=g.s.objects.find(a=>a.kind===kind),before={...g.s.bag};
    move(g,o.x,o.z+2);
    if(kind==='workshop')g.action('job','warden');
    g.select('pick');
    const tile={...cell(g,Math.round(o.x),Math.round(o.z)),o};
    g.beginWork(tile);
    assert(!g.task);
    advance(g,3.1);
    g.beginWork(tile,true);
    assert(!g.task);
    assert(g.has(kind));
    g.beginWork(tile);
    assert.equal(g.task.mode,'demolish');
    advance(g,.65);
    assert(!g.has(kind));
    assert.equal(g.s.job,'scout');
    World.add(before,World.recipes[kind]);
    assert.deepEqual(g.s.bag,before);
  }
});
test('a missed click, a cave ceiling or a stale hit cannot destroy a surface facility',()=>{
  const g=island(),fence=g.s.objects.find(o=>o.kind==='fence');
  g.select('pick');
  g.beginWork(cell(g,2,0));
  advance(g,.5);
  assert(g.s.objects.includes(fence));
  move(g,1,0);
  const tile={...cell(g,2,0),o:fence};
  g.beginWork(tile,true);
  assert.equal(g.task.mode,'demolish');
  g.s.edits['1,0']=[0,3];
  g.s.edits['2,0']=[0,3];
  g.changed(true);
  advance(g,.6);
  for(const right of [false,true]){
    g.beginWork(tile,right);
    advance(g,.6);
    assert(g.s.objects.includes(fence));
  }
  const bush=g.s.objects.find(o=>o.kind==='bush'&&o.x===1);
  Object.assign(g.p,{x:1,z:-2,y:-1});
  g.s.edits['1,-2']=[-2,-1];
  g.changed(true);
  g.beginWork({...cell(g,1,-3),o:bush},true);
  advance(g,.6);
  assert(g.s.objects.includes(bush));
});
