import {writerKey,bookKey} from './scope760.mjs';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {policy} from './plugin.mjs';
import { partCard } from './classify.mjs';
export const libraryPath = path.join(process.env.EDA_PARTS_DIR || path.join(process.env.LOCALAPPDATA || os.homedir(), 'eda-ai-router'), 'parts.sqlite');
let db;
const require = createRequire(import.meta.url);
export function database() {
 if (!db) {
  let DatabaseSync;
  try { ({DatabaseSync}=require('node:sqlite')); }
  catch { throw Error('本地元件库需要支持 node:sqlite 的 Node.js，当前配置可使用 Node.js 24'); }
  mkdirSync(path.dirname(libraryPath),{recursive:true});
  db = new DatabaseSync(libraryPath);
  // Keep the rollback journal file between commits on Windows. Do not change
  // synchronous, the transaction boundaries, or a database already using WAL.
  if(process.platform==='win32'){
   try{
    if(db.prepare('PRAGMA main.journal_mode').get().journal_mode==='delete')
     db.prepare('PRAGMA main.journal_mode=TRUNCATE').get();
   }catch{/* Optimization unavailable. Use the connection's existing mode. */}
  }
  db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS parts(id TEXT PRIMARY KEY, data TEXT NOT NULL, used INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)');
  db.exec('BEGIN IMMEDIATE');
  try {
   db.exec('CREATE TABLE IF NOT EXISTS cards(id TEXT PRIMARY KEY,category TEXT,subtype TEXT,unit REAL,line TEXT); CREATE INDEX IF NOT EXISTS cards_class ON cards(category,subtype,unit); CREATE INDEX IF NOT EXISTS cards_type ON cards(subtype,unit)');
   for(const row of db.prepare('SELECT p.id,p.data FROM parts p LEFT JOIN cards c ON c.id=p.id WHERE c.id IS NULL').all()) indexCard(db,row.id,JSON.parse(row.data));
   db.exec('COMMIT');
  } catch(e){db.exec('ROLLBACK');db.close();db=undefined;throw e;}
 }
 return db;
}
export function stateGet(key){
 const row=database().prepare('SELECT value FROM settings WHERE key=?').get(key);
 return row ? JSON.parse(row.value) : null;
}
export function stateSet(key,value){
 database().prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)').run(key,JSON.stringify(value));
}
const defaults761=Object.freeze({"rotationAuto":true,"manualChanges":true,"isolation":true,"autoRecheck":true,"acceptActual":true,"replaceOne":true,"reconnect":true,"logDetails":false});
export function preferences(){
 const p=stateGet('design-defaults')||{...policy.defaults};
 if(!Number.isInteger(p.layers))p.layers=policy.defaults?.layers??2;
 return {layers:p.layers,interview:p.interview===true,reviews:2,references:p.references763??2,safety:{...defaults761,...p.safety}};
}
export function setPreferences(changes){
 const prior=preferences(),x=changes.safety;
 if(x!==undefined&&(!x||Array.isArray(x)||typeof x!=='object'||Object.keys(x).some(k=>!Object.hasOwn(defaults761,k)||typeof x[k]!=='boolean')))throw Error('写入与恢复选项仅接受已有开关名和布尔值');
 const p={...prior,...changes,safety:{...prior.safety,...x}};

 if(!Number.isInteger(p.references)||p.references<2||p.references>10)throw Error('参考图为 2–10 张');
 const layers=p.layers===undefined?preferences().layers:p.layers;
 if(!Number.isInteger(layers)||layers<1||layers>64)throw Error('板层数应为 1–64 的整数（常用 2、4、6、8）');
 if(typeof p.interview!=='boolean')throw Error('开画前详询须为开关');
 stateSet('design-defaults',{interview:p.interview,references763:p.references,references:p.references,layers,safety:p.safety});return preferences();
}
function csv(text) {
 const rows=[]; let row=[], field='', quoted=false;
 for(let i=0;i<text.length;i++) {
  const c=text[i];
  if(c==='"') {
   if(quoted && text[i+1]==='"') {field+='"';i++;} else quoted=!quoted;
  } else if(c===',' && !quoted){row.push(field);field='';}
  else if(c==='\n' && !quoted){row.push(field.trim());rows.push(row);row=[];field='';}
  else field+=c;
 }
 if(quoted) throw Error('CSV 引号未闭合');
 row.push(field.trim());rows.push(row);
 const headers=rows.shift().map(s=>s.trim());
 return rows.filter(r=>r.some(Boolean)).map(r=>{
  if(r.length!==headers.length) throw Error('CSV 列数不一致');
  return Object.fromEntries(headers.map((h,i)=>[h,r[i]]));
 });
}
export function importParts(content,format){
 const text=content.replace(/^\uFEFF/,'');
 const value=format==='csv'?csv(text):JSON.parse(text);
 const rows=Array.isArray(value)?value:Object.values(value.parts || {});
 if(!rows.length) throw Error('文件没有记录，请使用 JSON 数组或带表头的 CSV');
 return saveParts(rows,false);
}
export function normalize(p){
 const props=p.otherProperty || {};
 const code=String(p.code || p.supplierId || p['立创编号'] || props['Supplier Part'] || '').trim().toUpperCase();
 const name=String(p.mpn || p.manufacturerId || props['Manufacturer Part'] || p['型号'] || p['名称'] || p.name || p.component?.name || '').trim();
 const footprint=p.footprintName || p.pkg || p['封装'] || (typeof p.footprint==='string'?p.footprint:p.footprint?.name);
 if(!name && !code) throw Error('器件缺少型号或供应商编号');
 return Object.fromEntries(Object.entries({code,name,footprint,manufacturer:p.manufacturer || props.Manufacturer,description:p.description || p['描述'],purpose:p.purpose || p['作用'],category:p.category || p['类别'],subtype:p.subtype || p['子类'],specifications:p.specifications || props,tags:p.tags,pins:p.pins,price:p.price ?? p['价格'],stock:p.stock,datasheet:p.datasheet || props.Datasheet}).filter(([,v])=>v!=null && v!=='' && JSON.stringify(v)!=='{}'));
}
export function saveParts(rows,used){
 const conn=database();
 const upsert=conn.prepare('INSERT INTO parts VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=json_patch(parts.data,excluded.data),used=max(parts.used,excluded.used)');
 conn.exec('BEGIN IMMEDIATE');
 try{
  for(const row of rows){
   const p=normalize(row);
   const id=p.code?'sku:'+p.code:'mpn:'+JSON.stringify([p.manufacturer || '',p.name,p.footprint || '']).toLowerCase();
   upsert.run(id,JSON.stringify(p),Number(used));
   indexCard(conn,id,JSON.parse(conn.prepare('SELECT data FROM parts WHERE id=?').get(id).data));
  }
  conn.exec('COMMIT');
 }catch(e){conn.exec('ROLLBACK');throw e;}
 return {processed:rows.length,total:conn.prepare('SELECT count(*) AS n FROM parts').get().n,libraryPath};
}
export function findParts(words){
 const terms=words.map(s=>String(s).toLowerCase().trim()).filter(Boolean).slice(0,8);
 const where=terms.length?' WHERE '+terms.map(()=> 'instr(lower(data),?)>0').join(' OR '):'';
 return database().prepare('SELECT data,used FROM parts'+where+' ORDER BY used DESC,id LIMIT 20').all(...terms).map(r=>({...JSON.parse(r.data),used:Boolean(r.used)}));
}

function indexCard(conn,id,p) {
 const {category,subtype,unit,line}=partCard(p);
 conn.prepare('INSERT OR REPLACE INTO cards(id,category,subtype,unit,line) VALUES(?,?,?,?,?)').run(id,category,subtype,unit,line);
}
export function classes(){
 return database().prepare('SELECT category,subtype,count(*) AS count FROM cards GROUP BY category,subtype ORDER BY category,subtype').all();
}
export function listCards({category='',subtype='',query='',offset=0,limit=30}={}){
 const args=[], filters=[];
 if(category){filters.push('category=?');args.push(category);}
 if(subtype){filters.push('subtype=?');args.push(subtype);}
 if(query){
  if(/^C\d+$/i.test(query)){filters.push('id=?');args.push('sku:'+query.toUpperCase());}
  else {filters.push('(instr(lower(line),lower(?))>0 OR category=? OR subtype=?)');args.push(query,query,query);}
 }
 const where=filters.length?' WHERE '+filters.join(' AND '):'';
 return database().prepare('SELECT id,category,subtype,line,unit FROM cards'+where+' ORDER BY unit IS NULL,unit,id LIMIT ? OFFSET ?')
  .all(...args,Math.max(1,Math.min(Number(limit)||30,100)),Math.max(0,Math.trunc(Number(offset)||0)));
}
export function matchingCards(words){
 const found=new Map();
 const index=classes();
 for(const word of words.slice(0,8)){
  if(typeof word!=='string'||!word.trim())continue;
  const term=word.trim();
  const filter=index.some(c=>c.subtype===term)?{subtype:term}:index.some(c=>c.category===term)?{category:term}:{query:term};
  for(const row of listCards({...filter,limit:6}))found.set(row.id,row);
 }
 return [...found.values()].slice(0,12);
}

export function previewChanges(ops){
 if(!Array.isArray(ops)||ops.length>30)throw Error('每轮最多处理 30 个料号');
 const seen=new Set();
 return ops.map(op=>{
  const code=String(op.code||'').trim().toUpperCase();
  if(!/^C\d+$/.test(code)||seen.has(code))throw Error('需要明确且不重复的立创编号');
  seen.add(code);
  const id='sku:'+code;
  const before=database().prepare('SELECT data FROM parts WHERE id=?').get(id)?.data ?? null;
  if(op.action==='delete'){
   if(!before)throw Error(code+' 不在本地库');
   return {action:'delete',id,before,line:partCard(JSON.parse(before)).line};
  }
  if(op.action!=='save')throw Error('无法识别库存操作');
  const changes={code};
  for(const key of ['name','purpose','price','category','subtype']){
   if(op[key]!=null && String(op[key]).trim()){
    if(!['string','number'].includes(typeof op[key]) || String(op[key]).length>500)throw Error('器件字段格式不正确');
    changes[key]=String(op[key]).trim();
   }
  }
  const data={...JSON.parse(before||'{}'),...changes};
  if(!data.name || !(data.purpose||data.description))throw Error(code+' 缺少名称或作用，请补充后重试');
  return {action:'save',id,before,data,line:partCard(data).line};
 });
}
export function commitChanges(items){
 const conn=database();
 conn.exec('BEGIN IMMEDIATE');
 try {
  for(const item of items){
   const current=conn.prepare('SELECT data FROM parts WHERE id=?').get(item.id)?.data ?? null;
   if(current!==item.before)throw Error('库存已变化，请重新生成预览');
   if(item.action==='delete'){
    conn.prepare('DELETE FROM parts WHERE id=?').run(item.id);
    conn.prepare('DELETE FROM cards WHERE id=?').run(item.id);
   }else{
    conn.prepare('INSERT INTO parts(id,data,used) VALUES(?,?,0) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(item.id,JSON.stringify(item.data));
    indexCard(conn,item.id,item.data);
   }
  }
  conn.exec('COMMIT');
 }catch(e){conn.exec('ROLLBACK');throw e;}
 return {count:items.length};
}

const WRITER_TTL_MS=10*60*1000;
export function claimWriter(owner,opts={}){
 lastSaved74=null;
 const db=database();db.exec('BEGIN IMMEDIATE');
 try{
  if(!bookKey()&&db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='lanes760'").get()&&db.prepare('SELECT 1 FROM lanes760 WHERE nonce IS NOT NULL').get())throw Error('独立任务运行中，须提供本对话 workspaceId');
   const old=stateGet(writerKey());
  if(old && old.owner!==owner){
   let alive=true;try{process.kill(old.pid,0);}catch(e){if(e.code==='ESRCH')alive=false;}
   const fresh=typeof old.heartbeatAt==='number' ? Date.now()-old.heartbeatAt<WRITER_TTL_MS : false;
   const handoff=!!(opts.takeoverTask&&old.taskId&&old.taskId===opts.takeoverTask);
   if(alive&&fresh&&!handoff)throw Error('另一个平台正在处理此设计。请等主模型完成或取消任务；同一任务断线重连请用原 taskId 调 resume/continue 交接写锁');
   if(handoff)stateSet('board-writer-handoff',{at:Date.now(),taskId:old.taskId,from:{pid:old.pid,owner:old.owner},to:{pid:process.pid,owner}});
  }
  const next={pid:process.pid,owner,heartbeatAt:Date.now(),host:os.hostname()};
  if(opts.takeoverTask)next.taskId=opts.takeoverTask;
  stateSet(writerKey(),next);db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e;}
}
const lastBeat74=new Map();
export function heartbeatWriter(owner){
 try{
  if(Date.now()-(lastBeat74.get(owner)||0)<20000)return;
  const row=stateGet(writerKey());
  if(row?.owner===owner){lastBeat74.set(owner,Date.now());stateSet(writerKey(),{...row,heartbeatAt:Date.now()});}
 }catch{}
}
export function releaseWriter(owner){
 database().prepare("DELETE FROM settings WHERE key=? AND json_extract(value,'$.owner')=?").run(writerKey(),owner);
}

export function writerStatus(owner){
 const lock=stateGet(writerKey());
 if(!lock)return {held:false,active:false,alive:false,fresh:false,currentSession:false,heartbeatAt:null,heartbeatAgeMs:null,taskId:null};
 let alive=true;try{process.kill(lock.pid,0);}catch(e){if(e.code==='ESRCH')alive=false;}
 const age=typeof lock.heartbeatAt==='number'?Math.max(0,Date.now()-lock.heartbeatAt):null;
 const fresh=age!==null&&age<WRITER_TTL_MS;
 return {held:true,active:alive&&fresh,alive,fresh,currentSession:lock.owner===owner,heartbeatAt:lock.heartbeatAt??null,heartbeatAgeMs:age,taskId:lock.taskId??null};
}
let lastSaved74=null;
export function persist74(owner,job,drop=false){
 if(!job?.id)return;
 const db=database();
 db.exec('BEGIN IMMEDIATE');
 try{
  const lock=stateGet(writerKey());
  if(lock?.owner!==owner)throw Error('当前会话不持有写锁，重新核对任务，不继续写入');
  const key='task74:'+job.id;
  if(drop){
   db.prepare('DELETE FROM settings WHERE key=?').run(key);
   releaseWriter(owner);
   lastSaved74=null;
  }else{
   const {preview,align,editDraft,lastMove,...safe}=job;
   const body=JSON.stringify({...safe,workspace760:bookKey()});
   if(lastSaved74&&lastSaved74.owner===owner&&lastSaved74.key===key&&lastSaved74.body===body){db.exec('COMMIT');return;}
   const now=Date.now();
   db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)').run(key,'{"schema":74,"savedAt":'+now+',"task":'+body+'}');
   db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)').run(writerKey(),JSON.stringify({...lock,pid:process.pid,owner,heartbeatAt:now,taskId:job.id}));
   lastSaved74={owner,key,body};
  }
  db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e}
}
export function checkpoints74(){
 stateGet(writerKey());
 const rows=database().prepare("SELECT value FROM settings WHERE key LIKE 'task74:%' AND coalesce(json_extract(value,'$.task.workspace760'),'')=? ORDER BY json_extract(value,'$.savedAt') DESC LIMIT 20").all(bookKey());
 return rows.map(row=>{
  try{
   const v=JSON.parse(row.value),t=v?.task||{};
   const pendingPlacements=Object.values(t.placements||{}).filter(x=>['requested','unknown','conflict','mismatch','lost','moved','rotated','deleted'].includes(x.state)).slice(0,6).map(x=>({operationId:x.operationId,state:x.state,primitiveId:x.primitiveId??null,ref:x.ref??null,doc:x.doc??null}));
   return {taskId:t.id??null,project:t.project??null,requestId:t.requestId??null,savedAt:v.savedAt??null,pendingDoc:t.readback?.doc??null,pendingOperation:t.readback?.operation??null,writes:t.writes??0,mode:t.mode??null,scope:t.scope??null,finished:!!t.finished,refs:t.refs??null,required:2,placed850:Object.values(t.placements||{}).filter(x=>x.state==='placed').length,pending850:Object.values(t.placements||{}).filter(x=>['requested','unknown','conflict','mismatch','lost','moved','rotated','deleted'].includes(x.state)).length,started850:t.started850,score850:t.rounds?.length?t.grades?.percent:null,rounds:(t.rounds||[]).length,layout:!!t.layout,sources:(t.sources||[]).length,lastVerifiedWrite:t.lastVerifiedWrite??null,openIssues:(t.issues76||[]).filter(x=>x.state==='open').length,pendingPlacements,owner:t.owner??null};
  }catch{return null}
 }).filter(Boolean);
}
