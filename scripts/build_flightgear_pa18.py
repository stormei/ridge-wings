"""Static PA-18 bush-wheel asset. Run Blender --background --python this_file.

Optional -- --source /path/to/J3Cub. Copies only used, unmodified upstream
sources into assets/source/flightgear-pa18; does not add a flyable aircraft.
"""
import sys, math, json, shutil
from pathlib import Path
import xml.etree.ElementTree as ET
import bpy, bmesh
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from build_flightgear_ask21 import parse_ac, create_material, ac_to_blender, fg_to_blender
args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
SOURCE = Path(args[args.index('--source')+1]) if '--source' in args else ROOT/'assets/source/flightgear-pa18'
DEST = ROOT/'assets/source/flightgear-pa18'
OUTPUT = ROOT/'public/models/pa18/pa18-bush-preview.glb'
props = {}
used = set()
missing = []
records = []
materials_cache = {}

def retain(p):
    p = p.resolve()
    if p.is_file() and p.is_relative_to(SOURCE.resolve()):
        used.add(str(p.relative_to(SOURCE.resolve())))
    return p

def scalar(s):
    s = (s or '').strip()
    if s in ('true','false'): return s == 'true'
    try: return float(s)
    except ValueError: return s

def load_defaults(node, prefix=''):
    for c in node:
        key = prefix+c.tag
        if len(c): load_defaults(c, key+'/')
        elif c.text and c.text.strip(): props[key] = scalar(c.text)

def value(node, xml):
    if node.tag == 'property':
        name = (node.text or '').strip()
        if node.get('alias'):
            target = xml.find(node.get('alias').lstrip('/'))
            name = (target.text or '').strip() if target is not None else ''
        return props.get(name.lstrip('/'), 0)
    return scalar(node.text)

def condition(node, xml):
    if node is None: return True
    tag = node.tag
    if tag in ('condition','and'): return all(condition(c,xml) for c in node)
    if tag == 'or': return any(condition(c,xml) for c in node)
    if tag == 'not': return not condition(node[0],xml)
    if tag == 'property': return bool(value(node,xml))
    if tag in ('equals','not-equals','greater-than','less-than','greater-than-equals','less-than-equals'):
        a,b = (value(c,xml) for c in node[:2])
        return {'equals':lambda:a==b,'not-equals':lambda:a!=b,'greater-than':lambda:a>b,
                'less-than':lambda:a<b,'greater-than-equals':lambda:a>=b,'less-than-equals':lambda:a<=b}[tag]()
    raise ValueError('Unsupported static selection condition '+tag)

def resolve(ref, parent):
    if ref.startswith('Aircraft/J3Cub/'): return SOURCE/ref[len('Aircraft/J3Cub/'):]
    p = parent/ref
    return p if p.exists() else SOURCE/ref

# AC3D coordinates -> Blender. XML placement uses FlightGear model axes.
C = Matrix(((0,0,-1),(-1,0,0),(0,1,0))).to_4x4()

def ac_import(path, group, hidden, texture_root, instrument=False):
    source_materials, root = parse_ac(retain(path))
    def visit(node, matrix=Matrix.Identity(4), allowed=True):
        allowed = allowed and node.name not in hidden
        local = Matrix.Translation(node.location)
        if node.rotation:
            local = local @ Matrix([node.rotation[i:i+3] for i in (0,3,6)]).to_4x4()
        transform = matrix @ local
        # No animated light sprites, optional tricycle parts or motion-blurred
        # propellers in this engine-off, taildragger static configuration.
        skip = any(s in node.name.lower() for s in ('_tri','propeller_fast','propeller_slow','pilot','copilot'))
        if path.name == 'J3Cub.ac' and node.name in ('wing_l_interior','wing_r_interior'):
            skip = True  # replaced by the PA-18-specific roof/wing interiors
        if allowed and not skip and node.kind == 'poly' and node.vertices:
            surfaces = [s for s in node.surfaces if len(s.refs)>=3 and (s.flags & 15)==0 and source_materials[s.material].get('trans',0)<.999]
            if surfaces:
                mesh = bpy.data.meshes.new(node.name)
                mesh.from_pydata([C @ transform @ v for v in node.vertices],[],[tuple(r[0] for r in s.refs) for s in surfaces])
                mesh.update()
                obj = bpy.data.objects.new(node.name, mesh)
                bpy.context.collection.objects.link(obj)
                obj.parent = group
                lower = node.name.lower()
                glass = any(source_materials[s.material].get('trans',0)>.1 for s in surfaces)
                # Explicit material classification survives glTF name cleaning.
                obj['sourceName'] = node.name
                obj['instrument'] = instrument
                obj['glass'] = glass
                obj['sourceFile'] = str(path.relative_to(SOURCE))
                indices = sorted(set(s.material for s in surfaces))
                for index in indices:
                    texture = node.texture
                    key = (str(texture_root),index,texture,glass)
                    if key not in materials_cache:
                        if texture: retain(texture_root/texture)
                        m = create_material('PA18_'+source_materials[index]['name'],source_materials[index],texture,texture_root,glass)
                        m.use_backface_culling = not glass
                        materials_cache[key] = m
                    obj.data.materials.append(materials_cache[key])
                uv = mesh.uv_layers.new(name='UVMap')
                for poly,s in zip(mesh.polygons,surfaces):
                    poly.material_index = indices.index(s.material)
                    poly.use_smooth = bool(s.flags & 16)
                    for loop,r in zip(poly.loop_indices,s.refs): uv.data[loop].uv = r[1:3]
                # Smooth curved skins across duplicate AC3D vertices, retaining
                # UV corners and sharp structural folds rather than subdividing
                # the silhouette or rounding the cockpit's hard controls.
                if not glass and not instrument and any(part in lower for part in
                        ('fuselage','nose','wing_','tailplane','rudder','elevator','aileron','flap','tyre')):
                    bm = bmesh.new()
                    bm.from_mesh(mesh)
                    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.00001)
                    bm.normal_update()
                    for face in bm.faces: face.smooth = True
                    for edge in bm.edges:
                        edge.smooth = edge.is_manifold and edge.calc_face_angle() < math.radians(40)
                    bm.to_mesh(mesh)
                    bm.free()
                    mesh.update()
                records.append({'name':node.name,'file':str(path.relative_to(SOURCE)),'vertices':len(mesh.vertices),'faces':len(mesh.polygons),'glass':glass})
        for child in node.children: visit(child,transform,allowed)
    visit(root)

def xml_import(path, parent=None, offsets=None, inherited_hidden=None):
    path=path.resolve()
    xml=ET.parse(retain(path)).getroot()
    hidden=set(inherited_hidden or [])
    for a in xml.findall('animation'):
        if a.findtext('type')=='select' and not condition(a.find('condition'),xml):
            hidden.update(n.text for n in a.findall('object-name'))
    group=bpy.data.objects.new(path.stem,None)
    bpy.context.collection.objects.link(group)
    group.parent=parent
    animations=[]
    for a in xml.findall('animation'):
        if a.findtext('type') not in ('rotate','spin','translate'):continue
        prop=a.findtext('property')
        prop_node=a.find('property')
        if prop_node is not None and prop_node.get('alias'):
            target=xml.find(prop_node.get('alias').lstrip('/'))
            prop=target.text if target is not None else None
        if path.name=='tach_pa18.xml':prop='engines/active-engine/rpm'
        if a.findtext('type')=='spin' and any('propeller' in (n.text or '') for n in a.findall('object-name')):prop='engines/active-engine/rpm'
        if not prop:continue
        def xyz(tag):
            e=a.find(tag)
            return [float(e.findtext(k,'0')) if e is not None else 0 for k in ('x-m','y-m','z-m')]
        center=xyz('center')
        axis=a.find('axis')
        direction=[float(axis.findtext(k,'0')) if axis is not None else 0 for k in ('x','y','z')]
        if axis is not None and axis.find('x1-m') is not None:
            center=[float(axis.findtext(k+'1-m','0')) for k in ('x','y','z')]
            direction=[float(axis.findtext(k+'2-m','0'))-center[i] for i,k in enumerate(('x','y','z'))]
        if sum(abs(v) for v in direction)==0:continue
        animations.append({'names':[n.text for n in a.findall('object-name')], 'property':prop,
            'center':[center[1],center[2],center[0]],'axis':[direction[1],direction[2],direction[0]],
            'factor':float(a.findtext('factor','1')),'offset':float(a.findtext('offset-deg','0')),
            'spin':a.findtext('type')=='spin','translate':a.findtext('type')=='translate','table':[[float(e.findtext('ind')),float(e.findtext('dep'))] for e in a.findall('interpolation/entry')]})
    group['flightlineAnimations']=json.dumps(animations)
    if offsets is not None:
        group.location=fg_to_blender(Vector([float(offsets.findtext(t,'0')) for t in ('x-m','y-m','z-m')]))
        group.rotation_euler=(math.radians(float(offsets.findtext('pitch-deg','0'))),math.radians(float(offsets.findtext('roll-deg','0'))),-math.radians(float(offsets.findtext('heading-deg','0'))))
    model=xml.findtext('path')
    if model and model.endswith('.ac'):
        ac=resolve(model,path.parent)
        texture_root=resolve(xml.findtext('texture-path'),path.parent) if xml.findtext('texture-path') else ac.parent
        ac_import(ac,group,hidden,texture_root,'/Interior/' in str(path))
    for m in xml.findall('model'):
        ref=m.findtext('path','')
        if not ref.endswith('.xml') or not condition(m.find('condition'),xml): continue
        # Keep actual airframe + instruments. Exclude optional ground service,
        # pilots, particle emitters, damage copies, lights and Canvas avionics.
        if not ('Interior/' in ref or ref in ('PA-18.xml','Effects/bushkit/bushkit.xml')): continue
        child=resolve(ref,path.parent)
        if child.exists(): xml_import(child,group,m.find('offsets'),hidden)
        else: missing.append(ref)
    return group

bpy.ops.wm.read_factory_settings(use_empty=True)
for name in ('J3Cub-main.xml','PA-18-bush-wheels-set.xml'):
    load_defaults(ET.parse(retain(SOURCE/name)).getroot())
props.update({'sim/model/variant':1,'fdm/jsbsim/bushkit':1,'sim/model/j3cub/pa-18':True,
              'sim/current-view/view-number':1,
              'sim/model/j3cub/fg1000':False,'sim/model/pa-18/flaps':True,
              'sim/model/j3cub/tailgear':1,'sim/model/preload':False})
xml_import(SOURCE/'Models/J3Cub.xml')
OUTPUT.parent.mkdir(parents=True,exist_ok=True)
normal=retain(SOURCE/'Models/Effects/exterior/normalmap.png')
shutil.copy2(normal,OUTPUT.parent/'airframe-normal.png')
bpy.ops.export_scene.gltf(filepath=str(OUTPUT),export_format='GLB',export_yup=True,export_extras=True,export_cameras=False,export_lights=False)
for name in ('copying.txt','readme.txt','README.md','Models/Liveries/LICENSE'): retain(SOURCE/name)
shutil.copy2(SOURCE/'copying.txt',OUTPUT.parent/'COPYING.txt')
for name in sorted(used):
    target=DEST/name
    if target.resolve() != (SOURCE/name).resolve():
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(SOURCE/name,target)
report={'upstream':'https://github.com/wlbragg/J3Cub','revision':'7d9c8d34ffd24aaaab7f1448cd14573d16f3d26e','configuration':'PA-18 150 hp, bushkit=1, engine off, doors closed, analog panel, no pilot','meshes':records,'missing':missing,'files':sorted(used)}
(OUTPUT.parent/'pa18-preview-manifest.json').write_text(json.dumps(report,indent=2))
print('PA18_PREVIEW',len(records),'meshes; missing:',missing)
