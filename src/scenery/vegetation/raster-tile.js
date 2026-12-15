// Decode directly into the fixed-size lookup table. The largest scene opens
// four tiles concurrently, so avoid another full copy for each response.
export async function readRasterTile(url, byteLength, signal, fetchTile) {
  const response = await fetchTile(url, {signal});
  if (!response.ok) throw Error(url + ' HTTP ' + response.status);
  const stream = response.body.pipeThrough(new DecompressionStream('deflate'));
  const reader = stream.getReader(), data = new Uint8Array(byteLength);
  let offset = 0;
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    if (offset + value.length > byteLength) {
      await reader.cancel();
      throw Error(url + ' oversized raster');
    }
    data.set(value, offset);
    offset += value.length;
  }
  if (offset !== byteLength) throw Error(url + ' incomplete raster');
  return data;
}
