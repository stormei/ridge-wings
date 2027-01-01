// M9 terrain only. CloudShadows inserts this in the sun block after resolving
// visibility. skyResponse is consumed by the following hemisphere, never by
// the direct beam, the specular lobe, or the aerial perspective pass.
//
// Integrate the same normalized linear sky fitted in sky-irradiance.js over
// the intersection of the upper sky and the receiver's positive hemisphere.
// With u = cos(tilt) and n the DEM normal, the cosine-weighted sky fraction
// is (1+u)/2. Its first vector moment, divided by pi, is
// 2/3 [(1-tilt/pi)n + sin(tilt)/pi * up]. Subtract 2/3 of the sky fraction
// in the vertical component to keep the horizontal probe unchanged.
// Approximate acos(u)/pi on [0,1] with a square root times a quadratic.
export const m9LightingWGSL=`
     #ifdef HEMILIGHT1
     let up9=saturate(landscapeNormal9.y);
     let plane9=.5+.5*up9;
     let angle9=sqrt(1.-up9)*(.5+up9*(-.0663+.01646*up9));
     let vertical9=(1.-angle9)*up9+.31830989*sqrt(1.-up9*up9)-plane9;
     let clear9=1.-saturate(cloudBlocked);
     let side9=dot(landscapeNormal9.xz,dome.xz)*clear9;
     let moment9=.66666667*((1.-angle9)*side9+vertical9*dome.y);
     // Guard against negative radiance where the fitted lobe is extrapolated.
     let direction9=clamp(moment9/plane9,-.54,.60);

     // The directional skyline already sees a tilted plane. Ridge shelter
     // instead measures additional curvature. Count overlapping losses once.
     let open9=saturate(min(horizon9.y,plane9*ridgeSky9));
     let hidden9=plane9-open9;
     let sky9=light1.vLightDiffuse.rgb;
     let soil9=light1.vLightGround;
     let above9=mix(soil9,sky9,.5+.5*light1.vLightData.y);
     // Replace the original tilted hemisphere response rather than applying
     // its directional bias a second time. Retain small material normals
     // through Babylon's existing NdotL in the hemisphere light itself.
     let baseline9=max(vec3f(.0001),mix(soil9,sky9,.5+.5*dot(landscapeNormal9,light1.vLightData.xyz)));
     let blue9=vec3f(.78,.97,1.27)*shade*(.12+.11*dome.w);
     let domeLight9=above9*open9*(vec3f(1.+direction9)+blue9);
     // The lower hemisphere colour comes from the shared daylight rig.
     // A cut bank receives some light back from its opposite wall. Darken
     // this return in broad cloud shade, preserving diffuse-only bounce.
     let reflected9=soil9*((1.-plane9)+.74*hidden9)*(.54+.46*clear9);
     let relative9=(domeLight9+reflected9)/baseline9;
     let response9=clamp(relative9,vec3f(.30),vec3f(1.75));
     skyResponse=mix(vec3f(1.),response9,daylight*(1.-uniforms.airfieldPhoto));
     #endif
`;
