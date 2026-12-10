"""Build from an eda-ai-router checkout using a signed Windows x64 Node runtime."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import argparse
import json
import shutil
import tempfile

src=Path(__file__).resolve().parent
parser=argparse.ArgumentParser()
parser.add_argument('--repo',type=Path,required=True)
parser.add_argument('--node',type=Path,required=True)
parser.add_argument('--extension',type=Path,required=True)
parser.add_argument('--output',type=Path,required=True)
args=parser.parse_args()
def write_json(file,data):
 file.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
with tempfile.TemporaryDirectory(dir=src) as temp:
 root=Path(temp)
 bridge=root/'bridge'
 (bridge/'runtime').mkdir(parents=True)
 (bridge/'tools/lib').mkdir(parents=True)
 for name in ['eda-mcp.mjs', 'dev-server.mjs', 'settings-server.mjs', 'settings.html', 'layout.html', 'lib/hub.mjs', 'lib/parts.mjs', 'lib/design.mjs', 'lib/sources.mjs', 'lib/classify.mjs', 'lib/settings-start.mjs']:
  shutil.copyfile(args.repo/'tools'/name,bridge/'tools'/name)
 ws=args.repo/'extension/node_modules/ws'
 for name in ['package.json','index.js','browser.js','wrapper.mjs','LICENSE',*[p.relative_to(ws) for p in (ws/'lib').glob('*.js')]]:
  f=bridge/'extension/node_modules/ws'/name
  f.parent.mkdir(parents=True,exist_ok=True)
  shutil.copyfile(ws/name,f)
 shutil.copyfile(args.node,bridge/'runtime/node.exe')
 shutil.copyfile(src/'NODE-LICENSE.txt',bridge/'runtime/LICENSE.txt')
 for file,dest in [('start-mcp.mjs',bridge),('install.cjs',root),('使用说明.txt',root)]:
  shutil.copyfile(src/file,dest/file)
 shutil.copyfile(args.extension,root/'AI布线助手.eext')
 plugin=root/'DeepSeek-plugin'
 plugin.mkdir()
 write_json(plugin/'package.json',{'name':'dsh-jlceda-competition','version':'0.59.0','type':'module','main':'index.js','description':'嘉立创 EDA 专业版桌面连接器','dsh':{'bundle':{'patch':'./cordis.patch.yml'}}})
 (plugin/'cordis.patch.yml').write_text('- insert:\n    - id: jlceda-competition\n      name: dsh-jlceda-competition\n',encoding='utf8')
 shutil.copyfile(src/'deepseek.mjs',plugin/'index.js')
 for platform in ('DeepSeek','WorkBuddy'):
  cmd='@echo off\r\nchcp 65001 >nul\r\n"%~dp0bridge\\runtime\\node.exe" "%~dp0install.cjs" '+platform+'\r\nset "result=%errorlevel%"\r\npause\r\nexit /b %result%\r\n'
  (root/('安装到 '+platform+'.cmd')).write_bytes(cmd.encode('ascii'))
 args.output.parent.mkdir(parents=True,exist_ok=True)
 with ZipFile(args.output,'w',ZIP_DEFLATED,compresslevel=6) as z:
  for f in sorted(root.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(root))
with ZipFile(args.output) as z:
 assert z.testzip() is None
 assert not any(n.endswith(('.sqlite','.db','.env')) for n in z.namelist())
 print('Verified',len(z.namelist()),'files;',args.output.stat().st_size,'bytes')
