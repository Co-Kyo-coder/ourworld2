// Sight and light live in the world grid. Turning the camera cannot reveal
// anything behind the first opaque column, even on the map or during aiming.
window.Vision=(()=>{
  'use strict';
  const {abs,round,min,max}=Math;
  function smooth(t){
    t=max(0,min(1,t));
    return t*t*(3-2*t)
  }
  const daylight=minute=>smooth(min((minute-240)/130,(1260-minute)/200));
  // The host moves companions in place, while the guest can receive a
  // fresh array for the same positions. Cache light sources by their values.
  function sameLights(previous,allies){
    if(previous?.length!==allies?.length)return false;
    for(let i=0;i<(allies?.length||0);i++){
      const source=previous[i],actor=allies[i];
      if(source.x!==actor.x||source.z!==actor.z||source.lit!==(actor.hp>0))return false
    }
    return true
  }

  // Traverse cells crossed by the segment, excluding both endpoints. The
  // near wall itself is visible. Two touching corners leave no diagonal slit.
  function clear(blocked,ax,az,bx,bz,limit){
    let x=round(ax),z=round(az);
    const endX=round(bx),endZ=round(bz);
    const sx=Math.sign(bx-ax),sz=Math.sign(bz-az);
    const dx=abs(bx-ax),dz=abs(bz-az);
    let tx=(.5+sx*(x-ax))*dz,tz=(.5+sz*(z-az))*dx;
    while(x!==endX||z!==endZ){
      if(z===endZ||x!==endX&&tx<tz-1e-9){x+=sx;tx+=dz}
      else if(x===endX||tz<tx-1e-9){z+=sz;tz+=dx}
      else{
        if(blocked(x+sx,z,limit)&&blocked(x,z+sz,limit))return false;
        x+=sx;z+=sz;tx+=dz;tz+=dx
      }
      if(x===endX&&z===endZ)break;
      if(blocked(x,z,limit))return false
    }
    return true
  }

  // Flood the exterior once per surface layer. Only enclosed floor cells
  // remain zero. As with sight, touching corners leave no diagonal gap.
  function markOutside(cells,width,height){
    const queue=[];
    function visit(i){
      if(cells[i]===0){cells[i]=1;queue.push(i)}
    }
    for(let x=0;x<width;x++){
      visit(x);visit((height-1)*width+x)
    }
    for(let z=0;z<height;z++){
      visit(z*width);visit(z*width+width-1)
    }
    for(let i=0;i<queue.length;i++){
      const n=queue[i];
      if(n%width)visit(n-1);
      if(n%width<width-1)visit(n+1);
      visit(n-width);visit(n+width)
    }
  }

  function layer(w,feet,held,smithyLit){
    const range=kind=>kind==='tower'?8:kind==='lamp'?5.5:(kind==='blastFurnace'||kind==='smithy'&&smithyLit)?4:0;
    const heldRange=range(held?.kind);
    const {left,top,width,height}=World.bounds(w);
    const walls=w.walls?.slice()||new Uint8Array(width*height),lights=[],doors=[];
    const boundary=w.home?new Uint8Array(width*height):null;
    const index=(x,z)=>(z-top)*width+x-left;
    const inBounds=(x,z)=>x>=left&&x<left+width&&z>=top&&z<top+height;
    const levels=w.levels;
    const blocked=(x,z,limit)=>inBounds(x,z)&&
      (walls[index(x,z)]||levels&&levels[index(x,z)]>=limit);
    const removed=(kind,x,z,y)=>held?.kind===kind&&held.x===x&&held.z===z&&held.y===y;
    const eye=feet+2;
    const hasPassage=w.home&&w.tiles.some(t=>t.y>eye&&w.floor(t.x,t.z,feet)===feet);
    if(w.home)for(const t of w.tiles){
      const {x,z}=t,col=w.get(x,z);
      // A two-block bank encloses a room just like a wall. A natural
      // single step stays open, while a built low wall still closes a room.
      const rim=max(feet,t.base??0)+1;
      const solid=col.includes(eye)&&!removed('block',x,z,eye);
      if(solid||col.includes(rim)&&!removed('block',x,z,rim))boundary[index(x,z)]=1;
      if(t.kind==='wall'||solid){
        walls[index(x,z)]=1
      }else if(hasPassage&&!w.roof(x,z,feet)){
        lights.push({x,z,radius:4.5,sky:true})
      }
    }
    for(const o of w.fixtures||w.objects){
      if(o.kind==='door'){
        doors.push({o,open:!!o.open});
        if(!o.open)walls[index(o.x,o.z)]=1
      }
      if(o.gone||removed(o.kind,o.x,o.z,o.y)||w.home&&o.y>=eye)continue;
      if(boundary&&o.kind==='largeCabin'&&o.y===feet){
        // Like a street house on an expedition, the cutaway keeps ambient
        // light outside. Only the desk lamp's rays stop at the walls.
        World.cabinTiles(o,(x,z,u,v,wall)=>{if(wall&&inBounds(x,z))walls[index(x,z)]=1});
        lights.push({x:o.x,z:o.z,radius:7})
      }
      // A doorway still completes the perimeter when open. Only a closed
      // solid leaf blocks light, while a low gate behaves like its rails.
      if(boundary&&(o.kind==='fence'||World.isHomeDoor(o.kind))&&o.y===feet){
        const x=round(o.x),z=round(o.z);
        if(inBounds(x,z)){
          boundary[index(x,z)]=1;
          if(o.kind==='woodDoor'){
            doors.push({o,open:!!o.open});
            if(!o.open)walls[index(x,z)]=1
          }
        }
      }
      if(o.site){
        lights.push({x:o.x,z:o.z+(o.kind==='station'?3.75:1.75),radius:5});
        if(o.kind==='station')lights.push({x:o.x,z:o.z+.4,radius:6.8})
      }
      else if(World.isMarket(o.kind))lights.push({x:o.x,z:o.z,radius:4});
      else if(o.kind==='friend'||o.kind==='npc')lights.push({x:o.x,z:o.z,radius:3,source:o});
      else if(o.lit)lights.push({x:o.x,z:o.z,radius:3.5});
      else if(o.kind==='recorder')lights.push({x:o.x,z:o.z+1,radius:6});
      else if(range(o.kind))lights.push({x:o.x,z:o.z,radius:o.roadside?6.8:range(o.kind)})
      else if(['exit','lift','hatch','console'].includes(o.kind))lights.push({x:o.x,z:o.z,radius:4})
    }
    // The restored beacon illuminates the approach from the control stand.
    // Its tower is surrounded by a solid plinth, which would block the light.
    const beaconLit=!!w.beaconRadio?.used;
    if(beaconLit)lights.push({x:w.beaconRadio.x,z:w.beaconRadio.z,radius:11});
    if(w.bridgeLights)lights.push(...w.bridgeLights);
    if(boundary)markOutside(boundary,width,height);
    const enclosed=(x,z)=>!!boundary&&inBounds(x,z)&&boundary[index(x,z)]===0;
    // Index a source into every eight-tile square touched by its radius.
    // A night-time sample only visits local sources, even on long lit roads.
    const bins=new Map(),empty=[],bin=v=>Math.floor(v/8);
    for(const l of lights){
      for(let j=bin(l.z-l.radius);j<=bin(l.z+l.radius);j++)for(let i=bin(l.x-l.radius);i<=bin(l.x+l.radius);i++){
        const k=j*65536+i;
        if(!bins.has(k))bins.set(k,[]);
        bins.get(k).push(l)
      }
    }
    const opaque=walls.includes(1)||!!levels;
    function terrainLevel(x,z){
      const i=round(x)-left,j=round(z)-top;
      return i<0||i>=width||j<0||j>=height?0:levels[i+j*width]
    }
    // Natural ridges hide lower ground, but their upper terraces can still
    // be seen from the valley. Levels are measured in whole blocks.
    function line(ax,az,bx,bz){
      if(!opaque)return true;
      const limit=levels?2+max(terrainLevel(ax,az),terrainLevel(bx,bz)):Infinity;
      return clear(blocked,ax,az,bx,bz,limit)
    }
    // Both the eye and the lamp see the facing side of a solid wall.
    // A ray to the far rim would cross the next wall segment at a slant.
    function reaches(ax,az,x,z,wall){
      if(!wall)return line(ax,az,x,z);
      const i=round(x),j=round(z),near=.5-1e-6;
      return line(ax,az,i+near*Math.sign(ax-i),j)||line(ax,az,i,j+near*Math.sign(az-j))
    }
    function sameLayer(o,outdoors){
      if(!w.home||o.y==null)return true;
      if(!outdoors&&o.y>=eye)return false;
      return o.y===feet||!w.roof(o.x,o.z,o.y)
    }
    function field(px,pz,sun,carrier,outdoors,party){
      const allies=party?.map(a=>({x:a.x,z:a.z,lit:a.hp>0}));
      const inLayer=o=>sameLayer(o,outdoors);
      const shaft=sun*.8**max(0,-feet);
      const portable=carrier&&{x:carrier.x,z:carrier.z,radius:heldRange};
      function brightArea(radius){
        if(sun<1||levels||hasPassage)return false;
        if(!opaque)return true;
        const i0=max(0,round(px)-left-radius),i1=min(width,round(px)-left+radius+1);
        for(let j=max(0,round(pz)-top-radius);j<=min(height-1,round(pz)-top+radius);j++){
          if(walls.subarray(j*width+i0,j*width+i1).includes(1))return false
        }
        return true
      }
      function at(x,z){
        if(!Number.isFinite(x+z+px+pz))return 0;
        const wall=opaque&&blocked(round(x),round(z),Infinity);
        if(!outdoors&&opaque&&!reaches(px,pz,x,z,wall))return 0;
        const ambient=hasPassage&&w.roof(x,z,feet)&&!wall?0:sun;
        if(ambient===1)return 1;
        let value=ambient;
        const sources=bins.get(bin(z)*65536+bin(x))||empty;
        for(let i=portable?-1:0;i<sources.length;i++){
          const l=i<0?portable:sources[i];
          if(l.source?.taken)continue;
          const d2=(x-l.x)**2+(z-l.z)**2;
          if(d2>=l.radius*l.radius)continue;
          const power=(l.sky?shaft:1)*smooth(1-Math.sqrt(d2)/l.radius);
          if(power>value&&reaches(l.x,l.z,x,z,wall))value=power
        }
        // A rescued islander carries the same small light away from the rescue point.
        if(allies)for(const ally of allies){
          if(!ally.lit||abs(x-ally.x)>=3||abs(z-ally.z)>=3)continue;
          const power=smooth(1-Math.hypot(x-ally.x,z-ally.z)/3);
          if(power>value&&reaches(ally.x,ally.z,x,z,wall))value=power
        }
        return round(value*255)/255
      }
      function light(o){
        if(!o.site||w.roomAt?.(px,pz)===o)return at(o.x,o.z);
        // Sample the facade, not the interior of a solid 3x3 building.
        const dx=px-o.x,dz=pz-o.z,d=max(1,abs(dx),abs(dz));
        return at(o.x+dx/d,o.z+dz/d)
      }
      // Open sky supplies a constant floor. At distance t in radii,
      // smooth(1-t) = 1-t²(3-2t) <= 1-t². Outside this conservative
      // bound even an unobstructed lamp cannot brighten a sample.
      function outdoorLights(visit){
        const k=Math.sqrt(1-sun);
        for(const l of lights)if(!l.source?.taken)visit(l.x,l.z,l.radius*k);
        if(portable)visit(portable.x,portable.z,portable.radius*k);
        if(allies)for(const ally of allies)if(ally.lit)visit(ally.x,ally.z,3*k)
      }
      return {px,pz,sun,at,light,allies,inLayer,brightArea,outdoors,enclosed,lx:carrier?.x,lz:carrier?.z,
        outdoorLights:outdoors&&!hasPassage?outdoorLights:null,full:!opaque&&!hasPassage&&sun===1,visible:o=>light(o)>0}
    }
    return {w,feet,held,heldRange,doors,field,sameLayer,opaque,enclosed,beaconLit,smithyLit}
  }

  function create(g,enabled){
    // Auto mode follows each viewer, independently of roof animation.
    // Explicit true/false still lets tests force the feature on or off.
    const open={full:true,sun:1,at:()=>1,light:()=>1,visible:()=>true,brightArea:()=>true};
    const outside={...open,outdoors:true,inLayer:o=>!g.w.home||o.y==null||!g.w.roof(o.x,o.z,o.y)};
    // Co-op players share a world, but can be on opposite sides of a wall
    // or on different floors. Never include the caches in network snapshots.
    const cache=new WeakMap();
    return function sight(p=g.p){
      const {w}=g,roof=w.home&&w.roof(p.x,p.z,p.y);
      const room=w.roomAt?.(p.x,p.z),lab=w.theme==='lab';
      if(enabled===false){
        if(!roof)return {...outside,outdoors:false};
        return {...open,inLayer:o=>o.y==null||o.y<=p.y}
      }
      const held=g.guest?g.remoteHand?.held:g.carry;
      let data=cache.get(p);
      // Research can arrive on its own during a visit, without a layout update.
      const feet=w.home?p.y:0,smithyLit=w.home&&World.knows(g.s,'furnace');
      if(!data||data.w!==w||data.feet!==feet||data.smithyLit!==smithyLit||data.beaconLit!==!!w.beaconRadio?.used||
         data.held?.kind!==held?.kind||data.held?.x!==held?.x||data.held?.z!==held?.z||data.held?.y!==held?.y||
         data.doors.some(d=>!!d.o.open!==d.open)){
        data=layer(w,feet,held,smithyLit);
        cache.set(p,data)
      }
      const inside=room||roof||data.enclosed(round(p.x),round(p.z));
      // Moonlight keeps open terrain navigable. Indoor line-of-sight and
      // darkness remain separate, including when entering a roofed tunnel.
      // The open palace gates let in ambient light. Columns inside the hall
      // still interrupt sight, even at noon when the sky is fully bright.
      const ambient=!enabled&&!inside&&!lab;
      const outdoors=ambient&&w.houseAt?.(p.x,p.z)?.style!=='palace';
      const day=daylight(g.s.minute);
      const cover=w.map?.mine?w.tile(round(p.x),round(p.z))?.cover||0:0;
      const sky=ambient?(138+117*day)*World.weather(g.s,w.map).light:day*(inside?85:255);
      const sun=lab?0:round(sky*(1-cover)+(70+60*day)*cover)/255;
      if(outdoors&&sun===1)return outside;
      const owner=g.guest?g.peer:g.p;
      const carrier=data.heldRange&&owner&&data.sameLayer(owner,outdoors)?owner:null;
      const prev=data.current;
      if(!prev||prev.outdoors!==outdoors||prev.sun!==sun||
         !outdoors&&data.opaque&&(p.x!==prev.px||p.z!==prev.pz)||
         prev.lx!==carrier?.x||prev.lz!==carrier?.z||!sameLights(prev.allies,g.run?.allies)){
        data.current=data.field(p.x,p.z,sun,carrier,outdoors,g.run?.allies)
      }
      return data.current
    }
  }
  return {create,daylight}
})();
