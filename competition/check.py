"""Run EDA simulation tests without registering an MCP client or opening a project."""
from pathlib import Path
import argparse, os, subprocess, sys, tempfile
from build import ROOT, PRODUCT

CASES = {
    'install': ['install-test880.mjs','platforms.cjs','b880_test_upgrade.mjs'],
    'schematic': ['b880_test_schematic.mjs','b880_test_region.mjs','b880_test_frame_silk.mjs'],
    'pcb': ['b880_pcb.mjs','b880_test_boundaries.mjs','b880_test_engineering.mjs'],
    'recovery': ['b880_test_place.mjs','b880_test_recovery.mjs','b880_test_session.mjs','journal880.mjs'],
    'parallel': ['parallel_test880.mjs'],
    'pet': ['verifyPet880.mjs','b880_test_watch.mjs','interface880.mjs'],
    'swap': ['change880.mjs'],
    'inventory': ['stockTest880.mjs'],
    'design': ['test880.mjs','features880.mjs','bench880.mjs'],
}

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('case',choices=['all',*CASES],nargs='?',default='all')
    args=parser.parse_args()
    pkg = ROOT/'build'/PRODUCT
    node = pkg/'bridge/runtime/node.exe'
    if not node.exists():
        parser.error('Run python competition/build.py first')
    temp=ROOT/'test880'
    temp.mkdir(exist_ok=True)
    env=dict(os.environ,APPDATA=str(temp),LOCALAPPDATA=str(temp),TMP=str(temp),TEMP=str(temp),
             EDA_PARTS_DIR=str(temp/'parts'),EDA_PET_NO_WINDOW='1',EDA_ROUTER_NO_TASK='1',EDA_READ_DESKTOP_STOCK='0')
    for k in ['NODE_OPTIONS','TEST_GUARD','TEST_PORT','TEST_WINDOWS','ELECTRON_RUN_AS_NODE']:
        env.pop(k,None)
    def run(name,*extra):
        subprocess.run([node,ROOT/'tests'/name,*extra],env=env,cwd=ROOT,timeout=150,check=True)
    for case, files in CASES.items():
        if args.case not in ('all',case):
            continue
        print('=== '+case+' ===',flush=True)
        for name in files:
            if name=='bench880.mjs':
                run(name,'0.88.1','10','probe')
            else:
                run(name)
        if case=='install':
            for version in ('0.76.4','0.77.0','0.85.0','0.86.0','0.87.0','0.88.0'):
                run('upgrade880.cjs',pkg,version)
    print('OK '+args.case)

if __name__=='__main__':
    main()
