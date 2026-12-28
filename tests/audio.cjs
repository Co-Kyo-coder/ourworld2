'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const read=file=>fs.readFileSync(require.resolve('../'+file),'utf8');
const source=read('src/audio.js');
const peak=voices=>Math.max(0,...voices.map(v=>v.level));

// Record each attack with the gain of its route to the output. Ignore decay.
function setup(){
  const voices=[],noop=()=>{};
  const param=()=>({value:1,setValueAtTime(v){this.value=v},setTargetAtTime(v){this.value=v},
    linearRampToValueAtTime(v){if(v)this.value=v},exponentialRampToValueAtTime:noop});
  const node={connect(next){this.next=next},disconnect:noop};
  const instrument=()=>({...node,frequency:param(),setPeriodicWave:noop,stop:noop,
    start(at){
      let level=1;
      for(let n=this;n;n=n.next)level*=n.gain?.value??1;
      voices.push({at,level})
    }});
  const ctx={currentTime:0,state:'running',sampleRate:44100,resume:async()=>{},suspend:async()=>{},
    createGain:()=>({...node,gain:param()}),createOscillator:instrument,createBufferSource:instrument,
    createDynamicsCompressor:()=>({...node,threshold:{},ratio:{}}),
    createBiquadFilter:()=>({...node,Q:{},frequency:param()}),createPeriodicWave:noop,
    createBuffer:(_,length,rate)=>({duration:length/rate,getChannelData:()=>new Float32Array(length)})};
  const document={addEventListener(name,fn){this[name]=fn}};
  const window={document,AudioContext:function(){return ctx}};
  vm.runInNewContext(source,{window,document,setInterval:noop,clearInterval:noop,setTimeout:noop,clearTimeout:noop});
  const sound=window.Sound;
  sound.levels(100,0);sound.unlock();
  function play(id){voices.length=0;sound.play(id);return voices.slice()}
  return {sound,ctx,document,play,voices}
}

test('the ringtone repeats after a gap at a lower level',()=>{
  const {play}=setup();
  const ring=play('ring').sort((a,b)=>a.at-b.at);
  const split=ring.findIndex((v,i)=>i>0&&v.at-ring[i-1].at>.15);
  assert(split>0);
  const repeat=peak(ring.slice(split));
  assert(repeat>0&&repeat<peak(ring.slice(0,split)))
});

test('music and effects mute independently and recover after muting or hiding',()=>{
  const {sound,play,voices,document}=setup();
  assert.equal(voices.length,0);
  const full=peak(play('ring'));voices.length=0;
  sound.levels(0,50);
  assert(peak(voices)>0);
  assert.equal(peak(play('ring')),0);
  sound.levels(50,0);
  const soft=peak(play('ring'));
  assert(soft>0&&soft<full);
  sound.set(false);assert.equal(peak(play('ring')),0);
  sound.set(true);assert.equal(peak(play('ring')),soft);
  document.hidden=true;document.visibilitychange();assert.equal(peak(play('ring')),0);
  document.hidden=false;document.visibilitychange();assert.equal(peak(play('ring')),soft)
});

test('rapid taps share a cue, simultaneous impacts keep a quieter kill accent',()=>{
  const {play,ctx}=setup();
  assert(peak(play('click'))>0);
  assert.equal(peak(play('click')),0);
  ctx.currentTime+=1;assert(peak(play('click'))>0);
  assert(peak(play('meleeHit'))>0);
  assert.equal(peak(play('heavyHit')),0);
  const accent=peak(play('killHit'));
  assert.equal(peak(play('killHit')),0);
  ctx.currentTime+=1;assert(accent>0&&accent<peak(play('killHit')))
});

test('the soundboard offers every game cue and each produces an audible attack',()=>{
  const preview=read('tools/audio-preview.html').match(/<script>([\s\S]*?)<\/script>/)[1];
  const ids=[],element=()=>({append(){},style:{setProperty(){}},set title(id){ids.push(id)}});
  vm.runInNewContext(preview,{document:{getElementById:element,createElement:element,
    querySelector:element,addEventListener(){}}});
  assert.deepEqual(ids.sort(),Array.from(source.matchAll(/case\s+['"](\w+)['"]:/g),m=>m[1]).sort());
  const {play,ctx}=setup();
  for(const id of ids){
    ctx.currentTime+=10;
    assert(peak(play(id))>0,id)
  }
});
