// Only read pre-packaged text from the matching extension. No dynamic evaluation.
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
const root=dirname(fileURLToPath(import.meta.url));
const local=readFileSync(join(root,'standards763.json'));
if(createHash('sha256').update(local).digest('hex')!=='STANDARDS_HASH')throw Error('连接器规范库校验失败');
const assets=JSON.parse(local.toString('utf8'));
let cached;
function archiveEntries(){
 if(cached)return cached;
const path=['../../AI布线助手.eext','../../../AI布线助手.eext'].map(n=>join(root,n)).find(n=>existsSync(n));
if(!path)throw Error('缺少同包 AI布线助手.eext，请将整包解压后安装。');
const archive=readFileSync(path);
const signedDigest='EEXT_HASH';
if(createHash('sha256').update(archive).digest('hex')!==signedDigest)throw Error('EEXT 与连接器不是同一构建。请使用同包文件。');
const end=archive.lastIndexOf(Buffer.from([80,75,5,6]));
if(end<0 || end+22!==archive.length)throw Error('EEXT 目录损坏');
const entries=new Map();
for(let i=0,p=archive.readUInt32LE(end+16);i<archive.readUInt16LE(end+10);i++){
 if(archive.readUInt32LE(p)!==0x02014b50)throw Error('EEXT 目录项无效');
 const size=archive.readUInt32LE(p+20),method=archive.readUInt16LE(p+10),n=archive.readUInt16LE(p+28);
 const name=archive.toString('utf8',p+46,p+46+n),local=archive.readUInt32LE(p+42);
 if(archive.readUInt32LE(local)!==0x04034b50 || entries.has(name))throw Error('EEXT 目录重复或损坏');
 const start=local+30+archive.readUInt16LE(local+26)+archive.readUInt16LE(local+28);
 entries.set(name,{method,bytes:archive.subarray(start,start+size)});
 p+=46+n+archive.readUInt16LE(p+30)+archive.readUInt16LE(p+32);
}
return cached=entries;
}
export function pluginText(key){
 if(Object.hasOwn(assets,key))return assets[key];
 const entries=archiveEntries();
 const e=entries.get(key);
 if(!e || ![0,8].includes(e.method))throw Error('EEXT 资源不可用 '+key);
 return (e.method===0?e.bytes:inflateRawSync(e.bytes,{maxOutputLength:1024*1024})).toString('utf8');
}
const ext=JSON.parse(pluginText('extension.json'));
const contents=pluginText('handbook/policy.json');
export const policy=Object.freeze(JSON.parse(contents));
if(policy.version!==ext.version || policy.uuid!==ext.uuid)throw Error('工作流程版本与插件不一致');
export const policyId=createHash('sha256').update(contents).digest('hex');
export const origin=Object.freeze({carrier:'Codex MCP',connectorVersion:'0.88.1',version:ext.version,policyId});
export const summary='只在用户授权的目标工程使用本连接器完成设计。画板先用 eda_inventory search 查自有库存，按需求、数量和封装优先选有货 C 号，用 verify 核对实际型号、编号与封装，缺货或不合适再选库外。只在用户明确要求时办理库存变动。换件特殊要求在当前对话确认后用 prefer 记录目标位号的候选。EDA 扩展只作图纸读写桥梁。工程规范在连接器本地按任务检索，不打开插件页面、不读插件文件、不打印整本手册。放件角度冲突留在原页自动核对，先读 placementRecovery.items 的原因。只推进已隔离异常之外的独立操作。遇阻只处理指明的冲突，禁止改用脚本、原生接口、GUI 或离线工程代画，禁止重建和重放未决写入。新工程 eda_workspace new，后续带 workspaceId。原工程用原绑定和 continue。begin 必须传 userRequest 原话，不得把搜索结果写进需求。用户未要求的排针、备用 GPIO、按钮、指示灯一律省略，内部连线不引出。先查对应型号原厂规范，电气按原厂与实脚核对。新画原理图优先参考嘉立创 EDA 同型号、同封装、同形态的原生最小系统，借鉴分区和相对排布，不照搬选件。无匹配图用原厂典型应用。每页分区后按 items 批量放置。schwire complete:true 后用 schematic 集中核对。先预演再写入，保留已合格区域。走线就绪后 finish 带 checks 和 proofs 自动完成两轮独立回读复查。遇到问题按需查 pilot850。仅修复确实失败项，禁止为提分重画。';
export const receiptStep='调用一次 eda_connect({}) 取得 requestKey，随后 eda_connection 核对匹配。仅连接不建工程。';
export const guidance=policy.guidance;
export const rules=summary;
export function nextStep(next){return ({begin:'提交原始 userRequest、scope、尺寸和层数，先筛选物料。',review:'finish 同时传 checks 与 proofs 做两轮验收。只修复实际失败项。',finish:'直接 finish，不再改图。'})[next]??policy.steps[next]??'按当前工程的实际回执继续，禁止另建或代画';}





export function embeddedChapter(key){
 const value=pluginText('handbook/'+key);
 if(createHash('sha256').update(value).digest('hex')!==policy.chapters[key])throw Error('手册与 EEXT 策略版本不符');
 return value;
}
