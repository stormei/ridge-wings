// One connected base for each clump. Avoid textured planes: the limbs,
// rolled leaves and chipped rims have a silhouette from either side.
import {groundGeometry} from '../airfield/ground.js';

function shape(bark=false){
 const p=[],colors=[],uv=[],indices=[];
 function vertex(x,y,z,r,g,b){
  p.push(x,y,z);
  colors.push(r,g,b);
  if(bark)uv.push(.4+.15*x,.52+.71*z-.34*y);
  else uv.push(.5+.34*x+.13*y,.5+.34*z-.21*y);
  return p.length/3-1;
 }
 function quad(a,b,c,d){indices.push(a,b,c,a,c,d);}
 function finish(){return groundGeometry(p,{colors,uv,indices});}
 return {vertex,quad,indices,finish};
}

// Three uneven rings. The dark footing sits below the surface and the
// shoulder picks up the scanned aggregate, with a lichen stain on one side.
export function cobble(){
 const {vertex,quad,indices,finish}=shape();
 const top=vertex(.16,.94,-.12,.21,.19,.16);
 for(let j=0;j<3;j++)for(let i=0;i<7;i++){
  const a=i*2*Math.PI/7+.09*j;
  const r=[.79,1,.65][j]*(1+.13*Math.sin(i*7.2+j));
  const y=[-.36,.12,.68][j]+.11*Math.cos(i*3.53+j);
  const v=[.009,.071,.205][j]*(.79+.29*Math.sin(i*8+j)),m=i===1||i===2?.65:1;
  vertex(r*Math.cos(a)+.22*y,y,r*Math.sin(a),v*m,v*.96,v*.9*m);
 }
 for(let i=0;i<7;i++){
  const a=i+1,b=1+(i+1)%7;
  quad(a,a+7,b+7,b);
  quad(a+7,a+14,b+14,b+7);
  indices.push(top,b+14,a+14);
 }
 return finish();
}

// Bent, tapering trunk with a broken fork, bark strips and exposed
// heartwood. Instance X sets half-length, Y and Z set the log radius.
export function deadfall(fractured=false){
 const {vertex,quad,indices,finish}=shape(true);
 function limb(rings,n){
  let previous;
  for(const [x,y,z,r] of rings){
   const start=vertex(x,y,z,.59,.38,.15);
   for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n;
    const v=(.28+.235*Math.sin(a))*(i%3===0?.32:1)*(.77+.21*Math.cos(x*6+i));
    if(fractured){
     // Correlated bark ribs run along the limb, broken at the torn ends.
     // Vary the cut plane across the ring to leave splinters of sapwood.
     const cut=previous===undefined?-1:x===rings.at(-1)[0]?1:0;
     const rib=r*(1+.13*Math.cos(3*a+.41*x));
     const splinter=cut*r*(.076*Math.sin(a+.8)+.04*Math.cos(3*a));
     const peeled=i===2&&x>0;
     const moss=i===1&&x<0;
     const l=peeled?.48:v;
     vertex(x+splinter,y+rib*Math.sin(a),z+rib*Math.cos(a),
      l*(peeled?.98:moss?.48:.63),l*(peeled?.65:moss?.58:.42),l*(moss?.18:.29));
    }else vertex(x+Math.cos(5*a)*.011*r,y+r*Math.sin(a),z+r*Math.cos(a),.63*v,.42*v,.29*v);
   }
   for(let i=0;i<n;i++){
    const a=start+1+i,b=start+1+(i+1)%n;
    if(previous===undefined)indices.push(start,a,b);
    else quad(a-n-1,a,b,b-n-1);
    if(x===rings.at(-1)[0])indices.push(start,b,a);
   }
   previous=start;
  }
 }
 limb([[-1,.52,0,1],[-.28,.65,.22,.83],[.44,.41,-.28,.69],[1,.64,-.45,.42]],7);
 limb([[-.24,.65,.15,.42],[-.01,1.54,1.24,.24],[.31,1.8,1.75,.1]],5);
 limb([[.2,.62,-.18,.27],[.33,1.84,-1.1,.09]],4);
 return finish();
}

// Three offset growth centres instead of an isolated radial rosette. The
// same tuft stretches into a mat in the mown strip or stands up in rough
// margins. Bent blades have a dark sheath, a lit shoulder and a dry tip.
// Vary the side of the fold so the canopy has depth at grazing angles.
export function sward(){
 const {vertex,indices,finish}=shape();
 let i=0;
 for(const [x,z,size,count] of [[-.29,-.18,.89,7],[.38,-.19,.67,5],[.06,.37,1,7]]){
  for(let j=0;j<count;j++,i++){
   const a=2.39996*i+.33*Math.sin(i*3.1),c=Math.cos(a),s=Math.sin(a);
   const mature=(j+.5)/count,straw=i%5===1;
   const reach=size*(.19+.61*mature),height=size*(.85-.35*mature+.1*Math.cos(i*9));
   const w=.042+.043*mature,lean=.093*Math.sin(i*13);
   const root=vertex(x+.06*c,-.13,z+.06*s,.018,.023,.006);
   const l=vertex(x+.48*reach*c-w*s,height*.83,z+.48*reach*s+w*c,
    straw?.21:.083,straw?.16:.13,straw?.054:.023);
   const r=vertex(x+.51*reach*c+w*s,height*.66,z+.51*reach*s-w*c,
    straw?.12:.036,straw?.086:.065,straw?.024:.009);
   const tip=vertex(x+reach*c-lean*s,height*(1.21-.72*mature*mature),z+reach*s+lean*c,
    straw?.37:.163,straw?.28:.206,straw?.098:.048);
   indices.push(root,l,r,l,tip,r);
  }
  // A narrow, leaning culm with a tapered panicle. Its width follows the
  // azimuth rather than a single global direction shared by all spikes.
  const c=Math.cos(i*1.4),s=Math.sin(i*1.4),h=size*(1.1+.08*c);
  const root=vertex(x,-.08,z,.047,.061,.009);
  const l=vertex(x+.21*c-.016*s,h*.72,z+.21*s+.016*c,.28,.24,.063);
  const r=vertex(x+.21*c+.016*s,h*.72,z+.21*s-.016*c,.22,.2,.05);
  const ear=vertex(x+.31*c-.044*s,.86*h,z+.31*s+.044*c,.48,.35,.122);
  const awn=vertex(x+.46*c,h,z+.46*s,.69,.53,.22);
  indices.push(root,l,r,l,ear,r,r,ear,awn);
 }
 return finish();
}

// Folded lance-shaped leaves and ochre seed spikes. Stagger blade tips
// through a golden-angle spiral, with the older leaves bent outwards.
export function clump(){
 const {vertex,indices,finish}=shape();
 for(let i=0;i<17;i++){
  const a=i*2.39996,s=Math.sin(a),c=Math.cos(a),r=.28+.69*i/17;
  const h=.96-r*.61+.12*Math.sin(9*i),w=.061+.05*r;
  const root=vertex(.15*c,-.13,.15*s,.028,.034,.009);
  const tip=vertex(r*c,h,r*s,.126,.176,.045);
  const centre=vertex(c*r*.54,h*.82,s*r*.54,.051,.099,.012);
  const l=vertex(c*r*.55-w*s,h*.74,s*r*.55+w*c,.047,.082,.009);
  const b=vertex(c*r*.55+w*s,h*.74,s*r*.55-w*c,.084,.116,.02);
  indices.push(root,l,centre,l,tip,centre,root,centre,b,centre,tip,b);
 }
 for(let i=0;i<5;i++){
  const a=i*2.4,c=Math.cos(a),s=Math.sin(a),h=.9+.18*Math.sin(7*i);
  const base=vertex(.08*c,0,.08*s,.064,.087,.012);
  const l=vertex(.32*c,h*.78,.32*s,.29,.28,.068);
  const r=vertex(.32*c+.027,h*.78,.32*s+.023,.29,.28,.068);
  const mid=vertex(.39*c-.022,h*.91,.39*s+.035,.61,.5,.21);
  const tip=vertex(.49*c,h,.49*s,.75,.59,.27);
  indices.push(base,l,r,l,mid,r,r,mid,tip);
 }
 return finish();
}

// Six crowns of rolled grass. Each shares its buried root across the
// leaves and flowering stem. Give the outer blades a lower, drooping tip
// and twist the long edge between base and tip to catch light in turns.
export function meadow(){
 const {vertex,indices,finish}=shape();
 for(let j=0;j<6;j++){
  const yaw=j*2.4,r=.12+.109*j;
  const x=r*Math.cos(yaw),z=.87*r*Math.sin(yaw),size=.78+.21*Math.sin(j*4);
  const root=vertex(x,-.14,z,.025,.036,.008);
  for(let i=0;i<4;i++){
   const a=yaw+i*2.4+.27*Math.cos(j+i),c=Math.cos(a),s=Math.sin(a);
   const old=i===3,h=size*(1-.135*i),reach=.087+.081*i;
   const w=.027+.004*i;
   const tip=vertex(x+c*reach+.071,h*(old?.63:.96),z+s*reach,
    old?.43:.197,old?.286:.283,old?.083:.061);
   const mid=vertex(x+c*reach*.34-w*s+.022,h*(old?.94:.66),z+s*reach*.34+w*c,
    old?.23:.088,old?.192:.145,old?.051:.021);
   if(i===1){
    indices.push(root,mid,tip);
   }else{
    const back=vertex(x+c*reach*.16+w*s+.009,h*.44,z+s*reach*.16-w*c,.052,.094,.017);
    indices.push(root,mid,back,back,mid,tip);
   }
  }
  if(j===0)continue;
  const c=Math.cos(2*yaw),s=Math.sin(2*yaw),h=1.34*size;
  const px=x+.13*c+.14,pz=z+.13*s;
  const neck=vertex(px-.014*s,h*.77,pz+.014*c,.265,.294,.071);
  const shoulder=vertex(px+.014*s,h*.74,pz-.014*c,.225,.246,.053);
  indices.push(root,neck,shoulder);
  if(j!==2){
   const ear=vertex(px+.054*c-.028*s,h*.91,pz+.054*s+.028*c,.37,.277,.083);
   const apex=vertex(px+.127*c,h,pz+.127*s,.71,.573,.254);
   const barb=vertex(px+.068*c+.041*s,h*.93,pz+.068*s-.041*c,.56,.449,.163);
   indices.push(neck,ear,shoulder,ear,apex,shoulder,shoulder,apex,barb);
  }else{
   const pollen=vertex(px,.8*h,pz,.83,.47,.053);
   for(let k=0;k<5;k++){
    const a=1.257*k+yaw,c=Math.cos(a),s=Math.sin(a);
    const l=vertex(px+.049*c-.024*s,.77*h,pz+.049*s+.024*c,.72,.696,.487);
    const r=vertex(px+.049*c+.024*s,.79*h,pz+.049*s-.024*c,.83,.806,.68);
    indices.push(pollen,l,r);
   }
   indices.push(neck,pollen,shoulder);
  }
 }
 return finish();
}

// Fronds unfurl from a common crown. Short young fronds stand almost
// upright. Mature ones turn sideways and arch down under their weight.
// Stagger the leaflets on each side of the raised central vein and use
// opposite winding so their normals reinforce each other at the vein.
export function fern(){
 const {vertex,indices,finish}=shape();
 const root=vertex(0,-.12,0,.027,.048,.012);
 for(let j=0;j<5;j++){
  const a=j*2.4,c=Math.cos(a),s=Math.sin(a);
  const length=.31+.148*j,height=1.13-.13*j,curl=.14*Math.sin(j*4+1);
  let last=root;
  for(let k=1;k<=5;k++){
   const t=k*.2,r=t*length*(.44+.56*t),y=height*t*(1.97-(.99+.083*j)*t);
   const x=r*c-s*curl*t*t,z=r*s+c*curl*t*t;
   const center=vertex(x,y,z,.052+.067*t,.101+.137*t,.018+.028*t);
   for(const sign of [-1,1]){
    const w=sign*(.024+(.096+.016*j)*Math.sin(t*3.02));
    const sweep=.036+.04*sign+.025*Math.sin(3*k+j);
    const drop=.062+.033*sign+.04*t;
    const leaf=vertex(x+sweep*c-w*s,y-drop,z+sweep*s+w*c,
     .068+.067*t,.142+.113*t+.027*sign,.032+.033*t);
    if(sign<0)indices.push(last,center,leaf);
    else indices.push(last,leaf,center);
   }
   last=center;
  }
  const x=length*c-s*curl,z=length*s+c*curl,y=height*(.98-.083*j);
  const tip=vertex(x+.106*c,y+.064-.041*j,z+.106*s,.19,.33,.076);
  const edge=vertex(x+.039*s,y-.036,z-.039*c,.083,.169,.033);
  indices.push(last,edge,tip);
 }
 return finish();
}

// Eight offset tussocks. Younger blades stand nearly vertical, while
// prostrate dry blades fold back over the crowns. A low sward can share
// these anchors at close range, so reserve most triangles for the skyline.
export function hayfield(){
 const {vertex,indices,finish}=shape();
 for(let j=0;j<8;j++){
  const yaw=2.39996*j+.43*Math.sin(j*5),r=.084+.083*j;
  const x=r*Math.cos(yaw),z=r*Math.sin(yaw),size=.81+.185*Math.cos(j*8);
  const root=vertex(x,-.29,z,.024,.029,.008);
  for(let k=0;k<5;k++){
   const a=yaw+k*2.4+.54*Math.cos(j*7+k),s=Math.sin(a),c=Math.cos(a);
   const h=size*(1-.121*k),reach=.08+.072*k,w=.016+.004*k;
   if(k===4){
    const l=vertex(x+c*.16-s*w,.84*h,z+s*.16+c*w,.224,.163,.039);
    const v=vertex(x+c*.13+s*w,.72*h,z+s*.13-c*w,.114,.094,.023);
    const tip=vertex(x+c*reach+.053,.28*h,z+s*reach,.385,.285,.096);
    indices.push(root,l,v,l,tip,v);
   }else{
    // A tightly wrapped blade catches the sun on one edge.
    const shoulder=vertex(x+c*reach*.31-s*w,.37*h,z+s*reach*.31+c*w,.066,.119,.015);
    const tip=vertex(x+c*reach+.082+s*w,h,z+s*reach-c*w,.196,.254,.056);
    indices.push(root,shoulder,tip);
   }
  }
  if(j!==0&&j!==3)continue;
  const h=1.24*size,px=x+.16,pz=z+.054;
  const l=vertex(px-.011,.76*h,pz+.011,.163,.196,.045);
  const v=vertex(px+.011,.76*h,pz-.011,.204,.247,.052);
  indices.push(root,l,v);
  if(j===0){
   const spike=vertex(px+.013,.9*h,pz+.068,.389,.317,.084);
   const awn=vertex(px+.09,h,pz+.06,.633,.515,.224);
   indices.push(l,spike,v,spike,awn,v);
  }else{
   for(let i=0;i<5;i++){
    const a=i*2*Math.PI/5,c=Math.cos(a),s=Math.sin(a);
    const p=vertex(px+.042*c-.021*s,.8*h,pz+.042*s+.021*c,.697,.452,.029);
    const q=vertex(px+.042*c+.021*s,.83*h,pz+.042*s-.021*c,.856,.644,.103);
    indices.push(l,p,q);
   }
  }
 }
 return finish();
}

// Low woodland layer. A curved twig and curled, fallen leaves occupy the
// gaps between fronds. All use the same shear as the supporting triangle.
export function woodland(){
 const {vertex,indices,quad,finish}=shape();
 const root=vertex(0,-.15,0,.027,.048,.012);
 for(let j=0;j<4;j++){
  const a=j*2.4,c=Math.cos(a),s=Math.sin(a),reach=.39+.19*j;
  let last=root;
  for(let k=1;k<=4;k++){
   const t=k*.25,r=reach*t*(.37+.63*t),y=(1.16-.117*j)*t*(2-(1.08+.11*j)*t);
   const x=r*c+s*.15*t*t,z=r*s-c*.15*t*t;
   const mid=vertex(x,y,z,.062+.089*t,.112+.15*t,.018+.037*t);
   for(const sign of [-1,1]){
    const w=sign*(.026+(.11+.019*j)*Math.sin(3*t)),sweep=.077+.043*sign;
    const leaf=vertex(x+c*sweep-s*w,y-.08-.038*sign,z+s*sweep+c*w,
     .058+.073*t,.118+.132*t+.028*sign,.019+.038*t);
    if(sign<0)indices.push(last,mid,leaf);
    else indices.push(last,leaf,mid);
   }
   last=mid;
  }
 }
 // A broken Y branch lies across the footprint, partially buried at
 // the heel. Taper the remaining branchlets into the ground.
 const base=vertex(-.74,-.03,.13,.042,.026,.013);
 const left=vertex(-.2,.034,.25,.149,.087,.031);
 const right=vertex(-.2,.006,.295,.043,.031,.018);
 const bark=vertex(.37,.023,.47,.223,.14,.065);
 const under=vertex(.35,.009,.52,.078,.051,.024);
 const tip=vertex(.62,-.016,.73,.194,.116,.051);
 const fork=vertex(.26,-.02,-.06,.19,.14,.068);
 indices.push(base,left,right,right,left,fork,bark,tip,under);
 quad(left,bark,under,right);
 // A small fallen cone lies on its side. A broad, dark shoulder and
 // offset amber scales taper to a point above the rolled litter.
 const heel=vertex(.24,.019,-.35,.052,.024,.009);
 const apex=vertex(.392,.034,-.29,.194,.109,.037);
 const rim=vertex(.295,.064,-.331,.246,.137,.058);
 vertex(.281,.026,-.292,.103,.057,.019);
 vertex(.29,-.013,-.33,.044,.022,.009);
 vertex(.313,.027,-.363,.157,.078,.029);
 for(let i=0;i<4;i++){
  const a=rim+i,b=rim+(i+1)%4;
  indices.push(heel,b,a,apex,a,b);
 }
 for(let i=0;i<5;i++){
  const a=i*2.4,c=Math.cos(a),s=Math.sin(a),r=.24+i*.096;
  const x=r*c,z=r*s,m=.72+.27*Math.cos(i*7);
  const base=vertex(x,-.022,z,.052,.037,.013);
  const tip=vertex(x+.14*s,.022,z+.14*c,.262*m,.146,.039);
  const l=vertex(x+.06*s-.048*c,.056,z+.06*c+.048*s,.233*m,.119,.023);
  const v=vertex(x+.07*s+.05*c,.009,z+.07*c-.05*s,.129*m,.066,.023);
  indices.push(base,l,tip,base,tip,v);
 }
 return finish();
}
