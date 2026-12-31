'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const warehouse=require('./warehouse-fixture.cjs');
global.addEventListener=()=>{};
global.Icons={url:k=>k};
for(const name of ['buildings','pack-ui','roster','ui'])require('../src/'+name+'.js');

function mount(g,k,slot){
  const {id}=g.pack().items.find(i=>i.k===k&&!i.mount);
  assert(g.bagOp({action:'mount',k,mount:slot,id}));
  return Inventory.mounted(g.pack(),slot)
}

function installSpell(g,{id,k:tool},k){
  assert(g.bagOp({action:'spell',tool,id,k}))
}

function spellRow(html){
  const parts={'.spell-current':{},'.spell-cost':{classList:{toggle(name,on){this[name]=on}}}};
  return {html,querySelector:key=>html.includes(key.slice(1))?parts[key]:null}
}

function screen(g){
  const panel={classList:{toggle(){},remove(){}},addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[]};
  const spells={
    hidden:true,
    set innerHTML(value){
      assert.doesNotMatch(value,/<button\b|data-go=|spell-list/);
      this.rows=value.split(/(?=<\w+\s[^>]*class="spell-row\b)/).filter(part=>part.includes('spell-row')).map(spellRow)
    },
    querySelectorAll:key=>key==='.spell-row'?spells.rows:[]
  };
  const parts={'.spell-bar':spells,'.build-bar':{},'.bar-bindings':{},'.display-actions':{}};
  const hotbar={querySelector:key=>parts[key]};
  const elements={hotbar,panel,veil:{},inSkin:{},inResident:{},inSave:{},toasts:{replaceChildren(){}}};
  global.document={getElementById:id=>elements[id],querySelectorAll:()=>[],addEventListener(){}};
  const ui=Interface(g);
  g.notice=()=>{};
  function check(main,off){
    ui.updateHotbar();
    assert.match(hotbar.innerHTML,/\bspell-bar\b/);
    assert.equal(spells.hidden,!main&&!off);
    if(spells.hidden)return;
    assert.equal(spells.rows.length,[main,off].filter(Boolean).length);
    for(const [label,selected,id] of [['主手',main,g.own.weaponId],['副手',off,g.own.offhandId]]){
      if(!selected)continue;
      const item=g.pack().items.find(i=>i.id===id);
      assert.equal(World.itemSpell(g.own,item),selected);
      const row=spells.rows.find(r=>r.html.includes('aria-label="'+label+'法术"'));
      assert(row,label);
      assert.equal(row.querySelector('.spell-current').textContent,label+' · '+World.db[selected]);
      const meter=row.querySelector('.spell-cost'),cost=Combat.spellCost(selected,g.pack());
      assert.equal(meter.textContent,cost+' 魔力');
      assert.equal(meter.classList.short,cost>g.p.mana);
      assert(row.html.includes(selected),'expected the icon for '+selected)
    }
  }
  return {ui,spells,check}
}

test('staff and book shortcuts display one spell each and follow changes made in the bag',()=>{
  const g=island(),s=g.own;
  assert(g.award({staff:1,magicBook:1}));
  s.learned.push('book','magicBook','castingUnit','staff','fireball','mend');
  s.raidBelt[2]='staff';s.raidBelt[3]='magicBook';
  const {ui,check}=screen(g);
  check();
  ui.slot(3);check('pulse');
  installSpell(g,Inventory.equipped(g.pack(),'staff'),'mend');
  check('mend');ui.slot(3);check('mend');
  ui.slot(4);check('pulse');
  installSpell(g,Inventory.equipped(g.pack(),'magicBook'),'fireball');
  g.p.mana=1;check('fireball');
  g.p.mana=100;ui.slot(4);check('fireball');
  ui.slot(3);check('mend');
  g.select('pick');check()
});

test('learning the staff replaces the study hint with only the installed spell',()=>{
  const g=island(),s=g.own;
  assert(g.award({staff:1}));
  s.learned.push('book','magicBook','fireball');
  s.raidBelt[2]='staff';
  const {ui,spells,check}=screen(g);
  ui.slot(3);ui.updateHotbar();
  assert(!spells.hidden);
  assert.match(spells.rows[0].querySelector('.spell-current').textContent,/尚未学习/);
  assert.equal(spells.rows[0].querySelector('.spell-cost').textContent,'无法施法');
  s.learned.push('castingUnit','staff');
  check('pulse');
  s.learned.push(...World.spells.filter(id=>id!=='pulse'&&!s.learned.includes(id)));
  check('pulse')
});

test('each staff keeps its spell across a hand swap, reload and offhand cast in a raid',()=>{
  const g=island(),s=g.own;
  assert(g.award({staff:2}));
  s.learned.push('book','magicBook','castingUnit','staff','fireball','mend');
  const {check}=screen(g);
  const main=mount(g,'staff','main'),off=mount(g,'staff','off');
  check('pulse','pulse');
  installSpell(g,main,'fireball');check('fireball','pulse');
  installSpell(g,off,'mend');check('fireball','mend');
  assert(g.bagOp({action:'mount',k:'staff',id:main.id,mount:'off'}));
  check('mend','fireball');
  const loaded=Game.create(),bar=screen(loaded);
  assert.equal(Inventory.mounted(loaded.pack(),'main').spell,'mend');
  assert.equal(Inventory.mounted(loaded.pack(),'off').spell,'fireball');
  bar.check('mend','fireball');
  mount(loaded,'sword','main');bar.check(null,'fireball');
  loaded.select('pick');bar.check();
  bar.ui.slot(1);bar.check(null,'fireball');
  loaded.start({...require('../maps/01-snowpost.json'),enemies:[]});
  bar.check(null,'fireball');
  loaded.tick(.01,{altTap:true});
  assert.equal(loaded.run.c.shots[0].kind,'fireball');
  bar.ui.slot(3);bar.check()
});

test('a stored staff retains its own spell when withdrawn, dropped and picked up after a reload',()=>{
  const g=island();
  assert(g.award({staff:2}));
  g.own.learned.push('book','magicBook','castingUnit','staff','fireball','mend');
  const [first,second]=g.pack().items.filter(i=>i.k==='staff');
  installSpell(g,first,'fireball');
  assert(warehouse.move(g,{id:first.id}));
  installSpell(g,second,'mend');
  assert.equal(warehouse.building(g.own).grid.items[0].spell,'fireball');
  assert(warehouse.move(g,{k:'staff'}));
  const withdrawn=g.pack().items.find(i=>i.k==='staff'&&i.id!==second.id);
  assert.equal(withdrawn.spell,'fireball');
  assert(g.bagOp({action:'leave',id:withdrawn.id,k:'staff',n:1}));
  const loaded=Game.create(),drop=loaded.groundDrops().find(d=>d.loot.staff);
  assert.equal(drop.spell,'fireball');
  Object.assign(loaded.p,{x:drop.x,y:drop.y,z:drop.z});
  assert(loaded.useNearby());
  assert.deepEqual(loaded.pack().items.filter(i=>i.k==='staff').map(i=>i.spell).sort(),['fireball','mend'])
});

test('legacy spell choices fill only missing bindings and invalid item spells fail to load',()=>{
  const g=island(),s=g.own;
  assert(g.award({staff:2,magicBook:1}));
  s.learned.push('book','magicBook','castingUnit','staff','fireball','mend');
  s.spell='mend';s.bookSpell='fireball';
  const item=(state,k)=>state.pack.items.find(i=>i.k===k);
  delete item(s,'staff').spell;
  delete item(s,'magicBook').spell;
  const restored=Game.decode(structuredClone(s));
  assert.equal(item(restored,'magicBook').spell,'fireball');
  assert.deepEqual(restored.pack.items.filter(i=>i.k==='staff').map(i=>i.spell),['mend','pulse']);
  for(const [k,spell] of [['staff','unknown'],['sword','fireball']]){
    const bad=structuredClone(s);
    item(bad,k).spell=spell;
    assert.throws(()=>Game.decode(bad))
  }
});
