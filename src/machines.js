// Solid, jointed salvage machines. Each box uses the same local coordinates
// as a character part: X and Z at its centre, Y at its base, front toward +Z.
window.Machines=(()=>{
  'use strict';
  const {sin,cos,abs,max,min,atan2,PI}=Math;
  // Use the authoritative wind-up and recovery clocks on both clients. The
  // striking limb arrives on the damage tick, then carries through and settles.
  function attackMotion(e){
    const q=e.charge,hit=clamp(e.attack||0),rush=e.rush?1:0;
    const skill=q?.skill||e.lastSkill;
    const boss=e.kind==='goldLord'||e.kind==='warden'||e.kind==='frostEye';
    const heavy=boss||skill==='maul'||skill==='sweep'||skill==='pincer';
    if(q){
      // Keep the silhouette loaded, then accelerate *through* contact. A
      // symmetric ease would brake the limb just before it hits the target.
      const span=boss?q.total*4/14:min(q.total*.29,heavy?.098:.078);
      const wind=clamp((q.total-q.left)/max(.001,q.total-span));
      const travel=clamp(1-q.left/max(.001,span));
      // Same contact tick, different acceleration. The eye snaps open
      // late, the rams travel under load, the king leads with his hips.
      const strike=boss?travel**(e.kind==='frostEye'?5:e.kind==='warden'?2:3):
        travel*travel*(1+.4*(1-travel));
      const hold=boss?(e.kind==='warden'?.69:e.kind==='frostEye'?.94:.76):heavy?.72:.85;
      const load=smooth(wind/hold)*(1-strike);
      return {skill,load,strike,settle:0,rush}
    }
    // Brief planted pose, then momentum carries the body past the limb.
    // Only the attacking rig dwells. Input, dodge frames and allies run on.
    const age=1-hit,linger=boss?(e.kind==='warden'&&skill==='slam'?.35:e.kind==='frostEye'?.12:.21):heavy?.14:.09;
    const rest=clamp((age-linger)/(1-linger));
    const strike=rush?1:1-smooth(rest);
    const settle=rush?0:smooth(rest/.28)*(1-smooth((rest-.28)/.72));
    return {skill,load:0,strike,settle,rush}
  }
  // Cross-fade only when a combo actually overlaps the previous return
  // stroke. Match repeated parts by side/order, never by array index alone
  // (the king opens his fingers and sheds the knuckle guards mid-combo).
  function linkedPose(e,draw,joint){
    const q=e.charge;
    if(q?.skill==='goldSweep'&&e.boxing?.index)return draw(joint,e);
    if(!q?.chain||!e.attack||q.total-q.left>=.16)return draw(joint,e);
    if(q.total===q.left)return draw(joint,{...e,charge:null});
    const amount=smooth((q.total-q.left)/.16),prior=new Map();
    draw((part,...values)=>{
      if(!prior.has(part))prior.set(part,[]);
      prior.get(part).push(values)
    },{...e,charge:null});
    draw((part,...values)=>{
      const old=prior.get(part)?.shift();
      if(old)for(let i=0;i<values.length;i++)values[i]=old[i]+(values[i]-old[i])*amount;
      joint(part,...values)
    },e)
  }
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
  // Miniature archive guardian. The gimbal, induction rails and paired
  // lift pods are independent solids in the same depth pass as the hull.
  function collar(r,z,d,key){
    return [[0,-r*.53,z,2*r,r*1.06,d,key],[0,-r*.86,z,r*1.72,r*1.72,d,key],
      [0,-r,z,r*1.06,2*r,d,key]]
  }
  const pupil={palette,parts:{
    housing:[
      ...collar(5.4,-1.2,7.8,'cobalt'),...collar(4.6,-4.6,2.8,'iron'),
      ...collar(3.7,-6,1.4,'black'),...collar(2.6,-6.8,.8,'teal'),
      [0,-.7,-7.3,4,1.4,.6,'diode'],[0,3.6,-1,8,1.7,6.6,'glacier'],
      [0,4.9,-1,5,1,5,'snow'],[0,5.92,-1,1.7,.42,3.6,'coolant'],
      [0,-5.6,-1,5.7,1.5,4,'rubber'],[0,-6.6,-1,3,1.3,2.8,'ice'],
      [0,-1.2,-.8,17,2.4,3.1,'iron']
    ],
    barrel:[
      ...collar(4.65,2.7,4.6,'black'),...collar(4.3,4.45,2.2,'glacier'),
      ...collar(3.75,5.8,1.5,'cobalt'),...collar(3.05,6.6,1,'coolant'),
      [0,-1.9,7,4,4,.8,'ice'],[0,-2.35,7.55,1.8,4.7,.6,'black'],
      [-1.12,.72,7.83,1.5,1.5,.55,'arc']
    ],
    rail:[[0,-1.25,0,1.9,2.5,6.8,'cobalt'],[0,.64,0,1.9,1,5.3,'snow'],
      [0,-.83,3.1,1.5,1.8,1.9,'ice']],
    pod:[[0,-2.8,0,4.1,4.9,5.4,'cobalt'],[0,.3,0,4.6,2.4,6.1,'glacier'],
      [0,2.6,-.4,3.4,1,4.7,'snow'],[0,1.1,3.1,2.5,1.2,.6,'diode'],
      [0,-3.4,0,3.3,1.5,4,'black'],[0,-.55,-2.85,2.2,1.5,.65,'coolant']],
    vane:[[0,0,-1,2.2,4.9,3.5,'cobalt'],[0,1,-1.8,1.6,4.7,3.8,'glacier'],
      [0,4,-2.4,1.7,2.2,2.8,'diode']],
    jet:[[0,-2,0,2.7,2.7,2.7,'coolant'],[0,-3,0,1.5,2.3,1.5,'arc']],
    core:[[0,-1.8,0,2.2,3.6,1.2,'diode'],[0,-.7,.6,3.6,1.4,.7,'arc']],
    discharge:[[0,-.9,0,1.8,1.8,6,'arc'],[0,-3.4,0,1.2,6.8,1.4,'diode'],[0,-.6,0,7,1.2,1.4,'diode']]
  }};
  function drawPupil(ctx,x,y,eye,age,time,occlude,reduceFlash,steady){
    const [dx,dz]=Iso.heading(eye.dx??0,eye.dz??1),yaw=atan2(dx,dz);
    const pitch=eye.pitch||0,bank=steady?0:eye.bank||0;
    const recoil=steady?0:smooth(age/.055)*(1-smooth((age-.055)/.21));
    const rebound=steady?0:smooth((age-.15)/.11)*(1-smooth((age-.26)/.16));
    const load=max(eye.charge||0,1-smooth(age/.12));
    const kick=-1.45*recoil+.42*rebound;
    const slide=kick+load-2.5*recoil;
    const swivel=steady?0:.12*sin(time*4+eye.slot);
    return Skins.drawRig(ctx,pupil,x,y,{occlude,scale:.79},yaw,58,.5,joint=>{
      // Pitch around the trunnions. The pods stay upright while the gun
      // depresses to track targets below it. Recoil follows the bore axis.
      const gun=(part,u,d,roll=0)=>joint(part,u,d*sin(pitch),d*cos(pitch),yaw,pitch,roll);
      joint('housing',0,-.32*kick,kick,yaw,pitch*.24,bank);
      gun('barrel',0,slide);
      if(load>.34)gun('core',0,slide+8.1);
      if(age<.085&&!reduceFlash&&!steady)gun('discharge',0,10.9,age*10);
      for(const side of [-1,1]){
        gun('rail',side*(4+.55*load),5.7+slide);
        const u=side*8.4,h=bank*u+.35*recoil,z=-1+kick*.34;
        const tilt=bank+side*(swivel-.19*load+.35*recoil);
        joint('pod',u,h,z,yaw,-.07-.16*recoil,tilt);
        joint('vane',u+side*1.2,h+1.2,z-.8,yaw,-.36,tilt-side*(.63+.41*load));
        joint('jet',u+3*sin(tilt),h-3+swivel*side*3-.69*recoil,z,yaw,-.14,tilt)
      }
    })
  }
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
  const fauna=['seven','wolf','alpha','boar','hound','bear','deer','hare','stag','thornboar'];
  const flyers=['gull','scanner','sniper'];
  const haulers=['plow','fork','sled','sweeper','warden','carrier','sawbot','reaper'];
  const crabs=['repair','hermit','rockcrab','reefcrab'];
  const fieldScale={wolf:.84,alpha:1.04,bear:1.32,hare:.54,deer:.96,owl:.77,gull:.69,boar:.89,hound:.94,carrier:1.03,warden:1.36,rockcrab:1.1,
    seven:1.76,stag:.95,thornboar:1.03,sawbot:1.08,reaper:1.05,tern:.75,reefcrab:1.13};
  const material={
    wolf:['steel','snow'],alpha:['white','glacier'],bear:['bronze','ivory'],boar:['dark','bronze'],
    hound:['cobalt','ice'],deer:['bronze','ivory'],hare:['snow','white'],gull:['white','steel'],owl:['snow','edge'],
    scanner:['gold','lamp'],sniper:['snow','cobalt'],security:['teal','steel'],repair:['teal','ice'],
    carrier:['orange','gold'],medic:['white','ember'],sweeper:['teal','white'],fork:['gold','lemon'],
    fisher:['teal','gold'],sled:['glacier','cobalt'],plow:['orange','snow'],suppressor:['snow','teal'],
    riot:['iron','glacier'],hermit:['rust','ivory'],rockcrab:['iron','bronze'],warden:['gold','lemon'],
    seven:['snow','ivory'],stag:['bronze','ivory'],thornboar:['dark','rust'],sawbot:['orange','lemon'],
    reaper:['teal','gold'],tern:['white','glacier'],reefcrab:['teal','ice']
  };
  const field={};
  for(const [k,[base,trim]] of Object.entries(material)){
    const p={};
    const box=(name,x,y,z,w,h,d,c)=>{(p[name]??=[]).push([x,y,z,w,h,d,c])};
    const B=(...a)=>box('body',...a),H=(...a)=>box('face',...a),A=(...a)=>box('arm',...a);
    const animal=fauna.includes(k),heavy=k==='boar'||k==='thornboar',dog=k==='hound';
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
    }else if(k==='seven'){
      // Pale winter coat, a darker saddle and a split left ear with a brass tag.
      B(0,0,-1,8,7,17,'snow');B(0,.4,-6,9,7,7,'snow');B(0,.3,5,9,8,7,'white');
      B(0,5.6,-2,7.3,2.6,14,'edge');B(0,3,6,6.8,8,5,'snow');B(0,.1,8,5.1,9,2.5,'white');
      B(0,7.1,-4,3.8,1.4,10,'steel');B(0,8.25,4,4,4,4,'edge');
      for(let i=0;i<4;i++)B(0,1+i*1.7,9.3,4.8-i*.55,1.9,1.4,'ivory');
      H(0,0,0,7.5,6.8,7,'snow');H(0,4,1,5.8,3.2,5.6,'white');
      H(0,.3,4.6,4.9,3.6,5.6,'ivory');H(0,2.1,7.3,3.7,2.25,1.65,'black');
      H(0,3.6,4.2,2,2,2,'white');
      for(const s of [-1,1]){
        H(s*3.14,2.55,3.4,1.65,1.8,1.44,'black');H(s*3.26,3.08,4.12,.95,.77,.47,'lamp');
        H(s*3.42,4.7,3.2,2,.72,1.3,'steel');
        H(s*5,4.6,-1,4.6,2.4,2,'snow');H(s*6,5.4,-.2,2.3,1.1,.7,'rust');
        H(s*7,6,-1,2,s===1?1.3:2.7,1.6,'white');
        for(let i=0;i<6;i++)B(s*4.39,3+i%2*1.2,-8+i*.94,1,.95,.9,'ivory');
        // A stepped beam, brow tine and crown on each of three successive racks.
        for(let j=0;j<3;j++){
          const part=['old','bone','velvet'][j],color=['bronze','ivory','rust'][j];
          const r=[1,.72,.48][j],z=[-2,1.1,4][j];
          const tine=(x,y,w,h,c=color,v=0)=>box(part,s*(2.3+x*r),5+y*r,z+v,w*r+.48,h*r+.4,1.8*r+.42,c);
          tine(1,0,2.1,7);tine(3,5,5.5,2.5);tine(6,7,2.1,4.8);
          tine(9,10,7,2.4);tine(13,10,2.1,6.4);tine(17,14,9,2.2);
          tine(21,14,1.8,5.8);tine(23,18,5.2,1.6);tine(25,18,1.1,5,'ivory');
          tine(18,15,1.6,5.1);tine(17,19,1.6,3.2,'ivory');
          tine(10,10,1.7,8);tine(8,16,4.3,1.7);tine(6,17,1.3,4,'ivory');
          tine(12,17,4,1.5);tine(14,17,1.2,6,'ivory');
          tine(3,6,2,6);tine(2,11,1.3,3,'ivory');
          if(!j){tine(21,12,4.8,1.5);tine(23,10,1.6,3,'gold');tine(24,9,2.1,1.3,'lemon')}
        }
      }
      for(let i=1;i<=12;i++){
        box('cord'+i,0,-1,i/2,2.1,2.2,i+.68,'clot');
        box('cord'+i,0,.1,i/2,1.47,1.36,i+.52,'rust');
        box('fiber'+i,0,-.54,i/2,1.13,1.18,i+.4,'sinew')
      }
      for(const s of [-1,1]){
        box('wound',s*2.8,4.2,0,4.1,3.9,5.3,'clot');
        box('wound',s*3.3,5.8,.7,3.5,3.2,3.7,'rust');
        box('wound',s*2.7,7,1.5,1.4,2.2,1.6,'sinew');
        box('roots',s*3.2,4.7,-.4,3.8,3.1,5.3,'clot');
        box('roots',s*3.5,6,-.1,3.9,2.8,4.6,'rust')
      }
      box('roots',0,5.4,-.4,5.4,1.9,2.2,'clot');
      H(6.6,1.4,-.4,2.6,3.5,1,'gold');H(6.6,2,.12,2.1,2.3,.4,'lemon');H(6.6,3.5,.35,1,.7,.35,'black');
      box('haunch',0,-4,0,3.4,6.4,4,'snow');box('haunch',0,-6,0,2.4,4.2,2.6,'edge');
      box('hoof',0,-5,0,1.8,5.6,1.9,'white');box('hoof',0,-6,.48,2.45,1.7,3.35,'black');
      box('tail',0,-1,-2,3.4,3,6,'white');box('tail',0,1,-3,2,1.7,3.2,'edge')
    }else if(k==='stag'){
      // Autumn coat, a white throat and a wide, forked rack. The entire
      // rack is part of the skull, so the tines lower before a charge.
      B(0,0,-1,8,7,16,base);B(0,.8,4,9,8,7,base);B(0,3,6,6,8,5,base);
      B(0,1,7.7,5,8,2.5,trim);B(0,6,-2,6.7,2.2,11,'rust');
      H(0,0,0,7.4,6,7,base);H(0,-.8,4,4.4,3.6,4.8,trim);H(0,1.3,6,3.2,2,2,'black');
      for(const s of [-1,1]){
        H(s*2.55,2.4,3.47,1.42,1.45,1.2,'black');H(s*4,4,-1,3,3,2,base);
        H(s*3,5,.4,1.8,5,2,'gold');H(s*5,9,.4,6,1.8,2,'gold');
        H(s*7.7,9,.4,1.7,6,2,trim);H(s*10,13.4,.4,5.8,1.6,2,trim);
        H(s*12,14,.4,1.8,3.6,2,trim);H(s*4.1,10,.5,1.6,3.9,1.6,trim);
        for(const i of [-1,0,1])B(s*4,4+(i===0),-4+2.8*i,.55,1.35,1.3,trim)
      }
      box('paw',0,-6,0,2.2,9,2.6,base);box('paw',0,-8,.4,2.45,2.3,3.4,'black');
      box('tail',0,-1,-2,3,3,5,trim)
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
        if(heavy)H(s*3,1,5,1.1,3,1.1,'white');
        if(k==='thornboar'){
          H(s*4,.4,5,2,2,4,'ivory');H(s*4.4,1,6.5,1.5,4.6,1.8,'ivory');
          H(s*2.7,4.65,4.5,1.3,1,1,'ember');
          for(let i=0;i<4;i++){
            B(s*3,7,-6+i*3.2,3.4,3+i,3.1,'rubber');
            B(s*3,9+i,-6+i*3.2,1.5,3,1.7,i===3?'gold':'tangerine')
          }
        }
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
    }else if(k==='tern'){
      // Black cap, long coral bill, split white tail and swept wingtips.
      B(0,-2,-1,6,5,13,base);B(0,1,-2,6.5,3,10,trim);
      H(0,-2,0,6.6,5,6.7,base);H(0,1.9,-.4,7,2.5,7,'black');
      H(0,-.5,5.3,2.5,1.8,6,'orange');H(0,0,8.2,1.6,1.1,2,'rust');
      for(const s of [-1,1]){
        H(s*2,.7,3,1.4,1.6,1,'black');
        B(s*1.65,-1,-8,3,2,6,base);B(s*3,-.7,-12,2.4,1.8,7,base);
        const wing=(x,y,z,w,h,d,c)=>box(s+'Wing',s*x,y,z,w,h,d,c);
        wing(5,0,0,11,2,6,trim);wing(12,.5,-1,6,1.6,5,base);
        wing(16,.3,-3,5,1.5,4,'iron');wing(19,.4,-5,3,1.4,3,'black')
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
        const track=k==='warden'?(x,...args)=>box(s+'track',x-s*8,...args):B;
        track(s*8,0,0,3,5,18,'black');track(s*8,4,0,3,1.3,17,'steel');
        for(let i=-3;i<=3;i++)track(s*9.4,1,i*2.4,.6,2,1.6,'iron');
        B(s*4,7,8,3,1.6,1,'hot')
      }
      if(k==='fork'){A(0,0,0,2,15,2,'rubber');A(0,0,5,2,1,12,'steel')}
      if(k==='plow'){A(0,0,1,13,7,2,'gold');A(0,0,2,13,1.6,2,'steel')}
      if(k==='sweeper'){A(0,0,2,8,1,7,'ice');A(0,1,2,6,1,6,'iron')}
      if(k==='sled')A(0,3,-3,3,3,12,'steel');
      if(k==='sawbot'){
        // Pivoting boom drives a horizontal toothed saw.
        B(0,7,7,7,4,5,'black');B(0,10,7,5,2,4,'orange');
        A(0,-1,5,4,2,12,'iron');A(0,1,5,2,1,10,'gold');
        const blade=(...args)=>box('blade',...args);
        blade(0,-1,0,10,1.8,10,'steel');blade(0,0,0,5,2.5,5,'rust');
        for(const s of [-1,1]){
          blade(s*5.5,-1,0,2,1.8,7,'edge');blade(0,-1,s*5.5,7,1.8,2,'edge');
          for(const i of [-1,1]){
            blade(s*7,-1,2*i,2,2,2,'white');blade(2*i,-1,s*7,2,2,2,'white')
          }
        }
      }
      if(k==='reaper'){
        // Reel turns about the horizontal axle in front of the tracks.
        for(const s of [-1,1]){
          B(s*10.5,1,9,2,6,8,'gold');B(s*5,14,-4,2,7,3,'gold');
          B(s*5,19,-4,3,2,4,'ivory')
        }
        for(let i=-2;i<=2;i++){
          B(i*2.8,8,7,2.4,3,5,'rubber');B(i*2.8,8.8,9.6,1.5,1.5,1,'lamp')
        }
        A(0,-1,0,21,2,2,'black');
        for(const s of [-1,1]){
          A(0,-3.6,s*2.8,18,1.5,1.6,'lemon');A(0,2.1,s*2.8,18,1.5,1.6,'lemon');
          A(s*8,0,0,2,3.5,7,'orange');A(s*8,-3.5,0,2,3.5,7,'orange')
        }
      }
      if(k==='warden'||k==='carrier'){
        A(0,0,0,5,7,12,base);A(0,-1,5,5,6,5,'rubber');A(0,-2,8,7,7,4,trim);
        for(const s of [-1,1])A(s*3,-4,10,1.8,8,3,'iron');
        for(let i=0;i<3;i++)A(0,-1+i*2,10,4,1,.5,'black');
        B(0,11,-8,8,6,3,'rust');B(0,12,-10,6,3,1,'ember');
        B(0,17,-2,11,1,7,'iron')
        if(k==='warden'){
          // Hydraulic sleeves carry the rams above the independently
          // sprung tracks. The two exhaust stacks telescope on venting.
          box('sleeve',0,-6,0,4,9,5,'rubber');
          box('sleeve',0,-1,0,5,3,6,'steel');
          box('sleeve',0,2,0,5.5,1,6.5,'lemon');
          box('exhaust',0,-7,0,3.6,9,3.6,'iron');
          box('exhaust',0,.5,0,4,1,4,'orange');
          box('exhaust',0,2,0,3,1,3,'black');
          for(const s of [-1,1]){
            B(s*8,8,0,5,4,7,'gold');
            B(s*8,11,0,5.4,1.1,7.4,'black');
            B(s*7,2,0,7,2.5,7,'iron');
            B(s*6,8,-6,4.3,6,5,'rubber')
          }
        }
      }
    }else if(crabs.includes(k)){
      B(0,0,0,14,4,11,base);B(0,4,-1,11,5,10,k==='hermit'?'teal':trim);
      B(0,9,-1,8,2,8,k==='hermit'?'steel':base);
      for(const s of [-1,1])B(s*3,3,6,2,2,1,k==='repair'?'ice':'black');
      if(k==='repair'){B(0,11,-1,7,1,2,'white');B(0,11,-1,2,1,7,'white')}
      if(k==='reefcrab'){
        for(const s of [-1,1]){
          B(s*6.2,3,-.6,4,4,8,'cobalt');B(s*4.1,7,-2,2.6,7,3,'orange');
          B(s*5.6,10,-2,4.6,2,2,'tangerine');B(s*7.4,10,-2,1.8,4,2,'tangerine');
          B(s*4.1,13,-2,2.7,1.5,3,'ivory');
          B(s*2.7,4.2,5.9,1.6,4.6,1.7,'cobalt');B(s*2.7,8,6.4,3,3,3,'black');
          B(s*2.7,8.6,7.8,1.8,1.65,1.2,'lamp')
        }
        A(0,-1,2,7,5,7,'rust');A(0,2,4,6,4,7,'orange');
        A(0,2,8,4,2,3,'ivory');box('jaw',0,-1,3,4.5,2.1,6,'tangerine');
        box('jaw',0,.1,5.5,3.3,1.45,2,'ivory')
      }else{
        A(0,-1,2,5,4,6,base);A(0,1,5,4,2,3,trim)
      }
    }else{
      B(0,0,0,12,12,9,base);B(0,6,.5,13,4,10,trim);
      H(0,0,0,9,7,8,base);H(0,2,4,10,3,2,'black');H(0,3,5,6,1,1,k==='medic'?'ice':'ember');
      A(0,-3,0,4,8,6,trim);A(0,-3,5,3,4,12,'iron');A(0,-2,11,2,2,1,'black');
      if(k==='medic'){H(0,7,0,6,1,2,'ember');H(0,7,0,2,1,6,'ember')}
      if(k==='fisher')A(0,-4,9,6,6,4,'gold');
      if(k==='suppressor')for(const s of [-1,1])B(s*7,10,1,5,6,14,'iron');
      if(k==='riot'){box('shield',0,0,0,15,18,2,'iron');box('shield',0,12,1,13,3,1,'ice');box('shield',0,2,1,14,2,1,'gold')}
    }
    const coat=k==='seven'?{...palette,snow:'#e7dfd1',white:'#fffbec',edge:'#b19989',steel:'#735056',bronze:'#6c3a29',rust:'#db3631',clot:'#721d29',sinew:'#ff8261',ivory:'#ffe2ab'}:k==='bear'?{...palette,umber:'#442d33',fur:'#754234',cocoa:'#9f5e3c',wheat:'#e3ae72'}:palette;
    const faded=k==='bear'?{...wreck.palette,umber:'#3d3a41',fur:'#665f60',cocoa:'#827877',wheat:'#bfb4a3'}:wreck.palette;
    field[k]={span:k==='seven'?153:114,live:{parts:{...parts,...p},palette:coat},dead:{parts:{...parts,...p},palette:faded}}
  }
  // High-tide animals share bright markings that stay legible in the blue
  // rain. Their own poses also fold the fins and tentacles onto the ground.
  const tideColours={
    ink:'#171638',deep:'#30317c',blue:'#3064c2',surf:'#1aded9',foam:'#adffef',
    iris:'#743cc1',lilac:'#ce91ff',rose:'#ff68aa',pearl:'#fff7e1',
    wine:'#6a2149',coral:'#ed455c',peach:'#ff9265',gold:'#ffdd64',
    pit:'#2a0e27',clot:'#730f35',sinew:'#be1439',raw:'#f9364a',flesh:'#ff827d',
    marrow:'#ffe0b2',vein:'#5a1752'
  };
  const tideFaded={
    ink:'#292929',deep:'#414141',blue:'#676767',surf:'#949494',foam:'#c4c4c4',
    iris:'#575757',lilac:'#acacac',rose:'#909090',pearl:'#d0d0d0',
    wine:'#494949',coral:'#737373',peach:'#969696',gold:'#b4b4b4',
    pit:'#252525',clot:'#3d3d3d',sinew:'#545454',raw:'#6a6a6a',flesh:'#999999',
    marrow:'#bcbcbc',vein:'#393939'
  };
  function tideRig(kind,scale,pose){
    const parts={};
    field[kind]={live:{parts,palette:tideColours},dead:{parts,palette:tideFaded},pose};
    fieldScale[kind]=scale;
    return (part,...box)=>(parts[part]??=[]).push(box)
  }
  // The slit crosses both the front and the top of the swollen socket so
  // the same eye can be read from overhead and from the side.
  function tideEye(box,part,x,y,z,r){
    box(part,x,y-r,z,2.52*r,2*r,2*r,'clot');
    box(part,x,y-.56*r,z+.42*r,2*r,1.83*r,1.86*r,'gold');
    box(part,x,y-.46*r,z+.66*r,.78*r,1.92*r,1.65*r,'pit');
    box(part,x-.5*r,y+.78*r,z+r,.64*r,.72*r,.72*r,'pearl')
  }
  // Short contractions followed by a longer relaxation, staggered across
  // lobes. Fade the motion before the corpse is handed to the loot pass.
  function throb(phase){
    const p=.5+.5*sin(phase);
    return p*p*(.58+.42*p)
  }
  {
    // Manta with paired feeding horns, rippling fin tips and a barbed tail.
    const ray=tideRig('tideRay',.89,rayPose);
    ray('body',0,-2,0,10,4,14,'deep');
    ray('body',0,-1.1,1,13,3.4,10,'blue');
    ray('body',0,-2.6,3,8,1.6,9,'clot');
    ray('body',0,1,-1,7,2.5,11,'sinew');
    ray('body',0,2.2,-3,2.3,2.1,8,'raw');
    ray('body',0,-1.6,6.9,9,3.5,2,'pit');
    ray('body',0,1.36,7,10,1.75,2,'flesh');
    ray('body',0,-.9,-8,5.5,2.9,5,'clot');
    ray('gullet',0,-1,2.1,8,1.6,5,'raw');
    for(let i=-2;i<=2;i++){
      ray('body',i*1.64,-.45,8.1,1,2.39,1.36,'marrow');
      ray('gullet',i*1.53,.44,4.11,.86,1.4,1,'pearl')
    }
    ray('bladder',0,-2,0,7,5,9,'clot');
    ray('bladder',.2,1.2,-.4,6.5,2.7,6,'raw');
    ray('bladder',1.4,3.52,0,1,1,6,'vein');
    tideEye(ray,'bladder',-.42,3,1.88,2.3);
    tideEye(ray,'bladder',-2.7,1.35,-2.5,1.4);
    tideEye(ray,'body',3.34,2.4,3.4,1.68);
    for(const s of [-1,1]){
      ray('body',s*5.1,-.7,8,2.3,2.9,5,'sinew');
      ray('body',s*4.4,.6,10.8,1.9,1.8,2.8,'foam');
      for(let i=0;i<6;i++){
        const root=i<3,fin=s+(root?'Wing':'Tip'),x=s*(1.65+3.1*(i%3)),z=-1.46*i;
        ray(fin,x,-.96,z,3.4,2,12.8-1.7*i,root?'deep':'blue');
        ray(fin,x,-.7,z+6.1-.85*i,3.4,2,2,i===5?'foam':'surf');
        // The muscle sheet tapers as it crosses the hinge into the fin tip.
        ray(fin,x,.85,z+1.5,3.32,1.24,7.5-1.24*i,i%2?'sinew':'clot');
        ray(fin,x,1.86,z+(s<0?.8:2.1),3.48,.82,1.8,'raw');
        if(i<4)ray(fin,x,1.9,z+2.7,1.13,1,2.86,i%2?'vein':'flesh')
      }
    }
    ray('tail',0,-.85,-3.3,1.96,1.7,7.5,'sinew');
    ray('tail',0,.64,-1.4,1.22,.86,3.54,'marrow');
    ray('barb',0,-1,-1,3.3,2,3.6,'raw');
    ray('barb',0,-.7,-3.8,1.45,1.45,3,'foam')
  }
  function rayPose(put,e,time,step,down){
    const {load,strike,settle,rush}=attackMotion(e),dive=max(rush,strike);
    const phase=time*5+(e.id||0)*1.6,stroke=1-load-dive;
    const arc=e.rush?.total?sin(PI*clamp(e.rush.left/e.rush.total)):0;
    const h=2.6+(1-down)*(10-1.3*sin(phase)*stroke+4*load-6*dive+2*settle);
    const tilt=(.22*load-.21*dive+.25*settle)*(1-down);
    put('body',0,h,0,0,tilt);
    const beat=throb(phase*1.21)*(1-down);
    put('bladder',-3.4,h+1.65+1.43*beat,-1.2,beat*.24,tilt-.16*beat);
    put('gullet',0,h-1.44+4*sin(tilt),4*cos(tilt),0,tilt-(.15+.48*load+.17*beat)*(1-down));
    const lift=(.39*sin(phase)*stroke+.83*load+.47*settle-.13*dive)*(1-down);
    const tip=(.55*sin(phase-1)*stroke+.42*load+.16*settle+.26*arc)*(1-down);
    const sweep=(.54*dive+.27*arc)*(1-down)+.46*down,span=9.23*cos(lift);
    for(const s of [-1,1]){
      put(s+'Wing',s*5,h,0,s*lift,0,s*sweep);
      put(s+'Tip',s*(5+span*cos(sweep)),h+9.23*sin(lift),-span*sin(sweep),
        s*tip,0,s*(sweep+.13*dive*(1-down)))
    }
    let x=0,y=h-9*sin(tilt),z=-9*cos(tilt);
    for(let i=0;i<3;i++){
      const yaw=.36*sin(phase-.8*i)*(1-.7*dive)*(1-down)+.22*down;
      const pitch=.15*cos(phase-.9*i)*(1-down);
      put(i===2?'barb':'tail',x,y,z,0,pitch,yaw);
      x-=6.6*cos(pitch)*sin(yaw);y-=6.6*sin(pitch);z-=6.6*cos(pitch)*cos(yaw)
    }
  }
  {
    // The two halves of the bell pull apart around a vascular cord.
    const bell=tideRig('tideBell',.94,bellPose);
    bell('body',0,0,0,15,5,11,'iris');
    bell('body',0,0,0,11,5,15,'iris');
    bell('body',0,4,0,12,2.75,10,'clot');
    bell('body',0,5.36,0,1.65,3,12,'surf');
    for(const s of [-1,1]){
      const part=s+'Lobe';
      bell(part,s*3.2,0,0,6.1,4.2,11,'sinew');
      bell(part,s*2.75,3.5,-.5,5,2.24,8.96,'raw');
      for(let i=-1;i<=1;i++){
        bell(part,s*(3.4+i*.5),4.83,3.24*i,4.86,1.76,2.3,'flesh');
        bell(part,s*5.15,1.44,3.24*i,2.31,4.25,1.35,'coral')
      }
      bell(part,s*6.21,1.72,0,1.45,2.06,6.41,'vein')
    }
    tideEye(bell,'1Lobe',3.2,3,5.36,2.59);
    tideEye(bell,'-1Lobe',-2,3.4,5.32,1.43);
    tideEye(bell,'-1Lobe',-5.08,1.52,4.67,1.13);
    bell('body',0,-1.4,0,10,2,10,'ink');
    bell('skirt',0,-2,0,5.9,5.4,2.5,'deep');
    bell('skirt',0,-2.6,1,5.6,1.8,2,'sinew');
    bell('skirt',0,-.82,1,1.8,5.7,1.5,'raw');
    bell('skirt',0,-4.4,1.22,1.5,2.49,1.6,'marrow');
    bell('heart',0,-2,0,5.6,6.6,5.6,'sinew');
    bell('heart',0,-3,0,4,7.6,4,'raw');
    bell('heart',0,-1,2.8,3.3,3.6,1.2,'foam');
    bell('strand',0,-6,0,2.24,6.4,2.26,'clot');
    bell('strand',.45,-6,.68,1.24,6.13,1.11,'raw');
    bell('tendril',0,-6.1,0,1.49,7,1.53,'coral');
    bell('tendril',0,-6.9,0,2.4,2.6,2.27,'sinew');
    bell('tendril',0,-8.62,.55,1.22,2.17,1.12,'marrow')
  }
  function bellPose(put,e,time,step,down){
    const {load,strike,settle}=attackMotion(e),p=time*4.8+(e.id||0)*1.3;
    const pulse=.5+.5*sin(p),open=pulse*.42+.69*load-.37*strike;
    const h=3+(1-down)*(15+1.7*cos(p)+3*load-2*strike+1.6*settle);
    put('body',0,h,0);
    for(const s of [-1,1]){
      const swell=(throb(p*1.35+s*.85)+load*.37)*(1-down);
      put(s+'Lobe',s*.62*swell,h+3.5+swell,0,-s*.18*swell,-.16*swell)
    }
    put('heart',0,h-(1-down)*(6+pulse+1.5*load),(1-down)*(1+4*strike));
    for(let i=0;i<8;i++){
      const a=i*PI/4,u=sin(a),v=cos(a);
      put('skirt',u*7,h+1,v*7,0,(.08+open)*(1-down)+.55*down,a);
      if(i===0||i===4)continue;
      // Each tip starts at the end of the preceding segment and trails it.
      const phase=p+i*1.31,front=v*(strike*1.05-load*.54);
      const bend=(.23+.2*sin(phase)+.5*open+front)*(1-down)+1.28*down;
      const curl=(.38*sin(phase-.82)+.25*open+.7*front)*(1-down)+1.48*down;
      const r=5+5.7*sin(bend);
      put('strand',u*5,h,v*5,0,bend,a);
      put('tendril',u*r,h-5.7*cos(bend),v*r,0,curl,a)
    }
  }
  {
    // The split carapace feeds a second column of teeth up its back.
    const maw=tideRig('tideMaw',1.03,mawPose);
    maw('body',0,-1,0,15,5,12,'ink');
    maw('body',0,2,0,9,5,11,'wine');
    maw('body',0,2,0,6,5.1,13,'pit');
    tideEye(maw,'body',0,5.5,5.51,2.42);
    maw('polyp',0,-1,0,5.43,6.1,7.66,'clot');
    maw('polyp',0,2.71,0,4.21,4.81,6.41,'raw');
    maw('polyp',-.97,3.79,-.83,1.61,4.2,4.83,'vein');
    tideEye(maw,'polyp',1.41,6.62,.42,1.77);
    tideEye(maw,'polyp',-1.67,4.29,2.12,1.14);
    for(const s of [-1,1]){
      const shell=s+'Shell';
      maw(shell,s*3,0,-1,5.8,6,13,'coral');
      maw(shell,s*3,5,-1,4.8,3,9,'sinew');
      maw(shell,s*4,7,-2,2.4,4,3,'raw');
      maw(shell,s*4.5,10,-2,1.6,2.4,2,'pearl');
      for(const z of [-5,-2,1,4]){
        maw(shell,s*1.22,4.4,z,2.91,4.29,2.26,'clot');
        maw(shell,s*.3,8.47,z,1.46,2.38,1.41,'marrow');
        maw(shell,s*4.55,6.96,z,1.32,1.36,1.44,'flesh')
      }
    }
    maw('leg',0,-.8,2.4,2.3,2,6,'wine');
    maw('leg',0,-4.7,5,2,5.7,2,'coral');
    maw('leg',0,-5.5,5.5,1.4,2,1.8,'peach');
    maw('claw',0,-2,3,6,5,8,'wine');
    maw('claw',0,.8,4.5,6.3,4,8,'sinew');
    maw('claw',0,3.94,4,5.17,1.96,5.25,'raw');
    tideEye(maw,'claw',0,5.74,4.61,1.65);
    maw('claw',0,2.6,8.4,4.4,2.8,5,'peach');
    maw('claw',0,1.2,10.8,2.3,3,2.6,'pearl');
    maw('jaw',0,-1.6,3.2,4.5,2.4,7,'coral');
    for(const z of [1,3.31,5.72])maw('jaw',0,.5,z,2.2,2.22,1.5,'pearl')
  }
  function mawPose(put,e,time,step,down){
    const {load,strike,settle}=attackMotion(e),alive=1-down;
    const open=alive*(.24+.08*sin(time*4+(e.id||0))+.62*load-.21*strike);
    const h=1+alive*(4.5+.56*abs(step)-1.1*load-1.2*strike);
    const z=alive*(3*strike-1.5*load+.8*settle);
    put('body',0,h,z);
    const pulse=throb(time*5.6+(e.id||0)*.76)*alive;
    put('polyp',.7,h+2+3*open+1.4*pulse,z-2.16,.86*down+.31*pulse-.3*open,.14*load*alive-.18*pulse);
    for(const s of [-1,1]){
      put(s+'Shell',s*(.9+open),h+1,z,-s*open*.39);
      for(let i=-1;i<=1;i++){
        const gait=s*step*(i===0?-1:1)*alive;
        put('leg',s*6,5.5+1.6*max(0,gait)-3*down,z+3.5*i+gait,0,.25*gait+.5*down,s*(PI/2-.57*i))
      }
      const x=s*(7+(1.3*load-strike)*alive),y=h+1+3*load*alive+down,v=z+4;
      const turn=s*(.18+(.53*load-.57*strike-.13*settle)*alive+.38*down);
      const pitch=(.29*load-.12*strike+.14*settle)*alive,r=4.4*cos(pitch);
      put('claw',x,y,v,0,pitch,turn);
      put('jaw',x+r*sin(turn),y+4.4*sin(pitch)-.7,v+r*cos(turn),0,pitch-.92*open,turn)
    }
  }
  {
    // A pair of exposed spinal columns cross the hound's hunched trunk.
    // The leading shoulder has grown a smaller head into the same neck.
    const h=tideRig('tideHound',.99,houndPose);
    h('body',0,-3,0,9,7.4,18,'pit');
    h('body',0,-2,4,11,8.5,11,'clot');
    h('body',0,-1,-6.5,8.5,6.2,8,'wine');
    h('body',0,3.2,2.2,5.4,4.65,14.36,'sinew');
    for(let i=0;i<6;i++){
      const z=7.3-3.07*i,y=7.5-max(0,i-2)*.89;
      h('body',0,y-.92,z,2.31,2.36,2.45,'marrow');
      h('body',-1.57,y-2,z,1.42,3.98-i*.36,1.54,'flesh');
      h('body',3.12,y-4.04,z,1.67,3.91,1.42,'raw')
    }
    h('head',0,-1.5,3.73,9.16,6.9,7.89,'sinew');
    h('head',0,1.82,4.9,7.13,4.48,6.56,'marrow');
    h('head',0,-1.5,8.6,5.55,3.9,6.68,'flesh');
    h('head',0,-.49,11.39,4.9,2.45,2.51,'pit');
    h('head',0,-2.17,8,5.56,1.43,6.23,'clot');
    h('head',1.77,4.2,1.72,3.1,5,3.22,'ink');
    h('head',2.23,8.51,1.12,1.77,2.36,2.32,'raw');
    h('head',-2.95,3.83,1.15,2.56,3.97,3.8,'ink');
    h('jaw',0,-1.8,3.65,5.64,2.35,8.43,'clot');
    h('jaw',0,.29,4.68,4.42,.97,6.99,'raw');
    for(const s of [-1,1]){
      tideEye(h,'head',s*3.16,2.61,7.25,1.52);
      for(const z of [7,9.52]){
        h('head',s*2.13,-4.87,z,1.31,3.62,1.41,'pearl');
        h('jaw',s*2.31,.27,z-3.91,1.29,2.17,1.4,'marrow')
      }
    }
    h('twin',0,-2,0,6.54,7.64,7.83,'sinew');
    h('twin',-1,1.59,-.41,5.6,4.48,5.7,'raw');
    h('twin',-2.3,1,-.82,1.61,5.44,1.6,'vein');
    tideEye(h,'twin',0,3.86,2.16,2.28);
    tideEye(h,'twin',-2.6,1.86,1.26,1.25);
    h('haunch',0,-8,0,4.65,9,5.7,'sinew');
    h('haunch',0,-7,1,3.27,6.64,4.67,'raw');
    h('shin',0,-5,0,2.77,6.25,3.28,'clot');
    h('shin',0,-5,.91,1.44,5.25,2.38,'marrow');
    h('paw',0,-1.91,1.67,4.12,3.29,5.25,'pit');
    h('arm',0,-6.36,0,4.68,7.87,5.6,'clot');
    h('arm',0,-5,.68,3.7,6.66,5.38,'raw');
    h('elbow',0,-5.36,0,3.64,7.83,4.8,'wine');
    h('elbow',0,-4,1,2.38,5.89,4.67,'marrow');
    h('wrist',0,-4.83,0,3.04,5.92,3.21,'sinew');
    h('talon',0,-1.52,1.3,5.63,3.92,5.87,'clot');
    for(const x of [-1,0,1]){
      h('talon',x*2.12,-1.55,4.43,1.43,2.55,6-abs(x)*1.6,'marrow');
      h('talon',x*2.15,-2.2,7-abs(x)*.71,1.04,1.71,1.6,'pearl')
    }
    h('tail',0,-1.05,-2.42,2.47,2.43,6.65,'sinew');
    h('tail',0,.93,-.54,2.12,1.56,2,'marrow');
    h('spike',0,-.63,-2.18,1.59,1.48,6.43,'flesh')
  }
  function houndPose(put,e,time,step,down){
    const {load,strike,settle}=attackMotion(e),alive=1-down;
    const p=time*6.6+(e.id||0)*.93,beat=throb(p)*alive,walk=step*(1-load-strike)*alive;
    const bound=e.rush?.total?sin(PI*clamp(1-e.rush.left/e.rush.total))*alive:0;
    const h=3.1+(7.25-2.87*load+1.41*strike+1.77*bound-1.56*settle)*alive+.8*abs(walk)+.42*beat;
    const z=(3.86*strike-2.91*load+1.33*settle)*alive,tilt=(.11-.23*load-.19*strike)*alive;
    put('body',0,h,z,0,tilt);
    const neck=h+.76+7*sin(tilt),snout=z+7.16;
    put('head',0,neck,snout,.15*beat,.28*load*alive-.09*beat+.42*down);
    put('jaw',0,neck-1.4,snout+4.2,0,-(.19+.55*load+.14*beat)*alive+.4*down);
    put('twin',-4.7,h+2.51+beat*1.33,z+4.57,.19+.16*beat,-.13*beat,-.29-.17*beat);
    for(const s of [-1,1]){
      const gait=s*walk;
      const hip=.65-.38*gait+(.12*load-1.68*strike)*alive+.82*down;
      const knee=-.68-.49*gait-(.46*load+.52*strike)*alive-.88*down;
      const rear=z-7.16,ry=h-.77;
      put('haunch',s*3.92,ry,rear,0,hip);
      put('shin',s*3.92,ry-6.9*cos(hip),rear+6.9*sin(hip),0,knee);
      put('paw',s*3.92,1.94+1.12*max(0,-gait)+strike*alive*4.13,
        rear+6.9*sin(hip)+4.88*sin(knee),0,-.64*strike*alive);
      // One joint bends backwards. The next reverses it, throwing the
      // hand forward in a single line as the crouch releases.
      const shoulder=-.8+.38*gait+(-.21*load+1.93*strike-.13*settle)*alive-.32*down;
      const fore=1.04+.41*gait+(.21*load+.65*strike)*alive+.27*down;
      const wrist=(.16+.51*gait+.52*load+1.15*strike-.29*settle)*alive+1.08*down;
      let y=h+2.52+sin(tilt)*5,v=z+5.41;
      put('arm',s*5.26,y,v,0,shoulder);
      y-=5.61*cos(shoulder);v+=5.61*sin(shoulder);
      put('elbow',s*5.26,y,v,0,fore);
      y-=4.84*cos(fore);v+=4.84*sin(fore);
      put('wrist',s*5.26,y,v,0,wrist);
      put('talon',s*5.26,max(2.23,y-4.42*cos(wrist)),v+4.42*sin(wrist),0,-.26*strike*alive,s*.21)
    }
    let x=0,y=h+2,v=z-9.13;
    for(let i=0;i<3;i++){
      const pitch=(-.62+.21*i+.27*sin(p-.83*i))*(1-.7*strike)*alive;
      const turn=.43*sin(p-.77*i)*alive+.34*down;
      put(i===2?'spike':'tail',x,y,v,0,pitch,turn);
      x-=5.21*sin(turn)*cos(pitch);v-=5.21*cos(turn)*cos(pitch);y-=5.21*sin(pitch)
    }
  }
  {
    // Anemone with a forward-facing throat. Seven fleshy lobes wrap the
    // mouth, exposing an inner row of hooked teeth only when it unfurls.
    const b=tideRig('tideBloom',1.03,bloomPose);
    b('bulb',0,-2,0,12,6,10,'ink');
    b('bulb',0,1,0,9,5.4,8,'clot');
    b('bulb',0,4,0,8.46,3.73,6.6,'sinew');
    b('root',0,-1.44,3,4.85,3.73,8.33,'wine');
    b('root',0,-1.68,8,3,2.65,5.32,'sinew');
    b('root',0,-1.72,11.13,1.94,1.64,3.25,'flesh');
    b('neck',0,0,0,6.51,11.41,6.5,'vein');
    b('neck',.64,.32,.64,4.69,10.61,5.89,'raw');
    for(const y of [1,4.6,8.2])b('neck',0,y,0,7.36,1.71,7.36,'clot');
    b('throat',0,-4.86,0,9.72,9.72,5.63,'clot');
    b('throat',0,-3.76,2.31,7.52,7.52,5.94,'pit');
    b('throat',0,-2.73,4.8,5.46,5.46,2.62,'raw');
    b('throat',0,-1.61,6.2,3.22,3.22,1.47,'gold');
    b('throat',0,-.74,6.91,1.48,1.48,1.31,'pit');
    for(const k of ['petal','bud']){
      b(k,0,-1.94,3,6.7,4.89,7.69,'clot');
      b(k,0,-1.89,8,8.17,3.55,6.64,'sinew');
      b(k,0,-2.61,7.1,5.9,1.26,8.92,'raw');
      b(k,0,-3.15,5.8,1.53,1.08,8.4,'vein');
      b(k,0,-1.34,11.9,5.62,2.63,3.24,'flesh');
      b(k,0,-.92,13.92,3.08,2.14,2.54,'marrow');
      b(k,0,1.49,7.12,1.58,.95,6.96,'raw');
      if(k==='bud'){
        tideEye(b,k,0,1.19,9.82,1.86);
        b(k,-1.23,-3.42,8.84,3.92,2.47,5.23,'clot');
        b(k,-1.23,-4.9,9.51,2.69,2.92,3.66,'gold');
        b(k,-1.23,-5.23,9.51,1.17,1.11,3.43,'pit')
      }
    }
    b('fang',0,-.88,1,1.54,1.72,3.85,'marrow');
    b('fang',0,-1.24,3.2,1.15,1.16,1.71,'pearl')
  }
  // Frame a ring in the tilted plane of the mouth. The petal's local +Z
  // swings away from the normal, while local X remains tangent to the ring.
  function bloomRay(put,part,phase,tilt,open,h,z,r){
    const s=sin(phase),c=cos(phase),u=cos(tilt),v=sin(tilt);
    const a=sin(open),b=cos(open);
    const dx=s*a,dy=c*u*a+v*b,dz=-c*v*a+u*b;
    const roll=atan2(-s*u,c*dz-s*v*dx);
    put(part,r*s,h+r*c*u,z-r*c*v,roll,atan2(dy,Math.hypot(dx,dz)),atan2(dx,dz))
  }
  function bloomPose(put,e,time,step,down){
    const {load,strike,settle}=attackMotion(e),alive=1-down;
    const p=time*4.86+(e.id||0)*.62,beat=throb(p);
    const y=2.09+alive*(.69+.51*abs(step)+.46*beat);
    put('bulb',0,y,0);
    for(let i=0;i<6;i++){
      const t=p+i*1.34,kick=step*(i%2?1:-1);
      put('root',0,1.94+max(0,kick)*1.64*alive,0,0,alive*(.058*sin(t)-.06+.31*load-.08*strike),
        i*PI/3+.09*down+alive*(.16*sin(t-.5)+.22*kick))
    }
    const neckTilt=alive*(.1+.16*sin(p*.64)+.42*load-.53*strike-.28*settle)+1.47*down;
    const tilt=alive*(.67+.16*sin(p-.52)+.47*load-.35*strike+.23*settle)+1.48*down;
    const h=y+3.7+10.66*cos(neckTilt),z=-10.66*sin(neckTilt);
    put('neck',0,y+3.7,0,0,neckTilt);
    const reach=alive*(3*strike-1.32*load+.89*beat+1.1*settle);
    put('throat',0,h+reach*sin(tilt),z+reach*cos(tilt),0,tilt);
    for(let i=0;i<7;i++){
      const phase=i*2*PI/7+.12+.13*sin(p*.6)*alive;
      const open=(.6+.17*sin(p-i*1.32)-.63*load+1.01*strike+.34*settle+.13*sin(i*3.74))*alive+1.5*down;
      bloomRay(put,i===1||i===4?'bud':'petal',phase,tilt,open,h,z,4.73);
      bloomRay(put,'fang',phase,tilt,-.37+.29*strike*alive,h+4.21*sin(tilt),z+4.21*cos(tilt),3.68)
    }
  }
  {
    // The giant's split rib cage is held shut by two smaller pairs of
    // arms. The outer hands alone bear its weight and deliver the slam.
    const g=tideRig('tideGiant',1.16,giantPose);
    g('body',0,-1,-1,16,14,12,'wine');
    g('body',0,7,0,19.5,9,14,'clot');
    g('body',0,3,4,9,13.8,8.44,'pit');
    g('body',0,2.23,-6.62,7,12.7,3.81,'sinew');
    g('body',0,5,8.18,2.8,7.77,1.91,'raw');
    for(let i=0;i<5;i++)g('body',0,2+3.16*i,-8.42,4.42,1.89,2.14,'marrow');
    for(const s of [-1,1]){
      g('body',s*3.14,3.27,-7.82,1.67,11.27,1.81,'raw');
      for(const y of [6.4,10.3,14.2]){
        g('body',s*5.36,y,-7.47,4.7,1.82,2.22,'sinew');
        g('body',s*6.88,y+.65,-7.5,1.45,1.43,2.5,'flesh')
      }
    }
    g('head',0,-1,1.7,9,8.47,9.76,'sinew');
    g('head',0,4.68,2,8.46,4.16,8.24,'flesh');
    g('head',-1.25,8.12,1.12,1.56,1.21,6.15,'sinew');
    g('head',.55,8.21,.31,3.4,1.2,1.23,'raw');
    g('head',0,3.9,5.82,6.14,3.09,2.64,'clot');
    g('head',0,-.62,6.7,5.7,4.73,2.28,'pit');
    for(let i=-1;i<=1;i++)g('head',i*1.67,1.4,7.61,1.27,2.52+.43*i,1.28,'marrow');
    tideEye(g,'head',-1.21,5.39,5.97,2.08);
    tideEye(g,'head',2.21,4.71,6.41,1.19);
    g('growth',0,-3.46,0,9.81,8.96,10,'sinew');
    g('growth',-.25,3.48,0,6.73,5.13,7.45,'raw');
    g('growth',-.25,7.57,0,5,2.25,5.73,'flesh');
    g('growth',1.43,2,-3.43,1.75,6.36,4.43,'vein');
    g('growth',-.5,5.7,-3.42,3.88,1.22,2.98,'sinew');
    g('growth',-1.58,6.6,-2.9,1.36,3.54,2.79,'clot');
    tideEye(g,'growth',-2,3.84,4.36,2.79);
    tideEye(g,'growth',2.76,2.2,3.94,1.56);
    tideEye(g,'growth',-3.13,1.65,-2.97,1.97);
    g('hip',0,-7.92,0,7,9.46,8.43,'clot');
    g('hip',0,-6.72,1,6.96,7.7,7.58,'sinew');
    g('foot',0,0,1.43,7.73,3.44,9.83,'pit');
    for(const x of [-2.44,0,2.44])g('foot',x,.2,5.77,1.93,2.31,3.54,'marrow');
    for(const s of [-1,1]){
      const rib=s+'Ribs';
      g(rib,s*5,0,.57,5.31,12.84,5.87,'sinew');
      g(rib,s*3.23,0,2.76,2.13,11.14,2.4,'flesh');
      for(let i=0;i<4;i++){
        g(rib,s*5,3*i+1,2.3,5.32,1.64,2.95,'raw');
        g(rib,s*2.31,3*i+1.47,3.41,3.2,1.36,1.76,'marrow')
      }
    }
    g('clasp',0,-1.76,3,3.64,3.44,8.53,'sinew');
    g('clasp',0,-2.24,7.52,4.66,4.48,4.67,'flesh');
    for(const y of [-1.65,0,1.65])g('clasp',.55,y-.56,10.17,2.68,1.11,3.74,'marrow');
    g('arm',0,-8.91,0,8.41,11,9.74,'clot');
    g('arm',0,-6.47,.68,9.78,9.73,9.32,'sinew');
    g('arm',0,-3.68,2.02,8.66,7.53,7.86,'raw');
    g('forearm',0,-9,0,7.5,11.4,8.21,'pit');
    g('forearm',0,-8.41,.33,8.41,8.32,9.46,'clot');
    g('forearm',0,-6.78,1.12,8.66,4.53,9.56,'sinew');
    for(const s of [-1,1]){
      g('arm',s*2.54,-3.73,4.68,1.63,6.14,2.81,'flesh');
      g('arm',s*4.49,-5.15,0,1.98,7.82,6.74,'raw');
      g('arm',s*5.33,-3.81,.37,1.47,4.76,4.54,'clot');
      g('arm',s*5.91,-2.64,.53,.97,2.66,2.39,'gold');
      g('arm',s*6.41,-2.19,.53,.62,2.23,.94,'pit');
      g('arm',s*2.38,-6.12,-4.12,1.76,8.39,2.38,'sinew');
      g('arm',s*2.38,-1.62,-5.1,1.89,2.72,1.69,'flesh');
      g('forearm',s*2,-8.12,4.85,1.76,8.74,1.92,'marrow')
    }
    g('fist',0,-4,0,10.46,8.36,10.49,'clot');
    g('fist',0,-1.76,0,10.96,6.64,11.37,'raw');
    g('fist',0,3.51,-.81,8.41,2.38,8.74,'flesh');
    g('fist',-1.45,5.38,-1.2,1.52,1.22,7.47,'sinew');
    g('fist',.45,5.28,-1.95,3.84,1.31,1.49,'raw');
    for(let i=-1;i<=1;i++){
      g('fist',i*3.61,-3.75,4.73,3.24,6.57,4.97,'sinew');
      g('fist',i*3.61,.48,5.95,2.51,3.34,3.24,'marrow')
    }
  }
  function giantPose(put,e,time,step,down){
    const {load,strike,settle}=attackMotion(e),alive=1-down;
    const p=time*4.51+(e.id||0)*1.74,beat=throb(p)*alive;
    const up=load*alive,hit=strike*alive,walk=step*(1-load-strike)*alive;
    const h=7.86+2.56*up-4.09*hit+.84*abs(walk)+.63*beat*(1-hit);
    const lean=-.17*alive+.38*up-.39*hit-.11*settle*alive-1.38*down;
    const z=-2.31*up+2.35*hit-5.1*down;
    const joint=(k,x,y,v,roll=0,tilt=0,turn=0)=>
      put(k,x,h+y*cos(lean)+v*sin(lean),z+v*cos(lean)-y*sin(lean),roll,lean+tilt,turn);
    joint('body',0,0,0);
    joint('head',-1.68,14.26+beat,3.78,.17+.17*beat,-.16+.21*up+.28*hit);
    joint('growth',6.96,13.78+1.83*throb(p-1.24)*alive,-2,-.34-.21*beat,-.19*beat);
    for(const s of [-1,1]){
      const gait=s*walk;
      put('hip',s*5.5,h+1,z,0,.36*gait+.32*up-.73*hit+.58*down);
      put('foot',s*5.5,1.79*max(0,gait),3.42*gait-5.41*down,0,0,.25*s);
      joint(s+'Ribs',s*(.24+beat*.57+up),2.14,5.54,-s*(.04+.09*up));
      for(let i=0;i<2;i++){
        const loose=.08*sin(p+i+s)*alive+.72*up+.36*hit;
        joint('clasp',s*8.37,3.56+5.32*i+1.33*s,7.64,0,(i?-.24:.22)+s*.08*beat,-s*(1.16-loose))
      }
      // Keep the massive wrists on their elbow arcs rather than lerping
      // directly through the chest between the raised and grounded poses.
      const turn=-s*(.48-.3*up-.18*hit+.22*down);
      const shoulder=-.12+.21*gait+2.23*up+.46*hit+1.21*down;
      const elbow=1.18-.11*gait+1.22*up-.02*hit-.19*settle*alive+.32*down;
      let y=h+12.52*cos(lean),v=z-12.52*sin(lean),x=s*(10.55+1.52*hit+1.32*down);
      put('arm',x,y,v,0,shoulder,turn);
      x+=7.97*sin(shoulder)*sin(turn);y-=7.97*cos(shoulder);v+=7.97*sin(shoulder)*cos(turn);
      put('forearm',x,y,v,0,elbow,turn);
      x+=8.46*sin(elbow)*sin(turn);y-=8.46*cos(elbow);v+=8.46*sin(elbow)*cos(turn);
      put('fist',x,max(4.18,y),v,0,.54*up-.06*hit,turn*.61)
    }
  }
  // The court's silhouettes are built around a different moving joint on
  // each rig: the sabre, the front paws, the lance and the two casting hands.
  const enamel={...palette,ink:'#151733',twilight:'#372562',violet:'#693fb2',satin:'#9763d7',
    cobalt:'#2350a5',azure:'#3883cc',night:'#142354',bone:'#dae8f1',hair:'#879bd0',
    brass:'#a06421',gold:'#f4b731',gilt:'#ffe776',ruby:'#cf1438',garnet:'#7b1e38',silk:'#fdf0c6'};
  const tarnish={...enamel,ivory:'#98744b',white:'#ceb880',gilt:'#deb260',bone:'#9e805c',
    gold:'#a16e2f',brass:'#6c4027',ruby:'#633235',ice:'#665b63',lamp:'#ac8054',ember:'#512530',hot:'#755839'};
  // A single sheet, pinned along the shoulders. Each transverse row
  // follows the motion of the row above, with more travel at the hem.
  function royalCape(){
    const cloth=Skins.facetMesh(),{point,tri,points,faces}=cloth;
    const rows=[0,.07,.17,.29,.43,.57,.7,.81,.88,.915,.965,1];
    const cols=[-1,-.959,-.9,-.85,-.79,-.69,-.57,-.49,-.4,-.31,-.22,-.11,0,
                 .11,.22,.31,.4,.49,.57,.69,.79,.85,.9,.959,1];
    const width=cols.length;
    const fold=['twilight','velvet','violet','velvet','amethyst','velvet','violet','twilight','velvet','violet','velvet','twilight'];
    for(let j=0;j<rows.length;j++)for(let i=0;i<width;i++){
      const a=point(cols[i],-rows[j],0);
      if(!i||!j)continue;
      const edge=min(i,width-i),u=a-width-1,v=a-width;
      // Piping and embroidery share the exact edge of the fabric.
      const silk=fold[edge-1];
      const color=j===11||edge===1?'gold':j===9?'embroidery':j===1?'twilight':silk;
      tri(u,v,a,color);tri(u,a,a-1,color)
    }
    // The two strands of the collar and the clasp ride the same folds.
    const stitches=[];
    function stitch(c,row,offset=.24){
      const i=Math.floor(row)*width+(width>>1)+c,p=point(0,0,0);
      stitches.push([points[p],points[i],points[i+width],row%1,offset]);
      return p
    }
    for(const s of [-1,1]){
      let last,edge;
      for(let n=0;n<=8;n++){
        const y=3.02-1.94*(n/8)**1.5;
        const a=stitch(s*n,y),b=stitch(s*n,y+.22);
        if(n){tri(last,edge,b,'gold');tri(last,a,b,n%2?'gilt':'embroidery')}
        last=a;edge=b
      }
      const cap=stitch(0,2.17,.59),toe=stitch(0,4.57,.75),side=stitch(2*s,3.16,.62);
      const middle=stitch(0,3.17,1.15);
      tri(cap,middle,side,'gilt');tri(middle,side,toe,'gold');
      const jewel=stitch(s,3.16,1.28);
      tri(stitch(0,2.6,1.3),jewel,stitch(0,3.94,1.32),s>0?'crimson':'scarlet')
    }
    cloth.drape=(time,stride,spell,fall,clearance)=>{
      const wind=.21*abs(stride)+spell,flow=time*2.09;
      for(let j=0;j<rows.length;j++){
        const t=rows[j],loose=t*t,phase=flow-t*3.45;
        const sweep=(3.05+1.7*wind)*sin(phase)*loose*(1-fall);
        const span=12.32+12.81*t**1.12+(3.6+1.6*wind)*sin(PI*t*.93)*t+1.65*wind*t;
        for(let i=0;i<width;i++){
          const u=cols[i],edge=abs(u),p=points[j*width+i];
          const fold=cos(4.65*PI*u+.28*t*sin(phase+u*3))+.35*t*sin(8*PI*u+phase*.48);
          const billow=sin(phase+u*3.5)*t,corner=edge**3;
          p[0]=span*u+sweep+t*(.83*billow+.69*fold);
          p[1]=2.5*(1-edge)*(1-t)-min(35.54,clearance)*t
             +loose*(1.23-.24*fold+3.93*corner+1.61*billow+wind*(4+2*corner));
          p[2]=-2.1-3.6*t-3.24*loose+corner*(2.4+4*t)+fold*(.42+1.43*t)
             +billow*(1.28+1.13*t)-wind*(12.7*t+3.16*sin(PI*t))*(1-fall)
        }
      }
      for(const [p,a,b,t,d] of stitches){
        for(let i=0;i<3;i++)p[i]=a[i]+(b[i]-a[i])*t;
        p[2]-=d
      }
      for(const face of faces)cloth.normal(face)
    };
    return cloth
  }
  const royalFacets={train:royalCape()};
  const crownMounts=[];
  for(const [k,scale,span] of [['goldDigger',.97,115],['goldGuardian',1.12,115],['goldRider',1.08,151],['goldLord',1.66,176]]){
    const rig={},add=id=>(...box)=>(rig[id]??=[]).push(box);
    const B=add('body'),H=add('face'),A=add('arm'),P=add('paw'),F=add('foot'),T=add('tail'),pair=[-1,1];
    if(k==='goldGuardian'){
      // Blue body, white ruff and a stepped, gold-plated sabre-tooth muzzle.
      B(0,0,0,9,8,16,'night');B(0,3,0,10,6,14,'cobalt');B(0,6,-1,7,4,12,'azure');
      B(0,0,5,11,10,7,'brass');B(0,2,6,12,7,6,'gold');B(0,5,8,11,3,3,'gilt');
      H(0,-4,0,13,10,9,'hair');H(0,-2,.4,14,8,9,'bone');H(0,4,0,10,4,6,'bone');
      H(0,1,-3,11,5,4,'hair');H(0,3,-4,8,4,4,'bone');H(0,6,-3,3.71,3.8,7,'white');
      H(0,-3,4,9,7,6,'night');H(0,-3,6,8,3,5,'ink');H(0,0,7,5,3,4,'gold');
      H(0,.7,8.6,3,2.6,1.6,'ruby');H(0,1.3,9.5,1.5,1.3,.4,'lamp');
      H(0,-4.5,6.4,6,1.8,4,'cobalt');
      for(const s of pair){
        H(4.7*s,4,-2,2.2,5.3,5,'white');H(6.6*s,2,-4,2.6,4.6,4.8,'hair');
        H(6*s,-4,2,3,5,5,'hair');H(5*s,-5,3,2.7,7,4,'bone');
        H(7.1*s,-1,0,2.1,4.4,5.6,'white');H(8*s,1,-3,1.6,3,4.7,'bone');
        H(3*s,4,2.5,2.24,3.5,5.2,'white');H(3.2*s,3,5.3,2.7,2,2.1,'hair');
        H(4*s,2,6.2,2.35,1.18,2.8,'gold');
        H(2.7*s,-1,7,1.9,1.3,2,'ember');H(3*s,-5,7.9,1.6,5,2,'gilt');H(3*s,-7.2,8.6,1,3,1,'gold');
        B(s*5,4,-5,3,5,6,'gold');B(s*6,7,-6,1.8,4,3,'gilt')
      }
      P(0,-4,0,4.6,6,5,'cobalt');P(0,-2,0,5.2,3.2,5.6,'gold');
      F(0,-4,0,4,5,4,'bone');F(0,-3,0,4.6,2.5,4.6,'brass');F(0,-2,0,5,1.6,5,'gold');
      F(0,-5.1,1,5.2,2.4,6.1,'white');
      for(const s of [-1,0,1]){
        F(1.85*s,-5,4.9,1.37,2,s?3.6:5,'gold');
        F(1.85*s,-5.44,s?6.6:7.6,1.16,1.8,1.6,'gilt')
      }
      T(0,-1.2,-4,2,2.1,10,'cobalt');T(0,-1.7,-9,3,3.1,5,'bone');T(0,-1.4,-10,3.5,2.6,2,'gold')
    }
    if(k==='goldDigger'){
      B(0,0,0,9,11,6,'silk');B(0,0,0,10,2.5,7,'garnet');B(0,.4,3.7,3,1.7,1,'gold');
      B(0,3,-3,11,8,2,'dusk');
      H(0,0,0,8,8,7,'iron');H(0,3,3,9,3,2,'ink');
      H(0,1.2,4,5,.93,1,'black');H(0,6.3,-.4,10,3,9,'ink');
      H(0,5.7,0,9,1.4,8.5,'ruby');H(0,8,-1,7,3.2,6,'ink');
      for(const s of pair){
        B(4*s,2,.1,2.8,10,7.2,'dark');B(3*s,7,3.7,1.9,4.4,1,'bronze');
        H(2.4*s,3.6,4,1.7,1.7,.6,'ember');H(4.3*s,8.3,-2,2,2.6,3,'night')
      }
      H(-5.3,4.7,-4,3,2.2,4,'ruby');H(-5.8,3.7,-6,1.3,1.6,3,'garnet');
      H(-2.37,9.3,-2,2,3,7,'night');H(2,9,-4,2.4,2.4,4,'ink');
      P(0,-6,0,5.6,7,6,'night');P(0,-5,.2,5.8,4.2,6,'twilight');P(0,-9,.5,4,4,6,'black');
      P(0,-8.4,.6,4.4,1,6.4,'gold');
      A(0,-8,0,3.4,9,3.5,'steel');A(0,-8,0,4.5,3,4,'iron');
      // The left arm drips molten gold. The right hand carries a curved silver edge.
      const M=add('melt'),S=add('sabre');
      M(0,-9,0,4,10,4,'gold');M(0,-10,1,5.4,4.4,5,'gilt');M(0,-6,0,4.5,1,4.8,'brass');
      for(let j=-1;j<=1;j++)M(j*1.77,-14-j,1.7,.89,5+j,.98,'gold');
      S(0,-4,0,1.28,7.8,1.45,'dark');S(0,2.1,0,2.4,1.4,6,'gold');
      S(0,3.4,0,1.98,7,4.51,'edge');S(0,3.7,1.74,2,7,1.4,'white');
      S(0,10.4,-1,2.04,4.1,5.25,'bone');S(0,13,-2.21,1.71,3,3.15,'white');
      S(0,15.2,-3.93,1.05,2.05,2,'edge')
    }
    if(k==='goldRider'){
      // Dark bay horse with a bony mask, high crest, saddlecloth and brass reins.
      B(0,0,0,9.6,9,21,'dark');B(0,2,0,10,6,19,'rust');B(0,1,-1,10.8,9,11,'cobalt');
      B(0,1,-1,11.3,1.4,11.7,'gold');B(0,7,-1,10.5,3,8.7,'dark');
      B(0,1,9,10,8,3.5,'gold');B(0,1.1,11,6.2,5.2,.8,'brass');B(0,3,11.7,3,2.8,.86,'ruby');
      H(0,0,0,6.6,10,7,'bronze');H(0,5,2,7,8,7,'gold');H(0,4,5,5.4,6.4,7,'bone');
      H(0,2.3,8,4.7,5.1,5,'ivory');H(0,2,10,5.1,2,2.2,'ink');
      H(0,6,-2,5,9,5,'night');H(0,9,-4,4,3,5,'cobalt');H(0,7,5,1.4,5,3,'gold');
      for(const s of pair){
        H(s*2.6,7.2,6,1.67,1.71,2,'ember');H(s*2.35,12,3,1.61,5.1,2.22,'gilt');
        H(s*3.43,3,-2,1,1,12,'gilt');
        B(s*5.7,3,-1.5,2.8,7,5,'night');B(s*5.7,2,.51,3,3,4,'black')
      }
      P(0,-6,0,3.1,7,4.7,'dark');P(0,-5,.3,3.4,2,4.1,'gold');
      F(0,-6,0,2.4,6,3,'bone');F(0,-7,1,3.2,2.7,4.5,'ink');F(0,-5.4,.5,3,1.55,4,'gold');
      T(0,-9,-1,3,10,4,'night');T(0,-8,-3,2,7,2,'cobalt');T(0,-10,-4,2,5,3,'night');
      const R=add('rider'),L=add('lance'),C=add('cloak');
      R(0,0,0,8,9,6,'night');R(0,3,1,8.1,6,6,'steel');R(0,2,4,2,7,1,'gold');
      R(0,8,0,8,8,7,'ink');R(0,13,0,9,4,8,'steel');R(0,14,.8,12,1.44,9,'edge');
      R(0,15,-4,1.44,4,3,'azure');R(0,16,-6,2.1,2,5,'azure');R(0,9,3,5,2.2,3,'gold');
      for(const s of pair){
        R(s*5,4,0,4,4,7,'azure');R(s*5,3,0,4.5,1.1,7.4,'gold');
        R(s*2,11.5,3.5,1.8,1.3,1,'ember')
      }
      R(-4,2,4,3.2,3.4,6,'steel');
      L(0,-.8,5.1,1.3,1.45,27,'bronze');L(0,-1.1,-6,1.81,2,2.1,'gold');
      L(0,-1.8,0,3.8,3.8,3.8,'gold');L(0,-1.2,15,2.22,2.2,4,'gilt');
      L(0,-.8,18,1.7,1.6,4.4,'bone');L(0,-.48,21,1.05,.96,3.7,'white');
      C(0,-11,-1,12,11,2,'cobalt');C(0,-12,-1,12,1,2,'gold');C(-3,-10,-1.8,2,9,1,'azure')
    }
    if(k==='goldLord'){
      // Cuirass and tassets. The blue-black gaps separate the overlapping
      // plates from the ingots and gold floor behind the lord.
      B(0,-1,0,12,15,8,'ink');B(0,8,0,17,7.5,9,'antique');
      B(0,13,-.8,17,3,8.7,'gold');B(0,14.6,-1,14,2.6,7.3,'ink');
      for(let i=0;i<3;i++){
        B(0,2+i*2,1,11+i*2,1.7,7+i*.54,'brass');
        B(0,2.7+i*2,1.5,10+i*2,1,6.3+i*.56,'gold')
      }
      B(0,0,0,14,2.4,9,'gold');B(0,.52,0,14.6,1,9.4,'antique');
      B(0,.2,4.8,3.5,2.3,1.2,'gilt');B(0,.47,5.4,2.2,1.8,1,'turquoise');
      const apron=add('tabard');
      apron(0,-12,0,5.8,12,1.6,'night');apron(0,-14,0,3.1,3,1.5,'gold');
      for(let i=0;i<3;i++){
        apron(0,-3.6-i*3.7,.94,1.6,2.6,.63,'gold');
        apron(0,-2.98-i*3.7,.98,2.6,1.35,.63,i===1?'ruby':'gilt')
      }
      // A single centred garnet with the spiral raised above the dome.
      const seal=add('seal');
      seal(0,-4,0,6,8,3,'wine');seal(0,-3,0,8,6,4,'wine');
      seal(0,-2,0,10,4,3,'wine');
      seal(0,-3,1,6,7,2,'crimson');seal(0,-2,1,8,5,3,'crimson');
      seal(0,-1,1,10,3,2,'crimson');seal(0,-2,2,6,4,1.5,'wine');
      seal(0,2,2.5,6,1,1,'coral');seal(-2.5,2,3,1,1,1,'silk');
      seal(-3.5,-2,2.5,1,4,1,'scarlet');seal(-3.5,0,3,1,2,1,'coral');
      seal(-1,-3,2.5,4,1,1,'scarlet');seal(1.5,-2,3,1,3,1,'coral');
      seal(0,0,3,3,1,1,'coral');seal(-1.5,-1,3,1,2,1,'scarlet');
      seal(3.5,-1,2.5,1,3,1,'scarlet');seal(3,1.5,2.5,1,1,1,'scarlet');
      for(let i=-5;i<=5;i++){
        const a=i*.296;
        B(sin(a)*6.1,9.6-cos(a)*5.46,7.65,1.33,1.37,1.27,'gold');
        B(sin(a)*6.1,10.16-cos(a)*5.46,8.23,.82,.67,.66,'gilt');
        if(i%3===0){
          const x=sin(a)*6.21,y=8-cos(a)*5.46;
          B(x,y,7.63,1.86,2.43,1.33,'brass');
          B(x,y+.32,8.36,1.47,1.61,1.05,i<0?'jade':i>0?'coolant':'ruby')
        }
      }
      // Build the curved crown from short, angled facets in head space.
      // The same pitch is applied to their pivots and the face underneath.
      function facet(x,y,roll){
        const id='mask'+crownMounts.length;
        crownMounts.push({id,x,y,roll});
        return add(id)
      }
      H(0,.23,-.46,8.21,9.05,7.29,'antique');H(0,-.36,1.66,7.3,8,5.5,'obsidian');
      H(0,2.01,4.22,10.79,6.26,3.68,'obsidian');H(0,-1.66,4.53,7.83,4.25,2.67,'obsidian');
      H(0,7.9,0,10,2.7,8.37,'obsidian');H(0,9.7,0,8.19,2.27,6.8,'obsidian');
      H(0,11.75,0,5.26,1.12,4.5,'obsidian');H(0,12.64,0,2.6,.68,2.4,'ink');
      H(0,1.7,-4.1,2.44,8,1.18,'brass');
      // The visor uses the same stepped boxes as the gauntlets. Both
      // rows of eyes sit inside a recess behind the golden nasal ridge.
      H(0,.5,5,11,8,3,'obsidian');
      H(0,7,5.5,9,2,3,'brass');H(0,8,6,4,2,2,'gold');
      H(0,6.5,7,4,2,2,'gold');H(0,6,7.5,3,2,2,'gilt');
      H(0,3.5,8,2,3,2,'gold');H(0,2.5,8.5,1,3,2,'gilt');
      H(0,1.5,8.5,1,1,1,'brass');
      H(0,-2,5,7,3,4,'obsidian');H(0,-4,5.5,4,3,2,'obsidian');
      H(0,-3,6.5,4,2,2,'brass');H(0,-4,7,3,3,2,'gold');
      H(0,-5,7.5,2,2,2,'gold');H(-.5,-4,8.5,1,3,1,'gilt');
      for(const s of pair){
        const side=(x,y,z,w,h,d,c)=>H(s*x,y,z,w,h,d,c);
        // Sweep the brow up in three steps, leaving space below the horns.
        side(5.5,8,5,4,1.5,4,'gold');side(3.5,7,6,3,1.5,3,'gold');
        side(5,7.5,7,2,1,2,'gilt');side(2,6.25,7,1,1.25,2,'brass');
        side(3.5,9,6,2,1,3,'brass');side(4,9.75,6.5,1,1.75,2,'gilt');
        side(6,3,4,2,5,4,'brass');side(6,5,5.5,1,3,2,'gold');
        side(7,7,4.5,1,2,2,'gilt');
        side(3.5,5,6.5,2,1.5,1,'eye');side(3,1.75,6.5,2,1.5,1,'eye');
        side(3,5.5,7,.75,.75,.5,'coral');side(2.5,2.25,7,.75,.75,.5,'coral');
        side(2,3.5,7,2,1,1.5,'gold');side(4,4,7,2,1,1,'gold');
        side(5.5,4.5,6.5,2,1,2,'gilt');
        // Each cheek steps out to a spike and curls back around the jaw.
        side(5.5,1,5,2,3,3,'gold');side(5,0,6,3,2,2,'brass');
        side(3.5,.5,7,3,1,2,'gold');side(5,1,7,2,1,1,'gilt');
        side(6.5,0,6,3,1.5,2,'gold');side(8,-1,6.5,3,1,1,'gilt');
        side(4.5,-1,6,1,2,2,'brass');side(4,-2,6,1,1,2,'gold');
        side(3,-3,6,1,1,1,'brass');side(2,-.5,7.5,1,1,2,'gold');
        side(2.5,-2,7.5,1,1.5,1.5,'gilt')
      }
      const gem=facet(0,11.55,PI/4);
      gem(0,-1.7,4.52,3.4,3.4,1.18,'brass');gem(0,-1.27,5.28,2.54,2.54,1.1,'gold');
      gem(-.45,-.44,5.82,1.36,1.17,.86,'hot');
      for(const s of pair){
        function arc(x,y,x2,y2){
          return [facet(s*x,y,atan2(s*(x-x2),y2-y)),Math.hypot(x2-x,y2-y)]
        }
        // The black crescent curls up and back, with two bright borders
        // and a scroll of raised gold curling around the emerald at its tip.
        const curve=[[3,8.71,5.6],[8,8.13,5],[12.27,9.64,4.28],[14.64,13,3.48],[14,16.48,2.7]];
        for(let i=0;i<curve.length-1;i++){
          const [x,y,d]=curve[i],[x2,y2]=curve[i+1],[C,l]=arc(x,y,x2,y2);
          C(0,-.56,-.97,d,l+1.27,4.8,'gold');
          C(0,-.27,-.95,d-.97,l+.65,5.79,'obsidian');
          C(0,-.27,1.99,.63,l*.79,.7,'gold');
          C(-.44*s,l*.54,2.07,1.38,.66,.74,'gilt')
        }
        const tip=facet(s*14,15.64,s*.39);
        tip(0,-1.66,-.89,3.82,3.9,4.76,'gold');
        tip(0,-1.26,-.76,2.7,2.92,5.68,'jade');
        tip(-.41,.1,1.92,1.14,1.2,.54,'mint');
      }
      const shoulder=add('mantle');
      shoulder(0,-2,0,9,5.6,9,'antique');shoulder(0,-.55,0,10,3.7,10,'brass');
      shoulder(0,2,0,9.6,2,9.55,'gilt');shoulder(0,3,0,7.6,2.8,7.65,'gold');
      shoulder(0,4.78,0,4.8,1.7,4.9,'gilt');
      shoulder(0,.2,5,4,3.35,1.1,'brass');shoulder(0,.7,5.6,2.7,2.42,.91,'turquoise');
      // Shoulder to elbow, then the two heavy cuffs, palm and hinged fingers.
      A(0,-9,0,4.5,9,4.5,'ink');A(0,-6.84,0,5.9,6,5.7,'gold');
      A(0,-5,0,6.2,1.1,6.2,'brass');A(0,-3.8,0,6.3,.8,6.3,'gilt');
      const G=add('glove'),D=add('finger');
      const knuckleGuard=add('knuckleGuard');
      knuckleGuard(0,-2.6,0,2.1,5.3,1.6,'brass');
      knuckleGuard(0,-1.9,.6,1.94,4.74,1.41,'gold');
      knuckleGuard(0,1.47,1,1.82,1.55,1.63,'gilt');
      G(0,-2.9,2,6.1,5.8,6,'brass');G(0,-3.3,3,6.8,6.6,3.7,'gold');
      G(0,-3.9,5.3,8.1,7.8,2.3,'ink');G(0,-4.3,4.7,8.5,8.6,1.34,'gilt');
      G(0,-4.2,6.66,8.4,8.4,1.4,'gold');G(0,3.5,5.77,2.5,1.4,2.3,'ruby');
      G(0,-3.75,8.54,7.4,7.5,3.6,'periwinkle');
      G(0,-3.2,9.6,8.2,6.55,3.1,'bone');G(0,.5,10.82,7.7,2.2,2.18,'frost');
      D(0,-.96,1.53,1.7,2.18,3.93,'frost');D(0,-.95,3.08,1.88,2.23,.94,'gold');
      D(0,-1.67,4.11,1.65,2.4,1.94,'bone');D(0,-2.69,4.63,1.44,1.68,1.64,'frost');
      const orb=add('light');
      orb(0,-1.78,0,4.94,3.56,3.54,'hot');orb(0,-2.4,0,3.47,4.8,3.42,'lamp');
      orb(0,-1.66,1.74,2.44,3.49,1.64,'white');
      // The knee cup follows the thigh. Separate hinges at 8 and 16
      // units let the greave fold while the sole stays planted.
      const shin=add('greave');
      P(0,-8.5,0,5.2,8.8,5.1,'ink');P(0,-7,0,6.3,4.7,5.9,'antique');
      P(0,-5.5,.37,6.5,3.1,6.1,'brass');shin(0,-7.83,0,6,7.4,6,'brass');
      P(0,-10.74,.14,6.9,2.5,7.58,'antique');P(0,-10.1,3.57,4.76,4,3.36,'gold');
      P(0,-9.02,4.12,3,2.74,3,'gilt');shin(0,-7.74,3.15,2.2,5.6,1.35,'gilt');
      shin(0,-10.7,0,5.2,11.2,5.1,'ink');
      F(0,-3,1.5,6.9,1.37,9.45,'ink');F(0,-1.82,1.36,7,2.13,9.2,'antique');
      F(0,-1.43,4.43,6.7,2.45,5.2,'gold');F(0,.22,4.3,5.9,1,4.6,'gilt');
      for(const s of pair){
        B(5.68*s,9.56,3.9,6.5,4.3,4.4,'brass');B(6.6*s,12.7,4.1,6.25,2.2,4.6,'gilt');
        B(5*s,7.45,4.2,4.23,2.45,2.8,'gold');B(6.91*s,10.9,6.16,3.73,1.25,1,'gold');
        B(5*s,14.5,-3.56,6,4.8,4.9,'twilight');B(7*s,17.1,-3.9,3.8,4.9,4.1,'violet');
        B(7.4*s,20.5,-3.86,3.95,1.98,4.34,'gold');
        B(6.72*s,-3,.6,3.68,4.5,9.4,'brass');B(6.76*s,-1,.6,4.44,2.53,9.8,'gold');
        B(7*s,-4.23,4.7,1.7,3.3,1.68,'turquoise');B(7*s,-5.1,4.7,2,.94,1.9,'gilt');
        apron(2.67*s,-11,0,1,11,2,'gold');
        const spur=add(s+'fin');
        spur(s*3,2,-1.4,3.7,5.1,4.94,'brass');spur(s*4.22,4,-1.6,3,4.81,3.5,'gold');
        spur(s*5.65,6.3,-1.86,1.95,4.72,2.58,'gilt');
      }
    }
    const costume={...enamel,dusk:'#743129',rose:'#ff958e'};
    if(k==='goldLord')Object.assign(costume,{
      velvet:'#37176a',embroidery:'#d49849',eye:'#ff0d1d',wine:'#86102d',crimson:'#cf1535',scarlet:'#ff3741',coral:'#ff8783',
      antique:'#542940',brass:'#ad5c1a',gold:'#f1aa28',gilt:'#ffe582',turquoise:'#21cedc',
      ink:'#12132b',twilight:'#241947',violet:'#502094',amethyst:'#7f3dca',satin:'#b17ae8',
      periwinkle:'#54699a',bone:'#91bef0',frost:'#caedff',obsidian:'#0c0c13',jade:'#008b52',mint:'#5bfbb5'
    });
    field[k]={live:{parts:rig,palette:costume},dead:{parts:rig,palette:{...costume,...tarnish}},
      rage:{parts:rig,palette:{...costume,ruby:'#ff762d',gold:'#ff9b1a',twilight:'#5f113d',violet:'#ac205a'}},span};
    fieldScale[k]=scale
  }
  // Stance keys in the king's local frame. The rear leg loads first,
  // then the pelvis turns, the rib cage follows and the fists arrive last.
  // The feet stay on the locked floor even when the shoulders cross it.
  // Local joint keys for a left punch. Mirror both the shoulder and arm
  // axes for the right hand. Body: weight, hip X/Z, drop, pelvis and chest
  // yaw, lean, bank, cape. Arm: spread, reach, wrist pitch/yaw, grip, lift.
  const guard=[.28,.12,.27,-.45,.92,.3],pull=[.58,-.88,.06,.41,.95,-.3];
  const fistRest=[0,0,0,0,0,0,0,0,0,.61,.1,-.85,-.82,.37,0,.55,-.18,-1.27,.82,.43,0];
  const blendKeys=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
  function fistKey(hand,body,arm,off){
    if(hand<0)return body.concat(arm,off);
    for(const i of [1,4,5,7])body[i]*=-1;
    const mirror=a=>a.map((v,i)=>i===3?-v:v);
    return body.concat(mirror(off),mirror(arm))
  }
  function fists(key){
    const [weight,side,forward,sink,pivot,turn,lean,bank,whip]=key;
    return {weight,side,forward,sink,pivot,turn,lean,bank,whip,kick:0,knee:0,wide:0,step:0,
      l:key.slice(9,15),r:key.slice(15)}
  }
  // Lock reach at the tell. A close opponent gets the crook of a short
  // hook, a distant one the extended gauntlet. Neither follows a dodge.
  function knuckles(reach){
    const short=[.12,-.75,-.89,.59,1,0],near=[.4,-.60,-.76,.2,1,0];
    const mid=[.52,-.46,-.72,.08,1,0],far=[.59,-.31,-.64,-.16,1,0];
    if(reach<1.77)return blendKeys(short,near,clamp((reach-1.2)/.57));
    if(reach<2.03)return blendKeys(near,mid,(reach-1.77)/.26);
    if(reach<=2.35)return blendKeys(mid,far,(reach-2.03)/.32);
    return blendKeys(far,[.83,-.08,-.65,-.38,1,0],clamp((reach-2.35)/.45))
  }
  const fistHit=(hand,reach)=>fistKey(hand,[1,-1.9,3.5,4.7,.49,1.04,.34,.19,.76],knuckles(reach),pull);
  const followFist=hand=>fistKey(hand,[1,-.33,3.03,6.2,.65,1.53,.43,.17,1.16],
    [.13,.65,-.6,.56,1,-.8],pull);
  function punchPose(e,hand){
    const {index,stride,previous,reach}=e.boxing,q=e.charge;
    const t=q?-q.left:(1-e.attack)*e.returnSpan;
    const backhand=hand>0,heavy=index===3,quick=index===2;
    const contact=fistHit(hand,reach),swing=followFist(hand);
    let key;
    if(q){
      const load=fistKey(hand,[1,backhand?3.15:2.7,backhand?-3.6:-2.45,heavy?7.1:5.9,-.59,
        quick?-.96:backhand?-1.28:-1.06,backhand?-.21:-.1,-.19,.1],
        backhand?[1.31,-.84,.46,-.65,1,heavy?4.25:3.2]:[1.18,-.6,.18,-.42,.91,1.9],guard);
      const plant=fistKey(hand,[1,.65,-1,backhand?7.65:7.1,.11,backhand?-1.16:-1.02,.08,-.21,.28],
        backhand?[1.4,-.98,.32,-.65,1,3.6]:[1.32,-.74,.15,-.55,1,2.1],guard);
      const draw=backhand?.29:quick?.203:.245,fire=backhand?.158:quick?.126:.146;
      if(q.left<fire)key=blendKeys(plant,contact,(1-q.left/fire)**2);
      else if(q.left<draw)key=blendKeys(load,plant,((draw-q.left)/(draw-fire))**2);
      else{
        const k=(q.total-q.left)/(q.total-draw);
        if(!index)key=blendKeys(fistRest,load,smooth(k));
        else{
          // Carry the glove past the centre, then fold that arm in as
          // the opposite shoulder winds. No idle pose between blows.
          const coil=fistKey(hand,[1,2.85,-2.76,5.55,-.63,-1.09,-.12,-.14,.17],
            [1.09,-.79,.31,-.56,.91,2.2],guard);
          key=k<.62?blendKeys(followFist(-hand),coil,smooth(k/.62)):blendKeys(coil,load,smooth((k-.62)/.38))
        }
      }
    }else{
      const hold=backhand?.078:.049;
      if(t<hold){
        key=contact;
        const f=smooth(t/hold);key[2]+=.28*f;key[3]+=.55*f;key[8]+=.21*f
      }else if(t<.2){
        const k=(t-hold)/(.2-hold);
        contact[2]+=.28;contact[3]+=.55;contact[8]+=.21;
        key=blendKeys(contact,swing,k*(2-k))
      }else{
        const k=clamp((t-.2)/(e.returnSpan-.2));
        const low=fistKey(hand,[1,-1.25,2.33,7.4,.53,1.37,.46,.14,.77],
          [.04,.52,-.85,.39,.88,-1.2],[.68,-.64,-.4,.36,.78,-.4]);
        key=k<.29?blendKeys(swing,low,smooth(k/.29)):blendKeys(low,fistRest,smooth((k-.29)/.71))
      }
    }
    const b=fists(key);
    const plant=smooth((t+.195)/.145)*(1-smooth((t+.05)/.05));
    b.forward+=1.42*plant;b.pivot-=hand*.16*plant;
    // Feet are solved in the translating pelvis frame. Subtract the
    // distance already travelled by the body so the planted sole stays put.
    const root=q?(e.x-q.plant.x)*e.dx+(e.z-q.plant.z)*e.dz:stride;
    const last=q?q.total-q.left+.2:0;
    const close=smooth((t-.32)/.24),finish=smooth((t-.56)/.28);
    const lead=smooth((t+(backhand?.265:.32))/(backhand?.205:.225));
    const trail=smooth((t-.047)/.218),carry=index&&q?smooth((last-.047)/.218):1;
    const arc=x=>4*x*(1-x);
    const fade=!q&&!e.followUp?b.weight:1;
    b.legs=[-1,1].map(side=>{
      const first=side===hand,step=first?lead:trail;
      const open=index?1:step,settle=side===1?close:finish;
      const lag=first?previous*(1-carry):0;
      const stagger=side<0?1.57:(index>1?1.22:index===1?1.22*lead:0);
      return {x:1.8*(open-settle)*fade,z:(10.2*(stride*step-root-lag)+stagger*(open-settle))*fade,
        lift:((first?2.8:1.98)*arc(step)+(first?1.98*arc(carry):0)+1.3*arc(settle))*fade}
    });
    return b
  }
  // The silhouette coils as the echo banks in. Lead with the pelvis,
  // punch on the last stretch of the curve and fold away after contact.
  function echoPunch(e,hand){
    const high=e.echo===3,hook=e.echo===2;
    const ready=fistKey(hand,[1,1,-1,3,-.25,-.21,.28,-.21,.37],
      [.48,-.34,.31,.46,.65,0],guard);
    const load=fistKey(hand,[1,2.7,-2.9,5.4,-.63,hook?-1.35:-1.04,high?-.27:-.11,-.23,.86],
      high?[.55,2.38,.91,-.32,1,2.9]:hook?[1.47,-.69,.16,-.61,1,1]:[.78,-1.13,.17,-.27,1,.5],guard);
    const impact=fistHit(hand,2.35),k=e.progress;
    let key=blendKeys(ready,load,smooth(e.travel/.4));
    // Keep the glove behind the shoulder through the bank. Let the hips
    // start the turn, then drive the arm through in the last few frames.
    for(let i=0;i<key.length;i++){
      const turn=i<5?1-(1-k)**2:i<9?k*k:k**4;
      key[i]+=(impact[i]-key[i])*turn
    }
    if(e.echoRecoil)key=blendKeys(key,followFist(hand),smooth(e.echoRecoil));
    return fists(key)
  }
  // Lift an open palm past the crown, then turn from the hips to send
  // the guard forward. The other hand stays drawn back by the belt.
  const raiseGuard=fistKey(-1,[1,1.1,-1.8,2.4,-.24,-.46,-.16,-.11,.25],
    [.38,2.62,1.25,-.39,.08,2.4],pull);
  const directGuard=fistKey(-1,[1,-1.4,2.5,3.9,.25,.54,.21,.08,.98],
    [.73,1.47,-.18,-.94,.04,1.3],pull);
  function royalCommand(motion){
    const {load,strike}=motion;
    const key=load?blendKeys(raiseGuard,directGuard,strike):directGuard;
    return fists(blendKeys(fistRest,key,load+strike))
  }
  function royalBase(e,motion,hand,active,punch){
    const {skill,strike,settle}=motion,q=e.charge;
    const k=q?clamp(1-q.left/q.total):1;
    const cast=clamp((14*k-10)/4);
    const weight=q?active*smooth(k/.48):skill==='goldDrive'?punch:active*strike;
    const shift=smooth(cast/.82),swing=smooth((cast-.14)/.86);
    const back=weight*(1-shift),front=weight*shift;
    const wind=weight*(1-swing),hit=weight*swing;
    const base={weight,side:0,forward:0,sink:0,pivot:0,turn:0,lean:0,bank:0,
      wide:0,step:0,knee:0,kick:0};
    if(!weight)return base;
    if(skill==='goldSweep'||skill==='goldDrive'){
      const sweep=skill==='goldSweep';
      // Drive over the leading knee. The return sweep mirrors the pivot.
      base.side=hand*(-2.6*back+1.9*front);
      base.forward=-3*back+(sweep?3.5:4.7)*front;
      // The opposite shoulder has to reach across the staggered feet.
      base.sink=(hand===1?5.3:4.2)*back+(sweep?4.7:3.4)*front;
      base.pivot=hand*(.54*back-.49*front);
      base.turn=hand*((sweep?1.22:.88)*wind-(sweep?1.04+.27*settle:.76)*hit);
      base.bank=hand*(.18*wind-.19*hit);
      base.lean=-.14*wind+(sweep?.34:.42)*hit;
      base.wide=1.8*weight;
      base.step=3.1*weight
    }else if(skill==='goldRing'){
      // Draw a knee up over the supporting heel, then stamp and open.
      base.side=3.24*back;
      base.forward=-1.2*back+1.4*front;
      base.sink=1.9*back+6.6*front;
      base.pivot=-.37*back+.2*front;
      base.turn=-.64*wind+.33*hit;
      base.lean=-.24*wind+.25*hit;
      base.bank=-.14*wind;
      base.knee=8*wind;
      base.wide=3.2*front;
      base.step=3.6*front
    }else if(skill==='goldSpire'){
      // Rise out of a crouch, then drive both palms down.
      base.forward=-1.55*back+3.4*front;
      base.sink=4.3*back*(1-smooth((k-.28)/.34))+.8*back+6.3*front;
      base.lean=-.32*wind+.61*hit;
      base.wide=1.5*weight;
      base.step=1.6*weight
    }else if(skill==='goldFan'){
      const s=e.salvo;
      const pulse=s?clamp(1-s.wait/s.interval):0;
      const recoil=sin(PI*pulse)**2;
      const wheel=s?sin(2*PI*(s.wave-1+pulse)/(s.count-1)):0;
      base.kick=recoil;
      base.side=1.8*back+1.5*wheel;
      base.forward=-2.5*back+2.7*front-1.5*recoil;
      base.sink=2.9*back+4.6*front-.95*recoil;
      base.pivot=-.36*back+.19*wheel;
      base.turn=-.65*wind+.46*wheel;
      base.lean=-.34*wind+.35*hit-.17*recoil;
      base.bank=.12*wheel;
      base.wide=2.1*weight;
      base.step=2.5*weight
    }
    return base
  }
  // The renderer and the blade trails sample the same moving tine tips.
  const stagUnit=1.425*fieldScale.seven/Math.hypot(22,10);
  function goreHead({low,rear,turn,drive}){
    return [4.4*turn,19.5-7.6*low+9.4*rear,8+2.4*low-5*rear+drive-2*abs(turn),
      .19*turn,.38*rear-1.17*low,turn]
  }
  function looseRack({angle,reach,height,roll,pitch}){
    return [sin(angle)*reach/stagUnit,height,cos(angle)*reach/stagUnit,roll,pitch,angle]
  }
  function anchor([x,y,z,roll,pitch,turn],side,h,forward=0){
    const u=side*cos(roll)-h*sin(roll),v=side*sin(roll)+h*cos(roll);
    const w=forward*cos(pitch)-v*sin(pitch);
    return [x+u*cos(turn)+w*sin(turn),y+v*cos(pitch)+forward*sin(pitch),z+w*cos(turn)-u*sin(turn)]
  }
  function tineTip(q,t,side){
    const motion=Seven.antlers(q,t),rack=q.skill==='gore'?goreHead(motion):looseRack(motion);
    const [x,h,z]=anchor(rack,side*27.3,28.4,-2);
    return {...Seven.at(q.a,q.d,z*stagUnit,x*stagUnit),y:h*stagUnit}
  }
  function fieldRig(ctx,e,x,y,time,occlude,reduce,fall,progress=0,still=false){
    const k=e.kind,model=field[k],scale=fieldScale[k]||.86;
    const yaw=atan2(...Iso.heading(e.dx,e.dz)),step=e.moving?sin(e.stride):0;
    const beat=sin(time*4+(e.id||0)),down=fall?min(1,fall.age/fall.contact):0;
    const opt={time,occlude,scale,measure:!fall,flash:(reduce?.15:1)*(e.hurt||0)};
    if(e.hitReact&&!fall){react(e,opt);if(reduce)opt.flash*=.14}
    if(k==='goldLord')opt.facets=royalFacets;
    const royalFall=fall&&k==='goldLord';
    if(royalFall){
      // Let the cape catch the body. Rotate the entire skeleton about its
      // transverse axis, including the hands, instead of burying one arm.
      const angle=PI*.5*smooth((down-.37)/.63),co=cos(angle),si=sin(angle),dx=sin(yaw),dz=cos(yaw);
      opt.reaction=(part,x,h,z,point)=>{
        const forward=x*dx+z*dz;
        const move=(co-1)*forward+si*((point?24:0)-h);
        return [x+move*dx,h*co+si*(forward+(point?9:0)),z+move*dz]
      }
    }
    let subject=down>=.92?model.dead:k==='goldLord'&&e.enraged?model.rage:model.live;
    if(e.echo)subject=model.echo??={parts:model.live.parts,palette:{...model.live.palette,
      twilight:'#9c4024',violet:'#ef8730',gold:'#fff595',ruby:'#ffdc56',black:'#93311f'}};
    const wide=k==='seven'&&e.seven?.skill==='lash';
    return Skins.drawRig(ctx,subject,x,y,opt,yaw,wide?336:model.span||114,wide?.55:.65,joint=>linkedPose(e,pose,joint));
    function pose(joint,e){
      const wind=e.charge?1-e.charge.left/e.charge.total:0;
      if(model.pose){
        // Fold instead of tipping wide or dangling limbs through the floor.
        return model.pose((part,u,h,v,roll=0,pitch=0,turn=0)=>
          joint(part,u,h,v,yaw+turn,pitch,roll,1-progress),e,time,step,smooth(down))
      }
      const topple=k==='warden'?smooth((down-.4)/.6):down;
      const a=topple*1.53,c=cos(a),s=sin(a),sink=topple*(k==='bear'?8:fauna.includes(k)?5:7);
      let n=0;
      function put(part,u,h,v,roll=0,pitch=0,turn=0){
        const drift=progress*(++n%2?1:-1)*9;
        if(royalFall)return joint(part,u+drift,h,v,yaw+turn,pitch,roll,1-progress);
        joint(part,u*c+h*s-6*topple+drift,h*c-u*s+sink+sin(PI*topple)*3,v,yaw+turn,pitch,roll-a,1-progress)
      }
      if(k==='goldGuardian'||k==='goldRider'){
        const {load,strike,settle,rush,skill}=attackMotion(e);
        const rider=k==='goldRider',rake=skill==='rake',reach=max(strike,rush);
        const travel=e.rush?.total?e.rush.total-e.rush.left:0;
        const bound=e.rush?.total?sin(PI*clamp(travel/e.rush.total)):0;
        const gallop=bound*sin(travel*2.1),walk=step*(1-reach);
        // The forepaws split for a one-sided rake. The horse gathers both
        // front knees, then the rider couches the lance against his shoulder.
        const lift=rake?load:0,swipe=rake?strike:0;
        const h=(rider?13:9)+.83*abs(walk)+beat*.18-.8*load
          +(rider?1.42*abs(gallop):2.4*bound)-.91*settle;
        const forward=1.5*reach-1.17*load;
        put('body',0,h,forward,.13*(lift-swipe),.35*lift-.11*load-.14*reach,.22*(lift-swipe));
        put('tail',0,h+(rider?7:4),forward-(rider?10:7),.07*walk,
          rider?-.46-.39*abs(walk)-.7*reach:-.34-.18*beat-.5*reach,.27*beat+.67*(swipe-lift));
        for(const side of [-1,1])for(const d of [-1,1]){
          const swing=walk*side*d+gallop*d,claw=d>0&&side>0;
          const raise=claw?lift:0,cut=claw?swipe:0;
          const y=h+8*raise+3.6*cut+max(0,swing)+(rider&&d>0?1.64*load:0);
          const z=d*(rider?7.86:5.82)+.54*forward+3.4*cut;
          const a=swing*.61+d*((rider?.22:.49)*reach-.38*load)+1.55*raise+.55*cut;
          const anchor=rider?6:4;
          const x=side*(rider?3.18:d>0?5.42:3.44)+1.6*raise,roll=.93*raise-.45*cut;
          put('paw',x,y,z,roll,a);
          const lower=anchor*cos(roll);
          put('foot',x+anchor*sin(roll),y-lower*cos(a),z+lower*sin(a),roll,
            a*.56+.37*raise-.42*cut,.59*raise-.48*cut-.48*(claw?settle:0))
        }
        if(rider){
          const jab=skill==='lance'?strike:0;
          put('face',0,h+5.6-1.7*reach,8.7+forward,0,-.34-.31*reach+.2*load+.09*gallop);
          put('rider',0,h+8,forward-1,walk*.066,.16*load-.29*reach-.19*jab+.12*settle);
          put('cloak',0,h+15,-4+forward,.1*beat,-.56-.3*abs(walk)-.57*reach-.25*settle);
          put('lance',6.7,h+12+load-1.8*reach,2-3*load+4*reach+2.4*jab,0,
            1.02-.75*load-1.17*reach-.13*jab+.12*settle,.13-.18*reach)
        }else put('face',.88*(lift-swipe),h+6.3+4*lift-2*load-1.22*reach,
          9+forward+reach,.08*walk,.25*lift-.17*load+.07*beat-.17*reach,.21*(lift-swipe));
      }else if(k==='goldDigger'){
        const {load,strike,settle,skill}=attackMotion(e);
        const fan=skill==='goldFan',cast=fan?load:0,fire=fan?strike:0;
        // The next warning starts on the first hit. Carry the blade through
        // that arc into the backhand instead of cutting back to idle.
        const reverse=e.charge?.follow||(!e.charge&&skill==='twinCut');
        const carry=e.charge?.follow?smooth(1-wind*2.75):0;
        const cut=fan?0:strike+carry,windup=fan?0:load*(1-carry);
        const sweep=reverse?-windup-carry+strike:windup-cut;
        const turn=.6*sweep-.29*cast+.36*fire;
        const h=9+.78*abs(step)+.24*beat-.83*load-1.32*cut-.5*settle;
        const lean=1.4*cut+.97*fire-.88*load;
        put('body',0,h,lean,-sweep*.14,-.12*cut,turn);
        put('face',1.3*sweep,h+10.52,lean+cut,-.12*sweep,-.11*cut,turn*.18);
        for(const side of [-1,1])put('paw',side*2.92,h,0,side*(.08*load+.17*cut),side*(.54*step+.35*cut-.16*load));
        put('melt',-6*cos(turn),h+9,1+lean+6*sin(turn),-.22-.51*cast,.16+.76*cast+1.54*fire+.28*settle,turn-.32*fire);
        const lift=.43+.44*windup+1.03*cut+.31*settle,roll=.22+.39*sweep;
        const armX=6*cos(turn),armZ=lean-6*sin(turn);
        put('arm',armX,h+8,armZ,roll,lift,turn);
        const u=7*sin(roll),v=7*cos(roll)*sin(lift);
        put('sabre',armX+u*cos(turn)+v*sin(turn),h+8-7*cos(lift)*cos(roll),armZ+v*cos(turn)-u*sin(turn),
          -.31-.67*sweep,.11+.71*windup-1.46*cut-.57*settle,-.35+.75*sweep)
      }else if(k==='goldLord'){
        const motion=attackMotion(e),{skill}=motion,active=1-down;
        const echo=e.echo;
        const reverse=skill==='goldSweep'&&(e.charge?e.charge.reverse:e.lastReverse);
        const hand=reverse||echo===2?1:-1;
        const box=echo&&e.travel!=null?echoPunch(e,hand):
          !fall&&skill==='reinforce'&&(e.charge||e.attack)?royalCommand(motion):
          !fall&&skill==='goldSweep'&&e.boxing&&(e.charge?.plant||e.attack)?punchPose(e,hand):null;
        const settle=box?0:motion.settle;
        const jump=e.rush?.distance&&!echo?Combat.royalJump(e.rush):null;
        const flight=jump?.t||0,dip=(jump?.crouch||0)*active;
        // Draw the fists up past the temples and lead the descent with
        // the knuckles. The shoulders and cloak catch up on impact.
        const hammer=smooth(((jump?.fall||0)-.08)/.86);
        const raised=smooth(flight/.47)*(1-hammer)*active,overhead=(jump?.overhead||0)*active;
        const tuck=echo&&box?(.78-.53*e.progress):
          smooth((flight-.13)/.32)*(1-smooth((flight-.71)/.29))*active;
        const slam=skill==='goldDrive'&&!echo&&!e.charge?(jump?hammer:motion.strike)*active:0;
        const ready=(echo?1-e.progress:motion.load)*active,contact=(echo?e.progress:motion.strike)*active;
        const brace=skill==='goldDrive'?ready:0;
        const punch=skill==='goldDrive'&&!flight?max(0,contact-slam-dip):0;
        const base=box||royalBase(e,motion,hand,active,punch);
        const hook=echo===2?punch:0,uppercut=echo===3?punch:0;
        const coil=skill==='goldSweep'?ready:0,cross=skill==='goldSweep'?contact:0;
        const drive=brace+punch,sweep=coil+cross,melee=box?box.weight:drive+sweep;
        const follow=settle;
        const load=skill==='goldDrive'||skill==='goldSweep'?0:ready;
        const ring=skill==='goldRing'?load:0,crown=skill==='coronation'?load+.72*contact:0;
        const fan=skill==='goldFan'?load:0;
        const release=skill==='goldFan'?contact:0,stomp=skill==='goldRing'?contact:0;
        const lunge=e.rush?.total?clamp(e.rush.left/e.rush.total):0;
        const wake=punch*(1+.12*sin(PI*lunge));
        const moving=active*(1-melee);
        const strafe=(e.strafe||0)*moving,retreat=e.retreat?moving:0;
        const stride=step*moving,slide=strafe*stride;
        // Rise first, then press both palms down. Keep the height and the
        // trailing folds continuous through impact and the landing.
        const landing=skill==='goldSpire'?contact:0;
        const spire=skill==='goldSpire'?load+.28*landing:0;
        const press=landing;
        // Square the shoulders, chin up, gauntlets hanging clear of the
        // breastplate. Give the whole stance over to each attack as it loads.
        const stance=box?1-box.weight:active*(1-min(1,ready+contact));
        const breath=sin(time*1.84+(e.id||0));
        const pulse=beat*(active-stance)+breath*.57*stance;
        const strike=melee||skill==='coronation'||skill==='goldDrive'?0:contact*(1+.15*settle);
        const turnBody=base.turn+(box?0:hand*(.88*(echo?brace:0)-.48*hook+.36*uppercut))+.13*slide+.04*retreat;
        const twist=turnBody+.06*stance;
        const tx=cos(twist),tz=sin(twist);
        const rite=skill==='coronation'&&e.charge?wind:0;
        const kneel=fall?smooth(down/.34)*(1-smooth((down-.44)/.56)):
          smooth(rite/.26)*(1-smooth((rite-.36)/.38));
        const flex=.79*dip+.91*slam+1.09*kneel;
        const lift=crown*4.3-base.sink-16*(1-cos(flex));
        const hip=19+abs(stride)*.8+lift;
        const h=hip+.36*pulse+.85*spire-.68*retreat-1.3*settle;
        const lean=.34*dip-.16*raised-.16*overhead+.68*slam+base.lean+.42*kneel;
        const shoulder=h+13.7*cos(lean),forward=base.forward-1.4*retreat+.75*settle;
        const lateral=base.side+.94*slide,bank=base.bank;
        const sx=cos(bank),sy=sin(bank);
        const shoulderZ=13.7*sin(lean);
        // Turn all the upper-body joints around the waist, not just the
        // armour. The neck counter-turns so the gaze stays on the target.
        function upper(part,x,y,z,roll=0,pitch=0,turn=0){
          const u=sx*x-sy*(y-h);
          put(part,tx*u+tz*z+lateral,h+sx*(y-h)+sy*x,tx*z-tz*u+forward,roll+bank,pitch,turn+twist)
        }
        upper('body',0,h,0,0,-lean);
        const nod=.28+.28*crown-.19*strike+.035*pulse-.44*down-.55*kneel-.125*press-.13*brace-.09*punch+.04*stance
          -.29*dip-.35*raised-.51*slam-.6*base.lean;
        const neck=18*cos(lean),look=turnBody*.24;
        const headX=lateral-tx*sy*neck+tz*18*sin(lean),headZ=forward+tz*sy*neck+tx*18*sin(lean);
        function head(part,x,y,z,roll=0){
          put(part,x*cos(look)+z*sin(look)+headX,y,z*cos(look)-x*sin(look)+headZ,roll,nod,look)
        }
        head('face',0,h+sx*neck,.88);
        for(const {id,x,y,roll} of crownMounts){
          head(id,x,h+sx*neck+y*cos(nod),.88-y*sin(nod),roll)
        }
        upper('seal',0,h+9.4*cos(lean)-7.21*sin(lean),7.21*cos(lean)+9.4*sin(lean),0,.31-lean);
        put('tabard',lateral+sin(base.pivot)*5.68,h,forward+cos(base.pivot)*5.68,.08*stride,
          .11+.06*pulse+.28*abs(stride)+.3*crown+.36*wake+.27*base.weight,base.pivot);
        const mantleY=h+16*cos(lean)+4.62*sin(lean);
        // Inertia keeps the hem high after the fists have stopped.
        const gust=jump?jump.fall**2:slam*(1-smooth((1-(e.attack||0))/.52));
        const billow=.65*tuck+.77*gust+.76*slam+.39*settle*slam
          +(box?box.whip:.35*cross)+.54*landing+.32*strike+.44*settle*base.weight+.28*base.kick;
        royalFacets.train.drape(time,stride,.22*(load+landing)+.21*crown+.69*spire+.78*wake+.25*melee+billow,down,mantleY);
        upper('train',0,mantleY,16*sin(lean)-4.62*cos(lean),0,0,-.28*twist);
        for(const side of [-1,1]){
          const gait=side*stride,lead=side===hand;
          let stepOut=side*.17+.26*slide*side;
          const advance=gait*(1-abs(strafe)-2*retreat);
          const yaw=side*.14;
          let leg=.34*advance+.16*crown;
          let legX=side*4.67,legY=hip+max(0,gait),legZ=-side*2.94;
          let bend=flex,boot=leg-.59*tuck;
          if(base.weight&&skill!=='coronation'&&!echo){
            // Two 8-unit links. Transform the planted ankle into the hip's
            // local plane, solve the knee, then keep the boot level.
            const bootStep=box?.legs?.[side<0?0:1];
            const toeX=legX+16*sin(stepOut)*cos(yaw)+side*(bootStep?bootStep.x:base.wide);
            const toeZ=legZ-16*sin(stepOut)*sin(yaw)+(bootStep?bootStep.z:(lead?1:-.32)*base.step);
            const knee=bootStep?bootStep.lift:lead?base.knee:0;
            legX=base.side+side*(4.67*cos(base.pivot)-2.94*sin(base.pivot));
            legZ=base.forward-side*(2.94*cos(base.pivot)+4.67*sin(base.pivot));
            const dx=toeX-legX,dz=toeZ+knee*.39-legZ;
            const z=dx*sin(yaw)+dz*cos(yaw),drop=16*cos(.17)+lift-knee;
            stepOut=Math.asin(max(-1,min(1,(dx*cos(yaw)-dz*sin(yaw))/16)));
            leg=atan2(z,drop);
            bend=Math.acos(clamp(Math.hypot(z,drop)/(16*cos(stepOut))));
            boot=-.056*knee
          }
          function segment(part,pitch){
            put(part,legX,legY,legZ,stepOut,pitch,yaw);
            const x=8*sin(stepOut),z=8*cos(stepOut)*sin(pitch);
            legX+=x*cos(yaw)+z*sin(yaw);
            legY-=8*cos(stepOut)*cos(pitch);
            legZ+=z*cos(yaw)-x*sin(yaw)
          }
          segment('paw',leg+bend+tuck*(lead?1.28:.49));
          segment('greave',leg-bend-tuck*(lead?.82:1.23));
          put('foot',legX,legY,legZ,side*.17,boot,yaw);
          const limb=box&&(side<0?box.l:box.r);
          const spread=limb?limb[0]:.76+.05*pulse+.44*crown+.17*ring+.46*stomp-.54*fan-.36*strike+.34*down+.41*spire-.67*press
            +(lead?.45*coil-.44*cross-.39*brace-.64*punch+.68*hook:-.52*melee)-.09*retreat-(.18+.03*side)*stance-.32*raised-.64*slam
            +.95*release-.24*base.kick;
          const reach=limb?limb[1]:.56+1.16*fan+.44*strike+.23*ring-.1*gait-.92*down+1.5*spire-.72*press
            +(lead?.38*coil+.89*cross-1.23*brace+1.02*punch:.61*(brace+coil)-1.12*(punch+cross))
            -(.6+.14*side)*stance+2.52*raised-.26*slam-1.43*dip+(lead?.49*uppercut:0)+.33*overhead;
          const anchor=side*(10.5+1.3*stance);
          const shoulderY=shoulder+1.38*overhead+(limb?limb[5]:lead?-2.7*brace+1.5*punch+(reverse?3.8:1.2)*coil:1.6*brace)+(.51-.24*side)*stance+2.6*raised;
          upper('mantle',anchor,shoulderY,shoulderZ,side*(.14+.13*load));
          upper(side+'fin',anchor,shoulderY,shoulderZ,side*(.23+.19*load));
          upper('arm',anchor,shoulderY,shoulderZ,side*spread,reach);
          // The radius pivots around the elbow. Transform the knuckles by
          // the same wrist axes so spread fingers stay attached in every cast.
          const u=anchor+side*8.6*sin(spread),v=shoulderZ+8.6*sin(reach)*cos(spread);
          const y=shoulderY-8.6*cos(reach)*cos(spread);
          const pitch=limb?limb[2]:.62+.056*pulse+.57*ring+.12*crown-.69*strike-.6*fan-1.98*down+.12*spire-1.49*press
            +(lead?-.37*brace-.71*punch-(reverse?.09:.47)*coil-(.89+.22*follow)*cross:
              -.51*(punch+cross)+.08*(brace+coil))+.09*retreat-(1.68+.21*side)*stance
            +(lead?1.17*uppercut:0)+.78*raised-1.99*slam-1.61*dip+.36*release+.29*base.kick-.49*stomp+.16*overhead;
          const turn=limb?limb[3]:side*(.34+.57*crown-.46*fan-.37*strike+.04*gait+.18*down-.12*retreat
            +(lead?-.57*brace-.19*punch+.32*coil-(.37+.4*follow)*cross:-.89*(brace+coil)))
            +side*(.48*stance-1.35*raised-.65*slam+1.21*release+.75*stomp)-(lead?side*1.06*hook:0);
          const knuckle=(part,x,a,z,bend=0,splay=0)=>{
            const f=z*cos(pitch)-a*sin(pitch);
            upper(part,u+x*cos(turn)+f*sin(turn),y+a*cos(pitch)+z*sin(pitch),
              v+f*cos(turn)-x*sin(turn),0,pitch+bend,turn+splay)
          };
          upper('glove',u,y,v,0,pitch,turn);
          const fist=limb?limb[4]:(lead?drive+.42*sweep:.48*melee)+(.4+.03*side)*stance+raised+slam+dip;
          for(const n of [-1.5,-.5,.5,1.5]){
            knuckle('finger',n*2.18,1.64,11.21-.32*abs(n),.46+.18*load-.16*abs(n)-.38*press-1.58*fist,
              n*(.17+.11*load-.15*fist));
            if(lead&&drive)knuckle('knuckleGuard',n*2.03,0,8.1+5.37*drive-.31*abs(n))
          }
          knuckle('finger',-side*3.5,-1.21,10.27,-.21,-side*(.82+.2*load-1.29*fist));
          if(skill==='reinforce'?lead&&load+contact>.57:load>.57)knuckle('light',0,-.14,15.92)
        }
      }else if(k==='bear'){
        const {load,strike,settle,rush,skill}=attackMotion(e);
        const rise=skill==='maul'?load:0,slam=skill==='maul'?strike:0;
        const lunge=max(rush,strike),bite=skill==='bite'?strike:0;
        const sway=e.rush?.total?sin((e.rush.total-e.rush.left)*2.22):
          e.moving?sin(e.stride*.62)*(1-lunge):0;
        // Brace on the back feet. The shoulders land first and the muzzle
        // follows through as the forelegs take the weight of the slam.
        const h=5.5+.25*beat+.32*abs(sway)+2.4*rise-1.22*slam-.73*settle;
        const forward=1.52*lunge-1.73*load;
        put('body',0,h,forward,sway*.052,.62*rise-.1*load-.17*lunge-.08*settle);
        put('face',sway*.47,h+2.56+4.8*rise+beat*.25-1.1*lunge-settle,
          10+forward-2.2*rise+1.9*bite+.87*lunge,0,.32*rise-.17*lunge-.19*settle);
        put('tail',0,h+5-3*rise,-10+forward);
        for(const side of [-1,1])for(const d of [-1,1]){
          const swing=side*d*sway,fore=d>0?rise:0;
          const plant=d>0?slam:0;
          put('paw',side*(5.34+1.76*fore+.74*plant),5.5+max(0,swing)*1.32+fore*9.8+plant*.62,
            d*5.8+fore*1.42+plant*5.1+.58*forward,side*(.67*fore+.2*plant),
            swing*(.26+.29*rush)+fore*1.21+.18*d*lunge-.24*plant)
        }
      }else if(k==='wolf'||k==='alpha'){
        const {load,strike,settle,rush,skill}=attackMotion(e);
        const call=skill==='howl',howl=call?.74*load+strike:0;
        const coil=call?0:load,pounce=call?0:max(rush,strike),land=call?0:settle;
        const arc=e.rush?.total?sin(PI*clamp(e.rush.left/e.rush.total)):0;
        const walk=step*(1-pounce),forward=1.38*pounce-1.51*coil;
        const h=7.25+.19*beat+abs(walk)*.64-1.61*coil+3.34*arc-1.36*land;
        put('body',0,h,forward,0,.2*howl-.14*coil-.08*pounce-.11*land);
        put('face',0,h+3.94-coil+2.7*howl-.9*pounce-land,9+forward+2.32*pounce-1.65*howl,
          0,.95*howl-.2*pounce-.18*land-.07);
        put('tail',0,h+4.55-1.3*howl,-7+forward,0,.47+beat*.12-.38*abs(walk)-.43*pounce+.23*land,beat*.18);
        for(const side of [-1,1])for(const d of [-1,1]){
          const swing=walk*side*d,angle=swing*.57+d*(.69*pounce+.44*arc-.65*coil-.35*land);
          const y=h+d*howl,z=d*5.47+forward;
          put(d>0?'paw':'hind',side*2.72,y,z,0,angle);
          put('foot',side*2.72,y-3.15*cos(angle),z+3.27*sin(angle)-(d<0?.75:0),0,
            angle*.56+d*(.18*arc+.81*coil+.61*land))
        }
      }else if(k==='seven'){
        const q=e.seven,t=q?.t||0,k=q?.skill;
        const pulse=(x,w)=>max(0,1-abs(t-x)/w);
        const motion=Seven.antlers(q);
        // Keep the original pair of racks, including their size and tine
        // positions. Both ends of each strand follow the rotated bone.
        function skull(head){
          put('face',...head);put('velvet',...head);
          const {grow=e.enraged?1:0,split=e.enraged?1:0,free=0}=motion;
          const rack=head.slice();
          if(grow>0){
            put('wound',head[0],head[1]-4*(1-grow),...head.slice(2));
            rack[1]+=split*(7.8+.62*beat);rack[2]+=split*2;
            if(free){
              const end=looseRack(motion);
              for(let i=0;i<6;i++)rack[i]+=(end[i]-rack[i])*free
            }
            if(split)for(const side of [-1,1])for(const outer of [0,1]){
              const a=anchor(head,side*(2+outer),5),b=anchor(rack,side*(3+outer),6.5);
              const n=2+Math.ceil(free*10);
              let [x,y,z]=a;
              for(let i=1;i<=n;i++){
                const s=i/n,curve=4*s*(1-s)*split;
                const u=a[0]+(b[0]-a[0])*s+curve*(side*(outer?3.1:.7)-free*4);
                const h=a[1]+(b[1]-a[1])*s-curve*(outer?1.3:0)*(1+free*1.6);
                const v=a[2]+(b[2]-a[2])*s+curve*free*(outer?3:1);
                const len=Math.hypot(u-x,h-y,v-z);
                put((outer?'fiber':'cord')+min(12,Math.ceil(len)),x,y,z,0,atan2(h-y,Math.hypot(u-x,v-z)),atan2(u-x,v-z));
                x=u;y=h;z=v
              }
            }
            if(split)put('roots',...rack)
          }
          put('old',...rack);put('bone',...rack)
        }
        if(k==='timber'&&!fall){
          const {hitch,strain,tremble,crouch,rear,sweep,coil,cast,land,turn,drive}=Seven.timberPose(q);
          const arc=clamp((e.air||0)*.5),twist=turn*.24;
          // Lower the chest, lock both hind feet, then straighten the hocks.
          // The failed pull and the throw load opposite ends of the spine.
          const load=crouch+.7*coil+.86*land+.48*sweep;
          const lift=rear+.92*cast;
          const h=10.8-2.52*load+4.16*lift+.65*hitch+.43*strain+.18*tremble;
          const tilt=-.29*crouch+.73*lift-.12*sweep+.18*coil-.35*land+.12*hitch+.02*tremble;
          const roll=.085*turn+.036*tremble;
          put('body',0,h,0,roll,tilt,-twist);
          put('tail',1.2*turn,h+4-6*tilt,-8*cos(tilt),roll,.3+.54*load-.51*lift,turn*.54);
          const pitch=-1.04*crouch+.3*hitch+.2*strain+.04*tremble+.36*rear-.48*sweep-.25*coil+.43*cast-.83*land;
          const head=[.78*turn,h+8.7+5.6*sin(tilt)-3*crouch-2.8*coil-2*land+1.3*hitch,
            8+2.33*load-4.4*lift-2.15*coil-1.13*strain,roll-.28*rear,pitch,.32*twist];
          skull(head)
          for(const s of [-1,1])for(const f of [-1,1]){
            const front=f>0,step=front?max(0,s*turn)*sweep:0;
            const y=h+1.12+f*5.3*sin(tilt)+s*roll*2.8;
            const z=f*5.65*cos(tilt)+s*1.14*turn,x=s*(2.8+.52*load);
            const fold=front?lift*(1.19+s*.11)+step*.53:0;
            const knee=f*(Math.acos(clamp(y/11.92))+.64*arc)+fold;
            const shin=-knee*.85+fold*.91+arc*f*.82;
            put('haunch',x,y,z,0,knee,-twist);
            // Keep each planted hoof at ground level even as the shoulder drops.
            const ankle=max(5.98*cos(shin),y-5.6*cos(knee));
            put('hoof',x,ankle,z+5.6*sin(knee)-drive*(front?.61:1.75),0,shin,-twist)
          }
          return
        }
        const rear=k==='plow'?sin(PI*clamp(t/.81))**.63:motion.rear||0;
        const turn=motion.turn||0,drive=motion.drive||0;
        const toss=k==='plow'?pulse(2.48,.31):0;
        const low=k==='plow'?smooth((t-.58)/.25)*(1-smooth((t-2.22)/.21)):
          k==='hunt'?.54:k==='coat'?.45+.16*beat:k==='wake'?.22*(1-smooth(t/.87)):!e.alert?.22:motion.low||0;
        const arc=min(1,(e.air||0)*.52),walk=step*(1-arc);
        // The forelegs brace before the shoulder seizes. Carry the weight
        // of the rack a few frames behind the neck, then slowly release it.
        const pain=Seven.flinch(e,time,still||!!fall);
        const {brace,spasm,twist,droop}=pain;
        const h=10.8-4*down+.26*beat+.96*abs(walk)+4.6*rear-1.9*low-.96*brace+.61*spasm;
        const tilt=.84*rear-.17*low+.16*toss-.13*brace+.17*spasm;
        put('body',.54*twist+turn,h,drive*.59,.12*twist+.13*turn,tilt,turn*.34);
        put('tail',0,h+4-5*rear,-8,.22*twist,.35-.3*arc+.48*spasm,.13*beat);
        const face=k==='gore'?goreHead(motion):[1.35*twist+4.4*turn,h+8.7-5.7*low+4.8*rear+2*toss+2.2*spasm-1.6*droop,
          8+2.4*low-5*rear-.85*spasm+drive-2*abs(turn),.36*twist+.19*turn,
          .38*rear-1.17*low+.53*toss+.04*beat+.44*spasm-.28*droop,
          k==='wake'?.45*sin(PI*t/2.2):turn-.32*twist];
        skull(face)
        for(const s of [-1,1])for(const f of [-1,1]){
          const paw=f===1&&s===1?(k==='wake'?max(pulse(.51,.21),pulse(.89,.19)):
            fall?max(0,sin(down*PI*4))*1.3:0):0;
          const knee=f*walk*s*.73+f*arc*.91+(f===1?rear*.95+paw*.6+brace*(.46+s*.15):-.16*brace);
          const y=h+f*5*sin(tilt)+1.12+2*paw,z=f*5.65*cos(tilt)+drive*.43-s*turn;
          put('haunch',s*2.8,y,z,0,knee);
          put('hoof',s*2.8,y-5.6*cos(knee),z+5.6*sin(knee),0,knee*.72-.7*rear-.67*paw-(f===1?.73*brace:0))
        }
      }else if(k==='stag'){
        const {load,strike,settle,rush,skill}=attackMotion(e);
        const jab=skill==='bite',drive=max(rush,strike);
        const lower=(jab?.21:.69)*load+drive;
        const stride=e.rush?.total?sin((e.rush.total-e.rush.left)*2.82):step*(1-drive);
        const h=8+.22*beat+.83*abs(stride)-.65*lower-.85*settle;
        const shift=1.3*drive-load;
        put('body',0,h,shift,0,-lower*.15+.1*settle);
        put('face',0,h+7.9-3.6*lower+1.74*settle,8+shift+2.64*drive,
          0,-lower*(jab?.48:.95)+.04*beat+.42*settle);
        put('tail',0,h+5,-7+shift,0,.23-.27*drive,beat*.18);
        for(const side of [-1,1])for(const d of [-1,1]){
          const stamp=d>0&&side>0?load*sin(PI*wind*2.4):0;
          put('paw',side*2.8,h+max(0,stamp)*2.2,d*5+.52*shift,0,
            stride*side*d*(.48+.23*rush)+.53*stamp+d*(.26*drive-.23*load))
        }
      }else if(fauna.includes(k)){
        const {load,strike,settle,rush,skill}=attackMotion(e);
        const rear=skill==='maul'?load:0,slam=skill==='maul'?strike:0;
        const drive=max(rush,strike),ram=k==='boar'||k==='thornboar';
        const shift=1.43*drive-1.05*load;
        const stride=e.rush?.total?sin((e.rush.total-e.rush.left)*(ram?2.4:3.06)):step*(1-drive);
        const h=6+.35*beat+abs(stride)*(ram?.87:1.2)-load+2.39*rear-1.11*settle;
        put('body',0,h,shift,0,-load*.14+rear*.55-.13*drive);
        put('face',0,h+4-load*1.68+rear*5-1.5*drive+1.44*settle,7+shift+2.34*drive,
          0,-.26*drive+.38*rear+.37*settle);
        put('tail',0,h+4,-7+shift,0,-.28-.41*drive,beat*.27);
        for(const side of [-1,1])for(const d of [-1,1]){
          const fore=d>0?rear:0;
          put('paw',side*3,h+fore*4.9,d*5+.52*shift+.95*slam,side*.26*fore,
            stride*side*d*.56+d*((ram?.24:.56)*drive-.39*load)+1.21*fore)
        }
      }else if(k==='owl'){
        const {load,strike,settle,rush}=attackMotion(e);
        const phase=time*8.1+(e.id||0)*1.31,flap=sin(phase);
        const flying=1-down,dive=flying*max(rush,strike),brake=flying*settle;
        const swoop=e.rush?.total?flying*sin(PI*clamp(e.rush.left/e.rush.total)):0;
        const lift=flying*load,stroke=flying*(1-dive-lift);
        const h=4+flying*11.7+stroke*(-.93*flap+.28*beat)+lift*3.12-dive*7.2+1.37*brake;
        put('body',0,h,0,0,.19*lift-.24*dive+.31*brake);
        put('face',0,h+2.48-dive*1.51,6.18+.82*dive,0,.37-.23*dive-.13*lift,.04*beat*stroke);
        put('fan',0,h+.2,-5.84,0,-.17+.11*flap*stroke-dive*.28+.51*brake);
        put('talons',0,h-2-dive*1.85,1.63+3.52*dive+.94*swoop,0,-.64*dive+.24*lift);
        // The wrists follow the shoulder arc. Primaries trail the stroke
        // on the way up and sweep back during the dive.
        const arm=(.18+.44*flap)*stroke+.88*lift-.16*dive+.68*brake+.32*swoop;
        const tip=(.64*sin(phase-.82)-.15)*stroke+.45*lift-.23*dive+.18*brake+.46*swoop;
        const sweep=.51*dive+1.29*down-.48*brake+.39*swoop,reach=9.1*cos(arm);
        for(const side of [-1,1]){
          put(side+'Wing',side*3.36,h+2.2,0,side*arm,0,side*sweep);
          put(side+'Tips',side*(3.36+reach*cos(sweep)),h+2.2+9.1*sin(arm),-reach*sin(sweep),
            side*tip,0,side*(sweep+.22*flying+.6*dive))
        }
      }else if(k==='tern'){
        const {load,strike,settle,rush}=attackMotion(e);
        const dive=max(rush,strike),flap=sin(time*12+(e.id||0)*2.1)*(1-load-dive);
        const swoop=e.rush?.total?sin(PI*clamp(e.rush.left/e.rush.total)):0;
        const bank=((e.id||0)%2?1:-1)*(.31*load-.57*settle-.22*swoop);
        const h=3+(1-down)*(13+load*3-flap-dive*8-swoop+1.8*settle);
        put('body',0,h,0,bank,.17*load-.25*dive+.29*settle);
        put('face',0,h+2-2*dive,5+1.5*dive,bank*.4,-.34*dive+.17*settle);
        for(const side of [-1,1]){
          const angle=(1-down)*(.54*flap+.75*load-.17*dive+.56*settle+.38*swoop);
          put(side+'Wing',side*2.3,h+2+side*2.3*sin(bank),0,side*angle+bank,0,side*(.7*dive+.44*swoop+1.1*down))
        }
      }else{
        const {load,strike,settle,rush,skill}=attackMotion(e),drive=max(strike,rush);
        // The muzzle is still on target at release. Recoil peaks about 50 ms
        // later, before the slower return of the suspension or shoulders.
        const shot=e.charge||rush?0:clamp(e.attack||0),kick=12.2*(1-shot)*shot**4;
        if(flyers.includes(k)){
          const gull=k==='gull',scan=k==='scanner',fire=gull||scan?0:kick;
          const dive=gull?drive:0,bank=(1-down)*step*.11;
          const h=3+(1-down)*(12+beat*(1.5-load)+3.4*load-8.1*dive+1.7*settle+fire);
          const z=(gull?-1.65*load+2.8*dive:1.42*strike-3.8*fire)*(1-down);
          const pitch=gull?.23*load-.32*dive:.21*fire-.12*load;
          put('body',0,h,z,bank,pitch);
          const look=scan?(1-load-strike)*.44*beat:0;
          put('face',0,h+2+5*sin(pitch),z+5+dive,bank,pitch-.12*dive-.3*load*scan,look);
          for(const side of [-1,1]){
            // Both arm meshes extend along +X. Reflect about the shoulder
            // before sweeping the wings back so the two tips rise together.
            const flap=sin(time*12+(e.id||0))*.61;
            const wing=gull?(flap*(1-load-dive)+.83*load-.25*dive)*(1-down):0;
            const fold=gull?.87*dive+.36*load+1.2*down:0;
            put('arm',side*3,h+4+side*3*sin(bank),z,wing+side*bank,0,(side<0?PI:0)+side*fold);
            if(!gull)put('blade',side*13,h+7.55+side*13*sin(bank),z,bank,0,time*18*side)
          }
        }else if(k==='warden'){
          const slam=skill==='slam',hook=skill==='hook',sweep=skill==='sweep';
          const vent=skill==='overheat'||skill==='steam',dash=skill==='dash',crate=skill==='crate';
          const call=skill==='reinforce';
          const weight=load+strike,recoil=kick*(1-down);
          // Brace on both treads before lifting the rams. Only the sprung
          // chassis pitches forward; the tread plates stay planted.
          const failure=sin(PI*clamp(down/.48));
          const brace=(dash?load:weight)+.34*(e.enraged?1-down:0);
          const tilt=slam?.34*load-.24*strike+.14*recoil:vent?-.21*load+.18*strike:
            dash?.18*load-.15*drive+.23*recoil:.08*load-.1*strike+.15*recoil;
          const yaw=sweep?-.87*load+.44*strike+.54*settle:hook?.4*load-.31*strike+.2*recoil:
            call?-.33*load+.22*strike:0;
          const z=slam?-2.7*load+3.3*strike:hook?-2.4*load+3.4*strike-5*recoil:
            dash?-3*load+2.8*drive-4*recoil:1.4*strike-1.9*load;
          const h=.16+.37*abs(step)+8.5*abs(sin(tilt))+.81*load
            -(slam?1.75*load+2.1*strike:0)-1.4*failure;
          function mount(x,y,v){
            const d=v*cos(tilt)-y*sin(tilt);
            return [x*cos(yaw)+d*sin(yaw),h+y*cos(tilt)+v*sin(tilt),z+d*cos(yaw)-x*sin(yaw)]
          }
          put('body',0,h,z,0,tilt,yaw);
          for(const side of [-1,1]){
            put(side+'track',side*(8+2.1*brace),0,side*(.45*step+1.95*yaw));
            put('exhaust',...mount(side*6,15+(vent||call?4:1.2)*weight+recoil,-6),0,tilt,yaw);
            // One raised ram signals the call. Open both booms to
            // direct the arrivals out to the flanks.
            const pull=hook&&side===1;
            const reach=pull?7:slam?4:dash?5:sweep?3:1;
            const raise=call?(side>0?1.31:-.31):slam?1.33:crate?-.46:pull?.44:vent?-.41:.17;
            const swing=call?.44:slam?-.48:crate?1.16:vent?.83:-.13;
            const pan=call?side*(.21*load+1.28*strike):sweep?-.63*load+.49*strike+.38*settle:
              side*(vent||skill==='deploy'?1.02*strike:slam?.28*load-.35*strike:dash?-.25*drive:.15*load);
            const lift=(slam?7.8*load-1.31*strike+1.7*settle:1.85*load+1.38*recoil)
              +(side===1?5*failure+(call?4.3*load:0):0);
            const out=side*(10+1.6*weight);
            put('sleeve',...mount(out,10+.56*lift,1),0,tilt,yaw);
            put('arm',...mount(out,10+lift,2-load*(pull?4:1.4)+reach*drive-3*recoil),
              side*(vent?.42*strike:.16*load),tilt+raise*load+swing*drive+.23*recoil,yaw+pan)
          }
        }else if(haulers.includes(k)){
          const saw=k==='sawbot',reel=k==='reaper',big=k==='carrier';
          const sweep=saw||skill==='sweep',hook=skill==='hook',slam=skill==='slam'||skill==='maul';
          const throwBox=skill==='crate',deploy=skill==='deploy',vent=skill==='steam'||skill==='overheat';
          const fire=reel||k==='sled';
          const heavySweep=big&&sweep,crush=big&&slam;
          const twist=heavySweep?-.57*load+.32*strike+.31*settle:
            sweep?-.29*load+.13*strike+.21*settle:hook?.28*load-.27*strike:0;
          const tilt=fire?-.105*load+.13*kick:vent?-.14*load+.12*strike:
            crush?.205*load-.19*drive-.055*settle:.095*load-.082*drive+.035*settle;
          const z=fire?.94*strike-2.83*kick:vent?1.2*load-1.3*strike:
            big?-2.3*load+3.47*drive+.93*settle:-1.29*load+2.46*drive+.5*settle;
          // Rock about the edge of the tracks. Every tool follows the same
          // chassis transform, including the axle at the saw arm's tip.
          const h=.16+.32*abs(step)+9*abs(sin(tilt));
          function mount(u,y,v){
            const d=v*cos(tilt)-y*sin(tilt);
            return [u*cos(twist)+d*sin(twist),h+y*cos(tilt)+v*sin(tilt),z+d*cos(twist)-u*sin(twist)]
          }
          put('body',0,h,z,0,tilt,twist);
          if(saw){
            // At rest the boom centres. Cross the damage line at release
            // and finish the arc on the far side before recentering.
            const turn=twist-1.04*load+.09*strike+.81*settle;
            const pitch=tilt+.18*load-.09*strike+.04*settle;
            const [u,y,v]=mount(0,7,7),reach=11*cos(pitch);
            put('arm',u,y,v,0,pitch,turn);
            put('blade',u+reach*sin(turn),y+11*sin(pitch),v+reach*cos(turn),0,0,time*9+4*PI*wind*wind)
          }else if(reel){
            put('arm',...mount(0,4.86+2.18*load+.85*kick,11),0,time*3+4*PI*wind*wind)
          }else for(const side of [-1,1]){
            if(big){
              const pull=hook&&side>0,reach=pull?6:hook?-1:vent?0:slam?4:2.5;
              const lift=slam?1.16:throwBox?-.33:vent?-.22:pull?.24:.06;
              const swing=slam?-.49:throwBox?.92:vent?.71:pull?-.13:-.1;
              const spread=vent?.77*strike:deploy?.99*strike:sweep?side*(-.56*load+.37*strike+.46*settle):.17*load;
              put('arm',...mount(side*10,10+load*(slam?5.1:1.5)-strike*(slam?2:0),
                2-load*(pull?3.6:1.3)+reach*drive),side*(vent?.38*strike:.08*load),
                tilt+load*lift+drive*swing+.17*settle,twist+side*spread)
            }else if(k==='sled'){
              put('arm',...mount(side*8.4,3.5+4.25*load+6*strike,-1+2*strike-2.4*kick),
                0,tilt+.27*load+.64*strike+.18*kick)
            }else if(k==='sweeper'){
              put('arm',...mount(side*(4+load*2.2),.7+1.3*load,9),0,tilt,side*(time*6+wind*PI*2))
            }else{
              const plow=k==='plow';
              put('arm',...mount(side*(plow?6:4),.9+.92*load+.65*drive,9+1.36*drive),0,
                tilt+.19*load+.065*drive,side*(plow?.19+.23*load-.15*drive:.09*load))
            }
          }
        }else if(crabs.includes(k)){
          const hide=k==='hermit'&&!e.uncovered&&!down&&!e.charge&&!drive;
          const pincer=k==='reefcrab',heal=skill==='repair';
          const h=3.34+.31*beat-.98*load+.56*settle;
          const z=-1.4*load+(heal?.65:2.68)*drive+.29*settle;
          put('body',0,hide?0:h,z,step*.045,.12*load-.14*drive);
          if(!hide)for(const side of [-1,1]){
            for(let j=-1;j<=1;j++){
              const phase=step*side*(j===0?-1:1);
              put('shin',side*(7.75+.7*load),4.35+max(0,phase)*1.15,j*4+1.22*phase+z*.57,
                side*(.69+.14*load),phase*.37)
            }
            const u=side*((pincer?7:5.8)+1.26*load-1.7*drive),v=z+4.91+1.53*drive;
            const y=h+1+3*load+(heal?3*strike:0)-.7*drive;
            const turn=side*(.52*load-.31*drive-.12*settle),pitch=.28*load+(heal?.48:-.1)*drive;
            put('arm',u,y,v,0,pitch,turn);
            if(pincer){
              const d=4*cos(pitch);
              put('jaw',u+d*sin(turn),y+4*sin(pitch),v+d*cos(turn),0,pitch-.83*load+.19*drive,turn)
            }
          }
        }else{
          const shield=k==='riot',rocket=skill==='rocket',heal=skill==='repair'||skill==='spray';
          const brace=e.burst?1:load+drive,aim=shield?0:brace;
          const recoil=shield||heal?0:kick;
          const tilt=-.09*load-.22*drive*shield+.13*recoil;
          const twist=.1*step+.22*load-.17*drive-.1*settle;
          const h=7.64+.71*abs(step)+beat*.14-1.48*load-.67*drive;
          const z=-1.17*load+(shield?2.76:1.42)*drive-2.31*recoil;
          put('body',0,h,z,0,tilt,twist);
          put('face',0,h+11.72*cos(tilt),z-11.72*sin(tilt),0,-.17*load+.08*settle);
          for(const side of [-1,1]){
            const foot=step*side;
            put('boot',side*(3.65+.56*brace),11+1.72*max(0,foot),foot*3.2-side*brace*1.85,0,.13*foot);
            const gun=side>0?1:.68;
            const lift=rocket?.59*load:heal?.38*strike:0;
            const pitch=shield?-.7+.42*drive:-.46*(1-aim)+lift+.26*recoil*gun-.1*foot;
            put('arm',side*7.38*cos(twist),h+7.4+2.25*aim,
              z-side*7.38*sin(twist)-7.4*sin(tilt)+gun*(1.51*drive-2.14*recoil),
              side*(.11+.15*load),pitch,side*(.11*(1-aim)-.13*strike))
          }
          if(shield)put('shield',-1+1.67*load,1+1.82*load+.78*settle,9+z+3.24*drive,0,
            .24*load-.19*drive+.1*settle,twist)
        }
      }
    }
  }
  function drawCorpse(ctx,{kind,dx,dz,enraged},x,y,occlude,progress=0){
    if(field[kind])return fieldRig(ctx,{kind,dx,dz,enraged},x,y,0,occlude,true,{age:1,contact:1},progress);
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
    frostEye:{pivot:12,lean:.055,travel:.38,lift:0},
    goldLord:{pivot:25,lean:.045,travel:.31,lift:0}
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
    if(field[e.kind])return fieldRig(ctx,e,x,y,time,occlude,reduceFlash,fall,0,still);
    const opt={time,hurt:e.hurt,occlude,scale:sizes[e.kind],measure:e.charge||e.hp<e.maxHp};
    if(e.hitReact){react(e,opt);time=opt.time}
    if(reduceFlash){
      opt.hurt=(opt.hurt||0)*.16;
      if(opt.flash)opt.flash*=.14
    }
    const [dx,dz]=Iso.heading(e.dx,e.dz),yaw=atan2(dx,dz);
    const t=time*4+e.id*1.83,beat=sin(t),walk=e.moving?sin(e.stride):0;
    // Reserve the full swept radius of a punch, even at diagonal angles.
    const boss=e.kind==='frostEye';
    const span=boss?128:e.kind==='guard'?100:e.kind==='drone'?90:93;
    if(fall)return collapse(ctx,x,y,occlude,e,fall,pose,yaw,reduceFlash,still);
    return Skins.drawRig(ctx,boss&&e.enraged?overdrive:rig,x,y,opt,yaw,span,.67,pose);
    function pose(joint){return linkedPose(e,animate,joint)}
    function animate(joint,e){
      const wind=e.charge?clamp(1-e.charge.left/e.charge.total):0;
      const {load,strike,settle}=attackMotion(e),lit=wind>.46||strike>.74?'litEye':'eye';
      const put=(part,a,b,c,turn=0,pitch=0,roll=0)=>joint(part,a,b,c,yaw+turn,pitch,roll);
      if(e.kind==='crawler'){
        const h=4.3+.37*beat+.69*abs(walk)-load*1.88+.91*strike-.84*settle;
        const lunge=4.45*strike-2.36*load-.84*settle;
        put('shell',0,h,lunge);
        put(lit,0,h+3.54,lunge+7.17);
        put('aerial',-4.96,h+10,lunge-3.3,0,.11+.13*walk+.37*strike-.29*settle);
        for(const s of [-1,1]){
          for(let i=-1;i<=1;i++){
            const phase=walk*s*(i===0?-1:1);
            const z=i*4.37+phase*1.82,step=max(0,phase)*2.42;
            const spread=(i===0?11.43:9.96)+1.05*load+.6*settle;
            put('link',s*(spread-2),5.65+step*.53,z,s*i*-.23,0,s*step*.14);
            put('shin',s*spread,5.6+step,z,0,phase*.28,s*.32)
          }
          // Spread both pincers, then converge around the bite point.
          const offset=s*(9.8+3.4*load-4.2*strike),advance=lunge+6.11+strike*2.3;
          const angle=-s*(.22-.51*load+.35*strike),height=h-.24+load*3.65;
          put('claw',offset,height,advance,angle,.16*load-.15*strike);
          put('mandible',offset+sin(angle)*3.22,height-.42,advance+cos(angle)*3.22,
            angle,-load*.76+strike*.23-.18*settle);
        }
      }else if(e.kind==='drone'){
        // Brace against the shot. The barrel kicks before the fans catch up.
        const h=18.58+sin(t*1.46)*1.47+load*3.8+1.3*strike-1.62*settle;
        const bank=e.moving?.11+walk*.09:0;
        const recoil=1.43*load-3.35*strike+1.44*settle;
        put('pod',0,h,recoil,0,-bank+.24*strike-.13*settle);
        put('lens',0,h-4.61,2.69+recoil-1.7*strike,0,-.1*load);
        if(wind>.5||strike>.77)put('focus',0,h-4.63,7.89+recoil-1.7*strike);
        for(const s of [-1,1]){
          const a=s*11.64,b=h+.69+s*(beat*.78+bank*2.47),z=recoil*.6;
          put('fan',a,b,z,0,-bank+.17*strike);
          put('rotor',a,b+2.55,z,s*(time*19+e.id+load*5.7));
          put('jet',a,b-3.56+sin(11*t+s)*.91,z,0,-bank+.24*strike)
        }
      }else if(boss){
        // The vessel turns on the planted skis. Coil both rams inwards for
        // the hollow ring, lift them overhead for the close-range impact.
        const skill=e.charge?.skill||e.lastSkill||'nova';
        const slam=skill==='nova'?strike:0,fire=skill==='barrage'?strike:0;
        const ring=skill==='iceRing'?strike:0,hail=skill==='hail'?strike:0;
        const coil=skill==='iceRing'?load:0,vent=skill==='overload'?strike:0;
        const lock=skill==='overload'?load:0,active=load+strike;
        // Scan the room under the spinning mast, then bring both rams
        // together below the lens to finish the transmission.
        const call=skill==='reinforce';
        // A separate recoil for every wave keeps the sustained cast moving
        // even while the recovery clock is held. Use the host's wave phase.
        const salvo=e.salvo,phase=salvo?clamp(1-salvo.wait/salvo.interval):0;
        const pulse=sin(PI*phase)**2;
        const sweep=salvo ? (salvo.wave-1+phase)/salvo.count : e.charge?0:1;
        const twist=.58*coil-.44*ring-fire*.72*sin(PI*sweep)+(call?.53*load*sin(2*PI*wind):0);
        const h=22.6+beat*.45+abs(walk)*1.3+load*4.1-6.3*coil-7.5*lock
          -slam*3.1-2*ring+2.2*hail+5.6*vent-1.45*settle-.9*pulse;
        const lean=slam*4.9-fire*(2.6+2.1*pulse)-2.7*load+1.7*settle;
        const upper=(part,x,y,z,turn=0,pitch=0,roll=0)=>
          put(part,x*cos(twist)+z*sin(twist),h+y,lean+z*cos(twist)-x*sin(twist),twist+turn,pitch,roll);
        upper('vessel',0,0,0);
        upper('scope',0,0,7.4+load*3.1,0,.17);
        if(active>.55)upper('aperture',0,1.1,14.1+load*3.1,0,.17);
        upper('anemometer',0,16+vent*3,-5,time*(e.enraged?6:2.3)+wind*wind*PI*(call?6:2));
        for(const s of [-1,1]){
          const step=s*walk,kick=pulse*(salvo?.wave%2===(s>0?1:0)?1:.3);
          put('ski',s*(5.3+1.5*active),11+max(0,step)*3.2,step*4+s*(2.4*fire+1.6*coil),s*(.08+.18*active),step*.12);
          upper('pauldron',s*(14.5+3.5*lock),1,0,0,0,-s*(.13+active*.22+.28*vent+.52*lock));
          const pitch=.28+step*.18+load*(call?1.98:skill==='nova'?2.31:skill==='hail'?.92:1.17)
            +fire*(1.29+.24*kick)+ring*1.25+hail*2.63+vent*1.88-.15*settle+(call?.72*strike:0);
          const spread=s*(call?1.12*load-.66*strike:
            .14*load-.91*coil+1.01*lock+1.46*ring+.59*fire+1.28*vent+.34*hail);
          const length=11.4-2.7*kick+.85*slam+1.32*ring-2.8*lock,roll=s*.18*(1-active);
          upper('piston',s*15,0,0,spread,pitch,roll);
          const reach=sin(pitch)*cos(roll)*length,offset=sin(roll)*length;
          upper('ram',s*15+sin(spread)*reach+cos(spread)*offset,-cos(pitch)*cos(roll)*length,
            cos(spread)*reach-sin(spread)*offset,spread,pitch,roll)
        }
      }else{
        // The feet take the weight first. The lead shoulder winds back,
        // drives forward and rolls through while the other gauntlet guards.
        const side=(e.turn||0)%2?1:-1;
        const h=10.42+.4*beat+abs(walk)*1.45-2.5*load-1.4*settle;
        const lean=4.45*strike-1.87*load+1.12*settle;
        const twist=side*(.42*load-.57*strike-.13*settle);
        const upper=(part,u,b,v,turn=0,pitch=0,roll=0)=>
          put(part,u*cos(twist)+v*sin(twist),h+b,lean+v*cos(twist)-u*sin(twist),twist+turn,pitch,roll);
        upper('trunk',0,0,0);
        upper('helm',0,12.86,1.44,-twist);
        // The helmet counter-rotates to watch the target. Keep the visor
        // attached to it instead of swinging it behind the shoulder.
        put(lit,1.44*sin(twist),h+16.5,lean+1.44*cos(twist)+6.17);
        for(const s of [-1,1]){
          const step=s*walk,lead=s===side;
          const brace=lead?strike+settle*.6:-load*.5;
          put('boot',s*5.02,11+max(step,0)*2.86,step*3.48+brace*3.7,0,step*.16);
          upper('stack',s*5,12.14,-6.41);
          upper('shoulder',s*12.32,9.68,0,0,0,-s*(.073+load*.16));
          const pitch=.19+.19*step+(lead?load*.28+strike*1.42+settle*.29:load*1.04+strike*.3);
          const turn=lead?s*(.32*strike+.16*settle):0;
          const reach=sin(pitch)*10.8;
          upper('arm',s*13,8.4,0,turn,pitch);
          upper('fist',s*13+sin(turn)*reach,8.4-cos(pitch)*10.1,cos(turn)*reach+1,
            turn,.11*step+(lead?.4*load+strike*1.24:.87*load),-s*.08)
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
  return {draw,drawPupil,drawCorpse,drawFall,attackMotion,tineTip}
})();
