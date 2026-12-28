'use strict';
// Coordinates are inclusive. Each flight starts on its low end, heading uphill.
module.exports=function terraces(m,relief){
  const {grid}=m;
  const levels=grid.map((row,z)=>Array.from(row,(_,x)=>parseInt(m.elevation?.[z][x]||'0',36)));
  const flights=[];
  function shelf(x,z,u,v,height){
    for(let j=z;j<=v;j++)for(let i=x;i<=u;i++){
      const c=grid[j][i];
      if('~=fFm'.includes(c))continue;
      levels[j][i]=c==='^'?Math.min(m.theme==='snow'?12:7,levels[j][i]+height):height
    }
  }
  function link(kind,x,z,dir,width,length=4){
    const [dx,dz]={N:[0,-1],E:[1,0],S:[0,1],W:[-1,0]}[dir];
    const low=levels[z-dz][x-dx],high=levels[z+length*dz][x+length*dx];
    flights.push({kind,x,z,dx,dz,width,length,low,high});
  }
  const stairs=(...args)=>link('stairs',...args),ramp=(...args)=>link('ramp',...args);
  if(relief){
    for(const box of relief.shelves)shelf(...box);
    for(const f of relief.links)link(...f)
  }else if(m.id==='snowpost'){
    // Forest shelf above White Sail Bay, with a second ascent to the relay.
    shelf(13,103,66,148,2);
    shelf(22,93,58,102,2);
    shelf(14,64,53,92,2);
    shelf(21,34,54,63,4);
    shelf(55,28,90,58,4);
    shelf(57,22,79,27,2);
    shelf(62,27,79,31,2);
    stairs(12,123,'E',3);stairs(21,96,'E',3);
    ramp(56,72,'W',3);stairs(70,60,'N',3);stairs(40,32,'S',3);
    ramp(37,151,'N',3,6);stairs(55,150,'N',3);
    ramp(69,118,'W',5,5);stairs(68,127,'W',3);
    ramp(55,88,'W',3,6);stairs(43,65,'N',3);
    stairs(68,22,'S',3,3);
    stairs(71,30,'S',5);ramp(94,41,'W',3,8);stairs(87,61,'N',2,6);
    // A stepped pass between the research centre and the eastern crossing.
    shelf(129,80,174,102,2);shelf(140,103,161,114,2);
    shelf(140,84,160,99,4);
    ramp(126,91,'E',3,6);stairs(127,84,'E',3);
    stairs(139,90,'E',3);ramp(163,88,'W',2,6);
    stairs(147,101,'N',3);ramp(150,117,'N',3,6);
    ramp(143,117,'N',3);stairs(169,78,'S',3);ramp(177,98,'W',3,6);
    // Armoury, east coast switchback and southern overlook.
    shelf(185,34,232,72,2);shelf(193,40,214,58,4);
    ramp(182,51,'E',5,6);stairs(183,57,'E',3);
    stairs(201,60,'N',3,2);stairs(202,38,'S',3);ramp(227,75,'N',2,6);
    shelf(158,143,198,169,2);shelf(168,146,186,157,4);
    stairs(174,141,'S',3);ramp(181,140,'S',3);
    ramp(156,160,'E',5,6);stairs(200,151,'W',3);
    ramp(188,150,'W',5,6);stairs(166,155,'E',5);stairs(178,159,'N',3);
  }else if(m.id==='tideport'){
    // A raised shopping promenade and the upper concourse above it.
    shelf(89,128,148,175,2);shelf(98,98,155,127,4);
    ramp(126,178,'N',5,6);stairs(112,177,'N',5);stairs(141,177,'N',5);
    for(const z of [133,149,165]){
      ramp(87,z,'E',3,3);stairs(149,z,'W',3)
    }
    stairs(126,129,'N',3);stairs(108,129,'N',3,3);stairs(141,129,'N',3,3);
    ramp(94,106,'E',5,8);ramp(160,105,'W',3,8);
    stairs(126,94,'S',3,6);
    // Freight yard and power plant, with separate service and truck access.
    shelf(189,115,231,173,2);shelf(184,138,188,173,2);shelf(202,138,225,162,4);
    ramp(186,121,'E',3,6);ramp(186,134,'E',3,6);stairs(183,165,'E',3);
    stairs(204,113,'S',2);stairs(218,113,'S',2);
    ramp(206,135,'S',5,6);stairs(206,164,'N',5);stairs(201,152,'E',3);
    stairs(216,166,'N',3);ramp(198,175,'N',3);stairs(219,175,'N',3);
    // Port authority up on the north headland.
    shelf(102,24,161,52,2);shelf(107,29,145,51,4);
    stairs(126,21,'S',3,4);stairs(126,26,'S',5,3);
    // The three-wide south door opens one tile west of the gangway centre.
    // Leave the threshold at z=51 and the first boarding plank at z=56 flat.
    stairs(125,55,'N',3);
    ramp(164,44,'W',3,6);ramp(148,44,'W',3,6);
  }else if(m.id==='isobar'){
    shelf(2,8,17,23,2);shelf(43,8,58,23,2);shelf(22,2,38,16,2);
    stairs(9,25,'N',3);stairs(51,25,'N',3);
    ramp(21,20,'W',3,5);ramp(39,20,'E',3,5);stairs(30,19,'N',3);
  }else if(m.id==='quarantine'){
    shelf(3,23,20,52,2);shelf(48,23,65,52,2);shelf(21,2,47,26,2);
    for(const z of [31,45]){
      ramp(23,z,'W',3,5);ramp(45,z,'E',3,5)
    }
    shelf(3,53,20,54,2);shelf(48,53,65,54,2);
    stairs(34,28,'N',3)
  }
  // Carry the edge past narrow spurs so there are no isolated ledges
  // between a cliff and an ore vein, service wall or forest.
  const margins={
    snowpost:[
      [182,34,184,46,2],[154,143,157,150,2],[201,73,208,74,2],
      [224,73,225,75,2],[54,79,55,81,2],[152,114,155,114,0],
      [161,107,161,110,0],[66,134,66,139,0],[140,106,140,108,0],
      [85,59,85,61,4],[160,113,161,114,0],[144,100,145,101,4],
      [70,20,71,21,0],[138,103,138,103,2]
    ],
    tideport:[[89,152,89,160,0],[99,97,99,97,4]],
    quarantine:[[25,26,32,26,0],[36,26,43,26,0]]
  };
  for(const box of margins[m.id]||[])shelf(...box);
  for(const f of flights){
    const {x,z,dx,dz,width,length,low,high}=f;
    const problems=new Set();
    for(let i=-1;i<=length;i++)for(let j=-Math.floor(width/2);j<width/2;j++){
      const a=x+dx*i-dz*j,b=z+dz*i+dx*j;
      if(!'.:'.includes(grid[b][a])&&!(i<0&&grid[b][a]==='='))problems.add(grid[b][a]+[a,b]);
      if(i===-1||i===length){
        if(levels[b][a]!== (i<0?low:high))problems.add('edge'+[a,b]);
      }else levels[b][a]=Math.floor(low+(high-low)*(i+.5)/length);
      for(const o of m.objects)if(o.x===a&&o.z===b&&!['lamp','sign'].includes(o.kind))problems.add(o.kind+[a,b]);
      for(const v of m.vehicles||[])if(a>=v.x&&a<v.x+v.w&&b>=v.z&&b<v.z+v.d)problems.add('car')
    }
    if(high<=low||problems.size)throw Error([m.id,x,z,low,high,...problems].join(' '));
  }
  m.elevation=levels.map(row=>row.map(y=>y.toString(36)).join(''));
  m.inclines=flights;
  m.layout++
}
