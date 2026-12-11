// Read-only WorkBuddy MCP diagnostic. Keep the private URL and session ID out of output.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

async function main() {
  const file = path.join(os.homedir(), '.workbuddy', 'mcp.json');
  const config = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  const server = config.mcpServers?.['jlceda-competition'];
  if (server?.type !== 'http' || !/^http:\/\/127\.0\.0\.1:49635\/mcp\/[a-f0-9]{64}$/.test(server.url)) {
    throw Error('当前 WorkBuddy 配置未指向 0.61 的本机 HTTP 连接器');
  }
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
    const result = await send('tools/call',3,{name:'eda_connection',arguments:{}});
    if (result.isError) throw Error(String(result.content?.[0]?.text || 'EDA 状态查询失败'));
    const {extensionOnline,extensionVersion,acceptanceAvailable} = JSON.parse(result.content[0].text);
    if (typeof extensionOnline!=='boolean' || typeof extensionVersion!=='string' || typeof acceptanceAvailable!=='boolean') throw Error('返回字段不完整');
    console.log(JSON.stringify({extensionOnline,extensionVersion,acceptanceAvailable}));
  } finally {
    if (headers['Mcp-Session-Id']) await fetch(server.url,{method:'DELETE',headers,redirect:'error',signal:AbortSignal.timeout(2000)}).catch(()=>{});
  }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
