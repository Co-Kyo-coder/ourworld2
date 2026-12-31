// Pet IDs are permanent, one-based slots in the island journal. A nest
// holds only the ID, so moving it and restoring a raid never copy a pet.
window.Pets=(()=>{
  'use strict';
  const hatchTime=30*60*1000,grace=24*60*60*1000;
  const species={
    chick:{name:'小鸡',energy:5},
    croc:{name:'小鳄鱼',energy:3,speed:1},
    dog:{name:'小狗',speed:2},
    cat:{name:'小猫',speed:1,mana:3},
    serpent:{name:'小羽蛇',mana:5}
  };
  const kinds=Object.keys(species);
  const known=k=>typeof k==='string'&&Object.hasOwn(species,k);
  const night=s=>s.minute<240||s.minute>=1260;
  const get=(s,id)=>s.pets?.[id-1];
  const nameOf=pet=>pet.name||species[pet.kind].name;
  function status(p,now=Date.now()){
    if(!p)return 'empty';
    if(p.leaveAt)return now<p.leaveAt?'waiting':'away';
    return now<p.hatchAt?'egg':'home'
  }
  function follower(s){
    const pet=get(s,s.petFollower);
    return pet&&status(pet)==='home'?pet.kind:null
  }
  function effect(kind){
    const {energy,speed,mana}=species[kind];
    return [speed&&'移速 +'+speed+'%',energy&&'体力恢复 +'+energy+'%',mana&&'魔力恢复 +'+mana+'%'].filter(Boolean).join(' · ')
  }
  function valid(s){
    const roster=s.pets===undefined?[]:s.pets;
    if(!Array.isArray(roster))return false;
    const bound=new Set();
    for(const o of s.objects)if(o.petId!==undefined){
      if(o.kind!=='grassNest'||!Number.isSafeInteger(o.petId)||o.petId<1||o.petId>roster.length||bound.has(o.petId))return false;
      bound.add(o.petId)
    }
    if(s.petFollower!==undefined&&!bound.has(s.petFollower))return false;
    return roster.every((p,i)=>p&&known(p.kind)&&(p.name===undefined||Skins.readName(p.name)===p.name)&&
      Number.isSafeInteger(p.hatchAt)&&p.hatchAt>=0&&
      (bound.has(i+1)?p.leaveAt===undefined:Number.isSafeInteger(p.leaveAt)&&p.leaveAt>=p.hatchAt+grace&&
        [p.x,p.z,p.y].every(Number.isFinite)&&!World.outside(p.x,p.z,s.level,1)))
  }
  function detach(s,o,now=Date.now()){
    const pet=get(s,o.petId);
    if(!pet)return;
    if(s.petFollower===o.petId)delete s.petFollower;
    Object.assign(pet,{leaveAt:now+grace,x:o.x,y:o.y,z:o.z});
    delete o.petId
  }
  function act(s,o,action,id,spend,now=Date.now(),random=Math.random){
    const resident=get(s,o.petId);
    if(action==='incubate'&&!resident){
      if(!spend({petEgg:1}))return false;
      const kind=kinds[Math.floor(random()*kinds.length)];
      o.petId=(s.pets??=[]).push({kind,hatchAt:now+hatchTime});
      return '蛋已放进草窝，30 分钟后破壳'
    }
    if(action==='settle'&&!resident&&Number.isSafeInteger(id)){
      const pet=get(s,id);
      if(!pet?.leaveAt)return false;
      delete pet.leaveAt;delete pet.x;delete pet.y;delete pet.z;
      o.petId=id;
      return nameOf(pet)+'有新窝了'
    }
    if(status(resident,now)!=='home')return false;
    const name=nameOf(resident);
    if(action==='follow'){
      s.petFollower=o.petId;
      return name+(night(s)?'天亮后会跟随你':'开始跟随你')
    }
    if(action==='rest'&&s.petFollower===o.petId){
      delete s.petFollower;
      return name+'留在家里了'
    }
    return false
  }
  return {species,kinds,known,night,get,nameOf,status,follower,effect,valid,detach,act,hatchTime,grace}
})();
