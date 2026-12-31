// Diagnostic variants stay opt-in until repeated matched flights pass.
export function bjorliTrial(params=new URLSearchParams(globalThis.location?.search)){
 const variant=params.get('b10trial');
 const active=params.get('location')==='bjorli'&&params.get('aircraft')==='as33me';
 return {
  forest:active&&(variant==='forest'||variant==='combined'||variant==='scenery'),
  ground:active&&(variant==='ground'||variant==='combined'||variant==='scenery'),
  exterior:active&&(variant==='exterior'||variant==='combined')
 };
}
