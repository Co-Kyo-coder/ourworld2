'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install();
require('../src/phone-ui.js');

function resident(){
  const g=island();
  Characters.start(g,0,3,'阿海','海铃');
  return g
}

test('warnings wait for an enabled phone, bypass an ordinary call and keep its callback',()=>{
  const g=resident(),s=g.own,id='snowpost:42';
  assert(!Phone.warnTide(s,id));assert(!Phone.ready(s));
  Phone.give(s);
  assert(!Phone.warnTide({...s,friends:[]},id));
  Phone.returned(s,true,[]);
  const home=Phone.ringing(s);
  assert(!Phone.warnTide(s,null));assert.equal(Phone.ringing(s),home);
  assert(Phone.warnTide(s,id));
  const warning=Phone.ringing(s);
  assert.equal(home.status,'missed');assert.equal(Phone.unread(s),1);
  assert.equal(warning.topic,'tide');assert.equal(warning.who,3);
  assert.match(Phone.message(g,Phone.connect(s,3,true)),/大涨潮.*蓝雨.*四面八方/);
  assert.equal(Phone.connect(s,3).topic,'home');
  assert(!Phone.warnTide(s,id));
  const restored=Game.decode(structuredClone(s));
  assert(!Phone.warnTide(restored,id));
  assert(!Phone.warnTide(restored,'home:42'));
  assert(!Phone.ringing(restored));
  assert(Phone.valid(restored))
});

test('a legacy home warning stays in the history without ringing after reload',()=>{
  const {own:s}=resident();
  Phone.give(s);
  s.phone.calls=[{topic:'tide',who:3,eventId:'home:3@88',status:'ring',day:1,left:7}];
  s.phone.tideAlerts=['home:3@88'];
  const restored=Game.decode(structuredClone(s));
  assert(!Phone.ringing(restored));
  assert.equal(restored.phone.calls[0].status,'missed');
  assert(!Phone.unread(restored));
  assert(Phone.warnTide(restored,'snowpost:3@88'));
  assert(Phone.valid(restored))
});

test('alerts expire on departure, respect quiet mode, and never replay after redial or history rollover',()=>{
  const g=resident(),s=g.own;
  Phone.give(s);
  assert(Phone.warnTide(s,'snowpost:23'));
  assert(Phone.warnTide(s,null));assert(!Phone.ringing(s));
  assert(!Phone.warnTide(s,null));assert(!Phone.warnTide(s,'snowpost:23'));
  assert.equal(Phone.unread(s),1);
  Phone.silence(s);
  assert(Phone.warnTide(s,'tideport:33'));assert(!Phone.ringing(s));
  assert.equal(Phone.unread(s),2);assert.equal(s.phone.queue.length,0);
  assert.match(Phone.message(g,Phone.connect(s,3)),/四面八方/);
  Phone.silence(s);
  for(let i=0;i<25;++i)Phone.connect(s,3);
  assert(!Phone.warnTide(s,'tideport:33'));
  assert(Phone.warnTide(s,'tideport:48'));assert(Phone.tick(s,15,null));
  assert(!Phone.ringing(s));assert(!Phone.warnTide(s,'tideport:48'));
  assert.equal(s.phone.calls.length,24);assert(Phone.valid(s));
  s.phone.calls[0].eventId='???';
  assert.throws(()=>Game.decode(structuredClone(s)))
});

test('urgent calls show their subject without blocking controls, even when a menu is open',t=>{
  const g=resident(),s=g.own;
  Phone.give(s);
  const heading={},ring=[],notices=[];
  const incoming={querySelector:()=>heading,classList:{toggle(){}}};
  const telephone={classList:{toggle(){}},setAttribute(){}};
  global.document={getElementById:id=>({incoming,telephone})[id]};
  t.after(()=>{delete global.document});
  t.mock.method(Sound,'play',id=>ring.push(id));
  let page='bag',body='';
  const ui=PhoneUI(g,{btn:t=>t,ico:()=>'',esc:t=>t,page:()=>page,notice:t=>notices.push(t),
    render(){body=ui.screen()},open(id){page=id;ui.onOpen(id)}});
  Phone.warnTide(s,'snowpost:15');ui.update();ui.update();
  assert.deepEqual(ring,['ring']);assert.equal(notices.length,1);
  assert.match(notices[0],/大涨潮预警/);assert.equal(page,'bag');
  page='';ui.update();
  assert(!incoming.hidden);assert.match(heading.textContent,/大涨潮预警\s+海铃 来电/);
  assert.deepEqual(ring,['ring']);
  page='phone';ui.update();assert.match(body,/大涨潮预警.*?\s+海铃 来电/);
  Phone.warnTide(s,null);ui.update();assert.doesNotMatch(body,/接听/);
  ui.action('redial','0');
  assert.match(ui.conversation(),/回听留言.*大涨潮预警.*蓝雨/)
});
