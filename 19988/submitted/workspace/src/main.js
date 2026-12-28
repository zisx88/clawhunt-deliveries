'use strict';
// 旧主进程:nodeIntegration 开、contextIsolation 关
const createWindowOptions=()=>({width:1024,height:720,webPreferences:{nodeIntegration:true,contextIsolation:false}});
if(require.main===module)console.log('legacy notes stub',createWindowOptions());
module.exports={createWindowOptions};
