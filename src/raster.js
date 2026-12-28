// Camera yaw is local to the viewer. World positions, movement and saves are never rotated.
window.Iso = (() => {
  const X=22, Z=10, A=6, B=13, Y=19.5, TAU=Math.PI*2;
  const span=Math.hypot(X,Z),det=X*B+Z*A;
  // A positive step of one is a quarter revolution. Keep the orthographic
  // basis in sync so only rotate() needs trigonometry during a camera drag.
  let turn=0,c=1,s=0,xx=X,xz=-Z,yx=A,yz=B;
  function rotate(step){
    if(!Number.isFinite(step))return;
    turn=(turn+step)%4;
    if(turn<0)turn+=4;
    const nearest=Math.round(turn);
    if(Math.abs(turn-nearest)<1e-12){
      turn=nearest%4;
      c=turn===0?1:turn===2?-1:0;
      s=turn===1?1:turn===3?-1:0;
    }else{
      const yaw=turn*TAU/4;
      c=Math.cos(yaw);s=Math.sin(yaw)
    }
    xx=X*c-Z*s;xz=-X*s-Z*c;
    yx=A*c+B*s;yz=-A*s+B*c
  }
  function local(x,z){return [c*x-s*z,s*x+c*z]}
  function world(x,z){return [c*x+s*z,c*z-s*x]}
  let zoom=1,tilt=1,height=Y,depthY=det/(X*Y);
  function project(x,z,h=0){
    return [xx*x+xz*z,yx*x+yz*z-height*h]
  }
  // Keep the last rendered view available for screen-space anchors between draws.
  function captureProjection(){
    const a=xx,b=xz,c=yx,d=yz,y=height;
    return (x,z,h=0)=>[a*x+b*z,c*x+d*z-y*h]
  }
  function inverse(u,v,h=0){v+=h*height;const d=det*zoom*zoom*tilt;return [(yz*u-xz*v)/d,(xx*v-yx*u)/d]}
  function heading(x,z){
    return [(xx*x+xz*z)/(span*zoom),(xx*z-xz*x)/(span*zoom)]
  }
  function movement(u,v){return [(xx*u-xz*v)/(span*zoom),(xz*u+xx*v)/(span*zoom)]}
  const canv=(w,h)=>Object.assign(document.createElement("canvas"),{width:w,height:h});
  function hash(x,z,k=0){
    let n=Math.imul(x|0,0x19660d)^Math.imul(z|0,0x3c6ef35f)^Math.imul(k|0,197831);
    n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);return ((n^(n>>>16))>>>0)/4294967296;
  }
  const rgb=c=>typeof c==='string'?parseInt(c.slice(1),16):c;
  const shade=(c,k=1,b=0)=> {
    c=rgb(c);
    return Math.min(255,(c>>16)*k+b)<<16|Math.min(255,(c>>8&255)*k+b)<<8|Math.min(255,(c&255)*k+1.8*b);
  };
  function pix(c){return (255<<24)|((c&255)<<16)|(c&65280)|(c>>16)}
  // Gold leaf starts as small broken islands on the coast. At the keep the
  // original value, relief and dark key lines survive beneath solid metal.
  function goldCover(x,z){
    const r=Math.sqrt((x-112)**2+1.23*(z-92)**2);
    const t=Math.max(0,Math.min(1,(102-r)/76));
    return .065+.935*t*t*(3-2*t)
  }
  const bullion=[0x422432,0x573033,0x713732,0x8b472c,0xa96129,0xc57929,
    0xd89131,0xe7a334,0xf2b542,0xffcd56,0xffdc78,0xffed9c,0xfff8c7].map(pix);
  function goldLeaf(pixel,x,z,amount){
    if(!pixel)return 0;
    const speck=hash(x,z,921),cluster=hash(x>>2,z>>2,241);
    if(amount<1&&.58*cluster+.42*speck>amount+.12*(1-amount))return pixel;
    const light=((pixel&255)*3+(pixel>>8&255)*5+2*(pixel>>16&255))*.1;
    const shine=light>60&&(speck>.984||cluster<.018)?3:0;
    const band=((light-20)*.055+speck*.51+cluster)|0;
    return bullion[Math.max(0,Math.min(12,band+shine))]
  }
  // Sprite buffers are shared by every island. Keep a separate set of
  // colour variants without replacing a mesh, pick mask or elevation array.
  const foil=new WeakMap();
  function gild(model,amount,upload=true){
    const band=Math.max(1,Math.floor(amount*12));
    let bands=foil.get(model);
    if(!bands)foil.set(model,bands=[]);
    const {width:w,height:h}=model.canvas;
    let frame=bands[band];
    if(!frame){
      const canvas=canv(w,h),ctx=canvas.getContext('2d'),img=ctx.createImageData(w,h);
      const pixels=new Uint32Array(img.data.buffer);
      bands[band]=frame={ctx,img,sprite:{...model,pixels,canvas}}
    }
    const angle=model.elevation?projection():0;
    if(frame.angle!==angle||frame.revision!==model.revision){
      const source=model.pixels||new Uint32Array(model.canvas.getContext('2d').getImageData(0,0,w,h).data.buffer);
      const {pixels}=frame.sprite;
      for(let j=0,i=0;j<h;j++)for(let k=0;k<w;k++,i++)pixels[i]=goldLeaf(source[i],k,j,band/12);
      if(model.elevation)Object.assign(frame.sprite,{r:model.r,up:model.up,down:model.down});
      frame.dirty=true;
      frame.angle=angle;frame.revision=model.revision
    }
    if(upload&&frame.dirty){frame.ctx.putImageData(frame.img,0,0);frame.dirty=false}
    return frame.sprite
  }
  function buffer(w,h,depthOnly=false){
    const canvas=depthOnly?null:canv(w,h),ctx=canvas?.getContext('2d'),img=ctx?.createImageData(w,h);
    const pixels=img&&new Uint32Array(img.data.buffer);
    const depth=new Float32Array(w*h).fill(-1e5);
    let leftEdge=0,topEdge=0,rightEdge=w,bottomEdge=h;
    function setClip(rect){
      leftEdge=rect?.left??0;topEdge=rect?.top??0;
      rightEdge=rect?.right??w;bottomEdge=rect?.bottom??h
    }
    // Pixel-centre coverage, affine depth interpolation.
    function raster(a,b,c,ink,corner=null,cull=false) {
      const u=b[0]-a[0],v=b[1]-a[1],s=c[0]-a[0],t=c[1]-a[1],d=u*t-v*s;
      if(cull?d<1e-8:Math.abs(d)<1e-8)return;
      // An affine parallelogram covers a square in barycentric space. A
      // box face can therefore visit each pixel once instead of twice.
      const end=corner||c;
      const x0=Math.max(leftEdge,Math.ceil(Math.min(a[0],b[0],c[0],end[0])-.50001)),x1=Math.min(rightEdge-1,Math.floor(Math.max(a[0],b[0],c[0],end[0])-.49999));
      if(x0>x1)return;
      const y0=Math.max(topEdge,Math.ceil(Math.min(a[1],b[1],c[1],end[1])-.50001)),y1=Math.min(bottomEdge-1,Math.floor(Math.max(a[1],b[1],c[1],end[1])-.49999));
      if(y0>y1)return;
      const inv=1/d,pl=t*inv,ql=-s*inv,pm=-v*inv,qm=u*inv;
      const ax=a[0]-.5,ay=a[1]-.5,ad=a[2],bd=b[2]-ad,cd=c[2]-ad;
      // A wide wall or roof can cover hundreds of pixels per row. Intersect
      // both affine intervals once per row. The conservative rounding leaves
      // at most one extra sample at each end for the exact edge test.
      if(corner&&pixels&&typeof ink==='number'&&x1-x0>=12&&Math.abs(pl)>1e-8&&Math.abs(pm)>1e-8){
        const lowL=(pl>0?-.00001:1.00001)/pl,highL=(pl>0?1.00001:-.00001)/pl;
        const lowM=(pm>0?-.00001:1.00001)/pm,highM=(pm>0?1.00001:-.00001)/pm;
        for(let y=y0;y<=y1;y++){
          const q=y-ay,dl=q*ql,dm=q*qm;
          const startL=ax-dl/pl,startM=ax-dm/pm;
          const left=Math.max(x0,Math.floor(Math.max(startL+lowL,startM+lowM)));
          const right=Math.min(x1,Math.ceil(Math.min(startL+highL,startM+highM)));
          for(let x=left,i=y*w+left;x<=right;x++,i++){
            const r=x-ax,l=r*pl+dl,m=r*pm+dm;
            if((x===left||x===right)&&(l<-.00001||m<-.00001||l>1.00001||m>1.00001))continue;
            const dist=ad+l*bd+m*cd;
            if(depth[i]>dist+.0001)continue;
            depth[i]=dist;pixels[i]=ink
          }
        }
        return
      }
      // Long diagonal trim and roof courses can span a whole building but
      // cover only a pixel or two per row. Bound the scan by the narrowest
      // barycentric strip. Keep the exact coverage/depth test at both edges.
      const alongL=Math.abs(pl)>=Math.abs(pm),slope=alongL?pl:pm;
      const narrow=(x1-x0)*Math.abs(slope)>2;
      const step=narrow?-(alongL?ql:qm)/slope:0;
      const lo=narrow?ax+(slope>0?-.00001:1.00002)/slope:0;
      const hi=narrow?ax+(slope>0?1.00002:-.00001)/slope:0;
      for(let y=y0;y<=y1;y++){
        const q=y-ay,offset=q*step;
        const left=narrow?Math.max(x0,Math.floor(lo+offset)):x0;
        const right=narrow?Math.min(x1,Math.ceil(hi+offset)):x1;
        for(let x=left;x<=right;x++){
          const r=x-ax,l=r*pl+q*ql,m=r*pm+q*qm;
          if(l<-.00001||m<-.00001||(corner?l>1.00001||m>1.00001:l+m>1.00001))continue;
          const i=x+y*w,dist=ad+l*bd+m*cd;
          if(depth[i]>dist+.0001)continue;
          depth[i]=dist;
          if(pixels)pixels[i]=typeof ink==='function'?ink(x,y,i):ink;
        }
      }
    }
    function face(p,col,parallel=false,cull=false){
      if(parallel)raster(p[0],p[1],p[3],col,p[2]);
      else for(let i=2;i<p.length;i++)raster(p[0],p[i-1],p[i],col,null,cull)
    }
    function upload(){ctx.putImageData(img,0,0)}
    function finish(outline,sprite,present=true){
      if(outline){
        // Elevations of solid pixels are already known. Assign the outline
        // its nearest neighbour's depth and measure bounds in this same pass.
        const elevation=sprite?.elevation,ox=sprite?.ox,oy=sprite?.oy;
        let r=0,up=0,down=0;
        const lastRow=Math.min(h-1,bottomEdge);
        for(let y=Math.max(1,topEdge);y<lastRow;y++)for(let x=leftEdge,i=y*w+x;x<rightEdge;x++,i++){
          const d=depth[i];
          if(d<-999){
            if(depth[i-1]<=-999&&depth[i+1]<=-999&&depth[i-w]<=-999&&depth[i+w]<=-999)continue;
            pixels[i]=pix(0x2a3840);
            if(elevation)elevation[i]=Math.max(
              depth[i-1]>-999?elevation[i-1]:-128,depth[i+1]>-999?elevation[i+1]:-128,
              depth[i-w]>-999?elevation[i-w]:-128,depth[i+w]>-999?elevation[i+w]:-128);
          }else if(depth[i+1]>d+.55||depth[i+w]>d+.55) {
            let c=pixels[i]; pixels[i]=(c&0xff000000)|((c&0xfcfcfc)>>>1)+((c&0xfcfcfc)>>>2);
          }
          if(sprite){
            r=Math.max(r,Math.abs(x-ox)+1);up=Math.max(up,oy-y);down=Math.max(down,y-oy+1)
          }
        }
        if(sprite){sprite.r=r;sprite.up=up;sprite.down=down}
      }
      if(present)upload();
      return canvas
    }
    return {canvas,pixels,depth,face,finish,setClip,upload}
  }
  const dX=Z/X,dY=det/(X*Y);
  function coords(x,y,z,ox=0,oy=0){
    return [ox+xx*x+xz*z,oy+yx*x+yz*z-height*y,(-xz*x+xx*z)/(X*zoom)+depthY*y]
  }
  // Recover vertical elevation at each visible pixel from its affine depth.
  // At a fixed screen coordinate, the point with greater elevation is nearer.
  function elevations(buf,ox,oy,values=new Int8Array(buf.depth.length),clip){
    const {width:w,height:h}=buf.canvas;
    const k=(dX*B-A)/(det*zoom),l=(dX*Z+X)/(det*zoom*tilt),scale=height/(depthY+l*height),cap=values.BYTES_PER_ELEMENT===1?127:32767;
    const {left=0,top=0,right=w,bottom=h}=clip||{};
    if(clip)values.fill(-128);
    for(let y=top;y<bottom;y++){
      const base=l*(y+.5-oy)+k*(.5-ox);
      for(let x=left,i=y*w+x;x<right;x++,i++){
        const d=buf.depth[i];
        values[i]=d<-999?-128:Math.max(-127,Math.min(cap,Math.round((d-base-k*x)*scale)))
      }
    }
    return values
  }
  // Compile the mesh once. Face lists reference shared, writable projected
  // vertices, and each kind owns one canvas sized for its full swept bounds.
  function compile(kind){
    const faces=[],vertices=[],points=new Map();
    const tree=kind.startsWith('tree:'),bush=kind.startsWith('nature:bush:');
    const natural=tree||kind.startsWith('nature:');
    let radius=0,above=0,below=0;
    const tilt=Math.hypot(A,B);
    function vertex(p){
      const key=p.join(',');
      if(points.has(key))return points.get(key);
      const [x,y,z]=p,r=Math.hypot(x,z),out=[0.0,0.0,0.0];
      // Bend the upper branches more than the woody base. All faces at
      // a shared vertex follow the same displacement, including fruit.
      const t=Math.max(0,y-(bush?.07:.47));
      const flex=bush?t*.15:tree?Math.min(.18,t*(.012*t+.011*r)):0;
      const reach=r+flex*1.6;
      radius=Math.max(radius,reach*span);
      above=Math.max(above,reach*tilt+y*Y);
      below=Math.max(below,reach*tilt-y*Y);
      vertices.push({x,y,z,out,flex});points.set(key,out);
      return out
    }
    function face(p,col){
      const [a,b,c]=p;
      const i=a[0]-b[0],j=a[1]-b[1],k=a[2]-b[2];
      const l=c[0]-b[0],m=c[1]-b[1],n=c[2]-b[2];
      const x=j*n-k*m,y=k*l-i*n,z=i*m-j*l,length=Math.hypot(x,y,z)||1;
      faces.push({p:p.map(vertex),color:rgb(col),axis:0,x:x/length,y:y/length,z:z/length})
    }
    function box(x,y,z,w,h,d,col){
      const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,t=y+h;
      // A box has eight shared vertices and known normals. Avoid hashing
      // the same corner and normalizing the same face for each side.
      const k=[[a,y,c],[b,y,c],[b,y,e],[a,y,e],[a,t,c],[b,t,c],[b,t,e],[a,t,e]].map(vertex);
      const color=rgb(col);
      function side(axis,i,j,l,m){
        faces.push({p:[k[i],k[j],k[l],k[m]],color,axis,x:0,y:0,z:0})
      }
      side(1,3,2,6,7);
      side(2,0,1,5,4);
      side(3,2,1,5,6);
      side(4,3,0,4,7);
      side(5,4,5,6,7)
    }
    if(natural)Nature.mesh(kind,face);
    else Buildings.make(kind,{box,face});
    const ox=Math.ceil(radius)+3,oy=Math.ceil(above)+3;
    const w=ox*2,h=oy+Math.ceil(below)+3,buf=buffer(w,h);
    const sprite={canvas:buf.canvas,pixels:buf.pixels,ox,oy,r:0,up:0,down:0,
      elevation:above>=127?new Int16Array(w*h):new Int8Array(w*h)};
    return {faces,vertices,buf,sprite,natural,poses:tree||bush?new Map():null,angle:NaN}
  }
  const models=new Map();
  function geometry(kind){
    let mesh=models.get(kind);
    if(!mesh){mesh=compile(kind);models.set(kind,mesh)}
    return mesh
  }
  // The outdoor key light follows the world axes, independent of camera yaw.
  // The dim lunar arc joins the daylight arc at 21:00 and 04:00.
  function sunAt(minute){
    const night=minute<240||minute>=1260;
    const phase=night?Math.PI*(.5+((minute+180)%1440)/420):
      (minute-720)/(minute<720?480:540)*Math.PI/2;
    const east=Math.sin(phase),south=Math.cos(phase),low=east*east;
    const length=(.42+1.72*low)/span;
    const warmth=Math.max(0,Math.min(1,(minute-240)/90,(1260-minute)/120))*(.58+.74*low);
    return {minute,x:(X*east+Z*south)*length,z:(X*south-Z*east)*length,warmth}
  }
  // Original fixed canopy projection for the basic lighting setting.
  function treeShadow(kind){
    const mesh=geometry(kind);
    if(mesh.treeShadow)return mesh.treeShadow;
    const scale=20,ox=36,oy=36,buf=buffer(108,100);
    for(const {x,y,z,out} of mesh.vertices){
      out[0]=ox+(x+.46*y)*scale;out[1]=oy+(z+.24*y)*scale;out[2]=0
    }
    for(const f of mesh.faces)buf.face(f.p,pix(0x112f47));
    return mesh.treeShadow={canvas:buf.finish(false),ox,oy,scale}
  }
  const shadowScale=12;
  // Keep the current shadow usable during a pan while the next sun angle
  // is being prepared. A clock jump simply discards the pending projection.
  function sunShadow(kind,sun,prepare=false){
    const mesh=geometry(kind);
    if(mesh.shadow?.minute===sun.minute)return mesh.shadow;
    if(!prepare&&mesh.pending?.minute===sun.minute){
      mesh.shadow=mesh.pending;mesh.pending=null;
      return mesh.shadow
    }
    if(prepare&&mesh.pending?.minute===sun.minute)return mesh.pending;
    mesh.pending=null;
    // The projected vertices are scratch space. Only the finished sprite
    // and its elevation buffer survive a draw, so the sun can reuse them.
    const scale=shadowScale;
    let left=0,right=0,top=0,bottom=0;
    for(const {x,y,z,out} of mesh.vertices){
      const u=(x+sun.x*y)*scale,v=(z+sun.z*y)*scale;
      left=Math.min(left,u);right=Math.max(right,u);
      top=Math.min(top,v);bottom=Math.max(bottom,v);
      out[0]=u;out[1]=v;out[2]=y
    }
    const ox=1-Math.floor(left),oy=1-Math.floor(top);
    const width=ox+Math.ceil(right)+1,height=oy+Math.ceil(bottom)+1;
    const buf=buffer(width,height,true);
    for(const {out} of mesh.vertices){out[0]+=ox;out[1]+=oy}
    const facing=[true,sun.z<0,sun.z>0,sun.x<0,sun.x>0,true];
    for(const f of mesh.faces)if(facing[f.axis])buf.face(f.p,0,!!f.axis);
    const result={minute:sun.minute,width,height,depth:buf.depth,ox,oy,scale};
    if(prepare)mesh.pending=result;
    else mesh.shadow=result;
    return result
  }
  // The inspection lens affects only one draw pass. Movement, picking back
  // on the island and UI miniatures keep the player's original orientation.
  function withLens(step,amount,scale,draw){
    const saved=turn;
    try{
      rotate(step);
      zoom=scale;tilt=1-.79*amount;
      height=Y*(1+.22*amount)*zoom;
      depthY=dY*tilt*Y*zoom/height;
      xx*=zoom;xz*=zoom;yx*=zoom*tilt;yz*=zoom*tilt;
      return draw()
    }finally{
      zoom=tilt=1;height=Y;depthY=dY;
      turn=saved;rotate(0)
    }
  }
  const projection=()=>tilt===1&&zoom===1?turn:turn+'|'+tilt+'|'+zoom;
  function closeBuffer(mesh){
    // Bound the cache to one enlarged buffer per visible mesh.
    if(mesh.detail?.capacity>=zoom)return mesh.detail;
    const capacity=Math.max(1,Math.ceil(zoom*2)/2);
    const ox=Math.ceil(mesh.sprite.ox*capacity),oy=Math.ceil(mesh.sprite.oy*capacity*1.23);
    const w=2*ox,h=oy+Math.ceil((mesh.sprite.canvas.height-mesh.sprite.oy)*capacity*1.23);
    const buf=buffer(w,h);
    return mesh.detail={capacity,buf,sprite:{canvas:buf.canvas,pixels:buf.pixels,ox,oy,elevation:new Int16Array(w*h)}}
  }
  // One shared frame per bend and variant. Keep separate elevation buffers
  // so picking an earlier tree still uses the pose that was drawn for it.
  function foliageFrame(mesh,sway){
    let frame=mesh.poses.get(sway);
    if(!frame){
      const {ox,oy,canvas,elevation}=mesh.sprite,buf=buffer(canvas.width,canvas.height);
      frame={buf,sprite:{canvas:buf.canvas,pixels:buf.pixels,ox,oy,elevation:elevation.slice()}};
      mesh.poses.set(sway,frame)
    }
    return frame
  }
  function model(kind,sway=0,clip=null,upload=true){
    const mesh=geometry(kind);
    const close=tilt!==1||zoom!==1;
    if(close||!mesh.poses)sway=0;
    const frame=close?closeBuffer(mesh):sway?foliageFrame(mesh,sway):mesh,key=projection();
    const {vertices,faces}=mesh,{buf,sprite}=frame;
    if(frame.angle===key){
      const prev=frame.clip;
      if(!prev||clip&&clip.left>=prev.left&&clip.top>=prev.top&&
         clip.right<=prev.right&&clip.bottom<=prev.bottom){
        if(upload&&frame.dirty){buf.upload();frame.dirty=false}
        return sprite
      }
      // Multiple instances of one mesh can expose different sides. Finish
      // the whole sprite once and share it for the rest of this projection.
      clip=null
    }
    const {ox,oy,elevation}=sprite;
    buf.setClip(clip);
    buf.depth.fill(-1e5);buf.pixels.fill(0);
    // Horizontal view direction = world(Z / X, 1). A box only draws
    // its nearest X and Z faces, even between cardinal directions.
    const vx=-xz/(X*zoom),vz=xx/(X*zoom);
    const sx=-.15*c+.12*s,sz=.15*s+.12*c;
    const light=[0,vz>0?.79+sz:0,vz<0?.79-sz:0,vx>0?.79+sx:0,vx<0?.79-sx:0,1.04];
    for(let i=0;i<vertices.length;i++){
      let {x,y,z,out,flex}=vertices[i];
      if(sway&&flex){
        const lean=flex*sway/3;
        y-=lean*(.19*x+.04*sway);
        x+=lean;z+=lean*.31
      }
      out[0]=ox+xx*x+xz*z;out[1]=oy+yx*x+yz*z-height*y;out[2]=vx*x+vz*z+depthY*y
    }
    const mirror=kind.startsWith('palace:');
    for(let i=0;i<faces.length;i++){
      const f=faces[i];
      let factor=light[f.axis];
      if(!f.axis){
        // Two-sided sails and beams use the normal facing the lens.
        const sign=f.x*vx+f.y*depthY+f.z*vz>0?1:-1;
        factor=.79+sign*(.24*f.y+sx*f.x+sz*f.z)
      }
      // Tree rings have consistent winding. Cull each triangle separately
      // as the two triangles of a needle cluster need not be coplanar.
      if(mirror&&factor>0&&factor<1)factor+=.34*(1-factor);
      if(factor)buf.face(f.p,pix(f.color===0&&(kind==='boat'||kind.startsWith('boat:'))?0:shade(f.color,factor,Math.max(0,1-factor)*20)),f.axis!==0,mesh.natural)
    }
    elevations(buf,ox,oy,elevation,clip);
    buf.finish(true,sprite,upload);
    frame.dirty=!upload;
    frame.angle=key;frame.clip=clip;
    sprite.revision=(sprite.revision||0)+1;
    return sprite
  }
  // The model canvas encloses every yaw. Reject offscreen sections of a
  // large structure before rotating its vertices or touching its pixels.
  function visibleModel(kind,x,y,w,h,sway=0,upload=true){
    if(tilt===1&&zoom===1){
      const {ox,oy,canvas}=geometry(kind).sprite;
      if(x+ox<=0||x-ox>=w||y+canvas.height-oy<=0||y-oy>=h)return null;
      // Large buildings may expose only a strip at the viewport edge.
      // The one-pixel apron supplies neighbouring depths for the outline.
      // Repeated small props and palace sections share complete sprites.
      if(kind.startsWith('house:')){
        const left=Math.max(0,Math.floor(ox-x)-1),right=Math.min(canvas.width,Math.ceil(ox-x+w)+1);
        const top=Math.max(0,Math.floor(oy-y)-1),bottom=Math.min(canvas.height,Math.ceil(oy-y+h)+1);
        if(left||top||right<canvas.width||bottom<canvas.height)return model(kind,0,{left,right,top,bottom},upload)
      }
    }
    return model(kind,sway,null,upload)
  }
  // The terrain compositor reads typed arrays, never the sprite canvas.
  // A later drawImage request can upload the same pixels on demand.
  function structureModel(kind,x,y,w,h,cover){
    const raw=visibleModel(kind,x,y,w,h,0,false);
    return raw&&cover?gild(raw,cover,false):raw
  }
  function draw(ctx,kind,x,y){const m=model(kind);ctx.drawImage(m.canvas,Math.round(x)-m.ox,Math.round(y)-m.oy)}
  function ellipse(ctx,x,y,rx,ry,col){
    ctx.fillStyle=col;
    for(let i=-Math.floor(ry);i<=ry;i++){
      let w=Math.round(rx*Math.sqrt(1-(i/ry)**2));ctx.fillRect(Math.round(x)-w,Math.round(y)+i,2*w+1,1)
    }
  }
  return {get turn(){return turn},rotate,local,world,heading,movement,project,inverse,canv,hash,rgb,shade,pix,goldCover,goldLeaf,gild,buffer,coords,elevations,model,visibleModel,structureModel,withLens,projection,captureProjection,sunAt,sunShadow,shadowScale,treeShadow,draw,ellipse,TAU,get Y(){return height}}
})();
