"""Flightline directional carbon panel for the AS 33 Me Blender master."""
import bpy
import numpy as np


def author_twill(board):
    # Author a tileable 2x2 twill at 1.4 mm per bundle. No directional lighting
    # in the base colour. The direction mask shares the roughness texture's red
    # channel, so the runtime can orient the lobe without a fourth texture fetch.
    N=512
    a=(np.arange(N,dtype='f')+.5)/N*40
    u,v=np.meshgrid(a,a)
    u=u+.018*np.sin(v*np.pi*.25)+.009*np.sin(v*np.pi*.8)
    v=v+.016*np.cos(u*np.pi*.2)+.012*np.sin(u*np.pi*.85)
    warp=(np.floor(u)-np.floor(v))%4<2
    t=np.where(warp,u%1,v%1)
    run=np.where(warp,(v-np.floor(u)+1)%4,(u-np.floor(v))%4)
    arch=np.sin(np.pi*t).clip(0,1)**.39
    high=arch*(.64+.36*np.sin(.5*np.pi*run).clip(0,1)**.6)
    filament=np.cos(t*np.pi*8+.21*np.sin(run*np.pi))
    # Low-amplitude yarn and resin variation. Integer frequencies wrap at
    # the tile edges. Direction stays separate in the red channel.
    wave=np.pi/20
    resin=(.48*np.sin(wave*(2*u+v))+.32*np.cos(wave*(u-3*v))+
           .20*np.sin(wave*(7*u-5*v)))
    tow=np.where(warp,np.sin(wave*13*np.floor(u)),np.cos(wave*17*np.floor(v)))
    val=(22+high*(np.where(warp,35.,11.)+3.20*tow)+1.35*filament*arch).astype('f')/255
    # Small-scale variation under the clear coat and broader waviness
    # of the resin itself. Both wrap in the existing UV tile.
    relief=high*(.28+.039*tow)+filament*arch*.006+.17*resin
    dy,dx=[(np.roll(relief,-1,j)-np.roll(relief,1,j))*.5 for j in (0,1)]
    colors=np.stack([val*.987,val,val*1.014],axis=-1)
    normal=np.stack([.5-dx*.56,.5-dy*.56,1.-(dx**2+dy**2)*.35],axis=-1)
    orm=np.stack([np.where(warp,.97,.03),.49-high*np.where(warp,.165,.081)+filament*.013+.046*resin+.018*tow,.5+.38*resin],axis=-1)
    textures={}
    def packed(name,array,color):
        # Blender's float RGB input uses scene-linear values. Non-Colour data
        # is packed verbatim and stays linear in GLTFLoader.
        im=bpy.data.images.new('Me 1.2 '+name,width=N,height=N,alpha=False,float_buffer=False)
        im.colorspace_settings.name='sRGB' if color else 'Non-Color'
        rgba=np.ones((N,N,4),dtype='f')
        rgba[:,:,:3]=array
        im.pixels.foreach_set(rgba.ravel());im.update();im.pack()
        data=bytes(im.packed_file.data)
        assert data.startswith(b'\x89PNG')
        textures[name]=data
        return im
    nt=board.node_tree;bs=nt.nodes['Principled BSDF']
    bs.inputs['Coat Weight'].default_value=.235
    bs.inputs['Coat Roughness'].default_value=.32
    bs.inputs['Anisotropic'].default_value=.55
    coords=nt.nodes.new('ShaderNodeTexCoord');coords.location=(-1200,0)
    scale=nt.nodes.new('ShaderNodeVectorMath');scale.operation='SCALE'
    scale.inputs['Scale'].default_value=8;scale.location=(-990,0)
    nt.links.new(coords.outputs['UV'],scale.inputs[0])
    for key,array,name in [('carbon',colors,'Base Color'),('bundle',normal,'Normal'),('weave',orm,'Roughness')]:
        tex=nt.nodes.new('ShaderNodeTexImage');tex.location=(-760,400-450*len(textures))
        tex.image=packed(key,array,key=='carbon')
        nt.links.new(scale.outputs['Vector'],tex.inputs['Vector'])
        result=tex.outputs['Color']
        if name=='Normal':
            nm=nt.nodes.new('ShaderNodeNormalMap');nm.location=(-390,-200)
            nt.links.new(result,nm.inputs['Color']);result=nm.outputs['Normal']
        if name=='Roughness':
            channel=nt.nodes.new('ShaderNodeSeparateColor');channel.location=(-390,-510)
            nt.links.new(result,channel.inputs[0]);result=channel.outputs['Green']
            # Blue holds resin variation above the dielectric twill. Metal is constant zero.
            coat=nt.nodes.new('ShaderNodeMath')
            coat.operation='MULTIPLY_ADD'
            coat.inputs[1].default_value=.12
            coat.inputs[2].default_value=.125
            coat.location=(-170,-650)
            nt.links.new(channel.outputs['Blue'],coat.inputs[0])
            nt.links.new(coat.outputs[0],bs.inputs['Coat Roughness'])
        nt.links.new(result,bs.inputs[name])
    return textures


def pack_twill(g,board,textures,view):
    mats={m['name']:i for i,m in enumerate(g['materials'])}
    def texture(name):
        data=textures[name]
        g['images'].append(dict(name='Me 1.2 '+name,bufferView=view(data),mimeType='image/png'))
        g['textures'].append(dict(source=len(g['images'])-1))
        return dict(index=len(g['textures'])-1,extensions={'KHR_texture_transform':{'scale':[8,8]}})
    mb=g['materials'][mats[board.name]]
    mb['normalTexture']=texture('bundle')
    mb['pbrMetallicRoughness'].update(baseColorTexture=texture('carbon'),metallicRoughnessTexture=texture('weave'),metallicFactor=0)
    mb['extensions']={'KHR_materials_clearcoat':dict(clearcoatFactor=.235,clearcoatRoughnessFactor=.32)}
    for extension in ['KHR_texture_transform','KHR_materials_clearcoat']:
        if extension not in g['extensionsUsed']:g['extensionsUsed'].append(extension)
