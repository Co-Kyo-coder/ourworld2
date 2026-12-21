// Solid, jointed salvage machines. Each box uses the same local coordinates
// as a character part: X and Z at its centre, Y at its base, front toward +Z.
window.Machines=(()=>{
  'use strict';
  const {sin,cos,abs,max,min,atan2,PI}=Math;
  const palette={
    black:'#172134',rubber:'#2d3951',iron:'#445b75',steel:'#7794a7',edge:'#b3d5d9',
    dark:'#752e39',rust:'#b43d26',orange:'#ed5a24',tangerine:'#ff9236',
    bronze:'#a45a2d',gold:'#e79926',lemon:'#ffcc4d',ivory:'#ffedbf',white:'#fff9e4',
    ember:'#ff362b',lamp:'#ffde65',hot:'#fffbb5',teal:'#166b8a',ice:'#4edff4',arc:'#c3fffe'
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
      [0,-6,2.5,6.83,5.63,5.88,'gold'],[0,-2,3,7,1.51,5.92,'lemon']]
  };
  for(const s of [-1,1]){
    parts.shell.push([s*4.1,2.84,-7.3,1.5,1.4,.65,'ember']);
    parts.fan.push([4.62*s,-1.09,0,1.63,4.4,9.2,'white']);
    parts.helm.push([s*6,1.5,0,1.61,5.3,5.38,'iron'],[s*6.63,3.23,.51,.55,2.57,2.96,'steel']);
    parts.trunk.push([s*6.2,4.34,-8,2.47,6.7,.56,'bronze'],[s*6,9.86,-8.27,1.71,1.58,.46,'orange']);
    parts.fist.push([s*3.12,-3.17,4.81,1.1,1.46,.61,'edge']);
    parts.boot.push([s*3.91,-5.7,0,1,2.2,3.82,'rubber']);
  }
  for(let k=-1;k<=1;k++){
    parts.helm.push([k*2,.04,6.18,.99,1.96,.6,'black']);
    parts.trunk.push([0,7.46+k*1.93,-8.34,6.89,.86,.52,'steel']);
    parts.shell.push([2.09,9.94,-1+1.6*k,3.77,.22,.94,'rubber']);
    for(let j=0;j<4;j++)parts.fist.push([k*3+j*.61-.93,-.9+j,5.14,1.44,1.07,.38,'black']);
  }
  const rig={parts,palette};
  const sizes={crawler:.77,drone:.8,guard:.84};
  // Keep the panel markings, but leave the optics and thrusters unpowered.
  const wreck={parts:{...parts,
    chip:[[0,0,0,2.4,1.7,1.7,'edge'],[0,.3,0,1.4,1.7,1.2,'white']]
  },palette:{
    black:'#242424',rubber:'#414141',iron:'#636363',steel:'#909090',edge:'#bcbcbc',
    dark:'#393939',rust:'#696969',orange:'#959595',tangerine:'#ababab',
    bronze:'#595959',gold:'#8c8c8c',lemon:'#adadad',ivory:'#c5c5c5',white:'#b2b2b2',
    ember:'#353535',lamp:'#484848',hot:'#494949',teal:'#343434',ice:'#454545',arc:'#484848'
  }};
  function drawCorpse(ctx,{kind,dx,dz},x,y,occlude,progress=0){
    const yaw=atan2(...Iso.heading(dx,dz));
    return Skins.drawRig(ctx,wreck,x,y,{occlude,scale:sizes[kind]},yaw,progress?116:90,.55,joint=>{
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
        for(let i=0;i<(kind==='guard'?27:18);i++){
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
    })
  }
  function draw(ctx,e,x,y,time,occlude){
    const [dx,dz]=Iso.heading(e.dx,e.dz),yaw=atan2(dx,dz);
    const t=time*4+e.id*1.83,beat=sin(t),walk=e.moving?sin(e.stride):0;
    const wind=e.charge?min(1,max(0,1-e.charge.left/e.charge.total)):0;
    const hit=e.attack||0,thrust=sin(hit*PI*.71),lit=wind>.46?'litEye':'eye';
    const opt={time,hurt:e.hurt,occlude,scale:sizes[e.kind],measure:e.charge||e.hp<e.maxHp};
    // Reserve the full swept radius of a punch, even at diagonal angles.
    const span=e.kind==='guard'?100:e.kind==='drone'?90:93;
    return Skins.drawRig(ctx,rig,x,y,opt,yaw,span,.67,pose);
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
  return {draw,drawCorpse}
})();
