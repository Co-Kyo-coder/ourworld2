'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./canvas-fixture.cjs')();
const kind='loadoutStation';

test('the loadout rack and its rotated previews fit on a two-tile square',()=>{
  const views=new Set();
  for(let turn=0;turn<4;turn++){
    const key=Buildings.homeModel(kind,turn),points=[];
    assert.deepEqual(World.dimensions(kind,turn),[2,2]);
    Buildings.make(key,{
      box(x,y,z,w,h,d,color){
        assert.ok(color);
        points.push([x-w/2,y,z-d/2],[x+w/2,y+h,z+d/2])
      },
      face(vertices,color){
        assert.ok(color);
        points.push(...vertices)
      }
    });
    assert.ok(points.length&&points.every(([x,y,z])=>Math.abs(x)<=1&&y>=0&&Math.abs(z)<=1),key);
    const model=Iso.model(key);
    assert.deepEqual(model.pixels,Iso.model(key+':preview').pixels);
    views.add(model.pixels.join(','))
  }
  assert.equal(views.size,4)
});

test('the helmet is part of the station hit area at every rotation',()=>{
  const g=Game.create(document.createElement('canvas'));
  const rack={kind,x:3,z:2,y:0,built:true};
  Object.assign(g.own,{objects:[rack],plots:{}});
  for(let turn=0;turn<4;turn++){
    rack.turn=turn;g.changed(true);g.view.draw(g,.05);
    const [dx,dz]=World.offset(turn,0,-.35);
    const [clientX,clientY]=g.view.screen(rack.x+dx,rack.z+dz,2.45);
    assert.equal(g.view.pointer({clientX,clientY}).o,rack)
  }
});
