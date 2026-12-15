import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {urbanGeometry} from '../src/scenery/molde/molde-urban.js';
import {cityFrame,buildCityLandmark} from '../src/scenery/molde/molde-city-landmarks.js';
import {buildMoldeLandmark} from '../src/scenery/molde/molde-landmarks.js';

// The September review ranked these OSM footprints before 16 were promoted
// to authored landmarks. Bind the observations to their original IDs so a
// fresh ranking cannot shift roof descriptions to unrelated buildings.
const roofSurvey=[
 ['183284347','Pale silver/white and dark charcoal sections; rooflight rows'],
 ['647795086','Grey with substantial dark solar-panel arrays'],
 ['r13126942','Mixed light/medium/dark grey roof plates'],
 ['182591921','Bright silver/white; repeated rooflights'],
 ['976350862','Dark grey compound roofs'],
 ['976348116','Dark grey and bright white roof sections'],
 ['r13126943','Grey flat roofs; plant boxes'],
 ['173353997','Dark grey with lighter perimeter sections'],
 ['173360542','Grey warehouse roofs'],
 ['121271819','Broad grey roof; lower end volume'],
 ['172567329','Broad dark roof'],
 ['375783901','Broad dark roof; lower volumes'],
 ['179060257','Pale silver shallow-pitched roof'],
 ['802420811',null],
 ['401863788','Grey multi-wing roofs; inset strip'],
 ['241256139','Dark grey parallel raised strips'],
 ['477258059','Grey flat roofs; long pale raised strip'],
 ['976337539','Grey roof plates'],
 ['320343049','Stepped/angled grey roofs'],
 ['173353998','Stepped grey roofs; raised blocks'],
 ['945979333','Irregular grey roof compound'],
 ['83951046','Dark northern and light grey southern roof; bright central strip'],
 ['393295960','Angular/triangular grey roof plan'],
 ['611551598','Grey stepped/angled wings'],
 ['173301336','Dark grey twin shallow gables'],
 ['976338147','Reddish pitched and grey/pale sections'],
 ['976342247','Grey/light segmented roofs'],
 ['976348871','Mixed roof volumes around courtyard'],
 ['241255813','Charcoal and medium-grey roof strips'],
 ['937743168',null],
 ['121511532','Dark grey and bright white sections'],
 ['183316787','Dark-grey service/hangar roof'],
 ['1075327150',null],
 ['500975391','Dark grey compound roofs'],
 ['976347661','Grey roof volumes'],
 ['182593958','Medium grey; pale rooflight row'],
 ['312602312','Broad grey roof, partly framed'],
 ['824967196','Blue-grey pitched hall; footprint association uncertain'],
 ['976349653','Separate grey roof volumes'],
 ['741842409','Dark charcoal pitched/hipped roofs'],
 ['945978282','Light grey comb-shaped roof and darker southern wing'],
 ['683175679','Stepped dark flat roofs'],
 ['976344688','Grey long hall roof'],
 ['976345520','Dark-grey stepped/perimeter roof'],
 ['976330680','Dark grey compound roofs'],
 ['742828107','Broad grey stepped roof'],
 ['683177384','Pale/medium grey; raised service structure'],
 ['938012281','Red/orange roof'],
 ['976342249','Grey workshop roof volumes'],
 ['976346337','Grey/light segmented roof'],
];
const overview=new Set([5,9,18,19,24,27,28,34,35,37,39,43,45,49,50]),stale=new Set([14,30,33]);
const hex=n=>'#'+n.toString(16).padStart(6,'0');
const site={lat:62.745594,lon:7.267617};
const valid=value=>typeof value==='string'&&(/^#[0-9a-f]{6}$/i.test(value)||['white','grey','gray','red','brown','black','beige'].includes(value));
function swatches(model){const list=[];model.traverse(o=>{if(o.material)list.push({colour:'#'+o.material.color.getHexString(),roughness:o.material.roughness,metalness:o.material.metalness,textured:!!o.material.map});o.geometry?.dispose();});const materials=new Set();model.traverse(o=>{if(o.material)materials.add(o.material);});for(const m of materials){m.userData.ownedTexture?.dispose();m.dispose();}return list;}

export function buildMoldeMaterialRegister(notes={}){
 const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
 const urban=read('public/scenery/molde/urban-buildings.json').buildings;
 const city=read('public/scenery/molde/city-landmarks.json').buildings,landmarks=read('public/scenery/molde/landmarks.json').buildings;
 const source=[...read('source-data/coastline/molde-wide-candidates.json'),...read('source-data/coastline/molde-building-relations.json')];
 const sources=new Map(source.map(b=>[String(b.id),b])),u=new Map(urban.map(b=>[String(b.id),b])),d=new Map([...city,...landmarks].map(b=>[String(b.id),b]));
 const survey=new Map(roofSurvey.map(([id,description],i)=>[id,{rank:i+1,description}]));
 assert.equal(survey.size,50);
 for(const id of survey.keys())assert.ok(sources.has(id),`Missing surveyed footprint ${id}`);
 const ids=new Set([...u.keys(),...d.keys(),...survey.keys()]);
 const buildings=[...ids].map(id=>{
  const observation=survey.get(id),generic=u.get(id),authored=d.get(id),raw=sources.get(id),tags=raw?.tags||authored?.tags||{},rank=observation?.rank,sv=notes[id];
  const geometry=raw?.geometry||authored?.geometry,p=generic?.p||geometry?.map(q=>[q.lon,q.lat]);
  const entry={id,name:authored?.name||tags.name||(rank?`Unnamed ${tags.building} (OSM ${id})`:`OSM ${id}`),rank:rank??null,location:p?{lon:p.reduce((s,q)=>s+q[0],0)/p.length,lat:p.reduce((s,q)=>s+q[1],0)/p.length}:null,
   osm:`https://www.openstreetmap.org/${id.startsWith('r')?'relation/'+id.slice(1):'way/'+id}`,
   tags:{wallColour:tags['building:colour']??null,roofColour:tags['roof:colour']??null,wallMaterial:tags['building:material']??null,roofMaterial:tags['roof:material']??null,roofShape:tags['roof:shape']??null},
   observed:{streetView:sv?{status:sv.status,capture:sv.date??null,notes:sv.notes,source:'molde-streetview-observations.json'}:null,
    roof:rank?{description:observation.description,status:stale.has(rank)?'outdated-imagery-unverified':overview.has(rank)?'observed-overview-only':'observed-partial',source:'molde-aerial-3d-review.md',reviewDate:'2026-09-21',captureDate:null}:null},
   rendered:null,followUp:[]};
  if(rank===7)entry.observed.facadeCorrection={description:'Main taller blocks predominantly white with dark window grids; brown/brick on some lower/older wings. Earlier Street View wing is not representative of the main complex.',source:'molde-aerial-3d-review.md',status:'observed-partial'};
  if(generic){
   const g=urbanGeometry(generic,site),n=g.attributes.normal,col=g.attributes.color;
   let wall=null,roof=null;for(let i=0;i<n.count;i++){const color='#'+new THREE.Color().fromBufferAttribute(col,i).getHexString();if(n.getY(i)>.5)roof??=color;else if(Math.abs(n.getY(i))<.1)wall??=color;}
   g.dispose();entry.rendered={type:'generic',wall:{hex:wall,basis:valid(generic.colour)?'OSM-tagged':'estimated-default'},roof:{hex:roof,basis:valid(generic.roofColour)?'OSM-tagged':'estimated-default'},heightM:generic.h,heightBasis:generic.estimated?'estimated-default':'OSM-height-or-derived-levels',requestedRoofShape:generic.roof,roofShapeCaveat:'Gabled only for eligible four-point rectangular footprints; otherwise flat.',roughness:.88};
   if(!valid(generic.colour)||!valid(generic.roofColour))entry.followUp.push('Verify untagged colours before replacing defaults.');
   if((generic.colour&&!valid(generic.colour))||(generic.roofColour&&!valid(generic.roofColour)))entry.followUp.push('Colour tag exists but current renderer does not accept its format.');
  }else if(authored){
   const a=authored.appearance;
   const model=authored.kind?buildCityLandmark(authored,cityFrame(authored,site)):buildMoldeLandmark(Number(id)===88452674?'seilet':'cathedral');
   entry.rendered={type:'authored-simplified',wall:a?{hex:hex(a.wall),basis:'authored-approximation'}:null,roof:a?{hex:hex(a.roof),alternateHex:a.roofAlternate?hex(a.roofAlternate):null,basis:'authored-approximation'}:null,materialSwatches:swatches(model),heightM:authored.height??null,profile:a??null};
   entry.followUp.push('Exact hex colours and architectural details are authored approximations, not calibrated observations.');
   if(!a)entry.followUp.push('Legacy multi-material model: inspect material roles; swatches are not automatically assigned to walls/roofs.');
  }else entry.rendered={type:'not-individually-rendered',note:'May be represented by constituent generic ways; relation/member coverage is not established here.'};
  if(rank&&entry.rendered.type==='generic'&&observation.description)entry.followUp.push('Roof observation exists but generic renderer still uses tags/defaults; reconcile manually.');
  if(stale.has(rank))entry.followUp.push('Newer roof imagery required; aerial/3D reference predates completion.');
  if(sv?.date&&sv.date<'2020')entry.followUp.push('Street View is historical; verify current façade.');
  return entry;
 });
 assert.equal(new Set(buildings.map(b=>b.id)).size,buildings.length);
 assert.equal(buildings.filter(b=>b.rank).length,50);
 assert.equal(buildings.filter(b=>b.rendered.type==='generic').length,urban.length);
 const counts={entries:buildings.length,generic:urban.length,authored:d.size,researchCandidates:50,osmWallColoursUsed:buildings.filter(b=>b.rendered.wall?.basis==='OSM-tagged').length,osmRoofColoursUsed:buildings.filter(b=>b.rendered.roof?.basis==='OSM-tagged').length};
 return {generated:'2026-09-21',scope:'Urban Molde extract. Sources are descriptive, map-tagged or estimated.',counts,buildings};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const notes='reports/molde-streetview-observations.json';
 const register=buildMoldeMaterialRegister(fs.existsSync(notes)?JSON.parse(fs.readFileSync(notes,'utf8')):{});
 const {counts,buildings}=register;
 fs.mkdirSync('reports',{recursive:true});
 fs.writeFileSync('reports/molde-material-register.json',JSON.stringify(register,null,2)+'\n');
 const esc=s=>String(s??'Unknown').replaceAll('|','/').replaceAll('\n',' ');
 const rows=buildings.filter(b=>b.rank).sort((a,b)=>a.rank-b.rank);
 fs.writeFileSync('reports/molde-material-register.md',[
  '# Molde building material register','',
  '21 September 2026. No scenery or material values changed during this register pass.','',
  `**${counts.entries} entries:** ${counts.generic} generic buildings, ${counts.authored} authored models, plus researched candidates without an individual runtime model. The 50 researched candidates are included, not an additional 50 buildings.`,
  '',`OSM colour tags actually used by the generic renderer: **${counts.osmWallColoursUsed} wall colours, ${counts.osmRoofColoursUsed} roof colours**. All other generic colours are estimated defaults.`,
  '', '[Complete searchable per-building JSON register](molde-material-register.json)',
  fs.existsSync(notes)?'Street View notes are included where available.':'The optional Street View notes were unavailable for this run.',
  '', '## How to read it','',
  '- **Observed:** descriptive visual evidence, partial or overview-only; never calibrated RGB. Capture date is retained where known.',
  '- **OSM-tagged:** map contributor value; not independently verified. Raw tags are retained even when the renderer ignores them.',
  '- **Estimated/default:** deterministic generic palette or manually authored approximation. A researched building does not make its exact render colour verified.',
  '- `rendered` contains current base material colours, not final sunlit screen pixels. Textures, lighting and tone mapping change their appearance.',
  '- Full JSON entries retain wall/roof/material tags, Street View notes, roof observations, current render values, coordinates, OSM links and follow-up flags. Null means unknown or not assigned, not black.',
  '', '## Roof comparison: 50 researched candidates','',
  '| Rank | Building / OSM ID | Observed roof | Evidence | Current roof base | Model |','|---:|---|---|---|---|---|',
  ...rows.map(b=>`| ${b.rank} | [${esc(b.name)}](${b.osm}) (${b.id}) | ${esc(b.observed.roof?.description)} | ${b.observed.roof?.status} | ${b.rendered.roof?.hex??'Not assigned'}${b.rendered.roof?.alternateHex?' / '+b.rendered.roof.alternateHex:''} | ${b.rendered.type} |`),
  '', '## Priority follow-up','',
  'Reconcile observed roof colours with generic defaults first (for example Kvam school and Råkhaugen). Keep mixed roofs split by building volume. Do not automatically apply a single observed colour to an entire complex. Nardo Bil, Årølia skole and Tiriltungevegen need newer roof evidence. Legacy authored models have swatches recorded, but material-role assignment remains manual.',
  '', 'Regenerate using `node scripts/build-molde-material-register.mjs` after scenery changes. The register samples current generic geometry colours and authored material swatches without editing the renderer.', ''
 ].join('\n'));
 console.log(counts);
}
