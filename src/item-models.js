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
    lilac:'#cfafff',pink:'#df5185',petal:'#ff9fc4',
    garnet:'#671032',ruby:'#ba0c35',vermilion:'#ef2549',coral:'#ff6377',pearl:'#ffbcc1'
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
  parts.goldIngot=[[0,0,0,15,2,8,'amber'],[0,2,0,14,2,7,'honey'],[0,4,0,13,1,6,'gold'],
    [0,5,0,5,.25,3,'amber'],[0,5.25,0,3,.2,1.5,'honey'],[-4,5,0,1,.2,5,'cream']];
  parts.cursedGold=[...band(0,10,3,'chestnut'),...band(1,12,4,'amber'),...band(4,10,3,'gold'),
    [-3,5,-1,4,4,4,'honey'],[3,7,1,3,3,3,'cream'],[-1,7.1,1,3,.5,5,'bark'],
    [-1,3,5,1,4,1,'rose'],[1,3,5,3,1,1,'bark'],[2,1,5,1,3,1,'rose'],
    [0,5,5.2,2,.8,1,'scarlet'],[4,2,3,3,2,4,'honey']];
  parts.goldChart=[...[-1,0,1].map(i=>[i*4,0,Math.abs(i),4.1,11,1.4,i?'sand':'cream']),
    [-4,3,2,2,4,.5,'teal'],[-3,6,2,2,2,.5,'sea'],[0,4,1,1.7,1,.5,'rose'],[3,5,2,1,1,.5,'rose'],
    [3.5,7,2,4,1.8,.5,'amber'],[3.5,8,2,1.4,2,.6,'gold'],[4,2,2,3,.8,.5,'rose'],[4,1,2,1,3,.5,'rose']];
  parts.steel=[[0,0,0,14,1.3,7,'deep'],[0,1.3,0,14,.7,7,'sky'],
    [0,2,0,13,1.8,6,'steel'],[0,3.8,0,12,1.2,5,'mist'],[0,4.8,0,11,.7,4,'ice'],
    [-4,5.5,0,1,.18,4,'white'],[2,5.5,0,3,.18,1.7,'sea']];

  // Fresh plants have stems with a different crown for each harvest.
  const leaves=pair(s=>[[2*s,1,0,4,1.6,2,'moss'],[3.7*s,2,0,3,1.7,2.4,'leaf'],[4.6*s,3.6,0,2.2,.65,1.5,'lime']]);
  const stalk=[[0,0,0,1.4,9,1.5,'moss'],...leaves];
  parts.cotton=[[0,0,0,1.6,5,1.7,'chestnut'],...leaves,[0,3.74,0,7.9,2.2,6.3,'oak'],
    ...[[-3,0,5],[3,-1,5.4],[.2,2.6,4.8],[0,-.6,8.2]].flatMap(([x,z,y])=>[
      [x,y,z,5,3.7,4.8,'mist'],[x,y+1.1,z,5.2,3.4,5.1,'ice'],[x-.2,y+4.3,z,3.9,1.3,3.6,'white']
    ])];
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
  for(const [k,body,lid] of [['traumaKit','pine','moss'],['repairKit','navy','amber'],
    ['helmetRepairKit','deep','blue'],['armorRepairKit','rose','scarlet']]){
    parts[k]=[[0,0,0,13,8,6,body],[0,6,0,13.5,2.5,6.5,lid],[0,10,0,6,1,1,'steel'],
      ...pair(d=>[[d*2.6,8,0,1,2,1,'steel'],[d*4.8,5,3.4,1,2,1,'sand']])];
  }
  parts.traumaKit.push([0,1,3.4,2,6,.6,'white'],[0,3,3.5,6,2,.6,'white']);
  // Raised emblems on both faces stay readable in the hand and on the ground.
  for(const [k,lid,emblem] of [
    ['repairKit','amber',[
      ...Array.from({length:5},(_,i)=>[i-.8,i+2.6,1.55,1.55,'ice']),
      [-2.5,2,1.3,1.3,'amber'],[-3.3,1,1.3,1.3,'gold'],
      [-2.9,4.1,1.4,1.4,'gold'],[-1.9,3.1,1.4,1.4,'gold'],[-.9,2.1,1.4,1.4,'gold'],[.1,1.1,1.4,1.4,'gold']
    ]],
    ['helmetRepairKit','blue',[
      [0,6,4,1.1,'white'],[0,4.4,6,1.8,'ice'],[0,3.2,4,1.2,'sky'],[0,1,4,2,'mist'],
      ...pair(d=>[[d*3,3,1.2,2.2,'mist'],[d*2.4,1.5,1.2,1.9,'ice'],[d*.95,1.6,.6,1.3,'deep']])
    ]],
    ['armorRepairKit','scarlet',[
      [0,2.6,5.3,2.5,'mist'],[0,1.1,4.8,1.2,'ice'],[0,3.5,1.4,1.7,'gold'],
      ...pair(d=>[[d*2,4.7,1.9,2.1,'white'],[d*3.2,3.7,1.65,2.2,'ice']])
    ]]
  ]){
    parts[k].push([0,0,0,13.3,.8,6.3,'ink'],...pair(d=>[[d*5.6,.6,0,1.7,1.5,6.45,lid]]));
    for(const d of [-1,1])for(const [x,y,w,h,c] of emblem){
      const raised=c==='gold'||c==='deep';
      parts[k].push([x*d,y,(raised?3.65:3.35)*d,w,h,.72,c])
    }
  }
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
  // Market curios. Keep the base at y=0 for display on the island.
  {
    // The four strands tighten around the glass at both ends.
    const net=[[0,7,1.6,'deep'],[1.6,10,2,'jade'],[3.6,12,4.5,'teal'],[8.1,10,2,'aqua'],[10.1,7,1.4,'ice']];
    parts.glassFloat=[...net.flatMap(([y,w,h,c])=>[
      ...band(y,w,h,c),...pair(s=>[[s*w/2,y,0,.9,h,1.1,'oak'],[0,y,s*w/2,1.1,h,.9,'sand']])]),
      ...band(5.4,12.7,1,'oak'),...band(11.4,5,1.4,'timber'),
      ...pair(s=>[[s*1.7,12.6,0,1,2.5,1.4,'oak']]),[0,14.9,0,4,1.1,1.4,'sand'],
      [-2.5,7,5,1.6,1.6,1.8,'white'],[-3,8.5,3.8,1.2,1,2.4,'white'],[2.6,3.8,6,.9,.9,.5,'aqua']];

    parts.inkSeal=[[0,0,0,10,1,10,'garnet'],[0,1,0,10,5,10,'ruby'],[0,6,0,10,1,10,'vermilion'],
      [0,7,0,9,.7,9,'honey'],[0,7.7,0,8,1,8,'garnet'],
      ...pair(s=>[[-2,2,s*5,3,1,.5,'vermilion'],[-3,3,s*5,1,2,.5,'coral'],
        [2,1.4,s*5,2.5,1,.5,'rose'],[s*5,4,1,.5,1,5,'vermilion']]),
      ...band(8.6,6,1.8,'amber'),...pair(s=>[[s*2.4,8.7,1.9,2,1.6,2.8,'honey'],
        [s*2,12.4,.5,1.7,1.8,2.5,'gold'],[s*1.4,11.6,2.5,.9,.9,.8,'bark']]),
      [0,10,0,5,3,5,'honey'],[0,10,2.7,3.4,1.5,1.6,'gold'],[0,11.2,3.3,1.4,.8,.6,'amber']];

    parts.tinTrain=[[0,2.2,0,17,2,6,'scarlet'],[-3.5,4.2,0,10,3.5,6,'ink'],[-3.5,7.7,0,9,1,4,'navy'],
      ...[-7,-1].map(x=>[x,4.3,0,1,4.4,6.4,'amber']),[-6,8.6,0,2.5,2,2.5,'ink'],
      [-6,10.6,0,4,1.5,4,'scarlet'],[-2.5,8.6,0,2,1.4,2,'honey'],[-8.6,5.4,0,1,2,2,'cream'],
      [4.6,4.2,0,6.8,7,6.6,'scarlet'],[4.6,11.2,0,8.5,1.3,8,'ink'],[4.6,12.5,0,7,1,6,'slate'],
      ...pair(s=>[[4.6,7,s*3.3,4.1,3.3,.7,'deep'],[3.5,8,s*3.7,1,2,.4,'sky'],
        ...[-6,-.5,5].flatMap(x=>[...disc(2,s*3.5,4,1.6,'ink',x),[x,1,s*4.4,2,2,.5,'honey']]),
        [-.5,1.65,s*4.8,12,.7,.4,'mist']])];

    // Silver wings fold back from a gold setting, with dark tips and separate pinions.
    parts.gullBrooch=[...disc(4,0,8,3,'amber'),...disc(4,.6,6.8,3,'gold'),...disc(4,1.6,5.4,2.7,'sea'),
      [-.8,4,3,2,1.8,.7,'sky'],[-1.2,5,3.4,1,1,.4,'white'],
      [0,6.8,.5,4,3.7,4,'ice'],[-1,10,1,3.7,2.6,3,'white'],[-1.6,11,2.5,.8,.8,.3,'ink'],
      [-3.3,10,1,2.4,1,1.7,'honey'],...pair(s=>[
        [3*s,7,-.2,3.3,4.5,3.4,'mist'],[5.5*s,8.7,-.8,3.2,4.3,3.2,'ice'],
        [8*s,11,-1.4,3.6,3.3,2.8,'white'],[10*s,13,-1.9,2.4,2.4,2.2,'slate'],
        [4.6*s,7.7,.7,2,1.3,2.1,'steel'],[6.7*s,9.4,0,1.8,1.2,2.4,'slate'],
        [8.7*s,10.6,-.6,2.3,1.2,2,'navy']])];

    parts.windmillToy=[[0,0,0,11,1.6,9,'bark'],[0,1.6,0,8,4,7,'cream'],[0,5.6,0,6.5,6.6,6,'ice'],
      [0,1.6,3.5,2.5,3,.6,'chestnut'],[0,5.6,0,9,.9,8,'oak'],[0,11.8,0,9,1.6,8,'navy'],
      [0,13.4,0,6,1.5,6,'sea'],[0,14.9,0,3,1.6,3,'blue'],
      ...pair(s=>[[s*3.25,8,0,.6,2.4,2,'sea'],[s*3.25,7.6,0,1,.6,2.4,'oak']]),
      [0,9.6,3.9,2,2,2.4,'chestnut'],...disc(10.6,5.3,3.6,1.6,'honey'),[0,9.9,6.3,1.4,1.4,.6,'amber'],
      ...pair(s=>pair(t=>Array.from({length:6},(_,i)=>[
        (i+1.5)*s,10.6+(i+1.4)*t-(i<2?.7:1.4),4.7,i<2?1.5:2.15,i<2?1.5:2.8,1,
        i<2?'oak':i===3||i===4?'white':'scarlet'])))];

    parts.porcelainCat=[...band(0,9,1.4,'rose'),...band(1.4,8.6,5.8,'ice'),
      ...pair(s=>[[s*2.6,1.3,3,3.1,1.9,3.8,'white'],[s*2.9,13.5,0,2.8,2.6,4,'ice'],
        [s*3.4,16,0,1.7,1.3,3,'ice'],[s*3,14.4,2,1.6,1.5,.5,'petal'],
        [s*2,11.3,3.7,1,1.8,.6,'ink'],[s*3.4,10.1,3.6,1.6,.85,.6,'blush']]),
      ...band(7.2,8.6,1.4,'scarlet'),[0,8.6,0,9.6,5,6,'ice'],[0,9.5,0,8.3,5,7.4,'white'],
      [0,10.5,3.8,1.3,.8,.6,'rose'],[0,6.2,4.5,2,1.9,1.6,'gold'],[0,6.5,5.3,1,.5,.4,'bark'],
      ...disc(4.3,4.4,4.7,1.3,'honey',1.2),[1.2,2.9,5.2,.8,2.7,.4,'amber'],
      [3.7,4.3,3.7,2.8,2,2.7,'ice'],[-5.2,5.3,2.8,4.8,3,2.4,'ice'],[-7.3,7.4,3,2.5,4,2.6,'ice'],
      [-7.3,10.8,3.1,2.8,1.6,2.9,'scarlet'],[-7.3,12.4,3.4,3,3.3,3,'white'],[-7.3,12.9,5,1.7,1.4,.5,'petal']];

    parts.blueTeapot=[...band(0,8,1,'sea'),...band(1,10,1.4,'ice'),...band(2.4,12,4.3,'white'),
      ...band(6.7,10,1.3,'blue'),...band(8,8,1,'ice'),...band(9,7,.8,'sea'),...band(9.8,3,1.6,'blue'),
      ...pair(s=>[[s*5,6.7,0,1.4,3,2,'honey'],[s*5,9.7,0,1.4,4.1,1.5,'chestnut'],
        [s*4,13.8,0,1.8,1.5,1.5,'timber'],[0,3.5,s*6,4,1.5,.6,'sea'],[0,2.6,s*6,1.5,3.3,.6,'blue'],
        [0,4,s*6.3,1,1,.5,'ice'],[3.8,4,s*5.3,1.5,1.5,.6,'blue'],[-3.8,4,s*5.3,1.5,1.5,.6,'blue']]),
      [0,15,0,8,1.4,1.5,'oak'],[6,3,0,3,3.5,3.6,'ice'],[7.7,5,0,2.3,3,3,'white'],
      [8.8,7.5,0,2.3,2,2.6,'ice'],[9.4,9.5,0,3.2,1,3,'blue'],[9.4,10.5,0,1.8,.3,1.7,'navy']];

    parts.luckyKoi=[[0,0,0,14,1.5,6,'bark'],[0,1.5,0,13,.7,5,'honey'],[-1,2,0,2,3,2,'amber'],
      [-2,4,0,9,5,5,'ice'],[-5.5,4.8,0,5.2,3.8,4.4,'white'],[-5.2,8.4,0,4.2,1.6,4,'scarlet'],
      [-.4,5.4,0,3.8,4,5.5,'scarlet'],[0,9.4,0,4,1.6,1.3,'honey'],[2,10.6,0,2.6,1.3,1.3,'gold'],
      [3,5.7,-.4,3.6,3,4,'white'],[5.4,6.5,-1,2.3,2,3,'scarlet'],
      [7.3,5.6,-1.5,2.7,4,2.3,'vermilion'],[8.6,8.8,-1.8,2.5,3,2,'red'],[9,4,-1.3,2.4,2.9,2,'red'],
      [9.3,11.7,-1.8,1.8,1,1.6,'white'],[9.5,3.3,-1,1.8,1,1.7,'white'],
      ...pair(s=>[[-6.6,6.4,s*2.3,1.3,1.4,.8,'ink'],[-7.9,5.4,s*1.5,2,.5,.6,'honey'],
        [-2.7,3.5,s*2.8,3.2,2.3,1.8,'amber'],[-1.7,3,s*3.8,2.5,1.4,1.6,'gold']])];

    // A turned spyglass rests in two wooden saddles.
    const barrel=(x,length,r,c)=>[[x,6-r,0,length,r*2,1.1*r,c],[x,6-r*.55,0,length,1.1*r,r*2,c],
      [x,6-r*.82,0,length,r*1.64,r*1.64,c]];
    parts.pocketScope=[[0,0,0,15,1.5,7,'bark'],[0,1.5,0,14,.8,6,'timber'],
      ...pair(s=>[[s*4,2,0,2.2,3.8,4,'chestnut']]),...barrel(-7,4,1.8,'amber'),
      ...barrel(-9.1,1.1,2.2,'navy'),...barrel(-4.4,3.7,2.2,'gold'),...barrel(-2.4,1.2,2.7,'amber'),
      ...barrel(.3,4.4,2.6,'timber'),...barrel(3,1.2,3,'honey'),...barrel(5.5,4,3,'amber'),
      ...barrel(7.6,1.8,3.6,'gold'),...barrel(8.6,.6,2.85,'deep'),...barrel(9,.4,2.15,'sea'),
      [9.3,6,.6,.4,1.4,1.2,'sky'],[5.5,7.6,2.5,3.6,.7,.5,'cream']].map(([x,...box])=>[-x,...box]);

    parts.brassCompass=[...band(0,14,1.4,'chestnut'),...band(1.4,16,2.6,'amber'),
      ...band(4,16,.9,'gold'),...band(4.9,14,.5,'honey'),...band(5.4,12,.45,'navy'),
      ...pair(s=>[[s*2,2,-9,1.2,1.6,4,'honey'],[s*5,5.85,0,1.7,.4,1,'cream'],
        [0,5.85,s*5,1,.4,1.7,'cream'],[s*3.6,5.85,s*3.6,1,.4,1,'gold'],
        ...[1,2,3,4].map(i=>[i*s,5.9,-i*s,2.8-.4*i,.7,2.8-.4*i,s>0?'scarlet':'ice'])]),
      [0,2,-11,5,1.6,1.2,'gold'],[0,6.6,0,2,1,2,'honey']];

    parts.jadeTurtle=[...band(0,8,1.4,'pine'),...band(1.4,12,1.5,'aqua'),...band(2.9,11,2,'jade'),
      ...band(4.9,9,1.6,'teal'),...band(6.5,5,1,'aqua'),[-.7,7.5,1,2,.45,1,'ice'],
      [-6.7,1.7,.8,5.4,3,4.6,'teal'],[-6.8,4.7,.8,4,1,3.1,'aqua'],[6.5,2,0,3,1.4,1.5,'jade'],
      ...pair(s=>[[-7.6,3,.8+s*2.3,1.4,1.5,.6,'ink'],[-7.6,4,.8+s*2.55,.8,.8,.6,'honey'],[-3.7,.8,s*5,3.6,2.2,3.2,'jade'],
        [-4.8,.1,s*6.9,3,1.6,2,'teal'],[4.7,.5,s*4.6,3.4,1.6,2.6,'jade'],
        [0,4.9,4*s,3,1.9,2,'moss'],[4*s,4.9,0,2,1.9,3,'jade'],
        ...pair(t=>[[s*3.1,4.7,t*3.1,2.7,1.6,2.7,'jade']])])];

    // Leave the glass open on both sides so the masts and sails read through it.
    parts.shipBottle=[[0,0,0,14,1.3,6,'bark'],...pair(s=>[[s*4,1,0,1.8,1.6,6,'oak'],
      [-1,3,s*3,14,1.2,1,'aqua'],[-1,14,s*2.5,14,.9,1,'ice']]),
      [-1,2,0,14,1.4,6,'sea'],[-1,3.4,0,12,1,5,'teal'],[-8,3,0,1.3,11.5,6,'sky'],
      [6,3.8,0,1.4,3.5,6,'aqua'],[6,10.5,0,1.4,3.8,6,'aqua'],[7.5,6.8,0,2.6,4.1,4.4,'sky'],
      [9.2,6.4,0,1.1,5,5,'ice'],[10.5,7,0,1.8,3.9,4,'timber'],[-1,14.8,0,13,.65,4,'sky'],
      [-1.3,4,0,8,1.6,2.8,'chestnut'],[-1.3,5.6,0,10,.75,3.4,'amber'],[-1.5,6,0,.8,5.2,.8,'bark'],
      [-.3,10.3,0,2.5,1.1,1,'scarlet'],...pair(s=>[0,1,2,3].map(i=>[
        -1.5+s*(1+i*.4),9.2-i*.85,0,1.15+i*.8,1.05,1.6,s>0?'cream':'white']))];
  }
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

  // Small fittings and gems stay legible both on the ground and when turned
  // on the assembly desk. Wire loops are open through their entire depth.
  const loop=(x,y,r,w,c,d=w,z=0,skip=[])=>Array.from({length:16},(_,i)=>{
    const a=i*PI/8;
    return [x+cos(a)*r,y+sin(a)*r-w/2,z,w,w,d,c]
  }).filter((_,i)=>!skip.includes(i));
  const jewel=(x,y,z,c,shine)=>[
    [x,y-2,z,4,4,2,c],[x,y-3,z,2,6,2,c],[x,y-1,z,6,2,2,c],
    [x-.7,y,z+.9,1.5,1.8,.7,shine],[x-1.1,y+.9,z+1.25,.9,.8,.4,'white']
  ];
  // A continuous spiral in relief on both faces of the stone.
  const whorl=Array.from({length:33},(_,i)=>{
    const t=i/32,a=-.73-PI*2.77*(1-t),r=.38+4.83*t;
    const w=.83+.62*t,z=r<3.85?4.71:r<4.72?4.31:3.78;
    return [1.08*r*cos(a),7.08+r*sin(a)-w*.5,0,w,w,z*2,
      i<3||i>14&&i<21?'pearl':'coral']
  });
  // Blades sit between the leather backing and the front keeper. The same
  // taper also makes a diagonal blade when each step leans away from the grip.
  const knifeBelt=(trim,leather)=>[
    [0,3,0,15,5,2.6,leather],[0,7.6,0,15,1,2.8,trim],[0,2.6,0,13,1,2.8,trim],
    ...pair(s=>[[s*7,4,.3,1.4,3,3.2,trim],[s*7,5,2,1,1,.6,'gold']])
  ];
  function beltBlade(x,y,lean,face,edge){
    const blade=[];
    for(let i=0;i<5;i++){
      const u=x+i*lean,w=(3.6-i*.64)*(1+Math.abs(lean)*.26);
      blade.push([u,y+i*1.45,1.8,w,1.6,1.4,face],
        [u-w*.22,y+i*1.45,2.5,w*.46,1.6,.5,edge])
    }
    return blade
  }
  const strappedKnife=(x,y,poison=false)=>[
    [x,0,1.8,2,4,2,'rose'],[x,.1,1.8,2.4,1,2.3,'mist'],[x-.4,1.4,2.8,.8,2,.4,'scarlet'],
    [x,3.5,1.8,4,1.2,2.4,'honey'],[x,4.7,1.8,2.7,y-4.7,1.4,poison?'moss':'steel'],
    ...beltBlade(x,y,0,poison?'leaf':'steel',poison?'mint':'ice')
  ];
  const accessories={
    hunterRing:[...loop(0,5,4.5,2.2,'chestnut',4),...loop(0,5,4.5,2,'oak',.7,2),
      ...disc(9.5,1.4,7.6,4.2,'honey'),...jewel(0,9.5,3.8,'jade','aqua')],
    climbClip:[...pair(s=>[[s*4,3,0,2,9,2,s<0?'steel':'honey'],[s*3,1,0,2,3,2,'amber'],
      [s*3,11,0,2,3,2,'honey'],[s*4,9,1,1,2,.4,'cream']]),
      [0,0,0,5,2,2,'amber'],[0,13,0,5,2,2,'gold'],[-4,5,0,3,5,3,'slate'],
      ...[5,7,9].map(y=>[-4,y,0,3.2,.7,3.2,'mist']),[-4,2,1,1.4,1.4,1,'gold']],
    rescueWhistle:[...loop(-6,4,2,1.1,'honey'),[2,5,0,10,4,5,'scarlet'],[7,6,0,2,2,5.4,'rose'],
      [2,8,0,2,1.1,3,'ink'],...disc(5,0,10,6,'rose',-2),...disc(5,.5,9,6.2,'red',-2),
      [-2,4,3.7,6,2,.5,'white'],[-2,2,3.7,2,6,.5,'white']],
    captainTassel:[...loop(0,14,2.7,1.2,'honey'),...band(8,4.8,3.4,'amber'),...band(9,5,1.5,'gold'),
      ...band(6,4.3,2,'rose'),...Array.from({length:5},(_,j)=>{
        const d=j-2,y=j%2;
        return [[d*1.6,y,0,1.65,4,2.4,j%2?'scarlet':'rose'],[d*1.1,3,0,1.6,3.4,2.6,'red'],
          [d*1.6,y,0,1.65,.7,2.6,'honey']]
      }).flat()],
    pocketHeater:[[0,1,0,11,9,5,'chestnut'],[0,0,0,9,11,5,'timber'],[0,1,.1,10,9,5,'oak'],
      [0,8,0,11.4,.9,5.6,'honey'],[0,9,0,10.5,2.5,5,'amber'],
      ...[-3,0,3].map(x=>[x,9.5,0,1.3,2.2,5.3,'bark']),
      ...disc(4,2.7,6,.6,'rose'),[0,2,3,3,3,.7,'red'],[.6,4,3,1.5,2.2,.7,'scarlet'],[0,2,3.4,1.4,2,.3,'gold']],
    frostPupil:[...disc(7,0,12,4,'deep'),[0,0,0,2.4,14,3,'sky'],[0,5,0,16,4,3.7,'ice'],
      ...pair(s=>[[s*5,4,0,2,6,4,'ice'],[s*4,3,0,2,8,4,'mist']]),
      ...disc(7,1.5,9,4,'sea'),...disc(7,2.8,7,3,'sky'),[0,4,4.4,1.7,6,.8,'navy'],[-1,8,4.8,1.6,1.4,.5,'white']],
    slowWatch:[...loop(0,14,2.3,1.2,'steel'),[0,11,0,4,2,2.4,'navy'],
      ...disc(6,0,12,3.4,'slate'),...disc(6,.5,11,3.1,'mist'),...disc(6,1,9.3,2.6,'cream'),
      ...pair(s=>[[s*3.6,5.5,2.4,.8,1,.4,'navy'],[0,5.5+s*3.6,2.4,1,.8,.4,'navy']]),
      [0,6,2.6,.8,3,.4,'navy'],[-1,5,2.6,2.5,1,.4,'slate'],[1.5,5.8,2.8,4,.6,.4,'scarlet'],[0,5.4,3.1,1.3,1.3,.5,'amber']],
    nursePin:[...pair(s=>[[5*s,4,0,4,5,1.8,'mist'],[6*s,8,0,5,2,2,'ice'],[6*s,5,0,3,2,2,'white']]),
      ...disc(6,0,11,3,'honey'),...disc(6,1,9.5,2,'white'),
      [0,2.5,2.3,2.4,7,.8,'scarlet'],[0,4.8,2.3,7,2.4,.8,'scarlet'],[0,6,-1.6,12,1,1,'steel']],
    boatTicket:[[0,.2,0,16,10,1.5,'cream'],...pair(s=>[[0,4.3+s*4.1,0,16,1.8,1.8,'jade'],
      [8*s,.2,0,1.2,3.9,1.5,'cream'],[8*s,6.3,0,1.2,3.9,1.5,'cream']]),
      ...[1,3,5,7,9].map(y=>[3.2,y,.85,.5,1,.3,'timber']),
      [-2,3,1,6,1,.5,'deep'],[-2,4,1,8,1,.5,'deep'],[-1.8,5,1,4,1.7,.5,'blue'],[-2.3,6.7,1,1,1,.5,'deep'],
      [5.3,5,1,1.4,3,.5,'scarlet'],[5.3,2.9,1,1.4,1.4,.5,'red']],
    beaconLens:[...loop(-1.5,8,5.6,2.3,'honey',2.4),...disc(8,0,10,1.9,'blue',-1.5),
      ...disc(8,.3,8,1.6,'sky',-1.5),[-3,10,1.3,3,1,.48,'ice'],[-4,8.4,1.3,1,2,.48,'white'],
      [4.4,5.4,0,2.6,2.6,3,'amber'],...loop(6,3.4,2,1,'gold'),...loop(3.2,1,1.35,.82,'honey')],
    sampleVial:[...band(0,4,1,'mist'),...band(1,6,10,'ice'),...band(1,6.4,6,'moss'),
      ...band(5.7,6.5,1.4,'lime'),...band(10,6.5,2,'navy'),...band(11.4,7,.8,'gold'),
      ...band(12,5,2,'oak'),[-1.3,3,3.2,.9,5,.6,'white'],[1,3,3.2,1,1,.4,'mint'],
      [3.75,7,0,.8,4,.85,'rose'],[4.1,5,0,2.5,2.8,1.4,'scarlet'],[4.1,6,.8,1,.8,.35,'cream']],
    brokenCuffs:[...loop(1,9,5,2.25,'navy',3.8,0,[7,8,9]),...loop(1,9,5,2,'steel',.7,1.85,[7,8,9]),
      [-1.5,3,0,6,3.6,4.4,'slate'],[-1.7,4.2,2.3,1.4,1.4,.3,'gold'],
      ...loop(-4.5,2,1.8,1.1,'steel'),[-6.3,1,0,1,1.4,3.6,'mist']],
    knifeBadge:[[0,1,0,12,10,2.6,'bark'],[0,0,.3,10,10,2.7,'timber'],
      ...pair(s=>[[s*2.7,9,2,2,6,2,'ink'],[s*2.7,13,2,2.2,1,2.2,'honey'],
        [s*2.7,9,2,4,1,2.6,'mist'],[s*2.7,3,2,2.4,6,1.5,'steel'],[s*2.7,2,2.5,1.2,7,.8,'white']]),
      [0,4,2.9,12,2,1,'chestnut'],[0,4.3,3.5,2,1.4,.4,'honey']],
    dialLaces:[...pair(s=>[[s*5,0,0,2.4,12,2,'navy'],...[1,5,9].map(y=>[s*5,y,1,1.6,1.6,.6,'mist'])]),
      ...[1,5,9].flatMap(y=>Array.from({length:11},(_,j)=>[j-5,y+.23*j,1.2,1.2,1.2,1,'aqua'])),
      ...disc(6,2,8,2,'slate'),...disc(6,3,6,1.5,'ink'),...disc(6,4,4,.9,'teal'),[.5,6,4.6,.85,2,.45,'white']],
    runShoes:[[0,0,0,14,1.5,6,'navy'],[0,1,0,14,1.3,6,'ice'],[-1,2,0,12,3,6,'jade'],
      [5,2,0,4,2,5.9,'teal'],[-3,4,0,8,3,5.9,'teal'],[-4,7,0,6,2.5,5.8,'deep'],
      [0,6,0,3,.7,6.1,'cream'],[1.8,4.7,0,2.7,.7,6.1,'cream'],
      ...pair(s=>[[-4,5,s*3,5,1.5,1,'honey'],[-6,6.5,s*3,6,1.5,1,'gold'],[-7,8,s*3,5,1.4,1,'cream']])],
    luxPendant:[...pair(s=>Array.from({length:7},(_,j)=>[s*(j+1),7+j,0,1.3,1.3,1.2,j%2?'honey':'cream'])),
      ...[2,4,6,8,6,4,2].map((w,i)=>[0,i*1.4,0,w,1.45,2.4,'gold']),
      ...jewel(0,5,1.6,'iris','lilac'),[0,8,0,2,2,2,'amber']],
    goldElixir:[...disc(6.8,0,13.1,4.5,'garnet'),...disc(7,0,11.9,6.5,'ruby'),
      ...disc(7,0,9.8,7.76,'vermilion'),...disc(7.05,0,8.1,8.5,'ruby'),...whorl,
      [-1.3,12.45,0,5,.88,3.8,'coral'],[-3.1,11.3,0,2.1,1.3,5.4,'pearl'],
      [-4.55,9.9,0,1.22,1.7,6.1,'coral'],[-2.86,10.25,0,1.2,1.04,8.47,'white'],
      [0,.05,0,8,.95,4,'amber'],...pair(s=>[[s*3.3,.42,0,1.7,1.82,5.9,'honey'],
        [s*4,1.56,0,1.33,1.4,6.96,'gold'],[s*4,2.74,0,.86,.64,7.03,'cream']])],
    mageSeal:[...pair(s=>[[s*2.3,0,0,3.8,8,1.5,'violet'],[s*3.8,.2,0,.7,6,2,'honey']]),
      ...disc(9,0,12,3.6,'amber'),...disc(9,1,11,2.6,'gold'),...disc(9,1.6,9,2,'iris'),
      ...disc(9,2.6,6.5,.6,'cream',-.6),...disc(10,3,5.2,.5,'iris',.5),
      [1.5,8.5,3.4,.9,3,.4,'ice'],[1.5,9.6,3.4,3,.9,.4,'sky']]
  };
  accessories.dialRunShoes=[...accessories.runShoes,[0,1,0,14,.7,6.4,'gold'],
    [1.8,3,0,6,1,6.3,'aqua'],...pair(s=>[
      ...disc(7,s*3.3,7,1.4,'ink',-2),...disc(7,s*4,6,.8,'honey',-2),
      ...disc(7,s*4.5,4.6,.6,'navy',-2),...disc(7,s*4.9,3.3,.5,'teal',-2),
      [-2,6.6,s*5.2,1.1,1.1,.4,'white'],[-1.2,7.4,s*5.2,1.1,1.1,.4,'white']
    ])];
  accessories.toxinBelt=[...knifeBelt('oak','bark'),
    ...Array.from({length:4},(_,i)=>[-6+i,1+i,1.8,2,2,2,'rose']),
    ...beltBlade(-2,6,1.45,'leaf','mint'),
    ...Array.from({length:5},(_,i)=>[-4+i,7-i,2,1.5,1.5,2.4,i%2?'gold':'honey']),
    [2,5,2.6,1.1,4.4,1.2,'lime'],[2,2,2.6,1.5,1.7,1.6,'leaf'],[5,7,2,1.4,1.6,1.6,'lime']];
  accessories.knifeStrap=[...knifeBelt('timber','chestnut'),
    ...[-5,0,5].flatMap(x=>strappedKnife(x,x?5.2:7)),
    [0,5.2,2.9,15,2,1,'bark'],[0,6.6,3,15,.7,1.1,'oak'],
    ...pair(s=>[[s*2.5,5.8,3.5,1,1,.5,'honey']])];
  accessories.knifeMaster=[...knifeBelt('scarlet','ink'),
    ...pair(s=>[...beltBlade(3*s,6,s,'sky','white'),[s*4,1,0,4,4,2,'rose'],
      [s*5,0,0,2,4,2.2,'scarlet'],[s*4,4,3,6,2,1.2,'rose'],[s*6,5,3,3,2,1.3,'red'],
      [s*4,3,3,6,.8,1,'honey']]),
    [0,5,1.8,3,4,1.4,'amber'],...beltBlade(0,8,0,'gold','white'),
    ...disc(5,3.4,6,1.5,'honey'),...jewel(0,5,4,'ruby','coral')];
  accessories.lethalBelt=[...knifeBelt('iris','violet'),
    ...pair(s=>strappedKnife(5.4*s,6,true)),
    ...accessories.sampleVial.map(([x,y,z,w,h,d,c])=>[x,y,z+2.1,w,h,d,c])];
  // Inlay a shallow relief of the corresponding piece on each blueprint.
  for(const [k,model] of Object.entries(accessories)){
    parts[k]=model;
    parts[k+'Plan']=[...scroll('deep'),...model.map(([x,y,z,w,h,d,c])=>
      [x*.39,2.7+y*.4,.98+z*.12,w*.39,h*.4,d*.12,c]),[2.8,1.6,1.7,1.9,1.8,1,'scarlet'],[2.8,1.9,2.2,.9,1,.3,'gold']]
  }

  // Small curios. Keep the plinths on the floor when a piece is displayed.
  {
    const plinth=(w=12,d=7)=>[[0,0,0,w,1.5,d,'bark'],[0,1.5,0,w-.6,.6,d-.6,'honey'],
      [0,2.1,0,w-2,.8,d-2,'chestnut']];
    parts.amberMoth=[...plinth(),...disc(10,0,15,4.5,'chestnut'),...disc(10,.3,14,4.8,'amber'),
      ...disc(10,.7,12,4.4,'honey'),[0,6.5,3,1.5,6,.8,'ink'],[0,12,3,2,1.5,1,'navy'],
      ...pair(s=>[[s*1.2,13,3,.8,1.6,.6,'bark'],[s*2.3,10,3,3.6,2.8,1,'navy'],
        [s*4,11,3,2.3,3.4,.9,'ink'],[s*2.5,7,3,2.4,2.8,1,'ink'],[s*3.1,11.5,3.6,1.2,1.2,.3,'gold'],
        [s*5.4,6,2,.6,3,1,'sand']]),[-3,15,2.7,3,.8,.7,'cream'],[-5,13,2.6,1,1.6,.8,'white']];

    parts.swanBox=[[0,.5,0,15,5,9,'violet'],[0,1,0,15.4,.7,9.4,'gold'],[0,4.5,0,16,.8,10,'honey'],
      [0,5.3,0,15,1.4,9,'iris'],[0,6.7,0,13,.7,7,'lilac'],[0,2,5,2.5,2.7,.8,'gold'],[0,2.3,5.5,1,1,.4,'ruby'],
      ...pair(s=>pair(t=>[[s*6,0,t*3,2,1.3,2,'amber']])),
      [0,7.4,0,8,3,4,'mist'],[1,9,0,8,2,4,'ice'],[5,10,0,2,2,2,'white'],
      ...pair(s=>[[1.4,8,2*s,5.5,2,.9,'white'],[3.2,9.8,2*s,4,1.6,.8,'ice'],
        [5.2,11,2*s,2,1.8,.8,'white'],[-4.4,14.7,s*1.6,.8,.8,.3,'ink']]),
      [-4.2,8.6,0,2,3.2,2.5,'ice'],[-3.2,11.7,0,2,3,2,'white'],[-4.2,14,0,3.5,2.4,3,'ice'],
      [-6.6,14,0,1.8,1.1,1.6,'amber']];

    parts.coralTree=[...band(0,8,1,'honey'),...band(1,10,2.6,'deep'),...band(3.6,11,1,'teal'),
      ...band(4.6,9,.7,'sand'),[0,5,0,3,5,3,'ruby'],[.5,9.5,.4,2,7,2,'vermilion'],
      [1,16,.5,1.3,2,1.3,'coral'],[-1.3,12,.7,3,1.7,1.7,'scarlet'],[-2.4,13,.7,1.5,2.8,1.5,'red'],
      ...pair(s=>[[3.5*s,7.4+s,.3*s,6,2,2,'vermilion'],[5.5*s,8+s,s*.4,2,5.6,2,'scarlet'],
        [5.5*s,13.6+s,s*.4,1.6,1.4,1.6,'coral'],[7*s,10+s,0,3,1.5,1.6,'red'],[8*s,11+s,0,1.2,2.5,1.3,'coral'],
        [0,6.5,s*2.3,1.6,1.8,4,'ruby'],[-1.3*s,7,s*4,3.8,1.6,1.5,'vermilion'],
        [-2.5*s,8,s*4,1.4,3.6,1.4,'coral']])];

    parts.divingHelm=[...band(0,16,1.4,'chestnut'),...band(1.4,15,1.4,'honey'),...band(2.8,11,2,'bark'),
      ...band(4,14,8,'timber'),...band(12,12,2,'oak'),...band(14,8,1.4,'honey'),
      ...disc(8,6.5,10,2.5,'bark'),...disc(8,7.6,9,1.6,'honey'),...disc(8,8.3,7.5,1,'deep'),
      [-1.6,8.6,8.8,2,1.9,.5,'sky'],[0,7.7,9,7.5,.7,.7,'amber'],
      ...pair(s=>[[1.4*s,4.5,9,.65,7,.7,'amber'],[7*s,6,0,2,5,5,'honey'],
        [8*s,6.5,0,1,4,4,'navy'],[8.5*s,8,0,.5,.8,4,'oak'],[4.4*s,12,-1,1.7,2,2,'cream']]),
      [0,6,-7,5,4,3,'bark'],[0,9,-7,3,2,3,'honey']];

    parts.musicBox=[[0,0,0,12,1,9,'amber'],[0,1,0,12,4,9,'violet'],[0,5,0,13,.8,10,'gold'],
      [0,5.8,0,11,.3,8,'garnet'],[0,4.8,-4,13,8.6,1.3,'violet'],[0,6.2,-3.3,12,6.6,.5,'honey'],
      [0,6.8,-3,10.8,5.5,.6,'iris'],[0,2,4.8,3,2.4,.8,'honey'],[0,2.8,5.3,1,1,.5,'ink'],
      ...band(6,7,.8,'gold'),...band(6.8,6,.5,'navy'),[6.7,2.7,0,2,1,1,'steel'],[8,2.6,0,1,2.6,1,'honey'],
      ...pair(s=>[[s*4.8,1,4.6,.8,4,.6,'gold'],...disc(9+s,1.4,3.4,2,'gold',s*2-.8),
        [s*2,9+s,1,1.1,6-s,1.3,'honey']]),[0,14,1,5.1,1.8,1.6,'gold']];

    // Two scalloped valves, fanning around the hinge behind the pearl.
    parts.pearlShell=[...band(0,9,1.2,'rose'),...band(1.2,13,1.4,'pink'),...band(2.6,15,1,'petal'),
      ...band(3.6,13,.5,'pearl'),
      ...Array.from({length:9},(_,i)=>{
        const x=i-4,h=12-.46*x*x;
        return [[x*1.6,3,-4.8,2,h,2,'pink'],[x*1.6,3.3,-4,1.6,h-.65,1.5,i%2?'petal':'pearl'],
          [x*1.6,2.5,5.6-.22*x*x,1.9,1.7,2,i%2?'petal':'pearl']]
      }).flat(),...band(4,6,1.7,'mist'),...band(5.7,8,4,'ice'),...band(9.7,6,1.7,'white'),
      [-1.6,8.5,3.4,2,1.6,.9,'white']];

    parts.operaMask=[...plinth(),[0,2.8,-1.5,2,7,2,'bark'],
      ...disc(10,0,13,4,'garnet'),[0,4,1.2,7,9,3,'ruby'],[0,7,2,4,9,2.7,'scarlet'],
      [0,7.8,3.6,1.6,4,1.8,'gold'],[0,5.7,3,4,.9,1,'ink'],[0,4.5,3,2,1,1,'cream'],
      ...pair(s=>[[3.6*s,9,2.7,4.4,2,1.5,'ink'],[3*s,9.4,3.5,2,.8,.6,'cream'],
        [3*s,11.2,3.2,3.4,1,1,'honey'],[5.3*s,12,2.4,2,1.3,1.6,'gold'],
        [6*s,13,1.5,1.5,2.7,1.6,'honey'],[4.2*s,7,2.8,2,1.8,1,'gold'],[3.5*s,5.4,2.3,1.4,2,1.5,'amber'],
        [6.7*s,8,0,1.6,4,2.2,'gold'],[7*s,5,0,1,3.3,1,'vermilion'],[3*s,14,1.2,2,2.5,1.6,'honey']]),
      ...jewel(0,14,3.1,'honey','gold'),[0,13.3,4.2,1.7,2,.8,'jade']];

    // Brass meridian and slanted ecliptic encircle a lapis sphere.
    parts.starGlobe=[...band(0,10,1.4,'bark'),...band(1.4,9,.9,'gold'),...band(2.3,4,3,'amber'),
      ...band(5.1,6,1.8,'deep'),...band(6.9,9,6,'sea'),...band(12.9,6,1.6,'blue'),
      ...Array.from({length:32},(_,i)=>{
        const a=i*PI/16;
        return [6.9*cos(a),9.3+6.9*sin(a),0,1.45,1.45,1.5,'honey']
      }),...pair(s=>[[0,9.5,4.4*s,1.4,1.5,.8,'cream'],[-.9,13.8,1.4*s,1,1,1,'white'],
        [-2.6,11,3.8*s,1,1,.8,'sky'],[2,7.5,4*s,1,1,.8,'gold'],[4.5*s,10,0,.7,1.1,1,'cream']]),
      ...Array.from({length:28},(_,i)=>{
        const a=i*PI/14;
        return [7.4*cos(a),9.4+2.8*cos(a),7.4*sin(a),1.7,1.2,1.7,i%7?'gold':'amber']
      }),[0,16.5,0,1.4,2,1.4,'gold']];

    parts.moonHarp=[...plinth(13),...loop(1.5,11,8,2.8,'amber',3,0,[0,1,2,3,13,14,15]),
      ...loop(1.5,11,7.6,2.2,'gold',1.1,1.5,[0,1,2,3,13,14,15]),
      [-.1,17.3,0,4,1.6,2.8,'honey'],[2.2,16.1,0,3,1.8,2.6,'gold'],[4.7,15.4,0,3.8,1.9,3,'honey'],
      [5.5,3,0,1.8,13,2.2,'amber'],[5.5,5,1,1.1,9,1.3,'gold'],[2,3,0,9,2.5,3,'sea'],
      ...Array.from({length:5},(_,i)=>[-3.3+i*1.65,4.6,0,.6,13-i*.65,.7,i%2?'sky':'ice']),
      ...jewel(5.6,15,1.7,'sea','sky'),[-6.5,10,2,1.2,2.4,.7,'white']];

    parts.tideClock=[...plinth(),[0,2.9,0,9,13,5,'bark'],[0,3,2.4,7,9,1,'navy'],
      ...pair(s=>[[4*s,3,2.6,1.4,11,1.6,'timber'],[4*s,3,3,1.7,1,1.4,'honey']]),
      [0,6,3.2,.7,6,1,'gold'],...disc(6,3.5,3.6,1,'honey'),[0,10,0,11,1,6,'oak'],
      ...disc(14.5,0,11,5.4,'chestnut'),...disc(14.5,2.7,9.5,1.6,'gold'),...disc(14.5,3.6,8,.9,'deep'),
      [0,14.4,4.1,.9,3,.6,'white'],[1.2,14.1,4.1,3,1,.6,'cream'],[0,13.8,4.5,1.5,1.5,.5,'honey'],
      [0,19.5,0,4,1.6,3,'honey']];

    parts.glassBeacon=[...band(0,13,1.3,'deep'),...band(1.3,11,1,'teal'),...band(2.3,9,4,'sea'),
      ...band(6.3,7,4.7,'sky'),...band(11,6,2,'teal'),...band(12.8,11,1,'deep'),
      ...band(13.8,10,.7,'gold'),...band(14.5,6,3.8,'honey'),...band(18.3,9,1,'jade'),
      ...band(19.3,6,1.2,'aqua'),...band(20.5,3,1.4,'ice'),[0,21.9,0,1,1.5,1,'gold'],
      ...pair(s=>[[-1.8,2.4,4.5*s,1.4,4,.6,'sky'],[-1.6,6.4,3.5*s,1.2,5,.6,'ice'],
        [.8,7.5,3.5*s,1.6,2,.6,'deep'],[0,14.6,3*s,3.5,3.6,1,'cream'],
        ...pair(t=>[[2.8*s,14.4,2.8*t,1,4,1,'deep']])])];

    parts.crownRelic=[...band(0,13,1.6,'garnet'),...band(1.5,15,1.2,'honey'),...band(2.7,14.5,2.5,'amber'),
      ...band(5.2,15,1,'gold'),...band(6.2,12,1.8,'ruby'),...band(8,8,1.2,'garnet'),
      ...pair(s=>[[s*6.8,5.6,0,2.2,4,5,'gold'],[s*7.6,9.6,0,1.5,2,2,'honey'],
        [s*5.4,3.2,5.5,2,1.7,1.7,'teal'],[s*3,5.7,5.5,2.4,3,2,'gold'],
        [s*4.4,8.5,5,2.5,2,1.7,'honey'],[s*5.2,10.5,4.7,1.6,2.4,1.6,'gold'],
        [s*4,12.8,4.7,2.2,1.3,1.6,'cream'],[s*3,14,4.7,1.4,1.2,1.4,'gold']]),
      [0,5,6,4,5.5,2,'gold'],[0,10,6,2,2.5,2,'honey'],
      ...jewel(0,6,7.5,'ruby','coral'),[0,5,8.6,2,2,.4,'vermilion']];
  }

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
    if(k==='climbClip'||k==='sampleVial')return [0,.18,-.38];
    if(k==='boatTicket'||k==='rescueWhistle')return [0,.32,.19];
    if(accessories[k])return [0,.21,0];
    if(k==='wood'||k==='iron'||k==='steel')return [.58,0,0];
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
  // Return a detached copy of the source boxes and the grounded display transform.
  function collectible(k){
    if(!World.collectibles.includes(k))return;
    const {rig,tx,tz,size,turn}=cache.get(k)||fit(k);
    const boxes=rig.parts[k].map(box=>box.slice());
    const colors=new Set(boxes.map(box=>box[6]));
    return {id:k,name:World.db[k],boxes,
      palette:Object.fromEntries([...colors].map(c=>[c,rig.palette[c]])),
      scale:size/16,translation:[tx/16,0,tz/16],yaw:turn}
  }
  return {draw,collectible}
})();
