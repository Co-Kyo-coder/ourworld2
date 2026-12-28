'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./canvas-fixture.cjs')({putImageData(image){this.canvas.image=image}});

function island(finishes,edits={},plots={},shapes={}){
  const s=Object.assign(World.initial(),{objects:[],plots,edits,finishes,shapes});
  const w=World.home(s),ground=Ground.bake(w,s,10);
  ground.update(110,110,220,220);
  return {ground,w,s}
}
function color(ground,x,z,y){
  const [u,v]=Iso.project(x,z,y);
  const i=Math.floor(u+ground.ox)+Math.floor(v+ground.oy)*ground.canvas.width;
  return [...ground.canvas.image.data.subarray(i*4,i*4+3)]
}

test('rebuilt islands invalidate water and raw texture caches when a neighbour changes',()=>{
  const s=Object.assign(World.initial(),{objects:[],plots:{},edits:{'-3,9':[-2]}});
  function draw(state){
    const terrain=Ground.bake(World.home(state),state,10);
    terrain.update(320,165,640,440);
    return Buffer.from(terrain.canvas.image.data)
  }
  const initial=draw(s);
  s.edits['-3,9']=[-2,-1,0];
  const filled=draw(s);
  assert.ok(!initial.equals(filled));
  assert.ok(draw(structuredClone(s)).equals(filled));
  s.finishes={'2,2,0':'path','1,1,0':'paving'};
  const painted=draw(s);
  assert.ok(!painted.equals(filled));
  s.edits['-3,9']=[-2];s.finishes={};
  assert.ok(draw(s).equals(initial))
});

test('each finish paints a distinct surface without replacing the terrain',()=>{
  const colors=new Set();
  for(const kind of Object.keys(World.surfaces)){
    const {ground,w}=island({[World.finishKey(2,2,0)]:kind,'0,0,0':'grass'});
    assert.equal(w.byCell['2,2'].kind,'grass');
    assert.equal(w.floor(2,2),0);
    assert.equal(ground.at(...Iso.project(2,2,0)).kind,kind);
    colors.add(color(ground,2,2,0).join(','));
    assert.equal(w.byCell['0,0'].kind,'path');
    const [red,green]=color(ground,0,0,0);
    assert.ok(green>red,'grass covers the old path');
  }
  assert.equal(colors.size,Object.keys(World.surfaces).length);
});

test('a painted top and buried block keep separate exposed sides through camera turns',()=>{
  const {ground}=island({'1,2,3':'planks','1,2,2':'sand'},{'1,2':[0,1,2,3]});
  const original=Iso.turn;
  try{
    for(const turn of [0,1,2,3]){
      Iso.rotate(turn-Iso.turn);
      ground.update(110,110,220,220);
      const sides={};
      for(let u=-110;u<110;u++)for(let v=-110;v<110;v++){
        const c=ground.at(u,v);
        if(c?.face&&c.x===1&&c.z===2)sides[c.face.y]=c.kind;
      }
      assert.deepEqual(sides,{1:'grass',2:'sand',3:'planks'});
    }
  }finally{Iso.rotate(original-Iso.turn)}
});

test('grass above a gap does not replace the path texture underneath it',()=>{
  const {ground}=island({'1,2,3':'grass','1,2,0':'path'},{'1,2':[0,3]});
  const [roadRed,roadGreen]=color(ground,1,2,0);
  const [grassRed,grassGreen]=color(ground,1,2,3);
  assert.ok(roadRed>roadGreen&&grassGreen>grassRed);
});

test('only exposed sand blends into its grassy neighbour',()=>{
  const edge=(finishes,edits)=>color(island(finishes,edits).ground,1.54,2,0);
  const sand={'1,2,0':'sand'},covered={'1,2':[0,1]};
  assert.notDeepEqual(edge(sand),edge({}));
  assert.deepEqual(edge(sand,covered),edge({},covered));
});

test('only a narrow band of an even join mixes the two colours, not the picking cells',()=>{
  const {ground,s}=island({'1,2,0':'sand','2,2,0':'sand'});
  const samples=()=>[1.31,1.46,1.53,1.72].map(x=>color(ground,x,2));
  const sand=samples();
  s.finishes={'1,2,0':'rock','2,2,0':'rock'};
  ground.update(110,110,220,220);
  const stone=samples();
  s.finishes={'1,2,0':'sand','2,2,0':'rock'};
  ground.update(110,110,220,220);
  const mixed=samples();
  assert.deepEqual(mixed[0],sand[0]);assert.deepEqual(mixed[3],stone[3]);
  for(const i of [1,2])assert(stone[i][0]<mixed[i][0]&&mixed[i][0]<sand[i][0]);
  for(const [x,k] of [[1.46,'sand'],[1.53,'rock']]){
    const hit=ground.at(...Iso.project(x,2,0));
    assert.deepEqual([hit.x,hit.kind,hit.y],[Math.round(x),k,0])
  }
});

test('coplanar walls soften along both axes without moving the hit face or changing the shared strip',()=>{
  const edits={'1,2':[0,1,2],'2,2':[0,1,2]};
  const {ground,s}=island({'1,2,2':'sand','2,2,2':'sand','1,2,1':'sand'},edits);
  const sample=()=>[[1,1.55],[1.46,1.55],[1,1.05]].map(([x,h])=>{
    const c=ground.at(...Iso.project(x,2.5,h));
    assert.deepEqual([c.x,c.z,c.face.y,c.kind],[1,2,2,'sand']);
    return color(ground,x,2.5,h)
  });
  const original=s.finishes,plain=sample();
  s.finishes={...original,'1,2,1':'rock','2,2,2':'rock'};
  ground.update(110,110,220,220);
  const mixed=sample();
  assert.deepEqual(mixed[0],plain[0]);
  assert(mixed[1][0]<plain[1][0]&&mixed[2][0]<plain[2][0]);
  s.finishes=original;ground.update(110,110,220,220);
  assert.deepEqual(sample(),plain)
});

test('only the flush half of a stair blends with the neighbouring full block',()=>{
  const sample=shape=>{
    const {ground}=island({'1,2,0':'sand','2,2,0':'rock'},{},{},shape?{'2,2,0':shape}:{});
    return [1.75,2.25].map(z=>color(ground,1.46,z))
  };
  const full=sample(),slab=sample('slab'),stairs=sample('stairsZ');
  assert.notDeepEqual(full[0],slab[0]);
  assert.notDeepEqual(full[1],slab[1]);
  assert.deepEqual(stairs,[slab[0],full[1]])
});

test('repainting a cached island matches a fresh bake through resets, path joins and watering',()=>{
  const plot={x:2,z:3,y:0,water:false},plots={'2,3':plot};
  const {ground,s}=island({}, {},plots);
  for(const [i,finishes] of [{ '1,2,0':'sand' },{'1,2,0':'paving','2,2,0':'path'},
    {'1,2,0':'path','2,2,0':'grass'},{'1,2,0':'rock'},{}].entries()){
    if(i===1)plot.water=true;
    s.finishes=finishes;
    ground.update(110,110,220,220);
    const rebuilt=island(finishes,{},plots).ground;
    assert.equal(Buffer.compare(Buffer.from(ground.canvas.image.data.buffer),Buffer.from(rebuilt.canvas.image.data.buffer)),0,'stroke '+i)
  }
});

test('dry and watered fields take precedence over a decorative finish',()=>{
  const soil={x:2,z:2,y:0,water:false};
  const {ground}=island({'2,2,0':'paving'},{},{'2,2':soil});
  assert.equal(ground.at(...Iso.project(2,2,0)).kind,'dirt');
  const dry=color(ground,2,2,0);
  soil.water=true;
  ground.update(110,110,220,220);
  assert.equal(ground.at(...Iso.project(2,2,0)).kind,'wet');
  assert.notDeepEqual(color(ground,2,2,0),dry);
});

test('moving while spraying preserves depth, updates local sunlight and matches a fresh bake',()=>{
  const edits={'1,2':[0,1,2,3],'2,-1':[0,3]},shapes={'2,2,0':'stairsZ','-1,1,0':'slab'};
  const {ground,w,s}=island({},edits,{},shapes);
  const ctx=ground.canvas.getContext('2d'),target=document.createElement('canvas').getContext('2d');
  const reads=[],get=ctx.getImageData;
  ctx.getImageData=(...args)=>{reads.push(args);return get(...args)};
  const draw=(g,x)=>g.update(x,180,640,360);
  const light=()=>ground.daylight(target,320,180,1,485);
  const before=Iso.turn;
  try{
    Iso.rotate(.37);
    draw(ground,320);light();
    const {mask,ox,oy}=ground,depth=mask.heights.slice();
    const changes=[
      {'1,2,2':'sand','1,2,3':'planks'}, {'2,2,0':'path','2,-1,3':'paving'},
      {'-1,1,0':'rock','2,-1,0':'sand'}, {'2,2,0':'grass','2,0,0':'rock'}, {}
    ];
    for(const [i,patch] of changes.entries()){
      s.finishes=Object.keys(patch).length?{...s.finishes,...patch}:{};
      draw(ground,320+4*i);light();
      assert.equal(ground.mask,mask);
      assert.deepEqual([ground.ox,ground.oy],[ox,oy]);
      assert.deepEqual(mask.heights,depth);
      const fresh=Ground.bake(w,s,10);
      draw(fresh,320);
      assert.equal(Buffer.compare(Buffer.from(ground.canvas.image.data.buffer),
        Buffer.from(fresh.canvas.image.data.buffer)),0,'stroke '+i)
    }
    assert.equal(reads.length,changes.length+1);
    for(const [,,width,height] of reads.slice(1))assert.ok(width*height<ground.canvas.width*ground.canvas.height/2);
    draw(ground,350);light();
    assert.notEqual(ground.mask,mask);
    assert.deepEqual(reads.at(-1),reads[0])
  }finally{Iso.rotate(before-Iso.turn)}
});
