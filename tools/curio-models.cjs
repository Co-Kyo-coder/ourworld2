'use strict';

// Used both by the build and directly in the offline viewer.
function encodeGLB({id,name,boxes,palette,scale,translation,yaw=0}){
  const solids=boxes.map(([x,y,z,w,h,d,color])=>({
    lo:[x-w/2,y,z-d/2],hi:[x+w/2,y+h,z+d/2],color
  }));
  const positions=[],normals=[],groups=new Map(),eps=1e-7;
  // Subtract the covered part of a face, keeping up to four edge strips.
  function cut([l,b,r,t],u,v,other){
    const x=Math.max(l,other.lo[u]),y=Math.max(b,other.lo[v]);
    const X=Math.min(r,other.hi[u]),Y=Math.min(t,other.hi[v]);
    if(X-x<=eps||Y-y<=eps)return [[l,b,r,t]];
    const strips=[];
    if(x-l>eps)strips.push([l,b,x,t]);
    if(r-X>eps)strips.push([X,b,r,t]);
    if(y-b>eps)strips.push([x,b,X,y]);
    if(t-Y>eps)strips.push([x,Y,X,t]);
    return strips
  }
  for(const [i,box] of solids.entries()){
    for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
      const u=(axis+1)%3,v=(axis+2)%3,plane=(sign>0?box.hi:box.lo)[axis];
      let faces=[[box.lo[u],box.lo[v],box.hi[u],box.hi[v]]];
      for(let j=0;j<solids.length&&faces.length;j++){
        if(j===i)continue;
        const other=solids[j];
        const near=sign>0?other.lo:other.hi,far=sign>0?other.hi:other.lo;
        const reach=sign*(far[axis]-plane);
        // Later boxes win coplanar ties, matching the game's depth test.
        if(sign*(near[axis]-plane)>eps||reach< -eps||reach<=eps&&j<i)continue;
        if(other.lo[u]>=box.hi[u]||other.hi[u]<=box.lo[u]||
           other.lo[v]>=box.hi[v]||other.hi[v]<=box.lo[v])continue;
        faces=faces.flatMap(rect=>cut(rect,u,v,other))
      }
      for(const [l,b,r,t] of faces){
        const start=positions.length/3,p=[0,0,0],normal=[0,0,0];
        p[axis]=plane;normal[axis]=sign;
        for(const [x,y] of [[l,b],[r,b],[r,t],[l,t]]){
          p[u]=x;p[v]=y;
          for(let a=0;a<3;a++)positions.push(p[a]*scale+translation[a]);
          normals.push(...normal)
        }
        if(!groups.has(box.color))groups.set(box.color,[]);
        const order=sign>0?[0,1,2,0,2,3]:[0,2,1,0,3,2];
        for(const index of order)groups.get(box.color).push(start+index)
      }
    }
  }
  const pos=new Float32Array(positions),norm=new Float32Array(normals);
  const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x);
  for(let i=0;i<pos.length;i++){
    min[i%3]=Math.min(min[i%3],pos[i]);max[i%3]=Math.max(max[i%3],pos[i])
  }
  const vertexCount=pos.length/3;
  const bufferViews=[pos,norm].map((data,i)=>({buffer:0,byteOffset:i*pos.byteLength,byteLength:data.byteLength,target:34962}));
  const accessors=[{bufferView:0,componentType:5126,count:vertexCount,type:'VEC3',min,max},
    {bufferView:1,componentType:5126,count:vertexCount,type:'VEC3'}];
  const materials=[],primitives=[],indices=[];
  const linear=hex=>{
    const x=parseInt(hex,16)/255;
    return x<=.04045?x/12.92:((x+.055)/1.055)**2.4
  };
  const Index=vertexCount>=65535?Uint32Array:Uint16Array;
  for(const [color,values] of groups){
    const rgb=palette[color].slice(1).match(/../g).map(linear);
    primitives.push({attributes:{POSITION:0,NORMAL:1},indices:accessors.length,material:materials.length});
    materials.push({name:color,pbrMetallicRoughness:{baseColorFactor:[...rgb,1],metallicFactor:0,roughnessFactor:.8}});
    accessors.push({bufferView:2,byteOffset:indices.length*Index.BYTES_PER_ELEMENT,
      componentType:Index===Uint16Array?5123:5125,count:values.length,type:'SCALAR'});
    indices.push(...values)
  }
  const idx=new Index(indices),offset=pos.byteLength+norm.byteLength;
  bufferViews.push({buffer:0,byteOffset:offset,byteLength:idx.byteLength,target:34963});
  const bytes=offset+idx.byteLength;
  const node={name,mesh:0};
  if(yaw)node.rotation=[0,Math.sin(yaw/2),0,Math.cos(yaw/2)];
  const gltf={asset:{version:'2.0',generator:'Tidehaven'},scene:0,scenes:[{nodes:[0]}],
    nodes:[node],meshes:[{name:id,primitives}],materials,accessors,bufferViews,buffers:[{byteLength:bytes}]};
  const json=new TextEncoder().encode(JSON.stringify(gltf));
  const align=n=>(n+3)&~3,chunk=20+align(json.length);
  const result=new Uint8Array(chunk+8+align(bytes)),view=new DataView(result.buffer);
  const write=(i,n)=>view.setUint32(i,n,true);
  write(0,0x46546c67);write(4,2);write(8,result.length);
  write(12,chunk-20);write(16,0x4e4f534a);
  result.fill(32,20,chunk);result.set(json,20);
  write(chunk,align(bytes));write(chunk+4,0x004e4942);
  let at=chunk+8;
  for(const array of [pos,norm,idx]){
    result.set(new Uint8Array(array.buffer),at);at+=array.byteLength
  }
  return result
}

function modelFiles({World,ItemModels}){
  const files={};
  for(const k of World.collectibles){
    const model=ItemModels.collectible(k);
    files['GLB/'+model.name+'.glb']=Buffer.from(encodeGLB(model));
    files['JSON/'+model.name+'.json']=Buffer.from(JSON.stringify(model))
  }
  files['说明.txt']=Buffer.from([
    '潮汐小岛 · 工艺品模型',
    'GLB 目录包含带颜色材质的 glTF 2.0 模型，可直接导入 Blender 等工具。模型采用图鉴展示比例，并非实物尺寸。',
    'JSON 目录保留游戏原始方块和色板。boxes 的每一项依次为 x、y、z、宽、高、深、色板键。',
    'x 和 z 是方块底面中心，y 是底面高度。Y 轴向上，Z 轴朝前。同一平面重叠时，排列靠后的方块优先显示。',
    '原始坐标先乘以 scale，再加上 translation 得到网格坐标。节点绕 Y 轴旋转 yaw 弧度。'
  ].join('\r\n'));
  return files
}
module.exports={encodeGLB,modelFiles};
