'use strict';
// Node.js 18+. Uses the actual parser from the game, with no additional dependencies.
const fs = require('node:fs');
const path = require('node:path');
const here = fn => path.resolve(__dirname,fn);
globalThis.window = {};
require(fs.existsSync(here('skins.js')) ? './skins.js' : '../src/skins.js');
const {parse} = window.Skins;
const files = process.argv.slice(2);
if (!files.length) files.push(here('template.json'), here('example.json'));
for (const file of files) {
  try {
    if (fs.statSync(file).size > window.Skins.maxFile) throw new Error('皮肤文件不能超过 3 MiB。');
    const skin = parse(fs.readFileSync(file,'utf8'));
    const parts = Object.values(skin.parts);
    const blocks = parts.reduce((total, boxes)=>total+boxes.length, 0);
    console.log('通过', path.basename(file), '·', skin.name, '·', parts.length+' 个部件', '·', blocks+' 个方块', '·', Object.keys(skin.palette).length+' 色', '·', (skin.actions?.length||0)+' 个自定义动作');
  } catch (error) {
    process.exitCode=1;
    console.error('未通过', path.basename(file), '·', error.message);
  }
}
