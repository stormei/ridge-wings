"""Report boundary-loop centres in the LS8 cockpit panel meshes."""

from pathlib import Path

import bpy
import bmesh


ROOT = Path(__file__).resolve().parents[1]
BLEND = ROOT / "assets" / "source" / "flightgear-ls8" / "ls8-flightgear.blend"


def boundary_components(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    boundary = {edge for edge in bm.edges if len(edge.link_faces) == 1}
    components = []
    while boundary:
        seed = boundary.pop()
        edges = {seed}
        vertices = set(seed.verts)
        frontier = list(seed.verts)
        while frontier:
            vertex = frontier.pop()
            for edge in vertex.link_edges:
                if edge in boundary:
                    boundary.remove(edge)
                    edges.add(edge)
                    for linked in edge.verts:
                        if linked not in vertices:
                            vertices.add(linked)
                            frontier.append(linked)
        points = [obj.matrix_world @ vertex.co for vertex in vertices]
        centre = sum(points, points[0].copy() * 0.0) / len(points)
        spans = tuple(max(point[i] for point in points) - min(point[i] for point in points) for i in range(3))
        components.append((len(vertices), centre, spans))
    bm.free()
    return components


bpy.ops.wm.open_mainfile(filepath=str(BLEND))
for panel_name in ("panel.1", "panel.2"):
    panel = bpy.data.objects[panel_name]
    for count, centre, spans in boundary_components(panel):
        if count >= 6 and max(spans) < 0.25:
            print(
                "APERTURE",
                panel_name,
                count,
                "centre",
                tuple(round(value, 6) for value in centre),
                "spans",
                tuple(round(value, 6) for value in spans),
            )
vario = bpy.data.objects["FGI_VARIO"]
print("VARIO_CENTRE", tuple(round(value, 6) for value in vario.matrix_world.translation))
