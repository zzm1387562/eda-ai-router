// Local MCP diagnostic with service recovery. Keep the private URL and session ID out of output.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

async function main() {
  const {ensureHttp}=await import('./bridge/super74.mjs');
  const {key}=await import('./bridge/ports76.mjs');
  const {port}=await ensureHttp();
  const server={url:'http://127.0.0.1:'+port+'/mcp/'+key()};
  const headers = {'Content-Type':'application/json', Accept:'application/json, text/event-stream'};
  async function send(method, id, params) {
    const response = await fetch(server.url, {
      method:'POST', headers, redirect:'error', signal:AbortSignal.timeout(40000),
      body:JSON.stringify({jsonrpc:'2.0', method, id, params})
    });
    if (!response.ok) throw Error('MCP 返回 HTTP '+response.status);
    if (method === 'initialize') {
      const session = response.headers.get('mcp-session-id');
      if (!session) throw Error('未取得本机 MCP 会话');
      headers['Mcp-Session-Id'] = session;
    }
    if (id === undefined) return;
    const reply = await response.json();
    if (reply.id !== id || !reply.result) throw Error('未取得匹配的 MCP 响应');
    return reply.result;
  }
  try {
    const info = await send('initialize',1,{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'workbuddy-eda-check',version:'1'}});
    if (info.serverInfo?.name !== 'eda-ai-router') throw Error('连接器身份不匹配');
    await send('notifications/initialized');
    const list = await send('tools/list',2,{});
    if (!list.tools?.some(tool=>tool.name==='eda_connection')) throw Error('MCP 工具列表缺少 eda_connection');
    const call=async(id,name,args={})=>{
      const result=await send('tools/call',id,{name,arguments:args});
      if(result.isError)throw Error('连接自检未通过 '+name);
      return JSON.parse(result.content[0].text);
    };
    const {origin}=await import('./bridge/tools/lib/plugin.mjs');
    const skill=await call(4,'eda_connect');
    console.log('安装包 '+origin.connectorVersion+' · 本机连接器 '+skill.version);
    if(!skill.acknowledged||skill.version!==origin.connectorVersion||skill.origin?.policyId!==origin.policyId||!list.tools.some(t=>t.name==='eda_inventory'))throw Error('连接器版本不符，请退出旧平台和桌宠，运行对应安装入口后重启。');
    const result = await send('tools/call',3,{name:'eda_connection',arguments:{}});
    if (result.isError) throw Error(String(result.content?.[0]?.text || 'EDA 状态查询失败'));
    const {extensionOnline,extensionVersion,acceptanceAvailable,matched} = JSON.parse(result.content[0].text);
    if(!extensionOnline)throw Error('未连接 EDA，请在已打开的嘉立创 EDA 中导入并启用同包扩展。');
    if (typeof extensionOnline!=='boolean' || typeof extensionVersion!=='string' || typeof acceptanceAvailable!=='boolean') throw Error('返回字段不完整');
    console.log(JSON.stringify({extensionOnline,extensionVersion,acceptanceAvailable,matched}));
    if(!matched||extensionVersion!==origin.version) throw Error('EDA 扩展与连接器未匹配，请在 EDA 导入同包 EEXT 后重连。');
  } finally {
    if (headers['Mcp-Session-Id']) await fetch(server.url,{method:'DELETE',headers,redirect:'error',signal:AbortSignal.timeout(2000)}).catch(()=>{});
  }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
