import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { createClient } from './tools/lib/hub.mjs';
import { ensureHttp } from './http-start.mjs';
import { ensureSettings } from './tools/lib/settings-start.mjs';

async function check() {
 const client=createClient(1500);
 try {
  const info=await client.call('ping');
  if (!info?.commands?.includes('scene')) throw Error('本地端口上的服务未返回 EDA 工具列表');
  return true;
 } catch (err) {
  if (err.message.includes('扩展没有连上') || err.message==='命令超时：ping') return true;
  if (err.message.includes('ECONNREFUSED')) return false;
  throw err;
 } finally { client.close(); }
}
export async function ensureHub() {
 if (await check()) return;
 const file=fileURLToPath(new URL('./tools/dev-server.mjs',import.meta.url));
 const child=spawn(process.execPath,[file],{stdio:'ignore',detached:true,windowsHide:true});
 await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});
 child.unref();
 let ready=false;
 for(let i=0;i<40 && !ready;i++){await delay(100); ready=await check();}
 if(!ready) throw Error('本地中枢未能启动，请检查 49631 端口');
}
if (process.argv[2] !== '--hub-only') {
 await ensureHub();
 void ensureHttp().catch(e=>console.error(e.message));
 await import('./tools/eda-mcp.mjs');
} else {
 await ensureHub();
 await ensureSettings();
 await ensureHttp();
}
