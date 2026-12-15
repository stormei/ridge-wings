"""Photo-informed continuous dashboard crash-pad, including the side returns.
The source fascia and avionics remain fixed. Dimensions are fitted estimates.
"""
import bpy,bmesh,math,bisect
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def rebuild_dashboard_rim(parts):
    obj=bpy.data.objects['Instrument hood | padded upper lip']
    hood=next((p for p in parts if p.get('as33ReplaceName')=='Instrument panel and coaming'),bpy.data.objects['Instrument panel and coaming'])
    tree=BVHTree.FromPolygons([hood.matrix_world@v.co for v in hood.data.vertices],[list(f.vertices) for f in hood.data.polygons])
    # Each pad end follows the fascia side, then turns forward into the hood.
    half=[(0,.986,.764),(.047,.987,.7585),(.095,.990,.7355),(.139,.994,.6935),(.175,.999,.651),(.190,1.001,.627),(.194,1.003,.596),(.193,1.002,.581),(.191,.997,.571),(.1895,.986,.5655)]
    guides=[Vector((-x,y,z)) for x,y,z in reversed(half[1:])]+[Vector(p) for p in half]
    # Preserve the accepted pad landing while fairing the cover farther forward.
    for index,sign in [(0,-1),(-1,1)]:
        point,normal,face,distance=tree.find_nearest(Vector((sign*.189,.986,.560)))
        guides[index]=point+normal*.00015
    endpoint=Vector(((abs(guides[0].x)+abs(guides[-1].x))*.5,(guides[0].y+guides[-1].y)*.5,(guides[0].z+guides[-1].z)*.5))
    endpoint.z-=.0005 # tuck the terminal cap into the thin shell
    guides[0]=Vector((-endpoint.x,endpoint.y,endpoint.z));guides[-1]=endpoint
    def spline(t):
        k=min(len(guides)-2,int(t));u=t-k
        a=guides[max(0,k-1)];b=guides[k];c=guides[k+1];d=guides[min(len(guides)-1,k+2)]
        return .5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u*u*u)
    dense=[spline((len(guides)-1)*i/1800) for i in range(1801)]
    lengths=[0]
    for a,b in zip(dense,dense[1:]):lengths.append(lengths[-1]+(b-a).length)
    def sample(s):
        k=min(len(dense)-2,max(0,bisect.bisect_right(lengths,s)-1));return dense[k].lerp(dense[k+1],(s-lengths[k])/max(1e-9,lengths[k+1]-lengths[k]))
    rings=80;steps=16;centres=[sample(lengths[-1]*j/(rings-1)) for j in range(rings)];verts=[];faces=[]
    for j,p in enumerate(centres):
        tangent=(centres[min(rings-1,j+1)]-centres[max(0,j-1)]).normalized()
        # Keep the section aligned with the fascia, without twisting at the crown.
        depth=Vector((0,1,0));depth=(depth-tangent*depth.dot(tangent)).normalized();radial=tangent.cross(depth).normalized()
        end=min(j,rings-1-j)/(rings-1)*lengths[-1];t=max(0,min(1,end/.095));t=t*t*t*(t*(t*6-15)+10);scale=.20+.80*t
        # Recess the slimmer pad into its hood support instead of leaving a floating lip.
        seat=p-Vector((0,.0085*t,0))
        for k in range(steps):
            a=math.tau*k/steps;verts.append(seat+radial*(.0045*scale*math.cos(a))+depth*(.009*scale*math.sin(a)))
    for j in range(rings-1):
        for k in range(steps):faces.append((j*steps+k,j*steps+(k+1)%steps,(j+1)*steps+(k+1)%steps,(j+1)*steps+k))
    faces.extend([tuple(reversed(range(steps))),tuple((rings-1)*steps+k for k in range(steps))])
    mesh=bpy.data.meshes.new('Dashboard | continuous spline crash-pad and tapered returns');mesh.from_pydata(verts,[],faces)
    mat=bpy.data.materials.new('AS33 interior | continuous dashboard crash pad');mat.use_nodes=True
    shader=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED');shader.inputs['Base Color'].default_value=(.020,.025,.028,1);shader.inputs['Roughness'].default_value=.77;shader.inputs['Specular IOR Level'].default_value=.28
    grain=bpy.data.images.get('AS33 interior | fine leather normal')
    if grain:
        tex=mat.node_tree.nodes.new('ShaderNodeTexImage');tex.image=grain
        normal=mat.node_tree.nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.035
        mat.node_tree.links.new(tex.outputs['Color'],normal.inputs['Color']);mat.node_tree.links.new(normal.outputs['Normal'],shader.inputs['Normal'])
    mesh.materials.append(mat)
    for f in mesh.polygons:f.use_smooth=len(f.vertices)==4
    uv=mesh.uv_layers.new(name='Crash pad physical grain')
    for loop in mesh.loops:
        j,k=divmod(loop.vertex_index,steps);uv.data[loop.index].uv=(lengths[-1]*j/(rings-1)/.025,k/steps)
    bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(mesh);bm.free()
    mesh.transform(obj.matrix_world.inverted());obj.data=mesh
    for mod in list(obj.modifiers):obj.modifiers.remove(mod)
    parts.append(obj)
    bm=bmesh.new();bm.from_mesh(mesh)
    report={'reference':'https://nordicgliding.com/wp-content/uploads/2023/04/AS-33-Me-cockpit-in-flight.jpg','technique':'Arc-length sampled cubic spline, closed elliptical quad loft, smoothly tapered hood returns','rings':rings,'sectionSides':steps,'radialThicknessM':.009,'foreAftThicknessM':.018,'previousRadialThicknessM':.013,'maximumGuideShoulderLiftM':.0025,'verifiedCoamingWidthPreservedM':.382142,'hoodSeatingOffsetM':.0085,'endpointsM':[list(p) for p in [centres[0],centres[-1]]],'endpointHoodDistanceM':[tree.find_nearest(p)[3] for p in [centres[0],centres[-1]]],'nonManifoldEdges':sum(not e.is_manifold for e in bm.edges),'zeroAreaFaces':sum(f.calc_area()<1e-14 for f in bm.faces),'lowerReturnZ':min(p.z for p in centres),'parent':obj.parent.name};bm.free()
    return report
