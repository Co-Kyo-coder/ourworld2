'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
require('./canvas-fixture.cjs')();

// Count the real posed boxes before occlusion, including a weapon hidden by
// the head from one particular angle. A duplicated mount casts a second shadow.
function render(options){
  let boxes=0,pixels,top,trail=0,sum=0;
  const occlude=(rgba,depth,w,ox,oy,unit)=>{
    pixels=Buffer.from(new Uint8Array(rgba.buffer));
    top=w*4*Math.floor(oy-12*unit);
    for(let i=0;i<rgba.length;i++){
      const alpha=rgba[i]>>>24;
      if(alpha&&alpha<255){trail++;sum+=i%w-ox}
    }
  };
  occlude.castBox=()=>boxes++;
  const skin=Skins.builtins[0];
  Skins.draw({drawImage(){}},skin,0,0,{...options,occlude});
  return {boxes,pixels,top,trail,x:sum/trail}
}
test('switching between the belt, sling and empty hands renders each model once',()=>{
  const rig=Skins.weaponRig().parts;
  for(const [main,off,sling] of [['sword','gun','rifle'],['gun','gun','gun'],['rapier','dagger','bow'],
    ['greatsword',null,'reefSpear'],['saber',null,'giltSaber'],['giltSaber',null,'saber']]){
    const back='canvas',pose={dx:.5,dy:-1,time:.3};
    const count=render({...pose,gear:{back}}).boxes+rig[main].length+(rig[off]?.length||0)+rig[sling].length;
    const frames=new Set();
    for(const active of ['waist','sling',null]){
      const gear={back,mounts:{main,off,sling,active,offhand:active==='waist'?off:null}};
      const weapon=active==='waist'?main:active==='sling'?sling:null;
      const frame=render({...pose,weapon,gear});
      assert.equal(frame.boxes,count);
      frames.add(frame.pixels.toString('base64'));
      assert.equal(render({...pose,weapon,gear,gesture:'歪头',gestureTime:.5}).boxes,count)
    }
    assert.equal(frames.size,3)
  }
});

test('each long blade rests across the back and keeps a two-handed grip through its original combo',()=>{
  for(const [main,kinds] of [['saber',['sweep','cleave','spin']],['giltSaber',['sweep','sweep']]]){
    assert.deepEqual(World.weaponTags[main].slice(2),['双手','长刀']);
    assert.deepEqual(World.attacks[main].steps.map(step=>step.kind),kinds);
    const gear={back:'canvas',mounts:{main}},rear={pitch:0,dy:-1};
    const stowed=render({...rear,gear});
    const empty=render({...rear,gear:{back:'canvas',mounts:{}}});
    // The tip clears the top of the pack instead of hanging below the belt.
    assert(!stowed.pixels.subarray(0,stowed.top).equals(empty.pixels.subarray(0,empty.top)));
    gear.mounts.active='waist';
    const poses=[{},{moving:true,time:.35},...kinds.flatMap((_,combo)=>[.05,.55,.93].map(attack=>
      ({attack,stroke:Combat.stroke(combo,attack,main)})))];
    for(const motion of poses){
      const hands={};
      const pose=render({gear,weapon:main,...motion,reaction(part,x,y,z,origin){
        if(origin&&(part==='leftHand'||part==='rightHand'))hands[part]=[x,y,z];
        return [x,y,z]
      }});
      const grip=Math.hypot(...hands.leftHand.map((v,j)=>v-hands.rightHand[j]));
      assert(Math.abs(grip-4)<1e-6);
      assert.equal(pose.boxes,stowed.boxes)
    }
  }
});

test('left and right swings mirror the ribbon and retain both swords',()=>{
  const opts={weapon:'sword',offhand:'sword',stroke:{kind:'sweep',wind:1,cut:.3,recover:0},attack:.55};
  const right=render(opts),left=render({...opts,handSide:1});
  assert(right.trail>100&&left.trail>100);
  assert(right.x<-20&&left.x>20&&Math.abs(right.x+left.x)<1);
  assert.equal(left.boxes,right.boxes);
  const echo=render({...opts,offhand:null,handSide:1});
  assert(echo.x>20);
  assert.equal(left.boxes-echo.boxes,Skins.weaponRig().parts.sword.length)
});

test('a broken main blade finishes its stroke without sheathing a copy of the other blade',()=>{
  const opts={weapon:'sword',offhand:'dagger',stroke:{kind:'sweep',wind:1,cut:1,recover:.2},attack:.4};
  const gear={back:'canvas',mounts:{main:'sword',off:'dagger',active:'waist'}};
  const frame=render({...opts,gear});
  delete gear.mounts.main;
  assert.equal(render({...opts,gear}).boxes,frame.boxes)
});

test('only the firing pistol recoils, even when both hands use the same model',()=>{
  const muzzle=Skins.weaponRig().parts.gun.find(box=>box[6]==='X');
  for(const handSide of [0,1]){
    const barrels=[],occlude=()=>{};
    occlude.castBox=(x,y,z,sides,unit)=>{
      const size=sides.map(([u,v,w])=>Math.hypot(u/unit,v/unit,w));
      if(size.every((n,j)=>Math.abs(n-muzzle[3+j])<1e-6))
        barrels.push(sides.reduce(([a,b],[u,v])=>[a+u/2,b+v/2],[x,y]))
    };
    Skins.draw({drawImage(){}},Skins.builtins[0],0,0,{
      weapon:'gun',offhand:'gun',handSide,kick:.48,attack:.98,pitch:0,occlude
    });
    assert.equal(barrels.length,2);
    const [fired,idle]=barrels.sort((a,b)=>a[1]-b[1]);
    assert(fired[1]<idle[1]-5);
    assert.equal(Math.sign(fired[0]),handSide?1:-1)
  }
});

function outfit(g){
  assert(g.award({dagger:1,rifle:1}));
  for(const [k,mount] of [['sword','main'],['dagger','off'],['rifle','sling']]){
    const {id}=g.pack().items.find(i=>i.k===k);
    assert(g.bagOp({action:'mount',id,k,mount}))
  }
  assert(g.bagOp({action:'group',group:'waist'}))
}
test('home practice keeps the main weapon while animating the offhand blade',()=>{
  const g=Game.create(document.createElement('canvas'));
  outfit(g);
  g.tick(1/60,{altTap:true});
  const draws=[],draw=Skins.draw;
  Skins.draw=(ctx,skin,x,y,o)=>{if(o.stroke)draws.push(o);return draw(ctx,skin,x,y,o)};
  try{g.view.draw(g,1/60)}finally{Skins.draw=draw}
  assert(draws.some(o=>o.weapon==='sword'&&o.handSide===1&&o.offhand==='dagger'&&
    o.gear.mounts.sling==='rifle'&&o.stroke.motion?.tip===10))
});

test('a guest predicts the left hand immediately and sees the host’s sheathed rifle',()=>{
  const a=tab(),b=tab();
  outfit(a.g);outfit(b.g);
  const {host,guest,flush}=link(a,b);
  const h=a.g,v=b.g;
  h.start(a.ctx.Maps[0]);flush();h.run.c.enemies=[];
  host(.06,{});flush();
  assert.equal(v.playerGear(true).mounts.sling,'rifle');
  guest(.01,{altTap:true});
  const predicted=v.coopView.hands[1];
  assert.equal(predicted.pose.weapon,'sword');
  assert.equal(predicted.swing.weapon,'dagger');
  assert.equal(predicted.side,1);
  assert(!h.run.c.hands[1].swing);
  flush();
  h.tick(.01,{altTap:true});host(.06,{});flush();
  for(const hand of v.run.c.hands){
    assert.equal(hand.side,1);
    assert.equal(hand.offhand,'dagger')
  }
});
