'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
global.document={createElement:require('./canvas-fixture.cjs').captureCanvas};
require('./game-fixture.cjs').install();
require('../src/skins.js');
require('../src/machines.js');

test('ice effects retain the casting eye and skill across a snapshot and respect visibility',()=>{
  for(const skill of ['nova','iceRing','hail','overload','barrage']){
    const c=Combat.create({id:'arena',w:32,h:32});
    const eye=Combat.spawn(c,13,13,'frostEye');
    const env={player:{x:13,z:19,hp:100,maxHp:100},solid:()=>false,
      weapon:'unarmed',bag:{},sound(){},notify(){},drop(){}};
    eye.charge={skill,left:.21,total:1,radius:3,inner:skill==='iceRing'?2:0};
    if(!['barrage','overload'].includes(skill))eye.charge.marks=[{x:13,z:13}];
    function inspect(){
      const scene=JSON.parse(JSON.stringify(c)),before=structuredClone(scene);
      let count=0;
      const ctx={save(){},restore(){},fillRect(...args){assert(args.every(Number.isFinite));count++}};
      function draw(visible,quiet){
        count=0;
        Combat.drawFX(ctx,scene,Iso.project,scene.clock,()=>visible,env.solid,()=>visible,quiet);
        return count
      }
      assert.equal(draw(false,false),0);
      const full=draw(true,false),quiet=draw(true,true);
      assert(quiet>0&&full>quiet,skill);
      assert.deepEqual(scene,before)
    }
    inspect();
    for(let i=0;i<18;i++)Combat.step(c,1/60,env);
    if(skill==='barrage')assert(eye.salvo);
    else assert(c.fx.some(f=>f.type==='iceBurst'&&f.source===eye.id&&f.skill===skill));
    inspect()
  }
});

test('ice rams stay in frame from every side, including the outward ring and vent poses',()=>{
  for(const skill of ['nova','iceRing','hail','overload','barrage']){
    for(const pose of [{charge:{skill,left:.25,total:1}},{attack:1},{attack:.55}]){
      const eye={kind:'frostEye',id:1,lastSkill:skill,dx:0,dz:1,...pose};
      if(skill==='barrage'&&pose.attack===1)eye.salvo={wave:5,count:10,interval:.2,wait:.1};
      for(let i=0;i<8;i++){
        Iso.rotate(.5);
        Machines.draw({drawImage(){}},eye,0,0,.5,(pixels,depth,n)=>{
          for(let j=0;j<n;j++){
            const end=n-1;
            assert(!(pixels[j]||pixels[j+n*end]||pixels[j*n]||pixels[j*n+end]),skill)
          }
        })
      }
    }
  }
});
