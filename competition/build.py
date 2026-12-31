"""Build the Windows contest edition. Only extract the pinned runtime and shared artwork."""
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen
import argparse, hashlib, json, os, shutil, subprocess, zipfile

ROOT = Path(__file__).resolve().parent
BASE = 'https://github.com/zzm1387562/eda-ai-router/releases/download/v0.75.36/AI-Router_v0.75.36-full-setup.zip'
BASE_SHA = '19338c63a6b19911696a2f33c338c6cd1648446b3512b3c8ce198e7caeb47299'
PRODUCT = 'AI布线助手-0.88.1'
ARCHIVE = 'EDA-AI-Router-v0.88.1-contest-win-x64.zip'

def sha(file):
    with file.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

def write(path, content):
    path.write_text(content, encoding='utf8', newline='\n')

def render(path, changes):
    data = path.read_text(encoding='utf8')
    for key, value in changes.items():
        if data.count(key) != 1:
            raise ValueError(f'Placeholder {key} missing or repeated in {path}')
        data = data.replace(key, value)
    write(path, data)

def inputs(folder):
    for path in sorted(folder.rglob('*')):
        if path.is_symlink():
            raise ValueError(path)
        if path.is_file():
            if path.suffix.lower() in {'.sqlite','.log','.xlsx','.env','.bak','.db','.key','.pem','.pfx','.zip'} or path.name.startswith('.env'):
                raise ValueError('Unexpected input '+str(path))
            yield path

def base_assets(archive, bridge):
    if not archive.exists():
        archive.parent.mkdir(exist_ok=True, parents=True)
        with TemporaryDirectory(dir=archive.parent) as temp:
            incoming = Path(temp)/'base.zip'
            with urlopen(BASE, timeout=120) as src, incoming.open('wb') as dst:
                shutil.copyfileobj(src, dst)
            if sha(incoming) != BASE_SHA:
                raise ValueError('Download failed integrity check')
            incoming.replace(archive)
    if sha(archive) != BASE_SHA:
        raise ValueError('Wrong v0.75.36 asset checksum')
    with zipfile.ZipFile(archive) as z:
        for member in z.namelist():
            rel = Path(*member.split('/')[2:])
            if str(rel.as_posix()) not in ['runtime/node.exe','runtime/LICENSE.txt','pet/bubble.png'] and not (
                    rel.parent.as_posix()=='pet/frames' and rel.suffix=='.png' and not rel.name.startswith('jump-')):
                continue
            dest = bridge/rel
            if not dest.exists():
                dest.parent.mkdir(parents=True,exist_ok=True)
                dest.write_bytes(z.read(member))
    if len(list((bridge/'pet').rglob('*.png'))) != 219 or not (bridge/'runtime/node.exe').is_file():
        raise ValueError('Asset set incomplete')

def extension(product, bridge):
    src = ROOT/'eda'
    eext = product/'AI布线助手.eext'
    keys = json.loads((ROOT/'standards-entries.json').read_text(encoding='utf8'))
    standards = {key:(src/key).read_bytes().decode('utf8') for key in keys}
    policy = json.loads(standards['handbook/policy.json'])
    for key, expected in policy['chapters'].items():
        if sha(src/'handbook'/key) != expected:
            raise ValueError('Chapter digest mismatch '+key)
    with zipfile.ZipFile(eext, 'w', compression=zipfile.ZIP_DEFLATED) as z:
        for path in inputs(src):
            name = path.relative_to(src).as_posix()
            z.write(path,'dist/index.js' if name=='main.js' else name)
    lib = bridge/'tools/lib'
    asset = lib/'standards763.json'
    write(asset, json.dumps(standards,ensure_ascii=False,separators=(',',':')))
    write(lib/'stock880.json','[]\n')
    render(lib/'plugin.mjs',{'STANDARDS_HASH':sha(asset),'EEXT_HASH':sha(eext)})
    return eext

def build(base):
    output = ROOT/'build'
    output.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=output) as tmp:
        scratch = Path(tmp).resolve()
        product = scratch/PRODUCT
        bridge = product/'bridge'
        for name,dest in [('installer',product),('bridge',bridge),('vendor/ws',bridge/'extension/node_modules/ws')]:
            for f in inputs(ROOT/name):
                to = dest/f.relative_to(ROOT/name)
                to.parent.mkdir(parents=True,exist_ok=True)
                shutil.copyfile(f,to)
        base_assets(base,bridge)
        eext = extension(product,bridge)
        env = dict(os.environ, APPDATA=tmp,LOCALAPPDATA=tmp,TMP=tmp,TEMP=tmp,
                   EDA_PARTS_DIR=tmp,EDA_PET_NO_WINDOW='1',EDA_ROUTER_NO_TASK='1')
        win = Path(os.environ['WINDIR'])
        compiler = win/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
        refs = [next((win/'Microsoft.NET/assembly').glob(f'GAC_*/{name}/*/{name}.dll'))
                for name in ('WindowsBase','PresentationCore','PresentationFramework','System.Xaml')]
        app = bridge/'pet/RouterPet.exe'
        subprocess.run([compiler,'/nologo','/target:winexe','/platform:x64','/optimize','/codepage:65001',
                        '/out:'+str(app),'/reference:System.Web.Extensions.dll',
                        *['/reference:'+str(r) for r in refs],*sorted((ROOT/'pet-src').glob('*.cs'))],
                       env=env,check=True)
        subprocess.run([app,'--verify',scratch/'preview.png'],env=env,check=True,timeout=60)
        render(product/'install.cjs',{'EEXT_HASH':sha(eext)})
        manifest = {p.relative_to(bridge).as_posix():sha(p) for p in inputs(bridge)}
        render(product/'codex-setup.cjs',{'/*MANIFEST*/{}':json.dumps(manifest,separators=(',',':')),'EEXT_HASH':sha(eext)})
        archive = scratch/ARCHIVE
        with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=5) as z:
            for f in inputs(product):
                z.write(f,f.relative_to(scratch).as_posix(),compress_type=zipfile.ZIP_STORED if f.suffix in {'.png','.eext'} else zipfile.ZIP_DEFLATED)
        with zipfile.ZipFile(archive) as z:
            if z.testzip() or json.loads(z.read(PRODUCT+'/bridge/tools/lib/stock880.json'))!=[]:
                raise ValueError('Bad ZIP or non-empty inventory')
        previous=output/PRODUCT
        if previous.exists():
            if not (previous/'codex-setup.cjs').is_file() or previous.is_symlink():
                raise ValueError('Unexpected build output')
            previous.rename(scratch/'previous')
        product.rename(previous)
        archive.replace(output/ARCHIVE)
        for f in scratch.glob('preview*.png'):
            f.replace(output/f.name)
        digest = sha(output/ARCHIVE)
        write(output/'SHA256SUMS.txt',digest+'  '+ARCHIVE+'\n')
        print(f'Validated {len(manifest)} files in bridge. Public inventory is empty.\n{digest}  {ARCHIVE}')

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--base',type=Path,default=ROOT/'.cache'/BASE.split('/')[-1],help='Verified v0.75.36 ZIP')
    if os.name != 'nt':
        parser.error('Run on Windows x64 with .NET Framework 4.x and Windows PowerShell')
    build(parser.parse_args().base.resolve())
