'use strict';
const CHANNELS={
 'notes:list':s=>s.list(),'notes:get':(s,id)=>s.get(id),
 'notes:create':(s,i)=>s.create(i||{}),'notes:update':(s,id,p)=>s.update(id,p||{}),
 'notes:remove':(s,id)=>s.remove(id),'notes:search':(s,k)=>s.search(k),
 'notes:export':(s,id)=>s.exportMarkdown(id)};
function registerNoteHandlers(ipcMain,service){
 for(const[ch,fn]of Object.entries(CHANNELS))
  ipcMain.handle(ch,async(_e,...a)=>{try{return{ok:true,data:fn(service,...a)};}catch(e){return{ok:false,error:String(e.message||e)};}});
 return Object.keys(CHANNELS);
}
module.exports={registerNoteHandlers,CHANNELS};
