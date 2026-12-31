// Crown, lances, ice and ruptured floor. Project world-space facets into a
// reusable height buffer. On a single orthographic ray the highest surface
// is also the nearest, including when the camera rotates during an impact.
window.RoyalMesh=(()=>{
  const {sin,cos,min,max,abs,round,floor,ceil,PI,hypot}=Math,TAU=PI*2;
  const {pix,hash}=Iso;
  const palette=a=>a.map(pix);
  const gold=palette([0x311832,0x743524,0xc1671c,0xf69c24,0xffda55,0xfff495,0xfffee5]);
  const rock=palette([0x100e26,0x1d162f,0x2b2341,0x423255,0x655370,0x907491,0xbfa8af]);
  const ruby=palette([0x3a0d2c,0x83082c,0xbc0d31,0xf3254e,0xff6777,0xffbaa4,0xffefc2]);
  const violet=palette([0x130b20,0x260f33,0x442057,0x632d78,0x995799,0xda88c1,0xffc8d9]);
  // Dark blue roots transmit the floor colour. The cut edges reflect
  // nearly white, with a cooler, dimmer peak for reduced-flash mode.
  const ice=palette([0x102c69,0x2155a9,0x298ee6,0x41c8f8,0x73edff,0xb2ffff,0xf4ffff])
    .map((c,i)=>(c&0xffffff)|((198+9*i)<<24));
  const frostSkills=new Set(['nova','iceRing','overload','hail']);
  const frozen=f=>f.type==='iceBurst'&&f.source!=null&&frostSkills.has(f.skill);
  const sat=k=>max(0,min(1,k)),out=t=>1-(1-sat(t))**3;
  const light=(a,tilt=0)=>max(0,min(6,round(2.3+tilt-1.6*cos(a)+.8*sin(a)+2.6*max(0,cos(2*a-.9))**6)));
  const bolts=[pix(0xe62369),pix(0xfff1de)];
  function create(){
    let buf,width,height,ox,oy,left,top,right,bottom,next;
    const vertices=[],tri=[null,null,null],quad=[null,null,null,null];
    function point(x,y,z){
      const p=vertices[next]??=[0,0,0];
      next++;
      const [a,b]=Iso.project(x,z,y);
      p[0]=ox+a;p[1]=oy+b;p[2]=y*Iso.Y;
      left=min(left,p[0]);right=max(right,p[0]);top=min(top,p[1]);bottom=max(bottom,p[1]);
      return p
    }
    function face(color,a,b,c,d){
      const v=d?quad:tri;
      v[0]=a;v[1]=b;v[2]=c;if(d)v[3]=d;
      buf.face(v,color)
    }
    // A broken tile or cut gem: the offset ridge and the bottom point
    // tumble about a horizontal axis while the shard follows its parabola.
    function chunk(x,y,z,r,h,angle,roll,metal){
      const ca=cos(angle),sa=sin(angle),cr=cos(roll),sr=sin(roll);
      function v(a,b,c){
        const t=a*cr-b*sr;
        return point(x+t*ca-c*sa,y+a*sr+b*cr,z+t*sa+c*ca)
      }
      const tip=v(.12*r,h,0),toe=v(0,-h*.78,0);
      let a=v(r,0,0);
      for(let i=1;i<=4;i++){
        const t=i*PI*.5,b=v(cos(t)*r,0,sin(t)*r*.82);
        const l=light(angle+t+Iso.turn*PI*.5,cos(roll));
        face(metal[l],a,b,tip);face(metal[max(0,l-2)],a,b,toe);a=b
      }
    }
    // Tapered six-sided spear of bullion. Adjacent faces go from umber
    // to mirror-bright as the camera moves. The ragged sleeve stays buried
    // while the fluted tip rises, unlike scaling an entire upright sprite.
    function peak(x,y,z,h,w,a,lean,twist){
      if(h<.06)return;
      const dx=cos(a)*lean,dz=sin(a)*lean;
      const at=(b,r,t)=>point(x+dx*t+cos(b)*r,y+h*t,z+dz*t+sin(b)*r);
      const tip=at(0,0,1),hip=max(.18,.72-.45/(h+.2));
      let foot=at(twist,w,0),rim=at(twist,w*.72,hip),heel=at(twist,w*1.06,.12);
      for(let i=1;i<=6;i++){
        const b=twist+i*TAU/6;
        const bearing=b-PI/6+Iso.turn*PI*.5,l=light(bearing);
        const base=at(b,w,0),end=at(b,w*.72,hip);
        const lip=at(b,w*1.06,i===6?.12:i%2?.22:.065);
        // The floor, dark vault and sunlight reflect as three slanted bands.
        // Join each band at the same vertex on both sides of the ridge.
        const band=(u,v,t)=>[u[0]+(v[0]-u[0])*t,u[1]+(v[1]-u[1])*t,u[2]+(v[2]-u[2])*t];
        const split=t=>.47+.19*sin(t+Iso.turn*PI*.5+h*.4);
        const f=split(b-PI/3),g=split(b);
        const lo=band(foot,rim,f),hi=band(base,end,g);
        const bright=band(foot,rim,f+.16),far=band(base,end,g+.16);
        face(gold[max(0,l-2)],foot,base,hi,lo);
        face(gold[l<3?1:0],lo,hi,far,bright);
        face(gold[min(5,l+1)],bright,far,end,rim);
        face(gold[l>2?6:4],bright,far,band(base,end,g+.21),band(foot,rim,f+.21));
        face(gold[min(6,l+(i%2?1:2))],rim,end,tip);
        face(rock[max(1,l-1)],foot,base,lip,heel);
        if(h>1.2){
          const edge=band(rim,end,.09);
          face(gold[l>3?6:3],foot,edge,rim);
          face(gold[l>3?6:3],rim,edge,tip)
        }
        foot=base;rim=end;heel=lip
      }
    }
    // A fork of rose electricity follows the actual facet tips in depth.
    function arc(a,b,seed,phase){
      const n=8;
      let u=a;
      for(let j=1;j<=n;j++){
        const t=j/n,amp=sin(PI*t)*.21;
        const v=point(a.x+(b.x-a.x)*t+amp*sin(seed+j*17+phase),
          a.y+(b.y-a.y)*t+amp*cos(seed+j*7-phase),
          a.z+(b.z-a.z)*t+amp*cos(j*14+phase));
        const start=j===1?point(a.x,a.y,a.z):u;
        const dx=v[0]-start[0],dy=v[1]-start[1],d=hypot(dx,dy)||1;
        const edge=(p,w)=>[p[0]-dy*w/d,p[1]+dx*w/d,p[2]+.15];
        face(bolts[0],edge(start,-1.6),edge(v,-1.6),edge(v,1.6),edge(start,1.6));
        face(bolts[1],edge(start,-.65),edge(v,-.65),edge(v,.65),edge(start,.65));
        u=v
      }
    }
    // Octahedral red jewel, flared fins and a tapering gold head aligned
    // with the projectile in all three axes (including the launch pitch).
    function spear(x,y,z,dx,dz,angle,size){
      const c=cos(angle),s=sin(angle);
      function v(t,u,h){
        const r=(t*c-h*s)*size;
        return point(x+dx*r-dz*u*size,y+size*(t*s+h*c),z+dz*r+dx*u*size)
      }
      const tip=v(.18,0,0),heel=v(-1.03,0,0),tail=v(-1.52,0,0);
      const a=Math.atan2(dz,dx)+Iso.turn*PI*.5;
      let prev=v(-.52,.207,0);
      for(let i=1;i<=4;i++){
        const b=PI*.5*i,l=light(a+b,.6),p=v(-.52,cos(b)*.207,sin(b)*.2);
        face(gold[l],p,tip,prev);face(gold[max(0,l-2)],prev,heel,p);
        face(ruby[l],prev,p,tail);prev=p
      }
      for(const j of [-1,1]){
        const wing=v(-1.23,j*.285,.05),join=v(-.75,j*.09,.055);
        face(gold[2],wing,join,tail);face(gold[5],join,heel,wing);
        face(gold[6],v(-.54,0,.215),v(-.47,.05*j,.15),tip)
      }
    }
    function crown(e,y,k,q,quiet){
      const rise=out(k),spin=quiet?0:k*.86+q*.48;
      const scale=(.48+.52*rise)*(1-sat((q-.32)/.62));
      if(scale<=0)return;
      const r=2.74+.55*rise+q*1.25,level=y+.05+rise*1.75+q*2.95;
      const at=(a,d,h)=>point(e.x+d*cos(a),level+h*scale,e.z+d*sin(a));
      for(let i=0;i<12;i++){
        const a=TAU*i/12+spin,b=a+.206,d=a-.206,h=i%2?1.06:1.63;
        const l=light(a+Iso.turn*PI*.5),mid=at(a,r+.17,.36),tip=at(a,r+.14,h);
        for(const side of [-1,1]){
          const u=side===1?b:d,p=at(u,r,.02),t=at(u,r,.4),back=at(u,r-.16,.42);
          face(gold[side===1?l:min(6,l+2)],p,mid,t);
          face(gold[max(0,l-2)],t,mid,tip);
          face(gold[6],back,t,tip);face(violet[l],back,tip,at(a,r-.14,.22));
          face(gold[4],p,at(a,r+.12,0),mid);
          face(gold[1],p,t,back,at(u,r-.16,0))
        }
        chunk(e.x+(r+.2)*cos(a),level+.54*scale,e.z+(r+.2)*sin(a),.13*scale,.255*scale,a,0,i%2?ruby:gold)
      }
    }
    // Each seam opens just ahead of the crystal. The upturned lip and
    // the airborne tile follow the same ray, clipped at walls and ledges.
    function coronationBreak(root,y,room,w,r,twist,id,seed,age,quiet,canReach){
      const open=out((age+.12)/.12)*(1-sat((age-.04)/.22));
      const lift=quiet?0:out((age+.035)/.09)*open*(.1+.52*r);
      const {x,z}=root;
      for(let i=0;i<3;i++){
        const k=hash(id,11+i,seed),a=twist+i*TAU/3+(k-.5)*.65;
        const dx=cos(a),dz=sin(a),reach=(.55+1.96*r)*(.78+.22*k);
        const end={x:x+dx*reach,z:z+dz*reach};
        if(w.houseAt?.(end.x,end.z)!==room||abs(w.heightAt(end.x,end.z)-y)>.5||!canReach(root,end))continue;
        if(open>0){
          const span=reach*open,bend=span*(k-.5)*.38,edge=(.07+.19*r)*open;
          const at=(d,u,h)=>point(x+dx*d-dz*u,y+h,z+dz*d+dx*u);
          const toe=at(0,0,.028),elbow=at(.54*span,bend,.028),tip=at(span,0,.028);
          const inner=at(0,edge,.05+lift),rim=at(.54*span,bend+edge*.55,.05+lift*.53);
          face(rock[2],inner,rim,at(.51*span,bend+edge*1.9,.018),at(0,edge*2,.018));
          face(rock[3],rim,tip,at(.51*span,bend+edge*1.9,.018));
          face(gold[quiet?3:5],toe,elbow,rim,inner);
          face(gold[quiet?3:4],elbow,tip,rim)
        }
        if(quiet||age<0)continue;
        const t=age/(.29+.15*k);
        if(t>=1)continue;
        const d=r*.6+(reach-r*.6)*t,b=(.06+r*(.2+.13*k))*min(1,4*(1-t));
        const h=b+4*t*(1-t)*(.36+r*(1.1+1.65*k));
        chunk(x+dx*d,y+h,z+dz*d,b,b*.66,a,t*(5+7*k),i===1?gold:rock)
      }
    }
    // The roots stay fixed while the surge travels across the throne room.
    // Stratified angles leave gaps in the wave without bunching all the
    // large crystals on one side. Only the cast seed crosses the network.
    function coronationWave(origin,w,seed,time,quiet,canReach){
      if(time<.11||time>=2.42)return;
      const floorY=w.heightAt(origin.x,origin.z),room=w.houseAt?.(origin.x,origin.z);
      seed??=round(origin.x*17)+round(origin.z*29);
      for(let row=0;row<6;row++){
        const count=7+row*3,turn=hash(row,37,seed)*TAU;
        for(let i=0;i<count;i++){
          const id=row*32+i;
          const d=1.94+1.97*row+(hash(id,1,seed)-.5)*1.22;
          const age=time-.035-d*.152;
          if(age<=-.12||age>=1.29)continue;
          const a=turn+TAU*(i+.81*hash(id,2,seed))/count,dx=cos(a),dz=sin(a);
          const x=origin.x+dx*d,z=origin.z+dz*d,y=w.heightAt(x,z);
          const size=d/12,r=.12+.52*size,h=.47+5.45*size;
          const tilt=.16+(.93+1.04*hash(id,9,seed))*size;
          const [u,v]=Iso.project(x,z,y),margin=26*max(r+tilt,.62+2.3*r);
          if(ox+u+margin<0||ox+u-margin>width||oy+v+margin<0||oy+v-margin-h*1.16*Iso.Y>height)continue;
          const root={x,z};
          if(abs(y-floorY)>.5||w.houseAt?.(x,z)!==room||!canReach(origin,root))continue;
          // Leave a gap at columns and closed doors, including the leaning tip.
          const tip={x:x+tilt*dx,z:z+tilt*dz};
          if(w.solid(x+r,z)||w.solid(x-r,z)||w.solid(x,z+r)||w.solid(x,z-r)||
             !canReach(root,tip)||w.houseAt?.(tip.x,tip.z)!==room)continue;
          const twist=TAU*hash(id,3,seed);
          if(age<(quiet?.26:.44))coronationBreak(root,y,room,w,r,twist,id,seed,age,quiet,canReach);
          if(age<=0)continue;
          // Overshoot vertically only, keeping the lean inside the tested footprint.
          const punch=.07+.03*size,rise=out(age/(quiet?.14+.10*size:punch));
          const settle=sat((age-punch)/.19);
          const kick=quiet||settle===1?1:1+.16*cos(TAU*settle)*(1-settle)**2;
          const retreat=max(sat((age-.76)/.53),sat((time-1.99-.13*size)/.30));
          const growth=rise*(1-retreat*retreat*(3-2*retreat));
          peak(x,y,z,h*growth*kick,r*Math.sqrt(growth),a,tilt*growth,twist);
          if(quiet||growth<=0)continue;
          // A smaller offshoot on some outer roots breaks up the silhouette.
          if(row>=2&&hash(id,7,seed)<.42){
            const side=hash(id,8,seed)<.5?1:-1,angle=a+side*1.19;
            const px=x-dz*side*r*.74,pz=z+dx*side*r*.74;
            const tip={x:px+cos(angle)*r*1.56,z:pz+sin(angle)*r*1.56};
            if(w.houseAt?.(tip.x,tip.z)===room&&canReach(root,tip))
              peak(px,y,pz,h*growth*.52,r*.64*Math.sqrt(growth),angle,r*1.56*growth,twist+1)
          }
        }
      }
    }
    // The sixteen teeth of the press kick the rim of the floor up in
    // sections. Their hot edges cool before the slabs settle back down.
    function press(f,w,q,quiet,canReach){
      if(q>=1)return;
      const thrust=out(q/.32),settle=1-out((q-.42)/.58);
      const axis=Math.atan2(-f.dx,f.dz);
      for(let i=0;i<16&&settle>.025;i++){
        const a=axis+i*TAU/16,r=f.radius*(.4+.6*thrust);
        const h=((i%2?.24:.65)+.58*hash(i,9))*out((q-.045*(i%3))/.27)*settle;
        if(h<.025)continue;
        const tile=(angle,d,y)=>{
          const x=f.x+d*r*cos(angle),z=f.z+d*r*sin(angle);
          if(canReach(f,{x,z}))return point(x,w.heightAt(x,z)+y,z)
        };
        const l=a-.153,b=a+.153;
        const u=tile(l,.81,0),v=tile(b,.81,0),s=tile(l,.56,0),t=tile(b,.56,0);
        if(!u||!v||!s||!t)continue;
        const p=tile(l,1,h),k=tile(b,1,h*.81);
        const m=tile(l,.87,h*.88),n=tile(b,.87,h*.72);
        const j=tile(l,.93,h*.63),o=tile(b,.95,h*.57);
        if(!p||!k||!m||!n||!j||!o)continue;
        face(rock[i%2?2:3],u,v,o,j);
        face(gold[q<.45?3:1],j,o,k,p);
        face(rock[2],u,p,s);face(rock[3],v,t,k);
        face(gold[q<.45?3:1],s,t,n,m);
        face(gold[quiet||q>.45?4:6],m,n,k,p)
      }
      for(let i=0;i<(quiet?10:21);i++){
        const a=i*2.4,k=hash(i,13),r=f.radius*(.46+.49*k)*out(q*1.7);
        const x=f.x+r*cos(a),z=f.z+r*sin(a);
        if(!canReach(f,{x,z}))continue;
        const size=(.12+.17*hash(i,5))*min(1,(1-q)*3);
        const h=w.heightAt(x,z)+size*.5+q*(1-q)*(4.2+k*9);
        chunk(x,h,z,size,size*1.28,a,q*(4+7*k),i%4?rock:gold)
      }
    }
    function rupture(f,y,q,quiet,canReach){
      const ring=f.skill==='goldRing',n=ring?16:5;
      const seed=hash(round(7*f.x),round(7*f.z))*TAU;
      const open=out(q/.26),sink=1-out((q-.54)/.46);
      const r=ring?f.inner+(f.radius-f.inner)*min(1,.14+q*(2-q)*1.38):.65;
      const centre={x:f.x,y:y+.19,z:f.z};
      let last;
      for(let i=0;i<n;i++){
        const a=i*TAU/n+(ring?0:seed),dx=cos(a),dz=sin(a);
        const main=!ring&&!i;
        const b=main?0:ring?r:r*(i%2?.88:1.12);
        const x=f.x+b*dx,z=f.z+b*dz;
        if(!main&&!canReach(f,{x,z})){last=null;continue}
        const t=out((q-(i%3)*.032+.016)/.21)*sink;
        const full=main?5.15:ring?(i%2?1.62:2.46):i%2?3.65:2.62;
        const w=main?.64:ring?.305:i%2?.39:.345;
        const h=full*t,lean=(main?.86:ring?.61:1.05)*t;
        peak(x,y,z,h,w*min(1,t*4),a,lean,a+seed*.4);
        if(!quiet&&q<.69&&t>.12){
          const p={x:x+dx*lean*.64,y:y+h*.64,z:z+dz*lean*.64};
          if(last&&(ring?i%3!==1:true))arc(last,p,i+seed,q*11);
          if(!ring&&i%2===0){
            const tip={x:x+dx*(lean+.55),y:y+h*.97+.36,z:z+dz*(lean+.55)};
            arc(centre,tip,i+3,q*19);
            arc(tip,{x:x+dx*.9,y:y+.1,z:z+dz*.9},seed-i,q*15)
          }
          last=p
        }
        // Displaced slate at the foot, plus free spinning debris with a
        // short, deterministic flight. No simulation or extra sync packets.
        const base=w*(.78+.2*sin(i*3))*min(1,(1-q)*4);
        chunk(x-dz*w,y+base*.38,z+dx*w,base,base*.61,a,t*1.17,rock);
        if(quiet)continue;
        const count=ring?1:3;
        for(let j=0;j<count;j++){
          const id=i*count+j,k=hash(id,round(f.x),round(f.z)),turn=a+j*1.73;
          const t=sat((q-k*.075)/(.74+.21*k)),d=(.71+1.12*k)*t;
          const dy=t*(1-t)*(4+k*10),size=(.066+.17*k)*min(1,(1-t)*4)*open;
          if(size>.01)chunk(x+cos(turn)*d,y+.08+dy,z+sin(turn)*d,size,size*1.38,turn,t*(3.5+k*5),id%4?rock:gold)
        }
      }
    }
    // A split, asymmetric prism. The bright cut runs obliquely through
    // adjacent faces, so the facets still read when seen end-on.
    function icicle(x,y,z,h,r,a,lean,quiet){
      const dx=cos(a),dz=sin(a);
      const at=(u,v,t)=>point(x+dx*(u*r+t*lean)-dz*v*r,y+h*t,z+dz*(u*r+t*lean)+dx*v*r);
      const tip=at(.07,.12,1),top=quiet?4:6;
      let foot=at(1,0,0),cut=at(.72,0,.47);
      for(let i=1;i<=5;i++){
        const b=TAU*i/5,u=cos(b),v=sin(b);
        const base=at(u,v,0),edge=at(.72*u,.72*v,.47+.21*v);
        const side=light(a+b-PI/5+Iso.turn*PI*.5);
        face(ice[max(0,side-2)],foot,base,cut);
        face(ice[min(top,side)],cut,base,edge);
        face(ice[min(top,side+2)],cut,edge,tip);
        if(i%2){
          const lip=b-TAU*.177;
          face(ice[top],cut,at(.72*cos(lip),.72*sin(lip),.47+.21*sin(lip)),tip)
        }
        foot=base;cut=edge
      }
    }
    function frostBurst(f,w,q,quiet,canReach){
      if(w.solid(f.x,f.z))return;
      if(f.skill==='hail'){
        // A field of hail can have thirty or more independent impacts.
        const [u,v]=Iso.project(f.x,f.z,w.heightAt(f.x,f.z));
        if(u+ox<-40||u+ox>width+40||v+oy<-24||v+oy>height+96)return
      }
      const inner=f.inner||0,span=f.radius-inner,seed=hash(round(f.x*7),round(f.z*7),f.source);
      // Each tier grows at fixed roots, not by sliding the spikes across
      // the floor. Keep the roots, leaning tips and splinters in the band.
      function row(n,offset,delay,tall,radius){
        if(q<delay)return;
        for(let i=0;i<n;i++){
          const k=hash(i,n,round(seed*257)),a=(i+.22*k)*TAU/n+seed*TAU+offset;
          const dx=cos(a),dz=sin(a),d=inner+offset*span;
          const start=delay+(i?.06*k:0);
          if(q<start)continue;
          const t=sat((q-start)/(1-start));
          const open=out((t+.012)/.31),breakUp=sat((t-.51)/.49);
          const scale=open*(1-breakUp*breakUp);
          if(scale<.025)continue;
          // Shorten the near rim in camera space. Preserve every root
          // and the tall silhouette on the far side of the ice band.
          const near=f.skill==='hail'?0:sat(Iso.heading(dx,dz)[1]*1.5);
          const r=radius*min(1,scale*2),full=tall*(.61+.39*k)*(1-near*.64);
          const reach=min(span*(1-offset)-r,full*(n===1?.04:.29))*scale;
          const x=f.x+d*dx,z=f.z+d*dz;
          if(!canReach(f,{x,z})||!canReach(f,{x:x+dx*reach,z:z+dz*reach}))continue;
          const y=w.heightAt(x,z);
          icicle(x,y,z,full*scale,r,a,reach,quiet);
          if(quiet||!breakUp||i%2)continue;
          const drift=min(span*(1-offset)-.15,full*.32+.52*breakUp);
          const u=x+dx*drift,v=z+dz*drift,size=.56*breakUp*(1-breakUp);
          if(size>.018&&canReach(f,{x:u,z:v})){
            const h=(1-breakUp)*(full*.76+breakUp*(2.1+k));
            chunk(u,y+h,v,size,size*1.86,a,breakUp*6+k,ice)
          }
        }
      }
      if(f.skill==='hail'){
        row(1,0,0,3.5,.46);row(3,.5,.13,1.95,.27)
      }else if(f.skill==='overload'){
        // Loose armour fragments settle instead of growing a damaging wall.
        for(let i=0;i<(quiet?7:14);i++){
          const a=i*2.4,d=.65+out(q)*(.56+.46*hash(i,8));
          const x=f.x+d*cos(a),z=f.z+d*sin(a),r=.21*sin(PI*q);
          if(r>.01&&canReach(f,{x,z}))chunk(x,w.heightAt(x,z)+.1+q*(1-q)*2,z,r,r*1.6,a,q*6,ice)
        }
      }else if(f.skill==='iceRing'){
        row(16,.17,0,2.3,.33);row(24,.68,.23,3.75,.42)
      }else{
        row(6,.26,0,.95,.2);row(9,.46,.07,1.85,.26);row(14,.74,.14,3.08,.33)
      }
    }
    // A moving bevel runs along the outside of the attack sector. The
    // return hook cuts down with a deeper ruby spine. Meet the fist at
    // chest height and never bridge an occluded part of the arc.
    function sweep(f,y,q,quiet,canReach){
      const {reverse,radius,halfAngle}=f;
      const start=sat((q-.12)/.88)**1.22,end=.52+.48*out(q/.59);
      const span=end-start;
      if(span<.025)return;
      const heading=Math.atan2(f.dz,f.dx);
      const count=ceil(32*span),fade=1-sat((q-.47)/.53);
      let prev;
      for(let i=0;i<=count;i++){
        const progress=i/count,t=start+span*progress;
        const angle=heading+(reverse?-1:1)*halfAngle*(1-2*t);
        const dx=cos(angle),dz=sin(angle);
        const at={x:f.x+dx*radius,z:f.z+dz*radius};
        if(!canReach(f,at)){prev=null;continue}
        const h=y+2.28-2.16*t;
        const size=(reverse?1.29:.94)*fade*Math.sqrt(sin(PI*progress));
        const p=(inset,lift)=>point(at.x-dx*size*inset,h+size*lift,at.z-dz*size*inset);
        const edge=p(0,0),lip=p(.18,.1),ridge=p(.58,.25),base=p(1.04,-.04),under=p(.52,-.19);
        const gleam=light(angle+Iso.turn*PI*.5);
        if(prev){
          face(gold[quiet?4:6],prev.edge,edge,lip,prev.lip);
          face(reverse?ruby[min(5,gleam+2)]:gold[min(5,gleam+2)],prev.lip,lip,ridge,prev.ridge);
          face(reverse?ruby[3]:gold[2],prev.ridge,ridge,base,prev.base);
          face(reverse?ruby[1]:gold[1],prev.base,base,under,prev.under);
          face(gold[4],prev.under,under,edge,prev.edge)
        }
        if(!quiet&&i%5===2&&size>.1){
          chunk(at.x,h+size*.46,at.z,.085*size,.23*size,angle,angle+q*6,reverse?ruby:gold)
        }
        prev={edge,lip,ridge,base,under}
      }
    }
    // Keep the fine white crest visible edge-on. Offset both edges in
    // world space, normal to the curve and the current viewing ray, so
    // the depth buffer can still cut a ribbon at a shoulder or a column.
    function windStrip(path,fade,quiet,canReach){
      const [vx,vz]=Iso.inverse(0,0,1);
      const tint=(n,alpha)=>(gold[n]&0xffffff)|(round(alpha*fade)<<24);
      const crest=quiet?tint(4,148):tint(6,249),edge=tint(3,quiet?98:201);
      const shade=tint(0,quiet?72:156);
      let prev;
      for(let i=0;i<path.length;i++){
        const p=path[i];
        if(!canReach(p.from,p)){prev=null;continue}
        const a=path[i-1]||p,b=path[i+1]||p;
        const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
        const u=dy*vz-dz,v=dz*vx-dx*vz,w=dx-dy*vx;
        const k=p.r/(hypot(u,v,w)||1);
        const at=t=>point(p.x+u*k*t,p.y+v*k*t,p.z+w*k*t);
        const hi=at(1),mid=at(-.18),lo=at(-1),rim=at(-1.38);
        if(prev&&canReach(prev.p,p)){
          face(crest,prev.hi,hi,mid,prev.mid);
          face(edge,prev.mid,mid,lo,prev.lo);
          face(shade,prev.lo,lo,rim,prev.rim)
        }
        prev={hi,mid,lo,rim,p}
      }
    }
    // The air splits around the glove. Every sample follows the real
    // striking hand on the same curved approach used for collision.
    function echoWake(king,e,y,quiet,canReach){
      const fade=(1-e.echoRecoil)*sat(e.travel/.22)*sat((1-e.travel)/.07);
      if(fade<.04)return;
      const trail=min(.45,e.travel)*fade,paths=quiet?[[]]:[[],[]];
      const spin=e.echo===2?-1:1;
      for(let j=0;j<=10;j++){
        const t=j/10,p=Combat.echoPose(king,e.rush,e.echo-1,e.travel-trail*t);
        const a=spin*(.23+1.46*t-.59*p.progress),spread=.36+.43*sin(PI*t);
        const r=(quiet?.045:.05+.043*e.progress)*sin(PI*t)*fade;
        for(let i=0;i<paths.length;i++){
          const side=spread*(i?-1:1),s=side*cos(a);
          paths[i].push({from:p.fist,x:p.fist.x-p.dz*s,z:p.fist.z+p.dx*s,
            y:y+p.lift+1.18+.45*(1-p.progress)+side*sin(a),r})
        }
      }
      for(const path of paths)windStrip(path,fade*(.46+.43*e.progress),quiet,canReach)
    }
    // Detach at contact. A bowed pressure front moves along the final
    // punch direction as two smaller streams curl off its outside edges.
    function echoImpact(f,y,q,quiet,canReach){
      const fade=1-sat((q-.28)/.72);
      if(fade<.04)return;
      const {dx,dz,radius}=f,spin=f.echo===2?-1:1;
      const grow=1-(1-q)**2,heavy=f.echo===3;
      const scale=radius*(heavy?1.14:1),front=scale*(.19+1.78*grow),span=scale*(.48+1.24*grow);
      const bank=heavy?0:.38*spin,h=y+1.26+(heavy?-.34:.29)*grow;
      const at=(d,s,lift,r)=>({from:f,x:f.x+dx*d-dz*s,z:f.z+dz*d+dx*s,y:h+lift,r:r*fade});
      // A short, broken fan bursts away from the hit before the longer
      // bow travels on. Keep the centre open around the struck player.
      if(!quiet&&q<.43){
        const pop=out(q/.43),pulse=1-sat((q-.08)/.35);
        for(let i=0;i<7;i++){
          const k=hash(i,5,f.echo),a=TAU*(i+.23*f.echo+.24*k)/7;
          const reach=scale*(.86+.96*pop)*(.78+.41*k),d=.42+1.12*hash(i,7,f.echo);
          const ray=(t,r)=>at(d*t+.27*pop,reach*cos(a)*t,max(-1,min(2.2,reach*sin(a)))*t,r*pulse);
          windStrip([ray(.1+.54*pop,0),ray(.36+.4*pop,.16+.063*k),ray(1,0)],pulse,false,canReach)
        }
      }
      const bow=[],wake=[];
      for(let j=0;j<=16;j++){
        const t=j/8-1;
        const width=Math.sqrt(1-t*t);
        bow.push(at(front-span*.61*t*t,span*t,bank*t-.24*t*t,(quiet?.083:.21)*width));
        if(!quiet)wake.push(at(front-span*(.29+.52*t*t),span*.84*t,bank*t+.5-.38*t*t,.066*width))
      }
      windStrip(bow,fade,quiet,canReach);
      if(quiet)return;
      windStrip(wake,fade*.82,false,canReach);
      for(const sign of [-1,1]){
        const curl=[];
        for(let j=0;j<=12;j++){
          const t=j/12,a=spin*(.25+2.55*t+1.52*grow);
          const d=front-span*(.23+.73*t);
          const s=sign*span*(.68+.28*t+.22*sin(a));
          curl.push(at(d,s,sign*(bank+.81*cos(a))-.18*t,.12*sin(PI*t)))
        }
        windStrip(curl,fade*.86,false,canReach)
      }
    }
    // Single-pass rush in older saves.
    function drive(e,y,quiet,canReach){
      const {dx,dz}=e;
      const width=e.rush.radius||.9;
      y+=e.lift||0;
      const pos=(forward,side)=>({x:e.x+dx*forward-dz*side,z:e.z+dz*forward+dx*side});
      // Two pointed ridges curl around the knuckles and meet just beyond
      // the glove, leaving an open window over the fingers and chest.
      const tip=pos(2.93,0);
      if(canReach(e,tip)){
        const nose=point(tip.x,y+3.12,tip.z);
        for(const sign of [-1,1]){
          const wing=pos(.68,sign*width),knuckle=pos(2.29,sign*width*.7);
          if(!canReach(e,wing)||!canReach(e,knuckle))continue;
          const tail=point(wing.x,y+2.88,wing.z);
          const top=point(knuckle.x,y+3.55,knuckle.z),bottom=point(knuckle.x,y+2.61,knuckle.z);
          const spine=point(knuckle.x-sign*dz*.17,y+3.11,knuckle.z+sign*dx*.17);
          face(gold[quiet?4:6],top,nose,spine);face(gold[3],bottom,nose,spine);
          face(gold[4],spine,tail,top);face(gold[2],spine,tail,bottom)
        }
      }
      for(const sign of [-1,1])for(let row=0;row<(quiet?1:3);row++){
        const length=[3.76,2.84,2.24][row],level=.46+row*.8;
        let prev;
        for(let i=0;i<=8;i++){
          const t=i/8;
          const at=pos(.87-length*t,sign*width*(.44+1.63*t+.18*row));
          if(!canReach(e,at))break;
          const h=y+level+.38*sin(PI*t)+row*.16*t;
          const r=(row?.084:.15)*sin(PI*t);
          const high=point(at.x,h+r,at.z),low=point(at.x,h-r,at.z);
          const outside=point(at.x-dz*sign*r,h,at.z+dx*sign*r);
          if(prev){
            face(gold[quiet?4:6],prev.high,high,outside,prev.outside);
            face(row===1?ruby[3]:gold[3],prev.low,low,outside,prev.outside);
            face(gold[4],prev.high,high,low,prev.low)
          }
          prev={high,low,outside}
        }
      }
    }
    function plunge(e,w,quiet,canReach){
      const q=e.rush,feet=e.deckY??e.y??w.heightAt(e.x,e.z);
      const groundY=round(oy+Iso.project(e.x,e.z,feet)[1]);
      const {t,height,fall}=Combat.royalJump(q,groundY);
      if(!t)return;
      // Chips kicked up at takeoff stay at the original footprints.
      if(t<.5){
        const y=w.heightAt(q.x,q.z),p=t*2;
        for(let i=0;i<(quiet?6:15);i++){
          const a=i*2.4,r=.72+out(p)*(.72+hash(i,5));
          const x=q.x+r*cos(a),z=q.z+r*sin(a);
          if(!canReach(q,{x,z}))continue;
          const size=(.09+.12*hash(i,4))*(1-p);
          chunk(x,y+(.7+hash(i,6))*4*p*(1-p),z,size,size*1.35,a,p*5,i%3?rock:gold)
        }
      }
      if(!fall)return;
      // Vertical wakes lengthen with downward speed, around the outside
      // of the gauntlets so that the king's silhouette stays readable.
      const y=feet+height;
      for(const sign of [-1,1])for(let i=0;i<(quiet?2:5);i++){
        const spread=sign*(1.51+i*.24),d=1.22-.57*i;
        const x=e.x+e.dx*d-e.dz*spread,z=e.z+e.dz*d+e.dx*spread;
        if(!canReach(e,{x,z}))continue;
        const h=y+1.38+.26*i,r=.105*fall;
        const tip=point(x,h,z),end=point(x,h+fall*(4.5+2*hash(i,1)),z);
        const left=point(x-r*e.dz,h+.84,z+r*e.dx),right=point(x+r*e.dz,h+.84,z-r*e.dx);
        const mid=point(x+r*e.dx,h+.84,z+r*e.dz);
        face(gold[quiet?4:6],tip,left,end,mid);
        face(gold[3],tip,mid,end,right)
      }
    }
    function brake(f,y,q,quiet,canReach){
      const slam=f.skill==='goldSlam',spread=(slam?1.65:f.radius||.9)*out(q);
      const heading=slam?0:Math.atan2(f.dz,f.dx);
      for(let i=0;i<(quiet?4:12);i++){
        const a=heading+i*2.4;
        const x=f.x+spread*cos(a),z=f.z+spread*sin(a);
        const size=(1-q)*(.09+.12*hash(i,3));
        if(size>.012&&canReach(f,{x,z}))
          chunk(x,y+.09+q*(1-q)*(1.5+3*hash(i,7)),z,size,size*1.6,a,q*5,i%2?gold:rock)
      }
    }
    function build(c,w,sight,offsetX,offsetY,W,H,quiet,geometry){
      const casting=e=>{
        if(e.kind!=='goldLord'||e.hp<=0||!e.charge&&!e.rush)return false;
        if(e.rush?.distance){
          // The seal is on the floor layer. There are no aerial facets
          // between the last takeoff chips and the returning fists.
          const {t,fall}=Combat.royalJump(e.rush);
          if(t>=.5&&!fall)return false
        }
        return e.charge?.skill==='goldSpire'||sight.visible(e)
      };
      const caster=c.enemies.some(casting);
      if(!geometry&&!caster&&!c.fx.some(f=>(f.type==='goldBloom'&&f.skill!=='goldFan'||frozen(f)||f.warden==='slam')&&sight.visible(f))&&
         !c.shots.some(s=>s.gilded&&s.owner&&sight.visible(s)))return false;
      ox=offsetX;oy=offsetY;left=width=W;top=height=H;right=bottom=next=0;
      if(!buf||buf.canvas.width!==W||buf.canvas.height!==H)buf=Iso.buffer(W,H);
      else{buf.depth.fill(-1e5);buf.pixels.fill(0)}
      // Environment meshes share this depth buffer with actors and spells.
      if(geometry)geometry(point,buf,windStrip);
      const canReach=(a,p)=>sight.visible(p)&&Combat.royalReach(a,p,w.solid);
      if(caster)for(const e of c.enemies){
        if(!casting(e))continue;
        if(e.rush?.distance){
          Combat.royalEchoes(e,w.solid,echo=>{
            if(!echo.clipped&&sight.visible(echo))echoWake(e,echo,w.heightAt(echo.x,echo.z),quiet,canReach)
          });
          plunge(e,w,quiet,canReach)
        }
        else if(e.rush)drive(e,w.heightAt(e.x,e.z),quiet,canReach);
        if(!e.charge)continue;
        const {skill,left,total}=e.charge,k=sat(1-left/total),y=w.heightAt(e.x,e.z);
        if(skill==='goldSpire')for(const p of e.charge.marks){
          if(!sight.visible(p))continue;
          const h=w.heightAt(p.x,p.z)+(43+24*(1-k)-22*k**5)/Iso.Y;
          chunk(p.x,h,p.z,.26,.49,k*2,0,k>.72?gold:ruby)
        }
        if(skill==='coronation'&&!c.fx.some(f=>f.skill==='coronation'&&f.seed===e.charge.seed)){
          crown(e,y,k,0,quiet);
          coronationWave(e,w,e.charge.seed,2.2*k,quiet,canReach)
        }
        if(skill==='goldFan'){
          // Unfurl a rotating crown, aligned to the first salvo on release.
          const rise=out(k/.55),release=sat((k-.76)/.24)**2,open=rise*(1-release);
          Combat.volley(e,(dx,dz)=>{
            const fan=dx*e.dz-dz*e.dx,r=3.45*open+.32;
            const x=e.x+dx*r,z=e.z+dz*r;
            if(canReach(e,{x,z}))spear(x,y+.65+open*(3.35+1.35*abs(fan)),z,
              dx,dz,-.94*open,.39+.87*rise)
          },(k-1)*5)
        }
      }
      for(const f of c.fx){
        if(f.warden==='slam'&&sight.visible(f)){
          press(f,w,sat(f.age/f.life),quiet,canReach);
          continue
        }
        if(frozen(f)&&sight.visible(f)){
          frostBurst(f,w,sat(f.age/f.life),quiet,canReach);
          continue
        }
        if(f.type!=='goldBloom'||!sight.visible(f))continue;
        const q=sat(f.age/f.life),y=w.heightAt(f.x,f.z);
        if(f.skill==='goldRing'||f.skill==='goldSpire')rupture(f,y,q,quiet,canReach);
        if(f.skill==='goldSlam'){
          if(f.age<.35)brake(f,y,f.age/.35,quiet,canReach);
          // Each row erupts in place when the damage front reaches it.
          for(let j=0;j<4;j++){
            const age=f.age-j*f.spread/3;
            if(age<0||age>.54)continue;
            const r=1.55+(f.radius-1.55)*j/3;
            rupture({...f,skill:'goldRing',inner:r,radius:r},y,age/.54,quiet,canReach)
          }
        }
        if(f.skill==='goldSweep')sweep(f,y,q,quiet,canReach);
        if(f.skill==='goldDrive'){
          if(f.echo)echoImpact(f,y,q,quiet,canReach);
          else brake(f,y,q,quiet,canReach)
        }
        if(f.skill==='coronation'){
          crown(f,y,1,q,quiet);
          coronationWave(f,w,f.seed,2.2+f.age,quiet,canReach)
        }
        if(f.skill==='fall'&&!quiet)for(let i=0;i<24;i++){
          const a=i*2.4,d=(.9+hash(i,9)*2.21)*out(q);
          const r=(1-q)*(.22+.11*cos(i));
          chunk(f.x+d*cos(a),y+.13+3.7*(1-q)+q*(1-q)*10*hash(i,1),f.z+d*sin(a),r,1.7*r,a,a+q*8,i%4?gold:ruby)
        }
      }
      for(const s of c.shots)if(s.gilded&&s.owner&&sight.visible(s)){
        const y=s.flight?Combat.bulletY(s):w.heightAt(s.x,s.z)+.65;
        spear(s.x,y,s.z,s.dx,s.dz,Math.atan(s.flight?.rise||0),.77)
      }
      if(!next)return false;
      left=max(0,floor(left)-1);right=min(width,ceil(right)+1);
      top=max(0,floor(top)-1);bottom=min(height,ceil(bottom)+1);
      return left<right&&top<bottom
    }
    // Compare actor and spell surfaces at the same pixel. Let the adventurer
    // show through a foreground spike without hiding its shape or crossing.
    function actor(x,y,feet,player,clip){
      return (pixels,depth,n,cx,cy,unit,tilt,flat)=>{
        clip?.(pixels,depth,n,cx,cy,unit,tilt,flat);
        const u=round(x)-cx,v=round(y)-cy;
        const x0=max(0,left-u),x1=min(n,right-u),y1=min(n,bottom-v);
        for(let j=max(0,top-v);j<y1;j++)for(let i=x0;i<x1;i++){
          const a=i+j*n,b=i+u+(j+v)*width;
          if(!pixels[a]||!buf.pixels[b])continue;
          const d=depth[a]<-999?max(depth[a-1],depth[a+1],depth[a-n],depth[a+n]):depth[a];
          const h=flat*(tilt*d*unit+flat*(cy-j-.5));
          if(buf.depth[b]<=feet*Iso.Y+max(0,h)+.45)buf.pixels[b]=0;
          else if(player){
            const rim=!pixels[a+1]||!pixels[a-1]||!pixels[a+n]||!pixels[a-n];
            buf.pixels[b]=rim?0xdcffefbc:(buf.pixels[b]&0xffffff)|0x48000000
          }
        }
      }
    }
    function prop(m,x,y,feet){
      const u=x-m.ox,v=y-m.oy,w=m.canvas.width;
      for(let j=max(top,v);j<min(bottom,v+m.canvas.height);j++)for(let i=max(left,u);i<min(right,u+w);i++){
        const b=i+j*width;
        if(buf.pixels[b]&&m.elevation[(j-v)*w+i-u]+feet*Iso.Y>buf.depth[b])buf.pixels[b]=0
      }
    }
    function draw(ctx,mask){
      const {pixels,depth}=buf;
      for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
        const n=j*width+i;
        if(!pixels[n])continue;
        if(mask.covers(i-ox,j-oy,j-oy,depth[n]/Iso.Y))pixels[n]=0;
        else if((pixels[n]>>>24)===255&&depth[n+1]<-999&&depth[n+width]<-999)pixels[n]=gold[0]
      }
      buf.finish(false);
      ctx.drawImage(buf.canvas,left,top,right-left,bottom-top,left,top,right-left,bottom-top)
    }
    return {build,actor,prop,draw}
  }
  return {create}
})();
