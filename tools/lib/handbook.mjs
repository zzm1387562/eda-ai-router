import {readFileSync} from 'node:fs';

const chapters = new Map([
 ['workflow', 'SKILL.md'],
 ['layout', 'references/layout-rules.md'],
 ['routing', 'references/routing.md'],
 ['pcb', 'references/pcb-editing.md'],
 ['diagnostics', 'references/api-gotchas.md'],
]);
export const guidance = '接入后先用 eda_connect 取得工作流程并回传 receipt，然后调用 eda_connection 和 eda_design status。除非用户明确要求修改已有工程，所有新画板任务默认 mode=new，每个任务自主新建独立工程。当前打开的工程、历史工程和同名工程均不得作为新建目标。沿用同一任务时继续使用本任务已创建的工程。执行 begin → search → references，然后调用 eda_design，参数 {"action":"project","details":{"name":"STM32F103C8T6 最小系统板"}}。示例名称换成本次板名，省略时使用 begin.projectName 或任务范围。默认使用 Personal 团队，指定团队时传 details.team 的真实 UUID。连接器自动读取创建前列表、同名加后缀、创建独立工程、核实新增 UUID、打开并回读工程树。即使其他工程已打开也继续新建。空返回或超时仅用同一会话再次调用 project 回读，禁止重复 begin 或另建。确认返回的 project 与 status.task.project 一致，再进入原理图。只有用户明确要求修改时才使用 modify，先核对当前工程 UUID。确认机械约束、禁改项、固定件、参考图与复查数量。新板先列原理图功能块，每块画矩形框并在框下写模块名，跨块只用网络标号，自检通过再提交 schematic；核验网表/ERC 后建板/PCB（只一次），然后 outline → preview → 直接 apply。按料号与封装核对每对供电/地、去耦回路、启动、时钟、调试和引脚1。布板前读 eda_handbook(layout)，用 eda_scene 获取真实封装 ID、位置和锁定状态；提交 preview 校验后直接 apply 并回读。布线前读 eda_handbook(routing)，核对回流、铜到板边净距、飞线与全板DRC；移动器件、改层、走线、过孔、覆铜前读 eda_handbook(pcb)，按 mil、层 ID 和回读要求操作，0.64 的 preview/apply 不支持换面。拿到 finish 回执后报告完成。权限四档：只读随时；begin 参数、删除位号、机械改动、生产文件需用户明确同意；begin 后可按阶段自主执行；禁止改本地数据库、绕过预览、移动固定件、伪造回读。';
export const handbookTool = {
 name: 'eda_handbook',
 description: '读取插件内置画板手册。workflow 是开工流程，layout 含原理图分块、STM32、电源、晶振与封装规则，routing 含布线、制造和验收规则，pcb 含 PCB 图元、层与叠层、移动/换面、走线与过孔、覆铜、设计规则和制造输出，diagnostics 含连接、重复建板与回读处理。离线可读，含原厂资料出处。',
 inputSchema: {type:'object', properties:{chapter:{type:'string',enum:[...chapters.keys()]}}, additionalProperties:false},
};
export function readChapter(chapter='workflow') {
 const file = chapters.get(chapter);
 if (!file) throw Error('请选择 workflow、layout、routing、pcb 或 diagnostics');
 const content = readFileSync(new URL('../handbook/'+file, import.meta.url),'utf8');
 return content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
}
