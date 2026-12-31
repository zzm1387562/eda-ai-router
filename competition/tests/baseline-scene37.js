const sceneStash82=new Map();
function sceneFilter82(s,a={}){
 if(!s||typeof s!=='object')return s;
 const detail=a.detail??(a.summary===true?'summary':'full');
 const inc=Array.isArray(a.include)&&a.include.length?new Set(a.include):null;
 const bbox=Array.isArray(a.bbox)&&a.bbox.length===4&&a.bbox.every(Number.isFinite)?a.bbox:null;
 const inBox=(x,y,p=0)=>!bbox||(x>=bbox[0]-p&&x<=bbox[2]+p&&y>=bbox[1]-p&&y<=bbox[3]+p);
 const segBox=w=>!bbox||(Math.max(w.x1,w.x2)>=bbox[0]&&Math.min(w.x1,w.x2)<=bbox[2]&&Math.max(w.y1,w.y2)>=bbox[1]&&Math.min(w.y1,w.y2)<=bbox[3]);
 const ref=a.ref?String(a.ref).toUpperCase():null;
 const parts=(s.parts||[]).filter(p=>(!ref||String(p.ref||'').toUpperCase()===ref)&&(bbox?inBox(p.x,p.y,50):true));
 let partBox=null;
 if(ref&&parts.length){
  const xs=[],ys=[];for(const p of parts){xs.push(p.x,...(p.pins||[]).map(k=>k.x));ys.push(p.y,...(p.pins||[]).map(k=>k.y))}
  partBox=[Math.min(...xs)-120,Math.min(...ys)-120,Math.max(...xs)+120,Math.max(...ys)+120];
 }
 const nearRef=w=>!ref||!!partBox&&(Math.max(w.x1,w.x2)>=partBox[0]&&Math.min(w.x1,w.x2)<=partBox[2]&&Math.max(w.y1,w.y2)>=partBox[1]&&Math.min(w.y1,w.y2)<=partBox[3]);
 const wires=(s.wires||[]).filter(w=>(!a.net||w.net===a.net)&&(a.layer===undefined||w.layer===a.layer)&&segBox(w)&&nearRef(w));
 const vias=(s.vias||[]).filter(v=>(!a.net||v.net===a.net)&&(!bbox||inBox(v.x,v.y)));
 const pours=(s.pours||[]).filter(p=>(!a.net||p.net===a.net)&&(a.layer===undefined||p.layer===a.layer));
 const freePads=(s.freePads||[]).filter(p=>(!a.net||p.net===a.net)&&(a.layer===undefined||p.layer===a.layer||p.layer===12)&&(!bbox||inBox(p.x,p.y)));
 const labels=(s.labels||[]).filter(l=>(!ref||String(l.text||'').toUpperCase().includes(ref))&&(!bbox||inBox(l.x,l.y,20)));
 let diff=null;
 if(a.diff===true||a.since===true){
  const key=s.document?.uuid||'current',prev=sceneStash82.get(key);
  if(prev){
   const rows={};
   for(const k of ['parts','wires','vias','pours','freePads']){
    const A=new Map((prev[k]||[]).map(x=>[x.id,x])),B=new Map((s[k]||[]).map(x=>[x.id,x]));
    const added=[],removed=[],changed=[];
    for(const [id,v] of B){if(!A.has(id))added.push(id);else if(JSON.stringify(A.get(id))!==JSON.stringify(v))changed.push(id)}
    for(const id of A.keys())if(!B.has(id))removed.push(id);
    if(added.length||removed.length||changed.length)rows[k]={added:added.slice(0,60),removed:removed.slice(0,60),changed:changed.slice(0,60),counts:{added:added.length,removed:removed.length,changed:changed.length}};
   }
   diff={from:prev.at,changes:rows};
  }else diff={from:null,notice:'已记录当前文档基线；再次调用 diff:true 返回增减变化'};
  sceneStash82.set(s.document?.uuid||'current',{at:new Date().toISOString(),parts:s.parts||[],wires:s.wires||[],vias:s.vias||[],pours:s.pours||[],freePads:s.freePads||[]});
 }
 if(detail==='summary'){
  const padCount=(s.parts||[]).reduce((n,p)=>n+(p.pins?.length||0),0);
  const out={...s,summary:true,counts:{parts:(s.parts||[]).length,wires:(s.wires||[]).length,vias:(s.vias||[]).length,pours:(s.pours||[]).length,pads:padCount+(s.freePads||[]).length,labels:(s.labels||[]).length,silkLines:(s.silk?.lines||[]).length,silkTexts:(s.silk?.texts||[]).length}};
  out.parts=parts.map(p=>({id:p.id,ref:p.ref,x:p.x,y:p.y,rotation:p.rotation,layer:p.layer,locked:!!p.locked}));
  for(const [key,rows] of Object.entries({wires,vias,pours,freePads,labels,frames:s.frames,silk:s.silk})){
   if(inc?.has(key))out[key]=rows;else delete out[key];
  }
  if(diff)out.diff=diff;
  if(inc)for(const k of ['parts','outline','board'])if(!inc.has(k))delete out[k];
  return limitScene(out);
 }
 const out={...s,parts:pagedParts(parts,a,detail,inc),wires,vias,pours,freePads,labels};
 if(diff)out.diff=diff;
 if(inc){for(const k of ['parts','wires','vias','pours','freePads','labels','frames','outline','board','silk'])if(!inc.has(k))delete out[k]}
 return limitScene(out);
}
function limitScene(out){
 const limit=36000, size=()=>JSON.stringify(out).length, originalChars=size();
 if(originalChars<=limit)return out;
 out.truncated={originalChars,limit,how:'结果已裁剪。按 include、ref、net、layer、bbox 缩小范围；大件按 pinOffset、pinLimit 分段读取，核实 pinCount。'};
 if(!out.summary&&out.parts)out.parts=out.parts.slice(0,24).map(clippedPart);
 if(out.silk)out.silk={lines:(out.silk.lines||[]).slice(0,80),texts:(out.silk.texts||[]).slice(0,40)};
 const keys=['parts','wires','vias','pours','freePads','labels','frames'];
 while(size()>limit){
  const k=keys.filter(k=>out[k]?.length).sort((a,b)=>out[b].length-out[a].length)[0];
  if(!k)break;
  out[k]=out[k].slice(0,Math.floor(out[k].length/2));
 }
 // Never truncate the evidence for an unresolved write.
 for(const k of ['silk','outline','paper','diff'])if(size()>limit)delete out[k];
 return out;
}

function url(s){}
