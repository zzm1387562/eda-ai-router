import {join} from 'node:path';
import {existsSync} from 'node:fs';
export const name='jlceda-competition';
export const inject=['mcpManager'];
export function apply(ctx){
 const root=join(process.env.LOCALAPPDATA,'eda-ai-router','releases','0.88.1-contest.1');
 const command=join(root,'runtime','node.exe');
 if(!existsSync(command))throw Error('请先运行比赛包的「安装到 DeepSeek.cmd」');
 ctx.mcpManager.register(name,{transport:'stdio',command,args:[join(root,'start-mcp.mjs'),'--pet-client=deepseek']});
}
