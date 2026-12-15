import bpy
from collections import defaultdict, deque

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath="/Users/eivindstormyr/Documents/ChatGPT/flightsim/public/models/sailplane/glider.glb")
obj = bpy.data.objects["GLIDER"]
mesh = obj.data

adjacent = defaultdict(set)
vertex_faces = defaultdict(list)
for face in mesh.polygons:
    verts = list(face.vertices)
    for vertex in verts:
        vertex_faces[vertex].append(face.index)
    for a, b in zip(verts, verts[1:] + verts[:1]):
        adjacent[a].add(b)
        adjacent[b].add(a)

remaining = set(range(len(mesh.vertices)))
components = []
while remaining:
    first = remaining.pop()
    queue = deque([first])
    component = {first}
    while queue:
        for neighbor in adjacent[queue.popleft()]:
            if neighbor in remaining:
                remaining.remove(neighbor)
                component.add(neighbor)
                queue.append(neighbor)
    coords = [mesh.vertices[index].co for index in component]
    mins = tuple(min(co[axis] for co in coords) for axis in range(3))
    maxs = tuple(max(co[axis] for co in coords) for axis in range(3))
    faces = {face for vertex in component for face in vertex_faces[vertex]}
    components.append((len(component), len(faces), mins, maxs))

components.sort(reverse=True)
print("GLIDER_COMPONENTS")
for index, (vertices, faces, mins, maxs) in enumerate(components):
    print(index, "verts", vertices, "faces", faces,
          "min", tuple(round(value, 3) for value in mins),
          "max", tuple(round(value, 3) for value in maxs))
