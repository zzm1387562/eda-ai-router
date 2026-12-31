import {embeddedChapter,policy} from './plugin.mjs';

const chapters = new Map([
 ['pilot850','local850'],
 ['recovery761','references/recovery761.md'],['engineering761','references/engineering761.md'],
 ['design762','references/design762.md'],
 ['parallel','references/parallel.md'],
 ['four-layer','references/four-layer.md'],
 ['teardrop','references/teardrop.md'],
 ['rf','references/rf.md'],
 ['routing45','references/routing45.md'],
 ['fast-placement','references/fast-placement.md'],
 ['routing-detail','references/routing-detail.md'],
 ['layout-detail','references/layout-detail.md'],
 ['pcb-detail','references/pcb-detail.md'],
 ['workflow-detail','references/workflow-detail.md'],
 ['cli','references/cli42.md'],
 ['regions','references/regions.md'],
 ['api','references/api42.md'],
 ['coordinate-rules','references/coordinate-rules.md'],
 ['circuit-check','references/circuit-check.md'],
 ['continue-drawing','references/continue-drawing.md'],
 ['delivery','references/delivery.md'],
 ['engineering','references/engineering.md'],
 ['evidence','references/evidence.md'],
 ['rework','references/rework.md'],
 ['schematic','references/schematic.md'],
 ['style','references/style.md'],
 ['workflow', 'SKILL.md'],
 ['layout', 'references/layout-rules.md'],
 ['routing', 'references/routing.md'],
 ['pcb', 'references/pcb-editing.md'],
 ['diagnostics', 'references/api-gotchas.md'],
]);
export {guidance} from './plugin.mjs';
export function skillTags(){return Array.isArray(policy?.skillTags)?policy.skillTags:[];}
export function skillIndex(){return skillTags().map(s=>({id:s.id,chapter:s.chapter,tags:s.tags,summary:s.summary}));}
export function handbookMatch(args={}){
 const raw=Array.isArray(args.tags)?args.tags:args.tag?[args.tag]:args.q?[args.q]:[];
 const terms=raw.map(x=>String(x||'').trim()).filter(Boolean);
 if(!terms.length)return null;
 const radio=terms.some(q=>!/(无需|不需要|不要|不涉及|不做|无|非)(?:做|处理)?\s*(?:射频|天线|RF)/i.test(q)&&/(射频|天线|\brf\b|馈线|antenna)/i.test(q));
 const scored=skillTags().filter(t=>t.chapter!=='rf'||radio).map(s=>{const tags=(s.tags||[]).map(x=>String(x).toLowerCase()),hay=[s.id,...tags,s.summary||''].join(' ').toLowerCase();let score=0;for(const t of terms){const q=t.toLowerCase();if(tags.includes(q))score+=10;else if(tags.some(x=>x.includes(q)||q.includes(x)))score+=6;else if(hay.includes(q))score+=2;}return {id:s.id,chapter:s.chapter,tags:s.tags,summary:s.summary,score};}).filter(s=>s.score>0).sort((a,b)=>b.score-a.score);
 if(!scored.length)return {matched:[],note:'没有匹配的标签；调用 eda_handbook() 查看标签索引或换关键词'};
 const exact=terms.length===1&&scored.find(s=>s.chapter===terms[0]||s.tags.includes(terms[0]));
 const best=exact||scored[0];
 return {matched:scored.slice(0,5),chapter:best.chapter,text:readChapter(best.chapter),usage:'已按标签返回最佳章节全文；需要其它章时传 chapter'};
}
export const handbookTool = {
 name: 'eda_handbook',
 description:'按需选章。0.85 功能、分组布局、局部换型、复查及诊断查 pilot850。四层板用 four-layer，直角优化用 routing45，泪滴用 teardrop，摆放慢用 fast-placement，仅明确射频时用 rf。官方命令行选 cli，取消禁止铺铜选 regions，官方接口按 chapter:api、q:类名或关键字、offset:起始条数检索。坐标优先、先框后件、少标签和元件保护用 coordinate-rules。检查电路用 circuit-check，续画用 continue-drawing。按标签取内置画板技能，不整本读。无参数返回 skills 标签索引；传 tags:["线宽","规则"]、q 或 chapter 取匹配章节。delivery 连续恢复、engineering 电路/工艺/决策/复查字段、evidence 来源依据、schematic 原理图先画框后放件与多页/评分、style 排版与整洁、layout 布局、pcb 板层/导入/装配、routing 布线/线宽/等长/差分/覆铜、rework 按原方案改与返工、diagnostics 排错恢复。',
 inputSchema: {type:'object', properties:{chapter:{type:'string',enum:[...chapters.keys()]},tags:{type:'array',items:{type:'string'},maxItems:6},q:{type:'string'},offset:{type:'integer',minimum:0}}, additionalProperties:false},
};
export function readChapter(chapter='workflow') {
 if(chapter==='pilot850')return "# 0.85 的设计操作\n\n以下均为 eda_design 的 action。保持原对话的 workspaceId。新功能只使用当前绑定的资料、快照和原有写入通道。严禁重放未决写入、越权改件或将候选当作已验收结果。\n\n1. brief 按原话分出功能、约束、明确排除和参考资料。涉及复合否定时回看原文。journey 返回进度及后续动作，details.detail 设 full 可查询任务记忆。只做当前工程相关步骤。图纸不明时先核实绑定和未决操作。\n2. 原理图先查同芯片、同封装、同形态的嘉立创 EDA 原生最小系统。核对原图、实际符号、原厂电气资料和用户需求。找不到匹配来源时按原厂典型应用和实脚排版，如实说明。不可凭资料新增无关功能。\n3. schframe 后用 schLayout。传 doc 和 groups，每组含 id、分区标题 frame、可选 anchor 及 items。每件传 operationId、part、designator、intent、完整占位 size:[宽,高] 和可选旋转参数。已核实参考图时全组传 offset:[相对X,相对Y]，否则首件居中，其余可写 side 为 left/right/up/down。结果只含候选坐标，核实后交 eda_place_component，固定件另行处理。没有空位就改分区，不得覆盖旧件。\n4. netplan 可带 pinSpecs 数组，逐项包含 pin、role、source，可选 net、required、minV、maxV、voh、vol、vih、vil、footprint、actualFootprint、pullup。role 取 out、in、openDrain、supply、load、passive 或 io。电压统一为 V。仅用可靠数据，不能臆造。pinReview 传 doc 和 pinSpecs 可单独对照当前计划和实脚，未知项必须复核。netcheck 可用 focus 传引脚键列表优先显示局部异常，保留全局检查。\n5. 新板 preview 在已有 moves 基础上传 optimize:true 生成备选，仍按实测质量择优。预估跨度与飞线交叉只用来打破同分。已有布线、固定件、原工程续画不自动改动。一次 apply 后回读验证。\n6. 优先 tracecheck complete:true。普通网络受阻时 tracecheck 可以传 doc、net、外层 layer 和 detour:{from:\"U1.3\",to:\"R1.1\",pitchMil:10}。本地搜索后经过原预检，仅当 safe 为真才返回 trace 参数。受控网络按实际叠层专门处理。预检失败不得照写。boardReport 传 doc 查看实铜、电源域、线宽、过孔、差分和物料摘要。四层板手动指定实际主供电和外层用途。\n7. 局部变更先用 impact 传 doc、refs，换型可传 pinMap 数组，每项含 from、to、function、source。核对原脚、目标脚、关联网络及未知项，预览和写入仍经原有工具。禁止自动替换或删除。共用电源不等于允许整网重布。\n8. finish 带五项 checks 与 proofs，自动执行两轮完整回读。两轮须同图同网表，出现错误停下核实。手动完成一轮 review 后可由 finish 补齐第二轮。不得为提分反复修改合格区域。只有最终回执表示软件验收完成，未验证的制造、装配、上电结论单独标注。\n\n9. pipeline 传 doc、stage 进行联合预检。wiring 预演整页接线，schematic 对照网络及原理图质量，routing 按已有规则预演走线，pcb 集中返回飞线、DRC、实铜、差分和物料诊断。任一阶段只预演，不写图。\n";
 const file = chapters.get(chapter);
 if (!file) throw Error('请选择 four-layer、routing45、teardrop、rf、fast-placement、cli、api、regions、coordinate-rules、circuit-check、continue-drawing、delivery、engineering、evidence、rework、schematic、style、workflow、layout、routing、pcb 或 diagnostics');
 const content = embeddedChapter(file);
 return content.replace('、reviews，','，').replace(/复查轮数/g,'固定两轮复查').replace('参考图和固定两轮复查省略时自动采用设置','参考图数量按设置，交付固定复查两轮').replace('复查次数交给用户','复查安排交给用户').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
}


// Commands select only the relevant sections. Checks always use a read-only snapshot.
export function featurePrompt(mode,pcb=false,read=readChapter){
 const keys=Object.hasOwn(policy.features,mode)&&policy.features[mode];
 if(!Array.isArray(keys))throw Error('没有此功能的技能索引');
 return keys.map(key=>{
  const content=read(key);
  if(key!=='coordinate-rules')return content;
  const sections=content.split(/\n(?=## )/);
  const allowed=new Set(['坐标与完整性','元件保护','验收',...(pcb?['PCB 增量工作']:['原理图分区与放件','原理图接线与标签'])]);
  const picked=sections.filter(x=>allowed.has(x.split('\n')[0].slice(3)));
  if(picked.length!==allowed.size)throw Error('续画技能索引不完整，未开始写入');
  return [sections[0],...picked].join('\n');
 }).join('\n\n');
}


let reference42;
export function apiLookup42(q='',offset=0){
 if(!reference42)reference42=JSON.parse(embeddedChapter('references/catalog42.json'));
 const {version,classes,enums}=reference42;
 const term=String(q||'').trim().toLowerCase().replace(/^eda\./,'');
 const rows=[];
 const alias={'禁止铺铜':'禁止覆铜','禁铺铜':'禁止覆铜','禁铜区':'禁止覆铜','禁止铺铜区域':'禁止覆铜','禁止覆铜区域':'禁止覆铜','禁布区':'禁止覆铜','铺铜':'覆铜'};
 const key=alias[term]||term;
 if(!key)return {version,classes:Object.keys(classes),enums:Object.keys(enums),usage:'传 q 查类、方法、枚举或中文用途。offset 翻页。写入仍按原有权限和专用动作。'};
 const exact=Object.keys(classes).find(n=>n.toLowerCase()===key);
 const exactEnum=Object.keys(enums).find(n=>n.toLowerCase()===key);
 if(!exactEnum){
  for(const [cls,c] of Object.entries(classes)){
   if(exact&&cls!==exact)continue;
   for(const [name,signature,access,purpose,stage] of c.methods){
    const needle=cls+'.'+name+' '+signature+' '+purpose;
    if(!exact&&!needle.toLowerCase().includes(key)&&!(['禁止覆铜','no_pours'].includes(key)&&cls==='PCB_PrimitiveRegion'))continue;
    rows.push({cls,name,purpose,signature,access,stage});
   }
  }
 }
 if(!exact)for(const [cls,values] of Object.entries(enums)){
  if(exactEnum?cls===exactEnum:(cls+' '+values).toLowerCase().includes(key)||key==='禁止覆铜'&&cls==='EPCB_PrimitiveRegionRuleType')rows.push({cls,values});
 }
 const start=Number.isSafeInteger(offset)&&offset>=0?offset:0;
 return {version,total:rows.length,items:rows.slice(start,start+20),nextOffset:start+20<rows.length?start+20:null,scope:'官方声明供查阅。目录内仅表示静态名称匹配，受运行版本、权限和受控动作限制。禁铜区读 regions。'};
}
