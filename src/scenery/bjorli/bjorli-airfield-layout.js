// Existing map runway way endpoints in the project's east/south metre frame.
// Keep the owner-published 850 m length; these points establish alignment only.
const west={x:-350.8,z:-219.8},east={x:342.9,z:217.3};
export const BJORLI_RUNWAY=Object.freeze({
 headingDeg:Math.atan2(east.x-west.x,west.z-east.z)*180/Math.PI,
 centerX:(east.x+west.x)/2,centerZ:(east.z+west.z)/2,lengthM:850,widthM:12,
});
