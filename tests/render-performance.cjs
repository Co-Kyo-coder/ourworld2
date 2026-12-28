'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./canvas-fixture.cjs')({
  putImageData(){this.canvas.uploads=(this.canvas.uploads||0)+1}
});

test('turning still schedules the next sun angle before the current tick ends',t=>{
  const g=Game.create(document.createElement('canvas'));
  const ground=Ground.bake(g.w,g.s,10),start=Iso.turn;
  const project=t.mock.method(Iso,'sunShadow');
  try{
    for(let i=0;i<3;i++){
      Iso.rotate(.01);
      ground.update(160,120,320,240);
      ground.daylight({drawImage(){}},160,120,1,600,true)
    }
    const prepared=project.mock.calls.filter(c=>c.arguments[2]===true);
    assert.ok(prepared.length);
    assert.ok(prepared.every(c=>c.arguments[1].minute===603))
  }finally{Iso.rotate(start-Iso.turn)}
});

test('terrain reads plain and gilded structures without uploading unused canvases',()=>{
  const key='house:1:0:6:timber:storm:0';
  const raw=Iso.structureModel(key,300,350,800,700,0);
  const gold=Iso.structureModel(key,300,350,800,700,.8);
  assert.ok(raw.pixels.some(Boolean)&&gold.pixels.some(Boolean));
  assert.ok(!raw.canvas.uploads&&!gold.canvas.uploads);
  for(let i=0;i<2;i++){
    assert.equal(Iso.model(key),raw);
    assert.equal(Iso.gild(raw,.8),gold);
    assert.equal(raw.canvas.uploads,1);
    assert.equal(gold.canvas.uploads,1)
  }
});

test('wide faces match the per-pixel shader on slanted, thin and overlapping surfaces',()=>{
  const fast=Iso.buffer(155,99),reference=Iso.buffer(155,99);
  for(let i=0;i<80;i++){
    const angle=i*Math.PI/40,dx=Math.cos(angle)*91,dz=Math.sin(angle)*91;
    const rise=i%3===0?.075:24,ux=-Math.sin(angle)*rise,uz=Math.cos(angle)*rise;
    const x=74.5-(dx+ux)/2,y=50.5-(dz+uz)/2;
    const points=[[x,y,0],[x+dx,y+dz,1],[x+dx+ux,y+dz+uz,4],[x+ux,y+uz,3]];
    fast.face(points,i+1,true);
    reference.face(points,()=>i+1,true);
    assert.deepEqual(fast.pixels,reference.pixels);
    assert.deepEqual(fast.depth,reference.depth)
  }
});

test('building clips retain the visible outline, elevations and gold after reusing a mesh',()=>{
  const key='house:2:0:6:books:ivy:1',w=135,h=103;
  const initial=Iso.turn;
  try{
    for(const [x,y] of [[-33,127],[151,150],[81,0],[54,267]]){
      Iso.rotate(.253);
      const clipped=Iso.visibleModel(key,x,y,w,h);
      const color=clipped.pixels.slice(),elevation=clipped.elevation.slice();
      const gold=Iso.gild(clipped,.8).pixels.slice();
      const full=Iso.model(key),gilded=Iso.gild(full,.8);
      const stride=full.canvas.width;
      let covered=0;
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const u=i-x+full.ox,v=j-y+full.oy;
        if(u<0||u>=stride||v<0||v>=full.canvas.height)continue;
        const index=u+stride*v;
        if(color[index])covered++;
        assert.equal(color[index],full.pixels[index]);
        assert.equal(elevation[index],full.elevation[index]);
        assert.equal(gold[index],gilded.pixels[index])
      }
      assert.ok(covered>0);
      assert.ok(full.pixels.some((pixel,i)=>pixel&&!color[i]),'offscreen pixels were skipped');
      assert.deepEqual(gilded.pixels,full.pixels.map((pixel,i)=>
        Iso.goldLeaf(pixel,i%stride,Math.floor(i/stride),9/12)))
    }
  }finally{Iso.rotate(initial-Iso.turn)}
});

test('rescued lights follow in-place movement and reuse identical network positions',()=>{
  const g=Game.create(document.createElement('canvas'));
  g.start(require('../maps/02-tideport.json'));
  g.s.minute=0;
  const start=g.sight();
  const ally={x:2,z:2,hp:100};
  g.run.allies.push(ally);
  const first=g.sight();
  assert.notEqual(first,start);
  assert.equal(first.at(2,2),1);
  ally.x+=8;
  const moved=g.sight();
  assert.notEqual(moved,first);
  assert.equal(moved.at(2,2),start.at(2,2));
  assert.equal(moved.at(10,2),1);
  g.run.allies=[{...ally,hp:25}];
  assert.equal(g.sight(),moved);
  g.run.allies[0].hp=0;
  assert.notEqual(g.sight(),moved);
  assert.equal(g.sight().at(10,2),start.at(10,2))
});
