// Stable content digest for EPRU document sources.
// The raw source can contain collaboration metadata, logical ticket history
// and a different line order without changing the actual schematic. Resolve
// the latest record for each type/id, drop volatile metadata, sort records and
// hash that canonical content. If the source is not an EPRU record stream,
// fall back to hashing the normalized raw text so unknown content still
// invalidates snapshots.
import {createHash} from 'node:crypto';

const volatileKeys = new Set(['client','ticket','firstTicket','updateTime','version','editVersion','user','selected','selection','editing','cursor']);
const volatileAttr = /^@?(?:update|create|modify|modified)[ _-]?(?:date|time)$/i;

function stable(value){
 if(Array.isArray(value))return value.map(stable);
 if(value&&typeof value==='object'){
  const out={};
  for(const key of Object.keys(value).sort()){
   if(volatileKeys.has(key)||value[key]===undefined)continue;
   out[key]=stable(value[key]);
  }
  return out;
 }
 return value;
}

function parseLine(line){
 const i=line.indexOf('||');
 if(i<0)return null;
 let head;
 try{head=JSON.parse(line.slice(0,i).replace(/^\uFEFF/,''))}catch{return null}
 if(!head||typeof head!=='object'||typeof head.type!=='string'||!head.type)return null;
 const raw=line.slice(i+2).replace(/\|$/,'');
 if(raw.trim()==='')return {head,payload:''};
 try{return {head,payload:JSON.parse(raw)}}catch{return {head,malformed:true}}
}

export function canonicalDocumentSource(source){
 const text=String(source??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 const lines=text.split('\n').filter(line=>line.trim());
 const records=new Map(),unknown=[];
 let parsed=0;
 for(const line of lines){
  const rec=parseLine(line);
  if(!rec){if(line.includes('||'))unknown.push(line);continue}
  parsed++;
  if(rec.malformed){unknown.push(line);continue}
  const h=rec.head;
  if(h.type==='EDIT_HEAD')continue;
  const key=h.type+'\u0000'+(h.id??'');
  const ticket=Number.isFinite(h.ticket)?h.ticket:-Infinity;
  let payload;
  if(rec.payload===''||rec.payload==null)payload=null;
  else if(h.type==='DOCHEAD')payload={docType:rec.payload.docType??null,uuid:rec.payload.uuid??null};
  else if(h.type==='ATTR'&&volatileAttr.test(String(rec.payload.key??'').trim()))continue;
  else payload=stable(rec.payload);
  const item={type:h.type,id:h.id??null,ticket,deleted:payload===null,payload};
  const prev=records.get(key);
  const order=payload===null?'':JSON.stringify(payload);
  const prevOrder=prev?.deleted?'':JSON.stringify(prev?.payload);
  if(!prev||ticket>prev.ticket||(ticket===prev.ticket&&(ticket===-Infinity||order.localeCompare(prevOrder)<0)))records.set(key,item);
 }
 if(!parsed)return text;
 const out=[];
 for(const rec of records.values())if(!rec.deleted)out.push([rec.type,rec.id,rec.payload]);
 for(const line of unknown)out.push(['UNPARSED',null,line]);
 out.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 return JSON.stringify(out);
}

export function documentDigest(source){
 return createHash('sha256').update(canonicalDocumentSource(source)).digest('hex');
}
