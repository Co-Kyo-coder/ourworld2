const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs');
const url=require('node:url').pathToFileURL(path.resolve('dist/七号预览.html')).href;
const w=1152,h=720,rate=24;
// Single-track MP4 for AVC samples in decode order (no B-frames).
const b=Buffer.from.bind(Buffer),s=(...a)=>Buffer.concat(a),u32=(...a)=>{const x=Buffer.alloc(4*a.length);a.forEach((v,i)=>x.writeUInt32BE(v,i*4));return x},u16=(...a)=>{const x=Buffer.alloc(2*a.length);a.forEach((v,i)=>x.writeUInt16BE(v,i*2));return x};
const box=(k,...a)=>s(u32(8+a.reduce((n,v)=>n+v.length,0)),b(k),...a),full=(k,...a)=>box(k,u32(0),...a);
function mux(rec){
 const samples=rec.packets.map(([data])=>b(data,'base64')),n=samples.length;
 const ftyp=box('ftyp',b('isom'),u32(512),b('isomiso2avc1mp41')),offset=ftyp.length+8;
 const matrix=u32(65536,0,0,0,65536,0,0,0,1073741824),time=u32(0,0,rate,n);
 const mvhd=full('mvhd',time,u32(65536,16777216,0,0),matrix,Buffer.alloc(24),u32(2));
 const tkhd=box('tkhd',u32(7,0,0,1,0,n,0,0,0,0),matrix,u32(w*65536,h*65536));
 const stsd=full('stsd',u32(1),box('avc1',u32(0,1,0,0,0,0),u16(w,h),u32(0x480000,0x480000,0),u16(1),Buffer.alloc(32),u16(24,65535),box('avcC',b(rec.config,'base64'))));
 const keys=rec.packets.flatMap(([,k],i)=>k?[i+1]:[]);
 const stbl=box('stbl',stsd,full('stts',u32(1,n,1)),full('stss',u32(keys.length,...keys)),full('stsc',u32(1,1,n,1)),full('stsz',u32(0,n,...samples.map(x=>x.length))),full('stco',u32(1,offset)));
 const minf=box('minf',box('vmhd',u32(1,0,0)),box('dinf',full('dref',u32(1),box('url ',u32(1)))),stbl);
 const mdia=box('mdia',full('mdhd',time,u16(21956,0)),full('hdlr',u32(0),b('vide'),u32(0,0,0),b('Video\0')),minf);
 return s(ftyp,box('mdat',...samples),box('moov',mvhd,box('trak',tkhd,mdia)))
}
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:w,height:h}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>window.requestAnimationFrame=fn=>window.nextFrame=fn);
 await page.goto(url);
 const rec=await page.evaluate(async({w,h,rate,detail})=>{
   const canvas=document.createElement('canvas'),src=document.querySelector('canvas'),ctx=canvas.getContext('2d');
   canvas.width=w;canvas.height=h;ctx.imageSmoothingEnabled=false;
   let n=0,config,packets=[],err;
   const bytes=x=>{const arr=new Uint8Array(x);let s='';for(let j=0;j<arr.length;j+=16384)s+=String.fromCharCode(...arr.slice(j,j+16384));return btoa(s)};
   const enc=new VideoEncoder({error:e=>err=e.message,output:(chunk,meta)=>{
     if(meta.decoderConfig?.description)config=bytes(meta.decoderConfig.description);
     const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);packets.push([bytes(data),chunk.type==='key'])
   }});
   const settings={codec:'avc1.42001f',width:w,height:h,bitrate:5700000,framerate:rate,latencyMode:'quality',avc:{format:'avc'}};
   if(!(await VideoEncoder.isConfigSupported(settings)).supported)throw Error('AVC encoder unavailable');
   enc.configure(settings);
   let clock=0;
   const scenes=detail?[["timber",7.34,"拔木"],["timber",16.4,"拔木 · 慢放与落地视角"]]:[['hut',2.8,'旧鹿舍'],['wake',5.8,'初见'],['plow',3.85,'撼林'],['hunt',5.8,'秋狩'],['timber',7.36,'拔木'],['gore',2.22,'挑角'],['shed',6.8,'落冠 · 甩角']];
   for(const [i,[skill,seconds,name]] of scenes.entries()){
     if(detail&&i)Iso.rotate(-.57);
     const hut=skill==='hut';
     const cabin=hut?document.createElement('canvas'):null;
     if(hut){
       const v=Game.create(cabin,{profile:{save(){return true}}});
       v.own.blueprints.push(...World.routeItems);v.start(Maps[0]);v.changeFloor(true);
       v.s.minute=755;Object.assign(v.p,{x:20,z:19,y:0});v.view.zoom(1.55);
       Iso.rotate(.82);v.view.draw(v,1);Iso.rotate(-.82)
     }else document.querySelector('[data-skill='+skill+']').click();
     for(let j=0;j<Math.round(seconds*rate);j++){
       const repeat=detail&&i===1;
       if(repeat&&j===246)document.getElementById('pause').click();
       if(repeat&&j>=246&&j<390)Iso.rotate(4/144);
       if(!hut)window.nextFrame(clock+=(repeat?.666:1)*1000/rate);
       const scale=hut?1.16-.16*j/(seconds*rate):detail?1.31-.23*Math.min(1,Math.max(0,(j/rate-(repeat?7.6:5))*.92)):1;
       ctx.drawImage(cabin||src,-w*(scale-1)*.50,-h*(scale-1)*.46,w*scale,h*scale);
       const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#1b100bd5');sky.addColorStop(.18,'#29120600');sky.addColorStop(.82,'#2b120300');sky.addColorStop(1,'#21190fba');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
       ctx.fillStyle='#ffc557';ctx.fillRect(31,25,5,49);
       ctx.font='bold 24px Microsoft YaHei';ctx.fillStyle='#fff3cf';ctx.fillText('七号   /   '+name,49,46);
       ctx.font='bold 14px Microsoft YaHei';ctx.fillStyle='#ffd577';ctx.fillText('落叶林场     ·     林间育幼场',49,71);
       for(let l=0;l<scenes.length;l++){ctx.fillStyle=l===i?'#ffc457':'#fff0c780';ctx.fillRect(w-35-scenes.length*34+l*34,43,28,4)}
       ctx.font='bold 17px Microsoft YaHei';ctx.textAlign='center';ctx.fillStyle='#fff4d8';ctx.fillText(hut?'护林员的黄色雨衣还挂在棚边。':repeat&&j>=246?'倒木　/　环绕视角':document.querySelector('#hint').textContent,w/2,h-38);ctx.textAlign='start';
       const rgba=ctx.getImageData(0,0,w,h).data,size=w*h,out=new Uint8ClampedArray(size*3/2);
       for(let y=0,k=0,uv=size;y<h;y++)for(let x=0;x<w;x++,k++){
        const r=rgba[k*4],g=rgba[k*4+1],b=rgba[k*4+2];
        out[k]=16+.257*r+.504*g+.098*b;
        if(!(x%2||y%2)){out[uv]=128-.148*r-.291*g+.439*b;out[uv+size/4]=128+.439*r-.368*g-.071*b;uv++}
       }
       const f=new VideoFrame(out,{format:'I420',codedWidth:w,codedHeight:h,timestamp:Math.round(n*1e6/rate)});
       enc.encode(f,{keyFrame:j===0||j%48===0});f.close();n++;
       if(enc.encodeQueueSize>6)await new Promise(r=>setTimeout(r,12));
       if(err)throw Error(err)
     }
   }
   await enc.flush();enc.close();
   if(packets.length!==n)throw Error('missing frames '+packets.length+'/'+n);
   return {config,packets}
 },{w,h,rate,detail:!!process.argv[2]});
 console.log('frames',rec.packets.length,'errors',errors);
 const file=path.resolve(process.argv[2]?'outputs/七号-拔木.mp4':'outputs/七号-林间育幼场.mp4');
 fs.writeFileSync(file,mux(rec));
 await page.goto(require('node:url').pathToFileURL(file).href);
 const result=await page.evaluate(async()=>{
   const v=document.querySelector('video');v.pause();
   if(v.readyState<1)await new Promise(r=>v.onloadedmetadata=r);
   for(const t of [.3,7,12,18,24,32.6]){
     v.currentTime=Math.min(t,v.duration-.23);await new Promise(r=>v.onseeked=r)
   }
   return [v.duration,v.videoWidth,v.videoHeight,v.error?.message]
 });
 console.log('playback',result);
 await page.screenshot({path:process.argv[2]?'outputs/check-detail.png':'outputs/check-film.png'});
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})