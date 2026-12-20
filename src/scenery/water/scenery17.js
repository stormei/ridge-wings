// The shore field depends on regional hydrography and the M15/16 surface
// contracts. Keep older comparison views on their original shader paths.
export function scenery17(search=globalThis.location?.search){
 if(search==null)return false;
 const params=new URLSearchParams(search);
 return params.get('regionallakes')!=='1'&&
  !['terrainstream','scenery12','scenery13','scenery14','scenery15','scenery16','scenery17'].some(k=>params.get(k)==='0');
}
