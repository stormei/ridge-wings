"""Build an original, web-optimized 17 m two-seat sailplane for Flightline Sim.

The mesh uses published ASK 21 class dimensions as engineering targets, but all
geometry and materials are created from scratch for this project.
Blender coordinates: X span, Y nose-to-tail, Z up.
"""

import bpy
import math
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public" / "models" / "sailplane" / "ask21-trainer.glb"
SOURCE = ROOT / "assets" / "source" / "ask21-trainer.blend"

bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, metallic=0.0, roughness=0.4, coat=0.0, transmission=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, alpha)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    for key in ("Coat Weight", "Clearcoat"):
        if key in shader.inputs:
            shader.inputs[key].default_value = coat
    for key in ("Coat Roughness", "Clearcoat Roughness"):
        if key in shader.inputs:
            shader.inputs[key].default_value = 0.14
    for key in ("Transmission Weight", "Transmission"):
        if key in shader.inputs:
            shader.inputs[key].default_value = transmission
    if "IOR" in shader.inputs:
        shader.inputs["IOR"].default_value = 1.46
    mat.diffuse_color = (*color, alpha)
    if alpha < 1:
        mat.surface_render_method = "DITHERED"
        mat.use_transparency_overlap = False
    return mat


WHITE = material("Gelcoat White", (0.91, 0.93, 0.94), roughness=0.2, coat=0.75)
RED = material("Flightline Red", (0.72, 0.035, 0.022), roughness=0.25, coat=0.6)
DARK = material("Cockpit Charcoal", (0.018, 0.027, 0.034), roughness=0.48)
PANEL = material("Instrument Panel", (0.035, 0.045, 0.05), roughness=0.62)
METAL = material("Brushed Metal", (0.24, 0.27, 0.29), metallic=0.72, roughness=0.28)
RUBBER = material("Tire Rubber", (0.012, 0.014, 0.016), roughness=0.82)
GLASS = material("Canopy Acrylic", (0.12, 0.42, 0.58), roughness=0.06, transmission=0.84, alpha=0.34)
INTERIOR = material("Speckled Composite", (0.27, 0.30, 0.29), roughness=0.91)
SEAT = material("Blue Seat Fabric", (0.035, 0.09, 0.17), roughness=0.9)
HARNESS = material("Harness Webbing", (0.48, 0.50, 0.47), roughness=0.86)
YELLOW = material("Safety Yellow", (0.95, 0.56, 0.035), roughness=0.38)
GAUGE = material("Gauge Face", (0.01, 0.014, 0.016), roughness=0.72)


def mesh_object(name, vertices, faces, mat, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if smooth:
        for polygon in mesh.polygons:
            polygon.use_smooth = True
    return obj


def bevel(obj, width=0.03, segments=2):
    modifier = obj.modifiers.new("Edge Softening", "BEVEL")
    modifier.width = width
    modifier.segments = segments
    modifier.limit_method = "ANGLE"
    return obj


def cube(name, location, scale, mat, bevel_width=0.0, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel_width:
        bevel(obj, bevel_width, 3)
    return obj


def sphere(name, location, scale, mat, segments=32, rings=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    return obj


def cylinder(name, location, radius, depth, mat, rotation=(0, 0, 0), vertices=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    bevel(obj, min(radius * 0.14, 0.018), 2)
    return obj


def curve(name, points, mat, thickness=0.018):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.bevel_depth = thickness
    data.bevel_resolution = 3
    spline = data.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for point, coordinate in zip(spline.bezier_points, points):
        point.co = coordinate
        point.handle_left_type = point.handle_right_type = "AUTO"
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


# Fuselage: 8.35 m overall length, with a slim glass-fibre aft boom.
stations = [
    (-4.18, 0.015, 0.015, 0.00), (-4.03, 0.22, 0.21, 0.00),
    (-3.66, 0.30, 0.27, 0.01), (-3.12, 0.34, 0.36, 0.05),
    (-2.45, 0.34, 0.42, 0.10), (-1.65, 0.34, 0.44, 0.11),
    (-0.80, 0.33, 0.39, 0.10), (0.05, 0.29, 0.31, 0.08),
    (0.95, 0.24, 0.23, 0.09), (1.90, 0.18, 0.17, 0.11),
    (2.85, 0.115, 0.13, 0.14), (3.62, 0.07, 0.09, 0.16),
    (4.17, 0.025, 0.035, 0.18),
]
segments = 32
vertices = []
for y, rx, rz, zc in stations:
    for index in range(segments):
        angle = index / segments * math.tau
        vertices.append((rx * math.cos(angle), y, zc + rz * math.sin(angle)))
faces = []
for ring in range(len(stations) - 1):
    for index in range(segments):
        nxt = (index + 1) % segments
        a = ring * segments + index
        b = ring * segments + nxt
        c = (ring + 1) * segments + nxt
        d = (ring + 1) * segments + index
        faces.append((a, b, c, d))
faces += [tuple(range(segments - 1, -1, -1)), tuple((len(stations) - 1) * segments + i for i in range(segments))]
fuselage = mesh_object("GLIDER_FUSELAGE", vertices, faces, WHITE)


def airfoil_thickness(fraction, ratio=0.12):
    x = max(0.0001, min(1.0, fraction))
    # NACA four-digit thickness curve, scaled to the local chord.
    return 5 * ratio * (0.2969 * math.sqrt(x) - 0.1260 * x - 0.3516 * x*x + 0.2843 * x**3 - 0.1036 * x**4)


def lifting_surface(name, spans, parameter_fn, fractions, mat, origin=None, thickness_ratio=0.115):
    verts = []
    count = len(fractions) * 2
    for span in spans:
        lead, chord, zc = parameter_fn(span)
        upper = [(span, lead + chord * f, zc + chord * airfoil_thickness(f, thickness_ratio)) for f in fractions]
        lower = [(span, lead + chord * f, zc - chord * airfoil_thickness(f, thickness_ratio) * 0.72) for f in reversed(fractions)]
        verts.extend(upper + lower)
    polys = []
    for ring in range(len(spans) - 1):
        for index in range(count):
            nxt = (index + 1) % count
            polys.append((ring * count + index, ring * count + nxt, (ring + 1) * count + nxt, (ring + 1) * count + index))
    polys.append(tuple(range(count - 1, -1, -1)))
    polys.append(tuple((len(spans) - 1) * count + i for i in range(count)))
    if origin:
        verts = [(x-origin[0], y-origin[1], z-origin[2]) for x, y, z in verts]
    obj = mesh_object(name, verts, polys, mat)
    if origin:
        obj.location = origin
    return obj


dihedral = math.tan(math.radians(3.0))


def wing_parameters(x):
    t = min(abs(x) / 8.5, 1)
    # Schleicher three-view: almost straight trailing edge, tapered leading
    # edge and a small upward curl at the last 25 cm of each wing.
    tip_curl = .12 * max(0, min(1, (abs(x)-8.24)/.26)) ** 2
    return (-0.62 + 0.82*t, 1.53 - 0.95*t, 0.20 + abs(x)*dihedral + tip_curl)


# Fixed wing forward box and non-moving trailing portions.
for side, sign in (("L", -1), ("R", 1)):
    span = [sign*v for v in (0.24, 1.4, 3.65, 6.0, 8.24, 8.5)]
    lifting_surface(f"GLIDER_WING_{side}", span, wing_parameters, [0.0, .08, .28, .52, .71], WHITE)
    lifting_surface(f"GLIDER_INNER_TRAILING_{side}", [sign*.24, sign*1.4, sign*3.62], wing_parameters, [.735, .86, 1.0], WHITE, thickness_ratio=.10)
    lifting_surface(f"GLIDER_TIP_TRAILING_{side}", [sign*7.78, sign*8.5], wing_parameters, [.735, .86, 1.0], WHITE, thickness_ratio=.10)
    aileron_spans = [sign*v for v in (3.68, 5.7, 7.75)]
    mid = sign*5.7
    lead, chord, zc = wing_parameters(mid)
    lifting_surface(f"AILERON_{side}", aileron_spans, wing_parameters, [.735, .86, 1.0], WHITE, origin=(mid, lead+chord*.735, zc), thickness_ratio=.10)


# A narrow red visibility stripe follows the upper wing surface.
def stripe_parameters(x):
    lead, chord, zc = wing_parameters(x)
    return lead, chord, zc + chord*airfoil_thickness(.54)+.012

for side, sign in (("L", -1), ("R", 1)):
    lifting_surface(f"ACCENT_WING_{side}", [sign*.32, sign*3.9, sign*7.95], stripe_parameters, [.52, .565], RED, thickness_ratio=.003)


def tail_parameters(x):
    t = min(abs(x)/1.52, 1)
    return (3.08 + .28*t, .84 - .38*t, 1.10 + abs(x)*.006)

for side, sign in (("L", -1), ("R", 1)):
    spans = [sign*.07, sign*.76, sign*1.52]
    lifting_surface(f"GLIDER_TAILPLANE_{side}", spans, tail_parameters, [0, .1, .34, .63], WHITE, thickness_ratio=.10)
    elevator_spans = [sign*.08, sign*.76, sign*1.49]
    mid = sign*.76
    lead, chord, zc = tail_parameters(mid)
    lifting_surface(f"ELEVATOR_{side}", elevator_spans, tail_parameters, [.66, .82, 1], WHITE, origin=(0, lead+chord*.66, zc), thickness_ratio=.085)

# Both elevator halves are parented to a single named pivot used by the game.
elevator_pivot = bpy.data.objects.new("ELEVATOR", None)
bpy.context.collection.objects.link(elevator_pivot)
elevator_pivot.location = (0, tail_parameters(0)[0]+tail_parameters(0)[1]*.66, tail_parameters(0)[2])
for name in ("ELEVATOR_L", "ELEVATOR_R"):
    child = bpy.data.objects[name]
    world = child.matrix_world.copy()
    child.parent = elevator_pivot
    child.matrix_world = world


# Vertical tail and separate rudder, with a true vertical hinge pivot.
fin_vertices = [(-.06, 2.76, .18), (.06, 2.76, .18), (-.045, 3.43, 1.19), (.045, 3.43, 1.19), (-.035, 3.80, .25), (.035, 3.80, .25)]
fin_faces = [(0,1,3,2),(0,2,4),(1,5,3),(0,4,5,1),(2,3,5,4)]
mesh_object("GLIDER_FIN", fin_vertices, fin_faces, WHITE)
rudder_origin = (0, 3.76, .25)
rudder_vertices_world = [(-.04,3.76,.25),(.04,3.76,.25),(-.035,3.45,1.08),(.035,3.45,1.08),(-.015,4.16,.20),(.015,4.16,.20),(-.015,4.03,1.02),(.015,4.03,1.02)]
rudder_faces = [(0,1,3,2),(0,4,5,1),(2,3,7,6),(4,6,7,5),(0,2,6,4),(1,5,7,3)]
rudder = mesh_object("RUDDER", [(x-rudder_origin[0],y-rudder_origin[1],z-rudder_origin[2]) for x,y,z in rudder_vertices_world], rudder_faces, WHITE)
rudder.location = rudder_origin


# Upper-surface Schempp-Hirth style airbrakes, modeled around spanwise hinges.
for side, sign in (("L", -1), ("R", 1)):
    x = sign*2.45
    lead, chord, zc = wing_parameters(x)
    y = lead + chord*.43
    z = zc + chord*airfoil_thickness(.47)+.026
    brake = cube(f"AIRBRAKE_{side}", (x,y,z), (.67,.13,.017), RED, .018)
    # Cube origin becomes the forward hinge while keeping its world geometry.
    hinge = Vector((x,y-.13,z))
    for vertex in brake.data.vertices:
        vertex.co += brake.location-hinge
    brake.location = hinge


# Cockpit shell.  The ASK 21 interior is light, stippled glass fibre rather than
# a black void; keeping the tub below the sill also prevents a dark horizon band.
sphere("COCKPIT_WELL", (0,-1.55,.14), (.32,1.55,.25), INTERIOR, 40, 20)
canopy_stations = [
    (-3.12,.035,.025,.43),(-2.94,.18,.12,.50),(-2.64,.27,.21,.57),
    (-2.12,.315,.275,.61),(-1.48,.33,.30,.60),(-.90,.305,.26,.58),
    (-.48,.20,.15,.53),(-.27,.035,.025,.48),
]
canopy_segments=40

def canopy_section(name, section_stations):
    verts=[]
    for y,rx,rz,zc in section_stations:
        for index in range(canopy_segments):
            angle=index/canopy_segments*math.tau
            verts.append((rx*math.cos(angle),y,zc+rz*math.sin(angle)))
    polys=[]
    for ring in range(len(section_stations)-1):
        for index in range(canopy_segments):
            nxt=(index+1)%canopy_segments
            a=ring*canopy_segments+index;b=ring*canopy_segments+nxt
            c=(ring+1)*canopy_segments+nxt;d=(ring+1)*canopy_segments+index
            polys.append((a,b,c,d))
    return mesh_object(name,verts,polys,GLASS)

glass_root=bpy.data.objects.new("GLASS",None);bpy.context.collection.objects.link(glass_root)
front_glass=canopy_section("CANOPY_GLASS_FRONT",canopy_stations[:5])
rear_glass=canopy_section("CANOPY_GLASS_REAR",canopy_stations[4:])
front_glass.parent=glass_root;rear_glass.parent=glass_root
curve("GLIDER_CANOPY_SILL_L", [(-.27,-2.96,.45),(-.33,-1.48,.43),(-.20,-.28,.47)], DARK, .014)
curve("GLIDER_CANOPY_SILL_R", [(.27,-2.96,.45),(.33,-1.48,.43),(.20,-.28,.47)], DARK, .014)
curve("GLIDER_CANOPY_FRONT_BOW", [(-.24,-2.82,.51),(0,-2.82,.75),(.24,-2.82,.51)], DARK, .012)
curve("GLIDER_CANOPY_CENTRE_BOW", [(-.33,-1.48,.50),(0,-1.48,.90),(.33,-1.48,.50)], DARK, .014)
curve("GLIDER_CANOPY_REAR_BOW", [(-.18,-.46,.49),(0,-.46,.68),(.18,-.46,.49)], DARK, .012)
curve("ACCENT_FUSELAGE_L", [(-.26,-3.45,.06),(-.31,-2.0,.18),(-.27,-.45,.17),(-.20,.72,.13)], RED, .017)
curve("ACCENT_FUSELAGE_R", [(.26,-3.45,.06),(.31,-2.0,.18),(.27,-.45,.17),(.20,.72,.13)], RED, .017)


def make_seat(prefix, y):
    cube(f"SEAT_{prefix}_BASE", (0,y,.16), (.235,.36,.07), SEAT, .055, rotation=(math.radians(-8),0,0))
    cube(f"SEAT_{prefix}_BACK", (0,y+.31,.43), (.235,.065,.30), SEAT, .055, rotation=(math.radians(-13),0,0))
    # Four-point harness.
    for x in (-.10,.10):
        curve(f"HARNESS_{prefix}_{'L' if x<0 else 'R'}", [(x,y+.32,.78),(x*.45,y,.33),(0,y-.18,.25)], HARNESS, .016)


make_seat("FRONT", -2.08)
make_seat("REAR", -.63)


def extruded_panel(name, y, profile):
    vertices=[(x,y-d,z) for d in (-.045,.045) for x,z in profile]
    count=len(profile)
    faces=[tuple(range(count-1,-1,-1)),tuple(range(count,2*count))]
    for i in range(count):
        j=(i+1)%count
        faces.append((i,j,count+j,count+i))
    return bevel(mesh_object(name,vertices,faces,PANEL,False),.025,3)


def make_panel(prefix, y):
    profile=[(-.30,.32),(-.29,.59),(-.23,.71),(-.13,.77),(.13,.77),
             (.23,.71),(.29,.59),(.30,.32),(.17,.29),(.10,.10),(-.10,.10),(-.17,.29)]
    extruded_panel(f"PANEL_{prefix}",y,profile)
    gauges=((-0.125,.64,.072),(.125,.64,.072),(-.20,.44,.046),(-.10,.43,.046),(0,.43,.046),(.10,.43,.046),(.20,.44,.043))
    for index, (x,z,r) in enumerate(gauges):
        # Positive Y faces the pilot. The bright center and darker bezel remain
        # readable from the in-game eye point without expensive gauge textures.
        cylinder(f"GAUGE_RING_{prefix}_{index}",(x,y+.071,z),r+.010,.014,METAL,rotation=(math.pi/2,0,0),vertices=28)
        cylinder(f"GAUGE_{prefix}_{index}",(x,y+.083,z),r,.018,GAUGE,rotation=(math.pi/2,0,0),vertices=28)
        cube(f"GAUGE_NEEDLE_{prefix}_{index}",(x+r*.22,y+.095,z),(.032,.006,.006),WHITE,.004,rotation=(0,math.radians(index*21-28),0))
    cube(f"RADIO_{prefix}",(0,y+.07,.225),(.095,.022,.075),DARK,.014)
    cube(f"RADIO_DISPLAY_{prefix}",(0,y+.096,.245),(.068,.006,.021),YELLOW,.004)


make_panel("FRONT", -2.70)
make_panel("REAR", -1.18)

# Control sticks and airbrake handle.
for prefix, y in (("FRONT",-2.06),("REAR",-.58)):
    curve(f"STICK_{prefix}", [(0,y-.12,.18),(0,y-.15,.44),(.025,y-.18,.57)], METAL, .025)
    cylinder(f"GRIP_{prefix}",(.025,y-.18,.59),.042,.16,DARK,rotation=(math.pi/2,0,0),vertices=20)
cube("AIRBRAKE_HANDLE",(-.36,-2.05,.39),(.035,.19,.035),RED,.025,rotation=(0,math.radians(-18),0))


# ASK 21 B undercarriage: 380 mm main wheel, nose wheel and tail wheel.
bpy.ops.mesh.primitive_torus_add(major_radius=.155,minor_radius=.037,major_segments=32,minor_segments=10,location=(0,.36,-.22),rotation=(0,math.pi/2,0))
wheel=bpy.context.object;wheel.name="GEAR_MAIN_WHEEL";wheel.data.materials.append(RUBBER)
cylinder("GEAR_MAIN_HUB",(0,.36,-.22),.105,.09,METAL,rotation=(0,math.pi/2,0),vertices=28)
bpy.ops.mesh.primitive_torus_add(major_radius=.095,minor_radius=.026,major_segments=28,minor_segments=9,location=(0,-2.86,-.25),rotation=(0,math.pi/2,0))
nose_wheel=bpy.context.object;nose_wheel.name="GEAR_NOSE_WHEEL";nose_wheel.data.materials.append(RUBBER)
cylinder("GEAR_NOSE_HUB",(0,-2.86,-.25),.061,.065,METAL,rotation=(0,math.pi/2,0),vertices=24)
curve("GEAR_TAIL_SKID",[(0,3.35,.12),(0,3.82,.04),(0,4.02,.08)],METAL,.025)
cylinder("TOW_HOOK",(0,-3.87,-.08),.045,.10,METAL,rotation=(math.pi/2,0,0),vertices=20)

# Explicit center-of-gravity and camera reference nodes.
cg = bpy.data.objects.new("PHYSICS_CG", None);bpy.context.collection.objects.link(cg);cg.location=(0,0,0)
camera = bpy.data.objects.new("COCKPIT_CAMERA", None);bpy.context.collection.objects.link(camera);camera.location=(0,-2.12,.82)

# Export metadata makes dimension checks possible without interpreting the mesh.
fuselage["aircraft_class"] = "17 m two-seat composite training sailplane"
fuselage["wingspan_m"] = 17.0
fuselage["length_m"] = 8.35
fuselage["wing_area_m2"] = 17.95
fuselage["cockpit_width_m"] = 0.68
fuselage["fuselage_height_m"] = 0.9
fuselage["height_at_tail_m"] = 1.55
fuselage["geometry_origin"] = "physics center of gravity"

# Apply modifiers before export for predictable WebGL rendering.
bpy.context.view_layer.objects.active = fuselage
for obj in list(bpy.context.scene.objects):
    if obj.type == "MESH":
        for modifier in list(obj.modifiers):
            bpy.context.view_layer.objects.active = obj
            try:
                bpy.ops.object.modifier_apply(modifier=modifier.name)
            except RuntimeError:
                pass

SOURCE.parent.mkdir(parents=True, exist_ok=True)
OUTPUT.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE))
bpy.ops.export_scene.gltf(
    filepath=str(OUTPUT), export_format="GLB", export_apply=False,
    export_animations=False, export_materials="EXPORT", export_extras=True,
    export_cameras=False, export_lights=False,
)
print(f"ASK21_TRAINER_EXPORTED {OUTPUT}")
