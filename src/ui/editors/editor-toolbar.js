import './editor-toolbar.css';

// Shared navigation keeps both studios connected to the authenticated homepage.
export function createEditorToolbar({active,locationId='molde'}){
 const bar=document.createElement('nav');
 bar.className='editor-toolbar';bar.setAttribute('aria-label','Editor navigation');
 const links=[
  ['home','Home','/?sceneryeditor=1'],
  ['water','Water studio','/?location=molde&aircraft=as33me&watereditor=1'],
  ['vegetation','Vegetation studio',`/?location=${encodeURIComponent(locationId)}&aircraft=as33me&vegetationeditor=1`],
  ['landing','Landing page','/'],
 ];
 for(const [id,label,href] of links){
  const link=document.createElement('a');link.textContent=label;link.href=href;
  if(id===active)link.setAttribute('aria-current','page');
  bar.append(link);
 }
 document.body.append(bar);
 return {dispose(){bar.remove();}};
}
