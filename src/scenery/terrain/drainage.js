// Local distance from centreline in the bank mesh's runway frame.
export function swaleCentre(along,side){
 return 29+2.3*Math.sin(.031*along+side)+.74*Math.cos(.13*along)+.26*Math.sin(.37*along+side);
}
