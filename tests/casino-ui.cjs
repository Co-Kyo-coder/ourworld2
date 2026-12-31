'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
require('../src/casino-ui.js');

// Exercise the same command / render / bind cycle as ui.js. Only the DOM,
// renderer and sound are stand-ins. Rolls, save checks and inventory are real.
function setup(t,kind='roulette'){
  const g=island(),s=g.own,o={kind,x:-2,z:1,y:0,built:true};
  Object.assign(s,{level:6,learned:['market','slotMachine','roulette'],objects:[o],plots:{},coins:100.13,shake:100,reduceFlash:false});
  Object.assign(g.p,{x:-2,z:2.5});
  g.changed(true);
  assert(g.nearCasino(o));
  const canvas={clientWidth:900,clientHeight:700,style:{}},scroll={scrollTop:0};
  const sounds=[],draws=[];
  global.CasinoView={draw(c,k,f){assert.equal(c,canvas);assert.equal(k,kind);draws.push(f)}};
  t.mock.method(Sound,'play',name=>sounds.push(name));
  const controls=['pick','target'].map(casino=>({dataset:{casino},focus(){}}));
  const ui={querySelector:q=>q==='.casino-view'?canvas:q==='.casino-scroll'?scroll:null,
    querySelectorAll:()=>controls.filter(c=>html.includes('data-casino="'+c.dataset.casino+'"'))};
  let page,html;
  function render(){
    html=page.view();
    assert.doesNotMatch(html,/casino-(?:name|message|win)/);
    assert.match(html,/data-go="close"/);
    page.bind()
  }
  function open(){
    page=CasinoUI(g,o,{ico:k=>'<img alt="'+k+'">',esc:n=>String(n).replaceAll('<','&lt;'),ui,render});
    render()
  }
  function click(cmd,arg){page.command(cmd,arg);render()}
  function choose(name,value){
    const el=ui.querySelectorAll().find(c=>c.dataset.casino===name);
    assert(el);
    el.value=value;el.onchange()
  }
  open();
  return {g,s,o,canvas,sounds,draws,open,render,click,choose,frame:dt=>page.frame(dt),html:()=>html,expired:()=>page.expired}
}

test('a machine double click commits one wager, reveals one jackpot and never replays it on reopen',t=>{
  const {s,canvas,draws,sounds,click,html,frame,open}=setup(t);
  const random=t.mock.method(Math,'random',()=>.01);
  assert.match(html(),/12\.43%/);
  click('amount','50');click('chip','zero');
  assert.equal(html().match(/data-go="casino:play"/g).length,2);
  click('play');click('play');
  assert.equal(random.mock.callCount(),1);
  assert.equal(s.coins,1670.13);
  assert.match(html(),/钢珠滚动中/);
  assert.doesNotMatch(html(),/到账|净赚/);
  frame(3);
  assert.match(html(),/净赚 1,570 金币<small>绿 0\s+到账 1,620 金币/);
  assert.equal(draws.at(-1).elapsedWin,0);
  assert(draws.at(-1).big);
  frame(.08);
  assert.match(canvas.style.transform,/translate/);
  frame(4);
  assert.equal(canvas.style.transform,'');
  assert.equal(draws.at(-1).elapsedWin,undefined);
  open();frame(4);
  assert.match(html(),/上局 · 绿 0/);
  assert.equal(draws.at(-1).result.number,0);
  assert.equal(sounds.filter(k=>k==='casinoJackpot').length,1);
  assert.equal(random.mock.callCount(),1)
});

test('a weapon requires a separate confirmation, an exact pair returns it without a win effect',t=>{
  const {s,draws,sounds,click,html,frame}=setup(t,'slotMachine');
  const random=t.mock.method(Math,'random',()=>.5);
  const sword=s.pack.items.find(i=>i.k==='sword'),before=structuredClone(s.pack);
  click('type','weapon');click('item',String(sword.id));click('play');click('play');
  assert.match(html(),/确认押入/);
  click('cancel');
  assert.equal(random.mock.callCount(),0);
  click('play');click('confirm');click('confirm');
  assert.match(html(),/滚筒转动中/);
  frame(2);
  assert.match(html(),/原样退回<small>(贝壳|船锚|灯塔) · (贝壳|船锚|灯塔) · (贝壳|船锚|灯塔)/);
  assert.deepEqual(s.pack,before);
  assert.equal(draws.at(-1).elapsedWin,undefined);
  assert(!sounds.some(k=>k.startsWith('casino')));
  click('done');assert.match(html(),/请选择一件/);
  click('play');assert.deepEqual(s.pack,before)
});

test('a stale quote forces a fresh confirmation and reduced effects suppress screen shake on a win',t=>{
  const {g,s,draws,canvas,sounds,click,choose,expired,html,render,frame}=setup(t);
  assert(g.award({whale:1}));
  s.reduceFlash=true;
  const random=t.mock.method(Math,'random',()=>13.5/37);
  click('type','art');click('item',String(g.casinoItems('art')[0].id));
  choose('pick','dozen:1');click('play');
  assert.doesNotMatch(html(),/确认押入/);
  choose('target','runShoes');click('play');
  assert.match(html(),/确认押入/);
  s.day++;assert(expired());render();
  assert.match(html(),/重新核对/);
  click('confirm');assert.equal(random.mock.callCount(),0);
  click('play');click('confirm');frame(3);frame(.08);
  assert.equal(s.bag.runShoes,1);
  assert(draws.at(-1).reduced);
  assert(!draws.at(-1).big);
  assert(!canvas.style.transform);
  assert.equal(sounds.filter(k=>k==='casinoWin').length,1);
  click('done');assert.equal(draws.at(-1).elapsedWin,undefined)
});

test('a full pack allows a single deferred collection after reopening the station',t=>{
  const {g,s,o,click,choose,html,open,frame}=setup(t),I=Inventory;
  assert(g.award({watch:1}));
  const capacity=[I.area(s.pack),I.pocket].reduce((sum,{w,h})=>sum+w*h,0);
  assert(g.award({med:capacity-I.cells(s.pack)}));
  t.mock.method(Math,'random',()=>.01);
  click('type','art');click('item',String(g.casinoItems('art')[0].id));
  click('chip','zero');choose('target','runShoes');click('play');click('confirm');frame(3);
  assert.match(html(),/绿 0<\/small>/);
  assert.match(html(),/奖励待领取/);
  open();click('play');click('collect');
  assert.match(html(),/role="alert"/);
  assert.equal(o.casinoPending.length,2);
  assert(g.award({},{med:1}));
  click('collect');click('collect');
  assert(!o.casinoPending);
  assert.equal(s.bag.runShoes,1);assert.equal(s.bag.runShoesPlan,1);
  assert.equal(s.coins,100.13);
  o.casinoLast.label='<test>';open();
  assert.match(html(),/&lt;test>/)
});
