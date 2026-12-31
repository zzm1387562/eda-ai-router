import {device880,deviceCode880,deviceName880,sameModel880,stockCandidates880,savedChoice880} from './inventory880.mjs';
import {normCode,validCode} from './stockSource880.mjs';
const exact=(q,d)=>sameModel880(q,deviceName880(d))||(!d.attributes?.['Manufacturer Part']&&!d.otherProperty?.['Manufacturer Part']&&!d.manufacturerId&&sameModel880(q,d.name));
function fits(target,part){
 return (!target.symbol||target.symbol===(part.symbolUuid||part.symbol?.uuid))&&target.footprint===(part.footprintUuid||part.footprint?.uuid);
}
export async function pick880(hub,row,input){
 const doc=await hub.call('current-doc');
 if(![1,3].includes(doc?.documentType))throw Error('请先打开目标原理图或 PCB');
 const target=await hub.call('device870',{op:'identify',ref:String(input.ref||'').trim(),type:doc.documentType,doc:doc.uuid,project:row.project});
 const ref=target?.ref;
 if(!ref||!target.code)throw Error('请在当前页选择一个有编号的元件或填写位号，并确认已导入同包扩展');
 const query=String(input.model||input.code||'').trim(),hint=query?null:savedChoice880(row,ref);
 const old=normCode(target.code),byCode=validCode(query)?normCode(query):hint?.code;
 const result=(code,d,why)=>{
  const stock=stockCandidates880(code)[0];
  return {ref,code,original:target.code,doc:doc.uuid,selectedModel:deviceName880(d),selection:why+' · '+(stock?'库存 '+stock.qty+' 件，登记型号 '+stock.model:'未找到可用库存')};
 };
 if(byCode){
  if(old===byCode)throw Error('已是此编号，无需更换');
  return result(byCode,await device880(hub,byCode),hint?'对话建议 · '+hint.reason:'指定编号');
 }
 let model=query||target.model;
 if(!query&&validCode(old)){
  try{model=deviceName880(await device880(hub,old))||model}catch{}
 }
 if(!model||validCode(model))throw Error('无法识别原型号。请填目标型号或在 AI 对话中选件');
 const seen=new Set([old]);
 let incompatible;
 const verify=async code=>{
  if(!validCode(code)||seen.has(code))return;
  seen.add(code);
  let d;
  try{d=await device880(hub,code)}catch{return}
  if(!exact(model,d))return;
  const out=result(code,d,query?'指定型号':'自动匹配原型号');
  if(fits(target,d))return out;
  incompatible??=out;
 };
 for(const r of stockCandidates880(model).filter(s=>sameModel880(s.model,model)).slice(0,12)){
  const out=await verify(r.code);if(out)return out;
 }
 let rows;
 try{rows=await hub.invoke('eda.lib_Device.search',[model,undefined,undefined,undefined,25,1])}catch{if(!incompatible)throw Error('器件库检索失败。请核对连接或直接填 C 编号')}
 const ranked=(Array.isArray(rows)?rows:rows?.list||[]).map(deviceCode880).filter(validCode).map(code=>({code,count:stockCandidates880(code)[0]?.qty||0})).sort((a,b)=>b.count-a.count);
 for(const {code} of ranked.slice(0,12)){
  const out=await verify(code);if(out)return out;
 }
 if(query&&incompatible)return incompatible;
 throw Error('未找到可核实且兼容的其他编号。可在本工程 AI 对话中描述用途，让 AI 选出合适的替代型号并用 eda_inventory prefer 记录。');
}
export async function resolveStockPart880(hub,args){
 const cache=new Map(),verified=new Map();
 for(const item of Array.isArray(args.items)?args.items:[args]){
  if(item?.part&&typeof item.part==='object'){
   const id=deviceCode880(item.part);
   if(validCode(id)&&stockCandidates880(id).length){
    if(!verified.has(id))verified.set(id,await device880(hub,id));
    const d=verified.get(id),p=item.part;
    if(p.uuid!==d.uuid||p.libraryUuid!==d.libraryUuid||(p.footprintUuid||p.footprint?.uuid)!==(d.footprintUuid||d.footprint?.uuid)||(p.symbolUuid||p.symbol?.uuid)!==(d.symbolUuid||d.symbol?.uuid))throw Error(id+' 库存编号对应的器件、封装或符号与指定对象不同，已停止放件');
   }
   continue;
  }
  if(typeof item?.part!=='string'||validCode(item.part))continue;
  const q=item.part.trim();
  if(!cache.has(q)){
   const hits=stockCandidates880(q).filter(r=>sameModel880(r.model,q));
   if(hits.length!==1)throw Error('库存型号不存在或有多项，请用 eda_inventory search 和 verify 选定唯一 C 编号');
   const r=hits[0],d=await device880(hub,r.code);
   const pack=String(d.footprintName||d.footprint?.name||'').toUpperCase().replace(/[-_\s]/g,'');
   if(!exact(q,d)||!r.footprint||!pack.includes(r.footprint.toUpperCase().replace(/[-_\s]/g,'')))throw Error('型号或封装待核对，请先核实并指定 C 编号');
   cache.set(q,r.code);
  }
  item.part=cache.get(q);
 }
 return args;
}
