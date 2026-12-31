import {readChapter} from './handbook.mjs';
// Local connector decisions. Never execute text returned by a search.
const lead=/引出|引脚引出|排针|排母|插针|针座|扩展口|扩展接口|调试口|下载口|编程口|预留.*(?:脚|端口)|break.?out|headers?|pin.?out|SWD|JTAG/i;
const negative=/不要|不需要|不用|不想|无须|无需|禁止|不加|不带|不留|取消|去掉|删除|[不别勿](?:再|去|额外)?(?:引|接|加|装|放|留|做|画|设|预留)|不允许|排除|省掉|去除|不应|不许|不必|没必要|without|\b(?:no|avoid|omit|exclude|do not|don't)\b/i;
const optional=/备用|调试用|空闲|多余|额外|扩展|预留|方便调试|最小系统|开发板参考|照搬/i;
function clauses763(s){
 return String(s||'').split(/[。；;，,\n！？]|但是|并且|同时|(?=不要|不需要|不加|无需|不引出|必须|需要加)/).map(x=>x.trim()).filter(x=>x&&!/(?:最小系统|参考图|示例图)(?:中|上|里)(?:自带|带有|有|包括|包含)|参考图中|开发板上|示例中|参考设计中|图上有|查找.*原理图|搜索.*原理图|照抄|比如.*(?:不要|不加)/.test(x));
}
export function omitted763(job,a,dev){
 if(job?.mode!=='new')return;
 const raw=job.userRequest762||job.scope||'',text=clauses763(raw),ref=String(a.designator||'').toUpperCase(),intent=String(a.intent||'');
 const att=dev?.attributes||{},body=[dev?.name,dev?.description,dev?.footprint?.name,att.Description,att['Manufacturer Part'],att.Footprint,att['封装'],att['描述']].filter(v=>typeof v==='string').join(' ');
 const connector=/^(?:J|P|CN|CON|XH|H|JP|HDR|JMP|PIN)\d/.test(ref);
 const header=/^(?:JP|HDR|JMP|PIN)\d/.test(ref)||/排针|排母|简牛|插针|针座|排插|pin[ _-]?(?:header|socket)|header[ _-]?(?:male|female|\d)|(?:^|[ _-])(?:HDR|PH2\.54|PZ2\.54|PinHD|CONN_0[12]X\d+)(?:[ _-]|\d|$)/i.test(body)||((connector||!/^(?:[URCLDQ]|IC)\d/.test(ref))&&/引出|预留|排针|扩展|调试口|下载口|break.?out|header|GPIO|IO口|未用脚|测试针|通用引脚|引脚接口/i.test(intent));
 const kinds=[
 ['引出排针',header,lead],
 ['按钮',/^(?:SW|KEY|BTN|K)\d/.test(ref)&&!/继电器|relay/i.test(body)||/按键|按钮|轻触|push.?button|tact.?switch|button switch/i.test(body+' '+intent),/按钮|按键|拨码开关|机械开关|轻触|按下|button|\bkey\b/i],
 ['测试点',/^TP\d/.test(ref)||/测试点|测试焊盘|test[ _-]?point/i.test(body+' '+intent),/测试点|测试焊盘|test[ _-]?point/i],
 ['指示灯',/^LED\d/.test(ref)||/指示灯|指示发光|状态灯|indicator led/i.test(intent+' '+body)||/^D\d/.test(ref)&&/\bLED\b|发光二极管/i.test(body),/指示灯|状态灯|发光|灯珠|照明|灯带|led|背光/i],
 ['接口',connector,/接口|插座|连接器|端子|供电|输入|输出|电池|充电|USB|TYPE.?C|串口|UART|插头|插拔|扩展|connector/i]
 ];
 for(const [feature,match,re] of kinds){
  if(!match)continue;
  const hits=text.filter(x=>re.test(x)),positive=hits.filter(x=>!negative.test(x));
  const veto=hits.some(x=>negative.test(x))&&!(feature==='接口'&&positive.length);
  const quote=String(a.requirement||'').trim();
  const powerPort=header&&quote.length>=2&&text.some(x=>!negative.test(x)&&x.includes(quote))&&/电源输入|供电输入|电源输出|输入端子|输出端子|电池接口/.test(quote)&&/供电|电源|电池/.test(intent)&&!/GPIO|扩展|备用|调试|空闲|闲置|预留|引出/i.test(intent);
  const excess=(header||connector)&&optional.test(intent)&&!positive.some(x=>/全部|所有|额外|备用|扩展|预留|空闲/.test(x));
  const onlyBus=header&&positive.every(x=>!/排针|排母|header|引出|break.?out/i.test(x))&&/GPIO|通用引脚|未用脚/i.test(intent);
  if(veto||excess||!powerPort&&(!positive.length||onlyBus))
   return {operationId:a.operationId,ref,feature,reason:veto?'用户明确排除该功能':excess?'未要求额外接口':'原始需求未包含该功能，资料不能新增功能'};
  return;
 }
}
export function guide763(a){
 const q=String(a.userRequest||a.scope||a.term||'');
 const items=['design762','fast-placement'],notes=['只按任务原文确定功能。逐件区分指定功能与必要外围。借鉴最小系统排版，不能扩大物料表。'];
 if(!a.mode||a.mode==='new')notes.push(minimum770,layout770);
 const links=[];
 const chip=q.match(/\besp32(?:[-_ ]?(s[23]|c[2356]|h2|p4))?/i)||q.match(/esp32(?:[-_ ]?(s[23]|c[2356]|h2|p4))?/i);
 if(chip){
  const model='esp32'+(chip[1]?'-'+chip[1].toLowerCase():'');
  links.push('https://docs.espressif.com/projects/esp-hardware-design-guidelines/zh_CN/latest/'+model+'/');
  items.push('engineering761');
  notes.push('先区分芯片、模组和开发板，核对型号对应的原厂指南。检查电源、去耦、使能、启动脚和天线净空。板内信号直接接负载。未要求时，不加开发板排针、下载/复位按钮和指示灯。');
 }
 if(a.layers===4||/四层|4层|4.layer/i.test(q)){items.push('four-layer');notes.push('回读叠层 ID，电源和地分别规划，内层先行，外层走完再填充。')}
 if(/\d\s*(mA|A\b|安)|大电流|电源|供电/i.test(q))notes.push('按实际供电与回流登记 powerPaths，检查最大负载、压降及过孔能力。');
 if(a.rfRequired===true)items.push('rf');
 const excerpts=[];
 for(const chapter of items){
  const rule=({design762:/实际任务原话|功能边界|上拉/, 'fast-placement':/同页|批量|items/,engineering761:/板边|天线本体/,'four-layer':/层序|实际顺序|内一/,rf:/阻抗|馈线/})[chapter];
  const line=readChapter(chapter).split(/\r?\n/).find(v=>v.length>17&&rule.test(v)&&!v.startsWith('#'));
  if(line)excerpts.push({chapter,rule:line.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').split('。').slice(0,3).join('。').slice(0,180)});
 }
 return {revision:770,chapters:items,excerpts,notes,official:links,excluded:clauses763(q).filter(x=>negative.test(x)).map(x=>x.slice(0,120)).slice(0,10)};
}
const valid=b=>Array.isArray(b)&&b.length===4&&b.every(Number.isFinite);
const expand=(b,n)=>[b[0]-n,b[1]-n,b[2]+n,b[3]+n];
const hit=(a,b)=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];
export function slots763(s,frames,job,items,params,allow){
 const busy=[],adjusted=[],pending=[];
 for(const p of s.parts||[]){
  const pins=(p.pins||[]).filter(k=>Number.isFinite(k.x)&&Number.isFinite(k.y));
  const xx=[p.x,...pins.map(k=>k.x)],yy=[p.y,...pins.map(k=>k.y)];
  const b=[Math.min(...xx),Math.min(...yy),Math.max(...xx),Math.max(...yy)];
  for(const box of [p.full39,p.bbox,b])if(valid(box))busy.push(expand(box,11));
 }
 for(const l of s.labels||[])if(valid(l.inkBox||l.bbox))busy.push(expand(l.inkBox||l.bbox,3));
 for(const f of frames)busy.push([f.tx-2,f.ty-2,f.tx+Array.from(f.title).length*9+3,f.ty+12]);
 for(const w of s.wires||[]){
  const pts=w.points||[[w.x1,w.y1],[w.x2,w.y2]];
  for(let i=1;i<pts.length;i++){
   if(!Array.isArray(pts[i-1])||!Array.isArray(pts[i]))continue;
   const [x,y]=pts[i-1],[u,v]=pts[i];const box=[Math.min(x,u),Math.min(y,v),Math.max(x,u),Math.max(y,v)];if(valid(box))busy.push(expand(box,4));
  }
 }
 const offsets=[];
 for(let i=-9;i<=9;i++)for(let j=-9;j<=9;j++)if(i*i+j*j<=81)offsets.push([20*i,20*j,Math.hypot(i,j)+(i&&j?.5:0)]);
 offsets.sort((u,v)=>u[2]-v[2]);
 const rect=(x,y)=>[x-30,y-30,x+30,y+30];
 const existing=new Set((s.parts||[]).map(p=>String(p.ref||'').toUpperCase()));
 const handled=allow&&job.mode==='new'&&items.some(p=>p.layoutGroup)?
  groupSlots770({items,frames,job,busy,rect,offsets,existing,adjusted}):new Set();
 for(let i=0;i<items.length;i++){
  if(handled.has(items[i]))continue;
  const p=items[i],{x,y}=p,old=job.placements?.[p.operationId];
  const f=frames.find(({rect:r})=>x>=r[0]+5&&x<=r[2]-5&&y>=r[1]+5&&y<=r[3]-5);
  const exists=existing.has(String(p.designator||'').toUpperCase());
  const movable=allow&&p.autoPosition!==false&&job.mode==='new'&&!old&&!exists&&f&&!(job.fixedRefs||[]).some(r=>r.toUpperCase()===String(p.designator||'').toUpperCase());
  if(old?.requested763?.[0]===x&&old.requested763[1]===y){p.x=old.x;p.y=old.y;p.requested763=[x,y]}
  if(!movable||!busy.some(b=>hit(rect(x,y),b)))busy.push(rect(p.x,p.y));
  else pending.push({p,i,x,y,r:f.rect});
 }
 for(const {p,i,x,y,r} of pending){
  const best=offsets.find(([dx,dy])=>{
   const b=rect(x+dx,y+dy);
   return b[0]>=r[0]+2&&b[1]>=r[1]+2&&b[2]<=r[2]-2&&b[3]<=r[3]-2&&!busy.some(q=>hit(b,q));
  });
  if(best){
   p.requested763=[x,y];p.x=x+best[0];p.y=y+best[1];
   adjusted.push({operationId:p.operationId,from:[x,y],to:[p.x,p.y]});
  }
  busy.push(rect(p.x,p.y));
 }
 for(let i=0;i<items.length;i++){params[i][1]=items[i].x;params[i][2]=items[i].y}
 return adjusted;
}

// Keep the electrical evidence and the visual reference separate.
export const minimum770='新画原理图先找嘉立创 EDA 中同型号、同封装、同形态的原生最小系统。区分裸芯片与模组，核对版本、实际符号引脚和原厂电气要求。看过匹配图再借鉴分区、相对位置和走线，禁止照搬选件或坐标。找不到或不匹配就用原厂典型应用，仍无合适图则按实脚分组，注明缺口。';
export const layout770='先放核心，再把必要的电源去耦、复位启动、时钟按实脚就近对齐。新增外设独立分区，短线直连，远端用同名标签，避开符号和文字。同框需保留相对位置的新件用相同 layoutGroup。保留原件和指定位置。';
export const lesson770='在 lesson 中写下已看清的核心、必要外围和相对位置，标明不适用的差异。网络按本板实际引脚重新核实。';
export function receipt770(result,args){
 if(!result?.batch||result.pass!==true||args?.detail==='full'||!Array.isArray(result.items)||result.items.length<2)return result;
 const items=result.items.map(p=>{
  // Preserve every detail for recoveries, anomalies, warnings and adopted originals.
  const o=p.observed;
  if(!p.placed||p.adopted||p.alreadyApplied||p.recovered||p.labelWarning||!o||o.angleConflict||o.poseStale||o.locked||!p.ref||!p.primitiveId)return p;
  return {operationId:p.operationId,ref:p.ref,primitiveId:p.primitiveId,placed:true};
 });
 return {...result,detail:'summary',items};
}

// Translate the requested geometry as one unit. Only a new, fully movable group
// in one frame is eligible. Never move anything on the existing canvas.
function groupSlots770({items,frames,job,busy,rect,offsets,existing,adjusted}){
 const groups=new Map(),handled=new Set();
 for(const p of items)if(p.layoutGroup){
  if(!groups.has(p.layoutGroup))groups.set(p.layoutGroup,[]);
  groups.get(p.layoutGroup).push(p);
 }
 const inFrame=(p,r)=>p.x>=r[0]+5&&p.x<=r[2]-5&&p.y>=r[1]+5&&p.y<=r[3]-5;
 for(const group of groups.values()){
  if(group.length<2)continue;
  const frame=frames.find(f=>group.every(p=>inFrame(p,f.rect)));
  const old=p=>job.placements?.[p.operationId];
  if(!frame||group.some(p=>p.autoPosition===false||!p.designator||old(p)||existing.has(p.designator.toUpperCase())||
     (job.fixedRefs||[]).some(r=>r.toUpperCase()===p.designator.toUpperCase())))continue;
  const boxes=group.map(p=>rect(p.x,p.y));
  if(boxes.some((b,i)=>boxes.slice(0,i).some(c=>hit(b,c))))continue;
  const others=items.filter(p=>!group.includes(p)).map(p=>{
   const prev=old(p);
   return prev?.requested763?.[0]===p.x&&prev.requested763[1]===p.y?rect(prev.x,prev.y):rect(p.x,p.y);
  });
  const r=frame.rect;
  const best=offsets.find(([dx,dy])=>group.every(p=>{
   const b=rect(p.x+dx,p.y+dy);
   return b[0]>=r[0]+2&&b[1]>=r[1]+2&&b[2]<=r[2]-2&&b[3]<=r[3]-2&&!busy.some(c=>hit(b,c))&&!others.some(c=>hit(b,c));
  }));
  if(!best)continue;
  const [dx,dy]=best;
  for(const p of group){
   if(dx||dy){
    p.requested763=[p.x,p.y];p.x+=dx;p.y+=dy;
    adjusted.push({operationId:p.operationId,from:p.requested763,to:[p.x,p.y],layoutGroup:p.layoutGroup});
   }
   handled.add(p);busy.push(rect(p.x,p.y));
  }
 }
 return handled;
}

