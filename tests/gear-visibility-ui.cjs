'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install();
require('../src/pack-ui.js');

test('three independent appearance switches redraw the current side without changing the gear slots',t=>{
  const g=island(),pressed={},frames=[];
  assert(g.award({ironHelmet:1,ironArmor:1}));
  for(const [slot,k] of [['head','ironHelmet'],['body','ironArmor']]){
    const id=g.pack().items.find(i=>i.k===k).id;
    assert(g.bagOp({action:'wear',slot,id}))
  }
  const original=global.Skins;
  global.Skins={...original,draw(ctx,skin,x,y,options){frames.push(options)}};
  global.addEventListener=()=>{};
  t.after(()=>{global.Skins=original;delete global.addEventListener});
  const canvas={getContext:()=>({clearRect(){},fillRect(){}})};
  const panel={addEventListener(){},querySelector(selector){
    if(selector==='[data-loadout]')return canvas;
    const part=selector.match(/pack:hide-(\w+)/)?.[1];
    if(part)return {setAttribute(name,value){assert.equal(name,'aria-pressed');pressed[part]=value}}
  }};
  let renders=0;
  const bar=PackUI(g,panel,{render(){renders++},ico:k=>k,esc:s=>s,btn:s=>s});
  const slots=html=>html.match(/<div class="gear-slots">[\s\S]*?<\/div>/)[0];
  const before=bar.view();
  assert.equal(before.match(/data-go="pack:hide-\w+" aria-pressed="false"/g).length,3);
  bar.command('turnHero');
  for(const part of ['helmet','backpack','equipment','helmet']){
    bar.command('hide-'+part);
    assert.deepEqual(frames.at(-1).gear,g.playerGear());
    assert.equal(frames.at(-1).dy,-1)
  }
  assert.equal(renders,1,'only turning required a full panel render');
  assert.deepEqual(pressed,{helmet:'false',backpack:'true',equipment:'true'});
  assert.deepEqual(frames[3].gear,{head:'ironHelmet',back:'none'});
  const after=bar.view();
  assert.equal(slots(after),slots(before));
  assert.equal(after.match(/data-go="pack:hide-\w+" aria-pressed="true"/g).length,2)
});
