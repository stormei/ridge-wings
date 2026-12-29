export function configureAS33InspectionKey(light,{raking=false,interior=false}={}){
 light.intensity=raking?1.7:0;
 light.color.set(1,.985,.955);
 // The overcast HDR supplies broad illumination; reserve the hard key
 // for deliberate raking inspection so it cannot imprint shadow-map facets.
 // Seat fronts face the opposite direction from the instrument fascia.
 // Illuminate the inspected face rather than casting the rear shell onto it.
 light.position.set(...(interior?(raking?[-3,1.7,1.2]:[-2.8,4.8,1.6]):(raking?[-4,1.5,-2.6]:[-2.8,4.8,-3.8])));
}
