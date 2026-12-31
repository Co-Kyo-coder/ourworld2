'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
require('./canvas-fixture.cjs')();
const ctx=document.createElement('canvas').getContext('2d');
const bosses=['frostEye','warden','goldLord'];
function caller(kind,t,attack=1){
  const e={id:4,kind,dx:0,dz:1,hp:100,maxHp:100};
  if(t==null)Object.assign(e,{lastSkill:'reinforce',attack});
  else e.charge={skill:'reinforce',total:1.25,left:1.25*(1-t)};
  return e
}

test('the call has a distinct signal, a continuous release and a return to rest for each boss',t=>{
  t.mock.method(Skins,'drawRig',(_ctx,_model,_x,_y,_options,heading,_span,_pivot,draw)=>{
    const parts={};
    draw((id,x,y,z,turn,pitch)=>(parts[id]??=[]).push({x,y,z,yaw:turn-heading,pitch}));
    return parts
  });
  for(const kind of bosses){
    const pose=(t,a)=>Machines.draw(ctx,caller(kind,t,a),0,0,.55);
    const load=pose(.72),end=pose(1),call=pose(),rest=pose(null,0);
    const arm={frostEye:'ram',warden:'arm',goldLord:'glove'}[kind];
    assert.deepEqual(call[arm],end[arm]);
    assert.notDeepEqual(call[arm],pose(null,.45)[arm]);
    assert.deepEqual(rest[arm],Machines.draw(ctx,{id:4,kind,dx:0,dz:1},0,0,.55)[arm]);
    if(kind==='frostEye'){
      assert(pose(.38).scope[0].yaw>0&&load.scope[0].yaw<-.4);
      assert(load.ram.every(r=>r.y>load.vessel[0].y&&Math.abs(r.x)>16));
      assert(call.ram.every(r=>r.y<call.vessel[0].y&&Math.abs(r.x)<10));
      assert(call.aperture)
    }else if(kind==='warden'){
      assert(load.arm[1].y>load.arm[0].y+4&&load.arm[1].pitch>1.2);
      assert(call.arm[0].yaw<-1&&call.arm[1].yaw>1);
      assert(call.exhaust[0].y>rest.exhaust[0].y+4);
      assert.equal(call['1track'][0].y,0)
    }else{
      assert(load.glove[0].y>load.face[0].y&&load.glove[1].y<load.face[0].y);
      assert(load.body[0].yaw<0&&call.body[0].yaw>0);
      assert(call.finger[0].z>26&&call.glove[1].z<0);
      assert.equal(call.light.length,1)
    }
  }
});

test('summon gestures render from every side without clipping or changing the host pose',()=>{
  for(const kind of bosses)for(const side of [-1,1])for(const front of [-1,1]){
    const [dx,dz]=Iso.movement(.72*side,.69*front);
    for(const e of [caller(kind,.72),caller(kind),caller(kind,null,.37)]){
      Object.assign(e,{dx,dz,enraged:front>0});
      const snapshot=structuredClone(e);
      let count=0,border=Infinity;
      Machines.draw(ctx,e,0,0,.32,(pixels,depth,n)=>{
        for(let i=0;i<pixels.length;i++)if(pixels[i]){
          const x=i%n,y=Math.floor(i/n);
          border=Math.min(border,x,y,n-x-1,n-y-1);
          count++
        }
      },side<0);
      assert(count>1000&&border>2,kind);
      assert.deepEqual(e,snapshot)
    }
  }
});
