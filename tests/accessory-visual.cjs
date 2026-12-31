'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {captureCanvas}=require('./canvas-fixture.cjs');
require('./game-fixture.cjs').install();
global.addEventListener=()=>{};
for(const file of ['buildings','icons','item-models','pack-ui','roster','ui'])require('../src/'+file+'.js');

function canvas(tag){
  const c=captureCanvas(tag);
  c.toDataURL=()=>c.rgba.toString('base64');
  return c
}
test('each accessory and its plan has its own pixel art, and the bench renders from every side',()=>{
  global.document={createElement:canvas};
  const keys=['accessory','accessoryBench','goldChart','goldIngot','cursedGold',...Object.keys(World.accessories),...World.accessoryPlans];
  const art=new Set([Icons.url('stone')]);
  for(const k of keys){
    const png=Icons.url(k);
    assert(!art.has(png),k+' missing or duplicated');
    art.add(png)
  }
  const poses=new Set();
  for(let i=0;i<4;i++){
    const {canvas}=Iso.model('accessoryBench');
    assert(canvas.rgba.some(Boolean));
    poses.add(canvas.rgba.toString('base64'));
    Iso.rotate(1)
  }
  assert.equal(poses.size,4)
});
test('running changes the moving pose and respects reduced motion and stationary frames',()=>{
  global.document={createElement:canvas};
  function draw(opts){
    let frame;
    Skins.draw({drawImage(c){frame=c.rgba}},Skins.builtins[0],0,0,
      {time:.42,dx:.92,dy:.36,weapon:'unarmed',moving:true,...opts});
    return frame
  }
  assert(!draw({running:true}).equals(draw({})));
  assert(draw({running:true,steady:true}).equals(draw({steady:true})));
  assert(draw({running:true,moving:false}).equals(draw({moving:false})))
});

test('assembly bench hides unlearned recipes on both tabs, exposes quality odds and upgrades learned pieces',()=>{
  const g=Game.create(),s=g.own;
  const bench={kind:'accessoryBench',x:-2,y:0,z:1};
  s.level=1;s.coins=200;s.learned.push(bench.kind);
  s.objects.push(bench);
  if(!g.w.objects.includes(bench))g.w.objects.push(bench);
  const panel={addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[],classList:{toggle(){},remove(){}}};
  const elements={panel,veil:{},inSkin:{},inResident:{},inSave:{},toasts:{replaceChildren(){},append(){},children:[]}};
  let onClick;
  global.document={
    getElementById:id=>elements[id],querySelectorAll:()=>[],
    createElement:tag=>tag==='canvas'?canvas(tag):{setAttribute(){},remove(){}},
    addEventListener(type,fn){if(type==='click')onClick=fn}
  };
  const ui=Interface(g);
  g.notice=()=>{};
  const click=go=>{
    assert(panel.innerHTML.includes('data-go="'+go+'"'),go);
    onClick({target:{closest:()=>({dataset:{go}})}})
  };
  assert(g.award({dialLaces:1,runShoesPlan:1}));
  g.menu(bench.kind,bench);
  assert.equal(ui.page,'craft');
  assert.doesNotMatch(panel.innerHTML,/疾走鞋|旋钮鞋带/);
  click('research:accessoryBench');
  assert.doesNotMatch(panel.innerHTML,/疾走鞋|旋钮鞋带/);
  ui.open('');
  assert(g.bagOp({action:'useDiagram',id:s.pack.items.find(i=>i.k==='runShoesPlan').id}));
  g.menu(bench.kind,bench);
  click('craft:runShoes');
  assert.match(panel.innerHTML,/持续移动/);
  assert.match(panel.innerHTML,/15%.*腐蚀涂层/);
  assert.match(panel.innerHTML,/传说<br>0%/);
  assert.doesNotMatch(panel.innerHTML,/旋钮鞋带|基础耐久|击中消耗/);
  click('research:accessoryBench');
  assert.doesNotMatch(panel.innerHTML,/旋钮鞋带|learn:runShoes/);
  click('pattern:runShoes');
  click('upgradeRecipe:runShoes');
  assert.equal(World.forgeLevel(s,'runShoes'),1);
  click('production:accessoryBench');
  assert.match(panel.innerHTML,/传说<br>1\.5%/);
  ui.open('');
  for(const k of World.accessoryPlans){
    if(k==='runShoesPlan')continue;
    assert(g.award({[k]:1}));
    assert(g.bagOp({action:'useDiagram',id:s.pack.items.find(i=>i.k===k).id}))
  }
  g.menu(bench.kind,bench);
  const count=Object.keys(World.accessories).length;
  assert.equal([...panel.innerHTML.matchAll(/data-go="craft:/g)].length,count);
  click('research:accessoryBench');
  assert.equal([...panel.innerHTML.matchAll(/data-go="pattern:/g)].length,count);
  assert.doesNotMatch(panel.innerHTML,/NaN|undefined|基础耐久/);
  click('pattern:knifeMaster');
  assert.match(panel.innerHTML,/投掷频率提高 20%.*50%/);
  click('production:accessoryBench');
  click('craft:dialRunShoes');
  assert.match(panel.innerHTML,/<h3>消耗饰品<\/h3>/);
  assert.match(panel.innerHTML,/普通 ×1/);
  assert.match(panel.innerHTML,/优先消耗低品质/);
  click('craft:knifeMaster');
  assert.match(panel.innerHTML,/<h3>消耗饰品和材料<\/h3>[\s\S]*亚麻绳<b>0 \/ 2/);
  click('craft:lethalBelt');
  assert.match(panel.innerHTML,/<h3>消耗饰品和材料<\/h3>[\s\S]*鎏金钢<b>0 \/ 1/);
  assert.match(panel.innerHTML,/在冶金炉熔铸精钢、金锭和具魔结晶/);
  click('research:accessoryBench');
  click('pattern:beaconLens');
  assert.match(panel.innerHTML,/灯塔守望者的单片镜/)
});
