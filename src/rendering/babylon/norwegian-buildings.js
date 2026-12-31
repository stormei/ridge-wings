import {villageReflection} from './bjorli-glass.js';
// Material coordinates are metres in the footprint's local frame. Compute
// derivatives before varying branches so WebGPU can filter subpixel boards.
export const norwegianVertex={
 CUSTOM_VERTEX_DEFINITIONS:`
  #ifndef UV1
  attribute uv: vec2f;
  #endif
  attribute facadeDetail: vec4f;
  attribute roofDetail: vec3f;
  varying rwWall: vec4f;
  varying rwCover: vec3f;
  varying rwEave: vec2f;`,
 CUSTOM_VERTEX_MAIN_BEGIN:`
  vertexOutputs.rwWall=vertexInputs.facadeDetail;
  vertexOutputs.rwCover=vertexInputs.roofDetail;
  vertexOutputs.rwEave=vertexInputs.uv;`
};

export const norwegianFragment={
 CUSTOM_FRAGMENT_DEFINITIONS:villageReflection+`
  varying rwWall: vec4f;
  varying rwCover: vec3f;
  varying rwEave: vec2f;
  fn rwNoise(p: vec2f)->f32{
   var q=fract(vec3f(p.xyx)*vec3f(.1031,.103,.0973));
   q+=dot(q,q.yzx+33.33);
   return fract((q.x+q.y)*q.z);
  }
  fn rwStripe(x:f32,width:f32,aa:f32)->f32{
   return 1.-smoothstep(width,width+aa,abs(x));
  }
  fn rwBox(p:vec2f,size:vec2f,aa:f32)->f32{
   let d=abs(p)-size;
   return 1.-smoothstep(0.,aa,max(d.x,d.y));
  }`,
 CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
  let face=fragmentInputs.rwWall;
  let cover=fragmentInputs.rwCover;
  let eave=fragmentInputs.rwEave;
  let texel=max(vec2f(.002),fwidth(face.xy));
  let footprint=max(texel.x,texel.y);
  let roofPixel=max(vec2f(.002),fwidth(cover.xy));
  let roofAA=max(roofPixel.x,roofPixel.y);
  let localYard=eave.y>1.5;
  let origin=select(eave.y,eave.y-2.,localYard);
  if(cover.z < -.5){
   let kind=i32(round(-cover.z));
   let cabin=kind==2;
   let barn=kind==3;
   let shed=kind==4;
   let utility=barn||shed;
   let width=abs(face.z);
   let u=clamp(face.x,0.,width);
   let y=face.y;
   let floors=select(max(1.,round(face.w/2.8)),1.,cabin||utility);
   let storey=max(2.15,face.w/floors);
   let horizontal=cabin||(kind==1&&origin>.5);
   let board=select(u/.155,y/.18,horizontal);
   let groove=rwStripe(fract(board+.5)-.5,.035,footprint*6.);
   let grain=rwNoise(vec2f(floor(board),origin));
   let near=1.-smoothstep(.06,.32,footprint);
   let visible=1.-smoothstep(.32,1.55,footprint);
   let edge=min(u,width-u);
   let trim=select(vec3f(.42,.397,.326),vec3f(.185,.143,.092),cabin&&origin<.65);
   var paint=surfaceAlbedo*(1.+((grain-.5)*.13-groove*.29)*near);
   paint*=.73+.27*smoothstep(.0,.65,eave.x);
   paint=mix(paint,trim,visible*rwStripe(edge,.115,footprint)*step(.15,y));
   let stone=vec3f(.085,.079,.07)*(.91+.15*rwNoise(floor(face.xy*vec2f(1.8,3.)))*near);
   paint=mix(stone,paint,smoothstep(.16,.2+texel.y,y));
   if(localYard){
    let weather=rwNoise(floor(vec2f(u*3.,y*.65)+origin*31.));
    paint*=mix(.43,1.,smoothstep(-.03,.72,y))*(1.+.13*near*(weather-.5));
    paint*=.66+.34*smoothstep(.02,.62,face.w-y);
   }
   // Centre whole openings on each face. The longest wall owns the entrance.
   let bays=max(1.,round(width/select(3.15,4.5,utility)));
   let pitch=width/bays;
   let bay=min(bays-1.,floor(u/pitch));
   let dx=u-(bay+.5)*pitch;
   let level=max(0.,floor(y/storey));
   let room=rwNoise(vec2f(bay+origin*73.,level+origin));
   let door=face.z<0.&&bay==floor(bays*.5)&&level==0.&&width>1.75;
   let doorH=select(2.08,min(3.7,face.w-.18),utility);
   let openingH=select(select(.61,.36,utility),doorH*.5,door);
   let openingW=min(pitch*.38,select(select(.72,.43,utility),select(.54,1.74,utility),door));
   let centreY=select((level+select(.52,.65,utility))*storey,openingH+.08,door);
   let p=vec2f(dx,y-centreY);
   let size=vec2f(openingW,openingH);
   let fits=pitch>1.6&&centreY+openingH<face.w+.05&&level<floors&&(!shed||door)&&(!barn||door||room>.32);
   if(fits){
    let border=rwBox(p,size+.095,footprint);
    let inside=rwBox(p,size,footprint);
    var glass=mix(vec3f(.012,.024,.033),vec3f(.049,.078,.101),clamp(.22+p.y*.52+room*.52,0.,1.));
    if(localYard){
     if(!door||!utility){
      glass=enlbPane(viewDirectionW,normalW,fragmentInputs.vPositionW,glass,footprint)
       *(.81+.31*room)*(.49+.51*smoothstep(.01,.19,openingH-p.y));
     }
     let sill=rwBox(p+vec2f(0.,openingH+.13),size*vec2f(1.29,.0)+vec2f(0.,.069),footprint);
     let reveal=rwBox(p+vec2f(.043,.071),size+.18,footprint);
     paint*=1.-.43*reveal*visible;
     paint=mix(paint,trim*.78,sill*near);
    }
    let curtains=select(glass,mix(glass,vec3f(.145,.117,.088),.65),room>.74&&abs(dx)>.37);
    let grids=max(rwStripe(p.x,.024,texel.x),rwStripe(p.y-.09,.021,texel.y));
    var inset=mix(curtains,trim,grids*near);
    if(door){
     let braces=rwStripe(abs(p.x/size.x)-abs(p.y/size.y),.027,footprint);
     let joint=rwStripe(p.x,.038,texel.x);
     inset=select(vec3f(.052,.031,.018),paint*.38,utility);
     inset=mix(inset,trim*.72,max(joint,braces)*near*select(0.,1.,barn));
     if(!utility){inset=mix(inset,glass,rwBox(p-vec2f(0.,.42),vec2f(.33,.34),footprint));}
    }
    paint=mix(paint,mix(trim,inset,inside),visible*border);
   }
   let attic=rwBox(vec2f(u-width*.5,y-face.w-.68),vec2f(.32,.34),footprint);
   if(eave.x>.18&&!shed&&y>face.w){
    paint=mix(paint,vec3f(.024,.031,.033),attic*visible);
   }
   surfaceAlbedo=paint;
  }else if(cover.z>.5){
   let finish=i32(round(cover.z));
   let fine=1.-smoothstep(.085,.55,roofAA);
   let uv=cover.xy;
   let standing=rwStripe(fract(uv.x/.47)-.5,.027,roofAA/.47);
   let row=floor(uv.y/.27);
   let cell=vec2f(uv.x/.37+.5*fract(row*.5)*2.,uv.y/.27);
   let joint=abs(fract(cell)-.5);
   let tile=rwNoise(floor(cell));
   let panel=rwNoise(vec2f(floor(uv.x/.47),origin));
   let seam=smoothstep(.44,.49,max(joint.x,joint.y));
   var tone=.95+(.12*(panel-.5)-.34*standing)*fine;
   if(finish==2||finish==4){tone=.94+(.25*(tile-.5)-.28*seam)*fine;}
   if(finish==3){
    tone=.97+.17*sin(uv.x*1.7+sin(uv.y*2.))+.23*(tile-.5)*fine;
   }
   surfaceAlbedo*=tone;
  }`
};
