'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./canvas-fixture.cjs')();

test('the warden braces the tracks, raises two rams and recoils without lifting the tracks',t=>{
  t.mock.method(Skins,'drawRig',(...args)=>{
    const joints={};
    args[8]((name,x,y,z,yaw,pitch)=>(joints[name]??=[]).push({x,y,z,yaw,pitch}));
    return joints
  });
  const pose=fields=>Machines.draw({}, {kind:'warden',id:1,dx:0,dz:1,...fields},0,0,.4);
  const rest=pose({}),up=pose({charge:{skill:'slam',total:1,left:.3}});
  const hit=pose({lastSkill:'slam',attack:1}),kick=pose({lastSkill:'slam',attack:.8});
  for(const side of [-1,1]){
    const track=side+'track';
    assert(Math.abs(up[track][0].x)>Math.abs(rest[track][0].x));
    for(const frame of [up,hit,kick])assert.equal(frame[track][0].y,0)
  }
  assert(up.arm.every(p=>p.pitch>1.4));
  assert(hit.arm.every(p=>p.pitch<-.6));
  assert(kick.body[0].pitch>hit.body[0].pitch);
  assert(pose({lastSkill:'overheat',attack:1}).exhaust[0].y>rest.exhaust[0].y+3)
});

test('the warden effects survive a snapshot, obey cover and support reduced flashes',()=>{
  const c=Combat.create({id:'arena',w:30,h:30});
  const render=(quiet,visible=()=>true,solid=()=>false)=>{
    let pixels=0;
    const ctx={save(){},restore(){},fillRect(...args){assert(args.every(Number.isFinite));pixels++}};
    Combat.drawFX(ctx,c,Iso.project,1,()=>true,solid,visible,quiet);
    return pixels
  };
  for(const [type,warden] of [['hook','hook'],['vent','overheat'],['blast','slam'],['slash','sweep'],
    ['brake','brake'],['hazard','steam'],['blast','crate']]){
    c.fx=[{type,warden,x:12,z:12,dx:0,dz:1,age:.2,life:1,toX:12,toZ:18,radius:1.71,range:3.1,pound:true}];
    const copy=structuredClone(c);
    const full=render(false);
    assert(full>0&&render(true)>0);
    assert.equal(render(false,()=>false),0);
    if(type==='hook')assert(render(false,()=>true,(x,z)=>z>14)<full);
    assert.deepEqual(c,copy)
  }
});

test('only the warden slam throws rotating rubble, clipped by walls and visibility',t=>{
  const layer=RoyalMesh.create(),make=Iso.buffer;
  const w={solid:()=>false,heightAt:()=>0},sight={visible:()=>true};
  const f={type:'blast',pound:true,x:0,z:0,dx:0,dz:1,radius:1.71,age:.1,life:.42};
  const c={enemies:[],shots:[],fx:[f]};
  let buf;
  t.mock.method(Iso,'buffer',(...args)=>buf=make(...args));
  const draw=(quiet=false)=>layer.build(c,w,sight,160,160,320,256,quiet)&&buf.pixels.slice();
  assert(!draw());
  f.warden='slam';
  const hit=draw();
  assert(hit.some(Boolean));
  assert(draw(true).filter(Boolean).length<hit.filter(Boolean).length);
  f.age=.28;
  assert.notDeepEqual(draw(),hit);
  f.age=f.life;assert(!draw());
  f.age=.1;
  f.dx=1;f.dz=0;assert.notDeepEqual(draw(),hit);
  sight.visible=()=>false;assert(!draw());
  sight.visible=()=>true;w.solid=()=>true;assert(!draw())
});
