import {randomUUID,createHash} from 'node:crypto';
import {existsSync,mkdirSync,writeFileSync,renameSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {database,stateGet,stateSet} from './parts.mjs';
const folder=join(process.env.LOCALAPPDATA||'.','eda-ai-router','pet-0760','tasks');
const file=(id,suffix)=>join(folder,createHash('sha256').update(id).digest('hex').slice(0,24)+suffix);
const active=pid=>{if(!pid)return false;try{process.kill(pid,0);return true}catch(e){return e.code!=='ESRCH'}};
const fail=msg=>{throw Error(msg)};
function db(){
 const db=database();
 db.exec('CREATE TABLE IF NOT EXISTS lanes760(id TEXT PRIMARY KEY, nonce TEXT UNIQUE, win TEXT UNIQUE, project TEXT UNIQUE, data TEXT NOT NULL)');
 return db;
}
function transaction(fn){
 const con=db();con.exec('BEGIN IMMEDIATE');
 try{const out=fn(con);con.exec('COMMIT');return out}catch(e){con.exec('ROLLBACK');throw e}
}
export const getLane=id=>JSON.parse(db().prepare('SELECT data FROM lanes760 WHERE id=?').get(id)?.data||'null');
const paused=row=>existsSync(file(row.id,'.pause'));
export function summary(row){
 return {name:row.name,editorTitle:row.title,platform:row.pet870?.platform||row.platform,petMode:row.pet870?.mode||'design',windowId:row.win,projectUuid:row.project,stage:row.stage,paused:paused(row),updated:row.updated,headless:row.headless};
}
export function info(row){
 return {...summary(row),workspaceId:row.id,sessionId:row.session,requestId:row.requestId,taskId:row.task,ready:!!row.ready,closed:!!row.closed};
}
export function lanes(){
 return db().prepare('SELECT data FROM lanes760 WHERE nonce IS NOT NULL ORDER BY rowid').all().map(x=>JSON.parse(x.data));
}
export const capacity=()=>stateGet('lane-limit-760')||3;
export function setLimit(n){
 if(!Number.isInteger(n)||n<1||n>8)fail('并行数应为 1 到 8');
 return transaction(()=>{if(lanes().length>n)fail('已有任务超过该数量，先结束空闲任务');stateSet('lane-limit-760',n);return {limit:n}});
}
function publish(r){
 try{
  mkdirSync(folder,{recursive:true});
  const dest=file(r.id,'.json'),tmp=dest+'.'+randomUUID();
  if(r.closed){rmSync(file(r.id,'.dismiss'),{force:true});rmSync(dest,{force:true});rmSync(file(r.id,'.pause'),{force:true});return}
  writeFileSync(tmp,JSON.stringify({...summary(r),created860:r.created860,overview850:r.overview850,workspaceId:r.id,working762:!!r.busy&&active(r.busy.pid)}));renameSync(tmp,dest);
 }catch{} // the UI snapshot is not used to authorize a write
}
function put(r){
 r.updated=Date.now();
 const conflict=db().prepare('SELECT id FROM lanes760 WHERE id<>? AND (win=? OR project=?)').get(r.id,r.win||null,r.project||null);
 if(conflict)fail('窗口或工程已由另一对话占用，禁止重复绑定');
 db().prepare('INSERT INTO lanes760 VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET nonce=excluded.nonce,win=excluded.win,project=excluded.project,data=excluded.data').run(r.id,r.closed?null:r.key,r.closed?null:r.win||null,r.closed?null:r.project||null,JSON.stringify(r));
 return r;
}
// The database is authoritative. Only verified terminal jobs with no pending checkpoint free capacity.
export function retire762(){
 const closed=transaction(()=>{
  const retired=[];
  for(const r of lanes()){
   if(!['已取消','已完成','已释放'].includes(r.stage)||r.task||r.busy&&active(r.busy.pid))continue;
   const has=db().prepare("SELECT 1 FROM settings WHERE key LIKE 'task74:%' AND json_extract(value,'$.task.workspace760')=? LIMIT 1").get(r.id);
   if(has)continue;
   r.closed=true;r.busy=null;retired.push(put(r));
  }
  return retired;
 });
 for(const row of closed)publish(row);
 return closed.map(r=>r.id);
}
export function allocate(a,platform){
 if(typeof a.requestKey!=='string'||!/^[a-zA-Z0-9_-]{12,80}$/.test(a.requestKey))fail('本对话生成一次随机 requestKey（12–80 位字母、数字或 -_），重试沿用原值');
 const key=createHash('sha256').update(a.requestKey).digest('hex');
 const name=String(a.name||'').trim().slice(0,40);
 if(!name)fail('缺少工程名称');
 const r=transaction(con=>{
  const prior=con.prepare("SELECT data FROM lanes760 WHERE json_extract(data,'$.key')=?").get(key);
  if(prior){
   const old=JSON.parse(prior.data);
   if(old.name!==name||old.inputWin!==(a.windowId||null)||old.expected!==(a.confirmedUuid||null)||old.mode!==a.action||old.headless!==(a.headless===true)||old.team!==a.team||old.folder!==a.folder)fail('请求已用于另一目标，未创建或改绑');
   return {...old,reused:true};
  }
  if(lanes().length>=capacity())fail('已达到并行上限，先释放已结束的任务或调整 limit');
  const legacy=stateGet('board-writer');
  if(legacy&&active(legacy.pid)&&Date.now()-legacy.heartbeatAt<600000)fail('单窗口任务仍在写入，请先完成原任务');
  return put({id:randomUUID(),created860:Date.now(),interview870:a.interview870,key,name,platform,mode:a.action,stage:'准备窗口',inputWin:a.windowId||null,expected:a.confirmedUuid||null,headless:a.headless===true,team:a.team,folder:a.folder});
 });
 if(!r.reused)publish(r);
 return r;
}
export function edit(id,fn){
 const r=transaction(()=>{
  const row=getLane(id);
  if(!row||row.closed)fail('workspaceId 不存在或已释放，禁止自动改用别的窗口');
  fn(row);return put(row);
 });
 publish(r);return r;
}
export function lease(id){
 const ticket=randomUUID();
 const row=edit(id,r=>{
  if(r.busy&&active(r.busy.pid))fail('本对话指令仍在执行，等待回执，禁止重放');
  r.busy={ticket,pid:process.pid,admitted:!paused(r)};
 });
 return {row,ticket,patch(values){
  this.row=edit(id,r=>{if(r.busy?.ticket!==ticket)fail('当前任务已交接');Object.assign(r,values)});
  return this.row;
 },end(){
  if(!this.row.closed)this.patch({busy:null});
 }};
}
export function toggle(id,on){
 const r=getLane(id);if(!r||r.closed)fail('任务已释放');
 mkdirSync(folder,{recursive:true});
 if(on)writeFileSync(file(id,'.pause'),'1');else rmSync(file(id,'.pause'),{force:true});
 return info(r);
}
export function verifyRoute(route,name,args){
 if(name==='device870'){
   if(!route)fail('换型必须使用独立工程绑定');
   const lane=getLane(route.id);
   if(!lane?.ready||lane.project!==args.project)fail('换型必须绑定到当前工程');
   if(args.op==='replace'){
    const tx=stateGet('change870:'+lane.project);
    if(!tx?.pending||tx.id!==lane.id||tx.win!==lane.win||tx.input.ref!==args.ref||tx.input.code!==args.code||!tx.pair.some(p=>p.doc===args.doc&&p.type===args.type)||tx.phase!==(args.type===1?'schematic-pending':'pcb-pending'))fail('缺少当前页换型授权');
   }
  }
  if(!route){
  if(!['ping','advisor-status','api-list'].includes(name)&&lanes().length)fail('有独立对话正在运行，请传本对话 workspaceId，禁止使用默认窗口');
  return;
 }
 const r=getLane(route.id);
 if(!r||r.closed||!r.win||!route.ticket||r.busy?.ticket!==route.ticket||!active(r.busy.pid))fail('窗口预约已失效，禁止转发');
 if(!r.busy.admitted)fail('任务已暂停，当前批次之后停止。恢复前先核对状态');
 if(!r.ready&&!['ping','current-project','project-operation'].includes(name))fail('工程尚未绑定');
 if(name==='project-operation'){
  if(r.ready&&['create','template'].includes(args.op))fail('当前对话已有工程');
  if(r.project&&args.id&&args.id!==r.project)fail('工程 UUID 不匹配');
 }
 return {instance:r.win,project:r.project||null,ready:!!r.ready};
}
export async function createQueue(fn){
 const ticket=randomUUID();
 for(let i=0;i<240;i++){
  const ok=transaction(()=>{
   const lock=stateGet('create-760');
   if(lock&&active(lock.pid))return false;
   stateSet('create-760',{pid:process.pid,ticket});return true;
  });
  if(ok){
   try{return await fn()}finally{transaction(()=>{if(stateGet('create-760')?.ticket===ticket)stateSet('create-760',null)})}
  }
  await new Promise(r=>setTimeout(r,100));
 }
 fail('工程创建队列繁忙。保留 workspaceId，稍后用 recover 核实');
}
