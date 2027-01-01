import {yardPixel} from '../bjorli/yard-map.js';
import {materialExtent} from '../bjorli/te3-trial.js';
import {forestWeight,valleyTree,crownSpread} from '../bjorli/bjorli-forest.js';
import {vegetationKernel,candidates} from './vegetation-wasm.js';
import {m75,m76,m78} from '../bjorli/field-features.js';
import {fringeScale} from '../bjorli/m78.js';
import {clubhouseTrees} from '../bjorli/m74-trees.js';
import {BJORLI_VEGETATION_EXCLUSIONS} from '../bjorli/bjorli-vegetation-exclusions.js';
import {BJORLI_RUNWAY} from '../bjorli/bjorli-airfield-layout.js';
import {isBjorliApronArea} from '../bjorli/bjorli-apron-height.js';
import {vegetationAreaContains} from './vegetation-studio-data.js';
import {decodeSR16} from './sr16.js';

// Same east/south metre frame as the photographic clipmaps. These spatial
// indexes only veto visual placements. No write back to thermal land classes.
const cell = 96;
const key = (x,z) => x + z*65536;
function contains(ring,x,z) {
  let odd=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const a=ring[i],b=ring[j];
    if((a[1]>z)!==(b[1]>z) && x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]) odd=!odd;
  }
  return odd;
}
export function createVegetationExclusionIndex({polygons=[],buildings=[],segments=[],coverage}) {
  const cells=new Map();
  function add(test,minX,minZ,maxX,maxZ) {
    for(let z=Math.floor(minZ/cell);z<=Math.floor(maxZ/cell);z++)
      for(let x=Math.floor(minX/cell);x<=Math.floor(maxX/cell);x++) {
        const k=key(x,z);
        if(!cells.has(k)) cells.set(k,[]);
        cells.get(k).push(test);
      }
  }
  for(const ring of polygons) {
    const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
    add((x,z)=>contains(ring,x,z),Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs));
  }
  for(const [cx,cz,r] of buildings) add((x,z)=>(x-cx)**2+(z-cz)**2<=r*r,cx-r,cz-r,cx+r,cz+r);
  for(const [a,b,c,d,r] of segments) {
    const u=c-a,v=d-b,length=u*u+v*v||1;
    add((x,z)=>{
      const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/length));
      return (x-a-t*u)**2+(z-b-t*v)**2<=r*r;
    },Math.min(a,c)-r,Math.min(b,d)-r,Math.max(a,c)+r,Math.max(b,d)+r);
  }
  return (x,z,cover=0)=>{
    if(coverage&&(x<coverage[0]||x>coverage[2]||z<coverage[1]||z>coverage[3])) return !cover;
    const list=cells.get(key(Math.floor(x/cell),Math.floor(z/cell)));
    if(list) for(let i=0;i<list.length;i++) if(list[i](x,z))return true;
    return false;
  };
}
export const isMappedVegetationExclusion=createVegetationExclusionIndex(BJORLI_VEGETATION_EXCLUSIONS);

// Look beyond the exact trunk veto. A shared, staggered grid picks up the
// margins of roads, buildings and other mapped clearings. A habitat
// refresh discards this cache together with the old settlement masks.
function clearingDistance(worldCover,isExcluded,bjorli) {
  const step=6,side=64;
  const cache=new Uint8Array(side*side);
  // World-space lattice indices, including the halo of the 256 m tile.
  // Direct plant calls and interleaved generators can revisit other tiles.
  const tags=new Float64Array(cache.length);
  function blocked(x,z){
    const cover=worldCover(x,z);
    return cover===50||bjorli&&isMappedVegetationExclusion(x,z,cover)||isExcluded?.(x,z,cover);
  }
  return (x,z)=>{
    let nearest=225;
    const row=Math.round(z/step);
    for(let j=row-2;j<=row+2;j++){
      const sz=j*step,dz=sz-z;
      const offset=(j&1)*step*.5,col=Math.round((x-offset)/step);
      for(let i=col-2;i<=col+2;i++){
        const sx=i*step+offset,dx=sx-x,d2=dx*dx+dz*dz;
        if(d2>=nearest)continue;
        const slot=(i&(side-1))+side*(j&(side-1)),tag=key(i,j);
        if(!cache[slot]||tags[slot]!==tag){
          tags[slot]=tag;
          cache[slot]=blocked(sx,sz)?2:1;
        }
        if(cache[slot]===2){
          if(d2<3.5*3.5)return 0;
          nearest=d2;
        }
      }
    }
    // Refine the inner verge between grid points so a shrub or a small
    // crown cannot lean across a nearby road simply due to grid alignment.
    if(nearest<81&&(blocked(x-2.5,z)||blocked(x+2.5,z)||blocked(x,z-2.5)||blocked(x,z+2.5)))return 0;
    return Math.sqrt(nearest);
  };
}

export const SPECIES=['spruce','pine','birch','mountain','deciduous','shrub','heather','grass'];
// Short-range ground meshes only. Keep these out of the editor's species
// list and out of the tree atlas. Page keys reserve three variants per type.
export const GRAVEL=8, LITTER=9;
export const FLOOR_PROBE=.55;
// A seed never depends on camera, level, order of generation or graphics preset.
function hash(v) {
  v=Math.imul(v^(v>>>16),0x7feb352d);
  v=Math.imul(v^(v>>>15),0x846ca68b);
  return (v^(v>>>16))>>>0;
}
export const random=(seed,channel)=>hash(seed+Math.imul(channel,0x9e3779b9))/4294967296;
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=v=>Math.min(1,Math.max(0,v));
function smooth(t){t=clamp(t);return t*t*(3-2*t);}
function noise(x,z,span,salt) {
  x/=span; z/=span;
  const a=Math.floor(x),b=Math.floor(z),u=smooth(x-a),v=smooth(z-b);
  const id=Math.imul(a,73856093)+salt;
  return mix(mix(random(id,b),random(id+73856093,b),u),mix(random(id,b+1),random(id+73856093,b+1),u),v);
}
export const TILE=256, SAMPLES=4096, STRIDE=12;
const speciesHeights=[15.8,14.3,12.2,6.6,13.7,2.25,.51,.34,.105,.037];
const proportions=[.40,.48,.54,.73,.65,1.19,1.72,1.62,6.7,13];
// Inferred summer site parameters, not measured species or forest heights.
const treelines={ENML:735,ENOP:1020,ENBM:960,ENRI:1060,ENSM:950,LFNS:1850,LFJF:1710,NZOA:1250};
// A small keyed Feistel permutation visits each jittered 4 m cell exactly
// once. Short, sparse prefixes have no repeating sub-grid at high altitude.
function permute(i,salt){
  let x=i&63,z=i>>6;
  for(let round=0;round<4;round++){
    const q=x^(hash(salt+z+round*64)&63);
    x=z;z=q;
  }
  return x+64*z;
}

// Summer appearance in the ENLB east/south frame. Broad west and
// northwest gradients approximate maritime influence, including the
// fjords west of Bjorli. This is a visual prior, not a climate map.
export function maritimeInfluence(x,z){
  return smooth((18000-x-.68*z)/104000);
}

// Local ENLB east/south metres, before the renderer applies the site frame.
export function forestBlend(x,z){
  return smooth((materialExtent-Math.max(Math.abs(x),Math.abs(z)))/48);
}

export function createHabitat({yards,bjorliForest=false,regionalFlora=false,summer=false,norwegian=false,location,worldCover,sr16,sampleHeight,sampleColor,sampleLandClass,isExcluded,isWater,speciesAt,settings,exclusions=[],cinematicTrees=false,studioOnly=false,forestRealism=false,understory=false,rockPlants=false,te3Forest=false}) {
  if(typeof window!=='undefined')void vegetationKernel.load();
  const bjorli=location.icao==='ENLB',nordic=location.lat>57;
  const distanceToClearing=clearingDistance(worldCover,isExcluded,bjorli);
  const detailed=bjorli&&cinematicTrees&&!studioOnly;
  const layered=bjorli&&forestRealism&&!studioOnly;
  const siteLimit=location.treelineM??treelines[location.icao]??(nordic?1050:1750);
  const rw=bjorli?BJORLI_RUNWAY:location, heading=(rw.headingDeg||0)*Math.PI/180,s=Math.sin(heading),c=Math.cos(heading);
  const halfLength=(rw.lengthM??rw.runwayM??0)*.5, halfWidth=(rw.widthM??25)*.5;
  const forced=SPECIES.indexOf(settings.species);
  const regional=norwegian&&layered&&forced<0;
  const heath=regional&&rockPlants;
  // OSM land use is a secondary veto. Cache large forest polygon queries by
  // small cell, while roads, buildings, water and fields use precise tests.
  const landCache=new Map();
  function mapped(x,z) {
    if(!sampleLandClass)return 0;
    if(!bjorli&&location.icao!=='VÅGÅ'&&location.icao!=='SHOWCASE')return sampleLandClass(x,z);
    const k=key(Math.floor(x/12),Math.floor(z/12));
    if(!landCache.has(k)){
      // Long cross-country flights must not retain every visited 12 m cell.
      if(landCache.size>=131072)landCache.clear();
      landCache.set(k,sampleLandClass(Math.floor(x/12)*12+6,Math.floor(z/12)*12+6));
    }
    return landCache.get(k);
  }
  function plant(out,i,x,z,seed,rank,ground=false,explicit=null,meadow=false) {
    // Query the exact coordinates that the packed GPU instance will use,
    // including for seeds within a few millimetres of a mask boundary.
    x=Math.fround(x);z=Math.fround(z);
    const cover=worldCover(x,z);
    // Refine mixed built-up pixels only in the mapped planting margin.
    // The exact building, road, runway and water vetoes below still apply.
    const yard=bjorli&&yards&&!explicit&&forced<0?yardPixel(yards,x,z):0;
    let garden=false;
    if(yard){
      if(yards[yard]>40||yards[yard+2]>16)return 1;
      const lawn=yards[yard+1],margin=yards[yard+3];
      garden=margin>73&&lawn>40&&(!cover||cover===50||cover===30||cover===10||cover===20);
      if(garden){
        const draw=random(seed,43);
        if(random(seed,41)>margin/255*(ground?meadow?.42:.24:.78))return 2;
        const tree=!ground&&draw<.49;
        explicit={species:tree?(draw<.31?'birch':'pine'):ground&&meadow?'grass':'scrub',
          height:(tree?4.8:ground&&meadow?.07:.54)*(1+random(seed,46)*1.24)};
      }else if(lawn>105&&!ground)return 2;
    }
    // WorldCover 60 is bare or sparsely vegetated, 100 is moss/lichen.
    // They support scattered ground details only, never tree placement.
    const fineGrass=(bjorliForest&&layered||regionalFlora)&&meadow&&!detailed&&!summer;
    const floor=(detailed||summer&&meadow&&heath||fineGrass)&&ground&&forced<0&&!explicit;
    // Only the short-range floor grid can populate sparse stone and lichen.
    // Keep a sparse deterministic subset before querying DEM or exclusions.
    const heathFloor=heath&&ground&&!explicit&&!meadow;
    const sparse=heathFloor&&(cover===60||cover===100);
    if(sparse&&!floor&&random(seed,30)>(cover===60?.12:.34))return 2;
    // The 10 m land-cover cells mix buildings, gravel and individual
    // crowns here. Only the fixed club placements may refine those cells.
    const clubTree=bjorli&&explicit&&(cover===50||cover===60)&&clubhouseTrees.includes(explicit);
    if(cover>=40&&!garden&&!clubTree&&!sparse&&!(floor&&!fineGrass&&(cover===60||cover===100)))return 1;
    const dx=x-(rw.centerX||0),dz=z-(rw.centerZ||0);
    const clearance=Math.max(Math.abs(dx*s-dz*c)-halfLength-(ground?8:85),
      Math.abs(dx*c+dz*s)-halfWidth-(ground?4:38));
    if(halfLength&&clearance<0)return 1;
    // The garden mask already removes road, wall and path buffers at 1 m.
    // The default forest mask uses circles as large as 53 m at the hotel.
    if(bjorli&&(isBjorliApronArea(x,z)||!garden&&isMappedVegetationExclusion(x,z,cover)))return 1;
    if(isExcluded?.(x,z,cover))return 1;
    for(const area of exclusions)if(vegetationAreaContains(area,x,z))return 1;
    const land=mapped(x,z);
    if(land===5||!garden&&(land===4||land===6))return 1;
    if(!ground&&!explicit&&(cover===30||land===3))return 2;
    const y=sampleHeight(x,z);
    if(!Number.isFinite(y)||isWater?.(x,z,y))return 1;
    const msl=y+location.elevationM;
    const limit=typeof siteLimit==='function'?siteLimit(x,z):siteLimit;
    if(msl>=limit+(floor||heathFloor?320:0))return 2;
    const rgb=sampleColor?.(x,z);
    let green=0;
    if(rgb) {
      const [r,g,b]=rgb;
      green=g-(r+b)*.5;
      if((r+g+b>2.18&&green<.06)||(b>g+.055&&b>r+.07))return 2;
    }
    if(!cover&&!land&&!explicit && (!rgb||green<.035||rgb[1]>.43))return 2;
    const stand=noise(x,z,152,744),patch=noise(x,z,39,765);
    let abundance=smooth((.54*stand+.46*patch-.19)*2.45);
    const alpine=smooth((msl-limit+245)/245);
    let probability=ground ? .38+.54*patch : land===7 ? .21 : cover===20||land===2 ? .28 : .96;
    probability*= (.16+.84*abundance)*(1-alpine*.87);
    // Metre-scale tussocks and openings within the larger stand. Sample
    // world coordinates so patches continue across understory tile edges.
    const tuft=ground?smooth((noise(x,z,4.8,1473)-.27)*2.25):1;
    if(floor){
      // A summer heath band continues above the trees. Retain patches
      // of short vegetation on sparse ground without filling scree.
      const band=1-smooth((msl-limit-70)/250);
      probability=(cover===60?.31:cover===100?.43:.84)*(.22+.85*tuft)*(.7+.4*patch)*band;
    }else if(sparse){
      probability=(.12+.68*tuft)*(.5+.5*patch)*(1-smooth((msl-limit-70)/250));
    }else if(ground)probability*=.13+1.25*tuft;
    // Keep ground cover, mapped scrub and hand-placed trees independent.
    // A missing inventory observation leaves the original habitat intact.
    const packed=!ground&&!explicit&&sr16&&cover!==20&&land!==2&&land!==7&&sr16(x,z);
    const stock=packed?decodeSR16(packed):null;
    const regionalTree=regional&&!ground&&!explicit&&cover!==20&&land!==2;
    if(stock){
      if(stock.harvest||stock.stems===0||stock.height===0)return 2;
      // 4 m jitter cells allow 625 visible crowns/ha before LOD thinning.
      // More than one inventoried stem can contribute to the same crown.
      const fill=stock.canopy!==null?stock.canopy/100:abundance;
      const occupancy=stock.stems!==null?1-Math.exp(-stock.stems/540):fill;
      abundance=.78*fill+.22*abundance;
      probability=(.68*occupancy+.32*fill)*(.68+.32*abundance)*(1-.42*alpine);
    }
    if(fineGrass){
      // Distribute short sedges between the taller clumps. Retain all
      // road, runway, water and rock vetoes from the normal ground pass.
      probability=(.31+.47*tuft)*(.86+.22*patch)*(1-alpine);
    }
    if(meadow&&floor){
      // Sparse bare-ground cells at the airfield have patches of cut
      // grass between exposed soil. Keep upland scree sparse.
      if(cover===60&&msl<limit-110)probability=.34+.45*tuft;
      else if(cover===30||land===3)probability=Math.max(probability,.46);
    }
    if(rgb)probability*=.85+.15*smooth((green+.02)/.1);
    // The Bjorli photo layer is display-only. On sparse rock infer
    // small pockets from the same metre-scale noise as the heath.
    const pocket=summer&&heath&&floor&&meadow&&clearance>22&&land!==3&&
      (cover===10||cover===20||land===2||cover===100||cover===60&&tuft>.32&&patch>.24);
    const originalProbability=probability;
    if(pocket)probability=Math.max(probability,(.22+.46*tuft)*(1-smooth((msl-limit-70)/250)));
    const acceptance=explicit?0:random(seed,1);
    if(acceptance>probability)return 2;
    const probe=floor||heathFloor ? FLOOR_PROBE : 6;
    const hx=sampleHeight(x+probe,z),hz=sampleHeight(x,z+probe);
    if(!Number.isFinite(hx)||!Number.isFinite(hz))return 2;
    const gx=(hx-y)/probe,gz=(hz-y)/probe,slope=gx*gx+gz*gz;
    // Slope is squared rise/run. Avoid pasture, level scree and sheer walls.
    const shelf=heath&&!explicit&&!meadow&&clearance>22&&land!==3&&
      slope>.13&&slope<1.65&&(cover===10||cover===20||sparse||land===2);
    const dwarf=shelf&&ground&&tuft>.22&&random(seed,31)<.31+.54*patch;
    if(heathFloor&&!floor&&!dwarf&&(sparse||msl>=limit))return 2;
    const scrub=shelf&&!ground&&!stock&&random(seed,32)<smooth((slope-.15)/.6)*(.32+.55*patch);
    // Reuse the near meadow grid on green shelves. Its short tufts can
    // grow between shrubs above the normal meadow slope cutoff.
    const infill=pocket&&slope<1.65&&(cover!==60||slope>.13);
    if(!infill&&acceptance>originalProbability)return 2;
    if(!infill&&!dwarf&&!scrub&&(slope>.95||(!explicit&&random(seed,4)<smooth((slope-.32)/.63))))return 2;
    // Reuse existing stand noise and ground probes. Sheltered pockets
    // retain taller woodland. South faces rise towards the north (-z).
    // A mapped stand always wins over this inferred local forest edge.
    const coast=regionalTree?maritimeInfluence(x,z):0;
    let fringeLevel=alpine;
    if(regionalTree){
      const edge=limit-315*coast+66*(stand-.5)+34*(patch-.5)-62*slope-38*gz;
      fringeLevel=smooth((msl-edge+200)/200);
      if(!stock&&acceptance>=probability*(1-fringeLevel*fringeLevel))return 2;
    }
    const valley=bjorliForest&&layered&&!ground&&!explicit&&forced<0?forestWeight(x,z):0;
    const roll=noise(x,z,265,919)*.6+random(seed,5)*.4;
    let kind;
    if(explicit?.species)kind=explicit.species==='scrub'?5:Math.max(0,SPECIES.indexOf(explicit.species));
    else if(forced>=6)kind=forced;
    else if(ground)kind=cover===30||land===3||random(seed,9)>.11?7:6;
    else if(forced>=0)kind=forced;
    else if(cover===20||land===2)kind=5;
    // SR16R reports the dominant group. Individual broadleaf forms and
    // occasional companion trees are stable visual inferences.
    else if(stock){
      const group=stock.group;
      const broad=fringeLevel>random(seed,6)?3:roll<.74-.14*coast?2:4;
      kind=group===3?broad:random(seed,12)<.09?broad:group-1;
    }
    else if(valley>random(seed,57)&&!speciesAt){
      kind=valleyTree(roll,stand,patch,fringeLevel,random(seed,6));
    }
    else if(regionalTree&&!speciesAt){
      // Open inland pine groves, birch and mixed hardwoods towards
      // the fjords. Keep the existing spatially correlated species roll.
      if(fringeLevel>random(seed,6))kind=fringeLevel>.87?5:3;
      else kind=roll<.28+.07*coast?0:roll<.68-.24*coast?1:roll<.89-.15*coast?2:4;
    }
    else if(nordic&&alpine>random(seed,6))kind=alpine>.85?5:3;
    else if(speciesAt)kind=speciesAt(x,z,roll);
    else if(nordic)kind=roll<.41?0:roll<.71?1:roll<.92?2:4;
    else if(location.icao==='LSZX'||location.icao==='EDER')kind=roll<.26+alpine*.5?0:roll<.42?1:4;
    else kind=roll<.58?1:4;
    // Select tree slots before cinematic regeneration replaces some with
    // saplings or scrub. All detail modes must retain the same positions.
    const naturalTree=!ground&&kind<5&&forced<0&&!studioOnly&&(!explicit||garden);
    let edge=0,edgeBrush=false;
    if(naturalTree){
      const draw=random(seed,61),keep=.84-.14*abundance;
      if(draw>keep)return 2;
      // The garden mask already resolves drives and walls at one metre.
      if(!garden){
        const distance=distanceToClearing(x,z);
        if(!distance)return 2;
        // Adjacent stems share a ragged shelter line. Keep the original
        // inner setback and full-density forest beyond the 15 m margin.
        if(distance<15){
          const thicket=noise(x,z,13,2389);
          const t=(distance-3)/12;
          edge=1-smooth(t+(.5-thicket)*1.65*t*(1-t));
          if(draw>keep*(1-.78*edge)){
            // Reuse a few shaded positions for low clumps between groups
            // of trees, with gaps for verges and entrances.
            if(random(seed,64)>=.58*smooth((thicket-.36)*2.55))return 2;
            edgeBrush=true;
            kind=5;
          }
        }
      }
    }
    let age=(.63+.48*random(seed,3)+.21*stand)*(ground?.63+.53*tuft:1);
    let juvenile=false;
    // Retain the accepted 1 m ground samples, independent of the tree
    // pass. Woodland openings support taller heather than dark interiors.
    // Keep grass short on harvested ground and beside the runway.
    let floorLight=1;
    const localFloor=(understory&&layered||regionalFlora)&&!detailed&&!meadow&&ground&&forced<0&&!explicit;
    if(localFloor){
      const woodland=cover===10||cover===20||(!cover&&(land===1||land===2));
      const record=woodland&&sr16?.(x,z);
      const inventory=record?decodeSR16(record):null;
      const shelter=(inventory?.canopy??(100*abundance))*.01;
      const clump=smooth((noise(x,z,9,347)-.28)*2.5);
      const margin=smooth((clearance-6)/27);
      const woody=woodland&&!inventory?.harvest&&land!==3&&margin>0;
      const brush=woody&&random(seed,26)<margin*(.08+clump*(.62-.36*shelter));
      kind=brush?6:7;
      age*=brush ? .76+.84*clump-.29*shelter :
        (.28+.72*margin)*(inventory?.harvest ? .62 : woodland ? .70+.56*tuft : 1);
      floorLight=woodland ? .71+.32*(1-shelter)+.11*tuft : .90+.21*tuft;
    }
    if(floor){
      const surface=random(seed,18);
      const forest=msl<limit&&(cover===10||!cover&&land===1);
      const verge=clearance<22;
      if(fineGrass){
        kind=7;
        age*=.46+.24*tuft;
        floorLight=forest?.96:1.12;
      }else if(verge){
        kind=7;age*=.26+.35*smooth(clearance/22);
      }else if(cover===60){
        kind=!meadow&&surface<.55?GRAVEL:7;
        age*=.42+.36*tuft;
      }else if(forest&&surface<.23)kind=LITTER;
      else if(surface>.97-.17*slope)kind=GRAVEL;
      else if((cover!==30&&land!==3)||alpine>.5){
        kind=random(seed,19)<.09+.39*alpine+.15*patch?6:7;
      }
    }else if(detailed&&!explicit&&forced<0&&kind<5){
      // Replace a fraction of same-age stems, keeping the deterministic
      // sample count and all exclusions. Local groups share the same stage
      // of growth. Mature stands still use the SR16 dominant height.
      const opening=Math.max(1-abundance,1-smooth(clearance/22),alpine*.68);
      const cohort=smooth((noise(x,z,18,143)-.42)*3.2);
      if(random(seed,15)<cohort*(.17+.82*opening)){
        if(random(seed,16)<.24+.46*opening)kind=5;
        else{
          juvenile=true;
          // Only regeneration can change companion species in measured
          // stands. Preserve the inventory-derived mature tree exactly.
          if(stock&&stock.group!==3&&noise(x,z,42,379)>.64)kind=alpine>.52?3:2;
        }
      }
    }
    // Keep inventoried stems and authored plants. Use the existing tree
    // slots for low scrub on open shelves and the floor slots for heather.
    if(scrub){
      kind=5;juvenile=false;
      age=.46+.38*patch+.26*random(seed,33);
    }
    if(dwarf){
      kind=6;
      age=(.34+.48*tuft+.32*random(seed,34))*(1-.24*alpine);
      floorLight=.78+.42*patch;
    }
    if(meadow){
      // A second pass of short grass only, after all normal exclusions.
      if(infill&&kind!==GRAVEL){
        kind=7;
        age*=.76+.41*tuft;
      }
      if(!floor||kind!==7)return 2;
      age*=.56+.35*random(seed,20);
    }
    const measuredStand=stock?.height!=null&&kind<5;
    let height=measuredStand?stock.height*(.76+.42*random(seed,3)+.06*stand):
      explicit?.height??speciesHeights[kind]*age*(1-alpine*.23)*(.77+.26*abundance);
    if(m78&&bjorli&&!measuredStand&&!explicit&&forced<0&&kind<5&&!juvenile){
      const scale=fringeScale(abundance,patch,random(seed,37));
      if(scale<.64&&kind<2)kind=2;
      height*=scale;
    }
    if(localFloor)height=Math.min(height,kind===6 ? 1.05 : .52);
    if(edgeBrush)height=(.68+1.65*random(seed,65))*(1-.32*edge);
    if(juvenile)height*=.18+.23*random(seed,17)+.17*noise(x,z,23,171);
    else if(detailed&&!measuredStand&&!explicit&&forced<0&&kind<5)height*=.82+.36*noise(x,z,47,173);
    // A forest inventory cell describes a stand. Separate suppressed and
    // dominant crowns without adding stems or changing a single ground mask.
    // World-space substands are shared across generation and LOD boundaries.
    let shade=explicit?.shade??(.74+stand*.26+random(seed,10)*.26);
    if(layered&&!explicit&&!ground&&forced<0&&kind<5){
      const grove=smooth((noise(x,z,31,191)-.22)*1.72);
      const exposed=smooth((slope-.08)*2.6);
      const fringe=regionalTree?fringeLevel:smooth((msl-limit+164+48*(grove-.5)+24*exposed)/164);
      // Move from tall birch to lower mountain birch in irregular patches.
      // A measured conifer retains its assigned group and dominant height.
      if(kind>=2&&random(seed,24)<fringe)kind=3;
      if(!measuredStand)height*=1-.49*fringe;
      const chance=.07+.21*grove*abundance;
      const suppressed=!juvenile&&random(seed,25)<chance;
      if(suppressed)height*=.41+.32*random(seed,26);
      // Keep expected height in a mature cell unchanged after splitting it.
      else if(!juvenile)height*=1+.43*chance/(1-chance);
      // Denser clumps have deeper shade. Brighten the open birch fringe
      // while keeping the same species and light cues on distant impostors.
      shade*=(.86+.26*patch+.12*(.5-abundance))*
        (kind===0?.90:kind===1?1:1.10)*(juvenile||suppressed?.74:1.04);
    }
    // Feather the clear-cut edge with shorter cohorts in existing slots.
    // Preserve surveyed dominant heights, explicit trees and every veto.
    if(m75&&bjorli&&!ground&&!explicit&&forced<0&&kind<5&&clearance<84){
      const rim=1-smooth(clearance/84);
      const group=noise(x,z,17,433);
      if(!measuredStand)height*=1-rim*(.12+.52*group);
      shade*=1+rim*(.32*group-.22);
    }
    // 3 vec4s per instance. Slope also grounds the projected shadow quad.
    out[i]=x;out[i+1]=y;out[i+2]=z;out[i+3]=height;
    out[i+4]=height*proportions[kind]*(.82+.45*random(seed,7));
    if(dwarf)out[i+4]*=1.28;
    if(floor&&kind===7)out[i+4]*=fineGrass?3.9-.8*tuft:meadow?2.55:1.85;
    // Spread shorter grasses into loose mats within the accepted slots.
    if(localFloor&&kind===7&&(bjorliForest||regionalFlora))out[i+4]*=1.19+.48*tuft;
    if(infill)out[i+4]*=1.22;
    if(measuredStand&&!juvenile&&stock.canopy!==null){
      // Compensate for merging stems in closed stands while preserving
      // narrow spruce, spreading pine and the wider broadleaf envelope.
      const diameter=Math.sqrt(4*stock.canopy*100/(Math.PI*625*Math.max(.1,probability)));
      out[i+4]*=Math.max(.76,Math.min(1.35,diameter/(height*.46)));
    }
    if(regionalTree&&kind<5){
      // One silhouette and light value for near meshes, distant crowns
      // and shadows. Vary each grove without extra instances or GPU work.
      const open=1-abundance;
      const spread=kind===0 ? .88 : kind===1 ? .98+.20*open : kind===3 ? 1.10 : 1;
      out[i+4]*=spread*(.89+.22*patch);
      shade*=(.89+.22*stand+.12*(patch-.5))*
        (kind===0 ? .94 : kind===1 ? 1.06-.09*coast : 1.05+.06*fringeLevel);
    }
    // Let groups of exposed birch spread out, with narrower spruce in
    // sheltered stands. The same diameter drives meshes and billboards.
    if(m76&&bjorli&&kind<5&&!explicit&&forced<0&&clearance<330){
      const edge=1-smooth(clearance/330);
      const gap=1-abundance;
      const variation=(patch-.5)*.27;
      out[i+4]*=1+edge*(variation+(kind>=2?.21*gap:kind===0?-.105:.035));
      shade*=1+edge*(.14*gap-.09*stand+variation*.55);
    }
    if(valley&&kind<5){
      out[i+4]*=1+valley*(crownSpread(kind,patch,abundance,fringeLevel)-1);
      // Group exposure by stand instead of scattering bright single crowns.
      shade*=1+valley*(.30*(stand-.5)+.15*(patch-.5));
    }
    // Apply after canopy compensation so it cannot widen a shorter tree
    // back over a roof. Keep measured interior heights and explicit trees.
    if(naturalTree&&kind<5){
      const growth=measuredStand?1:.82+.12*random(seed,62);
      const rimScale=Math.min(.64,(5+4*random(seed,63))/Math.max(.01,height));
      const scale=growth*mix(1,rimScale,edge);
      out[i+3]*=scale;
      out[i+4]*=scale*.88*(1-.26*edge);
    }
    const blend=te3Forest&&layered&&!explicit&&!meadow&&forced<0?forestBlend(x,z):0;
    if(blend&&naturalTree&&kind<5){
      // The lower canopy already receives neighbour occlusion and cloud
      // transmission in the lighting pass. Ease the baked stand darkening,
      // keeping the relative ordering of trees and the measured heights.
      const exposure=.58*patch+.42*random(seed,71);
      const target=kind===0?1.42:kind===1?1.30:.98;
      shade=mix(shade,.48*shade+.52*target+.22*(exposure-.5),blend);
      out[i+4]*=1-blend*(kind===0?.26:kind===1?.19:.22)*(1-random(seed,72));
    }else if(blend&&ground&&clearance>22&&!dwarf&&land!==3&&(kind===6||kind===7)&&
             (cover===10||cover===20||!cover&&(land===1||land===2))){
      // Grow the existing heather and grass in groups under the canopy.
      // Retain the gaps between groups and the current triangle count.
      const cluster=blend*tuft*smooth((patch-.17)*2.1)*smooth((clearance-22)/23);
      const heather=kind===6;
      const growth=Math.min(heather?1.05:.44,height*(heather?1.62:1.31));
      out[i+3]=mix(height,Math.max(height,growth),cluster);
      out[i+4]*=1+cluster*(heather?.48:.24);
      floorLight*=1+.13*cluster;
    }
    out[i+5]=random(seed,8);out[i+6]=kind;out[i+7]=shade*floorLight;
    out[i+8]=gx;out[i+9]=gz;out[i+10]=abundance;out[i+11]=rank;
    return 0;
  }
  // A separate, short-range understory stream uses the same habitat and lighting.
  function* generate(tile,count,ground=false) {
    const {tx,tz}=tile,start=tile.samples||0;
    landCache.clear();
    const data=new Float32Array((count-start)*STRIDE+(tile.data?.length||0));
    let offset=tile.data?.length||0;
    if(offset)data.set(tile.data);
    const salt=hash(Math.imul(tx,1122367)^Math.imul(tz,55273)^(tile.meadow?0x917d:ground?0x3672:0));
    const span=tile.meadow?16:ground?64:TILE;
    const batch=candidates(start,count,salt,tx,tz,span);
    for(let n=start;n<count;n++) {
      if((n&31)===0)yield;
      const offset3=(n-start)*3,seed=batch?batch[offset3+2]:hash(salt+n),p=batch?0:permute(n,salt);
      const x=batch?batch[offset3]:span*(tx+((p&63)+.06+.88*random(seed,0))/64);
      const z=batch?batch[offset3+1]:span*(tz+((p>>6)+.06+.88*random(seed,2))/64);
      const reason=plant(data,offset,x,z,seed,(n+.5)/SAMPLES,ground,null,tile.meadow);
      if(!reason)offset+=STRIDE;
      else if(reason===1)tile.mappedRejected++;
      else tile.classifierRejected++;
    }
    tile.samples=count;
    tile.data=data.slice(0,offset);
  }
  return {generate,plant};
}
