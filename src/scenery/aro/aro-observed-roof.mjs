import * as THREE from 'three';

export function observedRoofGeometry(building, site, terrainHeight, roofColour) {
  const metresPerLon = 111320*Math.cos(site.lat*Math.PI/180);
  const {vertices, cells, boundary} = building.observedRoof;
  const positions = [], colours = [], uv = [], roofDetail = [], facadeDetail = [];
  const points = vertices.map(([lon, lat]) =>
    new THREE.Vector2((lon-site.lon)*metresPerLon, (site.lat-lat)*111320));
  const wallColour = new THREE.Color(building.home ? 0xb1aaa0 : 0x8e9596);

  function vertex(index, surface) {
    const v = points[index];
    const isRoof = surface === 'roof';
    positions.push(v.x, terrainHeight+vertices[index][surface === 'foot' ? 3 : 2], v.y);
    (isRoof ? roofColour : wallColour).toArray(colours, colours.length);
    uv.push(0, 0);
    roofDetail.push(v.x, v.y, isRoof ? 4 : 0);
    facadeDetail.push(0, 0, 0, 0);
  }

  for (const cell of cells) {
    for (const triangle of THREE.ShapeUtils.triangulateShape(cell.map(i=>points[i]), [])) {
      const ids = triangle.map(i=>cell[i]);
      if (THREE.ShapeUtils.area(ids.map(i=>points[i]))>0) ids.reverse();
      for (const i of ids) vertex(i, 'roof');
      for (const i of ids.toReversed()) vertex(i, 'foot');
    }
  }
  for (const [a,b] of boundary) {
    vertex(a, 'foot'); vertex(b, 'foot'); vertex(a, 'wall');
    vertex(b, 'foot'); vertex(b, 'wall'); vertex(a, 'wall');
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('roofDetail', new THREE.Float32BufferAttribute(roofDetail, 3));
  geometry.setAttribute('facadeDetail', new THREE.Float32BufferAttribute(facadeDetail, 4));
  geometry.computeVertexNormals();
  return geometry;
}
