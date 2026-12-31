'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');

function trained(gymLevels){
  const client=tab(undefined,{seed:1});
  Object.assign(client.g.own,{learned:Object.keys(gymLevels),gymLevels});
  assert(client.g.save());
  client.g=client.ctx.Game.create();
  return client
}

test('host and visitor keep their own gym levels on arrival, departure and return',()=>{
  const a=trained({vitality:2,endurance:5}),b=trained({vitality:3,focus:4,endurance:2});
  // Older visitors still send the two retired one-time training nodes.
  b.g.own.learned.push('strength','stamina');
  const h=a.g,v=b.g,{host,guest,flush}=link(a,b);
  const vitals=p=>[p.maxHp,p.hp,p.mana,p.energy];
  function check(){
    h.tick(.08,{});host(.08,{});flush();guest(.08,{});flush();
    assert.deepEqual([...h.coop.learned],['vitality','focus','endurance']);
    assert.deepEqual(vitals(h.p),[140,140,100,150]);
    assert.deepEqual(vitals(h.peer),[160,160,140,120]);
    assert.deepEqual(vitals(v.p),vitals(h.peer))
  }
  check();
  // Another ready packet updates equipment without restoring spent points.
  Object.assign(h.peer,{hp:111,mana:103,energy:92});
  v.share();flush();
  assert.deepEqual(vitals(h.peer),[160,111,103,92]);
  h.start(a.ctx.Maps[0]);flush();
  assert(h.run&&v.run);check();
  h.finish(true,'安全撤离');flush();
  assert(!h.run&&!v.run);check()
});
