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
    garnet:'#671032',ruby:'#ba0c35',vermilion:'#ef2549',coral:'#ff6377',pearl:'#ffbcc1',
    carmine:'#ce485b',salmon:'#ff8590',ivory:'#ffe5d0',sear:'#753328',glaze:'#c9622d',
    nacre:'#eff0e5',brine:'#b7cbc2',shell:'#89a6a5',patina:'#58787b',kelp:'#40564e',
    carapace:'#2e4854',claw:'#934639',sepia:'#764451',plum:'#955e69',mauve:'#bb9191',
    membrane:'#d6c7c4',ochre:'#c08d33',saffron:'#ecc541',
    flourDust:'#fff7e4',meal:'#e9ddc8',straw:'#f2d991',wheatGold:'#dcb875'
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
  parts.goldOre=[...band(0,12,3,'navy'),...band(3,10,3.8,'slate',-.65),...band(6.8,7,1.7,'steel',-1.25),
    ...[[-2,7.6,1.3],[2.6,4.9,3.6],[-4.3,2.4,3.5],[4.85,1,-1],[-.4,3,-4.31]].flatMap(([x,y,z])=>[
      [x,y,z,3.56,2.43,3.46,'amber'],[x,y+1.28,z,3.23,1.88,3.22,'honey'],
      [x-.31,y+3.14,z,2.41,.63,2.33,'gold'],[x-.85,y+3.77,z+.36,1.04,.34,1.29,'cream']
    ]),[-1.68,3.93,4.4,3.8,.94,.86,'honey'],[.44,4.74,4.63,1.48,1.06,.82,'gold']];
  parts.auricSteel=[[0,0,0,15,1.27,8,'navy'],[0,1.27,0,14.71,.73,7.76,'amber'],
    [0,2,0,14.5,1.04,7.51,'deep'],[0,3.04,0,14,.89,7.29,'gold'],
    [0,3.93,0,13.56,1.66,6.92,'steel'],[0,5.59,0,12.91,.84,6.31,'ice'],
    [2.1,6.43,0,1.86,.28,6.48,'gold'],[2.1,3.87,0,1.86,1.86,7,'honey'],
    [2.1,5.73,0,1.86,.7,6.44,'honey'],[-3.41,6.43,0,1.31,.24,5.55,'white']];
  parts.heartwood=[[0,0,0,14,9,5,'bark'],[0,1.2,0,14,6.6,7.8,'chestnut'],
    [0,2,0,14,5,9,'bark'],[-1,7.7,.9,11,.62,4.9,'timber'],[-3,8.9,-1,6,.56,1.6,'chestnut'],
    [4.35,8.25,-.7,2.66,2.4,2.88,'bark'],[5.97,9.66,-.7,3,1.23,2.57,'moss'],
    [7.44,10.83,-.7,2.3,1.35,1.78,'leaf'],[8.38,12.03,-.7,1.58,.8,1.2,'lime'],
    ...pair(s=>[[s*7,1.46,0,.34,6.13,6.17,'sand'],[s*7,2.43,0,.37,4.19,7.81,'oak'],
      [s*7.23,1.74,0,.34,5.55,4.58,'rose'],[s*7.25,2.28,0,.35,4.47,5.52,'rose'],
      [s*7.5,2.87,0,.35,3.28,3.26,'red'],[s*7.73,3.69,0,.21,1.61,1.62,'bark'],
      [1,3.99,s*4.52,11,.78,.41,'chestnut'],[-2,5.84,s*4.54,8,.47,.44,'timber']])];
  parts.flaxCord=[...[-1,0,1].flatMap(i=>[
    [0,0,i*1.83,6.14,1.91,1.79,'oak'],[0,14.41,i*1.83,6.14,1.91,1.79,'cream'],
    ...pair(s=>[[s*4.15,1.79,i*1.83,2.37,12.81,1.78,'wheatGold'],
      [s*4.84,2.41,i*1.83,1.19,11.42,1.4,'straw'],[s*3.11,13.22,i*1.83,2.94,2.31,1.79,'sand'],
      [s*3.11,.81,i*1.83,2.94,2.23,1.79,'sand']])
  ]),[0,6.26,0,11.31,3.45,5.85,'jade'],[0,8.41,0,11.42,.81,6,'teal'],
    [-.51,6.08,2.96,2,3.79,1.11,'aqua'],[5.88,2.31,.92,1.5,5.52,1.54,'straw'],
    [6.94,1.01,.92,2.73,1.59,1.66,'cream'],[8.32,.23,.92,1.52,1.38,2.12,'sand']];
  parts.reefPearl=[...band(0,8,1.52,'deep'),...band(1.52,11,1.56,'jade'),...band(3.08,13,.75,'aqua'),
    ...band(3.83,8,1.74,'lilac'),...band(5.57,10,2.41,'sky'),...band(7.98,10,1.95,'ice'),
    ...band(9.93,8,1.83,'brine'),...band(11.76,5,1.12,'nacre'),
    [-1.54,12.85,.62,2.51,.43,2.71,'white'],
    ...pair(s=>[[-3,7.69,s*4.24,1.35,1.98,1.57,'blue'],[-1.37,7.1,s*5,2.35,1.15,.59,'blue'],
      [.5,6.84,s*5,2,1.07,.56,'teal'],[2.56,7.71,s*4.75,2.22,1.09,1.06,'teal'],
      [2.46,8.8,s*4.69,1.21,1.62,1.01,'aqua'],[-2,10.11,s*3.62,1.86,1.17,1.2,'white']])];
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

  // Fish stand on the lower fin in the rotating preview. Keep the eye,
  // gill and flank markings on both sides, including the narrow tail stock.
  function fish(back,side,belly,fin,h,marks){
    const mid=h+1.5,tail=min(3.5,mid-1.04);
    const section=(x,w,r,d)=>[
      [x,mid-r,0,w,r*.56,d*.78,belly],
      [x,mid-r*.44,0,w,r,d,side],
      [x,mid+r*.56,0,w,r*.44,d*.78,back]
    ];
    return [
      ...section(-8.75,2.5,h*.42,2.2),...section(-6.1,2.8,h*.83,4.3),
      ...section(-1.2,7,h,5),...section(3.6,2.6,h*.74,4),...section(5.8,1.8,h*.38,2.4),
      [-9.55,mid-.57,0,1.25,.42,2.44,back],
      [-.49,mid+h,0,4.32,1.26,.84,back],[-1.33,mid+h+1.26,0,2.52,1.25,.72,fin],
      [-2.1,0,0,2.6,1.6,.91,fin],[7.3,mid-1.98,0,1.41,3.96,1.25,fin],
      ...pair(s=>[
        [8.6,mid+s*2.12-1.26,0,1.4,2.52,1.07,fin],[9.72,mid+s*tail-1.04,0,1.08,2.08,.85,fin],
        [-6.61,mid-.23,s*2.16,1.02,1,.39,'ink'],
        [-4.47,mid-h*.36,s*2.5,.41,h*.85,.26,back],
        [-2.65,mid-.98,s*2.65,2.61,.99,.72,fin],[-1.12,mid-1.45,s*2.86,1.41,.92,.68,fin],
        ...marks.map(([x,y,w,r,c])=>[x,mid+y,s*2.5,w,r,.27,c])
      ])
    ]
  }
  parts.silverSprat=fish('sea','mist','ice','sky',2.42,[[-.9,.15,5.79,.61,'white']]);
  parts.stripedMackerel=fish('deep','teal','ice','aqua',3.12,
    [-3.2,-1.32,.56].flatMap(x=>[[x,.91,.71,1.27,'deep'],[x+.42,.29,.71,.75,'deep']]));
  parts.coralBream=fish('rose','salmon','ivory','honey',4.73,
    [[-2.79,1.12,.74,.74,'cream'],[-.65,.41,.73,.73,'cream'],[1.15,1.43,.85,.85,'cream']]);
  parts.blueBass=fish('navy','sea','sky','blue',3.64,
    [[-3.35,.28,.77,.77,'ice'],[-2,1.36,.74,.74,'sky'],[-.66,.59,.84,.84,'ice'],[1,1.15,.78,.78,'sky']]);
  parts.violetGrouper=fish('violet','iris','lilac','pink',4.68,
    [[-3.2,.45,.64,.64,'white'],[-1.73,1.03,2,.53,'gold'],[-1,.33,.54,2,'gold'],[1,.19,.86,.86,'white']]);
  parts.goldenTuna=[...fish('navy','sea','ice','gold',3.97,[[-1.1,.22,6.53,.58,'honey']]),
    [-1.7,11.87,0,1.4,1.61,.63,'gold'],[3.1,8.39,0,1,1.47,.71,'gold'],
    [4.51,8.39,0,.8,.74,.65,'gold'],[5.73,6.9,0,.72,.86,.52,'gold']];

  parts.prawn=[
    [-5.13,.54,-2.7,5.86,3.63,4.42,'shell'],[-5.8,1.24,-.42,4.55,2.16,.57,'brine'],
    [-5.02,4.17,-2.86,4.36,.46,1.54,'brine'],[-8.42,2.13,-4.08,4.08,.97,1.15,'patina'],
    [-10.53,2.23,-4.5,1.8,.7,.75,'shell'],
    // Dark seams mark each joint along the curved abdomen.
    ...[[-1.12,-3,4.33],[1.12,-2.79,4.1],[3.37,-1.95,3.68],[5.39,-.73,3.35],
      [6.52,.99,3],[6.43,2.83,2.67],[5.06,4.07,2.25]].flatMap(([x,z,w],i)=>[
        [x,.36,z,i<4?2.34:2.65,w*.88,w,'brine'],
        [x+(i<4?.84:0),.41,z+(i<4?0:.72),i<4?.52:2.69,w*.92,i<4?w+.12:.57,'patina']]),
    [3.33,.4,4.07,3.16,1.18,1.8,'shell'],[1.44,.34,4.07,2.3,.91,2.04,'patina'],
    ...pair(s=>[
      [2.29,0,4.07+s*1.66,3.35,1.12,1.78,'shell'],[1.14,.04,4.07+s*2.62,2.36,.81,1.29,'patina'],
      [-7.86,2.73,-2.7+s*1.93,.98,1,.87,'ink'],
      ...[0,1,2,3,4].map(i=>[-8.39-i*1.48,1.97-i*.26,-2.7+s*(.82+i*.51),1.74,.54,.63,'shell'])
    ]),
    ...[-5.82,-3.86,-1.9,.06].flatMap((x,i)=>[[x,1.11,.75-i*.14,.71,.67,2.39,'shell'],
      [x-.46,.78,2.05-i*.14,1.17,.58,.74,'brine']])
  ];

  // Rounded cross-sections along the mantle, with flattened sides against the ground.
  const mantle=(x,z,w,h,d,c)=>[
    [x,0,z,w,h,d*.59,c],[x,h*.18,z,w,h*.57,d,c],[x,h*.07,z,w,h*.82,d*.84,c]
  ];
  parts.squid=[
    ...mantle(-4.5,0,3.68,3.42,4.72,'membrane'),...mantle(-2.18,0,1.11,4.22,6.17,'mauve'),
    ...mantle(1.36,0,6.12,4.76,5.94,'nacre'),...mantle(5.68,0,2.58,4.25,5.28,'nacre'),
    ...mantle(8.12,0,2.43,3.61,4.4,'membrane'),...mantle(10.21,0,1.84,2.62,3.19,'nacre'),
    ...mantle(11.82,0,1.52,1.39,1.71,'membrane'),
    ...[7.81,11.33,13.1,10.36,7.31,4.2].map((d,i)=>[3.73+i*1.5,.74,0,1.53,.91,d,i===2?'mauve':'membrane']),
    ...pair(s=>[
      [-4.98,1.85,s*2.31,1.09,1.05,.62,'ink'],[-1.12,3.11,s*2.55,1.52,.91,.34,'mauve'],
      [1.14,3.25,s*2.52,.94,.72,.33,'mauve'],[4.26,1.63,s*4.71,1.06,.24,.61,'mauve'],
      ...[0,1,2,3].flatMap(i=>{
        const z=s*(.46+(i%2)*1.11),y=i<2?.19:1.36,x=-8.16-i*.33;
        return [[-7.12,y,z,2.83,1.24,1.1,'nacre'],[x-.58,y*.51,z*1.6,2.6,.91,1.15,'membrane'],
          [x-2.3,y*.31,z*1.6+s*(i-1)*.52,1.67,.67,.98,'nacre']]
      }),
      [-7.75,.47,s*2.59,3.82,.98,1.06,'membrane'],[-10.51,.23,s*3.54,2.35,.77,1.22,'mauve'],
      [-12.69,.09,s*3.7,2.24,.72,.93,'membrane'],[-14.51,0,s*3.03,2.03,.9,1.44,'nacre']
    ]),
    ...[[-.69,.3],[1.11,-1.07],[2.08,1.35],[3.38,.45]].map(([x,z])=>[x,4.7,z,.77,.23,.77,'mauve'])
  ];

  // Arms rest at different heights. The pale suckers follow the inside of each bend.
  function octopusArm(side,path){
    return path.slice(1).flatMap(([x,z,y=0],i)=>{
      const [u,v]=path[i],dx=x-u,dz=z-v,length=hypot(dx,dz);
      const r=1.33-i*.98/(path.length-2),cx=(x+u)/2,cz=(z+v)/2;
      const arm=[cx,y,cz,1.51*r+.82*Math.abs(dx),r*1.61,1.51*r+.82*Math.abs(dz),i<2?'sepia':'plum'];
      if(i===0)return [arm];
      const d=min(1.03,r*1.35);
      return [arm,[cx-side*.88*r*dz/length,y+r*1.08,cz+side*.88*r*dx/length,d,d*.84,d,'ivory']]
    })
  }
  parts.octopus=[
    ...octopusArm(1,[[0,-2],[.4,-4],[1.2,-6],[3,-7.5],[5,-8],[7,-7.6],[9,-6.6,.32],[10.4,-5.6,.45]]),
    ...octopusArm(1,[[-.6,-2],[-1.4,-4.3],[-2,-6.7],[-1.7,-9.4],[0,-11.1],[2.8,-11.6],[4.94,-11.25]]),
    ...octopusArm(-1,[[-1,-1.5],[-3.6,-3.3],[-5.5,-5.3],[-6.3,-7.4],[-7.1,-9.3],[-9.8,-9.7],[-11,-8.3],[-11.15,-6.1]]),
    ...octopusArm(-1,[[-1,-.5],[-3.6,-1],[-6.8,-1.7],[-9.7,-3.2,.47],[-13.5,-3,1.26],[-15.8,-2.1,2.2],[-16,.1,2.95],[-14,1,3.44]]),
    ...octopusArm(-1,[[-1,0],[-3.6,1,.59],[-6.3,1.4,.38],[-8.9,1.35],[-11,2.2],[-13.9,3],[-14.5,4.8],[-12.8,5.45]]),
    ...octopusArm(1,[[-.8,1],[-3,3.4],[-5.9,5],[-7.9,6.4],[-9.2,8.9],[-12,10.3],[-14.6,10.25]]),
    ...octopusArm(-1,[[.3,1.8],[.1,4],[-.65,6.2,.56],[-2.5,8.8,1.63],[-4.3,10.5,2.61],[-4.5,12.3,3.52],[-2.4,13,4.27],[-1.3,11.8,4.74]]),
    ...octopusArm(1,[[1,2],[3,4],[5.4,5.3],[8.5,7.5],[9.1,9.6],[8.4,11.3],[6.15,12.6],[4.3,12.5]]),
    ...mantle(.78,0,4.02,4.23,6.52,'sepia'),...mantle(3.64,-.22,2.05,5.14,6.27,'sepia'),
    ...mantle(5.66,-.47,2.13,6.39,7.96,'plum'),...mantle(8.35,-.73,3.32,6.91,8.61,'plum'),
    ...mantle(10.9,-.81,1.93,5.87,7.35,'plum'),...mantle(12.49,-.88,1.38,4.21,5.15,'plum'),
    ...pair(s=>[
      [1.36,2.07,s*3.14,1.98,1.61,1.04,'plum'],[1.02,2.51,s*3.61,1.12,.65,.29,'ink'],
      [8.83,4.67,-.73+s*3.59,1.09,.7,.32,'sepia'],[7.36,2.71,-.73+s*4.29,.93,.74,.27,'mauve']
    ]),
    [5.82,6.28,.57,.91,.28,1.13,'mauve'],[7.85,6.8,-1.24,1.27,.28,.81,'mauve']
  ];
  parts.swimmingCrab=[
    [0,.62,0,10.78,2.79,8.62,'nacre'],[0,2.13,0,14.08,2.03,6.6,'patina'],
    [0,4.16,0,10.69,1.29,6.1,'shell'],[0,3.93,0,7.64,1.53,7.61,'shell'],
    ...pair(s=>[
      [s*7.6,3.03,0,2.44,.88,1.56,'patina'],[s*3.21,3.19,3.92,.89,.96,.83,'ink'],
      [s*2.15,5.37,1.39,1.32,.28,1.19,'nacre'],[s*4,5.37,-.74,1,.27,.96,'brine'],
      [s*1.19,5.37,-2,1.09,.27,1.16,'nacre'],[s*3.14,5.36,-2.19,.88,.29,.64,'patina'],
      ...[-4.7,-2.38,-.06,2.26].flatMap((z,i)=>[
        [s*6.81,1.35,z,4.49,1.38,1.24,'shell'],[s*9.44,.45,z-.47,1.66,1.93,1.26,'patina'],
        [s*10.87,0,z-.94,2.01,1.14,i===0?2.93:1,'brine']]),
      [s*6.71,.98,4.24,4.05,1.94,2.84,'patina'],[s*9.18,1.06,5.81,3.68,2.84,3.16,'shell'],
      [s*9.93,1.26,8.46,1.87,2.39,3.48,'patina'],[s*7.49,1.19,8.23,1.52,1.83,2.76,'brine'],
      [s*9.62,1.48,10.69,1.04,1.47,1.35,'carapace']
    ])
  ];
  parts.yellowCroaker=[
    ...fish('patina','saffron','cream','ochre',3.02,[[-.96,.28,6.65,.57,'cream']]),
    [2.37,7.16,0,4.02,1.15,.74,'patina'],[3.94,6.66,0,1.82,1,.74,'ochre'],
    ...pair(s=>[[-2.62,3.46,s*2.99,2.34,.85,.48,'ochre'],[-1.14,2.89,s*3,1.26,.8,.65,'ochre']])
  ];
  parts.cod=[
    ...fish('kelp','shell','nacre','patina',3.27,[[-1.37,-.02,6.7,.49,'nacre'],
      [-3.28,.92,1.06,.86,'kelp'],[-1.7,1.24,.94,.68,'ochre'],[-.29,.72,.79,.74,'kelp'],
      [1.15,1.31,.86,.65,'kelp']]),
    [-4.13,7.32,0,2.05,2.18,.91,'patina'],[-4.55,9.5,0,1.18,.82,.74,'kelp'],
    [3.74,7.13,0,2.35,1.99,.81,'patina'],[-8.95,1.36,0,.55,2.22,.53,'brine'],
    [-8.59,1.04,0,1.11,.48,.48,'nacre'],[8.86,2.18,0,1.73,5.27,1.09,'patina'],
    ...pair(s=>[[3.42,4.73,s*2,2.62,.43,.29,'nacre'],[4.08,5.83,s*1.97,.82,.79,.39,'kelp']])
  ];
  parts.lobster=[
    [-2.12,2.11,0,7.88,4.49,6.14,'carapace'],[-1.74,6.6,0,6.08,1.23,4.7,'patina'],
    [-6.44,4.3,0,2.15,1.65,1.48,'patina'],
    ...[0,1,2,3,4].flatMap(i=>[
      [2.65+i*1.91,1.73-i*.24,0,1.74,4.67-i*.38,5.93-i*.51,'kelp'],
      [3.57+i*1.91,1.79-i*.24,0,.38,4.27-i*.38,5.72-i*.51,'patina']]),
    [12.37,.38,0,3.05,1.71,2.44,'carapace'],
    ...pair(s=>[
      [11.96,0,s*2.14,2.86,1.52,2.2,'patina'],[-5.72,5.4,s*2.27,1.01,1.14,1.05,'ink'],
      ...[-3.76,-1.45,.86,3.17].flatMap(x=>[
        [x,2.33,s*3.93,1.17,1.34,2.49,'carapace'],[x+.5,.59,s*5.47,1.12,2.71,1.25,'kelp'],
        [x+1.22,0,s*6.27,1.85,1,1.05,'claw']]),
      [-5.62,2.23,s*4.51,2.51,2.32,4.59,'kelp'],[-8.45,0.72,s*6.17,4.76,3.99,4.35,'carapace'],
      [-8.45,4.71,s*6.17,3.88,.74,3.32,'kelp'],[-12.22,1.1,s*7.44,3.17,3.33,1.85,'patina'],
      [-12.03,1.41,s*4.78,2.89,2.44,1.29,'claw'],[-14.22,1.74,s*7.01,1.3,1.99,1.22,'claw'],
      ...[0,1,2,3,4,5].map(i=>[-6.58-i*1.76,4.56+i*.28,s*(1.21+i*.5),1.92,.71,.76,'patina'])
    ])
  ];

  // Fresh plants have stems with a different crown for each harvest.
  const leaves=pair(s=>[[2*s,1,0,4,1.6,2,'moss'],[3.7*s,2,0,3,1.7,2.4,'leaf'],[4.6*s,3.6,0,2.2,.65,1.5,'lime']]);
  const stalk=[[0,0,0,1.4,9,1.5,'moss'],...leaves];
  const openJug=[...band(0,8,1,'sea'),...band(1,10,2,'blue'),...band(3,12,4,'blue'),
    ...band(7,12,.9,'aqua'),...band(7.9,10,1.3,'sky'),...band(9.2,7,1,'mist'),
    ...band(10.2,5,2.1,'sky'),...band(12.3,6,.8,'ice'),
    [5.6,4.3,0,4.5,1.2,1.6,'sea'],[7.6,5,0,1.6,5,1.7,'sky'],[5.7,9.5,0,5.1,1.3,1.6,'ice'],
    [-2.2,4,6,1.2,3,.5,'ice'],[-2,7,5,1,2,.7,'white']];
  parts.waterJug=[...openJug,...band(13,4.8,1.4,'oak')];
  parts.milk=[...band(0,8,1,'mist'),...band(1,9,8,'white'),...band(9,7,1.6,'ice'),
    ...band(10.6,5,3,'white'),...band(13.6,5.8,1.2,'blue'),...band(14.8,5.8,.4,'sky'),
    ...band(3,9.25,4.3,'blue'),...pair(s=>[...disc(5,4.65*s,2.7,.5,'white')])];
  parts.petEgg=[...band(0,6,1,'deep'),...band(1,9,1.6,'jade'),...band(2.6,11,4.9,'teal'),
    ...band(7.5,10,2.7,'aqua'),...band(10.2,8,2.2,'aqua'),...band(12.4,5.5,1.2,'ice'),
    ...pair(s=>[[-2,4,s*5.5,2,2,.5,'jade'],[1.4,6,s*5.5,1,1,.5,'gold'],[2,8,s*5,1.5,1.5,.5,'teal'],
      [s*5.5,5,0,.5,2,2,'ice']])];
  parts.egg=[...band(0,6,1,'oak'),...band(1,9,1.6,'sand'),...band(2.6,11,4.9,'cream'),
    ...band(7.5,10,2.7,'cream'),...band(10.2,8,2.2,'cream'),...band(12.4,5.5,1.2,'white'),
    ...pair(s=>[[-2,4,s*5.5,.9,.8,.35,'oak'],[1.4,6,s*5.5,1,1,.33,'sand'],[2,8,s*5,.8,.8,.35,'sand']])];
  parts.butter=[[0,0,0,15,1,9,'mist'],[0,.94,0,15,.56,9,'ice'],[0,1.5,0,12,4,6,'gold'],
    [0,5.5,0,12,.8,6,'cream'],[-4.8,1.6,0,2.5,4.1,6.4,'honey'],[-4.8,5.6,0,2.5,.7,6.4,'cream'],
    ...pair(s=>[[6.9*s,1.4,0,1.4,1,8,'white'],[7.7*s,2,0,1.1,1,7,'ice']])];
  const calyx=y=>[[0,y,0,3,1.3,6,'moss'],[0,y+.1,0,7,1.2,2.4,'leaf'],
    [0,y+1,0,1.5,1.6,1.5,'moss'],[1,y+2,0,1.8,1,1.7,'lime']];
  parts.strawberry=[...band(0,3.5,1.8,'rose'),...band(1.8,6,2,'scarlet'),
    ...band(3.8,8.5,2.4,'scarlet'),...band(6.2,11,4.3,'red'),...band(10.5,9,1.2,'scarlet'),
    ...calyx(11.6),...pair(s=>[[0,4.4,4.3*s,1,1,.4,'gold'],[0,9,5.5*s,1,1,.4,'gold'],
      ...pair(d=>[[2.3*d,7,5.5*s,.9,1,.4,'cream'],[5.5*d,8,1.5*s,.44,1,1,'gold']])])];
  parts.blueberry=[...calyx(4),...[[-3,-1,0],[3,-2,.6],[.4,3.3,0]].flatMap(([x,z,y])=>[
    ...band(y,5,1.3,'navy',x,z),...band(y+1.3,7,3.7,'violet',x,z),...band(y+5,5.5,1.3,'iris',x,z),
    [x,y+6.3,z,3,.3,1,'navy'],[x,y+6.3,z,1,.3,3,'navy'],[x-1.5,y+6.3,z+1,1,.3,1,'lilac']
  ])];
  for(const [k,base,glint,cap] of [['strawberryJam','ruby','red','scarlet'],['blueberryJam','violet','iris','blue'],
    ['appleJam','amber','honey','vermilion'],['honey','amber','gold','timber']]){
    parts[k]=[...band(0,9,1,'mist'),...band(1,11,7.5,base),...band(8.5,11,1,glint),...band(9.5,9,1.3,'ice'),
      ...band(10.8,10.6,1.8,cap),...band(12.6,10.6,.48,'cream'),
      ...pair(s=>[[0,2.1,5.5*s,6.2,5.5,.6,'cream'],...disc(4.8,5.95*s,3.6,.44,k==='appleJam'?'ruby':base),
        [k==='appleJam'?.83:0,5.9,6.2*s,2,1,.35,k==='honey'?'gold':'leaf'],[-3.8,4.3,4.62*s,.9,4,.41,'white'],
        ...[-2,0,2].map(x=>[x,11,5.3*s,1,1,.25,'white'])])]
  }
  parts.appleJam.push(...pair(s=>[[-.78,4.91,6.21*s,.67,.81,.28,'blush'],[-.19,6.19,6.23*s,.52,1.14,.36,'bark'],
    [1.49,6.78,6.25*s,1.08,.53,.35,'lime'],[0,13.08,s*2.62,8.2,.21,1.39,'vermilion'],
    [2.62*s,13.08,0,1.39,.26,8.2,'scarlet']]));
  parts.cheese=[...Array.from({length:6},(_,i)=>[[i*2-5,0,0,2.02,5,2+i*1.8,'honey'],
    [i*2-5,5,0,2.02,.6,2+i*1.8,'gold']]).flat(),
    [2,5.6,2,2,.2,2,'amber'],[4,5.6,-2,2.4,.2,2.2,'amber'],[-2,5.6,0,1.5,.2,1.5,'amber'],
    [6,2.7,2,.4,1.7,1.7,'timber'],[6,1,-2,.4,1.6,1.6,'amber'],[3,1,4.6,1.5,2,.4,'amber']];
  parts.tomato=[...band(0,8,1.6,'rose'),...band(1.6,11,1.6,'scarlet'),...band(3.2,13,4.7,'scarlet'),
    ...band(7.9,11,1.7,'red'),...band(9.6,8,.9,'red'),...calyx(10.4),
    [-2.5,6.2,6.5,1.3,1.3,.32,'blush'],[-1.8,7.9,5.5,1.5,.9,.25,'cream']];
  parts.appleFruit=[...pair(s=>band(0,5.2,1.1,'garnet',s*2.6)),
    ...band(1.1,10.7,1.3,'ruby'),...band(2.4,12.3,1.8,'ruby'),
    ...band(4.2,13.8,4.1,'vermilion'),...band(8.3,12.6,1.9,'scarlet'),
    ...pair(s=>[...band(10.2,6.9,1.15,'scarlet',3*s),...band(11.35,4.5,.75,'red',3.4*s),
      [-3.1,6.3,6.8*s,1.4,1.95,.32,'blush'],[-2.4,8.3,6.2*s,1.7,1.2,.32,'white']]),
    [0,10.1,0,1.24,3.35,1.26,'bark'],[-.52,13.45,0,1.28,1.9,1.23,'chestnut'],
    [-1.21,15.35,0,1.48,1.25,1.26,'timber'],[1.43,12.54,0,3.28,1.21,2.4,'moss'],
    [3.42,13.75,0,4.28,1.53,3.08,'leaf'],[5.39,15.28,0,2.52,1.16,1.95,'lime'],
    [3.81,15.28,0,3.2,.32,.61,'moss']];
  parts.scallion=[...[[-1.34,-.9,-1],[1.34,-.9,1],[0,1.31,0]].flatMap(([x,z,s])=>[
    [x,.8,z,2.45,4.6,2.38,'white'],[x,5.4,z,2.3,2.2,2.2,'mint'],
    [x,7.6,z,2.1,3.2,2.1,'lime'],[x+s*.71,10.8,z,1.97,3.2,1.96,'leaf'],
    [x+s*1.65,14,z,1.9,3.8+s,1.9,'moss'],[x+s*1.65,17.8+s,z,1,.18,1,'pine'],
    ...pair(t=>[[x+t*.72,0,z+t*.62,.6,.8,.63,'sand']])
  ]),...band(5.5,5.9,1.26,'rose'),...band(6.76,6,.67,'red'),[1,5.66,2.94,1.5,1.6,1.37,'red']];
  parts.ginger=[...band(0,9,1.2,'chestnut'),...band(1.2,9.5,3.7,'oak'),...band(4.9,7,1,'sand'),
    ...[[-4.5,-2.3,2.9,-1.7],[.7,-4.6,5.3,1.2],[4.9,1.5,1.74,1.9]].flatMap(([x,z,h,lean])=>[
      ...band(.9,5.4,h+1,'oak',x,z),...band(h+1.9,5.12,.66,'timber',x+lean*.5,z),
      ...band(h+2.56,5.42,1.5,'oak',x+lean,z),...band(h+4.06,4.1,.98,'sand',x+lean,z),
      [x+lean-.69,h+5.04,z+.6,1.9,.24,1.38,'cream']]),
    ...disc(3.36,3.67,6.75,4.8,'oak',-3.6),...disc(3.36,6.2,6.8,.78,'timber',-3.6),
    ...disc(3.36,6.72,5.56,.49,'gold',-3.6),...disc(3.36,7,3.2,.24,'honey',-3.6),
    [-4.51,5,7,2,.53,.28,'cream']];
  parts.garlic=[...band(0,6,.83,'oak'),...band(.83,11,5.2,'lilac'),...band(6.03,9,2.54,'ice'),
    ...Array.from({length:7},(_,i)=>{
      const x=4.34*cos(i*PI*2/7),z=4.34*sin(i*PI*2/7);
      return [[x,.84,z,3.1,1.5,3.13,'lilac'],[x,2.34,z,3.57,3.6,3.56,'white'],
        [x*.92,5.94,z*.92,3.11,1.62,3.15,'white'],[x*.72,7.56,z*.72,2.6,1.13,2.52,'ice']]
    }).flat(),...band(8.57,6.9,1.18,'white'),...band(9.75,4.51,1.43,'ice'),
    ...band(11.18,3.29,2.68,'cream',-.29),[-.29,13.86,0,3.1,.58,3.12,'sand']];
  parts.clove=[[-5,.7,7.7],[.4,-3.5,10.93],[4.3,2.13,6.86]].flatMap(([x,z,h])=>[
    ...Array.from({length:5},(_,i)=>[x*(i+1)/5,i*h/5,z*(i+1)/5,1.58+i*.16,h/5+.06,1.66+i*.13,i%2?'timber':'chestnut']),
    [x,h,z,5.7,1.32,1.63,'bark'],[x,h,z,1.6,1.32,5.74,'bark'],
    ...band(h+.67,4.51,1.91,'chestnut',x,z),...band(h+2.58,3.7,.87,'timber',x,z),
    [x-.4,h+3.45,z+.5,1.84,.33,1.2,'oak']]);
  parts.starAnise=[...band(0,6,1.87,'chestnut'),
    ...Array.from({length:8},(_,i)=>{
      const a=i*PI/4,c=cos(a),s=sin(a);
      const pod=(r,t,y,w,h,key)=>[r*c-t*s,y,r*s+t*c,w,h,w,key];
      return [pod(3.8,0,0,3.11,1.54,'bark'),pod(5.65,0,.32,2.72,1.44,'bark'),
        pod(7.44,0,.63,2.18,1.81,'chestnut'),pod(8.73,0,1.57,1.45,1.43,'timber'),
        ...pair(t=>[pod(3.59,t,1.51,1.26,1.27,'chestnut'),pod(5.11,t*1.16,1.65,1.23,1.28,'timber'),
          pod(6.4,t*.91,1.65,1.19,1.29,'oak')]),
        pod(5.29,0,1.74,1.42,.97,'amber'),pod(5.61,0,2.71,.79,.27,'sand')]
    }).flat(),...band(1.87,3.8,1.46,'timber'),...band(3.33,2.1,.35,'bark')];
  parts.dish=[...band(0,10,1,'slate'),...band(1,13,1,'ice'),...band(2,16,1,'teal'),...band(3,16,.5,'white'),
    ...band(3.5,12,.9,'amber'),...band(4.3,10,1.2,'gold',-1),...band(5.5,6,.5,'cream',-2),
    ...band(4.35,3.5,1.8,'scarlet',3,2),[3,6.1,2,1.8,.3,1.8,'red'],[-3,5.5,3,3,.8,1.6,'moss'],
    [-1,6,2.2,1.6,.6,2.3,'leaf'],[3.5,5.6,-1.5,2,.8,2,'lime']];
  // A recipe changes only the visible dish. It has no separate inventory id.
  const dishes={dish:parts.dish,strawberryJam:parts.strawberryJam,blueberryJam:parts.blueberryJam,appleJam:parts.appleJam};
  const slice=[
    [0,0,0,12,2.8,12,'timber'],[0,.4,-4,14,2.5,4.2,'oak'],[0,0,-6,11,2.7,2,'oak'],
    [0,2.8,0,10,.4,10,'cream'],[0,2.93,-4,11,.3,4,'cream']
  ];
  const toast=(base,shine)=>[...slice,
    [0,3.2,-.6,9,.6,8,base],[0,3.2,-.6,7,.6,10,base],
    [-3.6,3.8,-2,.7,.25,3,shine],[-2.8,3.8,-4,1.6,.25,.72,shine]
  ];
  dishes.strawberryToast=[...toast('ruby','blush'),...band(3.8,5,1.7,'red',1.5,1),
    [1.5,5.5,-1,5,.74,1.6,'leaf'],[1.2,5.6,-1,1.4,.73,3,'moss'],
    ...pair(d=>[[1.6+d,5.5,1.5,.75,.3,.76,'cream']])];
  dishes.blueberryToast=[...toast('violet','lilac'),...[[-1,1],[2.4,-1.5],[2.5,2]].flatMap(([x,z])=>[
    ...band(3.8,3.3,1.8,'iris',x,z),...band(5.6,2.4,.65,'violet',x,z),[x-.51,6.2,z,.75,.34,1,'lilac']
  ])];
  dishes.cheeseToast=[...toast('gold','cream'),[1,3.2,4,3,.7,4.8,'honey'],[1,1.4,6.1,3,2.3,.7,'gold'],
    [-2,3.8,1,1.7,.2,1.7,'amber'],[2,3.8,-2,2,.2,1.9,'honey'],[3,3.8,2,1,.2,1,'amber']];
  const plate=[...band(0,10,1,'slate'),...band(1,16,1.1,'ice'),...band(2,15,.38,'white')];
  const bowl=[...band(0,8,1,'deep'),...band(1,11,1.7,'jade'),...band(2.7,14,2.2,'teal'),
    ...band(4.9,15.5,1,'aqua'),...band(5.9,16,.8,'white')];
  dishes.pudding=[...plate,...band(2.38,12,.7,'timber'),...band(3,10,2,'honey'),...band(5,9,3,'gold'),
    ...band(8,8,1,'chestnut'),...band(8.95,7.6,.45,'timber'),[1.5,6,4.5,1.36,2.6,.76,'chestnut'],
    ...band(9.4,4,.9,'white',-.6),...band(10.3,2.8,2.3,'red'),[1.5,12,0,2,1,1,'leaf']];
  dishes.tomatoSoup=[...bowl,...band(6.7,14,.47,'scarlet'),...band(7.15,10,.3,'red'),
    ...band(7.45,8,.18,'cream'),...band(7.63,6,.16,'red'),[.5,7.8,0,3,.4,1.45,'leaf'],
    [-1.3,7.8,-1,2,.4,1.7,'moss']];
  dishes.tomatoSalad=[...bowl,...band(6.7,13,1.45,'moss'),
    ...[[-4,0],[2,-4],[3,3]].flatMap(([x,z])=>[...band(8.1,5,1.5,'scarlet',x,z),
      ...band(9.6,4,.5,'red',x,z),[x,10,z,2,.3,1,'gold']]),
    ...[[-2,-4],[-2,3],[4,0]].flatMap(([x,z])=>[[x,8.1,z,4,1.6,3,'leaf'],[x,9.7,z,2,1.8,2,'cream']])];
  dishes.noodles=[...bowl,...band(6.7,14,.5,'timber'),
    ...[-4,-2,0,2,4].map((z,i)=>[0,7.2,z,11-Math.abs(z),1,1.3,i%2?'gold':'cream']),
    ...pair(d=>[[d,8,0,1,5,1.2,'cream'],[4,12.8,d*.65,13,.7,.7,'oak']]),
    [-3.8,8.2,1.4,2,.6,1.5,'leaf'],[3,8.2,-1,2.4,.9,2.6,'red']];
  dishes.wideNoodles=[...bowl,...band(6.7,14,.5,'chestnut'),
    ...[-3,0,3].map((z,i)=>[i-1,7.2,z,i===1?11:8,1,2.5,i===1?'sand':'cream']),
    ...pair(d=>[[2,12.6,d*.8,15,.65,.65,'oak'],[-2.4,8,d*1.53,3.65,5.2,.77,d<0?'sand':'cream']]),
    [-2.4,13.2,0,3.65,.78,3.8,'cream'],[-3.5,13.98,0,.62,.27,3.2,'white'],
    [3.6,8.2,-1.4,3.1,.81,4.3,'moss'],[2.3,8.2,1.2,3.35,1,2.46,'leaf'],
    [4.4,9,-2.2,2.1,.62,2.4,'leaf'],[3.4,9.2,-.23,1,.49,4.8,'lime']];
  dishes.fineNoodles=[...bowl,...band(6.7,14,.5,'timber'),
    ...Array.from({length:9},(_,i)=>[0,7.2,(i-4)*1.12,11-Math.abs(i-4),.65,.73,i%2?'cream':'gold']),
    ...pair(d=>[[-2,13,d*.57,15,.61,.61,'oak']]),
    ...Array.from({length:5},(_,i)=>{
      const x=.1+i*1.11;
      return [[x,7.8,1,.65,5.88,.64,i%2?'gold':'white'],[x,7.8,-1,.65,5.88,.62,'sand'],
        [x,13.65,0,.65,.49,2.62,'cream']]
    }).flat(),
    ...[[-3,-2],[-1.5,1],[-4,2],[-4.5,0]].flatMap(([x,z])=>[
      [x,7.84,z,1.5,.72,1.34,'moss'],[x,8.56,z,.95,.28,.96,'lime']]),
    ...[-1,1.2,3.4].map(x=>[x,7.84,3+x*.25,.6,.32,.85,'bark'])];
  const tomatoRound=(x,y,z,r)=>[...band(y,r,1.25,'rose',x,z),...band(y+1.25,r,.64,'scarlet',x,z),
    ...band(y+1.89,r*.76,.3,'blush',x,z),...pair(s=>[
      [x+r*.19*s,y+2.19,z,r*.24,.18,r*.46,'red'],[x+r*.19*s,y+2.37,z+s*.4,.65,.13,.77,'cream']
    ])];
  dishes.tomatoNoodles=[...bowl,...band(6.7,14,.56,'scarlet'),
    ...[-4,-2,0,2,4].flatMap((z,i)=>[
      [-.7,7.26,z,10-Math.abs(z)*.7,1,1.22,i%2?'cream':'gold'],
      [-3+i%2,8.26,z+.8,1,1.1,2.1,'cream']
    ]),...tomatoRound(3,8,-2.7,5.6),...tomatoRound(2,8.6,2.4,6.2),
    ...[-4.1,-2.3,-.5].flatMap((x,i)=>[
      [x,8.2,.3,1.14,3.7+i*.53,1.3,'gold'],[x,8.2,-2.4,1.14,3.7+i*.53,1.3,'cream'],
      [x,11.9+i*.53,-1,1.14,1.16,3.96,'cream']]),
    [1.4,10.5,-3.2,3,.54,1.6,'leaf'],[2.2,10.5,-2.6,1.5,.7,2.9,'lime']];
  dishes.sandwich=[[0,0,0,14,2,11,'oak'],[0,2,0,13,1,10,'cream'],
    [0,3,0,14,1.5,12,'leaf'],[0,4.5,0,14,1.2,11,'scarlet'],[0,5.7,0,15,.92,12,'gold'],
    [0,6.6,0,14,1.8,11,'timber'],[0,8.4,0,12.6,.6,9.5,'cream'],
    ...pair(s=>[[3*s,3.2,5.8*s,4,1,2,'lime'],[3*s,9,-1*s,1,.2,1,'sand']])];
  // Keep the groups and box order identical for assembling and baking the pie.
  function pie(baked){
    const [bottom,edge,crust,shine]=baked?['chestnut','timber','oak','sand']:['oak','sand','cream','white'];
    const round=(y,w,h,tint)=>[1,.93,.75,.48].map((s,i,a)=>[0,y,0,s*w,h,a[3-i]*w,tint]);
    const base=[...round(0,13.4,.64,bottom),...round(.64,14.5,1.47,edge),...round(2.11,15.6,.99,crust)];
    const rim=Array.from({length:20},(_,i)=>{
      const x=7*cos(i*PI/10),z=7*sin(i*PI/10);
      return [[x,3.1,z,2.26,.69,2.26,i%2?edge:crust],[x,3.79,z,1.73,.43,1.73,i%2?crust:shine]]
    }).flat();
    const fruit=round(3.1,12.68,.44,'rose');
    const lattice=[];
    for(const x of [-5.4,-1.8,1.8,5.4])for(const z of [-5.4,-1.8,1.8,5.4]){
      if(hypot(x,z)>6)continue;
      fruit.push([x,3.54,z,2.13,.4,2.13,baked?'ruby':'vermilion'],
        [x-.24,3.94,z-.32,1.42,.15,.88,baked?'scarlet':'blush'])
    }
    // Raise alternating crossings so a ribbon passes over, then under.
    for(const x of [-3.6,0,3.6]){
      const span=x?11.6:13.8;
      lattice.push([x,3.94,0,1.42,.42,span,crust],[0,3.94,x,span,.42,1.42,crust]);
      for(const z of [-3.6,0,3.6]){
        const across=!!x!==!!z;
        lattice.push([x,4.36,z,across?2.26:1.42,.32,across?1.42:2.26,shine])
      }
    }
    return {base,rim,fruit,lattice}
  }
  const applePieParts=pie(false);
  parts.rawApplePie=Object.values(applePieParts).flat();
  dishes.applePie=Object.values(pie(true)).flat();
  // Fan the wedges out at the back, with a strip of peel visible on each.
  function appleFan(indices,y,baked){
    const [peel,flesh,shine]=baked?['ruby','sand','cream']:['vermilion','cream','white'];
    return indices.map(i=>{
      const h=1.05+(i+2)*.19;
      return [[2.34,-2.7,2.09,1.6],[2.21,-.88,2.62,2.04],[1.92,1.1,2.38,1.92],[1.29,2.76,1.76,1.4]]
        .flatMap(([spread,z,w,d],j)=>{
          const x=i*spread,top=y+h-(j===0||j===3?.36:0);
          return [[x,y,z,w,top-y,d,peel],[x+.42,top-.41,z,w-.9,.48,d+.03,flesh],
            ...(j===1?[[x+.63,top+.07,z,.68,.1,1.51,shine]]:[])]
        })
    })
  }
  dishes.appleToast=[...toast('amber','gold'),[0,3.8,-.42,8.24,.14,8.7,'honey'],
    ...appleFan([-1,0,1],3.94,false).flat()];
  function applePudding(baked){
    const oval=(y,w,h,d,c)=>[1,.91,.71,.43].map((k,i,a)=>[0,y,0,w*k,h,d*a[3-i],c]);
    const dish=[...oval(0,14.9,1.08,10.6,'slate'),...oval(1.08,16,.7,11.5,'mist'),...oval(1.78,16,.38,11.5,'white')];
    const base=[...oval(2.16,14.64,1.58,9.86,baked?'timber':'honey'),...oval(3.74,13.72,.74,9.03,baked?'amber':'cream'),
      ...pair(s=>[[-4.2,4.48,s*2.61,2.02,.64,1.95,baked?'chestnut':'sand'],
        [4.2,4.48,s*2.67,1.91,.81,1.83,baked?'timber':'sand'],[s*5.66,4.48,.69,1.38,.55,1.71,baked?'oak':'sand']])];
    return {dish,base,fruit:appleFan([-2,-1,0,1,2],4.48,baked)}
  }
  const applePuddingParts=applePudding(false);
  const puddingBoxes=({dish,base,fruit})=>[...dish,...base,...fruit.flat()];
  parts.applePuddingMix=puddingBoxes(applePuddingParts);
  dishes.applePudding=puddingBoxes(applePudding(true));
  // Trace the lean cut and its fat cap as strips, so even a thin slice
  // across the chop has a continuous pink centre and a pale outer edge.
  function porkChop(cooked){
    const [edge,side,lean,fat,cap,vein]=cooked?['bark','sear','glaze','oak','honey','sear']:
      ['rose','carmine','salmon','ivory','white','ivory'];
    const boxes=[];
    for(const [back,front,l,r,trim] of [
      [-5.5,-4.34,-3.93,2.54,.26],[-4.34,-3.03,-5.62,5.83,.52],
      [-3.03,-1.28,-6.73,7.16,.84],[-1.28,1.28,-8,8,1.11],
      [1.28,2.92,-7.57,7.51,2.06],[2.92,4.39,-6.34,5.56,3.63],[4.39,5.5,-4.84,1.93,6.77]
    ]){
      const z=(back+front)/2,d=front-back,x=(l+r-trim)/2,w=r-l-trim;
      if(w>.01)boxes.push([x,0,z,w,.63,d,edge],[x,.63,z,w,2.75,d,side],[x,3.38,z,w,.74,d,lean]);
      const under=back>4?1.37:back>1?1.9:2.54;
      boxes.push([r-trim/2,0,z,trim,under,d,side],[r-trim/2,under,z,trim,3.51-under,d,fat],
        [r-trim/2,3.51,z,trim,.61,d,cap])
    }
    for(const [x,z,length] of [[-4.56,.63,4],[-1.12,-.22,5],[2.52,-.73,4]]){
      for(let i=0;i<length;i++){
        const t=i-(length-1)/2;
        boxes.push([x+.69*t,4.12,z-1.31*t,i===0||i===length-1?.87:1.24,.18,1.31,vein])
      }
    }
    return [...boxes,[-4.61,4.12,-2.81,1.79,.14,.72,cooked?'oak':'pearl'],
      [4.22,4.12,1.68,1.86,.15,1.05,cooked?'oak':'pearl'],[-2,4.12,2.43,1.59,.1,.64,cooked?'oak':'pearl'],
      [-8.02,1.45,0,.16,.55,2.11,cooked?'timber':'pearl'],[-5.73,2.46,4.4,1.19,.48,.16,cooked?'timber':'pearl'],
      [-3.52,1.67,5.52,2.62,.6,.16,cooked?'sand':'white'],[-1.53,2.27,5.52,1.36,.58,.16,cooked?'sand':'white']]
  }
  parts.porkChop=porkChop(false);
  dishes.roastPork=porkChop(true);
  const applePorkParts={base:parts.porkChop,fruit:appleFan([-1,0,1],4.12,false)};
  parts.applePorkPrep=[...applePorkParts.base,...applePorkParts.fruit.flat()];
  dishes.applePork=[...dishes.roastPork,...appleFan([-1,0,1],4.12,true).flat()];
  function porkSlice(x,y,z,cooked){
    const [edge,lean,fat]=cooked?['chestnut','oak','cream']:['carmine','salmon','ivory'];
    return [[x,y,z-.54,4.3,1.05,6.22,edge],[x,y+1.05,z-.54,4.3,.4,6.22,lean],
      [x+.25,y,z-4.325,3.1,1.45,1.35,lean],[x-.29,y,z+3.23,3.72,1.45,1.32,lean],
      [x-.4,y,z+4.445,3.1,1.55,1.11,fat],[x+1.68,y,z+2.71,1,1.55,2.26,fat],
      [x+.43,y+1.45,z-1.51,3.44,.1,.69,fat],[x-1.4,y+1.45,z-.94,1.46,.1,.57,fat],
      [x-.83,y+1.45,z+1.21,2.63,.1,.52,fat],[x+.68,y+1.45,z+.72,.64,.1,.64,fat]]
  }
  const porkSliceParts=[0,1,2,3].map(i=>porkSlice((i-1.5)*3.25,i*.66,1.8-i*1.16,false));
  parts.porkSlices=porkSliceParts.flat();
  dishes.tomatoPorkNoodles=[...bowl,...band(6.7,14,.59,'scarlet'),
    ...[-4,-2,0,2,4].map((z,i)=>[0,7.29,z,11-Math.abs(z),.81,1.16,i%2?'cream':'gold']),
    ...[-4.64,-3.07,-1.5].flatMap((x,i)=>[
      [x,7.29,1.16,.91,5.07-i*.55,1,'gold'],[x,7.29,-1.24,.91,5.07-i*.55,1,'sand'],
      [x,12.36-i*.55,-.04,.91,1,3.4,'cream']]),...tomatoRound(2.8,8.1,-3.41,5.48),...tomatoRound(-3.61,8.1,3.81,3.96),
    ...[0,1,2].flatMap(i=>porkSlice(0,0,0,true).map(([x,y,z,w,h,d,c])=>
      [x*.59-.43+i*2.32,8.1+y+i*.53,z*.59+2.54-i*.79,w*.59,h,d*.59,c]))];
  const lift=(boxes,y)=>boxes.map(([x,b,...rest])=>[x,b+y,...rest]);
  const porkSandwichParts={
    bottom:slice,meat:lift(dishes.roastPork,3.23),
    top:[...lift(slice,7.53),[-2.52,10.73,1.75,1.6,.25,1.2,'sand'],[1.22,10.73,-1.86,1.21,.18,1.27,'oak'],
      [3.11,10.73,2.33,1.63,.25,1.35,'sand']]
  };
  dishes.porkSandwich=Object.values(porkSandwichParts).flat();
  dishes.cheeseBread=[...band(0,10,.84,'chestnut'),...band(.84,13,2.2,'oak'),...band(3,13,1.6,'gold'),
    ...band(4.6,14,1.5,'timber'),...band(6,13,1.7,'oak'),...band(7.7,10,1,'sand'),
    ...pair(s=>[[s*2,1.55,s*6.6,2.5,2.8,1,'gold'],[s*2,8.7,0,1,.26,7,'timber']])];
  dishes.butterBread=[[0,0,0,13,1.22,8.3,'chestnut'],[0,1.22,0,14,3.58,10.3,'timber'],
    [0,4.8,0,13.7,2.22,10.1,'oak'],[0,7.02,0,11.6,.84,9.4,'sand'],
    ...pair(s=>[[s*7.14,1.74,0,2.34,3,7.6,'timber'],[s*6.68,4.74,0,2.41,1.85,7.84,'oak'],
      [s*5.07,4.6,0,.69,2.32,10.24,'chestnut'],[s*4.75,6.92,0,.86,.63,9.61,'timber'],
      [0,2.39,s*5.43,8.84,2.89,1.74,'timber'],[0,5.28,s*5.15,8.54,1.91,1.8,'oak']]),
    ...band(7.86,7.9,.25,'honey'),[1.24,7.87,3.6,1.82,.28,3.14,'gold'],
    [1.24,6.98,5.04,1.82,1.17,.66,'gold'],[1.24,6.98,5.65,1.82,.38,1.56,'gold'],
    [1.24,5.74,6.21,1.82,1.62,.56,'gold'],[0,8.11,0,5.3,.89,4.3,'honey'],
    [0,9,0,5.3,.41,4.3,'gold'],[-1.24,9.41,.97,2.51,.16,.63,'white']];
  // Keep the same cuts before and after baking. A steak has a dark skin
  // edge, a visible centre and either pale marbling or a seared surface.
  function tunaCut(x,z,cooked){
    const [edge,side,top,line]=cooked?['bark','glaze','oak','sear']:['plum','rose','carmine','pearl'];
    return [
      ...[[-4.68,1.7,3.16],[-2.96,1.74,5.13],[.28,4.74,6.93],[3.61,1.93,5.65],[5.02,.96,3.74]]
        .flatMap(([dz,d,w])=>[[x,0,z+dz,w,.51,d,edge],[x,.51,z+dz,w,2.23,d,side],
          [x,2.74,z+dz,w,.61,d,top]]),
      [x+2.38,.38,z+3.56,.94,2.52,1.95,edge],[x,1.42,z+2.69,4.63,.65,.43,cooked?'salmon':'pearl'],
      ...[-2.74,.03,2.8].flatMap(t=>[
        [x-1.28,3.35,z+t-.52,2.17,.21,.67,line],[x+.04,3.35,z+t,1.14,.21,.74,line],
        [x+1.33,3.35,z+t+.52,2.16,.21,.67,line]]),
      [x-1,3.34,z+4,1.33,.22,.53,cooked?'sand':'ivory']
    ]
  }
  const tunaSteakParts=[tunaCut(-3.68,.94,false),tunaCut(3.68,-.94,false)];
  parts.tunaSteaks=tunaSteakParts.flat();
  dishes.tunaSteak=[...tunaCut(-3.68,.94,true),...tunaCut(3.68,-.94,true)];

  // Eight stepped arcs keep each ring hollow, including the small stew topping.
  function squidRing(x,y,z,r,cooked){
    const edge=cooked?'glaze':'membrane',top=cooked?'sand':'nacre';
    const arcs=pair(s=>[[0,s,1.3,.59],[s,0,.59,1.3],[s*.73,.73,.58,.58],[s*.73,-.73,.58,.58]]);
    return arcs.flatMap(([u,v,w,d],i)=>[
      [x+u*r,y,z+v*r,w*r,r*.57,d*r,edge],
      [x+u*r,y+r*.57,z+v*r,w*r,r*.28,d*r,cooked&&i%3===2?'timber':top]
    ])
  }
  const ringLayout=[[-3.96,-3,2.74],[3,-3.35,2.45],[-3.31,3.79,2.45],[3.35,3.13,2.58]];
  const calamari=cooked=>ringLayout.map(([x,z,r])=>squidRing(x,0,z,r,cooked));
  const squidRingParts=calamari(false);
  parts.squidRings=squidRingParts.flat();
  dishes.grilledSquid=calamari(true).flat();

  // Lay the original fish on its side. Keep the oven's box indices intact
  // through the turn and the colour change, then add sear marks and butter.
  function grilledFish(id,mid,colors){
    const base=max(...parts[id].map(([, ,z, , ,d])=>d/2-z));
    return [...parts[id].map(([x,y,z,w,h,d,c])=>
      [x*.79,(z-d/2+base)*.79,(mid-y-h/2)*.79,w*.79,d*.79,h*.79,colors[c]||c]),
      ...[-2.97,-1.17,.63].flatMap(x=>[
        [x,4.47,-.78,.68,.32,1.21,'sear'],[x+.46,4.47,.27,.68,.32,1.03,'sear']])]
  }
  dishes.grilledSprat=grilledFish('silverSprat',3.92,{mist:'oak',sea:'sear',ice:'sand',sky:'timber',white:'cream'});
  dishes.grilledMackerel=[...grilledFish('stripedMackerel',4.62,{deep:'bark',teal:'timber',aqua:'ochre',ice:'oak'}),
    ...[-2.8,-1.44,-.08,1.28].map(x=>[x,4.03,-1.73,.66,.33,1.12,'bark'])];
  dishes.butterBream=[...grilledFish('coralBream',6.23,{rose:'sear',salmon:'glaze',ivory:'sand'}),
    ...band(4.46,4.8,.5,'honey',-.81),[-.8,4.96,-.41,3.27,1.13,2.84,'gold'],
    [-.8,6.09,-.41,3.27,.24,2.84,'cream'],[-.64,4.14,2.01,1.06,.58,2.26,'honey']];
  dishes.roastCroaker=[...grilledFish('yellowCroaker',4.52,{saffron:'honey',patina:'chestnut',ochre:'amber',cream:'sand'}),
    ...[-2.43,-.64,1.17].map(x=>[x,4.48,-.72,.61,.29,.95,'cream'])];

  // Poaching brings out the coral and red colours of the shell and arms.
  function portion(boxes,scale,x,y,z,colors,flip=1){
    return boxes.map(([u,v,t,w,h,d,c])=>
      [x+flip*u*scale,y+v*scale,z+flip*t*scale,w*scale,h*scale,d*scale,colors[c]||c])
  }
  const redShell={carapace:'rose',kelp:'scarlet',patina:'glaze',shell:'red',brine:'blush',claw:'red'};
  const boiledArms={sepia:'rose',plum:'carmine',mauve:'salmon',ivory:'cream'};
  dishes.cheeseLobster=[
    ...portion(parts.lobster,.54,.38,0,0,redShell),
    [-.52,3.91,0,3.61,.64,2.96,'gold'],[2.34,3.32,0,2.23,.96,2.92,'honey'],
    [4.43,2.6,0,2.17,1.21,2.1,'gold'],[.64,4.24,0,5.66,.42,2.38,'cream'],
    [-1.39,3.14,1.47,1.07,1.32,.65,'honey'],[1.78,2.63,-1.51,.78,1.53,.61,'gold'],
    [3.72,2.21,1.11,.94,1.32,.63,'honey'],
    ...[[-1.39,4.66,-.51],[.65,4.66,.49],[2.72,4.66,-.42],[4.65,3.81,.33]]
      .map(([x,y,z])=>[x,y,z,.92,.24,.81,'amber'])
  ];
  dishes.poachedPrawn=[...plate,...portion(parts.prawn,.6,1.71,2.38,-3.38,redShell),
    ...portion(parts.prawn,.6,-1.71,2.38,3.38,redShell,-1)];
  dishes.poachedOctopus=[...plate,...portion(parts.octopus,.51,.64,2.38,-.37,boiledArms)];
  dishes.boiledCrab=[...plate,...portion(parts.swimmingCrab,.66,0,2.38,-1.64,redShell)];

  // Fish soup portions have an exposed edge of skin and a flaky white centre.
  function soupCut(x,z,skin,spot){
    return [[x,7.12,z,4.52,1.73,2.97,'nacre'],[x,7.15,z-1.49,4.56,1.88,.82,skin],
      [x-.4,8.82,z-.92,3.72,.38,1.45,skin],[x+.44,9.18,z-1.11,.86,.26,.77,spot],
      [x-.88,8.83,z+.59,1.84,.31,1.56,'white'],[x+1.1,8.8,z+.41,1.29,.45,1.11,'ivory']]
  }
  const greens=(x,y,z)=>[[x,y,z,2.28,.68,1.37,'moss'],[x+.78,y+.51,z+.39,1.28,.46,1.94,'leaf'],
    [x-.42,y+.65,z-.58,1.37,.41,1.18,'lime']];
  dishes.tomatoBass=[...bowl,...band(6.7,14,.59,'scarlet'),...soupCut(-2.21,1.47,'slate','mist'),
    ...soupCut(1.65,-2.75,'slate','mist'),...tomatoRound(3.23,7.29,2.4,4.56),
    ...tomatoRound(-3.94,7.29,-2.48,3.72),...greens(-.46,9.01,.57)];
  dishes.grouperSoup=[...bowl,...band(6.7,14,.61,'sand'),...soupCut(-2.94,-.93,'violet','lilac'),
    ...soupCut(2.39,-2.89,'violet','lilac'),...soupCut(1.05,2.88,'violet','lilac'),
    ...greens(-3.55,7.31,3.05),...greens(4.38,7.31,.98)];
  dishes.seafoodStew=[...bowl,...band(6.7,14,.59,'rose'),...band(7.29,12,.27,'scarlet'),
    ...tomatoRound(-3.71,7.4,-2.08,4.46),...squidRing(2.33,7.56,-2.94,2.06,false),
    ...portion(parts.prawn,.48,1.86,7.54,2.44,redShell),...greens(-4.17,7.41,1.57)];
  dishes.octopusNoodles=[...bowl,...band(6.7,14,.59,'chestnut'),
    ...[-4,-2,0,2,4].map((z,i)=>[0,7.29,z,11-Math.abs(z),.86,1.27,i%2?'gold':'cream']),
    ...[-4.51,-3.27,-2.03].flatMap((x,i)=>[
      [x,8.1,1,.83,4.71,.84,'sand'],[x,8.1,-1.12,.83,4.71,.84,i%2?'gold':'cream'],
      [x,12.81,-.06,.83,.74,2.96,'cream']]),
    ...pair(s=>[[.12,12.11,s*.53,14.7,.7,.68,'oak']]),
    ...portion(parts.octopus,.35,1.32,8.11,-.52,boiledArms),...greens(-3.56,8.1,3.23)];

  parts.cookingOil=[...band(0,8,.88,'patina'),...band(.88,8.62,.83,'sand'),
    ...band(1.71,8.62,8.84,'honey'),...band(10.55,8.62,1.38,'brine'),
    ...band(11.93,6.86,1.25,'shell'),...band(13.18,3.9,3.22,'brine'),
    ...band(16.4,4.62,1.77,'pine'),...band(18.17,4.4,.55,'moss'),
    ...pair(s=>[[-1.76,2.38,4.31*s,.76,7.62,.36,'cream'],[1,5.24,s*4.31,2.96,2.24,.31,'leaf'],
      [2.09,6.22,s*4.31,1.22,2.27,.41,'moss']])];
  parts.dryBread=[...slice.map(([x,y,z,w,h,d,c])=>[x,y,z,w,h,d,c==='cream'?'timber':'chestnut']),
    [-1.21,3.2,-.44,6.37,.14,6.75,'oak'],[2.63,3.2,.37,2.33,.15,4.56,'oak'],
    ...[[-2,1.14],[-.61,-2.53],[2.43,2.68],[.64,.16]].map(([x,z])=>[x,3.17,z,.94,.3,.86,'sear'])];
  const crumbs=['honey','oak','sand','timber'];
  // Thicken the coating inwards so the four rings stay apart. Crumbs
  // come after the matching raw boxes for the gradual change in the pan.
  dishes.friedSquid=[
    ...squidRingParts.flatMap((ring,i)=>{
      const [x,z,r]=ringLayout[i];
      const coated=span=>span>r?1.04*r:.65*r;
      return ring.map(([u,y,v,w,h,d],j)=>[x+(u-x)*.93,y*1.14,z+(v-z)*.93,
        coated(w),h*1.14,coated(d),j%2?'honey':'amber'])
    }),
    ...ringLayout.flatMap(([x,z,r],i)=>Array.from({length:12},(_,j)=>{
      const a=j*PI/6+i*.31,u=cos(a),v=sin(a),side=j%2===0&&x*u+z*v>0,rad=r*(side?1.22:.99);
      return [x+u*rad,r*(side?.24:.91),z+v*rad,r*(.34+j%2*.11),
        r*(side?.56:.23+(j+i)%3*.084),r*(.44-j%2*.1),crumbs[(j+i)%4]]
    }))
  ];
  parts.breadCrumbs=[...band(0,10.5,1.14,'oak'),...band(1.14,7.23,1.04,'honey'),
    ...Array.from({length:54},(_,i)=>{
      const a=i*2.4,r=.96*Math.sqrt(i),h=.68+i%4*.27;
      return [r*cos(a),r<3.7?2.12:r<5.2?1.08:0,r*sin(a),h+.34,h,1+i%3*.21,crumbs[i%4]]
    })];
  function codFillet(x,z,fried){
    const [skin,meat,edge,top]=fried?['timber','honey','amber','gold']:['patina','nacre','shell','white'];
    return [[x,0,z,6.43,.91,9.23,skin],[x,.91,z,6.43,2.52,9.23,meat],[x,3.43,z,5.83,.75,8.64,top],
      [x,0,z-4.96,4.47,3.3,1.12,edge],[x+.26,0,z+4.8,4.53,3.32,1.37,meat],
      [x+.26,.11,z+5.42,4.59,1.21,.51,edge],[x+.79,.75,z+5.65,1.26,.86,.31,skin],
      ...pair(s=>[[x+s*3.13,.33,z,.68,1.41,8.61,edge],[x+s*3.27,1.27,z+s*1.25,.65,1.14,2.05,skin],
        [x+s*3.21,.64,z-s*2.11,.78,.84,.93,skin],[x+s*1.5,1.41,z-5.53,1.21,.73,.42,skin]]),
      ...[-2.36,.18,2.72].map((t,i)=>[x+(i%2?-.47:.61),4.18,z+t,4.23,.23,.71,fried?'oak':'nacre'])]
  }
  const codFilletParts=[codFillet(-3.62,.55,false),codFillet(3.62,-.55,false)];
  parts.codFillets=codFilletParts.flat();
  dishes.friedCod=[...codFillet(-3.62,.55,true),...codFillet(3.62,-.55,true),
    ...pair(s=>[
      ...Array.from({length:16},(_,i)=>[s*3.62+(i%4-1.5)*1.47,4.13,
        Math.floor(i/4)*2.23-3.54-s*.55+.33*(i%3),1+i%2*.51,.36+i%3*.29,1.16,crumbs[(i+Math.floor(i/4))%4]]),
      ...[-3.78,-1.82,.48,2.07,3.52].map((t,i)=>[s*6.97,1.44+i%3*.56,t-s*.55,1.18,1.37,1.26,crumbs[i%4]]),
      ...[-1.54,.03,1.75].flatMap((t,i)=>[
        [s*3.62+t,1.37+i%2*1.01,5.54-s*.55,1.2,1.38,1.06,crumbs[i+1]],
        [s*3.62+t,1.83+i%2*.78,-5.37-s*.55,1.23,1.36,1.09,crumbs[2-i]]])
    ])];
  // A thin dusting softens the dark skin and leaves small patches of
  // loose flour. Keep each cut and crumb in place as the coating browns.
  const dusting={patina:'meal',shell:'flourDust',nacre:'white',white:'flourDust'};
  parts.flouredCod=parts.codFillets.map(([x,y,z,w,h,d,c])=>y>=4.18?
    [x,y,z,w*.67,.29,d*2.1,'white']:[x,y,z,w*1.017,h+.08,d*1.017,dusting[c]]);
  const breading={timber:'wheatGold',amber:'straw',honey:'cream',gold:'straw',sand:'flourDust',oak:'straw'};
  parts.breadedCod=portion(dishes.friedCod,1,0,0,0,breading);
  parts.breadedSquid=portion(dishes.friedSquid,1,0,0,0,breading);
  dishes.codChowder=[...bowl,...band(6.7,14,.67,'ivory'),
    ...soupCut(2.58,1.69,'patina','shell'),...soupCut(-2.48,-1.61,'patina','shell'),
    ...[[-2.73,3.66],[1.5,-3.82],[4.14,-1.64]].map(([x,z])=>[x,7.37,z,1.82,1.34,1.94,'sand']),
    ...greens(-.37,8.99,-.17)];
  const codBurgerParts={
    bottom:[...band(0,12.8,1.23,'timber'),...band(1.23,14.12,1.47,'oak'),...band(2.7,13.71,.68,'cream')],
    meat:lift(dishes.friedCod,3.38),
    top:[...band(7.52,13.77,.79,'cream'),...band(8.31,14.56,1.94,'timber'),...band(10.25,13.26,1.49,'oak'),
      ...band(11.74,10.78,1.19,'oak'),...band(12.93,6.71,.71,'oak'),
      ...[[-1.5,-1.33],[1.63,.62],[-.74,2.14],[-4,1.63],[3.75,-1.68],[1.03,-4]].map(([x,z],i)=>
        [x,i<3?13.64:12.93,z,1.14,.24,.62,'cream'])]
  };
  dishes.codBurger=Object.values(codBurgerParts).flat();

  const roundLayer=(y,w,h,c)=>[1,.95,.82,.58,.32].map((k,i,a)=>[0,y,0,w*k,h,w*a[4-i],c]);
  parts.cabbage=[
    [-7.12,2.23,0,1.88,4.96,5.43,'meal'],...mantle(-4.46,0,3.94,8.78,8.44,'nacre'),
    ...mantle(.15,0,5.51,9.64,9.93,'mint'),...mantle(4.75,0,3.92,9.14,9.51,'lime'),
    ...mantle(7.09,0,1.23,7.37,7.39,'leaf'),
    ...pair(s=>[
      [-3.04,3.67,s*4.31,6.48,2.68,1.27,'white'],[.66,3.11,s*5.08,4.61,3.79,1.33,'mint'],
      [3.85,2.16,s*5.01,5.49,5.1,1.4,'leaf'],[5.4,4.17,s*5.65,4.39,2.14,.61,'lime'],
      [.13,4.57,s*5.8,6.39,1.13,.43,'nacre'],[4.31,7.68,s*2.78,6.24,1.45,3.37,'leaf'],
      [-.51,7.92,s*2.96,5.57,1.35,1.93,'mint'],[3.77,9.13,s*2.45,5.69,.83,2.14,'lime'],
      [6.63,9.13,s*2.22,1.55,.81,2.21,'leaf'],[2.46,9.73,s*1.89,4.2,.37,.75,'mint']
    ]),
    [-2.61,8.68,0,7.43,1.28,2.75,'white'],[3.52,8.46,0,6.62,1.27,3.34,'mint'],
    [1.65,9.73,0,5.12,.58,1.15,'nacre'],[6.86,7.37,0,2.51,1.82,2.77,'lime']
  ];
  const cabbageStripParts=Array.from({length:9},(_,i)=>{
    const x=i%3-1,z=i<5?2.18*(i-2):2.18*(i-6.5),y=i<5?0:1.11;
    return [[x-3.11,y,z,6.64,1.12,1.78,'nacre'],[x+1.49,y,z,3.02,1.2,1.91,'mint'],
      [x+4.18,y,z,3.36,1.49,2,i%2?'leaf':'lime'],[x+6.1,y+.43,z+.29,1.19,1.56,1.38,'lime']]
  });
  parts.cabbageSlices=cabbageStripParts.flat();
  const cabbageBroth=[...bowl,...band(6.7,14,.59,'oak'),
    ...[-4,-2,0,2,4].map((z,i)=>[0,7.29,z,11-Math.abs(z)*.75,.87,1.24,i%2?'cream':'gold']),
    ...[0,1,2].flatMap(i=>[
      [-3.92+i*1.26,8.1,-1.41,.91,3.33+i*.55,.94,'cream'],
      [-3.92+i*1.26,8.1,1.46,.91,3.33+i*.55,.94,'sand'],
      [-3.92+i*1.26,11.43+i*.55,.024,.91,.84,3.79,'cream']]),
    ...portion(parts.cabbageSlices,.51,2.43,8.11,-2.28,{})];
  dishes.cabbageNoodles=[...cabbageBroth,...portion(parts.cabbageSlices,.47,.79,8.11,2.91,{},-1)];
  dishes.cabbagePorkNoodles=[...cabbageBroth,...[0,1,2].flatMap(i=>
    portion(porkSlice(0,0,0,true),.59,-1.04+2.47*i,8.11+.61*i,3.87-.66*i,{}))];

  // The oven and frying pan heat the same pieces in place, box for box.
  function soybeans(roasted){
    const [base,side,top,mark,shine]=roasted?['sear','glaze','timber','bark','sand']:['oak','wheatGold','straw','chestnut','flourDust'];
    return [[-4.6,0,-2.3,1],[.6,0,-3.6,0],[5,0,-.4,2],[2.6,0,4.2,1],[-3,0,3.3,0],[-2.1,3.76,-.4,2],[2.7,3.91,.3,0]]
      .flatMap(([x,y,z,turn])=>{
        const hilum=turn===0?
          [[x,y+2.07,z+2.48,2.12,.79,.27,mark],[x+.88,y+2.86,z+2.31,.74,.49,.44,mark]]:
          turn===1?[[x,y+4.66,z+.66,2,.17,.68,mark],[x-.84,y+4.66,z+.21,.61,.15,.58,mark]]:
          [[x+.52,y+4.66,z,.76,.17,2.13,mark],[x+.13,y+4.66,z+.88,.54,.15,.61,mark]];
        return [[x,y,z,2.4,.46,2.4,base],...band(y+.46,3.9,.6,base,x,z),
          ...band(y+1.06,4.58,.74,side,x,z),...band(y+1.8,4.96,1.27,side,x,z),
          ...band(y+3.07,4.46,.63,top,x,z),...band(y+3.7,3.63,.57,top,x,z),
          [x,y+4.27,z,2.27,.39,2.27,top],[x-.64,y+4.66,z-.54,1.06,.14,.88,shine],...hilum]
      })
  }
  parts.soybean=soybeans(false);
  parts.roastedSoybeans=soybeans(true);
  parts.soyMeal=[...band(0,8,1,'bark'),...band(1,11,2,'chestnut'),...band(3,14,2,'timber'),
    ...band(5,15,.86,'sand'),...band(5.86,13,1.2,'ochre'),...band(7.06,10,1.23,'wheatGold'),
    ...[[-5,1],[-4,-3],[2,4],[5,0],[3,-3],[-3,4],[-2,0],[1,-1],[0,2]].flatMap(([x,z],i)=>{
      const y=i<6?6.58:8.18;
      return [[x,y,z,2.6,1.69,2.3,i%2?'oak':'wheatGold'],[x-.39,y+1.69,z,1.73,.55,1.31,'straw'],
        [x+.87,y+1.69,z+.53,.86,.48,.75,'timber']]
    })];
  parts.soyMilk=[...bowl,...band(6.7,14,.48,'cream'),...band(7.18,12,.23,'flourDust'),
    ...[[-4,1],[-3,3],[3,-3],[5,-1]].map(([x,z],i)=>[x,7.41,z,2-i*.24,.38,1.32,'white']),
    ...pair(s=>[...disc(3.8,7*s,3.4,.4,'straw'),[.46,3.61,7.2*s,1.32,.72,.32,'timber']])];
  parts.salt=[...band(0,9,1.08,'steel'),...band(1.08,9,7.3,'ice'),...band(8.38,9,1.23,'mist'),
    ...band(9.61,7,1.3,'steel'),...band(10.91,9,2.13,'sea'),...band(13.04,8,.78,'blue'),
    ...[[-2,0],[2,0],[0,2],[0,-2],[0,0]].map(([x,z])=>[x,13.82,z,1.06,.22,1.06,'navy']),
    ...pair(s=>[[-3.55,2,3.65*s,.71,6.6,.45,'white'],[0,2.17,4.5*s,5.3,5.17,.4,'sea'],
      [0,4.31,4.75*s,3.62,.91,.25,'sky'],[0,3.04,4.75*s,.92,3.42,.31,'white']])];
  parts.tofu=[[0,0,0,13.6,1,9.6,'wheatGold'],[0,1,0,14,5.5,10,'meal'],[0,6.5,0,13.8,.91,9.8,'flourDust'],
    ...pair(s=>[[-3*s,2.61,5*s,1.14,.69,.19,'wheatGold'],[-1.77*s,4.27,5*s,.9,.73,.18,'wheatGold'],
      [7*s,3.31,1.74,.18,.77,1.17,'wheatGold'],[4*s,7.41,2*s,1.52,.16,.87,'meal']]),
    [-3.8,7.41,3.91,4.44,.19,.68,'white'],[-5.99,7.41,2.68,.64,.18,2.69,'white']];
  function tofuCube(x,y,z,fried=false){
    const [base,side,top,speck]=fried?['chestnut','amber','honey','timber']:['wheatGold','meal','flourDust','straw'];
    return [[x,y,z,4,.53,4,base],[x,y+.53,z,4.2,3.3,4.2,side],[x,y+3.83,z,4,.53,4,top],
      [x-.78,y+4.36,z+.94,1.64,.14,.5,fried?'cream':'white'],[x+.87,y+4.36,z-.67,.8,.2,.71,speck],
      [x+.42,y+1.52,z+2.1,.94,.71,.17,speck]]
  }
  const tofuBatch=fried=>pair(s=>[-1,0,1].map(i=>tofuCube(i*5+s*.41,0,s*2.64+i*.32,fried)));
  const tofuCubeParts=tofuBatch(false);
  parts.tofuCubes=tofuCubeParts.flat();
  dishes.friedTofu=tofuBatch(true).flat();
  const curds=(x,z)=>portion(tofuCube(0,0,0),.8,x,7,z,{});
  dishes.tomatoTofu=[...bowl,...band(6.7,14,.7,'scarlet'),...curds(-3,2),...curds(1,-3),...curds(2,2),
    ...tomatoRound(4.3,7.4,-1,3.98),...tomatoRound(-3.2,7.4,-2.5,4.64),...greens(-.48,7.4,4.46)];
  dishes.cabbageTofu=[...bowl,...band(6.7,14,.7,'straw'),...curds(-3.8,-1),...curds(.46,2.6),...curds(3.65,-1.4),
    ...portion(parts.cabbageSlices,.46,-.45,7.4,-3.16,{}),...greens(-3.8,7.4,3),...greens(4.32,7.4,2)];
  dishes.porkTofu=[...bowl,...band(6.7,14,.7,'glaze'),...curds(-3,-2),...curds(3,-2),...curds(-2,2.2),...curds(2,2.2),
    ...[[-4,2],[0,-3],[4,2],[1,0],[-1,1],[1.7,3],[-2,-2],[3,-1]].flatMap(([x,z],i)=>{
      const y=i<3?7.4:10.65;
      return [[x,y,z,1.78,1.25,1.84,'sear'],[x-.56,y+.86,z-.21,1.64,.81,1.45,'timber']]
    }),...greens(-.61,12.29,.48)];
  dishes.prawnTofu=[...bowl,...band(6.7,14,.7,'cream'),...curds(-3,-2),...curds(1.73,-3),...curds(3.7,1.54),
    ...portion(parts.prawn,.55,-1.42,7.4,2.18,redShell),...greens(-4.81,7.4,.77),...greens(4.31,7.4,-2.52)];
  dishes.tofuPatties=[[0,-4],[-4.21,3],[4,3.63]].flatMap(([x,z])=>[
    ...band(0,7,.86,'sear',x,z),...band(.86,8,2.36,'glaze',x,z),...band(3.22,6.94,.73,'oak',x,z),
    ...pair(s=>[[x+1.21*s,3.95,z,.84,.16,4.5,'chestnut'],[x+1.54*s,4.11,z+.79*s,1.47,.37,1.23,'flourDust']]),
    [x,3.95,z+1,1.07,.42,1.36,'leaf'],[x-.43,3.95,z-1.14,.94,.47,.92,'lime']
  ]);

  // A single portion rises in the oven. Keep the score on top in the
  // same place so the raw and baked meshes can share the baking animation.
  function dinnerRoll(baked){
    const [edge,side,top,cap]=baked?['chestnut','timber','oak','honey']:['wheatGold','meal','flourDust','white'];
    const boxes=[
      ...roundLayer(0,10.54,1.14,edge),...roundLayer(1.14,13.68,2.48,side),
      ...roundLayer(3.62,14.22,2.11,top),...roundLayer(5.73,12.73,1.98,top),
      ...roundLayer(7.71,10.46,1.56,cap),...roundLayer(9.27,6.89,.88,cap),
      ...[-2,-1,0,1,2].flatMap(i=>{
        const y=Math.abs(i)===2?9.24:10.12;
        return [[i*1.87,y,i*.91,1.94,.28,1.73,baked?'cream':'meal'],
          [i*1.87,y,i*.91-.97,1.94,.52,.71,baked?'amber':'flourDust']]
      })
    ];
    return baked?boxes:boxes.map(([x,y,z,w,h,d,c])=>[x,y*.7,z,w,h*.7,d,c])
  }
  parts.doughPortions=dinnerRoll(false);
  dishes.miniBread=dinnerRoll(true);
  // A thin circular edge with a slightly thicker centre to hold the filling.
  parts.smallSheet=[...roundLayer(0,15.86,.39,'wheatGold'),...roundLayer(.39,16,.49,'meal'),
    ...roundLayer(.88,14.62,.26,'flourDust'),...roundLayer(1.14,9.52,.19,'white')];

  // Coarse pieces form three uneven layers. The same fillings tint
  // the thin sides of the dumplings, while the pinched seam stays pale.
  function mince(base,lean,fleck,cut){
    const boxes=[...band(0,11.55,1.53,base),...band(1.53,8.21,1.93,lean)];
    for(const [n,r,y] of [[13,5.21,.59],[9,3.53,2.31],[4,1.29,3.78]]){
      for(let i=0;i<n;i++){
        const a=i*2*PI/n+n*.78+cut,t=(i+n)%3;
        const x=r*cos(a),z=r*sin(a),h=1.7+.34*t;
        boxes.push([x,y,z,2.68+t*.37,h,2.64+(i%2)*.58,i%3===0?base:lean]);
        if(i%2===0)boxes.push([x-.31,y+h,z+.28,cut,.55,1.11,fleck])
      }
    }
    return boxes
  }
  function dumpling(tint,cooked,centre=tint){
    const skin=cooked?'ivory':'meal',rim=cooked?'cream':'flourDust';
    return [
      [0,0,1.37,6.47,.97,4.34,skin],[0,.97,1.29,8.66,2.77,5.49,rim],
      [0,3.74,1.24,7.54,1.36,4.61,rim],[0,5.1,1.09,6.42,1.07,2.84,skin],
      [0,6.17,.91,4.28,.92,1.67,rim],[0,7.09,1.27,1.47,.82,1.65,'white'],
      ...pair(s=>[
        [s*4.2,.55,.89,2.47,3.71,4.58,skin],[s*5.69,1.03,-.1,1.97,2.78,4.29,rim],
        [s*6.84,1.59,-1.41,1.55,1.93,3.21,skin],[s*7.28,2.31,-3.11,1.31,1.29,2.79,rim],
        [s*4.2,4.26,.41,2.35,1.15,2.96,rim],[s*5.59,3.81,-.49,1.89,1,2.49,'white'],
        [s*6.83,3.52,-1.88,1.4,.73,2.43,'white'],[s*4.03,5.41,.27,1.86,.78,1.43,'white'],
        [s*2.48,6.14,.72,1.45,1.17,1.87,'white'],[s*1.55,4.85,2.44,.93,1.66,1.07,'white'],
        [s*3.71,3.89,1.87,1.06,1.84,1.3,'white'],[s*5.59,3.31,.68,.88,1.13,1.35,'white'],
        [s*2.53,2.09,4.02,1.67,1.16,.29,tint],[s*2.12,2.06,-1.46,2.12,1.21,.34,tint]
      ]),
      [0,1.43,4.04,3.44,1.77,.48,centre],[0,3.2,4,2.38,.55,.41,tint],
      [0,1.76,-1.49,2.17,1.45,.39,centre]
    ]
  }
  parts.porkMince=mince('carmine','salmon','ivory',1.64);
  parts.tomatoMince=mince('scarlet','red','gold',.92);
  parts.cabbageMince=mince('leaf','lime','nacre',1.66);
  parts.tunaMince=mince('garnet','carmine','pearl',1.24);
  parts.codMince=mince('shell','nacre','white',1.87);
  parts.squidMince=mince('mauve','membrane','ivory',1.45);
  parts.tofuMince=mince('wheatGold','meal','flourDust',1.51);
  // The first filling shows through the shoulders and the second at the
  // centre, on both faces. Each mince has a tint through dumpling dough,
  // a broth colour for the pot and bowl, and a fully exposed colour in buns.
  const fillingColors={
    cabbageMince:['lime','wheatGold','leaf'],porkMince:['blush','sand','salmon'],tomatoMince:['red','glaze','scarlet'],
    tunaMince:['carmine','oak','garnet'],codMince:['mist','nacre','shell'],squidMince:['mauve','straw','mauve'],
    tofuMince:['wheatGold','cream','flourDust']
  };
  function mixedBroth(a,b){
    return '#'+[1,3,5].map(i=>{
      const channel=c=>parseInt(palette[c].slice(i,i+2),16);
      return Math.round((channel(a)+channel(b))/2).toString(16).padStart(2,'0')
    }).join('')
  }
  const dumplingParts={},dumplingBroth={cabbageNoodles:palette.oak,cabbagePorkNoodles:palette.oak};
  for(const {minces,raw,dish:id} of window.Cooking?.dumplings||[]){
    const [a,b]=minces;
    let [tint,broth]=fillingColors[a],centre=tint;
    if(b){
      const [second,soup]=fillingColors[b];
      centre=second;
      palette[id+'Broth']=mixedBroth(broth,soup);
      broth=id+'Broth'
    }
    dumplingBroth[id]=palette[broth];
    parts[raw]=dumpling(tint,false,centre);
    const cooked=dumplingParts[id]=dumpling(tint,true,centre);
    dishes[id]=[...bowl,...band(6.7,14,.69,broth),
      ...portion(cooked,.4,-3.4,7.2,-2.56,{}),...portion(cooked,.4,3.4,7.2,-2.56,{},-1),
      ...portion(cooked,.56,0,7.21,2.96,{}),
      ...pair(s=>[[s*5.36,7.34,1.53,1.33,.51,.96,'moss'],[s*4.83,7.78,1.92,.96,.44,1.13,'lime']])]
  }

  // Keep the same box order from pinching to baking. Each pleat curls in
  // towards a small opening, with both fillings visible between the folds.
  function bun(minces,baked){
    const [a,b=a]=minces.map(k=>fillingColors[k][2]);
    const [base,side,skin,crease,tip]=baked?['timber','amber','oak','timber','honey']:
      ['wheatGold','meal','flourDust','wheatGold','white'];
    const layer=(y,w,h,c)=>[1,.94,.763,.513,.274].map((k,i,d)=>[0,y,0,w*k,h,w*d[4-i],c]);
    const boxes=[
      ...layer(0,10.34,1.12,base),...layer(1.12,13.42,1.68,side),
      ...layer(2.8,14.68,2.4,skin),...layer(5.2,13.26,1.45,side),
      ...layer(6.65,10.97,1.13,crease),...layer(7.78,8.77,1.22,crease)
    ];
    const fold=[
      [6.09,.04,4.8,2.17,2.38,skin],[5.25,.15,5.7,2.91,2.48,tip],
      [4.21,.26,6.78,2.81,2.25,tip],[3.24,.39,8.19,2.39,2.09,skin],
      [2.77,.56,9.34,1.91,1.99,tip]
    ];
    for(let i=0;i<8;i++){
      for(const [r,turn,y,h,w,c] of fold){
        const t=i*PI/4+turn;
        boxes.push([r*cos(t),y,r*sin(t),w,h,w,c])
      }
    }
    boxes.push([0,9,0,4.28,1.19,4.28,crease],
      [-1.18,10.19,.24,1.71,.91,2.38,a],[.88,10.19,-1.17,1.98,.81,1.69,a],
      [.74,10.19,1.03,2.24,.95,1.93,b],[-.49,10.19,-1.13,1.03,1,1.86,b],
      [-.09,10.19,.36,1.19,1.09,1.38,a]);
    return boxes
  }
  for(const {minces,raw,dish} of window.Cooking?.buns||[]){
    parts[raw]=bun(minces,false);
    dishes[dish]=bun(minces,true)
  }

  Object.assign(parts,dishes);
  const mealRigs=Object.fromEntries(Object.entries(dishes).map(([k,boxes])=>[k,{boxes,palette}]));
  const dishRig=k=>Object.hasOwn(mealRigs,k)?mealRigs[k]:mealRigs.dish;

  // Food that can leave the counter before it has been cooked.
  const flourWell=[...band(0,15,1.7,'sand'),...band(1.7,13,1.5,'cream'),
    ...Array.from({length:10},(_,i)=>[5.5*cos(i*PI/5),3.2,5.5*sin(i*PI/5),3.6,1+i%3*.5,3.3,'white']),
    [-5,0,5.5,1,.9,1,'white'],[4,0,-6,1.4,1.3,1.6,'cream']];
  parts.wetFlour=[...flourWell,...band(3.2,9.5,.88,'blue'),...band(4.08,8.2,.27,'sky'),
    [-2,4.35,.3,.85,.32,2.4,'ice'],[-1,4.35,-.8,1.6,.32,.8,'white'],[2,4.35,1,1,.25,.8,'aqua']];
  parts.eggFlour=[...flourWell,...band(3.2,9.7,1,'ice'),...band(4.2,6,1.6,'amber'),
    ...band(5.8,5,.92,'honey'),...band(6.72,3.5,.39,'gold'),[-1,7.11,.3,1.5,.26,1.1,'cream']];
  function dough(crust,base,top){
    return [...band(0,12,1.4,crust),...band(1.4,15,3,base),...band(4.4,13,2.2,base),
      ...band(6.6,10,1.34,top,-.7),...band(7.94,5.4,.61,top,-1.4,1),
      [-2.7,8.55,1,2.5,.24,1.3,'white'],[3.8,6.61,2.8,2,.47,1,top],
      [1,3.8,7.37,4,.6,.46,crust],[3.4,4.36,6.43,1.4,.7,.4,crust]]
  }
  parts.dough=dough('oak','cream','white');
  parts.eggDough=[...dough('amber','honey','gold'),[2,7.9,-1,1.5,.41,1.7,'cream'],[-4,6.5,3,2,.62,1,'sand']];
  function doughSheet(edge,rim,top,shine){
    return [[0,0,0,15.6,.45,10.1,edge],[0,0,0,12,.45,12.5,edge],
      [0,.45,0,16,.66,10.42,rim],[0,.45,0,12.44,.66,12.98,rim],
      [0,1.11,0,15.72,.41,10.12,top],[0,1.11,0,12.24,.41,12.66,top],
      [-1.7,1.52,-1.4,5.3,.12,.83,shine],[-3.8,1.52,-.87,3.79,.12,.96,shine],
      ...[[-5,3],[2,1],[4,-4],[3.7,3.5],[-1,4]].map(([x,z])=>[x,1.52,z,.91,.17,.58,rim])]
  }
  parts.doughSheet=doughSheet('oak','sand','cream','white');
  parts.eggSheet=doughSheet('amber','honey','gold','cream');
  parts.cutNoodles=Array.from({length:6},(_,i)=>{
    const x=i*2.02-5,z=i%3*.7-1;
    return [[x,0,z,1.65,1.1,12+i%3,'oak'],[x,1.1,z,1.65,.87,12+i%3,'cream'],
      [x+.32,1.97,z-2,1.49,1,7.6,'sand'],[x+.32,2.97,z-2,1.49,.55,7.6,'white'],
      [x+.22,1.9,z-5.34,1.8,1.6,1.65,'cream']]
  }).flat();
  parts.wideStrips=pair(s=>{
    const x=s*3.17,z=s*1.13;
    return [[x,0,z,5.76,.82,13,'oak'],[x,.82,z,5.76,.65,13,'cream'],
      [x,1.46,z-5.75,5.76,1.62,1.5,'sand'],[x,3.08,z-1.85,5.76,.81,9.3,'cream'],
      [x,3.89,z-5.5,5.76,.34,1.9,'white'],[x,1.46,z+2.4,5.76,1.62,.9,'sand'],
      [x,1.46,z+4.1,5.76,.73,3.56,'cream'],[x,2.19,z+4.9,5.76,.23,1.2,'white']]
  });
  parts.fineStrips=Array.from({length:11},(_,i)=>{
    const x=(i-5)*1.09,z=1.23*sin(i*2),bend=1.6*cos(i*2);
    return [[x,0,z,.87,.92,14,'oak'],[x,.92,z,.82,.71,14,'cream'],
      [x,1.62,z-3.5+bend/2,.76,.67,7+bend,i%2?'cream':'sand'],
      [x-.42,1.62,z+bend+.95,.76,.67,1.98,i%2?'white':'cream'],
      [x-.84,1.62,z+4.45+bend/2,.76,.67,5.1-bend,i%2?'sand':'cream']]
  }).flat();
  parts.tomatoSlices=[...tomatoRound(2,0,-2,11),...tomatoRound(0,2.45,.2,11),...tomatoRound(-2,4.9,2.2,11)];
  const appleSliceParts=[-1,0,1].map(i=>{
    const x=1.48*i,y=1.94*(i+1),z=-2.06*i-2.6;
    return [[x,y,z+1.14,12.8,1.34,2.28,'ruby'],[x,y,z+3.2,10.8,1.34,1.84,'vermilion'],
      [x,y,z+4.97,7.25,1.34,1.7,'vermilion'],[x,y,z+.12,11.2,1.34,.3,'cream'],
      [x,y+1.34,z+.8,11.2,.6,1.6,'cream'],[x,y+1.34,z+2.52,9.24,.6,1.84,'cream'],
      [x,y+1.34,z+4.15,5.91,.6,1.42,'cream'],
      [x-2.3,y+1.94,z+2.3,2.13,.09,.85,'white'],[x+.81,y+1.94,z+.92,.81,.13,1.34,'chestnut']]
  });
  parts.appleSlices=appleSliceParts.flat();
  parts.breadSlices=[...slice,...slice.map(([x,y,z,w,h,d,c])=>[x-1.8,y+3.2,z+1.7,w,h,d,c]),
    [-4,6.4,2,1.6,.2,1.6,'sand'],[1,6.4,4,1.1,.24,1.3,'oak']];
  parts.cheeseDough=[...band(0,12,1.34,'sand'),...band(1.34,15,2.6,'cream'),
    [0,3.94,0,7,2,8,'honey'],[0,5.94,0,7,1.43,8,'gold'],[1,7.37,2,1.65,.3,1.7,'amber'],
    ...pair(s=>[...band(3.94,5.6,3.3,'cream',s*4.8),[s*4.8,4,0,4.6,3.5,10,'cream'],
      [s*4.6,7.5,0,3.5,.85,8,'white'],[s*4.5,8.35,-1,2,.51,3.3,'white']])];
  parts.butterDough=[[0,0,0,13.5,1.08,8.95,'sand'],[0,1.08,0,14.1,3.12,10.2,'cream'],
    [0,4.2,0,10.6,1.86,8.7,'sand'],[0,6.06,0,5.5,1.33,4.72,'honey'],[0,7.39,0,5.5,.36,4.72,'gold'],
    [-1.31,7.75,.8,1.9,.17,1.22,'cream'],
    ...pair(s=>[[s*6.31,1.4,0,3.08,3.31,8.7,'cream'],[s*4.97,4.2,0,4.32,1.61,8.4,'cream'],
      [s*4.25,5.81,0,3.16,1.13,6.08,'white'],[0,2.14,s*4.3,8.56,2.63,2.92,'cream'],
      [0,4.77,s*3.84,6.7,1.83,2.91,'cream'],[0,6.6,s*3.42,5.15,.51,1.66,'white']])];
  parts.cheeseSlice=[...slice,[-.6,3.23,-.5,10.3,.84,9.6,'honey'],[-.6,4.07,-.5,10.3,.45,9.6,'gold'],
    [-2.7,4.52,2,2.3,.15,1.6,'amber'],[2,4.52,-1,1.7,.16,1.6,'honey'],[-1,4.52,-3,1.3,.16,1,'amber']];
  const mixingBowl=[...band(0,9,1,'bark'),...band(1,12,2,'chestnut'),...band(3,14,2.4,'timber'),
    ...band(5.4,15.5,.85,'oak'),...band(6.25,16,.54,'sand'),
    ...Array.from({length:5},(_,i)=>[3.8+i*.74,6.7+i*1.33,-2,.97,1.62,1.24,'timber']),
    [6.8,13.64,-2,1.34,.61,1.45,'sand']];
  parts.puddingMix=[...mixingBowl,...band(6.79,14,.6,'honey'),...band(7.39,11,.29,'gold'),
    ...[[-4,-2],[0,-3],[2,2],[-2,3]].flatMap(([x,z])=>[
      [x,7.5,z,3.2,1.27,3,'oak'],[x,8.77,z,2.5,.6,2.3,'cream']])];
  parts.appleMash=[...mixingBowl,...band(6.79,14,.6,'honey'),...band(7.39,12,.48,'sand'),
    ...band(7.87,6,.71,'cream',-.64),...band(8.58,4.7,.32,'gold',-.64),
    ...[[-3.81,-1.65],[.5,-3.73],[3.93,.83],[-2.68,3.26],[1.01,3.16]].flatMap(([x,z],i)=>{
      const h=1.04+i%3*.42;
      return [[x,7.87,z,2.57,h,2.21,i%2?'ruby':'vermilion'],[x,7.87+h,z-.36,2.6,.55,1.52,'cream'],
        [x-.38,8.42+h,z-.42,1.03,.22,.74,'white']]
    })];
  for(const [k,base,pulp,glint] of [['strawberryMash','ruby','scarlet','sand'],['blueberryMash','violet','iris','lilac']]){
    parts[k]=[...mixingBowl,...band(6.79,14,.6,base),...band(7.39,12,.42,pulp),
      ...[[-4,-1],[0,-3],[1,2],[-2,3],[4,1]].flatMap(([x,z],i)=>[
        ...band(7.81,3+i%2,1+i%3*.41,base,x,z),[x-.38,8.81+i%3*.41,z,1.4,.29,1,glint]])]
  }
  parts.tomatoBase=[...mixingBowl,...band(6.79,14,.6,'scarlet'),...band(7.39,10,.32,'red'),
    ...tomatoRound(-2,7.71,-1,6.8),[2.5,7.71,2,4,1.58,3.1,'gold'],[2.5,9.29,2,4,.37,3.1,'cream']];
  function ingredientRig(id){
    if(id==='flour'||id==='soybean'||id==='soyMilk'||id==='soyMeal'||window.Fish?.isFish(id)||
      Object.hasOwn(window.World?.foodGoods||{},id)||Object.hasOwn(window.Cooking?.intermediates||{},id))
      return {boxes:parts[id],palette}
  }
  parts.flour=[
    ...band(0,11,1,'oak'),...band(.95,12,7.25,'cream'),...band(8.2,10.5,1.1,'sand'),
    ...band(9.3,9,.8,'cream'),...band(10.1,10.5,.7,'oak'),...band(10.8,10.5,.66,'sand'),
    ...band(11.44,9,.35,'timber'),...band(11.75,8.3,.65,'ice'),
    ...band(12.35,6.3,.8,'white',-.4),...band(13.1,3.4,.94,'white',-.8),
    ...pair(s=>[[6*s,1.2,0,.9,5.2,5.6,'sand'],[6.45*s,1.4,0,.4,5,1,'oak'],
      [5.5*s,.2,0,2,1.6,6.6,'cream'],[6*s,6,0,.56,1.5,1,'oak']]),
    ...pair(s=>[[0,1.7,6*s,6.2,6.5,.4,'jade'],[0,1.7,6.2*s,6.4,.6,.45,'pine'],
      [0,2.5,6.35*s,.8,5.3,.36,'gold'],...pair(d=>[3.3,5.4].flatMap(y=>[
        [.88*d,y,6.35*s,1.1,1,.38,'honey'],[1.55*d,y+.6,6.35*s,1,1.2,.4,'cream']
      ]))])
  ];
  parts.wheat=[...[-1,0,1].flatMap(s=>{
    const x=3.65*s,y=s?6.6:9,z=s?-.7:1.2;
    return [[x*.64,0,z,1.7,5.5,1.8,'oak'],[x,4,z,1.35,y+1,1.5,'amber'],
      ...[0,2,4].flatMap(h=>pair(d=>[
        [x+d*.64,y+h,z,1.28,1.4,2.5,d===1?'amber':'honey'],
        [x+d*1.32,y+h+.84,z,1.22,1.1,2.36,d===1?'honey':'gold']
      ])),[x,y+5.35,z,1.4,1.6,1.6,'gold'],[x,y+6.94,z,.84,1.1,1,'cream']]
  }),[0,2.2,0,7.5,2.2,4.7,'jade'],[0,3.4,0,7.7,.9,4.9,'teal'],[.45,2.6,2.6,2,1.7,1.2,'aqua']];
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
  parts.giltRound=[[-3.4,0,6.5],[0,-1,9],[3.4,0,6.5]].flatMap(([x,z,h])=>[
    [x,0,z,3.2,1,3.2,'gold'],[x,1,z,2.8,h-1,2.8,'slate'],[x-.6,1,z+1.4,.6,h-1,.2,'mist'],
    [x,h-1.8,z,3,1.6,3,'ruby'],[x,h-.2,z,3,1.1,3,'honey'],[x,h+.9,z,2.45,2,2.45,'gold'],
    [x,h+2.9,z,1.3,1.2,1.3,'cream']]);
  parts.giltShell=pair(s=>[...band(0,5.3,1.2,'gold',s*2.8),...band(1.2,4.9,2.6,'amber',s*2.8),
    ...band(3.8,4.7,6.6+s,'jade',s*2.8),...band(7.3+s,4.9,1.1,'aqua',s*2.8),
    ...band(10.4+s,4.9,1.1,'gold',s*2.8),...band(11.5+s,3.2,.4,'navy',s*2.8),
    [s*2.8-.57,1.2,2.4,.82,2.6,.24,'gold']]);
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
  parts.gustScroll=[...scroll('deep'),[0,5.8,.87,6.8,1.1,.8,'aqua'],[2.75,6.9,.87,1.3,1.2,.8,'ice'],
    [1.8,8,.87,2.4,1,.8,'ice'],[.65,7.48,.87,1,1,.8,'aqua'],[-.5,4,.87,5,1,.8,'sky'],
    [1.7,3.1,.87,1.3,1,.8,'ice'],[.7,2.37,.87,2,.8,.8,'aqua']];
  parts.refreshScroll=[...scroll('pine'),...disc(6,1,6.8,.6,'moss'),
    ...[4.3,7.2].flatMap(y=>[[0,y,1.5,2.2,1.65,.57,'mint'],
      ...pair(s=>[[s*1.65,y-1,1.5,1.43,1.68,.57,'lime']])])];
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
  // A strapped case marks a packed display. Its contents keep their original item key.
  parts.packedArt=[
    [0,0,0,14,6,10,'bark'],[0,1,0,14.1,4,10.1,'chestnut'],
    [0,6,0,14.6,1,10.6,'ink'],[0,7,0,14.5,2.5,10.5,'chestnut'],
    [0,9.5,0,14,1,9,'timber'],[0,10.5,0,14,.7,6,'chestnut'],
    ...pair(s=>[
      [s*4,0,0,1.8,9.7,11,'pine'],[s*4,9.7,0,1.8,1.1,9.5,'jade'],
      [s*4,10.8,0,1.8,.8,6.4,'teal'],[s*4,5.4,0,2.1,2,11.4,'honey'],
      ...pair(t=>[[s*6.1,0,t*4,2.5,2,2.6,'amber'],[s*6.2,7,t*4.2,2.5,2.8,2.6,'honey'],
        [s*7.2,3,t*1.8,.8,2,1,'amber']]),
      [s*7.4,2.8,0,.8,1,4.5,'honey']
    ]),
    ...disc(6,5.5,5.6,1.1,'honey'),...disc(6,6.2,3.9,.8,'jade'),
    [0,5.1,6.7,2.4,2.4,.5,'teal'],[-.5,6.2,7,1.2,1.2,.4,'aqua']
  ];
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
    sevenTag:[...loop(0,14,3.6,1,'gold'),[0,1,0,12,10,2,'amber'],[0,2,.2,10,9,2,'honey'],
      [0,10,0,6,3,2,'gold'],[-3,4,1.3,3,5,.4,'bark'],[-3,5,1.6,1,3,.2,'honey'],
      [2,8,1.3,4,1,.4,'bark'],[3,4,1.3,1,4,.4,'bark']],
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
  const glass=(x,y,z,tint)=>[
    ...disc(y,z,9,2.4,'amber',x),...disc(y,z+1.1,8,1,'gold',x),
    ...disc(y,z+1.7,6.3,.8,'deep',x),...disc(y,z+2.1,5.4,.7,tint,x),
    [x-1.35,y,z+2.5,1.1,1.8,.5,'white'],[x,y+1.6,z+2.5,1,.7,.5,'ice']
  ];
  accessories.patrolSling=[...loop(0,7,5.7,2.4,'bark',3),
    ...loop(0,7,5.7,1.8,'oak',1,1.25),
    ...[0,1,2].flatMap(i=>[[i*2.6-3,9-i*.9,2.3,1.8,5.2,1.7,'honey'],
      [i*2.6-3,14-i*.9,2.3,1,1.1,1,'cream'],[i*2.6-3,10-i*.9,3,2.6,2.1,1.2,'chestnut']])];
  accessories.lookoutSling=[...accessories.patrolSling,...glass(3,6,2.7,'sky'),
    [3,3.6,5.4,.6,4.8,.4,'ice'],[3,5.7,5.4,4.8,.6,.4,'ice']];
  accessories.loggersBracer=[...band(1,10,10,'chestnut'),
    ...[-3,0,3].map(x=>[x,1,4.2,1.3,10,1.3,'timber']),
    ...[0,9].flatMap(y=>[...band(y,12,2.8,'slate'),...band(y+1.8,12.2,.7,'mist'),
      ...pair(s=>[[s*3,y+.55,5.4,1.2,1.2,1,'honey']])])];
  accessories.trailBracer=[...accessories.loggersBracer,...band(11.5,12.2,1,'gold'),
    ...disc(6,4.7,7.6,2,'honey'),...jewel(0,6,6,'jade','mint')];
  accessories.windSpool=[...band(1,9,10,'deep'),
    ...Array.from({length:6},(_,i)=>band(2+i*1.4,9.6,1,i%2?'teal':'jade')).flat(),
    ...[0,10].flatMap(y=>[...band(y,13,2,'chestnut'),...band(y+1.4,13,1,'oak')]),
    ...band(12,5,1,'bark'),...band(13,3,1,'sand')];
  accessories.goldReel=[...accessories.windSpool,...band(1.5,13.3,.9,'honey'),
    ...band(11.5,13.3,.9,'gold'),...glass(1,6,4.9,'teal')];
  accessories.coastGuardTab=[...[-4,0,4].flatMap(x=>[
    [x,2,0,3.4,9-x*.45,3,'sea'],[x-.6,2,1.5,1.2,9-x*.45,1,'sky'],
    [x,9-x*.45,0,3.7,1.6,3.5,'ice']]),
    [0,0,0,12,4,4,'navy'],[0,3,0,12,1,5,'honey'],...jewel(0,3,2.6,'aqua','white')];
  accessories.rangerRing=[...loop(0,6,5.2,2.1,'honey',4),...loop(0,6,5.2,1.6,'gold',1,2),
    ...disc(10,2,8.5,2.8,'sea'),...jewel(0,10,4,'teal','aqua'),
    ...pair(s=>[[s*4,10,3,3,1.5,1,'ice'],[s*6,11,3,2.5,1.5,1,'sky']])];
  accessories.tideEarring=[...loop(0,11,3.8,1.4,'honey'),...band(7,4,1.5,'gold'),
    ...disc(3.9,0,8,4,'jade'),...disc(4.3,1,6.5,3,'aqua'),...jewel(0,4.8,2.1,'ice','white')];
  accessories.tideSeal=[...accessories.mageSeal,...disc(9,3.2,9,1,'deep'),...disc(9,4,8,.8,'teal'),
    ...pair(s=>[[s*2,8+s,4.6,4,1,1,'aqua']]),...jewel(0,5,4.9,'honey','ice')];
  accessories.prospectorLens=[...Array.from({length:7},(_,i)=>[-6+i,i,0,2,2,2,i%2?'oak':'chestnut']),
    ...glass(2,9,0,'sky'),...jewel(2,7,2.7,'honey','gold')];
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
    if(['wood','heartwood','iron','steel','auricSteel'].includes(k))return [.58,0,0];
    if(World.weaponTags[k]?.[3]==='弓')return [PI/2,-.24,.07];
    if(['crossbow','wildCrossbow'].includes(k))return [0,1.46,0];
    if(World.weaponTags[k]?.[1]==='热兵器')return [PI/2,.09,0];
    if(World.weaponDesigns.includes(k))return [PI/2,1.02,PI/2];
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
    if(k!=='packedArt'&&!Object.hasOwn(Inventory.spec,k)&&!Object.hasOwn(dishes,k))return;
    const {rig,turn,lean,roll,tx,ty,tz,size}=cache.get(k)||fit(k);
    return Skins.drawRig(ctx,rig,x,y,{scale,pitch,occlude,measure:grounded},yaw,38,.77,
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
  const doughProps={openJug:[...openJug,...band(13.1,4.2,.08,'sea')],egg:parts.egg,palette};
  return {draw,collectible,dishRig,ingredientRig,doughProps,applePieParts,applePuddingParts,appleSliceParts,
    applePorkParts,porkSliceParts,porkSandwichParts,tunaSteakParts,squidRingParts,codFilletParts,codBurgerParts,
    dumplingParts,dumplingBroth,cabbageStripParts,tofuCubeParts}
})();
