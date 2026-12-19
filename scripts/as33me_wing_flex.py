"""Bind the Revision 15 wing surfaces and fittings in the simulator master."""
from collections import Counter
import numpy as np
from as33me_cabin_relief import attribute


def author_wing_flex(scene, doc, body, view):
    uses = Counter(n.get('mesh') for n in doc['nodes'])
    for node in doc['nodes']:
        if 'mesh' not in node:
            continue
        obj = scene.objects.get(node['name'])
        if not obj or obj.type != 'MESH':
            continue
        collections = {c.name for c in obj.users_collection}
        if '05   Wings and fittings' in collections:
            wing = True
        elif collections & {'09   Exterior • service and flight fittings', '11   Surface finish • joints and fairings'}:
            # Z-up Blender metres. The wing fittings are outboard of the
            # root and ahead of the tail. Include both halves of paired parts.
            points = [obj.matrix_world @ v.co for v in obj.data.vertices]
            wing = any(abs(p.x) > .32 and 1.5 < p.y < 3 for p in points)
        else:
            continue
        if not wing:
            continue
        assert uses[node['mesh']] == 1, obj.name
        primitives = doc['meshes'][node['mesh']]['primitives']
        if obj.name.startswith('Skin | hinge • seal'):
            # The same object carries tape on the elevator. Make its two
            # islands independent draws without changing any vertex data.
            group = obj.vertex_groups.new(name='Wing flex')
            members = [i for i,p in enumerate(points) if p.y < 3]
            group.add(members, 1, 'REPLACE')
            assert obj.matrix_world.is_identity and len(primitives) == 1
            primitive = primitives.pop()
            xyz = attribute(doc, body, primitive['attributes']['POSITION'], 3).copy()
            triangles = attribute(doc, body, primitive['indices'], 1).reshape(-1, 3).copy()
            # Match Blender group membership in the split glTF vertex order.
            positions = {(points[i].x, points[i].z, -points[i].y) for i in members}
            mask = np.array([tuple(v) in positions for v in xyz])
            assert set(map(tuple, xyz[mask])) == positions
            flags = mask[triangles]
            assert (flags == flags[:, :1]).all()
            for flex in (True, False):
                indices = triangles[flags[:, 0] == flex]
                assert indices.size
                accessor = doc['accessors'][primitive['indices']]
                doc['accessors'].append(dict(accessor, bufferView=view(indices.tobytes()), byteOffset=0, count=indices.size))
                primitives.append(dict(primitive, indices=len(doc['accessors'])-1, extras={'flexWithWing':flex}))
        else:
            obj['flexWithWing'] = True
            for primitive in primitives:
                primitive.setdefault('extras', {})['flexWithWing'] = obj['flexWithWing']
