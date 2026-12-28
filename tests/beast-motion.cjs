'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./canvas-fixture.cjs')();
const ctx=document.createElement('canvas').getContext('2d');
const moves={
  bear:['maul','dash','bite'],wolf:['dash'],alpha:['howl','dash'],
  stag:['dash','bite'],boar:['dash'],thornboar:['dash','maul'],hound:['dash'],
  owl:['dash'],tern:['dash'],goldGuardian:['dash','rake'],
  goldDigger:['goldFan','twinCut'],goldRider:['dash','lance']
};
function frame(e){
  let rgba;
  Machines.draw(ctx,e,0,0,.31,(pixels,depth,size)=>{
    for(let i=0;i<pixels.length;i++)if(pixels[i]){
      assert(i>size&&i<size*(size-1)&&i%size&&i%size<size-1,'clipped '+e.kind);
      assert(Number.isFinite(depth[i]))
    }
    rgba=Buffer.from(new Uint8Array(pixels.buffer))
  });
  return rgba
}
test('the striking pose lands on the damage tick, carries through and settles at every bearing',()=>{
  for(const [kind,skills] of Object.entries(moves))for(let i=0;i<8;i++){
    const e={kind,id:1,dx:Math.sin(i*Math.PI/4),dz:Math.cos(i*Math.PI/4)};
    const idle=frame(e);
    for(const skill of skills){
      const charge=left=>frame({...e,charge:{skill,left,total:.5}});
      const start=charge(.18),contact=charge(0);
      assert(!start.equals(idle)&&!start.equals(contact),kind+' '+skill+' anticipation');
      const release=skill==='twinCut'?{charge:{skill,total:.66,left:.66,follow:true}}:
        skill==='dash'?{rush:{total:4,left:4,speed:9}}:{};
      const hit={...e,lastSkill:skill,attack:1};
      assert(contact.equals(frame({...hit,...release})),kind+' '+skill+' release snap');
      if(skill==='twinCut')assert(!contact.equals(frame(hit)),'return cut retraces the first hit');
      const follow=frame({...e,lastSkill:skill,attack:.45});
      assert(!follow.equals(contact)&&!follow.equals(idle),kind+' '+skill+' recovery');
      assert(frame({...e,lastSkill:skill,attack:0}).equals(idle),kind+' '+skill+' retained pose')
    }
  }
});

test('a wolf leaves the ground, the bear raises its forepaws, and birds fold and brake mid-flight',t=>{
  let joints;
  t.mock.method(Skins,'drawRig',(...args)=>{
    joints={};
    args[8]((part,x,y,z,yaw,pitch,roll)=>(joints[part]??=[]).push({x,y,z,yaw,pitch,roll}))
  });
  const pose=(kind,state)=>{
    Machines.draw(ctx,{id:1,kind,dx:0,dz:1,...state},0,0,.31);
    return joints
  };
  const dash={lastSkill:'dash',rush:{left:2,total:4,speed:9}};
  const recovery={lastSkill:'dash',attack:.5};
  const wolf=pose('wolf',dash),land=pose('wolf',recovery);
  assert(wolf.foot.every(p=>p.y>land.foot[0].y+3));
  assert(wolf.paw[0].pitch>0&&wolf.hind[0].pitch<0);
  const bear=pose('bear',{charge:{skill:'maul',total:.6,left:.2}});
  const slam=pose('bear',{lastSkill:'maul',attack:1});
  assert(bear.paw.filter(p=>p.y>11).length===2);
  assert(slam.paw.every(p=>p.y<7)&&slam.face[0].y<bear.face[0].y-6);
  for(const kind of ['owl','tern']){
    const dive=pose(kind,dash),brake=pose(kind,recovery);
    assert(dive.body[0].y<brake.body[0].y-3);
    assert(dive['1Wing'][0].yaw>brake['1Wing'][0].yaw+.5)
  }
});
