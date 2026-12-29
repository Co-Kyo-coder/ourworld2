// Decorative reefs stay anchored to the sea floor as the camera turns.
window.Reefs=(()=>{
  'use strict';
  const {hash,ellipse,canv}=Iso;
  const {abs,max,min,round}=Math;
  const layouts=new WeakMap(),sprites=[],margin=5;

  function sprite(i){
    const angle=Iso.projection();
    if(sprites[i]?.angle===angle)return sprites[i];
    const scale=[.51,.75,.63,.85,.58,.72,.46,.81][i];
    const rx=round(15*scale)+1,up=round(17*scale),down=round(9*scale);
    const canvas=canv(rx*2+1,up+down+1),ctx=canvas.getContext('2d');
    ellipse(ctx,rx,up+1,rx,3,'#9df6dc');
    ellipse(ctx,rx,up,rx-1,3,'#198ba0');
    Nature.draw(ctx,'rock',rx,up,i,scale);
    return sprites[i]={canvas,rx,up,down,angle}
  }

  // A yaw change rotates inverse-projected displacements without changing
  // their lengths. Bound every sprite corner, the foam, and its fade margin
  // at the top and bottom of each coastal column. On a shared wall the
  // endpoints belong to its two adjacent tiles. Only near cliffs or raised
  // fill can the projection then need a pixel-by-pixel test during a turn.
  function reach(y){
    const side=14+margin+2;
    const vertical=max(15+margin+2-min(0,y)*Iso.Y,8+margin+2+(y-World.seaLevel)*Iso.Y);
    const [a,b]=Iso.inverse(side,vertical),[c,d]=Iso.inverse(-side,vertical);
    return max(a*a+b*b,c*c+d*d)
  }

  // Test the exact distance to square tile edges. The same seed is used
  // after terraforming so an edit only moves rocks along the affected coast.
  function layout(w){
    const port=w.objects.filter(o=>o.kind==='dock'||o.kind==='boat');
    const tiles=w.tiles.map(t=>({x:t.x,z:t.z,r2:reach(t.y)}));
    const xs=tiles.map(o=>o.x),zs=tiles.map(o=>o.z);
    const left=min(...xs)-4,right=max(...xs)+4,top=min(...zs)-4,bottom=max(...zs)+4;
    const candidates=[],rocks=[];
    for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
      const seed=hash(i,j,149);
      if(seed>=.235||w.byCell[World.key(i,j)])continue;
      const x=i+.8*(hash(i,j,133)-.5),z=j+.8*(hash(i,j,139)-.5);
      if(port.some(o=>{
        const [a,b]=World.size[o.kind];
        return abs(x-o.x)<a/2+1.75&&abs(z-o.z)<b/2+1.75
      }))continue;
      let d=Infinity,check=false;
      for(const tile of tiles){
        const dx=max(0,abs(x-tile.x)-.5),dz=max(0,abs(z-tile.z)-.5);
        const distance=dx*dx+dz*dz;
        if(distance<=tile.r2)check=true;
        d=min(d,distance);
        if(d<3.24)break
      }
      if(d>=3.24&&d<=14.44)candidates.push({x,z,seed,variant:hash(i,j,157)*8|0,check,alpha:1})
    }
    for(const o of candidates.sort((a,b)=>a.seed-b.seed)){
      if(!rocks.some(q=>(o.x-q.x)**2+(o.z-q.z)**2<2.56))rocks.push(o)
    }
    return {rocks,revision:0}
  }

  // A filled or raised cliff can project far past its shoreline. Reject
  // the entire sprite (including foam) at first contact, fading before it.
  function visibility(ground,u,v,{rx,up,down}){
    let gap=margin+1;
    for(let y=-up-margin;y<=down+margin;y++){
      const dy=max(0,-up-y,y-down);
      if(dy>=gap)continue;
      for(let x=-rx-gap+1;x<=rx+gap-1;x++){
        if(!ground.at(u+x,v+y))continue;
        gap=min(gap,max(dy,abs(x)-rx));
        if(!gap)return 0
      }
    }
    return (gap-1)/margin
  }

  function draw(ctx,g,screen,ground,ox,oy,width,height){
    const {w}=g;
    if(!w.home)return;
    let state=layouts.get(w);
    if(!state){state=layout(w);layouts.set(w,state)}
    if(state.mask!==ground.mask||state.turn!==Iso.turn){
      state.mask=ground.mask;
      state.turn=Iso.turn;
      state.revision++
    }
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    for(const o of state.rocks){
      const [x,y]=screen(o.x,o.z,World.seaLevel);
      if(x<-14||x>=width+14||y<-8||y>=height+15)continue;
      const art=sprite(o.variant);
      // Panning reuses the same terrain buffer. Only a new projection or a
      // refreshed ground viewport can change its world-space visibility.
      if(o.check&&o.revision!==state.revision){
        o.revision=state.revision;
        o.alpha=visibility(ground,x-ox,y-oy,art)
      }
      if(!o.alpha)continue;
      ctx.globalAlpha=o.alpha;
      ctx.drawImage(art.canvas,x-art.rx,y-art.up)
    }
    ctx.restore()
  }
  // Pool the darkness from overlapping fins and tendrils before compositing.
  // A soft spine follows the water plane, with each tip lagging behind the head.
  const {sin,cos,floor,ceil,hypot}=Math;
  const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
  let ink;
  function shadowLayer(){
    const W=384,H=240,ctx=canv(W,H).getContext('2d');
    const img=ctx.createImageData(W,H),pixels=new Uint32Array(img.data.buffer);
    const mask=new Uint8Array(W*H);
    const dark=Iso.pix(0x081834)&0xffffff;
    return function swim(target,ground,ox,oy,width,height,t,angle,rx,rz,size,alpha,serpent){
      const x=rx*cos(angle),z=rz*sin(angle);
      const vx=rx*sin(angle),vz=-rz*cos(angle),unit=size/hypot(vx,vz);
      const [dx,dy]=Iso.project(-vx*unit,-vz*unit),[sx,sy]=Iso.project(-vz*unit,vx*unit);
      const [hx,hy]=Iso.project(x,z,World.seaLevel);
      const left=round(hx+4*dx)-W/2,top=round(hy+4*dy)-H/2;
      const x0=max(0,-ox-left),x1=min(W,width-ox-left);
      const y0=max(0,-oy-top),y1=min(H,height-oy-top);
      if(x0>=x1||y0>=y1)return;
      const u=hx-left,v=hy-top,wide=hypot(dx,sx),high=hypot(dy,sy);
      let l=W,r=0,a=H,b=0;
      mask.fill(0);
      // d runs aft along the curved track. Each disc is a submerged cross
      // section. The faint outer band is more diffuse than the central mass.
      function joint(d,side,radius,weight){
        side-=d*d*size*.034;
        const X=u+d*dx+side*sx,Y=v+d*dy+side*sy;
        const w=wide*radius+1.8,h=high*radius+1.2;
        const lo=max(0,x0-3,floor(X-w)),hi=min(W,x1+3,ceil(X+w));
        const start=max(y0,floor(Y-h)),end=min(y1,ceil(Y+h));
        if(lo>=hi||start>=end)return;
        l=min(l,lo);r=max(r,hi);a=min(a,start);b=max(b,end);
        const step=1/w;
        for(let j=start;j<end;j++){
          const y=(j+.5-Y)/h,cap=1-y*y;
          let x=(lo+.5-X)*step,n=j*W+lo;
          for(let i=lo;i<hi;i++,n++,x+=step){
            const f=cap-x*x;
            // Adjacent joints overlap heavily. No contribution can exceed
            // the weight at the centre of the current section.
            if(f>0&&mask[n]<weight){
              const shade=weight*min(1,f*1.6)*(.62+.38*f);
              if(shade>mask[n])mask[n]=shade
            }
          }
        }
      }
      if(serpent){
        // Sections of a single long spine surface in succession.
        const sway=d=>sin(d*1.04-t*1.24)*(.21+.085*d);
        for(let i=0;i<=150;i++){
          const d=i*.069,k=i/150;
          const rise=.65+.35*cos(d*1.94-t*.93);
          joint(d,sway(d),(.54-.37*k)*(.83+.17*rise),203*rise*(1-k*k))
        }
        for(const sign of [-1,1]){
          for(let rib=0;rib<6;rib++){
            const base=.25+rib*.96,wave=sin(t*1.34-base);
            for(let i=0;i<20;i++){
              const f=i/20;
              const side=sway(base)+sign*f*(1.5-.105*rib)*(.98+.14*wave);
              joint(base+f*f*(1.18+.3*wave),side,.24*(1-f)+.018,151*(1-f*f))
            }
          }
        }
      }else{
        // Swept wings, two short feelers, then five long independently curling arms.
        for(let i=0;i<=44;i++){
          const f=i/44;
          joint(3.65*f-.96,0,.98*sin(Math.PI*f)**.64+.07,218-64*f)
        }
        for(const sign of [-1,1]){
          for(let i=0;i<=46;i++){
            const f=i/46,reach=2.86+.23*sin(t*.75-2*f+sign*.3);
            joint(.56+f*f*2.04,sign*reach*f,.92*(1-f)**1.36+.035,198-94*f);
            if(i<=25)joint(-.5-f*1.86,sign*(.39+.44*sin(f*2.6+t*.37)),.16-.22*f,160-188*f)
          }
        }
        for(let arm=-2;arm<=2;arm++){
          const length=8.8-abs(arm)*1.24+.43*sin(arm*11);
          for(let i=0;i<=108;i++){
            const f=i/108,wave=f*6.7-t*1.19+arm*.83;
            const d=1.18+length*f+.46*f*f*cos(wave);
            const side=arm*(.29+.74*f)+(.13+.74*f)*sin(wave)+f*f*.36*sin(2*wave);
            joint(d,side,.31*(1-f)**1.6+.028,(176-58*f)*(1-f**4))
          }
        }
      }
      l=max(x0,l-3);r=min(x1,r+3);
      if(l>=r||a>=b)return;
      // Break up the silhouette along the surface. Only the small occupied
      // rectangle is uploaded; terrain, picking and fog depth are read-only.
      for(let j=a;j<b;j++){
        const row=j*W,y=top+j;
        const wave=sin(y*.47+t*1.8)+.65*sin(y*1.62-t*1.3);
        const offset=round(wave*1.42),ripple=.91+.065*wave;
        for(let i=l;i<r;i++){
          const n=row+i,shade=i+offset<0||i+offset>=W?0:mask[n+offset];
          const coverage=shade&&ground.seaCoverage(left+i,y);
          pixels[n]=coverage?dark|round(shade*ripple*coverage)<<24:0
        }
      }
      ctx.putImageData(img,0,0,l,a,r-l,b-a);
      target.globalAlpha=alpha;
      target.drawImage(ctx.canvas,l,a,r-l,b-a,ox+left+l,oy+top+a,r-l,b-a)
    }
  }
  function shadows(target,s,ground,ox,oy,width,height,fog){
    const strength=smooth((fog-.28)/.72);
    if(!strength)return;
    // Follow the saved island clock so pausing, moving the camera and
    // revisiting an island cannot reroll the passage or advance the game RNG.
    const time=((s.day-1)*1440+s.minute-960)*.5;
    const coast=World.coastRadii(s.level);
    const swim=ink??=shadowLayer();
    target.save();
    for(let i=0;i<3;i++){
      const t=time+i*6.7,period=(t+5.5)/24,cycle=floor(period),phase=period-cycle;
      const alpha=strength*smooth(phase/.2)*smooth((.73-phase)/.26);
      if(!alpha)continue;
      const angle=1.28+i*Iso.TAU/3-time*.082+.088*sin(t*.25);
      const gap=3.25+.68*sin(.41*t)+.49*sin(.17*t);
      const size=(i===2?.67:1)*(.95+.15*hash(i,cycle,421));
      swim(target,ground,ox,oy,width,height,t,angle,coast.x+gap,coast.z+gap,
        size,alpha,(cycle+i)%2!==0)
    }
    target.restore()
  }
  function occupies(w,x,z){
    return layouts.get(w)?.rocks.some(r=>r.alpha>.2&&(r.x-x)**2+(r.z-z)**2<.24)
  }
  return {draw,shadows,occupies}
})();
