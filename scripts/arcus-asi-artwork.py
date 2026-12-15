"""Front ASI artwork trial. Original preview calibration and coloured arcs retained.
Original vector artwork, not a photographic instrument texture or verified limits.
"""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np
import math
R=Path(__file__).resolve().parents[1];S=4;N=1024
rng=np.random.default_rng(20261110)
y,x=np.mgrid[:N,:N];r=np.hypot(x-512,y-512)/512
# Very low-amplitude matte pigment; no painted highlights or shadows.
pigment=rng.normal(0,.52,(N,N))+1.1*(1-np.clip(r,0,1))
a=np.clip(np.array([17,18,18])+pigment[:,:,None],0,255).astype('uint8')
im=Image.fromarray(a).resize((N*S,N*S),Image.Resampling.BICUBIC);d=ImageDraw.Draw(im)
FONT='/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf';LEGEND='/System/Library/Fonts/Supplemental/Arial.ttf'
def point(a,r):
 a=math.radians(a);return((512+math.sin(a)*r)*S,(512-math.cos(a)*r)*S)
def tick(a,r0,r1,color=(223,225,217),width=3):d.line([point(a,r0),point(a,r1)],fill=color,width=round(width*S))
def text(xy,value,size,legend=False,color=(223,225,217)):
 d.text(tuple(q*S for q in xy),value,font=ImageFont.truetype(LEGEND if legend else FONT,round(size*S)),fill=color,anchor='mm',stroke_width=0)
d.ellipse(tuple(v*S for v in (38,38,986,986)),outline=(54,58,57),width=S)
for value in range(0,301,5):
 major=value%20==0;mid=value%10==0
 tick(-150+value,414 if major else 433 if mid else 445,466,width=4.5 if major else 2.7 if mid else 2.2)
 if major:text(tuple(v/S for v in point(-150+value,355)),str(value),53)
# Preserve the existing simulation's arc endpoints and marker angles exactly.
for lo,hi,color in [(75,200,(47,144,91)),(200,250,(221,192,47))]:
 radius=490
 d.arc(tuple(q*S for q in (512-radius,512-radius,512+radius,512+radius)),start=lo-240,end=hi-240,fill=color,width=15*S)
tick(100,407,496,(215,42,28),10)
p=point(-50,425);d.regular_polygon((p[0],p[1],19*S),3,rotation=50,fill=(230,205,70))
text((512,660),'km/h',38,True);text((512,729),'AIRSPEED',22,True)
im.resize((N,N),Image.Resampling.LANCZOS).save(R/'public/textures/aircraft/arcus-s/dial-asi-front-v2.png',optimize=True)
