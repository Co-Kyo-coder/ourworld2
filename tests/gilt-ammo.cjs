'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const placeContents=require('./loot-actions.cjs');
for(const name of ['buildings','pack-ui','roster','ui'])require('../src/'+name+'.js');
global.Icons={url:k=>k};
global.addEventListener=()=>{};
const map={...require('../maps/01-snowpost.json'),enemies:[]};
global.Maps=[map];

function fire(weapon,bag,pack,copy){
  const c=Combat.create({w:20,h:16});
  Combat.step(c,1/60,{
    player:{x:2,z:3,dx:1,dz:0,hp:100,maxHp:100,mana:100,energy:100,inv:0},aim:{x:10,z:3},
    weapon,bag,pack,tap:true,damageBonus:()=>Inventory.damageBonus(copy),
    solid:()=>false,sound(){},notify(){},drop(){}
  });
  return c
}

test('every gun spends one compatible round per trigger and falls back in order',()=>{
  for(const [weapon,spec] of Object.entries(World.armory)){
    if(!spec.ammo)continue;
    const shells=spec.ammo==='shell';
    const order=shells?['giltShell','shell']:['armorRound','giltRound','ammo'];
    const bag={armorRound:1,giltRound:1,ammo:1,giltShell:1,shell:1,sword:1};
    for(const id of order){
      const expected={...bag,[id]:0};
      const damage=spec.damage+({giltRound:3,giltShell:2}[id]||0);
      const preview=WeaponDamage.describe(weapon,{profile:{bag}});
      assert.equal(preview.lines[0].value,damage+(shells?' × 5':''),weapon);
      assert.equal(preview.conditions.some(s=>s.includes('穿甲弹')),id==='armorRound');
      const c=fire(weapon,bag);
      assert.equal(c.shots.length,shells?5:1,weapon);
      for(const shot of c.shots){
        assert.equal(shot.damage,damage,weapon);
        assert.equal(!!shot.piercing,id==='armorRound',weapon)
      }
      assert.deepEqual(bag,expected,weapon)
    }
    const fallback=fire(weapon,bag);
    assert.equal(fallback.weapon,'sword');
    assert.equal(fallback.shots.length,0)
  }
});

test('gilt bonuses apply after quality and before equipment, including a rested first shot',()=>{
  for(const [k,id,bonus] of [['patrolRifle','giltRound',3],['giltPistol','giltRound',3],['reefShotgun','giltShell',2]]){
    const copy={k,quality:4},bag={[id]:1};
    const pack={accessories:{acc1:{k:'beaconLens',affixes:[{stat:'ranged',value:5}]}}};
    const base=World.scaledDamage(World.armory[k].damage,Inventory.damageBonus(copy))+bonus;
    const rested=World.scaledDamage(base*2,5);
    const preview=WeaponDamage.describe(k,{profile:{bag},pack,copy});
    assert.equal(parseInt(preview.lines[0].value),World.scaledDamage(base,5));
    assert.ok(preview.conditions.some(s=>s.includes('首发伤害 '+rested)));
    assert.ok(preview.bonuses.some(s=>s.includes(World.db[id])&&s.includes('+'+bonus)));
    const {shots}=fire(k,bag,pack,copy);
    assert.ok(shots.length);
    for(const shot of shots)assert.equal(shot.damage,rested,k)
  }
});

test('the departure screen lists only compatible ammunition, in firing order',()=>{
  const g=island();
  assert(g.award({patrolRifle:1,reefShotgun:1,armorRound:1,giltRound:2,giltShell:3,shell:4}));
  const panel={addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[],classList:{toggle(){},remove(){}}};
  const elements={panel,veil:{},inSkin:{},inResident:{},inSave:{},toasts:{replaceChildren(){}}};
  global.document={getElementById:id=>elements[id],querySelectorAll:()=>[],addEventListener(){}};
  const ui=Interface(g);
  g.action('equip','patrolRifle');ui.open('sail');
  assert.match(panel.innerHTML,/穿甲弹 ×1　鎏金弹 ×2　简易弹丸 ×12/);
  assert.doesNotMatch(panel.innerHTML,/鎏金霰弹/);
  ui.open('');g.action('equip','reefShotgun');ui.open('sail');
  assert.match(panel.innerHTML,/鎏金霰弹 ×3　简易霰弹子弹 ×4/);
  assert.doesNotMatch(panel.innerHTML,/穿甲弹|鎏金弹/)
});

test('carried and scavenged rounds survive a raid save and update belt and damage together',()=>{
  for(const [weapon,id,basic] of [['giltPistol','giltRound','ammo'],['reefShotgun','giltShell','shell']]){
    const g=island({resume:true});
    assert(g.award({[weapon]:1,[id]:1,[basic]:2}));
    g.action('equip',weapon);
    g.own.raidBelt[2]=weapon;
    g.start(map);
    const box=g.w.objects.find(o=>o.kind==='container');
    box.loot={[id]:1};
    const {x}=box,z=box.z+Number(g.w.solid(x,box.z));
    Object.assign(g.p,{x,z,y:g.w.floor(x,z)});
    g.interact(box);placeContents(g,Inventory);
    assert.equal(g.run.loot[id],1);
    assert(g.save());
    const h=Game.create(undefined,{resume:true});
    assert(h.run);
    const panel=PackUI(h,{addEventListener(){}},{ico:k=>'['+k+']',esc:String});
    const baseCount=h.own.bag[basic];
    for(let left=2;left>=0;left--){
      assert.equal(h.own.bag[id],Number(left===2));
      assert.equal(h.run.loot[id],Number(left>0));
      assert.equal(Inventory.totals(h.pack())[id]||0,left);
      assert.ok(panel.beltHTML(true).includes('['+weapon+']<em>'+(baseCount+left)+'</em>'));
      const details=panel.damagePanel(weapon);
      assert.ok(details.includes(basic==='shell'?'鎏金霰弹 → 简易霰弹子弹':'穿甲弹 → 鎏金弹 → 简易弹丸'));
      assert.equal(details.includes('已计入　'+World.db[id]),left>0);
      if(!left)break;
      h.tick(.01,{attack:true,aim:{x:h.p.x+3,z:h.p.z}});
      for(let i=0;i<60;i++)h.tick(1/60,{})
    }
    assert.equal(h.own.bag[basic],baseCount)
  }
});
