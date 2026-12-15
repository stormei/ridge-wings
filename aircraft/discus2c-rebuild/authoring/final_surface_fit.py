import bpy,bmesh,math
def interp(tab,x):
 if x<=tab[0][0]:return tab[0][1:]
 if x>=tab[-1][0]:return tab[-1][1:]
 i=next(i for i in range(len(tab)-1) if tab[i][0]<=x<=tab[i+1][0]);a,b=tab[i],tab[i+1];u=(x-a[0])/(b[0]-a[0]);out=[]
 for k in range(1,len(a)):
  lo=tab[max(0,i-1)];hi=tab[min(len(tab)-1,i+2)];ma=(b[k]-lo[k])/(b[0]-lo[0]);mb=(hi[k]-a[k])/(hi[0]-a[0]);h=b[0]-a[0];out.append((2*u**3-3*u*u+1)*a[k]+(u**3-2*u*u+u)*h*ma+(-2*u**3+3*u*u)*b[k]+(u**3-u*u)*h*mb)
 return out
body=[(-1.98,.002,.005,.005,-.16),(-1.93,.05,.045,.045,-.16),(-1.8,.126,.10,.10,-.15),(-1.6,.223,.16,.20,-.125),(-1.35,.292,.23,.28,-.09),(-1.05,.337,.29,.34,-.04),(-.7,.354,.33,.405,-.015),(-.35,.355,.35,.425,-.012),(-.05,.335,.345,.405,-.012),(.25,.305,.31,.345,-.01),(.6,.255,.25,.27,.01),(1.05,.202,.19,.21,.025),(1.6,.151,.137,.145,.025),(2.3,.102,.09,.097,.02),(3.0,.073,.068,.069,.014),(3.6,.062,.06,.058,.01),(4.15,.054,.055,.052,.008),(4.6,.04,.041,.04,.01),(4.80,.002,.005,.005,.01)]
# Surface-normal correction for open lofts: orient top faces toward the cockpit / exterior.
for name in ['RB | Canopy acrylic surface','RB | Fitted cockpit tub and footwell','RB | Continuous reclining cushion','RB | Shaped seat composite backing','RB | Full-depth moulded glare shield']:
 o=bpy.data.objects[name]
 if sum(p.normal.z*p.area for p in o.data.polygons)<0:
  bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.reverse_faces(bm,faces=list(bm.faces));bm.to_mesh(o.data);bm.free();o.data.update()
# Fit soft outer padding inside the independently authored elliptical hull.
clamped=0
for name in ['RB | Left fitted side bolster','RB | Right fitted side bolster']:
 o=bpy.data.objects[name]
 for v in o.data.vertices:
  x,y,z=v.co;w,low,up,cz=interp(body,y);r=up if z>=cz else low;t=(z-cz)/r
  bound=max(0,w*math.sqrt(max(0,1-t*t))-.008)
  if abs(x)>bound:v.co.x=math.copysign(bound,x);clamped+=1
print('PADDING_CLEARANCE_FIT',clamped)
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/authoring/discus2c-rebuilt.blend')
