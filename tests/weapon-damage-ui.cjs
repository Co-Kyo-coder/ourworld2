'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install();
const warehouse=require('./warehouse-fixture.cjs');
global.addEventListener=()=>{};
global.Icons={url:k=>k};
for(const name of ['buildings','pack-ui','roster','ui'])require('../src/'+name+'.js');

// Drive the delegated controls so the selected instance, not the equipped
// weapon or another copy with the same name, reaches the inspection panel.
function screen(g){
  let activate,select;
  const dialog={showModal(){this.open=true},querySelector:q=>q==='.spell-options'?{}:null};
  const panel={
    classList:{contains:()=>true,toggle(){},remove(){}},
    querySelector:q=>q==='.pack-grid'?{}:q==='.spell-dialog'?dialog:null,querySelectorAll:()=>[],
    addEventListener(type,fn){if(type==='click')select=fn}
  };
  const elements={panel,veil:{},inSkin:{},inResident:{},inSave:{},toasts:{replaceChildren(){}}};
  global.document={getElementById:id=>elements[id],querySelectorAll:()=>[],
    addEventListener(type,fn){if(type==='click')activate=fn}};
  const ui=Interface(g);
  g.notice=()=>{};
  function click(go){
    assert(panel.innerHTML.includes('data-go="'+go+'"'),go);
    activate({target:{closest:()=>({dataset:{go}})}})
  }
  function inspect(item,zone=item.pocket?'pocket':'main'){
    const dataset={object:String(item.id),source:zone,zone};
    select({preventDefault(){},stopPropagation(){},target:{closest:()=>({dataset,closest:()=>({dataset})})}})
  }
  function checkSpellDetails(spell){
    assert.equal(ui.page,'bag');
    assert.doesNotMatch(panel.innerHTML,/class="spell-dialog"|data-go="spell:/);
    assert.match(panel.innerHTML,/data-go="pack:spells"[^>]*>更换法术/);
    assert(panel.innerHTML.includes(World.db[spell]))
  }
  function openSpells(item){
    dialog.open=false;
    click('pack:spells');
    assert(dialog.open);
    assert.match(panel.innerHTML,/<dialog class="spell-dialog" role="dialog" aria-modal="true"/);
    assert.match(panel.innerHTML,/data-go="pack:cancelSpell"/);
    const options=[...panel.innerHTML.matchAll(/data-go="spell:([^"]+)" aria-pressed="(true|false)"/g)];
    const selected=World.itemSpell(g.own,item),known=World.spells.filter(id=>World.canCast(g.own,id));
    assert.deepEqual(options.map(m=>m.slice(1)),known.map(id=>[id+':'+item.k+':'+item.id,String(id===selected)]));
    return dialog
  }
  function check(k,copy){
    const html=panel.innerHTML.match(/<div class="weapon-damage"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    assert.ok(html,'missing damage panel for '+k);
    const text=html.replace(/<[^>]*>/g,'');
    const result=WeaponDamage.describe(k,{profile:g.own,pack:g.pack(),loot:g.run?.loot,copy});
    const rows=[...html.matchAll(/data-damage="(\w+)">([^<]+)/g)].map(([,type,value])=>[type,value]);
    assert.deepEqual(rows,result.lines.map(({type,label,value})=>[type,label+' '+value]));
    const applied=html.match(/class="damage-bonuses">([^<]+)/)?.[1]||'';
    for(const note of result.bonuses)assert(applied.includes(note),note);
    const conditions=[...html.matchAll(/class="damage-condition">([^<]+)/g)].map(m=>m[1]);
    assert.deepEqual(conditions,result.conditions);
    if(result.action)assert(text.includes(result.action));
    assert.doesNotMatch(html,/undefined|NaN/);
    return text
  }
  return {ui,click,inspect,check,openSpells,checkSpellDetails}
}

test('bag, loot and warehouse display each selected copy with current bonuses and conditions',()=>{
  const g=island(),s=g.own;
  assert(g.award({gun:1},{},false,4));
  const gun=g.pack().items.find(i=>i.k==='gun');
  const store=warehouse.seed(s,{gun:1});
  g.pack().accessories={acc1:{id:22,k:'sampleVial',quality:1,affixes:[{stat:'ranged',value:5}]}};
  const {ui,inspect,check}=screen(g);
  ui.open('bag');inspect(gun);
  assert.match(check('gun',gun),/远程伤害 \+5%/);
  ui.open('');warehouse.open(g);
  const stored=store.grid.items.find(i=>i.k==='gun');
  inspect(stored,'shelf-0');check('gun',stored);
  ui.open('');
  const grid=Inventory.insert(Inventory.empty('box'),{bow:1,poisonStoneArrow:1}).pack;
  g.run={pack:s.pack,loot:{poisonStoneArrow:1}};
  g.container={key:'chest',rev:0,manual:true,grid,goods:Inventory.totals(grid)};
  ui.open('search');
  for(const item of grid.items){
    inspect(item,'box');
    assert.match(check(item.k,item),/毒伤害（炼金）/)
  }
});

test('the spell dialog cancels by button or Escape without closing the bag or changing the staff',()=>{
  const g=island();
  assert(g.award({staff:1}));
  const staff=g.pack().items.find(i=>i.k==='staff');
  g.own.learned.push('book','magicBook','castingUnit','staff','fireball');
  const {ui,inspect,click,openSpells,checkSpellDetails}=screen(g);
  ui.open('bag');inspect(staff);
  checkSpellDetails('pulse');
  openSpells(staff);
  click('pack:cancelSpell');
  checkSpellDetails('pulse');
  openSpells(staff);
  assert(ui.cancelBatch());
  checkSpellDetails('pulse');
  const dialog=openSpells(staff);
  dialog.oncancel({preventDefault(){}});
  checkSpellDetails('pulse');
  assert.equal(World.itemSpell(g.own,g.pack().items.find(i=>i.id===staff.id)),'pulse')
});

test('switching to healing replaces damage and hides the weapon damage bonus',()=>{
  const g=island();
  assert(g.award({staff:1},{},false,4));
  const staff=g.pack().items.find(i=>i.k==='staff');
  g.own.learned.push('magicBook','staff','mend');
  const {ui,inspect,check,click,openSpells,checkSpellDetails}=screen(g);
  ui.open('bag');inspect(staff);
  assert.match(check('staff',staff),/法术伤害/);
  openSpells(staff);
  click('spell:mend:staff:'+staff.id);
  checkSpellDetails('mend');
  const updated=g.pack().items.find(i=>i.id===staff.id);
  assert.equal(World.itemSpell(g.own,updated),'mend');
  const text=check('staff',updated);
  assert.match(text,/恢复生命/);
  assert.doesNotMatch(text,/法术伤害|物理伤害|基础伤害/)
});

for(const k of ['staff','magicBook'])test(k+' copies keep their own single spell in the bag and after switching mounts',()=>{
  const g=island(),s=g.own;
  assert(g.award({[k]:2}));
  s.learned.push('book','magicBook','castingUnit','staff','fireball','mend');
  const {ui,inspect,check,click,openSpells,checkSpellDetails}=screen(g);
  const [a,b]=g.pack().items.filter(i=>i.k===k);
  function choose(item,spell){
    inspect(item);
    checkSpellDetails('pulse');
    openSpells(item);
    click('spell:'+spell+':'+k+':'+item.id);
    checkSpellDetails(spell)
  }
  ui.open('bag');
  choose(a,'fireball');choose(b,'mend');
  ui.open('');
  const other=k==='staff'?'off':'sling';
  for(const [id,mount] of [[a.id,'main'],[b.id,other],[b.id,'main']])
    assert(g.bagOp({action:'mount',k,id,mount}));
  ui.open('bag');
  for(const [slot,id,spell] of [['main',b.id,'mend'],[other,a.id,'fireball']]){
    const item=Inventory.mounted(g.pack(),slot);
    assert.equal(item.id,id);
    assert.equal(World.itemSpell(s,item),spell);
    inspect(item,'mount');
    assert(check(k,item).includes(World.db[spell]))
  }
});

test('the recipe and research panes preview ordinary quality even with a legendary sword in hand',()=>{
  const g=island(),forge={kind:'smithy',x:-2,z:1,y:0,built:true};
  g.own.objects.push(forge);
  g.own.learned.push('smithy','furnace','sword');
  const sword=g.pack().items.find(i=>i.k==='sword');
  sword.quality=4;
  assert(g.bagOp({action:'equip',k:'sword',id:sword.id}));
  const {ui,click,check}=screen(g);
  ui.open('craft',forge);click('craft:sword');
  assert.match(check('sword'),/普通品质/);
  click('research:smithy');click('pattern:sword');
  assert.match(check('sword'),/普通品质/)
});

test('the armoury shows the purchase quality and the general market shows the selected resale grade',()=>{
  const g=island(),s=g.own,shop={kind:'armsMarket',x:-2,z:1,y:0,built:true};
  s.marketSeed=532;s.coins=1000;
  s.objects.push(shop);s.friends.push({id:World.herbalist,job:'idle'});
  World.markets(s);g.action('worker',0,'trade',shop.stall);
  const lot=World.armsShelf(s,shop).find(i=>World.weapons.includes(i.k)&&i.quality>0);
  const {ui,click,check}=screen(g);
  ui.open('market',shop);click('offer:'+lot.k);check(lot.k,lot);
  click('buy:'+lot.k);
  assert(g.award({[lot.k]:1},{},false,0));
  ui.open('');
  const general={kind:'market',x:2,z:1,y:0,built:true};
  s.objects.push(general);World.markets(s);
  g.action('worker',0,'idle');g.action('worker',0,'trade',general.stall);
  ui.open('market',general);
  click('trade:sell');click('offer:'+lot.k);
  for(const quality of [lot.quality,0]){
    click('saleRank:'+lot.k+':'+quality);
    check(lot.k,g.saleItems(lot.k,quality)[0])
  }
});
