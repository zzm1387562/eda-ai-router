import {protected870} from './mode870.mjs';
// Restrict the separate desktop resume session to one existing project and task.
export function selectTask(project,doc,rows,lock){
  if(!project||!doc)throw Error('请先打开待续画的图纸。');
  const matches=rows.filter(x=>!x.finished&&x.project===project);
  if(matches.length>1)throw Error('此工程有多个断点，请在原 AI 会话中指定任务编号，未自动选择。');
  const t=matches[0];
  if(lock.active&&lock.taskId!==t?.taskId)throw Error('已有其他任务在写入，请等待原任务结束。');
  if(t?.pendingDoc&&t.pendingDoc!==doc)throw Error('有未确认的写入，请先打开原图页再继续。');
  if(!t&&rows.length>=20)throw Error('断点列表不完整，请在原会话中核对任务编号。');
  return {project,doc,task:t?.taskId||null};
}
export function makeGuard(encoded){
  if(!encoded)return null;
  const target=JSON.parse(Buffer.from(encoded,'base64url').toString());
  if(!target.project||!target.doc)throw Error('缺少续画目标');
  let started=false;
  const check=async function check(name,args,hub){
    if(name==='eda_inventory'&&['status','search','verify','bom'].includes(args.action))return;
    if(['eda_connect','eda_connection','eda_handbook','eda_api_list'].includes(name))return;
    if(target.probe)throw Error('重连接仅允许核对连接');
    const action=name==='eda_design'?args.action:'';
    if(action==='placementRecovery'&&args.details?.op==='replace')throw Error('续画按钮不授权单件补放');
    protected870(action,args.details??={});
    if(['remove','edit_apply','undo_move','align_apply'].includes(action)||action==='edit'&&args.details?.changes?.some(m=>m.op==='delete'||m.op==='move'))
      throw Error('继续画图保护原件，禁止删改、移动和替换。');
    if(action==='status')return;
    if(['eda_project_create','eda_project_lookup','eda_import_library','eda_settings','eda_sync_used_parts'].includes(name)||
       ['begin','cancel','reserve','project'].includes(action))throw Error('本会话只允许续画原任务。');
    const open=name==='eda_call'&&args.path==='eda.dmt_EditorControl.openDocument';
    if(name==='eda_call'&&!open&&!/^eda\.(sch_|pcb_|lib_|dmt_)[A-Za-z0-9_]+\.(get|is|list|search|check)/.test(args.path||''))
      throw Error('续画会话禁止直接写入和切换工程，请用受控工具。');
    const p=await hub().call('current-project');
    if(p?.uuid!==target.project)throw Error('工程已切换，已停止续画。');
    if(open){
      if(!started||!target.task)throw Error('尚未认领原工程的续画断点。');
      const tree=await hub().call('project-tree',{project:target.project});
      const pages=tree.schematics.flatMap(x=>x.page||[]);
      const docs=[...tree.pcbs,...pages,...tree.boards.flatMap(x=>[x.pcb,...(x.schematic?.page||[])])];
      if(tree.project!==target.project||!args.args?.[0]||!docs.some(d=>d?.uuid===args.args[0]))throw Error('图纸不属于当前工程。');
      return;
    }
    if(!started||!target.task){
      const d=await hub().call('current-doc');
      if(d?.uuid!==target.doc)throw Error('当前图页与续画目标不符。');
    }
    if(['continue','resume'].includes(action)){
      if(target.task&&!args.details.taskId)args.details.taskId=target.task;
      if(!target.task||args.details?.taskId!==target.task)throw Error('仅可恢复指定任务。');
      started=true;return;
    }
    if(action==='rework'){
      if(target.task||started)throw Error('不得另建返工任务。');
      args.details={...args.details,preserveExisting:true};
      started=true;return;
    }
    if(!started&&!['eda_scene','eda_canvas','eda_find_parts'].includes(name)&&!['sheet_check','pinmap','drc','edit_scan','diagnose'].includes(action))
      throw Error('先恢复指定断点或核对现有图纸。');
    if(!target.task&&['newSheet','importChanges','outline'].includes(action))throw Error('无断点时只补全原图，不新增图页或同步其他文档。');
    if(!target.task&&[args.doc,args.details?.doc].some(id=>id&&id!==target.doc))throw Error('只能补全当前图纸。');
  };
  return Object.assign(check,{workspaceId:target.workspaceId||null,project:target.project,windowId:target.windowId,rev:target.rev,target});
}
const flag=process.argv.find(a=>a.startsWith('--pet-resume='));
export const guard=flag?makeGuard(flag.slice('--pet-resume='.length)):null;
