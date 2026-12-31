import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {folder,log,detail,launches} from './diag74.mjs';
import {createClient} from './tools/lib/hub.mjs';
import {chosen,identify,ensureLocal} from './ports76.mjs';
const running=new Map(),ticks={};
const files={hub:'dev-server.mjs',http:'http-mcp.mjs',settings:'settings-server.mjs'};
let db;
function open(){
 if(!db){
  mkdirSync(folder,{recursive:true});const d=new DatabaseSync(join(folder,'services.sqlite'));
  try{
   d.exec('PRAGMA busy_timeout=1800; CREATE TABLE IF NOT EXISTS checks(service TEXT PRIMARY KEY,lastOK INTEGER,starts INTEGER DEFAULT 0,failures INTEGER DEFAULT 0,streak INTEGER DEFAULT 0,retryAt INTEGER DEFAULT 0,port INTEGER); CREATE TABLE IF NOT EXISTS leases(service TEXT PRIMARY KEY,owner TEXT,until INTEGER)');
   db=d;
  }catch(e){d.close();throw e}
 }
 return db;
}
function lock(k){
 const owner=randomUUID(),now=Date.now();
 const ok=open().prepare('INSERT INTO leases VALUES(?,?,?) ON CONFLICT(service) DO UPDATE SET owner=excluded.owner,until=excluded.until WHERE leases.until<? OR leases.until>?').run(k,owner,now+18000,now,now+21000);
 return ok.changes?()=>db.prepare('DELETE FROM leases WHERE service=? AND owner=?').run(k,owner):null;
}
export async function health(port=chosen('hub')){
 if(await identify('hub',port)!=='ready')return null;
 const c=createClient(1800,null,port);
 try{
  const info=await c.call('hub-health');
  if(info?.protocol!==74)throw Error('中枢握手不匹配');
  return {...info,port};
 }finally{c.close()}
}
async function check(k){
 let release;
 const until=Date.now()+19500;
 do{release=lock(k);if(!release)await delay(100+Math.floor(Math.random()*140))}while(!release&&Date.now()<until);
 if(!release)throw Error('本机服务仍在恢复，请稍后只读核对 '+k);
 try{
  const before=db.prepare('SELECT * FROM checks WHERE service=?').get(k);
  const now=Date.now(),cached=chosen(k);
  if(before?.retryAt>now&&before.retryAt-now<65000&&await identify(k,cached)!=='ready')throw Error(k+' 正在退避，'+Math.ceil((before.retryAt-now)/1000)+' 秒后自动复查');
  const prior=launches(files[k]);
  try{
   const port=await ensureLocal(k);
   const info=k==='hub'?await health(port):{port,online:true};
   if(!info)throw Error('中枢健康回读失败');
   const launched=Number(launches(files[k])>prior),at=Date.now();
   db.prepare('INSERT INTO checks(service,lastOK,starts,port) VALUES(?,?,?,?) ON CONFLICT(service) DO UPDATE SET lastOK=excluded.lastOK,starts=checks.starts+excluded.starts,port=excluded.port,streak=0,retryAt=0').run(k,at,launched,port);
   if(launched||before?.streak)log('service-restored',{service:k,port,status:'verified',atMs:at,starts:(before?.starts||0)+launched});
   if(!ticks[k]||at-ticks[k]>60000||before?.streak){log('heartbeat',{service:k,lastOK:at,status:info});ticks[k]=at}
   return info;
  }catch(e){
   const streak=(before?.streak||0)+1;
   const retryAt=Date.now()+Math.min(45000,1000*2**Math.min(streak-1,6))+Math.floor(Math.random()*750);
   db.prepare('INSERT INTO checks(service,failures,streak,retryAt) VALUES(?,1,1,?) ON CONFLICT(service) DO UPDATE SET failures=checks.failures+1,streak=checks.streak+1,retryAt=excluded.retryAt').run(k,retryAt);
   log('health-error',{service:k,streak,retryAt,...detail(e)});throw e;
  }
 }finally{release()}
}
function single(k){
 if(!running.has(k))running.set(k,check(k).finally(()=>running.delete(k)));
 return running.get(k);
}
export function diagnostics(){
 try{return open().prepare('SELECT * FROM checks').all().map(row=>({...row,recent:!row.streak&&Date.now()-row.lastOK<20000}))}catch{return []}
}
export const ensureHub=()=>single('hub');
export const ensureSettings=()=>single('settings');
export const ensureHttp=()=>single('http');
export function checkAll(http=true){
 return Promise.allSettled([ensureHub(),ensureSettings(),...(http?[ensureHttp()]:[])]);
}
export function watch(http=true){
 const t=setInterval(()=>{void checkAll(http)},5600+Math.floor(Math.random()*750));t.unref();return t;
}
