// World-space cross sections, in metres. The offline ENLB page and the
// rolling terrain workers share the same support, depth and grade response.
import {smoothstep} from './terrain-math.js';
const hump=(d,r)=>1-smoothstep(Math.abs(d),0,r);

export function roadProfile(distance,reach,detail,grade,prominence){
 // A retained gravel lip, a cut on the back slope and a low spoil bank.
 // Follow existing concavities, reducing cuts where a ditch already exists.
 const centre=5.2+.63*reach+.24*detail;
 const cut=1-smoothstep(Math.abs(distance-centre),.6,2.65+.42*reach);
 const fill=hump(distance-centre-3.3-.8*reach,3.65);
 const shoulder=hump(distance-2.7,1.55);
 const depth=(.57+.15*reach+.07*detail)*(1-.66*smoothstep(-prominence,.08,.49));
 return .15*shoulder-depth*cut+(.21+.2*smoothstep(grade,.09,.4)+.07*detail)*fill;
}

export function fieldProfile(along,across,boundary,reach,detail,grade,prominence,noise){
 // Broad cambered strips bend with the valley and run out into headlands.
 // Avoid a regular corrugation. A weak cut follows existing negative relief.
 const drift=across+3.5*noise(along/87,across/51)+2*reach;
 const furrows=noise(along/58,drift/6.5);
 const hollow=hump(furrows+.16*reach+.14,.24);
 const field=(.145*furrows+.08*reach-.105*hollow)*(1-smoothstep(grade,.12,.33));
 const headland=.118*hump(boundary-4.6,3.2)-.19*hump(boundary-9.2-detail,3.1);
 const erosion=.13*smoothstep(-prominence,.03,.42)*(.7+.3*detail);
 return smoothstep(boundary,0,3)*(field+headland-erosion);
}
