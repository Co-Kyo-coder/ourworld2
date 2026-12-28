'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./canvas-fixture.cjs')();
const ctx=document.createElement('canvas').getContext('2d');
const skills={tideRay:'dash',tideBell:'dart',tideMaw:'pincer',tideHound:'dash',tideBloom:'barrage',tideGiant:'maul'};

function frame(e,time=.63,fall){
  let image;
  function inspect(ink,depth,size){
    let count=0,near=-Infinity,far=Infinity;
    for(let i=0;i<ink.length;i++)if(ink[i]){
      assert(i>=size&&i<size*(size-1)&&i%size&&i%size<size-1,e.kind+' clipped');
      if(depth[i]<-999)continue; // one-pixel outline
      assert(Number.isFinite(depth[i]));
      near=Math.max(near,depth[i]);far=Math.min(far,depth[i]);count++
    }
    assert(count>100&&near-far>3,e.kind+' missing or flat');
    image=Buffer.from(new Uint8Array(ink.buffer))
  }
  if(fall==='corpse')Machines.drawCorpse(ctx,e,0,0,inspect);
  else if(fall)Machines.drawFall(ctx,e,{age:fall,contact:.4,at:time,target:e.id,pose:{}},0,0,inspect);
  else Machines.draw(ctx,e,0,0,time,inspect);
  return image
}

test('tide creatures animate, strike on release and fold into their own resting pose at every bearing',()=>{
  for(const [kind,skill] of Object.entries(skills))for(let i=0;i<12;i++){
    const angle=i*Math.PI/6;
    const e={kind,id:4,dx:Math.sin(angle),dz:Math.cos(angle)};
    const idle=frame(e),moving=frame({...e,moving:true,stride:1.27},.2);
    const loaded=frame({...e,charge:{skill,total:.6,left:.23}});
    const release=frame({...e,charge:{skill,total:.6,left:0}});
    const hit={...e,lastSkill:skill,attack:1};
    if(skill==='dash')hit.rush={left:4,total:4};
    assert(!idle.equals(moving)&&!idle.equals(loaded)&&!loaded.equals(release),kind);
    assert(!idle.equals(frame(e,.84)),kind+' stopped breathing');
    for(const left of [.08,.038])frame({...e,charge:{skill,total:.6,left}});
    frame({...hit,attack:.7});
    if(skill==='dash')frame({...hit,rush:{total:4,left:2}});
    assert(release.equals(frame(hit)),kind+' release jumped');
    const falling=frame(hit,.77,.21),landed=frame(hit,.77,.4);
    assert(!falling.equals(landed)&&landed.equals(frame(e,0,'corpse')),kind+' landing jumped')
  }
});

test('wing tips follow the dive, the bell casts its light, and the claws snap shut',t=>{
  let pose;
  t.mock.method(Skins,'drawRig',(...args)=>{
    pose={};
    args[8]((k,x,y,z,yaw,pitch,roll)=>(pose[k]??=[]).push({x,y,z,yaw,pitch,roll}))
  });
  const joints=(kind,hit)=>{
    const skill=skills[kind],state=hit?{lastSkill:skill,attack:1}:{charge:{skill,total:.6,left:.23}};
    Machines.draw(ctx,{kind,id:1,dx:0,dz:1,...state},0,0,.5);
    return pose
  };
  const ray=joints('tideRay'),dive=joints('tideRay',true);
  assert(ray.body[0].y>dive.body[0].y+8&&ray['1Tip'][0].z>dive['1Tip'][0].z+3);
  const bell=joints('tideBell'),cast=joints('tideBell',true);
  assert(bell.tendril.length===6&&cast.heart[0].z>bell.heart[0].z+3);
  const maw=joints('tideMaw'),snap=joints('tideMaw',true);
  assert(snap.jaw.every((jaw,i)=>jaw.z>maw.jaw[i].z+3&&Math.abs(jaw.x)<Math.abs(maw.jaw[i].x)))
});

test('stage two: wrists reach past the snout, petals expose the throat, both fists land together',t=>{
  let pose;
  t.mock.method(Skins,'drawRig',(...args)=>{
    pose={};
    args[8]((k,x,y,z,yaw,pitch,roll)=>{
      assert([x,y,z,yaw,pitch,roll].every(Number.isFinite));
      (pose[k]??=[]).push({x,y,z,yaw,pitch,roll})
    })
  });
  function joints(kind,hit){
    const skill=skills[kind];
    const state=hit?{lastSkill:skill,attack:1}:{charge:{skill,total:.8,left:.19}};
    Machines.draw(ctx,{kind,id:3,dx:0,dz:1,...state},0,0,.63);
    return pose
  }
  const duck=joints('tideHound'),pounce=joints('tideHound',true);
  assert(pounce.body[0].y>duck.body[0].y+3);
  assert(pounce.talon.every((hand,i)=>hand.z>duck.talon[i].z+10&&hand.z>pounce.head[0].z+6));
  const bud=joints('tideBloom'),open=joints('tideBloom',true);
  assert(open.throat[0].z>bud.throat[0].z+9);
  assert.equal(open.petal.length+open.bud.length,7);
  assert(open.petal.every((p,i)=>Math.abs(bud.petal[i].pitch-p.pitch)>.25||Math.abs(bud.petal[i].yaw-p.yaw)>.25));
  const lift=joints('tideGiant'),slam=joints('tideGiant',true);
  assert.equal(lift.clasp.length,4);
  assert.equal(slam.fist.length,2);
  assert(slam.fist.every((f,i)=>f.y<5&&lift.fist[i].y>f.y+25&&f.z>lift.fist[i].z+5))
});
