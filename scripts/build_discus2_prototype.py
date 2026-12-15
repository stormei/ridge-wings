"""Create an original Discus-2b reference game aircraft and presentation renders.

This is an original real-time asset, built from published class dimensions and
visual reference rather than copied manufacturer geometry. Blender coordinates:
X = span, Y = nose-to-tail, Z = up.
"""

import bpy
import math
from pathlib import Path
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
MODEL_DIR = ROOT / "assets" / "source"
PUBLIC_DIR = ROOT / "public" / "models" / "sailplane"
RENDER_DIR = ROOT / "artifacts" / "discus2b-reference"
BLEND_PATH = MODEL_DIR / "discus2b-reference.blend"
GLB_PATH = PUBLIC_DIR / "discus2b-reference.glb"

bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, color, metallic=0.0, roughness=0.35, coat=0.0,
                  transmission=0.0, alpha=1.0, ior=1.46):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, alpha)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in shader.inputs:
        shader.inputs["Coat Weight"].default_value = coat
        shader.inputs["Coat Roughness"].default_value = 0.08
    elif "Clearcoat" in shader.inputs:
        shader.inputs["Clearcoat"].default_value = coat
        shader.inputs["Clearcoat Roughness"].default_value = 0.08
    if "Transmission Weight" in shader.inputs:
        shader.inputs["Transmission Weight"].default_value = transmission
    elif "Transmission" in shader.inputs:
        shader.inputs["Transmission"].default_value = transmission
    if "IOR" in shader.inputs:
        shader.inputs["IOR"].default_value = ior
    mat.diffuse_color = (*color, alpha)
    if alpha < 1.0:
        mat.surface_render_method = "DITHERED"
        mat.use_transparency_overlap = False
    return mat


GELCOAT = make_material("Discus White Gelcoat", (0.91, 0.935, 0.955), roughness=0.17, coat=0.9)
BLUE = make_material("Flightline Deep Blue", (0.018, 0.075, 0.19), roughness=0.2, coat=0.75)
CARBON = make_material("Cockpit Carbon", (0.012, 0.018, 0.025), roughness=0.34, coat=0.18)
INTERIOR = make_material("Cockpit Composite", (0.12, 0.145, 0.16), roughness=0.72)
SEAT = make_material("Seat Fabric", (0.055, 0.10, 0.16), roughness=0.9)
METAL = make_material("Anodized Metal", (0.28, 0.31, 0.34), metallic=0.72, roughness=0.25)
RUBBER = make_material("Tire", (0.008, 0.01, 0.012), roughness=0.86)
GLASS = bpy.data.materials.new("Canopy Acrylic")
GLASS.use_nodes = True
glass_nodes = GLASS.node_tree.nodes
glass_links = GLASS.node_tree.links
glass_nodes.clear()
glass_out = glass_nodes.new("ShaderNodeOutputMaterial")
glass_shader = glass_nodes.new("ShaderNodeBsdfPrincipled")
glass_shader.inputs["Base Color"].default_value = (0.075, 0.19, 0.27, 1.0)
glass_shader.inputs["Roughness"].default_value = 0.035
glass_shader.inputs["Metallic"].default_value = 0.0
glass_shader.inputs["IOR"].default_value = 1.49
glass_shader.inputs["Transmission Weight"].default_value = 0.94
glass_shader.inputs["Alpha"].default_value = 0.32
glass_links.new(glass_shader.outputs["BSDF"], glass_out.inputs["Surface"])
GLASS.diffuse_color = (0.075, 0.19, 0.27, 0.32)
GLASS.surface_render_method = "DITHERED"
GLASS.use_transparency_overlap = False
GAUGE = make_material("Instrument Face", (0.004, 0.007, 0.01), roughness=0.45)
RED = make_material("Safety Red", (0.72, 0.018, 0.012), roughness=0.28, coat=0.6)
LETTERING = make_material("Registration Charcoal", (0.018, 0.025, 0.032), roughness=0.31, coat=0.22)
GROUND = make_material("Studio Floor", (0.12, 0.145, 0.17), roughness=0.62)


def mesh_object(name, vertices, faces, material, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    return obj


def bevel(obj, width=0.015, segments=3):
    mod = obj.modifiers.new("Edge radius", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    return obj


def cube(name, location, scale, material, radius=0.0, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    if radius:
        bevel(obj, radius)
    return obj


def cylinder(name, location, radius, depth, material, rotation=(0, 0, 0), vertices=32):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth,
                                       location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(material)
    bevel(obj, min(radius * 0.12, 0.012), 2)
    return obj


def curve(name, points, material, thickness=0.012):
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
    data.materials.append(material)
    return obj


def side_text(name, body, location, size, material, side=1):
    data = bpy.data.curves.new(name, "FONT")
    data.body = body
    data.align_x = "CENTER"
    data.align_y = "CENTER"
    data.size = size
    data.extrude = .0012
    data.bevel_depth = .0005
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    data.materials.append(material)
    obj.location = location
    obj.rotation_euler = (math.pi / 2, 0, math.pi / 2 if side > 0 else -math.pi / 2)
    if side < 0:
        obj.scale.x = -1
    return obj


def loft(name, stations, segments, material):
    vertices = []
    for y, rx, rz, zc in stations:
        for index in range(segments):
            angle = index / segments * math.tau
            # Slightly flatter lower fuselage and crowned upper shell.
            s = math.sin(angle)
            zshape = s if s >= 0 else 0.82 * s
            vertices.append((rx * math.cos(angle), y, zc + rz * zshape))
    faces = []
    for ring in range(len(stations) - 1):
        for index in range(segments):
            nxt = (index + 1) % segments
            a = ring * segments + index
            b = ring * segments + nxt
            c = (ring + 1) * segments + nxt
            d = (ring + 1) * segments + index
            faces.append((a, b, c, d))
    faces.append(tuple(range(segments - 1, -1, -1)))
    last = (len(stations) - 1) * segments
    faces.append(tuple(last + i for i in range(segments)))
    return mesh_object(name, vertices, faces, material)


# Discus-2b: 6.58 m fuselage. Sections are normalized from the published
# side-view proportions and corrected against the official overall dimension.
fuselage_stations = [
    (-3.290, .008, .008, .015), (-3.245, .095, .078, .010),
    (-3.125, .185, .145, .005), (-2.940, .255, .210, .012),
    (-2.690, .305, .275, .035), (-2.370, .345, .335, .075),
    (-2.020, .372, .385, .115), (-1.620, .385, .410, .140),
    (-1.200, .372, .390, .145), (-.800, .338, .335, .135),
    (-.400, .300, .275, .120), (0.000, .270, .228, .110),
    (.450, .225, .185, .115), (.900, .185, .153, .130),
    (1.350, .148, .130, .160), (1.800, .115, .112, .205),
    (2.200, .088, .095, .265), (2.550, .068, .082, .335),
    (2.850, .050, .068, .405), (3.080, .035, .054, .455),
    (3.240, .020, .034, .480), (3.290, .008, .012, .486),
]
fuselage = loft("FUSELAGE", fuselage_stations, 96, GELCOAT)
fuselage["aircraft"] = "Original Discus-2b reference 15 m competition sailplane"
fuselage["wingspan_m"] = 15.0
fuselage["length_m"] = 6.58
fuselage["game_asset_status"] = "reference-quality exterior preview"


def naca_thickness(fraction, ratio):
    x = max(0.0001, min(1.0, fraction))
    return 5 * ratio * (0.2969 * math.sqrt(x) - 0.1260 * x - 0.3516*x*x
                        + 0.2843*x**3 - 0.1036*x**4)


def surface(name, spans, parameter_fn, fractions, material, thickness=.11, origin=None):
    verts = []
    loop = len(fractions) * 2
    for span in spans:
        lead, chord, zc = parameter_fn(span)
        upper = [(span, lead + chord*f, zc + chord*naca_thickness(f, thickness)) for f in fractions]
        lower = [(span, lead + chord*f, zc - chord*naca_thickness(f, thickness)*.72)
                 for f in reversed(fractions)]
        verts.extend(upper + lower)
    faces = []
    for ring in range(len(spans)-1):
        for index in range(loop):
            nxt = (index+1) % loop
            faces.append((ring*loop+index, ring*loop+nxt,
                          (ring+1)*loop+nxt, (ring+1)*loop+index))
    faces.append(tuple(range(loop-1, -1, -1)))
    last = (len(spans)-1)*loop
    faces.append(tuple(last+i for i in range(loop)))
    if origin:
        verts = [(x-origin[0], y-origin[1], z-origin[2]) for x, y, z in verts]
    obj = mesh_object(name, verts, faces, material)
    if origin:
        obj.location = origin
    return obj


def wing_params(x):
    a = abs(x)
    t = min(a / 7.5, 1.0)
    # Discus-style multi-taper planform and subtle rising winglet.
    # Characteristic Discus triple-taper crescent leading edge.
    if a < 2.45:
        chord = 1.12 - .095 * a
        leading = -.505 + .030 * a
    elif a < 5.35:
        u = (a - 2.45) / 2.90
        chord = .887 + (.555 - .887) * u
        leading = -.431 + (.020 + .431) * u
    else:
        u = (a - 5.35) / 2.15
        chord = .555 + (.245 - .555) * u
        leading = .020 + (.360 - .020) * u
    dihedral = .026*a + .0036*a*a
    winglet = .30 * max(0.0, (a-7.06)/.44) ** 2
    return leading, chord, .105 + dihedral + winglet


fractions = [0, .012, .030, .060, .105, .165, .24, .33, .43, .54, .64, .72]
for side, sign in (("L", -1), ("R", 1)):
    spans = [sign*v for v in (.22, .65, 1.35, 2.25, 3.30, 4.35, 5.35, 6.20, 6.82, 7.18, 7.42, 7.50)]
    surface(f"WING_{side}", spans, wing_params, fractions, GELCOAT, .102)

    # Inner fixed trailing edge, outer flaperon/aileron and tip closure.
    surface(f"WING_TRAILING_INNER_{side}", [sign*.22, sign*1.3, sign*2.55],
            wing_params, [.745, .80, .87, .93, .985], GELCOAT, .066)
    a_spans = [sign*v for v in (2.60, 3.6, 4.75, 5.85, 6.85, 7.12)]
    mid = sign*4.85
    lead, chord, zc = wing_params(mid)
    surface(f"AILERON_{side}", a_spans, wing_params, [.755, .81, .875, .94, .992],
            GELCOAT, .064, origin=(mid, lead+chord*.755, zc))
    surface(f"WING_TIP_{side}", [sign*7.14, sign*7.50], wing_params,
            [.755, .82, .90, .98], BLUE, .06)

    # Flush upper Schempp-Hirth airbrake around a correct forward hinge.
    x = sign*2.0
    lead, chord, zc = wing_params(x)
    y = lead + chord*.44
    z = zc + chord*naca_thickness(.50, .115) + .012
    brake = cube(f"AIRBRAKE_{side}", (x, y, z), (.52, .115, .009), GELCOAT, .009)
    hinge = Vector((x, y-.115, z))
    for vertex in brake.data.vertices:
        vertex.co += brake.location-hinge
    brake.location = hinge


# High T-tail typical of the Discus family.
def tail_params(x):
    t = min(abs(x)/1.27, 1)
    return (2.58 + .16*t, .76 - .37*t, 1.39 + .01*abs(x))


for side, sign in (("L", -1), ("R", 1)):
    spans = [sign*.045, sign*.42, sign*.82, sign*1.27]
    surface(f"TAILPLANE_{side}", spans, tail_params, [0, .07, .18, .34, .52, .66], GELCOAT, .095)
    mid = sign*.65
    lead, chord, zc = tail_params(mid)
    surface(f"ELEVATOR_{side}", spans, tail_params, [.69, .77, .87, .95, 1],
            GELCOAT, .078, origin=(mid, lead+chord*.69, zc))

elevator_root = bpy.data.objects.new("ELEVATOR", None)
bpy.context.collection.objects.link(elevator_root)
elevator_root.location = (0, 3.04, 1.40)
for name in ("ELEVATOR_L", "ELEVATOR_R"):
    child = bpy.data.objects[name]
    world = child.matrix_world.copy()
    child.parent = elevator_root
    child.matrix_world = world


fin_vertices = [
    (-.055, 2.10, .35), (.055, 2.10, .35), (-.042, 2.48, 1.44), (.042, 2.48, 1.44),
    (-.035, 2.78, 1.56), (.035, 2.78, 1.56), (-.022, 3.20, .48), (.022, 3.20, .48),
]
fin_faces = [(0,1,3,2), (2,3,5,4), (0,2,4,6), (1,7,5,3), (4,5,7,6), (0,6,7,1)]
mesh_object("FIN", fin_vertices, fin_faces, GELCOAT)
rudder_origin = (0, 2.77, .48)
rudder_world = [
    (-.032,2.77,.48),(.032,2.77,.48),(-.032,2.76,1.52),(.032,2.76,1.52),
    (-.016,3.27,.48),(.016,3.27,.48),(-.014,3.10,1.38),(.014,3.10,1.38),
]
rudder_faces = [(0,1,3,2),(0,4,5,1),(2,3,7,6),(4,6,7,5),(0,2,6,4),(1,5,7,3)]
rudder = mesh_object("RUDDER", [(x, y-rudder_origin[1], z-rudder_origin[2]) for x,y,z in rudder_world],
                     rudder_faces, GELCOAT)
rudder.location = rudder_origin
curve("TAIL_ACCENT", [(0,2.28,.64),(0,2.52,1.12),(0,2.73,1.42)], BLUE, .035)

# Modelled markings remain crisp without requiring external texture assets.
side_text("REGISTRATION_R", "D-3902", (.226, .88, .235), .155, LETTERING, 1)
side_text("TYPE_R", "Discus 2b", (.315, -.47, .255), .052, LETTERING, 1)


# Open cockpit tub.  The previous preview used a closed sphere here, which
# incorrectly blocked the seat and panel when viewed through the canopy.
tub_stations = [(-2.56,.15,.37,.12), (-2.28,.27,.39,.22),
                (-1.88,.33,.40,.30), (-1.42,.34,.40,.34),
                (-1.00,.31,.40,.30), (-.62,.23,.40,.20), (-.38,.08,.40,.08)]
tub_vertices = []
tub_steps = 20
for y, rx, ztop, depth in tub_stations:
    for i in range(tub_steps + 1):
        angle = i / tub_steps * math.pi
        tub_vertices.append((rx * math.cos(angle), y, ztop - depth * math.sin(angle)))
tub_faces = []
tub_stride = tub_steps + 1
for ring in range(len(tub_stations) - 1):
    for i in range(tub_steps):
        tub_faces.append((ring*tub_stride+i, ring*tub_stride+i+1,
                          (ring+1)*tub_stride+i+1, (ring+1)*tub_stride+i))
well = mesh_object("COCKPIT_WELL", tub_vertices, tub_faces, INTERIOR)

canopy_stations = [
    (-2.68,.025,.015,.40), (-2.55,.18,.12,.46), (-2.28,.29,.23,.54),
    (-1.88,.355,.32,.58), (-1.42,.365,.36,.57), (-.98,.34,.32,.55),
    (-.60,.27,.23,.51), (-.35,.12,.08,.45), (-.26,.025,.015,.41),
]
canopy_verts = []
canopy_steps = 32
for y, rx, rz, zc in canopy_stations:
    for i in range(canopy_steps+1):
        angle = i/canopy_steps*math.pi
        canopy_verts.append((rx*math.cos(angle), y, zc+rz*math.sin(angle)))
canopy_faces = []
stride = canopy_steps+1
for ring in range(len(canopy_stations)-1):
    for i in range(canopy_steps):
        canopy_faces.append((ring*stride+i, ring*stride+i+1,
                             (ring+1)*stride+i+1, (ring+1)*stride+i))
canopy = mesh_object("CANOPY_GLASS", canopy_verts, canopy_faces, GLASS)
solidify = canopy.modifiers.new("Acrylic thickness", "SOLIDIFY")
solidify.thickness = .004
solidify.offset = 0.0
canopy_root = bpy.data.objects.new("CANOPY", None)
bpy.context.collection.objects.link(canopy_root)
canopy.parent = canopy_root
canopy_root["hinge_axis"] = "Y"
canopy_root["hinge_world_position"] = [-0.37, -0.28, 0.42]
curve("CANOPY_SILL_L", [(-.02,-2.67,.405),(-.35,-1.52,.405),(-.025,-.27,.405)], CARBON, .015)
curve("CANOPY_SILL_R", [(.02,-2.67,.405),(.35,-1.52,.405),(.025,-.27,.405)], CARBON, .015)
curve("CANOPY_BOW", [(-.34,-.42,.43),(0,-.42,.72),(.34,-.42,.43)], CARBON, .012)


# Simplified but readable competition cockpit.
cube("SEAT_BASE", (0,-1.24,.18), (.255,.41,.065), SEAT, .055, rotation=(math.radians(-6),0,0))
cube("SEAT_BACK", (0,-.91,.43), (.255,.075,.30), SEAT, .055, rotation=(math.radians(-16),0,0))
cube("HEADREST", (0,-.61,.54), (.18,.10,.11), SEAT, .05, rotation=(math.radians(-10),0,0))
for x in (-.11,.11):
    curve(f"HARNESS_{'L' if x < 0 else 'R'}", [(x,-.88,.73),(x*.45,-1.22,.35),(0,-1.42,.25)], METAL, .014)

panel_profile = [(-.31,.34),(-.29,.62),(-.22,.72),(-.10,.77),(.10,.77),(.22,.72),(.29,.62),(.31,.34),(.20,.28),(-.20,.28)]
panel_y = -2.30
panel_vertices = [(x,panel_y+d,z) for d in (-.035,.035) for x,z in panel_profile]
n = len(panel_profile)
panel_faces = [tuple(range(n-1,-1,-1)), tuple(range(n,2*n))]
for i in range(n):
    j = (i+1)%n
    panel_faces.append((i,j,n+j,n+i))
bevel(mesh_object("INSTRUMENT_PANEL", panel_vertices, panel_faces, CARBON, False), .018)
gauges = [(-.15,.62,.072),(.04,.62,.072),(.20,.60,.054),(-.12,.43,.052),(.04,.43,.052),(.18,.42,.046)]
for i,(x,z,r) in enumerate(gauges):
    cylinder(f"GAUGE_BEZEL_{i}",(x,panel_y-.049,z),r+.009,.018,METAL,rotation=(math.pi/2,0,0),vertices=28)
    cylinder(f"GAUGE_FACE_{i}",(x,panel_y-.061,z),r,.02,GAUGE,rotation=(math.pi/2,0,0),vertices=28)
cube("FLIGHT_COMPUTER", (.02,panel_y-.055,.31),(.10,.018,.042),CARBON,.009)
curve("CONTROL_STICK", [(0,-1.48,.18),(0,-1.52,.42),(.025,-1.57,.55)], METAL, .023)
cylinder("STICK_GRIP",(.025,-1.57,.575),.038,.14,CARBON,rotation=(math.pi/2,0,0),vertices=20)
cube("AIRBRAKE_HANDLE",(-.31,-1.30,.34),(.027,.16,.027),BLUE,.02,rotation=(0,math.radians(-17),0))


# Semi-retractable main wheel with a separate named animation root.
gear_root = bpy.data.objects.new("LANDING_GEAR", None)
bpy.context.collection.objects.link(gear_root)
bpy.ops.mesh.primitive_torus_add(major_radius=.145, minor_radius=.035, major_segments=40,
                                minor_segments=12, location=(0,.06,-.23), rotation=(0,math.pi/2,0))
wheel = bpy.context.object
wheel.name = "MAIN_WHEEL"
wheel.data.materials.append(RUBBER)
cylinder("MAIN_WHEEL_HUB",(0,.06,-.23),.095,.075,METAL,rotation=(0,math.pi/2,0),vertices=32)
for name in ("MAIN_WHEEL", "MAIN_WHEEL_HUB"):
    bpy.data.objects[name].parent = gear_root
cube("GEAR_DOOR_L",(-.105,.08,-.19),(.075,.24,.018),GELCOAT,.012)
cube("GEAR_DOOR_R",(.105,.08,-.19),(.075,.24,.018),GELCOAT,.012)
cylinder("NOSE_TOW_HOOK",(0,-3.05,-.065),.035,.075,METAL,rotation=(math.pi/2,0,0),vertices=20)


cg = bpy.data.objects.new("PHYSICS_CG", None)
bpy.context.collection.objects.link(cg)
camera_marker = bpy.data.objects.new("COCKPIT_CAMERA", None)
bpy.context.collection.objects.link(camera_marker)
camera_marker.location = (0,-1.58,.78)


# Apply bevels for deterministic GLB output.
for obj in list(bpy.context.scene.objects):
    if obj.type == "MESH":
        for modifier in list(obj.modifiers):
            bpy.context.view_layer.objects.active = obj
            obj.select_set(True)
            try:
                bpy.ops.object.modifier_apply(modifier=modifier.name)
            except RuntimeError:
                pass
            obj.select_set(False)


MODEL_DIR.mkdir(parents=True, exist_ok=True)
PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
RENDER_DIR.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))
bpy.ops.export_scene.gltf(filepath=str(GLB_PATH), export_format="GLB", export_apply=False,
                          export_animations=False, export_materials="EXPORT", export_extras=True,
                          export_cameras=False, export_lights=False)


# Presentation scene, excluded from the exported GLB because it is added afterwards.
bpy.ops.mesh.primitive_plane_add(size=80, location=(0,0,-.42))
floor = bpy.context.object
floor.name = "RENDER_FLOOR"
floor.data.materials.append(GROUND)

world = bpy.data.worlds.new("Norwegian Summer Studio")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (.055,.13,.24,1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = .32
bpy.context.scene.world = world

def area_light(name, location, energy, size, color):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.shape = "DISK"
    data.size = size
    data.color = color
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (Vector((0,0,.2))-obj.location).to_track_quat("-Z","Y").to_euler()

area_light("Sun softbox", (-5,-7,10), 1700, 5.0, (1.0,.91,.78))
area_light("Sky fill", (7,-1,6), 1050, 6.0, (.56,.75,1.0))
area_light("Rim", (2,8,5), 1200, 4.0, (.72,.84,1.0))

scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 1600
scene.render.resolution_y = 1000
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.film_transparent = False
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.render.resolution_percentage = 100

camera_data = bpy.data.cameras.new("Presentation Camera")
camera = bpy.data.objects.new("Presentation Camera", camera_data)
bpy.context.collection.objects.link(camera)
scene.camera = camera
camera.data.lens = 58

def render_view(filename, position, target=(0,0,.25), lens=58):
    camera.location = position
    camera.data.lens = lens
    camera.rotation_euler = (Vector(target)-camera.location).to_track_quat("-Z","Y").to_euler()
    scene.render.filepath = str(RENDER_DIR / filename)
    bpy.ops.render.render(write_still=True)

render_view("discus2_three_quarter.png", (10,-11,5.6), (0,-.1,.35), 62)
render_view("discus2_front.png", (11,-8,2.2), (0,-.1,.28), 70)
render_view("discus2_cockpit.png", (2.8,-5.4,2.2), (0,-1.45,.45), 72)

print(f"DISCUS2_BLEND {BLEND_PATH}")
print(f"DISCUS2_GLB {GLB_PATH}")
print(f"DISCUS2_RENDERS {RENDER_DIR}")
