// Seven's moves use a single clock for rig poses, collisions and the gallery.
window.Seven=(()=>{
  'use strict';
  const {sin,cos,PI,hypot,abs,min,max,atan2}=Math;
  const clamp=t=>max(0,min(1,t)),ease=t=>clamp(t)**2*(3-2*clamp(t));
  const dist=(a,b)=>hypot(b.x-a.x,b.z-a.z),point=a=>({x:a.x,z:a.z});
  const at=(a,d,f=0,s=0)=>({x:a.x+d.x*f+d.z*s,z:a.z+d.z*f-d.x*s});
  const dir=(a,b)=>{const l=dist(a,b);return l?{x:(b.x-a.x)/l,z:(b.z-a.z)/l}:{x:0,z:1}};
  const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
  const hints={plow:'撼林 · 横向避开犁痕',hunt:'秋狩 · 看落叶中的角影',timber:'拔木 · 绕到七号身后',
    gore:'挑角 · 向侧后方闪避',shed:'落冠 · 当心巨角甩击',lash:'甩角 · 绕到七号身后',coat:'它认得这件雨衣',wake:'林间育幼场'};
  const span={plow:3.45,hunt:5.55,timber:6.8,gore:1.65,shed:3.45,lash:3.24,coat:4.5,wake:2.2};
  const rest={brace:0,spasm:0,twist:0,droop:0};
  function flinch(e,time,still){
    if(still||e.seven||e.hp<=0||e.moving||e.air>0)return rest;
    const cycle=time%6.36;
    let t=cycle,side=1;
    if(e.alert){
      if(!e.recovery||e.lastSkill==='gore'||e.lastSkill==='wake')return rest;
      t=1.15-e.recovery;
      side=e.pattern%2?-1:1
    }else if(cycle>4.77){t-=4.77;side=-1}
    else if(cycle>1.97){t-=1.97;side=-1}
    if(t>=1.07)return rest;
    const jerk=(on,rise,decay)=>ease((t-on)/rise)*(1-ease((t-on-rise)/decay));
    const force=e.enraged?.42:1;
    const first=jerk(.16,.075,.18),second=jerk(.38,.063,.23);
    return {brace:force*jerk(.02,.14,.78),spasm:force*(first+.67*second),
      twist:side*force*(jerk(.2,.09,.27)-.73*jerk(.43,.079,.27)+.12*jerk(.61,.08,.31)),
      droop:force*jerk(.48,.16,.41)}
  }
  function create(map){
    return {margin:map.margin,trees:map.timber.map(([x,z])=>({x,z})),rocks:map.perches.map(([x,z])=>({x,z})),logs:[],tracks:[],revision:0}
  }
  // Static cover is rebuilt from the run, including on a guest or after load.
  function sync(c,w){
    const g=c?.grove;
    if(!g||!w?.groveCells||w.groveRevision===g.revision)return;
    // Old runs have only two trees and may contain the former fallen rack.
    for(const [x,z] of w.map.timber.slice(g.trees.length))g.trees.push({x,z});
    delete g.crown;
    w.groveRevision=g.revision;
    const cells=w.groveCells;
    cells.clear();
    for(const t of g.trees)if(!t.down)cells.add(t.x+t.z*w.map.w);
    for(const block of g.logs)for(const i of block.cells)cells.add(i)
  }
  function solidify(c,e,env,party,block,spread){
    const cells=new Set();
    for(let i=-spread;i<=spread;i+=.25){
      const p=at(block,block.d,0,i);
      p.x=Math.round(p.x);p.z=Math.round(p.z);
      if([e,...party,...c.enemies].some(a=>dist(a,p)<1.35)||dist(p,env.building?.exit||e)<2.4||env.solid(p.x,p.z))continue;
      cells.add(p.x+p.z*c.w)
    }
    block.cells=[...cells];c.grove.revision++;sync(c,env.building)
  }
  function walkable(env,a,r=.63){
    for(const x of [-r,0,r])for(const z of [-r,0,r])if(env.solid(a.x+x,a.z+z))return false;
    return true
  }
  function land(env,p,fallback){
    if(walkable(env,p))return point(p);
    for(let r=1;r<=6;r++)for(let j=0;j<16;j++){
      const u=at(p,{x:sin(j*PI/8),z:cos(j*PI/8)},r);
      if(walkable(env,u))return u
    }
    return point(fallback)
  }
  function face(e,d){e.dx=d.x;e.dz=d.z}
  function start(c,e,env,target,skill){
    if(skill==='gore'&&e.enraged)skill='lash';
    const g=c.grove,d=dir(e,target),a=point(e),q={skill,t:0,a,d,hit:[]};
    if(skill==='wake')q.facing={x:e.dx,z:e.dz};
    if(skill==='timber'){
      const tree=g?.trees.findIndex(t=>!t.down);
      if(!(tree>=0))return start(c,e,env,target,'gore');
      q.tree=tree;q.root=point(g.trees[tree]);q.d=dir(q.root,target);
      q.b=land(env,at(q.root,q.d,-1.85),a);
      q.grip=dir(q.b,q.root);q.d=q.grip
    }
    if(skill==='plow'){
      let length=0;
      for(let i=.2;i<=min(15,dist(e,target)+3);i+=.2){
        if(!walkable(env,at(a,d,i)))break;
        length=i
      }
      q.length=length;q.b=at(a,d,length);q.throw=0;
      for(let i=.2;i<=4;i+=.2){
        const p=at(q.b,d,i);
        if(env.solid(p.x,p.z))break;
        q.throw=i
      }
    }
    if(skill==='hunt'){
      const rocks=g?.rocks||[],center=e.anchor;
      q.places=rocks.length?rocks.map(point):[-1,1,0].map((s,i)=>land(env,at(center,d,i===2?-5:-2,s*6),a));
      q.from=a;q.leg=-1
    }
    e.seven=q;e.lastSkill=skill;e.alert=5;e.recovery=0;e.air=0;
    face(e,q.d)
  }
  // One clock drives hooves, spine, rack, tree, camera, sound and contacts.
  const timber={break:2.4,sweep:3.36,stop:4.18,release:5.12,land:6.08,settle:6.59};
  function effort(t){
    const phase=(a,b)=>ease((t-a)/(b-a));
    const pulse=(a,b,c)=>phase(a,b)*(1-phase(b,c));
    const hitch=pulse(1.27,1.53,1.85);
    const strain=phase(1.84,2.32)*(1-phase(2.4,2.67));
    const tremble=strain*sin(49*t);
    const crouch=pulse(.64,.87,1.1)+phase(.92,1.25)*(1-phase(2.38,2.68))-.39*hitch;
    const rear=pulse(2.36,2.77,3.31),sweep=pulse(3.26,3.8,4.24);
    const coil=pulse(4.07,4.76,5.09),cast=pulse(4.79,5.115,5.5);
    const land=pulse(5.21,5.51,6.29);
    const turn=-1.19*phase(2.71,3.36)+2.36*phase(3.36,4.18)-.58*phase(4.18,4.72)-.75*phase(4.72,5.25)+.16*phase(5.25,5.86);
    const drive=-.16*hitch-.21*strain-.28*rear+.28*sweep-.46*coil+.53*cast+.42*land;
    return {hitch,strain,tremble,crouch,rear,sweep,coil,cast,land,turn,drive}
  }
  function timberPose(q,t=q.t){
    const f=effort(t),grip=q.grip||q.d;
    const diff=atan2(q.d.x*grip.z-q.d.z*grip.x,q.d.x*grip.x+q.d.z*grip.z);
    const angle=atan2(grip.x,grip.z)+diff*ease((t-timber.break)/.89)+f.turn;
    const d={x:sin(angle),z:cos(angle)};
    return {...f,d,p:at(q.b,d,f.drive)}
  }
  function logPose(q){
    const t=q.t,held=timberPose(q,min(t,timber.release));
    const {hitch,strain,tremble,rear,sweep,coil,cast}=held;
    const lift=ease((t-timber.break)/.76);
    const fly=clamp((t-timber.release)/(timber.land-timber.release));
    const settle=clamp((t-timber.land)/(timber.settle-timber.land));
    const bounce=abs(sin(settle*2*PI))*(1-settle)**2;
    const yaw=atan2(held.d.x,held.d.z)+fly*(.26*(1-fly)-held.turn);
    const d=fly===1?q.d:{x:sin(yaw),z:cos(yaw)};
    // The first wrench fails. Pivot around the buried base until it breaks.
    const lean=.086*hitch+.115*strain+.012*tremble;
    const tilt=lean*(1-lift)+lift*(1.35+.095*sweep+.12*coil-.2*cast);
    const pitch=tilt*(1-fly)+1.355*fly+.29*sin(PI*fly)+.06*bounce;
    const side=sin(pitch),up=cos(pitch);
    const loose=ease((t-timber.break)/.41);
    const grip=at(held.p,held.d,1.53-.48*rear+.38*sweep-.32*coil+.24*cast);
    const carried=at(grip,d,0,side*.83);
    const base=mix(at(q.root,d,0,4.6*side),carried,loose);
    const y0=4.6*up*(1-loose)+(2.83+1.24*rear-1.05*sweep-.83*coil+.96*cast+.83*up)*loose;
    const p=mix(base,q.end||base,fly);
    const y=y0*(1-fly)+1.31*fly+10.8*fly*(1-fly)+.56*bounce;
    const roll=.33*lift+.24*rear-.21*coil+fly*PI*2+.22*bounce;
    return {p,d,y,side,up,roll,fly}
  }
  function fallen(log){
    return {p:log,d:log.d,y:1.31,side:sin(1.355),up:cos(1.355),roll:.33,fly:1}
  }
  function dropTree(c,e,env,party){
    const q=e.seven,g=c.grove;
    if(!g||q?.skill!=='timber'||q.t<timber.break||g.logs.some(l=>l.tree===q.tree))return;
    const m=logPose(q),flight=q.t>=timber.release;
    const log={...(flight?q.end:m.p),d:flight?q.d:m.d,tree:q.tree};
    if(q.t<timber.land){
      // A killing blow releases the load where it is. The abandoned tree
      // settles without hitting anyone and persists like the other logs.
      log.drop={pose:m,at:c.clock}
    }
    g.logs.push(log);solidify(c,e,env,party,log,4.6)
  }
  function segments(p,d,len){
    return [at(p,d,0,-len),at(p,d,0,len)]
  }
  function gap(a,b,p){
    const u=b.x-a.x,v=b.z-a.z;
    return dist(p,mix(a,b,clamp(((p.x-a.x)*u+(p.z-a.z)*v)/(u*u+v*v||1))))
  }
  // Shared pose for the skull, tether, warning and swept contact.
  const swing={start:1.16,end:1.96,angle:1.96,reach:7.65};
  function antlers(q,t=q?.t||0){
    const phase=(a,b)=>ease((t-a)/(b-a)),pulse=(a,b,c)=>phase(a,b)*(1-phase(b,c));
    const k=q?.skill;
    if(k==='gore'){
      const load=pulse(0,.52,.88),lift=pulse(.65,.98,1.62);
      return {low:load,rear:.61*lift,turn:-.73*load+.69*lift,drive:4.4*pulse(.46,.73,1.42)-1.5*load}
    }
    if(k==='shed'){
      const wrench=pulse(.04,.42,.76)+pulse(.67,1.06,1.29),snap=pulse(1.08,1.36,1.95);
      const jerk=pulse(1.49,1.91,2.48),haul=pulse(2.08,2.61,3.36);
      const strain=phase(.6,1.18)*(1-phase(1.36,1.62));
      return {low:wrench+.88*jerk,rear:.88*snap+.59*haul,turn:.34*wrench-.48*snap+.23*jerk+.08*sin(t*51)*strain,
        grow:phase(.38,1.32),split:phase(1.22,1.59),free:phase(1.24,1.98)*(1-phase(2.24,3.32)),
        angle:.24-.39*haul,reach:3.2+1.13*jerk,height:2.42+21*(1-jerk)+4*haul,pitch:-1.52*jerk,roll:.18*snap-.11*jerk}
    }
    if(k==='lash'){
      const {start,end,angle,reach}=swing;
      // The neck leads. The tether takes up the slack, snaps across the
      // front, then pulls back only after the tines have overshot the head.
      const load=phase(0,.81),cast=phase(1.03,1.52),follow=1-phase(2.08,3.18);
      const u=clamp((t-start)/(end-start)),trail=.28*ease(u)+.72*ease((u-.27)/.46);
      const reel=phase(end+.09,2.94),strain=pulse(.78,1.13,1.41);
      return {low:(.82*load+.19*strain)*follow,rear:.37*pulse(2.12,2.61,3.22),
        turn:(-1.19*load+2.38*cast-.09*strain+.17*pulse(1.37,1.58,1.89))*follow,
        free:phase(.32,start)*(1-phase(2.18,3.16)),angle:angle*(-phase(.12,1.05)+2*trail)*(1-.68*reel),
        reach:reach-3.8*reel,height:2.9+9*(1-load)+14*reel,pitch:-1.52+.9*reel,roll:-.18+.36*trail}
    }
    return {}
  }
  function arcPoint(q,angle,r){
    return at(q.a,q.d,cos(angle)*r,sin(angle)*r)
  }
  function step(c,e,env,party,dt,hit,clear){
    if(!party.length)return;
    const g=c.grove,goal=party.reduce((a,b)=>dist(e,a)<dist(e,b)?a:b);
    if(e.seven&&!Object.hasOwn(span,e.seven.skill)){e.seven=null;e.air=0}
    // Queue crossed thresholds even during other attacks. A consumed tree
    // records its own use across saves, healing and party size changes.
    if(g){
      const hp=e.hp*10;
      const due=hp<=e.maxHp?3:hp<=4*e.maxHp?2:hp<=7*e.maxHp?1:0;
      g.timberDue=max(g.timberDue||0,due)
    }
    if(!e.alert){
      if(dist(e,goal)>12&&e.hp===e.maxHp)return;
      start(c,e,env,goal,'wake')
    }
    if(!e.seven){
      if((e.recovery=max(0,(e.recovery||0)-dt))>0)return;
      if(g?.coat){
        start(c,e,env,{x:g.margin+11,z:g.margin+6},'coat')
      }else if(!e.enraged&&e.hp<=e.maxHp/2)start(c,e,env,goal,'shed');
      else if(g&&e.lastSkill!=='timber'&&g.trees.some((t,i)=>i<g.timberDue&&!t.down)){
        start(c,e,env,goal,'timber')
      }else{
        const i=e.pattern||0,near=dist(e,goal)<(e.enraged?9.8:3.65);
        const melee=e.lastSkill==='gore'||e.lastSkill==='lash';
        let skill=near&&!melee?'gore':i%2?'hunt':'plow';
        if(skill!=='gore')e.pattern=i+1;
        if(skill==='plow'&&!clear(e,goal,env.solid,.45))skill='hunt';
        start(c,e,env,goal,skill)
      }
    }
    const q=e.seven,{skill,a,d}=q,prev=q.t;
    const t=q.t=min(span[skill],q.t+dt*(e.enraged&&skill!=='shed'?1.12:1));
    const cross=time=>prev<time&&t>=time;
    const cue=name=>{
      env.sound(name);
      if(env.partner)c.fx.push({type:'hoof',x:e.x,z:e.z,at:c.clock,source:e.id,age:0,life:.32,cue:name})
    };
    const sound=(time,name)=>{if(cross(time))cue(name)};
    const place=(p,y=0)=>{
      const s=dist(e,p);e.stride+=s*2.3;e.moving=s>.005;e.x=p.x;e.z=p.z;e.air=max(0,y)
    };
    function impact(key,damage,inside,from=e){
      party.forEach((p,i)=>{
        const id=key+':'+(p===env.player?'p':p===env.partner?.player?'b':i);
        if(p.hp<=0||q.hit.includes(id)||!inside(p)||!clear(from,p,env.solid,.01))return;
        q.hit.push(id);hit(p,damage,from)
      })
    }
    if(skill==='wake'){
      sound(.71,'hoofKnock');
      const facing=mix(q.facing,d,ease(t/.83));
      face(e,dir({x:0,z:0},facing))
    }
    if(skill==='plow'){
      const s=ease((t-1.12)/1.16),trail=at(a,d,q.length*s);
      place(trail);
      sound(.82,'wreckHeavy');sound(1.13,'tideRumble');sound(2.32,'heavyHit');
      if(cross(.82))impact('hoof',19,p=>dist(e,p)<2.45);
      if(t>=1.12&&t<2.32){
        const line=segments(at(e,d,1),d,e.enraged?1.45:2.08);
        impact('plow',26,p=>gap(...line,p)<1.16)
      }
      if(t>=2.32&&t<2.94){
        const line=segments(at(e,d,q.throw*clamp((t-2.32)/.5)),d,2.15);
        impact('plow',26,p=>gap(...line,p)<1.2)
      }
      if(g&&cross(2.29)){g.tracks.push({a,d,length:q.length});if(g.tracks.length>8)g.tracks.shift()}
    }
    if(skill==='gore'){
      sound(.37,'hoofKnock');sound(.64,'heavyHit');
      if(t>=.59&&prev<.88){
        const line=segments(at(a,d,2.27),d,1.98);
        impact('gore',21,p=>gap(...line,p)<1.43||dist(a,p)<2&&dist(p,at(a,d,1))<1.67)
      }
    }
    if(skill==='lash'){
      const {start,end,reach}=swing;
      sound(.53,'woodStrain');sound(start+.19,'logCast');sound(end,'wreckHeavy');
      // Sample between frames so a tine cannot skip a player at low FPS.
      if(t>=start&&prev<end){
        const a0=antlers(q,max(prev,start)).angle,a1=antlers(q,min(t,end)).angle;
        const steps=max(1,Math.ceil((a1-a0)*16));
        for(let i=0;i<=steps;i++){
          const angle=a0+(a1-a0)*i/steps;
          const root=arcPoint(q,angle,reach),tip=arcPoint(q,angle,reach+2.15);
          const line=segments(tip,dir(a,root),2.72);
          impact('lash',28,p=>gap(arcPoint(q,angle,.95),tip,p)<.91||gap(...line,p)<.91)
        }
      }
    }
    if(skill==='hunt'){
      const period=1.77,leg=min(2,Math.floor(t/period));
      const u=(t-leg*period)/period;
      if(leg!==q.leg){
        if(q.b)place(q.b);
        q.from=point(e);q.leg=leg;
        const angle=atan2(goal.x-e.anchor.x,goal.z-e.anchor.z)+leg*2.32+1.54;
        const edge=at(e.anchor,{x:sin(angle),z:cos(angle)},10);
        const options=q.places.filter(p=>dist(p,e)>3).sort((a,b)=>dist(a,edge)-dist(b,edge));
        q.rock=options[0]||q.places[0];
        q.via=land(env,at(q.rock,dir(q.rock,e.anchor),1.55),e.anchor);
        q.b=null
      }
      const aim=.39,launch=.64;
      if(u>=aim&&!q.b){
        cue('leafRush');
        q.b=land(env,leg<2?at(goal,dir(q.via,goal),2.6):goal,e.anchor);
        q.d=dir(q.via,q.b);q.hit=[]
      }
      if(u<aim){
        face(e,dir(q.from,q.via));place(mix(q.from,q.via,ease(u/aim)),1.45*sin(PI*u/aim))
      }else{
        if(q.b)face(e,q.d);
        const v=clamp((u-launch)/(.94-launch)),from=q.via;
        const h=4*v*(1-v)*(leg===2?4.6:1.4);
        place(mix(from,q.b||from,v),h);
        if(v>.12&&v<1&&h<1.72)impact('rush',18,p=>dist(p,e)<2.1);
        if(q.b&&u>=.94&&prev<(leg+.94)*period){
          cue(leg===2?'wreckHeavy':'rollLand');
          if(leg===2)impact('rush',23,p=>dist(q.b,p)<2.3,q.b)
        }
      }
    }
    if(skill==='timber'){
      const leap=clamp(t/.81);
      if(cross(timber.break)){
        g.trees[q.tree].down=true;g.revision++;sync(c,env.building);cue('antlerSnap');
        q.end=land(env,at(q.b,dir(q.b,goal),min(9,max(4,dist(q.b,goal)))),q.root);
        q.d=dir(q.b,q.end)
      }
      const f=timberPose(q);
      place(mix(a,f.p,ease(leap)),3.35*sin(PI*leap));
      face(e,t<.56?dir(a,q.b):f.d);
      sound(.81,'rollLand');sound(1.26,'woodStrain');sound(1.93,'woodStrain');
      sound(timber.sweep,'leafRush');sound(4.71,'heavyHit');sound(timber.release,'logCast');
      sound(timber.land,'wreckHeavy');sound(6.3,'rollLand');
      if(t>=timber.sweep&&t<timber.stop||cross(timber.land)){
        const m=logPose(q),line=segments(m.p,m.d,4.6*m.side);
        impact(t<timber.stop?'sweep':'throw',24,p=>gap(...line,p)<1.18,m.fly?m.p:e)
      }
      if(cross(timber.land))dropTree(c,e,env,party)
    }
    if(skill==='shed'){
      sound(.42,'hoofKnock');sound(.87,'woodStrain');
      sound(1.24,'antlerSnap');if(t>=1.24)e.enraged=true
      sound(1.91,'heavyHit');sound(2.26,'woodStrain')
    }
    if(t>=span[skill]){
      if(skill==='coat')g.coat=false;
      if(skill==='shed')return start(c,e,env,goal,'lash');
      e.air=0;e.seven=null;e.recovery=skill==='wake'?.25:skill==='gore'?.58:1.15;
      if(!walkable(env,e,.38))Object.assign(e,land(env,e,e.anchor))
    }
  }
  return {hints,span,swing,antlers,arcPoint,dropTree,timber,timberPose,fallen,flinch,land,create,sync,start,step,at,dir,logPose,clamp,ease,mix,segments}
})();
