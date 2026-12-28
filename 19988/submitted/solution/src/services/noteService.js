'use strict';
const fs=require('fs'),path=require('path');
const ID=/^[A-Za-z0-9_-]+$/;
const validId=id=>{if(typeof id!=='string'||!ID.test(id))throw new Error('invalid note id');};
function migrateV1(db){return{version:2,notes:(db.notes||[]).map(n=>{const iso=new Date((n.ts||0)*1000).toISOString();return{id:n.id,title:n.title||'',body:n.content||'',tags:String(n.tag||'').split(',').map(t=>t.trim()).filter(Boolean),createdAt:iso,updatedAt:iso};})};}
function createNoteService({dataDir}){
if(!dataDir)throw new Error('dataDir required');
fs.mkdirSync(dataDir,{recursive:true});
const v2=path.join(dataDir,'notes.json'),v1=path.join(dataDir,'legacy-notes.json');
const save=db=>fs.writeFileSync(v2,JSON.stringify(db,null,2));
function load(){
if(fs.existsSync(v2)){const db=JSON.parse(fs.readFileSync(v2,'utf8'));if(db.version===2)return db;const m=migrateV1(db);save(m);return m;}
if(fs.existsSync(v1)){const m=migrateV1(JSON.parse(fs.readFileSync(v1,'utf8')));save(m);return m;}
return{version:2,notes:[]};
}
return{
list:()=>load().notes,
get(id){validId(id);return load().notes.find(n=>n.id===id)||null;},
create(input){const db=load(),now=new Date().toISOString();
const note={id:input.id||'note-'+Date.now().toString(36),title:String(input.title||''),body:String(input.body||''),tags:Array.isArray(input.tags)?input.tags.map(String):[],createdAt:now,updatedAt:now};
validId(note.id);if(db.notes.some(n=>n.id===note.id))throw new Error('duplicate id');
db.notes.push(note);save(db);return note;},
update(id,patch){validId(id);const db=load(),n=db.notes.find(x=>x.id===id);
if(!n)throw new Error('not found');
if(patch.title!==undefined)n.title=String(patch.title);
if(patch.body!==undefined)n.body=String(patch.body);
if(patch.tags!==undefined)n.tags=patch.tags.map(String);
n.updatedAt=new Date().toISOString();save(db);return n;},
remove(id){validId(id);const db=load(),b=db.notes.length;
db.notes=db.notes.filter(n=>n.id!==id);
if(db.notes.length===b)throw new Error('not found');
save(db);return{removed:id};},
search(k){k=String(k||'').toLowerCase();if(!k)return load().notes;
return load().notes.filter(n=>n.title.toLowerCase().includes(k)||n.body.toLowerCase().includes(k)||n.tags.some(t=>t.toLowerCase().includes(k)));},
exportMarkdown(id){const n=this.get(id);if(!n)throw new Error('not found');
return'# '+n.title+'\n'+(n.tags.length?'\nTags: '+n.tags.join(', ')+'\n':'')+'\n'+n.body+'\n';},
};
}
module.exports={createNoteService,migrateV1};
