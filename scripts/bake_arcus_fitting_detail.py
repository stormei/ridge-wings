"""Author a shared packed material-detail atlas; no mesh/source asset writes.
Blender --background --python scripts/bake_arcus_fitting_detail.py
RG: tangent normal XY, B: linear roughness, A: mild albedo variation.
All relief scales are visual estimates for clean, used materials, not factory data.
"""
from pathlib import Path
import bpy, numpy as np, json
root=Path(__file__).resolve().parents[1];out=root/'public/textures/aircraft/arcus-s';out.mkdir(parents=True,exist_ok=True)
n=112;rng=np.random.default_rng(252641)
def noise(sx,sy):
    f=np.fft.fftfreq(n);a=rng.normal(size=(n,n))
    v=np.fft.ifft2(np.fft.fft2(a)*np.exp(-(f[None,:]**2*sx+f[:,None]**2*sy))).real
    return v/max(v.std(),1e-8)
# Extruded elastomer, fine satin metal, painted frame, protective seam tape.
recipes=[(.000012,.76,110,25),(.0000015,.29,18,400),(.000003,.26,65,65),(.000006,.34,35,100)]
atlas=np.zeros((256,256,4),dtype=np.float32)
for tile,(height,rough,sx,sy) in enumerate(recipes):
    field=noise(sx,sy);broad=noise(1600,1600)
    h=field*height
    # Sparse fine polishing marks on metal, with periodic wrapping at tile edges.
    if tile==1:
        for _ in range(16):
            x,y=rng.uniform(0,n,2);length=rng.uniform(5,22);yy,xx=np.mgrid[:n,:n]
            dx=(xx-x+n/2)%n-n/2;dy=(yy-y+n/2)%n-n/2
            h-=.000001*np.exp(-dx*dx/.8-dy*dy/(length*length))
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))/(.04/n*2)
    dy=(np.roll(h,-1,0)-np.roll(h,1,0))/(.04/n*2)
    packed=np.stack((np.clip(.5-dx*.5,0,1),np.clip(.5-dy*.5,0,1),np.clip(rough+field*.012+broad*.018,.12,.90),np.clip(.5+broad*.06,.25,.75)),axis=-1)
    # 8px gutters prevent neighbours bleeding into a repeated tile's mip chain.
    inset=112;packed=packed[:inset,:inset]
    padded=np.pad(packed,((8,8),(8,8),(0,0)),mode='wrap')
    x=(tile%2)*128;y=(tile//2)*128;atlas[y:y+128,x:x+128]=padded
im=bpy.data.images.new('arcus-fitting-detail',width=256,height=256,alpha=True,float_buffer=False)
im.colorspace_settings.name='Non-Color';im.pixels.foreach_set(atlas.ravel());im.filepath_raw=str(out/'fitting-detail.png');im.file_format='PNG';im.save();bpy.data.images.remove(im)
(root/'reports/arcus-fitting-detail-assets.json').write_text(json.dumps({'size':[256,256],'channels':{'RG':'tangent normal XY','B':'linear roughness','A':'subtle albedo variation'},'tiles':['extruded rubber','satin metal','painted frame','seam tape'],'tileRepeatM':.04,'trianglesAdded':0,'sourceAssetsChanged':False,'relief':'visual estimates, not measured Arcus coating data'},indent=2))
