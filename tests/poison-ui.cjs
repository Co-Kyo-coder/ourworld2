'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install();
const panel=require('./belt-fixture.cjs'),I=Inventory;

const item=(g,k)=>g.pack().items.find(i=>i.k===k);
const source=i=>({object:String(i.id),source:i.mount?'mount':i.pocket?'pocket':'main'});

function dragBottle({listeners,event},bottle,dest,preview){
  const dataset=source(dest),grid={dataset:{zone:dataset.source},
    getBoundingClientRect:()=>({left:0,top:0,width:300,height:300})};
  const tile={dataset,closest(q){
    if(q==='[data-zone]')return dest.mount?null:grid;
    if(q==='[data-object]'||q==='[data-mount]'&&dest.mount)return this
  }};
  if(dest.mount)dataset.mount=dest.mount;
  const original=global.document;
  global.document={elementFromPoint:()=>tile};
  try{
    listeners.pointerdown(event(source(bottle)));
    const move={pointerId:1,clientX:85,clientY:45};
    listeners.pointermove(move);
    assert.equal(tile.dataset.coat,preview);
    listeners.pointerup(move);
    assert.equal(tile.dataset.coat,undefined)
  }finally{global.document=original}
}

test('dragging a bottle previews coating instead of swapping a bag, pocket or mounted weapon',()=>{
  const g=island(),ui=panel(g),{bar}=ui;
  let pack=I.insert(I.empty(),{poisonPotion:5,knife:6,sword:1}).pack;
  pack=I.place(pack,'ironArrow',12,0,0,false,true).pack;
  Object.assign(g.own,{pack,bag:I.totals(pack)});
  assert(g.bagOp({action:'mount',k:'sword',id:item(g,'sword').id,mount:'main'}));
  const ops=[],apply=g.bagOp;
  g.bagOp=op=>{ops.push(op);return apply(op)};
  bar.view();
  // Dropping on a fixed shortcut must not coat the sword or equip the bottle.
  for(const weaponGroup of I.fixedGroups)ui.drag(item(g,'poisonPotion'),{weaponGroup});
  assert.deepEqual(ops,[]);
  assert.deepEqual(g.own.raidBelt,['waist','sling',null,null]);
  assert.equal(g.own.bag.poisonPotion,5);
  for(const k of ['knife','ironArrow','sword']){
    const bottle=item(g,'poisonPotion'),target=item(g,k);
    dragBottle(ui,bottle,target,'附毒');
    assert.deepEqual(ops.pop(),{action:'coat',id:bottle.id,k:bottle.k,target:target.id});
    assert.equal(item(g,k).coating,k==='sword'?World.poison.attacks:1);
    assert.deepEqual(source(item(g,k)),source(target));
    ui.click(source(item(g,k)));
    const html=bar.view();
    assert.match(html,/class="poison-mark"/);
    assert.match(html,k==='sword'?/附毒剩余 8 次攻击/:/整组附毒/);
    assert.match(html,/毒伤害（炼金）/);
    dragBottle(ui,item(g,'poisonPotion'),item(g,k),'×');
    assert.equal(ops.length,0)
  }
  assert.equal(g.own.bag.poisonPotion,2);
  g.weapon=g.own.weapon;
  assert.match(bar.weaponStatus(),/毒8/);
  assert.match(bar.beltHTML(true),/毒8/);
  assert.match(bar.damagePanel('bow'),/铁箭（附毒）/)
});

test('a bottle is a one-handed alchemy throwable with a weapon shortcut and explicit self-poison action',()=>{
  const g=island(),{bar,click,drag}=panel(g);
  const k='poisonPotion';
  assert.equal(WeaponDamage.attackSpec(k),World.poison);
  assert.equal(WeaponDamage.ammoFor(k,()=>2),k);
  assert.equal(WeaponDamage.typeOf(k),'alchemy');
  assert.equal(I.spec[k].group,'weapon');
  assert.deepEqual(World.weaponTags[k],['远程','炼金','单手','投掷物']);
  assert(g.award({[k]:7}));
  const bottle=g.pack().items.find(i=>i.k===k&&i.n===2);
  click(source(bottle));
  const html=bar.view();
  assert.match(html,/武器标签[^]*?远程[^]*?炼金[^]*?单手[^]*?投掷物/);
  for(const mount of ['main','off','sling'])assert(html.includes('pack:mount-'+mount));
  assert.match(html,/临时手持 pack:equip/);
  assert.match(html,/饮用（中毒） pack:drink/);
  assert.match(html,/毒水滩（炼金） 每秒 8 点 · 持续 6 秒/);
  assert.match(html,/投掷间隔 0.85 秒/);
  assert.doesNotMatch(bar.damagePanel(k),/品质|耐久|回收|undefined|NaN/);
  drag(bottle,'3');bar.slot('3');bar.slot('3');
  assert.equal(g.own.weapon,k);assert.equal(g.own.weaponId,bottle.id);
  assert.match(bar.beltHTML(true),/data-go="slot:3" aria-pressed="true"/);
  assert.equal(g.own.bag[k],7);assert(!g.p.poisonTicks);
  click(source(bottle));bar.command('drink');
  assert.equal(g.own.bag[k],6);assert.equal(g.p.poisonTicks,World.poison.seconds)
});

test('mounted potion stacks show remaining bottles in the rack, quick bar and both hands',()=>{
  const g=island(),ui=panel(g),{bar,click}=ui;
  assert(g.award({poisonPotion:3}));
  for(const mount of ['sling','main','off']){
    click(source(item(g,'poisonPotion')));
    bar.command('mount-'+mount);
    const bottle=I.mounted(g.pack(),mount);
    assert.equal(bottle.k,'poisonPotion');assert(!I.maxLife(bottle));
    assert.match(bar.view(),/\[poisonPotion\]<b>×3/);
    assert.match(bar.beltHTML(true),/\[poisonPotion\][\s]*<small>3/);
    g.weapon=g.own.weapon;
    assert.match(bar.weaponStatus(),/×3/);
    assert.doesNotMatch(bar.weaponStatus(),/耐久|weapon-wear/)
  }
  assert(g.bagOp({action:'mount',k:'sword',id:item(g,'sword').id,mount:'main'}));
  assert.equal(g.own.offhand,'poisonPotion');
  ui.drag(item(g,'poisonPotion'),'3');
  assert.deepEqual(g.own.raidBelt,['waist','sling',null,null]);
  bar.slot('3');assert.equal(g.own.weapon,'unarmed');
  bar.slot('1');assert.equal(g.own.offhand,'poisonPotion');
  dragBottle(ui,item(g,'poisonPotion'),item(g,'sword'),'附毒');
  assert.equal(item(g,'sword').coating,World.poison.attacks);
  assert.equal(I.mounted(g.pack(),'off').n,2);
  assert.match(bar.weaponStatus(),/\[poisonPotion\]<b>×2/)
});

for(const k of ['sword','poisonPotion'])test(k+' in a normal slot never falls back to a mounted copy',()=>{
  const g=island(),{bar,drag}=panel(g);
  const pack=I.insert(I.empty(),{[k]:I.spec[k].max+1}).pack;
  Object.assign(g.own,{pack,bag:I.totals(pack)});
  const [mounted,loose]=pack.items;
  drag(loose,'3');
  assert(g.bagOp({action:'mount',k,id:mounted.id,mount:'sling'}));
  bar.slot('3');
  assert.equal(g.own.weaponId,loose.id);
  assert(!g.own.weaponGroup);
  assert(g.bagOp({action:'leave',id:loose.id,k}));
  bar.slot('4');bar.slot('3');
  assert.equal(g.own.weapon,'unarmed');
  assert.match(bar.beltHTML(true),/class="[^"]*missing[^"]*"[^>]*data-go="slot:3"/);
  bar.slot('2');
  assert.equal(g.own.weaponId,mounted.id);
  assert.equal(g.own.weaponGroup,'sling')
});

test('damage inspection includes alchemy bonuses, quality-dependent breakage and mixed coated volleys',()=>{
  const pack={accessories:{acc1:{k:'runShoes',affixes:[{stat:'alchemy',value:10}]}},
    items:[{k:'ironArrow',n:6},{k:'ironArrow',n:2,coating:1}]};
  const inspect=(k,copy)=>WeaponDamage.describe(k,{profile:{bag:I.totals(pack)},pack,copy});
  assert.equal(WeaponDamage.poolDamage(pack),9);
  assert.match(inspect('poisonPotion').lines[0].value,/每秒 9 点/);
  const shot=inspect('fanbow');
  assert.match(shot.lines[0].label,/附毒 2 支/);
  assert.equal(shot.lines.at(-1).type,'alchemy');
  for(const quality of [0,4]){
    const stats=inspect('knife',{k:'knife',quality});
    assert(stats.conditions.join('').includes(Math.round(World.breakChance('knife',quality)*100)+'%'));
    assert(!stats.lines.some(line=>line.type==='alchemy'))
  }
});
