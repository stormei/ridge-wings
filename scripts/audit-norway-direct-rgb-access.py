import concurrent.futures,json,subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[1];cache=root/'source-data/norway-direct-rgb/access';cache.mkdir(exist_ok=True)
f=json.loads((root/'source-data/norway-direct-rgb/projects.json').read_text())['ProjectMetadata']
s=[x for x in f if x['properties']['TILGANG']=='1' and x['properties']['LAS_PROJECT_NAME'].startswith('Bilde ') and int(x['properties'].get('AARSTALL') or 0)>=2020]
def check(x):
 p=x['properties'];pid=p['LAS_PROJECT_ID'];path=cache/f'{pid}.json';old=root/f'source-data/voss-rgb-audit/access/{pid}.json'
 if path.exists():d=json.loads(path.read_text())
 elif old.exists():d=json.loads(old.read_text());path.write_text(json.dumps(d))
 else:
  r=subprocess.run(['curl','--fail','--silent','--show-error','--max-time','20',f'https://hoydedata.no/LaserServices/REST/SecuredProjectMetadata.ashx?projectId={pid}'],capture_output=True,text=True)
  try:d=json.loads(r.stdout) if not r.returncode else {'error':r.stderr}
  except ValueError:d={'error':'invalid response'}
  path.write_text(json.dumps(d))
 return dict(id=pid,name=p['LAS_PROJECT_NAME'],year=p['AARSTALL'],copcIndex=d.get('CopcPath'),error=d.get('error'))
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
 r=[]
 for x in pool.map(check,s):
  r.append(x)
  if len(r)%50==0:print('Checked',len(r),flush=True)
report={'projects':r,'count':len(r),'direct':sum(bool(x['copcIndex']) for x in r),'errors':sum(bool(x['error']) for x in r)}
(root/'reports/norway-direct-rgb-access.json').write_text(json.dumps(report,indent=2));print({k:v for k,v in report.items() if k!='projects'},flush=True)
