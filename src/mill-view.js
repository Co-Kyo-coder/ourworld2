// The western landmark is built from the farm's actual tower. Its timber
// frame and the living rotor share the world-space height buffer with actors.
window.MillView=(()=>{
  'use strict';
  const {PI,sin,cos,abs,hypot,min,max}=Math,{at,clamp,ease}=Seven;
  const {pix,shade,hash}=Iso,TAU=2*PI;
  const {wing,cuts,passes,roots,burst}=Mill;
  const iron=0x4c4245,oak=0x864029,cedar=0xc57a42,dark=0x422631,linen=0xffedbe;
  const blood=0xb72c36,vein=0x731932,flesh=0xf06049,gold=0xffbc49;
  const add=(p,d,s=1)=>({x:p.x+s*d.x,y:p.y+s*d.y,z:p.z+s*d.z});
  const sub=(p,b)=>add(p,b,-1);
  const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
  const norm=p=>{const r=hypot(p.x,p.y,p.z)||1;return {x:p.x/r,y:p.y/r,z:p.z/r}};
  const mix=(p,b,s)=>add(p,sub(b,p),s);
  const up={x:0,y:1,z:0};
  let tower;
  function compile(){
    const faces=[];
    const face=(ps,c)=>faces.push({ps,c});
    Buildings.make('prop:windmill:0:tower',{face,box(x,y,z,w,h,d,c){
      const a=[];
      for(const i of [-1,1])for(const j of [0,1])for(const k of [-1,1])a.push([x+i*w/2,y+j*h,z+k*d/2]);
      for(const f of [[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]])face(f.map(i=>a[i]),c)
    }});
    return faces
  }
  function state(c,e){
    const fall=c.mill?.fall;
    if(!fall)return Mill.pose(e,c.clock);
    const t=clamp((c.clock-fall.at)/1.68),u=ease(t),m=fall.pose;
    return {...m,fall:u,spin:m.spin+.65*u,tilt:m.tilt+(PI/2-m.tilt)*u,twist:m.twist*(1-u),
      stretch:m.stretch*(1-u),fold:m.origin?m.fold*(1-u):0,length:0,
      center:Seven.mix(m.center,at(e,m.d,4.3),u),y:m.y*(1-u)+.28*u+sin(PI*u)*2}
  }
  function mesh(c,e,point,buf,quiet,base,heightAt=()=>base){
    const m=state(c,e),time=c.clock,q=e.mill,t=q?.t||0,dead=m.fall||0;
    const live=m.awake*(1-dead),open=m.open*live,beat=quiet?0:m.beat*live;
    const sway=quiet?0:live*.028*sin(time*4),d=m.d;
    const v=p=>point(p.x,base+max(.025,p.y),p.z);
    const ink=(color,k)=>pix(shade(color,k+(e.hurt||0)*.22));
    function face(ps,c,k=1){
      buf.face(ps.map(v),ink(c,k))
    }
    // Square beams and tapered, faceted tissue. The end rings are in a
    // common plane normal to the segment, including during the axle turn.
    function rod(a,b,r,c,end=r,n=4){
      const delta=sub(b,a);
      if(r<.008||hypot(delta.x,delta.y,delta.z)<.01)return;
      const axis=norm(delta),u=norm(cross(axis,abs(axis.y)>.98?{x:1,y:0,z:0}:up)),w=cross(axis,u);
      const lo=[],hi=[];
      for(let i=0;i<n;i++){
        const k=TAU*(i+.5)/n,dir=add({x:u.x*sin(k),y:u.y*sin(k),z:u.z*sin(k)},w,cos(k));
        lo.push(v(add(a,dir,r)));hi.push(v(add(b,dir,end)))
      }
      for(let j=0;j<n;j++){
        const i=(j+1)%n;
        buf.face([lo[j],hi[j],hi[i],lo[i]],ink(c,.85+.23*cos(TAU*j/n)))
      }
      buf.face(hi,ink(c,1.04));buf.face(lo,ink(c,.78))
    }
    function cord(a,b,bend,r,c,steps=7){
      let p=a;
      for(let i=1;i<=steps;i++){
        const u=i/steps,next=add(mix(a,b,u),bend,4*u*(1-u)),width=r*(.78+.22*cos(u*11-time*4));
        rod(p,next,width,c,width*.93,5);p=next
      }
    }
    const local=(x,y,z)=>({...at(e,d,z,x),y});
    const grow=1+.64*live,top=4+3.05*live;
    const body=(x,y,z)=>{
      const k=clamp((y-1.5)/2.2);
      return {x:e.x+x*(1+.18*live*k)+sway*k,y:y<3.6?y*grow:3.6*grow+(y-3.6)*(1+.48*live),z:e.z+z*(1+.18*live*k)}
    };
    tower??=compile();
    const [lx,lz]=Iso.world(-.35,.24);
    for(const f of tower){
      const ps=f.ps.map(p=>body(...p));
      const n=norm(cross(sub(ps[1],ps[0]),sub(ps[2],ps[0])));
      face(ps,f.c,.84+.22*abs(n.y)+lx*n.x+lz*n.z)
    }
    const root=local(0,top-.25,.84),shaft={...m.center,y:m.y};
    if(live>.005){
      // Flesh forces its way through the oak hoops at the gallery.
      for(let i=0;i<9;i++){
        const a=i*TAU/9,x=sin(a),z=cos(a),s=1.23+sin(i*11)*.09;
        let p=local(x*1.56,.27,z*1.56);
        for(let j=1;j<=7;j++){
          const k=j/7,angle=a+.39*sin(k*4+i)+k*.6;
          const r=1.51-.31*k+.19*sin(k*8+i*5)*live;
          const next=local(sin(angle)*r,.27+(top-.65)*k*live,cos(angle)*r);
          rod(p,next,(.11+.12*open+.07*beat)*s*live,j%3?vein:blood,(.17+.095*open)*live);
          p=next
        }
      }
      for(let i=0;i<10;i++){
        const a=i*TAU/10,bulge=1.32+.18*sin(i*4+time*2)+.34*open;
        const p=local(sin(a)*bulge,top-1.27+sin(i*17)*.25,cos(a)*bulge);
        rod(p,add(p,up,1.18+.16*beat),(.49+.1*beat+.11*open)*live,i%2?blood:vein,.31*live,7);
        if(i%2)rod(add(p,up,.32),local(sin(a)*1.96,top+.38,cos(a)*1.96),.15*live,linen,.02)
      }
    }
    const axle=norm(sub(shaft,root));
    rod(root,add(root,axle,min(1.36,hypot(shaft.x-root.x,shaft.y-root.y,shaft.z-root.z))),.46,iron,.49,8);
    if(live>.01)for(let i=0;i<6;i++){
      const a=TAU*i/6,s=cos(a),l=sin(a);
      const from=local(s*.94,top-1.02+l*.9,1.18),to=add(shaft,{x:s*d.z,y:l,z:-s*d.x},.51);
      const bend={x:s*d.z*.56,y:-.4-1.23*m.twist+l*.69,z:-s*d.x*.56};
      cord(from,to,bend,(i%2?.19:.32)*live,i%2?flesh:vein)
    }
    // The buried runner remains attached to the footing. Only its growing
    // tip and the side roots at the target break through the topsoil.
    if(q?.burrows)for(let n=0;n<q.burrows.length;n++){
      const age=t-roots[n];
      if(age<0||age>=1.84)continue;
      const b=q.burrows[n],u=ease(age/.65),sink=1-ease((age-1.27)/.44);
      const ground=(p,h)=>({...p,y:heightAt(p.x,p.z)-base+h});
      const heave=ease((age-.42)/.32)*(1-ease((age-.76)/.21));
      const stem=(along,side,h)=>({...at(b,q.d,along,side),y:heightAt(b.x,b.z)-base+h});
      let last;
      for(let j=0;j<=17;j++){
        const f=j/17*u;
        const p=ground(buried(e,q,b,f),.07+.11*sin(f*29)+.59*Math.exp(-((u-f)**2)*61)*sink);
        if(j)rod(last,p,(.17+.06*sin(j*2))*sink,j%4?vein:flesh,.17*sink,5);
        last=p
      }
      const crack=ease((age-.39)/.31)*(1-ease((age-1.66)/.18));
      const erupt=ease((age-.72)/.12),settle=ease((age-.86)/.36);
      for(let j=0;j<10;j++){
        const a=j*TAU/10,r=(1.64+.49*sin(5*j))*crack;
        const out=(f,h)=>stem(r*f*sin(a),r*f*cos(a),h);
        const p=out(.48+.23*erupt,.18+.63*heave+(.84*erupt-.7*settle)*hash(j,n));
        const v=out(1,.08);
        rod(out(.1,.1),p,.35*r,j%2?0x795130:0x422535,.24*r,5);
        rod(p,v,.24*r,0xa66a3b,.08*r);
        rod(out(.13,.19),out(.46,.24),.18*r,vein,.1*r)
      }
      // Feed a full-size barbed stem through the soil. Each ring has a
      // fixed distance from the tip and is clipped as it crosses the lip.
      const punch=clamp((age-.735)/.245);
      const retract=clamp((age-1.29)/.41);
      const height=9.36*(1-(1-punch)**3)-1.06*ease((age-.975)/.17)
        +.6*ease((age-1.2)/.12)-9.1*retract**1.48;
      if(height<=.04)continue;
      const curl=ease((age-.89)/.25)*(1-ease((age-1.24)/.25));
      const side=n===1?-1:1;
      const spine=s=>{
        const y=max(0,height-s),a=y*.82+n*3.7-4*age;
        const hook=max(0,1-s/3.84)**2*curl;
        const bow=sin(y*.44)*(.65+.22*curl);
        return stem(.44*sin(a)*bow-2.18*hook,side*(.65*bow+1.47*hook+.081*y),
          y-2.72*hook)
      };
      const radius=s=>min(.95,.38+.065*s)*min(1,s/.98);
      for(let i=0;i<24;i++){
        const s=i*.4;if(s>=height)break;
        const end=min(height,s+.4);
        const p=spine(s),v=spine(end),r=radius(s),R=radius(end);
        const tone=i<3?linen:i%4?blood:vein;
        rod(v,p,R,tone,r,7);
        if(i<3)continue;
        for(const side of [-1,1]){
          const edge=(p,r)=>add(p,{x:q.d.z*side-.5*q.d.x,y:0,z:-q.d.x*side-.5*q.d.z},r*.83);
          rod(edge(p,r),edge(v,R),.11,side>0?flesh:vein,.09);
          if((i+(side>0?2:0))%4===1&&height-s>.36){
            const tip=add(edge(p,r),{x:q.d.z*side,y:-.85,z:-q.d.x*side},.69);
            tip.y=max(tip.y,heightAt(b.x,b.z)-base+.04);
            rod(edge(v,R),tip,.21,linen,.012,5)
          }
        }
      }
      if(!quiet){
        const dt=age-.75;
        for(let j=0;j<14;j++){
          const f=hash(n+7,j),a=j*2.4;
          const lift=dt*(16+f*19)-45*dt*dt;
          if(lift<=0)continue;
          const p=h=>stem((.8+h*.19)*sin(a),(.8+h*.19)*cos(a),h);
          rod(p(lift),p(max(.1,lift-2.6)),.012,j%2?0xffdd9b:0xd84524,.091)
        }
      }
    }
    if(m.coil>.01&&live>.05){
      const shut=ease((t-2.03)/.18),r=m.coil*live;
      for(let i=0;i<14;i++){
        const a=i*TAU/14,x=sin(a),y=cos(a);
        const jaw=(scale,z)=>local(x*scale*r,1.4+y*scale*r,z);
        rod(jaw(1.32,1.31),jaw(1.15-.29*shut,2.24),.39*r,i%3?vein:blood,.25*r,6);
        rod(jaw(1.1-.29*shut,2.2),jaw(.66-.61*shut,2.63),.164*r,linen,.016)
      }
    }
    if(m.length>.05){
      for(let pair=0;pair<2;pair++)for(const s of [-1,1]){
        let p;
        for(let i=0;i<=19;i++){
          const u=i/19,r=.21+.16*(1-u)+.05*cos(i*2-time*7);
          const next={...Mill.rope(e,m,s,u,pair),y:.47+.21*pair+.31*(1-u)+.18*sin(u*7+time*10)};
          if(p){
            rod(p,next,r,i%4?pair?0x8f1c35:blood:vein,r*1.11,6);
            if(i%3===0)rod(next,add(next,{x:-s*d.z,y:.6,z:s*d.x},.63),.12,linen,.01)
          }
          p=next
        }
        rod(p,add(p,up,1.24),.44,vein,.16,6);
        rod(add(p,up,1.23),add(p,{x:-s*d.z,y:1.84,z:s*d.x}),.18,linen,.012)
      }
    }
    // Red-tipped linen courses, tension strings, exposed ribs and brass rivets.
    const scale=.434+.566*m.awake;
    const blade=(i,r,w=0,h=0)=>Mill.sail(m,i,r*scale,(w-.63*m.fold*r/Mill.reach)*scale,h*scale);
    for(let i=0;i<4;i++){
      const p=(r,w=0,h=0)=>blade(i,r,w,h);
      if(m.fold>.01){
        // Separate ligaments keep each spar attached to the displaced hub.
        const hinge=p(.95),bend={x:0,y:.56*m.fold,z:0};
        cord(shaft,hinge,bend,.34*m.fold,blood,5);
        cord(add(shaft,up,.33),p(1.73,.1),bend,.12*m.fold,flesh,4)
      }
      rod(p(.22),p(6.28),.213*scale,dark,.14*scale);
      rod(p(.36,0,.157),p(6.24,0,.147),.087*scale,cedar,.063*scale);
      const width=r=>.56+.167*r;
      let last;
      for(let j=0;j<=8;j++){
        const r=1.19+j*.616,w=width(r);
        const cloth=(f)=>p(r,w*f,-.13*f+.14*sin(f*PI)+.075*sin(time*6+i+j)*f*live);
        const row=[cloth(0),cloth(.48),cloth(1)];
        if(last){
          for(let b=0;b<2;b++){
            const col=j===8?0xc13b31:j===7?0xe65332:j===2?0xf1b962:j%2?linen:0xf8dda5;
            const patch=[last[b],row[b],row[b+1],last[b+1]];
            if(live>.64&&b===1&&((i+j*3)%7===0||open>.5&&(j+i)%5===0))patch.pop();
            face(patch,col,b?.97:.86)
          }
          rod(last[2],row[2],.078*scale,oak);
          if(live>.02){
            const h=.13+.08*sin(j+i*8+time*3);
            rod(p(r-.64,.24,h),p(r,.21+.13*sin(j),.17),(.13+.06*open)*live,j%2?blood:vein);
            if(j%2)rod(p(r-.58,.21,.15),p(r,.72+.1*open,.15),.061*live,blood,.016)
          }
        }
        rod(p(r,-.07,.05),p(r,w+.06,-.08),.064*scale,oak);
        last=row
      }
      rod(p(1.19,0,.14),p(4.8,width(4.8),.08),.038*scale,cedar);
      if(open>.08)rod(p(5.2,.11,.15),p(6.62,-.43,.35),.15*open,linen,.016)
    }
    // Stretched tissue ties the four ends together as the wheel breaks free.
    const tension=sin(m.twist)*live;
    if(tension>.05){
      const rim=a=>Mill.sail({...m,spin:m.spin+a},0,6.12,0,0);
      for(let i=0;i<32;i++){
        const a=i*TAU/32,p=rim(a),end=rim(a+TAU/32);
        rod(p,end,tension*(i%4?.156:.26),i%3?blood:vein,tension*.17,5);
        if(!(i%2))rod(p,add(p,norm(sub(p,shaft)),.58*tension),.15*tension,linen,.014)
      }
    }
    if(q&&!quiet){
      // Sample the actual trailing edge in world space. The stroke narrows
      // over the last several poses and stays behind scenery and actors.
      function trail(a,b,heavy){
        if(t<a||t>b+.19)return;
        const end=min(t,b),start=max(a,end-(heavy?.093:.129));
        const past=Array.from({length:13},(_,j)=>Mill.pose(e,time,start+(end-start)*j/12));
        const fade=1-ease((t-b)/.19);
        for(let i=0;i<4;i++){
          for(const [r,width,height,color] of [[6.36,.81,.73,0xd53725],[6.38,.49,.79,0xffaa38],[6.42,.19,.83,0xfff7cf],[5.14,.13,.95,0xffdda1],[3.5,.09,.67,0xff7238]]){
            const edge=(j,side)=>{
              const u=j/12,f=past[j],point=Mill.sail(f,i,r-width*(side*u*fade+.52*(1-u)));
              return add(point,up,height*(heavy?1.36:1)+.48*(1-u))
            };
            for(let j=0;j<12;j++)face([edge(j,1),edge(j+1,1),edge(j+1,0),edge(j,0)],color)
          }
        }
      }
      if(q.skill==='wing'){
        trail(wing.start,wing.end,true);
        const load=ease((t-1.12)/.48)*(1-ease((t-wing.start)/.22));
        const flash=ease((t-.59)/.34)*(1-ease((t-wing.slam)/.16));
        for(let i=0;i<4;i++){
          const edge=(r,h)=>add(Mill.sail(m,i,r),up,h);
          const heat=max(load,flash);
          if(heat>.01){
            rod(edge(.89,.34),edge(6.36,.34),.19*heat,0xff6427,.08*heat);
            rod(edge(1.29,.42),edge(6.34,.42),.089*heat,0xfff1ac,.028*heat)
          }
          // A hot fault follows each impact, then crumbles away.
          const dt=t-wing.slam;
          if(dt>=0&&dt<.52){
            const slam=Mill.pose(e,time,wing.slam),f=1-ease(dt/.52);
            for(let j=1;j<15;j++){
              const pos=k=>add(Mill.sail(slam,i,k*.414),up,.19);
              const p=pos(j),v=pos(j+1),jag=hash(j,7*i);
              const kick=add(p,{x:sin(j*3),y:1.1+jag*2,z:cos(j*3)},f);
              rod(p,v,.19*f,0xff9b3c,.09*f);
              if(jag>.39)rod(p,kick,.127*f,0xffedaa,.009)
            }
          }
        }
      }
      if(q.skill==='reap')for(const [a,b] of cuts)trail(a,b,false)
    }
    // A contracting annulus with irregular teeth sits on the spindle.
    const hub=(x,y,z)=>Mill.sail({...m,spin:0,fold:0},1,y,-x,z);
    rod(hub(0,0,-.55),hub(0,0,.41),scale*1.17,iron,scale*1.12,12);
    rod(hub(0,0,.41),hub(0,0,.56),scale*.99,0xd05b2e,scale*.99,12);
    rod(hub(0,0,.56),hub(0,0,.67),scale*.74,live>.28?0x450f24:gold,scale*.72,12);
    for(let i=0;i<12;i++){
      const a=m.spin+i*TAU/12,x=sin(a),y=cos(a);
      const polar=(r,z)=>hub(x*r*scale,y*r*scale,z);
      rod(polar(.96,.5),polar(.96,.63),.086*scale,gold);
      if(live>.05){
        rod(polar(.77,.58),polar(.72+.07*beat,.82),(.26+.08*open)*live,i%2?vein:blood,.18*live,6);
        rod(polar(.62,.77),polar(.32+.11*sin(i*7)-.11*beat,.94),.118*live,linen,.012)
      }
    }
    if(live>.1)rod(hub(0,0,.7),hub(0,0,.85),(.18+.105*beat)*live,flesh,.14*live,8);
  }
  function buried(e,q,b,f){
    const p=Seven.mix(e,b,f);
    return at(p,q.d,0,.57*sin(11*f)*sin(PI*f))
  }
  function floor(ctx,c,e,project,quiet){
    const m=state(c,e),q=e.mill,k=q?.skill,t=q?.t||0;
    const base=project(e.x,e.z);
    function line(a,b,w,color,h=0){
      const [x,y]=project(a.x,a.z,h),[u,v]=project(b.x,b.z,h);
      const n=max(1,abs(x-u),abs(y-v));ctx.fillStyle=color;
      for(let i=0;i<=n;i+=max(1,w>>1))ctx.fillRect(Math.round(x+(u-x)*i/n-w/2),Math.round(y+(v-y)*i/n-w/2),w,w)
    }
    Iso.ellipse(ctx,...base,44,22,'#33192a65');
    for(let i=0;i<4;i++){
      const shadow=p=>({x:p.x+.13*p.y,z:p.z+.09*p.y});
      line(shadow({...m.center,y:m.y}),shadow(Mill.sail(m,i,6.15)),8,'#31192a1f')
    }
    if(!q)return;
    const d=q.d,guide=(a,b)=>{line(a,b,3,'#771f29be');line(a,b,1,'#ffce78')};
    if(k==='wing'){
      if(t<wing.slam){
        const target=Mill.pose(e,c.clock,wing.slam);
        for(let i=0;i<4;i++){
          const tip=Mill.sail(target,i,Mill.reach),axis=Seven.dir(e,tip);
          for(const s of [-1,1])guide(at(e,axis,1.52,s*1.38),at(e,axis,wing.radius,s*1.38));
          line(at(e,axis,1.52),at(e,axis,1.52+11.08*ease(t/wing.slam)),5,'#ee632cab')
        }
      }else if(t<wing.start){
        const u=ease((t-1.06)/.59);
        for(let j=0;j<76;j++){
          const a=j*TAU/76;
          const edge=(v,r)=>at(e,d,r*sin(v),r*cos(v));
          if(j%4!==3)guide(edge(a,wing.radius),edge(a+.083,wing.radius));
          if(j%19<13*u)line(edge(a,wing.radius-.42),edge(a+.083,wing.radius-.42),3,'#ffed94')
        }
      }
    }
    if(k==='roll'&&t<3.58){
      const aim=Mill.pose(e,c.clock,t>=2.02?2.39:.77).d;
      for(const s of [-1,1])guide(at(e,aim,1.65,s*1.38),at(e,aim,16.4,s*1.38))
    }
    if(k==='root'&&q.burrows)q.burrows.forEach((b,n)=>{
      const age=t-roots[n],u=ease(age/.65);
      if(age<0)return;
      if(age<burst)for(let i=0;i<28;i++){
        const edge=(j,r)=>at(b,d,r*sin(j*PI/14),r*cos(j*PI/14));
        if(i%4!==3)guide(edge(i,2.16),edge(i+1,2.16));
        const p=buried(e,q,b,u*i/28),r=buried(e,q,b,u*(i+1)/28);
        line(p,r,7,'#48202b80');line(p,r,3,'#ff974b');
        if(i%4===0)line(edge(i,2.16),edge(i,2.16-1.65*u),2,'#742736')
      }
      if(quiet)return;
      for(let j=0;j<42;j++){
        const a=j*2.41+3*n,f=hash(j,6),v=(age-.751-.086*f)/(.41+f*.39);
        if(v<0||v>1)continue;
        const radius=.63+v*(1.76+f*2.52);
        const p=at(b,d,radius*sin(a),radius*cos(a));
        const [x,y]=project(p.x,p.z,v*(1-v)*(7+16*hash(j,1)));
        const size=2+5*hash(j,3);
        ctx.fillStyle='#513026';ctx.fillRect(x,y,size,size*.84);
        ctx.fillStyle=j%2?'#d39146':'#8b4935';ctx.fillRect(x,y-1,size-1,size*.43)
      }
      for(const start of [.764,1.58]){
        const v=(age-start)/.27;if(v<=0||v>=1)continue;
        const r=start>1?2.32*(1-v):.68+3.6*v;
        for(let j=0;j<27;j++){
          const arc=i=>at(b,d,r*sin(i*TAU/27),r*cos(i*TAU/27));
          if(j%4!==2)line(arc(j),arc(j+.92),1+Math.round(3*(1-v)),v<.42?'#fff3bb':'#dd9346aa',.12)
        }
      }
    });
    if(k==='reap'&&t<2.15){
      const center=at(e,d,max(m.z,5.26));
      for(let i=0;i<64;i++){
        if(i%4===3)continue;
        const edge=j=>at(center,d,7*sin(j*PI/32),7*cos(j*PI/32));
        guide(edge(i),edge(i+1))
      }
    }
    if(k==='winch'&&t<1.59){
      const shape={...m,d,length:14.3};
      for(let j=0;j<2;j++)for(const s of [-1,1])for(let i=0;i<14;i++)
        guide(Mill.rope(e,shape,s,i/14,j),Mill.rope(e,shape,s,(i+1)/14,j))
    }
    if(quiet)return;
    if(k==='wing'||k==='roll'||k==='reap'||k==='winch')for(let i=0;i<88;i++){
      const u=hash(i,9),s=i%2?1:-1;
      const [start,end]=k==='wing'?i<48?[wing.slam,wing.slam+.06]:[wing.start,wing.end]:
        k==='roll'?passes[i%4]:k==='winch'?[1.42,2.22]:cuts[i%2];
      const when=start+(end-start)*u,v=(t-when)/.41;
      if(v<0||v>1)continue;
      const a=Mill.pose(e,c.clock,when);
      const p=k==='reap'?Mill.sail(a,i%4,5.98):k==='wing'?Mill.sail(a,i%4,i<48?1.8+4.3*u:6.1):
        k==='winch'?Mill.rope(e,a,s,.81,i%3?1:0):a.center;
      const b=at(p,a.d,v*(u-.5)*4,s*v*(1+2.14*hash(i,5)));
      const [x,y]=project(b.x,b.z,v*(1-v)*(2+8*hash(i,14)));
      ctx.fillStyle=['#cf8140','#fff2b6','#80422a','#e95527'][i%4];
      ctx.fillRect(x,y,7-4*v,4-v)
    }
  }
  const strikes={root:roots.map(d=>d+burst),wake:[1.55,2.54],wing:[wing.slam,wing.start+.1],
    winch:[.74,2.21],split:[1.2],roll:passes.map(p=>p[1]),reap:[.86,1.65]};
  function quake(q){
    if(!q)return 0;
    let h=0;
    for(const when of strikes[q.skill]||[]){
      const dt=q.t-when;
      if(dt>=0&&dt<.36)h+=cos(dt*59)*(1-dt/.36)**2*(q.skill==='wing'?11:q.skill==='root'?8:5)
    }
    return h
  }
  return {floor,mesh,quake}
})();
