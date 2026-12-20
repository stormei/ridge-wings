"""Generate Bjorli's moving NHM horizon. See docs/m14-elevation.md."""
import concurrent.futures, hashlib, io, json, math, sys, time, urllib.parse, urllib.request
from pathlib import Path
import numpy as np
import tifffile
from PIL import Image

SERVICE = 'https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer'
ROOT = Path(__file__).resolve().parents[1]/'public/terrain/bjorli-regional'
BLOCK = 6
N = 255 * BLOCK + 1
SPAN = math.pi * 6378137 / 512

def read(url):
    with urllib.request.urlopen(url, timeout=90) as response:
        return response.read()

def export(x,y):
    if all((ROOT/f'{i}-{j}.png').exists() for i in range(x,x+BLOCK) for j in range(y,y+BLOCK)):
        return
    pad = .5/255
    box = [x-512-pad,512-y-BLOCK-pad,x-512+BLOCK+pad,512-y+pad]
    params = dict(f='json',bbox=','.join(str(n*SPAN) for n in box),bboxSR=3857,imageSR=3857,
                  size=f'{N},{N}',format='tiff',pixelType='F32',renderingRule='{"rasterFunction":"None"}',
                  interpolation='RSP_BilinearInterpolation', adjustAspectRatio='false')
    for attempt in range(4):
        try:
            params['_requestTime']=time.time_ns()
            info = json.loads(read(SERVICE+'/exportImage?'+urllib.parse.urlencode(params)))
            if 'href' not in info: raise ValueError(info)
            data = tifffile.imread(io.BytesIO(read(info['href'])))
            if data.shape!=(N,N): raise ValueError(data.shape)
            valid = np.isfinite(data)&(data>=-100)&(data<=3000)
            # Sentinel for samples outside Norway / gaps. Browser fills those
            # samples from Terrarium. Encode quarter metres as Terrarium RGB.
            q = np.rint((np.where(valid,data,0)+32768)*4).astype('uint32')
            rgb = np.stack([q>>10,q>>2,q<<6],axis=-1).astype('uint8')
            rgb[~valid]=255
            for i in range(BLOCK):
                for j in range(BLOCK):
                    tile=rgb[j*255:j*255+256,i*255:i*255+256]
                    Image.fromarray(tile).save(ROOT/f'{x+i}-{y+j}.png',compress_level=3)
            print(x,y,int(valid.sum()),float(np.max(data[valid])) if valid.any() else None,flush=True)
            return
        except Exception as exc:
            print(x,y,exc,flush=True)
            if attempt==3:raise
            time.sleep(2**attempt)

def audit():
    digest = hashlib.sha256()
    south = {}
    voids = total = 0
    for y in range(266,302):
        east = None
        for x in range(517,553):
            raw = (ROOT/f'{x}-{y}.png').read_bytes()
            total += len(raw)
            digest.update(raw)
            tile = np.asarray(Image.open(io.BytesIO(raw)))
            if tile.shape != (256,256,3):
                raise ValueError((x,y,tile.shape))
            voids += int((tile[:,:,0] == 255).sum())
            if east is not None and not np.array_equal(tile[:,0],east):
                raise ValueError(('west seam',x,y))
            if x in south and not np.array_equal(tile[0],south[x]):
                raise ValueError(('north seam',x,y))
            east = tile[:,-1].copy()
            south[x] = tile[-1].copy()
    print('pack bytes',total,'voids',voids,'SHA256',digest.hexdigest())

if __name__=='__main__':
    if '--verify' in sys.argv:
        audit()
        sys.exit(0)
    ROOT.mkdir(exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        jobs=[pool.submit(export,x,y) for y in (278,284,272,290,266,296) for x in (529,535,523,541,517,547)]
        for job in jobs:job.result()
    audit()
