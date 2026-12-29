// The aiming ring is a footprint in world space. Both picking and painting
// sample the visible terrain's elevation buffer, including vertical faces.
window.FishingView=(()=>{
  'use strict';
  const {sin,round,min,max,atan2,floor,ceil}=Math;
  const ink='#142c42',foam='#eaffed',mint='#67ffd1',gold='#ffce57',coral='#ff735d';
  function cursor(ground,u,v,terrain){
    const h=terrain?ground.mask.heights[floor(u+ground.ox)+floor(v+ground.oy)*ground.canvas.width]/Iso.Y:World.seaLevel;
    const [x,z]=Iso.inverse(u,v,h);
    return {x,z}
  }
  function aim(ctx,ground,ox,oy,g,tile){
    const f=g.fishing;
    if(f?.phase==='waiting')return;
    const point=tile.cursor,r=f?f.radius:.36;
    const ok=f?Fishing.inside(f,point):!Fishing.castError(g,tile.sea);
    const color=ok?mint:!f||f.miss>.35?coral:gold;
    const colors=['',ink+'c0',color,color+(ok?'38':'20'),foam];
    const [u,v]=Iso.project(point.x,point.z);
    const [ux,uz]=Iso.inverse(1,0),[vx,vz]=Iso.inverse(0,1);
    const {width,height}=ctx.canvas,W=ground.canvas.width,H=ground.mask.heights;
    // Only a narrow column through the cursor can meet this cylinder.
    // At each pixel, adding the visible height recovers the true ground
    // coordinates even on a ledge, a stair riser or the low side of a bank.
    const [ax,ay]=Iso.project(1,0),[bx,by]=Iso.project(0,1);
    const span=ceil((r+.12)*Math.hypot(ax,bx)),depth=(r+.12)*Math.hypot(ay,by);
    const start=max(0,floor(ox+u-span)),end=min(width,ceil(ox+u+span));
    const outer=(r+.11)**2,edge=(r+.055)**2,inner=(r-.055)**2,shade=(r-.10)**2;
    const sea=World.seaLevel*Iso.Y,water=round(sea);
    for(let y=0;y<height;y++){
      const row=(y-oy+ground.oy)*W+ground.ox-ox;
      let from=start,band=0;
      for(let x=start;x<=end;x++){
        const h=H[row+x],b=y+.5-oy-v+(h===water?sea:h);
        let tone=0;
        if(x<end&&h!==-128&&Math.abs(b)<depth){
          const a=x+.5-ox-u,d2=(a*ux+b*vx)**2+(a*uz+b*vz)**2;
          tone=d2>outer?0:d2>edge?1:d2>=inner?2:d2>shade?1:d2<.004?4:3
        }
        if(tone===band)continue;
        if(band){ctx.fillStyle=colors[band];ctx.fillRect(from,y,x-from,1)}
        from=x;band=tone
      }
    }
  }
  function ripple(ctx,x,y,r,alpha){
    ctx.save();ctx.globalAlpha=alpha;
    ctx.beginPath();ctx.ellipse(x,y,r,r*.38,0,.2,2.55);
    ctx.moveTo(x+r*Math.cos(3.35),y+r*.38*sin(3.35));ctx.ellipse(x,y,r,r*.38,0,3.35,5.8);
    ctx.strokeStyle=foam;ctx.lineWidth=1;ctx.stroke();ctx.restore()
  }
  function line(ctx,start,x,y,sag,color){
    const [a,b]=start;
    ctx.beginPath();ctx.moveTo(a,b);
    ctx.quadraticCurveTo((a+x)/2,(b+y)/2+sag,x,y);
    ctx.lineWidth=1.9;ctx.strokeStyle='#18344380';ctx.stroke();
    ctx.lineWidth=.85;ctx.strokeStyle=color;ctx.stroke()
  }
  function bobber(ctx,x,y,f,t){
    const wet=f.age-Fishing.castTime,hit=f.hookTime;
    if(wet>=0){
      const pulse=(t*.86)%1;
      ripple(ctx,x,y,6+pulse*9,.85-pulse*.8);
      if(wet<.45)ripple(ctx,x,y,3+wet*39,1-wet*2);
      if(hit<.6)ripple(ctx,x,y,4+hit*34,1-hit*1.5);
      Iso.ellipse(ctx,x,y+1,6,2,'#0c486e78');
      y+=round(f.fish?2+sin(t*15):sin(t*4))
    }
    ctx.save();ctx.translate(round(x),round(y));
    ctx.rotate(f.fish ? .18*sin(t*15) : .08*sin(t*5));
    const box=(a,b,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(a,b,w,h)};
    box(-1,-13,3,14,ink);box(-2,-8,5,9,ink);box(-3,-6,7,6,ink);
    box(0,-12,1,6,gold);box(-1,-7,3,7,foam);box(-2,-5,5,4,foam);
    box(-2,-6,5,2,'#ed4536');box(-1,-7,3,2,coral);box(-1,-6,1,2,foam);
    box(-2,-2,5,1,'#81bdcf');box(-1,-13,3,2,coral);
    if(hit<.75){
      const h=-29-round(3*sin(hit*5));
      box(-2,h,5,10,ink);box(-1,h+1,3,8,gold);box(-2,h+11,5,5,ink);box(-1,h+12,3,3,gold)
    }
    ctx.restore()
  }
  function finned(box,t,glint){
    const tail=round(sin(t*19)*2);
    // Forked moving tail, fins, two-tone scales and submerged shadow.
    for(let i=0;i<4;i++){
      const h=i+1,j=round(tail*i/3);
      box(-8-i,j-h,2,2*h+1,ink);
      if(i>1)box(-8-i,j-h+1,1,2*h-1,'#18889b')
    }
    box(-6,-4,7,9,ink);box(-4,-6,4,13,ink);
    box(-8,-2,16,5,ink);box(-5,-3,12,7,ink);box(-2,-4,7,9,ink);
    box(-6,-1,13,3,'#106476');box(-3,-3,8,6,'#187c92');
    box(-5,-2,9,2,'#35bdba');box(-2,-3,5,1,glint);box(3,-3,2,6,glint);
    box(4,-1,3,3,ink);box(5,-1,1,1,foam);
    box(-8,tail,2,1,glint);box(-2,-5,2,1,glint);
  }
  function tentacles(box,t,glint,squid){
    // The mantle leads. Spread four pairs of arms behind it in a moving fan.
    for(const side of [-1,1]){
      for(let i=0;i<4;i++){
        const length=squid?(i===1?12:6):10-i;
        for(let j=0;j<length;j++){
          const wave=sin(t*10+i*1.5-j*.7)*j*.17;
          const y=round(side*(.5+i+j*i*(squid ? .08 : .2)+wave));
          box(-3-j,y-1,2,2,ink);
          box(-3-j,y,1,1,j===length-1?glint:'#239aa3')
        }
      }
    }
    if(squid){
      for(let j=0;j<7;j++)box(4+j,j-6,1,13-j*2,ink);
      box(-4,-4,10,9,ink);box(-3,-3,10,7,'#187c92');box(6,-1,3,3,'#35bdba')
    }else{
      box(-4,-2,13,5,ink);box(-3,-4,11,9,ink);box(-2,-5,9,11,ink);box(0,-6,5,13,ink);
      box(-3,-2,11,5,'#187c92');box(-2,-3,9,7,'#187c92');
      box(-1,-4,7,9,'#187c92');box(0,-5,5,11,'#187c92')
    }
    box(1,-3,5,2,'#35bdba');box(2,-3,2,1,glint);
    for(const y of [-3,3]){box(-3,y-1,2,2,ink);box(-2,y,1,1,'#35bdba')}
  }
  function shellfish(box,t,glint,shape){
    const crab=shape==='shell',shrimp=shape==='whiskers',w=crab?6:3;
    for(const side of [-1,1]){
      for(let i=0;i<4;i++){
        const x=2-i*2+round(sin(t*16+i));
        box(x,side*w-1,1,3,ink);box(x-1,side*(w+2),2,1,'#106476')
      }
      if(shrimp){
        for(let j=0;j<8;j++)box(4+j,side*(1+round(j*(.4+.16*sin(t*7)))),1,1,ink)
      }else{
        const y=side*(w+round(sin(t*9))+1);
        box(2,y-1,5,3,ink);box(5,y-2,5,5,ink);box(8,y-1,3,2,'#18889b');
        box(6,y-1,2,3,'#35bdba');box(9,y-2,2,1,glint)
      }
    }
    if(!crab){
      const tail=round(sin(t*12)*2);
      box(-11,tail-3,3,7,ink);
      for(let i=0;i<4;i++){
        const y=round(tail*i/3);
        box(-4-2*i,y-2,2,5,ink);box(-4-2*i,y-1,1,3,'#18889b')
      }
    }
    box(-4,1-w,8,2*w-1,ink);box(-3,-w,6,2*w+1,ink);
    box(-3,2-w,6,2*w-3,'#187c92');box(-2,1-w,4,2*w-1,'#187c92');
    box(-2,1-w,4,2,'#35bdba');box(0,1-w,2,1,glint);
    for(const y of [-2,2]){box(3,y-1,3,3,ink);box(4,y,1,1,foam)}
  }
  function swimmer(ctx,f,screen,t){
    const fish=f.fish,[x,y]=screen(fish.x,fish.z,World.seaLevel);
    const [dx,dy]=Iso.project(fish.dx,fish.dz);
    const glint=f.miss>0?coral:f.reel>0?gold:mint;
    ctx.save();ctx.translate(x,y);ctx.rotate(atan2(dy,dx));ctx.globalAlpha=.79;
    const box=(a,b,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(a,b,w,h)};
    if(fish.shape==='arms'||fish.shape==='mantle')tentacles(box,t,glint,fish.shape==='mantle');
    else if(fish.shape)shellfish(box,t,glint,fish.shape);
    else finned(box,t,glint);
    for(let i=0;i<4;i++){
      const u=(t*2+i*.25)%1;
      ctx.globalAlpha=1-u;
      box(-10-round(u*13),(i%2?1:-1)*(2+round(u*5)),2,1,foam)
    }
    ctx.restore();
    const pull=max(f.reel,f.miss);
    if(pull>0)ripple(ctx,x,y,8+13*(1-pull),pull);
  }
  function draw(ctx,f,tip,screen,steady){
    const t=steady?0:f.age;
    const [x,y]=screen(f.x,f.z,World.seaLevel);
    const flight=min(1,(f.age/Fishing.castTime-.42)/.58);
    if(flight<0)return;
    const a=tip?x+(tip[0]-x)*(1-flight):x;
    const b=tip?y+(tip[1]-y)*(1-flight)-flight*(1-flight)*84:y;
    ctx.save();
    if(tip)line(ctx,tip,a,b-10,f.fish?2:10*flight,'#faffdeed');
    if(f.fish){
      swimmer(ctx,f,screen,t);
      line(ctx,[x,y],...screen(f.fish.x,f.fish.z,World.seaLevel),2,'#dcfff484')
    }
    bobber(ctx,a,b,f,t);
    ctx.restore()
  }
  // The item is already in the bag. This short arc reveals its species
  // without delaying the next cast or creating a second loot pickup.
  function land(ctx,screen,o,t,p,feet){
    const bend=4*t*(1-t);
    const h=World.seaLevel*(1-t)+(feet+p.lift+.75)*t+2.55*bend;
    const [x,y]=screen(o.x+(p.x-o.x)*t,o.z+(p.z-o.z)*t,h);
    ItemModels.draw(ctx,o.k,x,y,{scale:(1+1.02*bend)*min(1,(1-t)*5),yaw:.55*sin(t*9)})
  }
  return {draw,cursor,aim,land}
})();
