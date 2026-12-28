'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const {Script}=require('node:vm');
const {tab}=require('./coop-fixture.cjs');
const main=new Script(readFileSync(require.resolve('../src/main.js'),'utf8'),{filename:'src/main.js'});

// Drive the real game and main.js event handlers on a deterministic frame clock.
async function start(resource=false,panels=false){
  const {ctx,g,net}=tab();
  const tile={x:1,z:1,y:resource?0:1};
  if(resource)tile.o={...tile,kind:'rock',resource:true};
  Object.assign(g.s,{objects:resource?[tile.o]:[],plots:{},edits:resource?{}:{'1,1':[0,1]}});
  g.changed(true);g.select('pick');
  Object.assign(g.view,{movement:()=>[0,0],look(){},draw(){},pointer:()=>tile});
  let now=0,frame,updates=0;
  const elements={};
  function element(id){
    const listeners={};
    return elements[id]??={
      id,hidden:true,firstChild:{style:{}},classList:{contains:k=>k==='guided'},
      closest:()=>null,querySelector:()=>({}),replaceChildren(){},setPointerCapture(){},
      getBoundingClientRect:()=>({left:0,top:0,right:640,bottom:480,width:640,height:480}),
      addEventListener(type,fn){(listeners[type]??=[]).push(fn)},
      dispatch(e){
        e.currentTarget=this;
        this['on'+e.type]?.(e);
        for(const fn of listeners[e.type]||[])fn(e)
      }
    }
  }
  function send(id,type,fields={}){
    const target=element(id);
    const e={type,target,pointerId:1,pointerType:'mouse',clientX:50,clientY:50,
      button:0,buttons:type==='pointerup'?0:1,detail:1,preventDefault(){},...fields};
    target.dispatch(e);
    if(id!=='window'&&id!=='document')element('document').dispatch(e);
    if(id!=='window')element('window').dispatch(e)
  }
  ctx.Game.create=()=>g;net.prepare=()=>null;
  Object.assign(ctx.Sound,{unlock(){},set(){}});
  Object.assign(ctx,{
    document:Object.assign(element('document'),{getElementById:element}),
    addEventListener:element('window').addEventListener,
    performance:{now:()=>now},requestAnimationFrame:fn=>frame=fn,
    Interface:()=>({open(){},update(){updates++},closeGestures(){}})
  });
  let ui;
  if(panels){
    // Run actual panel transitions and inventory commands, skipping only HUD painting.
    const empty=()=>[],panel=element('panel');
    Object.assign(panel,{querySelector:q=>q==='h2'||q==='p'?{}:null,querySelectorAll:empty,setAttribute(){},removeAttribute(){},
      classList:{toggle(){},remove(){},contains:()=>false},style:{setProperty(){}}});
    Object.assign(ctx.document,{querySelectorAll:empty,getElementById:id=>id==='atlas'?null:element(id)});
    element('hud').append=element('veil').append=()=>{};
    Object.assign(ctx,{Icons:{url:k=>k},clearTimeout,setTimeout});
    for(const name of ['chat-ui','pack-ui','roster','ui'])
      new Script(readFileSync(require.resolve('../src/'+name+'.js'),'utf8'),{filename:name}).runInContext(ctx);
    ctx.Characters.start(g,0,4,'海生','小满');ctx.Phone.give(g.own);
    const create=ctx.Interface;
    ctx.Interface=(game,clear)=>{ui=create(game,clear);ui.update=()=>updates++;g.notice=()=>{};return ui}
  }
  await main.runInContext(ctx);
  return {g,send,ui,net,element,document:ctx.document,panel:element('panel'),get updates(){return updates},advance(n){for(let i=0;i<n;i++)frame(now+=20)}}
}

test('team chat releases controls, respects IME selection and closes without opening another panel',async()=>{
  const {g,ui,send,element,document,net,advance}=await start(false,true);
  const input=element('chatText'),history=[],key=(code,fields)=>send('document','keydown',{code,...fields});
  Object.assign(input,{tagName:'INPUT',focus(){document.activeElement=this},blur(){document.activeElement=null}});
  element('chatPanel').contains=target=>target===input;
  element('chatToggle').setAttribute=()=>{};
  document.createElement=()=>({append(...nodes){this.children=nodes}});
  element('chatHistory').append=p=>history.push(p);
  element('chatPreview').append=()=>{};
  advance(1);key('Enter');
  assert(!ui.chat.writing&&element('teamChat').hidden);
  net.state({room:{role:'host',peer:{name:'阿鱼'}},requests:[],visits:[]});
  advance(1);
  assert(!element('teamChat').hidden);
  send('scene','pointerdown');assert(g.task?.hold);
  key('Enter');assert(ui.chat.writing);
  assert.equal(document.activeElement,input);
  assert(!g.task);
  const before=g.s.minute;
  input.value='  去码头等我！  ';
  for(const code of ['KeyB','KeyR','KeyJ','KeyF','Space'])key(code,{target:input});
  key('Enter',{target:input,isComposing:true});
  key('Enter',{target:input,keyCode:229});
  advance(3);
  assert(!g.task&&!ui.page&&ui.chat.writing);
  assert(g.s.minute>before);
  assert.equal(g.chat.messages.length,0);
  key('Enter',{target:input});
  assert(!ui.chat.writing&&!document.activeElement);
  assert.equal(g.chat.messages[0].text,'去码头等我！');
  net.receive({type:'chat',name:'假名',text:'<b>到了</b>'});advance(1);
  assert.equal(history[1].children[0].textContent,'阿鱼');
  assert.equal(history[1].children[1],'<b>到了</b>');
  element('chatToggle').onclick();
  input.value='取消发送';
  key('Escape',{target:input});
  assert(!ui.chat.writing&&!ui.page);
  assert.equal(input.value,'');
  assert.equal(g.chat.messages.length,2);
  key('Enter');g.interruptMenu();
  assert(!ui.chat.writing);
  key('KeyB');assert.equal(ui.page,'bag');
  key('Enter');assert(!ui.chat.writing)
});

test('R rotates a selected building once per press and still recalls after leaving the tool',async()=>{
  const {g,send}=await start();
  const key=(code,repeat=false)=>send('document','keydown',{code,repeat});
  g.p.x=-2;
  g.s.learned.push('bench');g.select('hammer');g.chooseBuild('家具','bench');
  key('KeyR');key('KeyR',true);
  assert.equal(g.buildTurn,1);assert.equal(g.p.x,-2);
  key('Escape');key('KeyR');
  assert.equal(g.p.x,0);assert.equal(g.p.z,1)
});

test('system pauses reuse the background without slowing UI, resize or resume',async()=>{
  const app=await start(),{g,advance,send}=app;
  let draws=0;
  g.view.draw=()=>draws++;
  g.paused=true;
  advance(10);
  assert.equal(draws,2);
  assert.equal(app.updates,10);
  send('window','resize');advance(1);
  assert.equal(draws,3);
  g.changed(true);advance(1);
  assert.equal(draws,4);
  g.paused=false;advance(3);
  assert.equal(draws,7);
  assert.equal(app.updates,15)
});

test('the memoir opens from Esc, keeps old letters, and reveals only the pages read',async()=>{
  const {g,send,ui,panel}=await start(false,true);
  const key=code=>send('document','keydown',{code});
  const click=go=>send('document','click',{target:{closest:()=>({dataset:{go}})}});
  const letter=g.w.papers[0];
  key('Escape');assert.match(panel.innerHTML,/data-go="folio"[^>]*>.*回忆录/);
  click('folio');assert.equal(ui.page,'folio');
  assert.match(panel.innerHTML,/还没有收录/);
  assert(!panel.innerHTML.includes(letter.name));
  key('Escape');
  Object.assign(g.p,{x:letter.x,y:letter.y,z:letter.z-1});
  key('KeyF');assert.equal(ui.page,'paper');assert.match(panel.innerHTML,/收好/);
  key('KeyF');assert(!ui.page);assert(!g.nearbyTargets().includes(letter));
  const [a,b]=require('../maps/01-snowpost.json').papers;
  g.own.readPapers.push(a.id);
  key('Escape');click('folio');
  assert(panel.innerHTML.includes(letter.note));assert(panel.innerHTML.includes(a.name));
  click('reread:'+a.id);assert.equal(ui.page,'folio');
  assert.match(panel.innerHTML,/<th scope="col">白帆湾开<\/th>.*<th scope="col">曙光港开<\/th>/);
  for(const line of a.text.split('\n').slice(1)){
    const cells=line.split('\t').map(value=>'<td>'+value+'</td>').join('');
    assert(panel.innerHTML.includes('<tr>'+cells+'</tr>'))
  }
  assert(panel.innerHTML.includes(a.note));
  click('reread:'+b.id);
  assert(!panel.innerHTML.includes(b.name)&&!panel.innerHTML.includes(b.text));
  assert.deepEqual([...g.own.readPapers],[letter.id,a.id])
});

test('gameplay panels advance the world without leaking input and close on the first hostile hit',async()=>{
  const {g,send,advance,ui}=await start(false,true);
  const key=code=>send('document','keydown',{code});
  const before=g.s.minute;
  key('KeyB');advance(20);
  assert.equal(ui.page,'bag');assert(!g.paused&&g.inputLocked&&g.s.minute>before);
  key('KeyB');assert.equal(ui.page,'');
  g.start({...require('../maps/01-snowpost.json'),enemies:[]});
  const {run:r,p}=g;
  function hit(){
    r.c.fx.push({type:'hazard',x:p.x,z:p.z,radius:.3,age:0,life:.03,damage:5});
    advance(1)
  }
  for(const page of ['bag','map','help','settings','paper','folio']){
    if(page==='paper'){
      const doc=g.w.papers[0];
      Object.assign(p,{x:doc.x,z:doc.z,y:doc.y});key('KeyF')
    }else if(page==='map'){
      ui.open('bag');ui.open('skins') // No appearance subpage or return to the bag in a raid.
    }else ui.open(page);
    assert.equal(ui.page,page);assert(g.inputLocked&&!g.paused);
    const seconds=r.seconds,clock=r.c.clock,x=p.x,z=p.z;
    key('KeyJ');key('ShiftLeft');key('Space');send('scene','pointerdown');
    advance(40);
    assert(r.seconds>seconds&&r.c.clock>clock);
    assert.deepEqual([p.x,p.z,p.lift,p.attack],[x,z,0,0]);
    p.inv=.05;hit();assert.equal(ui.page,page);
    p.inv=0;p.shield=page==='map'?7:0;
    const hp=p.hp;
    hit();
    assert.equal(ui.page,'');assert(!g.inputLocked);
    assert.equal(p.hp,page==='map'?hp:hp-5);
    if(page==='paper')assert(g.own.readPapers.includes(g.w.papers[0].id));
    advance(1);assert(!p.attack)
  }
  const npc=g.w.objects.find(o=>o.kind==='npc'&&o.giftText);
  Object.assign(p,{x:npc.x,z:npc.z+1,y:npc.y,inv:0});
  key('KeyF');assert.equal(ui.page,'talk');
  let reset=false;g.view.cancelConversation=()=>reset=true;
  hit();
  assert(reset&&!g.counter&&!g.talk&&!ui.page&&!npc.used&&!r.drops.length);
  const box=g.w.objects.find(o=>o.kind==='container'&&!o.needs&&!o.alarm&&o.y===0);
  Object.assign(p,{x:box.x,z:box.z+1,y:0,inv:0});
  key('KeyF');assert.equal(ui.page,'search');
  const pack=JSON.stringify(r.pack),grid=JSON.stringify(g.container.grid);
  hit();assert(!ui.page&&!g.container);assert.equal(JSON.stringify(r.pack),pack);
  key('KeyF');assert.equal(ui.page,'search');assert.equal(JSON.stringify(g.container.grid),grid);
  p.inv=0;p.hp=1;hit();
  assert.equal(ui.page,'result');assert(!g.run&&g.paused)
});

test('holding F through expedition gathering leaves the materials for a separate pickup',async()=>{
  const {g,send,advance}=await start();
  assert(g.award({collector:1}));
  g.start({...require('../maps/01-snowpost.json'),enemies:[]});
  const rock=g.w.objects.find(o=>{
    if(o.kind!=='rock'||g.w.floor(o.x,o.z+1)!==o.y)return false;
    Object.assign(g.p,{x:o.x,z:o.z+1,y:o.y});
    return g.find()===o
  });
  assert(rock);
  send('document','keydown',{code:'KeyF'});
  assert(g.p.gather);
  advance(110);
  assert(rock.gone&&g.run.drops.length===1);
  send('document','keydown',{code:'KeyF',repeat:true});
  advance(15);
  send('window','keyup',{code:'KeyF'});
  assert(!g.container&&!g.run.loot.stone);
  send('document','keydown',{code:'KeyF'});
  assert(g.container.nearby&&g.container.goods.stone===4)
});

async function brush(){
  const input=await start(),{g}=input;
  g.s.learned.push('terraform','surfaceSand','surfaceStone');
  g.select('terraform');g.chooseFinish('sand');
  g.view.pointer=e=>({x:Math.floor(e.clientX/40),z:2,y:0});
  return input
}

test('a paint stroke samples crossed tiles, stays quiet at rest and leaves no queued shots',async()=>{
  const {g,send,advance}=await brush(),s=g.s;
  const before=JSON.stringify(s.bag),world=g.w,rev=g.rev;
  send('scene','pointerdown');advance(2);
  assert.equal(g.task.mode,'terraform');assert(!g.task.hold);
  send('scene','pointermove',{clientX:175});advance(7);
  for(const x of [1,2,3,4])assert.equal(g.w.finish(x,2,0),'sand');
  assert.equal(g.rev,rev+1,'save the sweep once per pulse');
  assert.equal(g.w,world,'paint keeps the terrain and collision data');
  advance(60);assert.equal(g.task,null);assert.equal(g.rev,rev+1);
  send('scene','pointermove',{clientX:205});advance(10);
  assert.equal(g.w.finish(5,2,0),'sand');
  send('window','pointerup');send('scene','pointermove',{clientX:50,buttons:0});
  g.view.pointer=()=>({x:0,z:2,y:0});advance(30);
  assert.equal(g.w.finish(0,2,0),undefined);
  assert.equal(JSON.stringify(s.bag),before);
  assert.equal(g.rev,rev+2)
});

test('a click still finishes on release, and a held reset skips protected or unchanged cells',async()=>{
  const {g,send,advance}=await brush();
  send('scene','pointerdown');send('window','pointerup');advance(22);
  assert.equal(g.w.finish(1,2,0),'sand');
  g.s.plots['2,2']={x:2,z:2,y:0,plant:null,water:false,age:0};
  send('scene','pointerdown');send('scene','pointermove',{clientX:135});
  advance(22);send('window','pointerup');
  assert.equal(g.w.finish(2,2,0),undefined);
  assert.equal(g.w.finish(3,2,0),'sand');
  g.chooseFinish('reset');send('scene','pointerdown');advance(12);
  send('scene','pointermove',{clientX:135});advance(22);
  send('window','pointerup');assert.equal(Object.keys(g.s.finishes).length,0)
});

test('a held gun follows the visible layer while moving and respects pointer ownership',async()=>{
  const {g,send,advance}=await brush();
  let level=1;
  g.view.pointer=()=>({x:1,z:1,y:1,face:{dx:1,dz:0,y:level}});
  send('scene','pointerdown',{pointerType:'touch',pointerId:7});
  send('joystick','pointerup',{pointerId:8});advance(19);
  assert.equal(g.w.finish(1,1,1),'sand');
  level=0;advance(19);
  assert.equal(g.w.finish(1,1,0),'sand');
  send('scene','pointerup',{pointerId:7});
  g.view.pointer=()=>({x:1,z:2,y:0});advance(20);
  assert.equal(g.w.finish(1,2,0),undefined)
});

test('paint cannot restart after an interruption or a tool or material switch',async()=>{
  for(const stop of [
    ({send})=>send('scene','pointerleave'),({send})=>send('scene','lostpointercapture'),
    ({send})=>send('scene','pointercancel'),({send})=>send('scene','pointermove',{buttons:0}),
    ({send})=>send('window','blur'),({send})=>send('document','visibilitychange'),
    ({g})=>{g.select('pick');g.select('terraform')},
    ({g})=>{g.chooseFinish('rock');g.chooseFinish('sand')},
    ({g,advance})=>{g.paused=true;advance(2);g.paused=false}
  ]){
    const input=await brush(),{g,send,advance}=input;
    send('scene','pointerdown');advance(22);stop(input);
    send('scene','pointermove',{clientX:130});advance(30);
    assert.equal(Object.keys(g.s.finishes).length,1,stop.toString())
  }
});

test('either mouse button must stay down to break a block',async()=>{
  for(const button of [0,2]){
    const {g,send,advance}=await start();
    const press=()=>send('scene','pointerdown',{button,buttons:button===2?2:1});
    press();advance(5);assert(g.task?.hold&&g.task.progress>0);
    send('window','pointerup',{button});
    assert.equal(g.task,null);
    advance(100);assert.equal(g.w.get(1,1).at(-1),1);
    // Switching buttons without releasing the mouse reports a pointermove.
    press();send('scene','pointermove',{buttons:button===2?1:2});
    assert.equal(g.task,null);
    press();advance(53);assert.equal(g.w.get(1,1).at(-1),1);
    advance(1);assert.equal(g.w.get(1,1).at(-1),0)
  }
});

test('releasing after a click still lets ordinary tool jobs finish',async()=>{
  const {g,send,advance}=await start();
  g.select('hoe');
  send('scene','pointerdown');send('window','pointerup');
  advance(30);
  assert(g.s.plots['1,1'])
});

test('touch ownership, leaving the scene and interrupted holds',async()=>{
  const {g,send,advance}=await start();
  const touch={pointerType:'touch',pointerId:7};
  for(const [id,type,extra] of [
    ['scene','pointerleave'],['scene','pointercancel'],['scene','pointermove',{clientX:-1}],
    ['scene','lostpointercapture'],['window','blur'],['document','visibilitychange']
  ]){
    send('scene','pointerdown',touch);
    send('joystick','pointerup',{...touch,pointerId:8});
    advance(3);assert(g.task?.hold&&g.task.progress>0);
    send(id,type,{...touch,...extra});
    assert.equal(g.task,null,type)
  }
  advance(100);assert.equal(g.w.get(1,1).at(-1),1)
});

test('nearby gathering ends on F release or lifting the interaction finger',async()=>{
  const {g,send,advance}=await start(true);
  const before=g.s.bag.stone;
  for(const id of ['use','prompt']){
    send(id,'pointerdown',{pointerType:'touch'});
    advance(5);assert(g.task?.hold&&g.task.progress>0);
    send(id,'pointerup',{pointerType:'touch'});
    send(id,'click',{pointerType:'touch'});
    assert.equal(g.task,null,'the follow-up click must not restart gathering');
    send(id,'click',{detail:0});advance(1);
    assert.equal(g.task,null,'a keyboard click without a held key must not keep gathering')
  }
  send('document','keydown',{code:'KeyF'});advance(5);assert(g.task?.hold);
  send('window','keyup',{code:'KeyF'});assert.equal(g.task,null);
  advance(100);assert.equal(g.s.bag.stone,before);
  send('document','keydown',{code:'KeyF'});advance(71);
  assert.equal(g.s.bag.stone,before);
  advance(1);assert.equal(g.s.bag.stone,before);
  assert.equal(g.homeLoot[0].items.stone,4);
  send('window','keyup',{code:'KeyF'});
  advance(56);assert.equal(g.s.bag.stone,before+4)
});
