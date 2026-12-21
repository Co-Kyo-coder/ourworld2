// Optional asset build. Node 24, Playwright + Edge, AstraLayering's wasm-runner.ts and adjacent wasm/.
// node tools/youba-live2d.cjs <path to AstraLayering/.agents/skills/live2d-maker/cubism-export/wasm-runner.ts>
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const dir=path.resolve(__dirname,'../dist/Youba-Live2D');
const write=(name,data)=>{
  const file=path.resolve(dir,name);
  if(!file.startsWith(dir+path.sep))throw Error('Invalid path');
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,Buffer.isBuffer(data)?data:JSON.stringify(data,null,2))
};
const labels={legs:'双腿',tail:'后衣摆',skirt:'前衣摆',skirtTear:'衣摆破损',upperL:'右上臂',scratchL:'右上臂擦伤',
  foreL:'右前臂',scratchFore:'前臂擦伤',fist:'拳',upperR:'左上臂',scratchR:'左臂擦伤',foreR:'左前臂',palm:'掌',
  torso:'上衣',neck:'颈部与领边',shirtTear:'衣襟破损',braidL:'右发辫',braidR:'左发辫',head:'头部原画',blush:'面红',scratchFace:'脸颊擦伤',
  gritMouth:'咬牙',dizzyMouth:'乏力',dizzyBrows:'舒眉',dizzyL:'眩晕右眼',dizzyR:'眩晕左眼',shutL:'闭右眼',shutR:'闭左眼',
  pantMouth:'喘息',winceMouth:'受击嘴型',steam:'白气'};
const params={
  ParamBreath:['呼吸周期',0,1,0],ParamHit:['受击',0,1,0],ParamLowHP:['低生命',0,1,0],
  ParamLowEnergy:['低体力',0,1,0],ParamLowMana:['低魔力',0,1,0],
  ParamEyeLOpen:['左眼开合',0,1,1],ParamEyeROpen:['右眼开合',0,1,1]
};
async function sample(art){
  const load=async src=>{const img=new Image();img.src=src;await img.decode();return img};
  const layers=Portraits.split(await load(art.image),await load(art.faces));
  const atlas=document.createElement('canvas');atlas.width=atlas.height=2048;
  const c=atlas.getContext('2d');
  let x=4,y=4,bottom=4;
  for(const layer of Object.values(layers).sort((a,b)=>b.c.height-a.c.height)){
    const {width:w,height:h}=layer.c;
    if(x+w+4>atlas.width){x=4;y=bottom}
    if(y+h+4>atlas.height)throw Error('Texture atlas overflow');
    c.drawImage(layer.c,x,y);
    Object.assign(layer,{u:x,v:y,w,h,png:layer.c.toDataURL()});
    bottom=Math.max(bottom,y+h+8);x+=w+8
  }
  const records={};
  const step=({ParamBreath:t=0,ParamHit:hit=0,ParamLowEnergy:energy=0,ParamLowMana:mana=0,ParamLowHP:hp=0,
    ParamEyeLOpen=1,ParamEyeROpen=1})=>{
    const phase=t*2*Math.PI,breath=Math.sin(phase),result={};
    c.save();c.translate(1086*.024*hit,-1448*.01*hit);
    Portraits.pose(c,{phase,breath,sway:breath,hit,hp,mana,energy,exhale:Math.min(1,t/.68),blink:1-Math.min(ParamEyeLOpen,ParamEyeROpen)},(name,opacity=1)=>{
      const {x,y,w,h}=layers[name],transform=c.getTransform();
      const positions=[[x,y],[x,y+h],[x+w,y],[x+w,y+h]].map(([a,b])=>{
        const p=transform.transformPoint({x:a,y:b});
        return [p.x-543,724-p.y]
      });
      result[name]={positions,opacity,screenColor:[.47*hit,.12*hit,.1*hit]}
    });
    c.restore();return result
  };
  const base=step({});
  for(const name of Object.keys(base)){
    const axes={ParamBreath:[0,.125,.25,.375,.5,.625,.75,.875,1],ParamHit:[0,.34,1],ParamLowEnergy:[0,1]};
    if(/Tear|^scratch|^grit/.test(name))axes.ParamLowHP=[0,1];
    if(name.startsWith('dizzy'))axes.ParamLowMana=[0,1];
    if(name==='shutL'||name==='shutR'){
      axes.ParamHit=[0,.15,.16,1];
      axes[name==='shutL'?'ParamEyeROpen':'ParamEyeLOpen']=[0,.54,.56,1]
    }
    const forms=Object.entries(axes).reduce((rows,[k,keys])=>rows.flatMap(row=>keys.map(v=>({...row,[k]:v}))),[{}])
      .map(p=>({keys:Object.values(p),...step(p)[name]}));
    const {u,v,w,h,png}=layers[name];
    records[name]={u,v,w,h,png,axes,forms,...base[name]}
  }
  return {records,atlas:atlas.toDataURL()}
}
const decode=url=>Buffer.from(url.split(',')[1],'base64');
function makeModel({records,atlas},runtime){
  const parameters=Object.entries(params).map(([runtime_id,[name,minimum,maximum,default_value]])=>({
    id:randomUUID(),runtime_id,name,minimum,maximum,default_value
  }));
  const assets=[],textures=[],parts=[],meshes=[];
  function addTexture(name,width,height,src){
    const png=decode(src),id=randomUUID();
    assets.push({name,id,width,height,bytes:png.length});textures.push(png);return id
  }
  const packed=runtime&&addTexture('Youba',2048,2048,atlas);
  for(const [key,r] of Object.entries(records)){
    const {u,v,w,h,forms,positions,opacity}=r,name=labels[key],drawOrder=400+meshes.length;
    const assetId=packed||addTexture(name,w,h,r.png);
    const axes=Object.entries(r.axes).map(([id,keys])=>({parameter:parameters.find(p=>p.runtime_id===id).id,keys}));
    const uvs=[[0,1],[0,0],[1,1],[1,0]].map(([a,b])=>runtime?[(u+a*w)/2048,1-(v+(1-b)*h)/2048]:[a,b]);
    const partId=randomUUID();
    parts.push({id:partId,runtime_id:'Part_'+key,name,enabled:true,parent_id:'',draw_order:drawOrder});
    meshes.push({id:randomUUID(),name,runtimeId:'ArtMesh_'+key,assetId,partId,parentId:'',vertices:positions,
      triangles:[[0,1,2],[2,1,3]],uvs,doubleSided:true,drawOrder,opacity,blend:'normal',clipBy:[],invertMask:false,axes,forms,morphs:[]})
  }
  return {model:{id:randomUUID(),width:1086,height:1448,assets,parts,parameters,meshes,offscreens:[],deformers:[]},textures}
}
function motion(seconds,tracks,loop){
  let segments=0;
  const Curves=Object.entries(tracks).map(([Id,points])=>{
    segments+=points.length-1;
    return {Target:'Parameter',Id,Segments:points.flatMap(([time,v],i)=>i?[0,time,v]:[time,v])}
  });
  return {Version:3,Meta:{Duration:seconds,Fps:30,Loop:loop,AreBeziersRestricted:true,CurveCount:Curves.length,
    TotalSegmentCount:segments,TotalPointCount:segments+Curves.length,UserDataCount:0,TotalUserDataSize:0,FadeInTime:.08,FadeOutTime:.08},Curves}
}
function sidecars(metadata,model){
  const ref=metadata.FileReferences;
  ref.Moc='Youba.moc3';ref.DisplayInfo='Youba.cdi3.json';
  const names=rows=>rows.map(r=>({Id:r.runtime_id,Name:r.name,GroupId:''}));
  write(ref.DisplayInfo,{Version:3,Parameters:names(model.parameters),Parts:names(model.parts),ParameterGroups:[]});
  ref.Expressions=['ParamLowHP','ParamLowEnergy','ParamLowMana'].map(Id=>{
    const Name=Id.slice(5),File=Name+'.exp3.json';
    write(File,{Type:'Live2D Expression',FadeInTime:.14,FadeOutTime:.2,Parameters:[{Id,Value:1,Blend:'Overwrite'}]});
    return {Name,File}
  });
  const blink=[[0,1],[3.44,1],[3.55,0],[3.66,1],[3.85,1]];
  const clips={
    Idle:motion(3.85,{ParamBreath:[[0,0],[3.85,1]],ParamEyeLOpen:blink,ParamEyeROpen:blink},true),
    Hit:motion(.52,{ParamHit:[[0,0],[.08,1],[.21,.51],[.36,.14],[.52,0]]},false),
    Exhausted:motion(1.22,{ParamBreath:[[0,0],[1.22,1]],ParamLowEnergy:[[0,1],[1.22,1]]},true)
  };
  ref.Motions={};
  for(const [id,clip] of Object.entries(clips)){
    const File=id+'.motion3.json';write(File,clip);ref.Motions[id]=[{File,FadeInTime:.08,FadeOutTime:.08}]
  }
  write('Youba.model3.json',metadata)
}
async function main(){
  const {runCubismWasm}=await import(pathToFileURL(path.resolve(process.argv[2])));
  const browser=await chromium.launch({headless:true,channel:'msedge'});
  let sampled;
  try{
    const p=await browser.newPage();
    await p.addScriptTag({path:path.resolve(__dirname,'../src/portraits.js')});
    sampled=await p.evaluate(sample,require('../examples/柚巴-动态立绘.json').portrait)
  }finally{await browser.close()}
  for(const format of ['cmo3','moc3']){
    const {model,textures}=makeModel(sampled,format==='moc3');
    const call=(operation,inputs)=>runCubismWasm({operation,format,name:'Youba',model:operation==='roundtrip'?undefined:model},inputs);
    const inspected=await call('inspect',textures);
    console.log(format,'preflight',inspected.diagnostics.slice(0,3));
    const result=await call('encode',textures);
    assert.ok(result.bytes.length,JSON.stringify(result.diagnostics.slice(0,3)));
    const check=await call('roundtrip',[result.bytes]);
    assert.equal(check.meshes,model.meshes.length);assert.equal(check.parameters,model.parameters.length);
    console.log(format,'roundtrip',check.meshes,'meshes',check.parameters,'parameters',result.bytes.length,'bytes');
    write('Youba.'+format,result.bytes);
    if(format==='moc3'){
      const metadata=JSON.parse(result.model3);
      assert.equal(result.textures.length,1);
      write(result.textures[0].package_path,textures[0]);sidecars(metadata,model);
      for(const name of metadata.FileReferences.Textures)assert.ok(fs.existsSync(path.resolve(dir,name)))
    }
  }
}
main().catch(err=>{console.error(err);process.exitCode=1});
