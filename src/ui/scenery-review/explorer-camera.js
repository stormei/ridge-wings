const clamp=(value,min,max)=>Math.max(min,Math.min(value,max));

// The scene uses metres east and south. Grab the landscape, so dragging
// down advances the eye along its horizontal viewing direction.
export function panCamera(state,dx,dy,height){
 const scale=1.6*state.agl/Math.max(1,height);
 translate(state,-dx*scale,dy*scale);
}

export function translate(state,right,forward){
 const yaw=state.heading*Math.PI/180;
 state.x+=forward*Math.sin(yaw)+right*Math.cos(yaw);
 state.z+=right*Math.sin(yaw)-forward*Math.cos(yaw);
 // Keep within the M14 regional elevation window.
 state.x=clamp(state.x,-200000,200000);
 state.z=clamp(state.z,-200000,200000);
}

export function lookCamera(state,dx,dy){
 state.heading=((state.heading+dx*.2)%360+360)%360;
 state.pitch=clamp(state.pitch-dy*.2,-89,75);
}

export function zoomCamera(state,pixels,minHeight=30){
 state.agl=clamp(state.agl*Math.exp(clamp(pixels,-500,500)*.002),minHeight,6000);
}
