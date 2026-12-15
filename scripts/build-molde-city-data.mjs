import fs from 'node:fs';
const ways=JSON.parse(fs.readFileSync('source-data/coastline/molde-city-candidates.json'));
const selections=[
 [339193542,'Hatleliblokka','apartments',28],
 [182591186,'Brunvoll headquarters','office',12],
 [297520245,'Brunvoll factory','factory',10],
 [730652403,'Brunvoll pedestrian bridge','skybridge',3],
 [74887533,'Aker Stadion','stadium',17],
 [75059232,'Molde airport terminal','terminal',7],
 [393295964,'Årø hangar','hangar',7],
 [393295969,'Molde Aero Klubb hangar','hangar',6],
 [695652396,'Årø control tower','tower',18],
 [976330637,'Molde Mølle silo','waterfront',44],
 [1355114723,'Molde Mølle offices','office',19],
 [88452659,'Moldebadet','terminal',12],
];
const buildings=selections.map(([id,name,kind,height])=>{const way=ways.find(w=>w.id===id);if(!way)throw Error(`Missing ${id}`);return {id,name,kind,height,geometry:way.geometry};});
const wide=JSON.parse(fs.readFileSync('source-data/coastline/molde-wide-candidates.json'));
// Conservative first batch: simple mapped way footprints, no stale construction
// sites or ambiguous multipolygon/retail compounds. Heights are approximations.
const additions=[
 [647795086,'ASKO Molde',11,{wall:0xb8bdba,roof:0x777d7e,solar:true,windowHeight:1.1}],
 [182591921,'Oskar Sylte',9,{wall:0xd5d7d2,roof:0xbac0bc,rooflights:true,windowHeight:1.2}],
 [182593958,'Molde bakeri',8,{wall:0xd7d8d3,roof:0x747b7e,rooflights:true,windowHeight:1.1}],
 [241255813,'Astero',8,{wall:0xd1cec2,roof:0x555b60,roofAlternate:0x767e83,trim:0x8c4540,windowHeight:1.4}],
 [742828107,'Wist Last & Buss',9,{wall:0xc8cecb,roof:0x7c8182,windowHeight:1.8}],
 [683177384,'Frydenbø Molde',8,{wall:0xaeb6b8,roof:0x939da0,windowHeight:2.2}],
 [183284347,'Glamox',12,{wall:0xc9c9ba,roof:0x50595c,roofAlternate:0xb9bfbc,rooflights:true,floors:3,windowHeight:1.3}],
 [173353997,'Elmobygget',9,{wall:0xc4c9c7,roof:0x535a5c,trim:0x95564f,windowHeight:1.4}],
 [375783901,'Idrettens hus',9,{wall:0x525958,roof:0x454d50,windowHeight:.7,windowSpacing:8}],
 [179060257,'Akerhallen',11,{wall:0x626866,roof:0xa0a8a8,trim:0xb29b4e,windowHeight:1.3,roofRise:3,gables:1}],
 [477258059,'Fylkeshuset',14,{wall:0x9b9e96,roof:0x666d6f,trim:0xd3ccad,floors:4,windowHeight:1.7,windowSpacing:3.8}],
 [173353998,'Lønsethagen / dealership complex',8,{wall:0xc1c7c5,roof:0x72797b,windowHeight:2.4}],
 [945979333,'XL-Bygg / Dale',8,{wall:0xcac09d,roof:0x697171,trim:0x8a5146,windowHeight:1.3}],
 [393295960,'TB bilpleie-area commercial building',8,{wall:0xd2d5ce,roof:0x71787a,windowHeight:2.6,windowSpacing:3.6}],
 [173301336,'Molde Havneterminal',10,{wall:0x9a9a8e,roof:0x666e70,windowHeight:1.2,roofRise:2.5,gables:2}],
 [683175679,'Fuglset retail building',8,{wall:0xbfc4c2,roof:0x4c5355,windowHeight:2,windowSpacing:4}],
];
for(const [id,name,height,appearance] of additions){
 const way=wide.find(w=>w.id===id);if(!way)throw Error(`Missing ${id}`);
 if(buildings.some(b=>b.id===id))throw Error(`Duplicate ${id}`);
 buildings.push({id,name,kind:'factory',height,appearance,
  reference:'reports/molde-aerial-3d-review.md; simplified flight-altitude model; height and hidden elevations approximate',geometry:way.geometry});
}
fs.writeFileSync('public/scenery/molde/city-landmarks.json',JSON.stringify({source:'OpenStreetMap / Geofabrik vestlandet-260920, ODbL 1.0. Heights are flight-altitude approximations unless tagged.',buildings},null,2)+'\n');
