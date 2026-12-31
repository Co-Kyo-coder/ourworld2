// Summoned companions use the same rotating, depth-tested rig as the party.
window.Summons=(()=>{
  const {sin,cos,sqrt,atan2,PI}=Math;

  // Join elliptical cross sections, closing each end at a single vertex.
  // Rows give height, two radii, band colour and an optional offset for a curl.
  function shell(steps,rows){
    const mesh=Skins.facetMesh();
    let last;
    for(const [y,rx,rz,color,x=0,z=0] of rows){
      const ring=[];
      for(let i=0;i<(rx?steps:1);i++){
        const a=i*(2*PI/steps);
        ring.push(mesh.point(x+rx*sin(a),y,z+rz*cos(a)))
      }
      if(last)for(let i=0;i<steps;i++){
        const j=(i+1)%steps;
        if(last.length>1)mesh.tri(last[i],last[j],ring[i]??ring[0],color);
        if(ring.length>1)mesh.tri(last[j]??last[0],ring[j],ring[i],color)
      }
      last=ring
    }
    return mesh
  }

  const slime={
    palette:{base:'#13605b',rim:'#129969',gel:'#44cf74',lime:'#83e767',mint:'#a7f884',
      shine:'#ffffff',eye:'#142e3a',blush:'#ffad77',smile:'#207257'},
    parts:{
      // Nested solids provide the sun pass with the volume of the jelly.
      jelly:[[0,.78,0,9.36,3.4,6.1,'gel'],[0,4,0,6.8,3.52,5.62,'lime']],
      eye:[[0,-1.32,0,1.4,2.64,.8,'eye'],[-.12,.32,.44,.74,.78,.21,'shine']],
      blink:[[0,-.32,0,1.62,.64,.9,'eye']],
      cheek:[[0,0,0,1.44,.69,.5,'blush']],
      mouth:[[0,0,0,1.45,.72,.52,'smile'],[-.99,.71,-.06,.68,.71,.46,'smile'],[.99,.71,-.06,.68,.71,.46,'smile']],
      gulp:[[0,-.33,0,1.68,1.66,.63,'eye'],[0,-.35,.33,1.02,.64,.24,'blush']]
    },
    facets:{
      jelly:shell(16,[
        [0,0,0],[.08,5.49,4.64,'base'],[1.53,7.41,6.28,'rim'],[2.8,7.08,6.04,'gel'],
        [5.3,6.28,5.57,'gel'],[7.45,5.03,4.62,'lime'],[9.1,3.19,3.05,'lime',-.2,-.24],
        [9.83,1.68,1.52,'mint',-.35,-.42],[10,0,0,'mint',-.4,-.45]
      ]),
      gleam:shell(8,[[-.58,0,0],[0,1.46,1.04,'shine'],[.71,0,0,'shine']])
    }
  };
  const wisp={
    palette:{base:'#11778b',jade:'#0dbfaa',aqua:'#39e5cf',ice:'#9affed',core:'#eaffdc',eye:'#123650'},
    parts:{
      eye:[[0,-1.07,0,1.28,2.14,.66,'eye']],
      blink:[[0,-.26,0,1.42,.61,.82,'eye']]
    },
    facets:{
      ember:shell(12,[
        [-4.55,0,0],[-3.7,2.48,2.31,'base'],[-2.11,4.07,3.84,'jade'],
        [.2,4.69,4.36,'aqua'],[2.22,4.18,3.94,'ice'],[3.7,3.33,3.06,'aqua',-.34,-.4],
        [4.76,1.76,1.82,'jade',-.56,-1],[5.35,0,0,'jade',-.69,-1.22]
      ]),
      crest:shell(10,[
        [-1.8,0,0],[.1,3.5,2.84,'jade'],[2.45,2.59,2.41,'aqua',-.49,-.5],
        [4.48,1.63,1.51,'jade',-.24,-1.03],[6.04,.87,.91,'jade',.87,-1.28],
        [8.48,0,0,'aqua',1.63,-1.11]
      ]),
      tongue:shell(8,[
        [-1.53,0,0],[.64,1.86,1.83,'jade'],[2.87,1.5,1.35,'aqua',1.08],
        [4.5,.95,.88,'jade',2.14],[7.04,0,0,'aqua',2.89]
      ]),
      heart:shell(10,[
        [-2.59,0,0],[-1.3,2.58,1.38,'ice'],[.76,2.87,1.59,'core'],
        [2.54,1.78,1.34,'core',-.16,-.38],[4.77,0,0,'ice',.6,-.79]
      ]),
      spark:shell(4,[[-1.54,0,0],[0,.88,.88,'ice'],[1.54,0,0,'core']])
    }
  };

  function pose(a,time,steady=false,clock=time){
    const t=steady?0:time+(a.slot||0)*.73,age=clock-a.lastShot;
    const fire=!steady&&age>=0&&age<.24?(1-age/.24)**2:0;
    const eyes=t%3.4>3.25?'blink':'eye';
    if(a.kind==='wisp')return {t,eyes,fire,lift:1.2+.12*sin(4.2*t)};
    const phase=(t*2.12)%1,hop=!steady&&a.moving?4*phase*(1-phase):0;
    const height=(!steady&&a.moving ? .78+.33*hop : 1+.042*sin(4.4*t))-.12*fire;
    return {t,eyes,fire,lift:.34*hop,height}
  }
  function draw(ctx,x,y,a,pose,occlude,reduceFlash=false){
    const {t,eyes,fire,height}=pose,skin=a.kind==='slime'?slime:wisp;
    const yaw=atan2(...Iso.heading(a.dx??0,a.dz??1));
    const opt={occlude,facets:skin.facets,flash:reduceFlash?0:fire*.16};
    if(skin===slime){
      // Squash the whole shape about its feet, keeping its volume constant.
      const width=1/sqrt(height);
      opt.reaction=(_,x,y,z)=>[x*width,y*height,z*width]
    }
    Skins.drawRig(ctx,skin,x,y,opt,yaw,48,.57,joint=>{
      if(skin===slime){
        joint('jelly',0,0,0,yaw,0);
        for(const side of [-1,1]){
          joint(eyes,side*2.54,6.17,4.87,yaw+side*.36,.38);
          joint('cheek',side*3.84,4.42,4.79,yaw+side*.52,.18)
        }
        joint(fire>.2?'gulp':'mouth',0,3.29,6.03,yaw,.19);
        joint('gleam',-2.63,8.9,2.29,yaw,.57,.5);
        joint('gleam',-.58,9.51,1.68,yaw,.36,0,.44);
        joint('gleam',2.52,8.36,-3.14,yaw,-.63,-.45,.77);
        joint('gleam',3.87,7.16,-3.43,yaw,-.59,-.36,.48);
        return
      }
      joint('ember',0,0,0,yaw,0);
      joint('heart',0,.66,3.08,yaw,.19);
      joint('crest',-.25,2,-.6,yaw,.07*sin(5*t)+fire*.3,.19*sin(6*t),1+.06*sin(7*t));
      for(const side of [-1,1]){
        joint(eyes,side*1.52,1.87,4.48,yaw+side*.23,.21);
        joint('tongue',side*3.02,-.36,-.43,yaw+(side<0?PI:0),side*(.26+.16*sin(7*t+side)),.12*sin(5*t+side),1+side*.14+.1*sin(5*t+side));
        const angle=t*2.45+side*PI/2;
        joint('spark',7.61*sin(angle),6.4+2.32*sin(5*t+side),7.61*cos(angle),yaw+t,0,.19*side,.69+.12*cos(5*t))
      }
    })
  }
  return {pose,draw}
})();
