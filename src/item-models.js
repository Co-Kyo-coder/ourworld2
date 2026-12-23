// Objects share the character renderer, so their faces, outlines and terrain
// occlusion stay consistent with the equipment in the player's hands.
window.ItemModels=(()=>{
  'use strict';
  const {PI,sin,cos,hypot,min,max}=Math;
  const palette={
    ink:'#20253c',navy:'#304360',slate:'#486383',steel:'#7593ab',mist:'#b3d1d6',ice:'#e4f6ef',white:'#fffef1',
    bark:'#663745',chestnut:'#964e36',timber:'#c67741',oak:'#e9a655',sand:'#ffcf81',cream:'#ffecaf',
    amber:'#e78b27',honey:'#ffbd30',gold:'#ffe45c',rose:'#992d46',scarlet:'#e64643',red:'#ff6b4f',blush:'#ffab85',
    pine:'#1b5052',moss:'#358258',leaf:'#76b945',lime:'#bad94f',mint:'#e7fa8b',deep:'#15516a',jade:'#148681',
    teal:'#24bca1',aqua:'#86f1c8',sea:'#2671a9',blue:'#3ca6da',sky:'#79e2ff',violet:'#593982',iris:'#9067dd',
    lilac:'#cfafff',pink:'#df5185',petal:'#ff9fc4'
  };
  // Each box has its base at y and its centre at x,z, as in Skins.drawRig.
  const pair=make=>[-1,1].flatMap(make);
  const band=(y,w,h,c,x=0,z=0)=>[
    [x,y,z,w,h,w*.6,c],[x,y,z,w*.6,h,w,c],[x,y,z,w*.83,h,w*.83,c]
  ];
  const disc=(y,z,w,d,c,x=0)=>[
    [x,y-w*.27,z,w,w*.54,d,c],[x,y-w*.5,z,w*.54,w,d,c],[x,y-w*.43,z,w*.86,w*.86,d,c]
  ];
  const parts={
    collector:[[0,0,0,6,4,4,'navy'],[-4,4,0,7,6,6,'amber'],[-7,4,-.1,2,6,6.5,'slate'],
      [-4,6,3,4,1,1,'ice'],[-3,10,0,4,1,3,'teal'],[1,4,0,3,6,6,'navy'],
      [4,5,0,3,4,4,'steel'],[6,5.5,0,2,3,3,'mist'],[8,6.3,0,2,1.4,1.4,'ice']],
    wood:[[0,1,0,16,4,7,'chestnut'],[0,0,0,16,6,5,'timber'],[0,6,0,16,1,3,'oak'],
      [-2,5,2.4,11,.6,1.2,'sand'],[2,1,3.5,9,.8,.4,'bark'],[3,3,3.5,8,.8,.5,'oak'],
      [-5,2.5,3.5,5,1,.6,'timber'],[3,5,-1.9,2.5,3,2.4,'chestnut'],[3,8,-1.9,2,.5,2,'sand'],
      ...pair(s=>[[s*8,1.5,0,.36,3.8,5.7,'oak'],[s*8,.6,0,.36,5.7,3.8,'oak'],
        [s*8.2,1.5,0,.25,3.8,3.8,'cream'],[s*8.38,2.5,0,.23,1.8,1.8,'timber']])],
    stone:[[-1,0,0,11,5,8,'slate'],[-1.5,1,.5,8,6,9,'steel'],[-2,6,0,5,2,6,'mist'],
      [-4,7,0,2,1.3,3,'ice'],[3,.2,1.6,5.6,4.5,7,'slate'],[4,4,1,3,1.5,4,'steel'],
      [-4,0,4,4,3,4,'mist'],[-4.7,2.6,4,1.9,.7,2,'ice'],[6,0,-3,2.7,2.8,3,'steel']],
    charcoal:[[1,0,-2,7,6,6,'ink'],[2,5,-2,4,2,4,'navy'],[-3,0,1,6,4,6,'navy'],[-3,3,0,4,3,4,'slate'],
      [-4,6,0,2,.35,2,'steel'],[2.5,0,2.4,5,3,4,'ink'],[2,2,2,3,2,3,'navy'],
      [2.2,2,4.4,1.2,.6,.3,'rose'],[3.3,1.1,4.4,.7,1.1,.3,'red'],[4.2,.7,4.4,1,.6,.3,'rose']],
    iron:[...[-1,1].flatMap((s,n)=>[[s*.65,n*1.55,0,14,1.25,8,'steel'],[s*.65,1.25+n*1.55,0,13.4,.3,7.6,'ice']]),
      [-4.4,3.1,0,1.1,.25,7.4,'mist'],[5,3.1,-2,1.2,.28,1.2,'slate'],[-5,3.1,2,1.2,.28,1.2,'slate']],
    sulfur:[[0,0,0,10,2,7,'chestnut'],[-1,1,-1,4,6,5,'honey'],[-1,6,-1,2,3,3,'gold'],
      [3,1,1,4,4.5,3,'amber'],[3.2,5.5,1,2,1,2,'cream'],[-4,1,1,3,4,3,'gold'],
      [-2,0,3,3,3,3,'amber'],[-2.2,3,3,2,.8,2,'honey'],[1,0,2.5,2,3.5,2,'gold']],
    wire:[[0,1.2,0,12,5.6,5.6,'bark'],...pair(s=>[[s*6,0,0,1.4,8,8,'steel'],
        [s*6,1,0,1.5,6,9.6,'mist'],[s*6,0,0,1.5,9,6,'mist'],[s*6.8,2,0,.4,4,4,'slate']]),
      ...Array.from({length:6},(_,i)=>[[i*1.75-4.38,.6,0,1.34,7.1,6,'chestnut'],
        [i*1.75-4.38,1.1,0,1.34,5.9,7,'timber'],[i*1.75-4.6,7,1,.7,.9,3,'oak']]).flat(),
      [3,0,4,1,1,4,'timber'],[5,0,6,5,1,1,'oak']],
    lacquer:[[0,0,0,11,1.5,9,'rose'],[-1,1.4,-.6,11,1.5,8.5,'scarlet'],[-1,2.9,-.6,10,.35,8,'blush'],
      [1.3,3,0,10,1.6,9,'red'],[4,3,4.7,4,2,1.8,'rose'],[-2,4,4.8,5,1,1.2,'scarlet'],
      [0,0,0,1.8,5,9.3,'oak'],[-.25,5,0,.65,.3,9.3,'cream'],[0,1.4,4.8,2.7,2.4,.4,'honey']],
    pelt:[[0,0,0,10,3,8,'chestnut'],[0,3,0,11,1.4,9,'timber'],...pair(s=>[[s*4,3,0,2,1.5,12,'oak'],[s*2,4,0,1,1,8,'bark']])],
    fang:[[2,0,0,7,3,6,'oak'],[1,3,0,6,4,5,'cream'],[0,7,0,4,2,4,'ice'],[-2,9,0,3,2,3,'cream'],[-4,11,0,2,1,2,'white']],
    plume:Array.from({length:10},(_,i)=>[[i-5,i,0,i<2?1:4,1.6,2,'mist'],[i-5,i,0,1,1.6,2.5,'white']]).flat(),
    carapace:[[0,0,0,11,3,9,'rose'],[0,2,0,13,2,7,'scarlet'],[0,4,0,9,2,7,'red'],[-2,6,0,3,.5,4,'blush']],
    scrap:[...pair(s=>[[s*3.55,1,0,2.3,7,3,'steel'],[0,4.5+s*3.5-1.15,0,5,2.3,3,'steel'],
       [s*5.2,3.4,0,2,2.2,3,'slate'],[0,4.5+s*5.3-1,0,2.2,2,3,'slate'],
       [s*3.3,2,1.55,.8,5,.3,'mist'],[0,4+s*3.3,1.55,5,1,.3,'mist'],
       ...pair(t=>[[s*4,3.5+t*4,0,2,2,2.9,'slate']])]),[3.3,0,3,8,1.3,1.3,'chestnut'],[6,0,3,2,2.6,2.5,'oak']],
    fiber:[...[-3,0,3].flatMap(x=>[[x,0,0,2,14,2,'slate'],[x,0,1,1.5,14,.7,'teal'],
      [x-.55,0,1.35,.72,14,.44,'ice'],[x,13.8,0,2,.5,2,'mist']]),
      [0,5,0,9,3,3.8,'amber'],[0,6.7,0,9.2,1,4,'gold'],[0,5.3,2.1,2.7,2.6,.6,'honey']]
  };
  parts.ironOre=[...parts.stone,...[[-1,7,1],[4,3,3],[-5,4,-1],[-2,3,4],[-1,4,-4]].flatMap(([x,y,z])=>[
    [x,y,z,3,2.8,3,'chestnut'],[x,y+1,z,2.5,2.4,2.6,'oak'],[x-.4,y+3.3,z,1.6,.4,1.7,'sand']])];
  for(const k of ['ingot','steel']){
    const bright=k==='steel';
    parts[k]=[[0,0,0,14,1.3,7,bright?'deep':'chestnut'],[0,1.3,0,14,.7,7,bright?'sky':'oak'],
      [0,2,0,13,1.8,6,'steel'],[0,3.8,0,12,1.2,5,'mist'],[0,4.8,0,11,.7,4,'ice'],
      [-4,5.5,0,1,.18,4,'white'],[2,5.5,0,3,.18,1.7,bright?'sea':'steel']]
  }

  // Fresh plants have stems with a different crown for each harvest.
  const leaves=pair(s=>[[2*s,1,0,4,1.6,2,'moss'],[3.7*s,2,0,3,1.7,2.4,'leaf'],[4.6*s,3.6,0,2.2,.65,1.5,'lime']]);
  const stalk=[[0,0,0,1.4,9,1.5,'moss'],...leaves];
  parts.snakeGrass=[...stalk,...pair(d=>[[d*1.2,8,0,2,3,1.4,'leaf'],[d*2.5,10,0,1.4,3,1.2,'lime'],
    [d*3.7,12,0,1.4,2,1.2,'mint'],[d*2.3,5,0,4,1,1.5,'jade'],[d*4,6,0,2,2,1.5,'teal']])];
  parts.herb=[...stalk,[0,5,0,2,2,2,'rose'],[0,6,0,5,3,2.5,'pink'],[0,8,0,8,2.5,3,'pink'],
    ...pair(s=>[[s*2.3,9,0,4,3,3.6,'pink'],[s*2.2,12,0,3,.7,2.8,'petal'],
      [s*3.3,9,1.8,1,2,.4,'petal']]),[-2.5,10,2,1,1,.4,'white']];
  parts.softWire=[...stalk,...[-1,0,1].flatMap(s=>{
    const x=3.6*s,y=s?6:9;
    return [[x/2,4,0,4.5,1.2,1.2,'jade'],[x,4,0,1,3,1,'pine'],...band(y-1,4,3,'mist',x),
      ...band(y+1,3.5,2.2,'ice',x),[x-.46,y+2,0,2,1.6,2,'white']]
  })];
  parts.turnip=[[.5,0,0,1.3,2,1.4,'mist'],...band(1.6,4,1.6,'mist'),...band(3,7,4.8,'ice'),
    ...band(5.4,7.4,2.3,'white'),...band(7.6,5,1,'ice'),[0,8.5,0,1.4,4,1.5,'leaf'],
    [.7,11,0,2.5,2,2,'lime'],...leaves.map(([x,y,...b])=>[x,y+7.2,...b])];

  // Consumables, cartridges, arrow bundles and their markings.
  for(const [k,shade,light,neck,w] of [
    ['poisonPotion','pine','lime',4,8],['elixir','scarlet','blush',4,9],['vigor','moss','lime',3,8],
    ['stoneSkin','slate','mist',5,10],['manaPotion','iris','lilac',3,9]
  ]){
    parts[k]=[...band(0,w-2,1,'ice'),...band(1,w,5,shade),...band(5.4,w,.9,light),
      ...band(6.3,w-2,1.7,'ice'),...band(8,neck,2,'sky'),...band(10,neck+1.6,1,'ice'),
      [0,11,0,neck,1.2,neck,'timber'],[0,12,0,neck+.6,1,neck+.6,'oak'],
      [-1.9,3,w*.5,1.1,3.1,.4,'white'],[.85,2,w*.5,.9,.94,.4,light],
      [0,9,0,neck+1,1,neck+1,'honey']]
  }
  parts.poisonPotion.push([0,2,4.1,1.4,2,.6,'lime'],...pair(d=>[ [d,3.8,4.1,1.3,1.5,.6,'mint'] ]));
  parts.stoneSkin.push([0,3,5,4,1.4,.6,'cream']);
  parts.manaPotion.push([1.2,3,4.6,2.7,.65,.6,'sky'],[1.2,2.1,4.6,.66,2.65,.6,'ice']);
  parts.med=[...band(0,7,1,'jade'),...band(1,9,6,'teal'),...band(7,7,1.4,'aqua'),...band(8.4,8,1.3,'timber'),
    ...band(9.7,8,.5,'sand'),...band(1.5,9.3,4.5,'cream'),[0,1.5,4.7,5,4.5,.4,'white'],
    [0,2,5,1.4,3.4,.3,'scarlet'],[0,3,5,3.4,1.4,.3,'scarlet']];
  parts.powder=[...band(0,9,5,'navy'),...band(5,7,2,'slate'),...band(7,5,1.2,'navy'),[0,8,0,4,3,4,'slate'],
    [0,9,0,5,1,5,'honey'],[0,11,0,6,1,5,'steel'],[0,12,0,4,1,3,'ink'],
    ...disc(3.6,4.6,4,.5,'ink'),[0,2,5,1,3,.35,'scarlet'],[0,3,5,3,1,.35,'scarlet'],[0,3,5.2,1,1,.4,'gold']];
  parts.ammo=[[-3.2,0,7],[0,-1,9],[3.2,0,7.5]].flatMap(([x,z,h])=>[
    [x,0,z,3,.9,3,'honey'],[x,1,z,2.65,h-3,2.65,'amber'],[x,h-2,z,2.9,1,2.9,'gold'],
    [x,h-1,z,2.45,2,2.45,'timber'],[x,h+1,z,1.4,1,1.4,'sand'],[x-.7,1,z+1.3,.6,h-3,.32,'gold']]);
  parts.shell=pair(s=>[...band(0,5,1,'gold',s*2.5),...band(1,4.7,2.7,'honey',s*2.5),
    ...band(3.7,4.4,7+s,'scarlet',s*2.5),...band(10.7+s,4.4,.8,'ink',s*2.5),
    [s*2.5-.6,4,2.2,.65,6+s,.3,'blush']]);
  for(const k of ['stoneArrow','ironArrow']){
    const hard=k==='ironArrow';
    parts[k]=pair(s=>[[s*2.4,0,0,1.2,14,1.25,'oak'],[s*2.4,1,0,3.4,3,1,hard?'jade':'moss'],
      [s*2.4,3,0,2.7,1.7,1,hard?'aqua':'lime'],[s*2.4,13,0,3.6,1.5,2,hard?'steel':'slate'],
      [s*2.4,14.5,0,2.5,1.6,1.7,hard?'mist':'steel'],[s*2.4,16,0,1.3,1.4,1.2,hard?'white':'mist']]);
    parts[k].push([0,7,0,6.4,1.6,1.6,'chestnut'],[0,8.6,0,6.5,.75,1.65,'sand']);
    parts[hard?'poisonIronArrow':'poisonStoneArrow']=parts[k].map(b=>b[1]>=14?[...b.slice(0,6),b[1]>=16?'mint':'lime']:b)
  }

  // Expedition supplies. The kit clasps, signal lights and arrow tips stay visible in hand.
  for(const [k,body,lid] of [['traumaKit','pine','moss'],['repairKit','navy','amber']]){
    parts[k]=[[0,0,0,13,8,6,body],[0,6,0,13.5,2.5,6.5,lid],[0,10,0,6,1,1,'steel'],
      ...pair(d=>[[d*2.6,8,0,1,2,1,'steel'],[d*4.8,5,3.4,1,2,1,'sand']])];
  }
  parts.traumaKit.push([0,1,3.4,2,6,.6,'white'],[0,3,3.5,6,2,.6,'white']);
  parts.repairKit.push([0,1,3.4,1.6,5,.6,'mist'],...pair(d=>[[d,4,3.4,1.2,2,.8,'ice']]));
  parts.stimulant=[...band(0,5,1,'steel'),...band(1,6,7,'moss'),...band(3,6.3,3,'lime'),...band(8,4,2,'mist'),...band(10,4,1,'gold'),[0,2,3.3,1,4,.5,'white']];
  parts.adrenaline=[[0,0,0,.7,5,.7,'steel'],...band(4,3,1,'mist'),...band(5,4,6,'scarlet'),...band(10,4,2,'ice'),[0,12,0,7,1,3,'steel'],[0,13,0,2,3,2,'mist'],[0,16,0,5,1,3,'red'],[-1,5,2,.7,5,.4,'white']];
  parts.armorRound=parts.ammo.map(b=>[...b.slice(0,6),({timber:'navy',sand:'sky',gold:'scarlet'})[b[6]]||b[6]]);
  parts.blastArrow=[...parts.ironArrow,...pair(d=>[[d*2.4,11,0,3,4,3,'scarlet'],[d*2.4,13,0,3.2,1,3.2,'gold']])];
  parts.flare=[...band(0,4,3,'navy'),...band(3,4,7,'scarlet'),...band(5,4.2,2,'cream'),...band(10,5,2,'amber'),[0,12,0,3,3,3,'gold'],[.6,15,0,1,2,1,'cream']];
  parts.beacon=[...band(0,10,2,'navy'),...band(2,8,2,'steel'),...band(4,4,6,'honey'),...band(10,6,3,'teal'),...band(13,4,1,'aqua'),[0,10,3,2,2,.4,'white']];
  parts.balloon=[[0,0,0,7,4,6,'oak'],[0,0,0,2,4.3,6.5,'cream'],...pair(d=>[[d*2.6,4,0,.65,5,.65,'sand']]),...band(8,8,2,'rose'),...band(10,12,6,'scarlet'),...band(16,9,2,'red'),[0,10,0,3,6.2,12.2,'sand'],[-3,13,5,2,2,1,'white']];
  // Book bindings, stamped scrolls and rolled plans. The miniature schematic
  // matches the object unlocked by each individual diagram.
  function journal(c){
    return [[0,0,0,10,13,3.6,c],[.35,.5,0,9.5,12,2.65,'cream'],[-4.5,0,0,1.7,13,4,'chestnut'],
      [-4.5,1,0,1.9,1.2,4.2,'honey'],[-4.5,10.8,0,1.9,1.2,4.2,'honey'],
      [0,1.1,1.9,7,10.8,.34,'oak'],[0,1.55,2,6.2,10,.4,c],[2,-1,0,1.6,3,.5,'scarlet']]
  }
  parts.book=[...journal('jade'),[0,6,2.3,4,3,.4,'cream'],[0,7.4,2.6,3,.5,.3,'chestnut'],[0,4,2.3,3,.7,.4,'gold']];
  parts.blueprint=[...journal('scarlet'),[0,4,2.3,5,1,.4,'gold'],[0,6,2.3,1,4,.4,'cream'],[0,4,2.7,1,1,.4,'white'],[0,10,2.3,5,.6,.4,'cream']];
  parts.blastPlan=[...journal('slate'),[0,4,2.3,5,4,.4,'mist'],[0,4,2.6,3,2.5,.4,'amber'],[0,4,2.9,1,1.5,.4,'gold'],[-1,8,2.3,2,2,.4,'steel']];
  parts.weatherLog=[...journal('deep'),...disc(7,2.2,5,.8,'honey'),...disc(7,2.6,4,.5,'blue'),
    [0,4,3,1,6,.4,'white'],[0,6.5,3,5,1,.4,'white'],[0,6.5,3.3,1,1,.5,'red'],[4,3,0,3,2,4.3,'oak']];
  parts.portLog=[...journal('blue'),[0,5,2.5,8,2,.4,'gold']];
  parts.quarantineLog=[...journal('slate'),[0,5,2.5,6,2,.4,'red'],[0,5,2.6,2,6,.4,'red']];
  function scroll(c){
    return [[0,1,0,8,10,1,c],...pair(s=>[
      [0,5+s*5,0,11,2.4,2.4,'cream'],[s*5.6,0,0,1.2,2.4,2.4,'honey'],[s*5.6,10,0,1.2,2.4,2.4,'honey'],
      [s*3.7,2,0,.38,8,1.2,'sand']])]
  }
  parts.slimeScroll=[...scroll('cream'),...disc(6,1,5.3,1.2,'leaf'),[0,3.5,1.5,6,2,.6,'lime'],
    ...pair(s=>[[s,5,1.65,.7,1.4,.5,'ink']])];
  parts.hasteScroll=[...scroll('deep'),[0,7,.7,6,1.5,.5,'aqua'],[-.75,5.5,.7,4.5,1.5,.5,'teal'],
    [-1.5,4,.7,3,1.5,.5,'ice'],[-1.4,3,.7,1,2,.6,'sky']];
  parts.frostScroll=[...scroll('sea'),...disc(5.2,1,7,.6,'blue'),[0,1.7,1.5,1,7,.5,'ice'],[0,4.7,1.5,7,1,.5,'ice'],
    ...pair(s=>pair(t=>[[s*1.8,4.6+t*1.8,1.5,1.2,1.2,.5,'sky']])),[0,4.3,1.8,1.8,1.8,.4,'white']];
  parts.lightningScroll=[...scroll('violet'),[1,7,1,3,1.4,.7,'gold'],[0,5.5,1,3,1.5,.7,'gold'],
    [0,4.5,1,5,1,.7,'cream'],[0,3.1,1,2,1.4,.7,'honey'],[-1,1.8,1,1.5,1.3,.7,'honey']];
  parts.wispScroll=[...scroll('deep'),...disc(4.6,1,5.5,1,'teal'),[0,6.5,1,1.8,2,.8,'teal'],
    ...disc(4.2,1.6,4,.6,'aqua'),...pair(s=>[[s,4,2,.6,1,.5,'pine']])];
  parts.sentinelScroll=[...scroll('slate'),[0,2,1,6,1,.6,'steel'],[0,3,1,3,3,.6,'amber'],
    ...disc(6.7,1.3,4,.6,'gold'),[0,6.1,1.7,1.3,1.3,.4,'cream']];
  parts.mendScroll=[...scroll('rose'),...disc(5,1,7,.6,'scarlet'),[0,2,1.5,2,6,.6,'white'],[0,4,1.5,6,2,.6,'white']];
  parts.barrierScroll=[...scroll('jade'),[0,4,1,6,4,.6,'deep'],[0,3,1,4,1,.6,'deep'],[0,2,1,2,1,.6,'deep'],
    [0,4,1.5,1,4,.5,'aqua'],[0,5.5,1.5,4,1,.5,'aqua']];
  const plans={
    daggerPlan:[[0,3,1,6,'honey'],[0,5,4,1,'gold'],[0,6,2,2,'ice'],[0,8,1,1,'white']],
    spearPlan:[[0,2,1,7,'honey'],[0,6,2,2,'ice'],[0,8,1,1,'white'],[-1.5,5,2,1,'red']],
    glaivePlan:[[0,2,1,7,'gold'],[1,5,2,3,'ice'],[2,7,1,2,'white']],
    tridentPlan:[[0,2,1,7,'honey'],[0,5,6,1,'cream'],[-2.5,6,1,3,'ice'],[2.5,6,1,3,'ice']],
    halberdPlan:[[0,2,1,7,'white'],[1,5,4,1,'gold'],[2,4,1,4,'ice'],[-2,5,1,2,'ice']],
    macePlan:[[0,2,1,7,'gold'],[0,5,3,3,'mist'],[0,6,5,1,'ice']],
    maulPlan:[[0,2,1,7,'honey'],[0,5,6,3,'slate'],[0,7,6,1,'white']],
    greataxePlan:[[0,2,1,7,'honey'],[0,6,5,1,'white'],[-2.5,5,1.5,3,'ice'],[2.5,5,1.5,3,'ice']],
    anchorPlan:[[0,3,1,6,'white'],[0,7,4,1,'gold'],[0,3,6,1,'white'],[-2.5,4,1,1.5,'ice'],[2.5,4,1,1.5,'ice']],
    wildCrossbowPlan:[[0,3,1,6,'white'],[0,6,6,1,'red'],[-2.5,5,1,1,'ice'],[2.5,5,1,1,'ice']],
    fanbowPlan:[[-2,3,.6,6,'aqua'],[0,3,.6,6,'aqua'],[2,3,.6,6,'aqua'],[0,5,6,1.5,'white']],
    rapierPlan:[[0,3,1,6,'ice'],[0,4.6,4,.7,'gold'],[1.6,3,.9,2,'cream']],
    greatswordPlan:[[0,3,1,6,'white'],[0,5,2.8,3,'sky'],[0,4.5,5,1,'cream']],
    shellPlan:[[0,3,3,6,'red'],[0,3,3.5,1.5,'honey'],[0,8,3,1,'ink']],
    riflePlan:[[0,5.5,6,1,'ice'],[-2,4,2,2,'sand'],[0,7,3,1,'white'],[0,4,1,1.5,'mist']],
    longbowPlan:[[-1,3,.5,6,'cream'],[0,3,2,1,'gold'],[0,8,2,1,'gold'],[1.4,4,1,4,'gold']]
  };
  for(const [key,lines] of Object.entries(plans)){
    parts[key]=[...scroll('sea'),...lines.map(([x,y,w,h,c],i)=>[x,y,.7+i*.12,w,h,.6,c]),
      [2.8,1.6,1.7,1.9,1.8,1,'scarlet'],[2.8,1.9,2.2,.9,1,.3,'gold']]
  }

  parts.core=[[0,0,0,10,10,6,'slate'],[0,1,0,12,8,7,'steel'],...disc(5,3.6,9,1,'ink'),
    ...disc(5,4.2,7,.6,'jade'),...disc(5,4.8,5,1,'sky'),[0,4,5.3,2,2,.4,'white'],
    ...pair(s=>pair(t=>[[4.4*s,4+3.6*t,0,2.3,2.3,8,'honey'],[4.4*s,4.6+3.6*t,4,1,1,.5,'cream']]))];
  parts.castingUnit=[[0,0,0,13,9,4,'steel'],[0,1,0,12,7,5,'navy'],
    ...pair(s=>pair(t=>[[s*6,3+t*3,0,1.9,3,6,'honey']])),
    ...disc(4.5,2.7,7,.8,'jade'),...disc(4.5,3.2,5,.8,'teal'),
    [0,2.5,3.7,1,4,.4,'white'],[0,4,3.7,4,1,.4,'aqua']];
  parts.castingCore=[...band(1,8,8,'deep'),...band(2,9.5,6,'teal'),...band(3,10.5,4,'sky'),
    ...pair(s=>[[s*5,3,0,2,4,4,'honey'],[0,4+s*4.8,0,4,2,4,'amber'],
      [0,4+s*4.8,0,2,2,4.4,'gold'],[0,3,s*5.3,1,4,.5,'white'],[0,4.5,s*5.3,4,1,.5,'white']])];
  parts.magicCrystal=[...Array.from({length:8},(_,i)=>{
    const w=i<4?2+2*i:16-2*i;
    return [[0,2*i,0,w,2,w,'violet'],[-w*.2,2*i,w*.5,w*.6,2,.4,'iris'],
      [w*.28,2*i,w*.5,w*.4,2,.4,i<4?'lilac':'ice']]
  }).flat(),[-2,7,4.3,.7,2,.4,'white'],[-2,7.7,4.3,2.1,.7,.4,'white']];
  parts.brassKey=[[-3,5,0,13,2.4,2,'amber'],[-3,6,0,13,1,2.2,'gold'],
    ...pair(s=>[[6+s*3.5,3,0,1.7,6,2,'honey'],[6,5.2+s*3.4,0,6,1.7,2,'honey'],
      [6+s*2.6,8,1,1,1,.4,'cream']]),[-8.4,2,0,2.1,3,2,'honey'],[-5,3,0,2,2,2,'gold'],[1,4.4,0,1.5,3.5,2.5,'cream']];
  parts.pass=[[0,0,0,14,10,1.2,'steel'],[0,.5,0,13.3,9,1.6,'ice'],[0,7,0,14,2,2,'teal'],
    [0,9,0,3.5,3,2.4,'navy'],[0,9.5,0,2.5,2,2.6,'mist'],
    [-3.2,1.5,1,4.8,4.8,.45,'blue'],[-3.2,4,1.4,1.7,1.7,.45,'sand'],[-3.2,1.6,1.4,3,1.6,.45,'cream'],
    [2.4,5,1,5,.8,.45,'slate'],[2.4,3.5,1,5,.8,.45,'steel'],[4,1.5,1,2.6,1,.45,'honey']];
  parts.lens=[...disc(6,0,12,3,'chestnut'),...disc(6,0,11,3.4,'honey'),...disc(6,0,9,3.8,'deep'),
    ...disc(6,0,8,4.5,'blue'),...disc(6,0,6,5.1,'sky'),[-1.5,7,2.7,2.1,.9,.4,'white'],
    [-2.5,6,2.6,.9,2,.4,'ice'],[2.5,4,2.5,1,1,.4,'white']];
  // Rings and cable windings leave the centre open when seen from above.
  const hoop=(y,r,w,h,c)=>Array.from({length:16},(_,i)=>{
    const a=i*PI/8;
    return [cos(a)*r,y,sin(a)*r,w,h,w,c]
  });
  parts.bearing=[...hoop(0,5,2.4,3,'steel'),...hoop(0,2.8,1.7,3,'slate'),
    ...hoop(2.4,4,1.5,1.3,'ice').filter((_,i)=>i%2===0)];
  parts.sealRing=[...hoop(0,5,2.3,2,'ink'),...hoop(2,5,2.3,.7,'teal'),...hoop(2.7,4,2.2,2,'navy')];
  parts.hawser=[...hoop(0,5,2.5,2,'slate'),...hoop(2,5,2.5,1.6,'mist'),...hoop(3.6,5,2.5,1.4,'steel'),
    [0,0,5,4,5.7,3,'amber'],[-1,5.7,5,1,.4,3,'honey'],[6,.5,4,1,1.4,9,'steel']];
  parts.optic=[[0,0,0,12,2,7,'navy'],...Array.from({length:5},(_,i)=>[0,2+i*1.4,0,10-i*2,1.4,6,i%2?'blue':'sky']),
    [-2,5,3,1,2,.5,'white'],[0,8.6,0,2,.6,6,'ice']];
  parts.wolfBell=[...band(0,13,1,'chestnut'),...band(1,13,1.3,'honey'),...band(2.3,10,1,'rose'),
    ...band(3.3,9,4,'amber'),...band(7.3,7,2,'honey'),[0,9.3,0,2,2,2,'gold'],
    ...pair(s=>[[s*2.5,10,0,4,2.3,2,'scarlet'],[s*4,9.3,0,2,4,1.8,'rose']]),[-2,4,4,1,2,1,'cream']];
  parts.barometer=[[0,0,0,16,2,7,'bark'],[0,2,0,15,1,6,'oak'],...disc(9,0,14,5,'chestnut'),
    ...disc(9,.5,13,5,'honey'),...disc(9,1,11,4.5,'deep'),
    ...Array.from({length:7},(_,i)=>[i-3,9+sin(i*1.4),3.4,1,2.4,.4,i%2?'teal':'aqua']),
    ...Array.from({length:5},(_,i)=>[i-1,8+i,3.8,1,1,.5,'cream']),[0,8,4,1.6,1.6,.6,'red']];
  parts.conch=[...disc(5,0,10,7,'rose',2),...disc(5,.5,9,8,'petal',2),...disc(5,1,6,7.5,'blush',2),
    ...disc(5,2,4,6,'pink',2),[2,5,5,2,1,.5,'cream'],[-3,1,0,3,6,6,'blush'],[-5,1,0,2,5,5,'petal'],
    [-7,1,0,2,3,3,'cream'],[5,1,0,5,2,9,'blush'],[7,2,0,1,2,9,'cream']];
  parts.portLamp=[...band(0,10,1.6,'deep'),...band(1.6,10,1,'teal'),...band(2.6,7,7,'honey'),
    ...band(4,7.5,4,'cream'),...band(9.6,10,1,'oak'),...band(10.6,7,2,'jade'),
    ...pair(s=>[[s*4,2,0,1.2,8,2,'deep'],[s*3,12,0,.8,3,1,'amber']]),[0,15,0,6.8,.8,1,'gold']];
  parts.watch=[...disc(6,0,12,3,'amber'),...disc(6,.5,11,3,'gold'),...disc(6,1,9,2.4,'navy'),
    [0,5.7,2.3,.78,3.6,.4,'cream'],[1.2,5,2.3,2.3,1,.4,'white'],[0,5.5,2.5,1,1,.5,'honey'],
    ...pair(s=>[[s*3.6,5.6,2.4,.9,.9,.4,'honey'],[0,5.6+s*3.6,2.4,.9,.9,.4,'honey'],
      [s*1.65,13,0,1,2.6,1,'amber']]),[0,12,0,4,1.2,2.2,'honey'],[0,15,0,3.5,1,1,'gold']];
  parts.vase=[...band(0,7,1.2,'honey'),...band(1,8,2,'blue'),...band(2,10,5,'ice'),
    ...band(4,10.3,1,'sea'),...band(7,8,1.6,'ice'),...band(8.6,6,1.2,'ice'),
    ...band(9.7,5,1,'amber'),...band(10.7,4,2,'ice'),...band(12.7,7,1,'gold'),...band(13.7,5,.2,'navy'),
    ...pair(s=>[[0,4,s*5,2,2,.6,'blue'],[s*5,4,0,.6,2,2,'blue'],
      ...pair(t=>[[2.5*s,3.4,t*5,1.5,1,.5,'blue'],[t*5,3.4,2.5*s,.5,1,1.5,'blue']])])];
  parts.whale=[[0,0,0,14,1.5,6,'chestnut'],[0,1.5,0,14,.6,6,'honey'],[-1.6,2.1,0,9,2,5,'aqua'],
    [-2,3,0,11,3,6,'teal'],[-2,5,0,9,2.5,5,'jade'],[-2.5,7,0,6,1.25,3,'teal'],
    [-3,8,0,3,.6,1.5,'aqua'],[4,3,0,5,2,3.5,'jade'],[6,4,0,2.5,2.4,2.6,'teal'],
    ...pair(s=>[[-5,4.5,s*3,1.3,1.3,.6,'ink'],[-5.3,5.2,s*3.3,.5,.5,.3,'white'],
      [-.4,2.6,s*3,3,1.9,2,'jade'],[.7,2.2,s*4,2,1,1.5,'teal'],
      [6,5,s*1.5,2.7,1.7,2.5,'teal'],[6.5,6,s*2.8,2.8,1.7,1.9,'aqua']])];

  // Shoulder straps, side pockets, flap and clasp on the ground models.
  for(const [k,body,flap,trim] of [['canvasPack','timber','oak','bark'],['trailPack','jade','teal','pine'],['surveyPack','sea','blue','navy']]){
    parts[k]=[
      [0,0,0,10,11,6,body],[0,0,0,10.4,1,6.3,trim],[0,7,0,11,4.5,7,flap],
      [0,1.5,3.4,8,4,2,trim],[0,2,3.6,7,3.4,2,body],[0,5,3.9,2.3,4,1,trim],
      [0,5.6,4.4,1.6,1.7,1,'honey'],[0,12.5,0,5,1,1,trim],
      ...pair(s=>[[2*s,11,0,1,2,1,trim],[3*s,2,-3.5,1.7,8,2,trim],
        [5.6*s,1,0,2,5,4,body],[5.6*s,5,0,2.3,1.4,4.3,flap]]),
      ...(k==='surveyPack'?[[0,10,1,15,3,4,'oak'],...pair(s=>[ [4*s,9.8,1,1,3.5,4.4,'bark'] ])]:[])
    ]
  }

  // Pose weapons by the grip, then normalise the entire model once. The
  // bounding cylinder keeps a fixed scale and pivot through a full turn.
  const local={parts,palette},cache=new Map(),pitch=.588;
  const tilt=sin(pitch),flat=cos(pitch);
  function orientation(k){
    if(k==='magicBook')return [0,-.4,0];
    if(k==='staff'||k==='fiber'||k==='magicCrystal')return [0,0,-.32];
    if(World.arrowOrder.includes(k))return [0,0,-.58];
    if(k==='brassKey')return [0,0,.63];
    if(k==='wood'||k==='iron'||k==='steel'||k==='ingot')return [.58,0,0];
    if(['bow','fanbow','longbow'].includes(k))return [PI/2,-.24,.07];
    if(['crossbow','wildCrossbow'].includes(k))return [0,1.46,0];
    if(['gun','shotgun','carbine','rifle'].includes(k))return [PI/2,.09,0];
    if(World.weapons.includes(k))return [PI/2,1.02,PI/2];
    return [0,0,0]
  }
  function fit(k){
    const rig=parts[k]?local:Skins.weaponRig(),boxes=rig.parts[k];
    const [turn,lean,roll]=orientation(k),points=[];
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
    for(const [x,y,z,w,h,d] of boxes){
      for(const a of [x-w/2,x+w/2])for(const b of [y,y+h])for(const c of [z-d/2,z+d/2]){
        const u=a*cos(roll)-b*sin(roll),v=a*sin(roll)+b*cos(roll),n=c*cos(lean)-v*sin(lean);
        x0=min(x0,u);x1=max(x1,u);z0=min(z0,n);z1=max(z1,n);
        points.push([u,v*cos(lean)+c*sin(lean),n])
      }
    }
    const cx=(x0+x1)/2,cz=(z0+z1)/2;
    let radius=0,low=Infinity,high=-Infinity;
    for(const [u,v,n] of points){
      const r=hypot(u-cx,n-cz);
      radius=max(radius,r);
      low=min(low,v*flat-r*tilt);high=max(high,v*flat+r*tilt)
    }
    const size=16/max(radius*2,high-low);
    const tx=-size*(cx*cos(turn)+cz*sin(turn)),tz=-size*(cz*cos(turn)-cx*sin(turn));
    const model={rig,turn,lean,roll,tx,ty:-size*low/flat,tz,size};
    cache.set(k,model);
    return model
  }
  function draw(ctx,k,x,y,{yaw=0,scale=1,occlude,grounded=false}={}){
    if(!Object.hasOwn(Inventory.spec,k))return;
    const {rig,turn,lean,roll,tx,ty,tz,size}=cache.get(k)||fit(k);
    return Skins.drawRig(ctx,rig,x,y,{scale,pitch,occlude},yaw,38,.77,
      // Placed collectibles rest on their model base. Floating pickups and
      // inventory previews use the full rotation envelope for clearance.
      joint=>joint(k,tx,grounded?0:ty,tz,yaw+turn,lean,roll,size))
  }
  return {draw}
})();
