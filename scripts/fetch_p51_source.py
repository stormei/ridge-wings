"""Fetch an immutable official FGAddon revision; retain source and licences."""
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import unquote
from concurrent.futures import ThreadPoolExecutor
import re

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'assets/source/flightgear-p51d'
BASE = 'https://svn.code.sf.net/p/flightgear/fgaddon/!svn/bc/21680/trunk/Aircraft/p51d/'

def fetch(relative):
    url = BASE + relative
    with urlopen(url, timeout=90) as response:
        data = response.read()
    if relative.endswith('/') or not relative:
        links = re.findall(r'href="([^"]+)"', data.decode())
        return [relative + link for link in links if not link.startswith(('../', '/', '?'))
                and (relative != 'Models/Liveries/' or link.startswith('DD'))]
    target = DEST / unquote(relative)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return []

if __name__ == '__main__':
    pending = ['']
    count = 0
    with ThreadPoolExecutor(max_workers=6) as pool:
        while pending:
            results = list(pool.map(fetch, pending))
            count += len(pending)
            pending = [item for result in results for item in result]
            print('Fetched', count, 'entries;', len(pending), 'pending', flush=True)
