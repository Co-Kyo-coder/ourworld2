'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {saves,island}=require('./game-fixture.cjs').install({persist:true});
require('../src/carry.js');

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
  assert.deepEqual(JSON.parse(saves.get(Game.SAVE)),g.s);
}

test('blocks and buildings can move beyond the original map after expansion',()=>{
  const g=island();
  g.s.level=12;
  const lamp={kind:'lamp',x:26,z:0,y:0,built:true};
  g.s.objects.push(lamp);g.changed(true);
  move(g,24,0);
  assert.equal(Carry.take(g,{o:lamp}),'');
  commit(g,24,2);
  assert.equal(Carry.take(g,cell(g,25,0)),'');
  commit(g,23,1);
  const {w}=Game.create();
  assert.equal(w.floor(25,0),-1);
  assert.equal(w.floor(23,1),1);
  assert.equal(w.obstacle(24,2)?.kind,'lamp')
});

test('block finishes move with their layer and disappear when that layer is mined',()=>{
  const g=island();
  for(const k of ['terraform','surfaceSand','surfaceWood'])g.action('learn',k);
  g.select('terraform');g.chooseFinish('sand');g.work(cell(g,1,2));
  g.chooseFinish('planks');g.work(cell(g,1,3));
  assert.equal(Carry.take(g,cell(g,1,2)),'');commit(g,1,3);
  assert.equal(g.w.finish(1,2,0),undefined);
  assert.equal(g.w.finish(1,3,1),'sand');
  assert.equal(g.w.finish(1,3,0),'planks');
  g.chooseFinish('sand');g.work({...cell(g,1,3),face:{dx:1,dz:0,y:0}});
  assert.equal(g.w.finish(1,3,0),'sand');
  g.select('pick');g.work(cell(g,1,3));
  assert.deepEqual(g.s.finishes,{'1,3,0':'sand'});
  assert.equal(Game.create().w.finish(1,3,0),'sand')
});

test('a carved block moves intact, cannot support a building or a stack and is cleared when mined',()=>{
  const g=island(),s=g.own,tile=cell(g,1,2);
  for(const k of ['shaping','shapeStairs','terraform','surfaceSand'])g.action('learn',k);
  g.select('terraform');g.work(tile);
  g.select('hammer');g.chooseBuild('塑造','stairs');assert(g.work(tile));
  const stair=g.w.shape(1,2,0);
  assert.match(World.buildError(s,g.w,g.p,'chair',1,2),/完整方块/);
  g.select('block');assert(!g.canDisplay(tile));g.cancelWork();
  assert.equal(Carry.take(g,cell(g,1,3)),'');reject(g,1,2);Carry.cancel(g);
  assert.equal(Carry.take(g,tile),'');commit(g,1,3);
  assert.equal(g.w.shape(1,2,0),null);assert.equal(g.w.shape(1,3,1),stair);
  assert.equal(Game.create().w.finish(1,3,1),'sand');
  g.select('pick');g.work(cell(g,1,3));assert.deepEqual(s.shapes,{});assert.deepEqual(s.finishes,{})
});

test('moving a loaded warehouse splits and reconnects its island storage group',()=>{
  const g=island();
  g.own.learned.push('warehouse');
  assert(g.award({wood:10,stone:2}));
  for(const z of [1,2]){
    g.tool='hammer';g.build='warehouse';assert(g.work({x:1,z}))
  }
  const [a,b]=World.warehouses(g.s),contents=structuredClone(a.grid);
  assert.equal(World.connected(g.s,a).length,2);
  assert.equal(Carry.take(g,{o:a}),'');commit(g,0,0);
  assert.deepEqual(World.connected(g.s,a),[a]);
  assert.deepEqual(a.grid,contents);
  assert.equal(Carry.take(g,{o:a}),'');commit(g,1,1);
  assert.deepEqual(World.connected(g.s,b),[b,a]);
  assert.deepEqual(World.warehouses(Game.create().own)[0].grid,contents)
});

test('moving natural resources preserves the exact object, attributes and saved state',t=>{
  // Keep the offline crop timestamp fixed across saves during this move.
  t.mock.timers.enable({apis:['Date'],now:1800000000000});
  const g=island(),tree=g.s.objects.find(o=>o.kind==='apple');
  const initial=JSON.stringify(g.s),count=g.s.objects.length;
  const variant=Math.round(Math.abs(tree.x*5+tree.z*7))%8;
  assert.equal(Carry.take(g,{o:tree}),'');
  assert.equal(g.carry.o,tree);
  assert.ok(Carry.take(g,cell(g,1,1)));
  assert.equal(JSON.stringify(g.s),initial);
  g.save();
  assert.equal(saves.get(Game.SAVE),initial);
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
  g.s.level=5;
  for(const kind of Object.keys(World.recipes)){
    if(!Object.hasOwn(World.size,kind))continue;
    // Leave the island spawn outside both foundations.
    const x=kind==='largeCabin'?5:3;
    const o={kind,x:-x,z:0,built:true};
    g.s.objects=[o];
    g.s.plots={};
    g.changed(true);
    move(g,0,1);
    assert.equal(Carry.take(g,{o}),'');
    commit(g,x,0);
    assert.deepEqual(o,{kind,x,z:0,y:0,built:true});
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

test('a carried block lands on the selected wall layer after the placement animation',()=>{
  const g=island(),before={...g.s.bag};
  g.s.edits['-1,1']=[-5,-4,-3,-2,-1,0,1,2,3];
  g.changed(true);
  g.select('carry');
  const wait=()=>{for(let i=0;i<12;i++)g.tick(.05,{})};
  g.beginWork(cell(g,1,1));wait();
  assert.equal(g.carry.kind,'block');
  g.beginWork({...cell(g,-1,1),face:{dx:-1,dz:0,y:2}});
  assert.equal(g.task.y,2);
  wait();
  assert.equal(g.carry,null);
  assert.deepEqual(g.w.get(-2,1).slice(-2),[0,2]);
  assert.equal(g.w.get(1,1).at(-1),-1);
  assert.deepEqual(g.s.bag,before)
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

function advance(g,seconds,holdWork=false){
  for(let i=0;i<Math.ceil(seconds*30);i++)g.tick(1/30,{holdWork});
}
test('a quarter turn changes foundation, collision and interaction reach, and survives a reload',()=>{
  const g=island(),s=g.s,tile=cell(g,3,1);
  Object.assign(s,{objects:[],plots:{},edits:{'4,1':[0,1]}});g.changed(true);
  s.learned.push('sofa');g.select('hammer');g.chooseBuild('家具','sofa');
  assert.match(g.buildError(tile),/同一高度/);
  g.rotatePlacement();assert.equal(g.buildError(tile),'');
  g.peer=g.actor(3,2);
  assert.match(g.buildError(tile),/好友/);g.peer=null;
  g.beginWork(tile);g.rotatePlacement();advance(g,.65);
  const sofa=s.objects[0];
  assert.equal(sofa.turn,1);
  assert.equal(g.w.obstacle(3,1.9),sofa);assert(!g.w.obstacle(3.9,1));
  assert(World.overlaps(3,2,'block',sofa));assert(!World.overlaps(4,1,'block',sofa));
  const restored=Game.create();
  assert.equal(restored.w.obstacle(3,1.9)?.turn,1);
  move(restored,3,2.8);assert.equal(restored.find()?.kind,'sofa');
  move(restored,3,3.2);assert.notEqual(restored.find()?.kind,'sofa');
  assert.equal(g.placementTurn(tile),1);
  for(let n=2;n<=4;n++){g.rotatePlacement();assert.equal(g.placementTurn(tile),n%4)}
  g.select('pick');assert(!g.canTurnPlacement())
});

test('carrying previews rotation without mutating the source, including in-place turns',()=>{
  const g=island(),o={kind:'bench',x:3,z:1,y:0,built:true},tile={...o,o};
  Object.assign(g.s,{objects:[o],plots:{}});g.changed(true);g.select('carry');
  const take=()=>{g.beginWork(tile);advance(g,.4);assert(g.canTurnPlacement());g.rotatePlacement()};
  take();assert.equal(g.hand().held.turn,1);assert.equal(g.hand().held.originTurn,0);
  assert.equal(o.turn,undefined);assert.equal(Game.create().s.objects[0].turn,undefined);
  g.cancelWork();assert.equal(o.turn,undefined);
  take();g.s.objects.push({kind:'chair',x:3,z:2,y:0});
  reject(g,3,1);assert.equal(o.turn,undefined);
  g.s.objects.pop();g.beginWork(tile);advance(g,.6);
  assert.equal(o.turn,1);assert(!g.carry);
  take();assert.equal(g.hand().held.turn,2);assert.equal(g.hand().held.originTurn,1);
  g.beginWork(cell(g,-2,2));advance(g,.6);
  assert.equal(g.w.obstacle(-2,2),o);assert.equal(o.turn,2);
  assert.equal(Game.create().w.obstacle(-2,2)?.turn,2)
});

test('rotating a starter furnishing in its cell preserves its fractional coordinates',()=>{
  const g=island(),o=g.s.objects.find(o=>o.kind==='bench');
  Object.assign(g.s,{objects:[o],plots:{}});g.changed(true);
  move(g,-3,1);g.select('carry');g.beginWork({o});advance(g,.4);g.rotatePlacement();
  const {x,z}=o;
  g.beginWork(cell(g,Math.round(x),Math.round(z)));advance(g,.6);
  assert.equal(o.turn,1);assert.equal(o.x,x);assert.equal(o.z,z)
});

test('manually turned doors retain an explicit zero beside automatically aligned rails',()=>{
  const g=island(),tile=cell(g,3,1);
  Object.assign(g.s,{objects:[{kind:'fence',x:3,z:0}],plots:{}});g.changed(true);
  g.s.learned.push('woodDoor');g.select('hammer');g.chooseBuild('建筑','woodDoor');
  assert.equal(g.placementTurn(tile),3);
  g.view.pointer=()=>tile;g.pointerEvent={};
  g.rotatePlacement();assert.equal(g.placementTurn(tile),0);
  assert(g.work(tile));
  const door=Game.create().w.obstacle(3,1);
  assert.equal(door.turn,0);assert(!g.w.turned.has(g.w.obstacle(3,1)))
});

test('a staffed trade counter can rotate in place and the clerk follows the back of the counter',()=>{
  const g=island(),s=g.s,o={kind:'market',x:3,z:1,y:0,built:true};
  Object.assign(s,{objects:[o],plots:{}});
  s.friends.push({id:s.queue.shift(),job:'trade'});World.markets(s);
  g.changed(true);advance(g,.1);
  g.select('carry');g.beginWork({o});advance(g,.4);
  g.rotatePlacement();commit(g,3,1);advance(g,.1);
  const clerk=g.locals[0];
  assert.equal(clerk.stall,o.stall);assert.equal(clerk.dx,-1);
  assert.equal(clerk.x,3.24);assert.equal(clerk.z,1)
});

test('one hammer selection builds until stock runs out, then resumes after a refill',()=>{
  const g=island(),s=g.own;
  s.learned.push('chair');
  assert(Inventory.take(s.pack,'wood',s.bag.wood-3));s.bag.wood=3;
  const shelf=require('./warehouse-fixture.cjs').seed(s,{wood:3});
  g.changed(true);
  g.select('hammer');g.chooseBuild('家具','chair');
  const place=(x,z=3)=>{g.beginWork(cell(g,x,z));advance(g,.6)};
  place(1);assert.equal(g.build,'chair');assert.equal(g.tool,'hammer');
  assert.equal(s.bag.wood,0);assert.equal(World.stored(s,'wood'),3);
  place(1);place(2,1); // Existing chair, then an occupied crop plot.
  assert.equal(World.stored(s,'wood'),3);
  place(2);assert.equal(shelf.grid.items.length,0);
  place(3);assert.equal(s.objects.filter(o=>o.kind==='chair').length,2);
  assert.match(g.buildError(cell(g,3,3)),/材料不足/);
  assert(g.award({wood:3}));place(3);
  assert.equal(Game.create().own.objects.filter(o=>o.kind==='chair').length,3);
  g.beginWork(cell(g,3,1),true);
  assert.equal(g.tool,s.weapon);assert(!g.build)
});

test('switching or closing the building row cancels a pending placement',()=>{
  const g=island(),s=g.own,tile=cell(g,-2,1),wood=s.bag.wood;
  s.learned.push('chair','sofa');
  g.select('hammer');g.beginWork(tile);assert(!g.task);
  g.chooseBuild('家具','sofa');g.beginWork(tile);assert(g.task);
  g.chooseBuild('家具','chair');advance(g,.7);
  assert(!g.has('sofa')&&!g.has('chair'));assert.equal(s.bag.wood,wood);
  g.beginWork(tile);g.select('pick');advance(g,.7);
  assert(!g.has('chair'));assert.equal(s.bag.wood,wood);
  g.select('hammer');g.chooseBuild('家具','sofa');
  g.beginWork(tile);advance(g,.6);
  assert(g.has('sofa'));assert.equal(s.bag.wood,wood-World.recipes.sofa.wood);
  const o=s.objects.find(o=>o.kind==='sofa');
  g.select('pick');g.beginWork({...tile,o});advance(g,1.8,true);
  assert(!g.has('sofa'));assert.equal(s.bag.wood,wood-World.recipes.sofa.wood);
  advance(g,1.1);assert.equal(s.bag.wood,wood)
});

test('building previews, starting work and finishing it all check current occupants',()=>{
  const g=island(),tile={x:3,z:-1,y:0};
  g.own.learned.push('warehouse','woodDoor');
  const build=()=>g.beginWork(tile);
  g.tool='hammer';g.build='warehouse';
  g.peer=g.actor(tile.x,tile.z);g.remote={};
  assert.match(g.buildError(tile),/好友/);
  build();assert(!g.task);
  g.peer=null;g.build='woodDoor';g.locals=[g.actor(tile.x,tile.z)];
  assert.match(g.buildError(tile),/岛民/);
  g.locals=[];g.build='warehouse';
  assert.equal(g.buildError(tile),'');build();assert(g.task);
  g.peer=g.actor(tile.x,tile.z);advance(g,.7);
  assert(!g.has('warehouse'));
  g.peer=null;build();advance(g,.7);assert(g.has('warehouse'))
});

test('aborted holds cannot carry progress to another tool, block or replacement prop',()=>{
  for(const interrupt of [
    g=>g.tick(.05,{}),g=>g.tick(.05,{holdWork:true,x:-1}),
    g=>g.tick(.05,{holdWork:true,jump:true}),g=>g.tick(.05,{holdWork:true,dash:true}),
    g=>g.select('hoe'),g=>{g.paused=true;g.tick(.05,{holdWork:true})}
  ]){
    const g=island(),tile=cell(g,1,1),before={...g.s.bag};
    g.select('pick');g.beginWork(tile);advance(g,.8,true);
    assert(g.task?.hold&&!g.task.hit);
    interrupt(g);assert.equal(g.task,null);
    advance(g,1,true);
    assert.deepEqual(g.s.bag,before);
    assert.deepEqual(cell(g,1,1),tile)
  }
  const g=island(),o={kind:'rock',x:1,z:1,y:0,resource:true};
  g.s.objects=[o];g.changed(true);g.select('pick');
  g.beginWork({...o,o});advance(g,.8,true);
  const replacement={...o};g.s.objects=[replacement];g.changed(true);
  advance(g,.6,true);
  assert(!g.task&&g.s.objects.includes(replacement));
  g.beginWork({...replacement,o:replacement});advance(g,.5,true);
  assert(!g.task.hit&&g.s.objects.includes(replacement))
});

test('either pick button demolishes a built facility exactly once at impact',()=>{
  for(const right of [false,true]){
    const g=island(),bag={...g.s.bag},spot=cell(g,1,2);
    g.own.learned.push('lamp');
    g.tool='hammer';g.build='lamp';
    g.beginWork(spot);advance(g,.6);
    const o=g.w.obstacle(1,2);
    assert(o.built);
    g.select('pick');
    g.beginWork({...spot,o},right);
    assert.equal(g.task.mode,'demolish');
    advance(g,.6,true);
    assert(g.s.objects.includes(o));
    g.beginWork({...spot,o},right);
    advance(g,35/30,true);
    assert(g.s.objects.includes(o));
    advance(g,1/30,true);
    assert(g.task.hit&&g.task.success);
    advance(g,1.8,true);
    assert(!g.s.objects.includes(o));
    assert.deepEqual(g.s.bag,bag);
    assert(!Game.create().w.obstacle(1,2));
  }
});
test('starter buildings require prompt confirmation and return their original materials',()=>{
  for(const kind of ['cabin','workshop','tower']){
    const g=island(),o=g.s.objects.find(a=>a.kind===kind),before={...g.s.bag};
    move(g,o.x,o.z+2);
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
    advance(g,1.8,true);
    assert(!g.has(kind));
    advance(g,1.1);
    World.add(before,World.originalRecipes[kind]);
    assert.deepEqual(g.s.bag,before);
  }
});
test('a missed click, a cave ceiling or a stale hit cannot destroy a surface facility',()=>{
  const g=island(),fence=g.s.objects.find(o=>o.kind==='fence');
  g.select('pick');
  g.beginWork(cell(g,2,0));
  advance(g,2,true);
  assert(g.s.objects.includes(fence));
  move(g,1,0);
  const tile={...cell(g,2,0),o:fence};
  g.beginWork(tile,true);
  assert.equal(g.task.mode,'demolish');
  g.s.edits['1,0']=[0,3];
  g.s.edits['2,0']=[0,3];
  g.changed(true);
  advance(g,2,true);
  for(const right of [false,true]){
    g.beginWork(tile,right);
    advance(g,2,true);
    assert(g.s.objects.includes(fence));
  }
  const bush=g.s.objects.find(o=>o.kind==='bush'&&o.x===1);
  Object.assign(g.p,{x:1,z:-2,y:-1});
  g.s.edits['1,-2']=[-2,-1];
  g.changed(true);
  g.beginWork({...cell(g,1,-3),o:bush},true);
  advance(g,2,true);
  assert(g.s.objects.includes(bush));
});

test('carrying a staffed weapon shop moves the keeper without rerolling the shelf',()=>{
  const g=island(),s=g.s,o={kind:'armsMarket',x:-3,z:0,built:true};
  s.objects=[o];s.plots={};s.friends.push({id:s.queue.shift(),job:'idle'});s.coins=10000;
  g.changed(true);move(g,0,1);g.action('worker',0,'trade');
  g.tick(.01,{});
  const first=World.armsShelf(s,o)[0];g.action('buy',first.k,undefined,o);
  assert([2,3].includes(first.limit));
  const shelf=World.armsShelf(s,o);assert.equal(shelf[0].left,first.limit-1);
  assert.equal(Carry.take(g,{o}),'');commit(g,3,0);
  g.tick(.01,{});
  assert.equal(g.locals[0].x,3);
  assert.deepEqual(World.armsShelf(s,o),shelf);
  const saved=Game.create().own,shop=World.markets(saved)[0];
  assert.equal(World.trader(saved,shop).id,s.friends[0].id);
  assert.deepEqual(World.armsShelf(saved,shop),shelf)
});
