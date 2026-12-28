'use strict';
// 重构后主进程:隔离开、Node 集成关,笔记访问全走白名单 IPC
const path=require('path');
const{createNoteService}=require('./services/noteService');
const{registerNoteHandlers}=require('./ipc/handlers');
const createWindowOptions=()=>({width:1024,height:720,webPreferences:{nodeIntegration:false,contextIsolation:true,preload:path.join(__dirname,'preload.js')}});
const wireIpc=(ipcMain,dataDir)=>registerNoteHandlers(ipcMain,createNoteService({dataDir}));
if(require.main===module)console.log('notes stub',createWindowOptions());
module.exports={createWindowOptions,wireIpc};
