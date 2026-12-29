// The HUD owns focus and the draft. Coop keeps the room's bounded transcript.
window.ChatUI=(g,clearInput)=>{
 const $=id=>document.getElementById(id);
 const root=$('teamChat'),toggle=$('chatToggle'),panel=$('chatPanel'),history=$('chatHistory');
 const input=$('chatText'),preview=$('chatPreview'),error=$('chatError');
 let messages,last,expires=0;
 const available=()=>g.chat?.available&&!g.inputLocked&&!g.counter&&!g.view.counterLayout&&!g.crossing?.active;
 const mine={el:$('myBubble')},peer={el:$('peerBubble')};
 const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
 function hide(b){
   if(!b.el.hidden)b.el.hidden=true
 }
 function prepare(b,head,now){
   const {el,message}=b;
   if(message&&now>=message.until)b.message=null;
   if(!b.message||!head)return hide(b);
   if(b.shown!==message){
     el.querySelector('span').textContent=message.text;
     b.shown=message;b.w=0
   }
   if(el.hidden)el.hidden=false;
   // Animation and projection only move an existing box. Measure on text change or resize.
   if(!b.w||b.width!==innerWidth||b.height!==innerHeight){
     b.width=innerWidth;b.height=innerHeight;
     b.w=el.offsetWidth;b.h=el.offsetHeight
   }
   b.anchor=Math.round(head.x*innerWidth);
   b.x=clamp(b.anchor-Math.round(b.w/2),10,innerWidth-b.w-10);
   const top=Math.round(head.y*innerHeight)-b.h-18;
   b.below=top<8;
   b.y=clamp(b.below?Math.round(head.feet*innerHeight)+18:top,8,innerHeight-b.h-8);
   return true
 }
 function place(b){
   const {el,x,y,below}=b,tip=clamp(b.anchor-x,12,b.w-12);
   if(b.left!==x||b.top!==y){
     el.style.transform='translate('+x+'px,'+y+'px)';
     b.left=x;b.top=y
   }
   if(b.tip!==tip){el.style.setProperty('--tip',tip+'px');b.tip=tip}
   if(b.flipped!==below){el.classList.toggle('below',below);b.flipped=below}
 }
 function bubbles(now){
   const heads=g.view.chatHeads;
   const a=prepare(mine,heads?.mine,now),b=prepare(peer,heads?.peer,now);
   if(a&&b&&mine.y<peer.y+peer.h+20&&peer.y<mine.y+mine.h+20){
     // Keep each tail near its speaker, even when both stand on the same tile.
     const left=mine.anchor<=peer.anchor?mine:peer,right=left===mine?peer:mine;
     if(left.x+left.w+16>right.x){
       const mid=clamp(Math.round((left.x+left.w+right.x)/2),left.w+18,innerWidth-right.w-18);
       left.x=mid-8-left.w;right.x=mid+8
     }
   }
   if(a)place(mine);
   if(b)place(peer)
 }
 function line(message){
   const p=document.createElement('p'),name=document.createElement('bdi');
   if(message.mine)p.className='mine';
   name.textContent=message.mine?message.name+'（我）':message.name;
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
     for(const b of [mine,peer]){
       if(b.shown)b.el.querySelector('span').textContent='';
       b.shown=b.message=null;
       hide(b)
     }
     history.replaceChildren();preview.replaceChildren();expires=0
   }
   const hidden=!available();
   if(root.hidden!==hidden)root.hidden=hidden;
   if(hidden){hide(mine);hide(peer);return close()}
   const newest=messages.at(-1);
   if(newest!==last){
     const start=messages.lastIndexOf(last)+1;
     last=newest;
     const follow=panel.hidden||history.scrollHeight-history.scrollTop-history.clientHeight<12;
     for(let i=start;i<messages.length;i++){
       (messages[i].mine?mine:peer).message=messages[i];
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
   if(mine.message||peer.message)bubbles(performance.now())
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
