'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./canvas-fixture.cjs')();

test('kitchen furniture, mill and purifier fit their rotated footprints and share the hammer previews',()=>{
  const previews=new Set();
  for(const kind of ['oven','cuttingBoard','pot','stove','recipeStand','mill','waterPurifier']){
    const preview=Iso.model(kind+':preview').pixels;
    assert.deepEqual(preview,Iso.model(kind).pixels);
    previews.add(preview.join(','));
    for(let turn=0;turn<4;turn++){
      const key=Buildings.homeModel(kind,turn),[w,d]=World.dimensions(kind,turn),points=[];
      Buildings.make(key,{
        box(x,y,z,a,b,c){points.push([x-a/2,y,z-c/2],[x+a/2,y+b,z+c/2])},
        face(vertices){points.push(...vertices)}
      });
      assert(points.every(([x,y,z])=>Math.abs(x)<=w/2&&y>=0&&Math.abs(z)<=d/2),key);
      const heights=points.map(p=>p[1]);
      assert.equal(Math.min(...heights),0,key);
      if(kind==='stove')assert.equal(Math.max(...heights),World.stoveTop);
      assert(Iso.model(key).pixels.some(Boolean),key)
    }
  }
  assert.equal(previews.size,7)
});

test('working furniture clears the real board, pot interior and oven shelf for food',()=>{
  function mesh(kind){
    const boxes=[],faces=[];
    Buildings.make(kind+':working',{
      box(x,y,z,w,h,d){boxes.push({x,y,z,w,h,d})},
      face(points){faces.push(points)}
    });
    assert.notDeepEqual(Iso.model(kind+':working').pixels,Iso.model(kind).pixels);
    return {boxes,faces}
  }
  const board=mesh('cuttingBoard');
  assert(board.boxes.some(b=>b.x===.119&&b.w===.892));
  assert(board.boxes.some(b=>b.x===-.522)); // Striped towel
  assert(board.boxes.every(b=>b.y+b.h<=1.004));
  assert.equal(board.faces.length,0);

  const pot=mesh('pot');
  const rim=pot.faces.filter(face=>face.every(([,y])=>y===.334));
  assert.equal(rim.length,12);
  assert(pot.faces.flat().every(([x,y,z])=>y<=.334&&(y<.103||Math.hypot(x,z)>=.269)));
  assert(!pot.faces.some(face=>face.length===3&&face.some(([,y])=>y>.103)));

  const {boxes}=mesh('oven');
  assert(boxes.some(b=>b.z>.6&&b.w>.9&&b.y+b.h<.3)); // Folded door
  assert(boxes.some(b=>b.x===0&&b.z===.1&&b.y+b.h===.325));
  assert(!boxes.some(b=>b.z+b.d/2>-.15&&Math.abs(b.x)<.385+b.w/2&&b.y<.65&&b.y+b.h>.325))
});

test('the local purifier stock indicator keeps the salt cycle when a jug is drawn',t=>{
  t.mock.timers.enable({apis:['Date'],now:1000000});
  const g=Game.create(document.createElement('canvas'));
  const o={kind:'waterPurifier',x:2,z:1,y:0,built:true,waterSince:Date.now()-World.purifierInterval,saltPhase:0};
  Object.assign(g.own,{level:1,objects:[o],plots:{},learned:[o.kind]});
  g.changed(true);g.view.draw(g,.05);
  const [sign]=g.view.craftSigns;
  assert.equal(sign.kind,o.kind);assert.equal(World.purifierState(sign).count,1);
  assert.equal(World.purifierState(sign).salt,0);
  World.drainPurifier(o,1,Date.now(),0);
  t.mock.timers.tick(World.purifierInterval);g.view.draw(g,.05);
  const [refilled]=g.view.craftSigns;
  assert.equal(World.purifierState(refilled).count,1);
  assert.equal(World.purifierState(refilled).salt,1);
  World.drainPurifier(o,0,Date.now(),1);g.view.draw(g,.05);
  assert.equal(World.purifierState(g.view.craftSigns[0]).salt,0);
  g.guest=true;g.view.draw(g,.05);assert.equal(g.view.craftSigns.length,0)
});

test('the mill displays the current grinding order over its model',()=>{
  const g=Game.create(document.createElement('canvas'));
  const mill={kind:'mill',x:2,z:1,y:0,built:true};
  Object.assign(g.own,{level:2,objects:[mill],plots:{},learned:['mill']});
  g.changed(true);
  assert(g.award({wheat:1}));
  assert(g.planCraft('flour',1));
  g.view.draw(g,.05);
  const [sign]=g.view.craftSigns;
  assert.equal(sign.kind,'mill');
  assert.equal(sign.end,g.own.orders[0].end);
  assert.equal(sign.duration,World.batchTime.flour)
});

test('the lid and stove stay separately selectable from all sides, including during pot placement',()=>{
  const g=Game.create(document.createElement('canvas')),v=g.view,start=Iso.turn;
  const pot={kind:'pot',x:2,z:1,built:true},stove={kind:'stove',x:2,z:1,built:true};
  // A pot built first and moved later must still be drawn on top.
  Object.assign(g.own,{objects:[pot,stove],plots:{},minute:540,learned:['pot','stove'],level:2});
  g.changed(true);g.select('carry');
  const at=h=>{
    const [clientX,clientY]=v.screen(2,1,h);
    return {clientX,clientY}
  };
  try{
    for(let i=0;i<4;i++){
      v.draw(g,.4);
      assert.equal(v.pointer(at(.3)).o,stove);
      assert.equal(v.pointer(at(World.stoveTop+.5)).o,pot);
      assert.equal(Carry.take(g,v.pointer(at(World.stoveTop+.28))),'');
      v.draw(g,.4);
      g.pointerEvent=at(World.stoveTop);
      v.draw(g,.4);
      const hit=v.pointer(g.pointerEvent);
      assert.equal(hit.o,stove);
      assert.deepEqual(Carry.destination(g,hit),{x:2,z:1,y:0});
      g.cancelWork();g.pointerEvent=null;
      v.rotate(g,1,true)
    }
    assert.equal(Carry.take(g,{o:stove}),'');
    v.draw(g,.4);
    assert.equal(v.pointer(at(.3)).o,pot);
    assert(!v.pointer(at(World.stoveTop+.5)).o);
    g.cancelWork();v.draw(g,.4);
    assert.equal(v.pointer(at(World.stoveTop+.5)).o,pot)
  }finally{Iso.rotate(start-Iso.turn)}
});
