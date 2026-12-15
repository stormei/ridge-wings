"""Rebuild the canopy surround and photo-traced dashboard, then export.

Run in the editable AS 33 Me cockpit-fit Blender file, at the closed position.
"""
import bpy
import bmesh
import math
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


def smoothstep(value):
    value = max(0, min(1, value))
    return value * value * (3 - 2 * value)


def build_canopy_surround(acrylic_source, glazing):
    from mathutils.kdtree import KDTree
    matrix = glazing.matrix_world
    glass_points = [matrix @ v.co for v in acrylic_source.vertices]
    border_ids = sorted({i for p in acrylic_source.polygons if p.material_index == 1 for i in p.vertices})
    clear_ids = {i for p in acrylic_source.polygons if p.material_index == 0 for i in p.vertices}
    assert len(border_ids) == 448 and not clear_ids.intersection(border_ids)
    clear = KDTree(len(clear_ids))
    for index in clear_ids:
        clear.insert(glass_points[index], index)
    clear.balance()
    lower = []
    upper = []
    for index in range(0, len(border_ids), 2):
        a, b = [glass_points[i] for i in border_ids[index:index+2]]
        near_a, _, dist_a = clear.find(a)
        near_b, _, dist_b = clear.find(b)
        assert min(dist_a, dist_b) < .00002
        lower.append(b if dist_a < dist_b else a)
        upper.append(near_a if dist_a < dist_b else near_b)

    surface = BVHTree.FromPolygons(glass_points, [tuple(p.vertices) for p in acrylic_source.polygons if p.material_index == 0])
    vertices = []
    for index, base in enumerate(lower):
        tangent = (lower[(index+1) % len(lower)] - lower[index-1]).normalized()
        inward = Vector((-tangent.y, tangent.x, 0)).normalized()
        up = tangent.cross(inward).normalized()
        side = abs(base.x)
        width = .018 + .018 * smoothstep((side-.045)/.235)
        height = .012 + .010 * smoothstep((side-.085)/.185)
        if .89 < base.y < 1.42:
            height += .006 * smoothstep((base.y-.89)/.18) * smoothstep((1.42-base.y)/.20)
        next_step = (upper[index]-base).normalized()
        band_height = .003 + (.007 + .004*smoothstep((side-.12)/.17))*smoothstep((base.y-.46)/.19)
        point, normal, _, _ = surface.find_nearest(upper[index] + next_step*band_height)
        if normal.dot(up-inward) < 0:
            normal.negate()
        edge = point + normal*.0011
        bond = upper[index] + normal*.0008
        nose_clearance = .009 * smoothstep((base.y-.42)/.04) * smoothstep((.58-base.y)/.065)
        side_weight = smoothstep((side-.14)/.14)
        inner_floor = .0005 + .004 * side_weight
        cap = base + inward*(width-.004)
        section = [
            base + inward*.0004 + up*.00025,
            bond,
            edge,
            cap + up*height,
            base + inward*width + up*(height-.002),
            base + inward*width + up*(inner_floor+.002),
            base + inward*(width-.002) + up*inner_floor,
            base + inward*(width*.69) + up*(inner_floor+.002*side_weight),
            base + inward*(width*.54) + up*(inner_floor+.004*side_weight),
            base + inward*(width*.30) + up*(inner_floor+.004*side_weight),
            base + inward*(width*.19) + up*(inner_floor+.002*side_weight),
            base + inward*.0025 + up*.0005,
        ]
        for k, point in enumerate(section):
            if k >= 3:
                point.z += nose_clearance * smoothstep((k-1 if k < 7 else 12-k)/3)
        vertices.extend(section)
    steps = 12
    for _ in range(5):
        previous = vertices.copy()
        for j in range(len(lower)):
            for k in range(3, steps):
                index = j*steps+k
                vertices[index] = (previous[((j-1)%len(lower))*steps+k] + 2*previous[index] + previous[((j+1)%len(lower))*steps+k])*.25
    faces = []
    for index in range(len(lower)):
        for j in range(steps):
            k = (j+1) % steps
            following = ((index+1)%len(lower))*steps
            faces.append((index*steps+j, index*steps+k, following+k, following+j))
    mesh = bpy.data.meshes.new('Canopy surround | fitted perimeter sections')
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    assert all(edge.is_manifold for edge in bm.edges)
    assert all(face.calc_area() > 1e-11 for face in bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(bpy.data.materials['Warm white gelcoat.001'])
    mesh.materials.append(bpy.data.materials['AS33 interior | satin canopy inner frame'])
    for face in mesh.polygons:
        face.material_index = int(2 <= face.index % steps <= 6)
        face.use_smooth = True
    return mesh

def rebuild_canopy_frame():
    frame = bpy.data.objects['Canopy inner perimeter frame']
    glazing = bpy.data.objects['Canopy • faired acrylic']
    assert frame.parent == glazing.parent
    source_name = 'Canopy acrylic | original trim datum'
    source = bpy.data.meshes.get(source_name)
    if source is None:
        source = glazing.data
        source.name = source_name
        source.use_fake_user = True

    surround = build_canopy_surround(source, glazing)
    # The old opaque border was a separate primitive on the glazing. Keep
    # its clear faces and replace the entire old border with the new surround.
    clear = source.copy()
    clear.use_fake_user = False
    clear.name = 'Canopy acrylic | trimmed to the new surround'
    bm = bmesh.new()
    bm.from_mesh(clear)
    old_border = {v for face in bm.faces if face.material_index == 1 for v in face.verts}
    bmesh.ops.delete(bm, geom=list(old_border), context='VERTS')
    bm.to_mesh(clear)
    bm.free()
    clear.materials.pop(index=1)
    clear.update()

    old_frame, old_glass = frame.data, glazing.data
    surround.transform(frame.matrix_world.inverted())
    frame.data, glazing.data = surround, clear
    for old in (old_frame, old_glass):
        if old != source and not old.users:
            bpy.data.meshes.remove(old)
    frame['reference'] = 'D-KLME open-canopy photo and Schleicher canopy-handle close-up'
    return frame


def canopy_finish_part(frame, material_index):
    """Separate the two finishes for the existing glTF primitive targets."""
    mesh = frame.data.copy()
    material = mesh.materials[material_index]
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index != material_index], context='FACES')
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.clear()
    mesh.materials.append(material)
    for face in mesh.polygons:
        face.material_index = 0
    mesh.transform(frame.matrix_world)
    return mesh


# Schleicher AS 33 Me template, first outline in the Word document header.
# Coordinates read from the outer line on the left half of a 900-unit image.
FACTORY_UPPER_HALF = [
    (0,357),(1,345.3),(4,336.3),(8,329),(20,314.9),(48,284),
    (100,226.3),(150,171),(175,147.5),(200,127.2),(225,110),
    (250,95.3),(275,82.9),(300,72.1),(325,63.6),(350,56.5),
    (375,51.1),(400,47.4),(425,45.2),(450,44.6),
]
FACTORY_LOWER_HALF = [
    (0,501),(2,511.1),(8,519.3),(18,524.6),(25,525.2),(45,525.2),
    (52,523.4),(60,517.9),(70,509.8),(85,500.8),(100,494.9),
    (120,490.7),(140,490.1),(175,490.1),(193,490.1),(215,491.1),
    (230,494.5),(245,500),(258,507.4),(280,526.6),(302,560.9),
    (321.3,595),(327.8,610),(334,630),(337.9,650),(339.9,675),
    (340.1,700),(340.3,740),(340.7,780),(341.3,840),(341.3,851),
    (342.1,859),(345.1,866),(349.6,871),(359.3,875.8),
    (380,876.2),(415,876.2),(450,876.2),
]
PANEL_WIDTH = .402
PANEL_SLOPE = .126
PANEL_SHOULDER_Y = 525.2
# D-KLME open-canopy photo fit, measured at the white mating edge in the model.
# The factory drawing gives the fascia profile. Its installed pose comes from the photo.
SEAM_STATION = 1.022
SHOULDER_ABOVE_WHITE_SEAM = .043
DASHBOARD_DROP = .070
PAD_RINGS = 121
PAD_SIDES = 12
INSTRUMENT_SUPPORTS = ('Port instrument support beam', 'Starboard instrument support beam')
# D-KLME photo centers in mm from the centerline and crown. Register the
# photo to the fascia outline before measuring the instrument centers.
PANEL_INSTRUMENTS = [
    ('Navigation', 1, 113, .0995, .1633, False),
    ('Radio', -103, 89, .052, .052, True),
    ('Motor', -6, 284, .071, .111, False),
    ('Airspeed', 107, 91, .048, .048, True),
    ('Electronic vario', 104, 157, .048, .048, True),
    ('Mechanical vario', 170, 158, .048, .048, True),
    ('Compass', -102, 154, .048, .048, True),
]
DASHBOARD_SCALE = 1.12
DASHBOARD_PIVOT = Vector((0,.986,.753))
DASHBOARD_FIT = (Matrix.Translation(DASHBOARD_PIVOT) @ Matrix.Scale(DASHBOARD_SCALE,4)
                 @ Matrix.Translation(-DASHBOARD_PIVOT))


def white_seam_datum(frame):
    # Section vertex zero is the lower outer gelcoat edge in build_canopy_surround.
    # Use both sides to get a centerline datum for the closed moving canopy.
    edges = [frame.matrix_world @ v.co for v in list(frame.data.vertices)[::12]]
    ends = []
    for side in (-1,1):
        for a,b in zip(edges,edges[1:]+edges[:1]):
            if side*a.x>0 and side*b.x>0 and min(a.y,b.y)<=SEAM_STATION<max(a.y,b.y):
                ends.append(a.lerp(b,(SEAM_STATION-a.y)/(b.y-a.y)))
                break
    assert len(ends)==2
    return (ends[0]+ends[1])*.5


def instrument_center(x, down):
    return Vector((x*.001, PANEL_CROWN_Z-down*.001))


def factory_point(point):
    return Vector(((point.x-450)*PANEL_WIDTH/900,
                   PANEL_CROWN_Z-(point.y-44.6)*PANEL_WIDTH/900))


def mirror_factory_half(points):
    return points+[(900-x,y) for x,y in reversed(points[:-1])]


def sample_trace(trace, count, closed=False):
    """Sample a smooth interpolating curve in the photo plane."""
    pts = [Vector(point) for point in trace]
    result = []
    for i in range(len(pts) if closed else len(pts)-1):
        p0 = pts[(i-1)%len(pts)] if closed else pts[max(0,i-1)]
        p1 = pts[i]
        p2 = pts[(i+1)%len(pts)]
        p3 = pts[(i+2)%len(pts)] if closed else pts[min(i+2,len(pts)-1)]
        for step in range(count):
            t = step/count
            result.append(.5*(2*p1+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t*t*t))
    if not closed:
        result.append(pts[-1])
    return result


def panel_world(point, y_offset=0):
    return Vector((point.x, PANEL_SEAM_Y+PANEL_SLOPE*(PANEL_SHOULDER_Z-point.y)+y_offset, point.y))


def section_hole(x, z, width, height, sides=32):
    return [Vector((x+width*.5*math.cos(i*math.tau/sides),
                    z+height*.5*math.sin(i*math.tau/sides))) for i in range(sides)]


def rectangle_hole(x, z, width, height):
    return [Vector((x+a*width*.5,z+b*height*.5)) for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]]


def inside_outline(point, outline):
    inside = False
    x, z = point
    for i,a in enumerate(outline):
        b = outline[i-1]
        if (a.y>z)!=(b.y>z) and x<a.x+(b.x-a.x)*(z-a.y)/(b.y-a.y):
            inside = not inside
    return inside


def solid_photo_fascia():
    from mathutils.geometry import delaunay_2d_cdt

    # Openings follow the installed avionics envelopes and fit inside their bezels.
    upper = mirror_factory_half([(0,410)]+FACTORY_UPPER_HALF)
    lower = mirror_factory_half([(0,451)]+FACTORY_LOWER_HALF)
    outline = [factory_point(p) for p in sample_trace(upper+lower[::-1], 4, closed=True)]
    holes = []
    for _, x, z, width, height, round_cutout in PANEL_INSTRUMENTS:
        center = instrument_center(x,z)
        holes.append(section_hole(center.x,center.y,width,height) if round_cutout
                     else rectangle_hole(center.x,center.y,width,height))
    planar = []
    edges = []
    for loop in [outline]+holes:
        start = len(planar)
        planar.extend(loop)
        edges.extend((start+i,start+(i+1)%len(loop)) for i in range(len(loop)))
    coords, _, candidates, _, _, _ = delaunay_2d_cdt(planar,edges,[],0,1e-7)
    triangles = []
    for indices in candidates:
        a,b,c = [coords[i] for i in indices]
        center = (a+b+c)/3
        if inside_outline(center,outline) and not any(inside_outline(center,h) for h in holes):
            if (b-a).cross(c-a) > 0:
                indices = list(reversed(indices))
            triangles.append(indices)
    points = [panel_world(p) for p in coords]
    count = len(points)
    edges_in_use = {}
    for face in triangles:
        for i in range(3):
            a,b = face[i],face[(i+1)%3]
            key = tuple(sorted((a,b)))
            edges_in_use.setdefault(key,[]).append((a,b))
    faces = triangles + [[i+count for i in reversed(f)] for f in triangles]
    for directed in edges_in_use.values():
        if len(directed)==1:
            a,b=directed[0]
            faces.append((b,a,a+count,b+count))
    mesh = bpy.data.meshes.new('D-KLME | Schleicher factory outline fascia')
    mesh.from_pydata(points+[p+Vector((0,-.0028,0)) for p in points],[],faces)
    mesh.update()
    material_name = 'D-KLME | photograph-traced woven fascia'
    material = bpy.data.materials.get(material_name)
    if material is None:
        material = bpy.data.materials['AS33 quality | D-KLME | clear-coated woven fascia.002'].copy()
        material.name = material_name
        tree = material.node_tree
        for link in list(tree.links):
            if link.to_node.type=='GROUP' and link.to_socket.name=='Occlusion':
                tree.links.remove(link)
    mesh.materials.append(material)
    for name, pitch in [('UVMap.002',55.5573),('UVMap.003',46.2014)]:
        uv = mesh.uv_layers.new(name=name)
        for loop in mesh.loops:
            p = mesh.vertices[loop.vertex_index].co
            uv.data[loop.index].uv = (p.x*pitch,p.z*pitch)
    return mesh


def photo_pad():
    upper = mirror_factory_half([(0,417),(0,385)]+FACTORY_UPPER_HALF)
    samples = [factory_point(p) for p in sample_trace(upper,6)]
    distances = [0.0]
    for a,b in zip(samples,samples[1:]):
        distances.append(distances[-1]+(b-a).length)
    path = []
    segment = 0
    for i in range(PAD_RINGS):
        offset = distances[-1]*i/(PAD_RINGS-1)
        while segment+1 < len(samples)-1 and distances[segment+1] < offset:
            segment += 1
        fraction = (offset-distances[segment])/(distances[segment+1]-distances[segment])
        path.append(samples[segment].lerp(samples[segment+1],fraction))
    vertices = []
    sides = PAD_SIDES
    for index,point in enumerate(path):
        tangent = (path[min(len(path)-1,index+1)]-path[max(0,index-1)]).normalized()
        out = Vector((-tangent.y,tangent.x))
        end = smoothstep(min(index,len(path)-1-index)/10)
        for i in range(sides):
            t=i*math.tau/sides
            section = point+out*(.001+(.0025+.005*end)*math.cos(t))
            vertices.append(panel_world(section,-.003+(.004+.003*end)*math.sin(t)))
    faces = [(s*sides+k,s*sides+(k+1)%sides,(s+1)*sides+(k+1)%sides,(s+1)*sides+k)
             for s in range(len(path)-1) for k in range(sides)]
    faces += [tuple(reversed(range(sides))),tuple(range(len(vertices)-sides,len(vertices)))]
    mesh = bpy.data.meshes.new('D-KLME | factory-outline padded rim')
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    mesh.materials.append(bpy.data.materials['AS33 interior | continuous dashboard crash pad.016'])
    for f in mesh.polygons:
        f.use_smooth = len(f.vertices)==4
    return mesh


def basis(t,n,degree=3):
    knots=[0.0]*(degree+1)+[i/(n-degree) for i in range(1,n-degree)]+[1.0]*(degree+1)
    values=[1.0 if knots[i]<=t<knots[i+1] else 0.0 for i in range(len(knots)-1)]
    if t==1.0:values[n-1]=1.0
    for d in range(1,degree+1):
        out=[]
        for i in range(len(values)-1):
            a=knots[i+d]-knots[i];b=knots[i+d+1]-knots[i+1]
            out.append((t-knots[i])/a*values[i] if a else 0.0)
            if b:out[-1]+=(knots[i+d+1]-t)/b*values[i+1]
        values=out
    return values[:n]

def inverse(matrix):
    n=len(matrix);a=[list(row)+[float(i==j) for j in range(n)] for i,row in enumerate(matrix)]
    for j in range(n):
        pivot=j
        for i in range(j+1,n):
            if abs(a[i][j])>abs(a[pivot][j]):pivot=i
        a[j],a[pivot]=a[pivot],a[j]
        value=a[j][j]
        if abs(value)<1e-12:raise RuntimeError('Singular NURBS interpolation')
        a[j]=[v/value for v in a[j]]
        for i in range(n):
            if i!=j:
                value=a[i][j];a[i]=[x-value*y for x,y in zip(a[i],a[j])]
    return [row[n:] for row in a]


def path_x(p):
    return p.x


def interpolate_nose(path, x):
    for a,b in zip(path,path[1:]):
        if a.x <= x <= b.x and b.x-a.x > 1e-8:
            return a.lerp(b,(x-a.x)/(b.x-a.x))
    return path[0] if x < path[0].x else path[-1]


def dashboard_cover_rim(pad):
    # Sample the forward shoulder of each ring of the installed padded rim.
    # The laminate tucks into the pad at the seam, following its actual contour.
    rings = PAD_RINGS
    sides = PAD_SIDES
    assert len(pad.data.vertices) == rings*sides
    return [pad.matrix_world @ pad.data.vertices[i*sides].co.lerp(
        pad.data.vertices[i*sides+sides-1].co,.58) for i in range(rings)]


def dashboard_cover_return(pad):
    # Use the padded rim's own cross-sections to roll the cover past the carbon edge.
    vertices=[pad.matrix_world @ v.co for v in pad.data.vertices]
    assert len(vertices)==PAD_RINGS*PAD_SIDES
    sections=[]
    for i in range(0,len(vertices),PAD_SIDES):
        crown, aft, inside, fore = (vertices[i+k] for k in (0,3,6,9))
        center=(crown+inside)*.5
        radial=(crown-inside)*.5
        depth=(aft-fore)*.5
        outward=Vector((radial.x,0,radial.z)).normalized()
        radial += outward*(.0021+.003*outward.x**2)
        depth += Vector((0,.0012,0))
        sections.append((center,radial,depth))
    return sections


def canopy_cover_seat(frame):
    # Use the underside of the white nose rim as the cover's forward datum.
    vertices=frame.data.vertices
    edge=[frame.matrix_world @ vertices[i+8].co.lerp(vertices[i+9].co,.5)
          for i in range(0,len(vertices),12) if (frame.matrix_world @ vertices[i].co).y<.65]
    return sorted(edge,key=path_x)


def cover_overhang_at(tip):
    fascia_y=panel_world(Vector((tip.x,tip.z))).y
    taper=1-smoothstep((abs(tip.x)-.040)/.080)
    return tip.y+(fascia_y+.050-tip.y)*taper


def photo_hood(panel):
    glazing = bpy.data.objects['Canopy • faired acrylic']
    acrylic = bpy.data.meshes['Canopy acrylic | original trim datum']
    all_glass = [glazing.matrix_world @ v.co for v in acrylic.vertices]
    frame = bpy.data.objects['Canopy inner perimeter frame']
    nose = canopy_cover_seat(frame)
    assert len(nose) > 20 and nose[0].x < -.204 and nose[-1].x > .204
    clear = BVHTree.FromPolygons(all_glass,[tuple(f.vertices) for f in acrylic.polygons if f.material_index==0])

    sections = dashboard_cover_return(bpy.data.objects['Instrument hood | padded upper lip'])
    roll_start=.92

    def roll_point(u,v):
        f=v*(len(sections)-1)
        i=min(int(f),len(sections)-2)
        center,radial,depth=(a.lerp(b,f-i) for a,b in zip(sections[i],sections[i+1]))
        angle=math.radians(-30+86*u)
        point=center+radial*math.cos(angle)+depth*math.sin(angle)
        tip=center+radial*math.cos(math.radians(56))+depth*math.sin(math.radians(56))
        point.y += (cover_overhang_at(tip)-tip.y)*u*u*(2-u)
        return point

    def nose_point(v):
        x=-.204*math.cos(math.pi*v)
        return interpolate_nose(nose,x)-Vector((0,0,.0007))

    def cover_point(u,v):
        if u>=roll_start:
            return roll_point((u-roll_start)/(1-roll_start),v)
        aft = roll_point(0,v)
        front = nose_point(v)
        # Ease the final transition so the hood approaches the rim along its
        # contour instead of tapering inward all the way to the dashboard.
        u /= roll_start
        blend = u+u*u*(1-u)
        point = Vector((front.x+(aft.x-front.x)*blend,
                        front.y+(aft.y-front.y)*u,
                        front.z+(aft.z-front.z)*blend))
        # Let the shell drop gently away from the underside of the rim.
        point.z -= .005*math.sin(math.pi*min(u/.22,1))**2
        hit, _, _, _ = clear.ray_cast(Vector((point.x,point.y,0)),Vector((0,0,1)),1.6)
        if hit is not None:
            margin = .0014 + .0016*math.sin(math.pi*u)**2
            point.z = min(point.z,hit.z-margin)
        return point

    old_control = bpy.data.objects.get('D-KLME cover | photo-fit NURBS')
    saved_control = old_control.data if old_control is not None else None
    bpy.ops.surface.primitive_nurbs_surface_surface_add()
    control = bpy.context.object
    control.matrix_world = Matrix.Identity(4)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.curve.select_all(action='SELECT')
    bpy.ops.curve.subdivide(number_cuts=4)
    bpy.ops.object.mode_set(mode='OBJECT')
    spline = control.data.splines[0]
    n = spline.point_count_u
    assert n==16 and spline.point_count_v==n
    spline.use_endpoint_u = spline.use_endpoint_v = True
    spline.resolution_u = spline.resolution_v = 5
    knots=[0.0]*4+[i/(n-3) for i in range(1,n-3)]+[1.0]*4
    parameters=[sum(knots[i+1:i+4])/3 for i in range(n)]
    weights=inverse([basis(t,n) for t in parameters])
    samples=[[cover_point(u,v) for v in parameters] for u in parameters]
    intermediate=[[sum((samples[k][j]*weights[i][k] for k in range(n)),Vector()) for j in range(n)] for i in range(n)]
    poles=[[sum((intermediate[i][k]*weights[j][k] for k in range(n)),Vector()) for j in range(n)] for i in range(n)]
    for i in range(n):
        for j in range(n):
            spline.points[j*n+i].co=(*poles[i][j],1)
    control.data.resolution_u = control.data.resolution_v = 5
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    sheet = bpy.data.meshes.new_from_object(control.evaluated_get(depsgraph),depsgraph=depsgraph)
    # Keep both joins fitted on the exported mesh, including the tightly rolled lip.
    side_count=n*control.data.resolution_u
    assert len(sheet.vertices)==side_count*side_count
    first_roll_row=math.ceil(roll_start*(side_count-1))
    for column in range(side_count):
        v=column/(side_count-1)
        front_delta=nose_point(v)-sheet.vertices[column].co
        for row in range(8):
            weight=smoothstep(1-row/8)
            sheet.vertices[row*side_count+column].co += front_delta*weight
        for row in range(first_roll_row,side_count):
            progress=(row/(side_count-1)-roll_start)/(1-roll_start)
            sheet.vertices[row*side_count+column].co=roll_point(progress,v)
    # Keep the tessellated laminate below the glazing.
    for v in sheet.vertices:
        hit, _, _, _ = clear.ray_cast(Vector((v.co.x,v.co.y,0)),Vector((0,0,1)),1.6)
        if hit is not None:
            v.co.z = min(v.co.z,hit.z-.0014)
    sheet.update()
    bm=bmesh.new()
    bm.from_mesh(sheet)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    if sum(f.normal.z for f in bm.faces if abs(f.calc_center_median().x)<.05) < 0:
        bmesh.ops.reverse_faces(bm,faces=list(bm.faces))
    bm.to_mesh(sheet)
    bm.free()
    sheet.materials.append(bpy.data.materials['RB | Satin black'])
    for face in sheet.polygons:
        face.use_smooth = True
    stage=bpy.data.objects.new('D-KLME hood | temporary laminate',sheet)
    bpy.context.scene.collection.objects.link(stage)
    solid=stage.modifiers.new('1.8 mm hood laminate','SOLIDIFY')
    solid.thickness=.0018
    solid.offset=-1
    solid.thickness_clamp=.6
    solid.use_thickness_angle_clamp=True
    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh=bpy.data.meshes.new_from_object(stage.evaluated_get(depsgraph),depsgraph=depsgraph)
    bpy.data.objects.remove(stage,do_unlink=True)
    bpy.data.meshes.remove(sheet)
    if old_control is not None:
        bpy.data.objects.remove(old_control,do_unlink=True)
        if saved_control.users==0:
            bpy.data.curves.remove(saved_control)
    control.name='D-KLME cover | photo-fit NURBS'
    control.parent=panel.parent
    control.matrix_world=Matrix.Identity(4)
    control.hide_render=True
    control.hide_set(True)
    mesh.name='D-KLME | dashboard-contour NURBS cover'
    return mesh


def install_photo_hood(mesh):
    cover = bpy.data.objects['Cover | NURBS laminate shell']
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    assert all(edge.is_manifold for edge in bm.edges), cover.name
    assert all(face.calc_area() > 1e-12 for face in bm.faces), cover.name
    bmesh.ops.delete(bm, geom=[vertex for vertex in bm.verts if not vertex.link_edges], context='VERTS')
    bm.to_mesh(mesh)
    bm.free()
    mesh.transform(cover.matrix_world.inverted())
    previous = cover.data
    cover.data = mesh
    if previous.users == 0:
        bpy.data.meshes.remove(previous)
    cover['geometry_source'] = '50 mm center overhang tapered to the original rolled shoulders'
    cover['nurbs_authoring_surface'] = 'D-KLME cover | photo-fit NURBS'


def instrument_material(name, color, roughness, metallic=0):
    m=bpy.data.materials.get(name)
    if m is None:
        m=bpy.data.materials.new(name)
        m.use_nodes=True
    shader=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value=(*color,1)
    shader.inputs['Roughness'].default_value=roughness
    shader.inputs['Metallic'].default_value=metallic
    return m


def fresh_part(panel,name,vertices,faces,material,role=None,pivot=None):
    name='D-KLME new | '+name
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    mesh.materials.append(material)
    mesh.update()
    part=bpy.data.objects.new(name,mesh)
    bpy.context.scene.collection.objects.link(part)
    part.parent=panel
    part.matrix_world=Matrix.Identity(4)
    part['as33FreshInstrument']=True
    if role:
        part['as33InstrumentRole']=role
    if pivot is not None:
        set_instrument_pivot(part,pivot)
    return part


def set_instrument_pivot(part,pivot):
    part['as33InstrumentPivot']=(pivot.x,pivot.z,-pivot.y)
    part.data.transform(Matrix.Translation(-pivot))
    part.matrix_world=Matrix.Translation(pivot)



def rounded_profile(w,h,r,segments=7):
    points=[]
    for k,(sx,sz) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
        for i in range(segments):
            angle=(k+i/(segments-1))*math.pi/2
            points.append(Vector((sx*(w/2-r)+r*math.cos(angle),sz*(h/2-r)+r*math.sin(angle))))
    return points


def assembly_loft(panel,name,center,profile,rings,material,closed=True):
    return instrument_loft(panel,name,center,
        [([p*scale for p in profile],depth) for scale,depth in rings],material,closed)


def instrument_loft(panel,name,center,sections,material,closed=False):
    vertices=[panel_world(center+p,depth) for profile,depth in sections for p in profile]
    n=len(sections[0][0])
    assert all(len(profile)==n for profile,depth in sections)
    faces=[]
    for j in range(len(sections) if not closed else len(sections)-1):
        a=j*n
        b=((j+1)%len(sections))*n
        faces.extend((a+i,a+(i+1)%n,b+(i+1)%n,b+i) for i in range(n))
    if closed:
        faces.extend([tuple(range(n)),tuple(reversed(range(len(vertices)-n,len(vertices))))])
    part=fresh_part(panel,name,vertices,faces,material)
    bm=bmesh.new()
    bm.from_mesh(part.data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(part.data)
    bm.free()
    for face in part.data.polygons:
        face.use_smooth=len(face.vertices)==4
    return part


def textured_face(panel,name,center,width,height,depth,old_name,round_face=False,role=None,bow=0):
    # Preserve the AS33 artwork and UV island expected by the live avionics.
    original=bpy.data.objects[old_name]
    if bow:
        steps=24
        profile=[Vector((width*(i/steps-.5),side*height*.5)) for i in range(steps+1) for side in (-1,1)]
        points=[panel_world(center+p,depth+bow*(1-(2*p.x/width)**2)) for p in profile]
        faces=[(i,i+1,i+3,i+2) for i in range(0,steps*2,2)]
    else:
        profile=section_hole(0,0,width,height,64) if round_face else rounded_profile(width,height,min(.0012,width*.2,height*.2))
        points=[panel_world(center+p,depth) for p in profile]
        faces=[tuple(reversed(range(len(profile))))]
    part=fresh_part(panel,name,points,faces,original.data.materials[0],role)
    for atlas in original.data.uv_layers:
        if not atlas.data:
            continue
        lo=[min(v.uv[i] for v in atlas.data) for i in range(2)]
        hi=[max(v.uv[i] for v in atlas.data) for i in range(2)]
        uv=part.data.uv_layers.new(name=atlas.name)
        for loop in part.data.loops:
            p=profile[loop.vertex_index]
            uv.data[loop.index].uv=(lo[0]+(.5-p.x/width)*(hi[0]-lo[0]),lo[1]+(p.y/height+.5)*(hi[1]-lo[1]))
        uv.active_render=atlas.active_render
    return part


def make_hand(panel, name, center, length, direction, material, role):
    axis=Vector(direction).normalized()
    perp=Vector((-axis.y,axis.x))
    profile=[center-axis*.007+perp*.0006,center+axis*.002+perp*.001,
             center+axis*length,center+axis*.002-perp*.001,center-axis*.007-perp*.0006]
    verts=[panel_world(p,.0068) for p in profile]+[panel_world(p,.0062) for p in profile]
    faces=[(0,1,2,3,4),(9,8,7,6,5)]
    faces.extend((i,j,j+5,i+5) for i,j in ((0,1),(1,2),(2,3),(3,4),(4,0)))
    return fresh_part(panel,name,verts,faces,material,role,panel_world(center,.0065))


def instrument_lens(panel,name,center,profile,depth,material,role=None):
    part=fresh_part(panel,name,[panel_world(center+p,depth) for p in profile],
                    [tuple(reversed(range(len(profile))))],material,role)
    part['instrumentGlass']=True
    return part


def curved_gauge_lens(panel,name,center,profile,depth,material):
    # A shallow optical crown changes the reflection across the dial.
    rings=10
    count=len(profile)
    vertices=[panel_world(center,depth+.00085)]
    for ring in range(1,rings+1):
        radius=ring/rings
        height=depth+.00085*(1-radius**2)
        vertices.extend(panel_world(center+p*radius,height) for p in profile)
    faces=[(0,1+(i+1)%count,1+i) for i in range(count)]
    for ring in range(rings-1):
        lo=1+ring*count
        hi=lo+count
        faces.extend((lo+i,lo+(i+1)%count,hi+(i+1)%count,hi+i) for i in range(count))
    part=fresh_part(panel,name,vertices,faces,material)
    for face in part.data.polygons:
        face.use_smooth=True
    part['instrumentGlass']=True
    return part


def window_housing(panel,name,center,outer,aperture,front,material):
    return instrument_loft(panel,name,center,[
        ([p*.97 for p in outer],-.006),(outer,.001),(outer,front-.0012),
        ([p*.965 for p in outer],front),(aperture,front),
        ([p*.985 for p in aperture],front-.0009),(aperture,-.005),
    ],material)


def instrument_encoder(panel,name,center,diameter,base,height,material):
    radius=diameter*.5
    teeth=64
    profile=[Vector((math.cos(i*math.tau/teeth),math.sin(i*math.tau/teeth)))*
             (radius if i%4 in (1,2) else radius*.94) for i in range(teeth)]
    return assembly_loft(panel,name,center,profile,
        [(.87,base),(1,base+.001),(1,base+height-.001),(.86,base+height)],material)


def instrument_screw(panel,name,center,depth,material):
    circle=section_hole(0,0,.0033,.0033,24)
    hexagon=sample_trace(section_hole(0,0,.00155,.00155,6),4,closed=True)
    return instrument_loft(panel,name,center,[
        (circle,depth),([p*.98 for p in circle],depth+.0007),
        ([p*.85 for p in circle],depth+.00105),(hexagon,depth+.00105),
        (hexagon,depth+.00035),([p*.05 for p in hexagon],depth+.00035),
    ],material)


def rebuild_gauge_housing(panel, name, center, aperture, grip, screw):
    diameter = .060 if name == 'Electronic vario' else .057
    outer = section_hole(0, 0, diameter, diameter, 64)
    if name == 'Electronic vario':
        finish = instrument_material('D-KLME avionics | electronic vario molded face', (.045,.048,.051), .55)
        rings = [
            (outer,.0005), (outer,.0068), ([p*.971 for p in outer],.0081),
            (aperture,.0081), (aperture,.0014),
        ]
    else:
        finish = instrument_material('D-KLME avionics | machined graphite rings', (.032,.035,.038), .43,.15)
        # Narrow concentric lands with a recessed groove and a fine inner retaining edge.
        rings = [([p*scale for p in outer], depth) for scale,depth in [
            (1,.00035), (1,.00685), (.989,.0075), (.970,.0075),
            (.960,.00685), (.943,.00685), (.934,.0081), (.909,.0081),
            (.894,.00745),
        ]]+[(aperture,.00745),(aperture,.0014)]
    housing=instrument_loft(panel,name+' recessed flanged bezel',center,rings,finish)
    # Coplanar faces share the true panel normal rather than interpolating
    # into the bezel walls and turning the narrow face into a rounded highlight.
    count=len(outer)
    for i,(_,depth) in enumerate(rings):
        if abs(depth-rings[(i+1)%len(rings)][1])<1e-7:
            for face in housing.data.polygons[i*count:(i+1)*count]:
                face.use_smooth=False

    if name=='Electronic vario':
        # The keys follow the cropped display edge and the circular outside edge.
        wedge=[(.0035,.0064),(.0023,-.0068),(-.0061,-.0050),(-.0031,.0016)]
        for side in (-1,0,1):
            c=center+Vector((-.0194,side*.0117))
            if side:
                trace=[(x,side*z) for x,z in wedge]
                key=sample_trace(trace if side>0 else trace[::-1],8,closed=True)
            else:
                key=rounded_profile(.0092,.0092,.0016)
            assembly_loft(panel,'Electronic vario side key',c,key,
                          [(1,.00810),(1,.00840),(.87,.00885)],grip)

    # Four cross-head screws stay on the fascia outside each instrument face.
    cross=[Vector((x*.00042,z*.00042)) for x,z in [
        (2,-.4),(2,.4),(.4,.4),(.4,2),(-.4,2),(-.4,.4),
        (-2,.4),(-2,-.4),(-.4,-.4),(-.4,-2),(.4,-2),(.4,-.4),
    ]]
    head=[point.normalized()*.00165 for point in cross]
    for dx,dz in ((-1,-1),(-1,1),(1,-1),(1,1)):
        offset=.024
        fastener=instrument_loft(panel,name+' recessed cross-head screw',
                        center+Vector((dx*offset,dz*offset)),[
                            (head,.00175),(head,.00205),([p*.82 for p in head],.00255),
                            (cross,.0028),(cross,.00204),([p*.06 for p in cross],.00204),
                        ],screw,True)
        for face in fastener.data.polygons[len(head)*3:]:
            face.use_smooth=False


def rebuild_round_gauges(panel,centers,case,grip,screw,white,gauge_glass,screen_glass):
    for name,original in [
        ('Airspeed','Winter ASI dial'),('Mechanical vario','Mechanical vario dial'),
        ('Electronic vario','Electronic vario dial'),
    ]:
        center=centers[name]
        aperture=section_hole(0,0,.049,.049,64)
        if name=='Electronic vario':
            for point in aperture:
                point.x=max(point.x,-.013)
        rebuild_gauge_housing(panel,name,center,aperture,grip,screw)
        role='Electronic vario dial' if name=='Electronic vario' else None
        textured_face(panel,name+' display face',center,.049,.049,.0021,original,True,role)
        lens=screen_glass if name=='Electronic vario' else gauge_glass
        curved_gauge_lens(panel,name+' cover glass',center,aperture,.00765,lens)
        if name=='Airspeed':
            make_hand(panel,name+' pointer',center,.021,(-.50,.87),white,'Winter ASI hand')
        elif name=='Mechanical vario':
            make_hand(panel,name+' pointer',center,.020,(.72,.69),white,'Mechanical vario hand')
        if name!='Electronic vario':
            assembly_loft(panel,name+' pointer hub',center,section_hole(0,0,.0044,.0044,32),
                          [(.9,.005),(1,.0066),(.84,.007)],case)


def shallow_avionics_faceplate(panel,name,center,diameter,depth,window,material):
    outer=section_hole(0,0,diameter,diameter,len(window))
    rings=[
        ([p*.80 for p in outer],-.004),
        ([p*.80 for p in outer],.00025),
        (outer,.00025),
        (outer,depth-.00055),
        ([p*.981 for p in outer],depth),
        (window,depth),
        ([p*.982 for p in window],depth-.00035),
        (window,-.004),
    ]
    part=instrument_loft(panel,name,center,rings,material)
    count=len(window)
    for face in part.data.polygons[4*count:5*count]:
        face.use_smooth=False


def rebuild_right_instruments(panel,centers,trim,grip,screw,gauge_glass,screen_glass):
    radio=centers['Radio']
    radio_face=instrument_material('D-KLME avionics | charcoal radio faceplate',(.034,.039,.045),.54)
    radio_offset=Vector((.001,.0015))
    radio_window=[p+radio_offset for p in rounded_profile(.044,.037,.0034,16)]
    shallow_avionics_faceplate(panel,'ACD-57 shallow faceplate',radio,.058,.00315,radio_window,radio_face)
    textured_face(panel,'Radio display face',radio+radio_offset,.044,.037,.00165,
                  'VHF radio readout',role='VHF radio readout')
    instrument_lens(panel,'Radio cover glass',radio,radio_window,.00265,screen_glass)
    for i in range(4):
        x=(i-1.5)*.010
        key=radio+Vector((x,.0245-.0034*(abs(x)/.015)**2))
        assembly_loft(panel,'ACD-57 top key',key,rounded_profile(.0067,.0051,.0011),
                      [(1,.0031),(1,.00365),(.89,.0044)],grip)
        marks=instrument_material('D-KLME avionics | radio key marking',(.72,.74,.74),.58)
        points=[panel_world(key+p,.00446) for p in rounded_profile(.0011,.0023,.0004)]
        fresh_part(panel,'ACD-57 top key marking',points,[tuple(reversed(range(len(points))))],marks)
    knob=radio+Vector((-.007,-.024))
    outer=instrument_encoder(panel,'ACD-57 concentric encoder skirt',knob,.015,.0032,.0039,trim)
    inner=instrument_encoder(panel,'Radio tuning encoder',knob,.0108,.0064,.0068,grip)
    for part,role in ((outer,'ACD-57 concentric encoder skirt'),(inner,'Radio tuning encoder')):
        part['as33InstrumentRole']=role
        set_instrument_pivot(part,panel_world(knob,.006))
    for dx,dz in ((-1,-1),(-1,1),(1,-1),(1,1)):
        instrument_screw(panel,'ACD-57 panel screw',radio+Vector((dx*.024,dz*.024)),.00075,screw)

    compass=centers['Compass']
    compass_face=instrument_material('D-KLME avionics | graphite compass faceplate',(.052,.056,.061),.57)
    compass_offset=Vector((0,.0021))
    compass_window=[p+compass_offset for p in rounded_profile(.039,.026,.0041,16)]
    shallow_avionics_faceplate(panel,'Compass shallow drum faceplate',compass,.058,.0030,compass_window,compass_face)
    textured_face(panel,'Compass bowed graduated card',compass+compass_offset,.039,.026,-.0018,
                  'Magnetic compass | bowed graduated card',role='Compass graduated card',bow=.0025)
    instrument_lens(panel,'Compass cover glass',compass,compass_window,.00245,gauge_glass)
    tick_material=instrument_material('D-KLME avionics | compass index',(.60,.62,.62),.43)
    index=[panel_world(compass+compass_offset+p,.0025) for p in rectangle_hole(0,0,.0004,.024)]
    fresh_part(panel,'Compass sight index',index,[tuple(reversed(range(len(index))))],tick_material)
    for dx,dz in ((-1,-1),(-1,1),(1,-1),(1,1)):
        instrument_screw(panel,'Compass bezel screw',compass+Vector((dx*.0195,.002+dz*.015)),.003,screw)
        instrument_screw(panel,'Compass panel screw',compass+Vector((dx*.024,dz*.024)),.00075,screw)


def rebuild_fascia_switches(panel,grip):
    metal=instrument_material('D-KLME avionics | plated switch hardware',(.32,.30,.25),.33,.72)
    for label,x,down in [
        ('Left outboard toggle',168,111),('Left inboard toggle',151,113),
        ('Right fascia toggle',-154,108),
    ]:
        center=instrument_center(x,down)
        washer=section_hole(0,0,.0105,.0105,48)
        assembly_loft(panel,label+' washer',center,washer,
                      [(1,.0002),(1,.0012),(.93,.0018)],metal)
        nut=sample_trace(section_hole(0,0,.0074,.0074,6),4,closed=True)
        assembly_loft(panel,label+' nut',center,nut,
                      [(1,.0017),(1,.0032),(.87,.0036)],metal)
        shaft=section_hole(0,0,.0031,.0031,24)
        lever=[(shaft,.0035),([p+Vector((.0028,-.0008)) for p in shaft],.0088),
               ([p*.85+Vector((.005,-.0016)) for p in shaft],.0104)]
        instrument_loft(panel,label+' lever',center,lever,metal,True)
    instrument_encoder(panel,'Right fascia rotary knob',instrument_center(-171,114),.0105,.0013,.007,grip)
    for label,x,down in [('Left centre pushbutton',14,222),('Right centre pushbutton',-19,221)]:
        center=instrument_center(x,down)
        ring=section_hole(0,0,.0106,.0106,48)
        assembly_loft(panel,label+' collar',center,ring,[(1,.0003),(1,.002),(.89,.0027)],metal)
        assembly_loft(panel,label,center,section_hole(0,0,.0068,.0068,40),
                      [(1,.0025),(1,.0036),(.89,.0041)],metal)


def instrument_plane_points(obj):
    points = [obj.matrix_world @ vertex.co for vertex in obj.data.vertices]
    return [Vector((p.x, p.y + PANEL_SLOPE*p.z, p.z)) for p in points]


def fit_original_insert(source, target, original_hub=None):
    original = instrument_plane_points(source)
    fitted = instrument_plane_points(target)
    old_min = Vector(tuple(min(p[i] for p in original) for i in range(3)))
    old_max = Vector(tuple(max(p[i] for p in original) for i in range(3)))
    new_min = Vector(tuple(min(p[i] for p in fitted) for i in range(3)))
    new_max = Vector(tuple(max(p[i] for p in fitted) for i in range(3)))
    if original_hub:
        hub_points = instrument_plane_points(original_hub)
        old_pivot = Vector(tuple((min(p[i] for p in hub_points)+max(p[i] for p in hub_points))/2 for i in (0,2)))
        target_pivot = Vector(target['as33InstrumentPivot'][:2])
        old_ray = max((Vector((p.x,p.z))-old_pivot for p in original),key=lambda ray: ray.length)
        new_ray = max((Vector((p.x,p.z))-target_pivot for p in fitted),key=lambda ray: ray.length)
        rotation = Matrix.Rotation(math.atan2(old_ray.cross(new_ray),old_ray.dot(new_ray)),2)
        needle_scale = new_ray.length/old_ray.length
    mesh = source.data.copy()
    mesh.name = target.data.name + ' | original fitted insert'
    inverse = target.matrix_world.inverted()
    for vertex,point in zip(mesh.vertices,original):
        values = [
            new_min[i]+(new_max[i]-new_min[i])*(point[i]-old_min[i])/(old_max[i]-old_min[i])
            if old_max[i]-old_min[i]>1e-5 else (new_min[i]+new_max[i])/2
            for i in range(3)
        ]
        if original_hub:
            position=target_pivot+rotation@(Vector((point.x,point.z))-old_pivot)*needle_scale
            values[0],values[2]=position
        x,plane_y,z=values
        vertex.co=inverse@Vector((x,plane_y-PANEL_SLOPE*z,z))
    mesh.update()
    old=target.data
    target.data=mesh
    if old.users==0:
        bpy.data.meshes.remove(old)
    target['as33OriginalInsert']=source.name


def fit_original_instruments(panel):
    bpy.context.view_layer.update()
    pairs=[
        ('Navigation display face','LX9070 colour display'),
        ('Radio display face','VHF radio readout'),
        ('Compass bowed graduated card','Magnetic compass | bowed graduated card'),
        ('Motor display face','Sustainer controller readout'),
        ('Electronic vario display face','Electronic vario dial'),
        ('Airspeed display face','Winter ASI dial'),
        ('Mechanical vario display face','Mechanical vario dial'),
        ('Airspeed pointer hub','Winter ASI hub'),
        ('Mechanical vario pointer hub','Mechanical vario hub'),
        ('Radio tuning encoder','VHF encoder fluted grip'),
        ('ACD-57 concentric encoder skirt','VHF encoder stepped shoulder'),
        ('Left outboard toggle lever','Panel toggle | satin steel'),
        ('Left inboard toggle lever','Panel toggle | satin steel.001'),
        ('Right fascia toggle lever','ACL toggle | angled nickel bat'),
        ('Right fascia rotary knob','Circuit breaker | numbered cap'),
        ('Left avionics selector','Battery selector'),
        ('Right avionics selector','Battery selector.001'),
    ]
    def numbered(base,index):
        return base+(f'.{index:03d}' if index else '')
    pairs.extend((numbered('ACD-57 top key',i),numbered('VHF function key',3-i)) for i in range(4))
    pairs.extend((numbered('LX9070 recessed softkey',i),numbered('LX9070 softkey',i//4*4+3-i%4)) for i in range(8))
    pairs.extend((numbered('LX9070 knurled corner dial',i),numbered('LX9070 corner encoder',i^1)) for i in range(4))
    fresh={part.name.removeprefix('D-KLME new | '):part for part in panel.children if part.get('as33FreshInstrument')}
    for target,source in pairs:
        fit_original_insert(bpy.data.objects[source],fresh[target])
    for target,source in [('Airspeed pointer','Winter ASI'),('Mechanical vario pointer','Mechanical vario')]:
        fit_original_insert(bpy.data.objects[source+' hand'],fresh[target],bpy.data.objects[source+' hub'])
    return len(pairs)+2


def rebuild_instruments(panel, pad):
    for part in list(panel.children):
        if part.get('as33FreshInstrument'):
            mesh=part.data
            bpy.data.objects.remove(part,do_unlink=True)
            if mesh.users==0:
                bpy.data.meshes.remove(mesh)
        elif part!=pad:
            part.hide_set(True)
            part.hide_render=True

    # Original AS33 materials with separate substrates and optical surfaces,
    # following the Discus reference's matte plastics and two glass finishes.
    case=instrument_material('D-KLME avionics | matte housing',(.017,.019,.021),.50)
    trim=instrument_material('D-KLME avionics | satin bezel',(.039,.041,.043),.34)
    grip=instrument_material('D-KLME avionics | molded rubber',(.021,.022,.023),.65)
    screw=instrument_material('D-KLME avionics | black oxide fasteners',(.058,.061,.064),.37,.55)
    white=instrument_material('D-KLME avionics | pointer and markings',(.82,.83,.74),.43)
    red=instrument_material('D-KLME avionics | molded red control',(.61,.021,.020),.32)
    yellow=instrument_material('D-KLME avionics | yellow isolator',(.82,.50,.015),.45)
    gauge_glass=instrument_material('D-KLME optics | polished gauge glass',(.91,.96,1),.13)
    screen_glass=instrument_material('D-KLME optics | LCD cover glass',(.93,.97,1),.35)
    for material in (gauge_glass,screen_glass):
        shader=next(node for node in material.node_tree.nodes if node.type=='BSDF_PRINCIPLED')
        shader.inputs['Alpha'].default_value=.075
        shader.inputs['IOR'].default_value=1.52
        material.surface_render_method='BLENDED'

    centers={name:instrument_center(x,z) for name,x,z,w,h,circular in PANEL_INSTRUMENTS}
    nav=centers['Navigation']
    nav_outer=rounded_profile(.1135,.1793,.007,16)
    nav_window=rounded_profile(.095,.154,.0016,16)
    window_housing(panel,'LX9070 chamfered faceplate',nav,nav_outer,nav_window,.0065,case)
    textured_face(panel,'Navigation display face',nav,.0938,.1515,.0042,
                  'LX9070 colour display',role='LX9070 colour display')
    instrument_lens(panel,'LX9070 cover glass',nav,nav_window,.0058,screen_glass,'LX9070 bonded cover glass')
    for i,(dx,dz) in enumerate([(-1,1),(1,1),(-1,-1),(1,-1)]):
        c=nav+Vector((dx*.0485,dz*.0835))
        role='LX9070 corner encoder'+('' if i==0 else '.'+str(i).zfill(3))
        knob=instrument_encoder(panel,'LX9070 knurled corner dial',c,.0096,.0058,.0055,grip)
        knob['as33InstrumentRole']=role
    for i in range(8):
        c=nav+Vector(((i%4-1.5)*.0167,.0835 if i<4 else -.0835))
        role='LX9070 softkey'+('' if i==0 else '.'+str(i).zfill(3))
        key=assembly_loft(panel,'LX9070 recessed softkey',c,rounded_profile(.0112,.0046,.0017),
                          [(1,.0062),(1,.0072),(.88,.0083)],grip)
        key['as33InstrumentRole']=role

    rebuild_round_gauges(panel,centers,case,grip,screw,white,gauge_glass,screen_glass)

    rebuild_right_instruments(panel,centers,trim,grip,screw,gauge_glass,screen_glass)

    motor=centers['Motor']
    motor_outer=rounded_profile(.083,.123,.007,16)
    motor_screen=motor+Vector((.005,-.013))
    motor_window=[p+Vector((.005,-.013)) for p in rounded_profile(.047,.063,.003,16)]
    window_housing(panel,'Motor controller recessed faceplate',motor,motor_outer,motor_window,.0055,case)
    textured_face(panel,'Motor display face',motor_screen,.046,.062,.004,
                  'Sustainer controller readout',role='Sustainer controller readout')
    instrument_lens(panel,'Motor cover glass',motor,motor_window,.0048,screen_glass)
    assembly_loft(panel,'Motor lever guide',motor+Vector((.031,-.005)),rounded_profile(.009,.071,.003),
                  [(1,.0048),(1,.0055),(.85,.0061)],trim)
    assembly_loft(panel,'Motor lever tab',motor+Vector((.031,+.016)),rounded_profile(.008,.016,.002),
                  [(1,.0061),(1,.009),(.93,.0105)],grip)
    for dx,dz in [(-1,-1),(-1,1),(1,-1),(1,1)]:
        instrument_screw(panel,'Motor faceplate screw',motor+Vector((dx*.036,dz*.055)),.0052,screw)
    for name,x,z,w,h,mat in [
        ('Engine start button',-5,265,.011,.011,red),
        ('Motor status lamp',-19,249,.004,.004,red),
    ]:
        c=motor+Vector((x*.001,(301-z)*.001))
        assembly_loft(panel,name,c,section_hole(0,0,w,h,40),
                      [(.92,.005),(1,.006),(1,.009),(.85,.010)],mat)
    instrument_encoder(panel,'Motor selector encoder',motor+Vector((-.024,-.013)),.012,.0048,.007,grip)

    isolator=instrument_center(-166,155)
    assembly_loft(panel,'High-voltage isolation collar',isolator,section_hole(0,0,.034,.034,48),
                  [(.91,.001),(1,.002),(1,.005),(.92,.007)],yellow)
    assembly_loft(panel,'High-voltage isolation mushroom',isolator,section_hole(0,0,.028,.028,64),
                  [(.72,.006),(.74,.010),(1,.011),(1,.014),(.93,.016),(.72,.0165)],red)
    # Three curved white reset arrows are visible on the production pushbutton.
    for i in range(3):
        angle=math.tau*i/3
        points=[]
        for j in range(7):
            t=angle+(j/6)*.66
            for radius in (.0088,.0096):
                points.append(panel_world(isolator+Vector((radius*math.cos(t),radius*math.sin(t))),.01665))
        faces=[(j,j+1,j+3,j+2) for j in range(0,12,2)]
        t=angle+.66
        for delta,radius in [(-.10,.0079),(-.10,.0105),(.16,.0092)]:
            points.append(panel_world(isolator+Vector((radius*math.cos(t+delta),radius*math.sin(t+delta))),.01665))
        faces.append((14,15,16))
        fresh_part(panel,'Isolation button reset arrow',points,faces,white)
    rebuild_fascia_switches(panel,grip)
    for source,x,z,w,h in [
        ('D-KLME panel placard',-80,48,.024,.007),
        ('D-KLME panel placard.001',-155,110,.025,.008),
        ('D-KLME panel placard.002',-162,184,.059,.013),
        ('D-KLME panel placard.003',160,128,.031,.006),
        ('D-KLME panel placard.004',15,208,.014,.006),
        ('D-KLME panel placard.005',-14,207,.014,.006),
        ('D-KLME panel placard.006',-11,235,.014,.006),
        ('Winter ASI | altitude speed placard',142,98,.017,.019),
        ('Electrical switch legend',-151,120,.011,.005),
    ]:
        center=instrument_center(x,z)
        textured_face(panel,'Printed '+source,center,w,h,.0013,source)
    for name,x,z in [('Left avionics selector',46,223),('Right avionics selector',-50,221)]:
        center=instrument_center(x,z)
        instrument_encoder(panel,name,center,.017,.001,.009,grip)
    fit_original_instruments(panel)


def rebuild_photo_dashboard(frame):
    panel = bpy.data.objects['Instrument faces • photo layout']
    pad = bpy.data.objects['Instrument hood | padded upper lip']
    cover = bpy.data.objects['Cover | NURBS laminate shell']
    assert pad.parent==panel and panel.parent==cover.parent
    rail = BVHTree.FromPolygons([frame.matrix_world@v.co for v in frame.data.vertices],
                                [tuple(f.vertices) for f in frame.data.polygons if f.material_index==1])
    fascia = solid_photo_fascia()
    fascia_points = [v.co for v in fascia.vertices]
    panel_tree = BVHTree.FromPolygons(fascia_points,[tuple(f.vertices) for f in fascia.polygons])
    assert not panel_tree.overlap(rail), 'Fascia intersects the canopy rail'
    parts = [(panel,fascia),(pad,photo_pad())]
    for obj,mesh in parts:
        bm=bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        assert all(e.is_manifold for e in bm.edges), obj.name
        assert all(face.calc_area()>1e-12 for face in bm.faces), obj.name
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_edges],context='VERTS')
        bm.to_mesh(mesh)
        bm.free()
        mesh.transform(obj.matrix_world.inverted())
        previous = obj.data
        obj.data = mesh
        if previous.users==0:
            bpy.data.meshes.remove(previous)
        obj['geometry_source'] = 'Schleicher AS 33 Me factory outline fitted to the white canopy seam'
    install_photo_hood(photo_hood(panel))
    rebuild_instruments(panel,pad)
    return panel


def refit_instrument_supports():
    # The old instrument beams extend behind the new instrument face.
    # Trim the original shafts at a plane clearing the deepest new housings.
    plane = panel_world(instrument_center(0,110),-.013)
    normal = Vector((0,1,PANEL_SLOPE)).normalized()
    for name in INSTRUMENT_SUPPORTS:
        obj = bpy.data.objects[name]
        original_name = name+' | original shaft'
        original = bpy.data.meshes.get(original_name)
        previous = obj.data
        if original is None:
            original = previous
            original.name = original_name
            original.use_fake_user = True
        if all((obj.matrix_world @ v.co-plane).dot(normal)<=0 for v in original.vertices):
            obj.data=original
            if previous!=original and previous.users==0:
                bpy.data.meshes.remove(previous)
            continue
        mesh = original.copy()
        mesh.use_fake_user = False
        mesh.name=name+' | dashboard-fit shaft'
        bm=bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-6)
        bm.transform(obj.matrix_world)
        bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
                               dist=1e-6,plane_co=plane,plane_no=normal,clear_outer=True)
        rim=[edge for edge in bm.edges if edge.is_boundary]
        assert rim and all(abs((v.co-plane).dot(normal))<2e-6 for edge in rim for v in edge.verts)
        caps=bmesh.ops.holes_fill(bm,edges=rim,sides=0)['faces']
        for cap in caps:
            cap.smooth=False
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        assert all(edge.is_manifold for edge in bm.edges)
        bm.transform(obj.matrix_world.inverted())
        bm.to_mesh(mesh)
        bm.free()
        obj.data=mesh
        if previous!=original and previous.users==0:
            bpy.data.meshes.remove(previous)


scene = bpy.context.scene
aircraft, relative = bpy.data.filepath.split('/authoring/', 1)
assert aircraft.endswith('/as33-me') and relative.startswith('interior-quality/')
assert bpy.data.objects.get('Dashboard fit | export marker') is not None
scene.frame_set(0)
bpy.context.view_layer.update()
previous_panel = bpy.data.objects['Instrument faces • photo layout']
if previous_panel.get('dashboardFitApplied'):
    previous_panel.matrix_world = DASHBOARD_FIT.inverted() @ previous_panel.matrix_world
    del previous_panel['dashboardFitApplied']
    bpy.context.view_layer.update()

frame = rebuild_canopy_frame()
datum = white_seam_datum(frame)
PANEL_SEAM_Y = datum.y
PANEL_SHOULDER_Z = datum.z + SHOULDER_ABOVE_WHITE_SEAM - DASHBOARD_DROP
PANEL_CROWN_Z = PANEL_SHOULDER_Z + (PANEL_SHOULDER_Y-44.6)*PANEL_WIDTH/900
panel = rebuild_photo_dashboard(frame)
refit_instrument_supports()

replaced_materials = {
    'Instrument faces • photo layout': 'AS33 quality | D-KLME | clear-coated woven fascia.002',
    'Instrument hood | padded upper lip': 'AS33 interior | continuous dashboard crash pad',
    'Cover | NURBS laminate shell': 'RB | Satin black',
    **dict.fromkeys(INSTRUMENT_SUPPORTS,'Passivated exterior fittings'),
}
observed_details = ('Pedal pivot | bearing washer', 'Pedal pivot | hex retainer')
depsgraph = bpy.context.evaluated_depsgraph_get()
stage = bpy.data.collections.new('AS 33 Me | cockpit fit export')
scene.collection.children.link(stage)
exports = []

for obj in list(scene.objects):
    if obj.type != 'MESH':
        continue
    key = replaced_materials.get(obj.name)
    fresh = obj.get('as33FreshInstrument',False)
    attachment = panel.name if fresh else obj.get('as33AttachTo') if obj.name.startswith(observed_details) else None
    if not key and not attachment:
        continue
    mesh = bpy.data.meshes.new_from_object(
        obj.evaluated_get(depsgraph), preserve_all_data_layers=True, depsgraph=depsgraph)
    mesh.transform(obj.matrix_world)
    export = bpy.data.objects.new(obj.name if fresh else 'Cockpit fit | ' + obj.name, mesh)
    stage.objects.link(export)
    if key:
        export['as33ReplaceName'] = obj.get('as33ReplaceName', obj.name)
        export['as33MaterialSlot'] = 0
        export['as33SourceMaterial'] = key
        if obj == panel:
            export['as33FreshDashboard'] = True
    else:
        export['as33AttachTo'] = attachment
        for prop in ('as33FreshInstrument','as33InstrumentRole','as33InstrumentPivot','instrumentGlass','as33OriginalInsert'):
            if prop in obj:
                export[prop] = obj[prop]
    exports.append(export)

for material_index, target, previous_material in [
    (0, 'Canopy • faired acrylic', 'Canopy bonded border'),
    (1, 'Canopy inner perimeter frame', 'AS33 interior | satin canopy inner frame'),
]:
    mesh = canopy_finish_part(frame, material_index)
    export = bpy.data.objects.new('Canopy surround | ' + mesh.materials[0].name, mesh)
    stage.objects.link(export)
    export['as33ReplaceName'] = target
    export['as33SourceMaterial'] = previous_material
    export['as33MaterialSlot'] = material_index
    exports.append(export)

assert len(exports) > 50
for obj in bpy.context.selected_objects:
    obj.select_set(False)
for obj in exports:
    obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=aircraft + '/AS33-Me-cockpit-fit.glb',
                          export_format='GLB', use_selection=True, export_apply=True,
                          export_animations=False, export_extras=True)
for obj in exports:
    bpy.data.objects.remove(obj, do_unlink=True)
bpy.data.collections.remove(stage)
marker = bpy.data.objects['Dashboard fit | export marker']
marker['fit'] = 'Factory outline fascia fitted to the white canopy seam, with a matched NURBS cover.'
marker['white_seam_yz_m'] = (PANEL_SEAM_Y, datum.z)
marker['fascia_shoulder_above_white_seam_m'] = PANEL_SHOULDER_Z-datum.z
marker['fascia_lowered_m'] = DASHBOARD_DROP
marker['inner_rail_fit'] = 'Original perimeter section without inward extensions.'
marker['cover_front_fit'] = 'Leading edge seated beneath the white front canopy rim.'
marker['cover_rear_fit'] = '50 mm at the crown, tapering to the rolled shoulders.'
marker['instrument_fit'] = 'Original AS33 Me instrument inserts and battery selector knobs fitted to the refined panel.'
bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
print('Exported the fresh dashboard, new instruments, hood, canopy surround and hardware:', len(exports), 'meshes')
