from pathlib import Path
from zipfile import ZipFile
import tempfile, os, sys, subprocess, json, socket
zipfile=Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory(dir='work',prefix='contest check ') as tmp:
 r=Path(tmp).resolve()
 with ZipFile(zipfile) as z:z.extractall(r)
 # Change only the test endpoints, leaving the user's EDA port untouched.
 with socket.socket() as sock:
  sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
 with socket.socket() as sock:
  sock.bind(('127.0.0.1',0));panelport=sock.getsockname()[1]
 with socket.socket() as sock:
  sock.bind(('127.0.0.1',0));httpport=sock.getsockname()[1]
 launcher=r/'bridge/http-start.mjs'
 launcher.write_text(launcher.read_text(encoding='utf8').replace('49640',str(httpport)),encoding='utf8')
 for name in ['http-mcp.mjs','settings-server.mjs','lib/settings-start.mjs','dev-server.mjs','lib/hub.mjs']:
  f=r/'bridge/tools'/name;s=f.read_text(encoding='utf8').replace('49640',str(httpport)).replace('49631',str(port)).replace('49632',str(panelport))
  if name=='http-mcp.mjs':s+="\nimport {writeFileSync} from 'node:fs';writeFileSync(process.env.TEST_PID+'.http',String(process.pid));setTimeout(()=>process.exit(),40000).unref();"
  if name=='settings-server.mjs':s+="\nimport {writeFileSync} from 'node:fs';writeFileSync(process.env.TEST_PID+'.panel',String(process.pid));setTimeout(()=>process.exit(),30000).unref();"
  if name=='dev-server.mjs':s+="\nimport {writeFileSync} from 'node:fs';writeFileSync(process.env.TEST_PID,String(process.pid));setTimeout(()=>process.exit(),25000).unref();"
  f.write_text(s,encoding='utf8')
 home=r/'新用户'; app=home/'AppData/Local';home.mkdir();app.mkdir(parents=True)
 cfg=home/'.workbuddy/mcp.json';cfg.parent.mkdir();cfg.write_text('{"mcpServers":{"other":{"command":"example"}}}')
 env=dict(os.environ,LOCALAPPDATA=str(app),USERPROFILE=str(home),HOME=str(home),TEST_PID=str(r/'hub.pid'))
 env.pop('EDA_PARTS_DIR',None)
 exe=r/'bridge/runtime/node.exe'
 def run(cmd,stdin=None):
  p=subprocess.run([str(n) for n in cmd],input=stdin,encoding='utf8',capture_output=True,env=env,timeout=18)
  if p.returncode:raise RuntimeError(p.stderr+' '+p.stdout)
  return p.stdout
 try:
  for i in range(2):
   run([os.environ['COMSPEC'],'/d','/c','call',r/'安装到 WorkBuddy.cmd'],'\n')
   pid=(r/'hub.pid').read_text()
   if i==0:firstpid=pid
   assert pid==firstpid
  config=json.loads(cfg.read_text(encoding='utf8'))
  assert config['mcpServers']['other']['command']=='example'
  svr=config['mcpServers']['jlceda-competition']
  base=Path(svr['args'][0]).parent
  plugin=base/'DeepSeek-plugin/index.js'
  ds=run([exe,'--input-type=module','-e',"const p=await import(process.argv[1]);p.apply({mcpManager:{register:(n,e)=>console.log(JSON.stringify(e))}})",plugin.as_uri()])
  assert json.loads(ds)['command']==svr['command']
  msgs=[{'id':1,'method':'initialize'},{'id':2,'method':'tools/list'},{'id':3,'method':'tools/call','params':{'name':'eda_find_parts','arguments':{}}}]
  response=run([svr['command'],*svr['args']],''.join(json.dumps(dict(m,jsonrpc='2.0'))+'\n' for m in msgs))
  answers={m['id']:m['result'] for m in map(json.loads,response.splitlines())}
  assert '默认新建' in answers[1]['instructions']
  assert 'eda_design' in [t['name'] for t in answers[2]['tools']]
  assert 'eda_connection' in [t['name'] for t in answers[2]['tools']]
  import urllib.request
  url=(app/'eda-ai-router/连接地址.txt').read_text().strip()
  def rpc(msg,session=None):
   headers={'Content-Type':'application/json','Accept':'application/json, text/event-stream'}
   if session:headers['Mcp-Session-Id']=session
   request=urllib.request.Request(url,data=json.dumps(dict(jsonrpc='2.0',**msg)).encode(),headers=headers)
   with urllib.request.urlopen(request,timeout=10) as res:return res.headers.get('Mcp-Session-Id'),json.load(res) if res.status!=202 else None
  session,init=rpc({'id':1,'method':'initialize','params':{'protocolVersion':'2025-03-26'}})
  assert session and 'widthMm' in init['result']['instructions']
  rpc({'method':'notifications/initialized'},session)
  _,listing=rpc({'id':2,'method':'tools/list'},session)
  assert 'eda_settings' in [t['name'] for t in listing['result']['tools']]
  def tool(i,name,args={}):
   _,msg=rpc({'id':i,'method':'tools/call','params':{'name':name,'arguments':args}},session)
   return msg['result']
  assert tool(4,'eda_design',{'action':'begin'})['isError']
  skill=json.loads(tool(5,'eda_connect')['content'][0]['text'])
  assert '原理图' in skill['workflow'] and not skill['acknowledged']
  assert tool(6,'eda_connect',{'receipt':'wrong'})['isError']
  assert json.loads(tool(7,'eda_connect',{'receipt':skill['receipt']})['content'][0]['text'])['acknowledged']
  for i,chapter in enumerate(['workflow','layout','routing','pcb','diagnostics']):
   result=tool(8+i,'eda_handbook',{'chapter':chapter})
   assert not result['isError'] and len(result['content'][0]['text'])>600
  _,settings=rpc({'id':3,'method':'tools/call','params':{'name':'eda_settings','arguments':{}}},session)
  assert json.loads(settings['result']['content'][0]['text'])['defaults']=={'references':4,'reviews':2}
  with urllib.request.urlopen(urllib.request.Request(url,method='DELETE',headers={'Mcp-Session-Id':session})) as res:assert res.status==200
  baseurl='http://127.0.0.1:'+str(panelport)
  def post(route,data):
   req=urllib.request.Request(baseurl+route,data=json.dumps(data).encode(),headers={'Content-Type':'application/json','Origin':baseurl})
   with urllib.request.urlopen(req,timeout=4) as response:return json.load(response)
  assert '对话保存器件' in urllib.request.urlopen(baseurl+'/').read().decode()
  assert post('/preferences',{})=={'references':4,'reviews':2}
  assert post('/preferences/save',{'references':10,'reviews':1})['references']==10
  assert post('/list',{})['rows']==[]
  assert answers[1]['serverInfo']['name']=='eda-ai-router'
  assert 'eda_select_part' in [t['name'] for t in answers[2]['tools']]
  assert json.loads(answers[3]['content'][0]['text'])==[]
  assert (app/'eda-ai-router/parts.sqlite').is_file()
  print('PASS: WorkBuddy config merge, reinstall, one hub, DeepSeek registration, actual stdio handshake, tool list, fresh empty database.')
 finally:
  if (r/'hub.pid.http').exists():os.kill(int((r/'hub.pid.http').read_text()),15)
  if (r/'hub.pid.panel').exists():os.kill(int((r/'hub.pid.panel').read_text()),15)
  if (r/'hub.pid').exists():
   os.kill(int((r/'hub.pid').read_text()),15)
   import time;time.sleep(.3)
