"""Build the Me console pair in the game export. Dimensions are metres.
Reference: the open-canopy AS 33 Me photo and Nordic Gliding IMG_0252.
The independent port and starboard control assemblies keep their authored frames.
"""
import json
import math
import random
import struct
import zlib
from pathlib import Path
from bisect import bisect_right

path = Path(__file__).resolve().parents[1] / 'aircraft/as33-me/AS33-Me-electric.glb'
raw = path.read_bytes()
end = 20 + struct.unpack_from('<I', raw, 12)[0]
doc = json.loads(raw[20:end])
data = bytearray(raw[end+8:end+8+doc['buffers'][0]['byteLength']])
nodes = {n['name']: n for n in doc['nodes']}
previous=nodes['Port | fitted console liner'].get('extras', {}).get('photoConsole')
if previous == 5:
    raise SystemExit('Console pair already fitted')

def view(payload):
    data.extend(bytes(-len(data)%4))
    doc['bufferViews'].append(dict(buffer=0, byteOffset=len(data), byteLength=len(payload)))
    data.extend(payload)
    return len(doc['bufferViews'])-1

def accessor(values, fmt, kind, position=False):
    descriptor = dict(bufferView=view(b''.join(struct.pack('<'+fmt,*v) for v in values)),
                      count=len(values),componentType=5123 if fmt=='H' else 5126,type=kind)
    if position:
        descriptor.update(min=list(map(min,zip(*values))),max=list(map(max,zip(*values))))
    doc['accessors'].append(descriptor)
    return len(doc['accessors'])-1

def png(w,h,pixels):
    def chunk(kind,body):
        return struct.pack('>I',len(body))+kind+body+struct.pack('>I',zlib.crc32(kind+body))
    lines=b''.join(b'\0'+pixels[y*w*3:(y+1)*w*3] for y in range(h))
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(lines,9))+chunk(b'IEND',b'')

def texture(name,w,h,pixels):
    doc['images'].append(dict(name=name,bufferView=view(png(w,h,pixels)),mimeType='image/png'))
    doc['textures'].append(dict(source=len(doc['images'])-1))
    return dict(index=len(doc['textures'])-1)

# A complete UV strip across the cushion. Sewn rows turn around at the ends.
# Pigment, needle holes and thread relief share the same bake.
w,h=2048,256
rng=random.Random(33)
heights=[]; colour=bytearray()
for j in range(h):
    for i in range(w):
        x=min(i+.5,w-i-.5)*640/w
        y=min(j+.5,h-j-.5)*72/h
        r=4
        dx,dy=max(0,r+3-x),max(0,r+3-y)
        if x>=r+3:
            dist=y-3
            along=(i+.5)*640/w
        elif y>=r+3:
            dist=x-3
            along=(j+.5)*72/h
        else:
            dist=r-math.hypot(dx,dy)
            along=math.atan2(dx,dy)*r
        phase=(along%4.2)-2.1
        crown=max(0,1-(phase/1.45)**4-(dist/.40)**2)**.6
        hole=math.exp(-((abs(phase)-1.40)/.38)**2-(dist/.48)**2)
        grain=rng.random()-.5
        heights.append(.065*grain+.20*crown-.13*hole)
        base=52+5*grain-9*hole+62*crown
        colour.extend(round(base+delta) for delta in (-2,0,1))
normal=bytearray()
for j in range(h):
    for i in range(w):
        a=(heights[j*w+max(0,i-1)]-heights[j*w+min(w-1,i+1)])/(2*640/w)
        b=(heights[min(h-1,j+1)*w+i]-heights[max(0,j-1)*w+i])/(2*72/h)
        length=math.sqrt(1+a*a+b*b)
        normal.extend(round(127.5*(1+k/length)) for k in (a,b,1))
if previous:
    shell=next(i for i,m in enumerate(doc['materials']) if m['name']=='Me console | satin graphite shell')
else:
    base_map=texture('Me console | sewn charcoal leather',w,h,colour)
    normal_map=texture('Me console | leather grain and needle holes',w,h,normal)
    shell=len(doc['materials'])
    doc['materials'].extend([
        dict(name='Me console | satin graphite shell',pbrMetallicRoughness=dict(baseColorFactor=[.044,.049,.052,1],roughnessFactor=.51,metallicFactor=0)),
        dict(name='Me console | stitched leather insert',normalTexture=normal_map,pbrMetallicRoughness=dict(baseColorTexture=base_map,roughnessFactor=.68,metallicFactor=0))
    ])

# Stations follow the cockpit tub and narrow towards each end. The working
# shelf follows the gear slot and both backrest bush seats on the starboard side.
# z, inner edge, outer edge, shelf elevation, bottom of moulding
stations=[
 (-1.604,.269,.284,.501,.464),(-1.580,.252,.286,.503,.438),
 (-1.541,.234,.288,.499,.399),(-1.490,.225,.291,.495,.398),
 (-1.420,.214,.293,.516,.407),(-1.350,.207,.294,.517,.414),
 (-1.270,.202,.294,.517,.421),(-1.214,.200,.293,.539,.427),
 (-1.162,.201,.292,.550,.430),(-1.095,.199,.287,.551,.429),
 (-1.040,.191,.254,.550,.426),(-1.002,.189,.230,.549,.449),
 (-.966,.201,.215,.547,.511)]
zs=[s[0] for s in stations]
def station(z):
    i=min(len(zs)-2,max(0,bisect_right(zs,z)-1))
    t=(z-zs[i])/(zs[i+1]-zs[i])
    values=[]
    for k in range(1,5):
        a,b=stations[i][k],stations[i+1][k]
        def slope(j):
            if j in (0,len(zs)-1): return 0
            l=(stations[j][k]-stations[j-1][k])/(zs[j]-zs[j-1])
            r=(stations[j+1][k]-stations[j][k])/(zs[j+1]-zs[j])
            return 2*l*r/(l+r) if l*r>0 else 0
        values.append(a+(b-a)*t*t*(3-2*t)+(zs[i+1]-zs[i])*t*(1-t)*((1-t)*slope(i)-t*slope(i+1)))
    return values

def section(z,sign):
    x,out,top,bottom=station(z)
    # Outboard edge follows the measured cockpit tub. The port fascia carries
    # the selector track on its vertical face; the low return carries the trim.
    wall=.305-.021*max(0,min(1,(z+1.25)/.29))
    face=min(wall-.016, x+.061)
    if sign<0:
        # Leave a narrow mounting land under the gear slot and backrest feet.
        face=min(face,.261)
    # The long port rail runs below the canopy without the raised shelf hump.
    if sign>0:
        top=.557-.010*max(0,(-1.35-z)/.254)
    foot=min(face-.008,x+.04)
    if sign>0:
        # Recess the padding immediately behind the trim rail. Fade into the
        # existing sidewall beyond the fixed plate and both slider end stops.
        t=max(0,min(1,(z+1.46)/.045,(-1.27-z)/.045))
        foot+=(max(.280,foot)-foot)*t*t*(3-2*t)
    trim_land=.415 if sign>0 else min(bottom,top-.054)
    base=min(bottom,trim_land-.009)
    return [(sign*xx,yy,z) for xx,yy in [
        (wall,top),(face+.009,top),(face+.004,top-.001),(face,top-.004),
        (face-.001,top-.019),(face-.001,top-.027),
        (face,top-.031),(face-.001,top-.034),
        ((face+foot)/2,(top-.034+trim_land+.008)/2),(foot,trim_land+.009),
        (foot-.002,trim_land+.005),(foot-.006,trim_land+.002),
        (min(foot-.007,.176) if sign>0 else foot-.009,trim_land),
        (min(foot-.007,.176) if sign>0 else foot-.009,base),(wall,base) ]]

def primitive(pos,uv,tris,mat):
    normals=[[0.,0.,0.] for _ in pos]
    for a,b,c in tris:
        u=[pos[b][k]-pos[a][k] for k in range(3)]
        v=[pos[c][k]-pos[a][k] for k in range(3)]
        n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
        for idx in (a,b,c):
            for k in range(3): normals[idx][k]+=n[k]
    for n in normals:
        length=math.hypot(*n) or 1
        for k in range(3):n[k]/=length
    return dict(material=mat,attributes=dict(POSITION=accessor(pos,'fff','VEC3',True),NORMAL=accessor(normals,'fff','VEC3'),TEXCOORD_0=accessor(uv,'ff','VEC2')),indices=accessor([(i,) for tri in tris for i in tri],'H','SCALAR'))

for side,sign in [('Port',1),('Starboard',-1)]:
    if side=='Starboard' and previous in (3,4):
        continue
    name=side+' | fitted console liner'
    node=nodes[name]
    sections=[section(zs[0]+(zs[-1]-zs[0])*i/96,sign) for i in range(97)]
    # Give the swivel outlet its own moulded seat. Subdivide the sidewall
    # locally in height so the round socket can blend back into the fascia.
    if sign<0:
        refined=[]
        for row in sections:
            new=[]
            for j,(a,b) in enumerate(zip(row,row[1:])):
                for k in range(4):
                    t=k/4
                    x,y,z=(a[m]+(b[m]-a[m])*t for m in range(3))
                    radius=math.hypot(y-.500,z+1.166)
                    blend=min(1,max(0,(.056-radius)/.028))
                    blend=blend*blend*(3-2*blend)
                    x-=max(0,x+.2634)*blend
                    new.append((x,y,z))
            refined.append(new+[row[-1]])
        sections=refined
    parts=[]
    for start,stop,mat in [(0,6,shell),(6,10,shell+1),(10,14,shell)]:
        if sign<0: start,stop=start*4,stop*4
        pos=[];uv=[];tris=[]
        stride=stop-start+1
        for i,row in enumerate(sections):
            lengths=[0.]
            for j in range(start,stop):
                lengths.append(lengths[-1]+math.dist(row[j],row[j+1]))
            for j in range(start,stop+1):
                pos.append(row[j])
                uv.append((i/96,lengths[j-start]/lengths[-1]))
                if i and j>start:
                    d=len(pos)-1;a=d-stride-1
                    tris.extend([(a,d-stride,d),(a,d,d-1)])
        if sign<0: tris=[(a,c,b) for a,b,c in tris]
        parts.append(primitive(pos,uv,tris,mat))
    # Close both ends into the tub and the rear of the deck.
    caps=[];faces=[]
    for idx in (0,-1):
        edge=sections[idx];off=len(caps)
        caps+=edge
        center=len(caps);caps.append(tuple(sum(v[k] for v in edge)/len(edge) for k in range(3)))
        for j in range(len(edge)):
            tri=(center,off+j,off+(j+1)%len(edge))
            faces.append(tri if (idx==-1)==(sign>0) else tri[::-1])
    parts.append(primitive(caps,[(0,0)]*len(caps),faces,shell))
    doc['meshes'][node['mesh']]['primitives']=parts
    node.setdefault('extras',{})['photoConsole']=3
    nodes[name+' | upholstery stitching'].pop('mesh',None)

if previous not in (3,4):
    # Put the existing animated assemblies on their new mounting faces. Static
    # parents keep their authored pivots and the simulator's local travel intact.
    def move_group(name, delta, names):
        members=[doc['nodes'].index(nodes[key]) for key in names]
        group=len(doc['nodes'])
        doc['nodes'].append(dict(name=name,translation=[delta,0,0],children=members))
        for scene in doc['scenes']:
            if all(i in scene['nodes'] for i in members):
                scene['nodes']=[i for i in scene['nodes'] if i not in members]+[group]
                return
        raise ValueError('Console controls must share a scene root: '+name)

    move_group('Port flap track mount',.061,[
        'Flap selector carriage','Flap selector | detent scale backing','Flap | recessed slide channel',
        *[name for name in nodes if name.startswith('Flap scale |')]])
    move_group('Port airbrake track mount',.062,['Airbrake carriage','Airbrake | recessed slide channel'])
    move_group('Port tow cable mount',.061,['Tow release pull'])
    nodes['Tow release | liner fairlead']['translation'][0]+=.061
    move_group('Starboard gear track mount',-.035,['Landing gear cockpit selector',
        'Gear selector | guide surround','Gear selector | recessed slot'])
    move_group('Starboard backrest mount',-.042,['Backrest adjustment handle'])
    for name,n in nodes.items():
        if name.startswith('Backrest | seated bush'):
            n['translation']=[-.042,0,0]
    move_group('Starboard outlet mount',-.043,['Starboard | eyeball ventilation housing',
        'Swivel vent | rolled bezel and deep bore','Vent | recessed guide vane','Vent | recessed guide vane.001'])
    move_group('Starboard ballast mount',-.060,['Starboard | ballast switch plate',
        *[key for key in nodes if key.startswith(('Ballast | indicator','Ballast switch pivot','Ballast | valve placard'))]])

# Fit the scale proud of the curved rail, and seat the trim plate on the
# exposed portion of the low ledge, clear of the seat bolster.
for name,n in nodes.items():
    if previous != 4 and (name.startswith('Flap scale |') or name=='Flap selector | detent scale backing'):
        xyz=n.setdefault('translation',[0,0,0])
        xyz[0]-=.015
    if name in ('Trim indicator | thumb slider','Trim indicator | guide plate','Trim indicator | travel slot'):
        n['translation'][0]=.019
        n['translation'][1]=-.0935
for side in ('Port','Starboard'):
    nodes[side+' | fitted console liner']['extras']['photoConsole']=5

# Drop unreachable thread meshes and remap remaining node references.
used=sorted({n['mesh'] for n in doc['nodes'] if 'mesh' in n})
remap={old:new for new,old in enumerate(used)}
doc['meshes']=[doc['meshes'][i] for i in used]
for node in doc['nodes']:
    if 'mesh' in node: node['mesh']=remap[node['mesh']]
doc['buffers'][0]['byteLength']=len(data)
data.extend(bytes(-len(data)%4))
encoded=json.dumps(doc,separators=(',',':')).encode()
encoded+=b' '*(-len(encoded)%4)
out=path.with_suffix('.glb.tmp')
out.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(encoded)+len(data),len(encoded),0x4e4f534a)+encoded+struct.pack('<II',len(data),0x004e4942)+data)
out.replace(path)
