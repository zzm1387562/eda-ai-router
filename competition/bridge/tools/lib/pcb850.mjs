// Read-only heuristics. Only the editor can clear a proposed placement or path.
const ok=(x,s)=>{if(!x)throw Error(s)};
const finite=Number.isFinite,round=n=>Math.round(n*1000)/1000;
const box=b=>Array.isArray(b)&&b.length===4&&b.every(finite)&&b[0]<b[2]&&b[1]<b[3];
const span=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const angle=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
function links(s,moves,job){
 const loc=new Map(moves.map(p=>[p.id,p])),nets=new Map();
 for(const p of s.parts){
  const v=loc.get(p.id)||p;
  for(const k of p.pins||[]){
   if(!k.net||/^(?:GND|VSS|NC|N\/C)$/i.test(k.net))continue;
   if(!nets.has(k.net))nets.set(k.net,new Map());
   nets.get(k.net).set(p.id,v);
  }
 }
 return [...nets].filter(([,points])=>points.size>=2&&points.size<=16).map(([net,points])=>({
  net,points:[...points.values()],weight:job.netRules?.[net]?.priority<=2||/^(XTAL|USB|OSC|CLK|RF|VDD|VCC)/i.test(net)?3:1}));
}
export function wireScore850(s,moves,job){
 const nets=links(s,moves,job),lines=[];
 let hpwl=0,crossings=0;
 for(const {points,weight} of nets){
  const x=points.map(p=>p.x),y=points.map(p=>p.y);
  hpwl+=weight*(Math.max(...x)-Math.min(...x)+Math.max(...y)-Math.min(...y));
  if(points.length===2&&lines.length<256){
   const [a,b]=points;
   for(const [c,d] of lines)if(angle(a,b,c)*angle(a,b,d)<0&&angle(c,d,a)*angle(c,d,b)<0)crossings++;
   lines.push(points);
  }
 }
 return {nets:nets.length,weightedSpan:round(hpwl),crossings,cost:round(hpwl+80*crossings)};
}
export function alternatives850(s,moves,job,quality){
 if(job.mode!=='new'||job.preserveExisting||s.truncated||!box(s.outline?.boundsMil)||s.wires?.length||s.vias?.length||!moves.length||moves.length>128)return [];
 const by=new Map(s.parts.map(p=>[p.id,p])),fixed=new Set((job.fixedRefs||[]).map(x=>x.toUpperCase()));
 const [x1,y1,x2,y2]=s.outline.boundsMil,edge=quality.edgeMil||8;
 const movable=m=>{
  const p=by.get(m.id);return p&&!p.locked&&!fixed.has(p.ref.toUpperCase())&&!quality.ports?.[p.ref]&&!/^(J|P|CN|CON|SW|KEY|ANT|MH|USB|BT|LED)\d/i.test(p.ref)&&!quality.zones?.[p.ref]&&
    !quality.caps?.[p.ref]&&p.pins?.length&&[m.x,m.y,m.rotation].every(finite);
 };
 if(new Set(moves.map(m=>m?.id)).size!==moves.length||moves.some(m=>!by.has(m?.id)||![m.x,m.y,m.rotation].every(finite)))return [];
 const out=[];
 for(const factor of [.3,.62]){
  const seed=moves.map(m=>({...m})),edges=links(s,seed,job);
  let changed=false;
  for(const m of seed){
   if(!movable(m))continue;
   const near=[];
   for(const link of edges)if(link.points.includes(m))for(const k of link.points)if(k!==m)near.push({p:k,w:link.weight/(link.points.length-1)});
   const w=near.reduce((t,p)=>t+p.w,0);if(!w)continue;
   const center=key=>near.reduce((t,k)=>t+k.p[key]*k.w,0)/w;
   const tx=center('x'),ty=center('y'),d=Math.max(1,Math.hypot(tx-m.x,ty-m.y)),t=Math.min(factor,180/d);
   const x=5*Math.round((m.x+(tx-m.x)*t)/5),y=5*Math.round((m.y+(ty-m.y)*t)/5);
   if(x<x1+edge||x>x2-edge||y<y1+edge||y>y2-edge||near.some(v=>Math.hypot(v.p.x-x,v.p.y-y)<40))continue;
   const cost=(x,y)=>near.reduce((a,b)=>a+b.w*Math.hypot(x-b.p.x,y-b.p.y),0);
   if(cost(x,y)+1<cost(m.x,m.y)){m.x=x;m.y=y;changed=true}
  }
  if(changed&&wireScore850(s,seed,job).cost<wireScore850(s,moves,job).cost)out.push(seed);
 }
 return out;
}
class Heap{
 data=[];
 push(n){const q=this.data;let i=q.length;q.push(n);while(i){const p=(i-1)>>1;if(q[p].f<=n.f)break;q[i]=q[p];i=p}q[i]=n}
 pop(){const q=this.data,a=q[0],n=q.pop();if(q.length){let i=0;while(i*2+1<q.length){let c=i*2+1;if(c+1<q.length&&q[c+1].f<q[c].f)c++;if(q[c].f>=n.f)break;q[i]=q[c];i=c}q[i]=n}return a}
}
const dirs=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
function overlaps(a,b,r){
 let lo=0,hi=1;
 for(const [k,i] of [['x',0],['y',1]]){
  const d=b[k]-a[k];
  if(!d){if(a[k]<r[i]||a[k]>r[i+2])return false;continue}
  const v=(r[i]-a[k])/d,w=(r[i+2]-a[k])/d;
  lo=Math.max(lo,Math.min(v,w));hi=Math.min(hi,Math.max(v,w));if(lo>hi)return false;
 }
 return true;
}
function obstacles(s,net,layer,gap){
 const blocks=[];
 const add=(x1,y1,x2,y2,g=0)=>{
  ok([x1,y1,x2,y2,g].every(finite)&&g>=0,'障碍物坐标缺失，改用局部预检');
  const d=g+gap;blocks.push([Math.min(x1,x2)-d,Math.min(y1,y2)-d,Math.max(x1,x2)+d,Math.max(y1,y2)+d]);
 };
 const pad=p=>{
  if(p.net===net)return;
  const w=p.width??p.diameter,h=p.height??p.diameter;
  ok(w>0&&h>0,'缺少焊盘尺寸，先查实际占位');
  add(p.x,p.y,p.x,p.y,Math.hypot(w,h)/2);
 };
 for(const p of s.parts)for(const pin of p.pins||[])pad(pin);
 for(const pin of [...s.freePads||[],...s.vias||[]])pad(pin);
 for(const w of s.wires||[])if(w.net!==net&&w.layer===layer)add(w.x1,w.y1,w.x2,w.y2,w.width/2);
 for(const r of [...s.regions||[],...s.rf38?.zones||[]]){
  const b=r.boundsMil||r.bbox||r.rect;
  if(box(b))add(...b);
 }
 return blocks;
}
export function detour850(s,a,limits){
 const {net,layer,width,detour}=a;
 ok(!s.truncated&&s.mode==='pcb'&&[1,2].includes(layer)&&s.active?.includes(layer)&&box(s.outline?.boundsMil)&&finite(width)&&width>0,'需要完整 PCB、板框、启用的外层及线宽');
 const pts=s.parts.flatMap(p=>(p.pins||[]).map(k=>({...k,ref:p.ref,key:p.ref+'.'+k.number})));
 const endpoint=key=>{
  const hits=pts.filter(k=>k.key===key&&k.net===net);
  ok(hits.length===1&&finite(hits[0].x)&&finite(hits[0].y),'两端必须是本网络唯一实测焊盘 '+key);
  return hits[0];
 };
 const src=endpoint(detour.from),dst=endpoint(detour.to);
 ok(span(src,dst)>0,'起终点重合');
 const pitch=detour.pitchMil??10;
 ok(finite(pitch)&&pitch>=2&&pitch<=50,'pitchMil 应为 2–50');
 const blocks=obstacles(s,net,layer,(limits.clearanceMil??5)+width/2+.01);
 const [l,b,r,t]=s.outline.boundsMil,margin=(limits.edgeMil??8)+width/2;
 const valid=p=>p.x>=l+margin&&p.x<=r-margin&&p.y>=b+margin&&p.y<=t-margin;
 ok(valid(src)&&valid(dst),'端点靠近板边，另行预检');
 const clear=(u,v)=>valid(v)&&!blocks.some(q=>overlaps(u,v,q));
 const queue=new Heap(),best=new Map();
 const start={x:src.x,y:src.y,i:0,j:0,dir:-1,g:0,f:span(src,dst)};
 queue.push(start);
 let node,tail=[],expanded=0;
 const deadline=performance.now()+550;
 while(queue.data.length&&expanded<20000&&performance.now()<deadline){
  const n=queue.pop();if(n.g>best.get(n.key))continue;
  expanded++;
  const dx=dst.x-n.x,dy=dst.y-n.y,m=Math.min(Math.abs(dx),Math.abs(dy));
  if(span(n,dst)<=pitch*2){
   const corners=[{x:n.x+Math.sign(dx)*m,y:n.y+Math.sign(dy)*m},{x:dst.x-Math.sign(dx)*m,y:dst.y-Math.sign(dy)*m}];
   const c=corners.find(q=>clear(n,q)&&clear(q,dst));
   if(c){node=n;tail=[c,dst];break}
  }
  for(let d=0;d<8;d++){
   const delta=Math.abs(n.dir-d),bend=n.dir<0?0:Math.min(delta,8-delta);
   if(bend>2)continue;
   const i=n.i+dirs[d][0],j=n.j+dirs[d][1],x=src.x+pitch*i,y=src.y+pitch*j;
   const g=n.g+pitch*((d%2?Math.SQRT2:1)+bend*bend*.72),key=i+','+j+','+d;
   if(g>=(best.get(key)??Infinity)||!clear(n,{x,y}))continue;
   best.set(key,g);queue.push({i,j,x,y,dir:d,g,f:g+Math.hypot(dst.x-x,dst.y-y),prev:n,key});
  }
 }
 ok(node,'当前外层未找到候选，保留旧线，缩小范围或复核换层与回流');
 const raw=[];for(let n=node;n;n=n.prev)raw.push(n);
 const path=[];
 for(const p of [...raw.reverse(),...tail]){
  const v=path.at(-1),u=path.at(-2);if(v&&span(p,v)<1e-7)continue;
  if(u&&Math.abs(angle(u,v,p))<1e-6&&(v.x-u.x)*(p.x-v.x)+(v.y-u.y)*(p.y-v.y)>0)path.pop();
  path.push({x:p.x,y:p.y});
 }
 const segments=path.slice(1).map((p,i)=>({x1:path[i].x,y1:path[i].y,x2:p.x,y2:p.y,layer,width}));
 ok(segments.length<=120,'候选过长，缩小范围');
 return {segments,expanded,lengthMil:round(segments.reduce((t,p)=>t+Math.hypot(p.x1-p.x2,p.y1-p.y2),0))};
}
export function routeCost850(plan){
 let length=0,bends=0,layerChanges=0,turnbacks=0,last;
 for(const p of plan.segments||[]){
  const dx=p.x2-p.x1,dy=p.y2-p.y1;
  if(![dx,dy].every(finite))return null;
  length+=Math.hypot(dx,dy);
  if(last&&last.x2===p.x1&&last.y2===p.y1){
   if(last.layer!==p.layer)layerChanges++;
   else{
    if(Math.abs(last.dx*dy-last.dy*dx)>1e-6)bends++;
    if(last.dx*dx+last.dy*dy<=0)turnbacks++;
   }
  }
  last={...p,dx,dy};
 }
 return {lengthMil:round(length),bends,layerChanges,turnbacks,cost:round(length+12*bends+70*layerChanges+40*turnbacks)};
}
