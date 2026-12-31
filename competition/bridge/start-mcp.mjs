import {observe} from './diag74.mjs';
import {checkAll,watch,ensureHub} from './super74.mjs';
export {ensureHub};
observe();
if(process.argv.includes('--pet-hub')){const [h]=await checkAll();if(h.status==='rejected')process.exitCode=1}else if(process.argv.includes('--hub-only')){
 const [hub,settings,http]=await checkAll();
 for(const [role,item] of Object.entries({hub,settings,http})){
  if(item.status==='fulfilled')console.log(role+' 127.0.0.1:'+item.value.port+' 已核验');
  else console.error(role+' 暂不可用，'+item.reason.message);
 }
 if(hub.status==='rejected'||process.argv.includes('--require-http')&&http.status==='rejected')process.exitCode=1;
}else{
 watch();
 void checkAll();
 await import('./tools/eda-mcp.mjs');
}
