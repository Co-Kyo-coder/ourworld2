// Crown, lances and ruptured floor. Project real world-space facets into a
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
    // A moving bevel runs along the outside of the attack sector. The
    // backswing climbs from the floor, with a deeper ruby spine instead
    // of a second flash. Never bridge an occluded part of the arc.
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
        const h=y+(reverse?1.86+1.72*t:3.55-1.83*t);
        const size=(reverse?1.12:.79)*fade*Math.sqrt(sin(PI*progress));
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
    // Foreshortening and actor depth determine which side of the rush
    // is visible. The tapered fins narrow to a point behind the cape.
    function drive(e,y,quiet,canReach){
      const {dx,dz}=e;
      const width=e.rush.radius||.9;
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
    function brake(f,y,q,quiet,canReach){
      const spread=(f.radius||.9)*out(q);
      for(let i=0;i<(quiet?4:12);i++){
        const a=Math.atan2(f.dz,f.dx)+i*2.4;
        const x=f.x+spread*cos(a),z=f.z+spread*sin(a);
        const size=(1-q)*(.09+.12*hash(i,3));
        if(size>.012&&canReach(f,{x,z}))
          chunk(x,y+.09+q*(1-q)*(1.5+3*hash(i,7)),z,size,size*1.6,a,q*5,i%2?gold:rock)
      }
    }
    function build(c,w,sight,offsetX,offsetY,W,H,quiet){
      const e=Combat.frostEye(c),lord=e?.kind==='goldLord'&&e.charge&&(e.charge.skill==='goldSpire'||sight.visible(e));
      const rushing=e?.kind==='goldLord'&&e.rush&&sight.visible(e);
      const hit=c.fx.some(f=>f.type==='goldBloom'&&f.skill!=='goldFan'&&sight.visible(f));
      if(!lord&&!rushing&&!hit&&!c.shots.some(s=>s.gilded&&s.owner&&sight.visible(s)))return false;
      ox=offsetX;oy=offsetY;left=width=W;top=height=H;right=bottom=next=0;
      if(!buf||buf.canvas.width!==W||buf.canvas.height!==H)buf=Iso.buffer(W,H);
      else{buf.depth.fill(-1e5);buf.pixels.fill(0)}
      const canReach=(a,p)=>sight.visible(p)&&Combat.royalReach(a,p,w.solid);
      if(rushing)drive(e,w.heightAt(e.x,e.z),quiet,canReach);
      if(lord){
        const {skill,left,total}=e.charge,k=sat(1-left/total),y=w.heightAt(e.x,e.z);
        if(skill==='goldSpire')for(const p of e.charge.marks){
          if(!sight.visible(p))continue;
          const h=w.heightAt(p.x,p.z)+(43+24*(1-k)-22*k**5)/Iso.Y;
          chunk(p.x,h,p.z,.26,.49,k*2,0,k>.72?gold:ruby)
        }
        if(skill==='coronation')crown(e,y,k,0,quiet);
        if(skill==='goldFan'){
          // Spread into two raised wings. Pitch each point down towards
          // its own firing lane and fold the array in for the launch.
          const rise=out(k/.55),release=sat((k-.76)/.24)**2,open=rise*(1-release);
          Combat.volley(e,(dx,dz)=>{
            const fan=dx*e.dz-dz*e.dx,r=2.53*open+.32,spread=4.5*open*fan;
            const x=e.x+dx*r+spread*e.dz,z=e.z+dz*r-spread*e.dx;
            if(canReach(e,{x,z}))spear(x,y+.65+open*(1.12+4.45*abs(fan)),z,
              dx,dz,-.94*open,.39+.87*rise)
          })
        }
      }
      for(const f of c.fx){
        if(f.type!=='goldBloom'||!sight.visible(f))continue;
        const q=sat(f.age/f.life),y=w.heightAt(f.x,f.z);
        if(f.skill==='goldRing'||f.skill==='goldSpire')rupture(f,y,q,quiet,canReach);
        if(f.skill==='goldSweep')sweep(f,y,q,quiet,canReach);
        if(f.skill==='goldDrive')brake(f,y,q,quiet,canReach);
        if(f.skill==='coronation')crown(f,y,1,q,quiet);
        if(f.skill==='fall'&&!quiet)for(let i=0;i<24;i++){
          const a=i*2.4,d=(.9+hash(i,9)*2.21)*out(q);
          const r=(1-q)*(.22+.11*cos(i));
          chunk(f.x+d*cos(a),y+.13+3.7*(1-q)+q*(1-q)*10*hash(i,1),f.z+d*sin(a),r,1.7*r,a,a+q*8,i%4?gold:ruby)
        }
      }
      for(const s of c.shots)if(s.gilded&&s.owner&&sight.visible(s)){
        spear(s.x,w.heightAt(s.x,s.z)+.65,s.z,s.dx,s.dz,0,1.16)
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
