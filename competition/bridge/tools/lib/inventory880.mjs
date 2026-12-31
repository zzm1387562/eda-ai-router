import {database,stateGet,stateSet} from './parts.mjs';
import {stockSource880,validCode,normCode} from './stockSource880.mjs';
import {randomUUID,createHash} from 'node:crypto';
const book='contest-stock-overlay880',planKey='contest-stock-preview880:';
const require880=(ok,msg)=>{if(!ok)throw Error(msg)};
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const clean=x=>String(x??'').trim().slice(0,180);
const norm=x=>clean(x).normalize('NFKC').replace(/[μµ]/g,'u').replace(/m(?=Ω|ohm|F\b|H\b)/g,'milli').replace(/\s+/g,'').toUpperCase();
const quantity=x=>Number.isSafeInteger(x)&&x>0&&x<=1e8;
const empty=()=>({rev:0,items:{},history:[]});
function view(){
 const src=stockSource880(),log=stateGet(book)||empty();
 const map=new Map(),rows=[];
 for(const v of src.rows){
  const item={...v};rows.push(item);
  if(!v.code)continue;
  if(map.has(v.code)){item.conflict=map.get(v.code).conflict='同编号重复';continue}
  map.set(v.code,item);
 }
 for(const [code,v] of Object.entries(log.items)){
  const orig=map.get(code);
  if(v.base!==(orig?digest(orig):null)){
   if(orig)orig.conflict='桌面记录已更新，已暂停叠加';
   else {const item={...v.value,conflict:'桌面记录缺失'};map.set(code,item);rows.push(item)}
   continue;
  }
  if(orig)Object.assign(orig,v.value,{local:true});
  else {const item={...v.value,local:true};map.set(code,item);rows.push(item)}
 }
 for(const r of rows)r.available=!!(!src.blocked&&!r.conflict&&r.code&&r.status==='在库'&&r.qty>0);
 return {rows,map,log,base:src.rows,source:src.source,warning:src.warning,blocked:!!src.blocked};
}
function info(v){
 return {source:v.source,warning:v.warning,total:v.rows.length,numbered:v.rows.filter(x=>x.code).length,available:v.rows.filter(x=>x.available).length,pending:v.rows.filter(x=>!x.code).length,conflicts:v.rows.filter(x=>x.conflict).map(x=>x.code),version:v.log.rev};
}
export function summary880(){try{return info(view())}catch{return {warning:'库存不可用，请核实本地数据'}}}
function sorted(v,query,footprint='',quantity=1){
 let q=clean(query);const direct=validCode(q)?normCode(q):null;
 const words=q.split(/[\s，,]+/).filter(Boolean).map(norm),fp=norm(footprint);
 return v.rows.map(row=>{
  if(direct&&row.code!==direct||fp&&norm(row.footprint)!==fp)return null;
  const fields=[row.code,row.model,row.category,row.spec,row.footprint,row.brand].map(norm);
  if(!direct&&!words.every(t=>fields.some(f=>f.includes(t))))return null;
  const exact=words.filter(t=>fields.includes(t)).length;
  return {row,score:exact*100+Number(norm(row.model)===norm(q))*1000+Number(row.available&&row.qty>=quantity)*10+Number(row.available)};
 }).filter(Boolean).sort((a,b)=>b.score-a.score||b.row.qty-a.row.qty||a.row.no-b.row.no).map(x=>x.row);
}
export function cards880(args){
 try{
  const v=view(),terms=(args.keywords||[]).filter(k=>typeof k==='string').slice(0,8),filter=args.subtype||args.category;
  const queries=terms.some(validCode)?terms.filter(validCode):[terms.join(' '),...terms,...(terms.length?[]:[filter])].filter(Boolean);
  const found=new Map();
  for(const q of queries)for(const r of sorted(v,q))if(r.available&&(!filter||[r.category,r.model,r.spec].some(x=>norm(x).includes(norm(filter))))&&!found.has(r.code)){
   found.set(r.code,{id:'sku:'+r.code,category:r.category,subtype:r.model,line:[r.code,r.model,r.spec,r.footprint,r.brand,'可用 '+r.qty+' 件 · 待 EDA 核号'].filter(Boolean).join(' · '),stock:r.qty,part:r.code,verified:false});
   if(found.size>=12)return [...found.values()];
  }
  return [...found.values()];
 }catch{return []}
}
const ids880=d=>[d?.attributes?.['Supplier Part'],d?.lcscId,d?.otherProperty?.['Supplier Part'],d?.supplierId].map(normCode).filter(Boolean);
export const deviceCode880=d=>ids880(d)[0]||'';
export const deviceName880=d=>String(d?.attributes?.['Manufacturer Part']||d?.otherProperty?.['Manufacturer Part']||d?.manufacturerId||d?.name||'');
export const sameModel880=(a,b)=>!!norm(a)&&norm(a)===norm(b);
export async function device880(hub,c){
 const code=normCode(c);require880(validCode(code),'需要立创 C 编号');
 const raw=await hub.invoke('eda.lib_Device.getByLcscIds',[code,undefined,true]);
 const list=Array.isArray(raw)?raw:raw?[raw]:[];
 require880(list.length===1,code+' 无唯一器件库匹配');
 const d=list[0];
 require880(d?.uuid&&d.libraryUuid&&(d.symbolUuid||d.symbol?.uuid)&&(d.footprintUuid||d.footprint?.uuid)&&d.name&&ids880(d).every(x=>x===code),code+' 器件库回执或符号封装冲突');
 return d;
}
export function stockCandidates880(query='',fp=''){
 const v=view();return sorted(v,query,fp).filter(r=>r.available);
}
function matchRow(row,d){
 const name=deviceName880(d),pack=d.footprintName||d.footprint?.name||'';
 const modelMatches=sameModel880(row.model,name);
 const fp=norm(row.footprint).replace(/[-_]/g,'');
 const fits=!!fp&&norm(pack).replace(/[-_]/g,'').includes(fp);
 return {model:name,footprint:pack,modelMatches,footprintMatches:fits,review:!modelMatches||!fits?'请核对参数、型号与封装，不能仅凭 C 号替换':undefined};
}
export function bom880(parts){
 try{
  const v=view(),usage=new Map(),unknown=[];
  for(const p of parts||[]){
   const code=normCode(p.code);
   if(!validCode(code)){unknown.push(p.ref||p.model||'未知');continue}
   if(!usage.has(code))usage.set(code,[]);
   usage.get(code).push(p.ref||p.model||'未标位号');
  }
  const items=[...usage].map(([code,refs])=>{
   const row=v.map.get(code),available=row?.available?row.qty:0;
   return {code,need:refs.length,available,short:Math.max(0,refs.length-available),refs:refs.slice(0,15),conflict:row?.conflict};
  });
  return {source:v.source,warning:v.warning,debited:false,numbered:items.length,covered:items.filter(x=>!x.short).length,shortages:items.filter(x=>x.short),unidentified:unknown};
 }catch{return {debited:false,warning:'库存比对不可用，保留图纸验收结果'}}
}
export const stockTool880={name:'eda_inventory',description:'自有库存优先。画板先 search，以 verify 核对 C 号、型号与封装，短缺或冲突时不得强用。status、history、bom 只读。用户明确要求管理插件库存时用 preview 预检，确认后 commit；不修改桌面表。prefer 只给指定工程指定换件候选。',inputSchema:{type:'object',required:['action'],additionalProperties:false,properties:{
 action:{type:'string',enum:['status','search','verify','bom','history','preview','commit','prefer']},workspaceId:{type:'string'},query:{type:'string'},footprint:{type:'string'},code:{type:'string'},ref:{type:'string'},reason:{type:'string'},qty:{type:'integer',minimum:1},offset:{type:'integer',minimum:0},limit:{type:'integer',minimum:1,maximum:50},availableOnly:{type:'boolean'},token:{type:'string'},confirmed:{type:'boolean'},items:{type:'array',maxItems:300,items:{type:'object',properties:{op:{type:'string',enum:['in','out','note','follow']},code:{type:'string'},qty:{type:'integer'},model:{type:'string'},brand:{type:'string'},category:{type:'string'},spec:{type:'string'},footprint:{type:'string'},note:{type:'string'},ref:{type:'string'}},additionalProperties:false}}
}}};
const hintKey=(id,ref)=>'contest-candidate880:'+id+':'+ref;
export function savedChoice880(row,ref){
 const x=stateGet(hintKey(row.id,ref));
 return x?.project===row.project&&x.win===row.win&&x.rev===(row.pet870?.rev||0)&&Date.now()-x.at<3600000?x:null;
}
export function clearChoice880(row,ref){stateSet(hintKey(row.id,ref),null)}
export async function inventory880(a,hub,row=null,restricted=false){
 const v=view(),limit=Math.max(1,Math.min(+a.limit||15,50)),offset=Math.max(0,Math.floor(+a.offset||0));
 const code=normCode(a.code);
 if(a.action==='status')return info(v);
 if(a.action==='search'){
  const hits=sorted(v,a.query||code,a.footprint,a.qty).filter(r=>!a.availableOnly||r.available&&r.qty>=(a.qty||1));
  return {...info(v),found:hits.length,items:hits.slice(offset,offset+limit).map(({note,...r})=>restricted?r:{...r,note}),next:'编号格式有效仍须 verify；缺货、冲突、待核不得列为现货'};
 }
 if(a.action==='bom'){
  require880(Array.isArray(a.items)&&a.items.length<=300,'需要物料清单');
  let count=0;
  const parts=a.items.flatMap(x=>{const qty=x.qty??1;require880(quantity(qty)&&(count+=qty)<=20000,'请核对用量');return Array(qty).fill(x)});
  return bom880(parts);
 }
 if(a.action==='verify'&&!code&&clean(a.query)){
  const q=clean(a.query);
  const list=await hub.invoke('eda.lib_Device.search',[q,undefined,undefined,undefined,25,1]);
  const ids=[...new Set((Array.isArray(list)?list:list?.list||[]).filter(d=>sameModel880(q,deviceName880(d))).map(deviceCode880).filter(validCode))];
  ids.sort((a,b)=>Number(!!v.map.get(b)?.available)-Number(!!v.map.get(a)?.available));
  const candidates=[],unverified=[];
  for(const id of ids.slice(0,6)){
   try{
    const d=await device880(hub,id);
    require880(sameModel880(q,deviceName880(d)),'库型号不一致');
    candidates.push({code:id,supplierReturned:deviceCode880(d)===id,...matchRow({model:q,footprint:a.footprint},d),stock:v.map.get(id)?.available?v.map.get(id).qty:0});
   }catch{unverified.push(id)}
  }
  return {candidates,unverified,next:'候选不证明实物编号，须核对包装和规格。不会回填原表。'};
 }
 if(a.action==='verify'||a.action==='prefer'){
  const d=await device880(hub,code),r=v.map.get(code);
  const result={code,lookup:'EDA 唯一匹配',supplierReturned:deviceCode880(d)===code,library:matchRow(r||{},d),stock:r?.available?r.qty:0,conflict:r?.conflict};
  if(a.action==='prefer'){
   require880(!restricted&&row?.ready&&row.project&&typeof a.ref==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(a.ref)&&clean(a.reason),'换件建议需要明确工程、位号和理由');
   a.ref=a.ref.toUpperCase();
   stateSet(hintKey(row.id,a.ref),{code,project:row.project,win:row.win,rev:row.pet870?.rev||0,at:Date.now(),reason:clean(a.reason)});
   result.next='已记录本工程一小时内的候选。桌宠换件型号留空时使用，预览通过并由用户确认后才能换件。';
  }
  return result;
 }
 require880(!restricted,'续画与只读检查不得管理库存');
 if(a.action==='history')return v.log.history.slice().reverse().slice(offset,offset+limit);
 require880(!v.blocked,'库存文件不可读，停止修改');
 const stamp=digest([v.source,v.base,v.log.rev]);
 if(a.action==='preview'){
  require880(Array.isArray(a.items)&&a.items.length>0&&a.items.length<=300,'清单应有 1–300 条');
  const groups=new Map();
  for(const it of a.items){
   const id=normCode(it.code);require880(validCode(id)&&['in','out','note','follow'].includes(it.op),'仅接受有效立创编号和入库、出库、备注或跟随桌面操作');
   const prior=groups.get(id),amount=['in','out'].includes(it.op)?it.qty:0;
   require880(!prior||prior.op===it.op,'同编号操作类型冲突');
   require880(!['in','out'].includes(it.op)||quantity(amount),'数量必须是正整数');
   if(prior){
    require880(!it.model||!prior.model||sameModel880(prior.model,it.model),'同编号型号冲突');
    require880(!it.footprint||!prior.footprint||sameModel880(it.footprint,prior.footprint),'同编号封装冲突');
    prior.qty+=amount;if(it.note)prior.note=clean((prior.note||'')+' '+it.note);
   }else groups.set(id,{...it,code:id,qty:amount});
  }
  const changes=[];
  for(const [code,it] of groups){
   const r=v.map.get(code),base=v.base.find(x=>x.code===code);
   if(it.op==='follow'){
    require880(v.log.items[code],'此编号没有插件记录');
    changes.push({code,op:'follow',before:v.log.items[code].value.qty,after:base?.qty??null});continue;
   }
   require880(!r?.conflict,'桌面库存已改变，先核对 '+code+'，必要时用 follow 恢复跟随桌面');
   require880(r||it.op==='in'&&clean(it.model)&&clean(it.footprint),'新增需提供型号与封装');
   if(r&&it.model)require880(sameModel880(it.model,r.model),'原有料号型号不符');
   if(r&&it.footprint)require880(sameModel880(it.footprint,r.footprint),'原有料号封装不符');
   if(it.op==='note')require880(clean(it.note),'请提供备注');
   if(it.op==='out')require880(r?.available,'库存不足或不可用 '+code);
   const before=r?.qty||0,after=before+(it.op==='out'?-it.qty:it.qty);
   require880(Number.isSafeInteger(after)&&after>=0&&after<=1e9,'库存不足或数量越界 '+code);
   const value=r?{...r}:{no:null,code,model:clean(it.model),category:clean(it.category),footprint:clean(it.footprint),brand:clean(it.brand),spec:clean(it.spec)};
   delete value.local;delete value.available;
   value.qty=after;
   if(it.op!=='note')value.status=after?'在库':'需购买';
   if(it.note)value.note=[r?.note,clean(it.note)].filter(Boolean).join(' · ').slice(-1000);
   changes.push({code,before,after,op:it.op,value,base:base?digest(base):null});
  }
  const token=randomUUID();
  database().prepare("DELETE FROM settings WHERE key GLOB 'contest-stock-preview880:*' AND json_extract(value,'$.at') < ?").run(Date.now()-600000);
  stateSet(planKey+token,{stamp,changes,at:Date.now()});
  return {token,changes,scope:'仅插件独立账本。原 Excel 不变。请核对后确认。',expiresMinutes:10};
 }
 require880(a.action==='commit'&&a.confirmed===true&&/^[\da-f-]{36}$/.test(a.token),'请先核对预览并确认');
 const db=database();db.exec('BEGIN IMMEDIATE');
 try{
  const plan=stateGet(planKey+a.token),fresh=view();
  require880(plan&&Date.now()-plan.at<600000&&!fresh.blocked&&plan.stamp===digest([fresh.source,fresh.base,fresh.log.rev]),'预览已执行、失效或库存发生变化，请重新核对');
  const log=fresh.log;
  for(const c of plan.changes){
   if(c.op==='follow')delete log.items[c.code];
   else log.items[c.code]={base:c.base,value:c.value};
  }
  const entry={at:Date.now(),version:++log.rev,changes:plan.changes.map(({op,code,before,after,value})=>({op,code,before,after,note:value?.note}))};
  log.history.push(entry);
  stateSet(book,log);db.prepare('DELETE FROM settings WHERE key=?').run(planKey+a.token);db.exec('COMMIT');
  return {...entry,desktopWritten:false};
 }catch(err){db.exec('ROLLBACK');throw err}
}
