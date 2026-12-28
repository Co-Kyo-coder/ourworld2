'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
global.document={createElement:require('./canvas-fixture.cjs').captureCanvas};
require('./game-fixture.cjs').install({modules:['raster','skins','machines']});

const attacks={
  scanner:['alert'],sniper:['snipe'],gull:['dash'],sawbot:['sweep'],reaper:['barrage'],
  warden:['hook','slam','steam','sweep','dash','deploy','overheat'],carrier:['maul','crate'],
  plow:['dash'],fork:['dash'],sweeper:['dash'],sled:['mine'],hermit:['bite'],rockcrab:['dash'],
  reefcrab:['pincer'],repair:['repair','bite'],security:['burst'],suppressor:['rocket','burst'],
  fisher:['net'],medic:['dart','repair','spray'],riot:['dash']
};
const actor=(kind,skill,pose)=>({kind,id:2,uncovered:true,dx:0,dz:1,lastSkill:skill,...pose});
const charge=(skill,left)=>({charge:{skill,left,total:.8}});

// Capture the real local joint transforms without conflating the attack clock
// with the looping fan, saw and idle animation clocks.
test('field rigs brace, strike on release and return to the resting pose',t=>{
  t.mock.method(Skins,'drawRig',(ctx,model,x,y,opt,yaw,span,pivot,pose)=>{
    const joints={};
    pose((part,u,h,v,turn,pitch,roll)=>{
      assert([u,h,v,turn,pitch,roll].every(Number.isFinite));
      (joints[part]??=[]).push({u,h,v,turn:turn-yaw,pitch,roll})
    });
    return joints
  });
  for(const [kind,skills] of Object.entries(attacks))for(const skill of skills){
    const pose=state=>Machines.draw({},actor(kind,skill,state),0,0,.37);
    const idle=pose(),load=pose(charge(skill,.14)),release=pose(charge(skill,0));
    const strike=pose({attack:1}),follow=pose({attack:.5}),label=kind+' '+skill;
    assert.notDeepEqual(load.body,idle.body,label+' anticipation');
    assert.notDeepEqual(load.arm,strike.arm,label+' moving arm');
    assert.notDeepEqual(follow.body,idle.body,label+' recovery');
    assert.deepEqual(strike.body,release.body,label+' discontinuity at impact');
    assert.deepEqual(pose({attack:0}),idle,label+' failed to settle');
    if(skill==='dash')assert.deepEqual(pose({rush:{left:2,total:4,speed:8}}).body,strike.body,label);
    if(kind==='sawbot'){
      assert.equal(idle.blade[0].u,0);
      assert(load.blade[0].u<0&&strike.blade[0].u>0&&follow.blade[0].u>strike.blade[0].u);
      for(const frame of [idle,load,release,strike,follow]){
        const [a]=frame.arm,[b]=frame.blade;
        assert(Math.abs(Math.hypot(a.u-b.u,a.h-b.h,a.v-b.v)-11)<1e-6,'detached saw')
      }
    }
    if(['snipe','net','burst','barrage'].includes(skill)){
      const recoil=pose({attack:.8});
      assert(recoil.body[0].v<strike.body[0].v-1,label+' missing recoil')
    }
  }
});

test('extended tools and diving wings stay inside the rendered sprite at eight bearings',()=>{
  const ctx={drawImage(){}};
  for(const [kind,skills] of Object.entries(attacks))for(const skill of skills){
    for(const state of [charge(skill,.14),{attack:1},{attack:.5}]){
      const e=Object.freeze(actor(kind,skill,state));
      for(let n=0;n<8;n++){
        Iso.rotate(.5);
        Machines.draw(ctx,e,0,0,.37,(pixels,depth,size)=>{
          assert(pixels.some(Boolean));
          for(let i=0;i<size;i++){
            const last=size-1;
            assert(!(pixels[i]||pixels[i+last*size]||pixels[i*size]||pixels[i*size+last]),
              kind+' '+skill+' clipped at '+n)
          }
        })
      }
    }
  }
});

test('original mechanical rigs keep their wind-up continuous through release and recovery',t=>{
  t.mock.method(Skins,'drawRig',(ctx,model,x,y,opt,yaw,span,pivot,pose)=>{
    const joints={};
    pose((name,...transform)=>{(joints[name]??=[]).push(transform)});
    return joints
  });
  for(const [kind,skill,limb] of [['guard','claw','fist'],['crawler','claw','claw'],['drone','bolt','lens'],['frostEye','nova','ram']]){
    const actor={kind,id:2,turn:1,dx:0,dz:1,lastSkill:skill};
    const pose=state=>Machines.draw({},{...actor,...state},0,0,.2);
    const wind=left=>pose({charge:{left,total:.6,skill}});
    const ready=wind(.19),hit=pose({attack:1}),rest=pose({attack:0});
    assert.notDeepEqual(ready[limb],rest[limb],kind+' preparation');
    assert.deepEqual(wind(0)[limb],hit[limb],kind+' on contact');
    assert.notDeepEqual(ready[limb],hit[limb],kind+' extension');
    assert.notDeepEqual(pose({attack:.5})[limb],hit[limb],kind+' follow-through');
    if(kind==='guard'){
      assert(hit.fist[1][2]>hit.fist[0][2]+7);
      const opposite=pose({turn:2,attack:1});
      assert(opposite.fist[0][2]>opposite.fist[1][2]+7);
      assert.equal(hit.litEye[0][0],hit.helm[0][0]);
    }
  }
});
