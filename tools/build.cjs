// Rebuild the standalone game and optional EC2 release with Node 22.15+.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
process.chdir(path.resolve(__dirname,'..'));
const text=p=>fs.readFileSync(p,'utf8');
function zip(files){
 const local=[],dir=[];let offset=0;
 for(const [name,file] of Object.entries(files)){
   const data=Buffer.isBuffer(file)?file:fs.readFileSync(file),compressed=z.deflateRawSync(data,{level:9}),filename=Buffer.from(name);
   const h=Buffer.alloc(30),d=Buffer.alloc(46);
   h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(2048,6);h.writeUInt16LE(8,8);h.writeUInt16LE(0x5d95,12);h.writeUInt32LE(z.crc32(data),14);
   h.writeUInt32LE(compressed.length,18);h.writeUInt32LE(data.length,22);h.writeUInt16LE(filename.length,26);
   d.writeUInt32LE(0x02014b50);d.writeUInt16LE(20,4);h.copy(d,6,4);d.writeUInt32LE(offset,42);
   local.push(h,filename,compressed);dir.push(d,filename);offset+=h.length+filename.length+compressed.length;
 }
 const end=Buffer.alloc(22),dirs=Buffer.concat(dir);
 end.writeUInt32LE(0x06054b50);end.writeUInt16LE(dir.length/2,8);end.writeUInt16LE(dir.length/2,10);
 end.writeUInt32LE(dirs.length,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...local,dirs,end])
}
const dir='dist';fs.mkdirSync(dir,{recursive:true});
const kit=Object.fromEntries(fs.readdirSync('skin-kit').map(n=>[n,'skin-kit/'+n]));kit['skins.js']='src/skins.js';
const bytes=zip(kit);fs.writeFileSync(dir+'/Tidehaven-SkinKit.zip',bytes);
const maps=fs.readdirSync('maps').sort().filter(n=>n.endsWith('.json')).map(n=>JSON.parse(text('maps/'+n)));
const offlineMaps=[...maps,JSON.parse(text('maps/offline/trial.json'))];
global.window={MAP_DATA:offlineMaps};require('../src/shore.js');require('../src/maps.js');
const data=routes=>'window.MAP_DATA='+JSON.stringify(routes).replaceAll('<','\\u003c')+';window.SKIN_KIT="data:application/zip;base64,'+bytes.toString('base64')+'";';
const {files,gallery}=require('./modules.cjs');
// Fail the build on syntax errors in individual browser scripts.
for(const name of files){
  const filename='src/'+name+'.js';
  new (require('node:vm').Script)(text(filename),{filename})
}
const code=files.map(n=>text('src/'+n+'.js').replace(/<\/script/gi,'<\\/script'));
const embed=source=>'<script>\n'+source+'\n</script>';
const scripts=code.map(embed).join('\n');
const style=text('src/style.css').replace('url("google-g.png")',()=>
  'url("data:image/png;base64,'+fs.readFileSync('src/google-g.png').toString('base64')+'")')
 .replace(/url\("(pier|planks)\.svg"\)/g,(_,name)=>
  'url("data:image/svg+xml;base64,'+fs.readFileSync('src/'+name+'.svg').toString('base64')+'")');
const kitchenStyle=text('src/kitchen.css');
const shell=text('src/shell.html').replace('/*STYLE*/',()=>style+'\n'+text('src/pack.css')+'\n'+text('src/story.css')+'\n'+kitchenStyle+'\n'+text('src/casino.css')).replace('<!--SCRIPTS-->',()=>scripts);
const html=shell.replace('/*DATA*/',()=>data(maps));
fs.writeFileSync('index.html',html);
// File previews can serve the offline game over HTTPS instead of file:.
const standalone=routes=>shell.replace('/*DATA*/',()=>'window.TIDEHAVEN_OFFLINE=true;'+data(routes));
fs.writeFileSync(dir+'/Tidehaven.html',standalone(offlineMaps));
const kitchenModules=[...require('./modules.cjs').core,'buildings','nature','icons','item-models','kitchen-food','kitchen-hands','kitchen-view','kitchen-ui'];
fs.writeFileSync(dir+'/厨房试玩.html',text('tools/kitchen-preview.html')
 .replace('/*STYLE*/',()=>style+'\n'+kitchenStyle)
 .replace('<!--MODULES-->',()=>kitchenModules.map(n=>embed(code[files.indexOf(n)])).join('\n')));
// Run the real offline entry point with a disposable island and a local
// forecast scrubber. The preview's storage bindings precede every module.
const tidePreview=text('tools/tide-preview.html')
 .replace('<!--MODULES-->',()=>code.slice(0,-1).map(embed).join('\n'))
 .replace('/*MAIN*/',()=>code.at(-1));
fs.writeFileSync(dir+'/大涨潮预览.html',standalone(maps).replace(scripts,()=>tidePreview));
const inlinePreview=file=>text(file).replace(/<script src="\.\.\/(src\/[\w-]+\.js)"><\/script>/g,
  (_,file)=>'<script>\n'+text(file).replace(/<\/script/gi,'<\\/script')+'\n</script>');
fs.writeFileSync(dir+'/武器动作预览.html',inlinePreview('tools/attack-preview.html'));
fs.writeFileSync(dir+'/音效试听.html',inlinePreview('tools/audio-preview.html'));
// Use the same game modules and map as the release. Omit network, saves,
// main loop and menus so the viewer has no access to a running island.
const palace=maps.filter(m=>m.id==='goldrealm');
const galleryPreview=(file,modules=gallery,routes=palace)=>text(file)
 .replace('/*MAP*/',()=>JSON.stringify(routes).replaceAll('<','\\u003c'))
 .replace('/*GAME*/',()=>modules.map(n=>text('src/'+n+'.js').replace(/<\/script/gi,'<\\/script')).join('\n;\n'));
fs.writeFileSync(dir+'/堂吉诃德预览.html',galleryPreview('tools/mill-preview.html',gallery,maps.filter(m=>m.id==='windfarm')));
fs.writeFileSync(dir+'/七号预览.html',galleryPreview('tools/seven-preview.html',gallery,maps.filter(m=>m.id==='timberland')));
fs.writeFileSync(dir+'/黄金卿预览.html',galleryPreview('tools/royal-preview.html'));
fs.writeFileSync(dir+'/怪物动作预览.html',galleryPreview('tools/enemy-preview.html',gallery,
  [...palace,...maps.filter(m=>m.id==='snowpost'||m.id==='tideport')]));
fs.writeFileSync(dir+'/雾海异影预览.html',galleryPreview('tools/fog-preview.html',gallery.filter(n=>n!=='maps')));
const artModules=['raster','icons','skins','attacks','cooking','fish','world','inventory','item-models'];
const vm=require('node:vm'),catalog=vm.createContext({});
catalog.window=catalog;
for(const mod of artModules){
  const filename='src/'+mod+'.js';
  vm.runInContext(text(filename),catalog,{filename})
}
const {encodeGLB,modelFiles}=require('./curio-models.cjs');
const models=zip(modelFiles(catalog));
fs.writeFileSync(dir+'/工艺品模型.zip',models);
fs.writeFileSync(dir+'/工艺品图鉴.html',galleryPreview('tools/curios-preview.html',artModules)
  .replace('/*GLB*/',()=>encodeGLB.toString())
  .replace('MODELS_ZIP_BASE64',()=>models.toString('base64')));
const portrait=JSON.parse(text('examples/柚巴-动态立绘.json')).portrait;
fs.writeFileSync(dir+'/柚巴-立绘试演.html',text('tools/portrait-preview.html')
  .replace('/*RENDER*/',()=>text('src/portraits.js'))
  .replace('/*ART*/',()=>JSON.stringify(portrait).replaceAll('<','\\u003c')));
const app=['index.html','server.cjs','auth.cjs','package.json','package-lock.json'];
const runtime=[...app,'deploy/ow2',
  'deploy/EC2.md','deploy/http-only.conf','deploy/ourworld2.conf','deploy/ourworld2.service','deploy/ourworld2.env.example'];
const updater=Buffer.from(text('deploy/ow2').replace(/\r\n/g,'\n'));
fs.writeFileSync(dir+'/ow2',updater);
if(process.argv.includes('--ec2')){
  const sha256=data=>require('node:crypto').createHash('sha256').update(data).digest('hex');
  const release=Object.fromEntries(runtime.map(n=>[n,fs.readFileSync(n)]));
  // Keep the existing five-file updater compatible. Embed only the model
  // parser and presets in the server, leaving the canvas renderer in index.html.
  const createModels=require('../src/skins.js');
  release['auth.cjs']=Buffer.from(text('auth.cjs').replace("require('./src/skins.js')",()=>createModels.toString()));
  release['deploy/ow2']=updater;
  release['deploy/runtime.sha256']=Buffer.from(app.map(n=>sha256(release[n])+' *'+n+'\n').join(''));
  const name='OurWorld2-EC2.zip', archive=zip(release);
  const digest=sha256(archive);
  fs.writeFileSync(dir+'/'+name,archive);
  fs.writeFileSync(dir+'/'+name+'.sha256',digest+'  '+name+'\n');
  console.log('EC2 release:',dir+'/'+name,digest);
}
const all=[...runtime,'README.md','AGENTS.md','剧情与任务简述.md','联机说明.md','联机启动.cmd','.env.example','.gitignore','.gitattributes'];
for(const folder of ['src','tools','maps','maps/offline','skin-kit','tests','examples']){
  for(const file of fs.readdirSync(folder,{withFileTypes:true}))if(file.isFile())all.push(folder+'/'+file.name)
}
fs.writeFileSync(dir+'/Tidehaven-Project.zip',zip(Object.fromEntries(all.map(n=>[n,n]))));
console.log('Built',maps.length,'maps,',offlineMaps.length,'offline maps,',Buffer.byteLength(html),'bytes,',all.length,'project files.');
