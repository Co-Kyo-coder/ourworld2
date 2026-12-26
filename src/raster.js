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
  function buffer(w,h,depthOnly=false){
    const canvas=depthOnly?null:canv(w,h),ctx=canvas?.getContext('2d'),img=ctx?.createImageData(w,h);
    const pixels=img&&new Uint32Array(img.data.buffer);
    const depth=new Float32Array(w*h).fill(-1e5);
    // Pixel-centre coverage, affine depth interpolation.
    function raster(a,b,c,ink,corner=null,cull=false) {
      const u=b[0]-a[0],v=b[1]-a[1],s=c[0]-a[0],t=c[1]-a[1],d=u*t-v*s;
      if(cull?d<1e-8:Math.abs(d)<1e-8)return;
      // An affine parallelogram covers a square in barycentric space. A
      // box face can therefore visit each pixel once instead of twice.
      const end=corner||c;
      const x0=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0],end[0])-.50001)),x1=Math.min(w-1,Math.floor(Math.max(a[0],b[0],c[0],end[0])-.49999));
      const y0=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1],end[1])-.50001)),y1=Math.min(h-1,Math.floor(Math.max(a[1],b[1],c[1],end[1])-.49999));
      if(x0>x1||y0>y1)return;
      const inv=1/d,pl=t*inv,ql=-s*inv,pm=-v*inv,qm=u*inv;
      const ax=a[0]-.5,ay=a[1]-.5,ad=a[2],bd=b[2]-ad,cd=c[2]-ad;
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const r=x-ax,q=y-ay,l=r*pl+q*ql,m=r*pm+q*qm;
        if(l<-.00001||m<-.00001||(corner?l>1.00001||m>1.00001:l+m>1.00001))continue;
        const i=x+y*w,dist=ad+l*bd+m*cd;
        if(depth[i]>dist+.0001)continue;
        depth[i]=dist;
        if(pixels)pixels[i]=typeof ink==='function'?ink(x,y,i):ink;
      }
    }
    function face(p,col,parallel=false,cull=false){
      if(parallel)raster(p[0],p[1],p[3],col,p[2]);
      else for(let i=2;i<p.length;i++)raster(p[0],p[i-1],p[i],col,null,cull)
    }
    function finish(outline){
      if(outline){
        for(let i=w;i<pixels.length-w;i++) {
          let d=depth[i];
          if(d<-999){
            if(depth[i-1]>-999||depth[i+1]>-999||depth[i-w]>-999||depth[i+w]>-999)pixels[i]=pix(0x2a3840);
          }else if(depth[i+1]>d+.55||depth[i+w]>d+.55) {
            let c=pixels[i]; pixels[i]=(c&0xff000000)|((c&0xfcfcfc)>>>1)+((c&0xfcfcfc)>>>2);
          }
        }
      }
      ctx.putImageData(img,0,0);return canvas
    }
    return {canvas,pixels,depth,face,finish}
  }
  const dX=Z/X,dY=det/(X*Y);
  function coords(x,y,z,ox=0,oy=0){
    return [ox+xx*x+xz*z,oy+yx*x+yz*z-height*y,(-xz*x+xx*z)/(X*zoom)+depthY*y]
  }
  // Recover vertical elevation at each visible pixel from its affine depth.
  // At a fixed screen coordinate, the point with greater elevation is nearer.
  function elevations(buf,ox,oy,values=new Int8Array(buf.depth.length)){
    const {width:w,height:h}=buf.canvas;
    const k=(dX*B-A)/(det*zoom),l=(dX*Z+X)/(det*zoom*tilt),scale=height/(depthY+l*height),cap=values.BYTES_PER_ELEMENT===1?127:32767;
    for(let y=0,i=0;y<h;y++){
      const base=l*(y+.5-oy)+k*(.5-ox);
      for(let x=0;x<w;x++,i++){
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
    function face(p,col,axis=0){
      const [a,b,c]=p;
      const i=a[0]-b[0],j=a[1]-b[1],k=a[2]-b[2];
      const l=c[0]-b[0],m=c[1]-b[1],n=c[2]-b[2];
      const x=j*n-k*m,y=k*l-i*n,z=i*m-j*l,length=Math.hypot(x,y,z)||1;
      faces.push({p:p.map(vertex),color:rgb(col),axis,x:x/length,y:y/length,z:z/length})
    }
    function box(x,y,z,w,h,d,col){
      const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,t=y+h;
      const k=[[a,y,c],[b,y,c],[b,y,e],[a,y,e],[a,t,c],[b,t,c],[b,t,e],[a,t,e]];
      face([k[3],k[2],k[6],k[7]],col,1);
      face([k[0],k[1],k[5],k[4]],col,2);
      face([k[2],k[1],k[5],k[6]],col,3);
      face([k[3],k[0],k[4],k[7]],col,4);
      face([k[4],k[5],k[6],k[7]],col,5)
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
  // From first light at 04:00 to dusk at 21:00. Use the original world
  // axes, never the player's current camera yaw. A ray drops one block
  // while travelling (x,z), with the shortest shadows at local noon.
  function sunAt(minute){
    const phase=(minute-720)/(minute<720?480:540)*Math.PI/2;
    const east=Math.sin(phase),south=Math.cos(phase),low=east*east;
    const length=(.42+1.72*low)/span;
    return {minute,x:(X*east+Z*south)*length,z:(X*south-Z*east)*length,warmth:.58+.74*low}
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
  // Retain only the latest sun angle per mesh, including its highest
  // intersection so it can cast onto terraces and other meshes.
  function sunShadow(kind,sun){
    const mesh=geometry(kind);
    if(mesh.shadow?.minute===sun.minute)return mesh.shadow;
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
    return mesh.shadow={minute:sun.minute,width,height,depth:buf.depth,ox,oy,scale}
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
  function model(kind,sway=0){
    const mesh=geometry(kind);
    const close=tilt!==1||zoom!==1;
    if(close||!mesh.poses)sway=0;
    const frame=close?closeBuffer(mesh):sway?foliageFrame(mesh,sway):mesh,key=projection();
    const {vertices,faces}=mesh,{buf,sprite}=frame;
    if(frame.angle===key)return sprite;
    const {ox,oy,elevation}=sprite,{width:w,height:h}=sprite.canvas;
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
      if(factor)buf.face(f.p,pix(shade(f.color,factor,Math.max(0,1-factor)*20)),f.axis!==0,mesh.natural)
    }
    buf.finish(true);
    elevations(buf,ox,oy,elevation);
    let r=0,up=0,down=0;
    for(let y=1,i=w;y<h-1;y++)for(let x=0;x<w;x++,i++)if(buf.pixels[i]){
      if(buf.depth[i]<-999)elevation[i]=Math.max(
        buf.depth[i-1]>-999?elevation[i-1]:-128,buf.depth[i+1]>-999?elevation[i+1]:-128,
        buf.depth[i-w]>-999?elevation[i-w]:-128,buf.depth[i+w]>-999?elevation[i+w]:-128);
      r=Math.max(r,Math.abs(x-ox)+1);up=Math.max(up,oy-y);down=Math.max(down,y-oy+1)
    }
    sprite.r=r;sprite.up=up;sprite.down=down;frame.angle=key;
    return sprite
  }
  function draw(ctx,kind,x,y){const m=model(kind);ctx.drawImage(m.canvas,Math.round(x)-m.ox,Math.round(y)-m.oy)}
  function ellipse(ctx,x,y,rx,ry,col){
    ctx.fillStyle=col;
    for(let i=-Math.floor(ry);i<=ry;i++){
      let w=Math.round(rx*Math.sqrt(1-(i/ry)**2));ctx.fillRect(Math.round(x)-w,Math.round(y)+i,2*w+1,1)
    }
  }
  return {get turn(){return turn},rotate,local,world,heading,movement,project,inverse,canv,hash,rgb,shade,pix,buffer,coords,elevations,model,withLens,projection,captureProjection,sunAt,sunShadow,shadowScale,treeShadow,draw,ellipse,TAU,get Y(){return height}}
})();
