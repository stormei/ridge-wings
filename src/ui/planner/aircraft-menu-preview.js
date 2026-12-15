// The planner embeds the same inspection page used for standalone model reviews.
export function createAircraftMenuPreview(host){
 const frame=document.createElement('iframe');
 frame.className='aircraft-preview-stage';
 const comparison=document.createElement('button');
 comparison.type='button';
 comparison.className='aircraft-comparison';
 host.replaceChildren(frame,comparison);
 let selected,shown;
 function show(id){
  if(shown===id)return;
  shown=id;
  const url=new URL(id==='discus2c'?'/aircraft/discus2c-rebuild/imported.html':'/aircraft/as33/view.html',location.href);
  url.searchParams.set('aircraft',id);
  url.searchParams.set('embedded','1');
  frame.title=id==='as33'?'AS 33 Es model inspection':'Selected aircraft inspection';
  frame.src=url.href;
  comparison.hidden=selected==='as33';
  comparison.textContent=id==='as33'?'Return to selected aircraft':'Inspect AS 33 Es';
 }
 comparison.onclick=()=>show(shown==='as33'?selected:'as33');
 return {select(id){
  const previewId=id==='as33-stall-10'?'as33':id;
  if(previewId!==selected){selected=previewId;show(previewId);}
 }};
}
