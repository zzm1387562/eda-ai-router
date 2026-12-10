import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
export async function ensureSettings(){
 async function ready(){
  try{const r=await fetch('http://127.0.0.1:49632/health',{signal:AbortSignal.timeout(800)});return r.ok && await r.text()==='eda-inventory-v1';}
  catch{return false;}
 }
 if(await ready())return;
 const child=spawn(process.execPath,[fileURLToPath(new URL('../settings-server.mjs',import.meta.url))],{stdio:'ignore',detached:true,windowsHide:true});
 await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});
 child.unref();
 for(let i=0;i<24;i++){await wait(100);if(await ready())return;}
 throw Error('库存设置服务未能启动，请检查本机端口 49632');
}
