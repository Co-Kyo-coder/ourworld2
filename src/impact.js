// Short contact effects. Replaying the same job at another camera angle
// projects the same particles, with no emitter state to update or discard.
window.Impact=(()=>{
  const {cos,sin,round,min}=Math;
  const soil=['#7d4a33','#db9554','#513539','#ad663c'];
  const stone=['#53617b','#c7dadd','#818295','#efbd72'];
  const dust=['#f8dfac','#e7b674','#ffedc6'];
  const finishes={
    grass:['#84bf47','#ddff7a','#359252'],sand:dust,rock:stone,path:soil,
    paving:['#abb5ca','#ede5da','#747794'],planks:['#e6a051','#9e5436','#ffce80']
  };
  // Precompute the clockwise sweep on the same pixel grid as the character.
  const rim=[];
  for(let y=-9;y<=9;y++)for(let x=-9;x<=9;x++){
    const r=Math.hypot(x,y);
    if(r>=6.5&&r<9.5)rim.push([x,y,(Math.atan2(x,-y)/Iso.TAU+1)%1])
  }
  function progress(fill,job,x,y){
    if(job.hit&&!job.success)return;
    const amount=min(1,job.progress/job.impact);
    for(let j=-10;j<=10;j++){
      const half=Math.floor(Math.sqrt(110-j*j));
      fill(x-half,y+j,half*2+1,1,'#182232e8')
    }
    for(const [u,v,t] of rim){
      const color=job.hit?'#90f1be':t>=amount?'#536477':amount-t<.045?'#fff8d0':'#ffc657';
      fill(x+u,y+v,1,1,color)
    }
    if(job.hit){
      for(let i=0;i<3;i++)fill(x-4+i,y+i,2,2,'#d6ffe1');
      for(let i=0;i<6;i++)fill(x-2+i,y+2-i,2,2,'#d6ffe1')
    }else{
      for(let i=0;i<7;i++)fill(x-4+i,y+3-i,2,2,'#e9a655');
      fill(x-2,y-4,4,2,'#e4f6ef');fill(x+1,y-3,2,2,'#e4f6ef');
      fill(x+2,y-2,2,job.tool==='axe'?5:3,'#b3d1d6');
      if(job.tool==='axe')fill(x,y-1,2,3,'#e4f6ef')
    }
  }
  // Particle count, travel and peak height (in tiles), then colours.
  const bursts={
    chop:[8,.77,.51,['#f9bf69','#9a5631','#ffdb97','#75ac40']],
    dig:[8,.69,.53,soil],
    demolish:[10,.9,.62,stone],
    hoe:[6,.56,.29,soil],
    build:[6,.64,.46,['#fff9d2','#ffb43b','#ffdf65']],
    shape:[9,.57,.43,stone],
    place:[11,.86,.13,dust],
    put:[9,.76,.12,dust],
    take:[7,.55,.24,dust],
    seed:[4,.32,.18,['#ffe6a2','#8d5432','#d79545']],
    water:[7,.46,.37,['#55ccf8','#299bdf','#89e8ff']],
    terraform:[11,.61,.38,['#56edcc','#affff3','#28ab99']],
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
    const tapping=job?.hold&&!job.hit&&job.swing>=.5;
    if(!tapping&&(!job?.success||job.hit===false))return;
    const {mode,kind,progress,impact=.5}=job;
    if(!Object.hasOwn(bursts,mode))return;
    const t=tapping?(job.swing-.5)*2:(progress-impact)/(1-impact);
    if(!(t>=0&&t<1))return;
    const [n,d,h,palette]=bursts[mode];
    const count=tapping?3:n,reach=tapping?d*.56:d,peak=tapping?h*.55:h;
    const rock=mode==='dig'&&(kind==='ore'||kind==='rock');
    const terrain=mode==='terraform';
    const colors=rock?stone:terrain?finishes[kind]||palette:palette;
    const spark=rock||mode==='build'||mode==='shape'||terrain,ring=palette===dust;
    let {x,y,z}=job;
    if(mode==='shape'){
      // Emit chips from the new tread or just in front of the cut riser.
      const up=World.stairDirs[kind];
      if(kind==='slab')y-=.5;
      if(up){x-=up.dx*.12;z-=up.dz*.12;y-=.26}
    }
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
      ctx.fillStyle=terrain&&i%3===2?palette[i%2]:colors[i%colors.length];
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
        ctx.globalAlpha=alpha;ctx.fillStyle=terrain?'#cdfff0':'#fff7bb';
        ctx.fillRect(u-n,v,2*n+1,1);ctx.fillRect(u,v-n,1,2*n+1);
      }
    }
    ctx.restore();
  }
  // Small tufts roll up from the heel, then split into airborne grains.
  // Bake mirrored pixel sprites lazily, keeping the curl pointed outwards.
  const powder=[
    [
      '          3',
      '      3333',
      '     333333',
      '     3322223  3',
      '   333222223',
      '  33322222221',
      '  32222222211',
      '  122222111  22',
      '   11111     1',
      '  2'
    ],[
      '    3  3333',
      '      333333  3',
      ' 33  33222233',
      '    332222223',
      '   3333222211  2',
      '  333222211 33',
      '  33222221 3223',
      '  1222221  2211',
      '   11111    11',
      ' 2      3',
      ' 1'
    ],[
      '       333    3',
      '  3   32232',
      '      22211',
      '      111     2',
      '   33     3',
      '  3322     332',
      '  2211    3221',
      ' 1         11',
      '       2'
    ]
  ];
  const puffs=[];
  function puff(ctx,x,y,{size,age,flip},snow){
    const frame=age<.27?0:age<.64?1:2,key=frame+3*flip+6*snow;
    if(!puffs[key]){
      const colors=snow?['#53759f','#b3d4ed','#ffffff']:['#b37b52','#f9d69a','#fff5d1'];
      const art=puffs[key]=Iso.canv(16,11),c=art.getContext('2d');
      powder[frame].forEach((line,j)=>{
        for(let i=0;i<line.length;i++)if(line[i]!==' '){
          c.fillStyle=colors[line[i]-1];c.fillRect(flip?15-i:i,j,1,1)
        }
      })
    }
    ctx.drawImage(puffs[key],x-round(8*size),y-round(6*size),round(16*size),round(11*size))
  }
  return {draw,progress,puff};
})();
