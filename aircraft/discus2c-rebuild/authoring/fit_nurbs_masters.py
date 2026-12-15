"""Fair the existing authored analytic exterior into cubic tensor-product NURBS masters.
The controls are fitted from our reconstruction, not imported mesh vertex buffers.
"""
from pathlib import Path
import ast,json,math,time
import numpy as np
base=Path('aircraft/discus2c-rebuild');P=json.loads((base/'exterior-reference-fit/fitted-parameters.json').read_text());C=json.loads((base/'exterior-reference-fit/profile-corrections.json').read_text())
source=(base/'authoring/refit_exterior_surfaces.py').read_text();tree=ast.parse(source);names={'interp','linear','opening','hp','cst','wing_data','wp','naca','fin_point','tailpoint'};module=ast.Module(body=[n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name in names],type_ignores=[]);env={'math':math,'P':P,'C':C,'A':P['canopy'][0][0],'B':P['canopy'][-1][0]};exec(compile(module,'authored_surface_functions','exec'),env);env['peak']=env['naca'](.30)

def knots(n):return np.r_[np.zeros(4),np.arange(1,n-3)/(n-3),np.ones(4)]
def basis(t,n):
 k=knots(n);t=np.asarray(t);B=np.zeros((len(t),n+3))
 for i in range(n+3):B[:,i]=(t>=k[i])&(t<k[i+1])
 for p in range(1,4):
  M=np.zeros((len(t),n+3-p))
  for i in range(n+3-p):
   if k[i+p]>k[i]:M[:,i]+=(t-k[i])/(k[i+p]-k[i])*B[:,i]
   if k[i+p+1]>k[i+1]:M[:,i]+=(k[i+p+1]-t)/(k[i+p+1]-k[i+1])*B[:,i+1]
  B=M
 B[t==1,:]=0;B[t==1,-1]=1;return B

def fitter(ts,n,lam):
 B=basis(ts,n);weights=np.ones(len(ts));weights[[0,-1]]=1e5;D2=np.diff(np.eye(n),n=2,axis=0);D3=np.diff(np.eye(n),n=3,axis=0);penalty=lam*(D2.T@D2+5*D3.T@D3)
 return np.linalg.solve(B.T@(weights[:,None]*B)+penalty+1e-12*np.eye(n),B.T*weights)

def surface(name,func,nu,nv,mu,mv,lu,lv,kind):
 u=np.linspace(0,1,mu);v=np.linspace(0,1,mv);Q=np.asarray([[func(a,b) for a in u] for b in v]);Ru=fitter(u,nu,lu);Rv=fitter(v,nv,lv);controls=np.einsum('av,vuc,bu->abc',Rv,Q,Ru,optimize=True)
 if kind.startswith('wing'):
  # Matching leading edge positions and vertical section tangents will be reconciled across both masters below.
  controls[:,1,:2]=controls[:,0,:2]
 if kind.startswith('tail'):
  controls[1,:,1:]=controls[0,:,1:]
 if kind=='body':
  for row in controls:
   if abs(row[0,0])<.0001:row[0,0]=0;row[1,1:]=row[0,1:];row[2,0]=3*row[1,0]
   if abs(row[-1,0])<.0001:row[-1,0]=0;row[-2,1:]=row[-1,1:];row[-3,0]=3*row[-2,0]
 prediction=np.einsum('va,abc,ub->vuc',basis(v,nv),controls,basis(u,nu),optimize=True);delta=np.linalg.norm(prediction-Q,axis=-1)
 # Curvature variation along physical sample tracks before and after fairing.
 before=np.diff(Q,n=3,axis=0);after=np.diff(prediction,n=3,axis=0);jerk_before=float(np.mean(before**2));jerk_after=float(np.mean(after**2))
 out={'name':name,'nu':nu,'nv':nv,'degree':3,'controls':controls.round(10).tolist(),'fit':{'rms_mm':float(np.sqrt(np.mean(delta**2))*1000),'p95_mm':float(np.quantile(delta,.95)*1000),'max_mm':float(delta.max()*1000),'third_difference_energy_ratio':jerk_after/jerk_before if jerk_before else 0},'kind':kind}
 print(name,out['fit'],flush=True);return out
# A shared, continuous positive-X hull sheet includes the cockpit and wheel opening boundaries.
y0=P['body'][0][0];y1=P['body'][-1][0]
# Fair the base fuselage envelope independently of wing-attachment and wheel-well openings.
# Those openings contaminated the preceding radial section fit with internal mesh features.
fairbody=[]
rootwidth=[[-.20,.3560],[-.10,.3565],[0,.355],[.1,.349],[.2,.341],[.3,.331],[.4,.318],[.5,.304],[.65,.283],[.8,.260],[1.,.2312819]]
for row in P['body']:
 y,w,lo,hi,cz,nlo,nup=row
 if -.20<=y<=1.:w=env['interp'](rootwidth,y)[0]
 if -.1<y<.5:lo=-.3887303+(y+.1)/.6*(-.3262679+.3887303)
 if y>=3.9:
  tail={3.9:(-.085,.09),4.1:(-.080,.085),4.3:(-.076,.077),4.46:(-.060,.060),4.53:(-.036,.040),4.56:(-.003,.007)}
  if y in tail:lo,hi=tail[y]
 fairbody.append([y,w,lo,hi])
def fairpoint(y,a):
 w,lo,hi=env['interp'](fairbody,y);center=(lo+hi)/2;r=(hi-lo)/2;return (w*math.sin(a),y,center+r*math.cos(a))
def opening_angle(y):
 t=max(0,min(1,(y-env['A'])/(env['B']-env['A'])))
 return 1.525*(1-math.exp(-16*t))**.7*(1-math.exp(-25*(1-t)))**1.1 if 0<t<1 else 0

def body(u,v):
 y=y0+(y1-y0)*v
 return fairpoint(y,math.pi*u)
masters={};masters['body']=surface('NURBS | Fuselage side master',body,48,140,120,680,.12,1.2,'body')
# Arc-length span parameter allocates controls through the curved winglet rather than compressing them in X.
xx=np.unique(np.r_[np.linspace(.25,8.8,700),np.linspace(8.8,8.9053,350)]);quarter=np.asarray([env['wp'](float(x),.25,True) for x in xx]);arc=np.r_[0,np.cumsum(np.linalg.norm(np.diff(quarter,axis=0),axis=1))];arc/=arc[-1]
span_map=np.c_[arc,xx].tolist()
def wing_point(u,v,top):
 x=float(np.interp(v,arc,xx));fraction=(1-math.cos(math.pi*u))/2
 p=list(env['wp'](x,fraction,top))
 if v>.999999:
  p[0]=8.90540123
 return p
for top,key in [(True,'wing_upper'),(False,'wing_lower')]:masters[key]=surface('NURBS | '+key,lambda u,v:wing_point(u,v,top),48,192,120,512,.025,.10,key)
# One shared leading-edge control curve and matching tangent planes.
a=np.asarray(masters['wing_upper']['controls']);b=np.asarray(masters['wing_lower']['controls']);edge=(a[:,0,:]+b[:,0,:])/2;a[:,0,:]=edge;b[:,0,:]=edge;a[:,1,:2]=edge[:,:2];b[:,1,:2]=edge[:,:2];radius=(abs(a[:,1,2]-edge[:,2])+abs(b[:,1,2]-edge[:,2]))/2;a[:,1,2]=edge[:,2]+radius;b[:,1,2]=edge[:,2]-radius;a[:,2,2]=3*a[:,1,2]-2*edge[:,2];b[:,2,2]=3*b[:,1,2]-2*edge[:,2];yy=(a[:,2,1]+b[:,2,1])/2;a[:,2,1]=yy;b[:,2,1]=yy;masters['wing_upper']['controls']=a.tolist();masters['wing_lower']['controls']=b.tolist()
for top,key in [(True,'tail_upper'),(False,'tail_lower')]:
 masters[key]=surface('NURBS | '+key,lambda u,v:env['tailpoint'](1.258738*v,(1-math.cos(math.pi*u))/2,1 if top else -1),40,48,100,160,.04,.20,key)
a=np.asarray(masters['tail_upper']['controls']);b=np.asarray(masters['tail_lower']['controls']);edge=(a[:,0,:]+b[:,0,:])/2;a[:,0,:]=edge;b[:,0,:]=edge;a[:,1,:2]=edge[:,:2];b[:,1,:2]=edge[:,:2];radius=(abs(a[:,1,2]-edge[:,2])+abs(b[:,1,2]-edge[:,2]))/2;a[:,1,2]=edge[:,2]+radius;b[:,1,2]=edge[:,2]-radius;a[:,2,2]=3*a[:,1,2]-2*edge[:,2];b[:,2,2]=3*b[:,1,2]-2*edge[:,2];yy=(a[:,2,1]+b[:,2,1])/2;a[:,2,1]=yy;b[:,2,1]=yy;masters['tail_upper']['controls']=a.tolist();masters['tail_lower']['controls']=b.tolist()
masters['fin']=surface('NURBS | Fin and rudder side master',lambda u,v:env['fin_point'](.055+(1.24469-.055)*v,(1-math.cos(math.pi*u))/2,1),40,96,100,300,.03,.20,'fin')
A=env['A'];B=env['B'];masters['canopy']=surface('NURBS | Canopy arch master',lambda u,v:fairpoint(A+(B-A)*v,opening_angle(A+(B-A)*v)*(2*u-1)),40,96,96,300,.08,.25,'canopy')
payload={'method':'Fair base-hull envelope excludes attachment/well artifacts; cubic clamped tensor-product NURBS with rational weights 1; least-squares fitting with second/third-difference fairing penalties. New render skins evaluated from shared master positions and derivatives.','body_y':[y0,y1],'canopy_y':[A,B],'span_map':span_map,'masters':masters,'span_m':17.81080246}
(base/'nurbs/master-control-nets.json').write_text(json.dumps(payload,separators=(',',':'))+'\n');(base/'nurbs/fit-audit.json').write_text(json.dumps({k:v['fit'] for k,v in masters.items()},indent=2)+'\n');print('NURBS_MASTERS_FITTED',flush=True)

# Native geometry-data import path for Blender MCP: a control lattice point cloud, not executable text.
points=[];metadata={'method':payload['method'],'body_y':payload['body_y'],'canopy_y':payload['canopy_y'],'span_m':payload['span_m'],'span_map':np.c_[np.linspace(0,1,513),np.interp(np.linspace(0,1,513),arc,xx)].tolist(),'masters':{}}
for key,m in masters.items():
 offset=len(points);cp=np.asarray(m['controls']).reshape(-1,3);points.extend(cp.tolist());metadata['masters'][key]={k:v for k,v in m.items() if k!='controls'};metadata['masters'][key]['offset']=offset;metadata['masters'][key]['count']=len(cp)
ply='ply\nformat ascii 1.0\nelement vertex '+str(len(points))+'\nproperty double x\nproperty double y\nproperty double z\nend_header\n'+'\n'.join(' '.join(format(v,'.12g') for v in point) for point in points)+'\n'
(base/'nurbs/master-control-lattice.ply').write_text(ply);(base/'nurbs/master-metadata.json').write_text(json.dumps(metadata,separators=(',',':'))+'\n');print('NATIVE_CONTROL_LATTICE_READY',len(points),flush=True)
