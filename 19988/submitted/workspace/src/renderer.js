'use strict';
// 旧渲染进程:直连文件系统(待重构)
const fs=require('fs'),path=require('path');
function loadNotesFromDisk(dataDir){return JSON.parse(fs.readFileSync(path.join(dataDir,'legacy-notes.json'),'utf8')).notes;}
function renderList(notes){return notes.map(n=>'<li>'+n.title+'</li>').join('');}
module.exports={loadNotesFromDisk,renderList};
