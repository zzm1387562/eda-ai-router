import {readFileSync,statSync} from 'node:fs';
import {inflateRawSync,crc32} from 'node:zlib';
import {join} from 'node:path';
const need=(ok,msg)=>{if(!ok)throw Error(msg)};
export const normCode=x=>String(x??'').replace(/\s/g,'').toUpperCase();
export const validCode=x=>/^C[1-9]\d{1,15}$/.test(normCode(x));
const esc=x=>String(x||'').replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(_,k)=>k.startsWith('#')?String.fromCodePoint(k[1]==='x'?parseInt(k.slice(2),16):+k.slice(1)):({amp:'&',lt:'<',gt:'>',apos:"'",quot:'"'})[k]);
const attr=(tag,key)=>esc(tag.match(new RegExp('(?:^|\\s)'+key+'="([^"]*)"'))?.[1]);
const rich=s=>[...s.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(t=>esc(t[1])).join('').trim();
// Only read the named XLSX entries in memory. No shared handles, extraction, macros, formulas or links.
export function xlsx880(blob){
 const end=blob.lastIndexOf(Buffer.from([80,75,5,6]));
 need(end>=0&&end+22+blob.readUInt16LE(end+20)===blob.length,'工作簿尚未保存完整');
 const files=new Map();
 for(let p=blob.readUInt32LE(end+16),i=blob.readUInt16LE(end+10);i--;){
  need(blob.readUInt32LE(p)===0x02014b50,'文件目录异常');
  const len=blob.readUInt16LE(p+28),name=blob.toString('utf8',p+46,p+46+len);
  files.set(name,p);p+=46+len+blob.readUInt16LE(p+30)+blob.readUInt16LE(p+32);
 }
 function xml(path){
  const n=files.get(path);need(n!=null,'工作簿结构不完整');
  const p=blob.readUInt32LE(n+42),method=blob.readUInt16LE(n+10),size=blob.readUInt32LE(n+24);
  need(size<16*1024*1024&&[0,8].includes(method)&&blob.readUInt32LE(p)===0x04034b50,'不支持该工作簿格式');
  const start=p+30+blob.readUInt16LE(p+26)+blob.readUInt16LE(p+28);
  const raw=blob.subarray(start,start+blob.readUInt32LE(n+20)),buf=method===0?raw:inflateRawSync(raw,{maxOutputLength:16*1024*1024});
  need(buf.length===size&&crc32(buf)===blob.readUInt32LE(n+16),'工作簿校验失败');
  return buf.toString('utf8');
 }
 const sheet=xml('xl/workbook.xml').match(/<sheet\b[^>]*>/g)?.find(s=>attr(s,'name')==='物料总表');
 need(sheet,'缺少物料总表');
 const rel=xml('xl/_rels/workbook.xml.rels').match(/<Relationship\b[^>]*>/g)?.find(s=>attr(s,'Id')===attr(sheet,'r:id'));
 need(rel,'缺少物料总表关联');
 const path=attr(rel,'Target').replace(/^\/?xl\//,'');
 need(/^worksheets\/sheet\d+\.xml$/.test(path),'工作表路径异常');
 const strings=files.has('xl/sharedStrings.xml')?[...xml('xl/sharedStrings.xml').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m=>rich(m[1])):[];
 let headers=false;const rows=[],serials=new Set();
 for(const [,body] of xml('xl/'+path).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)){
  const row={};
  for(const [,attrs,cell] of body.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
   const col=attr(attrs,'r').replace(/\d+$/,'');if(!cell||!['A','B','C','D','E','F','G','H','J'].includes(col))continue;
   need(!/<f\b/.test(cell),'库存列含未核实公式');
   const t=attr(attrs,'t'),v=esc(cell.match(/<v>(.*?)<\/v>/)?.[1]);
   row[col]=String(t==='inlineStr'?rich(cell):t==='s'?strings[Number(v)]??'':v).trim();
  }
  if(!headers){headers=row.C==='名称型号'&&row.E==='立创编号'&&row.H==='数量'&&row.J==='状态';continue}
  if(!row.A&&!row.C&&!row.E)continue;
  need(/^\d+$/.test(row.A)&&!serials.has(+row.A)&&row.C&&/^\d+$/.test(row.H)&&Number.isSafeInteger(+row.H),'库存序号、型号或数量异常');
  serials.add(+row.A);
  rows.push({no:+row.A,category:row.B||'',model:row.C,spec:row.D||'',code:validCode(row.E)?normCode(row.E):null,brand:row.F||'',footprint:row.G||'',qty:+row.H,status:row.J||''});
 }
 need(headers&&rows.length,'未读到有效物料总表');return rows;
}
let cache,seed;
export function stockSource880(){
 const file=process.env.EDA_READ_DESKTOP_STOCK==='1'&&process.env.APPDATA&&join(process.env.APPDATA,'元件库存','库存数据.xlsx');
 try{
  if(file){
   const st=statSync(file,{throwIfNoEntry:false});
   if(st){
    const key=[file,st.size,st.mtimeMs,st.ctimeMs].join('|');
    if(cache?.key===key)return cache.data;
    need(st.isFile()&&st.size<32*1024*1024,'库存文件异常');
    const rows=xlsx880(readFileSync(file)),after=statSync(file);
    need(st.size===after.size&&st.mtimeMs===after.mtimeMs,'库存保存中');
    const data={source:'桌面库存（只读）',rows,live:true};
    cache={key,data,file};return data;
   }else if(cache?.file===file)throw Error('桌面库存暂时缺失');
  }
 }catch{return {source:'桌面库存暂不可读',warning:'文件正在保存、被占用或表格结构改变。停止按库存自动推荐，请稍后重试。',rows:[],blocked:true}}
 seed??=JSON.parse(readFileSync(new URL('./stock880.json',import.meta.url),'utf8'));
 return {source:'参赛版空库存',rows:seed,live:false};
}
