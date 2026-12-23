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
global.window={MAP_DATA:maps};require('../src/maps.js');
const data='window.MAP_DATA='+JSON.stringify(maps).replaceAll('<','\\u003c')+';window.SKIN_KIT="data:application/zip;base64,'+bytes.toString('base64')+'";';
const files='raster buildings nature icons skins portrait-store maps attacks world inventory item-models vision carry ground impact reefs render machines combat minimap audio network cloud characters quests tutorial phone game coop-sync coop pack-ui story-ui quest-ui phone-ui ../skin-kit/actions roster ui main'.split(' ');
// Fail the build on syntax errors in individual browser scripts.
for(const name of files){
  const filename='src/'+name+'.js';
  new (require('node:vm').Script)(text(filename),{filename})
}
const scripts=files.map(n=>'<script>\n'+text('src/'+n+'.js').replace(/<\/script/gi,'<\\/script')+'\n</script>').join('\n');
const style=text('src/style.css').replace('url("google-g.png")',()=>
  'url("data:image/png;base64,'+fs.readFileSync('src/google-g.png').toString('base64')+'")')
 .replace(/url\("(pier|planks)\.svg"\)/g,(_,name)=>
  'url("data:image/svg+xml;base64,'+fs.readFileSync('src/'+name+'.svg').toString('base64')+'")');
let html=text('src/shell.html').replace('/*STYLE*/',()=>style+'\n'+text('src/pack.css')+'\n'+text('src/story.css')).replace('/*DATA*/',()=>data).replace('<!--SCRIPTS-->',()=>scripts);
fs.writeFileSync('index.html',html);fs.writeFileSync(dir+'/Tidehaven.html',html);
const preview=text('tools/attack-preview.html').replace(/<script src="\.\.\/(src\/[\w-]+\.js)"><\/script>/g,
  (_,file)=>'<script>\n'+text(file).replace(/<\/script/gi,'<\\/script')+'\n</script>');
fs.writeFileSync(dir+'/武器动作预览.html',preview);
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
const all=[...runtime,'README.md','联机说明.md','联机启动.cmd','.env.example','.gitignore','.gitattributes'];
for(const folder of ['src','tools','maps','skin-kit','tests','examples'])for(const file of fs.readdirSync(folder))all.push(folder+'/'+file);
fs.writeFileSync(dir+'/Tidehaven-Project.zip',zip(Object.fromEntries(all.map(n=>[n,n]))));
console.log('Built',maps.length,'maps,',Buffer.byteLength(html),'bytes,',all.length,'project files.');
