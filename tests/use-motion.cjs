'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
require('./canvas-fixture.cjs')();
const maps=global.Maps=require('./routes-fixture.cjs');
const skin=Skins.builtins[0];
function frame(k,elapsed,options={}){
  let rgba;
  const pose=Skins.draw({drawImage(){}},skin,96,112,{dx:.12,dy:1,pitch:.14,scale:2,
    itemUse:{k,elapsed,duration:3},...options,
    occlude(pixels){rgba=Buffer.from(new Uint8Array(pixels.buffer))}});
  return {pose,rgba}
}
function wrist(k,t){
  const {pose}=frame(k,t);
  let sx=0,sy=0,n=0;
  for(let y=0;y<136;y++)for(let x=0;x<192;x++)if(pose.pick(x,y)?.[0]==='rightHand'){
    sx+=x;sy+=112-y;n++
  }
  assert(n>0,k);
  return {x:sx/n,y:sy/n}
}
test('medicine and repair poses move the actual glove to the contact point',()=>{
  assert(wrist('med',1.43).x-wrist('med',1.75).x>8);
  assert(wrist('elixir',1.64).y-wrist('elixir',.3).y>12);
  assert(wrist('adrenaline',1.34).x-wrist('adrenaline',.4).x>8);
  assert(wrist('repairKit',.33).y-wrist('repairKit',.48).y>14)
});
test('eating lifts the food to the mouth and renders the selected dish in both hands',()=>{
  assert(wrist('bread',1.47).y-wrist('bread',.21).y>6);
  const meal=recipe=>frame('dish',1,{itemUse:{k:'dish',dish:{recipe},duration:2,elapsed:1}}).rgba;
  const toast=meal('strawberryToast');
  assert(!toast.equals(meal('blueberryToast')));
  assert(!toast.equals(meal('tomatoSoup')))
});
test('item poses suppress held tools and gestures, sparks only appear after contact',()=>{
  for(const k of ['med','elixir','vigor','manaPotion','stoneSkin','stimulant','adrenaline',
    'traumaKit','repairKit','helmetRepairKit','armorRepairKit']){
    const idle=frame(k,.58).rgba;
    for(const extra of [{tool:'pick',work:.32},{weapon:'bow',charge:{level:1,fullAge:0}},
      {weapon:'saber',attack:.55,stroke:{kind:'sweep',cut:.7}},{gesture:'欢呼',gestureTime:.6}]){
      assert(idle.equals(frame(k,.58,extra).rgba),k)
    }
    assert(!idle.equals(frame(k,1.57).rgba),k)
  }
  for(const k of ['repairKit','helmetRepairKit','armorRepairKit']){
    assert(frame(k,.36).rgba.equals(frame(k,.36,{reduceFlash:true}).rgba));
    assert(!frame(k,.58).rgba.equals(frame(k,.58,{reduceFlash:true}).rgba))
  }
});
test('both actors stow their weapon for the action and restore it on interruption',t=>{
  const g=Game.create(document.createElement('canvas'));
  g.start(maps[0]);
  g.peer={...g.p,x:g.p.x+.55,itemUse:{k:'armorRepairKit',elapsed:.55,duration:4}};
  g.coop={cargo:Inventory.copy(g.pack())};
  g.p.itemUse={k:'elixir',elapsed:1,duration:4};
  g.weapon='sword';g.peerWeapon='bow';
  const draws=[],draw=Skins.draw;
  t.mock.method(Skins,'draw',(ctx,model,x,y,opt)=>{
    if(opt.itemUse||opt.weapon)draws.push(opt);
    return draw(ctx,model,x,y,opt)
  });
  g.view.draw(g,1/60);
  assert.deepEqual(draws.map(o=>o.itemUse.k).sort(),['armorRepairKit','elixir']);
  assert(draws.every(o=>!o.weapon&&!o.tool));
  delete g.p.itemUse;delete g.peer.itemUse;draws.length=0;
  g.view.draw(g,1/60);
  assert.deepEqual(draws.map(o=>o.weapon).sort(),['bow','sword'])
});
