// Keep older review URLs on their original materials and instance layouts.
export function alpineRockEnabled(search=globalThis.location?.search){
 const p=new URLSearchParams(search);
 return p.get('scenery42')!=='0'&&!['terrainRealism','scenery12','scenery20','scenery21','scenery41',
   'rockGeometry','rockDetail'].some(k=>p.get(k)==='0');
}
export const alpineRock=alpineRockEnabled();
