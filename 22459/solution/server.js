// Zero-dependency mirror of UploadController.php logic (same routes/status codes).
const http=require('http');
const items=Array.from({length:7},(_,i)=>({id:i+1,name:'item-'+(i+1)}));
function createServer(){return http.createServer((req,res)=>{
  const send=(c,o)=>{res.writeHead(c,{'content-type':'application/json'});res.end(JSON.stringify(o));};
  const u=new URL(req.url,'http://x');
  if(req.method==='OPTIONS'){res.writeHead(204,{'access-control-allow-origin':'*','access-control-allow-headers':'authorization, content-type, x-device','access-control-allow-methods':'GET, POST, OPTIONS'});return res.end();}
  if(req.headers.authorization!=='Bearer demo-token')return send(401,{error:'unauthorized'});
  if(req.method==='GET'&&u.pathname==='/api/items'){
    const page=+u.searchParams.get('page')||1,per=+u.searchParams.get('per_page')||3;
    return send(200,{data:items.slice((page-1)*per,page*per),total:items.length,page,per_page:per});}
  if(req.method==='POST'&&u.pathname==='/api/items/upload'){let s='';req.on('data',c=>s+=c);req.on('end',()=>{
    let b;try{b=JSON.parse(s);}catch{return send(422,{error:'bad json'});}
    const dev=String(req.headers['x-device']||'').toLowerCase();
    if(!['desktop','mobile','tablet'].includes(dev))return send(422,{error:'unknown device'});
    const safe=String(b.filename).replace(/[^A-Za-z0-9._-]+/g,'_').replace(/^_+|_+$/g,'')||'file';
    if(!/\.(png|jpe?g|pdf)$/i.test(safe))return send(422,{error:'bad type'});
    if(!(b.size>0&&b.size<=5*1024*1024))return send(422,{error:'bad size'});
    const it={id:items.length+1,name:b.filename,stored_name:safe};items.push(it);
    return send(201,it);});return;}
  return send(404,{error:'not found'});
});}
if(require.main===module){const s=createServer();s.listen(0,()=>console.log('listening',s.address().port));}
module.exports={createServer};
