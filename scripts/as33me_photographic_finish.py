"""Authored quilted leather PBR maps and local contact accessibility.
No camera highlights or directional shadows are baked into base colour.
"""
import bpy,bmesh,math,random
from array import array
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def image_rgba(name,width,height,pixels,noncolour=False):
    image=bpy.data.images.new(name,width=width,height=height,alpha=False)
    if noncolour:image.colorspace_settings.name='Non-Color'
    image.pixels.foreach_set(pixels);image.pack();return image

def quilt_maps():
    w=2048;h=512;rng=random.Random(3341);heights=array('f');colour=array('f');rough=array('f')
    base=(.036,.050,.067)
    for j in range(h):
        z=.38+.20*(j+.5)/h
        for i in range(w):
            y=.76+1.12*(i+.5)/w;u=(y-1)/.090;v=(z-.43)/.055
            a=u+v;b=u-v;da=abs(a-round(a));db=abs(b-round(b))
            # Distance to the sewn diagonal, in metres on the panel surface.
            distance=min(da,db)/math.hypot(1/.090,1/.055)
            groove=math.exp(-(distance/.0010)**2)
            crown=(math.sin(math.pi*a)**2*math.sin(math.pi*b)**2)**.52
            along=(y/.0032+z/.0032)%1
            stitch=math.exp(-(distance/.00036)**2)*max(0,1-((along-.5)/.36)**6)
            grain=rng.uniform(-1,1);broad=math.sin(y*29+z*11)*.022+math.sin(y*73-z*23)*.012
            heights.append(.0022*crown-.00065*groove+.00012*stitch+grain*.000009)
            variation=1+broad+.025*grain-.36*groove+.19*stitch
            for c in base:
                value=c*variation;colour.append(12.92*value if value<.0031308 else 1.055*value**(1/2.4)-.055)
            colour.append(1)
            r=max(.56,min(.82,.56+.06*groove-.025*stitch+.016*grain+broad*.18));rough.extend((r,r,r,1))
    normal=array('f');dy=1.12/w;dz=.20/h
    for j in range(h):
        for i in range(w):
            gx=(heights[j*w+min(w-1,i+1)]-heights[j*w+max(0,i-1)])/(2*dy)
            gz=(heights[min(h-1,j+1)*w+i]-heights[max(0,j-1)*w+i])/(2*dz)
            length=math.sqrt(1+gx*gx+gz*gz);normal.extend((.5-.5*gx/length,.5-.5*gz/length,.5+.5/length,1))
    return [image_rgba('AS33 quilted leather | colour',w,h,colour),image_rgba('AS33 quilted leather | roughness',w,h,rough,True),image_rgba('AS33 quilted leather | normal',w,h,normal,True)]

def photographic_finish(parts,work):
    maps=quilt_maps();report={'quiltCellM':[.090,.055],'maps':[i.name for i in maps],'contactMaps':{},'quiltMaximumDisplacementM':.0008,'contactRadiusM':.035}
    material=bpy.data.materials.new('AS33 interior | quilted graphite leather');material.use_nodes=True
    nodes=material.node_tree.nodes;p=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    p.inputs['Metallic'].default_value=0;p.inputs['Specular IOR Level'].default_value=.36;p.inputs['Sheen Weight'].default_value=.06;p.inputs['Coat Weight'].default_value=.05
    for image,socket in zip(maps,['Base Color','Roughness','Normal']):
        tex=nodes.new('ShaderNodeTexImage');tex.image=image
        if socket=='Normal':
            decode=nodes.new('ShaderNodeNormalMap');decode.inputs['Strength'].default_value=.9
            material.node_tree.links.new(tex.outputs['Color'],decode.inputs['Color']);material.node_tree.links.new(decode.outputs['Normal'],p.inputs[socket])
        else:material.node_tree.links.new(tex.outputs['Color'],p.inputs[socket])
    for side,name in [(1,'Port | fitted console liner'),(-1,'Starboard | fitted console liner')]:
        obj=bpy.data.objects[name];quilt={i for f in obj.data.polygons if f.material_index==1 for i in f.vertices};edge={i for f in obj.data.polygons if f.material_index!=1 for i in f.vertices}
        inverse=obj.matrix_world.inverted()
        for i in quilt-edge:
            v=obj.data.vertices[i];point=obj.matrix_world@v.co;y=point.y;z=point.z
            u=(y-1)/.090;t=(z-.43)/.055;crown=(math.sin(math.pi*(u+t))**2*math.sin(math.pi*(u-t))**2)**.52
            mask=max(0,min(1,(z-.435)/.014,(.505-z)/.014,(y-.88)/.06,(1.76-y)/.06))
            if side<0:
                mask*=max(0,min(1,(math.hypot(y-1.166,z-.50)-.055)/.025))
                mask*=max(0,min(1,(math.hypot((y-1.121)*1.5,z-.455)-.045)/.025))
            if side>0 and 1.29<y<1.44 and z<.448:mask=0
            point.x-=side*.0008*crown*mask;v.co=inverse@point
        obj.data.materials[1]=material
        paint=obj.data.materials[0].copy();paint.name='AS33 interior | satin moulded graphite panel';shader=next(n for n in paint.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        for link in list(paint.node_tree.links):
            if link.to_node==shader and link.to_socket.name=='Normal':paint.node_tree.links.remove(link)
        shader.inputs['Base Color'].default_value=(.045,.057,.066,1);shader.inputs['Roughness'].default_value=.58;shader.inputs['Coat Weight'].default_value=.06;shader.inputs['Coat Roughness'].default_value=.4
        obj.data.materials[0]=paint
        obj.data.update();obj.data.normals_split_custom_set([(0.,0.,0.)]*len(obj.data.loops))
        for loop in obj.data.loops:
            point=obj.matrix_world@obj.data.vertices[loop.vertex_index].co;obj.data.uv_layers[0].data[loop.index].uv=((point.y-.76)/1.12,(point.z-.38)/.20)
    # Build a world-space accessibility tree, excluding transparent canopy and
    # excluded authoring cages. This supplies local contact, not painted light.
    vertices=[];faces=[]
    bpy.context.view_layer.update()
    for obj in bpy.context.view_layer.objects:
        if obj.type!='MESH' or obj.hide_render or obj.hide_get() or obj.name.startswith(('Cage |','interior ','detail ')):continue
        transparent=False
        for mat in obj.data.materials:
            if not mat or not mat.use_nodes:continue
            shader=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
            if shader and shader.inputs['Transmission Weight'].default_value>.1:transparent=True
        if transparent:continue
        off=len(vertices);vertices.extend(obj.matrix_world@v.co for v in obj.data.vertices);faces.extend([off+i for i in f.vertices] for f in obj.data.polygons)
    tree=BVHTree.FromPolygons(vertices,faces)
    group=bpy.data.node_groups.get('glTF Material Output')
    if group is None:
        group=bpy.data.node_groups.new('glTF Material Output','ShaderNodeTree');group.interface.new_socket(name='Occlusion',in_out='INPUT',socket_type='NodeSocketFloat')
    receivers=[('Seat cushion','seat',192,256),('Reclined seat back','back',192,256),('Adjustable headrest','back',128,192)]
    for name,kind,width,height in receivers:
        obj=bpy.data.objects[name];points=[obj.matrix_world@v.co for v in obj.data.vertices];own=BVHTree.FromPolygons(points,[list(f.vertices) for f in obj.data.polygons]);side=1 if name.startswith('Port') else -1
        if kind=='side':a0=.94;a1=1.66;b0=.38;b1=.58
        else:
            a0=min(p.x for p in points)-.001;a1=max(p.x for p in points)+.001
            b0=min(p.y if kind=='seat' else p.z for p in points)-.001;b1=max(p.y if kind=='seat' else p.z for p in points)+.001
        uv=obj.data.uv_layers.get('Contact accessibility') or obj.data.uv_layers.new(name='Contact accessibility')
        for loop in obj.data.loops:
            point=obj.matrix_world@obj.data.vertices[loop.vertex_index].co
            a=point.y if kind=='side' else point.x;b=point.z if kind!='seat' else point.y;uv.data[loop.index].uv=((a-a0)/(a1-a0),(b-b0)/(b1-b0))
        pixels=array('f');minimum=1;valid=0
        for j in range(height):
            b=b0+(b1-b0)*(j+.5)/height
            for i in range(width):
                a=a0+(a1-a0)*(i+.5)/width
                if kind=='side':origin=Vector((0,a,b));direction=Vector((side,0,0))
                elif kind=='seat':origin=Vector((a,b,.9));direction=Vector((0,0,-1))
                else:origin=Vector((a,1.0,b));direction=Vector((0,1,0))
                point,normal,face,distance=own.ray_cast(origin,direction,1.1)
                value=1
                if point is not None:
                    if normal.dot(direction)>0:normal=-normal
                    tangent=normal.cross(Vector((0,0,1)))
                    if tangent.length<.1:tangent=normal.cross(Vector((0,1,0)))
                    tangent.normalize();bitangent=normal.cross(tangent);occlusion=0
                    for k in range(12):
                        u=(k+.5)/12;r=math.sqrt(u);angle=k*2.39996323
                        ray=tangent*(r*math.cos(angle))+bitangent*(r*math.sin(angle))+normal*math.sqrt(1-u)
                        hit,n,fi,d=tree.ray_cast(point+normal*.00065,ray,.035)
                        if hit is not None:occlusion+=(1-d/.035)**1.4
                    value=max(.28,1-.82*occlusion/12);minimum=min(minimum,value);valid+=1
                pixels.extend((value,value,value,1))
        image=image_rgba('AS33 contact | '+name,width,height,pixels,True);report['contactMaps'][name]={'minimum':minimum,'surfaceSamples':valid,'width':width,'height':height}
        for index,source in enumerate(list(obj.data.materials)):
            if kind=='side' and index==0:continue
            mat=source.copy();mat.name=source.name+' | contact';obj.data.materials[index]=mat
            nodes=mat.node_tree.nodes;texture=nodes.new('ShaderNodeTexImage');texture.image=image
            coords=nodes.new('ShaderNodeUVMap');coords.uv_map=uv.name;mat.node_tree.links.new(coords.outputs['UV'],texture.inputs['Vector'])
            output=nodes.new('ShaderNodeGroup');output.node_tree=group;mat.node_tree.links.new(texture.outputs['Color'],output.inputs['Occlusion'])
        print('Contact accessibility:',name,valid,round(minimum,3),flush=True)
    for image in maps:
        image.filepath_raw=work+'/'+image.name.split('|')[-1].strip()+'-sidewall.png';image.file_format='PNG';image.save();image.pack()
    return report
