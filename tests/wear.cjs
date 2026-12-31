'use strict';
const assert=require('node:assert/strict');
global.window=global;
require('../src/skins.js'); // The standalone modelling kit has no World or Inventory.

global.document={createElement:require('./canvas-fixture.cjs').captureCanvas};
function frame(skin,options){
  let image;
  Skins.draw({drawImage(canvas){image=canvas.rgba}},skin,0,0,{time:.36,...options});
  return image
}
const helmet={head:'helmet'},armor={body:'armor'},suit={...helmet,...armor};
const before=structuredClone(Skins.builtins);
for(const skin of Skins.builtins){
  for(const yaw of [0,1.25,2.4,Math.PI]){
    const pose={dx:Math.sin(yaw),dy:Math.cos(yaw),moving:yaw===1.25};
    const plain=frame(skin,pose),full=frame(skin,{...pose,gear:suit});
    for(const gear of [helmet,armor]){
      const one=frame(skin,{...pose,gear});
      assert(!one.equals(plain),'equipping '+Object.keys(gear)[0]+' changes the model');
      assert(!one.equals(full),'each attached part remains visible with the other equipped');
    }
    assert(plain.equals(frame(skin,{...pose,gear:{}})),'unequipping restores the original skin');
  }
  const blocked=frame(skin,{gear:suit,occlude:pixels=>pixels.fill(0)});
  assert(!blocked.some(Boolean),'equipment respects the same depth mask as the player');
  for(const yaw of [Math.PI,Math.PI*.72,Math.PI*.5]){
    const pose={dx:Math.sin(yaw),dy:Math.cos(yaw),moving:yaw!==Math.PI};
    const images=new Set();
    for(const back of ['none','canvas','trail','survey']){
      const gear={...suit,back},image=frame(skin,{...pose,gear});
      assert(image.equals(frame(structuredClone(skin),{...pose,gear})),'replicated skins match the host');
      if(back==='none')assert(!image.equals(frame(skin,{...pose,gear:suit})),'unequipping hides the template pouch');
      images.add(image.toString('base64'));
      assert(frame(skin,{gear}).equals(frame(skin,{gear:suit})),'backpack stays behind the body in front view');
    }
    assert.equal(images.size,4,'each backpack is distinct from rear and side views');
  }
}
assert.deepEqual(Skins.builtins,before);

// A tall crest on an imported skin must neither stick through the metal cap
// nor cause carried items to hover above the helmet.
const base=Skins.builtins[0],custom=structuredClone(base);
custom.parts.head.push([0,13,0,6,10,6,'r']);
assert(!frame(base,{}).equals(frame(custom,{})));
assert(frame(base,{gear:helmet}).equals(frame(custom,{gear:helmet})));
const carrying={tool:'carry',gear:helmet,pitch:0};
assert.deepEqual(Skins.carryPoint(base,carrying),Skins.carryPoint(custom,carrying));

require('../src/raster.js');
require('../src/attacks.js');
require('../src/world.js');
for(const metal of ['iron','steel','reef','gilt']){
  const head=metal+'Helmet',body=metal+'Armor',gear={head,body};
  for(const pose of [{},{dy:-1},{roll:.55,dx:1},{gesture:'歪头',gestureTime:.5}]){
    const both=frame(base,{gear,...pose});
    assert(!both.equals(frame(base,{gear:{head},...pose})));
    assert(!both.equals(frame(base,{gear:{body},...pose})));
    assert(!both.equals(frame(base,{gear:suit,...pose})))
  }
  assert(frame(base,{gear}).equals(frame(custom,{gear})));
  assert.deepEqual(Skins.carryPoint(base,{...carrying,gear}),Skins.carryPoint(custom,{...carrying,gear}))
}
const rig=Skins.weaponRig();
assert.equal(rig,Skins.weaponRig());
const models=new Set();
for(const k of [...World.weapons,...Object.keys(World.forgedGear),'helmet','armor','canvas','trail','survey',
    'fishingRod','rodMiddle','rodEnd']){
  const boxes=rig.parts[k];
  assert(boxes?.length,k+' missing mesh');
  for(const box of boxes){
    assert(box.slice(0,6).every(Number.isFinite));
    assert(box.slice(3,6).every(n=>n>0));
    assert.match(rig.palette[box[6]],/^#[a-f0-9]{6}$/i);
  }
  const key=JSON.stringify(boxes);
  assert(!models.has(key),k+' duplicates a different item');
  models.add(key);
  if(World.weapons.includes(k)){
    const opts={gear:suit,weapon:k,dy:0,dx:1};
    assert(!frame(base,opts).equals(frame(base,{...opts,attack:.45})),k+' lacks an attack pose');
  }
}
// The scene draws the line separately. Its anchor must stay on the last
// guide through casting, walking, a camera turn and the pull of a hooked fish.
function rodTip(work,options={}){
  let image,span,ox,oy;
  const ctx={drawImage(canvas,x,y){image=canvas.rgba;span=canvas.width;ox=-x;oy=-y}};
  const pose=Skins.draw(ctx,base,0,0,{tool:'fishingRod',dx:1,dy:0,pitch:0,
    fishing:{phase:'waiting'},work,...options});
  const [x,y]=pose.rodTip;
  assert(x+ox>0&&x+ox<span-1&&y+oy>0&&y+oy<span-1,'rod stays inside the pose buffer');
  assert(image[((y+oy)*span+x+ox)*4+3],'the line starts on the rod');
  return pose.rodTip
}
const wind=rodTip(.24),reach=rodTip(.5),rest=rodTip(1);
assert(wind[0]<0&&reach[0]>rest[0]&&reach[1]>rest[1]);
assert(rodTip(1,{fishing:{phase:'hooked'},reel:1})[1]<rest[1]-10);
for(let i=0;i<8;i++)for(const work of [.24,.45,1]){
  const yaw=i*Math.PI/4;
  rodTip(work,{dx:Math.sin(yaw),dy:Math.cos(yaw),pitch:.588,scale:1.25,time:.4,moving:true,side:.6})
}
// Measure the visible geometry at game scale from the side, independently
// of the world camera, trails, impact particles and attack cooldowns.
function sideView(options){
  const pose=Skins.draw({drawImage(){}},base,70,84,{dx:1,dy:0,pitch:0,gear:{back:'none'},...options});
  const joints={};
  for(let y=0;y<96;y++)for(let x=0;x<140;x++){
    const part=pose.pick(x,y)?.[0];
    if(!part)continue;
    const joint=joints[part]??={x:0,y:0,n:0};
    joint.x+=x-70;joint.y+=84-y;joint.n++
  }
  for(const j of Object.values(joints)){j.x/=j.n;j.y/=j.n}
  return joints
}
const swing=(kind,cut,impact)=>sideView({weapon:'sword',attack:.5,stroke:{kind,wind:1,cut,recover:0},impact});
assert(swing('sweep',.5).head.x-swing('sweep',0).head.x>10,'weight moves from back foot to leading foot');
assert(swing('cleave',0).rightHand.y-swing('cleave',.64).rightHand.y>16,'overhead cut drops the sword');
assert(swing('spin',.15).rightHand.x-swing('spin',.64).rightHand.x>34,'spin sweeps both sides of the player');
const contact={melee:true,weapon:'sword',dx:1,dz:0,age:0,hold:.045,power:1};
const miss=swing('sweep',.38),hit=swing('sweep',.38,contact);
assert(hit.head.y<miss.head.y-1,'a confirmed hit compresses the stance');
assert.deepEqual(swing('sweep',.38,{...contact,age:.03}),hit,'blade stays planted through the hold');
assert.deepEqual(swing('sweep',.38,{...contact,age:.18}),miss,'impact expires');

// A follow-up must start at the exact pose where the previous recovery was
// interrupted. Compare full rasters so an idle hand, foot or trail pop fails.
require('../src/damage.js');
require('../src/combat.js');
// Verify the actual nocked arrow, weapon flash and tremor in the preview raster.
for(const weapon of ['bow','fanbow','longbow','windBow','crossbow','wildCrossbow']){
  const full=World.attacks[weapon].charge.seconds;
  const pose=(t,options={})=>frame(base,{weapon,dx:1,dy:.25,scale:2,...Combat.preview(t,weapon),...options});
  assert(!pose(.05).equals(pose(full*.84)),weapon+' draws back');
  assert(!pose(full).equals(pose(full,{reduceFlash:true})),weapon+' flashes at full draw');
  assert(pose(full+.25).equals(pose(full+.25,{reduceFlash:true})),weapon+' flashes once');
  assert(!pose(full+.25).equals(pose(full+.25,{steady:true})),weapon+' trembles while held');
  assert(!Combat.preview(full+.35,weapon).charge)
}
const saber=t=>({weapon:'saber',...Combat.preview(t,'saber')});
for(const [time,kind] of [[.2,'cleave'],[.45,'spin']]){
  // Compare both sides at the exact transition so a rounding boundary in
  // the translucent trail cannot be mistaken for a discontinuity.
  const next=saber(time),stage=next.stroke.step-1,profile=World.attacks.saber;
  const attack=profile.link/profile.steps[stage].duration;
  const prev={weapon:'saber',attack,stroke:Combat.stroke(stage,attack,'saber',stage?{from:{cut:1}}:{})};
  assert.equal(next.stroke.kind,kind);
  assert(next.stroke.chain&&next.stroke.link<.001);
  for(const yaw of [0,.77,1.57,2.67]){
    const facing={dx:Math.sin(yaw),dy:Math.cos(yaw),gear:suit};
    const outgoing=frame(base,{...facing,...prev});
    assert(outgoing.equals(frame(base,{...facing,...next})),kind+' follows the outgoing pose');
    assert(!outgoing.equals(frame(base,{...facing,...saber(0)})));
  }
  const turn=1.1;
  const redirect={...next,stroke:{...next.stroke,fromTurn:turn}};
  assert(frame(base,{...prev,dx:Math.sin(turn),dy:Math.cos(turn)}).equals(frame(base,redirect)),
    'a new target does not snap the previous swing to a new heading');
}
const wrist=time=>sideView(saber(time)).rightHand;
const rise=[.2,.233,.28,.31,.34].map(t=>wrist(t).y);
assert(rise.every((y,i)=>!i||y>rise[i-1])&&rise.at(-1)-rise[0]>15,'raise the swept blade directly into the overhead cut');
const low=[.45,.51,.57,.63,.69,.75].map(wrist);
assert(low.every(p=>p.y<12)&&low[0].x-low.at(-1).x>6,'wind into the spin from the low strike');
const stopped={...contact,weapon:'saber',kind:'sweep'};
const held=frame(base,{weapon:'saber',attack:.6,impact:stopped,stroke:{kind:'sweep',wind:1,cut:.28,recover:0}});
const linked=frame(base,{weapon:'saber',attack:1,impact:stopped,stroke:{kind:'cleave',chain:true,link:0,wind:0,cut:0,recover:0,fromCut:.28,fromRecover:0}});
assert(held.equals(linked),'even a late contact hold transfers to the next swing');
for(const weapon of World.weapons.filter(k=>World.weaponTags[k]?.[1]==='热兵器')){
  const profile=World.attacks[weapon],settle=profile.settle*1.1;
  assert.equal(profile.mode,World.weaponTags[weapon][2]==='双手'?'rifle':'pistol',weapon+' grip');
  const rest=sideView({weapon}),kick=sideView({weapon,attack:.95,kick:World.armory[weapon].kick});
  const rebound=sideView({weapon,attack:1-settle,kick:0});
  assert(kick.head.x<rest.head.x-3,weapon+' shoulders recoil');
  assert(kick.rightHand.x<rest.rightHand.x-2,weapon+' grip recoils');
  if(profile.mode==='rifle')assert(kick.leftHand.y>kick.rightHand.y+2,weapon+' support hand follows muzzle rise');
  assert(rebound.head.x>rest.head.x,weapon+' springs back before settling');
}
console.log('Wearable gear, imported skin fit, '+World.weapons.length+' weapons, melee and recoil poses passed.');
