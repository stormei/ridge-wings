// One switch for CPU placements and page-lifetime WGSL variants.
export function m74For(search){
 const p=new URLSearchParams(search);
 return p.get('location')==='bjorli'&&p.get('field74')!=='0'&&!p.has('watereditor')&&!p.has('vegetationeditor');
}
export const m74=m74For(globalThis.location?.search);

export function m75For(search){
 return m74For(search)&&new URLSearchParams(search).get('field75')!=='0';
}
export const m75=m75For(globalThis.location?.search);
