// Copy already resolved, identically sized scene-linear HDR colour without
// drawing another full-screen shader. Switching targets first resolves MSAA.
export function copyHdrColor(renderer,source,destination){
 if(source.width!==destination.width||source.height!==destination.height)throw new Error('HDR colour copy requires matching target sizes');
 renderer.setRenderTarget(destination);
 renderer.copyTextureToTexture(source.texture,destination.texture);
 // copyTextureToTexture temporarily binds its own framebuffer.
 renderer.setRenderTarget(destination);
}
