// Verified envelope: supplied Arcus manifest and Schempp-Hirth Arcus 20 page.
// Derivatives remain estimates; roll authority is calibrated to the manual reversal.
// See arcus-flight-data.js and docs/arcus-flight-calibration.md.
export const ARCUS_ESTIMATES=Object.freeze({emptyMassKg:450,frontLoadKg:80,rearLoadKg:80,ixxSlugFt2:4200,iyySlugFt2:1100,izzSlugFt2:5300,cl0:.25,clAlpha:5.5,cd0:.012,inducedDrag:.0155,flexAtOneG:.20,flexPerG:.24,flexTimeConstant:.65,lodDistancesM:[0,60,180],gearSeconds:5});
export const ARCUS_AERO_ESTIMATES=Object.freeze({clFlap:.42,clBrake:-.22,cdBrake:.09,cdGear:.012,cdFlap:.035,cyBeta:-.65,clBeta:-.10,clP:-.65,clR:.12,clAileron:.27,clRudder:.012,cm0:.0963,cmAlpha:-1.20,cmElevator:-.90,cmQ:-24,cmAlphaDot:-8,cnBeta:.14,cnR:-.20,cnRudder:-.050,cnAileron:-.012});
// Structural frame: X aft, Y right, Z up. Wheel bottom coordinates are measured
// from runtime neutral geometry relative to PHYSICS_CG, not its morph bounds.
export const ARCUS_CONTACTS=Object.freeze({main:[-.609,0,-.749],nose:[-2.63,0,-.500],tail:[4.88,0,-.270],belly:[-.1,0,-.491],leftTip:[.7,-9.9,.50],rightTip:[.7,9.9,.50]});
export const ARCUS_S={id:'arcus',name:'Arcus S',intro:'ARCUS S 20 · EXPERIMENTAL FLIGHT MODEL',type:'sailplane',modelUrl:'/models/arcus-s/arcus-s-lod0.glb',wingspanM:20,modelRotationY:0,marker:'ARCUS_S_AUTHORED',cockpitFov:86,cockpitPitchDeg:-7,initialGear:1,retractableGear:true,hasFlaps:true,maxFlaps:12,fdmModel:'arcus',fdmFiles:['arcus.xml'],initialSpeedKts:58,initialGammaDeg:-1.6,initialAlphaDeg:4.5,elevatorNeutral:0,elevatorSign:1,stallKts:42,stallDirtyKts:40,approachKts:55,bestGlideKts:60,vneKts:280/1.852,initialPower:0,limits:'ARCUS S · EXPERIMENTAL AERODYNAMICS · NOT VALIDATED',documented:{spanM:20,lengthM:8.73,wingAreaM2:15.59,maxMassKg:850,vneKph:280,source:'https://www.schempp-hirth.com/flugzeuge/arcus'},estimates:ARCUS_ESTIMATES};

// Estimated datum alignment: nominal 610 kg configuration is assigned midpoint
// CG. This is a simulation calibration, not an aircraft weighing measurement.
export const ARCUS_CG_CALIBRATION=Object.freeze({referenceMm:170,minMm:50,maxMm:290});
