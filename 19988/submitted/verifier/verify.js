'use strict';
// node verifier/verify.js <workspace|solution>
const fs=require('fs'),os=require('os'),path=require('path');
const impl=path.join(path.resolve(__dirname,'..'),process.argv[2]||'solution');
const CH=['notes:create','notes:export','notes:get','notes:list','notes:remove','notes:search','notes:update'];
let fails=0;const assert=(c,m)=>{if(!c)throw new Error(m);};
const eq=(a,b,m)=>assert(JSON.stringify(a)===JSON.stringify(b),m+' got '+JSON.stringify(a));
async function check(n,f){try{await f();console.log('PASS '+n);}catch(e){fails++;console.log('FAIL '+n+' :: '+e.message);}}
(async()=>{console.log(impl,process.version);
await check('renderer无直连',()=>{
const s=fs.readFileSync(path.join(impl,'src/renderer.js'),'utf8');
assert(!/require\(\s*['"](?:node:)?(?:fs|path|child_process)['"]\s*\)/.test(s),'仍直连Node');});
await check('bridge白名单',async()=>{
const p=require(path.join(impl,'src/preload.js')),inv=[];
eq([...p.ALLOWED_CHANNELS].sort(),CH,'ALLOWED_CHANNELS');
const b=p.createBridge({invoke:(c,...a)=>{inv.push(c);return Promise.resolve({ok:true,data:a});}});
eq(Object.keys(b).sort(),['create','exportMarkdown','get','list','remove','search','update'],'methods');
await b.list();await b.get('x');await b.search('k');
assert(inv.every(c=>CH.includes(c)),'调用非白名单通道');});
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'notes-verify-'));
fs.copyFileSync(path.join(impl,'fixtures/legacy-notes.json'),path.join(dir,'legacy-notes.json'));
const H={};let call;
await check('IPC白名单',()=>{
const{createNoteService}=require(path.join(impl,'src/services/noteService.js'));
const{registerNoteHandlers}=require(path.join(impl,'src/ipc/handlers.js'));
registerNoteHandlers({handle:(c,f)=>H[c]=f},createNoteService({dataDir:dir}));
eq(Object.keys(H).sort(),CH,'注册通道');call=(c,...a)=>H[c]({},...a);});
await check('v1迁移不丢且幂等',async()=>{
const r=await call('notes:list');assert(r.ok,'list '+r.error);eq(r.data.length,3,'条数');
const n=r.data.find(x=>x.id==='note-legacy-1');assert(n,'legacy-1缺失');
eq(n.title,'Quarterly planning memo','标题');assert(n.body.includes('Draft the roadmap'),'正文');
eq(n.tags,['work','planning'],'标签');assert(!isNaN(Date.parse(n.createdAt)),'createdAt');
eq((await call('notes:list')).data.length,3,'幂等');});
await check('穿越id被拒',async()=>{
for(const bad of['../../secret','..\\secret','a/b','','has space','.hidden']){
assert((await call('notes:get',bad)).ok===false,'未拒'+bad);
assert((await call('notes:export',bad)).ok===false,'export未拒'+bad);}
assert(!fs.existsSync(path.join(dir,'..','secret.md')),'文件逃逸');});
await check('搜索回归',async()=>{
assert((await call('notes:search','MANGO')).data.some(n=>n.id==='note-legacy-2'),'正文');
assert((await call('notes:search','planning')).data.some(n=>n.id==='note-legacy-1'),'标签');
eq((await call('notes:search','zzz-none')).data.length,0,'空结果');});
await check('导出回归',async()=>{
const r=await call('notes:export','note-legacy-1');assert(r.ok,'export '+r.error);
assert(r.data.includes('# Quarterly planning memo')&&r.data.includes('Draft the roadmap')&&r.data.includes('work'),'内容');});
await check('增删改往返',async()=>{
assert((await call('notes:create',{id:'note-new-1',title:'Fresh',body:'Hello',tags:['misc']})).ok,'create');
const u=await call('notes:update','note-new-1',{body:'Hello again'});
assert(u.ok&&u.data.body==='Hello again','update');
assert((await call('notes:remove','note-new-1')).ok,'remove');
const g=await call('notes:get','note-new-1');assert(g.ok&&g.data===null,'已删仍可读');});
fs.rmSync(dir,{recursive:true,force:true});
console.log(fails?'RESULT FAIL ('+fails+')':'RESULT PASS (all checks)');
process.exit(fails?1:0);})();
