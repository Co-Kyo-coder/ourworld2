// The local mill plane has X across the axle, Y up, and Z facing the target.
// The four spars, their warnings and the swept contacts use this same clock.
window.Mill=(()=>{
  'use strict';
  const {sin,cos,atan2,hypot,min,max,PI}=Math,TAU=PI*2;
  const {clamp,ease,at,dir}=Seven;
  const span={wake:3.65,wing:2.52,root:2.78,winch:2.68,reap:2.57,split:2.46,roll:3.95};
  const hints={wake:'松闸 · 轴里传来心跳',wing:'折翼 · 斜向避开四帆',root:'破土 · 连续三次，别回头',winch:'绞索 · 两对肉索向内收紧',
    reap:'伏镰 · 两次扫斩，留意反手',split:'裂轴 · 血肉撑开了轮毂',roll:'脱轮 · 两次往返，第二次重新瞄准'};
  const reach=6.18,wing={slam:.96,start:1.66,end:1.89,radius:12.6};
  const roots=[0,.46,.92],burst=.83;
  const passes=[[.77,1.31],[1.48,2.02],[2.39,2.91],[3.04,3.58]];
  const cuts=[[.85,1.34],[1.63,2.14]];
  function hint(q){
    if(q?.skill!=='wing'||q.t<wing.slam)return hints[q?.skill];
    if(q.t<1.55)return '折翼 · 帆骨反拧，准备翻滚';
    return q.t<wing.end?'横甩 · 现在翻滚！':'折翼 · 帆骨回收'
  }
  function release(c,paired=false){
    const m=c.mill;
    if(!m||m.released)return;
    const e=Combat.spawn(c,m.x,m.z,'quixote');
    if(paired)e.maxHp=e.hp=e.hp*1.5;
    m.released=true;
    start(e,{x:e.x,z:e.z+1},'wake');
    return e
  }
  function start(e,p,skill){
    const d=dir(e,p);
    const yaw=atan2(e.dx,e.dz),turn=atan2(d.x*e.dz-d.z*e.dx,d.x*e.dx+d.z*e.dz);
    e.mill={skill,t:0,yaw,turn,d,hit:[],from:e.spin??.56};
    if(skill==='root')e.mill.burrows=[{x:p.x,z:p.z}];
    e.lastSkill=skill;e.alert=9;e.recovery=0
  }
  function pose(e,time,t=e.mill?.t||0){
    const q=e.mill,k=q?.skill;
    const phase=(a,b)=>ease((t-a)/(b-a)),pulse=(a,b,c)=>phase(a,b)*(1-phase(b,c));
    const awake=k==='wake'?phase(.46,2.74):e.kind==='quixote'?1:0;
    const open=k==='split'?phase(.6,1.84):e.enraged?1:0;
    const beat=awake*(.5+.5*sin(time*6))**3;
    const yaw=q?q.yaw+q.turn*phase(0,.43)+(q.redirect||0)*phase(2.02,2.36):atan2(e.dx||0,e.dz??1);
    const d={x:sin(yaw),z:cos(yaw)};
    let spin=q?.from??e.spin??.56,tilt=0,twist=0,z=2.8,y=7.05,fold=0,stretch=0,grab=0,length=0,coil=0;
    if(k==='wake'){
      spin+=-.15*pulse(.06,.44,.7)-.26*pulse(.81,1.14,1.49)+2.65*phase(1.52,3.49);
      z+=.55*pulse(1.46,1.7,2.44)
    }
    if(k==='split'){
      z+=1.2*pulse(.4,1.48,2.46);spin+=.51*phase(.53,1.6)-.27*phase(1.6,2.46)
    }
    if(k==='wing'){
      // Tip the axle up. Each spar unfolds outwards on its own hinge.
      const aim=Math.round(spin/(PI/2))*PI/2;
      const lift=pulse(.07,.56,.97),drive=phase(.66,wing.slam);
      fold=phase(.16,.65)*(1-phase(2.08,2.5));
      stretch=phase(.24,.88)*(1-phase(2.02,2.37));
      spin+=(aim-spin)*phase(0,.54)-.29*pulse(.14,.43,.84)
        -.32*phase(1.13,1.64)+1.94*phase(wing.start,wing.end)-.12*phase(1.9,2.16);
      y+=1.26*lift-3.85*drive*(1-phase(2.02,2.49))+.48*pulse(.96,1.06,1.2);
      z+=.84*pulse(.57,.96,1.21)+.51*pulse(1.49,1.86,2.34)
    }
    if(k==='root'){
      for(const delay of roots){
        const a=delay+burst;
        spin+=-.31*phase(a-.44,a-.08)+.77*phase(a-.08,a+.16);
        y-=.68*pulse(a-.31,a-.07,a+.16);
        z+=.39*pulse(a-.12,a+.03,a+.23)
      }
    }
    if(k==='winch'){
      length=14.3*phase(.11,.76)*(1-phase(1.56,2.28));
      grab=phase(.82,1.54);coil=pulse(1.36,2.21,2.66);
      spin+=-.58*phase(0,.72)+TAU*1.44*phase(.94,2.31);
      z+=.86*coil
    }
    if(k==='reap'){
      const down=phase(.28,.86)*(1-phase(2.15,2.56));
      tilt=down*PI/2;
      y=.74+6.31*cos(tilt)+.64*pulse(1.34,1.51,1.63);
      z+=2.46*down+1.6*pulse(1.04,1.52,1.99);
      spin+=-.82*phase(0,.76)+2.89*phase(...cuts[0])-2.98*phase(...cuts[1])-.22*phase(2.14,2.57)
    }
    if(k==='roll'){
      const out=phase(...passes[0])-phase(...passes[1])+phase(...passes[2])-phase(...passes[3]);
      twist=PI/2*phase(.08,.73)*(1-phase(3.6,3.94));
      z+=11.7*out-.56*(pulse(.12,.66,.78)+pulse(2.02,2.26,2.39));
      y-=1.14*phase(.41,.76)*(1-phase(3.58,3.93));
      spin+=-.72*phase(0,.75)+2.22*out+.36*(pulse(1.22,1.4,1.57)+pulse(2.84,2.97,3.18))
    }
    if(k==='wake'){y=4+3.05*awake;z=1.53+(z-1.53)*awake}
    const center=at(e,d,z);
    return {origin:{x:e.x,z:e.z},drive:k==='wing'?phase(.66,wing.slam)*(1-phase(1.99,2.37)):0,d,awake,open,beat,spin,tilt,twist,z,y,fold,stretch,grab,length,coil,center}
  }
  function sail(m,i,r,w=0,h=0){
    const a=m.spin+i*PI/2;
    const x=cos(a)*r-sin(a)*w,b=sin(a)*r+cos(a)*w;
    const tilt=m.tilt,v=h*cos(tilt)+b*sin(tilt);
    const p=at(m.center,m.d,v*cos(m.twist)-x*sin(m.twist),x*cos(m.twist)+v*sin(m.twist));
    const y=m.y+b*cos(tilt)-h*sin(tilt);
    if(!m.fold)return {...p,y};
    const u=r/reach;
    const radius=r*(1+(wing.radius/reach-1)*m.stretch);
    const side=w*(1+.39*m.stretch);
    const target=at(m.origin,m.d,radius*sin(a)+side*cos(a),radius*cos(a)-side*sin(a));
    const level=6.73+3*u-(4.78+4.72*u)*m.drive+.48*sin(PI*u)-h;
    return {...Seven.mix(p,target,m.fold),y:y+(level-y)*m.fold}
  }
  function rope(e,m,s,u,pair=0){
    const grab=pair?ease((m.grab-.18)/.82):ease(m.grab/.76);
    const width=(.96+(3.47+pair*3.32)*sin(u*PI*.63))*(1-grab)+(.48+pair*.85+.24*sin(u*PI))*grab;
    return at(e,m.d,1.3+u*m.length*(pair?.84:1),s*width)
  }
  function gap(a,b,p){
    const x=b.x-a.x,z=b.z-a.z;
    const u=clamp(((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z||1));
    return hypot(a.x+x*u-p.x,a.z+z*u-p.z)
  }
  function step(c,e,env,party,dt,hit,clear){
    if(!party.length)return;
    const dist=p=>hypot(p.x-e.x,p.z-e.z);
    const goal=party.reduce((a,p)=>dist(p)<dist(a)?p:a);
    if(dist(goal)>21&&!e.mill)return;
    if(!e.mill){
      if((e.recovery=max(0,(e.recovery||0)-dt))>0)return;
      if(!e.alert)start(e,goal,'wake');
      else if(!e.enraged&&e.hp<=e.maxHp*.5)start(e,goal,'split');
      else{
        const order=e.enraged?['roll','root','reap','wing','roll','winch']:['wing','root','winch','reap'];
        const i=e.pattern||0;start(e,goal,order[i%order.length]);e.pattern=i+1
      }
    }
    const q=e.mill,{skill:k}=q,prev=q.t;
    const t=q.t=min(span[k],prev+dt);
    if(k==='roll'&&t>=2.02&&q.redirect==null){
      const d=dir(e,goal);
      q.redirect=atan2(d.x*q.d.z-d.z*q.d.x,d.x*q.d.x+d.z*q.d.z)
    }
    const m=pose(e,c.clock);e.spin=m.spin;e.dx=m.d.x;e.dz=m.d.z;
    const cue=(when,name)=>{
      if(prev>=when||t<when)return;
      env.sound(name);
      if(env.partner)c.fx.push({type:'hoof',x:e.x,z:e.z,source:e.id,at:c.clock,age:0,life:.32,cue:name})
    };
    const impact=(key,damage,inside,origin=e)=>{
      party.forEach((p,i)=>{
        const id=key+':'+(p===env.player?'a':p===env.partner?.player?'b':i);
        if(!q.hit.includes(id)&&p.hp>0&&inside(p)&&clear(origin,p,env.solid,.01)){
          q.hit.push(id);hit(p,damage,origin)
        }
      })
    };
    const sweep=(a,b,fn)=>{
      if(t<a||prev>=b)return;
      const u=max(a,prev),v=min(b,t),n=max(1,Math.ceil((v-u)*75));
      for(let i=0;i<=n;i++)fn(pose(e,c.clock,u+(v-u)*i/n))
    };
    if(k==='wake'){cue(.25,'door');cue(.97,'woodStrain');cue(1.55,'millBeat');cue(2.54,'millSail')}
    if(k==='split'){cue(.24,'woodStrain');cue(1.2,'antlerSnap');cue(1.62,'millBeat')}
    if(k==='wing'){
      cue(.07,'woodStrain');cue(.59,'millSail');cue(wing.slam,'millCrush');
      cue(1.17,'woodStrain');cue(1.52,'millWhip');cue(wing.end,'heavyHit');
      // The cross and the follow-through each hit once, even at the axle.
      const contact=(f,r,p)=>{
        for(let i=0;i<4;i++)if(gap(e,sail(f,i,reach),p)<r)return true;
        return false
      };
      if(prev<wing.slam&&t>=wing.slam){
        const slam=pose(e,c.clock,wing.slam);
        impact('slam',23,p=>contact(slam,1.42,p))
      }
      // The vertical curtain of debris reaches above a jump. A roll's
      // normal invulnerability window covers the entire sweep.
      sweep(wing.start,wing.end,f=>impact('lash',29,p=>contact(f,1.39,p)))
    }
    if(k==='root'){
      cue(.05,'millBeat');
      const points=q.burrows??=[q.burrow];
      roots.forEach((delay,i)=>{
        if(t<delay)return;
        const a=delay+burst;
        if(!points[i]){
          // Each new shoot samples a fresh position. Fan out the later
          // shoots beside a stationary victim instead of stacking meshes.
          const aim=party.length>1?party[i%party.length]:goal;
          let b={x:aim.x,z:aim.z};
          if(points.some(p=>hypot(p.x-b.x,p.z-b.z)<1.45)){
            const along=dir(e,b);
            for(const side of [i===1?-1:1,i===1?1:-1,0]){
              const test=at(b,along,side?.32:1.86,side*1.96);
              if(!env.solid(test.x,test.z)&&!points.some(p=>hypot(p.x-test.x,p.z-test.z)<1.45)){
                b=test;break
              }
            }
          }
          points[i]=b
        }
        cue(a-.13,'woodStrain');cue(a,'millRupture');
        const b=points[i];
        if(prev<a&&t>=a)impact('root'+i,19,p=>hypot(p.x-b.x,p.z-b.z)<2.16,b)
      })
    }
    if(k==='winch'){
      cue(.13,'millBeat');cue(.71,'heavyHit');cue(.94,'woodStrain');cue(1.48,'millSail');cue(2.21,'millCrush');
      sweep(.82,2.2,f=>{
        for(let pair=0;pair<2;pair++)impact('grip'+pair,13,p=>{
          if((p.lift||0)>.59)return false;
          for(const s of [-1,1])for(let i=0;i<8;i++)if(gap(rope(e,f,s,i/8,pair),rope(e,f,s,(i+1)/8,pair),p)<.83)return true;
          return false
        })
      });
      if(t>1.54&&t<2.2)for(const p of party){
        const x=p.x-e.x,z=p.z-e.z,r=dist(p);
        if(r<2||r>m.length+2.5||x*m.d.x+z*m.d.z<0||Math.abs(x*m.d.z-z*m.d.x)>2.3||p.dash>0||p.lift>.35)continue;
        const next=at(p,dir(p,e),min(r-1.78,dt*17));
        if(clear(p,next,env.solid,.26))Object.assign(p,next)
      }
      if(prev<2.21&&t>=2.21)impact('bite',22,p=>dist(p)<4.2&&(p.x-e.x)*m.d.x+(p.z-e.z)*m.d.z>0)
    }
    if(k==='reap'){
      cue(.11,'woodStrain');cue(.7,'millSail');cue(1.34,'heavyHit');cue(1.48,'millWhip');cue(2.14,'heavyHit');
      cuts.forEach(([a,b],j)=>sweep(a,b,f=>impact('reap'+j,19,p=>{
        if((p.lift||0)>.72)return false;
        for(let i=0;i<4;i++)if(gap(f.center,sail(f,i,reach),p)<1.06)return true;
        return false
      })))
    }
    if(k==='roll'){
      cue(.14,'antlerSnap');cue(.77,'tideRumble');cue(2.32,'tideRumble');
      passes.forEach(([a,b],i)=>{
        cue(a-.13,'millSail');cue(b,i%2?'millCrush':'heavyHit');
        sweep(a,b,f=>impact('pass'+i,18,p=>gap(at(f.center,f.d,-1.9),at(f.center,f.d,1.9),p)<1.38))
      })
    }
    if(t>=span[k]){
      if(k==='split'){e.enraged=true;e.pattern=0}
      e.mill=null;e.recovery=k==='wake'||k==='split'?.2:e.enraged?.33:.51
    }
  }
  return {span,hints,hint,wing,roots,burst,passes,cuts,release,pose,start,sail,step,reach,rope}
})();
