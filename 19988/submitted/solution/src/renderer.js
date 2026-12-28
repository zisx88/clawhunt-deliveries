'use strict';
async function refreshList(api){const r=await api.list();if(!r.ok)throw new Error(r.error);return r.data.map(n=>'<li>'+n.title+'</li>').join('');}
async function searchAndRender(api,k){const r=await api.search(k);if(!r.ok)throw new Error(r.error);return r.data.map(n=>'<li>'+n.title+'</li>').join('');}
module.exports={refreshList,searchAndRender};
