// Person IDs are permanent within an island. Appearance keys have a separate
// namespace and never grant a job, quest, rescue or phone contact.
window.Characters=(()=>{
  'use strict';
  const guideId=4,limit=64;
  const {presets}=Skins,{almond}=presets;
  const validId=id=>Number.isSafeInteger(id)&&id>=0&&id<1000000;
  const key=id=>id===World.herbalist;
  const list=s=>Object.values(s.characters);
  const resident=(s,id)=>s.friends.find(f=>f.id===id);
  const owner=(s,look)=>list(s).find(c=>c.look===look);
  // Identical geometry still belongs to one person. Store only the new clips
  // for a built-in look, keeping the shared presets immutable.
  const animated=new WeakMap();
  function model(s,look){
    if(!Object.hasOwn(presets,look))return s.appearances[look];
    const actions=s.presetActions?.[look];
    if(!actions)return presets[look];
    if(!animated.has(actions))animated.set(actions,{...presets[look],actions});
    return animated.get(actions)
  }
  const face=(s,id)=>model(s,s.characters[id]?.look)||almond;
  const keys=s=>[...Object.keys(presets),...Object.keys(s.appearances)];
  const available=(s,id)=>validId(id)&&!!s.characters[id]&&!key(id)&&id!==s.playerId&&!resident(s,id);
  const label=(s,id)=>id===s.playerId?'玩家':id===s.story?.friend?'挚友':key(id)?'关键角色':
    resident(s,id)?'常住岛民':s.queue.includes(id)?'待救援':'未安排';
  const check=ok=>{if(!ok)throw Error('角色或外观存档无效')};

  // Only the rendered geometry and its actual colours define an outfit.
  // Reordering boxes or palette keys, renaming, or attaching a portrait cannot clone it.
  const signatures=new WeakMap();
  function signature(m){
    if(!signatures.has(m))signatures.set(m,Skins.signature(m));
    return signatures.get(m)
  }
  const findLook=(s,m)=>keys(s).find(k=>signature(model(s,k))===signature(m));
  function nameFor(s,value,except){
    const name=Skins.readName(value);
    if(list(s).some(c=>c.id!==except&&c.name===name))throw Error('已有同名角色，请换一个名字');
    return name
  }
  function addPerson(s,look,name,id=s.nextPerson){
    check(validId(id)&&!s.characters[id]&&!!model(s,look)&&!owner(s,look));
    s.characters[id]={id,name:nameFor(s,name),look};
    s.nextPerson=Math.max(s.nextPerson,id+1);
    return id
  }
  function addLook(s,m){
    const k='u'+s.nextLook++;
    s.appearances[k]=m;
    return k
  }
  function readModel(m,local){
    const skin=Skins.parse(JSON.stringify(m));
    if(local&&!skin.portrait&&Number.isSafeInteger(m.portraitId)&&m.portraitId>0)skin.portraitId=m.portraitId;
    return skin
  }
  function validate(s){
    check(s.version===2&&s.characters&&s.appearances&&!Array.isArray(s.characters)&&!Array.isArray(s.appearances));
    check(validId(s.nextPerson)&&Number.isSafeInteger(s.nextLook)&&s.nextLook>0);
    const looks=new Set(),names=new Set(),used=new Set();
    const assets=new Set(Object.values(presets).map(signature));
    for(const k of Object.keys(s.appearances)){
      const sig=signature(s.appearances[k]);check(!assets.has(sig));assets.add(sig);
      check(/^u[1-9]\d*$/.test(k)&&Number(k.slice(1))<s.nextLook);
    }
    for(const [id,c] of Object.entries(s.characters)){
      check(validId(c?.id)&&String(c.id)===id&&c.id<s.nextPerson&&typeof c.look==='string'&&
        (Object.hasOwn(presets,c.look)||Object.hasOwn(s.appearances,c.look)));
      const sig=signature(model(s,c.look));
      check(!looks.has(sig)&&!names.has(c.name)&&Skins.readName(c.name)===c.name);
      looks.add(sig);names.add(c.name)
    }
    check(s.characters[World.herbalist]&&Object.keys(s.appearances).length<=limit);
    check(s.playerId===null||validId(s.playerId)&&!key(s.playerId)&&!!s.characters[s.playerId]);
    check(!!s.story===(s.playerId!==null));
    if(s.playerId!==null)used.add(s.playerId);
    for(const f of s.friends){
      check(validId(f?.id)&&s.characters[f.id]&&!used.has(f.id));
      used.add(f.id)
    }
    for(const id of s.queue){
      check(validId(id)&&s.characters[id]&&!used.has(id)&&!key(id));
      used.add(id)
    }
    if(s.story){
      check(validId(s.story.friend)&&!key(s.story.friend)&&resident(s,s.story.friend));
      check(Quests.valid(s.quests)&&Tutorial.valid(s.tutorial)&&Phone.valid(s))
    }
    if(s.setup){
      const {step,self,friend,selfName,friendName}=s.setup;
      check(!s.story&&[1,2,3].includes(step));
      if(step>=2)check(starters(s).includes(self)&&Skins.readName(selfName)===selfName);
      if(step===3)check(starters(s,true).includes(friend)&&Skins.readName(friendName)===friendName&&selfName!==friendName)
    }
    return s
  }

  function initial(){
    const characters={};
    for(const [id,look] of ['almond','bud','bell','raven','guide'].entries()){
      characters[id]={id,name:presets[look].name,look}
    }
    return {characters,appearances:{},playerId:null,nextPerson:5,nextLook:1}
  }
  function prepare(s,local=false){
    check(s.appearances&&typeof s.appearances==='object'&&!Array.isArray(s.appearances));
    for(const k of Object.keys(s.appearances))s.appearances[k]=readModel(s.appearances[k],local);
    if(s.presetActions!==undefined)s.presetActions=Skins.presetActions(s.presetActions);
    if(s.story&&!s.quests&&!s.phone&&!s.tutorial)initialize(s,s.story);
    validate(s);
    if(s.story)Phone.retireHints(s);
    return s
  }

  function initialize(s,cast){
    s.story={friend:cast.friend};
    s.quests=Quests.initial(s);
    s.tutorial=Tutorial.initial();
    s.phone=Phone.initial(s);
    // Preserve already-started v2 islands that used the combined journal.
    if(Array.isArray(cast.done)){
      s.tutorial.enabled=!cast.skip;
      s.phone.unlocked=cast.done.includes('gift');
      s.phone.lastDay=cast.lastDay;
      s.phone.calls=cast.calls.map(c=>c.status==='ring'?{...c,status:'missed',unread:true}:c);
      s.phone.sent=[...new Set(cast.calls.map(c=>c.topic))];
      s.quests.track=({main:'first',rescue:'rescue',port:'crossing',off:null})[cast.pin]
    }
  }

  // Stage all related records together. Failed validation or a full local
  // storage quota must not leave a partial role assignment behind.
  function change(g,apply){
    if(g.run||g.guest||g.restoring)throw Error('请先返回自己的岛屿');
    const s=g.own;
    const before={characters:s.characters,appearances:s.appearances,presetActions:s.presetActions,nextPerson:s.nextPerson,nextLook:s.nextLook,
      friends:s.friends,queue:s.queue,playerId:s.playerId,story:s.story,setup:s.setup,quests:s.quests,tutorial:s.tutorial,phone:s.phone};
    const draft={...s,characters:{...s.characters},appearances:{...s.appearances},friends:[...s.friends],queue:[...s.queue]};
    const result=apply(draft);
    validate(draft);
    const commit=data=>{for(const k of Object.keys(before)){if(data[k]===undefined)delete s[k];else s[k]=data[k]}};
    commit(draft);
    if(!g.save()){
      commit(before);
      throw Error('未能保存，请检查存储空间')
    }
    g.dirty();g.share();
    return result
  }
  function dress(g,id,look){
    return change(g,s=>{
      const c=s.characters[id],m=model(s,look);
      if(!c||!m)throw Error('外观不可用');
      const other=list(s).find(v=>v.id!==id&&signature(face(s,v.id))===signature(m));
      if(other)throw Error('此外观已由'+other.name+'使用');
      s.characters[id]={...c,look}
    })
  }
  function rename(g,id,name){
    change(g,s=>{
      check(s.characters[id]);
      s.characters[id]={...s.characters[id],name:nameFor(s,name,id)}
    })
  }
  function importLook(g,m,asPerson,name){
    return change(g,s=>{
      const existing=findLook(s,m);
      if(!existing&&Object.keys(s.appearances).length>=limit)throw Error('外观库已满，请先移除闲置外观');
      const look=existing||addLook(s,m);
      if(existing&&m.actions){
        if(Object.hasOwn(presets,look)){
          s.presetActions={...s.presetActions,...Skins.presetActions({[look]:m.actions})};
          if(!m.actions.length)delete s.presetActions[look]
        }else{
          const prior=s.appearances[look];
          const updated=Skins.parse(JSON.stringify({...Skins.modelOnly(prior),actions:m.actions}));
          s.appearances[look]={...prior,actions:updated.actions}
        }
      }
      if(asPerson){
        if(owner(s,look))throw Error('此外观已由'+owner(s,look).name+'使用');
        const id=addPerson(s,look,name);
        s.queue.unshift(id);
        return {look,id,existing:!!existing}
      }
      return {look,existing:!!existing}
    })
  }
  function removeLook(g,look){
    const m=g.own.appearances[look];
    change(g,s=>{
      if(!m||owner(s,look))throw Error('只能删除未使用的自定义外观');
      delete s.appearances[look]
    });
    if(!g.profile)window.PortraitStore?.discard(m.portrait)
  }
  function removePerson(g,id){
    change(g,s=>{
      if(!available(s,id)||s.queue.includes(id))throw Error('只能移除未安排的普通角色');
      delete s.characters[id]
    })
  }
  // Existing people are selected by ID even if they have changed their look.
  // An unattached JSON is just a preview until the final confirmation.
  function starters(s,friend=false){
    const options=list(s).filter(c=>available(s,c.id)&&(friend||c.id!==guideId)).map(c=>c.id);
    for(const look of Object.keys(s.appearances))if(!owner(s,look))options.push(look);
    if(!friend)return options;
    return options.filter(id=>id!==s.setup?.self).sort((a,b)=>Number(b===guideId)-Number(a===guideId))
  }
  function start(g,self,friend,playerName,friendName){
    change(g,s=>{
      if(s.story||self===friend||!starters(s).includes(self)||!starters(s,true).includes(friend))throw Error('请选择两个不同的可用角色');
      function assign(id,name){
        if(typeof id==='string')return addPerson(s,id,name);
        s.characters[id]={...s.characters[id],name:nameFor(s,name,id)};
        return id
      }
      s.playerId=assign(self,playerName);
      const id=assign(friend,friendName);
      s.queue=s.queue.filter(i=>i!==id&&i!==s.playerId);
      s.friends.push({id,job:'idle'});
      s.setup=undefined;
      initialize(s,{friend:id})
    })
  }
  return {initial,guideId,limit,presets,key,list,resident,owner,model,face,keys,available,label,findLook,
    prepare,validate,dress,rename,importLook,removeLook,removePerson,starters,start,nameFor};
})();
