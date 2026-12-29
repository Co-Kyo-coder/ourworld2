'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const {tab,link}=require('./coop-fixture.cjs');
const map={...require('../maps/01-snowpost.json'),enemies:[]};
const item=(g,k)=>g.pack().items.find(i=>i.k===k);
const use=(g,k)=>g.bagOp({action:'field',k,id:item(g,k).id});
const wear=(g,k)=>g.bagOp({action:'wear',id:item(g,k).id,slot:Inventory.gearSlot(k)});
function ticks(g,count){
  for(let i=0;i<count;i++)g.tick(1/60,{})
}

test('higher quality yields fewer repair points, with no per-frame or interruption rounding loss',()=>{
  for(const [quality,rate] of [100,85,70,55,40,25].entries()){
    const target={k:'rifle',quality,durability:1},kit={k:'repairKit',durability:100};
    const plan=Inventory.repairPlan(kit,target);
    assert.equal(plan.rate,rate);assert.equal(plan.amount,rate);assert.equal(plan.cost,100);
    for(let i=0;i<rate;i++){
      const {amount,cost}=Inventory.repairPlan(kit,target,1);
      assert.equal(amount,1);assert(cost>=1);
      target.durability++;kit.durability-=cost;
      assert.equal(kit.durability,100-Math.ceil((i+1)*100/rate))
    }
    assert.equal(kit.durability,0)
  }
});

test('each box restores only the corresponding equipped piece and spends only the points applied',()=>{
  const g=island();
  assert(g.award({ironHelmet:1},{},false,1));
  assert(g.award({steelArmor:1},{},false,2));
  assert(g.award({helmetRepairKit:1,armorRepairKit:1,repairKit:1}));
  assert(!use(g,'helmetRepairKit'));
  assert(wear(g,'ironHelmet'));assert(wear(g,'steelArmor'));
  for(const slot of ['head','body'])Inventory.setGearLife(g.pack(),slot,0);
  assert.equal(Inventory.defense(g.pack()),0);
  assert(use(g,'helmetRepairKit'));
  assert.equal(g.p.itemUse.amount,85);
  ticks(g,90);g.cancelItemUse();
  const partial=Inventory.gearLife(g.pack(),'head');
  assert(partial>0&&partial<85);
  assert.equal(item(g,'helmetRepairKit').durability,100-Math.ceil(partial*100/85));
  assert.equal(Inventory.gearLife(g.pack(),'body'),0);
  assert.equal(Inventory.defense(g.pack()),2);
  assert(use(g,'helmetRepairKit'));ticks(g,481);
  assert(!item(g,'helmetRepairKit'));assert.equal(g.s.bag.helmetRepairKit,0);
  assert.equal(Inventory.gearLife(g.pack(),'head'),85);
  assert(use(g,'armorRepairKit'));ticks(g,481);
  assert(!item(g,'armorRepairKit'));assert.equal(Inventory.gearLife(g.pack(),'body'),70);
  assert.equal(Inventory.defense(g.pack()),8);
  g.action('equip','sword');item(g,'sword').durability=78;
  assert(use(g,'repairKit'));ticks(g,150);
  assert.equal(item(g,'repairKit').durability,98);assert(!use(g,'repairKit'));
  const restored=Game.create();
  assert.equal(item(restored,'repairKit').durability,98);
  assert.equal(Inventory.gearLife(restored.pack(),'body'),70);
  assert(Inventory.valid(restored.pack(),restored.s.bag))
});

test('repairs follow the actual quality of the worn copy, even for two identical helmets',()=>{
  const g=island();
  for(const quality of [0,4])assert(g.award({steelHelmet:1},{},false,quality));
  assert(g.award({helmetRepairKit:2}));
  for(const i of g.pack().items)if(i.k==='steelHelmet')i.durability=1;
  for(const [quality,amount] of [[0,100],[4,40]]){
    assert(wear(g,'steelHelmet'));
    assert.equal(Inventory.gearItem(g.pack(),'head').quality,quality);
    assert.equal(Inventory.defense(g.pack()),quality===0?3:5);
    assert(use(g,'helmetRepairKit'));assert.equal(g.p.itemUse.amount,amount);
    ticks(g,481);
    assert.equal(Inventory.gearLife(g.pack(),'head'),1+amount)
  }
  const restored=Game.create();
  assert.equal(Inventory.gearItem(restored.pack(),'head').quality,4);
  assert.equal(Inventory.gearLife(restored.pack(),'head'),41);
  assert.equal(item(restored,'steelHelmet').quality,0);
  assert.equal(item(restored,'steelHelmet').durability,101)
});

test('salve spends only applied points, stops at full life and persists until empty',()=>{
  const g=island(),id=g.salveItem().id;
  assert(!g.heal());assert.equal(g.salveItem(id).durability,100);
  g.start(map);g.p.hp=8;assert(g.heal());assert(!g.heal());
  ticks(g,60);g.cancelItemUse();ticks(g,30);
  assert.equal(g.p.hp,23);assert.equal(g.salveItem(id).durability,85);
  assert.equal(g.s.bag.med,3);
  assert(g.heal());ticks(g,320);assert(!g.p.itemUse);
  assert.equal(g.p.hp,100);assert.equal(g.salveItem(id).durability,8);
  g.finish(true,'test');
  const h=Game.create();assert.equal(h.salveItem(id).durability,8);
  h.p.hp=40;assert(h.heal());ticks(h,32);
  assert.equal(h.p.hp,48);assert(!h.p.itemUse);assert(!h.salveItem(id));
  assert.equal(h.s.bag.med,2);assert.equal(h.salveItem().durability,100)
});

const blockedPress=()=>({x:1,attack:true,tap:true,dash:true,jump:true});
test('all medicines and repairs allow half speed, suppress attacks, jumps and rolls, and leave no buffered inputs',()=>{
  for(const k of ['med','elixir','traumaKit','vigor','manaPotion','stoneSkin','stimulant','adrenaline',
    'repairKit','helmetRepairKit','armorRepairKit']){
    const g=island();
    if(k!=='med')assert(g.award({[k]:1}));
    g.action('equip','sword');item(g,'sword').durability=5;
    const slot=World.fieldGoods[k]?.repairSlot;
    if(slot&&slot!=='weapon'){
      const gear=slot==='head'?'helmet':'armor';
      assert(g.award({[gear]:1}));assert(wear(g,gear));Inventory.setGearLife(g.pack(),slot,5)
    }
    g.start(map);
    const p=g.p,x=p.x;Object.assign(p,{hp:12,mana:1,energy:55,jumpBuffer:.1,dashBuffer:.09});
    if(k==='med')g.heal();
    else if(World.fieldGoods[k])use(g,k);
    else g.bagOp({action:'drink',k,id:item(g,k).id});
    for(let n=0;n<20;n++)g.tick(.02,blockedPress());
    assert.equal(p.itemUse?.k,k);assert(Math.abs(p.x-x-3.95*.4/2)<1e-6,k);
    assert.equal(p.lift,0);assert.equal(p.dash,0);assert(p.energy>=55);
    assert(!p.attack&&!g.run.c.hands[0].swing);assert.equal(item(g,'sword').durability,slot==='weapon'?5+p.itemUse.done:5);
    if(slot)assert(item(g,k).durability<100);
    g.cancelItemUse();ticks(g,1);
    assert(!p.lift&&!p.dash&&!p.attack&&!g.run.c.hands[0].buffered);
    g.tick(.02,{dash:true});assert(p.dash>0)
  }
});

test('the last frame of a home repair still blocks practice swings and buffered jumps',()=>{
  const g=island();g.action('equip','sword');
  assert(g.award({repairKit:1}));item(g,'sword').durability=79;
  assert(use(g,'repairKit'));
  const time=g.p.itemUse.duration;
  ticks(g,Math.round(time*60)-1);
  g.tick(1/60,blockedPress());ticks(g,3);
  assert(!g.p.itemUse&&!g.p.attack&&!g.p.lift&&!g.p.dash);
  assert.equal(item(g,'sword').durability,80);
  g.tick(.02,{attack:true});assert(g.practice.hands[0].swing)
});

test('a hit stops salve without charging the unspent portion',()=>{
  const g=island();g.start(map);g.p.hp=60;g.heal();ticks(g,60);
  const guard=Combat.spawn(g.run.c,g.p.x,g.p.z-1,'guard');
  guard.charge={skill:'claw',total:.5,left:.01,damage:30};
  g.tick(.02,{x:1});assert(!g.p.itemUse);assert(g.p.hp<75);
  ticks(g,20);assert.equal(g.salveItem().durability,85)
});

test('guest movement stays in sync during home repairs and independent uses of two looted salves',()=>{
  for(const raid of [false,true]){
    const a=tab(new Map(),{maps:[map]}),b=tab(new Map(),{maps:[map]}),h=a.g,v=b.g;
    assert(v.award({repairKit:1}));v.action('equip','sword');item(v,'sword').durability=2;
    const {host,guest,flush}=link(a,b);
    const shared=g=>g.pack().items.find(i=>i.k==='med'&&i.shared);
    if(raid){
      h.start(map);flush();
      h.run.drops.push({x:h.p.x,z:h.p.z,y:h.p.y,loot:{med:1}});
      h.useNearby();flush();assert(shared(h));assert(!shared(v));
      h.run.drops.push({x:h.peer.x,z:h.peer.z,y:h.peer.y,loot:{med:1}});
      h.interact(null,true);flush()
    }
    h.peer.hp=15;
    host(.06,{});flush();guest(.01,{});flush();
    if(raid){
      assert(shared(v));
      v.heal(false,shared(v).id);flush();
      h.p.hp=10;assert(h.heal(false,shared(h).id));assert(h.p.itemUse)
    }else assert(use(v,'repairKit'));
    flush();host(.06,{});flush();
    const x=h.peer.x;
    for(let i=0;i<6;i++){
      const input=blockedPress();
      guest(.06,input);v.tick(.06,input);flush();h.tick(.06,{});host(.06,{});flush();
      if(raid&&i===1)h.cancelItemUse();
      for(const p of [h.peer,v.p]){
        assert(Math.abs(p.x-x-3.95*.06*(i+1)/2)<1e-6);
        assert(!p.dash&&!p.lift&&!p.attack)
      }
    }
    v.cancelItemUse();flush();
    if(raid){
      assert.equal(h.peer.hp,20);assert.equal(h.p.hp,11);
      assert.equal(shared(v).durability,95);assert.equal(shared(h).durability,99);
      h.finish(true,'ok');flush();
      for(const g of [v,h])assert.equal(g.own.bag.med,4);
      assert.equal(v.salveItem().durability,95);assert.equal(h.salveItem().durability,99)
    }else{
      assert.equal(item(v,'sword').durability,6);
      assert.equal(h.coop.pack.items.find(i=>i.k==='repairKit').durability,96)
    }
  }
});

test('a hit interrupts repairs, consumes armour condition and closes the panel without pausing the raid',()=>{
  const g=island();assert(g.award({steelHelmet:1,steelArmor:1,repairKit:1}));
  wear(g,'steelHelmet');wear(g,'steelArmor');
  g.action('equip','sword');item(g,'sword').durability=10;
  g.start(map);g.modal=true;
  Inventory.setGearLife(g.pack(),'body',2);
  assert(use(g,'repairKit'));ticks(g,60);
  const {x,z}=g.p,c=g.run.c,guard=Combat.spawn(c,x,z-1,'guard');
  guard.charge={skill:'claw',total:.5,left:.01,damage:30};
  g.container={key:67};g.tick(.02,{cancelAttack:true});
  assert.equal(g.p.hp,78);assert(!g.container&&!g.p.itemUse);
  assert.equal(Inventory.defense(g.pack()),3);
  assert.equal(Inventory.gearLife(g.pack(),'head'),119);
  assert.equal(Inventory.gearLife(g.pack(),'body'),0);
  assert(c.clock>1);
  const left=item(g,'repairKit').durability;
  assert(left>0&&left<100);assert.equal(item(g,'sword').durability,110-left);
  g.finish(true,'test');
  assert.equal(Inventory.gearLife(g.pack(),'body'),0);
  assert.equal(item(g,'repairKit').durability,left)
});

test('the host applies guest repair points and syncs stop, exact copy and extraction',()=>{
  const a=tab(new Map(),{maps:[map]}),b=tab(new Map(),{maps:[map]}),h=a.g,v=b.g;
  assert(v.award({repairKit:2}));
  v.action('equip','sword');item(v,'sword').durability=3;
  const {host,guest,flush}=link(a,b);h.start(map);flush();
  const kits=g=>g.pack().items.filter(i=>i.k==='repairKit');
  const id=kits(v)[1].id;
  v.bagOp({action:'field',id,k:'repairKit'});flush();
  const both=()=>{h.tick(.06,{});host(.06,{});flush();guest(.06,{});flush()};
  for(let n=0;n<25;n++)both();
  assert(v.p.itemUse&&h.peer.itemUse);
  assert.equal(kits(v)[0].durability,100);
  const left=kits(v)[1].durability;
  assert(left<100);assert.equal(item(v,'sword').durability,103-left);
  v.cancelItemUse();flush();both();both();assert(!v.p.itemUse&&!h.peer.itemUse);
  assert.equal(kits(v)[1].durability,left);
  h.finish(true,'ok');flush();
  assert.equal(kits(v)[1].durability,left);
  assert.equal(item(v,'sword').durability,103-left)
});
