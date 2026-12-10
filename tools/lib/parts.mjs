import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
export const libraryPath = path.join(process.env.EDA_PARTS_DIR || path.join(process.env.LOCALAPPDATA || os.homedir(), 'eda-ai-router'), 'parts.sqlite');
let db;
const require = createRequire(import.meta.url);
function database() {
 if (!db) {
  let DatabaseSync;
  try { ({DatabaseSync}=require('node:sqlite')); }
  catch { throw Error('本地元件库需要支持 node:sqlite 的 Node.js，当前配置可使用 Node.js 24'); }
  mkdirSync(path.dirname(libraryPath),{recursive:true});
  db = new DatabaseSync(libraryPath);
  db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS parts(id TEXT PRIMARY KEY, data TEXT NOT NULL, used INTEGER NOT NULL)');
 }
 return db;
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
 const name=String(p.mpn || p.manufacturerId || props['Manufacturer Part'] || p['型号'] || p.name || p.component?.name || '').trim();
 const footprint=p.footprintName || p.pkg || p['封装'] || (typeof p.footprint==='string'?p.footprint:p.footprint?.name);
 if(!name && !code) throw Error('器件缺少型号或供应商编号');
 return Object.fromEntries(Object.entries({code,name,footprint,manufacturer:p.manufacturer || props.Manufacturer,description:p.description || p['描述'],specifications:p.specifications || props,tags:p.tags,pins:p.pins,price:p.price,stock:p.stock,datasheet:p.datasheet || props.Datasheet}).filter(([,v])=>v!==undefined && v!=='' && JSON.stringify(v)!=='{}'));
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
