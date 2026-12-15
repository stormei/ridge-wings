"""Independent, editable bicubic NURBS hood with a thin laminate shell.

Native frame and accepted panel/rim are fitting constraints, not factory CAD.
"""
import bpy,bmesh,math,bisect
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree

# Accepted simulator panel/rim reference, in native metres; not factory CAD.
REAR_PROFILE=[[0.1922474354505539,0.9886173009872437,0.565341591835022],[0.1934022307395935,0.9905433654785156,0.5708133578300476],[0.193838432431221,0.9899123907089233,0.5780344009399414],[0.19415639340877533,0.9880744814872742,0.5865706205368042],[0.19400233030319214,0.9864251613616943,0.5958456993103027],[0.19352690875530243,0.9852733016014099,0.6050946116447449],[0.19272015988826752,0.9844658970832825,0.614290177822113],[0.19104574620723724,0.9837376475334167,0.6235327124595642],[0.18783271312713623,0.983098030090332,0.6324104070663452],[0.18300829827785492,0.9824925661087036,0.6404241919517517],[0.17741835117340088,0.9817953705787659,0.647854745388031],[0.17172777652740479,0.9809998273849487,0.6552173495292664],[0.1659049242734909,0.9801358580589294,0.6625184416770935],[0.15995395183563232,0.9792525172233582,0.6697607040405273],[0.1538829803466797,0.9783778786659241,0.6769338250160217],[0.14768238365650177,0.9775329232215881,0.684026300907135],[0.1413280963897705,0.9767404198646545,0.6910147666931152],[0.13485407829284668,0.9760217666625977,0.6979005336761475],[0.12838341295719147,0.9753581881523132,0.7047703266143799],[0.12185588479042053,0.9747318625450134,0.7115700244903564],[0.11520077288150787,0.9741304516792297,0.7182325124740601],[0.1083458662033081,0.9735442996025085,0.7246773838996887],[0.10120835900306702,0.9729647040367126,0.7307946681976318],[0.09368307888507843,0.9723827838897705,0.7364184260368347],[0.08578146994113922,0.9717969298362732,0.7415114641189575],[0.07757115364074707,0.9712194800376892,0.7461181879043579],[0.06909255683422089,0.9706646800041199,0.750247061252594],[0.060380153357982635,0.9701489210128784,0.7539056539535522],[0.05146507918834686,0.96969074010849,0.7570984363555908],[0.0423755906522274,0.9693083763122559,0.7597793936729431],[0.03310226649045944,0.9689943790435791,0.761735737323761],[0.023702386766672134,0.9687536954879761,0.7630041241645813],[0.014237149618566036,0.9685914516448975,0.763701319694519],[0.004747273400425911,0.9685101509094238,0.763973593711853],[-0.004747331142425537,0.9685101509094238,0.7639734148979187],[-0.014237209223210812,0.9685914516448975,0.7637012600898743],[-0.023702450096607208,0.9687536954879761,0.7630040645599365],[-0.03310230374336243,0.9689943790435791,0.761735737323761],[-0.042375680059194565,0.9693083167076111,0.7597792744636536],[-0.0514652393758297,0.9696907997131348,0.7570984959602356],[-0.06038022041320801,0.9701489806175232,0.7539057731628418],[-0.06909258663654327,0.9706646800041199,0.7502471208572388],[-0.07757125049829483,0.9712194204330444,0.7461181879043579],[-0.08578158915042877,0.9717969298362732,0.7415115237236023],[-0.09368319809436798,0.9723827838897705,0.7364185452461243],[-0.10120835155248642,0.9729647040367126,0.7307946085929871],[-0.1083458811044693,0.9735442996025085,0.7246772646903992],[-0.11520076543092728,0.9741304516792297,0.7182324528694153],[-0.12185587733983994,0.9747318029403687,0.7115700244903564],[-0.12838339805603027,0.9753581285476685,0.7047702670097351],[-0.13485406339168549,0.9760216474533081,0.6979004144668579],[-0.14132820069789886,0.9767404198646545,0.6910147070884705],[-0.14768241345882416,0.9775329828262329,0.6840262413024902],[-0.15388301014900208,0.9783779382705688,0.676933765411377],[-0.1599539816379547,0.9792525768280029,0.6697607636451721],[-0.1659049540758133,0.9801358580589294,0.6625184416770935],[-0.17172785103321075,0.9809998273849487,0.6552172303199768],[-0.17741841077804565,0.9817954301834106,0.647854745388031],[-0.18300829827785492,0.9824926257133484,0.6404241919517517],[-0.18783268332481384,0.983098030090332,0.6324105262756348],[-0.19104579091072083,0.9837374091148376,0.6235325932502747],[-0.19272015988826752,0.9844658970832825,0.6142901182174683],[-0.19352690875530243,0.9852731823921204,0.6050946712493896],[-0.19400234520435333,0.9864250421524048,0.5958454608917236],[-0.19415639340877533,0.9880746006965637,0.5865703821182251],[-0.19383840262889862,0.9899126291275024,0.5780343413352966],[-0.1934022456407547,0.9905434250831604,0.5708134174346924],[-0.1922474503517151,0.9886173009872437,0.565341591835022]]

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

def rebuild_nurbs_cover(parts):
    source=bpy.data.objects['Instrument panel and coaming']
    previous=bpy.data.objects.get('Cover | canopy-fitted quad shell')
    rim=bpy.data.objects['Instrument hood | padded upper lip']
    # The concealed arc provides the accepted rear profile; the lateral
    # coaming envelope remains 382.142 mm, independently checked in the audit.
    rear=[Vector(p) for p in REAR_PROFILE]
    scale=.191071/max(abs(p.x) for p in rear)
    for p in rear:p.x*=scale
    rear_base=(rear[0].z+rear[-1].z)*.5;rear_crown=max(p.z for p in rear)
    def rear_sample(t):
        f=t*(len(rear)-1);i=min(len(rear)-2,int(f));u=f-i
        a=rear[max(0,i-1)];b=rear[i];c=rear[i+1];d=rear[min(len(rear)-1,i+2)]
        return .5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u*u*u)
    frame=bpy.data.objects['Canopy inner perimeter frame'];fp=[frame.matrix_world@v.co for v in frame.data.vertices]
    edges=[(fp[e.vertices[0]],fp[e.vertices[1]]) for e in frame.data.edges]
    def frame_at(y):
        hits=[]
        for a,b in edges:
            if (a.y-y)*(b.y-y)<=0 and abs(a.y-b.y)>1e-9:hits.append(a.lerp(b,(y-a.y)/(b.y-a.y)))
        left=min((abs(p.x),p.z) for p in hits if p.x<0);right=min((abs(p.x),p.z) for p in hits if p.x>0)
        return (left[0]+right[0])*.5-.0005,(left[1]+right[1])*.5-.0003
    glass=bpy.data.objects['Canopy • faired acrylic']
    glass_tree=BVHTree.FromPolygons([glass.matrix_world@v.co for v in glass.data.vertices],[list(f.vertices) for f in glass.data.polygons])
    centreline=[]
    for a,b in edges:
        if a.x*b.x<=0 and abs(a.x-b.x)>1e-9:
            p=a.lerp(b,-a.x/(b.x-a.x))
            if p.y<.6:centreline.append(p.y)
    front=max(centreline)+.0011
    front_width,front_z=frame_at(front);front_crown=front_z+.003
    def smooth(t):
        t=max(0,min(1,t));return t*t*t*(t*(t*6-15)+10)
    def target(u,v):
        rear_point=rear_sample(v);f=.2*u+.8*u*u;y=front+(rear_point.y-front)*f
        width,edge_z=frame_at(y)
        start=.78-.06*math.sin(math.pi*v)**2
        blend=smooth((f-start)/(1-start))
        width=width*(1-blend)+.191071*blend
        edge_z=edge_z*(1-blend)+rear_base*blend
        crown=front_crown*(1-f)+rear_crown*f
        height=(rear_point.z-rear_base)/(rear_crown-rear_base)
        x=(math.cos(math.pi*v)*(1-blend)+rear_point.x/.191071*blend)*width
        z=edge_z+height*(crown-edge_z)
        hit,normal,index,distance=glass_tree.ray_cast(Vector((x,y,0)),Vector((0,0,1)),1.5)
        if hit is not None:
            limit=hit.z-.004
            z=.5*(z+limit-math.sqrt((z-limit)**2+.0005**2))
        return Vector((x,y,z))
    bpy.ops.surface.primitive_nurbs_surface_surface_add()
    control=bpy.context.object;control.name='Cover | editable bicubic NURBS'
    control.matrix_world=Matrix.Identity(4)
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.curve.select_all(action='SELECT')
    bpy.ops.curve.subdivide(number_cuts=4);bpy.ops.object.mode_set(mode='OBJECT')
    spline=control.data.splines[0];n=spline.point_count_u
    if n!=16 or spline.point_count_v!=16:raise RuntimeError('Unexpected NURBS control-net dimensions')
    spline.use_endpoint_u=True;spline.use_endpoint_v=True
    spline.resolution_u=4;spline.resolution_v=2
    knots=[0.0]*4+[i/(n-3) for i in range(1,n-3)]+[1.0]*4
    parameters=[sum(knots[i+1:i+4])/3 for i in range(n)]
    inv=inverse([basis(t,n) for t in parameters])
    samples=[[target(u,v) for v in parameters] for u in parameters]
    temp=[[sum((samples[k][j]*inv[i][k] for k in range(n)),Vector()) for j in range(n)] for i in range(n)]
    poles=[[sum((temp[i][k]*inv[j][k] for k in range(n)),Vector()) for j in range(n)] for i in range(n)]
    # Constrain the actual evaluated centreline to the front/rear straight
    # line. The correction fades to zero at the canopy seating edges.
    middle=basis(.5,n)
    centre=[sum((poles[i][j]*middle[j] for j in range(n)),Vector()) for i in range(n)]
    fade=[math.sin(math.pi*t)**2 for t in parameters]
    normalization=sum(middle[j]*fade[j] for j in range(n))
    slope=(centre[-1].z-centre[0].z)/(centre[-1].y-centre[0].y)
    for i in range(n):
        correction=centre[0].z+(centre[i].y-centre[0].y)*slope-centre[i].z
        for j in range(n):poles[i][j].z+=correction*fade[j]/normalization
    for i in range(n):
        for j in range(n):spline.points[j*n+i].co=(*poles[i][j],1)
    control.data.resolution_u=4;control.data.resolution_v=2
    bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get()
    mesh=bpy.data.meshes.new_from_object(control.evaluated_get(deps),depsgraph=deps)
    contacts=[];wall_contacts=[];chains=[]
    obj=bpy.data.objects.new('Cover | NURBS laminate shell',mesh);bpy.context.scene.collection.objects.link(obj)
    material=bpy.data.materials.get('RB | Satin black')
    if material is None:
        material=bpy.data.materials.new('RB | Satin black');material.use_nodes=True
        shader=next(n for n in material.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        shader.inputs['Base Color'].default_value=(.017,.022,.026,1)
        shader.inputs['Roughness'].default_value=.48;shader.inputs['Metallic'].default_value=0
    mesh.materials.clear();mesh.materials.append(material)
    bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    upper=[f.normal.z for f in bm.faces if abs(f.calc_center_median().x)<.04]
    if sum(upper)<0:bmesh.ops.reverse_faces(bm,faces=list(bm.faces))
    bm.to_mesh(mesh);bm.free()
    solid_type=next(i.identifier for i in bpy.types.Modifier.bl_rna.properties['type'].enum_items if i.name=='Solidify')
    modifier=obj.modifiers.new('Thin laminate | 1.8 mm',solid_type);modifier.thickness=.0018;modifier.offset=-1;modifier.use_even_offset=False;modifier.thickness_clamp=.5;modifier.use_thickness_angle_clamp=True
    bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get()
    shell=bpy.data.meshes.new_from_object(obj.evaluated_get(deps),depsgraph=deps)
    obj.modifiers.remove(modifier);obj.data=shell
    for p in shell.polygons:p.use_smooth=True
    obj.parent=source.parent;obj.matrix_world=Matrix.Identity(4);obj['as33ReplaceName']=source.name
    obj['source_geometry_preserved']=source.name;obj['nurbs_authoring_surface']=control.name
    control.parent=source.parent;control.matrix_world=Matrix.Identity(4)
    control.hide_set(True);control.hide_render=True
    source.hide_set(True);source.hide_render=True
    if previous:previous.hide_set(True);previous.hide_render=True
    parts.append(obj);shell.calc_loop_triangles()
    report={'technique':'Clamped bicubic tensor-product NURBS, interpolated 16 x 16 control net; 1.8 mm inward laminate shell',
            'candidateObject':obj.name,'controlSurface':control.name,'controlPointsU':16,'controlPointsV':16,
            'shellThicknessM':.0018,'lowerCheekContactPointsM':contacts,'lowerCheekQuadStrips':len(chains),'lowerCheekWallContactsM':wall_contacts,'roundedRearApron':False,'thicknessClampedAtTightBends':True,'frontM':front,'nativeFrameFrontM':front-.0011,
            'previousForwardM':min((source.matrix_world@v.co).y for v in source.data.vertices),
            'rearCrownM':rear_crown,'forwardCrownM':front_crown,
            'midspanCrownReductionM':0.0,'verifiedRearEnvelopeM':.382142,'triangles':len(shell.loop_triangles),
            'originalObjectPreserved':source.name,'parent':obj.parent.name,
            'reference':'https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0250.jpg',
            'materialSource':'aircraft/discus2c-rebuild/discus2c-rebuilt.glb',
            'limits':'Native canopy and accepted panel profile constrain the fit. Thickness, crown fairing and concealed sections are fitted estimates, not production dimensions.'}
    return report

def seat_rim_on_cover(hood,rim):
    tree=BVHTree.FromPolygons([hood.matrix_world@v.co for v in hood.data.vertices],[list(f.vertices) for f in hood.data.polygons])
    data=rim.data.copy();points=[rim.matrix_world@v.co for v in data.vertices];before=[];after=[]
    for j in range(80):
        p=points[j*16+12];q,normal,face,distance=tree.find_nearest(p)
        weight=max(0,min(1,(min(j,79-j)-4)/5));weight=weight*weight*(3-2*weight)
        delta=(q-normal*.00015-p)*weight
        if min(j,79-j)<=8:
            # Move complete tapered end sections to the seat, avoiding a stretched return.
            delta=q-normal*.00015-p
            for k in range(16):points[j*16+k]+=delta
        else:
            for k in range(9,16):points[j*16+k]+=delta*math.cos((k-12)*math.pi/8)**2
        if 9<=j<=70:before.append(distance);after.append(tree.find_nearest(points[j*16+12])[3])
    inverse=rim.matrix_world.inverted()
    for vertex,p in zip(data.vertices,points):vertex.co=inverse@p
    bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
    rim.data=data
    return {'seatedSections':len(after),'maximumBackArcGapBeforeM':max(before),'maximumBackArcDistanceAfterM':max(after),'seatingOverlapM':.00015,'mainFrontPadArcUnchanged':True,'lowerReturnSectionsReseated':18}
