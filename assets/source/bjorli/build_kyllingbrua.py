"""Blender 5.2 background build. ENLB anchor (-9630, 258.74 MSL, -11476)."""
from pathlib import Path
import json
from math import pi, sin, cos, sqrt
from random import Random
import bpy
from mathutils import Vector

out = Path(__file__).parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.context.preferences.filepaths.save_version = 0
scene.unit_settings.system = 'METRIC'
rng = Random(42)
materials = []
for i, c in enumerate([.067,.083,.101,.124,.143,.155,.18,.212]):
    m = bpy.data.materials.new('Gneiss %02d' % i)
    m.diffuse_color = (c*1.03,c,c*.86,1)
    materials.append(m)
for name, rgb in [('Steel',(.06,.075,.085)),('Sleepers',(.115,.072,.043)),('Ballast',(.14,.135,.125))]:
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb,1)
    materials.append(m)

for m in materials:
    m.use_nodes = True
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = m.diffuse_color
    shader.inputs['Roughness'].default_value = .85

verts, faces, indices = [], [], []
# OSM way 468146099. Chainage follows the mapped polygonal centreline.
track = json.loads((out/'kylling-track.json').read_text())[6:14]
segments = []
distance = 0
for a,b in zip(track,track[1:]):
    delta = Vector((b[0]-a[0],a[1]-b[1]))
    segments.append((distance,a,b,delta.length,delta.normalized()))
    distance += delta.length

def bend(x,y,z):
    d = (x+38)*distance/76
    for i,(start,a,b,length,direction) in enumerate(segments):
        if d <= start+length or i == len(segments)-1:
            t = (d-start)/length
            prev = segments[max(0,i-1)][4]
            tail = segments[min(len(segments)-1,i+1)][4]
            axis = (prev+direction).lerp(direction+tail,t).normalized()
            return (a[0]+9630+t*(b[0]-a[0])-axis.y*y,
                    -a[1]-11476+t*(a[1]-b[1])+axis.x*y,
                    z+a[2]-258.74+t*(b[2]-a[2]))

def prism(outline, width, mat, y=0):
    # Counterclockwise XZ polygon, extruded across the track.
    base = len(verts)
    n = len(outline)
    for side in (-1,1):
        verts.extend(bend(x,y+side*width/2,z) for x,z in outline)
    faces.append(tuple(range(base,base+n)))
    faces.append(tuple(reversed(range(base+n,base+2*n))))
    for i in range(n):
        a,b = base+i,base+(i+1)%n
        faces.append((a,a+n,b+n,b))
    indices.extend([mat]*(n+2))

def box(x0,x1,z0,z1,width,mat,y=0):
    if x1-x0>3:
        mid = (x0+x1)/2
        box(x0,mid,z0,z1,width,mat,y)
        box(mid,x1,z0,z1,width,mat,y)
        return
    prism([(x0,z0),(x1,z0),(x1,z1),(x0,z1)],width,mat,y)

def finish(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    assert not mesh.validate()
    for m in materials:
        mesh.materials.append(m)
    mesh.polygons.foreach_set('material_index',indices)
    mesh.update()
    scene.collection.objects.link(bpy.data.objects.new(name,mesh))
    verts.clear()
    faces.clear()
    indices.clear()

# Individual wedge stones. Side openings and spring heights are provisional.
arches = [(-30,5,-9,1,21),(0,21,-25,1.9,73),(29,4,-9,1,19)]
for x,r,z,t,count in arches:
    for i in range(count):
        a,b = pi*i/count,pi*(i+1)/count
        prism([(x+rad*cos(angle),z+rad*sin(angle))
               for rad,angle in [(r,a),(r+t,a),(r+t,b),(r,b)]],
              5.35+rng.uniform(0,.06),rng.randrange(3,8))
finish('Arch rings')

# Horizontal masonry courses split around the arch extrados.
def gaps(z):
    return [sqrt(max(0,(r+t)**2-max(0,z-h)**2)) if z>=h else r
            for x,r,h,t,n in arches]

levels = sorted(set([-33+i*.5 for i in range(65)]+[-2.1]))
for lo,hi in zip(levels,levels[1:]):
    bottom,top = gaps(lo),gaps(hi-1e-9)
    for i in range(4):
        if lo < -15 and i in (0,3):
            continue
        def bounds(g):
            return (arches[i-1][0]+g[i-1] if i else -38,
                    arches[i][0]-g[i] if i<3 else 38)
        l,r = bounds(bottom)
        u,v = bounds(top)
        count = max(1,round((r-l+v-u)/rng.uniform(2.1,3.1)))
        for j in range(count):
            a,b = j/count,(j+1)/count
            prism([(l+a*(r-l),lo),(l+b*(r-l),lo),(u+b*(v-u),hi),(u+a*(v-u),hi)],
                  5.2+rng.uniform(0,.065),rng.randrange(0,4 if lo < -17 else 6))
finish('Coursed stone and abutments')

box(-38,38,-1.42,-1.08,5.41,1)
box(-38,38,-1.08,-.65,5.65,5)
box(-38,38,-.65,-.36,4.8,10)
for i in range(120):
    x = (i-59.5)*.63
    box(x-.12,x+.12,-.36,-.16,2.6,9)
for sign in (-1,1):
    box(-38,38,-.16,0,.075,8,sign*.755)
    for i in range(39):
        x = (i-19)*1.995
        box(x-.03,x+.03,-.65,.65,.06,8,sign*2.6)
    for z in (.05,.62):
        box(-38,38,z-.025,z+.025,.055,8,sign*2.6)
finish('Single track and guardrails')
bpy.ops.export_scene.gltf(filepath=str(out/'kyllingbrua.glb'),export_format='GLB')

def aim(obj):
    obj.rotation_euler = (Vector((0,0,-14))-obj.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(46,-104,20))
scene.camera = bpy.context.object
aim(scene.camera)
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 83
bpy.ops.object.light_add(type='SUN',location=(-44,-60,50))
aim(bpy.context.object)
bpy.context.object.data.energy = 2.5
scene.world = bpy.data.worlds.new('Studio')
scene.world.color = (.33,.39,.45)
scene.render.engine = 'CYCLES'
scene.cycles.samples = 4
scene.render.resolution_x,scene.render.resolution_y = 1080,600
scene.render.filepath = '/private/tmp/kyllingbrua-preview.png'
bpy.ops.wm.save_as_mainfile(filepath=str(out/'kyllingbrua.blend'),compress=True)
bpy.ops.render.render(write_still=True)
