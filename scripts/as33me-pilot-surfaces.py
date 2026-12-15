"""Dress the original PF collection in the Flightline AS 33 Me working blend.

Run on a copy of the original 46-part or optimized 44-part pilot in background Blender. Keep both
native control hooks and the material sources, then run as33me-export-pilot.py.
"""
import math
from pathlib import Path
import struct
import sys
import tempfile
import zlib

import bpy
import numpy as np
from mathutils import Vector, noise

scene = bpy.context.scene


def select(obj):
    for other in bpy.context.selected_objects:
        other.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def parts():
    return sorted((o for o in scene.objects if o.type == 'MESH' and o.name.startswith('PF.')),
                  key=lambda o: o.name)


def label(obj):
    return obj.name.split('.')[-1]


def style_laces(obj):
    # The original shoe has ten crossovers, then the two knot loops. Flatten
    # their circular sections into woven tapes while preserving their paths.
    m = obj.data
    assert len(m.vertices) == (110 + 56) * 7
    for k in range(166):
        row = [m.vertices[k * 7 + i] for i in range(7)]
        centre = sum((v.co for v in row), Vector()) / 7.
        across = (row[1].co - row[-1].co).cross(row[0].co - centre).normalized()
        depth = Vector((0, 1, .15))
        depth = (depth - across * across.dot(depth)).normalized()
        for v in row:
            d = v.co - centre
            lift = depth * d.dot(depth)
            v.co = centre + (d - lift) * (1.53 if k < 110 else 1.25) + lift * .60
    m.update()


def lace_keeper(side):
    # The small woven keeper is sewn to the top of the tongue. It follows
    # the actual fitted upper curved surface instead of a floating decal.
    tongue = scene.objects['PF.' + side + 'F.Tongue']
    upper = scene.objects['PF.' + side + 'F.Airknit']
    sign = 1 if side == 'L' else -1
    patches = []
    for z in (494, 495, 497, 499, 502, 504, 505, 506):
        row = []
        width = 10 if z in (494, 506) else 11.5
        for f in (-1, -.90, -.5, 0, .5, .90, 1):
            x = sign * (109 + width * f)
            origin = Vector((x*.001, .910, z*.001))
            hits = [o.ray_cast(origin, Vector((0,-1,0))) for o in (tongue, upper)]
            p = max((hit[1] for hit in hits if hit[0]), key=lambda p:p.y).copy()
            p.y += .00036 if abs(f) == 1 or z in (494,506) else .00113
            row.append(p)
        patches.append(row)
    vertices = [p for row in patches for p in row]
    faces = []
    for j in range(7):
        for i in range(6):
            a = j*7 + i
            f = (a, a+7, a+8, a+1)
            faces.append(f if sign > 0 else f[::-1])
    name = 'PF.' + side + 'F.Keeper'
    m = bpy.data.meshes.new(name)
    m.from_pydata(vertices, [], faces)
    m.update()
    ob = bpy.data.objects.new(name, m)
    tongue.users_collection[0].objects.link(ob)
    ob.parent = tongue.parent
    ob.matrix_parent_inverse = tongue.matrix_parent_inverse.copy()
    ob.matrix_basis = tongue.matrix_basis.copy()
    mat = bpy.data.materials.get('PF | Tongue keeper')
    if mat is None:
        mat = scene.objects['PF.LF.Webbing'].active_material.copy()
        mat.name = 'PF | Tongue keeper'
    m.materials.append(mat)


# The two natural grid axes are circumference and distance along each limb.
# Keep the underside split so the grain never swims on a moving forearm.
def cloth_uv(obj):
    m, key = obj.data, label(obj)
    cols, wrap, scale = {
        'Denim': (40, 6., .064), 'Cuff': (126, 4., .050),
        'Sleeve': (40, 4., .056), 'Airknit': (28, 4., .050),
        'Sock': (28, 4., .050), 'Collar': (28, 4., .050),
    }[key]
    assert len(m.vertices) % cols == 0
    rows = len(m.vertices) // cols
    coords = np.array([tuple(v.co) for v in m.vertices]).reshape(rows, cols, 3)
    centres = coords.mean(axis=1)
    v = np.r_[0, np.cumsum(np.linalg.norm(np.diff(centres, axis=0), axis=1))] / scale
    layer = m.uv_layers.new(name='PF grain')
    for face in m.polygons:
        us = [((i%cols)/cols+.25)%1 for i in face.vertices]
        split = len(us) == 4 and max(us)-min(us) > .5
        for j, i, u in zip(face.loop_indices, face.vertices, us):
            if split and u < .5:
                u += 1
            layer.data[j].uv = (u*wrap, v[i//cols])


def simplify(obj, ratio):
    # Operate only on topology in the bind pose. Hooks stay in the stack.
    select(obj)
    modifier = obj.modifiers.new('PF detail budget', 'DECIMATE')
    modifier.ratio = ratio
    bpy.ops.object.modifier_move_to_index(modifier=modifier.name, index=0)
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    obj.data.update()


def mapped_uv(obj):
    m, key = obj.data, label(obj)
    if key == 'Skin':
        select(obj)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=.001)
        bpy.ops.object.mode_set(mode='OBJECT')
        tex = m.uv_layers.active
        tex.name = 'PF grain'
        # Retain a physical 36 mm tile size after packing the islands.
        m.calc_loop_triangles()
        area = 0.
        for tri in m.loop_triangles:
            a,b,c = (tex.data[i].uv for i in tri.loops)
            area += abs((b-a).cross(c-a)) * .5
        factor = math.sqrt(sum(f.area for f in m.polygons)/area)/.036
        for loop in tex.data:
            loop.uv *= factor
        return
    tex = m.uv_layers.new(name='PF grain')
    for f in m.polygons:
        if key == 'Keeper':
            for i, n in zip(f.loop_indices, f.vertices):
                tex.data[i].uv = ((n%7)/6, (n//7)/7)
            continue
        # The flat tongue, laces and suede panels follow their rest plane.
        for i, n in zip(f.loop_indices, f.vertices):
            x,y,z = m.vertices[n].co
            tex.data[i].uv = ((x+.27*y)/.046, (z+.42*y)/.046)


def tailor():
    for side in ('L','R'):
        lace_keeper(side)
    ratios = {'Cuff':.245, 'Sleeve':.54, 'Denim':.54, 'Laces':.78,
              'Airknit':.61, 'Midsole':.58, 'Tread':.58, 'Eyelets':.56,
              'Webbing':.70, 'Piping':.49, 'Thread':.63, 'ToeGuard':.84,
              'Counter':.74, 'Nails':.76, 'Cuticle':.62, 'Ivory':.62}
    for obj in parts():
        key = label(obj)
        # Both the flatlock and the denim topstitch are now textured seams.
        if key in ('Binding', 'Stitch'):
            bpy.data.objects.remove(obj, do_unlink=True)
            continue
        if key == 'Laces':
            style_laces(obj)
        if key in ('Denim','Cuff','Sleeve','Airknit','Sock','Collar'):
            cloth_uv(obj)
        if obj.name == 'PF.LH.Skin':
            simplify(obj, .64)
        elif key in ratios:
            simplify(obj, ratios[key])
        if not obj.data.uv_layers:
            mapped_uv(obj)
        for f in obj.data.polygons:
            f.use_smooth = True
        obj.select_set(False)
        print(obj.name, len(obj.data.loop_triangles), len(obj.data.uv_layers),
              'weights', len(obj.vertex_groups), flush=True)
    print('Pilot triangles', sum(len(obj.data.loop_triangles) for obj in parts()))


# Channels hold independent linear relief fields. All fields, including the
# random components, tile exactly. The viewer can mip-filter the fibre scale.
def micro_fields(n=512):
    rng = np.random.default_rng(33241)
    x,y = np.meshgrid(np.arange(n)/n, np.arange(n)/n)
    tau = math.tau
    def wave(t):
        return np.cos(tau*t)
    def field(rx, ry=None):
        # Periodic value-noise bands. Smooth interpolation avoids
        # taking gradients across steps when viewed at the closest zoom.
        ry = ry or rx
        table = rng.normal(size=(ry,rx))
        a,b = x*rx,y*ry
        i,j = a.astype(int),b.astype(int)
        u,v = a-i,b-j
        u,v = u*u*(3-2*u),v*v*(3-2*v)
        return ((1-u)*table[j,i]+u*table[j,(i+1)%rx])*(1-v) + (
            (1-u)*table[(j+1)%ry,i]+u*table[(j+1)%ry,(i+1)%rx])*v

    def gaussian(d, width):
        return np.exp(-np.square(d/width))

    # Small irregular polygons, selected pore centres and two scales of
    # mottling. Distances are computed on a torus so the wrap is invisible.
    nx,ny = 56,74
    u,v = nx*x+.14*field(13),ny*y+.17*field(11)
    cells = rng.uniform(.09,.91,(ny,nx,3))
    near = np.full_like(x,10)
    second = near.copy()
    pores = np.zeros_like(x)
    for dy in (-1,0,1):
        for dx in (-1,0,1):
            i,j = np.floor(u).astype(int)+dx,np.floor(v).astype(int)+dy
            seed = cells[j%ny,i%nx]
            d = np.hypot(u-i-seed[:,:,0],v-j-seed[:,:,1])
            second = np.minimum(second,np.maximum(near,d))
            near = np.minimum(d,near)
            pores += gaussian(d,.148)*np.clip((seed[:,:,2]-.61)*3,0,1)
    skin = (.56 - .174*gaussian(second-near,.118)-.35*pores + .056*field(18)
            + .045*field(54)+.053*field(n)+.041*field(6,9))
    skin -= .23*np.clip(field(84)-1.82,0,1)

    # Indigo warp over three picks of ecru weft, displaced by one at each
    # row. Slubs, faded ridges and warp streaks remain after minification.
    warp = 144*x+.31*field(9,12)+.084*field(34,8)
    pick = 124*y+.23*field(9)+.085*field(7,45)
    across = (warp+pick)*.25
    pale = np.power(np.maximum(0,.5+.5*wave(across)),3)
    denim = (.429+.232*pale+.085*wave(warp)*(1-pale)+.064*wave(pick)*pale
             + .049*field(121,21)+.047*field(18,80)+.025*field(33,12)
             + .043*field(9)+.067*field(n)+.024*field(230,12))
    denim += .13*np.clip(field(8,62)-1.55,0,1)
    # Fine broken basket weave with a slightly denser reinforcement grid.
    a,b = 151*x+9*y+.08*field(22),151*y-9*x+.055*field(17)
    jacket = (.48+.073*wave(a)+.066*wave(b)+.087*wave(80*x-71*y)
              +.042*field(22,59)+.057*field(n)+.037*field(11,10))
    jacket += .066*(np.power(.5+.5*wave(12*x),16)+np.power(.5+.5*wave(12*y),16))
    # A staggered open knit on the vamp, with a second finer yarn between holes.
    row = 32*y+.026*field(8)
    col = 24*x + .5*np.round(row)+.025*field(10)
    eye = np.hypot((col-np.round(col))/.39,(row-np.round(row))/.492)
    shoe = (.594-.433*gaussian(eye,.65)+.109*gaussian(eye-.89,.193)
            + .052*wave(100*x+64*y)+.04*wave(104*x-64*y)+.056*field(256)+.037*field(12))
    return np.stack([skin,denim,jacket,shoe],axis=-1)


def tailoring_fields():
    # 192 by 24 mm. The fold and the two individual rows of topstitch
    # occupy the central strip. The last channels are knit and shell trim.
    x,y = np.meshgrid(np.arange(1024)*192./1024-96,np.arange(128)*24./128)
    def g(p,r):
        return np.exp(-(p/r)**2)
    def line(d,period,width):
        hole = abs((y+period*.5)%period-period*.5)
        return g(d,width) * (1.-.96*g(hole,.32))*(.90+.10*np.sin(17*y))
    p = x+.19*np.sin(y*math.tau/24)
    fold = .50+.24*g(abs(p)-1.68,1.45)-.32*g(p,.69)-.15*g(abs(p)-3.2,.55)+.068*g(p,9.)
    thread = line(abs(p)-1.78,4.,.375)
    k = x*(21/192)*math.tau+.041*np.cos(y*math.tau)
    knit = .49+.205*np.cos(k)+.087*np.cos(2*k)+.07*np.cos(8*k+np.sin(y*math.tau))
    knit += .12*np.cos(y*math.tau*24/24+np.cos(k)*2.35)
    # Tonal needle holes and soft puckering along the softshell seams.
    tape = .5-.27*g(p,1.25)+.104*g(abs(p)-3.,1.65)+.26*line(abs(p)-2.,3.,.38)
    return np.stack([fold,thread,knit,tape],axis=-1)


def packed_map(directory,name,fields):
    # Store texture data directly, without applying the scene's view transform.
    # Quantize only the noisy micrometre-scale channels. One level represents
    # less than a micron on skin and about six microns in the shoe knit.
    levels = 127 if fields.shape[0] == 512 else 255
    rgba = np.rint(np.rint(np.clip(fields,0,1)*levels)*(255/levels)).astype('u1')
    h,w = rgba.shape[:2]
    def chunk(key,payload):
        return struct.pack('>I',len(payload))+key+payload+struct.pack('>I',zlib.crc32(key+payload))
    # The average of the left and previous pixels predicts a smooth fold.
    # Avoid filtering high-frequency yarn before compression.
    samples=rgba[::-1]
    mode=2 if samples.shape[2]==3 else 6
    if mode==2:
        padded=np.pad(samples.astype('u2'),((1,0),(1,0),(0,0)))
        pred=(padded[1:,:-1]+padded[:-1,1:])//2
        samples=(samples-pred).astype('u1')
    method=b'\x03' if mode==2 else b'\x00'
    raw=b''.join(method+line.tobytes() for line in samples)
    path = directory/(name+'.png')
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,mode,0,0,0))
                     +chunk(b'IDAT',zlib.compress(raw,8))+chunk(b'IEND',b''))
    image = bpy.data.images.load(str(path))
    image.name = name
    image.colorspace_settings.name = 'Non-Color'
    image.alpha_mode = 'CHANNEL_PACKED'
    image.pack()
    image.filepath_raw = '//'+name+'.png'
    image.use_fake_user = True
    return image


# ID is an exact switch shared by the six skinned draws. Each colour pair
# describes unbleached pigment and its brighter variation in sRGB.
FINISH = {
    'Grip skin':   (0, '9b5e42', 'd59b74', .553),
    'Skin':        (0, '9b5e42', 'd59b74', .553),
    'Cuticle':     (0, 'ae7058', 'd8977c', .58),
    'Indigo':      (1, '091934', '204067', .823),
    'Softshell':   (2, '0c1018', '1d222c', .657),
    'Rib knit':    (3, '141612', '262920', .805),
    'Shoe mesh':   (4, '1e2f3e', '435e71', .787),
    'Toe cap':     (5, '141e27', '273641', .774),
    'Webbing':     (6, '111b26', '283644', .66),
    'Laces':       (7, '64737c', '98a5a4', .78),
    'Tread':       (8, '11161b', '21252a', .67),
    'EVA':         (8, '858984', 'b5b8b0', .71),
    'Instep tape': (6, '88993c', 'c4d45d', .53),
    'Welt':        (8, '445160', '5c6979', .54),
    'Thread':      (7, '667279', 'a7afaf', .80),
    'Eyelets':     (9, '49535b', '778592', .39),
    'Nail bed':    (10,'b27568', 'dc9f90', .382),
    'Free edge':   (10,'bc8975', 'deb49f', .39),
    'Tongue keeper': (11,'121a23', '273442', .67),
}


def linear(code):
    def channel(i):
        q = int(code[i:i+2],16)/255
        return ((q+.055)/1.055)**2.4 if q>.04045 else q/12.92
    return tuple(channel(i) for i in (0,2,4))+(1.,)


def trim_scale(k):
    # Related to the circumferential repeats assigned in cloth_uv().
    return {1:(1/3,64/24,0.), 2:(1/4,56/24,.125),
            3:(1/2,50/24,0.)}[k]


def wear_map(obj):
    # A broad wash across the front of each knee and worn fold crests.
    # The sculpted pressure fit, UV weave and this fade all use the same rest mesh.
    m = obj.data
    dye = m.attributes.new('PF fabric wash','FLOAT','POINT')
    for v in m.vertices:
        x,y,z = v.co
        facing = max(0.,v.normal.z)
        knee = math.exp(-((y-1.119)/.133)**2)
        thigh = math.exp(-((y-1.351)/.22)**2)
        cloudy = noise.noise(v.co*18,noise_basis='PERLIN_ORIGINAL')
        mottled = noise.noise(Vector((53*x,17*y,45*z)),noise_basis='PERLIN_ORIGINAL')
        a = (.025+facing*(.052+.22*knee+.092*thigh)+.070*cloudy+.066*mottled)
        dye.data[v.index].value = max(0.,min(.50,a))


def install_material(mat, detail, trim):
    name = mat.name.split(' | ')[-1]
    k,a,b,rough = FINISH[name]
    mat['PF finish'] = k
    mat.roughness = rough
    mat.diffuse_color = linear(b)
    nt = mat.node_tree
    bs = next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    bs.inputs['Roughness'].default_value = rough
    if k == 0:
        bs.inputs['Subsurface Weight'].default_value = .14
        bs.inputs['Specular IOR Level'].default_value = .22
    if k in (1,2,3,4):
        bs.inputs['Sheen Weight'].default_value = .23 if k == 1 else .15
        bs.inputs['Sheen Tint'].default_value = linear(b)
    nt.nodes['Dye'].inputs[1].default_value = linear(a)
    nt.nodes['Dye'].inputs[2].default_value = linear(b)
    base = bs.inputs['Base Color'].links[0].from_socket
    def node(key,label,x,y):
        n=nt.nodes.new('ShaderNode'+key)
        n.label=n.name=label
        n.location=(x,y)
        return n
    def feed(dst,value):
        if hasattr(value,'node'):
            nt.links.new(value,dst)
        else:
            dst.default_value=value
    def effect(fg,bg,fac,mode,label,x,y):
        n=node('MixRGB',label,x,y)
        n.blend_type=mode
        for dst,value in zip(n.inputs,(fac,bg,fg)):
            feed(dst,value)
        return n.outputs[0]
    def map_channels(image,coord,x,y):
        n=node('TexImage',image.name,x,y)
        n.image=image
        nt.links.new(coord,n.inputs['Vector'])
        sep=node('SeparateColor','Isolate material field',x+310,y)
        nt.links.new(n.outputs[0],sep.inputs[0])
        return (*sep.outputs[:3],n.outputs[1])
    uv=node('UVMap','Rest fabric coordinates',-1430,-1700)
    uv.uv_map='PF grain'
    pores,twill,shell,knit = map_channels(detail,uv.outputs[0],-960,-1680)
    field = {0:pores,1:twill,2:shell,3:shell,4:knit,6:shell,7:shell,11:shell}.get(k,pores)
    fac = {0:.13,1:.62,2:.38,3:.27,4:.75,5:.30,10:.03}.get(k,.25)
    color = effect(field,base,fac,'OVERLAY','Fibre and pore variation',1300,470)
    height = field
    if k in (1,2,3):
        u,v,offset = trim_scale(k)
        m=node('VectorMath','Tailoring pitch',-1190,-2130)
        m.operation='MULTIPLY_ADD'
        nt.links.new(uv.outputs[0],m.inputs[0])
        m.inputs[1].default_value=(u,v,1)
        m.inputs[2].default_value=(offset,0,0)
        fold,thread,rib,tape = map_channels(trim,m.outputs[0],-960,-2170)
        relief = {1:fold,2:tape,3:rib}[k]
        color = effect(relief,color,.78,'OVERLAY','Edge relief',1520,345)
        height = effect(relief,height,.64,'MIX','Compressed fabric',-300,-2000)
        if k == 1:
            wash = node('Attribute','Indigo wear',1310,1200)
            wash.attribute_name = 'PF fabric wash'
            color = effect(linear('426894'),color,wash.outputs['Fac'],'MIX','Worn knee',1550,995)
            color = effect(linear('ba8b59'),color,thread,'MIX','Double needle topstitch',1730,345)
            height = effect(thread,height,.49,'ADD','Stitch relief',-70,-2000)
    bump = node('Bump','Surface relief',1420,-585)
    bump.inputs['Strength'].default_value=.51
    bump.inputs['Distance'].default_value={0:.000075,1:.00043,3:.00053,4:.00054,10:.00002}.get(k,.00016)
    feed(bump.inputs['Height'],height)
    if bs.inputs['Normal'].links:
        feed(bump.inputs['Normal'],bs.inputs['Normal'].links[0].from_socket)
    feed(bs.inputs['Normal'],bump.outputs[0])
    feed(bs.inputs['Base Color'],color)
    bs.location=(2070,500)
    next(n for n in nt.nodes if n.type=='OUTPUT_MATERIAL').location=(2380,520)


# Additional UVs in the bind pose. Each limb gets its own half of the
# atlas. This keeps a wrinkle fixed to the garment, even under skinning.
WIDTH, HEIGHT = 416, 2112
BANDS = {'Denim': (0,896), 'Sleeve': (896,448), 'Skin': (1344,384), 'Shoe': (1728,384)}


def wear_uv(obj):
    m = obj.data
    side = int(obj.name[3] == 'R')
    layer = m.uv_layers.new(name='PF wear')
    grain = m.uv_layers['PF grain']
    key = label(obj)
    for i, loop in enumerate(m.loops):
        u,v = grain.data[i].uv
        x,y,z = m.vertices[loop.vertex_index].co * 1000
        if key == 'Denim':
            u,v = u/6,24+64*v
        elif key == 'Sleeve':
            u,v = u/4,912+56*v
        elif key in ('Skin','Cuticle','Ivory','Nails'):
            u = .5+(-x-(8 if side else -130))/160
            v = 1344+(y-(1142 if side else 1175))*384/254
        elif obj.name[4]=='F':
            u = .5+(abs(x)-91-.137*(z-349))/144
            v = 1728+max(3,min(381,(z-395)*384/168))
        else:
            u,v = .5,8
        layer.data[i].uv = ((side+.012+.976*min(1,max(0,u)))*.5,v/HEIGHT)
    m.uv_layers.active = grain


def band_grid(key, span):
    rows = BANDS[key][1]
    return np.meshgrid(((np.arange(WIDTH)+.5)/WIDTH-.5)*span/.976, np.arange(rows)+.5)


def field(rng, x, y, w, h=None):
    # Value noise of a specified physical size, for mottling and interrupted
    # fold lines. Sampling in millimetres keeps it independent of resolution.
    X,Y = x/w, y/(h or w)
    i,j = np.floor(X).astype(int),np.floor(Y).astype(int)
    table = rng.normal(size=(j.max()-j.min()+2,i.max()-i.min()+2))
    a,b = X-i,Y-j
    a,b = a*a*(3-2*a),b*b*(3-2*b)
    i-=i.min()
    j-=j.min()
    return ((1-a)*table[j,i]+a*table[j,i+1])*(1-b)+((1-a)*table[j+1,i]+a*table[j+1,i+1])*b


def bell(x, size):
    return np.exp(-np.square(x/size))


def hand_contact(x, y):
    # The left hand rests on an unweighted area of the thigh. Sample the
    # distance at texel centres so even the gaps between fingers read clearly.
    # No moving hand, stick, foot or transient sunlight is baked into the leg.
    from mathutils.bvhtree import BVHTree
    from mathutils.geometry import barycentric_transform
    hand=scene.objects['PF.LH.Skin']
    leg=scene.objects['PF.LT.Denim']
    skin=BVHTree.FromPolygons([hand.matrix_world@v.co for v in hand.data.vertices],
                              [tri.vertices[:] for tri in hand.data.loop_triangles],all_triangles=True)
    uv=[Vector((a.uv.x*64-192,a.uv.y*64,0)) for a in leg.data.uv_layers['PF grain'].data]
    faces=[tri.loops[:] for tri in leg.data.loop_triangles]
    chart=BVHTree.FromPolygons(uv,faces,all_triangles=True)
    rest=[leg.matrix_world@leg.data.vertices[loop.vertex_index].co for loop in leg.data.loops]
    shadow=np.zeros_like(y)
    for j,i in np.argwhere((y>283)&(y<625)&(abs(x)<118)):
        hit,_,index,_=chart.ray_cast((x[j,i],y[j,i],1),(0,0,-1))
        if index is None:
            continue
        a,b,c=faces[index]
        p=barycentric_transform(hit,uv[a],uv[b],uv[c],rest[a],rest[b],rest[c])
        if p.y<1.12:
            continue
        dist=skin.find_nearest(p,.028)[3]
        if dist is not None:
            shadow[j,i]=.218*math.exp(-dist/.007)*max(0,1-dist/.028)
    assert shadow.max()>.13
    return shadow



def garment(side, jacket):
    # Height in mm, local reflected light and wear. Tension runs diagonally
    # from the seams, with a flatter patch over the front of each knee.
    rng = np.random.default_rng(719+side+2*jacket)
    x,y = band_grid('Sleeve' if jacket else 'Denim', 288 if jacket else 384)
    y -= 16 if jacket else 24
    bend = 2.8*field(rng,x,y,37,57)+.65*field(rng,x,y,18,32)
    warp = x+.87*field(rng,x,y,28,47)
    along = y+bend
    height = np.zeros_like(x)
    light = np.zeros_like(x)
    shade = np.zeros_like(x)
    def crease(cx,cy,run,slope,arc,width,depth):
        # A shaded pinch with an offset rolled lip. Both taper into the
        # garment, so that overlapping folds do not draw continuous rings.
        t=(warp-cx)/run
        d=(along-cy-slope*(x-cx)-arc*t*t)/(width*(1+.35*t*t))
        gate=bell(t,1.)
        pinch=bell(d,.64)
        loft=bell(d-1.2,1.22)
        height[:] += depth*gate*(.73*loft-.94*pinch+.20*bell(d+1.1,.66))
        light[:] += min(1.,depth*.53)*gate*(.097*loft-.216*pinch-.06*bell(d,2.2))

    if jacket:
        # Rolled shell at the end of the knit and insulated panels along
        # the forearm. Short compressed creases trail out from the stitching.
        height+=1.4
        light+=.046
        for i,cy in enumerate([13,85,178,278,374]):
            shift=0 if not i else (9 if side else -5)
            d=y-cy-shift+.16*bend+(.045 if side else -.062)*x-.00085*x*x
            height -= 2.6*bell(d,9)+1.55*bell(d,1.6)+1.45*bell(d,26)
            light += -.13*bell(d,15)-.24*bell(d,2.1)
            thread=bell(d-.3,.72)*np.clip(1.24+np.cos(x*1.44),0,1)
            light += .135*thread
            height += .27*thread
            for _ in range(5):
                cx=rng.uniform(-102,102)
                u=(x-cx)+d*rng.uniform(-.65,.65)
                gather=bell(d,14)*bell(u,2.4)
                height-=.81*gather
                light-=.06*gather
        for cx,cy,w,slope,arc,size,h in [
                (38,28,53,-.30,7,4,1.48),(-52,43,50,.32,5,5,1.85),
                (73,65,49,-.34,-6,6,1.4),(-72,132,55,.43,-9,7,2.1),
                (69,105,71,-.38,8,4,1.65),(60,144,52,.25,5,7,1.45),
                (-39,207,55,-.42,-7,4,1.42),(43,233,87,-.24,11,8,2.1),
                (0,311,77,.35,-5,7,2.1)]:
            k=1 if side else -1
            crease(k*cx,cy+rng.uniform(-7,7),w,k*slope,arc,size,h)
        # Gathered nylon immediately above the knitted cuff.
        for u in (-89,-42,-18,16,53,86):
            crease(u,24+rng.uniform(-9,14),21,rng.uniform(-.9,.9),3,2.3,1.12)
        light -= .21*bell(y-1,7)
        shade=.24+.10*field(rng,x,y,45,89)+.075*height
    else:
        # The leg UV starts at the shoe. Place the knee 270 mm up the
        # leg and put the larger compression folds either side of it.
        for cx,cy,w,slope,arc,size,h in [
                (-43,17,45,.14,6,5,1.8),(27,42,64,-.23,-4,7,2.4),
                (-57,71,55,.33,6,5,1.5),(66,106,54,-.46,4,7,2.2),
                (-72,122,55,.39,5,4,1.8),(62,162,58,-.36,-5,5,1.55),
                (-69,202,71,.33,12,6,1.85),(76,219,48,-.26,7,7,1.9),
                (-86,283,50,.15,8,4,1.3),(87,298,57,-.13,7,6,1.47),
                (-74,351,64,-.43,-8,5,1.8),(63,372,76,.32,-12,6,2.2),
                (-21,422,91,-.32,-14,9,1.58),(-56,472,44,.42,-7,4,1.65),
                (45,521,90,-.19,-8,8,2.12),(-50,562,88,-.5,12,5,2.3),
                (24,603,66,.32,9,6,1.85),(0,648,105,-.28,-12,9,2.4)]:
            k=1 if side else -1
            cy+=rng.uniform(-17,17)
            crease(k*cx,cy,w,k*slope,arc,size,h)
            if w>55:
                crease(k*cx,cy+size*2.56,w*.81,k*(slope+.06),arc*.5,size*.48,h*.42)
        knee=bell(along-271,103)*bell(warp,61)
        thigh=bell(along-491,173)*bell(warp-9,64)
        seam=abs(warp)-96
        shade=(.045+.35*knee+.182*thigh+.20*bell(seam,9)
               +.047*field(rng,x,y,18,47)+.052*field(rng,x,y,32,26)
               +.054*height)
        light+=.035*field(rng,x,y,7,23)+.039*field(rng,x,y,14,16)
        # Warp abrasion follows raised folds, retaining indigo in shadow.
        slub=field(rng,warp,along,2.4,38)
        shade=np.maximum(0,shade+.058*slub+.064*np.maximum(height,0))
        light+=.022*slub+.034*np.minimum(height,0)
        if not side:
            light-=1.18*hand_contact(x,y)
        # Hem, seam puckering and dye retained in the hollows.
        height += -.78*bell(y-11,2.5)+.85*bell(y-7,3.4)
        light += -.16*bell(y-11,2.6)+.085*bell(y-7,3.4)-.066*bell(seam,3.7)
    edge=np.clip((1.0-abs(x)/(144 if jacket else 192))*6,0,1)
    return np.stack((.5+height*edge/12, .5+light*edge, shade*edge),axis=2)

def skin_field(side):
    # Project the back of each fitted hand in its own rest coordinates.
    # In R, G and B, store low relief, pigmentation, and cool/warm balance.
    rng = np.random.default_rng(188+side)
    x,y=band_grid('Skin',160)
    x+=8 if side else -130
    y=y*254/384+(1142 if side else 1175)
    cloud=field(rng,x,y,8,12)
    mottling=field(rng,x,y,2.1,3.2)
    value=.5+.033*cloud+.029*mottling
    tone=.5+.042*field(rng,x,y,7,10)+.026*field(rng,x,y,2,3)
    relief=.5+.013*mottling
    wiggle=field(rng,x,y,2.2,5)
    def vein(path,cy,run,r):
        d=(x-path+.31*wiggle)/r
        mask=bell(y-cy,run)
        vein=bell(d,1.6)*mask
        tone[:] += .278*vein
        value[:] -= .050*vein+.045*bell(d+1.,.75)*mask
        relief[:] += .155*bell(d,.88)*mask
    def joint(cx,cy,angle,w):
        along=(x-cx)*math.cos(angle)+(y-cy)*math.sin(angle)
        depth=(y-cy)*math.cos(angle)-(x-cx)*math.sin(angle)
        area=bell(along,w)*bell(depth,w*.94)
        tone[:] -= .20*area
        value[:] -= .039*area
        for i in (-3,-1,1,3):
            dx=along+rng.uniform(-1,1)
            d=depth+.028*dx*dx+i*.81+.32*wiggle+.041*dx*i
            line=bell(dx,w*rng.uniform(.54,.92))*bell(d,.46)
            value[:] -= .15*line
            relief[:] -= .12*line
    if side:
        vein(20-.25*(y-1260)-1.25*np.sin(.21*y),1267,28,1.4)
        vein(20-.25*(y-1260)+1.10*(1269-y),1259,11,1.12)
        vein(-3+.37*(y-1275)-1.24*np.sin(.24*y),1274,21,1.25)
        joint(31,1228,.22,9.2)
        joint(-14,1251,.56,7.)
        # Slightly darker pigmented spot visible near the base of the thumb.
        value-=.34*bell(x+8.4,.89)*bell(y-1272,.83)
    else:
        vein(-147+.2*(y-1303)-2*np.sin((y-1301)*.095),1320,36,1.5)
        vein(-123-.33*(y-1309)+1.5*np.sin(y*.13),1316,32,1.27)
        vein(-147+.2*(y-1303)-.49*(1305-y),1291,16,1.04)
        for cx,cy,s in [(-117,1273,14),(-137,1272,5),(-157,1277,-5),(-175,1287,-15)]:
            joint(cx,cy,.14,8.)
            joint(cx+s*.51,cy-30,.18,5.45)
            joint(cx+s*.78,cy-51,.15,4.4)
        joint(-86,1279,.65,5.5)
    # Sparse, broken follicles, with varied scale and local contrast.
    for _ in range(445):
        i,j=rng.integers(6,WIDTH-6),rng.integers(6,len(y)-6)
        cut=np.s_[j-5:j+6,i-5:i+6]
        r=rng.uniform(.2,.72)
        value[cut]-=rng.uniform(.06,.28)*bell(x[cut]-x[j,i],r)*bell(y[cut]-y[j,i],r*.93)
    # Uneven pigmentation spans multiple pores.
    tone+=.042*field(rng,x,y,3,6)+.024*field(rng,x,y,1.2,2)
    value+=.018*field(rng,x,y,2.5,4)
    return np.stack((relief,value,tone),axis=2)


def shoe_field(side):
    # Rasterise the fitted laces and overlays onto the instep, then soften
    # their contact shadows. The shoes and laces are rigid on the same joint.
    x,z=band_grid('Shoe',144)
    z=z*168/384+395
    mask=np.zeros_like(x)
    for key in ('Laces','Keeper','Webbing','ToeGuard','Eyelets'):
        obj=scene.objects['PF.'+('R' if side else 'L')+'F.'+key]
        coords=np.array([v.co[:] for v in obj.data.vertices])*1000
        sx=(.5+.976*(abs(coords[:,0])-91-.137*(coords[:,2]-349))/144)*WIDTH-.5
        sy=(coords[:,2]-395)*384/168-.5
        for tri in obj.data.loop_triangles:
            a,b,c=tri.vertices
            u,v=sx[[a,b,c]],sy[[a,b,c]]
            i,j=max(0,int(u.min())),max(0,int(v.min()))
            r,t=min(WIDTH,int(u.max())+1),min(len(z),int(v.max())+1)
            if i>=r or j>=t:
                continue
            yy,xx=np.ogrid[j:t,i:r]
            def cross(a,b):
                return (xx-u[a])*(v[b]-v[a])-(yy-v[a])*(u[b]-u[a])
            p,q,s=cross(0,1),cross(1,2),cross(2,0)
            mask[j:t,i:r][((p>=0)&(q>=0)&(s>=0))|((p<=0)&(q<=0)&(s<=0))]=1
    def diffuse(radius):
        h,w=mask.shape
        f=np.fft.fftfreq(h)[:,None]**2+np.fft.fftfreq(w)[None,:]**2
        return np.fft.ifft2(np.fft.fft2(mask)*np.exp(-2*math.pi**2*radius**2*f)).real
    narrow,broad=diffuse(3.6),diffuse(11.3)
    rng=np.random.default_rng(88+side)
    scuff=field(rng,x,z,4,2)
    # The double row follows the camber of the toe cap.
    d=z-530.6+.0087*(x+2.4)**2
    end=bell(x,37)
    welt=bell(d-4.6,.40)*end*(.70+.30*np.cos(x*2.07))
    relief=.5+.03*scuff+welt*.36-.12*bell(d-4.5,1.3)
    value=.5-.35*narrow-.18*broad
    wear=.16+.34*bell(d-1,4)*end+.16*bell(z-543,5)+.103*scuff+.12*bell(x-(13 if side else -20),9)*bell(z-537,7)+welt*.42
    return np.stack((relief,value,wear),axis=2)


def surface_atlas():
    sides=[]
    for side in (0,1):
        panels=[garment(side,False),garment(side,True),skin_field(side),shoe_field(side)]
        sides.append(np.concatenate(panels,axis=0))
    atlas=np.concatenate(sides,axis=1)
    assert atlas.shape==(HEIGHT,WIDTH*2,3) and np.isfinite(atlas).all()
    return atlas



def finish_pass(mat, atlas):
    name=mat.name.split(' | ')[-1]
    k,a,b,rough=FINISH[name]
    mat.roughness=rough
    mat.diffuse_color=linear(b)
    nt=mat.node_tree
    bs=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    nt.nodes['Dye'].inputs[1].default_value=linear(a)
    nt.nodes['Dye'].inputs[2].default_value=linear(b)
    bs.inputs['Roughness'].default_value=rough
    if k==0:
        bs.inputs['Specular IOR Level'].default_value=.31
        bs.inputs['Subsurface Weight'].default_value=.19
        nt.nodes['Knuckles & joints'].inputs[2].default_value=linear('9e4f39')
    if k==1:
        nt.nodes['Worn knee'].inputs[2].default_value=linear('426894')
    if k not in (0,1,2,4,5) or name=='Cuticle':
        return
    def node(kind,label,x,y):
        n=nt.nodes.new('ShaderNode'+kind)
        n.label=n.name=label
        n.location=x,y
        return n
    coords=node('UVMap','Garment fit',1080,-2600)
    coords.uv_map='PF wear'
    tex=node('TexImage','Fitted surface atlas',1300,-2600)
    tex.image=atlas
    sep=node('SeparateColor','Relief, shade and wear',1640,-2600)
    nt.links.new(coords.outputs[0],tex.inputs['Vector'])
    nt.links.new(tex.outputs[0],sep.inputs[0])
    relief,shade,wear=sep.outputs[:3]
    color=bs.inputs['Base Color'].links[0].from_socket
    def mix(bg,fg,fac,mode,label,y):
        n=node('MixRGB',label,1820,y)
        n.blend_type=mode
        for i,value in enumerate([fac,bg,fg]):
            if hasattr(value,'node'):
                nt.links.new(value,n.inputs[i])
            else:
                n.inputs[i].default_value=value
        return n.outputs[0]
    if k in (0,1,2,4):
        strength={0:.52,1:.77,2:.96,4:.86}[k]
        color=mix(color,shade,strength,'OVERLAY','Pressed areas',45)
    if k==1:
        color=mix(color,linear('556e91'),wear,'SCREEN','Worn fibres',-275)
    if k==0:
        tint=mix(linear('ed9782'),linear('79a89f'),wear,'MIX','Blood under skin',-275)
        color=mix(color,tint,.14,'MULTIPLY','Local skin tone',-570)
    if k==5:
        color=mix(color,linear('435261'),wear,'MIX','Suede burnishing',-275)
    nt.links.new(color,bs.inputs['Base Color'])
    bump=node('Bump','Panel and joint relief',1820,-1200)
    bump.inputs['Distance'].default_value={0:.001,1:.012,2:.012,4:.00042,5:.0008}[k]
    bump.inputs['Strength'].default_value={0:.40,1:.63,2:.84,4:.3,5:.45}[k]
    nt.links.new(relief,bump.inputs['Height'])
    nt.links.new(bs.inputs['Normal'].links[0].from_socket,bump.inputs['Normal'])
    nt.links.new(bump.outputs[0],bs.inputs['Normal'])


def refine(output):
    # Upgrade an already fitted V3 working scene. Keep the native hook weights.
    from mathutils.bvhtree import BVHTree
    scene.frame_set(1)
    assert scene['PF surface finish'].startswith('Fitted pilot 3')
    grip=[o for o in scene.objects if o.type=='MESH' and o.name.startswith(('R2 Trim paddle','R2 Green trim','R2 Right hand palm'))]
    points,faces=[],[]
    for o in grip:
        start=len(points)
        points.extend(o.matrix_world @ v.co for v in o.data.vertices)
        faces.extend(tuple(start+j for j in t.vertices) for t in o.data.loop_triangles)
    tree=BVHTree.FromPolygons(points,faces,all_triangles=True)
    for o in parts():
        mat=o.active_material
        k,a,b,r=FINISH[mat.name.split(' | ')[-1]]
        nodes=mat.node_tree.nodes
        nodes['Dye'].inputs[1].default_value=linear(a)
        nodes['Dye'].inputs[2].default_value=linear(b)
        next(n for n in nodes if n.type=='BSDF_PRINCIPLED').inputs['Roughness'].default_value=r
        mat.roughness=r
        if label(o)=='Cuff':
            for v in o.data.vertices:
                x,y,z=v.co*1000
                phase=(y-1300)*.19+x*.042
                v.co+=v.normal*(.00115*math.sin(phase)+.00052*math.sin(phase*2.3+z*.11))
        if o.name.startswith('PF.RH.'):
            inv=o.matrix_world.inverted()
            for v in o.data.vertices:
                p=o.matrix_world@v.co
                x,y,z=p*1000
                if x<5 or y>1218 or not 459<z<480: continue
                w=max(math.exp(-((z-zz)/8)**2-((y-yy)/13)**2-((x-xx)/15)**2)
                      for xx,yy,zz in [(14,1195,471)])
                q,_,_,d=tree.find_nearest(p)
                v.co=inv@p.lerp(q,min(.00115*w,max(0,d-.0013))/max(d,1e-8))
        if label(o)=='Nails':
            # Feather the side walls into the bed and lift the crown.
            from collections import Counter
            edges=Counter(e for poly in o.data.polygons for e in poly.edge_keys)
            rim={i for e,count in edges.items() if count==1 for i in e}
            for v in o.data.vertices:
                if v.index not in rim:
                    v.co+=v.normal*.00016
        o.data.update()
    with tempfile.TemporaryDirectory() as folder:
        old=bpy.data.images['PF fit and wear']
        atlas=packed_map(Path(folder),'PF fit and wear',surface_atlas())
        old.user_remap(atlas)
        bpy.data.images.remove(old)
        atlas.name='PF fit and wear'
    scene['PF surface finish']='Fitted pilot 4. Relief, contact shade and local dye.'
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(output.resolve()),compress=True,relative_remap=False)


def dress(output):
    if not bpy.app.background or output.resolve()==Path(bpy.data.filepath).resolve():
        raise RuntimeError('Use background Blender and a separate destination.')
    if scene.get('PF surface finish','').startswith('Fitted pilot 3'):
        return refine(output)
    if any(o.data.uv_layers.get('PF wear') for o in parts()):
        raise RuntimeError('Already finished. Export this file with as33me-export-pilot.py.')
    scene.frame_set(1)
    initial=len(parts())==46
    if initial:
        tailor()
    assert len(parts())==44 and all(o.data.uv_layers.get('PF grain') for o in parts())
    with tempfile.TemporaryDirectory() as folder:
        folder=Path(folder)
        old=bpy.data.images.get('PF grain and knit')
        micro=packed_map(folder,'PF grain and knit',micro_fields())
        if not initial:
            old.user_remap(micro)
            bpy.data.images.remove(old)
            micro.name='PF grain and knit'
            trim=bpy.data.images['PF seams and ribbing']
        else:
            trim=packed_map(folder,'PF seams and ribbing',tailoring_fields())
        atlas=packed_map(folder,'PF fit and wear',surface_atlas())
        for mat in sorted({o.active_material for o in parts()},key=lambda m:m.name):
            if initial:
                install_material(mat,micro,trim)
            finish_pass(mat,atlas)
        for obj in parts():
            if initial and label(obj)=='Denim':
                wear_map(obj)
            wear_uv(obj)
            obj.color=obj.active_material.diffuse_color
        scene['PF surface finish']='Fitted pilot 3. In PF fit and wear RGB, red controls relief, green is local shading and blue is dye wear or skin tint.'
        assert all(image.packed_file for image in (micro,trim,atlas))
        print('PF pilot', len(parts()),sum(len(o.data.loop_triangles) for o in parts()),'triangles')
        print('Packed texture bytes',*(len(o.packed_file.data) for o in (micro,trim,atlas)))
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(output.resolve()), compress=True, check_existing=False, relative_remap=False)


if __name__ == '__main__':
    dress(Path(sys.argv[sys.argv.index('--')+1]))
