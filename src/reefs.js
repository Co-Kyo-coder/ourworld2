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
    const vertical=max(15+margin+2-min(0,y)*Iso.Y,8+margin+2+(.57+y)*Iso.Y);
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
      const [x,y]=screen(o.x,o.z,-.57);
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
  return {draw}
})();
