'use strict';
// Start unrelated gameplay tests with the required lighthouse nodes already researched.
module.exports=(g,map)=>{
  if(map.stage!==2)return;
  const ids=['weatherLog','portLog'];
  if(map.id==='goldrealm')ids.push('goldChart');
  for(const id of ids)if(!g.own.blueprints.includes(id))g.own.blueprints.push(id)
};
