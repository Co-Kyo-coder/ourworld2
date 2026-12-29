'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fixture=require('./canvas-fixture.cjs');
fixture();
require('../src/kitchen-food.js');
require('../src/kitchen-view.js');

// Compare only the contents of the appliance, keeping hands and the camera
// fixed. The presentation of loose slices changes when they are laid flat.
const canvas=fixture.captureCanvas('canvas');
canvas.width=290;canvas.height=185;
const g=Game.create(document.createElement('canvas'));
const facility={kind:'cuttingBoard',x:-2,z:1,y:0,built:true};
g.own.objects=[facility];g.changed(true);
function draw(inputs,station='cuttingBoard',extra={}){
  KitchenView.draw(canvas,{world:g.w,facility,station,batch:{inputs},time:.42,...extra});
  return canvas.rgba
}

test('reusing prepared ingredients preserves their appearance across station handoffs',()=>{
  for(const p of Cooking.processes){
    if(!Object.hasOwn(Cooking.intermediates,p.output))continue;
    const batch={inputs:p.inputs,cuts:p.tool==='cut'?[39,50,61]:undefined};
    const finished=draw(p.inputs,p.station,{batch,tool:p.tool,done:true});
    const next=draw([p.output],p.station);
    if(p.tool==='cut'&&!Cooking.isSheet(p.inputs[0])){
      const whole=draw(p.inputs,p.station);
      assert(!whole.equals(finished)&&!whole.equals(next),p.output)
    }else assert(finished.equals(next),p.output)
  }
});

test('finishing early settles the food from its current shape, even during the first rolling pass',()=>{
  for(const {inputs,station,tool,output} of Cooking.processes){
    if(!Kitchen.manual(tool)||inputs.includes('flour'))continue;
    const progress=tool==='roll'||tool==='stir'?.35:1;
    const thickness=tool==='roll'?Kitchen.rollThickness(progress):undefined;
    const frame=(transition,done)=>draw(inputs,station,{
      tool,batch:{inputs,progress,thickness:done?thickness:undefined},transition,done
    });
    const before=frame(1,false),during=frame(.5,true),finished=frame(1,true);
    assert(before.equals(frame(0,true)),output+' release');
    assert(!before.equals(during)&&!during.equals(finished),output+' settling');
    if(Object.hasOwn(Cooking.intermediates,output)){
      const stored={inputs:[output],thickness};
      assert(finished.equals(draw(stored.inputs,station,{batch:stored})),output+' collected')
    }
  }
});

test('unlimited gestures keep moving the food without pushing the layers through the board',()=>{
  for(const {inputs,station,tool,output} of Cooking.processes){
    if(!Kitchen.manual(tool)||inputs.includes('flour'))continue;
    const frame=(progress,extra={})=>{
      const batch={inputs,progress};
      if(tool==='roll'&&extra.done)batch.thickness=Kitchen.rollThickness(progress);
      return draw(inputs,station,{batch,tool,...extra})
    };
    const action=tool==='stir'?{swirl:.55}:tool==='layer'||tool==='spread'?{transition:.5}:{stroke:.5};
    assert(!frame(200).equals(frame(200,action)),output+' motion');
    assert(frame(200,{done:true}).equals(frame(7,{done:true})),output+' final pose');
    if(tool==='stir')assert(frame(0,{stroke:1.25}).equals(frame(1.25)),output+' uninterrupted stirring');
    if(tool==='layer'){
      const {point}=KitchenView.camera(640,450,station);
      KitchenFood.draw({box(x,y,z,w,h,d){assert(y>=0&&y+h<.35)}},
        {station,tool,point,batch:{inputs,progress:200},transition:.5})
    }
  }
});

test('flour and the chosen jug or egg appear independently on the board in either order',()=>{
  const dry=draw(['flour']);
  for(const key of ['waterJug','egg']){
    const inputs=['flour',key],pair=draw(inputs);
    assert(!pair.equals(dry)&&!pair.equals(draw([key])));
    assert(pair.equals(draw([key,'flour'])));
    for(const added of inputs){
      assert(!pair.equals(draw(inputs,'cuttingBoard',{added,transition:.45})))
    }
    assert(dry.equals(draw(inputs,'cuttingBoard',{tool:'knead',prep:{item:key,amount:0}})))
  }
  assert(!draw(['flour','waterJug']).equals(draw(['flour','egg'])))
});

test('the water in the flour well survives putting the jug down, storage and the start of kneading',()=>{
  const board='cuttingBoard',inputs=['flour','waterJug'],tool='knead';
  const pour=amount=>draw(inputs,board,{tool,prep:{item:'waterJug',amount}});
  const knead=(waterLevel,progress,done=false)=>draw(['wetFlour'],board,{
    tool,done,batch:{inputs:['wetFlour'],waterLevel,progress}
  });
  const samples=[];
  for(const waterLevel of [15,60,100,140,200]){
    const pouring=pour(waterLevel/100);
    assert(!samples.some(img=>img.equals(pouring)),waterLevel);
    samples.push(pouring);
    assert(pouring.equals(draw(inputs,board,{tool,done:true,batch:{inputs,waterLevel}})));
    assert(pouring.equals(draw(['wetFlour'],board,{batch:{inputs:['wetFlour'],waterLevel}})));
    assert(pouring.equals(knead(waterLevel,0)));
    assert(knead(waterLevel,3,true).equals(draw(['dough'])))
  }
  assert(pour(1).equals(draw(['wetFlour'])));
  assert(pour(2).equals(pour(20)));
  assert(!knead(20,1).equals(knead(100,1)));
  assert(!knead(100,1).equals(knead(180,1)))
});

test('rolling gradually thins the sheet until the player stops, preserving each size for cutting and filling',()=>{
  for(const [key,sheet] of [['dough','doughSheet'],['eggDough','eggSheet']]){
    const inputs=[key];
    const roll=(progress,stroke,y=55)=>draw(inputs,'cuttingBoard',{
      batch:{inputs,progress},tool:'roll',stroke,pointer:{x:50,y,down:true}
    });
    assert(roll(0,0).equals(draw(inputs)));
    for(let i=0;i<6;i++){
      assert(!roll(i,.5).equals(roll(i,0)));
      assert(!roll(i,.5,45).equals(roll(i,.5,65)));
      assert(roll(i,1).equals(roll(i+1,0)))
    }
    const sizes=[];
    for(const [progress,settled,thickness] of [[1.25,2,3],[3.25,4,2],[5.25,6,1]]){
      const batch={inputs:[sheet],thickness};
      const stored=draw([sheet],'cuttingBoard',{batch});
      const finish=transition=>draw(inputs,'cuttingBoard',{
        tool:'roll',done:true,transition,batch:{inputs,progress,thickness}
      });
      assert(roll(progress,0).equals(finish(0)));
      assert(stored.equals(finish(1)));
      assert(stored.equals(roll(settled,0)));
      assert(stored.equals(draw([sheet],'cuttingBoard',{batch,tool:'cut'})));
      const cut=draw([sheet],'cuttingBoard',{tool:'cut',batch:{...batch,cuts:[50]}});
      const fill=done=>draw([sheet,'butter'],'cuttingBoard',{
        tool:'fill',batch:{...batch,inputs:[sheet,'butter'],progress:done?0:2},done
      });
      const filling=fill(false);
      assert(fill(true).equals(draw(['butterDough'],'cuttingBoard',{batch:{inputs:['butterDough'],thickness}})));
      for(const prev of sizes){
        assert(!stored.equals(prev.stored)&&!cut.equals(prev.cut)&&!filling.equals(prev.filling))
      }
      sizes.push({stored,cut,filling})
    }
    assert(draw([sheet]).equals(sizes[1].stored))
  }
  assert(!draw(['doughSheet']).equals(draw(['eggSheet'])))
});

test('the pin makes contact with the compressed sheet at different heights and reaches',()=>{
  const {point}=KitchenView.camera(640,450,'cuttingBoard');
  for(const y of [38,53,68]){
    let last=Infinity;
    for(const progress of [1,2,3,4,5]){
      const frame={point,pointer:{x:50,y,down:true},station:'cuttingBoard',tool:'roll',
        batch:{inputs:['dough'],progress},stroke:.5};
      const [,surface,z]=KitchenFood.rollContact(frame);
      assert(surface<last&&surface>0);last=surface;
      let contact=false;
      KitchenFood.draw({box(){},face(corners){
        if(corners.some(p=>Math.abs(p[2]-z)<1e-8&&Math.abs(p[1]-surface)<1e-8))contact=true
      }},frame);
      assert(contact)
    }
  }
});

test('cheese and butter stay beside the rolled sheet until picked up, then travel with the hands',()=>{
  const board='cuttingBoard',inputs=['eggSheet','cheese','butter'];
  const fill=(progress,extra={})=>draw(inputs,board,{tool:'fill',batch:{inputs,progress},...extra});
  const ready=fill(0),bare=draw(['eggSheet']);
  assert(ready.equals(draw([...inputs].reverse())));
  assert(!ready.equals(draw(['eggSheet','cheese'])));
  assert(!ready.equals(draw(['eggSheet','butter'])));
  // The middle of the board is still the exact rolled sheet mesh.
  for(let y=30;y<135;y++){
    const a=4*(y*canvas.width+105),b=a+4*80;
    assert(bare.subarray(a,b).equals(ready.subarray(a,b)))
  }
  for(const [progress,grab,x] of [[0,'butter',36],[1,'cheese',64]]){
    const release={grab,stroke:.67,pointer:{x,y:54,down:true}};
    const held=fill(progress,release),placed=fill(progress+1);
    assert(!held.equals(fill(progress))&&!held.equals(placed),grab);
    assert(held.equals(fill(progress+1,{release,transition:0})),grab);
    assert(placed.equals(fill(progress+1,{release,transition:1})),grab)
  }
});

test('either flap can fold first on cheese or butter parcels and their sealed tops are distinct',()=>{
  for(const ingredient of ['cheese','butter']){
    const inputs=['doughSheet',ingredient];
    const fold=(side,progress,extra={})=>draw(inputs,'cuttingBoard',{
      batch:{inputs,progress,fold:progress>=3?side:undefined},tool:'fill',done:progress===4,...extra
    });
    assert(!fold(-1,3).equals(fold(1,3)));
    for(const side of [-1,1]){
      const release={grab:'fold',side,stroke:.56,pointer:{x:50+side*12,y:55,down:true}};
      const held=fold(side,2,release);
      assert(!held.equals(fold(side,2))&&!held.equals(fold(side,3)));
      assert(held.equals(fold(side,3,{release,transition:0})));
      assert(fold(side,4).equals(draw([ingredient+'Dough'])))
    }
  }
  assert(!draw(['butterDough']).equals(draw(['cheeseDough'])))
});

test('the apple slices land on the pastry and either side can fold into the lattice first',()=>{
  const inputs=['eggSheet','appleSlices'];
  const fill=(progress,side,extra={})=>draw(inputs,'cuttingBoard',{
    tool:'fill',batch:{inputs,progress,fold:progress>=3?side:undefined},done:progress===4,...extra
  });
  const start=fill(0),picked={grab:'appleSlices',stroke:.8,pointer:{x:55,y:54,down:true}};
  assert(start.equals(draw([...inputs].reverse())));
  assert(start.equals(fill(0,1,{...picked,stroke:0})));
  const held=fill(0,1,picked);
  assert(!held.equals(start)&&!held.equals(fill(2)));
  assert(held.equals(fill(2,1,{release:picked,transition:0})));
  assert(fill(2).equals(fill(2,1,{release:picked,transition:1})));
  assert(!fill(3,1).equals(fill(3,-1)));
  for(const side of [-1,1]){
    for(const stage of [2,3]){
      const action={grab:'fold',side:stage===2?side:-side,stroke:.5};
      const half=fill(stage,side,action);
      assert(!half.equals(fill(stage,side))&&!half.equals(fill(stage+1,side)));
      assert(half.equals(fill(stage+1,side,{release:action,transition:0})))
    }
    assert(fill(4,side).equals(draw(['rawApplePie'])))
  }
});

test('pie and bread crusts keep the sheet thickness through shaping, storage and browning',()=>{
  for(const [filling,id] of [['appleSlices','rawApplePie'],['butter','butterDough'],['cheese','cheeseDough']]){
    const sizes=[];
    for(const thickness of [1,2,3]){
      const inputs=['doughSheet',filling],batch={inputs:[id],thickness};
      const shaped=draw(inputs,'cuttingBoard',{tool:'fill',done:true,batch:{inputs,thickness}});
      assert(shaped.equals(draw([id],'cuttingBoard',{batch})),id);
      const oven=heat=>draw([id],'oven',{tool:'bake',viewPitch:.32,batch:{...batch,heat}});
      const raw=oven(0),warming=oven(35),browned=oven(72);
      assert(!raw.equals(warming)&&!warming.equals(browned),id);
      for(const prev of sizes){
        assert(!shaped.equals(prev.shaped)&&!raw.equals(prev.raw)&&!browned.equals(prev.browned),id)
      }
      sizes.push({shaped,raw,browned})
    }
  }
});

test('the latest cut opens at the clicked position and every width survives putting down the knife',()=>{
  for(const key of ['tomato','appleFruit','bread','porkChop','doughSheet','eggSheet','cod','squid','goldenTuna']){
    const inputs=[key];
    const cut=(cuts,transition=1,done=false)=>draw(inputs,'cuttingBoard',{
      batch:{inputs,progress:done?0:cuts.length,cuts},tool:'cut',done,transition
    });
    const first=[59,42],all=[...first,49];
    assert(!cut([41]).equals(cut([58])),key);
    assert(cut(first).equals(cut(all,0)),key);
    assert(!cut(all,.5).equals(cut(all,0)),key);
    assert(!cut(all,.5).equals(cut(all,1)),key);
    assert(cut(all).equals(cut([42,49,59])),key);
    assert(cut(all).equals(cut(all,0,true)),key);
    assert(!cut(all,1,true).equals(cut([39,51,61],1,true)),key);
    assert(!cut(all,.5,true).equals(cut(all,1,true)),key)
  }
});

test('closely cut food stays visible and a repeated stroke leaves the existing seam open',()=>{
  for(const key of ['bread','tomato','doughSheet','squid']){
    const inputs=[key],r=key==='tomato'?14:22;
    const cuts=Array.from({length:20*r-1},(_,i)=>50-r+(i+1)/10);
    const frame=(cuts,transition,done=false)=>draw(inputs,'cuttingBoard',{
      batch:{inputs,progress:done?0:cuts.length,cuts},tool:'cut',done,transition
    });
    const repeated=[...cuts,cuts[0]];
    const cut=frame(cuts,1);
    assert(!cut.equals(draw([])),key);
    assert(cut.equals(frame(repeated,.35)),key);
    assert(frame(cuts,1,true).equals(frame(repeated,1,true)),key)
  }
});

test('evenly spaced wide, medium and fine cuts retain their ribbon width when put back on the board',()=>{
  const inputs=['doughSheet'],images=[];
  for(const [count,id] of [[2,'wideStrips'],[4,'cutNoodles'],[8,'fineStrips']]){
    const cuts=Array.from({length:count-1},(_,i)=>28+44*(i+1)/count);
    const batch={inputs,cuts,progress:0,done:true};
    assert.equal(Kitchen.cutInfo(batch).output,id);
    const finished=draw(inputs,'cuttingBoard',{tool:'cut',done:true,batch});
    assert(finished.equals(draw([id])),id);
    assert(images.every(img=>!img.equals(finished)),id);
    images.push(finished)
  }
});

test('pot inputs can be added in either order',()=>{
  const ingredients=['tomatoSlices','cutNoodles'];
  const pot=draw(ingredients,'pot');
  assert(pot.equals(draw([...ingredients].reverse(),'pot')));
  for(const added of ingredients){
    assert(!pot.equals(draw([added],'pot')));
    assert(!pot.equals(draw(ingredients,'pot',{added,transition:.45})))
  }
});

test('flour and crumbs go on separately at the board, then only the coated seafood and oil enter the pot',()=>{
  function checkIngredients(station,inputs){
    for(let mask=1;mask<2**inputs.length;mask++){
      const subset=inputs.filter((_,i)=>mask&(1<<i));
      const ready=draw(subset,station);
      assert(ready.equals(draw([...subset].reverse(),station)),subset.join(' '));
      for(const added of subset){
        assert(!ready.equals(draw(subset.filter(k=>k!==added),station)),added);
        assert(!ready.equals(draw(subset,station,{added,transition:.3})),added)
      }
    }
  }
  for(const {inputs,output,tool,station} of Cooking.processes.filter(p=>p.tool==='coat')){
    checkIngredients(station,inputs);
    const steps=inputs.includes('breadCrumbs')?2:1;
    const coat=(progress,transition=1)=>draw(inputs,station,{
      tool,done:progress===steps,transition,batch:{inputs,progress}
    });
    assert(coat(0).equals(draw(inputs)));
    for(let i=1;i<=steps;i++){
      assert(coat(i,0).equals(coat(i-1)),output);
      assert(!coat(i,.5).equals(coat(i-1))&&!coat(i,.5).equals(coat(i)),output);
      assert(!coat(i).equals(coat(i-1)),output)
    }
    assert(coat(steps).equals(draw([output])),output);
    const pan=[output,'cookingOil'];
    checkIngredients('pot',pan);
    const fry=heat=>draw(pan,'pot',{tool:'fry',batch:{inputs:pan,heat}});
    assert(draw(pan,'pot').equals(fry(0)));
    assert(!fry(0).equals(fry(36))&&!fry(36).equals(fry(78)),output)
  }
  assert(!draw(['flouredCod','cookingOil'],'pot').equals(draw(['breadedCod','cookingOil'],'pot')));
  assert(!draw(['friedSquid']).equals(draw(['grilledSquid'])))
});

// Sample the food colours directly so changing the camera, flame, or
// animation phase alone cannot make an underdone meal look ready in a test.
function heatedFood({station,inputs,tool,output},heat,fire=0){
  const boxes=[],faces=[];
  const mesh={box(x,y,z,w,h,d,c){boxes.push({y,c})},face(points,c){faces.push(c)}};
  const point=(x,z)=>[(x-50)*.0132,0,(z-55)*.01];
  KitchenFood.draw(mesh,{station,tool,output,point,time:.42,fire,batch:{inputs,heat}});
  return {boxes,colors:tool==='boil'?[faces[0]]:boxes.map(b=>b.c)}
}
test('crusts and broths reach serving colour before darkening, while dry bread needs extra heat',()=>{
  const brightness=colors=>colors.reduce((total,c)=>
    total+[1,3,5].reduce((v,i)=>v+parseInt(c.slice(i,i+2),16),0),0)/colors.length;
  for(const p of Cooking.processes){
    if(!Kitchen.heating(p.tool))continue;
    const colors=heat=>heatedFood(p,heat).colors;
    if(p.output==='dryBread'){
      assert(brightness(colors(91))<.8*brightness(colors(90)),p.inputs[0]);
      continue
    }
    const [warm,early,ready,late,burnt]=[54,65,75,82,96].map(colors);
    assert.notDeepEqual(warm,early,p.output);
    assert.notDeepEqual(early,ready,p.output);
    assert.deepEqual(ready,late,p.output);
    assert.notDeepEqual(late,burnt,p.output);
    if(p.tool!=='boil')assert(brightness(burnt)<brightness(ready),p.output)
  }
});

test('the simmer becomes a rolling boil with more bubbles and rising steam',()=>{
  const soup=Cooking.processes.find(p=>p.output==='tomatoSoup');
  const effects=heat=>heatedFood(soup,heat,2).boxes.slice(heatedFood(soup,heat).boxes.length);
  const warm=effects(52),ready=effects(76);
  for(const pick of [b=>b.y<0,b=>b.y>0]){
    assert(ready.filter(pick).length>warm.filter(pick).length)
  }
});

test('apple slices break down in honey, simmer into jam and leave a distinct toast topping',()=>{
  const inputs=['appleSlices','honey'];
  const stir=(progress,extra={})=>draw(inputs,'pot',{tool:'stir',batch:{inputs,progress},...extra});
  assert(stir(0).equals(draw([...inputs].reverse(),'pot')));
  for(const added of inputs)assert(!stir(0).equals(stir(0,{added,transition:.3})));
  assert(!stir(0).equals(stir(.7))&&!stir(.7).equals(stir(2)));
  const simmer=heat=>draw(['appleMash'],'pot',{tool:'boil',batch:{inputs:['appleMash'],heat}});
  assert(stir(.7,{done:true}).equals(simmer(0)));
  assert(!simmer(0).equals(simmer(35))&&!simmer(35).equals(simmer(72)));
  const toast=(jam,progress,extra={})=>draw(['breadSlices',jam],'cuttingBoard',{
    tool:'spread',batch:{inputs:['breadSlices',jam],progress},...extra
  });
  assert(!toast('appleJam',0).equals(toast('appleJam',.5)));
  assert(!toast('appleJam',1,{done:true}).equals(toast('strawberryJam',1,{done:true})))
});

test('layering apples preserves the custard dish, then the fruit rises with the baked pudding',()=>{
  const inputs=['puddingMix','appleSlices'],station='cuttingBoard';
  const layer=(progress,transition=1)=>draw(inputs,station,{tool:'layer',batch:{inputs,progress},transition});
  assert(layer(0).equals(draw([...inputs].reverse())));
  assert(!layer(0).equals(draw(['puddingMix'])));
  for(const n of [1,2,3,10]){
    assert(layer(n,0).equals(layer(n-1)));
    assert(!layer(n,.5).equals(layer(n,1)))
  }
  const boxes=heat=>{
    const list=[];
    KitchenFood.draw({box(...box){list.push(box)}},
      {station:'oven',tool:'bake',batch:{inputs:['applePuddingMix'],heat}});
    return list
  };
  const raw=boxes(0),half=boxes(34),cooked=boxes(72);
  const {dish,base}=ItemModels.applePuddingParts,fruit=dish.length+base.length;
  assert.deepEqual(raw.slice(0,dish.length),cooked.slice(0,dish.length));
  assert(raw[fruit][1]<half[fruit][1]&&half[fruit][1]<cooked[fruit][1]);
  assert.notEqual(raw[fruit][6],cooked[fruit][6])
});

test('pork browns from the same raw chop and its apple topping survives both handoffs',()=>{
  const frame=(key,heat)=>{
    const list=[],station=heat==null?'cuttingBoard':'oven';
    KitchenFood.draw({box(...box){list.push(box)}},
      {station,tool:station==='oven'?'bake':undefined,batch:{inputs:[key],heat}});
    return list
  };
  for(const [raw,cooked] of [['porkChop','roastPork'],['applePorkPrep','applePork']]){
    const cold=frame(raw,0),warm=frame(raw,38),hot=frame(raw,75);
    assert.deepEqual(cold,frame(raw));
    assert.deepEqual(hot,frame(cooked));
    assert(cold[0][3]>warm[0][3]&&warm[0][3]>hot[0][3]);
    assert.equal(new Set([cold[0][6],warm[0][6],hot[0][6]]).size,3);
    assert.deepEqual(cold.slice(0,ItemModels.applePorkParts.base.length),frame('porkChop'))
  }
  const inputs=['porkChop','appleSlices'];
  const layer=(progress,transition)=>draw(inputs,'cuttingBoard',{tool:'layer',batch:{inputs,progress},transition});
  assert(layer(0).equals(draw([...inputs].reverse())));
  assert(layer(0).equals(layer(1,0)));
  assert(!layer(1,.5).equals(layer(1))&&!layer(1).equals(layer(2)))
});

test('a roast chop can stand alone or be sandwiched between two moving slices',()=>{
  const inputs=['breadSlices','roastPork'];
  const layer=(progress,transition=1,done=false)=>draw(inputs,'cuttingBoard',
    {tool:'layer',batch:{inputs,progress},transition,done});
  assert(layer(0).equals(draw([...inputs].reverse())));
  assert(!layer(0).equals(draw(['roastPork'])));
  for(const n of [1,2,4]){
    assert(layer(n,0).equals(layer(n-1)));
    assert(!layer(n,.5).equals(layer(n)));
    assert(layer(n,1,true).equals(draw(['porkSandwich'])))
  }
});

test('pork curls and loses its raw colour as tomatoes melt around any cut of noodles',()=>{
  for(const key of ['cutNoodles','fineStrips','wideStrips']){
    const inputs=[key,'tomatoSlices','porkSlices'];
    const noodlePot=heat=>draw(inputs,'pot',{batch:{inputs,heat},tool:'boil'});
    assert(noodlePot(0).equals(draw([...inputs].reverse(),'pot')));
    assert(!noodlePot(0).equals(draw(inputs.slice(0,2),'pot')));
    assert(!noodlePot(0).equals(noodlePot(37))&&!noodlePot(37).equals(noodlePot(75)))
  }
  const colors=heat=>{
    const result=[];
    KitchenFood.draw({box(x,y,z,w,h,d,c){result.push(c)},face(){}},
      {station:'pot',batch:{inputs:['porkSlices','tomatoSlices'],heat}});
    return result
  };
  const pink=ItemModels.ingredientRig('porkSlices').palette.carmine;
  const raw=colors(0),cooked=colors(75);
  assert(raw.includes(pink)&&!cooked.includes(pink));
  assert(raw.length>cooked.length);
  assert(!draw(['tomatoPorkNoodles']).equals(draw(['tomatoNoodles'])))
});

test('each spice is visible on seasoned meals during preparation, cooking and serving',()=>{
  for(const {inputs,output,station,tool} of Cooking.processes){
    if(!Cooking.canSeason(output))continue;
    for(const phase of ['ready','active','done']){
      const frame=spices=>draw(inputs,station,{
        batch:{inputs,spices,progress:phase==='active'?1:0,heat:phase==='ready'?0:73},
        tool:phase==='ready'?undefined:tool,done:phase==='done'
      });
      assert(frame().equals(frame([])),output+' unseasoned');
      const all=frame(Cooking.spices);
      for(const key of Cooking.spices){
        assert(!all.equals(frame(Cooking.spices.filter(k=>k!==key))),[output,phase,key].join(' '))
      }
    }
  }
});

test('seasoning falls onto the food and a covered pot hides every garnish',()=>{
  const inputs=['cutNoodles','tomatoSlices'];
  const frame=(spices,extra)=>draw(inputs,'pot',{batch:{inputs,spices},tool:'boil',...extra});
  const distinct=[];
  for(const key of Cooking.spices){
    const settled=frame([key]);
    assert(!settled.equals(frame([key],{added:key,transition:.4})),key);
    assert(settled.equals(frame([key],{added:key,transition:1})),key);
    assert(!distinct.some(img=>img.equals(settled)),key);
    distinct.push(settled)
  }
  assert(frame(Cooking.spices,{lid:true}).equals(frame([],{lid:true})))
});
