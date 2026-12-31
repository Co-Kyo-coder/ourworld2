'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
global.window=global;
for(const m of ['raster','skins','portraits','portrait-store','attacks','cooking','world','inventory','characters','quests','tutorial','phone','pets','island-save','kitchen','game','coop-sync','coop'])require('../src/'+m+'.js');
const original=require('../examples/柚巴-动态立绘.json');
const parse=data=>Skins.parse(JSON.stringify(data));
test('portrait attachment survives model, wardrobe, and portable save round trips',()=>{
  const skin=parse(original);
  assert.deepEqual(skin,original);
  assert.deepEqual(parse(Skins.modelOnly(skin)),Skins.modelOnly(skin));
  const save=Inventory.prepare(World.initial());
  assert.equal(Object.hasOwn(save,'showPortrait'),false);
  assert.equal(Game.decode(save).showPortrait,undefined);
  save.showPortrait=true;save.appearances.u1=skin;save.nextLook=2;
  const restored=Game.decode(JSON.parse(JSON.stringify(save)));
  assert.deepEqual(restored.appearances.u1,skin);
  assert.equal(Object.hasOwn(restored,'showPortrait'),false);
  const local={...Skins.modelOnly(skin),portraitId:1};
  assert.equal(Game.decode({...save,appearances:{u1:local}}).appearances.u1.portraitId,undefined);
  assert.equal(Game.decode({...save,appearances:{u1:local}},true).appearances.u1.portraitId,1)
});
test('PNG, geometry, and face anchors are validated separately',()=>{
  const image=original.portrait.image;
  assert.deepEqual(Skins.parsePortrait({image}).mouth,[.5,.26]);
  assert.throws(()=>Skins.parsePortrait({image,mouth:[.4,2]}));
  assert.throws(()=>Skins.parsePortrait({image:'https://invalid.example/a.png'}));
  assert.throws(()=>Skins.parsePortrait({image,rig:'youba-v1',faces:image}));
  assert.throws(()=>parse({...original,extra:' '.repeat(65536)}));
  assert.throws(()=>parse({...original,parts:{}}))
});
test('all low states coexist at 30%, without changing the head transform for low mana',()=>{
  const p={hp:45,maxHp:150,energy:30,mana:18,hurt:.8};
  assert.deepEqual(Portraits.vitals(p,60),{hp:true,energy:true,mana:true,hurt:.8});
  assert.deepEqual(Portraits.vitals({...p,hp:46,energy:31,mana:19},60),{hp:false,energy:false,mana:false,hurt:.8});
  function sample(mana,hit=0,blink=0,energy=1){
    const ops=[],layers={};
    const ctx=Object.fromEntries(['save','restore','translate','rotate','scale'].map(k=>[k,(...a)=>ops.push([k,...a])]));
    Portraits.pose(ctx,{breath:.5,phase:.5,sway:0,hit,hp:1,mana,energy,exhale:.4,blink},
      (key,a=1)=>layers[key]={ops:ops.slice(),a});
    return layers
  }
  const a=sample(0),b=sample(1);
  assert.deepEqual(a.head,b.head);
  assert.equal(a.dizzyL.a,0);
  assert.equal(a.dizzyBrows.a,0);
  assert.equal(b.dizzyBrows.a,1);
  assert.deepEqual(b.dizzyBrows.ops,b.head.ops);
  for(const k of ['dizzyL','dizzyR','blush','steam','shirtTear','scratchFace','pantMouth'])assert.ok(b[k].a>0);
  assert.notDeepEqual(a.palm.ops,a.upperR.ops);
  assert.deepEqual(a.neck.ops,a.torso.ops);
  assert.notDeepEqual(a.head.ops,a.neck.ops);
  assert.equal(b.dizzyMouth.a,0);
  assert.equal(sample(1,0,0,0).dizzyMouth.a,1);
  assert.equal(sample(0,0,0,0).gritMouth.a,1);
  for(const [hit,blink,closed] of [[0,0,0],[.15,0,0],[.16,0,1],[.5,0,1],[0,.6,1]]){
    const frame=sample(1,hit,blink);
    assert.equal(frame.shutL.a,closed);assert.equal(frame.shutR.a,closed)
  }
});
test('co-op packets carry only the 3D skin',()=>{
  const sent=[];global.Net={start(){},send:m=>sent.push(m)};
  const g={own:{}};Coop(g);
  for(const type of ['owner','ready','model'])g.send(type,{skin:original});
  for(const m of sent)assert.deepEqual(m.skin,Skins.modelOnly(original))
});
