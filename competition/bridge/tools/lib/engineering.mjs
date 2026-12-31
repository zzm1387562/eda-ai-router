// Pure design checks. No EDA calls, edits, route generation, or network access here.
function need(ok,msg){if(!ok)throw Error(msg)}
const num=(x,k,lo=0,open=true)=>{need(Number.isFinite(x)&&(open?x>lo:x>=lo)&&Math.abs(x)<1e10,'请核对数值和单位 '+k);return x};
const str=(x,k,n=1,max=600)=>{need(typeof x==='string'&&x.trim().length>=n&&x.length<=max,'缺少有效字段 '+k);return x.trim()};
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const key=x=>{need(!['constructor','prototype','__proto__'].includes(x)&&x===str(x,'名称',1,120),'非法名称');return x};
export function calculate(a){
 const n=k=>num(a[k],k),z=k=>num(a[k],k,0,false),temp=k=>num(a[k],k,-273.15);
 const result=r=>{need(!Object.values(r).some(v=>typeof v==='number'&&!Number.isFinite(v)),'输入范围不适合计算');return {...r,scope:'仅对输入工况初筛，须核对额定值、容差、布局及实测条件'}};
 if(a.type==='i2c'){
  const low=(n('vMax')-z('volMax'))*1000/n('iolMa'),high=1000*n('riseNs')/(.8473*n('busPf'));
  need(low>0,'上拉电压须高于 VOL');need(Array.isArray(a.pulls)&&a.pulls.length,'列出同一电压域本线全部并联上拉');
  const eq=dir=>1/a.pulls.reduce((s,r)=>{const t=num(r.tolPct,'tolPct',0,false)/100;need(t<1,'检查阻值容差');return s+1/(num(r.ohm,'ohm')*(1+dir*t))},0);
  const min=eq(-1),max=eq(1);
  return result({rMinOhm:low,rMaxOhm:high,equivalentMinOhm:min,equivalentMaxOhm:max,feasible:low<=high,pass:min>=low&&max<=high});
 }
 if(a.type==='logic'){
  const high=z('vohMin')-z('vihMin'),low=z('vilMax')-z('volMax'),noise=z('noiseV');
  need(a.vihMin>a.vilMax&&a.vohMin>a.volMax,'检查输入门限与输出电平顺序');
  return result({highV:high,lowV:low,worstAfterNoiseV:Math.min(high,low)-noise,pass:Math.min(high,low)>noise});
 }
 if(a.type==='timing'){
  const edge=k=>num(a[k],k,-1e8);
  const start=edge('validLatestNs'),end=edge('changeEarliestNs'),early=edge('sampleEarlyNs'),late=edge('sampleLateNs');
  need(early<=late&&start<end,'各时刻须在同一时间轴，核对采样窗口');
  const setup=early-start-edge('setupNs')-z('guardNs'),hold=end-late-edge('holdNs')-a.guardNs;
  return result({setupMarginNs:setup,holdMarginNs:hold,pass:setup>0&&hold>0});
 }
 if(a.type==='rail'){
  const loads=a.loads;need(Array.isArray(loads)&&loads.length,'列出本工况同时工作的负载');const refs=new Set();
  const total=loads.reduce((s,r)=>{const id=str(r.id,'id');need(!refs.has(id),'负载重名 '+id);refs.add(id);return s+num(r.ma,id,0,false)},0);
  const left=n('availableMa')-total-z('reserveMa');return result({totalMa:total,remainingMa:left,pass:left>=0});
 }
 if(a.type==='ldo'){
  need(n('vinMax')>=n('vinMin')&&n('outMax')>=n('outMin'),'检查电压上下限');
  const margin=a.vinMin-z('dropPathV')-a.outMax-z('dropoutV');
  const w=((a.vinMax-a.outMin)*n('loadMa')+a.vinMax*z('gndMa'))/1000;
  need(a.vinMax>=a.outMin,'输入不足，线性稳压器不升压');
  const tj=temp('ambientC')+n('thetaJa')*w,head=temp('limitC')-tj;
  return result({regulationMarginV:margin,worstW:w,estimateC:tj,thermalMarginC:head,pass:margin>=0&&head>0&&a.loadMa<=n('ratedMa')});
 }
 throw Error('calc.type 取 rail、ldo、i2c、logic、timing。见 engineering 和 delivery');
}
export function mergeDraft(prior,a,pins){
 const doc=str(a.doc,'doc'),name=key(a.module),keys=new Set(pins.map(p=>p[0]));
 need(keys.size&&keys.size===pins.length,'引脚键缺失或重复，先核对当前页 pinmap');
 need(!prior||prior.doc===doc||a.restart===true,'草稿属于其他页，保留原页或明确 restart 新建本页草稿');
 const blocks=new Map((a.restart?[]:prior?.blocks||[]).map(b=>[b.module,b]));
 if(a.drop===true){need(blocks.delete(name),'没有该模块')}
 else{
  need(obj(a.nets)&&obj(a.nc??{})&&(Object.keys(a.nets).length||Object.keys(a.nc||{}).length),'nets 与 nc 按模块整体提交');
  blocks.set(name,{module:name,nets:a.nets,nc:a.nc??{}});
 }
 const used=new Map(),nets=Object.create(null),nc=Object.create(null),stale=[];
 for(const b of blocks.values()){
  const take=p=>{need(!used.has(p),'引脚重复 '+p+'，已属于 '+used.get(p));if(!keys.has(p)){need(name!==b.module,'pinmap 无此脚 '+p);stale.push([b.module,p])}used.set(p,b.module)};
  for(const [net,ps] of Object.entries(b.nets)){
   key(net);need(Array.isArray(ps)&&ps.length,'网络需有端点 '+net);
   for(const pin of ps){key(pin);take(pin);(nets[net]??=[]).push(pin)}
  }
  for(const [pin,why] of Object.entries(b.nc)){key(pin);take(pin);nc[pin]=str(why,'悬空依据 '+pin,4)}
 }
 const missing=[...keys].filter(k=>!used.has(k)),single=Object.keys(nets).filter(k=>nets[k].length<2);
 const ready=!missing.length&&!single.length&&!stale.length;
 return {draft:{doc,blocks:[...blocks.values()]},nets,nc,report:{doc,modules:[...blocks.keys()],missing,single,stale,ready,next:ready?'netplan 提交 doc、fromDraft:true 和 lessons':'netdraft 更正缺脚、单端网和已失效引脚'}};
}
function canonical(s){
 const u=new URL(str(s.url,'url',8,2000));need(u.protocol==='https:'&&!u.username&&!u.password,'引用原始 HTTPS 文档');
 const path=u.hostname.replace(/^www\./,'')+decodeURIComponent(u.pathname).replace(/\/+$/,'');
 return path.toLowerCase();
}
const domains=['process','power','io','clock','analog','rf','mechanical','other'];
export function decision(a){
 const id=key(a.id);need(/^[\p{L}\d_-]{1,48}$/u.test(id)&&domains.includes(a.domain),'检查 id 和 domain，见 engineering');
 need(Array.isArray(a.targets)&&a.targets.length&&a.targets.length<=100,'列出适用位号、网络或 BOARD');
 const targets=[...new Set(a.targets.map(key))];need(!targets.includes('BOARD')||a.domain==='process'||a.domain==='mechanical','电路决策请填真实网名或位号');
 const basis=str(a.choice,'choice',6),criterion=str(a.criterion,'criterion',6);
 need(Array.isArray(a.sources)&&a.sources.length>=2&&a.sources.length<=6,'每个决定需 2–6 份原始资料');
 const docs=new Set(),urls=new Set(),found=new Set();
 const sources=a.sources.map(s=>{
  const doc=str(s.doc,'文档编号',3,150),url=canonical(s),finding=str(s.finding,'摘录结论',6);
  const d=doc.toLowerCase().replace(/\s*(rev(?:ision)?\.?|v)\s*[\da-z.]+$/i,'').replace(/[^\p{L}\d]/gu,'');
  const f=finding.replace(/\s/g,'');need(d&&!docs.has(d)&&!urls.has(url)&&!found.has(f),'不重复计同文档、页码、链接参数或相同摘要');
  need(['manufacturer','standard','fabricator'].includes(s.kind),'来源限原厂、标准或板厂');
  docs.add(d);urls.add(url);found.add(f);
  return {url:s.url,doc,kind:s.kind,locator:str(s.locator,'章节/页码',2),finding};
 });
 const rec={id,domain:a.domain,targets,choice:basis,criterion,sources};
 if(a.domain==='process'){
  const p=a.process;need(targets.includes('BOARD')&&obj(p)&&Number.isInteger(p.layers)&&p.layers>=1&&p.layers<=64,'工艺需 BOARD、实际层数与规则');
  rec.process={layers:p.layers,stackup:str(p.stackup,'stackup',6)};
  for(const k of ['widthMil','clearanceMil','edgeMil','holeMil','ringMil'])rec.process[k]=num(p[k],k);
 }
 if(a.calc){const r=calculate(a.calc);need(r.pass,'计算未通过，请修正工况或设计 '+JSON.stringify(r));rec.calc={inputs:a.calc,results:r}}
 return rec;
}
export function preflight(records,action,a){
 const p=records?.find(x=>x.process)?.process;
 if(!p)return;
 if(['trace','tracecheck'].includes(action))for(const w of Array.isArray(a.segments)?a.segments:[a])need(num(w.width??a.width,'width')>=p.widthMil,'低于已登记最小线宽');
 if(action==='via')need(num(a.hole,'hole')>=p.holeMil&&(num(a.diameter,'diameter')-a.hole)/2+1e-7>=p.ringMil,'孔径或单边环宽低于工艺下限');
}
export function study(j,a){
 const f=j.sources[a.source-1],img=j.images?.[a.source];
 need(Number.isInteger(a.source)&&f?.kind==='pcb','source 必须是登记列表里 PCB 图的原序号，从 1 开始');
 const location=str(a.location,'图号及位置',4),observed=str(a.observed,'实际看到的布局与走线',8),application=str(a.application,'本板采用或舍弃原因',8);
 const norm=x=>x.replace(/\s/g,'');
 need(norm(observed)!==norm(f.lesson)&&!(j.studies||[]).some(x=>x.source!==a.source&&norm(x.observed)===norm(observed)),'请写该图独有的物理细节，不能复述摘要');
 const target=key(a.target);need(target!=='BOARD'&&application.includes(target),'填写本板真实位号或网名，并在 application 中提及');
 const v={kind:'pcb',source:a.source,figure:f.figure,url:f.url,location,observed,target,application};
 if(img){need(img.digest===a.digest,'用最新 figure 的 digest');v.digest=img.digest;v.proof='插件已取图，理解未验证'}
 else{need(a.external===true,'先用 figure，或按实际阅图工具登记 external、viewer');v.viewer=str(a.viewer,'实际阅图工具与页码',2);v.proof='外部阅读自报，未独立验证'}
 return v;
}
export function listWork(j){
 const ds=j.decisions||[],nets=[...new Set(Object.values(j.plan?.expected||{}).filter(Boolean))];
 const watch={power:/^(V(CC|DD|BAT|BUS|IN|OUT|DDA)|\+?\d+V\d*)/i,io:/(USB|^CC[12]$|SCL|SDA|CAN_|485|MIPI|SDIO|HDMI)/i,clock:/(XTAL|OSC_|CLK)/i,analog:/(ADC|VREF|DAC)/i,rf:/^(RF|ANT|GNSS)/i};
 const modules=j.draft?.blocks.map(b=>b.module)||[];
 const unread=(j.sources||[]).flatMap((f,i)=>f.kind==='pcb'&&!j.studies?.some(v=>v.source===i+1&&v.digest===j.images?.[i+1]?.digest)?[i+1]:[]);
 const missing=[];
 if(j.mode==='new'){
  if(!ds.some(d=>!['process','mechanical'].includes(d.domain)))missing.push('电路 decision');
  if(!ds.some(d=>d.process))missing.push('process');
 }
 const evidence=kind=>(j.sources||[]).flatMap((f,i)=>f.kind!==kind?[]:[{source:i+1,figure:f.figure,image:j.images?.[i+1]?{digest:j.images[i+1].digest,state:j.images[i+1].state||'fetched'}:null,recorded:kind==='schematic'?!!j.plan?.lessons?.some(l=>l.source===i+1&&(j.images?.[i+1]?l.digest===j.images[i+1].digest:true)):!!j.studies?.some(v=>v.source===i+1&&(j.images?.[i+1]?v.digest===j.images[i+1].digest:true))}]);
 return {modules,unread,missing,defaultLayers:j.targetLayers,evidence:{schematic:evidence('schematic'),pcb:evidence('pcb')},figureErrors:j.figureErrors||{},risks:Object.entries(watch).map(([domain,re])=>({domain,nets:nets.filter(n=>re.test(n)&&!ds.some(d=>d.domain!=='process'&&d.targets.includes(n)))})).filter(x=>x.nets.length),required:j.mode==='new'?['process']:[],decisions:ds.map(d=>[d.id,d.domain,d.targets]),next:!j.sources?'references':!j.plan&&j.mode==='new'?'pinmap → netdraft → netplan':!ds.length||missing.length?'decision':unread.length?'study':!j.layout?'检查原理图和布局':'核对工艺、风险提示和每项 proofs，按 status 继续',notice:'按网名提示，不推断协议。核对实际电路，遗漏的约束自行补登记'};
}
export function gate(j,phase){
 const w=listWork(j);
 if(j.mode==='new'){
  need(!w.missing.includes('电路 decision'),'先登记含两份权威原文的电路 decision，见 engineering');
  const critical=w.risks.flatMap(r=>r.nets).filter(n=>/^(VCC|VDD|VDDA|VBAT|VBUS|VIN|VOUT|\+?\d+V\d*|(?:I2C\d*_)?(?:SCL|SDA)|USB_(?:D[PM+-]|CC[12])|CC[12]|OSC_(IN|OUT)|XTAL[12]|VREF)$/i.test(n)&&!j.decisions.some(d=>d.domain!=='process'&&d.targets.includes(n)));
  need(!critical.length,'查实际电路，用 decision 的 targets 覆盖关键网 '+critical.join('、')+'。共用判据可合并，非预期功能按实际说明');
  if(phase==='schematic')return;
  need(!w.missing.includes('process'),'先用 decision 登记目标工艺 process（layers 省略时采用设置中的板层数 '+(j.targetLayers??2)+'），详见 engineering');
 }
 if(phase==='review'||j.mode==='new')need(!w.unread.length,'先读 PCB 图并用 study 记录来源序号 '+w.unread.join('、')+'，见 engineering');
}
export function assess(j,s,proofs){
 gate(j,'review');
 const ds=j.decisions||[];
 need(proofs&&typeof proofs==='object'&&!Array.isArray(proofs),'proofs 必须是 {决策ID:"证据字符串"} 映射（不是数组，也不是嵌套对象）；本任务决策ID: '+ds.map(d=>d.id).join('、'));
 need((j.mode==='rework'||ds.length)&&(j.mode!=='new'||ds.some(d=>d.process)),'先用 decision 登记设计依据，新板必须有 process，详见 engineering');
 need(s.mode==='pcb'&&s.document?.uuid===j.layout,'先打开本任务 PCB，核对 UUID');
 const live=new Set(['BOARD',...s.parts.map(p=>p.ref),...s.parts.flatMap(p=>(p.pins||[]).map(k=>k.net)).filter(Boolean),...s.wires.map(w=>w.net).filter(Boolean)]);
 const errors=[],seen=new Set(),evidence=Object.create(null);
 for(const v of j.studies||[])if(!live.has(v.target))errors.push('第 '+v.source+' 张图对应的目标不存在，请更新 study');
 for(const [i,f] of (j.sources||[]).entries())if(f.kind==='schematic'&&j.plan?.doc&&j.images?.[i+1])need(j.plan.lessons?.some(l=>l.source===i+1&&l.digest===j.images[i+1].digest),'原理图参考已变，重新核对 netplan');
 for(const d of ds){
  for(const t of d.targets)if(!live.has(t))errors.push('失效目标 '+t+'，更新 decision '+d.id);
  const p=proofs?.[d.id];need(typeof p==='string'&&p.trim().length>=10&&!seen.has(p.trim())&&d.targets.some(t=>p.includes(t))&&p!==d.criterion,'proofs.'+d.id+' 请写目标名、检查方法、实际结果和判定，禁止复制判据');
  seen.add(p.trim());evidence[d.id]=str(p,'proofs',10,1200);
  const f=d.process;if(!f)continue;
  if(new Set(s.active).size!==f.layers)errors.push('启用铜层数与工艺不符');
  for(const k of ['clearanceMil','edgeMil'])if(!(j.quality?.[k]>=f[k]))errors.push('重新 preview/apply 核对 '+k);
  for(const w of s.wires)if(!(Number.isFinite(w.width)&&w.width+1e-7>=f.widthMil))errors.push('线宽 '+w.id);
  for(const v of s.vias)if(!(Number.isFinite(v.hole)&&Number.isFinite(v.diameter)&&v.hole+1e-7>=f.holeMil&&(v.diameter-v.hole)/2+1e-7>=f.ringMil))errors.push('孔径/环宽 '+v.id);
 }
 need(!errors.length,'工程复查失败 '+errors.slice(0,16).join('、'));
 return {evidence,checked:{lines:s.wires.length,vias:s.vias.length,layers:s.active.length},scope:'核对目标、声明规则、线宽、孔和铜层。资料内容、实物叠层、阻抗、热及装配需独立验证'};
}
