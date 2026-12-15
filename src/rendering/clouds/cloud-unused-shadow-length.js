// This simulator consumes cloud RGBA and Beer shadow maps, but never consumes
// atmosphereShadowLength. With haze off, the no-cloud shadow-length march only
// writes that unused export. Keep it when haze needs it, and keep every shadow
// calculation that contributes to actual cloud lighting/aerial perspective.
export function skipUnusedClearSkyShadowLength(shader){
 const anchor='if (!hitClouds) {\n    #ifdef SHADOW_LENGTH';
 if(shader.split(anchor).length!==2)throw new Error('Cloud clear-sky shadow-length shader changed');
 return shader.replace(anchor,'if (!hitClouds) {\n    #if defined(SHADOW_LENGTH) && defined(HAZE)');
}

// Preserve the MRT output layout while allowing the compiler to remove the
// unused shadow-length history fetches and variance filter. Cloud RGBA uses
// its original, independent resolve. Keep the diagnostic view functional.
export function skipUnusedShadowLengthResolve(shader){
 const assignment=/outputShadowLength = [^;]+;/g;
 const matches=shader.match(assignment);
 if(matches?.length!==5)throw new Error('Cloud shadow-length resolve shader changed');
 return shader.replace(assignment,original=>`\n#ifdef DEBUG_SHOW_SHADOW_LENGTH\n${original}\n#else\noutputShadowLength = 0.0;\n#endif\n`);
}
