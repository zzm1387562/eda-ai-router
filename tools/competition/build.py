"""Build from an eda-ai-router checkout using a signed Windows x64 Node runtime."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import argparse
import subprocess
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
 for name in ['eda-mcp.mjs','http-mcp.mjs', 'dev-server.mjs', 'settings-server.mjs', 'settings.html', 'lib/hub.mjs', 'lib/parts.mjs', 'lib/design.mjs','lib/project-tree.mjs', 'lib/sources.mjs', 'lib/classify.mjs', 'lib/settings-start.mjs']:
  shutil.copyfile(args.repo/'tools'/name,bridge/'tools'/name)
 shutil.copyfile(args.repo/'tools/lib/handbook.mjs',bridge/'tools/lib/handbook.mjs')
 for name in ['SKILL.md','references/layout-rules.md','references/routing.md','references/pcb-editing.md','references/api-gotchas.md']:
  dest=bridge/'tools/handbook'/name
  dest.parent.mkdir(parents=True,exist_ok=True)
  shutil.copyfile(args.repo/'tools/handbook'/name,dest)
 subprocess.run([str(args.node.resolve()),'--input-type=module','-e',"""
 import './lib/design.mjs';
 import {handbookTool,readChapter} from './lib/handbook.mjs';
 for (const chapter of handbookTool.inputSchema.properties.chapter.enum) {
  if (!readChapter(chapter).trim()) throw Error('Empty chapter: '+chapter);
 }
 """],cwd=bridge/'tools',check=True)
 ws=args.repo/'extension/node_modules/ws'
 for name in ['package.json','index.js','browser.js','wrapper.mjs','LICENSE',*[p.relative_to(ws) for p in (ws/'lib').glob('*.js')]]:
  f=bridge/'extension/node_modules/ws'/name
  f.parent.mkdir(parents=True,exist_ok=True)
  shutil.copyfile(ws/name,f)
 shutil.copyfile(args.node,bridge/'runtime/node.exe')
 shutil.copyfile(src/'NODE-LICENSE.txt',bridge/'runtime/LICENSE.txt')
 for file,dest in [('start-mcp.mjs',bridge),('http-start.mjs',bridge),('install.cjs',root),('check-connection.cjs',root),('使用说明.txt',root)]:
  shutil.copyfile(src/file,dest/file)
 shutil.copyfile(args.extension,root/'AI布线助手.eext')
 plugin=root/'DeepSeek-plugin'
 plugin.mkdir()
 write_json(plugin/'package.json',{'name':'dsh-jlceda-competition','version':'0.64.3','type':'module','main':'index.js','description':'嘉立创 EDA 专业版桌面连接器','dsh':{'bundle':{'patch':'./cordis.patch.yml'}}})
 (plugin/'cordis.patch.yml').write_text('- insert:\n    - id: jlceda-competition\n      name: dsh-jlceda-competition\n',encoding='utf8')
 shutil.copyfile(src/'deepseek.mjs',plugin/'index.js')
 for platform in ('DeepSeek','WorkBuddy'):
  lines = [
   '@echo off', 'setlocal DisableDelayedExpansion', 'chcp 65001 >nul',
   'if not exist "%~dp0bridge\\runtime\\node.exe" goto missing',
   'if not exist "%~dp0install.cjs" goto missing',
   'if not exist "%~dp0DeepSeek-plugin\\index.js" goto missing',
   '"%~dp0bridge\\runtime\\node.exe" "%~dp0install.cjs" '+platform,
   'set "result=%errorlevel%"', 'goto done', ':missing',
   'echo 安装文件不完整。请右键比赛 ZIP，选择「全部解压」，再从解压后的文件夹运行此入口。',
   'echo 请检查同一文件夹内有 install.cjs 和 bridge\\runtime\\node.exe。',
   'set "result=2"', ':done', 'pause', 'exit /b %result%'
  ]
  (root/('安装到 '+platform+'.cmd')).write_bytes(('\r\n'.join(lines)+'\r\n').encode('utf8'))
 (root/'连接自检.cmd').write_bytes(('\r\n'.join([
  '@echo off','setlocal DisableDelayedExpansion','chcp 65001 >nul',
  '"%~dp0bridge\\runtime\\node.exe" "%~dp0bridge\\start-mcp.mjs" --hub-only',
  'if errorlevel 1 goto done','"%~dp0bridge\\runtime\\node.exe" "%~dp0check-connection.cjs"',
  ':done','set "result=%errorlevel%"','pause','exit /b %result%',''
 ])).encode('utf8'))
 args.output.parent.mkdir(parents=True,exist_ok=True)
 with ZipFile(args.output,'w',ZIP_DEFLATED,compresslevel=6) as z:
  for f in sorted(root.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(root))
with ZipFile(args.output) as z:
 assert z.testzip() is None
 assert not any(n.endswith(('.sqlite','.db','.env')) for n in z.namelist())
 print('Verified',len(z.namelist()),'files;',args.output.stat().st_size,'bytes')
