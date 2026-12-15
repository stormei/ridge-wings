// Bruraskaret on the Trollveggen crest (UTM 32N 434080, 6928659).
export const trollRim={lat:62.483159,lon:7.721080};
export const trollHeading=48*Math.PI/180;
export const trollDtmArea={west:7.700,east:7.744,south:62.473,north:62.494,width:2200,height:2300};

const approachSeconds=9;
export const trollPassSeconds=approachSeconds+5;
// Cross just left of the notch to frame the near tooth beneath the port wing.
const crossTrackMetres=-30;
const dx=Math.sin(trollHeading),dz=-Math.cos(trollHeading);

export function placeTrollGlider(position,progress,site){
 const east=111320*Math.cos(site.lat*Math.PI/180);
 const secondsFromCrest=progress*trollPassSeconds-approachSeconds;
 const distance=secondsFromCrest*55;
 const x=(trollRim.lon-site.lon)*east+dx*distance-dz*crossTrackMetres;
 const z=(site.lat-trollRim.lat)*111320+dz*distance+dx*crossTrackMetres;
 // Surveyed clearance for this fixed track, independent of terrain streaming.
 position.set(x,2190-secondsFromCrest*.75,z);
}

// Valley-side front quarter, flying parallel with the Arcus. A small
// difference in groundspeed lets the wings drift across the fixed bearing.
export function frameTrollReverse(camera,plane,age){
 const range=Math.max(1,1.6/camera.aspect);
 const lead=(43+(3-age)*3)*range,side=-51*range;
 camera.position.set(plane.x+lead*dx-side*dz,plane.y+53*range,plane.z+lead*dz+side*dx);
 const lookAhead=lead-24*range;
 camera.up.set(0,1,0);
 camera.lookAt(plane.x+lookAhead*dx,plane.y-19*range,plane.z+lookAhead*dz);
}

export function frameTrollGlider(camera,plane){
 // Hold one elevated chase angle. The passing crest reveals the valley.
 const range=.92*Math.max(1,1/camera.aspect);
 const along=28*range,side=9*range,above=46*range,lead=5*range;
 camera.position.set(plane.x-along*dx-side*dz,plane.y+above,plane.z-along*dz+side*dx);
 camera.up.set(0,1,0);
 camera.lookAt(plane.x+lead*dx,plane.y,plane.z+lead*dz);
}
