"""Generate original small woven surface maps and UVs for our own cockpit.
No reference image or UV is used. Shared by Blender and the glTF export.
"""
import bpy,math
from mathutils import Vector
base='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-original/textures/'
size=128;cell=16
heights=[];kinds=[]
for y in range(size):
 for x in range(size):
  row=y//cell;col=x//cell;warp=(row-col)%4<2;kinds.append(warp);u=((x if warp else y)%cell+.5)/cell;v=((y if warp else x)%cell+.5)/cell
  height=.30+.65*math.sin(math.pi*u)**.55;fiber=.985+.015*math.cos(math.tau*v*8);heights.append(height*fiber)
normal_pixels=[]
for y in range(size):
 for x in range(size):
  dx=heights[y*size+(x+1)%size]-heights[y*size+(x-1)%size];dy=heights[((y+1)%size)*size+x]-heights[((y-1)%size)*size+x];n=Vector((-dx*.50,-dy*.50,1)).normalized();normal_pixels.extend((n.x*.5+.5,n.y*.5+.5,n.z*.5+.5,1))
normal=bpy.data.images.new('D2C | authored twill normal',width=size,height=size);normal.colorspace_settings.name='Non-Color';normal.pixels.foreach_set(normal_pixels);normal.filepath_raw=base+'authored-twill-normal.png';normal.file_format='PNG';normal.save();normal.pack()
images=[]
for label,dark,light in [('carbon',(.018,.022,.026),(.032,.038,.043)),('aramid',(.063,.061,.027),(.19,.17,.068))]:
 pixels=[]
 for i,h in enumerate(heights):
  color=light if kinds[i] else dark;factor=.78+.22*h;pixels.extend((color[0]*factor,color[1]*factor,color[2]*factor,1))
 image=bpy.data.images.new('D2C | authored '+label+' weave',width=size,height=size);image.pixels.foreach_set(pixels);image.filepath_raw=base+'authored-'+label+'-weave.png';image.file_format='PNG';image.save();image.pack();images.append(image)
carbon,aramid=images
material_pairs=[(bpy.data.materials['D2C cockpit | moulded graphite composite'],carbon),(bpy.data.materials['D2C cockpit | fine mottled interior'],carbon),(bpy.data.materials['V3 | original carbon aramid weave'],aramid)]
for mat,image in material_pairs:
 tree=mat.node_tree;principled=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
 for link in list(tree.links):
  if link.to_node==principled and link.to_socket.name in ['Base Color','Normal']:tree.links.remove(link)
 tex=tree.nodes.new('ShaderNodeTexImage');tex.image=image;tex.extension='REPEAT';tree.links.new(tex.outputs['Color'],principled.inputs['Base Color'])
 nt=tree.nodes.new('ShaderNodeTexImage');nt.image=normal;nt.extension='REPEAT';mapnode=tree.nodes.new('ShaderNodeNormalMap');mapnode.inputs['Strength'].default_value=.45;tree.links.new(nt.outputs['Color'],mapnode.inputs['Color']);tree.links.new(mapnode.outputs['Normal'],principled.inputs['Normal'])
 principled.inputs['Roughness'].default_value=.49
materials={m for m,image in material_pairs};count=0
for o in bpy.data.objects['DISCUS2C_ORIGINAL'].children_recursive:
 if o.type!='MESH' or not any(m in materials for m in o.data.materials):continue
 uv=o.data.uv_layers.get('AuthoredWeaveUV')
 if uv is None:uv=o.data.uv_layers.new(name='AuthoredWeaveUV')
 o.data.uv_layers.active=uv;uv.active_render=True
 for face in o.data.polygons:
  if o.data.materials[face.material_index] not in materials:continue
  n=o.matrix_world.to_3x3()@face.normal;axis=0 if abs(n.x)>max(abs(n.y),abs(n.z)) else (1 if abs(n.y)>abs(n.z) else 2)
  for index in face.loop_indices:
   point=o.matrix_world@o.data.vertices[o.data.loops[index].vertex_index].co
   if axis==0:coords=(point.y*65,point.z*65)
   elif axis==1:coords=(point.x*65,point.z*65)
   else:coords=(point.x*65,point.y*65)
   uv.data[index].uv=coords
 o['surface_map_source']='Original twill pattern generated mathematically; UV projected from this authored mesh.';count+=1
bpy.context.view_layer.update()
print('AUTHORED_WEAVE_MAPS_READY',count,'meshes; 3 original texture maps')
