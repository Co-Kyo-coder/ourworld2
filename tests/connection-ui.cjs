'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./game-fixture.cjs').install();
global.Icons={url:k=>k};
global.addEventListener=()=>{};
require('../src/buildings.js');
require('../src/pack-ui.js');
require('../src/roster.js');
require('../src/ui.js');

function screen(){
  const peer={name:'小满',id:'1234567',online:true};
  const state={online:true,id:'7654321',name:'岛主',requests:[],visits:[],friends:[peer],room:null};
  const actions=[];
  global.Net={state,auth:{},act(...args){actions.push(args)}};
  const panel={addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[],classList:{toggle(){},remove(){}}};
  const els={panel,veil:{},inSkin:{},inResident:{},inSave:{},toasts:{replaceChildren(){}}};
  let dispatch;
  global.document={getElementById:id=>els[id],querySelectorAll:()=>[],
    addEventListener(type,fn){if(type==='click')dispatch=fn}};
  const g=Game.create(),ui=Interface(g);
  ui.open('net');
  const button=key=>panel.innerHTML.match(new RegExp('<button [^>]*data-go="'+key+'"[^>]*>'))?.[0];
  const fire=go=>dispatch({target:{closest:()=>({dataset:{go}})}});
  function click(key){
    assert(button(key),'missing '+key);
    assert.doesNotMatch(button(key),/disabled/);
    fire(key)
  }
  return {g,ui,panel,peer,state,actions,click,fire,button}
}

test('visitors see the privacy hint before applying and the host alone selects the mode',()=>{
  const {g,ui,state,panel,peer,click,button,actions}=screen();
  assert.match(panel.innerHTML,/公网 IP/);
  assert(!button('visitMode:p2p'));
  click('net-visit:'+peer.id);
  assert.deepEqual(actions.pop(),['visit',peer.id]);
  state.visits.push(peer);g.dirty(true);
  assert.match(button('visitMode:p2p'),/aria-pressed="true"/);
  assert.match(button('visitMode:relay'),/aria-pressed="false"/);
  click('net-allow:'+peer.id);
  assert.deepEqual(actions.pop(),['allow',peer.id,'p2p']);
  click('visitMode:relay');g.dirty(true);
  assert.match(button('visitMode:relay'),/aria-pressed="true"/);
  assert.equal(actions.length,0);
  click('net-allow:'+peer.id);
  assert.deepEqual(actions.pop(),['allow',peer.id,'relay']);
  ui.open('');ui.open('net');
  assert.match(button('visitMode:p2p'),/aria-pressed="true"/)
});

test('a pending direct room blocks departure and a failed attempt can only retry or leave',()=>{
  const {g,ui,state,panel,peer,click,fire,button,actions}=screen();
  state.room={role:'host',mode:'p2p',link:'connecting',peer};
  g.dirty(true);
  assert.match(panel.innerHTML,/正在建立直连/);
  assert(!button('sail')&&!button('net-retry'));
  ui.open('');ui.open('sail');
  assert.equal(ui.page,'net');
  fire('go:0');assert(!g.run);
  state.room.link='failed';state.room.reason='网络受限 <x>';g.dirty(true);
  assert.match(panel.innerHTML,/网络受限 &lt;x&gt;/);
  assert.doesNotMatch(panel.innerHTML,/服务器中转|双人出航/);
  click('net-retry');assert.deepEqual(actions.pop(),['retry']);
  state.room.away=true;g.dirty(true);
  assert.match(panel.innerHTML,/等待好友重新上线/);
  assert(!button('net-retry'));
  fire('net-retry');assert.equal(actions.length,0);
  click('net-leave');assert.equal(actions.pop()[0],'leave')
});

test('the active room shows its selected route and only a ready host can sail',()=>{
  const {g,state,panel,peer,button}=screen();
  g.peer=g.visitor();
  state.room={role:'host',mode:'relay',link:'open',peer};
  g.dirty(true);
  assert.match(panel.innerHTML,/服务器中转/);
  assert.match(button('sail'),/disabled/);
  g.coop={pack:g.pack()};g.dirty(true);
  assert.doesNotMatch(button('sail'),/disabled/);
  state.room.mode='p2p';state.room.role='guest';g.guest=true;g.dirty(true);
  assert.match(panel.innerHTML,/P2P 直连/);
  assert(!button('sail')&&!button('visitMode:relay')&&!button('net-retry'));
  assert(button('net-leave'))
});
