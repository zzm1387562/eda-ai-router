import {readFileSync} from 'node:fs';

const chapters = new Map([
 ['workflow', 'SKILL.md'],
 ['layout', 'references/layout-rules.md'],
 ['routing', 'references/routing.md'],
 ['diagnostics', 'references/api-gotchas.md'],
]);
export const guidance = '接入后先用 eda_connect 取得工作流程并回传 receipt，然后调用 eda_connection 和 eda_design status。确认新建或修改、机械约束、禁改项、固定件、参考图与复查数量。新板先完成原理图并核验网表/ERC。按料号与封装核对每对供电/地、去耦回路、启动、时钟、调试和引脚1。布板前读 eda_handbook(layout)，用 eda_open_workbench 获取真实封装 ID、位置和锁定状态；提交 preview 后展示返回的确认链接，用户批准后才 apply 并回读。布线前读 eda_handbook(routing)，核对回流、铜到板边净距、飞线与全板DRC。拿到 finish 回执后报告完成。';
export const handbookTool = {
 name: 'eda_handbook',
 description: '读取插件内置画板手册。workflow 是开工流程，layout 含 STM32、电源、晶振与封装规则，routing 含布线、制造和验收规则，diagnostics 含连接、重复建板与回读处理。离线可读，含原厂资料出处。',
 inputSchema: {type:'object', properties:{chapter:{type:'string',enum:[...chapters.keys()]}}, additionalProperties:false},
};
export function readChapter(chapter='workflow') {
 const file = chapters.get(chapter);
 if (!file) throw Error('请选择 workflow、layout、routing 或 diagnostics');
 const content = readFileSync(new URL('../handbook/'+file, import.meta.url),'utf8');
 return content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
}
