import {frame} from './secondary-buildings.js';

const cream=0xeee8d5,glass=0x344959,slate=0x343538,wood=0x52392d,stone=0x8e887e;
const turn=Math.PI/2;

// Local X follows the ridge. Build joinery in each wall's own frame so
// window reveals, sills and muntins also read on the gable ends.
function workshop(g,origin,angle){
 const p=frame(origin,angle);
 const box=(x,y,z,w,h,d,color,top)=>g.box(p(x,y,z),w,h,d,angle,color,top);
 function window(x,y,z,w,h){
  box(x,y-.059,z-.012,w+.36,h+.43,.08,0x201b19,0x302822);
  box(x,y,z,w+.17,h+.17,.12,cream);
  // Dark interior, reflected treeline and a brighter sky in the upper panes.
  const horizon=.34+.12*Math.sin(2*x+3*y);
  box(x,y,z+.07,w,h,.03,0x192125,0x334245);
  box(x,y+h*(1-horizon)/2,z+.087,w,h*horizon,.008,0x435661,0x718794);
  box(x,y+h/2+.13,z+.04,w+.34,.064,.22,0x65584b);
  box(x,y,z+.1,.068,h,.045,cream);
  for(const dy of [-1,1])box(x,y+h*dy/6,z+.1,w,.043,.045,cream);
  box(x,y-h/2-.09,z+.05,w+.29,.085,.25,stone);
 }
 function wing(x,z,length,width,eave,rise,floors=1,across=false,color=wood,horizontal=false){
  const a=angle+(across?turn:0),o=p(x,0,z);
  const {p:q,box:b}=workshop(g,o,a);
  const l=length/2,d=width/2,peak=eave+rise;
  g.contacts?.push({x:o.x,z:o.z,width:length+3.8,depth:width+3.8,angle:-a});
  b(0,-.77,0,length+.1,2.36,width+.1,0x342d24,0x786f63);
  b(0,(eave+.4)/2,0,length,eave-.4,width,color,horizontal?0x271d1a:color);
  for(const side of [-1,1]){
   const edge=side*(d+.54),lip=eave-.54*rise/d;
   g.triangle(q(side*l,eave,-side*d),q(side*l,peak,0),q(side*l,eave,side*d),color);
   g.beam(q(0,peak,0),q(0,lip,edge),length+1,.18,slate);
   for(let i=-l;i<=l;i+=.66)
    g.beam(q(i,peak+.1,0),q(i,lip+.1,edge),.045,.055,0x505157);
   b(0,lip,edge,length+1,.21,.13,cream);
   for(const end of [-1,1]){
    const u=end*(l+.51);
    g.beam(q(u,peak,0),q(u,lip,edge),.14,.26,cream);
    b(end*l,eave/2,side*d,.18,eave,.18,cream);
   }
   const face=workshop(g,o,a+(side===1?0:Math.PI));
   face.box(0,eave-.33,d,length,.66,.07,color,0x140f0e);
   if(horizontal){
    for(let y=.65;y<eave-.25;y+=.22)face.box(0,y,d,length-.18,.037,.058,0x151211);
    const end=workshop(g,o,a-side*turn);
    for(let y=.65;y<eave-.12;y+=.22)end.box(0,y,l,width-.18,.037,.058,0x151211);
    for(let v=-d+.18;v<d;v+=.21){
     const h=rise*(1-Math.abs(v)/d);
     end.box(v,eave+h/2,l,.034,h,.047,0x251e1d);
    }
   }else for(let u=-l+.25;u<l;u+=.29)
    face.box(u,eave/2,d,.029,eave-.82,.05,0x3f2e23);
   for(const u of [-l+.22,l-.22]){
    face.box(u,eave/2,d+.069,.106,eave,.09,slate);
    g.beam(face.p(u,eave-.42,d+.08),face.p(u,lip,edge*side),.11,.11,slate);
   }
   const bays=Math.max(2,Math.round(length/3.15));
   for(let floor=0;floor<floors;floor++){
    const y=1.85+floor*3;
    for(let i=0;i<bays;i++)face.window(((i+.5)/bays-.5)*length,y,d,1.58,1.37);
    const end=workshop(g,o,a-side*turn);
    const count=width>=14?5:2;
    for(let j=0;j<count;j++)end.window(((j+.5)/count-.5)*width*.85,y,l,count===5?1.95:1.26,1.37);
   }
  }
  b(0,peak+.09,0,length+1.12,.14,.24,0x232528);

 }
 return {p,box,window,wing};
}

// Two sloping sheets, shaped fascia and diagonal braces. Depth follows
// the outward normal of the entrance wall.
function pediment(g,p,x,y,z,half,rise,depth){
 for(const sign of [-1,1]){
  const u=x+sign*half;
  g.beam(p(x,y+rise,z+depth*.5),p(u,y,z+depth*.5),depth,.13,slate);
  g.beam(p(x,y+rise,z+depth),p(u,y,z+depth),.11,.19,cream);
  g.beam(p(x+sign*half*.77,y-.47,z),p(x+sign*half*.77,y,z+depth*.82),.1,.12,cream);
 }
 g.beam(p(x-half*.87,y-.04,z+depth),p(x+half*.87,y-.04,z+depth),.13,.15,cream);
 g.beam(p(x,y,z+depth),p(x,y+rise,z+depth),.1,.1,cream);
}

export function stationHouse(g,origin){
 const angle=.766,{wing,box,p,window}=workshop(g,origin,angle);
 wing(-6.9,-1,10.2,8,3.42,2.38,1,false,0x49342c,true);
 wing(4.15,.5,11.9,11,6.65,3.68,2,false,0x412e2c,true);
 for(const u of [1.4,7.2]){
  box(u,9.92,-.42,.72,2.3,.79,0xc39562);
  for(let y=10.27;y<11.06;y+=.13)box(u,y,-.42,.74,.019,.81,0x966e48);
  box(u,11.11,-.42,.91,.16,.98,slate);
 }
 for(const side of [-1,1]){
  workshop(g,p(4.15,0,.5),angle-side*turn).window(0,7.84,5.95,.85,1.03);
  box(4.15+side*5.95,6.63,.5,.13,.13,11.14,cream);
  box(4.15,6.39,.5+side*5.52,11.98,.13,.14,cream);
  box(8.61+side*.93,1.62,6.34,.18,2.74,.14,cream);
 }
 box(-6,1.67,4,5,2.54,2.15,wood);
 box(-6,-.48,4,5.12,1.8,2.23,stone);
 g.beam(p(-6,3.74,2.7),p(-6,2.89,5.45),5.6,.17,slate);
 window(-6,1.74,5.09,2.6,1.26);
 box(8.61,1.63,6.18,2,2.61,.15,cream);
 box(8.61,1.56,6.28,1.68,2.52,.1,0x513223);
 for(const dx of [-.4,.4])window(8.61+dx,2,6.36,.51,.76);
 pediment(g,p,8.61,3,6.05,1.25,.47,.9);
 box(8.61,.29,6.79,2.35,.56,1.46,stone);
 box(8.61,.14,7.68,2.55,.29,.36,stone);
 box(4.15,3.29,6.1,3.2,.74,.16,cream);
 nameBoard(box,4.15,3.29,6.19,'BJORLI',.082,1);
 for(let i=0;i<16;i++){
  const at=t=>p(7.16+.42*Math.cos(t),3.35+.42*Math.sin(t),6.14);
  g.triangle(p(7.16,3.35,6.14),at(i*Math.PI/8),at((i+1)*Math.PI/8),cream);
 }
 g.beam(p(7.16,3.68,6.16),p(7.16,3.35,6.16),.045,.045,slate);
 g.beam(p(7.16,3.35,6.16),p(7.38,3.28,6.16),.045,.045,slate);
}

// Enamel station board and the smaller inscription on the timber sign.
// The hotel is read from the opposite side of the local Z axis.
function nameBoard(box,x,y,z,text,scale,side){
 const glyphs={
  B:[30,17,17,30,17,17,30],J:[7,2,2,2,2,18,12],O:[14,17,17,17,17,17,14],
  R:[30,17,17,30,20,18,17],L:[16,16,16,16,16,16,31],I:[31,4,4,4,4,4,31],
  T:[31,4,4,4,4,4,4],H:[17,17,17,31,17,17,17],E:[31,16,16,30,16,16,31],
  M:[17,27,21,21,17,17,17],N:[17,25,25,21,19,19,17]
 };
 [...text].forEach((letter,i)=>glyphs[letter].forEach((bits,j)=>{
  for(let k=0;k<5;k++)if(bits&(16>>k))
   box(x+side*(i*6+k-3*text.length+1)*scale,y+(3-j)*scale,z,scale*1.04,scale*1.04,.025,0x202229);
 }));
}

export function mountainHotel(g,origin){
 const {wing,box,p}=workshop(g,origin,-2.082);
 const timber=0x382e29;
 wing(-17.7,-9,46,16.8,6.25,2.73,2,true,timber,true);
 wing(-1.6,-13,18,15.2,3.52,2.36,1,true,timber,true);
 wing(12.8,2.1,50,16.5,3.52,2.18,1,false,timber,true);
 wing(15.6,-5,20,14.9,3.98,2.62,1,true,timber,true);
 wing(27,12,11.4,9,3.34,1.56,1,false,timber,true);
 box(-2,-.67,-24,8,2.18,4.1,stone);
 box(-2,1.7,-22.17,3.5,2.78,.26,glass);
 for(const x of [-3.75,-2,-.25])box(x,1.7,-22.32,.14,2.78,.1,cream);
 for(const x of [-5,1])box(x,1.72,-25.4,.23,3.18,.23,cream);
 pediment(g,(x,y,z)=>p(x,y,-z),-2,3.26,21.9,3.8,1.43,4.25);
 for(let i=0;i<3;i++)box(-2,.29-i*.095,-26.25-i*.34,6.8,.55-i*.19,.35,stone);
 // White-framed glazing on the low wing by the courtyard.
 box(16,1.73,10.57,18.04,2.72,.24,cream);
 for(let i=0;i<16;i++){
  const x=7.56+1.125*i;
  box(x,1.76,10.71,1.01,2.5,.08,i%3?glass:0x435968);
  box(x,2.27,10.77,1.05,.056,.05,cream);
 }
 g.beam(p(16,3.35,10.4),p(16,3.05,11.27),18.6,.11,slate);
 box(-18,8.59,-17,.96,2.21,.84,0x957a62);
 box(-18,9.71,-17,1.14,.15,1.04,slate);
 // Timber direction board with a covered truss.
 const oak=0x816248;
 for(const sign of [-1,1]){
  box(8+sign*1.69,1.19,-33,.32,4.72,.32,oak);
  g.beam(p(8,4.52,-33),p(8+sign*2.23,3.21,-33),1.19,.19,wood);
  g.beam(p(8,4.52,-33.6),p(8+sign*2.23,3.21,-33.6),.12,.18,oak);
  g.beam(p(8,3.45,-33),p(8+sign*.64,4.05,-33),.13,.14,wood);
 }
 box(8,3.59,-33,3.5,.18,.19,wood);
 for(let i=0;i<4;i++)box(8,3.26-i*.43,-33.16,i?3.07:3.71,.36,.14,0xb09978);
 nameBoard(box,8,3.26,-33.24,'BJORLIHEIMEN',.045,-1);
 nameBoard(box,8,2.83,-33.24,'HOTEL',.042,-1);
 for(const x of [6,10,14]){
  box(x,4,-26,.115,11,.115,cream);
  // Short pennants with a slight fold toward the courtyard.
  const a=p(x,9.4,-26),b=p(x,8.61,-26),c=p(x+1.15,8.94,-25.58);
  g.triangle(a,b,c,x===10?0x283c60:0xa4292a);
  g.triangle(c,b,p(x+2.14,8.69,-25.81),x===10?0x25344c:0x8a1f26);
 }
}

export function serviceStation(g,shop,island){
 const red=0xa63228,blue=0x173d64,signal=0xdf3232;
 const {wing,box,p}=workshop(g,shop,.767);
 wing(1.5,-1,34,14.3,3.68,1.54,1,true,red);
 wing(-9.3,7.5,8,13,3.55,1.45,1,false,red);
 for(const x of [-4,0,4]){
  box(x,1.72,16.21,3.88,2.55,.17,cream);
  box(x,1.72,16.32,3.67,2.24,.08,glass);
  box(x,1.72,16.4,.1,2.26,.08,cream);
 }
 for(const s of [-1,1]){
  box(s*5,1.6,19,.27,3.6,.27,red);
  g.beam(p(0,4.82,17.5),p(s*5.6,3.34,17.5),4.6,.21,slate);
  g.beam(p(0,4.82,19.85),p(s*5.6,3.34,19.85),.15,.27,cream);
 }
 const {box:b}=workshop(g,island,.767);
 b(0,4.74,0,15,.28,11.8,cream);
 b(0,4.91,0,15.16,.2,11.96,blue);
 b(0,5.27,0,15.18,.55,11.98,signal);
 b(0,5.56,0,14.91,.07,11.71,stone);
 for(let x=-7;x<=7;x++)b(x,4.57,0,.1,.14,11.75,cream);
 for(const x of [-3.7,3.7]){
  b(x,-.84,0,1.49,2,8.6,stone);
  b(x,2.36,0,.45,4.7,.46,blue);
  b(x+.26,2.36,0,.09,4.7,.13,signal);
  for(const z of [-2.25,2.25]){
   b(x,1.12,z,.69,2,1.36,cream);
   b(x,1.48,z,.74,.6,1.14,slate);
   b(x,2.06,z,.79,.29,1.48,signal);
   b(x,.51,z,.76,.71,1.44,blue);
  }
 }
}
