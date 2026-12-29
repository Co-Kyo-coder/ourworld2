'use strict';
// One execution order for the browser, isolated galleries and Node fixtures.
// Game logic can be loaded without the DOM, rendering, audio or networking.
const scripts = [
  ['core', 'raster'],
  ['scene', 'buildings nature icons'],
  ['core', 'skins'],
  ['client', 'portrait-store'],
  ['core', 'shore'],
  ['maps', 'maps'],
  ['core', 'attacks cooking fish world inventory damage fishing'],
  ['scene', 'item-models'],
  ['core', 'vision'],
  ['scene', 'carry lighting ground atmosphere impact reefs fishing-view royal-mesh render machines'],
  ['core', 'combat coop-poses'],
  ['client', 'minimap'],
  ['audio', 'audio'],
  ['client', 'peer-link network cloud coop-trace'],
  ['core', 'characters quests tutorial phone island-save kitchen keybinds game'],
  ['client', 'coop-sync coop chat-ui pack-ui story-ui quest-ui phone-ui ../skin-kit/actions roster kitchen-food kitchen-hands kitchen-view kitchen-ui ui ferry main']
];
function profile(...groups) {
  return scripts.flatMap(([group, names]) =>
    !groups.length || groups.includes(group) ? names.split(' ') : []);
}
module.exports = {
  files: profile(),
  core: profile('core'),
  scene: profile('core','scene'),
  gallery: profile('core','scene','maps','audio')
};
