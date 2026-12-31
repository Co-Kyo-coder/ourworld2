// The rest of the game uses default KeyboardEvent codes as action IDs.
// Keep the physical layout device-local, outside saves and co-op packets.
window.Keybinds=(()=>{
 'use strict';
 const storageKey='tidehaven.keys.v1';
 const actions=[];
 function group(group,entries){
   for(const [code,name] of Object.entries(entries))actions.push({code,name,group})
 }
 group('移动与视角',{
   KeyW:'向前',KeyA:'向左',KeyS:'向后',KeyD:'向右',Space:'跳跃',ShiftLeft:'翻滚',
   KeyQ:'镜头左转',KeyE:'镜头右转'
 });
 group('战斗与互动',{
   KeyJ:'主手攻击',KeyK:'副手攻击',KeyF:'互动 / 采集 / 继续对话',KeyH:'使用药膏',
   KeyR:'旋转物品或设施 / 回岛心',KeyG:'角色动作'
 });
 group('菜单与地图',{
   KeyB:'背包',Tab:'区域地图',KeyM:'出航 / 远征地图',KeyV:'岛屿管理',KeyL:'任务册',
   KeyP:'海岛电话',KeyC:'外观管理',KeyI:'角色库',KeyN:'联机好友',F8:'离线上帝模式',F9:'标记联机卡顿'
 });
 const slotCode=k=>/^[0-9]$/.test(k)?'Digit'+k:'Key'+k;
 for(const [j,k] of [...'1234567890XZ'].entries()){
   const name=['腰挂','背挂'][j]??(j<4?'出征格 ':j===11?'远征格 ':'快捷格 ')+(j+1);
   actions.push({code:slotCode(k),slot:k,name,group:'快捷栏'})
 }
 group('备用按键',{
   ArrowUp:'向前',ArrowLeft:'向左',ArrowDown:'向后',ArrowRight:'向右',ShiftRight:'翻滚'
 });
 const names=new Map(actions.map(a=>[a.code,a.name]));
 const special={
   Space:'空格',Tab:'Tab',ShiftLeft:'左 Shift',ShiftRight:'右 Shift',
   ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',
   Backquote:'反引号',Minus:'-',Equal:'=',BracketLeft:'[',BracketRight:']',Backslash:'\\',
   Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',Backspace:'退格',Delete:'Del',
   Home:'Home',End:'End',PageUp:'PgUp',PageDown:'PgDn',Insert:'Ins',
   NumpadAdd:'小键盘+',NumpadSubtract:'小键盘-',NumpadMultiply:'小键盘*',
   NumpadDivide:'小键盘/',NumpadDecimal:'小键盘.'
 };
 function display(key){
   if(Object.hasOwn(special,key))return special[key];
   if(/^Key[A-Z]$|^Digit\d$/.test(key))return key.slice(-1);
   if(/^Numpad\d$/.test(key))return '小键盘'+key.slice(-1);
   if(/^F[2346789]$/.test(key))return key
 }
 function create(){
   const defaults=()=>new Map(actions.map(({code})=>[code,code]));
   let layout=defaults(),revision=0;
   try{
     const stored=JSON.parse(localStorage.getItem(storageKey));
     if(stored&&typeof stored==='object'){
       const next=defaults();
       for(const [action,key] of Object.entries(stored)){
         if(names.has(action)&&typeof key==='string'&&display(key))next.set(action,key)
       }
       // Preserve older custom assignments when introducing a default key.
       for(const added of ['F9','KeyK'])if(!Object.hasOwn(stored,added)&&Object.values(stored).includes(added)){
         const used=new Set(next.values()),free=actions.find(a=>!used.has(a.code));
         if(free)next.set(added,free.code)
       }
       if(new Set(next.values()).size===next.size)layout=next
     }
   }catch{}
   const reverse=()=>new Map([...layout].map(([action,key])=>[key,action]));
   let lookup=reverse();
   function save(){
     lookup=reverse();revision++;
     try{
       const changed=Object.fromEntries([...layout].filter(([action,key])=>action!==key));
       localStorage.setItem(storageKey,JSON.stringify(changed));
       return true
     }catch{return false}
   }
   function bind(action,key){
     if(!layout.has(action)||typeof key!=='string'||!display(key))
       return {error:'此键不可用，请换一个键。',saved:false};
     const other=lookup.get(key);
     const swapped=other&&other!==action?names.get(other):undefined;
     if(swapped)layout.set(other,layout.get(action));
     layout.set(action,key);
     return {swapped,saved:save()}
   }
   const reset=()=>{layout=defaults();return {saved:save()}};
   const code=key=>key==='Escape'||key==='Enter'?key:lookup.get(key);
   const label=action=>display(layout.get(action))||action;
   const slot=k=>k==null?k:label(slotCode(k));
   // Only use on system instructions. Resolve each token once so swapping
   // two keys cannot substitute the new label a second time.
   function hint(text){
     return text.replace(/(?<![a-zA-Z0-9°])(?:WASD|Shift|Tab|F[89]|[A-Z])(?![a-zA-Z0-9])/g,token=>{
       if(token==='WASD'){
         const keys=[...token].map(slot);
         return keys.join('')==='WASD'?'WASD':keys.join(' / ')
       }
       if(token==='Shift')return label('ShiftLeft');
       return token.length===1&&names.has(slotCode(token))?slot(token):label(token)
     })
   }
   return {actions,code,label,slot,hint,bind,reset,get revision(){return revision}}
 }
 return {create}
})();
