"""Convert the original FGAddon P-51D, cockpit and panels to glTF.

Blender --background --python scripts/build_flightgear_p51.py
Source is retained unmodified. No fabricated panel or substitute airframe.
"""
import sys, math, json, re
from pathlib import Path
import xml.etree.ElementTree as ET
import bpy, bmesh
from mathutils import Vector, Matrix, Euler

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from build_flightgear_ask21 import parse_ac, create_material, fg_to_blender
SOURCE = ROOT/'assets/source/flightgear-p51d'
OUTPUT = ROOT/'public/models/p51d/p51d.glb'
C = Matrix(((0,0,-1),(-1,0,0),(0,1,0))).to_4x4()
records, missing, used, cache = [], [], set(), {}

def resolve(ref, parent):
    if ref.startswith('Aircraft/p51d/'): return SOURCE/ref[len('Aircraft/p51d/'):]
    p = parent/ref
    return p if p.exists() else SOURCE/ref

def property_name(node, xml):
    if node is None: return ''
    if node.get('alias'):
        target = xml.find(node.get('alias').lstrip('/'))
        return (target.text or '').strip() if target is not None else ''
    return (node.text or '').strip()

def import_ac(path, owner, texture_root, overrides):
    print('Importing',path,flush=True)
    used.add(str(path.relative_to(SOURCE)))
    text=path.read_text()
    counts=[int(n) for n in re.findall(r'^kids (\d+)',text,re.M)]
    objects=len(re.findall(r'^OBJECT ',text,re.M))
    if counts and sum(counts)!=objects-1:
        # Some legacy files retain stale root child counts after mesh edits.
        text=re.sub(r'^kids \d+',f'kids {objects-1-sum(counts[1:])}',text,count=1,flags=re.M)
    mats, root = parse_ac(path,text)
    def visit(node, matrix=Matrix.Identity(4)):
        local = Matrix.Translation(node.location)
        if node.rotation: local = local @ Matrix([node.rotation[i:i+3] for i in (0,3,6)]).to_4x4()
        transform = matrix @ local
        # Authored inner and outer canopy surfaces are retained independently.
        skip = any(s in node.name.lower() for s in ('lightcone', 'gunflash', 'bullet', 'rocket', 'bomb', 'shadow'))
        if node.kind == 'poly' and node.vertices and not skip:
            surfaces = [s for s in node.surfaces if len(s.refs)>=3 and (s.flags & 15)==0 and mats[s.material]['trans']<.999]
            if surfaces:
                mesh = bpy.data.meshes.new(node.name)
                mesh.from_pydata([C @ transform @ v for v in node.vertices], [], [tuple(r[0] for r in s.refs) for s in surfaces])
                mesh.update()
                obj = bpy.data.objects.new(node.name, mesh)
                bpy.context.collection.objects.link(obj); obj.parent = owner
                instrument = '/Instruments/' in str(path)
                cockpit = '/Cockpit/' in str(path) or instrument
                glass = all(mats[s.material]['trans']>.1 for s in surfaces)
                obj['sourceName']=node.name; obj['sourceFile']=str(path.relative_to(SOURCE))
                obj['instrument']=instrument; obj['cockpit']=cockpit; obj['glass']=glass
                obj['pilot']='/Pilot/' in str(path)
                indices = sorted(set(s.material for s in surfaces))
                texture = overrides.get(node.name, node.texture)
                for index in indices:
                    key = (str(texture_root), index, texture, glass, str(path))
                    if key not in cache:
                        tex = resolve(texture, texture_root) if texture else None
                        if tex and not tex.exists() and (SOURCE/'Models/Liveries'/texture).exists():
                            tex=SOURCE/'Models/Liveries'/texture
                        if tex and not tex.exists(): missing.append(str(tex))
                        # Pillow conversion keeps legacy SGI instrument textures
                        # lossless; Blender/glTF consume PNG rather than RGB.
                        image = None
                        if tex and tex.exists():
                            used.add(str(tex.relative_to(SOURCE)))
                            png = ROOT/'source-data/p51d-textures'/tex.relative_to(SOURCE).with_suffix('.png')
                            image = bpy.data.images.load(str(png if png.exists() else tex), check_existing=True)
                        m = create_material('P51_'+mats[index]['name'], mats[index], texture, texture_root, glass, image)
                        m.use_backface_culling = False
                        m.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value = .64 if cockpit else .34
                        cache[key]=m
                    mesh.materials.append(cache[key])
                uv = mesh.uv_layers.new(name='UVMap')
                for polygon, surface in zip(mesh.polygons, surfaces):
                    polygon.material_index=indices.index(surface.material)
                    polygon.use_smooth=bool(surface.flags & 16)
                    for loop, ref in zip(polygon.loop_indices, surface.refs): uv.data[loop].uv=ref[1:3]
                # Weld shading seams, preserving sharp instrument edges and UVs.
                if glass or (not instrument and not obj['pilot']):
                    bm=bmesh.new(); bm.from_mesh(mesh)
                    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.000005)
                    bm.normal_update()
                    for edge in bm.edges: edge.smooth=edge.is_manifold and edge.calc_face_angle()<math.radians(45)
                    for face in bm.faces: face.smooth=True
                    bm.to_mesh(mesh); bm.free(); mesh.update()
                records.append({'name':node.name,'file':str(path.relative_to(SOURCE)),'vertices':len(mesh.vertices),'faces':len(mesh.polygons),'glass':glass,'instrument':instrument})
        for child in node.children: visit(child, transform)
    visit(root)

def import_xml(path, parent=None, offsets=None):
    used.add(str(path.relative_to(SOURCE)))
    # Correct an upstream numeric typo without changing the retained source.
    xml=ET.fromstring(path.read_text().replace('-0.000a170819','-0.000170819').replace('-0.5470887azz','-0.5470887'))
    group=bpy.data.objects.new(path.stem,None); bpy.context.collection.objects.link(group); group.parent=parent
    if offsets is not None:
        group.location=fg_to_blender(Vector([float(offsets.findtext(t,'0')) for t in ('x-m','y-m','z-m')]))
        # FlightGear roll/pitch/heading transformed with the same basis as AC3D.
        R=Euler(tuple(math.radians(float(offsets.findtext(t,'0'))) for t in ('roll-deg','pitch-deg','heading-deg')),'ZYX').to_matrix()
        F=Matrix(((0,1,0),(-1,0,0),(0,0,1)))
        group.rotation_euler=(F @ R @ F.transposed()).to_euler()
    overrides={}
    animations=[]
    for a in xml.findall('animation'):
        if a.findtext('type')=='material' and a.findtext('texture'):
            for n in a.findall('object-name'): overrides[n.text]=a.findtext('texture')
        kind=a.findtext('type')
        if kind not in ('rotate','spin','translate'): continue
        prop=property_name(a.find('property'),xml)
        if not prop: continue
        def xyz(tag, suffix):
            e=a.find(tag)
            return [float(re.match(r'[-+\d.eE]+',e.findtext(k+suffix,'0').strip()).group()) if e is not None else 0 for k in ('x','y','z')]
        center, axis=xyz('center','-m'),xyz('axis','')
        if a.find('axis/x1-m') is not None:
            center=xyz('axis','1-m');end=xyz('axis','2-m');axis=[end[i]-center[i] for i in range(3)]
        if not any(axis): continue
        # Export in glTF/Three coordinates (span, up, longitudinal).
        animations.append({'names':[n.text for n in a.findall('object-name')],'property':prop,
            'center':[center[1],center[2],center[0]],'axis':[axis[1],axis[2],axis[0]],
            'factor':float(a.findtext('factor','1')),'offset':float(a.findtext('offset-deg',a.findtext('offset-m','0'))),
            'spin':kind=='spin','translate':kind=='translate',
            'table':[[float(e.findtext('ind')),float(e.findtext('dep'))] for e in a.findall('interpolation/entry')]})
    group['flightlineAnimations']=json.dumps(animations)
    ref=xml.findtext('path')
    if ref and ref.endswith('.ac'):
        ac=resolve(ref,path.parent)
        texture_root=resolve(xml.findtext('texture-path'),path.parent) if xml.findtext('texture-path') else ac.parent
        import_ac(ac, group, texture_root, overrides)
    for child in xml.findall('model'):
        ref=child.findtext('path','')
        # Keep authored cockpit, seating, pilot and instruments. No gunsight,
        # weapons, service props, light sprites or duplicated propeller disk.
        if not ref.endswith('.xml') or any(s in ref.lower() for s in ('weapons','gunsight','pipper','effects/','exterior/','propdisk','generic/')): continue
        target=resolve(ref,path.parent)
        if not target.exists(): missing.append(ref);continue
        import_xml(target,group,child.find('offsets'))
    return group

bpy.ops.wm.read_factory_settings(use_empty=True)
root=import_xml(SOURCE/'Models/P-51D-25-NA.xml');root.name='P51D_FLIGHTGEAR'
# Same source pilot eye as FlightGear, not a bounding-box approximation.
eye=bpy.data.objects.new('COCKPIT_CAMERA',None);bpy.context.collection.objects.link(eye)
eye.location=(0,-3.28972,.675);eye.parent=root
cg=bpy.data.objects.new('PHYSICS_CG',None);bpy.context.collection.objects.link(cg)
cg.location=(0,-98*.0254,-9*.0254);cg.parent=root
OUTPUT.parent.mkdir(parents=True,exist_ok=True)
if missing: raise RuntimeError('Missing source assets: '+repr(sorted(set(missing))))
bpy.ops.export_scene.gltf(filepath=str(OUTPUT),export_format='GLB',export_extras=True,export_yup=True,export_cameras=False,export_lights=False,export_animations=False)
(OUTPUT.parent/'manifest.json').write_text(json.dumps({'sourceRevision':21680,'meshes':records,'sourceFiles':sorted(used)},indent=2))
print('Exported',len(records),'original meshes to',OUTPUT)
