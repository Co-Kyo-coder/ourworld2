'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island,saves}=require('./game-fixture.cjs').install({persist:true});

test('all eight appearances survive a reload without changing equipment, condition or bonuses',()=>{
  const g=island();
  assert.ok(g.award({ironHelmet:1,ironArmor:1}));
  for(const [slot,k] of [['head','ironHelmet'],['body','ironArmor']]){
    const item=g.pack().items.find(i=>i.k===k);
    assert.ok(g.bagOp({action:'wear',id:item.id,slot}))
  }
  const before=structuredClone(g.pack()),defence=Inventory.defense(before);
  assert.ok(defence>0);
  for(let mask=0;mask<8;mask++){
    assert.ok(g.setGearHidden('helmet',!!(mask&1)));
    assert.ok(g.setGearHidden('equipment',!!(mask&2)));
    assert.ok(g.setGearHidden('backpack',!!(mask&4)));
    for(const game of [g,Game.create()]){
      const {head,body,back}=game.playerGear();
      assert.equal(head,mask&1?undefined:'ironHelmet');
      assert.equal(body,mask&2?undefined:'ironArmor');
      assert.equal(back,mask&4?'none':'canvas');
      assert.deepEqual(game.pack(),before);
      assert.equal(Inventory.defense(game.pack()),defence);
      assert.equal(Inventory.capacity(game.pack()),Inventory.capacity(before))
    }
  }
});

test('old saves show each part by default, malformed settings cannot change the save',()=>{
  const g=island(),data=structuredClone(g.own);
  const flags=['hideHelmet','hideEquipment','hideBackpack'];
  for(const flag of flags)delete data[flag];
  const loaded=Game.decode(data);
  for(const flag of flags){
    assert.equal(loaded[flag],false);
    assert.throws(()=>Game.decode({...structuredClone(loaded),[flag]:'false'}))
  }
  const previous=saves.get(Game.SAVE);
  assert.equal(g.setGearHidden('helmet',1),false);
  assert.equal(g.setGearHidden('coins',true),false);
  assert.equal(g.setGearHidden('toString',true),false);
  assert.equal(g.setGearHidden('backpack',false),true);
  assert.equal(saves.get(Game.SAVE),previous)
});
