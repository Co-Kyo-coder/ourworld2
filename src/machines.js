// Solid, jointed salvage machines. Each box uses the same local coordinates
// as a character part: X and Z at its centre, Y at its base, front toward +Z.
window.Machines=(()=>{
  'use strict';
  const {sin,cos,abs,max,min,atan2,PI}=Math;
  const palette={
    black:'#172134',rubber:'#2d3951',iron:'#445b75',steel:'#7794a7',edge:'#b3d5d9',
    dark:'#752e39',rust:'#b43d26',orange:'#ed5a24',tangerine:'#ff9236',
    bronze:'#a45a2d',gold:'#e79926',lemon:'#ffcc4d',ivory:'#ffedbf',white:'#fff9e4',
    ember:'#ff362b',lamp:'#ffde65',hot:'#fffbb5',teal:'#166b8a',ice:'#4edff4',arc:'#c3fffe',
    snow:'#d6eef9',glacier:'#81b7db',cobalt:'#275980',coolant:'#21c9f4',diode:'#8effff'
  };
  const parts={
    // Six legs form two alternating tripods. The two halves of each pincer
    // can close around their own hinge, independently of the carapace.
    shell:[
      [0,0,0,13,4.2,11,'rubber'],[0,1,0,15,3,9,'iron'],
      [0,3,0,16,5,10,'rust'],[0,3.4,0,13.8,5.6,13,'orange'],
      [0,8.4,-.25,12,1.2,10,'orange'],[-3.3,9.55,-.25,2.3,.25,10,'ivory'],
      [-3.3,7.2,5.55,2.3,1.96,2,'ivory'],[2.1,9.52,-1,4.4,.4,5.5,'rust'],
      [0,2.1,6,12,4.8,2,'black'],[0,1.8,6.1,8.6,.82,2.4,'steel'],
      [0,5.97,6.3,13,1.5,2.5,'rust'],[0,6.95,6.53,11,.66,2,'tangerine'],
      [0,1.8,-6.3,9,4.1,2,'rubber'],[0,4.6,-6.68,7,1.24,1.7,'steel'],
      [-4.96,8.6,-3.3,2.45,2.38,2.6,'iron']
    ],
    eye:[[0,0,0,8.8,1.86,1,'ember'],[-1,.51,.46,3.2,1.34,.36,'hot']],
    litEye:[[0,0,0,9.3,2.34,1.1,'lamp'],[0,.24,.55,5.9,1.94,.45,'white']],
    aerial:[[0,0,0,1,4.96,1,'black'],[0,3.97,0,2.2,2.33,2.2,'ember'],[0,5.7,0,1.67,.83,1.7,'lamp']],
    shin:[[0,-3.64,0,1.88,4,2.3,'iron'],[0,-5.6,.39,2.42,2.15,3.05,'rubber'],
      [0,-.79,0,3.26,2.04,3.28,'steel'],[0,.84,0,2.36,.76,2.25,'edge']],
    link:[[0,-.9,0,5,1.84,2.24,'iron']],
    claw:[[0,0,0,5.54,5.4,6.6,'rust'],[0,2.24,.39,6.1,3.45,5.46,'orange'],
      [0,4.7,0,4.75,1.76,5.2,'tangerine'],[0,1.53,3,4.2,2.4,2.35,'iron'],
      [0,3.38,4.36,3.23,2.32,3.56,'orange'],[0,3.07,6.07,2.04,2,1.44,'ivory']],
    mandible:[[0,.05,1,3.9,1.87,5.22,'rust'],[0,1.4,3.1,2.57,1.45,1.43,'ivory']],
    // Two shrouded counter-rotating fans. The lens and the twin exhausts
    // are separate from the fuselage and the blades.
    pod:[
      [0,-3,0,10,5.5,9.82,'iron'],[0,0,-.2,11,4.9,9,'ivory'],
      [0,1.1,-.08,9.65,4.42,11.6,'white'],[0,5.43,0,8.12,1,9.5,'ivory'],
      [0,6.25,.13,2.57,.35,10.29,'orange'],[0,2.03,5.78,2.72,3.7,.65,'rust'],
      [0,-.86,-5.48,7.71,3.43,1.2,'iron'],[0,.34,-6.04,5.62,1.29,.38,'ice'],
      [0,-.36,0,24,2.38,3.44,'iron'],[0,1.56,0,22,.76,2.33,'steel'],
      [0,-4.2,2,4,3.8,4,'black']
    ],
    lens:[[0,-3,0,7.47,6.5,6,'rubber'],[0,-2,2.66,6.4,5.2,2,'steel'],
      [0,-1.78,3.73,5,4,1.2,'black'],[0,-1.27,4.48,3.63,3.13,.81,'ember'],
      [-.64,-.11,4.96,1.66,1.38,.38,'hot']],
    focus:[[0,-1.67,0,4.38,4.11,.8,'lamp'],[0,-1,.52,3,2.7,.88,'white']],
    fan:[
      [0,-2.6,0,8.75,3.8,8.75,'iron'],[0,1,0,9.44,1,9.44,'black'],
      [0,-1.29,4.68,8.45,4.5,1.6,'ivory'],[0,-.79,-4.68,8.45,4.05,1.6,'ivory'],
      [0,-.68,5.49,7.61,1.6,.53,'orange'],[0,-.68,-5.47,6.36,1.45,.42,'rust'],
      [0,-3.49,0,5.77,1,5.77,'black'],[0,-4.07,0,4.71,.91,4.71,'teal']
    ],
    rotor:[[0,0,0,8.18,.55,1.42,'steel'],[0,0,0,1.48,.55,8.18,'steel'],
      [0,.26,0,2.38,1.22,2.38,'lemon']],
    jet:[[0,-3.51,0,3.61,3.57,3.61,'ice'],[0,-5.76,0,1.86,4.13,1.82,'arc']],
    // Breakwater loader. The yellow hydraulic shoulders stay above the
    // arm pistons as the heavy gauntlets pull back and punch forward.
    trunk:[
      [0,0,0,13.2,4.4,9.8,'rubber'],[0,1.1,0,16.4,3.2,11,'iron'],
      [0,2.93,0,17,10.3,12,'iron'],[0,5.4,0,19,7.7,10.12,'steel'],
      [0,4.2,3.8,16,8,5.1,'gold'],[0,9.56,4.06,14,3.41,6,'lemon'],
      [0,4.76,6.6,10.23,4.2,1,'bronze'],[0,5.32,7,8.4,3.18,1,'black'],
      [0,6.13,7.5,5.6,1.62,.46,'ember'],[0,1.23,5.82,7.5,1.39,.58,'steel'],
      [0,2.94,-6.1,14.16,9.78,3.53,'rubber'],[0,12.34,-6,14.4,1.6,3.8,'steel'],
      [0,4.3,-7.52,8.56,6.42,1.49,'black'],[0,12.82,.54,13,1.3,10,'rubber']
    ],
    helm:[[0,0,0,10.27,6.73,9.4,'bronze'],[0,2.38,0,12,6.87,10.57,'gold'],
      [0,4.6,0,12.5,4.33,11.44,'lemon'],[0,8.76,0,10.5,1.46,9.21,'gold'],
      [0,10.1,0,2.43,.23,9.16,'ivory'],[0,6.6,5.56,2.35,2.64,.64,'ivory'],
      [0,2.16,5,11.5,4.56,2.13,'black'],[0,6.32,5.65,13,1,2.48,'lemon'],
      [0,-.33,5,8.11,2.89,2.34,'iron'],[0,1.6,-5.24,7.11,3.12,1.15,'steel']],
    stack:[[0,0,0,3.33,10,3.17,'iron'],[0,7.39,0,3.89,2.8,3.94,'steel'],
      [0,10.11,0,2.53,.41,2.53,'black'],[0,5.03,0,3.57,1.76,3.32,'orange']],
    shoulder:[[0,-3,0,8.8,6.32,10.12,'bronze'],[0,-.6,0,9.43,6.46,10.45,'gold'],
      [0,5.77,0,7.8,1.25,9.5,'lemon'],[0,3.26,5.15,7.13,1.45,.72,'ivory']],
    arm:[[0,-10.33,0,4.94,11.11,5,'iron'],[0,-6.3,0,5.54,3.02,5.76,'steel']],
    fist:[[0,-6,0,8.57,12.54,9.17,'rubber'],[0,-4,0,9.3,10.66,9.68,'iron'],
      [0,-.91,0,9.71,4.12,10.1,'lemon'],[0,6,0,7.8,1.65,8.75,'steel'],
      [0,-5,4.67,7.4,2.63,1.92,'steel']],
    boot:[[0,-8.48,0,5.92,9.17,5.7,'iron'],[0,-10.16,1,8.1,5.78,10.22,'iron'],
      [0,-11,1,8.31,2.44,10.66,'rubber'],[0,-8.72,4.59,7.8,2.24,3.4,'steel'],
      [0,-6,2.5,6.83,5.63,5.88,'gold'],[0,-2,3,7,1.51,5.92,'lemon']],
    // The weather station's walking pressure vessel. The optics telescope
    // out of the housing and the four cups spin around the mast behind it.
    vessel:[
      [0,-11,0,14,4,11,'rubber'],[0,-9,0,17,18,15,'cobalt'],
      [0,-6,0,20,12,13,'glacier'],[0,5,0,18,4,14,'snow'],
      [0,8,0,14,2,12,'glacier'],[0,9.8,0,8,.6,12,'cobalt'],[0,10,1,4,.7,8,'black'],
      [0,-9,6,13,3,4,'glacier'],[0,-8,8,8,1.5,1,'black'],
      [0,-6,-7,14,13,4,'rubber'],[0,-3,-9,10,8,1,'black'],
      [0,7,-5,5,7,5,'iron'],[0,12,-5,3,4,3,'steel']
    ],
    scope:[
      [0,-5,0,16,10,6,'black'],[0,-7,0,11,14,6,'black'],
      [0,-4,3,14,8,2,'steel'],[0,-6,3,9,12,2,'steel'],
      [0,-3.5,4,13,7,2,'black'],[0,-5.5,4,8,11,2,'black'],
      [0,-2.5,5,10,5,1,'rust'],[0,-4.5,5,6,9,1,'rust'],
      [0,-2,5.6,8,4,.8,'ember'],[0,-3.5,5.6,5,7,.8,'ember'],
      [0,-2,6,3,4,.8,'lamp'],[-2,1,6.5,2.5,2,.4,'white']
    ],
    aperture:[[0,-2,0,10,4,1,'tangerine'],[0,-4,0,5,8,1,'lamp'],
      [0,-2,.5,4,4,1,'white'],[0,-.5,.6,13,1,.6,'hot']],
    anemometer:[[0,-1,0,4,4,4,'black'],[0,2,0,3,1.5,3,'ember'],
      [0,0,0,18,1.6,1.6,'steel'],[0,0,0,1.6,1.6,18,'steel']],
    ski:[[0,-11,1,9,4,13,'rubber'],[0,-8,1,8,3,12,'cobalt'],
      [0,-8,5,8,2,5,'glacier'],[0,-6,0,6,9,7,'iron'],
      [0,-6,3,8,6,5,'glacier'],[0,-4,3,8.2,3,5.5,'snow'],[0,-4,6,5,1.5,1,'cobalt']],
    pauldron:[[0,-4,0,10,10,12,'cobalt'],[0,-1,0,11,7,13,'glacier'],
      [0,3,0,11.5,4,12,'snow'],[0,6.8,0,3,.5,12.2,'cobalt'],
      [0,-.7,6.5,9,3,1,'black'],[0,0,7,7,1.5,1,'coolant'],
      [0,4,-4,5,9,4,'cobalt'],[0,9,-4,5.5,2,4.5,'coolant'],[0,12,-4,4,3,3,'glacier']],
    piston:[[0,-12,0,6,13,6,'rubber'],[0,-8,0,7,3,7,'steel']],
    ram:[[0,-7,0,10,12,10,'cobalt'],[0,-4,0,11,9,11,'glacier'],
      [0,-4,0,11.5,3,11.5,'snow'],[0,2,0,11.5,2,11.5,'snow'],
      [0,-1,0,11.4,3,11.4,'black'],[0,0,0,11.6,1.6,11.6,'coolant'],
      [0,-8,0,9,2,9,'iron'],[0,-8.6,0,7,1,7,'black'],[0,-9,0,4,1,4,'diode']]
  };
  for(const s of [-1,1]){
    parts.vessel.push([s*7,-6,-9,2,12,2,'coolant'],[s*7,6,-9,3,2,3,'snow']);
    parts.anemometer.push([s*9,-1,0,4,4,4,'cobalt'],[0,-1,s*9,4,4,4,'cobalt'],
      [s*9,2,0,4,1.5,4,'coolant'],[0,2,s*9,4,1.5,4,'coolant']);
    parts.shell.push([s*4.1,2.84,-7.3,1.5,1.4,.65,'ember']);
    parts.fan.push([4.62*s,-1.09,0,1.63,4.4,9.2,'white']);
    parts.helm.push([s*6,1.5,0,1.61,5.3,5.38,'iron'],[s*6.63,3.23,.51,.55,2.57,2.96,'steel']);
    parts.trunk.push([s*6.2,4.34,-8,2.47,6.7,.56,'bronze'],[s*6,9.86,-8.27,1.71,1.58,.46,'orange']);
    parts.fist.push([s*3.12,-3.17,4.81,1.1,1.46,.61,'edge']);
    parts.boot.push([s*3.91,-5.7,0,1,2.2,3.82,'rubber']);
  }
  for(let k=-1;k<=1;k++){
    parts.vessel.push([0,k*2.8,-9.6,9,1.2,.8,'steel'],[0,10.6,1+2.2*k,3,.5,1,'coolant']);
    parts.helm.push([k*2,.04,6.18,.99,1.96,.6,'black']);
    parts.trunk.push([0,7.46+k*1.93,-8.34,6.89,.86,.52,'steel']);
    parts.shell.push([2.09,9.94,-1+1.6*k,3.77,.22,.94,'rubber']);
    for(let j=0;j<4;j++)parts.fist.push([k*3+j*.61-.93,-.9+j,5.14,1.44,1.07,.38,'black']);
  }
  const rig={parts,palette};
  const overdrive={parts,palette:{...palette,cobalt:'#6c263b',coolant:'#ff4227',diode:'#ffde65'}};
  const sizes={crawler:.77,drone:.8,guard:.84,frostEye:1.03};
  // Keep the panel markings, but leave the optics and thrusters unpowered.
  const wreck={parts:{...parts,
    chip:[[0,0,0,2.4,1.7,1.7,'edge'],[0,.3,0,1.4,1.7,1.2,'white']]
  },palette:{
    black:'#242424',rubber:'#414141',iron:'#636363',steel:'#909090',edge:'#bcbcbc',
    dark:'#393939',rust:'#696969',orange:'#959595',tangerine:'#ababab',
    bronze:'#595959',gold:'#8c8c8c',lemon:'#adadad',ivory:'#c5c5c5',white:'#b2b2b2',
    ember:'#353535',lamp:'#484848',hot:'#494949',teal:'#343434',ice:'#454545',arc:'#484848',
    snow:'#cccccc',glacier:'#a0a0a0',cobalt:'#505050',coolant:'#383838',diode:'#454545'
  }};
  // Modular field rigs. Each asset includes both its live pose and a grounded salvage pose.
  const fauna=['wolf','alpha','boar','hound','bear','deer','hare'];
  const flyers=['gull','scanner','sniper'];
  const haulers=['plow','fork','sled','sweeper','warden','carrier'];
  const fieldScale={wolf:.84,alpha:1.04,bear:1.32,hare:.54,deer:.96,owl:.77,gull:.69,boar:.89,hound:.94,carrier:1.03,warden:1.36,rockcrab:1.1};
  const material={
    wolf:['steel','snow'],alpha:['white','glacier'],bear:['bronze','ivory'],boar:['dark','bronze'],
    hound:['cobalt','ice'],deer:['bronze','ivory'],hare:['snow','white'],gull:['white','steel'],owl:['snow','edge'],
    scanner:['gold','lamp'],sniper:['snow','cobalt'],security:['teal','steel'],repair:['teal','ice'],
    carrier:['orange','gold'],medic:['white','ember'],sweeper:['teal','white'],fork:['gold','lemon'],
    fisher:['teal','gold'],sled:['glacier','cobalt'],plow:['orange','snow'],suppressor:['snow','teal'],
    riot:['iron','glacier'],hermit:['rust','ivory'],rockcrab:['iron','bronze'],warden:['gold','lemon']
  };
  const field={};
  for(const [k,[base,trim]] of Object.entries(material)){
    const p={};
    const box=(name,x,y,z,w,h,d,c)=>{(p[name]??=[]).push([x,y,z,w,h,d,c])};
    const B=(...a)=>box('body',...a),H=(...a)=>box('face',...a),A=(...a)=>box('arm',...a);
    const animal=fauna.includes(k),heavy=k==='boar',dog=k==='hound';
    if(k==='bear'){
      // Broad rump, high withers and a low neck. The tiny tail stays
      // tucked against the rump even as the shoulders swing forward.
      B(0,-1,-2,14,11.5,17,'umber');B(0,.1,-3,15.3,9.4,14,'fur');
      B(0,8,-3,12,4,13,'fur');B(0,1,4.2,16.4,11.5,9,'fur');
      B(0,9,3.6,13.6,5.4,8.2,'cocoa');B(0,12.5,3.2,10,2.9,6,'cocoa');
      B(0,1.7,8,12,10,4,'umber');B(0,3,10,6,3,1,'wheat');
      H(0,0,0,11.6,9,8.5,'cocoa');H(0,1,1,13,6.4,6,'fur');
      H(0,7.9,-.35,9.4,2,7,'cocoa');
      H(0,.5,4.7,7.1,4.6,3.9,'wheat');H(0,1.2,6.6,5.5,3.1,1.7,'ivory');
      H(0,3,7.32,3.8,2,1.43,'black');H(0,1.44,7.55,2.4,.49,.38,'umber');
      for(const s of [-1,1]){
        H(s*5.52,7.3,1.1,3.95,4.44,2.58,'umber');
        H(s*5.52,11.53,1.1,2.49,1.16,2.1,'umber');
        H(s*5.52,9.28,2.35,2.06,2.13,.63,'wheat');
        H(s*3.94,4.27,4.24,1.51,1.62,.85,'black');
        H(s*3.94,6.12,4.17,2.28,.61,1,'wheat');
        B(s*3.69,4.8,9.54,2.7,2.2,.91,'wheat')
      }
      box('paw',0,-4,0,5.7,11,6.3,'fur');
      box('paw',0,-5.5,.8,5.8,3.3,6.7,'umber');
      for(const i of [-1,0,1])box('paw',i*1.56,-5.36,4.32,1.01,1.09,1.28,'wheat');
      box('tail',0,0,-.7,3.9,3.4,3.2,'cocoa')
    }else if(k==='wolf'||k==='alpha'){
      const king=k==='alpha',mane=king?'snow':'iron',bib=king?'glacier':'snow';
      // Narrow waist and long hocks leave daylight under the belly.
      B(0,.7,-2,6.5,6.2,13,base);B(0,.12,-5.6,7.6,6.44,5.4,base);
      B(0,5.23,-.8,5.7,2.4,13.7,mane);
      B(0,0,4,8.5,8.2,7,base);B(0,2.5,5,king?11:9,7.4,5,mane);
      B(0,.15,7,6.2,7.6,3,bib);B(0,7.9,5,6.9,3.3,5,base);
      H(0,.24,0,7.83,6.8,7.1,base);H(0,5.69,-.6,6.61,2.05,6.5,mane);
      H(0,0,4.64,4.7,2.9,4.73,'snow');H(0,2.1,4.55,3.56,1.58,4,base);
      H(0,2.28,6.96,2.99,1.64,1.53,'black');
      for(const s of [-1,1]){
        H(s*3.44,.76,1.82,2.19,3.1,4.3,bib);
        H(s*2.41,3.54,3.52,1.64,1.67,.79,'black');
        H(s*2.36,4.1,3.93,.91,.76,.27,king?'ice':'gold');
        for(let i=0;i<3;i++)H(s*(2.73+.19*i),6.68+i*1.38,-.86,3.17-i*.97,1.52,2.52-i*.45,mane);
        H(s*2.95,7.2,.43,1.46,1.91,.15,'rubber');
        if(king)B(s*4,3.65,4,3.38,5.61,6.98,'white')
      }
      box('paw',0,-3,0,2.51,5.6,3.45,base);
      box('hind',0,-2.02,.31,3.4,6,4.2,base);
      box('hind',0,-4.4,-.6,2.12,3.1,2.3,mane);
      box('foot',0,-3.8,0,1.97,4.36,2.03,bib);
      box('foot',0,-4.12,.65,2.58,1.75,3.27,mane);
      box('tail',0,-1.64,-2,2.8,3,5.2,mane);
      box('tail',0,-2.1,-5.5,4.12,4.1,5.2,base);
      box('tail',0,-1.68,-8.56,3.06,3.18,2.9,'snow')
    }else if(animal){
      const w=heavy?13:9;
      B(0,0,-1,w,8,16,base);B(0,1,4,w+.8,8,7,base);B(0,.6,7,w-2,6,3,trim);
      H(0,0,0,9,8,8,base);H(0,.2,4.4,5,3,4,k==='boar'?'rust':trim);
      H(0,2.1,6.3,3,1.7,1,'black');
      for(const s of [-1,1]){
        H(s*2.8,4,4,.95,1.8,1,dog?'ember':'black');
        H(s*3,7,-1,2.5,k==='hare'?8:heavy?2:4,3,base);
        if(k==='deer'){
          H(s*3.9,8,1,1,8,1,'bronze');H(s*5,12,1,3,1,1,'bronze');H(s*6.4,12,1,1,2,1,'bronze')
        }
        if(k==='boar')H(s*3,1,5,1.1,3,1.1,'white');
      }
      if(dog){B(0,7,1,7,3,8,'iron');B(0,10,2,6,.6,2,'ice');H(0,3,4.5,8,1,1,'ember')}
      box('paw',0,-5,0,heavy?4:2.8,7,3.5,base);box('paw',0,-6,1,3.1,2.4,4,dog?'iron':'black');
      box('tail',0,-1,-3,3,3,7,base);box('tail',0,-1,-7,3,3,2,trim)
    }else if(k==='owl'){
      // Low shoulders, deep breast and a barred fan of tail feathers.
      B(0,-2.8,-1.1,8.6,6.7,12,base);B(0,-3.7,2,6.6,6.2,7,'white');
      B(0,2.7,-.7,7,2.4,10,trim);B(0,4,-.9,5.5,1.43,8,base);
      B(0,-1.6,-6,6.2,4.4,5,trim);
      for(const s of [-1,1]){
        B(s*2.5,4.94,-2,1.8,.63,1.46,'steel');
        B(s*1.36,5.33,1,1.57,.4,1.34,'iron');
        box('talons',s*2,-2,0,2.48,3.3,3.2,base);
        box('talons',s*2,-2.45,1.55,2.02,1.21,1.52,'rubber')
      }
      for(const i of [-1,0,1]){
        const z=abs(i)*1.23;
        box('fan',i*2.62,0,z-3.7,2.72,1.43,8,base);
        box('fan',i*2.62,-.1,z-6,2.7,1.72,1.38,'steel')
      }
      // Rounded crown without ear tufts. Frame the eyes in white and
      // leave a narrow bridge of feathers above the hooked bill.
      H(0,-3.5,-.4,9.8,7.5,7.8,base);H(0,-2.22,0,11.7,5.08,5.7,base);
      H(0,3.43,-.3,7.2,1.53,6.4,base);
      H(0,-3.98,2.1,7.46,1.9,3.02,'white');
      for(const s of [-1,1]){
        H(s*2.65,-2.64,3.09,5.37,5.91,1.89,'white');
        H(s*3.04,-.59,4.06,3.83,2.96,.75,'rubber');
        H(s*2.97,-.31,4.47,2.88,2.28,.45,'gold');
        H(s*2.66,.22,4.72,1.15,1.75,.25,'black');
        H(s*1.77,1.6,4.23,2.16,1.54,1.14,'snow');
        H(s*4.76,1.19,-1.17,2.53,1.17,2.21,'steel');
        H(s*2.46,4.76,-1.37,1.36,.37,1.61,'steel')
      }
      H(0,-1.98,4.35,1.7,1.5,1.53,'black');H(0,-2.71,4.74,1.09,1.31,.93,'rubber');
      // Mirror in local X, keeping the leading edge at +Z on both wings.
      for(const s of [-1,1]){
        const inner=(x,...args)=>box(s+'Wing',s*x,...args);
        const outer=(x,...args)=>box(s+'Tips',s*x,...args);
        inner(4.53,-1.31,.17,10.4,2.48,9.3,base);
        inner(4.33,.56,1.41,9.2,1.57,4.42,base);
        for(let i=0;i<4;i++){
          const x=1.08+i*2.5;
          inner(x,-1.57,-3.17,2.57,2,7.24-i*.55,trim);
          inner(x,.31,-4.81+i*.32,2.57,.35,1.2,'steel');
          inner(x,1.1,i%2?-.1:1.33,1.48,1.25,1.07,'iron')
        }
        outer(2.17,-1,.1,5.42,2.3,8.83,base);
        for(const [i,len] of [7.4,10.2,10.7,9.69,7.42,4.92].entries()){
          const z=3.92-i*1.79;
          outer(len/2,-1.16,z,len,1.67,1.81,i<3?base:trim);
          outer(len-2.2,-1.28,z,1.56,1.94,1.8,'steel');
          outer(len-4.83,.44,z,1.32,.97,1.7,'iron')
        }
      }
    }else if(flyers.includes(k)){
      B(0,0,0,9,7,10,base);B(0,1,-6,6,2,4,trim);
      H(0,0,0,8,6,6,base);
      for(const s of [-1,1])H(s*2,3,3,1.5,1.6,1,'black');
      if(k==='gull'){
        H(0,1.1,3,2,2,6,'gold');
        A(6,0,0,12,2,7,base);A(13,-1,-2,5,2,6,trim);A(16,-1,-3,2,1.8,5,'iron')
      }else{
        H(0,0,4,6,5,3,'black');H(0,1,6,4,3,1,k==='scanner'?'lamp':'ember');
        A(7,0,0,11,2,3,'iron');A(10,1,0,6,2,7,trim);
        box('blade',0,0,0,11,.6,1.2,'black');box('blade',0,0,0,1.2,.6,11,'iron');
        if(k==='sniper'){B(0,-2,6,2,2,16,'iron');B(0,-2,14,3,2,3,'cobalt')}
      }
    }else if(haulers.includes(k)){
      B(0,1,0,16,5,17,'iron');B(0,6,0,14,4,16,base);
      B(0,9,-3,12,k==='sweeper'?1:7,8,trim);
      if(k!=='sweeper'){
        B(0,11,-2,12.3,4,8.6,'black');B(0,12,2,9,1,1,'ember');
        B(-3,16,-3,2,2,2,'ember');B(4,9,-6,2,9,2,'rubber')
      }
      for(const s of [-1,1]){
        B(s*8,0,0,3,5,18,'black');B(s*8,4,0,3,1.3,17,'steel');
        for(let i=-3;i<=3;i++)B(s*9.4,1,i*2.4,.6,2,1.6,'iron');
        B(s*4,7,8,3,1.6,1,'hot')
      }
      if(k==='fork'){A(0,0,0,2,15,2,'rubber');A(0,0,5,2,1,12,'steel')}
      if(k==='plow'){A(0,0,1,13,7,2,'gold');A(0,0,2,13,1.6,2,'steel')}
      if(k==='sweeper'){A(0,0,2,8,1,7,'ice');A(0,1,2,6,1,6,'iron')}
      if(k==='sled')A(0,3,-3,3,3,12,'steel');
      if(k==='warden'||k==='carrier'){
        A(0,0,0,5,7,12,base);A(0,-1,5,5,6,5,'rubber');A(0,-2,8,7,7,4,trim);
        for(const s of [-1,1])A(s*3,-4,10,1.8,8,3,'iron');
        for(let i=0;i<3;i++)A(0,-1+i*2,10,4,1,.5,'black');
        B(0,11,-8,8,6,3,'rust');B(0,12,-10,6,3,1,'ember');
        B(0,17,-2,11,1,7,'iron')
      }
    }else if(['repair','hermit','rockcrab'].includes(k)){
      B(0,0,0,14,4,11,base);B(0,4,-1,11,5,10,k==='hermit'?'teal':trim);
      B(0,9,-1,8,2,8,k==='hermit'?'steel':base);
      for(const s of [-1,1])B(s*3,3,6,2,2,1,k==='repair'?'ice':'black');
      if(k==='repair'){B(0,11,-1,7,1,2,'white');B(0,11,-1,2,1,7,'white')}
      A(0,-1,2,5,4,6,base);A(0,1,5,4,2,3,trim)
    }else{
      B(0,0,0,12,12,9,base);B(0,6,.5,13,4,10,trim);
      H(0,0,0,9,7,8,base);H(0,2,4,10,3,2,'black');H(0,3,5,6,1,1,k==='medic'?'ice':'ember');
      A(0,-3,0,4,8,6,trim);A(0,-3,5,3,4,12,'iron');A(0,-2,11,2,2,1,'black');
      if(k==='medic'){H(0,7,0,6,1,2,'ember');H(0,7,0,2,1,6,'ember')}
      if(k==='fisher')A(0,-4,9,6,6,4,'gold');
      if(k==='suppressor')for(const s of [-1,1])B(s*7,10,1,5,6,14,'iron');
      if(k==='riot'){box('shield',0,0,0,15,18,2,'iron');box('shield',0,12,1,13,3,1,'ice');box('shield',0,2,1,14,2,1,'gold')}
    }
    const coat=k==='bear'?{...palette,umber:'#442d33',fur:'#754234',cocoa:'#9f5e3c',wheat:'#e3ae72'}:palette;
    const faded=k==='bear'?{...wreck.palette,umber:'#3d3a41',fur:'#665f60',cocoa:'#827877',wheat:'#bfb4a3'}:wreck.palette;
    field[k]={live:{parts:{...parts,...p},palette:coat},dead:{parts:{...parts,...p},palette:faded}}
  }
  function fieldRig(ctx,e,x,y,time,occlude,reduce,fall,progress=0){
    const k=e.kind,model=field[k],scale=fieldScale[k]||.86;
    const yaw=atan2(...Iso.heading(e.dx,e.dz)),step=e.moving?sin(e.stride):0;
    const beat=sin(time*4+(e.id||0)),wind=e.charge?1-e.charge.left/e.charge.total:0;
    const hit=sin((e.attack||0)*2.4),down=fall?min(1,fall.age/fall.contact):0;
    const opt={time,occlude,scale,measure:!fall,flash:(reduce?.15:1)*(e.hurt||0)};
    if(e.hitReact&&!fall){react(e,opt);if(reduce)opt.flash*=.14}
    return Skins.drawRig(ctx,down>=.92?model.dead:model.live,x,y,opt,yaw,114,.65,joint=>{
      const a=down*1.53,c=cos(a),s=sin(a),sink=down*(k==='bear'?8:fauna.includes(k)?5:7);
      let n=0;
      function put(part,u,h,v,roll=0,pitch=0,turn=0){
        const drift=progress*(++n%2?1:-1)*9;
        joint(part,u*c+h*s-6*down+drift,h*c-u*s+sink+sin(PI*down)*3,v,yaw+turn,pitch,roll-a,1-progress)
      }
      if(k==='bear'){
        const sway=e.moving?sin(e.stride*.62):0,rise=e.charge?.skill==='maul'?wind:0;
        const h=5.5+.25*beat+.32*abs(sway);
        put('body',0,h,0,sway*.052,rise*.38-hit*.09);
        put('face',sway*.47,h+2.56+4.5*rise+beat*.25-hit,10+hit*2.1,0,rise*.32-.13*hit);
        put('tail',0,h+5,-10);
        for(const side of [-1,1])for(const d of [-1,1]){
          const swing=side*d*sway,fore=d>0?rise:0;
          put('paw',side*5.34,5.5+max(0,swing)*.8+fore*5.2,d*5.8+fore*2,0,swing*.26-fore*.8)
        }
      }else if(k==='wolf'||k==='alpha'){
        const h=7.25+.19*beat+abs(step)*.64-wind*.91;
        const howl=e.charge?.skill==='howl'?wind:0;
        put('body',0,h,0,0,-wind*.08);
        put('face',0,h+3.94-wind+howl*2,9+hit*2,0,.55*howl-.15*hit-.07);
        put('tail',0,h+4.55,-7,0,.47+beat*.12-.38*abs(step),beat*.18);
        for(const side of [-1,1])for(const d of [-1,1]){
          const swing=step*side*d,angle=swing*.57;
          put(d>0?'paw':'hind',side*2.72,h,d*5.47,0,angle);
          put('foot',side*2.72,4.1+abs(swing)*.63,d*5.47+3.27*sin(angle)-(d<0?.75:0),0,angle*.56)
        }
      }else if(fauna.includes(k)){
        const h=6+.35*beat+abs(step)*1.2-wind;
        put('body',0,h,0,0,wind*.14);
        put('face',0,h+4-wind*2,7+hit*3,0,-hit*.27);
        put('tail',0,h+4,-7,0,-.28,beat*.27);
        for(const side of [-1,1])for(const d of [-1,1])put('paw',side*3,h,d*5,0,step*side*d*.56)
      }else if(k==='owl'){
        const phase=time*8.1+(e.id||0)*1.31,flap=sin(phase);
        const flying=1-down,dive=flying*(e.rush?min(1,e.rush.left/1.2,1.6-1.6*(e.attack||0)):0);
        const lift=flying*wind,stroke=flying*(1-dive)*(1-lift);
        const h=4+flying*(11.7-.93*flap+.28*beat)+lift*1.8-dive*7.2;
        put('body',0,h,0,0,.1*lift-.24*dive);
        put('face',0,h+2.48-dive*1.51,6.18,0,.37-.23*dive,.04*beat*stroke);
        put('fan',0,h+.2,-5.84,0,-.17+.11*flap*stroke-dive*.28);
        put('talons',0,h-2-dive*1.85,1.63+3.52*dive,0,-.64*dive);
        // The wrists follow the shoulder arc. Primaries trail the stroke
        // on the way up and sweep back during the dive.
        const arm=(.18+.44*flap)*stroke+.72*lift-.16*dive;
        const tip=(.64*sin(phase-.82)-.15)*stroke+.42*lift-.3*dive;
        const sweep=.33*dive+1.29*down,reach=9.1*cos(arm);
        for(const side of [-1,1]){
          put(side+'Wing',side*3.36,h+2.2,0,side*arm,0,side*sweep);
          put(side+'Tips',side*(3.36+reach*cos(sweep)),h+2.2+9.1*sin(arm),-reach*sin(sweep),
            side*tip,0,side*(sweep+.22*flying+.6*dive))
        }
      }else if(flyers.includes(k)){
        const h=(15+beat*1.7-7*hit)*(1-down)+down*3;
        put('body',0,h,0);put('face',0,h+2,5);
        for(const side of [-1,1]){
          put('arm',side*3,h+4,0,side*(model.live.parts.blade?0:sin(time*12)*.61),0,side<0?PI:0);
          if(model.live.parts.blade)put('blade',side*13,h+8,0,0,0,time*18*side)
        }
      }else if(haulers.includes(k)){
        put('body',0,.2+abs(step)*.32,0);
        for(const side of [-1,1]){
          const big=k==='warden'||k==='carrier';
          put('arm',side*(big?10:k==='plow'?6:4),big?10+wind*4:.8,k==='sled'?-3:big?2:9,0,big?wind*.6-hit*.65:0,k==='plow'?side*.19:0)
        }
      }else if(['repair','hermit','rockcrab'].includes(k)){
        const hide=k==='hermit'&&!e.uncovered&&!down;
        put('body',0,hide?0:3+beat*.34,0);
        if(!hide)for(const side of [-1,1]){
          for(let j=-1;j<=1;j++)put('shin',side*8,4,j*4,side*.7,step*side*(j===0?-.4:.4));
          put('arm',side*6,3+wind*3,5+hit*3)
        }
      }else{
        put('body',0,7+abs(step),0);put('face',0,19+abs(step),0);
        for(const side of [-1,1]){
          put('boot',side*3,6,step*side*3);
          put('arm',side*7,14,hit*3,0,wind*.2)
        }
        if(k==='riot')put('shield',-1,1,9+hit*3,0,wind*.13)
      }
    })
  }
  function drawCorpse(ctx,{kind,dx,dz},x,y,occlude,progress=0){
    if(field[kind])return fieldRig(ctx,{kind,dx,dz},x,y,0,occlude,true,{age:1,contact:1},progress);
    const yaw=atan2(...Iso.heading(dx,dz));
    const span=kind==='frostEye'?124:progress?116:90;
    return Skins.drawRig(ctx,wreck,x,y,{occlude,scale:sizes[kind]},yaw,span,.55,
      joint=>wreckPose(kind,yaw,progress,joint))
  }
  function wreckPose(kind,yaw,progress,joint){
      // Stagger the joints in model space so the pieces keep their paths
      // through camera turns and both clients see the same motion.
      let index=0;
      function put(part,a,b,c,turn=0,pitch=0,roll=0){
        if(!progress)return joint(part,a,b,c,yaw+turn,pitch,roll);
        const i=++index,seed=Iso.hash(i,1);
        const t=max(0,(progress-.16*seed)/.71);
        if(t>=1)return;
        const angle=atan2(a,c)+(seed-.5)*1.45,spin=(Iso.hash(i,2)-.5)*5*t;
        const distance=(6+7*Iso.hash(i,3))*t,scale=1-t*t;
        const height=b*scale+4*t*(1-t)*(6+7*seed);
        joint(part,a+sin(angle)*distance,height,c+cos(angle)*distance,
          yaw+turn+spin,pitch+spin*.7,roll+spin*.5,scale)
      }
      if(progress>0){
        for(let i=0;i<(kind==='frostEye'?36:kind==='guard'?27:18);i++){
          const seed=Iso.hash(i,4),t=(progress-.08-.32*seed)/.6;
          if(t<=0||t>=1)continue;
          const angle=i*2.4,r=4+seed*7+t*(9+11*Iso.hash(i,5));
          const h=(1-t)*(6+t*(32+44*Iso.hash(i,6)));
          joint('chip',sin(angle)*r,h,cos(angle)*r,yaw+angle,t*7,angle, min(1,t*6,(1-t)*3))
        }
      }
      if(kind==='crawler'){
        put('shell',0,0,0);
        put('aerial',-4.96,10,-3.3,0,1.3);
        for(const s of [-1,1]){
          for(let i=-1;i<=1;i++){
            put('link',s*8,2,i*4.4,-s*i*.32);
            put('shin',s*10,2,i*4.4,-s*i*.54,0,s*1.43)
          }
          put('claw',s*10,0,6,s*.41);
          put('mandible',s*10,0,10,s*.18)
        }
      }else if(kind==='drone'){
        put('pod',0,4.5,0,0,.11);
        put('lens',0,3,5.3,0,-.12);
        for(const s of [-1,1]){
          const turn=s*.27;
          put('fan',s*12,4.1,s*1.6,turn);
          put('rotor',s*12,6.65,s*1.6,turn+.52)
        }
      }else if(kind==='frostEye'){
        const flat=PI/2;
        put('vessel',0,10,-1,0,flat);
        put('scope',0,17,-1,0,flat);
        put('anemometer',0,4,-19,-.28);
        for(const s of [-1,1]){
          put('ski',s*5,5,10,s*.21,flat);
          put('pauldron',s*15,7,-5,s*.1,flat);
          put('piston',s*15,6,-5,s*.36,flat);
          put('ram',s*19,6,7,s*.36,flat,s*.09)
        }
      }else{
        // On its back, with the visor facing up and arms spread to the sides.
        const flat=PI/2;
        put('trunk',0,8.8,6,0,flat);
        put('helm',0,10.2,-6.86,0,flat);
        for(const s of [-1,1]){
          put('boot',s*5,5,6,s*.23,flat);
          put('stack',s*5,2.4,-6.14,0,flat);
          put('shoulder',s*12.32,6,-3.68,0,flat);
          put('arm',s*13,5,-2.4,s*.39,flat);
          put('fist',s*17,5.4,7,s*.39,flat)
        }
      }
  }
  // Pivot height, maximum lean and travel in the machine's local units.
  const recoilPose={
    crawler:{pivot:4,lean:.26,travel:2.4,lift:1.1},
    drone:{pivot:18,lean:.29,travel:5,lift:2},
    guard:{pivot:10,lean:.13,travel:.8,lift:0},
    frostEye:{pivot:12,lean:.055,travel:.38,lift:0}
  };
  function react(e,opt){
    const {age,power,dx,dz}=e.hitReact;
    const {pivot,lean,travel,lift}=recoilPose[e.kind]||recoilPose.guard;
    // Let the recoil release on the same beat as the blade and enemy feet.
    const hold=e.hitReact.hold??.035;
    const t=max(0,min(1,(age-hold)/(.22-hold))),decay=(1-t)**2;
    const kick=power*decay*cos(t*PI*2),s=sin(lean*kick),c=cos(lean*kick)-1;
    const [x,z]=Iso.heading(dx,dz);
    opt.time-=age*decay;
    opt.hurt=0;
    opt.flash=max(0,1-t*2.9)**2;
    opt.reaction=(part,u,y,v,point)=>{
      if(part==='boot'||part==='ski'||part==='shin'||part==='link')return [u,y,v];
      // Rotate only the plane spanned by the incoming blow and the vertical.
      const h=point?y-pivot:y,d=u*x+v*z;
      const shift=c*d+s*h+(point?travel*kick:0);
      return [u+shift*x,y+c*h-s*d+(point?lift*kick:0),v+shift*z]
    }
  }
  function draw(ctx,e,x,y,time,occlude,reduceFlash=false,fall=null,still=false){
    if(field[e.kind])return fieldRig(ctx,e,x,y,time,occlude,reduceFlash,fall);
    const opt={time,hurt:e.hurt,occlude,scale:sizes[e.kind],measure:e.charge||e.hp<e.maxHp};
    if(e.hitReact){react(e,opt);time=opt.time}
    if(reduceFlash){
      opt.hurt=(opt.hurt||0)*.16;
      if(opt.flash)opt.flash*=.14
    }
    const [dx,dz]=Iso.heading(e.dx,e.dz),yaw=atan2(dx,dz);
    const t=time*4+e.id*1.83,beat=sin(t),walk=e.moving?sin(e.stride):0;
    const wind=e.charge?min(1,max(0,1-e.charge.left/e.charge.total)):0;
    const hit=e.attack||0,thrust=sin(hit*PI*.71),lit=wind>.46?'litEye':'eye';
    // Reserve the full swept radius of a punch, even at diagonal angles.
    const boss=e.kind==='frostEye';
    const span=boss?128:e.kind==='guard'?100:e.kind==='drone'?90:93;
    if(fall)return collapse(ctx,x,y,occlude,e,fall,pose,yaw,reduceFlash,still);
    return Skins.drawRig(ctx,boss&&e.enraged?overdrive:rig,x,y,opt,yaw,span,.67,pose);
    function pose(joint){
      const put=(part,a,b,c,turn=0,pitch=0,roll=0)=>joint(part,a,b,c,yaw+turn,pitch,roll);
      if(e.kind==='crawler'){
        const h=4.3+.37*beat+.69*abs(walk)-wind*1.65;
        const lunge=thrust*3.4-wind;
        put('shell',0,h,lunge);
        put(lit,0,h+3.54,lunge+7.17);
        put('aerial',-4.96,h+10,lunge-3.3,0,.11+.13*walk);
        for(const s of [-1,1]){
          for(let i=-1;i<=1;i++){
            const phase=walk*s*(i===0?-1:1);
            const z=i*4.37+phase*1.82,step=max(0,phase)*2.42;
            const spread=i===0?11.43:9.96;
            put('link',s*(spread-2),5.65+step*.53,z,s*i*-.23,0,s*step*.14);
            put('shin',s*spread,5.6+step,z,0,phase*.28,s*.32)
          }
          const offset=s*(9.8+wind*2.8-thrust*2),advance=lunge+6.11+thrust*2;
          put('claw',offset,h-.24+wind*3,advance,-s*(.22+thrust*.37));
          put('mandible',offset-s*.92,h-.42+wind*3,advance+3.22,-s*.26,-wind*.56+thrust*.26);
        }
      }else if(e.kind==='drone'){
        const h=18.58+sin(t*1.46)*1.47+wind*3.8;
        const bank=e.moving?.11+walk*.09:0;
        put('pod',0,h,-2.66*thrust,0,-bank-thrust*.12);
        put('lens',0,h-4.61,2.69-3.82*thrust,0);
        if(wind>.5)put('focus',0,h-4.63,7.89);
        for(const s of [-1,1]){
          const a=s*11.64,b=h+.69+s*(beat*.78+bank*2.47),z=-1.72*thrust;
          put('fan',a,b,z,0,-bank);
          put('rotor',a,b+2.55,z,s*(time*19+e.id+wind*5.7));
          put('jet',a,b-3.56+sin(11*t+s)*.91,z,0,-bank)
        }
      }else if(boss){
        // The rams brace for a slam, aim forwards to fire or turn skyward
        // for hail. Keep both muzzles attached to the ends of the pistons.
        const skill=e.charge?.skill||e.lastSkill||'nova';
        const recoil=e.charge?0:hit;
        const slam=skill==='nova'?recoil:0,fire=skill==='barrage'?recoil:0;
        const aim=wind*(2-wind)+recoil-slam;
        const h=22.6+beat*.45+abs(walk)*1.3+wind*1.6-slam*2.6;
        const lean=slam*3-fire*2.4+wind;
        put('vessel',0,h,lean);
        put('scope',0,h,lean+7.4+wind*2,0,.17);
        if(wind>.55)put('aperture',0,h+1.1,lean+14.1+wind*2,0,.17);
        put('anemometer',0,h+16,lean-5,time*(e.enraged?6:2.3)+wind*wind*PI*2);
        for(const s of [-1,1]){
          const step=s*walk;
          put('ski',s*5.3,11+max(0,step)*3.2,step*4,s*.08,step*.12);
          put('pauldron',s*14.5,h+1,lean,0,0,-s*(.13+aim*.22));
          const pitch=.28+step*.18+aim*(skill==='hail'?2.56:skill==='barrage'?1.29:1.88);
          const spread=s*aim*(skill==='overload'?.85:.12);
          const length=11.4-fire*2.5,roll=s*.18*(1-aim);
          put('piston',s*15,h,lean,spread,pitch,roll);
          const reach=sin(pitch)*cos(roll)*length,offset=sin(roll)*length;
          put('ram',s*15+sin(spread)*reach+cos(spread)*offset,h-cos(pitch)*cos(roll)*length,
            lean+cos(spread)*reach-sin(spread)*offset,spread,pitch,roll)
        }
      }else{
        const h=10.42+.4*beat+abs(walk)*1.45-2.46*wind;
        const lean=thrust*2.81-wind*.87;
        put('trunk',0,h,lean);
        put('helm',0,h+12.86,lean+1.44);
        put(lit,0,h+16.5,lean+7.61);
        for(const s of [-1,1]){
          const step=s*walk;
          put('boot',s*5.02,11+max(step,0)*2.86,step*3.48,0,step*.16);
          put('stack',s*5,h+12.14,lean-6.41);
          put('shoulder',s*12.32,h+9.68,lean,0,0,-s*(.073+wind*.16));
          const pitch=.19+.19*step+wind*.87+thrust*1.26;
          const reach=lean+sin(pitch)*10.8;
          put('arm',s*13,h+8.4,lean,0,pitch);
          put('fist',s*(13.32+wind*2.22),h+8.4-cos(pitch)*10.1+wind*4.3,
            reach+1+thrust*4.1,0,.11*step+wind*.31+thrust*.99,-s*.08)
        }
      }
    }
  }
  // Keep colour in the air. Only the unpowered machine cools to the exact
  // palette used by the lootable wreck. Cache a small set of shared rigs.
  const cooling=new Map();
  function coolingRig(enraged,t){
    const step=Math.round(t*20),key=step+(enraged?21:0);
    if(cooling.has(key))return cooling.get(key);
    const colors={},base=enraged?overdrive.palette:palette;
    for(const [k,color] of Object.entries(base)){
      const grey=wreck.palette[k]||color;
      colors[k]=color.replace(/[\da-f]{2}/gi,(pair,i)=>{
        const a=parseInt(pair,16),b=parseInt(grey.slice(i,i+2),16);
        return Math.round(a+(b-a)*step/20).toString(16).padStart(2,'0')
      })
    }
    const model={parts:wreck.parts,palette:colors};
    cooling.set(key,model);
    return model
  }
  const clamp=t=>max(0,min(1,t));
  const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
  function drawFall(ctx,corpse,f,x,y,occlude,reduceFlash=false,still=false){
    const e={...corpse,...f.pose,id:f.target};
    return draw(ctx,e,x,y,f.at,occlude,reduceFlash,f,still)
  }
  function collapse(ctx,x,y,occlude,e,f,pose,yaw,reduceFlash,still){
    const {age,contact,hit}=f,kind=e.kind;
    const drone=kind==='drone',crab=kind==='crawler',boss=kind==='frostEye';
    const q=clamp((age-.042)/(contact-.042)),landed=age-contact;
    const t=smooth(q),drop=q*q,settle=smooth(landed/.28);
    const b=clamp(landed/(boss ? .23 : .16));
    const bounce=still?0:4*b*(1-b);
    const pulse=still?0:4*q*(1-q);
    const side=hit.dx*e.dz-hit.dz*e.dx;
    const sign=abs(side)>.12?Math.sign(side):e.id%2?1:-1;
    const force=min(1.35,hit.power);
    const opt={occlude,scale:sizes[kind],flash:(reduceFlash ? .1 : .89)*(1-smooth(age/.107))};
    // Match paired legs, hands and rotors in their original left/right order.
    // Both endpoints come from the same rigs used when alive and at rest.
    const joints=new Map();
    pose((part,...args)=>{
      if(!joints.has(part))joints.set(part,[]);
      joints.get(part).push(args)
    });
    const model=coolingRig(!!e.enraged,settle);
    const root=joints.get(boss?'vessel':'trunk')?.[0];
    const phase=(drone?1.08:crab ? .48 : boss ? .15 : .27)*pulse*sign;
    const span=boss?156:128;
    return Skins.drawRig(ctx,model,x,y,opt,yaw+phase,span,.59,joint=>{
      wreckPose(kind,yaw,0,(part,a,h,z,turn,pitch,roll)=>{
        const [u,v,w,start,lean,bank]=joints.get(part).shift();
        const foot=part==='boot'||part==='ski',arm=part==='fist'||part==='ram'||part==='arm';
        const body=part==='helm'||part==='trunk'||part==='vessel'||part==='scope';
        // The lower joints buckle first. The torso tips around the hips,
        // while the heavy fists and pistons finish their swing later.
        const fwd=arm?smooth((q-.11)/.89):t;
        const rebound=bounce*(foot ? .4 : arm ? 3.6 : crab ? 2.7 : 1.65);
        let py,pz,shift=0;
        if(root){
          // Rotate around the hip rather than interpolating the hands, feet
          // and helmet along independent straight lines through the chest.
          const ry=boss?10:8.8,rz=boss?-1:6;
          const a=t*PI/2,co=cos(a),si=sin(a);
          const localY=(v-root[1])*(1-fwd)+(rz-z)*fwd;
          const localZ=(w-root[2])*(1-fwd)+(h-ry)*fwd;
          const tuck=foot ? -1.5 : body ? .48 : 0;
          py=root[1]+(ry-root[1])*t+co*localY+si*localZ+pulse*tuck;
          pz=root[2]+(rz-root[2])*t+co*localZ-si*localY;
          shift=side*pulse*(body?2:1)
        }else{
          const lift=pulse*(crab?6.8*force:2.4);
          py=v+(h-v)*drop+lift;pz=w+(z-w)*fwd;
          shift=side*lift*.32
        }
        const turnDelta=atan2(sin(turn-start),cos(turn-start));
        let angle=start+turnDelta*fwd+phase;
        if(part==='rotor'||part==='anemometer'){
          // Spend the last few revolutions in the original direction.
          const spin=part==='rotor'?Math.sign(a):1;
          angle=start+(turnDelta+spin*PI*2)*(1-(1-q)**2)+phase
        }
        const bankKick=sign*pulse*(drone ? .92 : crab ? .46 : boss ? .13 : .24);
        joint(part,u+(a-u)*fwd+shift,py+rebound,pz,angle,
          lean+(pitch-lean)*fwd+(crab ? .42 : drone ? .48 : 0)*pulse-.14*bounce,
          bank+(roll-bank)*fwd+bankKick+sign*bounce*.1)
      });
      // The last powered parts go dark before the chassis reaches the floor.
      const power=1-smooth(q/.26);
      if(power>0)for(const [part,list] of joints)for(const [u,v,w,a,p,r] of list)
        joint(part,u,v,w,a+phase,p,r,power);
      if(still||landed<0)return;
      // Small metal fragments leave the contact patch on short ballistic arcs.
      for(let i=0;i<(boss?17:crab?6:9);i++){
        const seed=Iso.hash(i,e.id),p=landed/(.17+seed*.14);
        if(p>=1)continue;
        const angle=i*2.4+seed,r=(boss?15:7)+p*(7+seed*12);
        joint('chip',r*sin(angle),.5+4*p*(1-p)*(3+seed*(boss?12:7)),r*cos(angle),
          yaw+angle,p*8,angle+p*5,(boss?1:.77)*(1-p*p))
      }
    })
  }
  return {draw,drawCorpse,drawFall}
})();
