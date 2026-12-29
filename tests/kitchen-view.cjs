'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fixture=require('./canvas-fixture.cjs');
const {spoon,knifePositions}=require('./kitchen-fixture.cjs');
fixture();
for(const name of ['kitchen-food','kitchen-hands','kitchen-view','kitchen-ui'])require('../src/'+name+'.js');
const canvas=fixture.captureCanvas('canvas');
canvas.width=384;canvas.height=216;
const g=Game.create(document.createElement('canvas')),skin=g.mySkin;
const facility={kind:'cuttingBoard',x:-2,z:1,y:0,built:true};
g.own.objects=[facility,{kind:'oven',x:0,z:-1,y:0,built:true}];
g.changed(true);
function draw(h,extra={}){
  const op=Kitchen.operation(h);
  KitchenView.draw(canvas,{time:1.23,station:h?.station||'cuttingBoard',tool:op?.tool,output:op?.output,done:h?.done,
    world:g.w,facility,batch:h,fire:h?.fire||0,lid:h?.lid,skin,active:true,...extra});
  return canvas.rgba
}
test('first-person projection follows the player hands, viewing angle and actual buildings',()=>{
  const h={station:'cuttingBoard',inputs:['wetFlour'],liquid:'waterJug',heat:0,progress:1};
  const image=draw(h),other=structuredClone(skin);
  for(const [name,color] of [['leftHand','#ff0000'],['rightHand','#0000ff']]){
    for(const box of other.parts[name])other.palette[box[6]]=color
  }
  assert(!image.equals(draw(h,{skin:other})));
  assert(!image.equals(draw(h,{viewYaw:.28})));
  g.own.objects=[facility];g.changed(true);
  assert(!image.equals(draw(h)));
  for(const yaw of [-.3,0,.32])for(const k of ['cuttingBoard','pot']){
    const cam=KitchenView.camera(800,500,k,yaw,.08);
    for(const point of [[39,42],[50,55],[66,66]]){
      const [x,y]=cam.input(...cam.project(...point));
      assert(Math.hypot(x-point[0],y-point[1])<1e-6)
    }
  }
});
test('the playable kitchen keeps the desk and oven clear of neighbouring furniture',()=>{
  const html=require('node:fs').readFileSync(require.resolve('../tools/kitchen-preview.html'),'utf8');
  const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const demo=require('node:vm').runInNewContext(script+'\ngame',{
    window:{},World,Inventory,Fish,Cooking,document:{getElementById(){}},performance,requestAnimationFrame(){},
    Game:{create:(_,options)=>Game.create(document.createElement('canvas'),options)},
    KitchenUI:()=>({render(){}})
  });
  const {objects}=demo.w,placed=objects.filter(o=>o.kind==='largeCabin');
  const stock=Kitchen.stock(demo.own);
  assert(stock.smallSheet&&Cooking.fillings.every(f=>stock[f.mince]));
  for(const k of Object.keys(Fish.species))assert(stock[k]>=2,k);
  assert(stock.cod>=3&&stock.bread>=2&&stock.cookingOil);
  for(const o of objects)if(o.kind!=='largeCabin'){
    for(const other of placed)
      assert(!demo.w.intersects(o.x,o.z,o.kind,other,o.turn),o.kind+' overlaps '+other.kind);
    placed.push(o)
  }
  const oven=objects.find(o=>o.kind==='oven');
  assert(demo.kitchen.nearby().includes(oven));
  const batch={station:'oven',inputs:['dough'],liquid:'waterJug',progress:0,heat:72};
  const alone=World.home({...demo.own,objects:[oven]});
  for(const viewYaw of [-.3,0,.3]){
    const frame={facility:oven,viewYaw};
    const room=draw(batch,{...frame,world:demo.w}),reference=draw(batch,{...frame,world:alone});
    // Compare the central opening, leaving the island visible around the oven.
    for(let y=78;y<142;y++){
      const i=(y*canvas.width+130)*4;
      assert(room.subarray(i,i+124*4).equals(reference.subarray(i,i+124*4)),'oven obstructed at yaw '+viewYaw)
    }
  }
});

test('each fixed recipe has a distinct serving and visible progress at every gesture',()=>{
  const plates=[];
  for(const id of Cooking.ids){
    for(const {station,inputs,tool,output} of Cooking.recipes[id].list){
      const h={station,inputs,progress:0,heat:0,done:false};
      if(tool==='knead'&&inputs.includes('flour')){
        h.liquid='';h.prep={item:inputs[1],amount:0};
        const dry=draw(h,{prep:h.prep}),poured=draw(h,{prep:{item:inputs[1],amount:.6,flowing:true}});
        assert(!poured.equals(dry));continue
      }
      if(tool==='cut')h.cuts=[];
      assert.equal(Kitchen.step(h),tool);
      assert(!Kitchen.result(h));
      const positions=knifePositions(inputs[0],output);
      const before=draw(h);
      let last=before;
      const actions=tool==='cut'?positions.length:Kitchen.manual(tool)?3:Cooking.steps[tool].count-1;
      for(let i=1;i<=actions;i++){
        if(tool==='fill'&&i===1&&inputs.length<3)continue;
        if(tool==='cut')h.cuts.push(positions[i-1]);
        h.progress=i;
        const next=draw(h);
        assert(!next.equals(last),id+' '+tool+' '+i);
        last=next
      }
      if(Kitchen.heating(tool)){
        h.heat=80;
        assert(!draw(h).equals(before),id+' heat')
      }
      h.done=true;
      if(!Kitchen.manual(tool))h.progress=0;
      if(tool==='roll')h.thickness=Kitchen.rollThickness(h.progress);
      assert.equal(Kitchen.result(h),output);
      assert(!draw(h).equals(before),id+' done')
    }
    const frame=draw({inputs:[id]});
    assert(frame.some(Boolean)&&!plates.some(p=>p.equals(frame)),id);
    plates.push(frame)
  }
});

test('the first-person controls support paused pouring, opening an egg and continuous paced kneading',()=>{
  const game=Game.create(document.createElement('canvas')),s=game.own;
  s.objects=[facility,{kind:'oven',x:0,z:0,y:0,built:true}];game.changed(true);
  assert(game.award({flour:1,waterJug:1,egg:1}));
  const main={},stages={};
  let surface;
  const panel={set innerHTML(text){
    this.html=text;
    surface=Object.assign(document.createElement('canvas'),{clientWidth:640,clientHeight:420,setPointerCapture(){}})
  },querySelectorAll(){return []},querySelector(key){
    return {canvas:surface,'.cook-main':main,'.cook-stages':stages}[key]
  }};
  const ui=KitchenUI(game,panel,facility,true);
  const press=cook=>{
    assert(panel.html.includes('data-cook="'+cook+'"'),cook);
    main.onclick({target:{closest:()=>({dataset:{cook}})}})
  };
  const point=(type,x=50,y=55)=>{
    const cam=KitchenView.camera(surface.width,surface.height,'cuttingBoard');
    const [clientX,clientY]=cam.project(x,y);
    surface['onpointer'+type]({pointerId:1,button:0,clientX,clientY,preventDefault(){}})
  };
  ui.render();assert.match(panel.html,/食材栏/);
  press('book');
  for(const dish of ['wideNoodles','fineNoodles','noodles','applePie']){
    press('pick:'+dish);
    assert.match(panel.html,/清水.*或.*鸡蛋/);
    assert.doesNotMatch(panel.html,/厚|薄|适中|适合切|宽切|细切/);
  }
  assert.match(panel.html,/苹果片.*苹果派生坯.*烘烤/);
  press('pick:tomatoPorkNoodles');
  assert.match(panel.html,/猪排.*切肉片.*任意生面条.*番茄片.*生猪肉片.*开火搅拌/);
  assert.doesNotMatch(panel.html,/评分|厚|薄|稀有|优良/);
  assert(!panel.html.includes('data-cook="start"'));
  press('station:cuttingBoard');press('item:flour');
  assert.match(panel.html,/data-cook="start"[^>]*disabled/);
  assert.match(panel.html,/从食材栏再放入清水或鸡蛋/);
  surface.ondrop({preventDefault(){},dataTransfer:{getData:()=> 'item:waterJug'}});
  assert.match(panel.html,/data-cook="item:egg"[^>]*disabled/);
  assert.match(panel.html,/data-cook="start"[^>]*>和面</);
  press('start');ui.update(.5);
  assert.equal(Kitchen.motion(s.kitchen),'pour');
  assert(!panel.html.includes('choose:'));
  assert(!panel.html.includes('手切面'));assert(!panel.html.includes('烤面包'));
  point('down');ui.update(.8);
  assert.doesNotMatch(panel.html,/加水进度|cook-water|%/);
  point('move',20,20);ui.update(.5);point('up',20,20);
  assert.equal(s.kitchen.prep.amount,.4);
  point('down');ui.update(2);point('up');
  assert.equal(s.kitchen.prep.amount,1.4);
  press('finish');
  assert.equal(Kitchen.motion(s.kitchen),'knead');
  assert.equal(s.kitchen.waterLevel,140);
  assert.equal(Kitchen.result(s.kitchen.previous),'wetFlour');
  assert.doesNotMatch(panel.html,/接着揉面|加水进度|评分|140/);
  press('drawer');
  assert.match(panel.html,/擀面杖.*菜刀.*汤勺/);
  press('reserve:egg');press('reserve:egg');press('drawer');
  press('cancel');press('item:egg');press('item:flour');press('start');ui.update(.5);
  assert.equal(Kitchen.motion(s.kitchen),'crack');
  assert(!panel.html.includes('choose:'));
  point('down');point('up');
  assert.equal(Kitchen.motion(s.kitchen),'split');
  point('down');point('up',82,55);ui.update(.8);
  assert.equal(s.kitchen.liquid,'egg');
  assert.equal(Kitchen.result(s.kitchen.previous),'eggFlour');
  assert.equal(Kitchen.motion(s.kitchen),'knead');
  assert(!s.bag.eggFlour);assert.equal(s.bag.egg,1);ui.update(.5);
  point('down',50,72);
  for(let i=0;i<8;i++){
    const [x,y]=[[50,26],[50,85],[35,55],[65,55],[42,42],[59,69],[40,66],[62,44]][i];
    point('move',x,y);ui.update(.3);
    if(i===0)point('move',50,60);
    assert.equal(s.kitchen.progress,i);
    ui.update(.6)
  }
  point('up',62,44);
  assert(!Kitchen.result(s.kitchen));
  press('finish');
  assert.equal(Kitchen.result(s.kitchen.previous),'eggDough');
  assert.equal(Kitchen.motion(s.kitchen),'roll');
  assert.doesNotMatch(panel.html,/评分|品质|稀有|普通|优良|\d+ 分/);
  assert.match(panel.html,/收进背包/);
  assert.match(panel.html,/放进烤箱/);
  assert(!panel.html.includes('烤面包'));
  press('take:oven');assert(!s.bag.eggDough);assert.equal(s.bag.egg,1);
  press('clear');assert.equal(Kitchen.step(s.kitchen),'roll');
  press('take:oven');
  press('start');assert.equal(Kitchen.step(s.kitchen),'bake');
  press('fire:2');for(let i=0;i<19;i++)ui.update(.25);
  assert.doesNotMatch(panel.html,/cook-heat|指针|金色区/);
  press('finish');assert.equal(Kitchen.result(s.kitchen),'bread');
  assert.match(panel.html,/料理评分.*\d+ 分/);
  assert.match(panel.html,/体力上限 \+20.*替换原有食物增益，持续到死亡/);
  assert.match(panel.html,/烤面包/);press('take');
  assert.equal(s.bag.egg,0);assert.equal(s.bag.waterJug,1);
  press('station:cuttingBoard');press('item:bread');press('start');ui.update(.5);
  for(const x of [61,39,50]){point('down',x,55);point('up',x,55)}
  assert(!Kitchen.result(s.kitchen));
  assert.match(panel.html,/3 刀/);
  assert.doesNotMatch(panel.html,/评分|品质|稀有|普通|优良|\d+ 分/);
  for(let i=0;i<15;i++){point('down',50,55);point('up',50,55)}
  assert.match(panel.html,/18 刀/);
  assert.doesNotMatch(panel.html,/上限|太近/);
  for(let i=0;i<15;i++)press('undo');
  press('undo');assert.deepEqual(s.kitchen.cuts,[61,39]);
  point('down',50,42);point('up',50,68);press('finish');
  assert.equal(Kitchen.result(s.kitchen),'breadSlices');
  assert.equal(s.bag.bread,1);
  press('take');assert.equal(s.bag.breadSlices,1);assert.equal(s.bag.bread,0);
  assert(game.award({dough:1,cheese:1,butter:1}));ui.render();
  press('pantry');assert(!panel.html.includes('item:dough'));press('pantry');
  press('tool:roll');assert(!panel.html.includes('item:cheese'));
  press('item:dough');ui.update(.5);
  assert.equal(Kitchen.motion(s.kitchen),'roll');
  point('down',50,70);
  for(let n=0;n<4;n++){
    point('move',52,n%2?74:34);ui.update(.8)
  }
  point('up',52,74);ui.update(.3);
  assert(!Kitchen.result(s.kitchen));
  assert.doesNotMatch(panel.html+stages.innerHTML,/评分|品质|稀有|普通|优良|适合|\d+ 分/);
  press('drawer');press('tool:cut');
  assert.equal(Kitchen.result(s.kitchen.previous),'doughSheet');
  assert.doesNotMatch(panel.html,/评分|品质|稀有|普通|优良|适合|\d+ 分/);
  assert.equal(s.bag.dough,1);
  assert(!s.bag.doughSheet);
  assert.equal(Kitchen.step(s.kitchen),'cut');
  press('drawer');press('mix:cheese');ui.update(.5);
  assert.equal(Kitchen.step(s.kitchen),'fill');
  const drag=(x,y,u,v)=>{point('down',x,y);point('move',u,v);ui.update(.1);point('up',u,v);ui.update(.4)};
  press('add:butter');ui.update(.4);
  drag(24,45,50,55);drag(76,45,50,55);
  drag(68,55,51,57);drag(32,55,51,52);
  assert.equal(Kitchen.result(s.kitchen),'cheeseDough');
  press('take');assert.equal(s.bag.cheeseDough,1);assert.equal(s.bag.butter,0);
  assert.doesNotMatch(panel.html,/评分|品质|稀有|普通|优良|\d+ 分/);
  assert.equal(s.pack.items.find(i=>i.k==='cheeseDough').quality,1)
});

function playableKitchen(){
  const game=Game.create(document.createElement('canvas')),s=game.own;
  s.objects=[facility,{kind:'oven',x:0,z:0},{kind:'stove',x:2,z:1},{kind:'pot',x:2,z:1}].map(o=>({...o,y:0,built:true}));
  game.changed(true);
  const main={},stages={};
  let surface;
  const panel={set innerHTML(text){
    this.html=text;
    surface=Object.assign(document.createElement('canvas'),{clientWidth:640,clientHeight:420,setPointerCapture(){}})
  },querySelectorAll(){return []},querySelector(key){
    return {canvas:surface,'.cook-main':main,'.cook-stages':stages}[key]
  }};
  const ui=KitchenUI(game,panel,facility,true);
  const press=cook=>{
    assert(panel.html.includes('data-cook="'+cook+'"'),cook);
    assert(!panel.html.match(new RegExp('data-cook="'+cook+'"[^>]*disabled')),cook);
    main.onclick({target:{closest:()=>({dataset:{cook}})}})
  };
  const point=(type,x,y)=>{
    const cam=KitchenView.camera(surface.width,surface.height,'cuttingBoard');
    const [clientX,clientY]=cam.project(x,y);
    surface['onpointer'+type]({pointerId:1,button:0,clientX,clientY,preventDefault(){}})
  };
  const tap=x=>{point('down',x,55);point('up',x,55)};
  const time=n=>{for(let i=0;i<n;i++)ui.update(.25)};
  return {game,s,ui,press,point,time,tap,panel,get surface(){return surface}}
}

test('the knife and pin switch on the same dough, and the drawer adds both fillings before folding',()=>{
  const {game,s,ui,press,point,time,tap,panel}=playableKitchen();
  assert(game.award({dough:2,cabbage:1,porkMince:1}));
  ui.render();press('item:cabbage');press('start');time(2);
  for(const x of knifePositions('cabbage','cabbageMince'))tap(x);
  assert.match(panel.html,/已切成白菜糜/);
  press('finish');press('take');
  press('tool:cut');press('item:dough');time(2);
  assert.equal(Kitchen.step(s.kitchen),'cut');
  press('drawer');press('tool:roll');assert.equal(Kitchen.step(s.kitchen),'roll');
  press('tool:cut');tap(50);press('finish');
  assert.equal(Kitchen.result(Kitchen.resting(s.kitchen)),'doughPortions');
  press('take:oven');press('start');press('fire:2');time(19);press('finish');
  assert.equal(Kitchen.result(s.kitchen),'miniBread');press('take');
  press('station:cuttingBoard');press('item:dough');press('tool:cut');time(2);
  tap(50);press('finish');
  assert.equal(Kitchen.step(s.kitchen),'roll');
  point('down',50,40);point('move',50,70);time(4);point('up',50,70);
  press('finish');assert.equal(Kitchen.result(s.kitchen),'smallSheet');
  press('drawer');press('mix:porkMince');press('mix:cabbageMince');
  assert.match(panel.html,/左边的白菜糜/);
  for(const [x,y] of [[24,45],[76,45],[68,55],[32,55]]){
    point('down',x,y);point('move',50,55);point('up',50,55);time(2)
  }
  assert.equal(Kitchen.result(s.kitchen),'rawCabbagePorkDumplings');
  press('take:pot');press('start');press('fire:2');time(32);press('finish');
  assert.equal(s.bag.dough,1);
  press('take');
  assert.deepEqual(s.cookbook,['miniBread','dumplings']);
  assert(!s.bag.dough&&!s.bag.porkMince&&!s.bag.cabbageMince)
});

test('the cookbook previews fillings independently of the board and collects all flavors on one page',()=>{
  const {game,s,ui,press,point,time,panel}=playableKitchen();
  assert(game.award({smallSheet:2,codMince:2,squidMince:1,tomatoMince:1}));
  ui.render();press('item:codMince');press('book');press('pick:dumplings');
  assert.equal((panel.html.match(/data-cook="pick:dumplings"/g)||[]).length,1);
  assert.doesNotMatch(panel.html,/data-cook="pick:[^"]+Dumplings"/);
  assert.match(panel.html,/全部 47/);
  press('filling:tomatoMince');press('filling:cabbageMince');press('filling:codMince');
  assert.match(panel.html,/番茄鳕鱼水饺.*番茄糜.*鳕鱼糜/);
  assert.match(panel.html,/data-cook="filling:porkMince"[^>]*disabled/);
  press('book');press('item:smallSheet');press('start');
  assert.deepEqual(s.kitchen.inputs,['smallSheet','codMince']);
  press('drawer');press('mix:squidMince');
  assert.match(panel.html,/左边的鳕鱼糜/);
  const drag=(x,y)=>{point('down',x,y);point('move',50,55);point('up',50,55);time(2)};
  drag(24,45);
  assert.match(panel.html,/右边的鱿鱼糜/);
  for(const raw of ['rawCodSquidDumplings','rawCodDumplings']){
    drag(76,45);drag(32,55);drag(68,55);
    assert.equal(Kitchen.result(s.kitchen),raw);
    press('take:pot');press('start');press('fire:2');time(32);press('finish');press('take');
    assert.deepEqual(s.cookbook,['dumplings']);
    if(raw==='rawCodSquidDumplings'){
      press('station:cuttingBoard');press('item:smallSheet');press('item:codMince');press('start')
    }
  }
  assert.deepEqual(s.pack.items.filter(i=>i.dish).map(i=>i.dish.recipe),['codSquidDumplings','codDumplings']);
  assert.equal(s.bag.tomatoMince,1);
  assert(!s.bag.squidMince&&!s.bag.codMince&&!s.bag.smallSheet);
  assert.doesNotMatch(panel.html,/新食谱已收录/)
});

test('rolling the whole dough lets the player wrap a bun from the drawer and send it directly to the oven',()=>{
  const {game,s,ui,press,point,time,panel}=playableKitchen();
  assert(game.award({dough:1,cabbageMince:1,porkMince:1}));
  ui.render();press('book');press('pick:buns');press('filling:porkMince');
  assert.match(panel.html,/白菜猪肉烤包子.*整团擀成.*烤箱.*生包子/);
  assert.doesNotMatch(panel.html,/切成面剂子|生水饺/);
  press('station:cuttingBoard');press('item:dough');press('start');time(2);
  point('down',50,40);point('move',50,70);time(4);point('up',50,70);press('finish');
  assert.equal(Kitchen.result(s.kitchen.previous),'doughSheet');
  press('drawer');press('mix:porkMince');press('mix:cabbageMince');
  assert.match(panel.html,/左边的白菜糜拖到面皮/);
  for(const [x,y] of [[24,45],[76,45],[32,55],[68,55]]){
    point('down',x,y);point('move',50,55);point('up',50,55);time(2)
  }
  assert.equal(Kitchen.result(s.kitchen),'rawCabbagePorkBun');
  assert(!panel.html.includes('take:pot'));
  press('take:oven');press('start');press('fire:2');time(19);
  assert.match(panel.html,/烤至金黄/);
  assert.doesNotMatch(panel.html,/进度|cook-heat|评分/);
  press('finish');assert.equal(Kitchen.result(s.kitchen),'cabbagePorkBun');
  assert.equal(s.bag.dough,1);
  press('take');assert.deepEqual(s.cookbook,['buns']);
  assert(!s.bag.dough&&!s.bag.cabbageMince&&!s.bag.porkMince)
});

test('the seafood cookbook and first-person controls take a chosen cod through breading, frying and assembly',()=>{
  const view=playableKitchen(),{game,s,ui,press,point,time,tap,panel}=view;
  const fish=[.25,.65].map(n=>Fish.roll(()=>n,'cod'));
  for(const i of fish)assert(game.award({cod:1},{},false,i));
  assert(game.award({bread:2,flour:1,cookingOil:1}));
  ui.render();press('book');press('filter:seafood');press('pick:codBurger');
  assert.match(panel.html,/海鲜 20/);
  assert.match(panel.html,/生鳕鱼排.*食用油.*油炸.*面包片.*夹入炸鳕鱼排/);
  assert.match(panel.html,/可选 · 面包糠/);
  assert(!panel.html.includes('pick:applePie'));
  press('pick:friedSquid');
  assert.match(panel.html,/切鱿鱼圈.*烤干面包.*碾成面包糠.*生鱿鱼圈.*面粉.*面包糠.*裹糠鱿鱼圈.*食用油.*油炸.*炸鱿鱼圈/);
  assert.match(panel.html,/必备 · 面包糠/);
  press('station:oven');press('item:bread');press('start');press('fire:2');
  time(25);assert.equal(Kitchen.result(s.kitchen),'dryBread');
  press('take:cuttingBoard');press('start');time(2);
  assert.equal(Kitchen.step(s.kitchen),'crush');
  point('down',50,40);point('move',50,70);time(4);point('up',50,70);
  assert(s.kitchen.progress>.9);press('finish');press('take');
  assert.equal(s.bag.breadCrumbs,1);
  press('item:cod');assert(panel.html.includes(Fish.size(fish[0])));
  press('changeCatch');assert(panel.html.includes(Fish.size(fish[1])));
  press('start');time(2);tap(50);press('finish');
  assert(!panel.html.includes('take:pot'));
  press('drawer');press('mix:flour');press('mix:breadCrumbs');time(2);
  assert.equal(Kitchen.motion(s.kitchen),'coat');
  tap(50);tap(50);assert.equal(Kitchen.result(s.kitchen),'breadedCod');
  press('take:pot');
  assert.equal(s.bag.cod,2);assert(!s.bag.breadedCod);
  assert.doesNotMatch(panel.html,/data-cook="item:(flour|breadCrumbs)"/);
  press('item:cookingOil');press('start');
  assert.match(panel.html,/捞出/);assert(!panel.html.includes('data-cook="lid"'));
  press('fire:2');time(19);press('finish');press('take');
  assert.equal(game.pack().items.find(i=>i.k==='cod').mm,fish[0].mm);
  press('station:cuttingBoard');press('item:bread');press('start');time(2);
  tap(50);press('finish');press('drawer');press('mix:friedCod');time(2);
  tap(50);press('finish');press('take');
  assert.deepEqual(s.cookbook,['friedCod','codBurger']);
  assert.equal(game.pack().items.find(i=>i.dish).dish.recipe,'codBurger');
  assert(game.award({squid:1},{},false,Fish.roll(()=>.5,'squid')));
  assert(game.award({flour:1,cookingOil:1,breadCrumbs:1}));ui.render();
  press('item:squid');press('start');time(2);
  for(const x of [34,42,50,58,66])tap(x);
  press('finish');press('drawer');press('mix:flour');
  assert.match(panel.html,/还需要面包糠/);
  view.surface.ondrop({preventDefault(){},dataTransfer:{getData:()=> 'mix:breadCrumbs'}});
  tap(50);tap(50);assert.equal(Kitchen.result(s.kitchen),'breadedSquid');
  press('take:pot');press('item:cookingOil');press('start');
  assert.doesNotMatch(panel.html,/鱼排|搅拌/);
  press('fire:2');time(19);press('finish');
  assert.equal(Kitchen.result(s.kitchen),'friedSquid');
  press('take');
  assert.deepEqual(s.cookbook,['friedCod','codBurger','friedSquid']);
  assert.equal(s.bag.breadCrumbs,0)
});

test('spices can be dragged, deselected and added to an open pot without changing the recipe',()=>{
  const game=Game.create(document.createElement('canvas')),s=game.own;
  const pot={kind:'pot',x:0,z:0,y:0,built:true};
  s.objects=[pot,{...pot,kind:'stove'}];game.changed(true);
  assert(game.award({tomatoSlices:1,cutNoodles:1,scallion:1,clove:1,garlic:1,starAnise:1}));
  const main={},canvas=document.createElement('canvas');
  Object.assign(canvas,{clientWidth:480,clientHeight:320});
  const panel={querySelectorAll(){return []},querySelector(key){
    return {canvas,'.cook-main':main}[key]
  }};
  const ui=KitchenUI(game,panel,pot,true);
  function press(cook){
    assert(panel.innerHTML.includes('data-cook="'+cook+'"'),cook);
    main.onclick({target:{closest:()=>({dataset:{cook}})}})
  }
  ui.render();press('book');
  assert.match(panel.innerHTML,/推荐香料.*蒜 · 攻击力 \+1%/);
  press('station:pot');press('item:tomatoSlices');
  assert(!panel.innerHTML.includes('spice:'));
  press('item:cutNoodles');press('spice:clove');
  assert.match(panel.innerHTML,/没有额外属性/);
  press('spice:clove');
  canvas.ondrop({preventDefault(){},dataTransfer:{getData:()=> 'spice:scallion'}});
  assert.match(panel.innerHTML,/香料加成.*体力恢复 \+3%/);
  press('start');press('lid');
  assert.match(panel.innerHTML,/data-cook="seasoning"[^>]*disabled/);
  press('lid');press('seasoning');press('season:garlic');press('season:starAnise');
  assert.match(panel.innerHTML,/葱、蒜、八角/);
  press('fire:2');for(let n=0;n<32;n++)ui.update(.25);
  press('finish');
  assert.match(panel.innerHTML,/生命上限 \+12.*体力恢复 \+3%.*攻击力 \+1%/);
  press('take');
  assert.deepEqual(s.pack.items.find(i=>i.dish).dish,{recipe:'tomatoNoodles',score:14,spices:['scallion','garlic','starAnise']});
  assert.equal(s.bag.clove,1);assert.equal(s.bag.garlic,0)
});

test('the ladle follows a continuous drag from cold mixing through a separate hot simmer',()=>{
  const game=Game.create(document.createElement('canvas')),s=game.own;
  const pot={kind:'pot',x:0,z:0,y:0,built:true};
  s.objects=[pot,{...pot,kind:'stove'}];game.changed(true);
  assert(game.award({blueberry:1,honey:1}));
  const main={},stages={},finish={},surface=document.createElement('canvas');
  Object.assign(surface,{clientWidth:310,clientHeight:240,setPointerCapture(){}});
  const panel={querySelectorAll(){return []},querySelector(key){
    return {canvas:surface,'.cook-main':main,'.cook-stages':stages,'[data-cook="finish"]':finish}[key]
  }};
  const ui=KitchenUI(game,panel,pot,true);
  function press(cook){
    assert(panel.innerHTML.includes('data-cook="'+cook+'"'),cook);
    main.onclick({target:{closest:()=>({dataset:{cook}})}})
  }
  function circle(n){
    const cam=KitchenView.camera(surface.width,surface.height,'pot');
    const point=(type,i)=>{
      const [clientX,clientY]=cam.project(...spoon(i));
      surface['onpointer'+type]({pointerId:1,button:0,clientX,clientY,preventDefault(){}})
    };
    point('down',0);
    for(let i=1;i<=n;i++){point('move',i);ui.update(.1)}
    point('up',n)
  }
  ui.render();press('item:blueberry');press('item:honey');press('start');ui.update(.5);
  circle(35);
  assert(Math.abs(s.kitchen.progress-3.5)<.001);
  assert(!s.kitchen.done);
  assert(!finish.disabled);
  press('finish');ui.update(.5);
  assert.equal(Kitchen.step(s.kitchen),'boil');
  press('fire:2');circle(80);
  assert.doesNotMatch(panel.innerHTML,/cook-heat|金色区|评分|品质|稀有|普通|优良|\d+ 分|\d+%|\d+ 圈/);
  assert(Math.abs(s.kitchen.turns-8)<.001);
  assert(!s.kitchen.done);
  press('finish');
  assert.match(panel.innerHTML,/料理评分.*100 分.*稀有/);
  press('take');
  assert.deepEqual(s.pack.items.find(i=>i.k==='dish').dish,{recipe:'blueberryJam',quality:2,score:100})
});

test('the brush follows the pointer and the pot can be displayed open, covered or off its burner',()=>{
  const toast={station:'cuttingBoard',inputs:['breadSlices','strawberryJam'],progress:0,heat:0};
  const marks=[[34,44],[50,44],[66,44]],pointer={x:66,y:44,down:true};
  const untouched=draw(toast,{pointer}),stroke=draw(toast,{pointer,marks});
  assert(!stroke.equals(untouched));
  const pot={station:'pot',inputs:['tomatoBase'],heat:68,fire:3,lid:false,progress:0};
  const open=draw(pot);
  assert(!open.equals(draw(pot,{time:2})));
  assert(!open.equals(draw(pot,{lid:true})));
  assert(!draw(null,{station:'stove'}).equals(draw(null,{station:'pot',supported:false})))
});
