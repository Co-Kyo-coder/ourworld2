'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fixture=require('./canvas-fixture.cjs');
fixture();
const kind='expeditionPost';

test('the expedition post fits a 2 by 2 site and keeps its front clear at every hammer rotation',()=>{
  const previews=new Set();
  for(let turn=0;turn<4;turn++){
    const key=Buildings.homeModel(kind,turn),model=Iso.model(key),points=[];
    assert.deepEqual(World.dimensions(kind,turn),[2,2]);
    Buildings.make(key,{
      box(x,y,z,w,h,d){points.push([x-w/2,y,z-d/2],[x+w/2,y+h,z+d/2])},
      face(vertices){points.push(...vertices)}
    });
    assert(points.length&&points.every(([x,y,z])=>Math.abs(x)<=1&&y>=0&&Math.abs(z)<=1),key);
    const [dx,dz]=World.offset(turn,0,1);
    assert(points.every(([x,,z])=>1.35-x*dx-z*dz>.35),'room for the assigned resident');
    assert.deepEqual(model.pixels,Iso.model(key+':preview').pixels);
    previews.add(model.pixels.join(','))
  }
  assert.equal(previews.size,4)
});

test('the recruitment flag can be picked and the guide covers the whole building',()=>{
  const g=Game.create(document.createElement('canvas')),view=g.view;
  const post={kind,x:3,z:2,y:0,built:true,site:1};
  Object.assign(g.own,{objects:[post],plots:{}});
  for(let turn=0;turn<4;turn++){
    post.turn=turn;g.changed(true);view.draw(g,.05);
    const m=Iso.model(Buildings.homeModel(kind,turn)),bounds=view.guideBounds(kind,g.p);
    assert.equal(bounds.width,2*m.r);
    assert.equal(bounds.height,m.up+m.down);
    const [dx,dz]=World.offset(turn,0,-.76);
    const [clientX,clientY]=view.screen(post.x+dx,post.z+dz,2.96);
    assert.equal(view.pointer({clientX,clientY}).o,post)
  }
});

test('the production hammer draws the rotated recruitment station before placement',t=>{
  const g=Game.create(document.createElement('canvas')),view=g.view;
  Object.assign(g.own,{objects:[],plots:{},level:World.skills[kind].level,learned:[kind]});
  g.changed(true);g.select('hammer');g.chooseBuild('生产',kind);
  view.draw(g,.05);
  const [clientX,clientY]=view.screen(3,1);
  g.pointerEvent={clientX,clientY};
  const draw=t.mock.method(Iso,'draw');
  for(let turn=1;turn<=4;turn++){
    draw.mock.resetCalls();g.rotatePlacement();view.draw(g,.05);
    assert(draw.mock.calls.some(call=>call.arguments[1]===Buildings.homeModel(kind,turn)))
  }
});

test('the expedition assignment has its own icon in the resident roster',t=>{
  t.mock.method(document,'createElement',tag=>{
    const canvas=fixture.captureCanvas(tag);
    canvas.toDataURL=()=>canvas.rgba.toString('base64');
    return canvas
  });
  const icon=Icons.url(kind);
  assert.equal(Buffer.from(icon,'base64').length,24*24*4);
  for(const other of ['stone','quarry','lumberyard','market'])assert.notEqual(icon,Icons.url(other))
});
