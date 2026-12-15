// Diagnostic controls are available only through deliberate review URLs.
export function developerInterface(search){
 const params=new URLSearchParams(search);
 return ['devtools','airfieldinspect','cockpitinspect','cloudinspect','perf','weatherperf','colourcomparison'].some(key=>params.get(key)==='1')||params.has('lightingtest');
}
export const displayLabels={
 'cloud-renderer':{label:'Cloud rendering',options:{volumetric:'Detailed clouds',performance:'Simple clouds'}},
 'cloud-quality':{label:'Cloud detail',options:{low:'Low',medium:'Medium',high:'High',cinematic:'Ultra'}},
 'water-realism':{label:'Water surface',options:{standard:'Standard',realistic:'Dynamic waves',advanced:'Detailed waves',reference:'Coastal surface','fjord-tuned':'Fjord',saved:'Saved preset'}}
};
