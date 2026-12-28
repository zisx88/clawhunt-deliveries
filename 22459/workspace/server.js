// Zero-dependency mirror of UploadController.php logic (same routes/status codes).
const http=require('http');
const items=Array.from({length:7},(_,i)=>({id:i+1,name:'item-'+(i+1)}));
function createServer(){return http.createServer((req,res)=>{
  const send=(c,o)=>{res.writeHead(c,{'content-type':'application/json'});res.end(JSON.stringify(o));};
  const u=new URL(req.url,'http://x');
  if(req.method==='OPTIONS')return send(405,{error:'method not allowed'});
  if(req.headers.authorization!=='Bearer demo-token')return send(401,{error:'unauthorized'});
  if(req.method==='GET'&&u.pathname==='/api/items'){
    const page=+u.searchParams.get('page')||1,per=+u.searchParams.get('per_page')||3;
    return send(200,{data:items.slice((page-1)*per,page*per),total:items.length,page,per_page:per});}
  if(req.method==='POST'&&u.pathname==='/api/items/upload'){let s='';req.on('data',c=>s+=c);req.on('end',()=>{
    let b;try{b=JSON.parse(s);}catch{return send(422,{error:'bad json'});}
    if(req.headers['x-requested-with']!=='XMLHttpRequest')return send(422,{error:'not ajax'});
    if(req.headers['x-device']!=='Desktop')return send(422,{error:'unknown device'});
    if(!/^[A-Za-z0-9._-]+$/.test(b.filename))return send(422,{error:'bad filename'});
    if(!/\.(png|jpe?g|pdf)$/i.test(b.filename))return send(422,{error:'bad type'});
    if(!(b.size>0&&b.size<=5*1024*1024))return send(422,{error:'bad size'});
    const it={id:items.length+1,name:b.filename,stored_name:b.filename};items.push(it);
    return send(201,it);});return;}
  return send(404,{error:'not found'});
});}
if(require.main===module){const s=createServer();s.listen(0,()=>console.log('listening',s.address().port));}
module.exports={createServer};
