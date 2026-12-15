// Both source panels face the pilot along their local +Z, just like ASK21.
// Select the current seat's actual panel/dials rather than the whole cockpit.
export function arcusPanelReflectionOptions(model,seat=0){
 const prefix=seat?'REAR':'FRONT';let panel;
 const name=o=>{for(let n=o;n;n=n.parent)if(n.userData.simulator_node_name)return n.userData.simulator_node_name;return o.name;};
 model.traverse(o=>{if(o.isMesh&&name(o)===`BATCH | ${prefix}_COCKPIT | Panel | graphite`)panel=o;});
 if(!panel)throw Error(`Arcus ${prefix.toLowerCase()} reflection panel missing`);
 return {panel,captureMesh:mesh=>{
  if(!mesh.isMesh||mesh.userData.glass)return false;
  const n=name(mesh);
  const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  if(n===`PANEL_HARDWARE16_${prefix}`)return true;
  if(n===`FOOTWELL_REVIEW_${prefix}_PANEL_COVER`)return true;
  if(n.includes(prefix)&&materials.some(m=>m.name==='PBR19 | cockpit operating signs'))return true;
  return n.startsWith(`BATCH | ${prefix}_COCKPIT | Panel | graphite`)||
   (n.startsWith(`${prefix} | `)&&/DIAL|NEEDLE|Nextel panel coaming|Traffic display|Battery switch labels/.test(n))||
   n===`INSTRUMENT27_${prefix}_VARIO_LCD`||n===`CONTROLS17_${prefix}_PANEL_SWITCHES`;
 }};
}
