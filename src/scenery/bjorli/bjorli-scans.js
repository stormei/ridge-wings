// Only these immutable, repeating material scans have a prefiltered KTX2 chain.
// Keep the JPEG path as the asset identity used by the non-flight viewers.
// Optional RGBA-only material pages. Unsupported devices retain the M3 normal map.
export const enlbSurface='/textures/terrain/enlb-pbr.ktx2';
export const enlbDetail='/textures/terrain/enlb-detail.jpg';
export const bjorliScans = new Map([
  [enlbDetail,'linear'],
  ['/textures/terrain/relief-detail.jpg', 'linear'],
  ['/textures/terrain/bjorli/ground-color.jpg', 'srgb'],
  ['/textures/terrain/bjorli/ground-normal.jpg', 'normal'],
  ['/textures/terrain/bjorli/ground-arm.jpg', 'linear'],
  ['/textures/terrain/bjorli/gravel-color.jpg', 'srgb'],
  ['/scenery/voss-ground-sample/grass-color.jpg', 'srgb'],
  ['/textures/runway/clean_asphalt_diff_1k.jpg', 'srgb'],
]);

export function compressedScan(url) {
  return url.replace(/\.jpg$/, '.ktx2');
}
