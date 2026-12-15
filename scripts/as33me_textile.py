"""Deterministic small PBR swatches: woven cloth, not large embossed wrinkles."""
import math,random,struct,zlib

def png(path,width,height,rgb):
    def chunk(kind,data):return struct.pack('!I',len(data))+kind+data+struct.pack('!I',zlib.crc32(kind+data)&0xffffffff)
    rows=b''.join(b'\0'+bytes(rgb[y*width*3:(y+1)*width*3]) for y in range(height))
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!2I5B',width,height,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(rows))+chunk(b'IEND',b''))

def build_textile(bpy,work,material,base,webbing=False):
    size=256;random.seed(336 if not webbing else 337);colour=[];rough=[];height=[]
    grids=[[[random.uniform(-1,1) for x in range(n)] for y in range(n)] for n in [4,8]]
    def grain(x,y,grid):
        n=len(grid);u=x/size*n;v=y/size*n;i=int(u);j=int(v);a=u-i;b=v-j;a=a*a*(3-2*a);b=b*b*(3-2*b)
        return (grid[j%n][i%n]*(1-a)+grid[j%n][(i+1)%n]*a)*(1-b)+(grid[(j+1)%n][i%n]*(1-a)+grid[(j+1)%n][(i+1)%n]*a)*b
    for y in range(size):
        for x in range(size):
            warp=(.5+.5*math.cos(x*math.pi/8))**.6
            weft=(.5+.5*math.cos(y*math.pi/8))**.6
            crossing=((x//16+y//16)%4)<2
            h=(warp if crossing else weft)*.75+(weft if crossing else warp)*.25
            if webbing:h=.85*warp+.15*weft
            noise=random.uniform(-1,1);height.append(h*.85+noise*.07)
            mottling=.045*grain(x,y,grids[0])+.022*grain(x,y,grids[1])
            variation=1+.085*(h-.5)+.015*noise+mottling if webbing else 1+.008*noise+mottling
            for c in base:
                linear=max(0,min(1,c*variation));srgb=12.92*linear if linear<=.0031308 else 1.055*linear**(1/2.4)-.055
                colour.append(round(srgb*255))
            r=round(255*(.90+.035*(1-h)+.01*noise+mottling*.15));rough.extend([r,r,r])
    normal=[]
    for y in range(size):
        for x in range(size):
            dx=height[y*size+(x+1)%size]-height[y*size+(x-1)%size]
            dy=height[((y+1)%size)*size+x]-height[((y-1)%size)*size+x]
            normal.extend([round(128-dx*38),round(128-dy*38),255])
    nodes=material.node_tree.nodes;p=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    # Replace the preview-only normal with the authored, metrically tiled set.
    for link in list(material.node_tree.links):
        if link.to_node==p and link.to_socket.name in ['Base Color','Normal','Roughness']:material.node_tree.links.remove(link)
    key='restraint' if webbing else 'seat';paths=[]
    for label,pixels,socket in [('colour',colour,'Base Color'),('roughness',rough,'Roughness'),('normal',normal,'Normal')]:
        path=work/(key+'-'+label+'.png');png(path,size,size,pixels);paths.append(path.name)
        image=bpy.data.images.load(str(path),check_existing=False)
        if label!='colour':image.colorspace_settings.name='Non-Color'
        image.pack();tex=nodes.new('ShaderNodeTexImage');tex.image=image
        if label=='normal':
            decode=nodes.new('ShaderNodeNormalMap');decode.inputs['Strength'].default_value=.32
            material.node_tree.links.new(tex.outputs['Color'],decode.inputs['Color']);material.node_tree.links.new(decode.outputs['Normal'],p.inputs[socket])
        else:
            if label=='colour' and not webbing:
                # Broad fibre colour variation, independent of the sub-mm yarn normals.
                uv=nodes.new('ShaderNodeTexCoord');mapping=nodes.new('ShaderNodeMapping')
                mapping.inputs['Scale'].default_value=(.12,.12,1)
                material.node_tree.links.new(uv.outputs['UV'],mapping.inputs['Vector'])
                material.node_tree.links.new(mapping.outputs['Vector'],tex.inputs['Vector'])
            material.node_tree.links.new(tex.outputs['Color'],p.inputs[socket])
    return paths
