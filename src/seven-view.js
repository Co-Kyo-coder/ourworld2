// All particles are sampled from the action clock. No frame-local random
// state, even when turning the camera, pausing or watching a remote player.
window.SevenView=(()=>{
  'use strict';
  const {sin,cos,PI,abs,round:R,hypot,min,max}=Math;
  const {hash,ellipse}=Iso;
  const gold=['#d5531e','#ff9d24','#fecb3c','#fff08b','#e7781c','#ffdd63'];
  const soil=['#502f25','#78442e','#915430','#bb7641','#dbad67'];
  function quake(q){
    if(!q)return 0;
    const times={plow:[.82,2.32],timber:[.81,1.58,2.4,5.49,6.08],hunt:[1.72,3.49,5.26],gore:[.76],lash:[1.96],shed:[.42,1.24,1.91]};
    let kick=0;
    for(const t of times[q.skill]||[]){
      const a=q.t-t;
      if(a>=0&&a<.35)kick+=cos(a*58)*(1-a/.35)**2*(q.skill==='shed'&&t<2?3:6)
    }
    return kick
  }
  const {at,clamp,ease,timber,logPose,fallen}=Seven;
  const north={x:0,z:1};
  // All stages of a tree, from rooted through settled, share the vertices
  // and original bark/foliage colours. No side-view replacement sprite.
  let larch,shingles;
  function compileTree(){
    const vertices=[],faces=[],ids=new Map();
    function id(v){
      const key=v.join(',');
      if(!ids.has(key))ids.set(key,vertices.push([v[0]*1.96,v[1]*2.63-4.6,v[2]*1.96])-1);
      return ids.get(key)
    }
    Nature.mesh('tree:larch:2',(p,col)=>{
      const indices=p.map(id),[a,b,c]=indices.map(i=>vertices[i]);
      const u=a.map((x,i)=>x-b[i]),v=c.map((x,i)=>x-b[i]);
      const x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0];
      const length=hypot(x,y,z)||1;
      faces.push({indices,col,x:x/length,y:y/length,z:z/length,bark:a[1]<-1.2})
    },{roots:false});
    return {vertices,faces}
  }
  function trees(c,e,quiet,draw){
    const g=c.grove,q=e?.seven;
    const moving=q?.skill==='timber'&&q.t<timber.settle;
    for(const [i,p] of g.trees.entries()){
      if(moving&&q.tree===i){
        draw(logPose(q),quiet?0:.033*Seven.timberPose(q).tremble);
      }else if(!p.down){
        draw({p,d:north,y:4.6,side:0,up:1,roll:0},quiet?0:.012*sin(c.clock*2+i)+quake(q)*.005)
      }else{
        const l=g.logs.find((log,index)=>(log.tree??index)===i);
        if(l)settled(l)
      }
    }
    function settled(l){
      const m=fallen(l);
      if(l.drop&&c.clock-l.drop.at<.54){
        const from=l.drop.pose,t=clamp((c.clock-l.drop.at)/.54);
        const tilt=Math.acos(from.up)*(1-t)+1.355*t;
        m.side=sin(tilt);m.up=cos(tilt);
        m.p=Seven.mix(from.p,l,t);
        m.y=max(4.6*m.up,from.y+(m.y-from.y)*t*t);
        m.roll+=Math.sin(from.roll-m.roll)*(1-t)
      }
      draw(m,0)
    }
  }
  function antlerLight(q,quiet,strip){
    const lash=q.skill==='lash',start=lash?Seven.swing.start:.54,end=lash?Seven.swing.end:.94;
    const duration=lash?.235:.175,head=min(q.t,end),tail=max(start,q.t-duration);
    if(tail>=head)return;
    const speed=lash?ease((q.t-start)/.29)*(1-ease((q.t-end+.15)/.26)):1;
    const fade=ease((q.t-start)/.09)*(1-ease((q.t-end)/duration));
    for(const side of [-1,1]){
      const path=[],count=lash?36:16;
      for(let i=0;i<=count;i++){
        const f=i/count,p=Machines.tineTip(q,tail+f*(head-tail),side);
        p.r=(lash?.075+.23*speed:.185)*Math.sqrt(sin(PI*f))*fade;
        path.push(p)
      }
      strip(path,fade*(lash?.44+.56*speed:1)*(side===1?1:.65),quiet,()=>true)
    }
  }
  function mesh(c,e,point,buf,quiet,sight,project,strip){
    const g=c.grove,q=e?.seven;
    const visible=a=>!sight||sight.visible(a);
    // Coordinates supplied to the shared mesh buffer include true elevation.
    function tree({p,d,y,side,up,roll},sway){
      if(!visible(p)&&!side)return;
      larch??=compileTree();
      const a=roll+Math.atan2(d.x,d.z)*up,co=cos(a),si=sin(a);
      const vertex=larch.vertices.map(([x,h,z])=>{
        const u=x*co-z*si,v=z*co+x*si;
        const l=side*h+up*u+sway*max(0,h);
        return point(p.x+d.z*l+d.x*v,max(.015,y+h*up-u*side),p.z-d.x*l+d.z*v)
      });
      const [sx,sz]=Iso.world(-.18,.12);
      const l=sx*d.z-sz*d.x,f=sx*d.x+sz*d.z;
      const nx=(l*up-.26*side)*co+f*si,ny=l*side+.26*up,nz=f*co-(l*up-.26*side)*si;
      for(const face of larch.faces){
        const k=.85+face.x*nx+face.y*ny+face.z*nz;
        const color=delta=>Iso.pix(Iso.shade(face.col,k+delta,max(0,1-k)*19));
        const base=color(0),light=color(.14),dark=color(-.09);
        const ink=face.bark?base:(x,y)=>{
          const n=.65*hash(x>>2,y>>2,25)+.35*hash(x>>1,y>>1,17);
          return n<.25?dark:n>.75?light:base
        };
        buf.face(face.indices.map(i=>vertex[i]),ink)
      }
    }
    trees(c,e,quiet,tree);
    if(strip&&(q?.skill==='gore'||q?.skill==='lash')&&visible(e))antlerLight(q,quiet,strip);
    function box(project,x,y,z,w,h,d,color){
      const corners=[];
      for(const j of [0,h])for(const i of [-w/2,w/2])for(const k of [-d/2,d/2])
        corners.push(project(x+i,y+j,z+k));
      const side=(a,b,c,d,shade)=>buf.face([corners[a],corners[b],corners[c],corners[d]],Iso.pix(Iso.shade(color,shade)),true);
      side(0,1,3,2,.6);side(4,5,7,6,1.06);
      side(0,1,5,4,.75);side(2,3,7,6,.94);
      side(0,2,6,4,.68);side(1,3,7,5,.86)
    }
    // Broken sod follows the rack, then travels in a short ballistic arc.
    if(q?.skill==='plow'&&q.t>1.1&&q.t<2.99){
      const v=clamp((q.t-2.32)/.64);
      for(let i=0;i<(quiet?18:64);i++){
        const k=(hash(i,66)+q.t*2)%1,s=i%2?1:-1;
        const p=at(e,q.d,1.8+v*q.throw-k*(1-v)*2.6,s*(.65+1.12*hash(i,55)+k));
        const h=sin(k*PI)*1.81*(1-v)+4*v*(1-v)*3;
        const r=.095+.24*hash(i,23),a=i+q.t*7;
        const chunk=(x,y,z)=>point(p.x+x*cos(a)-y*sin(a),max(.01,h+x*sin(a)+y*cos(a)),p.z+z);
        box(chunk,0,0,0,i%7===0?r*2.8:r,r*.67,r,soil[i%4])
      }
    }
    const shed={x:g.margin+8,z:g.margin+5};
    if(project){
      const [x,y]=project(shed.x,shed.z);
      if(x<-110||y<-68||x>buf.canvas.width+110||y>buf.canvas.height+164)return
    }
    if(visible(shed)){
      const fixed=(x,y,z)=>point(shed.x+x,y,shed.z+z);
      const beam=(...args)=>box(fixed,...args);
      for(const x of [-3,3])for(const z of [-1,1]){
        beam(x,0,z,.27,3.3,.27,0x98603a);
        beam(x,.08,z,.38,.47,.38,0x574339);
        beam(x,2.74,z,.32,.17,.32,0x5f3f31);
        for(let i=0;i<4;i++)beam(x-.09+i*.057,.56+hash(x,i)*.85,z+.139,.032,.47+hash(i,z),.016,i%2?0xb47747:0x70432d);
        beam(x,2.61,z+.16,.094,.095,.04,0x433532);
        const brace=(u,h,v)=>fixed(x-Math.sign(x)*(u+.68*h),2.2+h-.68*u,z+v);
        box(brace,0,0,0,.18,.84,.18,0x73472f)
      }
      for(const z of [-1,1])beam(0,2.95,z,6.8,.31,.25,0x633a29);
      for(let i=-5;i<=5;i++)beam(i*.54,.48,-1,.5,2.49,.15,i%2?0xb27841:0x9d5e36);
      // Cache the shingle vertices and colours once. Only the camera
      // projection and depth test have to be evaluated again.
      if(!shingles){
        shingles=[];
        for(let j=0;j<9;j++)for(let i=0;i<21;i++){
          const start=-3.6+(i-.5*(j%2))*.36,x=max(-3.6,start),w=min(3.6,start+.335)-x;
          if(w<=0)continue;
          const n=hash(i,j,31),z=.28*j,d=.24+.044*hash(i,j,33);
          const color=[0x955432,0xab683c,0x915034,0xb06c40,0x9b5735,0x854530][Math.floor(n*6)];
          const panel=(u,y,v,width,h,depth,k)=>{
            shingles.push([u,y,v,u+width,y+h,v+depth,Iso.pix(Iso.shade(color,k)),Iso.pix(Iso.shade(color,k*.84))])
          };
          panel(x,.016,z,w,.056,d,.95);
          panel(x,.072,z+d,w,-.071,0,.48);
          panel(x,.067,z+d-.037,w,.009,.037,1.23);
          const cut=n*.16,grain=x+w*(.15+.65*hash(i,j,32));
          panel(grain,.022+.056*cut/d,z+cut,.037,.056*(d-cut)/d,d-cut,n>.52?1.16:.7)
        }
      }
      // One dark backing per pitch. Exposed split shingles overlap in
      // staggered courses. The chips and grain stay fixed to the roof.
      for(const s of [-1,1]){
        const roof=(x,y,z)=>fixed(x,4.56+y*.8-z*.62,s*(z+y*.62));
        box(roof,0,-.12,1.27,7.28,.12,2.54,0x482f2b);
        for(const [x,y,z,u,h,v,light,dark] of shingles){
          buf.face([roof(x,y,z),roof(u,y,z),roof(u,h,v),roof(x,h,v)],s===1?light:dark,true)
        }
        for(const x of [-3.62,3.62])box(roof,x,-.13,1.28,.115,.24,2.65,0x653d2d)
      }
      beam(0,4.52,0,7.48,.23,.34,0x613d2c);
      for(let i=0;i<13;i++)beam((i-6)*.57,4.72,0,.55,.08,.39,i%3?0x9a5f39:0x844931);
      const swing=g.coat&&!quiet?.26*sin(c.clock*7):.03;
      const hanging=(x,y,z)=>fixed(3+x,2.69+y*cos(swing)-z*sin(swing),1.36+z*cos(swing)+y*sin(swing));
      const coat=(...args)=>box(hanging,...args);
      coat(0,-1.56,0,.87,1.52,.4,0xe49115);
      coat(0,-.05,0,.64,.41,.47,0xfcb632);
      coat(0,.05,.22,.41,.24,.045,0x855022);
      coat(0,-1.53,.21,.04,1.4,.03,0x7b5224);
      for(const s of [-1,1]){
        coat(.53*s,-1.02,0,.29,.93,.37,0xffbe2d);
        coat(.53*s,-.98,0,.32,.13,.39,0xffe686)
      }
      coat(0,-1.36,0,.89,.11,.42,0xffe686)
    }
  }
  function brush(ctx,project){
    const pos=(p,h=0)=>project(p.x,p.z,h);
    function line(a,b,w,col){
      let n=max(abs(b[0]-a[0]),abs(b[1]-a[1]),1);
      ctx.fillStyle=col;
      for(let i=0;i<=n;i+=max(1,w>>1))
        ctx.fillRect(R(a[0]+(b[0]-a[0])*i/n-w/2),R(a[1]+(b[1]-a[1])*i/n-w/2),w,w)
    }
    function wood(a,b,w,pal=soil){
      line(a,b,w+2,pal[0]);line(a,b,w,pal[1]);
      line([a[0],a[1]-w*.23],[b[0],b[1]-w*.23],max(1,R(w*.48)),pal[3])
    }
    function leaf(p,y,i,clock,scale=1,flip=false){
      const [x,z]=pos(p,y),size=max(1,R(scale*(2+hash(i,9)*3)));
      const dx=R(size*cos(7*clock+i)),dz=R(size*sin(i+clock*4)*.65);
      if(flip){
        const side=sin(clock*7+i),thick=1+R(3*abs(side));
        const [u,v]=pos(p);
        ctx.fillStyle='#49251f60';ctx.fillRect(u,v,size,2);
        ctx.fillStyle=side>0?'#a32e11':'#70271b';
        ctx.fillRect(x-1,z,size+2,thick+1);ctx.fillRect(x+dx-1,z+dz,size+1,thick+1);
        ctx.fillStyle=side>0?'#ffcc3d':'#e7651c';
        ctx.fillRect(x,z,size,thick);ctx.fillRect(x+dx,z+dz,max(1,size-1),thick)
      }else{
        ctx.fillStyle=gold[i%6];ctx.fillRect(x,z,size,2);ctx.fillRect(x+dx,z+dz,max(1,size-1),2)
      }
      ctx.fillStyle=i%2?'#fff5a1':'#9e4317';ctx.fillRect(x,z,1,2)
    }
    return {pos,wood,line,leaf}
  }
  function floor(ctx,c,e,project,quiet){
    const g=c.grove,q=e?.seven,t=q?.t||0;
    const {segments}=Seven;
    const {pos,line,leaf}=brush(ctx,project);
    function lane(a,b,r){
      const d=Seven.dir(a,b);
      for(const s of [-r,r]){
        const x=pos(at(a,d,0,s)),y=pos(at(b,d,0,s));
        line(x,y,3,'#86271995');line(x,y,1,'#ffce69')
      }
    }
    function ring(a,r){
      for(let i=0;i<48;i++){
        const p=at(a,{x:cos(i*PI/24),z:sin(i*PI/24)},r);
        const [x,y]=pos(p);
        ctx.fillStyle=i%2?'#ffdb75':'#e36426';ctx.fillRect(x-2,y-1,5,3)
      }
    }
    function trench({a,d,length}){
      for(const s of [-1,1])for(let j=0;j<length*8;j++){
        const [x,y]=pos(at(a,d,j/8,s*(1.1+hash(j,63)*.24)));
        ellipse(ctx,x,y,10,5,'#784624');ellipse(ctx,x,y-1,7,3,'#462a23');
        ctx.fillStyle=soil[2+j%3];ctx.fillRect(x-7,y-5,6,4)
      }
    }
    if(g){
      // Project the trunk and canopy at their current orientation onto the ground.
      trees(c,e,quiet,({p,d,side,y,up})=>{
        const shadow=(t,r)=>{
          const a=at(p,d,0,t*side),h=max(0,y+t*up);
          const [x,z]=pos({x:a.x+.11*h,z:a.z+.08*h});
          ellipse(ctx,x,z,r,R(r*.52),'#38212238')
        };
        const [a,b]=Seven.segments(p,d,4.6*side);
        line(pos(a),pos(b),10,'#351c1948');
        shadow(2.3,43);shadow(3.93,32);shadow(-4.6,10)
      });
      for(let i=0;i<195;i++){
        const p={x:g.margin+3+34*hash(i,48),z:g.margin+3+28*hash(i,91)};
        leaf(p,.01,i,0,.65)
      }
      for(const l of g.tracks)trench(l);
    }
    if(!q)return;
    if(q.skill==='plow'){
      if(t<1.12)lane(q.a,at(q.b,q.d,q.throw),2.1);
      if(t>=1.12&&t<2.29)trench({a:q.a,d:q.d,length:hypot(e.x-q.a.x,e.z-q.a.z)})
    }
    if(q.skill==='timber'&&t>=timber.break&&t<timber.land){
      if(t<timber.sweep){
        const center=Math.atan2(q.d.x,q.d.z);
        for(let i=-22;i<=22;i++){
          const v=center+i*.087;
          const [x,z]=pos(at(q.b,{x:sin(v),z:cos(v)},7));
          ctx.fillStyle='#ffad42';ctx.fillRect(x-2,z-2,5,4)
        }
      }
      if(q.end&&t>timber.stop)lane(...segments(q.end,q.d,4.6),1.18)
    }
    if(q.skill==='gore'&&t<.73)lane(at(q.a,q.d,.32),at(q.a,q.d,3.6),2.13);
    if(q.skill==='lash'){
      const {angle,start,end,reach}=Seven.swing;
      const tip=Seven.antlers(q).angle;
      for(let i=0;i<72;i++){
        const a=angle*(i/36-1),b=a+angle/36;
        const mark=(v,r)=>pos(Seven.arcPoint(q,v,r));
        if(t<start&&i%4!==3){
          line(mark(a,10.6),mark(b,10.6),3,'#742434c9');
          line(mark(a,10.6),mark(b,10.6),1,'#ffb57d')
        }
        if(t>=start&&t<end+.35&&a<=tip+.01){
          const r=reach+2.5+hash(i,19)*.23;
          line(mark(a,r),mark(b,r),3,'#5d2b236b');
          if(t<end&&tip-a<.74)line(mark(a,r-.1),mark(b,r-.1),2,'#ffdbc0')
        }
      }
    }
    if(q.b&&q.skill==='hunt'){
      if(q.leg===2)ring(q.b,2.3);
      lane(q.via,q.b,1.96)
    }
    if(e.air>.1){const [x,y]=pos(e);ellipse(ctx,x,y,24,10,'#35232b69')}
  }
  function effects(ctx,c,e,project,quiet){
    const q=e?.seven,t=q?.t,clock=c.clock;
    const {pos,leaf,wood}=brush(ctx,project);
    if(c.grove&&!quiet){
      for(let i=0;i<10;i++){
        const k=(hash(i,20)+clock*.22)%1;
        leaf({x:c.grove.margin+3+34*hash(i,29)+sin(k*6+i),z:c.grove.margin+3+28*hash(i,34)+k*2},7*(1-k),i,clock,.72)
      }
    }
    if(!q)return;
    function shower(a,age,r,n){
      if(!a||age<0||age>1.44)return;
      for(let i=0;i<(quiet?n*.3:n);i++){
        const v=clamp((age-hash(i,11)*.22)/1.22);
        if(v===0||v===1)continue;
        const p=at(a,{x:sin(i*2.4),z:cos(i*2.4)},r*(.14+.86*hash(i,16))*Math.sqrt(v));
        leaf(p,(1-v)*v*(5+22*hash(i,73)),i,clock,1.25-v*.6)
      }
    }
    if(q.skill==='plow'){
      shower(q.a,t-.81,5,14);
      shower(q.b,t-2.33,5,9)
    }
    if(q.skill==='timber'){
      // Resin, dirt and splinters stay near the tear, then scatter along
      // the whole trunk at ground contact. Only the canopy sheds leaves.
      function debris(a,age,r,n,long=false){
        if(!a||age<0||age>.86)return;
        for(let i=0;i<(quiet?n*.24:n);i++){
          const v=(age-.12*hash(i,8))/(.46+.26*hash(i,16));
          if(v<0||v>=1)continue;
          const b=long?at(a,q.d,0,8.8*(hash(i,42)-.5)):a;
          const p=at(b,{x:sin(i*2.4),z:cos(i*2.4)},r*v*(.3+.7*hash(i,31)));
          const [x,y]=pos(p,4*v*(1-v)*(.26+hash(i,54)*r*.88));
          const w=R((2+hash(i,25)*5)*(1-.58*v));
          ctx.fillStyle=soil[i%3];ctx.fillRect(x-w,y,w*2,w);
          ctx.fillStyle=soil[3+i%2];ctx.fillRect(x-w,y,w,1);
          if(i%7===0)wood([x,y],[x+sin(i+v*8)*10,y+cos(i+v*8)*10],2)
        }
      }
      debris(q.root,t-1.51,1,8);
      debris(q.root,t-timber.break,2.65,46);
      debris(q.b,t-5.49,1.3,12);
      debris(q.end,t-timber.land,2.36,62,true);
      shower(q.root,t-timber.break,4,9);
      if(q.end)shower(at(q.end,q.d,0,3.35),t-timber.land,3.3,13)
    }
    if(q.skill==='hunt'&&q.via){
      const u=(t-q.leg*1.77)/1.77;
      const curtain={x:-q.d.z,z:q.d.x};
      for(let i=0;i<(quiet?43:196);i++){
        const k=(hash(i,3)+clock*.82)%1;
        const a=at(q.via,curtain,(hash(i,14)-.5)*7+sin(k*6+i)*1.2,(hash(i,23)-.5)*6+sin(clock*4+i));
        leaf(a,6.8*k,i,clock,1.87-k*1.1)
      }
      shower(q.via,(u-.61)*1.77,4,27)
    }
    if(q.skill==='hunt'&&q.leg===2)shower(q.b,t-1.77*2.94,4,17);
    if(q.skill==='lash'&&!quiet){
      const {start,end,reach}=Seven.swing;
      // A few dry leaves lift just behind the tines. Carry them along
      // the tangent of the stroke, then let drag and gravity take over.
      for(let i=0;i<18;i++){
        const when=start+(end-start)*(.29+.42*(i+hash(i,47))/18);
        const v=(t-when)/(.58+.46*hash(i,61));
        if(v<0||v>=1)continue;
        const angle=Seven.antlers(q,when).angle;
        const radial=Seven.arcPoint(q,angle,1),d=Seven.dir(q.a,radial);
        const drift=v*(2-v),flutter=sin(i+v*13)*v;
        const p=at(q.a,d,8.8+1.42*hash(i,31)+drift*.64+.32*flutter,drift*(1.5+2.35*hash(i,12)));
        const height=4*v*(1-v)*(.72+1.68*hash(i,23))+.07;
        leaf(p,height,i,t*1.8,(1.42+.44*hash(i,4))*(1-ease((v-.74)/.26)),true)
      }
      for(let i=0;i<52;i++){
        const when=start+(end-start)*i/52,v=(t-when)/.36;
        if(v<0||v>1)continue;
        const angle=Seven.antlers(q,when).angle;
        const p=Seven.arcPoint(q,angle+.17*v,reach+2+hash(i,51)+.36*v);
        const [x,y]=pos(p,3*v*(1-v)*hash(i,7));
        ctx.fillStyle=soil[i%4];ctx.fillRect(x,y,4-3*v,3-2*v)
      }
    }
  }
  return {floor,effects,mesh,quake}
})();
