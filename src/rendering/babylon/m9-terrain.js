// Keep shader variants immutable over a flight. Isolate individual stages
// for matched captures without changing weather, tree settings or LOD.
export function terrainStages(search){
 const options=new URLSearchParams(search);
 const enabled=options.get('terrainM9')!=='0';
 return {
  photo:enabled&&options.get('m9Photo')!=='0',
  lighting:enabled&&options.get('m9Lighting')!=='0',
  shadows:enabled&&options.get('m9Shadows')!=='0'
 };
}
export const terrain9=terrainStages(globalThis.location?.search);
