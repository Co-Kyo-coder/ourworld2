// Shared by the standalone modelling kit and the in-game skin importer.
window.ActionEditor=function(container,getModel,mutate,note,toggle){
  'use strict';
  const $=id=>container.querySelector('#'+id);
  const short=n=>Math.round(n*1000)/1000;
  const partNames={head:'头部',body:'躯干',leftHand:'左手',rightHand:'右手',leftLeg:'左腿',rightLeg:'右腿'};
  container.innerHTML=`  <details id="actionEditor">
   <summary>自定义动作 · <span id="clipCount"></span></summary>
   <div class="row"><select id="clipSelect" aria-label="选择动作"></select><button id="newClip">＋ 新建</button></div>
   <div class="row"><button id="copyClip">编辑副本</button><button id="delClip">删除动作</button></div>
   <div class="details">
    <label>动作名称<input id="clipName" maxlength="24"></label>
    <label>时长（秒）<input id="clipDuration" type="number" min=".4" max="6" step=".1"></label>
   </div>
   <div class="row spread"><h2>关键帧</h2><button id="clipPlay">循环播放</button></div>
   <div id="clipFrames" class="fields"></div>
   <div class="row"><button id="addFrame">＋ 插帧</button><button id="delFrame">删除帧</button></div>
   <div class="details">
    <label>身体部件<select id="joint"></select></label>
    <label>时间（%）<input id="frameTime" type="number" step=".1"></label>
   </div>
   <div class="fields" id="jointFields"></div>
   <p id="clipHint" class="sub"></p>
   <p class="sub">位移范围 ±12，角度范围 ±180°。点击关键帧查看姿势。在游戏中按 G 使用动作。</p>
  </details>`;
  const editor=$('actionEditor'),clipSelect=$('clipSelect'),joint=$('joint');
  let clipName=getModel()?.actions?.[0]?.name||'挥手',frameIndex=0,playing=false,clipTime=0;
  const currentClip=()=>Skins.actionList(getModel()).find(c=>c.name===clipName);
  const keyframe=()=>currentClip().frames[frameIndex];
  for(const [id,name] of Object.entries(partNames))joint.add(new Option(name,id));
  const axes=['X 位移','Y 位移','Z 位移','左右转 °','前后倾 °','侧倾 °'].map((title,i)=>{
    const label=document.createElement('label'),n=document.createElement('input');
    n.type='number';n.max=i<3?12:180;n.min=-n.max;n.step=i<3 ? .1 : 1;
    n.onchange=()=>changeClip(()=>{
      const f=keyframe(),values=f[joint.value]||Array(6).fill(0);
      values[i]=n.valueAsNumber;
      if(values.every(v=>v===0))delete f[joint.value];else f[joint.value]=values
    });
    label.append(title,n);$('jointFields').append(label);return n
  });
  function syncActions(){
    const custom=getModel().actions||[],all=Skins.actionList(getModel());
    const clip=currentClip()||all[0],locked=!custom.includes(clip),frames=clip.frames;
    clipName=clip.name;frameIndex=Math.min(frameIndex,frames.length-1);
    $('clipCount').textContent=custom.length+' / 8';
    clipSelect.replaceChildren(...all.map(c=>new Option((custom.includes(c)?'自定 · ':'默认 · ')+c.name,c.name)));
    clipSelect.value=clipName;
    $('newClip').disabled=custom.length>=8;
    $('copyClip').disabled=custom.length>=8;
    $('copyClip').textContent=locked?'编辑此动作':'复制动作';
    $('clipName').value=clipName;$('clipDuration').value=clip.duration;
    $('delClip').disabled=$('clipName').disabled=$('clipDuration').disabled=locked;
    $('addFrame').disabled=locked||frames.length>=32;
    $('delFrame').disabled=$('frameTime').disabled=locked||frameIndex===0||frameIndex===frames.length-1;
    $('frameTime').value=short(keyframe().t*100);
    $('clipFrames').replaceChildren(...frames.map((f,i)=>{
      const b=document.createElement('button');b.textContent=short(f.t*100)+'%';b.classList.toggle('active',i===frameIndex);
      b.onclick=()=>{frameIndex=i;playing=false;syncActions()};return b
    }));
    axes.forEach((n,i)=>{n.disabled=locked;n.value=keyframe()[joint.value]?.[i]??0});
    $('clipPlay').textContent=playing?'返回选中帧':'循环播放';
    $('clipHint').textContent=locked?'点击「编辑此动作」即可修改默认姿势。改名后会保留原动作。':
      '同名动作会替换默认版本。插帧会复制当前姿势，未设置的部件使用原始姿势。'
  }
  function changeClip(fn){
    playing=false;
    const i=getModel().actions?.findIndex(c=>c.name===clipName);
    if(!(i>=0))return;
    mutate(()=>{
      const original=getModel().actions[i],copy=JSON.parse(JSON.stringify(original));
      try{
        fn(original);
        Skins.readActions(getModel().actions);
        clipName=original.name
      }catch(err){getModel().actions[i]=copy;note(err.message,true)}
    })
  }
  function createClip(copy){
    const clip=copy?JSON.parse(JSON.stringify(currentClip())):{name:'',duration:1.6,frames:[{t:0},{t:.5},{t:1}]};
    let i=1;
    if(!clip.name||getModel().actions?.some(c=>c.name===clip.name)){
      do{clip.name='新动作'+i++}while(getModel().actions?.some(c=>c.name===clip.name))
    }
    playing=false;clipName=clip.name;frameIndex=copy?frameIndex:1;
    mutate(()=>{(getModel().actions??=[]).push(clip)})
  }
  $('newClip').onclick=()=>createClip(false);
  $('copyClip').onclick=()=>createClip(true);
  $('delClip').onclick=()=>{
    playing=false;frameIndex=0;
    mutate(()=>{getModel().actions=getModel().actions.filter(c=>c.name!==clipName)})
  };
  $('clipName').onchange=e=>changeClip(c=>{c.name=Skins.readName(e.target.value)});
  $('clipDuration').onchange=e=>changeClip(c=>{c.duration=e.target.valueAsNumber});
  $('frameTime').onchange=e=>changeClip(()=>{keyframe().t=e.target.valueAsNumber/100});
  $('addFrame').onclick=()=>changeClip(({frames})=>{
    const i=Math.min(frameIndex,frames.length-2);
    const t=(frames[i].t+frames[i+1].t)/2;
    if(t<=frames[i].t||t>=frames[i+1].t)throw Error('请先拉开两帧之间的时间间隔');
    frames.splice(i+1,0,{...JSON.parse(JSON.stringify(keyframe())),t});frameIndex=i+1
  });
  $('delFrame').onclick=()=>changeClip(({frames})=>{frames.splice(frameIndex,1);frameIndex--});
  joint.onchange=()=>{playing=false;syncActions()};
  clipSelect.onchange=()=>{clipName=clipSelect.value;frameIndex=0;clipTime=0;playing=true;syncActions()};
  $('clipPlay').onclick=()=>{clipTime=0;playing=!playing;syncActions()};
  editor.ontoggle=()=>{
    if(!editor.isConnected)return;
    playing=editor.open;clipTime=0;toggle?.(editor.open);syncActions()
  };
  function preview(dt){
    const clip=currentClip();
    if(playing)clipTime=(clipTime+dt)%(clip.duration+.3);
    const percent=playing?Math.min(100,Math.round(clipTime/clip.duration*100)):short(keyframe().t*100);
    return {gesture:clip.name,gestureTime:playing?clipTime:keyframe().t*clip.duration,percent}
  }
  return {sync:syncActions,editor,preview}
};
