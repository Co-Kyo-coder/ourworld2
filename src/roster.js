// The wardrobe edits an appearance assignment. The roster edits people.
window.Roster=(g,tools)=>{
  'use strict';
  const {esc,ico,btn,row,open,page,render,notice,wardrobe,download,editor}=tools;
  const s=g.own,C=Characters,$=id=>document.getElementById(id);
  let clips,editing=false;
  let target,preview,filter='all',pending,source,confirm,returnTo;
  const kitPrompt=Symbol('skin kit');
  const person=()=>s.characters[target];
  const outfit=()=>C.model(s,preview);
  const title=id=>C.label(s,id)+(C.key(id)?C.resident(s,id)?' · 已入住':' · 雪松哨站':'');
  const portrait=k=>'<canvas width="56" height="54" data-look="'+k+'"></canvas>';
  const filters={all:'全部',island:'已入住',waiting:'待救援',unused:'未安排'};
  const waiting=id=>s.queue.includes(id)||C.key(id)&&!C.resident(s,id);
  function enter(next,facility){
    confirm=null;
    if(next==='skins'){
      target=facility?.actor??s.playerId??0;
      preview=facility?.preview||person().look;
      returnTo=facility?.back
    }
    if(next==='friends'&&facility?.filter)filter=facility.filter;
    if(next!=='newLook'){pending=null;clips=null;editing=false}
  }
  function drawImport(dt){
    const c=$('importPreview');
    if(!c||!clips)return;
    const ctx=c.getContext('2d');
    ctx.clearRect(0,0,c.width,c.height);
    Skins.draw(ctx,pending,68,98,{scale:1.7,pitch:.21,dx:.3,dy:1,...(clips.editor.open?clips.preview(dt):{})})
  }
  function draw(ui){
    const panel=$('importActions');
    if(pending&&panel){
      let lastForm=importForm();
      const apply=fn=>{
        fn();clips.sync();
        const form=$('importForm'),html=importForm();
        if(lastForm!==html){
          const name=$('newPersonName')?.value;
          form.innerHTML=html;lastForm=html;
          if(name!=null&&$('newPersonName'))$('newPersonName').value=name
        }
      };
      clips=ActionEditor(panel,()=>pending,apply,msg=>notice(msg));
      clips.sync();clips.editor.open=editing||!!pending.actions?.length;
      drawImport(0)
    }
    for(const c of ui.querySelectorAll('[data-look]')){
      const k=c.dataset.look,m=C.model(s,k);
      Skins.draw(c.getContext('2d'),m,28,46,{time:1,scale:1,pitch:.24,dx:.35,dy:1})
    }
  }
  function looks(){
    const actor=person();
    if(confirm===kitPrompt){
      return '<div class="skin-confirm">'+portrait(preview)+'<h2>要下载角色开发包吗？</h2><p>压缩包内含角色模板、三维编辑器和使用说明。</p>'+
        row(btn('取消','cancelKit')+btn('下载','downloadKit','primary'))+'</div>'
    }
    if(confirm!=null){
      return '<div class="skin-confirm">'+portrait(preview)+'<h2>删除外观「'+esc(outfit().name)+'」？</h2><p>删除后可通过原 JSON 文件重新导入。</p>'+
        row(btn('取消','cancelRemoval')+btn('删除外观','removeLook','warn'))+'</div>'
    }
    const occupying=C.owner(s,preview);
    const cards=C.keys(s).map(k=>{
      const owner=C.owner(s,k),chosen=k===preview,caption=owner?owner.id===target?'当前外观':owner.name+' 使用中':'可使用';
      return '<button class="look-card" data-go="previewLook:'+k+'" aria-pressed="'+chosen+'" '+(owner&&owner.id!==target?'disabled':'')+'>'+
        portrait(k)+'<strong>'+esc(C.model(s,k).name)+'</strong><small>'+esc(caption)+'</small></button>'
    });
    const actions=btn(occupying?'已穿戴':'使用此外观','wearLook','primary',!!occupying)+btn('编辑动作','editActions')+
      (!occupying?btn('创建新角色','createFromLook'):'')+
      (!occupying&&s.appearances[preview]?btn('删除外观','askRemoveLook','warn'):'');
    return '<div class="look-bar">'+(returnTo?btn('‹ 返回角色库','friends'):btn('角色库','friends'))+
      '<span>'+title(target)+'</span>'+editor(actor)+'<small>当前外观 · '+esc(C.face(s,target).name)+'</small></div>'+
      '<div class="wardrobe">'+wardrobe(actions)+'<div class="collection"><div class="row spread"><h2>外观库</h2>'+
      btn(ico('shirt')+'导入 JSON','import','primary')+'</div><div class="look-list">'+cards.join('')+'</div>'+
      '<div class="skin-files">'+btn('导出预览外观','exportSkin')+btn('角色开发包','kit')+'</div></div></div>'
  }
  function people(){
    if(confirm!=null){
      const c=s.characters[confirm];
      return '<div class="skin-confirm">'+portrait(c.look)+'<h2>移除「'+esc(c.name)+'」？</h2><p>这个角色的外观会留在外观库里。</p>'+
        row(btn('取消','cancelRemoval')+btn('移除角色','removePerson','warn'))+'</div>'
    }
    const order=[s.playerId,s.story?.friend,World.herbalist,...s.queue,...s.friends.map(f=>f.id),...C.list(s).map(c=>c.id)];
    const people=[...new Set(order)].filter(id=>s.characters[id]);
    const groups={all:people,island:people.filter(id=>C.resident(s,id)),waiting:people.filter(waiting),
      unused:people.filter(id=>C.available(s,id)&&!waiting(id))};
    const tabs=Object.keys(filters).map(k=>'<button class="tab" data-go="listPeople:'+k+'" aria-pressed="'+(k===filter)+'">'+filters[k]+' '+groups[k].length+'</button>').join('');
    const rows=groups[filter].map(id=>{
      const c=s.characters[id],f=C.resident(s,id),position=s.queue.indexOf(id);
      let status=title(id),buttons='';
      if(f){
        status+=' · '+(World.jobs[f.job]||'待安排');
        buttons=btn('安排工作','house')
      }else if(position!==-1){
        status+=' · '+(position?'第 '+(position+1)+' 位':'优先救援');
        buttons=(position?btn('优先','priority:'+id):'')+btn('移出待救','removeCandidate:'+id)
      }else if(C.available(s,id)){
        buttons=btn('加入待救','candidate:'+id)+btn('移除','askRemovePerson:'+id,'muted')
      }
      return '<div class="person-row">'+portrait(c.look)+'<div class="person-info">'+editor(c)+
        '<small>'+esc(status)+'</small></div><span class="worn-name">外观 · '+esc(C.model(s,c.look).name)+'</span>'+
        '<div class="row">'+buttons+btn('换外观','dress:'+id,'muted')+'</div></div>'
    });
    return '<div class="people-bar"><div class="tabs">'+tabs+'</div>'+btn(ico('people')+'导入角色 JSON','importResident','primary')+
      '</div><div class="people-list">'+(rows.join('')||'<p>这里还没有角色。</p>')+'</div>'+
      '<p>关键角色在固定地点等候救援。每次出航，待救名单首位的普通角色有 '+World.rescueChance*100+'% 的概率出现。联机救回普通角色后，双方各自名单的首位角色入住。</p>'
  }
  function prompt(){
    return '<div class="import-pair"><section><h2>'+esc(pending.name)+'</h2>'+
      '<canvas id="importPreview" width="136" height="128"></canvas>'+
      '<div id="importForm">'+importForm()+'</div></section><div id="importActions"></div></div>'
  }
  function importForm(){
    const k=C.findLook(s,pending),occupied=k&&C.owner(s,k);
    const update=k&&pending.actions&&JSON.stringify(pending.actions)!==JSON.stringify(C.model(s,k).actions||[]);
    if(editing||update)return '<p>保存后将替换这套外观的自定义动作，保留名字、立绘和岗位。</p>'+
      row(btn(!update||pending.actions?.length?'保存动作':'恢复默认动作','storeLook','primary',!update)+btn('取消','close','muted'));
    return (occupied?'<p>已收录同款外观，正在由「'+esc(occupied.name)+'」使用。为该角色更换外观后才能重新分配。</p>'+
        row(btn('查看使用者','dress:'+occupied.id,'primary')):
        '<p>'+(k?'外观库中已有同款。':'仅保存外观，稍后可为任意角色穿戴。')+' 创建新角色会为其分配独立身份，排到待救名单首位。</p>'+
        '<label class="cast-name">角色名<input id="newPersonName" value="'+esc(pending.name)+'" maxlength="12"></label>'+
        row(btn(k?'查看此外观':'仅保存外观','storeLook',source==='skins'?'primary':'')+
          btn('创建新角色','createPerson',source==='skins'?'':'primary')))+
      btn('取消','close','muted')
  }
  function content(id){
    if(id==='skins')return looks();
    if(id==='friends')return people();
    if(id==='newLook')return prompt()
  }
  function beginImport(m,edit=false){
    source=page();editing=edit;
    const known=C.findLook(s,m),actions=m.actions??(known?C.model(s,known).actions:undefined);
    pending={...m};
    if(actions)pending.actions=JSON.parse(JSON.stringify(actions));
    if(source!=='skins')target=s.playerId??0;
    open('newLook')
  }
  async function store(asPerson){
    const m=pending;
    if(!m||page()!=='newLook'||g.run||g.guest)return;
    let added=false;
    try{
      Skins.parse(JSON.stringify(Skins.modelOnly(m)));
      const name=asPerson&&C.nameFor(s,$('newPersonName').value);
      if(m.portrait&&!C.findLook(s,m)){
        await PortraitStore.prepare(m.portrait,!g.profile);
        added=true;
        if(pending!==m||page()!=='newLook'||g.run||g.guest){PortraitStore.discard(m.portrait);return}
      }
      const result=C.importLook(g,m,asPerson,name);
      if(result.existing&&added)PortraitStore.discard(m.portrait);
      if(asPerson){open('friends',{filter:'waiting'});notice(name+' 已排在待救首位',{people:null})}
      else{
        const user=C.owner(s,result.look);
        open('skins',{actor:user?.id??target,preview:result.look,back:source!=='skins'||returnTo})
      }
    }catch(e){if(added)PortraitStore.discard(m.portrait);notice(e.message)}
  }
  function action(a,k){
    const p=page();
    try{
      if(a==='dress'&&s.characters[+k]&&['friends','house','newLook'].includes(p)){
        open('skins',{actor:+k,back:true})
      }else if(a==='listPeople'&&p==='friends'&&Object.hasOwn(filters,k)){
        filter=k;render()
      }else if(a==='previewLook'&&p==='skins'&&C.keys(s).includes(k)){
        const owner=C.owner(s,k);
        if(owner&&owner.id!==target)return true;
        preview=k;render();
        if(window.matchMedia?.('(max-width:700px)').matches)$('modelViewer')?.scrollIntoView({block:'nearest'})
      }else if(a==='wearLook'&&p==='skins'){
        C.dress(g,target,preview);render();notice('已更新'+person().name+'的外观',{shirt:null})
      }else if(a==='editActions'&&p==='skins'){
        beginImport(outfit(),true)
      }else if(a==='exportSkin'&&p==='skins'){
        download('Tidehaven-'+outfit().name+'.json',outfit())
      }else if(a==='kit'&&p==='skins'&&confirm==null){
        confirm=kitPrompt;render()
      }else if((a==='downloadKit'||a==='cancelKit')&&p==='skins'&&confirm===kitPrompt){
        confirm=null;render();
        if(a==='downloadKit')download('Tidehaven-SkinKit.zip',window.SKIN_KIT)
      }else if(a==='createFromLook'&&p==='skins'&&!C.owner(s,preview)){
        beginImport(outfit())
      }else if(a==='askRemoveLook'&&p==='skins'&&s.appearances[preview]&&!C.owner(s,preview)){
        confirm=preview;render()
      }else if(a==='removeLook'&&p==='skins'&&confirm===preview){
        C.removeLook(g,preview);preview=person().look;confirm=null;render()
      }else if(a==='askRemovePerson'&&p==='friends'&&C.available(s,+k)&&!s.queue.includes(+k)){
        confirm=+k;render()
      }else if(a==='removePerson'&&p==='friends'&&confirm!=null){
        C.removePerson(g,confirm);confirm=null;render()
      }else if(a==='cancelRemoval'){
        confirm=null;render()
      }else if(a==='storeLook'||a==='createPerson')store(a==='createPerson');
      else return false
    }catch(e){notice(e.message)}
    return true
  }
  return {enter,draw,drawImport,content,editingActions:()=>editing,action,outfit,beginImport,back:()=>source,selection:()=>({actor:target,preview,back:returnTo}),hasPending:()=>!!pending};
};
