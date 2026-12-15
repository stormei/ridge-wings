"""Clean quad padding surfaces, replacing the inherited oval/bucket seat."""
import bpy, bmesh, math
from mathutils import Vector

def mesh(obj,vertices,faces,slots,materials):
    data=bpy.data.meshes.new(obj.name+' | fitted pad')
    data.from_pydata(vertices,[],faces);data.update()
    for mat in materials:data.materials.append(mat)
    for polygon,slot in zip(data.polygons,slots):polygon.material_index=slot;polygon.use_smooth=True
    bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
    data.transform(obj.matrix_world.inverted());obj.data=data
    return obj

def interpolate(points,t):
    for (a,va),(b,vb) in zip(points,points[1:]):
        if t<=b:
            f=max(0,min(1,(t-a)/(b-a)))
            index=points.index((a,va));slope=(vb-va)/(b-a)
            left=(va-points[index-1][1])/(a-points[index-1][0]) if index else slope
            right=(points[index+2][1]-vb)/(points[index+2][0]-b) if index+2<len(points) else slope
            m0=0 if left*slope<=0 else 2*left*slope/(left+slope)
            m1=0 if right*slope<=0 else 2*right*slope/(right+slope)
            return (2*f**3-3*f*f+1)*va+(f**3-2*f*f+f)*(b-a)*m0+(-2*f**3+3*f*f)*vb+(f**3-f*f)*(b-a)*m1
    return points[-1][1]

def authoring_collection():
    collection=bpy.data.collections.get('Authoring | upholstery spline cages')
    if collection is None:
        collection=bpy.data.collections.new('Authoring | upholstery spline cages');bpy.context.scene.collection.children.link(collection)
    return collection

def subdivide_pad(obj):
    # Preserve an editable Catmull-Clark cage, while evaluating before sewing
    # and restraint projection so every detail follows the final foam surface.
    cage=obj.copy();cage.data=obj.data.copy();cage.name='Cage | '+obj.name
    authoring_collection().objects.link(cage)
    modifier=cage.modifiers.new('Soft upholstery | Catmull-Clark','SUBSURF');modifier.levels=1;modifier.render_levels=2
    bpy.context.view_layer.update()
    data=bpy.data.meshes.new_from_object(cage.evaluated_get(bpy.context.evaluated_depsgraph_get()),preserve_all_data_layers=True,depsgraph=bpy.context.evaluated_depsgraph_get())
    obj.data=data;obj['surfaceTechnique']='Catmull-Clark quad loft, evaluated level 1'
    cage.hide_render=True;cage.hide_set(True)
    return obj

def soften_upholstery(point,name):
    p=Vector(point)
    if name=='Seat cushion':
        u=max(-1,min(1,p.x/.21));t=max(0,min(1,(p.y-1.105)/.54));v=2*t-1
        p.x*=1-.08*abs(v)**8
        p.y-=.012*v*abs(u)**6
        if p.z>.39:
            p.z+=.006*(1-u*u)**2*math.sin(math.pi*t)-.004*abs(u)**4
            p.z+=.0009*math.sin(95*p.y+25*p.x)*math.exp(-((abs(u)-.77)/.17)**2)*math.sin(math.pi*t)
    elif name in ['Adjustable headrest','Reclined seat back']:
        head=name=='Adjustable headrest';low=.745 if head else .345;height=.205 if head else .448
        u=max(-1,min(1,p.x/(.09 if head else .195)));t=max(0,min(1,(p.z-low)/height));v=2*t-1
        p.x*=1-(.13 if head else .05)*abs(v)**6
        p.z-=.008*v*abs(u)**6
        datum=1.731+.42*(p.z-.76) if head else 1.493+(p.z-.345)*.60
        if p.y<datum+.015:
            p.y-=.006*(1-u*u)*math.sin(math.pi*t)
            # Subtle sewn-cover tension folds, concentrated beside the insert.
            p.y+=.0009*math.sin(105*p.z+35*p.x)*math.exp(-((abs(u)-.77)/.17)**2)*math.sin(math.pi*t)
    return p

def pad(obj,shape,materials,rows=20,columns=16,edge_radius=.0075,insert_width=.80):
    vertices=[];faces=[];slots=[];count=(rows+1)*(columns+1)
    for back in [False,True]:
        for j in range(rows+1):
            for i in range(columns+1):vertices.append(shape(i/columns*2-1,j/rows,back))
    for back in [False,True]:
        off=count*int(back)
        for j in range(rows):
            for i in range(columns):
                f=(off+j*(columns+1)+i,off+j*(columns+1)+i+1,off+(j+1)*(columns+1)+i+1,off+(j+1)*(columns+1)+i)
                faces.append(f if not back else tuple(reversed(f)))
                u=(i+.5)/columns*2-1;t=(j+.5)/rows
                slots.append(1 if len(materials)>1 and (back or abs(u)>insert_width or t<.035 or t>.965) else 0)
    boundary=list(range(columns+1))+[j*(columns+1)+columns for j in range(1,rows+1)]+[rows*(columns+1)+i for i in reversed(range(columns))]+[j*(columns+1) for j in reversed(range(1,rows))]
    # Rounded perimeter cross-section: intermediate rings carry the front into
    # the rear cover instead of joining them with a single vertical wall.
    centre=sum((Vector(v) for v in vertices[:count]),Vector())/count
    rings=[boundary]
    for s in [.15,.35,.65,.85]:
        ring=[];depth=.5-.5*math.cos(math.pi*s)
        for k,index in enumerate(boundary):
            a=Vector(vertices[index]);b=Vector(vertices[count+index])
            tangent=Vector(vertices[boundary[(k+1)%len(boundary)]])-Vector(vertices[boundary[k-1]])
            outward=tangent.cross(b-a).normalized()
            if obj.name in ['Seat cushion','Seat | under-pan and return lip']:
                # Ordered boundary normals stay outward at concave cutout corners.
                outward=-outward
            elif outward.dot(a-centre)<0:outward=-outward
            radius=min(edge_radius,(a-b).length*.48) if obj.name=='Seat cushion' else edge_radius
            ring.append(len(vertices));vertices.append(a.lerp(b,depth)+outward*(radius*math.sin(math.pi*s)))
        rings.append(ring)
    rings.append([count+i for i in boundary])
    for one,two in zip(rings,rings[1:]):
        for i in range(len(boundary)):
            nxt=(i+1)%len(boundary);faces.append((one[i],one[nxt],two[nxt],two[i]));slots.append(min(1,len(materials)-1))
    vertices=[soften_upholstery(p,obj.name) for p in vertices]
    return subdivide_pad(mesh(obj,vertices,faces,slots,materials))

def rebuild_seat(objects,cloth,bolster,shell,trim,recess):
    # Long thigh supports flank the stick console. The front boundary is an
    # open U, not a closed hole or a short cushion behind the control column.
    def cushion(u,t,back):
        width=interpolate([(0,.195),(.12,.207),(.60,.208),(.90,.194),(1,.170)],t)
        # Bring the thigh padding over the former tunnel footprint, leaving
        # a narrow rounded access channel around the unchanged fabric gaiter.
        a=abs(u)
        front=interpolate([(0,1.314),(.15,1.309),(.30,1.295),(.45,1.270),(.60,1.215),(.72,1.137),(.86,1.105),(1,1.130)],a)
        front_x=interpolate([(0,0),(.15,.027),(.30,.048),(.45,.063),(.60,.067),(.72,.082),(.86,.147),(1,.202)],a)
        x=math.copysign(front_x,u)*(1-t)+u*width*t
        y=front+(1.645-front)*t
        # A low pelvis pocket blends into softly crowned thigh supports.
        thigh=math.exp(-((y-1.23)/.16)**2)
        z=.432-.016*(1-u*u)*math.sin(math.pi*t)-.018*abs(u)**4-.014*abs(2*t-1)**6
        z+=.012*thigh*(1-.45*abs(u))
        # Two soft crowns and a rolled nose, rather than long flat prongs.
        z+=.009*math.exp(-((abs(u)-.74)/.20)**2)*math.exp(-((y-1.29)/.22)**2)
        z-=.005*math.exp(-((y-front)/.035)**2)
        z-=.003*math.exp(-((abs(u)-.34)/.24)**2)*math.exp(-((t-.59)/.26)**2)
        # Thin the inner return into a soft rolled lip, rather than a tall
        # vertical cutout wall. The rear arc blends into flared thigh noses.
        inner=max(0,1-(abs(u)/.82)**4)
        roll=math.exp(-((y-front)/.050)**2)*inner
        z-=.0035*roll
        if back:z=.371+.005*math.sin(math.pi*t)+.012*math.exp(-((y-1.15)/.13)**2)+.026*roll
        return (x,y,z)
    pan=pad(objects['Seat cushion'],cushion,[cloth,bolster],rows=32,columns=40,edge_radius=.014)

    def backrest(u,t,back):
        z=.345+.448*t
        width=interpolate([(0,.158),(.17,.192),(.40,.178),(.68,.188),(.87,.178),(1,.130)],t)
        roll=abs(u)**4*.019+abs(2*t-1)**8*.010
        contour=-.012*math.exp(-((t-.30)/.18)**2)+.006*math.exp(-((t-.66)/.21)**2)
        y=1.493+(z-.345)*.60+contour*(1-u**4)+roll
        if back:y+=.025+.012*math.sin(math.pi*t)**2
        return (u*width,y,z)
    back=pad(objects['Reclined seat back'],backrest,[cloth,bolster])
    def shell_back(u,t,rear):
        p=Vector(backrest(u,t,rear));p.x*=1.025;p.y+=.027;p.z-=.003;return p
    rear=pad(objects['Seat | contoured rear shell'],shell_back,[shell],rows=16,columns=12,edge_radius=.002)
    def headrest(u,t,back):
        z=.745+.205*t
        width=interpolate([(0,.057),(.10,.079),(.38,.087),(.78,.085),(.94,.074),(1,.057)],t)
        y=1.731+.42*(z-.76)-.016*(1-u*u)*math.sin(math.pi*t)+.009*abs(u)**4+.006*abs(2*t-1)**8
        if back:y+=.031+.009*math.sin(math.pi*t)**2
        return (u*width,y,z)
    head=pad(objects['Adjustable headrest'],headrest,[cloth,bolster],rows=16,columns=16,edge_radius=.012,insert_width=.90)
    def headcap(u,t,rear):
        p=Vector(headrest(u,t,rear));p.x*=1.16;p.y+=.011;return p
    cap=pad(objects['Seat | headrest rear cap'],headcap,[shell],rows=16,columns=12,edge_radius=.002)
    def underpan(u,t,back):
        p=Vector(cushion(u,t,True));p.z-=.006 if not back else .014;return p
    under=pad(objects['Seat | under-pan and return lip'],underpan,[shell],rows=16,columns=24,edge_radius=.002)

    # A compact moulded console with an 82 mm boot aperture replaces the broad
    # upholstered crater. The gaiter's original hem/collar stay at native height.
    obj=objects['Stick | fixed gaiter mounting tunnel'];vertices=[];faces=[];slots=[];steps=96
    profile=[(.044,.052,.379,.70),(.046,.054,.387,.70),(.045,.049,.413,.85),(.042,.043,.424,1),(.041,.041,.428,1),(.041,.041,.379,1)]
    for rx,ry,z,power in profile:
        for i in range(steps):
            a=i/steps*2*math.pi;c,s=math.cos(a),math.sin(a)
            vertices.append((rx*math.copysign(abs(c)**power,c),1.235+ry*math.copysign(abs(s)**power,s),z))
    for j in range(len(profile)):
        for i in range(steps):
            faces.append((j*steps+i,j*steps+(i+1)%steps,((j+1)%len(profile))*steps+(i+1)%steps,((j+1)%len(profile))*steps+i))
            slots.append(2 if j in [2,3] else 1 if j==4 else 0)
    tunnel=mesh(obj,vertices,faces,slots,[shell,recess,trim])
    return [pan,back,rear,head,cap,under,tunnel]
