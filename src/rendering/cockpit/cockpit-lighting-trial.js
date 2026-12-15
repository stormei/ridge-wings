// Only foreground lights change. No exposure, sky, terrain or shadow-map changes.
export function cockpitLightingProfile(cockpit,enabled,ask21=false){
 if(!cockpit)return {fill:.085,bounce:.03,ambient:.043,diffuse:0,sky:0,glass:0};
 // Broad canopy skylight supplies the shaded panel with diffuse illumination.
 // The hemisphere keeps the upper rails brighter than the footwell; the
 // existing sun and compact shadow map still describe direct-light depth.
 if(enabled&&ask21)return {fill:.06,bounce:.065,ambient:.09,diffuse:.04,sky:.9,canopyBounce:.46,glass:1};
 return enabled?{fill:.06,bounce:.038,ambient:.14,diffuse:.075,sky:.46,glass:1}:
  {fill:.12,bounce:.054,ambient:.116,diffuse:.084,sky:.31,glass:0};
}
