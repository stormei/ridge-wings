// The reviewed inputs to an ENLB departure, including its western fjord corridor.
// These are provenance records, never runtime loader directives.
const cc='https://creativecommons.org/licenses/by/4.0/';
const kart='© Kartverket';
const terms='https://www.kartverket.no/api-og-data/vilkar-for-bruk';
const osm='© OpenStreetMap contributors';
const odbl='https://opendatacommons.org/licenses/odbl/1-0/';
const osmTerms='https://www.openstreetmap.org/copyright';
const nveTerms='https://kartkatalog.nve.no/om';
export const sources={
 nhm:{credit:kart,product:'https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer',terms,grant:cc},
 crest:{credit:kart,product:'https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer/exportImage',
  terms:'https://data.norge.no/nlod/en/2.0/',grant:'https://data.norge.no/nlod/en/2.0/',
  hold:'Older NLOD 2.0 export. Verify the original release separately from current NHM terms.'},
 dtm10:{credit:kart,product:'https://www.kartverket.no/api-og-data/terrengdata',terms,grant:cc,
  hold:'No original DTM10 release ID or TIFF checksums recorded'},
 dom:{credit:kart,product:'https://hoydedata.no/arcgis/rest/services/NHM_DOM_25833/ImageServer',terms,grant:cc},
 n50:{credit:kart,product:'https://kartkatalog.geonorge.no/metadata/kartverket/n50-kartdata/ea192681-d039-42ec-b1bc-f3ce04c189ac',terms,grant:cc},
 nve:{credit:'© NVE, based on Kartverket N50',product:'https://kart.nve.no/enterprise/rest/services/Innsjodatabase2/MapServer/5',
  lines:'https://kart.nve.no/enterprise/rest/services/Elvenett1/MapServer/2',terms:nveTerms,grant:null,
  hold:'NLOD version missing for this export. Verify both NVE products.'},
 world:{credit:'© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium',
  product:'https://doi.org/10.5281/zenodo.7254221',terms:'https://registry.opendata.aws/esa-worldcover-vito/',grant:cc},
 sr16:{credit:'Kilde: NIBIO',product:'https://www.nibio.no/tema/skog/kart-over-skogressurser/skogressurskart-sr16',
  terms:'https://www.nibio.no/tjenester/nedlasting-av-kartdata',grant:'https://data.norge.no/nlod/en/1.0/'},
 norway:{credit:osm,product:'https://download.geofabrik.de/europe/norway/norway-261219.osm.pbf',terms:osmTerms,grant:odbl},
 west:{credit:osm,product:'https://download.geofabrik.de/europe/norway/vestlandet.html',terms:osmTerms,grant:odbl},
 osm:{credit:osm,product:'https://api.openstreetmap.org/',terms:osmTerms,grant:odbl},
 esri:{credit:'Esri, Maxar, Earthstar Geographics and the GIS User Community',
  product:'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer',
  grant:null,hold:'No redistribution grant recorded for streaming, mosaics or derived colours'},
 terrarium:{credit:'Mapzen terrain tiles',product:'https://registry.opendata.aws/terrain-tiles/',
  grant:null,hold:'Live fallback. Source mosaic and underlying licences unpinned'}
};

const enlb='src/scenery/bjorli/',dem='public/terrain/',veg='public/vegetation/',map='public/scenery/';
const norway='Geofabrik Norway 2026-12-19',west='Geofabrik Vestlandet 2026-09-20',world='2021 v200';
const both=['bjorli','fjord'],airport=['bjorli'],fjord=['fjord'];
const pair=path=>[path+'.json',path+'.bin'];
const layer=(areas,inputs,edition,transform,fallback,files=[],hold=null)=>
 ({areas,inputs,edition,transform,fallback,files,hold});

// For tiled layers the generator adds files intersecting each area, never an
// entire national inventory. Unknown upstream dates stay null.
export const layers={
 dtm1:layer(airport,['nhm'],'retrieved 2026-09-16','EPSG:4326 export, 2000² pixel centres in ±1000 m at 1 m, RG decimetres +1000','dtm10',[dem+'bjorli-dtm1.png',dem+'bjorli-dtm1-source.md']),
 dtm10:layer(airport,['dtm10'],null,'EPSG:25833 to ENLB, 1601² nodes in ±8000 m at 10 m, RG decimetres +1000','base',[dem+'bjorli-dtm10.png']),
 base:layer(both,['nhm'],null,'Web Mercator z10, 255 intervals per tile, quarter metres in Terrarium RGB','no offline height'),
 alpine:layer(both,['nhm'],'retrieved 2026-12-20','Bilinear EPSG:4326 to ENLB 8 km tiles, 10 m, RG decimetres +1000, 65535 void. Visual only','base',[dem+'alpine/manifest.json']),
 surveys:layer(airport,['nhm'],null,'Geographic windows in degrees, north-first unsigned decimetres. Regional priority patches, partial coverage','alpine',
  ['src/scenery/terrain/bjorli-surveys.json','src/scenery/terrain/secondary-surveys.json',...['bridge','horn','mardal','rana','secondary','sletta','wall'].map(k=>dem+'bjorli-'+k+'.u16')]),
 weather:layer(both,['nhm','world'],'M28, NHM 2026-12-20 + WorldCover 2021 v200','ENLB 100 m averages and cover centres, atmospheric relief only','coarse atmosphere',[dem+'bjorli-air.bin']),
 rock:layer(both,['nhm','world','norway'],norway+' + v200','ENLB slope, bare fractions and mapped rock raster, 2800² at 80 m','natural surface',[dem+'bjorli-rock.bin'],'Review mixed ODbL derivative and extent'),
 localCover:layer(airport,['world'],world,'EPSG:4326 native 1/12000 degree class cells, north first','unknown cover',pair(veg+'worldcover/bjorli')),
 cover:layer(both,['world'],world,'EPSG:4326 modal 4 × 2 cells, packed nibbles, 1500² per tile','unknown cover',[veg+'region/index.json']),
 localForest:layer(airport,['sr16'],'retrieved 2026-12-14','EPSG:25833, cubic geographic lookup and packed 16 m estimates','forest',[veg+'sr16/sources.json',...pair(veg+'sr16/bjorli')]),
 forest:layer(both,['sr16'],'retrieved 2026-12-20','EPSG:25833 fitted per tile, packed 16 m inventory and harvest','cover',[map+'m26/forest/index.json']),
 coast:layer(both,['norway'],norway,'Geographic 0.16° × 0.08° tiles, 2048² coverage + gutters, uniform values in index','overview only',[map+'m26/coast/manifest.json',map+'m26/coast/overview.png']),
 hydro:layer(both,['nve','nhm'],null,'ENLB 20 km bins, simplified rivers and lakes with estimated widths and levels','omit unverified reaches',[map+'m14/manifest.json']),
 levels:layer(both,['nve','nhm'],null,'M26 polygon height overrides in metres, median interior terrain','hydro',[map+'m26/levels.json']),
 banks:layer(airport,['n50'],'M16 archive checksums in scripts/m16-banks.py','N50 EPSG:25833 to clipped ENLB polygons','omit fine banks',[enlb+'m16-banks.js']),
 river:layer(airport,['nve','nhm','dtm10'],null,'Local Rauma ELVIS chain, ENLB metres, level in cm','hydro',[enlb+'m16-spine.js']),
 lake:layer(airport,['osm'],null,'Local Lesjaskogsvatnet polygons east of audit square, ENLB metres','omit lake override',[enlb+'bjorli-water-data.js']),
 lakes:layer(airport,['west'],west,'Simplified lake outlines and tagged elevations in ENLB frame','omit optional lakes',[map+'bjorli/regional-lakes.json']),
 wet:layer(airport,['world'],world,'Class 80 resampled to local 4 m runs, visual only','no local shading',[enlb+'bjorli-water-runs.js']),
 settlement:layer(both,['norway'],norway,'M25 ENLB 2 km bins of roads, bridges and buildings, inferred attributes','legacySettlement',[map+'m25/manifest.json']),
 legacySettlement:layer(both,['norway'],norway,'M23 ENLB 2 km bins, clipped lines and footprints','omit regional details',[map+'m23/manifest.json']),
 exclusions:layer(airport,['osm'],null,'ENLB local polygons and spans including access corridors and clearings','omit dependent clutter',[enlb+'bjorli-vegetation-exclusions.js',enlb+'building-sites.js',enlb+'bjorli-airfield-layout.js']),
 yards:layer(airport,['osm','norway','nve'],norway,'Local ground, M25 roads and Rauma exclusion raster','omit yard enhancement',[dem+'bjorli-yards.bin']),
 village:layer(airport,['nhm','dom','osm','norway'],null,'ENLB footprint and DOM minus DTM roof estimate, M24 classes','settlement',[enlb+'village-survey.json',enlb+'m24-kinds.json']),
 townMask:layer(fjord,['osm'],'2026-12-11T21:21:20Z','2 m mask, 3000² cells at 62.566° N 7.69° E','settlement',pair(veg+'osm/ANDALSNES')),
 town:layer(fjord,['west','nhm','dom','esri'],west,'Åndalsnes local footprint, height and per-roof colour estimates','settlement',[map+'andalsnes/buildings.json']),
 transport:layer(fjord,['west'],west,'Åndalsnes geographic transport and river cross sections','settlement',[map+'andalsnes/transport.json',map+'andalsnes/rauma-river.json']),
 imagery:layer(both,['esri'],null,'Web Mercator online tiles','omit source'),
 onlineHeight:layer(both,['terrarium'],null,'Web Mercator online Terrarium RGB','base'),
 valleyTerrain:layer(fjord,['crest','dom'],null,'Trollveggen geographic windows, decimetre heights and baked horizon. See source.txt.','alpine',
  [dem+'trollveggen/source.txt',dem+'trollveggen/valley-dtm.u16',dem+'trollveggen/crest-dtm.png']),
 valleyLight:layer(fjord,['crest','dom','esri'],null,'Trollveggen valley DSM difference and daylight calibration using traced imagery','omit source',
  [dem+'trollveggen/rauma-crowns.png',dem+'trollveggen/crest-sun.png']),
 valleyRiver:layer(fjord,['west'],west,'Lower Rauma cross-sections, geographic coordinates and estimated widths','omit source',
  [dem+'trollveggen/rauma-river.json']),
 valleyPhotos:layer(fjord,['esri'],null,'Adjacent Trollveggen z15/z16 mosaics. Included as an exclusion for the connecting route','omit source',
  [dem+'trollveggen/valley-wide.jpg',dem+'trollveggen/valley-floor.jpg'])
};
