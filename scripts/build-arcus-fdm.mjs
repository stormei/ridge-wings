import {ARCUS_POLAR_COEFFICIENTS} from '../src/aircraft/arcus/arcus-flight-data.js';
// Original experimental model; coefficients live in the explicitly estimated
// configuration. This is not a port of a certified Arcus flight-dynamics model.
import {writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {ARCUS_S as a,ARCUS_ESTIMATES as e,ARCUS_AERO_ESTIMATES as c,ARCUS_CONTACTS as contacts,ARCUS_CG_CALIBRATION as cg} from '../src/aircraft/arcus/arcus-s-config.js';
const p=n=>`<property>${n}</property>`,v=n=>`<value>${n}</value>`,prod=(...x)=>`<product>${x.join('')}</product>`,sum=(...x)=>`<sum>${x.join('')}</sum>`;
const qs=[p('aero/qbar-psf'),p('metrics/Sw-sqft')],qsb=[...qs,p('metrics/bw-ft')],qsc=[...qs,p('metrics/cbarw-ft')];
const term=(factor,k,property,rate)=>prod(...factor,v(k),...(property?[p(property)]:[]),...(rate?[p(rate)]:[]));
const fn=(name,body)=>`<function name="${name}">${body}</function>`;
const table=(property,rows)=>`<table><independentVar lookup="row">${property}</independentVar><tableData>${rows.map(r=>r.join(' ')).join('\n')}</tableData></table>`;
const cl=table('aero/alpha-deg',[[-180,0],[-90,0],[-30,-.8],[-15,-1.1],[-8,-.518],[0,e.cl0],[4,e.cl0+e.clAlpha*4*Math.PI/180],[8,e.cl0+e.clAlpha*8*Math.PI/180],[12,1.30],[14,1.35],[18,.9],[30,.8],[90,0],[180,0]]);
const flapLift=table('fcs/flap-pos-norm',[[-1,-.195],[-2/3,-.16],[-1/3,-.08],[0,0],[1/3,.09],[2/3,.135],[1,.16]]);
const authority=table('aero/alpha-deg',[[-180,.15],[-20,.2],[-12,.55],[-8,1],[10,1],[14,.55],[18,.2],[30,.15],[180,.15]]);
// Estimated separated-flow increments: no activation in normal flight.
const separated=table('aero/alpha-deg',[[-180,0],[12,0],[14,.2],[18,1],[45,1],[90,0],[180,0]]);
const pHat=prod(p('velocities/p-aero-rad_sec'),p('aero/bi2vel'));
const spinRoll=prod(...qsb,separated,sum(prod(v(.78),pHat),prod(v(-8),pHat,pHat,pHat)));
const spinYaw=prod(...qsb,separated,sum(prod(v(-.12),p('aero/beta-rad')),prod(v(.14),p('velocities/r-aero-rad_sec'),p('aero/bi2vel')),prod(v(.12),pHat)));
const pitchAlpha=table('aero/alpha-deg',[[-180,1],[-30,.5],[-8,c.cmAlpha*(-8)*Math.PI/180],[0,0],[12,c.cmAlpha*12*Math.PI/180],[14,c.cmAlpha*14*Math.PI/180],[20,-.32],[30,-.45],[45,-.7],[60,-1],[90,-1.2],[180,-1]]);
const polar=table('aero/arcus-cl',[[0,.009],...ARCUS_POLAR_COEFFICIENTS.map(r=>[r.cl,r.cd]),[1.69,.045],[2,.08]]);
// Laminar-bucket mismatch: optimum CL moves with camber. Estimated penalty
// matches the manual's flap scheduling; the optimum polar remains measured.
const optimumCl=table('fcs/flap-pos-norm',[[-1,.28],[-2/3,.38],[-1/3,.49],[0,.72],[1/3,1.02],[2/3,1.27],[1,1.5]]);
const bucketError=`<difference>${p('aero/arcus-cl')}${optimumCl}</difference>`;
const flapDrag=prod(v(.012),bucketError,bucketError);
// Separated-flow pressure drag remains high after lift breaks down. All
// increments are estimates; zero inside the normal attached-flow envelope.
const separationDrag=`<table><independentVar lookup="row">aero/alpha-deg</independentVar><tableData>
-180 0.05
-90 1.8
-30 0.45
-15 0.12
-8 0
12 0
14 0.025
18 0.14
30 0.45
90 1.8
180 0.05
</tableData></table>`;
const slipDrag=prod(v(.65),p('aero/beta-rad'),p('aero/beta-rad'));
const contact=(name,x,y,z,retractable=0,brake='NONE',structure=false)=>`<contact type="${structure?'STRUCTURE':'BOGEY'}" name="${name}"><location unit="M"><x>${x}</x><y>${y}</y><z>${z}</z></location><static_friction>0.65</static_friction><dynamic_friction>0.45</dynamic_friction>${structure?'':'<rolling_friction>0.018</rolling_friction>'}<spring_coeff unit="LBS/FT">${structure?3000:9000}</spring_coeff><damping_coeff unit="LBS/FT/SEC">${structure?400:1100}</damping_coeff>${structure?'':`<max_steer unit="DEG">0</max_steer><brake_group>${brake}</brake_group><retractable>${retractable}</retractable>`}</contact>`;
const scale=(name,input,output,lo,hi,domain='')=>`<aerosurface_scale name="${name}"><input>${input}</input>${domain}<range><min>${lo}</min><max>${hi}</max></range><output>${output}</output></aerosurface_scale>`;
const kin=(name,input,output,seconds)=>`<kinematic name="${name}"><input>${input}</input><traverse><setting><position>0</position><time>0</time></setting><setting><position>1</position><time>${seconds}</time></setting></traverse><output>${output}</output></kinematic>`;
const point=(name,m,x,y,z)=>`<pointmass name="${name}"><weight unit="KG">${m}</weight><location name="POINTMASS" unit="M"><x>${x}</x><y>${y}</y><z>${z}</z></location></pointmass>`;
export function buildArcusFdm({cgMm=cg.referenceMm}={}){
if(!Number.isFinite(cgMm)||cgMm<cg.minMm||cgMm>cg.maxMm)throw new RangeError('ARCUS CG must be within 50–290 mm');
// Shift the empty-mass station to achieve requested total CG at default loading.
// JSBSim applies the resulting force lever arms and inertia changes naturally.
const emptyCgX=.434+(cgMm-cg.referenceMm)/1000*(e.emptyMassKg+e.frontLoadKg+e.rearLoadKg)/e.emptyMassKg;
const xml=`<?xml version="1.0"?>
<fdm_config name="Arcus S experimental" version="2.0" release="ALPHA">
<fileheader><author>Ridge Wing</author><description>Experimental Arcus S gameplay model. Envelope from manufacturer; polar from XCSoar idaflieg 2025 data; stall and reversal targets from 2013 Arcus manual. Remaining derivatives, inertia, mass distribution and suspension estimated. See docs/arcus-s-integration.md.</description></fileheader>
<metrics><wingarea unit="M2">${a.documented.wingAreaM2}</wingarea><wingspan unit="M">20</wingspan><chord unit="M">${15.59/20}</chord><htailarea unit="M2">1.5</htailarea><htailarm unit="M">4.6</htailarm><vtailarea unit="M2">1.4</vtailarea><vtailarm unit="M">4.6</vtailarm><location name="AERORP" unit="M"><x>0</x><y>0</y><z>0</z></location><location name="EYEPOINT" unit="M"><x>-1.77</x><y>0</y><z>.27</z></location><location name="VRP" unit="M"><x>0</x><y>0</y><z>0</z></location></metrics>
<mass_balance><ixx unit="SLUG*FT2">${e.ixxSlugFt2}</ixx><iyy unit="SLUG*FT2">${e.iyySlugFt2}</iyy><izz unit="SLUG*FT2">${e.izzSlugFt2}</izz><emptywt unit="KG">${e.emptyMassKg}</emptywt><location name="CG" unit="M"><x>${emptyCgX}</x><y>0</y><z>0</z></location>${point('front occupant mass (no visual pilot)',e.frontLoadKg,-1.77,0,0)}${point('rear occupant mass (no visual pilot)',e.rearLoadKg,-.67,0,0)}</mass_balance>
<!-- Simple contact proxies, structural X aft / Y right / Z up. Estimated spring/damping; visual-derived bottom positions, no visual triangle collision. -->
<ground_reactions>${contact('MAIN_WHEEL',...contacts.main,1,'LEFT')}${contact('TAIL_WHEEL',...contacts.tail)}${contact('NOSE_WHEEL',...contacts.nose)}${contact('BELLY',...contacts.belly,0,'NONE',true)}${contact('LEFT_TIP',...contacts.leftTip,0,'NONE',true)}${contact('RIGHT_TIP',...contacts.rightTip,0,'NONE',true)}</ground_reactions>
<propulsion/>
<flight_control name="Arcus S experimental controls">
<channel name="Pitch"><summer name="fcs/arcus-elevator-sum"><input>fcs/elevator-cmd-norm</input><input>fcs/pitch-trim-cmd-norm</input><clipto><min>-1</min><max>1</max></clipto><output>fcs/elevator-pos-norm</output></summer>${scale('elevator radians','fcs/elevator-pos-norm','fcs/elevator-pos-rad',-.314159,.314159)}</channel>
<channel name="Roll">${scale('aileron','fcs/aileron-cmd-norm','fcs/left-aileron-pos-norm',-1,1)}${scale('aileron radians','fcs/left-aileron-pos-norm','fcs/left-aileron-pos-rad',-.279253,.279253)}</channel>
<channel name="Yaw">${scale('rudder','fcs/rudder-cmd-norm','fcs/rudder-pos-norm',-1,1)}${scale('rudder radians','fcs/rudder-pos-norm','fcs/rudder-pos-rad',-.436332,.436332)}</channel>
<channel name="Flaps">${scale('signed flap','fcs/flap-cmd-norm','fcs/flap-pos-norm',-1,1)}${scale('flap degrees','fcs/flap-pos-norm','fcs/flap-pos-deg',-12,12)}</channel>
<channel name="Airbrakes">${kin('airbrake','fcs/speedbrake-cmd-norm','fcs/speedbrake-pos-norm',.6)}</channel>
<channel name="Gear">${kin('gear','gear/gear-cmd-norm','gear/gear-pos-norm',e.gearSeconds)}</channel>
</flight_control>
<aerodynamics>
<property value="0">flightline/thermal-roll-coefficient</property>
${fn('aero/arcus-cl',sum(cl,flapLift,prod(v(c.clBrake),p('fcs/speedbrake-pos-norm'))))}
<axis name="LIFT">${fn('aero/force/arcus-lift',prod(...qs,p('aero/arcus-cl')))}</axis>
<axis name="DRAG">${fn('aero/force/arcus-drag',prod(...qs,sum(polar,separationDrag,slipDrag,prod(v(c.cdBrake),p('fcs/speedbrake-pos-norm')),prod(v(c.cdGear),p('gear/gear-pos-norm')),flapDrag)))}</axis>
<axis name="SIDE">${fn('aero/force/arcus-side',term(qs,c.cyBeta,'aero/beta-rad'))}</axis>
<axis name="ROLL">${fn('aero/moment/arcus-roll',sum(spinRoll,term(qsb,c.clBeta,'aero/beta-rad'),term(qsb,c.clP,'velocities/p-aero-rad_sec','aero/bi2vel'),term(qsb,c.clR,'velocities/r-aero-rad_sec','aero/bi2vel'),prod(authority,term(qsb,c.clAileron,'fcs/left-aileron-pos-rad')),term(qsb,c.clRudder,'fcs/rudder-pos-rad')))}${fn('aero/moment/Roll_thermal_gradient',prod(...qsb,p('flightline/thermal-roll-coefficient')))}</axis>
<axis name="PITCH">${fn('aero/moment/arcus-pitch',sum(prod(separated,term(qsc,-40,'velocities/q-aero-rad_sec','aero/ci2vel')),term(qsc,c.cm0),prod(...qsc,pitchAlpha),term(qsc,c.cmElevator,'fcs/elevator-pos-rad'),term(qsc,c.cmQ,'velocities/q-aero-rad_sec','aero/ci2vel'),term(qsc,c.cmAlphaDot,'aero/alphadot-rad_sec','aero/ci2vel')))}</axis>
<axis name="YAW">${fn('aero/moment/arcus-yaw',sum(spinYaw,term(qsb,c.cnBeta,'aero/beta-rad'),term(qsb,c.cnR,'velocities/r-aero-rad_sec','aero/bi2vel'),term(qsb,c.cnRudder,'fcs/rudder-pos-rad'),term(qsb,c.cnAileron,'fcs/left-aileron-pos-rad')))}</axis>
</aerodynamics></fdm_config>`;
return xml+'\n';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
mkdirSync(new URL('../public/jsbsim-data/aircraft/arcus/',import.meta.url),{recursive:true});writeFileSync(new URL('../public/jsbsim-data/aircraft/arcus/arcus.xml',import.meta.url),buildArcusFdm());
}
