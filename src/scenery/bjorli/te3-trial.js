// ENLB-local east/south metres. Never infer eligibility from the presence
// of a survey file alone, as another site may use the same local origin.
export function enlbMaterials(params=new URLSearchParams(globalThis.location?.search)){
 return params.get('location')==='bjorli'&&['terrainV2','terrainM2','terrainM3'].every(key=>params.get(key)==='1');
}

export function enlbPBR(params=new URLSearchParams(globalThis.location?.search)){
 return enlbMaterials(params)&&params.get('terrainM4')==='1';
}
export function enlbGroundClutter(params=new URLSearchParams(globalThis.location?.search)){
 return enlbPBR(params)&&params.get('terrainM5')==='1';
}
export function enlbRegional(params=new URLSearchParams(globalThis.location?.search)){
 return enlbGroundClutter(params)&&params.get('terrainM6')==='1';
}

// This extent only governs surface appearance. The one-metre DTM,
// displacement, contact and atmospheric samplers retain their own bounds.
export function enlbMaterialRadius(params=new URLSearchParams(globalThis.location?.search)){
 return enlbRegional(params)?5000:enlbMaterials(params)?500:0;
}

// Shader sources and forest batches are built once per flight. A disabled
// trial still needs valid source for offline material composition checks.
export const materialExtent=enlbMaterialRadius()||500;
