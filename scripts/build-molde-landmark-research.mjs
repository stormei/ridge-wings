// Research output only: never changes scenery, geometry, textures or runtime materials.
import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const register = read('reports/molde-material-register.json').buildings;
const original = read('reports/molde-next-50.json').buildings;
const added = read('reports/molde-landmark-additional-observations.json');
const ways = read('source-data/coastline/molde-wide-candidates.json');
const byId = new Map(register.map(b => [b.id, b]));
const byWay = new Map(ways.map(w => [String(w.id), w]));

// These are modelling priorities inferred from the observations, not measured facts.
const recognition = [
  'Mixed roof plates, rooflight rows and long dark window strips; separate the industrial wings.',
  'Large low warehouse, solar-panel fields and narrow window band; keep the glazed stair bay.',
  'Coral/red entrance accents, broad canopy and mixed roof plates; not one undifferentiated box.',
  'Pale industrial frontage and repeated rooflights; preserve the different hall volumes.',
  'Dark-blue vertical glazed entrance, louvres and pale panels; resolve AMFI versus older OSM naming.',
  'Split bright and dark roof sections; obtain a façade reference before choosing walls.',
  'Stepped hospital wings and rooftop plant; do not apply one historical façade to the whole site.',
  'Silver cladding, muted red panels and long loading canopy.',
  'Grey hall versus red-brown brick office frontage; keep those material zones separate.',
  'Broad sports-hall roof and lower end volume; façade remains poorly observed.',
  'White/silver ribbed service façade and dark loading entrance; retain low proportions.',
  'Long charcoal hall, narrow low windows and lower attached volumes.',
  'Grey hall with distinctive yellow opening frames and pale shallow-pitched roof.',
  'Glazed showroom rather than a solid wall; obtain a current roof reference first.',
  'Pale multi-storey frontage, vertical blue-grey glazed bay and dark ground floor.',
  'Low stepped wings and parallel roof strips; confirm current condition of historical façade.',
  'Horizontal aggregate-panel bands, pale columns and repeated windows.',
  'Angular glazed lantern, silver louvres and charcoal ground-floor base.',
  'Tall glazed stair bay, horizontal windows and green/blue accent.',
  'Glazed showroom, workshop doors and different lower sign-band zones; verify current name.',
  'Cream/yellow and red-brown trim, roller doors and connected roof volumes.',
  'Brown-brick campus wing, white frames and contrasting north/south roof plates.',
  'Angular plan, white fascia and dark glazed infill; match façade to footprint.',
  'Stepped school wings and roof outline; façade evidence still missing.',
  'Twin shallow gables, grey-brown upper cladding and blue loading doors.',
  'Red-brown brick and mixed red/pale/grey roof sections; do not recolour every wing red.',
  'Grey panels, honey-brown horizontal strips and long pale balcony rails.',
  'Courtyard massing, white upper walls, warm-grey base and projecting balconies.',
  'White square panels and red-framed windows/stairwell; historical evidence needs recheck.',
  'Stepped terraces, white walls, ochre upper panels and dark glass balcony rails.',
  'Low white wing with dark fascia/red-brown trim and adjoining taller hall.',
  'Charcoal panels with salmon band; reconcile against existing airport service geometry first.',
  'Natural vertical timber, stacked boxes and colourful opening surrounds; do not use stale aerial roof.',
  'Cream/white retail panel field, glazed ends and red service door.',
  'Red-brown brick, blue garage doors and long glazed roof lantern.',
  'Pale panels, dark window strips and deep loading canopy.',
  'Broad hall and white cladding; ignore temporary scaffolding and blue construction mesh.',
  'Blue-grey pitched hall and blue loading fascia only after resolving footprint association.',
  'Grey ribbed cladding, pale frame strips and narrow window bands.',
  'Red-orange brick, pale timber sections, dark hipped roofs and raised clerestory.',
  'Comb-shaped roof, light panels and red/peach lower accents.',
  'Stepped roof masses only; trees prevented reliable façade observation.',
  'Long low hall; façade colours remain unresolved, not verified grey.',
  'Stepped/perimeter roof first; resolve ambiguous street frontage before material assignment.',
  'Strong dark façade grid with pale infill and large pale-column canopy.',
  'Broad workshop roof and stepped volumes; façade not established by the obstructed panorama.',
  'Silver-grey metal, slanted showroom glazing and workshop doors.',
  'Red/orange roof is the useful aerial cue; closer façade reference still needed.',
  'Grey workshop, white door and deep open canopy on thin pale columns.',
  'Light panels, warm timber bands and long pale balcony/walkway rails.'
];
assert.equal(recognition.length, 50);

const survey = original.map(b => {
  const id = String(b.id);
  const r = byId.get(id);
  assert(r, `Missing register entry ${id}`);
  const street = r.observed.streetView;
  const roof = r.observed.roof;
  return {
    id, name: r.name, group: 'size-ranked-existing-survey', priorRank: b.rank,
    location: {lat:b.lat, lon:b.lon},
    facade: street?.status === 'partial' ? street.notes : null,
    facadeEvidence: street,
    roof: roof?.description === 'Unknown' ? null : roof?.description ?? null,
    roofEvidence: roof,
    recognition: recognition[b.rank - 1],
    status: 'carried-forward-partial-survey',
    unknown: 'Only the explicitly observed faces/roof sections are supported; other elevations, exact dimensions and calibrated colours remain unknown. ' + (street?.status !== 'partial' ? street?.notes ?? '' : ''),
    sources: [b.osm, b.streetView, `https://www.google.com/maps/@${b.lat},${b.lon},18z/data=!3m1!1e3`].filter(Boolean),
    evidenceFiles: ['molde-streetview-observations.json','molde-aerial-3d-review.md','molde-material-register.json'],
    currentModelType:r.rendered.type,
    reviewScope:'Imported from earlier documented survey; not newly revisited in this research pass.'
  };
});

const additional = added.buildings.map(b => {
  const existing = byId.get(b.id);
  const way = byWay.get(b.id);
  const points = way?.geometry ?? [];
  const location = existing?.location ?? (points.length ? {
    lat: points.reduce((s,p)=>s+p.lat,0)/points.length,
    lon: points.reduce((s,p)=>s+p.lon,0)/points.length
  } : null);
  const {map, source, ...fields} = b;
  return {...fields, location, group:'identity-landmark-supplement',
    sources: [existing?.osm ?? `https://www.openstreetmap.org/way/${b.id}`,
      ...(map ? [`https://www.google.com/maps/@${map[0]},${map[1]},${map[2]}z/data=!3m1!1e3`] : []),
      ...(source ? [source] : [])],
    currentModelType:existing?.rendered.type ?? 'not-individually-rendered',
    reviewScope:b.status === 'protected-no-change' ? 'Protected asset, not re-audited.' : 'Research pass dated 2026-09-21; visual coverage and gaps stated per entry.'
  };
});

const buildings = [...additional, ...survey].map((b,i)=>({number:i+1,...b}));
assert.equal(buildings.length,75);
assert.equal(new Set(buildings.map(b=>b.id)).size,75);
for (const b of buildings) {
  assert(b.recognition && b.unknown && b.sources.length, `Incomplete brief ${b.id}`);
  assert(b.location && Number.isFinite(b.location.lat) && Number.isFinite(b.location.lon), `Missing location ${b.id}`);
}
const result = {
  date:added.reviewDate,
  scope:'75 research entries across urban Molde and the nearby Årø/Røbekk corridor: 50 earlier size-ranked candidates plus 25 identity landmarks/components. Not 75 independent sites, not an exhaustive city inventory and not 75 fully verified models.',
  method:added.method,
  counts:{entries:75,earlierSurvey:50,supplement:25,protected:1,
    facadeDescriptionPresent:buildings.filter(b=>b.facade).length,
    roofDescriptionPresent:buildings.filter(b=>b.roof).length},
  limitations:[
    'Presence of a description is not full verification. Overview, historical and partial evidence must retain those labels.',
    'Aerial copyright year is not capture date. Google 3D appearance may predate new construction or renovations.',
    'No calibrated RGB, measured heights or complete elevations claimed. Roof brightness can be caused by sun, not material colour.',
    'Some entries are wings/components of one complex. Reconcile compound geometry before asset work; do not double-render relation members.',
    'Publicly viewable photographs are reference links, not texture licences. Author original geometry/materials; no Google meshes or photo textures were imported.',
    'Existing authored material values are estimates and were not used as evidence of real building colours.'
  ],
  buildings
};
fs.writeFileSync('reports/molde-landmark-research.json',JSON.stringify(result,null,2)+'\n');
const esc = s => String(s??'Unknown').replaceAll('|','/').replaceAll('\n',' ');
const out = [
  '# Molde landmark recognition research', '',
  '21 September 2026. Research only: no game models, bridge, cloud or water settings changed.', '',
  result.scope, '',
  '[Machine-readable catalogue](molde-landmark-research.json) · [New observations](molde-landmark-additional-observations.json) · [Earlier Street View survey](molde-next-50.md) · [Earlier overhead/3D review](molde-aerial-3d-review.md)', '',
  '## What the evidence supports', '',
  ...result.limitations.map(s=>`- ${s}`), '',
  'The 50 earlier candidates retain their dated Street View and roof evidence. The supplement adds 14 existing landmark/component records and 11 further recognisable sites. Each entry includes a recognition brief, evidence limits and reference links. Exact material swatches should be chosen later under neutral lighting, not sampled from sunlit screenshots.', '',
  '## Most useful findings', '',
  '- Hatleliblokka needs its reddish-brown balcony panels and dense pale grid, not just its long slab shape.',
  '- Molde domkirke has a red/orange roof; Nordbyen kirke also has a warm terracotta roof. Røbekk kirke instead reads as white walls with grey roof and dark spire.',
  '- Krona should read as weathered silver-grey timber in the dated 2024 supplier reference, not uniformly golden new wood. Its faceted crown is essential.',
  '- Seilet, Plassen and the Mølle tower depend strongly on silhouette and glazing divisions; generic extrusion loses their identity.',
  '- Kunnskapspark has ochre bands and a triangular front complex; two related OSM footprints must be reconciled.',
  '- Hofsethbrygga’s September 2025 frontage has beige lower render, cream upper siding and green frames. Earlier boarded-up photographs are not the finished appearance.',
  '- Brunvoll aerial imagery shows the old industrial form, while the completed project photo shows a pale glazed office composition. Do not regress the model to stale imagery.', '',
  'These findings are linked to the relevant sources in the individual entries below.', '',
  '## Suggested modelling order', '',
  '1. Correct obvious roof/material zones in existing models: cathedral, Hatleliblokka, Seilet, Moldebadet, Mølle, Aker Stadion. Keep the bridge unchanged.',
  '2. Add distinctive civic silhouettes: Krona, Plassen, town hall, Chateauet and the two churches.',
  '3. Upgrade large repeated districts using the earlier evidence: Roseby/AMFI, Glamox, Oskar Sylte, ASKO, Fylkeshuset and schools.',
  '4. Resolve missing/current evidence before refining Brunvoll factory, the tower, obstructed façades and newer school/apartment roofs.', '',
  'This is an implementation recommendation, not an assertion that the existing models already match these details.', '',
  '## Index', '',
  '| # | Building / component | Evidence | Current model |',
  '|---:|---|---|---|',
  ...buildings.map(b=>`| ${b.number} | [${esc(b.name)}](#building-${b.id}) | ${b.status} | ${b.currentModelType} |`), '',
  '## Per-building briefs', ''
];
for(const b of buildings){
  out.push(`<a id="building-${b.id}"></a>`, `### ${b.number}. ${b.name}`, '',
    `OSM ID: ${b.id}${b.relatedIds ? `; related: ${b.relatedIds.join(', ')}` : ''}. Location: ${b.location.lat.toFixed(6)}, ${b.location.lon.toFixed(6)}.`, '',
    `- **Façade:** ${b.facade ?? 'Not reliably established.'}`,
    `- **Roof:** ${b.roof ?? 'Not reliably established.'}`,
    `- **Recognition / modelling brief:** ${b.recognition}`,
    `- **Evidence:** ${b.status}. ${b.reviewScope}`,
    ...(b.capture ? [`- **Dated reference:** ${b.capture}`] : []),
    ...(b.facadeEvidence ? [`- **Earlier façade evidence:** ${b.facadeEvidence.status}; capture ${b.facadeEvidence.capture ?? 'unknown'}. ${b.facadeEvidence.notes}`] : []),
    ...(b.roofEvidence ? [`- **Earlier roof evidence:** ${b.roofEvidence.status}; capture ${b.roofEvidence.captureDate ?? 'unknown'}.`] : []),
    `- **Still uncertain:** ${b.unknown}`,
    `- **References:** ${b.sources.map((s,i)=>`[Source ${i+1}](${s})`).join(' · ')}`, '');
}
out.push('## Maintenance', '',
  'Regenerate these two catalogue outputs with `node scripts/build-molde-landmark-research.mjs`. Edit the additional-observations JSON only when new evidence is available; retain date/status/source information. The script reads scenery metadata but writes only research reports.', '');
fs.writeFileSync('reports/molde-landmark-research.md',out.join('\n'));
console.log(JSON.stringify(result.counts,null,2));
