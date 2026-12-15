"""Original matte analogue dial artwork matching the front ASI family.
Retain the existing preview units, angle mappings and LCD/QNH artwork regions.
"""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np
import math
ROOT=Path(__file__).resolve().parents[1]/'public/textures/aircraft/arcus-s';S=4;N=1024
FONT='/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf';LEGEND='/System/Library/Fonts/Supplemental/Arial.ttf'
def render(kind):
 rng=np.random.default_rng(20261110);y,x=np.mgrid[:N,:N];r=np.hypot(x-512,y-512)/512
 pigment=rng.normal(0,.52,(N,N))+1.1*(1-np.clip(r,0,1));a=np.clip(np.array([17,18,18])+pigment[:,:,None],0,255).astype('uint8')
 im=Image.fromarray(a).resize((N*S,N*S),Image.Resampling.BICUBIC);d=ImageDraw.Draw(im)
 def point(angle,radius):
  angle=math.radians(angle);return((512+math.sin(angle)*radius)*S,(512-math.cos(angle)*radius)*S)
 def tick(angle,r0,r1,width):d.line([point(angle,r0),point(angle,r1)],fill=(223,225,217),width=round(width*S))
 def text(xy,value,size,legend=False):d.text(tuple(q*S for q in xy),value,font=ImageFont.truetype(LEGEND if legend else FONT,round(size*S)),fill=(223,225,217),anchor='mm')
 d.ellipse(tuple(v*S for v in (38,38,986,986)),outline=(54,58,57),width=S)
 if kind=='alt':
  for i in range(100):
   major=i%10==0;mid=i%5==0
   tick(i*3.6,414 if major else 433 if mid else 445,466,4.5 if major else 2.7 if mid else 2.2)
   if major:text(tuple(v/S for v in point(i*3.6,355)),str(i//10),62)
  text((512,370),'ALTITUDE',23,True);text((512,620),'metres',29,True)
  d.rounded_rectangle(tuple(v*S for v in (658,484,869,563)),7*S,fill=(4,5,5),outline=(92,96,91),width=2*S)
  text((764,525),'1013',35);text((512,730),'1 TURN = 1000 m',22,True)
 else:
  for v in range(-50,51):
   major=v%10==0;mid=v%5==0
   tick(v*3,414 if major else 433 if mid else 445,466,4.5 if major else 2.7 if mid else 2.2)
   if major:text(tuple(q/S for q in point(v*3,355)),str(abs(v)//10),56)
  text((512,640),'m/s',38,True);text((512,704),'TOTAL ENERGY',22,True)
  if kind=='evario':
   # Preserve the existing live LCD footprint and clearing contract.
   d.rounded_rectangle(tuple(v*S for v in (320,430,704,590)),12*S,fill=(25,40,34),outline=(78,87,77),width=3*S)
 im.resize((N,N),Image.Resampling.LANCZOS).save(ROOT/f'dial-{kind}-v2.png',optimize=True)
for kind in ['alt','vario','evario']:render(kind)
