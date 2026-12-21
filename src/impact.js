// Short contact effects. Replaying the same job at another camera angle
// projects the same particles, with no emitter state to update or discard.
window.Impact=(()=>{
  const {cos,sin,round,min}=Math;
  const soil=['#7d4a33','#db9554','#513539','#ad663c'];
  const stone=['#53617b','#c7dadd','#818295','#efbd72'];
  const dust=['#f8dfac','#e7b674','#ffedc6'];
  // Particle count, travel and peak height (in tiles), then colours.
  const bursts={
    chop:[8,.77,.51,['#f9bf69','#9a5631','#ffdb97','#75ac40']],
    dig:[8,.69,.53,soil],
    demolish:[10,.9,.62,stone],
    hoe:[6,.56,.29,soil],
    build:[6,.64,.46,['#fff9d2','#ffb43b','#ffdf65']],
    place:[11,.86,.13,dust],
    put:[9,.76,.12,dust],
    take:[7,.55,.24,dust],
    seed:[4,.32,.18,['#ffe6a2','#8d5432','#d79545']],
    water:[7,.46,.37,['#55ccf8','#299bdf','#89e8ff']],
    harvest:[6,.58,.54,['#558137','#daef7a','#94c643','#fff3a9']]
  };
  function draw(ctx,job,screen,ground,ox=0,oy=0){
    if(job?.mode==='dig'&&job.kind==='block'&&!job.hit){
      const {x,z,y}=job,stage=job.progress/job.impact;
      const [cx,cy]=screen(x,z,y);
      if(ground.mask.covers(cx-ox,cy-oy,cy-oy,y))return;
      ctx.fillStyle='#4b3839';
      for(let i=0;i<4;i++){
        const a=i*1.57+.41;
        for(let j=0;j<stage*10;j++){
          const r=j*.041,v=sin(j*4+i)*.05;
          const [u,w]=screen(x+r*cos(a)+v,z+r*sin(a)-v,y);
          ctx.fillRect(u,w,j<5?2:1,1)
        }
      }
    }
    if(!job?.success||job.hit===false)return;
    const {mode,kind,x,y,z,progress,impact=.5}=job;
    if(!(progress>=impact&&progress<1)||!Object.hasOwn(bursts,mode))return;
    const t=(progress-impact)/(1-impact);
    const [count,reach,peak,palette]=bursts[mode];
    const rock=mode==='dig'&&(kind==='ore'||kind==='rock');
    const colors=rock?stone:palette;
    const spark=rock||mode==='build',ring=palette===dust;
    const seed=Iso.hash(round(x*8),round(z*8),round(y*8));
    const alpha=ctx.globalAlpha;
    ctx.save();
    for(let i=0;i<count;i++){
      const r=Iso.hash(i,round(seed*65536)),s=Iso.hash(i,mode.length,11);
      const age=t/(.79+.21*s);
      if(age>=1)continue;
      const a=Iso.TAU*(seed+(i+.55*s)/count);
      const distance=ring
        ? reach*(mode==='take'?1-age:.52+.48*age)*(.92+.16*r)
        : reach*(.12+age)*(.58+.49*r);
      const h=y+.035+4*age*(1-age)*peak*(.59+.54*s);
      const px=x+cos(a)*distance,pz=z+sin(a)*distance*(mode==='hoe'?.45:1);
      const [u,v]=screen(px,pz,h);
      if(ground?.mask?.covers(u-ox,v-oy,v-oy,h))continue;
      const size=age>.64||i%3===2?1:2;
      ctx.globalAlpha=alpha*min(ring?.84:1,(1-age)*3.5);
      ctx.fillStyle=colors[i%colors.length];
      ctx.fillRect(u-1,v-1,size+(ring||mode==='chop'?1:0),size);
      if(mode==='water'&&size>1){
        ctx.fillStyle='#d6faff';ctx.fillRect(u-1,v-2,1,2);
      }else if(spark&&size>1){
        ctx.fillStyle='#fff4ae';ctx.fillRect(u-1,v-2,1,1);
      }
    }
    if(spark&&t<.27){
      const [u,v]=screen(x,z,y+.08);
      if(!ground?.mask?.covers(u-ox,v-oy,v-oy,y+.08)){
        const n=round(3-8*t);
        ctx.globalAlpha=alpha;ctx.fillStyle='#fff7bb';
        ctx.fillRect(u-n,v,2*n+1,1);ctx.fillRect(u,v-n,1,2*n+1);
      }
    }
    ctx.restore();
  }
  return {draw};
})();
