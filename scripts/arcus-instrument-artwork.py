"""Same-size, supersampled dial artwork. Original authored scale/arc calibration retained.

No aircraft operating limits are claimed: coloured bands reproduce the existing
preview instrument, pending a verified Arcus instrument/flight manual calibration.
"""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import math
import numpy as np

ROOT=Path(__file__).resolve().parents[1]/'public/textures/aircraft/arcus-s'
S=3
FONT='/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf'
LEGEND='/System/Library/Fonts/Supplemental/Arial Narrow.ttf'
def render(kind):
 rng=np.random.default_rng(20261109)
 grain=rng.normal(0,.45,(1024,1024,1))
 base=np.uint8(np.clip(np.array([15,18,19])+grain,0,255))
 im=Image.fromarray(base).resize((1024*S,1024*S),Image.Resampling.BICUBIC);d=ImageDraw.Draw(im)
 def label(xy,text,size,fill=(225,226,214),legend=False):
  d.text(tuple(v*S for v in xy),text,font=ImageFont.truetype(LEGEND if legend else FONT,size*S),fill=fill,anchor='mm')
 def pt(a,r):
  a=math.radians(a);return ((512+math.sin(a)*r)*S,(512-math.cos(a)*r)*S)
 def tick(a,r0,r1,color=(234,236,220),width=3):d.line([pt(a,r0),pt(a,r1)],fill=color,width=width*S)
 d.ellipse(tuple(v*S for v in (38,38,986,986)),outline=(70,75,72),width=2*S)
 if kind=='asi':
  for v in range(0,301,5):
   tick(-150+v,414 if v%20==0 else 440,466,width=6 if v%20==0 else 3)
   if v%20==0:label(tuple(v/S for v in pt(-150+v,355)),str(v),55)
  for lo,hi,col in [(75,200,(47,144,91)),(200,250,(221,192,47))]:
   for v in range(lo,hi):tick(-150+v,475,490,col,8)
  tick(100,407,496,(215,42,28),10)
  p=pt(-50,425);d.regular_polygon((p[0],p[1],19*S),3,rotation=50,fill=(230,205,70))
  label((512,660),'km/h',42);label((512,729),'AIRSPEED',25,legend=True)
 elif kind=='alt':
  for i in range(100):
   tick(i*3.6,407 if i%10==0 else 440,469,width=7 if i%10==0 else 3)
   if i%10==0:label(tuple(v/S for v in pt(i*3.6,346)),str(i//10),72)
  label((512,370),'ALTITUDE',28,legend=True);label((512,620),'metres',31,legend=True)
  d.rounded_rectangle(tuple(v*S for v in (658,484,869,563)),7*S,fill=(4,5,5),outline=(108,108,98),width=3*S)
  label((764,525),'1013',35);label((512,730),'1 TURN = 1000 m',24,legend=True)
 elif kind in ['vario','evario']:
  for v in range(-50,51):
   tick(v*3,405 if v%10==0 else 441,466,width=6 if v%10==0 else 3)
   if v%10==0:label(tuple(v/S for v in pt(v*3,348)),str(abs(v)//10),65)
  label((512,640),'m/s',40);label((512,704),'TOTAL ENERGY',24,legend=True)
  if kind=='evario':
   # Cleared at runtime by the live instrument painter; no demonstration data.
   d.rounded_rectangle(tuple(v*S for v in (320,430,704,590)),12*S,fill=(25,40,34),outline=(78,87,77),width=3*S)
 elif kind=='compass':
  d.rounded_rectangle(tuple(v*S for v in (160,303,864,690)),20*S,fill=(8,13,14),outline=(60,68,63),width=3*S)
  label((512,765),'MAGNETIC COMPASS',23,legend=True)
 elif kind=='radio':
  d.rounded_rectangle(tuple(v*S for v in (185,275,839,745)),18*S,fill=(40,49,32),outline=(80,90,68),width=3*S)
  label((512,825),'VHF TRANSCEIVER',23,legend=True)
 elif kind=='nav':
  d.rectangle(tuple(v*S for v in (200,200,823,823)),fill=(12,18,19),outline=(68,76,69),width=2*S)
  label((512,888),'FLIGHT COMPUTER',22,legend=True)
 im.resize((1024,1024),Image.Resampling.LANCZOS).save(ROOT/f'dial-{kind}-v1.png',optimize=True)
for kind in ['asi','alt','vario','evario','compass','radio','nav']:render(kind)

# Preserve the PBR19 placard atlas cells, wording and UV layout. Redraw the
# printed legends with the same instrument-family typography, at the same size.
signs=Image.new('RGB',(2048*S,1024*S),(22,26,29));d=ImageDraw.Draw(signs)
rows=[['BEFORE TAKE-OFF','HARNESS  |  CANOPY  |  CONTROLS','AIRBRAKES  |  TRIM  |  FLAPS'],['CONTROLS FREE'],['CHECK INSTRUMENTS'],['PEDALS  |  ADJUST']]
for i,lines in enumerate(rows):
 y=i*256;d.rounded_rectangle(tuple(v*S for v in (10,y+8,2038,y+248)),12*S,outline=(162,169,160),width=3*S)
 for j,line in enumerate(lines):
  size=(62 if j==0 else 54) if len(lines)>1 else 94
  f=ImageFont.truetype(FONT if j==0 else LEGEND,size*S)
  yy=y+(55+j*70 if len(lines)>1 else 127)
  d.text((1024*S,yy*S),line,font=f,fill=(222,226,214),anchor='mm')
signs.resize((2048,1024),Image.Resampling.LANCZOS).save(ROOT/'cockpit-signs-v1.png',optimize=True)
