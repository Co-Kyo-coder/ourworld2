'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./canvas-fixture.cjs')();
const room=require('./routes-fixture.cjs').find(m=>m.id==='timberland').basement;
function action(){
  const c=Combat.create(room),e=c.enemies[0],w=World.raid(room,false);
  Seven.sync(c,w);
  const env={solid:w.solid,building:w,player:{x:31,z:27,hp:100},sound(){}};
  Seven.start(c,e,env,env.player,'timber');
  return {e,c,env,q:e.seven}
}
test('rooted, carried, thrown and saved trees use the same facets and settle in the same pose',()=>{
  const {e,c,q,env}=action();
  function geometry(t){
    q.t=t;
    const vertices=[],faces=[];
    SevenView.mesh(c,e,(...v)=>{vertices.push(v);return vertices.length-1},
      {face(p){faces.push(p)}},true,{visible:o=>o.z!==room.margin+5});
    assert(vertices.length>100&&vertices.flat().every(Number.isFinite));
    return {vertices,faces}
  }
  const standing=geometry(0),lean=geometry(1.53);
  assert.notDeepEqual(standing.vertices,lean.vertices);
  for(const t of [1.53,2.2,2.4]){
    q.t=t;
    const m=Seven.logPose(q),base=Seven.at(m.p,m.d,0,-4.6*m.side);
    assert(Math.hypot(base.x-q.root.x,base.z-q.root.z)<1e-6);
    assert(Math.abs(m.y-4.6*m.up)<1e-6)
  }
  c.grove.trees[0].down=true;
  q.end={...env.player};
  for(const t of [2.8,3.8,4.76,5.115,5.64,6.08])assert.deepEqual(geometry(t).faces,standing.faces);
  Seven.dropTree(c,e,env,[env.player]);
  const last=geometry(Seven.timber.settle-1e-7);
  c.grove=JSON.parse(JSON.stringify(c.grove));
  const rest=geometry(Seven.timber.settle);
  assert.equal(c.grove.logs.length,1);
  assert.equal(standing.vertices.length,rest.vertices.length);
  assert.deepEqual(last.faces,rest.faces);
  last.vertices.forEach((v,i)=>v.forEach((x,j)=>assert(Math.abs(x-rest.vertices[i][j])<1e-5)))
});
test('a killing blow before release leaves exactly one fallen tree',()=>{
  const {c,e,q,env}=action();
  c.grove.trees[0].down=true;q.t=3.88;q.end={...env.player};
  Seven.dropTree(c,e,env,[env.player]);
  Seven.dropTree(c,e,env,[env.player]);
  assert.equal(c.grove.logs.length,1);
  assert(c.grove.logs[0].cells.length>0);
  for(const t of [0,.16,.6]){
    c.clock=t;
    SevenView.mesh(c,null,(...v)=>{assert(v.every(Number.isFinite));return v},{face(){}},false)
  }
});
test('the same full-size antlers stay tethered through shedding, sweeping and recovery',t=>{
  const {e,c,env}=action(),poses=[];
  let model;
  t.mock.method(Skins,'drawRig',(_ctx,skin,_x,_y,opt,_yaw,_span,_pivot,draw)=>{
    model??=skin;
    assert.equal(skin,model);assert.equal(opt.scale,1.76);
    draw((part,...args)=>{
      assert(args.every(Number.isFinite));
      if(part==='bone'||part==='old')assert.equal(args.at(-1),1);
      poses.push([part,...args])
    })
  });
  for(const [skill,time,rage] of [['gore',.6,false],['shed',1.91,true],['lash',1.56,true],['timber',1.1,true],[null,0,true]]){
    e.enraged=rage;
    if(skill){Seven.start(c,e,env,env.player,skill);e.seven.t=time}else e.seven=null;
    poses.length=0;
    Machines.draw({},e,0,0,time);
    for(const part of ['old','bone','face'])assert.equal(poses.filter(a=>a[0]===part).length,1);
    assert.equal(poses.some(a=>a[0].startsWith('cord')),rage);
    if(skill==='lash'){
      const [,x,,z]=poses.find(a=>a[0]==='old');
      assert(Math.abs(x)<.01&&Math.abs(z*1.425*1.76/Math.hypot(22,10)-Seven.swing.reach)<.01)
    }
  }
});
test('the tip trails follow the attack clock and fade before recovery',()=>{
  const {c,e,q}=action();
  function sample(skill,t){
    const paths=[];
    e.seven={...q,skill,t};
    SevenView.mesh(c,e,()=>0,{face(){}},false,null,null,(points,fade)=>paths.push({points,fade}));
    return paths
  }
  for(const [skill,wind,cut,tail,end] of [['gore',.5,.8,1.04,1.15],['lash',1.1,1.6,2.12,2.23]]){
    assert.equal(sample(skill,wind).length,0);
    const paths=sample(skill,cut);
    assert.equal(paths.length,2);
    for(const [i,{points,fade}] of paths.entries()){
      assert(points.every(p=>Number.isFinite(p.x+p.y+p.z+p.r)));
      assert(points.some(p=>p.r>.12)&&fade>.5);
      const {r,...tip}=points.at(-1);
      assert.deepEqual(tip,Machines.tineTip(e.seven,cut,i?1:-1))
    }
    assert(sample(skill,tail)[0].fade<paths[0].fade);
    assert.equal(sample(skill,end).length,0)
  }
  const {start,end}=Seven.swing;
  const angle=t=>Seven.antlers({skill:'lash'},start+t*(end-start)).angle;
  const fast=angle(.6)-angle(.4);
  assert(fast>5*(angle(.2)-angle(0))&&fast>5*(angle(1)-angle(.8)))
});
test('the open gate fits the gap, with rails on both sides of a clear centre',()=>{
  const points=[];
  Buildings.make('nurseryGate',{face:vertices=>points.push(...vertices),box(x,y,z,w,h,d){
    points.push([x-w/2,y,z-d/2],[x+w/2,y+h,z+d/2])
  }});
  assert(points.length>40&&points.every(([x])=>Math.abs(x)>.45));
  assert(points.some(([x])=>x>=1.5)&&points.some(([x])=>x<=-1.5));
  assert(points.some(([x,y,z])=>z>1))
});
test('only the hunt fills the air with leaves',()=>{
  const {c,e,q,env}=action();
  q.end=env.player;
  function leaves(skill,t){
    let count=0;
    const ctx={fillRect(){if(this.fillStyle==='#fff5a1'||this.fillStyle==='#9e4317')count++}};
    SevenView.effects(ctx,c,{...e,seven:{...q,skill,t,via:q.a,leg:0,throw:4}},(x,z,h)=>[x,z-h],false);
    return count
  }
  for(const [skill,t] of [['timber',2.83],['timber',6.48],['plow',1.65],['shed',4],['gore',.68],['lash',1.47]])
    assert(leaves(skill,t)<40);
  const idle=leaves('lash',1.1),swept=leaves('lash',1.92);
  assert(swept>idle&&swept<=idle+18);
  assert.equal(leaves('lash',2.9),idle);
  assert(leaves('hunt',1.08)>120)
});
