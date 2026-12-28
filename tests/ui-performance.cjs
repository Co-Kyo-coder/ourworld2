'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const warehouse=require('./warehouse-fixture.cjs');
require('./canvas-fixture.cjs')();
require('../src/minimap.js');
require('../src/pack-ui.js');
require('../src/roster.js');
require('../src/ui.js');

function hotbar(t,g){
  const writes=[];
  const bindings={set innerHTML(html){writes.push(html)}};
  const build={querySelectorAll:()=>[]};
  const elements={
    panel:{addEventListener(){}},inSkin:{},inResident:{},inSave:{},
    hotbar:{querySelector:q=>q==='.bar-bindings'?bindings:q==='.build-bar'?build:{}}
  };
  const doc=global.document,icons=global.Icons;
  global.document={...doc,getElementById:id=>elements[id],querySelectorAll:()=>[],addEventListener(){}};
  global.addEventListener=()=>{};
  global.Icons={url:k=>k};
  t.after(()=>{global.document=doc;global.Icons=icons;delete global.addEventListener});
  return {writes,draw:Interface(g).updateHotbar}
}

test('HUD ignores unrelated bag changes and reads warehouse stock only for visible consumers',t=>{
  const g=Game.create(document.createElement('canvas')),s=g.own;
  warehouse.seed(s,{seed:7,block:13});
  const {draw,writes}=hotbar(t,g),stock=t.mock.method(World,'materials');
  s.raidBelt=['med',null,null,null];
  Object.defineProperty(s.bag,'toJSON',{value(){assert.fail('serializing the whole bag')}});
  for(let i=0;i<12;i++){
    s.bag.wood=i;g.dirty();draw()
  }
  assert.equal(writes.length,1);
  assert.equal(stock.mock.callCount(),0);
  s.raidBelt[1]='seed';s.raidBelt[2]='block';
  draw();
  assert.equal(stock.mock.callCount(),1);
  assert.match(writes.at(-1),new RegExp('src="seed"><em>'+((s.bag.seed||0)+7)+'</em>'));
  warehouse.seed(s,{seed:2});
  draw();
  assert.match(writes.at(-1),new RegExp('src="seed"><em>'+((s.bag.seed||0)+9)+'</em>'));
  g.tool='hammer';g.buildGroup='家具';
  draw();
  assert.equal(stock.mock.callCount(),3,'building and the belt share one count');
  assert.equal(writes.length,4)
});

test('HUD detects changed weapon copies and ammunition without touching unrelated loot',t=>{
  const g=Game.create(document.createElement('canvas')),s=g.own;
  const {draw,writes}=hotbar(t,g);
  s.raidBelt=['gun',null,null,null];
  const items=[{k:'gun',id:1,quality:0},{k:'gun',id:2,quality:4}];
  g.run={pack:{items,gear:{}},loot:{ammo:3}};
  s.bag={gun:2,ammo:1};
  s.weapon=g.tool='gun';s.weaponId=1;
  draw();
  assert.match(writes.at(-1),/data-quality="0".*slot:1/);
  g.run.loot.wood=23;
  draw();assert.equal(writes.length,1);
  s.weaponId=2;
  draw();assert.match(writes.at(-1),/data-quality="4".*slot:1/);
  g.run.loot.armorRound=2;
  draw();assert.match(writes.at(-1),/src="gun"><em>6<\/em>/);
  assert.equal(writes.length,3)
});

test('the atlas skips scenery sight checks and repeated tree glyphs batch colour changes',()=>{
  const trees=Array.from({length:32},(_,x)=>({kind:'pine',x:x%8,z:Math.floor(x/8)}));
  const map={w:8,h:4,grid:Array(4).fill('........'),objects:trees};
  let probes=0,styles=0;
  const g={w:{objects:trees,map},p:{x:4,z:2},sight:()=>({inLayer:()=>true,visible(){probes++;return true}})};
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  Object.defineProperty(ctx,'fillStyle',{set(){styles++}});
  Mini.draw(canvas,g,true);
  assert.equal(probes,0);
  styles=0;
  Mini.draw(canvas,g);
  assert.equal(probes,trees.length);
  const full=styles;
  styles=0;g.w.objects=[];
  Mini.draw(canvas,g);
  assert.equal(full-styles,trees.length*3,'each tree uses one batch per colour')
});
