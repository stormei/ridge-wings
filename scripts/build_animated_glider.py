import bpy
import bmesh
from mathutils import Vector

SOURCE = "/Users/eivindstormyr/Documents/ChatGPT/flightsim/public/models/sailplane/glider.glb"
OUTPUT = "/Users/eivindstormyr/Documents/ChatGPT/flightsim/public/models/sailplane/glider-animated.glb"

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SOURCE)
glider = bpy.data.objects["GLIDER"]


def bisect_mesh(obj, planes):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for point, normal in planes:
        geometry = list(bm.verts) + list(bm.edges) + list(bm.faces)
        bmesh.ops.bisect_plane(
            bm,
            geom=geometry,
            plane_co=Vector(point),
            plane_no=Vector(normal),
            clear_inner=False,
            clear_outer=False,
        )
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


bisect_mesh(
    glider,
    [
        ((3.15, 0, 0), (1, 0, 0)),
        ((7.25, 0, 0), (1, 0, 0)),
        ((-3.15, 0, 0), (1, 0, 0)),
        ((-7.25, 0, 0), (1, 0, 0)),
        ((0, -0.86, 0), (0, 1, 0)),
        ((0, 2.57, 0), (0, 1, 0)),
        ((0, 2.82, 0), (0, 1, 0)),
        ((0, 0, 0.88), (0, 0, 1)),
    ],
)


def separate_surface(name, predicate, origin):
    source_mesh = glider.data
    surface_mesh = source_mesh.copy()
    surface_mesh.name = name
    surface_bm = bmesh.new()
    surface_bm.from_mesh(surface_mesh)
    remove = [face for face in surface_bm.faces if not predicate(face.calc_center_median())]
    bmesh.ops.delete(surface_bm, geom=remove, context="FACES")
    bmesh.ops.delete(surface_bm, geom=[vertex for vertex in surface_bm.verts if not vertex.link_faces], context="VERTS")
    surface_bm.to_mesh(surface_mesh)
    surface_bm.free()

    base_bm = bmesh.new()
    base_bm.from_mesh(source_mesh)
    selected = [face for face in base_bm.faces if predicate(face.calc_center_median())]
    bmesh.ops.delete(base_bm, geom=selected, context="FACES")
    bmesh.ops.delete(base_bm, geom=[vertex for vertex in base_bm.verts if not vertex.link_faces], context="VERTS")
    base_bm.to_mesh(source_mesh)
    base_bm.free()

    surface = bpy.data.objects.new(name, surface_mesh)
    glider.users_collection[0].objects.link(surface)
    surface.parent = glider.parent
    pivot = Vector(origin)
    for vertex in surface_mesh.vertices:
        vertex.co -= pivot
    surface.location = pivot
    print(name, "faces", len(surface_mesh.polygons), "pivot", tuple(origin))
    return surface


# Blender import coordinates: X span, Y nose-to-tail, Z vertical.
aileron_right = separate_surface(
    "AILERON_R",
    lambda c: 3.15 < c.x < 7.25 and c.y > -0.86 and c.z > 0.0,
    (3.15, -0.86, 0.43),
)
aileron_left = separate_surface(
    "AILERON_L",
    lambda c: -7.25 < c.x < -3.15 and c.y > -0.86 and c.z > 0.0,
    (-3.15, -0.86, 0.43),
)
elevator = separate_surface(
    "ELEVATOR",
    lambda c: abs(c.x) > 0.07 and abs(c.x) < 1.24 and c.y > 2.57 and c.z > 0.88,
    (0.0, 2.57, 1.06),
)
rudder = separate_surface(
    "RUDDER",
    lambda c: abs(c.x) < 0.075 and c.y > 2.82 and c.z > -0.08,
    (0.0, 2.82, 0.45),
)


def make_airbrake(name, x):
    bpy.ops.mesh.primitive_cube_add(location=(x, -0.84, 0.23), scale=(0.72, 0.16, 0.012))
    panel = bpy.context.object
    panel.name = name
    panel.data.name = name
    panel.data.materials.append(glider.data.materials[0])
    # Move the origin to the forward spanwise hinge without moving geometry.
    pivot = Vector((x, -1.0, 0.23))
    for vertex in panel.data.vertices:
        vertex.co += panel.location - pivot
    panel.location = pivot
    return panel


airbrake_left = make_airbrake("AIRBRAKE_L", -2.05)
airbrake_right = make_airbrake("AIRBRAKE_R", 2.05)

# Keep the controls neutral in the asset. The game supplies live rotations.
for surface in (aileron_left, aileron_right, elevator, rudder, airbrake_left, airbrake_right):
    surface.rotation_mode = "XYZ"

bpy.ops.export_scene.gltf(
    filepath=OUTPUT,
    export_format="GLB",
    export_apply=False,
    export_animations=False,
    export_materials="EXPORT",
    export_cameras=False,
    export_lights=False,
)
print("EXPORTED", OUTPUT)
