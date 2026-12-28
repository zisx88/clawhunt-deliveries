'use strict';
const ALLOWED_CHANNELS=['notes:list','notes:get','notes:create','notes:update','notes:remove','notes:search','notes:export'];
function createBridge(ipcRenderer){
 const call=ch=>(...a)=>{if(!ALLOWED_CHANNELS.includes(ch))throw new Error('channel not allowed');return ipcRenderer.invoke(ch,...a);};
 return Object.freeze({list:call('notes:list'),get:call('notes:get'),create:call('notes:create'),update:call('notes:update'),remove:call('notes:remove'),search:call('notes:search'),exportMarkdown:call('notes:export')});
}
try{const{contextBridge,ipcRenderer}=require('electron');
 if(contextBridge&&ipcRenderer)contextBridge.exposeInMainWorld('notes',createBridge(ipcRenderer));
}catch(_){}
module.exports={ALLOWED_CHANNELS,createBridge};
