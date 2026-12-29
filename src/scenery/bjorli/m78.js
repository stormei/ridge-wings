import {fieldSearch,m77For,comparisonUrl} from './m77.js';

export function m78For(search){
 const params=new URLSearchParams(search);
 return m77For(search)&&(params.get('field78')==='1'||(!params.has('field78')&&params.get('field79')==='1'));
}
export const m78=m78For(fieldSearch(globalThis.location?.search));

export function fieldComparison(href){
 const url=new URL(href);
 url.search=fieldSearch(url.search).toString();
 const active=m78For(url.search);
 if(url.searchParams.has('field79')){
  const next=active&&url.searchParams.get('field79')==='1'?'0':'1';
  url.searchParams.set('field78','1');
  url.searchParams.set('field79',next);
  return {label:next==='0'?'Compare M78':'Compare M79',href:url.href};
 }
 if(!url.searchParams.has('field78')){
  return {label:m77For(url.search)?'Compare M76':'Compare M77',href:comparisonUrl(href)};
 }
 url.searchParams.set('field77','1');
 url.searchParams.set('field78',active?'0':'1');
 return {label:active?'Compare M77':'Compare M78',href:url.href};
}

// Prioritise the approach corridor without removing the turn buffer.
// Leave the nearest ring and stale surface refresh rules intact.
export function approachPriority(distance,forward,flat,agl){
 if(distance<180||flat<1)return distance;
 const focus=Math.max(0,Math.min(1,forward/flat));
 const low=Math.max(0,Math.min(1,(350-agl)/300));
 return distance*(1-(.19+.24*low)*focus*focus);
}

// Replace a fraction of unmeasured open-edge stems with a smaller cohort.
// Keep the same stem slots so all vegetation LODs agree.
export function fringeScale(abundance,patch,roll){
 const edge=Math.max(0,Math.min(1,(.76-abundance)*2.2));
 return 1-edge*(.24+.48*patch)*Math.max(0,1-roll*1.55);
}
