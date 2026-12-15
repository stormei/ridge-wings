"""Fit authored v3 details to our own airframe, with no reference data transfer."""
import bpy,math
from mathutils import Vector
s=bpy.context.scene
hood=bpy.data.objects['V3 | swept upholstered instrument brow']
for v in hood.data.vertices:v.co.z-=.006
# Fit pouch panels to the actual elliptical section of our independently made shell.
body=[(.75,.231,.251,.58),(1.10,.282,.329,.605),(1.45,.307,.404,.64),(1.78,.31,.418,.65),(2.05,.296,.391,.65)]
def interp(y):
 i=next(i for i in range(len(body)-1) if body[i][0]<=y<=body[i+1][0]);a,b=body[i],body[i+1];t=(y-a[0])/(b[0]-a[0]);return [a[k]+(b[k]-a[k])*t for k in [1,2,3]]
for o in bpy.data.collections['D2C | Authored cockpit v3'].objects:
 if 'tailored side pouch' in o.name and o.type=='MESH':
  for v in o.data.vertices:
   rx,rz,cz=interp(v.co.y);sign=1 if v.co.x>=0 else -1;u=(v.co.y-1.4)/.34;vv=(v.co.z-.385)/.14;v.co.x=sign*(rx*math.sqrt(max(0,1-((v.co.z-cz)/rz)**2))-.024-.005*math.sin(math.pi*u)*math.sin(math.pi*vv))
 if 'pouch bound opening' in o.name and o.type=='CURVE':
  for spline in o.data.splines:
   for p in spline.points:
    x,y,z,w=p.co;rx,rz,cz=interp(y);p.co.x=(1 if x>=0 else -1)*(rx*math.sqrt(max(0,1-((z-cz)/rz)**2))-.024)
# Recess the spine behind the two radio faces instead of occluding them.
Y=1.096;levels=[(.386,Y-.004),(.39,Y-.004),(.46,Y-.016),(.53,Y-.030),(.543,Y-.031)]
for v in bpy.data.objects['V3 | shaped equipment spine'].data.vertices:
 z=v.co.z
 if z<=levels[0][0]:old=levels[0][1]
 elif z>=levels[-1][0]:old=levels[-1][1]
 else:
  i=next(i for i in range(len(levels)-1) if levels[i][0]<=z<=levels[i+1][0]);a,b=levels[i],levels[i+1];t=(z-a[0])/(b[0]-a[0]);old=a[1]+(b[1]-a[1])*t
 v.co.y+=Y-.024-old
bpy.context.view_layer.update()
bpy.data.objects['Canopy | original acrylic loft'].hide_render=False
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-original/authoring/discus2c-original.blend')
print('V3_FITTING_CORRECTIONS_SAVED')
