'use strict';
// Shared expedition routes only. The standalone trial has its own test suite.
const fs=require('node:fs'),path=require('node:path');
const dir=path.join(__dirname,'..','maps');
module.exports=fs.readdirSync(dir).filter(name=>name.endsWith('.json')).sort()
  .map(name=>require(path.join(dir,name)));
