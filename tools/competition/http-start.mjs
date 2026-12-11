import {readFileSync,writeFileSync,mkdirSync,linkSync,unlinkSync} from 'node:fs';
import {randomBytes,randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
export async function ensureHttp(){
 const dir=join(process.env.LOCALAPPDATA,'eda-ai-router'),tokenPath=join(dir,'mcp-token');
 mkdirSync(dir,{recursive:true});
 let token;
 try{token=readFileSync(tokenPath,'utf8').trim();}catch(e){
  if(e.code!=='ENOENT')throw e;
  const tmp=tokenPath+'.'+randomUUID();writeFileSync(tmp,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600});
  try{linkSync(tmp,tokenPath);}catch(err){if(err.code!=='EEXIST')throw err;}finally{unlinkSync(tmp);}
  token=readFileSync(tokenPath,'utf8').trim();
 }
 if(!/^[0-9a-f]{64}$/.test(token))throw Error('本机连接地址生成失败');
 const url='http://127.0.0.1:49635/mcp/'+token;
 async function ready(){try{const r=await fetch(url,{signal:AbortSignal.timeout(750)});return r.status===405&&r.headers.get('allow')==='POST, DELETE';}catch{return false;}}
 if(!await ready()){
  const child=spawn(process.execPath,[fileURLToPath(new URL('./tools/http-mcp.mjs',import.meta.url))],{detached:true,windowsHide:true,stdio:'ignore'});
  await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});child.unref();
  for(let i=0;i<25&&!await ready();i++)await delay(100);
  if(!await ready())throw Error('本机 HTTP 连接器未启动，请检查 49635 端口');
 }
 writeFileSync(join(dir,'连接地址.txt'),url+'\n',{mode:0o600});
}

