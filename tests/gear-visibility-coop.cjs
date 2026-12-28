'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');

function equipped(){
  const client=tab(),{g}=client;
  assert(g.award({ironHelmet:1,ironArmor:1}));
  for(const [slot,k] of [['head','ironHelmet'],['body','ironArmor']]){
    const item=g.pack().items.find(i=>i.k===k);
    assert(g.bagOp({action:'wear',slot,id:item.id}))
  }
  return client
}

test('partners see independent helmet, armour and backpack choices at home and on expeditions',()=>{
  const a=equipped(),b=equipped(),h=a.g,v=b.g;
  h.setGearHidden('helmet',true);
  v.setGearHidden('equipment',true);
  v.setGearHidden('backpack',true);
  const {host,guest,flush}=link(a,b);
  const sync=()=>{host(.06,{});guest(.06,{});flush()};
  const visible=p=>{
    const {head,body,back}=p.playerGear(true);
    return [head,body,back]
  };
  // The initial ready message must already reflect the guest's choices.
  assert.deepEqual(visible(h),['ironHelmet',undefined,'none']);
  sync();
  assert.deepEqual(visible(v),[undefined,'ironArmor','canvas']);
  h.start(a.ctx.Maps[0]);flush();sync();
  assert(h.run&&v.run);
  assert.deepEqual(visible(h),['ironHelmet',undefined,'none']);
  assert.deepEqual(visible(v),[undefined,'ironArmor','canvas']);
  const packs=()=>JSON.stringify([h.run.pack,h.coop.cargo,v.run.pack,h.own.pack,v.own.pack]);
  const before=packs();
  h.setGearHidden('equipment',true);
  h.setGearHidden('backpack',true);
  v.setGearHidden('equipment',false);
  v.setGearHidden('backpack',false);
  sync();
  assert.deepEqual(visible(h),['ironHelmet','ironArmor','canvas']);
  assert.deepEqual(visible(v),[undefined,undefined,'none']);
  assert.equal(packs(),before);
  assert(h.own.hideHelmet&&!v.own.hideHelmet);
  assert(h.own.hideBackpack&&!v.own.hideBackpack);
  assert(h.own.hideEquipment&&!v.own.hideEquipment)
});

test('an idle visitor can change visibility under backpressure without resending their pack',()=>{
  const a=tab(),b=equipped(),{guest,flush}=link(a,b);
  guest(.06,{});flush();
  b.net.backlogged=true;
  b.g.setGearHidden('helmet',true);
  guest(.06,{});
  assert.equal(b.wire.length,0);
  b.net.backlogged=false;
  guest(.01,{});
  assert.equal(b.wire.length,1);
  const input=JSON.parse(b.wire[0]);
  assert.equal(input.type,'input');
  assert(!input.pack);
  flush();assert(!a.g.playerGear(true).head);
  guest(.06,{});assert.equal(b.wire.length,0);
  b.g.setGearHidden('helmet',false);
  guest(.06,{});flush();
  assert.equal(a.g.playerGear(true).head,'ironHelmet');
  a.net.receive({...input,hidden:'7'});
  assert.equal(a.g.playerGear(true).head,'ironHelmet')
});
