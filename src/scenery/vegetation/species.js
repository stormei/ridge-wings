import {m79} from '../bjorli/m79.js';
import {enlbRegional} from '../bjorli/te3-trial.js';
import {standCrown} from './stand-crowns.js';
import {firWhorls} from './m79-conifer.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {plantTemplate} from './plant-template.js';
import {random, SPECIES} from './habitat.js';

// Mesh coordinates are in crown diameters (x,z) and plant heights (y).
// Living crown base, taper, shoot count, branch lift, relative trunk radius.
export const profiles=[
  [.19,.72,112,-.056,.027], [.46,.36,76,.055,.032],
  [.28,.47,92,.098,.021], [.16,.38,85,.074,.019],
  [.22,.36,96,.103,.030], [.03,.28,52,.15,.023],
  [.04,.27,12,.21,.014], [0,0,15,.24,0]
];
// Radii at seven knots of a tree envelope, in crown diameters.
// Middle-distance crowns follow the near branches without extra draw calls.
const treeRadii=[
  [.04,.49,.31,.39,.25,.14,.012], // spruce skirts
  [.04,.24,.38,.46,.41,.28,.012], // high pine
  [.04,.31,.43,.46,.39,.25,.012], // pendulous birch
  [.06,.33,.46,.47,.38,.26,.012], // mountain birch
  [.06,.31,.43,.49,.43,.28,.012]  // rounded deciduous crown
];
function generator(seed){let n=0;return ()=>random(seed,n++);}
function radius(kind,t) {
  if(kind===0)return (.45-.36*t)*Math.pow(1-t,.22);
  return .445*Math.pow(Math.max(0,Math.sin(t*Math.PI)),profiles[kind][1])*(kind===1?.78+.43*t:1);
}

// A leaf spray has a stem, staggered lateral twigs and small lobes. Store a
// linear monochrome light mask; tints are applied per plant after mip filtering.
export function sprayMask(openTwigs=false) {
  const size=256, pixels=new Uint8Array(size*size*2),rand=generator(329);
  for(let broad=0;broad<2;broad++) {
    function stroke(x,y,dx,dy,w,tint,leaf=false) {
      const len=Math.hypot(dx,dy),n=Math.ceil(len*1.2);
      for(let j=0;j<=n;j++){
        const t=j/n,a=x+dx*t,b=y+dy*t;
        const r=w*(leaf?2*Math.sqrt(t*(1-t)):.96-.34*t);
        for(let v=Math.floor(b-r);v<=b+r;v++)for(let u=Math.floor(a-r);u<=a+r;u++){
          if(u<1||u>=size-1||v<1||v>=size-1||(u-a)**2+(v-b)**2>r*r)continue;
          const i=(v*size+u)*2+broad;pixels[i]=Math.max(pixels[i],tint);
        }
      }
    }
    if(openTwigs){
      // Leave channels of sky between twig clusters. A darker rachis
      // supports alternating leaves, with the youngest tips lit most.
      const count=broad?15:27;
      let x=128,y=1;
      for(let i=0;i<count;i++){
        const t=(i+1)/count,side=i%2?-1:1;
        const u=128+8*Math.sin(5*t)+4*t,v=6+222*t;
        stroke(x,y,u-x,v-y,3.1-1.6*t,99);
        x=u;y=v;
        const spread=broad?.49+.49*Math.sin(t*3.55):1-.81*t;
        const dx=side*spread*(72+rand()*29),dy=Math.min(239-y,14+rand()*36);
        stroke(x,y,dx,dy,1.55,115);
        const leaves=broad?12:27;
        for(let j=0;j<leaves;j++){
          const r=(j+rand())/leaves,flip=j%2?1:-1;
          const reach=9+rand()*(broad?13:9);
          const light=122+rand()*81+52*r;
          stroke(x+r*dx,y+r*dy,side*reach*(.67-.36*flip),
            reach*(.32+flip*.89),broad?2.65+rand()*2.65:1.15+rand()*.86,light,broad);
        }
      }
      continue;
    }
    stroke(128,0,0,249,3,130);
    for(let i=0;i<36;i++){
      const t=i/37,y=t*212+9;
      // Needle sprays taper towards the leader. Broadleaf clusters open
      // around the middle of a twig, with an irregular rounded outline.
      const spread=broad ? .38+.62*Math.sin(Math.PI*t) : 1-t*.71;
      const dx=(i%2?-1:1)*spread*(65+rand()*52),dy=17+rand()*49;
      stroke(128,y,dx,dy,1.65,147);
      for(let j=0;j<(broad?18:32);j++){
        const r=rand(),a=r*dx,b=r*dy,side=rand()<.5?-1:1;
        if(broad)stroke(128+a,y+b,dx*.10+side*(7+rand()*12),rand()*26-6,3+rand()*4,145+rand()*110,true);
        else stroke(128+a,y+b,dx*.14+side*(rand()*14),rand()*32-9,1+rand(),145+rand()*110);
      }
    }
  }
  return pixels;
}
const up=new Vector3(0,1,0);
const down=new Vector3(0,-1,0);
const sprayArc=[-.091,.062,.133,.085,.073];
const spruceReach=[.49,.417,.345,.24,.14];

// The mid-distance shader culls back faces, so each whorl or branch
// cluster has a closed underside and crown. The default forms use 80 faces
// before the trunk. Local variants can have up to seven tiers or lobes.
function branchedCrown(kind,along,rand,vertex,part,index,form=-1){
  const point=(x,y,z)=>along(y).add(new Vector3(x,0,z));
  if(kind===0){
    // The lower spruce boughs droop beyond the next tier's footprint.
    // Offset their tips so adjacent skirts never share a straight edge.
    const tiers=form<0?5:5+form%3;
    for(let j=0;j<tiers;j++){
      const t=j/(tiers-1);
      const height=.07+t*.684,reach=form<0?spruceReach[j]:
       (.47-.34*t)*(.85+.27*rand())*(1-.12*Math.sin(t*8+form));
      const k=part.length;
      vertex(along(height),down,j,0,2);
      vertex(along(Math.min(1,height+.415)),up,j,1,2);
      for(let i=0;i<8;i++){
        const a=j*2.4+(i+.24*rand())*Math.PI/4;
        // Missing and shortened radial boughs break the stacked cone silhouette.
        const r=reach*(form<0?.79+.29*rand():.48+.65*rand()),x=Math.cos(a),z=Math.sin(a);
        const p=k+2+i,q=k+2+(i+1)%8;
        vertex(point(r*x,height+.008+.082*rand(),r*z),new Vector3(x,.24+.26*rand(),z).normalize(),j,.2,2);
        index.push(k,p,q,k+1,q,p);
      }
    }
    return;
  }
  // Irregular side lobes and a raised leader. Pine has a clear trunk,
  // silver birch hanging ends and mountain birch lower, spreading forks.
  const pine=kind===1,birch=kind===2,mountain=kind===3;
  const arms=form<0?4:3+form%4;
  const forked=form>=4;
  for(let j=0;j<=arms;j++){
    const leader=j===arms;
    const azimuth=(j+.28*rand())*2*Math.PI/arms;
    const reach=leader ? (forked?.142:.045) : .19+.10*rand();
    const x=reach*Math.cos(azimuth),z=reach*Math.sin(azimuth);
    const base=leader ? .59 : (pine ? .46 : mountain ? .12 : birch ? .18 : .22)+rand()*.13;
    const top=leader ? 1 : forked&&j===1?.96:(pine ? .77 : .68)+.17*rand();
    const width=leader ? (forked?.20:.265) : (pine ? .22 : .265)*(.91+.18*rand());
    const k=part.length;
    const drape=birch?1.5:1;
    vertex(point(x*drape,base,z*drape),down,j,0,2);
    vertex(point(x*.72,top,z*.72),up,j,1,2);
    for(let row=0;row<2;row++)for(let i=0;i<4;i++){
      const a=azimuth+(i+row*.5+.13*rand())*Math.PI/2;
      const t=(row ? .66 : .25)+.085*rand();
      const r=width*(form<0?.86+.22*rand():.65+.53*rand()),u=Math.cos(a),v=Math.sin(a);
      const n=new Vector3(u,row ? .52 : -.22,v).normalize();
      vertex(point(x+r*u,base+(top-base)*t,z+r*v),n,j,t,2);
      if(row){
        const p=k+2+i,q=k+2+(i+1)%4;
        index.push(k,p,q, p,p+4,q, q,p+4,q+4, k+1,q+4,p+4);
      }
    }
  }
}

const regionalCrowns=enlbRegional();
export function plantGeometry(kind,level=0,variant=0,cinematic=false,understory=false,detailedFlora=false,rockPlants=false,closeFlora=false,foldedSprays=false,floraDetail=false,summer=false,photoFir=m79,localFlora=false,regional=regionalCrowns) {
  const rand=generator(3890+kind*527+variant*6541),[base,,shoots,lift,radius0]=profiles[kind];
  // Keep secondary shaping independent of branch and stem placement.
  const detail=generator(9087+kind*913+variant*3353);
  const forks=generator(1437+kind*211+variant*3727);
  const shaped=localFlora&&level===0&&kind<5&&detailedFlora&&closeFlora&&foldedSprays;
  const openCrown=shaped&&variant===3&&kind<3;
  const botanical=regional&&shaped&&cinematic;
  const habit=botanical&&generator(1249+kind*217+variant*779);
  let sprayNumber=0;
  const position=[],normal=[],uv=[],part=[],index=[];
  function vertex(p,n,u,v,type) {
    position.push(p.x,p.y,p.z);normal.push(n.x,n.y,n.z);uv.push(u,v);part.push(type);
  }
  const vec=(x,y,z)=>new Vector3(x,y,z);
  function stem(a,b,ra,rb,sides) {
    const origin=part.length,axis=b.clone().subtract(a).normalize();
    const left=vec(1,0,0).cross(axis).normalize(),front=axis.clone().cross(left);
    for(let i=0;i<sides;i++) {
      const f=i/sides*Math.PI*2,n=left.clone().scale(Math.sin(f)).addInPlace(front.scale(Math.cos(f)));
      vertex(a.clone().addInPlace(n.scale(ra)),n,i/sides,0,0);
      if(rb)vertex(b.clone().addInPlace(n.scale(rb)),n,i/sides,1,0);
      if(!rb){
        // A single taper ends at the buried twig tip. Share that tip
        // across all three faces instead of a nearly coincident ring.
        index.push(origin+i,origin+sides,origin+(i+1)%sides);
        continue;
      }
      const p=origin+i*2,q=origin+(i+1)%sides*2;
      index.push(p,p+1,q,p+1,q+1,q);
    }
    if(!rb)vertex(b,axis,.5,1,0);
  }
  // Two secondary sprays diverge from the same twig. Each is a folded
  // four-triangle surface, so the pair costs exactly the former broad card.
  // The narrower hanging fan sits behind the leading one in profile.
  function pairedSprays(a,b,across,w,n,side){
    const tangent=across.clone().normalize();
    // Advance the old shape streams once per twig to keep the surrounding
    // crown stable when changing the construction of a terminal pair.
    const roll=detail()-.5,twist=detail()-.5;
    const curl=forks()-.5,jitter=forks()-.5;
    for(const pendant of [false,true]){
      const origin=Vector3.Lerp(a,b,pendant?.34+.17*jitter:.05);
      const tip=b.clone().addInPlace(tangent.scale(side*w*(pendant?-.35:.22)));
      const pitch=kind===1?.045:kind===0?-.12:kind===2?-.085:-.02;
      tip.y=Clamp(tip.y+w*(pitch+(pendant?-.24:.12)+.19*curl),.019,1.018);
      const axis=tip.subtract(origin).normalize();
      const binormal=axis.cross(tangent);
      if(binormal.lengthSquared()<.001)Vector3.CrossToRef(axis,Math.abs(axis.y)<.9?vec(0,1,0):vec(1,0,0),binormal);
      binormal.normalize();
      const lateral=binormal.cross(axis);
      const angle=side*(pendant?-.81:.52)+.74*roll;
      const span=lateral.scale(Math.cos(angle)).addInPlace(binormal.scale(Math.sin(angle)));
      const face=axis.cross(span);
      if(face.y<0)face.scaleInPlace(-1);
      const k=part.length,leaf=1+sprayNumber++%3*.046875;
      for(const v of [0,1]){
        const width=w*(v?.176+.08*twist:.31+.09*jitter)*(pendant?.83:1);
        for(const x of [-1,0,1]){
          const pos=(v?tip:origin).clone().addInPlace(span.scale(x*width));
          pos.addInPlace(face.scale(width*(x===0?.31:-.28)));
          pos.y=Clamp(pos.y,.015,1.035);
          const normal=n.scale(.66).addInPlace(face.scale(.61)).addInPlace(span.scale(x*.89));
          normal.y+=.43*v-.21;
          vertex(pos,normal.normalize(),.5+x*.5,v,leaf);
        }
      }
      index.push(k,k+1,k+3,k+3,k+1,k+4,k+1,k+2,k+4,k+4,k+2,k+5);
    }
  }
  function spray(a,b,tangent,width,n,bend=0) {
    const p=part.length;
    // Tag each complete spray with a stable offset inside the existing
    // leaf range. Interpolation never crosses a tile within a triangle.
    const leafPart=level===0&&(summer||localFlora&&kind<2)?1+((shaped?sprayNumber++:p)%3)*.046875:1;
    if(detailedFlora){
      // Turn the tip around the stem. Opposite sides of a spray catch
      // different light, including where two twig cards meet edge-on.
      // Break up the repeated flat shoulder. Roll the outside leaves
      // along the axis of the shoot without adding another section.
      const roll=closeFlora&&level===0?(detail()-.5)*.86:0;
      const twist=(detail()-.5)*(kind===6?.74:.43);
      const spread=kind===6?(closeFlora?.96:.74):kind<2?.89:.97;
      const tangentUnit=tangent.clone().normalize();
      // Build the transverse frame once per template shoot, never per
      // instance. Keep the centre line and original deterministic draws.
      const folded=foldedSprays&&closeFlora&&level===0;
      let depth,turn,span;
      if(folded){
        const axis=b.clone().subtract(a).normalize();
        depth=axis.clone().cross(tangentUnit);
        if(depth.lengthSquared()<.001)Vector3.CrossToRef(axis,Math.abs(axis.y)<.9?vec(0,1,0):vec(1,0,0),depth);
        depth.normalize();
        Vector3.CrossToRef(depth,axis,tangentUnit);
        // Compensate for the new area of the fold. The arched and
        // straight templates have different transverse spans.
        span=tangent.length()*(kind===5?.88:kind===6||!cinematic?.95:kind===0?.94:.88);
        turn=(roll<0?-1:1)*((kind>=5?.18:.39)+.34*Math.abs(roll));
      }
      if(shaped){
        // Two pitched leaves meet along an arched spine. Offset the
        // shoulders down and twist the tip back towards the light.
        const sag=openCrown?(kind===0?-.19:kind===1?.11:.21):kind===0?-.12:kind===1?.07:.14;
        const camber=(openCrown?.23:.16)+.27*forks();
        const curl=(forks()-.5)*.78;
        for(const v of [0,.5,1]){
          const mid=Vector3.Lerp(a,b,v);
          const arch=4*v*(1-v);
          mid.y+=arch*(bend*.5+width*(sag+.24*curl));
          mid.addInPlace(tangentUnit.scale(width*arch*curl));
          // Taper the terminal leaves and arch the long outer branches.
          const spreadAt=width*spread*(botanical?.157+.35*arch-.115*v:openCrown?.14+.31*arch-.09*v:.22+.31*arch-.11*v);
          for(const side of [-1,0,1]){
            const point=mid.clone().addInPlace(tangentUnit.scale(side*spreadAt));
            const fold=Math.abs(side)*width*camber*(.35+.65*arch)*(1+side*curl);
            point.addInPlace(depth.scale(side*spreadAt*turn*(v-.5)));
            if(botanical){
              // Offset the two ridges along the local binormal. Each
              // spray keeps thickness even on near-vertical birch tips.
              const ridge=width*arch*(side===0?.116:-.046);
              point.addInPlace(depth.scale(ridge*(depth.y<0?-1:1)));
            }
            point.y=Clamp(point.y-fold+side*roll*v*width*.36,.015,1.035);
            const facing=n.clone().addInPlace(tangentUnit.scale(side*.88));
            if(botanical)facing.addInPlace(depth.scale(side*turn*(v-.5)));
            facing.y+=.35*(v-.5)+.46*(1-Math.abs(side));
            if(openCrown)facing.y+=.19+.37*arch-.21*Math.abs(side);
            vertex(point,facing.normalize(),.5+.5*side,v,leafPart);
          }
        }
        for(const q of [0,1,3,4]){
          const k=p+q;
          index.push(k,k+1,k+3,k+3,k+1,k+4);
        }
        return;
      }
      if(folded&&bend&&kind>=5){
        // On broad low shoots run the crease along the textured stem.
        // Keep the six vertices and wind the two panels consistently.
        const lean=detail()-.5;
        for(const side of [-1,1,0]){
          for(const v of [0,1]){
            const pos=(v?b:a).clone();
            if(side){
              const radius=width*spread*(v?.39:.49)*(kind===5?.92:1);
              pos.addInPlace(tangentUnit.scale(side*radius*.85));
              pos.addInPlace(depth.scale(radius*(.54+lean*side*.22)));
              pos.y+=bend*(v?.32:.70);
            }
            pos.y=Math.min(kind===6?1:1.035,pos.y);
            const facing=n.clone().addInPlace(tangentUnit.scale(side*.52));
            facing.y+=.62*(v-.5);
            vertex(pos,facing.normalize(),.5+.5*side,v,leafPart);
          }
        }
        index.push(p,p+4,p+1,p+1,p+4,p+5, p+4,p+2,p+5,p+5,p+2,p+3);
        return;
      }
      function section(centre,v){
        // Arched sprays turn at the shoulder and turn back at the tip.
        // Straight side shoots turn once, so the two triangles no longer
        // go edge-on together. Rotate the lighting normals with the fan.
        const angle=folded?turn*(bend?(v===.5?1:-1):2*v-1):0;
        const across=folded?tangentUnit.clone().scale(Math.cos(angle)).addInPlace(depth.scale(Math.sin(angle)))
          .scale(span):tangent;
        for(const u of [0,1]){
          const side=u-.5;
          const pos=centre.clone().addInPlace(across.scale(width*spread*side*(1-.25*v)));
          if(!folded)pos.y+=twist*side*v*width;
          if(roll&&!folded){
            pos.addInPlace(n.scale(roll*side*v*width));
            pos.y+=side*roll*width*.35;
          }
          pos.y=Math.min(kind===6?1:1.035,pos.y);
          const facing=n.clone().addInPlace((folded?across:tangentUnit).scale(side*.92));
          facing.y+=.62*(v-.5)+twist*side;
          if(roll)facing.addInPlace(tangentUnit.scale(roll*(v-.5)));
          vertex(pos,facing.normalize(),u,v,leafPart);
        }
      }
      section(a,0);section(b,1);
      if(bend){
        const mid=Vector3.Lerp(a,b,.5).addInPlace(tangent.scale(width*(detail()-.5)*.24));
        mid.y+=bend;
        section(mid,.5);
        index.push(p,p+1,p+4,p+4,p+1,p+5, p+4,p+5,p+2,p+2,p+5,p+3);
      }else index.push(p,p+1,p+2,p+2,p+1,p+3);
      return;
    }
    for(const [u,v] of [[0,0],[1,0],[0,1],[1,1]]) {
      const pos=(v?b:a).clone().addInPlace(tangent.scale(width*(u-.5)*(v?.84:1)));
      vertex(pos,n,u,v,1);
    }
    if(bend){
      const mid=Vector3.Lerp(a,b,.5);
      mid.y+=bend;
      for(const u of [0,1])vertex(mid.clone().addInPlace(tangent.scale(width*(u-.5)*.92)),n,u,.5,1);
      index.push(p,p+1,p+4,p+4,p+1,p+5, p+4,p+5,p+2,p+2,p+5,p+3);
    }else index.push(p,p+1,p+2,p+2,p+1,p+3);
  }
  if(rockPlants&&level===0&&(kind===5||kind===6)){
    // Several rooted stems form one low, irregular crown. The same
    // instanced mesh and leaf mask work from above and from the side.
    // Four arching leaders and four lower side shoots replace the
    // twelve straight heather sprays at the same 24 triangles.
    const woody=kind===5,arms=woody?7:localFlora?7:closeFlora?4:6;
    for(let i=0;i<arms;i++){
      const angle=i*2.39996+.52*rand(),x=Math.sin(angle),z=Math.cos(angle);
      const reach=.12+.31*i/arms;
      // Root a mat of heather across the slope. The shader seats each
      // offset on the sampled ground plane, including on steep shelves.
      const root=closeFlora&&!woody?.10+reach*.36:.06;
      const foot=vec(x*root,-.065,z*root);
      const tip=vec(x*reach,(1-.74*reach)*(.78+.29*rand()),z*reach);
      const across=vec(z,0,-x),n=vec(x,.62+reach,z).normalize();
      if(closeFlora){
        const height=woody?.77+.3*detail():.59+.33*detail();
        tip.y*=height;
        tip.addInPlace(across.scale((detail()-.5)*.19));
      }
      if(woody){
        const fork=Vector3.Lerp(foot,tip,closeFlora?.28+.2*detail():.48);
        stem(foot,fork,.022,.011,3);
        spray(fork,tip,across,.39,n,.09);
        for(const side of [-1,1]){
          const end=tip.clone().scale(.78).addInPlace(across.scale(.18*side));
          let origin=fork;
          if(closeFlora){
            end.y+=.18*(detail()-.55);
            end.addInPlace(n.scale(.12*side+.035));
            // Use alternate inner fans for low basal shoots. Their feet
            // follow the same terrain projection as the woody stems.
            if(side<0 && i%2===0){
              origin=foot.clone().addInPlace(across.scale(-.14));
              end.addInPlace(across.scale(-.20));
              end.y=.20+.13*detail();
            }
          }
          const grass=floraDetail&&origin!==fork&&i%4===0;
          const first=part.length;
          if(grass)end.y*=.75;
          spray(origin,end,vec(x,closeFlora?side*.36:.24,z),.31,vec(x+side*z,.54,z-side*x).normalize());
          if(grass)part.fill(1.25,first);
        }
      }else{
        // Short lateral sprays fill the gaps below the arching tips.
        const lateral=tip.clone().scale(.72).addInPlace(across.scale(.15));
        const runner=foot.clone();
        if(closeFlora){
          runner.addInPlace(across.scale(.17));
          lateral.addInPlace(across.scale(.12)).addInPlace(n.scale(.09));
          tip.addInPlace(n.scale(.13));
        }
        if(localFlora){
          // Split the top of a bilberry shoot into a smaller oblique
          // fan. Alternate the side of the fork around the plant.
          const fork=Vector3.Lerp(foot,tip,.39);
          const end=Vector3.Lerp(foot,tip,.73+.21*detail());
          end.addInPlace(across.scale((i%2?1:-1)*(.09+.13*detail())));
          spray(fork,end,vec(x,.24,z),.18,n,.055);
        }
        spray(foot,tip,across,localFlora?.30:closeFlora?.43:.32,n,closeFlora?.12:0);
        // The lateral panels share their roots with low sedge. Encode
        // the grass mask in the existing leaf part, below the 1.5 cutoff.
        const sedge=floraDetail&&foldedSprays&&i%2===variant%2;
        const first=part.length;
        if(sedge){
          lateral.y*=.74;
          Vector3.LerpToRef(lateral,runner,.12,lateral);
        }
        spray(runner,lateral,vec(x,.16,z),closeFlora?.37:.27,vec(x+z,.75,z-x).normalize());
        if(sedge)part.fill(1.25,first);
      }
    }
  }else if(rockPlants&&level===1&&kind===5){
    // Three overlapping lobes retain a broken silhouette at middle range.
    for(let j=0;j<3;j++){
      const angle=j*2.094+.4*rand(),cx=.21*Math.cos(angle),cz=.21*Math.sin(angle);
      const h=j===0?.95:.59+.24*rand(),start=part.length;
      vertex(vec(cx,-.06,cz),vec(0,-1,0),.5,0,2);
      vertex(vec(cx,h,cz),vec(0,1,0),.5,1,2);
      for(let i=0;i<5;i++){
        const a=angle+i*1.256637,x=Math.cos(a),z=Math.sin(a);
        vertex(vec(cx+.29*x,h*(.33+.21*rand()),cz+.29*z),vec(x,.32,z).normalize(),i/5,.5,2);
        const k=start+2+i,l=start+2+(i+1)%5;
        index.push(start,k,l,start+1,l,k);
      }
    }
  }else if(understory&&level===0&&kind===6){
    // A spreading clump of dwarf shrubs, each spray rooted centrally
    // rather than on a raised tree trunk. Arch the tips into the light.
    for(let i=0;i<shoots;i++){
      const a=i*2.39996+rand()*.65,x=Math.sin(a),z=Math.cos(a);
      const r=.09+.38*(i+rand())/shoots;
      const n=vec(x,.18+1.8*r,z).normalize();
      const tip=vec(x*r,(1-.83*r)*(.76+.27*rand()),z*r);
      if(detailedFlora){
        // Young side shoots grow from the lower third of the woody spray.
        tip.y*=.68+.32*detail();
        if(i%2===0){
          const lateral=tip.clone().scale(.83).add(vec(z*.16,.07,-x*.16));
          spray(tip.clone().scale(.29),lateral,vec(z,0,-x),.19,n);
        }
      }
      spray(vec(0,-.06,0),tip,vec(z,0,-x),.24+.16*rand(),n,.13);
    }
  }else if(kind===7) {
    // A pointed blade takes one triangle and no alpha cutout. A common
    // lean within each tuft breaks up the repeated radial fan.
    const lean=vec((rand()-.5)*.35,0,(rand()-.5)*.35);
    for(let i=0;i<shoots;i++) {
      const a=rand()*6.283,r=.38*rand(),x=Math.sin(a),z=Math.cos(a);
      const b=vec(x*r,-.09,z*r),n=vec(x,.47,z).normalize();
      const tangent=vec(z,0,-x),width=.022+.023*rand(),p=part.length;
      vertex(b.clone().addInPlace(tangent.scale(-width)),n,0,0,3);
      vertex(b.clone().addInPlace(tangent.scale(width)),n,1,0,3);
      const tip=b.clone().add(vec(x*.23,i===0?.98:.4+.57*rand(),z*.23)).add(lean);
      if(detailedFlora&&i%3===0){
        const knee=Vector3.Lerp(b,tip,.46);
        knee.y+=.15;
        tip.y-=.09;
        const lit=n.clone().add(up).normalize();
        vertex(knee.clone().addInPlace(tangent.scale(-.72*width)),lit,.18,.52,3);
        vertex(knee.clone().addInPlace(tangent.scale(.72*width)),lit,.82,.52,3);
        vertex(tip,up,.5,1,3);
        index.push(p,p+1,p+2,p+2,p+1,p+3,p+2,p+3,p+4);
      }else{
        vertex(tip,n,.5,1,3);
        index.push(p,p+1,p+2);
      }
    }
  }else{
    const bend=(rand()-.5)*(kind===3?.17:.049),tr=radius0*(.81+rand()*.37);
    const along=h=>vec(bend*h*h,h,0);
    if(level===0){
      stem(along(-.045),along(.46),tr*1.28,tr*.76,8);
      stem(along(.46),along(.96),tr*.76,.004,6);
      // Keep round limbs at exposed forks. Thin twigs inside a spray
      // only need a tapered silhouette from above and from the side.
      function shoot(start,end,n,w,thickness,drape) {
        const fork=Vector3.Lerp(start,end,.62);
        const tangent=vec(n.z,0,-n.x).normalize();
        if(localFlora&&kind<5||kind===5||kind===0&&thickness>tr*.22)stem(start,fork,thickness,botanical?0:tr*.048,3);
        else if(kind!==6){
          const p=part.length;
          vertex(start.clone().addInPlace(tangent.scale(-thickness)),n,0,0,0);
          vertex(start.clone().addInPlace(tangent.scale(thickness)),n,1,0,0);
          vertex(start.clone().addInPlace(up.scale(thickness)),n,.5,0,0);
          vertex(fork,n,.5,1,0);
          index.push(p,p+1,p+3,p,p+3,p+2);
        }
        // Bend the central spray through a third cross section. Spruce
        // boughs sag before the tip turns up, birch arches over its fringe.
        const arc=cinematic&&kind<5?Math.min(1-(start.y+end.y)*.5,w*sprayArc[kind]):0;
        spray(start,end,tangent,w,n,arc);
        for(const side of [-1,1]){
          const tip=end.clone().addInPlace(tangent.scale(side*w*.36));
          // Stagger the two fans along the bough and turn their planes
          // across it so they retain depth when seen along the tangent.
          const depth=closeFlora?side*(.18+.13*detail()):0;
          if(depth)tip.addInPlace(n.scale(w*depth));
          // Keep the tilted outer edge inside the nominal tree height.
          const margin=w*.18;
          if(kind<5)tip.y=Clamp(tip.y+drape+rand()*.068,.025+margin,1.015-margin);
          else tip.y+=Math.min(1.04-start.y,drape+rand()*.098);
          const across=tangent.clone().scale(.62).addInPlace(up.scale(side*(kind===1 ? .28 : .41)));
          if(depth)across.addInPlace(n.scale(-depth*1.45));
          const face=n.clone().addInPlace(tangent.scale(side*.41)).normalize();
          const split=Vector3.Lerp(start,fork,.46+depth*.66);
          if(shaped){
            // Unequal fork lengths leave gaps to the sky between
            // neighbouring tips, particularly on the underside.
            Vector3.LerpToRef(split,tip,.59+.46*forks(),tip);
            tip.y=Clamp(tip.y+w*(forks()-.5)*.21,.025,1.015);
            if(botanical){
              // Separate the forks in azimuth, length and inclination.
              // Older spruce side shoots hang below the central bough.
              // Pine cups its ends, silver birch trails long leaders.
              const angle=(kind<2?.16:.07)+.23*habit();
              tip.addInPlace(tangent.scale(side*w*angle));
              const curl=kind===0?-.21*(1-start.y):kind===1?.07:kind===2?-.055:.045;
              tip.y=Clamp(tip.y+w*(curl+.17*(habit()-.5)),.025,1.015);
              across.addInPlace(up.scale(side*(.15+.28*habit())));
              face.addInPlace(tangent.scale(side*angle)).normalize();
            }
          }
          if(localFlora&&kind<5&&(shaped||side>0)){
            const joint=Vector3.Lerp(split,tip,.68);
            stem(split,joint,thickness*.58,botanical?0:thickness*.19,3);
          }
          const twigWidth=w*(shaped?.49+.27*forks():.94);
          if(botanical)pairedSprays(split,tip,across,twigWidth*(kind===2?.64:kind===0?.77:.82),face,side);
          else spray(split,tip,across,twigWidth,face);
        }
      }
      const spruce=kind===0;
      if(photoFir&&kind<2){
        firWhorls(kind,rand,along,vertex,part,index,vec,shaped?(root,n,x,rise,z,r,t)=>{
          // Unequal whorls create gaps between hanging spruce boughs
          // and leave a shorter lower skirt on pine.
          let reach=openCrown?.65+.36*forks()+.09*t:1;
          if(botanical){
            const tier=Math.round(t*(spruce?16:11));
            const gap=Math.sin(tier*2.12+variant*1.8+x*4-z*2);
            reach*=.94+.11*gap+.12*(habit()-.5);
            // Upper pine whorls spread outwards. A steep rise applied to
            // every side shoot otherwise converges on a spiky terminal tuft.
            rise=rise*(spruce?.87:.61)+(spruce?-.022:.009)*(1-t)+.031*gap;
            if(!spruce)reach*=1.-.18*t*t;
          }
          const end=root.clone().addInPlace(vec(x*reach,0,z*reach));
          if(openCrown)rise+=(spruce?-.048:.041)*(1-t)*reach;
          end.y=Clamp(root.y+rise+(forks()-.5)*.062,.046,1.013);
          const width=(.041+r*.71)*(.84+.31*forks());
          shoot(root,end,n,width,tr*(.24-.16*t),spruce?-.065+.05*t:-.026);
        }:null);
      }else if(spruce||kind>=5){
        // Spruce boughs originate in staggered whorls. Long lower skirts
        // hang below the attachment point, shorter tips turn up at the apex.
        for(let i=0;i<shoots;i++){
          const whorl=Math.floor(i/8);
          const t=spruce?(whorl+.22*rand())*8/shoots:(i+rand())/shoots;
          const a=spruce?i*Math.PI/4+whorl*2.4+rand()*(closeFlora?.63:.38):i*2.39996+rand()*.87;
          const h=base+(.98-base)*t,r=radius(kind,t)*(.74+rand()*.38);
          const x=Math.sin(a),z=Math.cos(a),start=along(h);
          const rise=spruce?(lift+.14*t+rand()*.052)*(1-t):(lift+(rand()-.5)*.115)*(1-t);
          const end=start.clone().add(vec(x*r,rise,z*r));
          if(closeFlora&&spruce)end.y+=r*(detail()-.66)*.19;
          const n=vec(x,.21+t*.9,z).normalize(),w=(.09+r*.54)*(.8+rand()*.36);
          shoot(start,end,n,w,tr*(.26-.16*t),spruce?-.085+.074*t:.038);
        }
      }else{
        // Mature pines concentrate foliage at the ends of high, spreading
        // limbs. Broadleaf trees fork lower, carrying sprays on arching stems.
        const pine=kind===1,birch=kind===2,mountain=kind===3;
        const limbs=pine?13:mountain?14:15;
        for(let i=0;i<limbs;i++){
          const t=(i+rand()*.55)/limbs,a=i*2.39996+rand()*.62;
          const x=Math.sin(a),z=Math.cos(a);
          const h=base+(.935-base)*t,reach=radius(kind,.1+.87*t)*(.78+rand()*.28);
          const basalFork=mountain&&i<4;
          const start=along(basalFork ? .025 : h*.79);
          const joint=along(h).add(vec(x*reach*.34,.01,z*reach*.34));
          const end=along(h).add(vec(x*reach*.72,lift*(1-t),z*reach*.72));
          const girth=tr*(basalFork ? .65 : .41-.19*t);
          stem(start,joint,girth,girth*.6,3);
          stem(joint,end,girth*.6,tr*.095,3);
          const count=Math.floor((i+1)*shoots/limbs)-Math.floor(i*shoots/limbs)-1;
          for(let j=0;j<count;j++){
            const theta=a+(j+rand()*.45-count*.5)*2.9/count;
            const u=Math.sin(theta),v=Math.cos(theta);
            const origin=Vector3.Lerp(joint,end,pine ? .55+rand()*.45 : rand());
            const extent=(.15+rand()*.10)*(1-.30*t*t);
            const rise=(rand()-.48)*(pine ? .10 : .18)+.044*t;
            const tip=origin.clone().add(vec(u*extent,rise,v*extent));
            if(closeFlora){
              const droop=birch?.1:pine?-.024:.045;
              tip.y-=droop*detail()*(1.-t);
            }
            tip.y=Math.min(1.,tip.y);
            const width=(pine ? .29 : botanical ? .238 : .275)*(.74+rand()*.45);
            const n=vec(u,.27+.78*t,v).normalize();
            shoot(origin,tip,n,width,tr*.12,birch ? (botanical?-.058:-.11) : pine ? -.036 : -.045);
          }
        }
      }
      // Reserve the straight terminal leader for spruce. A pine or
      // broadleaf crown ends in a shorter, splayed pair of shoots.
      const forked=kind>0&&kind<5;
      const apex=along(forked ? .89 : .78), spread=forked ? .125 : 0;
      spray(apex,along(1.02).add(vec(0,0,spread)),vec(1,0,0),.18,up);
      spray(apex,along(1.02).add(vec(spread,0,-spread*.6)),vec(0,0,1),.18,up);
    }else if(cinematic&&kind<5){
      stem(along(-.035),along(base+.29),tr,.012,4);
      // Cluster U carries the whorl index for per-instance deformation.
      const stand=regional&&localFlora&&detailedFlora;
      if(stand)standCrown(kind,variant,along,rand,vertex,part,index);
      else branchedCrown(kind,along,rand,vertex,part,index,localFlora?variant:-1);
      if(detailedFlora&&!stand){
        // Cut uneven skirts into each closed lobe. Preserve its poles
        // and vertex sharing to avoid opening seams under backface culling.
        for(let i=0;i<part.length;i++){
          if(part[i]!==2||uv[i*2+1]===0||uv[i*2+1]===1)continue;
          const reach=detail()-.5;
          const scale=1+reach*(kind===0?.52:.35);
          position[3*i]*=scale;position[3*i+2]*=scale;
          position[3*i+1]=Math.min(.986,position[3*i+1]-reach*.095);
          const n=vec(normal[3*i],normal[3*i+1]-reach*.79,normal[3*i+2]).normalize();
          n.toArray(normal,3*i);
        }
      }
      for(const sign of [-1,1]){
        const y=base*(.64+.22*rand()),a=sign*1.61+rand()*.65;
        const k=part.length,tip=along(y).add(vec(Math.cos(a)*.21,.035*sign,Math.sin(a)*.21));
        const n=vec(-Math.sin(a),.23,Math.cos(a)).normalize();
        vertex(along(y-.009),n,0,0,0);
        vertex(along(y+.009),n,0,1,0);
        vertex(tip,n,1,.5,0);
        index.push(k,k+1,k+2,k,k+2,k+1);
      }
    }else{
      // Six uneven crown rings with flared branch tips and a pinched base.
      stem(along(-.035),along(base+.29),tr,.012,4);
      const sides=7,radii=treeRadii[kind];
      const heights=kind===0?[0,.11,.25,.36,.61,.82,1]:[0,.17,.34,.58,.78,.92,1];
      const bottom=kind===0 ? .08 : kind===2 ? .22 : base;
      for(let j=0;j<=6;j++){
        const t=j/6,ringHeight=bottom+(1-bottom)*(radii?heights[j]:t);
        for(let i=0;i<sides;i++){
          const a=(i+j*.31+rand()*.23)*2*Math.PI/sides,x=Math.cos(a),z=Math.sin(a);
          const k=part.length,tip=j===6;
          const h=ringHeight+(tip?0:(rand()-.5)*(radii ? .095 : .115));
          const r=radii ? radii[j]*(.82+rand()*.32)
            : tip ? .015 : j===0 ? .085 : radius(kind,(j-.65)/6)*(.89+rand()*.38);
          const n=vec(x,t*.95+(rand()-.5)*.6,z).normalize();
          vertex(along(h).add(vec(x*r,0,z*r)),n,i/sides,t,2);
          if(j){const l=i===sides-1?k+1-sides:k+1;index.push(k-sides,k,l,l,l-sides,k-sides);}
        }
      }
    }
  }
  const g=plantTemplate(position,uv,index,normal,part);
  g.name=SPECIES[kind]+' LOD '+level+' / '+variant;
  return g;
}
