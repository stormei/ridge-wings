"""Bake static contact visibility into the flight GLBs. Run with NumPy and Pillow."""
import io
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
CELL = .006  # metres
FILES = ['aircraft/as33/AS33-18m.glb', 'aircraft/as33-me/AS33-Me-electric.glb']


class Asset:
    def __init__(self, path):
        self.path = path
        data = path.read_bytes()
        size = struct.unpack_from('<I', data, 12)[0]
        self.doc = json.loads(data[20:20+size])
        self.buf = bytearray(data[28+size:28+size+self.doc['buffers'][0]['byteLength']])
        self.nodes = {n['name']: n for n in self.doc['nodes']}

    def array(self, key):
        a = self.doc['accessors'][key]
        v = self.doc['bufferViews'][a['bufferView']]
        dtype = np.dtype({5123:'<u2', 5125:'<u4', 5126:'<f4'}[a['componentType']])
        cols = {'VEC2':2, 'VEC3':3, 'SCALAR':1}[a['type']]
        return np.ndarray((a['count'], cols), dtype, self.buf,
                          v.get('byteOffset', 0)+a.get('byteOffset', 0),
                          (v.get('byteStride', cols*dtype.itemsize), dtype.itemsize)).copy()

    def primitives(self, node):
        return self.doc['meshes'][node['mesh']]['primitives']

    def triangles(self, node):
        # All selected cast meshes are scene roots. Apply glTF TRS in metre space.
        assert self.doc['nodes'].index(node) in self.doc['scenes'][self.doc.get('scene', 0)]['nodes']
        assert 'matrix' not in node
        x,y,z,w = node.get('rotation', [0,0,0,1])
        rot = np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],
                        [2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],
                        [2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
        for p in self.primitives(node):
            v = self.array(p['attributes']['POSITION'])*node.get('scale', [1,1,1])
            yield (np.einsum('ij,nj->ni', rot, v) + node.get('translation', [0,0,0]))[self.array(p['indices']).reshape(-1,3)]

    def append_view(self, data):
        self.buf.extend(bytes(-len(self.buf)%4))
        views = self.doc['bufferViews']
        views.append(dict(buffer=0, byteOffset=len(self.buf), byteLength=len(data)))
        self.buf.extend(data)
        return len(views)-1

    def image(self, index):
        image = self.doc['images'][self.doc['textures'][index]['source']]
        view = self.doc['bufferViews'][image['bufferView']]
        off = view.get('byteOffset',0)
        return Image.open(io.BytesIO(self.buf[off:off+view['byteLength']])).convert('RGB').getchannel('R')

    def bind(self, p, image, channel, label, strength):
        stream = io.BytesIO()
        image.save(stream, format='PNG', optimize=True)
        images, textures, materials = (self.doc[k] for k in ['images','textures','materials'])
        images.append(dict(name=label, mimeType='image/png', bufferView=self.append_view(stream.getvalue())))
        textures.append(dict(source=len(images)-1))
        mat = materials[p['material']].copy()
        mat['occlusionTexture'] = dict(index=len(textures)-1, texCoord=channel, strength=strength)
        materials.append(mat)
        p['material'] = len(materials)-1

    def save(self):
        self.doc['buffers'][0]['byteLength'] = len(self.buf)
        j = json.dumps(self.doc, separators=(',',':'), ensure_ascii=False).encode()
        j += b' '*(-len(j)%4)
        self.buf.extend(bytes(-len(self.buf)%4))
        out = self.path.with_suffix('.ao.tmp')
        out.write_bytes(struct.pack('<4s4I', b'glTF',2,28+len(j)+len(self.buf),len(j),0x4e4f534a)
                        + j + struct.pack('<2I',len(self.buf),0x004e4942) + self.buf)
        out.replace(self.path)


def visibility_grid(triangles, lo, hi):
    cells = np.zeros(np.ceil((hi-lo)/CELL).astype(int)+1, bool)
    tri = np.concatenate(triangles)
    tri = tri[np.all(tri.max(1)>=lo,1) & np.all(tri.min(1)<=hi,1)]
    edges = np.roll(tri,-1,axis=1)-tri
    steps = np.maximum(1,np.ceil(np.linalg.norm(edges,axis=2).max(1)/(CELL*.68)).astype(int))
    for n in np.unique(steps):
        u,v = np.tril_indices(n+1)
        weights = np.stack([(n-u)/n,(u-v)/n,v/n], axis=1)
        group = tri[steps==n]
        for start in range(0,len(group),max(1,100000//len(u))):
            block = group[start:start+max(1,100000//len(u))]
            xyz = np.einsum('pj,bjk->bpk',weights,block).reshape(-1,3)
            pos = np.floor((xyz-lo)/CELL).astype(int)
            pos = pos[np.all((pos>=0)&(pos<cells.shape),axis=1)]
            cells[tuple(pos.T)] = True
    return cells


def contact(vertices, normals, cells, lo, radius):
    # Integrate cosine-weighted hemisphere visibility over a fixed spherical lattice.
    amount = np.zeros(len(vertices))
    weight = np.zeros(len(vertices))
    for i in range(64):
        y = 1-2*(i+.5)/64
        a = i*2.39996323
        r = np.sqrt(1-y*y)
        direction = np.array([r*np.cos(a),y,r*np.sin(a)])
        cosine = np.maximum(0,np.einsum('ij,j->i',normals,direction))
        strength = np.zeros(len(vertices))
        for distance in np.arange(CELL, radius, CELL):
            pos = np.floor((vertices+normals*.002+distance*direction-lo)/CELL).astype(int)
            valid = np.all((pos>=0)&(pos<cells.shape),axis=1)
            hit = np.flatnonzero(valid)
            hit = hit[cells[tuple(pos[hit].T)]]
            strength[hit] = np.maximum(strength[hit],(1-distance/radius)**2)
        amount += strength*cosine
        weight += cosine
    return amount/np.maximum(weight,1e-8)


def bake_chart(uv, indices, amount, size):
    # Rasterize interpolated visibility in the receiver's actual glTF UV chart.
    pixels = np.zeros((size[1],size[0]),np.uint8)
    xy = uv*np.asarray(size)-.5
    for ids in indices[amount[indices].max(1)>.003]:
        a,b,c = xy[ids]
        low = np.maximum(0,np.ceil(np.minimum(np.minimum(a,b),c)).astype(int))
        high = np.minimum(np.asarray(size)-1,np.floor(np.maximum(np.maximum(a,b),c)).astype(int))
        if np.any(high<low): continue
        dx,dy = b-a
        ex,ey = c-a
        det = dx*ey-dy*ex
        if abs(det)<1e-8: continue
        x0,y0 = low
        x1,y1 = high+1
        y,x = np.ogrid[y0:y1,x0:x1]
        u = ((x-a[0])*ey-(y-a[1])*ex)/det
        v = ((y-a[1])*dx-(x-a[0])*dy)/det
        s,t,q = amount[ids]
        values = np.where((u>=0)&(v>=0)&(u+v<=1),s+u*(t-s)+v*(q-s),0)
        region = pixels[y0:y1,x0:x1]
        np.maximum(region,(255*np.clip(values,0,1)).astype(np.uint8),out=region)
    return np.asarray(Image.fromarray(pixels).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(.7)))/255


def bake(path):
    asset = Asset(path)
    if any(i.get('name','').startswith('AS33 assembled contact /') for i in asset.doc['images']):
        print(path.name,'already baked')
        return
    for name,node in asset.nodes.items():
        exterior = name=='Fuselage • faired shell'
        console = name.endswith('fitted console liner')
        if not (exterior or console or name=='Cockpit liner'): continue
        primitives = asset.primitives(node)
        positions = [asset.array(p['attributes']['POSITION']) for p in primitives]
        points = np.concatenate(positions)
        radius = .12 if exterior else .075
        lo,hi = points.min(0)-radius,points.max(0)+radius
        cast = [k for k in asset.nodes if 'mesh' in asset.nodes[k] and (
            ('fixed root fairing' in k or 'Inner panel • AS 33' in k or k.endswith(' stabilizer')) if exterior
            else (k in ['Seat cushion','Reclined seat back','Seat | contoured rear shell'] or
                  (not console and ('fitted console liner' in k or 'moulded upper channel' in k))))]
        cells = visibility_grid([t for k in cast for t in asset.triangles(asset.nodes[k])],lo,hi)
        for i,(p,verts) in enumerate(zip(primitives,positions)):
            normals = asset.array(p['attributes']['NORMAL'])
            amount = contact(verts,normals,cells,lo,radius)
            old = asset.doc['materials'][p['material']].get('occlusionTexture')
            if old:
                channel = old.get('texCoord',0)
                uv = asset.array(p['attributes'][f'TEXCOORD_{channel}'])
                base = asset.image(old['index'])
            else:
                # Separate charts for each console surface, projected along its dominant normal.
                axes = np.argsort(np.abs(normals).mean(0))[:2]
                uv = verts[:,axes]
                uv = (.01+.98*(uv-uv.min(0))/np.maximum(np.ptp(uv,axis=0),1e-6)).astype('<f4')
                channel = 1
                assert 'TEXCOORD_1' not in p['attributes']
                acc = asset.doc['accessors']
                acc.append(dict(bufferView=asset.append_view(uv.tobytes()),componentType=5126,type='VEC2',count=len(uv)))
                p['attributes']['TEXCOORD_1'] = len(acc)-1
                base = Image.new('L',(512,256),255)
            shade = bake_chart(uv,asset.array(p['indices']).reshape(-1,3),amount,base.size)
            result = np.rint(np.asarray(base)*(1-(.44 if exterior else .58)*shade)).astype(np.uint8)
            label = f'AS33 assembled contact / {name} / {i}'
            strength = .52 if name=='Cockpit liner' else (old or {}).get('strength',1)
            asset.bind(p,Image.fromarray(result),channel,label,strength)
            print(label,'changed texels',np.count_nonzero(result!=np.asarray(base)),flush=True)
    asset.save()


if __name__=='__main__':
    for file in FILES: bake(ROOT/file)
