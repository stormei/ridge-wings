const key='ridgewings.immersion.v1';
const labels={
 head:'Head movement',stabilization:'Gaze stabilization',turnLook:'Look into turns',
 vibration:'Cockpit vibration',controller:'Controller vibration',aerodynamic:'Aerodynamic sound',
 mechanical:'Mechanical sounds',breathing:'Breathing',ground:'Ground feedback'
};
export const presets={
 Comfort:{head:.3,stabilization:.4,turnLook:0,vibration:.2,controller:.45,aerodynamic:.7,mechanical:.5,breathing:0,ground:.4},
 Realistic:{head:.8,stabilization:.75,turnLook:0,vibration:.7,controller:.85,aerodynamic:1,mechanical:.8,breathing:.45,ground:.8},
 'Full immersion':{head:1,stabilization:1,turnLook:1,vibration:1,controller:1,aerodynamic:1,mechanical:1,breathing:1,ground:1}
};

export function loadImmersion(){
 const values={...presets.Realistic};
 try{
  const saved=JSON.parse(localStorage.getItem(key));
  for(const id in values)if(Number.isFinite(saved?.[id]))values[id]=Math.max(0,Math.min(1,saved[id]));
 }catch{/* Private browsing or malformed storage. */}
 return values;
}

export function bindImmersion(panel,values,getSeat){
 function row(id,title,tag){
  const div=document.createElement('div'),label=document.createElement('label'),control=document.createElement(tag);
  div.className='weather-row';
  label.htmlFor=control.id='immersion-'+id;
  label.textContent=title;
  div.append(label,control);
  panel.append(div);
  return control;
 }
 const preset=row('preset','Preset','select');
 for(const name in presets)preset.add(new Option(name,name));
 const custom=new Option('Custom','custom');
 custom.disabled=true;
 preset.add(custom);
 const sliders=[];
 function refresh(save){
  preset.value=Object.keys(presets).find(name=>Object.keys(labels).every(id=>values[id]===presets[name][id]))??'custom';
  for(const {id,input,output} of sliders){
   input.value=Math.round(100*values[id]);
   output.value=values[id]?input.value+'%':'Off';
   input.setAttribute('aria-valuetext',output.value);
  }
  if(save)try{localStorage.setItem(key,JSON.stringify(values));}catch{/* Keep live settings. */}
 }
 for(const [id,title] of Object.entries(labels)){
  const input=row(id,title,'input'),output=document.createElement('output');
  input.type='range';input.min=0;input.max=100;
  output.htmlFor.add(input.id);
  input.after(output);
  sliders.push({id,input,output});
  input.oninput=()=>{values[id]=input.valueAsNumber/100;refresh(true);};
 }
 preset.onchange=()=>{Object.assign(values,presets[preset.value]);refresh(true);};
 const fields=[];
 if(getSeat){
  // Use the actual Me seat controls, independently of the motion preset.
  for(const [id,title] of [['seatHeight','Seat height'],['backrest','Backrest']]){
   const input=row(id,title,'input'),output=document.createElement('output');
   input.type='range';input.min=0;input.max=100;input.step=5;
   output.htmlFor.add(input.id);input.after(output);
   const sync=()=>{
    const panel=getSeat();
    input.disabled=!panel;
    input.value=Math.round(100*(panel?.state[id]??.5));
    output.value=input.value+'%';
   };
   input.oninput=()=>{
    getSeat()?.setSeat(id,input.valueAsNumber/100);
    sync();
   };
   fields.push(sync);
   sync();
  }
 }
 const help=document.createElement('p');
 help.textContent='Set an effect to zero to turn it off. Sound and controller levels also follow their main volume and device settings.';
 if(getSeat)help.textContent+=' Pilot and Wide share the seat. Both adjustments start at 50%.';
 panel.append(help);
 refresh(false);
 return ()=>fields.forEach(sync=>sync());
}

// A voluntary simulator reminder, never a launch interlock or a real checklist.
export function addCockpitChecks(briefing){
 const list=document.createElement('details'),summary=document.createElement('summary');
 list.className='sim-briefing-controls';
 summary.textContent='Preflight · simulator cockpit checks';
 list.append(summary);
 for(const item of ['Seat view and control travel','Airbrakes, trim and flap positions','Altimeter and landing gear','Wind direction and canopy position']){
  const label=document.createElement('label'),box=document.createElement('input');
  box.type='checkbox';
  label.append(box,' '+item);
  list.append(label,document.createElement('br'));
 }
 briefing.append(list);
}
