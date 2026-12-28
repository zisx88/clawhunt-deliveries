'use strict';
// 旧 v1 存储:不迁移,id 直拼路径无校验(复现问题)
const fs=require('fs'),path=require('path');
function createNoteStore(dataDir){
 const file=path.join(dataDir,'legacy-notes.json');
 const load=()=>fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{version:1,notes:[]};
 return{
  list:()=>load().notes,
  get:id=>load().notes.find(n=>n.id===id)||null,
  exportOneToFile(id,outDir){const n=this.get(id);if(!n)return null;const t=path.join(outDir,id+'.md');fs.writeFileSync(t,'# '+n.title+'\n\n'+n.content+'\n');return t;},
  search:k=>load().notes.filter(n=>(n.title+n.content).toLowerCase().includes(String(k).toLowerCase())),
 };
}
module.exports={createNoteStore};
