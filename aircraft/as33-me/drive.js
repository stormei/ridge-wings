// Fixed-step gameplay approximation. Thrust, mast drag and transition times are estimates.
// EASA.A.656 issue 05 gives 25 kW continuous at 3000 rpm and 18 usable Ah.
export class ElectricDrive {
 constructor(){this.reset();}
 reset(){
  this.launch=null;
  this.isolated=false;this.extended=false;this.travel=0;this.command=0;this.rpm=0;this.phase=0;
  this.chargeAh=18;this.thrust=0;this.drag=0;
 }
 toggle(){if(this.isolated||(this.launch&&!this.extended&&!this.launch.secure))return false;this.extended=!this.extended;this.command=0;return true;}
 setIsolated(isolated){
  this.isolated=Boolean(isolated);
  if(this.isolated)this.command=0;
 }
 adjust(delta){
  if(this.launch&&delta>0&&(this.launch.held||this.travel<12||(!this.launch.airborne&&this.launch.blocker)))return;
  if(this.extended&&!this.isolated)this.command=Math.min(1,Math.max(0,this.command+delta));}
 step(dt,speed,density){
  if(this.launch&&(this.launch.held||!this.launch.secure))this.command=0;
  const turn=2*Math.PI;
  const target=!this.isolated&&this.extended && this.travel===12 && this.chargeAh>0?3000*Math.cbrt(this.command):0;
  this.rpm+=Math.sign(target-this.rpm)*Math.min(Math.abs(target-this.rpm),2200*dt);
  this.phase=(this.phase+this.rpm*turn*dt/60)%turn;
  if(!this.rpm&&!this.isolated){
   const offset=this.phase-Math.round(this.phase/Math.PI)*Math.PI;
   this.phase-=Math.sign(offset)*Math.min(Math.abs(offset),2*dt);
   if(this.extended)this.travel=Math.min(12,this.travel+dt);
   else if(Math.abs(offset)<1e-6)this.travel=Math.max(0,this.travel-dt);
  }
  const watts=target?25000*(this.rpm/3000)**3:0;
  this.chargeAh=Math.max(0,this.chargeAh-watts*dt/(.90*350*3600));
  const rho=Math.max(.1,density),v=Math.max(0,speed);
  // Actuator disk power includes induced velocity at low airspeed.
  const power=.78*watts,area=Math.PI*.6**2;
  let lo=0,hi=Math.cbrt(power/(2*rho*area));
  for(let i=0;i<12;i++){
   const induced=(lo+hi)/2;
   if(2*rho*area*induced*(v+induced)**2>power)hi=induced;else lo=induced;
  }
  this.thrust=power/Math.max(.01,v+(lo+hi)/2);
  this.drag=.5*rho*v*v*(.018*Math.min(1,this.travel/2)+.055*Math.max(0,this.travel-2)/10);
 }
}
export function electricAirframe(xml){
 const force=(name,z,x)=>`<force name="${name}" frame="BODY"><location unit="M"><x>0.2</x><y>0</y><z>${z}</z></location><direction><x>${x}</x><y>0</y><z>0</z></direction></force>`;
 return xml.replace('<emptywt unit="KG">320</emptywt>','<emptywt unit="KG">415</emptywt>')
  .replace('</fdm_config>',`<external_reactions>${force('me_drive',1.04,1)}${force('me_mast',.62,-1)}</external_reactions></fdm_config>`);
}
