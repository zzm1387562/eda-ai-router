// Shared by schematic placement, checkpoint recovery and readback.
const valid=(ok,why)=>{if(!ok)throw Error(why)};
const close=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<2;
export function presence(s,f){
 const frame=(s.frames||[]).some(r=>Array.isArray(r)&&r.length===4&&r.every((v,i)=>close(v,f.rect[i])));
 const title=(s.labels||[]).some(l=>l.kind==='TEXT'&&String(l.text||'').trim()===f.title&&close(l.x,f.tx)&&close(l.y,f.ty));
 return {frame,title,ready:frame&&title};
}
export function checkFrames(s,doc,fs){
 valid(s?.document?.uuid===doc&&!s.truncated,'分区回读不完整或图页已切换，先 eda_scene 核对');
 const missing=fs.filter(f=>!presence(s,f).ready).map(f=>f.title);
 valid(!missing.length,'分区框或左下角标题回读不符，禁止放件，先核对 '+missing.join('、'));
 return {frames:s.frames.length,verified:fs.length,expected:fs.length,missing};
}
export function checkTitle(f){
 const width=Array.from(f.title).reduce((n,c)=>n+(c.codePointAt(0)>255?1:.62)*9,0);
 valid(f.tx+width<=f.rect[2]-2&&f.ty+9<=f.rect[3]-2,'分区标题超过框内范围，请扩大分区或缩短标题 '+f.title);
 return [f.tx,f.ty,f.tx+width,f.ty+9];
}
export function checkPoints(s,doc,fs,items){
 checkFrames(s,doc,fs);
 const points=new Set();
 for(const item of items){
  const {x,y}=item,point=x+','+y;
  valid(Number.isFinite(x)&&Number.isFinite(y)&&!points.has(point),'放件坐标缺失或批内原点重合 '+point);
  points.add(point);
  const f=fs.find(({rect:r})=>x>=r[0]+5&&x<=r[2]-5&&y>=r[1]+5&&y<=r[3]-5);
  valid(f,'原点 '+point+' 应在已核验的分区内且离边至少 5 单位');
  const t=checkTitle(f);
  valid(x<t[0]-2||x>t[2]+2||y<t[1]-2||y>t[3]+2,'放件原点压住标题 '+f.title);
 }
}
export function pagedParts(parts,a,detail,inc){
 const paging=a.pinOffset!==undefined||a.pinLimit!==undefined;
 const start=a.pinOffset??0,limit=a.pinLimit??64;
 if(paging)valid(typeof a.ref==='string'&&a.ref.trim()&&detail==='full'&&(!inc||inc.has('parts'))&&Number.isInteger(start)&&start>=0&&Number.isInteger(limit)&&limit>0&&limit<=128,'引脚分页需 full、ref、parts、pinOffset≥0、pinLimit 1–128');
 return parts.map(p=>{
  if(!Array.isArray(p.pins))return p;
  const pinCount=p.pins.length;
  if(!paging)return {...p,pinCount};
  return {...p,pinCount,pinOffset:start,nextPinOffset:start+limit<pinCount?start+limit:null,pins:p.pins.slice(start,start+limit)};
 });
}
export function clippedPart(p){
 const pins=p.pins?.slice(0,10);
 if(!pins)return p;
 const end=(p.pinOffset||0)+pins.length;
 return {...p,pins,nextPinOffset:end<p.pinCount?end:null};
}
export function requireRemoval(id,a){
 valid(typeof id==='string'&&id.trim()&&a.confirmedId===id&&typeof a.backupRef==='string'&&a.backupRef.trim().length>0,
  '先说明影响，取得用户明确确认并核实可恢复备份。提交时传 confirmedId 和真实 backupRef');
}
export function protectExisting(job,action,a){
 if(!job?.preserveExisting||job.finished)return;
 const denied=['remove','edit_apply','undo_move','align_apply'].includes(action)||
   action==='edit'&&a.changes?.some(x=>['move','delete'].includes(x?.op))||
   action==='apply'&&job.preview?.moves?.some(m=>!job.newLayoutIds?.[job.preview.doc]?.includes(m.id));
 valid(!denied,'继续画图保护原件，禁止删改、移动、替换或重排。请复用原件补缺。');
}

const titleSpan=t=>Array.from(t).reduce((n,c)=>n+(c.codePointAt(0)>255?1:.62)*9,0);
export function frameRef(s,f){
 const frames=Array.isArray(s?.frames)?s.frames:[],ids=Array.isArray(s?.frameIds)?s.frameIds:[];
 const hit=[];
 for(let i=0;i<frames.length;i++){const r=frames[i];if(Array.isArray(r)&&r.length===4&&r.every((v,k)=>close(v,f.rect[k])))hit.push(i)}
 const rectId=hit.length===1&&ids[hit[0]]!=null?String(ids[hit[0]]):null;
 const labs=(s?.labels||[]).filter(l=>l&&l.kind==='TEXT'&&String(l.text||'').trim()===f.title&&close(l.x,f.tx)&&close(l.y,f.ty));
 const textId=labs.length===1&&labs[0].id!=null?String(labs[0].id):null;
 return {rectId,textId};
}
export function refitIssues(parts,frames){
 const out=[];if(!Array.isArray(parts)||!parts.length)return out;
 const titles=frames.map(f=>({title:f.title,box:[f.tx,f.ty,f.tx+titleSpan(f.title),f.ty+9]}));
 for(const p of parts){
  const ref=String(p.ref||p.id||'元件');
  let b=Array.isArray(p.bbox)&&p.bbox.length===4?p.bbox.map(Number):null;
  if(!b||!b.every(Number.isFinite)){
   const xs=[Number(p.x),...(p.pins||[]).map(k=>Number(k.x))].filter(Number.isFinite),ys=[Number(p.y),...(p.pins||[]).map(k=>Number(k.y))].filter(Number.isFinite);
   b=[Math.min(...xs)-10,Math.min(...ys)-10,Math.max(...xs)+10,Math.max(...ys)+10];
  }
  const host=frames.filter(f=>b[0]>=f.rect[0]&&b[1]>=f.rect[1]&&b[2]<=f.rect[2]&&b[3]<=f.rect[3]);
  if(!host.length){out.push(ref+' 超出新框架范围');continue}
  const pins=p.pins||[];
  const frame=host.find(f=>pins.every(k=>Number.isFinite(k.x)&&Number.isFinite(k.y)&&k.x>=f.rect[0]&&k.x<=f.rect[2]&&k.y>=f.rect[1]&&k.y<=f.rect[3]));
  if(!frame){out.push(ref+' 的引脚超出新框架');continue}
  const t=titles.find(x=>b[0]<x.box[2]+2&&b[2]>x.box[0]-2&&b[1]<x.box[3]+2&&b[3]>x.box[1]-2);
  if(t)out.push(ref+' 压住分区标题 '+t.title);
 }
 return out;
}
