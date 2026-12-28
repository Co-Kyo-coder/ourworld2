// The HUD owns focus and the draft. Coop keeps the room's bounded transcript.
window.ChatUI=(g,clearInput)=>{
 const $=id=>document.getElementById(id);
 const root=$('teamChat'),toggle=$('chatToggle'),panel=$('chatPanel'),history=$('chatHistory');
 const input=$('chatText'),preview=$('chatPreview'),error=$('chatError');
 let messages,last,expires=0;
 const available=()=>g.chat?.available&&!g.inputLocked&&!g.counter&&!g.view.counterLayout&&!g.crossing?.active;
 function line(message){
   const p=document.createElement('p'),name=document.createElement('bdi');
   if(message.mine)p.className='mine';
   name.textContent=message.mine?'我':message.name;
   p.append(name,message.text);
   return p
 }
 function close(){
   if(panel.hidden)return;
   if(panel.contains(document.activeElement))document.activeElement.blur();
   panel.hidden=true;
   toggle.hidden=preview.hidden=false;
   toggle.setAttribute('aria-expanded','false');
   error.hidden=true
 }
 function update(){
   const chat=g.chat;
   if(messages!==chat.messages){
     close();
     messages=chat.messages;last=undefined;input.value='';
     history.replaceChildren();preview.replaceChildren();expires=0
   }
   const hidden=!available();
   if(root.hidden!==hidden)root.hidden=hidden;
   if(hidden)return close();
   const newest=messages.at(-1);
   if(newest!==last){
     const start=messages.lastIndexOf(last)+1;
     last=newest;
     const follow=panel.hidden||history.scrollHeight-history.scrollTop-history.clientHeight<12;
     for(let i=start;i<messages.length;i++){
       history.append(line(messages[i]));
       if(i>=messages.length-3)preview.append(line(messages[i]))
     }
     while(history.childElementCount>messages.length)history.firstChild.remove();
     while(preview.childElementCount>3)preview.firstChild.remove();
     if(!panel.hidden&&follow)history.scrollTop=history.scrollHeight;
     expires=performance.now()+8500
   }else if(expires&&performance.now()>=expires){
     expires=0;preview.replaceChildren()
   }
 }
 function open(){
   if(!available())return;
   update();
   clearInput();
   toggle.hidden=preview.hidden=true;
   panel.hidden=false;
   toggle.setAttribute('aria-expanded','true');
   history.scrollTop=history.scrollHeight;
   input.focus({preventScroll:true})
 }
 function cancel(){input.value='';close()}
 function submit(){
   if(panel.hidden||!available()||messages!==g.chat.messages)return;
   if(!input.value.trim())return cancel();
   if(!g.chat.send(input.value)){
     error.hidden=false;input.focus({preventScroll:true});return
   }
   cancel();update()
 }
 function keydown(e){
   const enter=e.key==='Enter'||e.code==='Enter'||e.code==='NumpadEnter';
   if(panel.hidden){
     if(!enter||!available()||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return false;
     e.preventDefault();
     if(!e.repeat)open();
     return true
   }
   if(e.code==='Escape'||enter&&e.target===input){
     e.preventDefault();
     if(!e.repeat)e.code==='Escape'?cancel():submit()
   }
   return true
 }
 toggle.onclick=open;
 $('chatSend').onclick=submit;
 $('chatClose').onclick=cancel;
 input.oninput=()=>error.hidden=true;
 document.addEventListener('pointerdown',e=>{
   if(panel.hidden||root.contains(e.target))return;
   close();
   // Clicking the world to dismiss the editor must not fire a weapon or build.
   if(e.target.id==='scene'){e.preventDefault();e.stopPropagation()}
 },true);
 return {update,keydown,close,get writing(){return !panel.hidden}}
};
