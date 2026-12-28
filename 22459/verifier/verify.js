// Usage: node verifier/verify.js <workspace|solution>
const fs=require('fs'),path=require('path');
const dir=path.resolve(process.argv[2]||'solution');
const vue=fs.readFileSync(path.join(dir,'UploadPanel.vue'),'utf8');
const php=fs.readFileSync(path.join(dir,'UploadController.php'),'utf8');
const {createServer}=require(path.join(dir,'server.js'));
let pass=0,fail=0;
const check=(name,ok)=>{console.log((ok?'PASS':'FAIL')+' '+name);ok?pass++:fail++;};
(async()=>{
  check('vue responsive: fluid width + media query + border-box',
    /width:\s*100%/.test(vue)&&/@media \(max-width:\s*640px\)/.test(vue)&&/box-sizing:\s*border-box/.test(vue)&&!/\.panel\{width:\s*1200px/.test(vue));
  check('php header normalized (strtolower+in_array, no exact Desktop gate)',
    /strtolower/.test(php)&&/in_array/.test(php)&&!php.includes("!== 'Desktop'"));
  const srv=createServer();await new Promise(r=>srv.listen(0,r));
  const base='http://127.0.0.1:'+srv.address().port;
  const up=(headers,body)=>fetch(base+'/api/items/upload',{method:'POST',
    headers:{authorization:'Bearer demo-token','content-type':'application/json',...headers},
    body:JSON.stringify(body)});
  let r=await up({'x-requested-with':'XMLHttpRequest','x-device':'Desktop'},{filename:'report.pdf',size:1024});
  check('desktop upload 201',r.status===201);
  r=await up({'x-device':'mobile'},{filename:'photo.jpg',size:2048});
  check('mobile upload (no X-Requested-With, lowercase device) 201',r.status===201);
  r=await fetch(base+'/api/items',{headers:{}});
  check('unauthenticated list 401',r.status===401);
  r=await fetch(base+'/api/items?page=2&per_page=3',{headers:{authorization:'Bearer demo-token'}});
  const j=await r.json();
  check('pagination page2/per3/total>=7',r.status===200&&j.data.length===3&&j.total>=7&&j.page===2);
  r=await up({'x-device':'mobile'},{filename:'evil.exe',size:10});
  const r2=await up({'x-device':'mobile'},{filename:'big.pdf',size:99*1024*1024});
  check('invalid type and oversize rejected 422',r.status===422&&r2.status===422);
  const variant='现场 照片 '+Math.floor(Math.random()*1e6)+'.png';
  r=await up({'x-device':'tablet'},{filename:variant,size:512});
  const vj=await r.json().catch(()=>({}));
  check('variant unicode filename accepted+sanitized',r.status===201&&/^[A-Za-z0-9._-]+$/.test(vj.stored_name||''));
  r=await fetch(base+'/api/items/upload',{method:'OPTIONS',headers:{origin:'https://m.example','access-control-request-headers':'authorization'}});
  check('CORS preflight 204 + allow authorization',r.status===204&&/authorization/i.test(r.headers.get('access-control-allow-headers')||''));
  srv.close();
  console.log(`RESULT ${path.basename(dir)}: ${pass} pass, ${fail} fail`);
  process.exit(fail?1:0);
})();
