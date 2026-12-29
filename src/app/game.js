import {flightWaterRegion} from '../scenery/water/flight-region.js';
import {createArrivalScenery} from '../scenery/arrival-scenery.js';
import {createSiteTerrain,useMappedRiver} from '../scenery/terrain/site-terrain.js';
import {createRunway} from '../flight/site-runway.js';
import {m79} from '../scenery/bjorli/m79.js';
import {m78,fieldComparison} from '../scenery/bjorli/m78.js';
import {m77,adaptEye,plantWind,fieldWind,createFieldBudget} from '../scenery/bjorli/m77.js';
import {m76,fieldTreeScale,sceneryCeiling,sceneryFloor} from '../scenery/bjorli/m76.js';
import {m74,m75} from '../scenery/bjorli/m74-profile.js';
import {clubhouseTrees} from '../scenery/bjorli/m74-trees.js';
import {thermalWeather as plumeModeAvailable} from '../rendering/babylon/soaring-daylight.js';
import {cloudBank,cloudFilmSeconds,cloudFilmStart,cloudFilmWeather,cloudGust,cloudPilot,cloudCockpit,frameCloudFilm} from '../flight/cloud-film.js';
import {createCloudFilmControls} from '../ui/cloud-film.js';
import {createFlightClock,flightStepSeconds} from '../simulation/flight-clock.js';
import {createBjorliTerrain,resolveBjorliDropoff} from '../simulation/bjorli-terrain.js';
import {createTerrainFocus} from '../scenery/terrain/terrain-focus.js';
import {createCanopyField} from '../scenery/vegetation/canopy-field.js';
import {createFlightRenderer} from '../rendering/babylon/renderer.js';
import {atmosphereTier,valleyAirEnabled} from '../rendering/babylon/atmosphere-profile.js';
import {horizonColour,horizonTile} from '../scenery/bjorli/bjorli-horizon.js';
import {createImageryAvailability,nearAtlasCentre} from '../scenery/terrain/imagery-availability.js';
import {decodeTile} from '../scenery/terrain/terrain-tile-decode.js';
import {createTerrainTileLoader} from '../scenery/terrain/terrain-tile-loader.js';
import {createTerrainStream} from '../scenery/terrain/terrain-stream.js';
import {terrainMotion} from '../scenery/terrain/terrain-motion.js';
import {createAlpineDetail} from '../scenery/terrain/alpine-detail.js';
import {alpineSegments} from '../scenery/terrain/alpine-mesh.js';
import {createTrollDetail} from '../scenery/terrain/troll-detail.js';
import {createRegionalElevation} from '../scenery/terrain/regional-elevation.js';
import {installRaumaBanks} from '../rendering/babylon/rauma-banks.js';
import {carveRiver,channelAt} from '../scenery/bjorli/m16-channel.js';
import {createRegionalHydro} from '../scenery/water/regional-hydro.js';
import {createTerrainGridWorker} from '../scenery/terrain/terrain-grid.js';
import {fractionalTile,sampleElevationTiles} from '../scenery/terrain/terrain-grid-source.js';
import {createTerrainTransitions} from '../scenery/terrain/terrain-transition.js';
import {departureRings,refinementRings,nearImageryPriority,withinLocalDtm,withParentImagery,valleyStart,valleyCrop} from '../scenery/terrain/terrain-departure.js';
import {canRetainTerrain} from '../scenery/terrain/terrain-residency.js';
import {createTerrainMorpher} from '../scenery/terrain/terrain-morph.js';
import {createTerrainCoverReader} from '../scenery/terrain/terrain-cover.js';
import {createFlightStallMonitor} from '../flight/flight-stalls.js';
import {bindAS33LXInteraction} from '../../aircraft/as33/lx9070-controls.js';
import {bindAS33PanelInteraction} from '../../aircraft/as33-me/panel-controls.js';
import {bindAS33RadioInteraction} from '../../aircraft/as33/radio-compass.js';
import {createMapGeography,addMapPlaces} from '../flight/instruments/lx/map-geography.js';
import {createFlightPanel} from '../flight/instruments/lx/9070/flight-panel.mjs';
import {createLXControlPanel} from '../flight/instruments/lx/control-panel.js';
import {BJORLI_VEGETATION_EXCLUSIONS as DISCUS_BJORLI_MAP_DATA} from '../scenery/bjorli/bjorli-vegetation-exclusions.js';
import {discusCockpitLighting} from '../../aircraft/discus2c-rebuild/cockpit-optics.js';
import {DISCUS2C,loadDiscus2c,bindDiscus2cInteraction,createDiscus2cGamePanel} from '../aircraft/discus/discus2c-aircraft.js';
import '../aircraft/discus/discus2c-game.css';
import {siteFrame} from '../scenery/terrain/scenery-regions.js';
import {createMeGroundShadow} from '../flight/me-ground-shadow.js';
import {clearGround,createGroundRun,finalDemand,groundAirframe,startGroundExercise} from '../flight/me-ground.js';
import {createMeLaunch,launchRunway} from '../flight/me-launch.js';
import {mountLaunchGuide} from '../ui/me-launch.js';
import {createElectricMotorAudio} from '../../aircraft/as33-me/sound.js';
import {ElectricDrive,electricAirframe} from '../../aircraft/as33-me/drive.js';
import {loadVisibility} from '../../aircraft/as33-me/master-visibility.js';
import {as33MeEyeExposure,as33MePanelLighting,configureAS33MePanelShadow,orientPanelSky} from '../../aircraft/as33-me/panel-lighting.js';
import {createMeBatches,meBatchKey} from '../../aircraft/as33-me/master-batches.js';
import {loadPilot} from '../../aircraft/as33-me/master-pilot.js';
import {createMasterViews} from '../../aircraft/as33-me/master-views.js';
import {addMeTanks,ballastStep} from '../../aircraft/as33-me/master-systems.js';
import {prepareAS33,as33Url} from '../../aircraft/as33/flight.js';
import {loadAndalsnesDtm,sampleAndalsnesDtm} from '../scenery/andalsnes/andalsnes-dtm.js';
import {loadMoldeDtm,sampleMoldeDtm} from '../scenery/molde/molde-terrain-detail.js';
import {EUROFOX,loadEurofox,updateEurofox,bindEurofoxCockpit} from '../aircraft/powered/eurofox2k-aircraft.js';
import {createAerotow,initializeTowAircraft,runwayTowPositions,towSiteForAirport} from '../flight/aerotow.js';
import {withTowHook,modelCg} from '../flight/aerotow-physics.js';
import {createSimulatorInterface,developerInterface} from '../ui/simulator-interface.js';
import {createFullFlightBenchmark} from '../rendering/full-flight-benchmark.js';
import {createTerrainColourComparison} from '../scenery/terrain/terrain-colour-comparison.js';
import {createPhotographicTerrain} from '../scenery/terrain/photographic-terrain.js';
import {createWorkSlice} from '../scenery/scenery-work-slice.js';
import {crownRelief} from '../scenery/vegetation/forest-relief.js';
import {createGroundColour} from '../scenery/vegetation/ground-colour.js';
import {sr16TilesAt} from '../scenery/vegetation/sr16.js';
import {loadFlightMasks} from '../scenery/vegetation/flight-masks.js';
import {bjorliGroundTextures} from '../scenery/bjorli/bjorli-ground-material.js';
import {BJORLI_RUNWAY} from '../scenery/bjorli/bjorli-airfield-layout.js';
import {bjorliApronTerrainHeight} from '../scenery/bjorli/bjorli-airfield-surfaces.js';
import {createBjorliInspection} from '../scenery/bjorli/bjorli-airfield-inspection.js';
import {createWaterGpuTimer} from '../scenery/water/water-gpu-timer.js';
import * as THREE from 'three';
import {arcusCockpitLighting,arcusSkyDirection} from '../aircraft/arcus/arcus-s-lighting.js';
import {applyArcusAcceptanceCase,arcusAcceptanceCases} from '../aircraft/arcus/arcus-acceptance-cases.js';
import {ARCUS_S,loadArcus} from '../aircraft/arcus/arcus-s-aircraft.js';
import {loadArcusSurfaceTextures} from '../aircraft/arcus/arcus-surface-textures.js';
import {loadArcusCockpitAssets} from '../aircraft/arcus/arcus-cockpit-assets.js';
import {bindArcusCanopy} from '../aircraft/arcus/arcus-s-canopy.js';
import {fitArcusCrew} from '../aircraft/arcus/arcus-crew.js';
import {loadArcusCrewFace} from '../aircraft/arcus/arcus-crew-face.js';
import {solveArcusTrim} from '../aircraft/arcus/arcus-s-trim.js';
import {createArcusPanel} from '../aircraft/arcus/arcus-s-panel.js';
import {bindDiscusSystems} from '../aircraft/discus/discus2b-systems.js';
import {createDiscusDisplays,createDiscusControlPanel} from '../aircraft/discus/discus2b-displays.js';
import {finishDiscus2b} from '../aircraft/discus/discus2b-finish.js';
import {DISCUS2B,loadAuthoredDiscus,alignDiscusFlightFrame,discusControlState} from '../aircraft/discus/discus2b-aircraft.js';
import {protocol,trials,trialPlan} from '../flight/pilot-trials.js';
import {createFlightRecorder,captureReplayTerrain,saveFlight} from '../flight/flight-recording.js';
import {createAdvancedThermal} from '../flight/advanced-thermalling.js';
const flightRecorder=createFlightRecorder();
let lastRecordedFlight=null,flightSavePromise=Promise.resolve();
function finishRecording(){
 const flight=flightRecorder.finish();if(!flight)return flightSavePromise;
 flight.terrain=captureReplayTerrain(flight.samples,terrainAtWorld);lastRecordedFlight=flight;
 flightSavePromise=flightSavePromise.catch(()=>{}).then(()=>saveFlight(flight));return flightSavePromise;
}
async function openFlightAnalysis(){
 const button=document.querySelector('#analyse-flight');button.disabled=true;
 try{await finishRecording().catch(error=>lastRecordedFlight?saveFlight(lastRecordedFlight):Promise.reject(error));if(lastRecordedFlight)location.assign(`/flight-analysis.html?flight=${encodeURIComponent(lastRecordedFlight.id)}`);}
 catch(error){console.error('Flight could not be saved',error);button.textContent='SAVE FAILED · RETRY';}
 finally{button.disabled=false;}
}
import {captureP51Neutral,p51Command,p51PilotDemand,createP51HandlingController} from '../aircraft/powered/p51-controls.js';
import {createWeatherPerformance} from '../atmosphere/weather-performance.js';
import {createRidgeCloudClient} from '../rendering/clouds/ridge-cloud-client.js';
const weatherPerformance=createWeatherPerformance();
import {flightStartConfig,flightStartPreview} from '../flight/flight-start.js';
import {createRouteWeather,routeStart} from '../atmosphere/live-weather.js';
import {legacySnapshots,metCell,fetchWeather,fetchRegionalWeather,weatherProfileAt} from '../atmosphere/weather-import.js';
import {createWeatherMenu} from '../ui/weather/weather-menu.js';
import {setImportedAtmosphere} from '../atmosphere/atmosphere-profile.js';
import {conditionInstant,validConditionDate} from '../atmosphere/soaring-condition-data.js';
import {refineLs8Airspeed} from '../aircraft/ls8/ls8-airspeed-finish.js';
let disposeAirspeedFinish=null;
import {createTerrainLightingTrial} from '../scenery/terrain/terrain-lighting-trial.js';
import {installDaylightLightingControl} from '../rendering/daylight-lighting-trial.js';
import {createWaterEditor} from '../scenery/water/water-editor.js';
import {createVegetationEditor} from '../ui/editors/vegetation-editor.js';
import {loadVegetation} from '../scenery/vegetation/vegetation-studio-data.js';
const vegetationEditorMode=new URLSearchParams(location.search).get('vegetationeditor')==='1';
import {loadWaterDefault,resolveWaterSelection,populateWaterPresets,syncSharedWaterPresets} from '../scenery/water/WaterTuning.ts';
const waterEditorMode=new URLSearchParams(location.search).get('watereditor')==='1';
import {createInFlightHelp} from '../ui/flight-help.js';
import {createChaseInformation} from '../ui/chase-information.js';
import '../ui/chase-information.css';
import {createFlightCues,insideRunway,runwayRoughness} from '../flight/flight-cues.js';
import {createFlightFeedback,rumbleStrength,rumbleActuator} from '../flight/gamepad-feedback.js';
import {loadInputSettings,axisInput,defaultButtons,heldAircraftControls,readControllers,selectController} from '../flight/input-settings.js';
import {createAirBumps} from '../flight/air-bumps.js';
import {createThermalWingLift,withAs33WingAir,sampleWingAir,thermalRollProperty,thermalWingLiftSlopes} from '../flight/thermal-wing-lift.js';
const flightFeedback=createFlightFeedback(),flightCues=createFlightCues();
let inputSettings=loadInputSettings();
addEventListener('flightline-input-changed',()=>{inputSettings=loadInputSettings();});
addEventListener('storage',()=>{inputSettings=loadInputSettings();});
import {applyLs8LaunchTrim,solveLs8LaunchTrim} from '../aircraft/ls8/ls8-launch-trim.js';
import {fryaDay} from '../atmosphere/frya-day.js';
import {lxTerrain} from '../flight/instruments/lx/9070/regional-terrain.mjs';
import {loadAirSurface} from '../atmosphere/bjorli-air-surface.js';
import {attachMoistColumns} from '../simulation/moist-thermal.js';
import {createAdvectedColumns,referenceWind} from '../simulation/advected-moisture.js';
import {parcelTransport} from '../simulation/parcel-transport.js';
import {connectedProfile,createThermalContinuity} from '../simulation/thermal-continuity.js';
import {createFeederSampler} from '../rendering/clouds/thermal-weather-map.js';
import {createSoaringWeather} from '../atmosphere/soaring-weather.js';
import {createRivers} from '../scenery/water/river-water.js';
import {wheelSurface} from '../flight/wheel-rumble.js';
import {practicePlan} from '../flight/me-landing.js';
import {createShorelineImageryBlend} from '../scenery/terrain/shoreline-imagery-blend.js';
import {imageryUrl,withMoldeImageryTile,createSwissTerrain} from '../scenery/swiss-scenery.js';
import {createPilotHeadMotion} from '../flight/pilot-head.js';
import {loadImmersion} from '../ui/immersion.js';
import {frameArcusWingtip,wingtipFov} from '../aircraft/arcus/arcus-wingtip-camera.js';
import {createChaseCamera} from '../flight/chase-camera.js';
import {createRenderScaleController} from '../rendering/render-scale.js';
import {createVariometer,createVarioTone} from '../flight/variometer.js';
import {createAirflowAudio} from '../audio/airflow-audio.js';
import {createMissionRadio as createRadioGuide} from '../audio/mission-radio.js';
import {createHomeChallenge,makeHomeCourse} from '../ui/landing/home-challenge.js';
import '../ui/planner/preflight.css';
import {createTerrainPlaceLabels} from '../scenery/terrain/terrain-place-labels.js';
import {createLiftGuide} from '../flight/lift-guide.js';
import {createLiftFlow} from '../atmosphere/lift-flow.js';
import {createThermalVision} from '../ui/thermal-vision.js';
import {createLiftFlowProbe} from '../atmosphere/lift-flow-probe.js';
import {createSoaringMap} from '../ui/weather/soaring-map.js';
import {atmosphericColumn,atmosphericCloudLayer,importedFlightAtmosphere,soaringCloudSettings} from '../atmosphere/atmosphere-profile.js';
import '../ui/weather/soaring-map.css';
import '../ui/radio-guide.css';
import {createRain,rainVisibility} from '../rendering/clouds/rain.js';
import {canopyRainAirflow} from '../rendering/cockpit/canopy-rain-flow.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { createEnvironment } from './environment.js';
import {createGameplayCoastMask,withinCoastBounds,applyCoastTerrainMask,coastalRenderHeight} from '../scenery/water/gameplay-coast-mask.js';
import {createShowcaseVessels} from '../showcase/showcase-vessels.js';
import {createMoldeBridge} from '../scenery/molde/molde-bridge.js';
import {createRoofLayers} from '../scenery/molde/molde-roof-imagery.js';
import {createRegionalSettlement} from '../scenery/regional-settlement.js';
import {createPriorityLandmarks,inMardalChannel} from '../scenery/bjorli/priority-landmarks.js';
import {createAndalsnesScenery,andalsnesArrival} from '../scenery/andalsnes/andalsnes-scenery.js';
import {createMoldeLandmarks} from '../scenery/molde/molde-landmarks.js';
import {createMoldeTraffic} from '../scenery/molde/molde-traffic.js';
import { canopyVertexShader, canopyFragmentShader } from '../rendering/cockpit/canopy-reflection.js';
import { createCanopyCues } from '../rendering/cockpit/canopy-cues.js';
import {cockpitLightingProfile} from '../rendering/cockpit/cockpit-lighting-trial.js';
import {applyDashboardLeather,cockpitLeatherEnabled} from '../rendering/cockpit/cockpit-leather.js';
import {createCockpitFinishPass} from '../rendering/cockpit/cockpit-finish-pass.js';
import {createCockpitModelDetails} from '../rendering/cockpit/cockpit-model-details.js';
let cockpitFinishPass=null,cockpitModelDetails=null;
import { createAsk21AoPass } from '../aircraft/ask21/ask21-ao.js';
import {auditCanopyShell,createCanopyLowerSeal} from '../rendering/cockpit/canopy-enclosure.js';
import {addCanopyEdgeDistance} from '../rendering/cockpit/canopy-edge-distance.js';
import {prepareAsk21Cockpit} from '../aircraft/ask21/ask21-cockpit.js';
let ask21Cockpit=null;
import { addRedHatchGrip } from '../rendering/cockpit/hatch-grip.js';
import { createElevatorTrim } from '../flight/elevator-trim.js';
import {createYawStringResponse,yawStringAirflow} from '../flight/yaw-string-dynamics.js';
import { createYawStringVisual } from '../flight/yaw-string-visual.js';
import { createBallastSystem } from '../flight/water-ballast.js';
import { createSoaringCompanions } from '../flight/soaring-companions.js';
import { syncPhysicsGround, physicsSceneAltitude } from '../scenery/terrain/terrain-physics.js';
import { createWingFlex } from '../aircraft/wing-flex.js';
import {createExteriorCanopyMaterial} from '../aircraft/aircraft-exterior.js';
import {exteriorSkyDirection} from '../aircraft/aircraft-lighting.js';
let aircraftWingFlex=null;
import {isAircraftCanopyGlass} from '../aircraft/flightgear-interior.js';
import {alpineRock} from '../scenery/bjorli/alpine-rock.js';
import {shapeCliffs} from '../scenery/terrain/cliff-relief.js';
import {createRockField} from '../scenery/bjorli/rock-field.js';
import {createVegetation} from '../scenery/vegetation/vegetation.js';
import { createMappedScenery, createBjorliScenery, createLandCoverIndex, bjorliLandClassAt } from '../scenery/bjorli/bjorli-scenery.js';
import { createSchanisBuildings } from '../scenery/schanis-buildings.js';
import { VAGA_SCENERY_DATA } from '../scenery/vaga-scenery-data.js';
import {mountReplica} from '../ui/igc-replica.js';
import {fryaContestTerrain,contestWind} from '../flight/frya-contest.js';
import {createNorwayTerrain} from '../scenery/terrain/norway-terrain.js';
import { loadBjorliDtm10, sampleBjorliDtm10, isBjorliDtm10Ready, BJORLI_DTM10_HALF_EXTENT_M } from '../scenery/bjorli/bjorli-dtm10.js';
import {loadBjorliDtm1,sampleBjorliDtm1} from '../scenery/bjorli/bjorli-dtm1.js';
import {addTerrainSurfaceDetail} from '../scenery/terrain/terrain-surface-detail.js';
import {createVossGroundSample,addVossGroundSample} from '../scenery/voss/voss-ground-sample.js';
import {createVossGrassDetail,addVossGrassDetail} from '../scenery/voss/voss-grass-detail.js';
import {createVossRgbTexture,addVossRgbTexture} from '../scenery/voss/voss-rgb-texture.js';
import {scenery17} from '../scenery/water/scenery17.js';
import {primaryBanks,fitShelf} from '../scenery/terrain/lake-shelf.js';
import {terrainDepth} from '../scenery/terrain/terrain-depth.js';
import {bjorliSlopeSize,createElevationNormals,applyElevationNormals} from '../scenery/terrain/terrain-elevation-normals.js';
import {enableTerrainVisibility} from '../scenery/terrain/terrain-visibility.js';
import {TERRAIN_DEPTH_STATE,horizonCover,sampleLodSurfaceHeight} from '../scenery/terrain/terrain-clipmap.js';
import { VAGAVATNET_WATER } from '../scenery/water/water-data.js';
import { LESJASKOGSVATNET_WATER } from '../scenery/bjorli/bjorli-water-data.js';
import {createWaterBoundaryIndex} from '../scenery/water/water-boundary-index.js';
import {applyLakeTerrainMask} from '../scenery/terrain/lake-terrain-mask.js';
import {createViewTrack} from '../rendering/flight-view-track.js';
import {createFlightPerformance} from '../flight/flight-performance.js';
import {indexRegionalLakes,createRegionalLakes} from '../scenery/water/regional-lakes.js';
import { JSBSimSdk } from '@0x62/jsbsim-wasm';
import {PA18,preparePa18,bindPa18Animations} from '../aircraft/powered/pa18-aircraft.js';
import {P51,prepareP51,bindP51Animations} from '../aircraft/powered/p51-aircraft.js';
import {createPistonAudio} from '../audio/piston-audio.js';
import wasmBinaryUrl from '@0x62/jsbsim-wasm/wasm/binary?url';
import wasmModuleUrl from '@0x62/jsbsim-wasm/wasm/module?url';

const canvas=document.querySelector('#game'),intro=document.querySelector('#intro'),startButton=document.querySelector('#start'),freeFlightButton=document.querySelector('#start-free');
const flightPerformance=createFlightPerformance(canvas);
let launchPlan=null;
try{if(new URLSearchParams(location.search).get('plan')==='1')launchPlan=JSON.parse(sessionStorage.getItem('flightline-launch-plan')||'null');}catch{}
const trialParams=new URLSearchParams(location.search);
const pilotTrial=trialParams.get('location')==='bjorli'&&trialParams.get('aircraft')==='as33me'?
 trials.find(t=>protocol+'-'+t.id===trialParams.get('pilot')):null;
if(pilotTrial)launchPlan=trialPlan(pilotTrial);
const cloudFilm=!launchPlan&&trialParams.get('cinematic')==='clouds'&&trialParams.get('location')==='bjorli'&&trialParams.get('aircraft')==='as33me'?createCloudFilmControls():null;
const reducedFilmMotion=cloudFilm&&matchMedia('(prefers-reduced-motion: reduce)').matches;
let filmStarted=false,filmWarmup=0;
if(launchPlan)document.body.classList.add('planned-preflight');
function applyPlannedLaunch(){
 if(!launchPlan)return;
 const mode=['free','home','task','companions'].includes(launchPlan.mode)?launchPlan.mode:'free';
 const names={free:'Free flight',home:'Return to airfield',task:'Cross-country',companions:'Group soaring'};
 startButton.textContent=`Start flight — ${names[mode]}`;freeFlightButton.hidden=true;q('#start-companions').hidden=true;firstThermalButton.hidden=true;
 startButton.onclick=()=>{if(mode==='home'&&AIRCRAFT.type!=='powered')launchFirstThermal();else if(mode==='companions'&&AIRCRAFT.type!=='powered')q('#start-companions').onclick();else{firstThermal.reset();launchFlight(mode==='task');}};
 startButton.addEventListener('click',()=>document.body.classList.remove('planned-preflight'),{once:true});
 q('#intro h1').textContent='Flight briefing';
 if(pilotTrial){
  for(const button of introActions.querySelectorAll('button'))button.hidden=button!==startButton;
  startButton.textContent='Start pilot trial';
  q('#intro h1').textContent=pilotTrial.name;
  q('#location-description').textContent=pilotTrial.ft+' ft AGL · '+pilotTrial.from+'° / '+pilotTrial.knots+' kt · 14:00 local. '+pilotTrial.task+' Press F8 to mark a moment, then End & review to give feedback.';
  if(!regionalTerrain||canvas.dataset.elevation==='mapzen-fallback'){
   startButton.disabled=true;startButton.textContent='Trial terrain unavailable · reload to retry';
  }
 }
}
const elevatorTrim=createElevatorTrim(canvas);
const exploring=new URLSearchParams(location.search).get('sceneryreview')==='explorer';
const setupProgress=q('#setup-progress'),setupProgressLabel=q('#setup-progress-label'),setupProgressValue=q('#setup-progress-value'),setupProgressBar=q('#setup-progress-bar'),introActions=q('#intro-actions');
let ready=false,previewAutoLaunchScheduled=false,launchSceneryLimited=false;
const setupStages={scene:0,terrain:0,aircraft:0,physics:0},setupWeights={scene:.1,terrain:.45,aircraft:.2,physics:.25};
function setSetupStage(stage,fraction,label){
 setupStages[stage]=clamp(fraction,0,1);const complete=Object.values(setupStages).every(value=>value>=1);
 const progress=complete?100:Math.min(99,Math.round(Object.keys(setupStages).reduce((total,key)=>total+setupStages[key]*setupWeights[key],0)*100));
 setupProgressLabel.textContent=label;setupProgressValue.textContent=`${progress}%`;setupProgressBar.setAttribute('aria-valuenow',String(progress));setupProgressBar.querySelector('span').style.width=`${progress}%`;
 if(complete){ready=true;setupProgress.classList.add('complete');setupProgressLabel.textContent=launchSceneryLimited?'READY TO FLY · SOME SCENERY UNAVAILABLE':'SCENERY AND SIMULATOR READY';introActions.hidden=false;startButton.disabled=freeFlightButton.disabled=false;ui.status.textContent=`${AIRCRAFT.name} READY · ${AIRPORT.startHeightAglFt.toLocaleString()} FT AGL`;if(!cloudFilm&&new URLSearchParams(location.search).get('preview')==='cockpit'&&!previewAutoLaunchScheduled){previewAutoLaunchScheduled=true;requestAnimationFrame(()=>launchFlight(false))}}
}
function setSetupError(label){setupProgressLabel.textContent=label;setupProgress.classList.add('error')}
const plannedReadyObserver=new MutationObserver(()=>{if(ready&&launchPlan){applyPlannedLaunch();plannedReadyObserver.disconnect();}});
plannedReadyObserver.observe(setupProgress,{attributes:true,childList:true,subtree:true});
const canopyOverlay=document.createElement('div');canopyOverlay.id='canopy-overlay';canopyOverlay.setAttribute('aria-hidden','true');canopyOverlay.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:2;opacity:0;transition:opacity .18s';document.body.appendChild(canopyOverlay);
const ui={speed:q('#speed'),alt:q('#altitude'),vs:q('#vs'),throttle:q('#throttle'),powerLabel:q('#power-label'),windDirection:q('#wind-direction'),windSpeed:q('#wind-speed'),ridgeLift:q('#ridge-lift'),status:q('#status')};
const controlDisplay=q('#control-position'),assistantToggle=q('#assistant-toggle'),soaringCoach=q('#soaring-coach'),thermalFinder=q('#thermal-finder'),thermalArrow=q('#thermal-arrow'),thermalDistance=q('#thermal-distance'),thermalCenter=q('#thermal-center'),thermalCenterAverage=thermalCenter.querySelector('.thermal-average');
const controllerStatus=q('#controller-status');
const taskUi={root:q('#task-hud'),arrow:q('#task-arrow'),progress:q('#task-progress'),next:q('#task-next'),distance:q('#task-distance'),bearing:q('#task-bearing'),time:q('#task-time')},summary=q('#task-summary');
const cockpitUi={root:q('#cockpit-instruments'),slip:q('#slip-string'),compassUnit:q('.fg-compass'),flarmUnit:q('.fg-flarm'),asiUnit:q('.fg-asi'),s3Unit:q('.fg-s3'),altimeterUnit:q('.fg-altimeter'),varioUnit:q('.fg-vario'),radioUnit:q('.fg-radio'),transponderUnit:q('.fg-transponder'),asiNeedle:q('#asi-needle'),asi:q('#asi-readout'),asiFace:q('#asi-instrument'),stfBug:q('#stf-bug'),altNeedle:q('#altimeter-needle'),altThousandsNeedle:q('#altimeter-thousands-needle'),alt:q('#altimeter-readout'),varioNeedle:q('#vario-needle'),vario:q('#vario-readout'),s3Vario:q('#s3-vario-readout'),mcRing:q('#mc-ring'),transponderAltitude:q('#transponder-altitude'),nettoNeedle:q('#netto-needle'),netto:q('#netto-readout'),stfNeedle:q('#stf-needle'),arrival:q('#arrival-readout'),climbAverage:q('#climb-average-readout'),compass:q('#compass-card'),heading:q('#heading-readout'),mc:q('#mc-readout'),stf:q('#stf-readout'),gpsWaypoint:q('#gps-waypoint'),gpsBearing:q('#gps-bearing'),gpsDistance:q('#gps-distance'),taskRoute:q('#cockpit-task-route'),taskLeg:q('#cockpit-task-leg'),ballast:q('#ballast-readout'),gear:q('#gear-readout'),trim:q('#trim-marker'),settingTitle:q('#performance-setting-title'),settingUnit:q('#performance-setting-unit'),speedReferenceLabel:q('#speed-reference-label')};
function q(s){return document.querySelector(s)}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const soaringComputerPopout=q('#soaring-computer-popout'),soaringComputerWindow=q('.soaring-computer-window'),soaringComputerHeader=q('.soaring-computer-window header'),soaringComputerExpanded=q('#soaring-computer-expanded'),soaringComputerClose=q('#soaring-computer-close');
let soaringComputerPopoutOpen=false,soaringComputerWindowX=0,soaringComputerWindowY=0,soaringComputerDrag=null;
function syncSoaringComputerPopout(){
 if(!soaringComputerPopoutOpen||!soaringComputer)return;const context=soaringComputerExpanded.getContext('2d');context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';context.clearRect(0,0,soaringComputerExpanded.width,soaringComputerExpanded.height);context.drawImage(soaringComputer.display,0,0,soaringComputerExpanded.width,soaringComputerExpanded.height)
}
function openSoaringComputerPopout(){
 if(!soaringComputer||!cockpitView)return;soaringComputerPopoutOpen=true;soaringComputerPopout.classList.remove('hidden');syncSoaringComputerPopout();soaringComputerClose.focus({preventScroll:true})
}
function closeSoaringComputerPopout(){soaringComputerPopoutOpen=false;soaringComputerPopout.classList.add('hidden');canvas.focus({preventScroll:true})}
soaringComputerClose.addEventListener('click',event=>{event.stopPropagation();closeSoaringComputerPopout()});
q('.soaring-computer-window').addEventListener('pointerdown',event=>event.stopPropagation());
function positionSoaringComputerWindow(x,y){soaringComputerWindowX=x;soaringComputerWindowY=y;soaringComputerWindow.style.setProperty('--gps-window-x',`${x}px`);soaringComputerWindow.style.setProperty('--gps-window-y',`${y}px`)}
soaringComputerHeader.addEventListener('pointerdown',event=>{
 if(event.button!==0||event.target.closest('button'))return;const rect=soaringComputerWindow.getBoundingClientRect();soaringComputerDrag={pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,windowX:soaringComputerWindowX,windowY:soaringComputerWindowY,minDx:10-rect.left,maxDx:innerWidth-10-rect.right,minDy:10-rect.top,maxDy:innerHeight-10-rect.bottom};soaringComputerHeader.setPointerCapture(event.pointerId);soaringComputerWindow.classList.add('dragging');event.preventDefault()
});
soaringComputerHeader.addEventListener('pointermove',event=>{if(!soaringComputerDrag||event.pointerId!==soaringComputerDrag.pointerId)return;const dx=clamp(event.clientX-soaringComputerDrag.startX,soaringComputerDrag.minDx,soaringComputerDrag.maxDx),dy=clamp(event.clientY-soaringComputerDrag.startY,soaringComputerDrag.minDy,soaringComputerDrag.maxDy);positionSoaringComputerWindow(soaringComputerDrag.windowX+dx,soaringComputerDrag.windowY+dy)});
function endSoaringComputerDrag(event){if(!soaringComputerDrag||event.pointerId!==soaringComputerDrag.pointerId)return;if(soaringComputerHeader.hasPointerCapture(event.pointerId))soaringComputerHeader.releasePointerCapture(event.pointerId);soaringComputerDrag=null;soaringComputerWindow.classList.remove('dragging')}
soaringComputerHeader.addEventListener('pointerup',endSoaringComputerDrag);soaringComputerHeader.addEventListener('pointercancel',endSoaringComputerDrag);
function showGraphicsRecovery(message='The 3D renderer is recovering from a graphics reset. This page will reload automatically when it is ready.'){
 intro.classList.remove('hidden');startButton.disabled=true;startButton.textContent='RESTORING 3D';q('#intro p').textContent=message;
}

const fullFlightTest=new URLSearchParams(location.search).get('flighttest')==='1';
const fullFlightAutoTest=fullFlightTest&&new URLSearchParams(location.search).get('autotest')==='1';
const fixedInspection1080=(new URLSearchParams(location.search).get('airfieldinspect')==='1'||fullFlightTest)&&new URLSearchParams(location.search).get('test1080')==='1';
const selectedAircraft=new URLSearchParams(location.search).get('aircraft')||'as33me';
const renderer=await createFlightRenderer({canvas,aircraft:selectedAircraft});
const profileWholeFrame=new URLSearchParams(location.search).get('perf')==='1';
if(profileWholeFrame)renderer.info.autoReset=false;
const flightStalls=createFlightStallMonitor(canvas,{enabled:profileWholeFrame,resources:()=>({programs:renderer.info.programs?.length??0,textures:renderer.info.memory.textures,geometries:renderer.info.memory.geometries})});
renderer.engine.onContextLostObservable.add(()=>showGraphicsRecovery('The WebGPU device was lost. Waiting for graphics to recover…'));
renderer.engine.onContextRestoredObservable.add(()=>location.reload());
// The Me composites the aircraft separately from the adaptive landscape.
const renderWidth=()=>fixedInspection1080?1920:innerWidth,renderHeight=()=>fixedInspection1080?1080:innerHeight;
if(fixedInspection1080){canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;object-fit:contain;background:#07151c';canvas.dataset.testResolution='1920x1080';}
// Keep fixed inspections and the full-flight benchmark independent of live budgets.
const adaptiveField=m75&&selectedAircraft==='as33me'&&!fullFlightTest&&!new URLSearchParams(location.search).has('airfieldinspect');
const fieldBudget=createFieldBudget();
let pressureTier=0,gazeGain=1,mastWind=null;
const limitedField=m76&&adaptiveField;
const maximumRenderScale=fixedInspection1080?1:limitedField?
 sceneryCeiling(renderWidth(),renderHeight(),devicePixelRatio):Math.min(devicePixelRatio,1.5);
if(limitedField&&new URLSearchParams(location.search).get('nativeOutput')!=='1'){
 // Leave HUD text at CSS resolution. Avoid shading a full Retina composite
 // even after the controller has reduced the scenery to its lowest scale.
 renderer.outputPixelRatio=maximumRenderScale;
}
const fieldMinimum=limitedField?sceneryFloor(renderWidth(),renderHeight()):.76;
const cockpitMinimumRenderScale=Math.min(maximumRenderScale,adaptiveField?fieldMinimum:1);
const renderScaleController=createRenderScaleController();
let renderScale=maximumRenderScale;
renderer.setPixelRatio(renderScale);renderer.setSize(renderWidth(),renderHeight(),!fixedInspection1080);canvas.dataset.renderScale=renderScale.toFixed(2);renderer.toneMappingExposure=1.08;
const AIRPORTS={
 wasserkuppe:{icao:'EDER',name:'Wasserkuppe / Rhön',shortName:'Wasserkuppe',lat:50.498772,lon:9.954028,elevationM:902,runwayM:743,widthM:30,headingDeg:60,surface:'grass',treelineM:1300,startHeightAglFt:3000,utcOffsetHours:2,description:'Soar above the Rhön hills, forests and grasslands with natural-colour public German aerial imagery across a 120 km flying area.'},
 aubenasson:{icao:'LFJF',name:'Aubenasson / Rochecourbe',shortName:'Aubenasson',lat:44.69531,lon:5.15479,elevationM:246,runwayM:750,widthM:80,headingDeg:90,surface:'grass',startHeightAglFt:3000,utcOffsetHours:2,description:'Explore the Drôme valley, Rochecourbe and Vercors ridges with free IGN aerial imagery throughout a 120 km flying area.'},
 schanis:{icao:'LSZX',name:'Schänis',shortName:'Schänis',lat:47.1717,lon:9.03944,elevationM:416,treelineM:1900,runwayM:520,widthM:15,headingDeg:164,startHeightAglFt:3000,utcOffsetHours:2,description:'Explore the Linth valley, Alpine foothills and steep Glarus mountain ridges.'},
 oppdal:{icao:'ENOP',name:'Oppdal / Fagerhaug',shortName:'Oppdal',lat:62.651323,lon:9.851646,elevationM:559,runwayM:1000,widthM:18,headingDeg:71.1,startHeightAglFt:3000,utcOffsetHours:2,description:'Explore thermals, ridge lift, and mountain wave country around Oppdal.'},
 voss:{icao:'ENBM',name:'Voss / Bømoen',shortName:'Voss',lat:60.6381,lon:6.4998,elevationM:91,runwayM:1000,widthM:30,headingDeg:84.3,startHeightAglFt:3000,utcOffsetHours:2,description:'Follow powerful ridges and valley thermals between Vangsvatnet and the western mountains.'},
 frya:{icao:'ENRI',name:'Ringebu / Frya',shortName:'Frya',lat:61.545441,lon:10.061588,elevationM:174,runwayM:800,widthM:10,headingDeg:100.6,startHeightAglFt:3000,utcOffsetHours:2,description:'Fly classic Gudbrandsdalen thermals, long valley ridges, and mountain-wave routes.'},
 bjorli:{icao:'ENLB',name:'Lesja / Bjorli',shortName:'Bjorli',lat:62.235,lon:8.245278,elevationM:583,treelineM:1080,waterElevationM:611,waterPolygons:LESJASKOGSVATNET_WATER,waterMaskTransitionM:1.5,runwayM:850,widthM:12,headingDeg:120,startHeightAglFt:3000,utcOffsetHours:2,description:'Explore high mountain lift between Lesja, Dovrefjell, and the Romsdal ranges.'},
 molde:{icao:'ENML',name:'Molde / Årø',shortName:'Molde',lat:62.745594,lon:7.267617,elevationM:3,runwayM:2220,widthM:45,headingDeg:70.98,startHeightAglFt:3000,utcOffsetHours:2,description:'Soar above Molde, the Romsdal mountains, and the fjords around Årø.'},
 vaga:{icao:'VÅGÅ',name:'Vågå Wavecamp',shortName:'Vågå',lat:61.8759,lon:9.0432,elevationM:363,treelineM:1050,waterElevationM:362,waterPolygon:VAGAVATNET_WATER,waterMaskTransitionM:1.25,runwayM:900,widthM:30,headingDeg:107,startHeightAglFt:3000,utcOffsetHours:2,description:'Read mountain wave, valley wind, and rugged terrain above Vågåvatnet.'},
 sisteron:{icao:'LFNS',name:'Sisteron / Vaumeilh',shortName:'Sisteron',lat:44.2866,lon:5.9308,elevationM:542,runwayM:950,widthM:80,headingDeg:174,startHeightAglFt:3000,utcOffsetHours:2,description:'Fly classic Alpine thermals and ridge lift above the Durance valley.'},
 omarama:{icao:'NZOA',name:'Omarama Airfield',shortName:'Omarama',lat:-44.4867,lon:169.9857,elevationM:421,runwayM:1380,widthM:30,headingDeg:92,startHeightAglFt:3000,utcOffsetHours:12,description:'Explore booming thermals and Southern Alps wave from New Zealand’s soaring heartland.'},
 starmoen:{icao:'ENSM',name:'Elverum / Starmoen',shortName:'Starmoen',lat:60.8790,lon:11.6720,elevationM:222,runwayM:1000,widthM:15,headingDeg:151,startHeightAglFt:3000,utcOffsetHours:2,description:'Practice thermal cross-country flying over forests, fields, and gentle ridges.'}
};
const selectedLocation=new URLSearchParams(location.search).get('location');
const contestMode=selectedLocation==='frya'&&selectedAircraft==='as33me'&&new URLSearchParams(location.search).get('m69')==='1';
let replica=null,contestStart=null;
const m73=selectedLocation==='bjorli'&&new URLSearchParams(location.search).get('m73')!=='0'&&new URLSearchParams(location.search).get('grassdetail')!=='0';
const landingPractice=selectedLocation==='bjorli'&&selectedAircraft==='as33me'&&['m72','m73','field74','field75','field76','field77','field78','field79'].some(key=>new URLSearchParams(location.search).get(key)==='1');
let landingOptions={};
const mast={point:new THREE.Vector3(),returnView:null,report:'',elapsed:0,automatic:false,editing:false};
function toggleMastView(){
 if(mast.returnView)setAircraftView(mast.returnView);
 else if(meLaunch?.parked){
  const previous=cockpitView?'cockpit':'chase';
  setAircraftView('chase');
  mast.returnView=previous;
 }
}
const groundPractice=landingPractice||selectedLocation==='bjorli'&&selectedAircraft==='as33me'&&new URLSearchParams(location.search).get('m71')==='1';
const townArrival=selectedLocation==='molde'&&new URLSearchParams(location.search).get('arrival')==='andalsnes';
const swissTerrain=selectedLocation==='schanis'?createSwissTerrain():null;
const ls8Preview={fdmModel:'ls8',fdmFiles:['ls8.xml','Systems/ls8-ground_reactions.xml','Systems/ls8-fcs.xml','Systems/ls8-aerodynamics.xml','Systems/ls8-external_reactions.xml'],fdmInitProperties:[['/glider/canopy-cmd',0],['/glider/canopy-jettison-cmd',0],['/sim/systems/wingflexer/z-m',0],['/controls/electric/battery-selector-switch',0],['/sim/hitches/hook-open',0],['/ls8/options/wingtips',0]],cockpitFov:55,cockpitPitchDeg:-10,initialSpeedKts:48,initialGammaDeg:-1.4,initialAlphaDeg:3.4,elevatorNeutral:-.42,elevatorSign:1,stallKts:36,stallDirtyKts:39,approachKts:49,bestGlideKts:55,vneKts:151,initialPower:0,airbrakeMechanism:'ls8',aileronAxes:[[-3.755,.296067,-.245568],[3.755,.296067,-.245568]]};
const AIRCRAFTS={
 eurofox2k:EUROFOX,
 arcus:ARCUS_S,
 discus2b:{...ls8Preview,...DISCUS2B},
 discus2c:{...ls8Preview,...DISCUS2C},
 as33:{fdmModel:'as33',fdmFiles:['as33.xml'],initialSpeedKts:58,initialGammaDeg:-1.1,initialAlphaDeg:4,elevatorNeutral:0,elevatorSign:1,initialPower:0,stallKts:39,stallDirtyKts:36,approachKts:49,bestGlideKts:55,vneKts:270/1.852,id:'as33',name:'AS 33 Es',type:'sailplane',modelUrl:as33Url,wingspanM:18,initialGear:0,retractableGear:true,cockpitFov:77,cockpitPitchDeg:-20,intro:'AS 33 Es · experimental 18 m flight model',limits:'18 M · EXPERIMENTAL FLIGHT MODEL'},
};
const isMe=selectedAircraft==='as33me';

const as33PanelLighting=isMe&&!new URLSearchParams(location.search).has('lightingbaseline');
const isAS33=isMe||selectedAircraft==='as33'||selectedAircraft==='as33-stall-10';
let meLaunch=null,launchGuide=null;
const electricDrive=isMe?new ElectricDrive():null;
AIRCRAFTS.as33me={...AIRCRAFTS.as33,cockpitFov:69,cockpitPitchDeg:-8,id:'as33me',name:'AS 33 Me',modelUrl:new URL('../../aircraft/as33-me/AS33-Me-electric-v1.glb',import.meta.url).href,intro:'AS 33 Me · electric self-launching sailplane'};
AIRCRAFTS['as33-stall-10']={
 ...AIRCRAFTS.as33,
 id:'as33-stall-10',name:'AS 33 Es · Iteration 10',
 fdmModel:'as33-stall-10',fdmFiles:['as33-stall-10.xml'],
 intro:'AS 33 Es · experimental stall model · iteration 10',
 limits:'18 M · EXPERIMENTAL STALL MODEL',
};
const AIRCRAFT=AIRCRAFTS[selectedAircraft]||AIRCRAFTS.as33me;
const motorHud=isMe?document.createElement('div'):null;
if(motorHud){motorHud.innerHTML='<small>MOTOR STOWED</small><b>0%</b><i>0 rpm</i>';q('#hud').append(motorHud);}
const usesLs8Dynamics=AIRCRAFT.fdmModel==='ls8';
document.body.classList.toggle('discus-preview',isAS33||['discus2b','discus2c','arcus'].includes(selectedAircraft));
if(AIRCRAFT.type==='powered'){
 document.body.classList.add('pa18-aircraft');
 for(const unit of Object.entries(cockpitUi).filter(([key])=>key.endsWith('Unit')).map(([,value])=>value))if(unit)unit.style.display='none';
 cockpitUi.slip.style.display='none';
}
q('#gear-control-help').hidden=!AIRCRAFT.retractableGear&&AIRCRAFT.name!=='LS8'&&AIRCRAFT.type!=='powered';
if(['pa18','eurofox2k'].includes(selectedAircraft))q('#gear-control-help').innerHTML='<kbd>B</kbd> wheel brakes <kbd>Page Up / Down</kbd> pitch trim';
if(isAS33||['discus2b','discus2c','arcus'].includes(selectedAircraft)){q('#gear-control-help').hidden=false;q('#gear-control-help').innerHTML='<kbd>K</kbd> canopy <kbd>B / Space</kbd> wheel brake · <kbd>G</kbd> gear';}
if(selectedAircraft==='arcus')q('#gear-control-help').innerHTML='<kbd>G</kbd> gear · <kbd>K</kbd> canopy · <kbd>J</kbd> front/rear seat · <kbd>, / .</kbd> flaps · <kbd>B / Space</kbd> wheel brake';
if(isAS33)q('#gear-control-help').innerHTML='<kbd>G</kbd> gear · <kbd>K</kbd> canopy · <kbd>, / .</kbd> flaps · <kbd>B / Space</kbd> wheel brake';
if(isMe)q('#gear-control-help').innerHTML+=' · <kbd>E</kbd> mast · <kbd>+ / −</kbd> increase / decrease motor power';
if(selectedAircraft==='p51d')q('#gear-control-help').innerHTML='<kbd>G</kbd> landing gear <kbd>B</kbd> wheel brakes <kbd>Page Up / Down</kbd> pitch trim';
if(selectedAircraft==='p51d'){
 startButton.hidden=true;q('#start-companions').hidden=true;
 if(launchPlan){startButton.hidden=false;startButton.textContent='Start Mustang flight';}
}
const AIRPORT={...(AIRPORTS[selectedLocation]||AIRPORTS.oppdal),...flightStartConfig(selectedLocation)};
const scenerySites=Object.fromEntries(Object.entries(AIRPORTS).map(([id,site])=>[id,{...site,...flightStartConfig(id)}]));
const siteTerrain=createSiteTerrain(AIRPORT,scenerySites);
// Keep the expansion opt-in until sustained flight profiling is complete.
// Normal flights neither download/index this data nor create extra lake draws.
const regionalLakesEnabled=selectedLocation==='bjorli'&&new URLSearchParams(location.search).get('regionallakes')==='1';
let hydro=null;
let bjorliRegionalLakes=null;
if(regionalLakesEnabled){try{const response=await fetch('/scenery/bjorli/regional-lakes.json');if(!response.ok)throw Error(`Lake data: ${response.status}`);bjorliRegionalLakes=await response.json();}catch(error){console.warn('Regional lakes unavailable; keeping base scenery',error);}}
const regionalLakeIndex=bjorliRegionalLakes?indexRegionalLakes(bjorliRegionalLakes.lakes):null;
const mappedRiver=selectedLocation==='bjorli'&&!regionalLakeIndex&&useMappedRiver(location.search);
canvas.dataset.regionalLakes=regionalLakeIndex?'experimental':'off';
const regionalWater=selectedLocation!=='bjorli'&&useMappedRiver(location.search)&&!waterEditorMode&&!vegetationEditorMode
 ?flightWaterRegion(AIRPORT,scenerySites.bjorli):null;
const regionalCoast=mappedRiver&&scenery17()&&new URLSearchParams(location.search).get('scenery18')!=='0';
const scenery26=regionalCoast&&new URLSearchParams(location.search).get('scenery26')!=='0';
const sharedSea=regionalCoast||!!regionalWater&&scenery17()&&new URLSearchParams(location.search).get('scenery18')!=='0';
const expandedSea=sharedSea&&new URLSearchParams(location.search).get('scenery26')!=='0';
const gameplayCoast=selectedLocation==='molde'||sharedSea?createGameplayCoastMask(AIRPORT,expandedSea):null;
if(gameplayCoast){addEventListener('pagehide',()=>gameplayCoast.dispose(),{once:true});if(import.meta.hot)import.meta.hot.dispose(()=>gameplayCoast.dispose());}
const WATER_SURFACE_M=Number.isFinite(AIRPORT.waterElevationM)?AIRPORT.waterElevationM:(AIRPORT.elevationM<50?0:null);
const WATER_MASK_TRANSITION_M=AIRPORT.waterMaskTransitionM||2.8;
// Pale, cool blue measured visually from clear Bjorli summer photography.
// Fog and the sky shader share this endpoint so no colored seam can form.
const ATMOSPHERE_HORIZON_COLOR=0xa7c3d8;
const TERRAIN_WATER_ALPHA_TEST=WATER_SURFACE_M===null?.18:(WATER_SURFACE_M===0?.42:.58);
const mappedWaterPolygons=AIRPORT.waterPolygons||(AIRPORT.waterPolygon?[AIRPORT.waterPolygon]:null);
const discusMapGeography=(selectedAircraft==='discus2c'||isAS33)?createMapGeography(AIRPORT,selectedLocation==='bjorli'?DISCUS_BJORLI_MAP_DATA:selectedLocation==='vaga'?VAGA_SCENERY_DATA:null):null;
if(discusMapGeography){
 const tiles=import.meta.glob('../../scenery-place-data/*.json',{import:'default'});
 for(let y=Math.floor((AIRPORT.lat-.5)/2);y<=Math.floor((AIRPORT.lat+.5)/2);y++)for(let x=Math.floor((AIRPORT.lon-1)/2);x<=Math.floor((AIRPORT.lon+1)/2);x++){
  tiles[`../../scenery-place-data/${y}_${x}.json`]?.().then(rows=>addMapPlaces(discusMapGeography,AIRPORT,rows)).catch(()=>{});
 }
}

const mappedWaterContains=mappedWaterPolygons?createWaterBoundaryIndex(mappedWaterPolygons):null;
function isMappedWater(elevation,east,north){if(regionalWater&&hydro?.level(east,north)!=null)return true;if(mappedWaterContains)return mappedWaterContains(east,north)||!!regionalLakeIndex?.at(east,north)||hydro?.level(east,north)!=null;return WATER_SURFACE_M!==null&&elevation<=WATER_SURFACE_M+.45}
// Polygon lakes use an exact vector water surface. Keep the underlying terrain
// fully opaque so a coarse terrain triangle boundary can never expose a bright
// sky-coloured crack beside that higher-resolution shoreline.
const constantShoreAlpha=WATER_SURFACE_M===null||!!(AIRPORT.waterPolygon||AIRPORT.waterPolygons);
function terrainWaterAlpha(elevation,east,north){if(gameplayCoast&&withinCoastBounds(gameplayCoast.bounds.value,east,north))return 1;if(constantShoreAlpha)return 1;return clamp((elevation-(WATER_SURFACE_M+.05))/WATER_MASK_TRANSITION_M,0,1)}
// Form a shallow submerged bed beneath mapped water. Boundary triangles then
// slope under the vector lake rather than being deleted and leaving sawteeth.
const lakeBanks=mappedRiver&&scenery17()&&primaryBanks(AIRPORT);
function terrainSurfaceHeight(elevation,height,east,north,heightZoom=0){
 const level=hydro?.level(east,north);
 if(regionalWater&&heightZoom>=13){
  const fitted=regionalWater.shelf(hydro?.masks,east,north,height+AIRPORT.elevationM,level!=null);
  if(fitted!=null)return fitted-AIRPORT.elevationM;
 }
 if(lakeBanks&&heightZoom>=13){
  const edges=hydro?.masks.get(Math.floor(east/20000)+'_'+Math.floor(north/20000))?.edges;
  const ground=height+AIRPORT.elevationM;
  const fitted=fitShelf(edges,east,north,ground,level!=null,true)??
   fitShelf(lakeBanks,east,north,ground,mappedWaterContains(east,north));
  if(fitted!=null)return fitted-AIRPORT.elevationM;
 }
 if(!sharedSea&&gameplayCoast&&withinCoastBounds(gameplayCoast.bounds.value,east,north))return coastalRenderHeight(height,AIRPORT.elevationM);
 if(level!=null)return level-AIRPORT.elevationM-2.25;const regional=regionalLakeIndex?.at(east,north);if(regional)return regional.elevation-AIRPORT.elevationM-2.25;const mainWater=mappedWaterContains?mappedWaterContains(east,north):WATER_SURFACE_M!==null&&elevation<=WATER_SURFACE_M+.45;if(mainWater)return WATER_SURFACE_M-AIRPORT.elevationM-2.25;
 const ground=selectedLocation==='bjorli'?bjorliApronTerrainHeight(east,north,height):height;
 const carved=mappedRiver?carveRiver(east,north,ground,AIRPORT.elevationM):ground;
 return sharedSea&&withinCoastBounds(gameplayCoast.bounds.value,east,north)?coastalRenderHeight(carved,AIRPORT.elevationM):carved;
}
function terrainTriangleVisible(waterMask,a,b,c){if(WATER_SURFACE_M===null)return true;return (waterMask[a]>=TERRAIN_WATER_ALPHA_TEST)+(waterMask[b]>=TERRAIN_WATER_ALPHA_TEST)+(waterMask[c]>=TERRAIN_WATER_ALPHA_TEST)>=2}
const START_ALTITUDE_MSL_FT=AIRPORT.elevationM*3.28084+AIRPORT.startHeightAglFt;
const TASKS={
 wasserkuppe:{name:'Wasserkuppe Rhön Circuit',points:[{name:'START GATE',x:1000,z:0,radius:420},{name:'RHÖN EAST',x:5000,z:-2000,radius:520},{name:'NORTHERN HILLS',x:2000,z:-6500,radius:560},{name:'WESTERN FIELDS',x:-4500,z:-2000,radius:520},{name:'FINISH · EDER',x:0,z:0,radius:480}]},
 aubenasson:{name:'Aubenasson Drôme Ridge Circuit',points:[{name:'START GATE',x:900,z:0,radius:420},{name:'ROCHECOURBE',x:1600,z:-3200,radius:520},{name:'DROME EAST',x:6000,z:-800,radius:520},{name:'VALLEY SOUTH',x:2500,z:4200,radius:520},{name:'FINISH · LFJF',x:0,z:0,radius:480}]},
 schanis:{name:'Schänis Alpine Foothills',points:[{name:'START GATE',x:500,z:-500,radius:420},{name:'EASTERN FOOTHILLS',x:4200,z:-3200,radius:560},{name:'LINTH VALLEY SOUTH',x:2200,z:7200,radius:560},{name:'WESTERN VALLEY',x:-3600,z:1600,radius:560},{name:'FINISH · LSZX',x:0,z:0,radius:480}]},
 oppdal:{name:'Oppdal Ridge & Valley',points:[{name:'START GATE',x:1200,z:-500,radius:420},{name:'FAGERHAUG EAST',x:4800,z:-1800,radius:520},{name:'DRIVDALEN',x:3000,z:-6500,radius:520},{name:'WEST RIDGE',x:-3200,z:-3500,radius:520},{name:'FINISH · ENOP',x:0,z:0,radius:480}]},
 voss:{name:'Voss Valley & Ridge',points:[{name:'START GATE',x:1100,z:-500,radius:420},{name:'RAUNDALEN EAST',x:6200,z:-1700,radius:540},{name:'NORTH RIDGE',x:1800,z:-6800,radius:560},{name:'VANGSVATNET WEST',x:-4800,z:1200,radius:540},{name:'FINISH · ENBM',x:0,z:0,radius:480}]},
 frya:{name:'Frya Mountain Circuit',points:[{name:'START GATE',x:1000,z:-500,radius:420},{name:'GUDBRANDSDAL NORTH',x:800,z:-7200,radius:560},{name:'KVITFJELL RIDGE',x:5200,z:-3500,radius:560},{name:'VALLEY SOUTH',x:-900,z:4700,radius:540},{name:'FINISH · ENRI',x:0,z:0,radius:480}]},
 bjorli:{name:'Bjorli Mountain Route',points:[{name:'START GATE',x:1000,z:-500,radius:420},{name:'ROMSDAL WEST',x:-6500,z:-1500,radius:580},{name:'NORTH RIDGE',x:1800,z:-6500,radius:560},{name:'LESJASKOG EAST',x:6200,z:1800,radius:560},{name:'FINISH · ENLB',x:0,z:0,radius:480}]},
 molde:{name:'Romsdal Fjord Circuit',points:[{name:'START GATE',x:1000,z:-500,radius:420},{name:'ÅRØ EAST',x:4000,z:-1500,radius:520},{name:'FJORD NORTH',x:2000,z:-6000,radius:520},{name:'ROMSDAL WEST',x:-3500,z:-2500,radius:520},{name:'FINISH · ENML',x:0,z:0,radius:480}]},
 vaga:{name:'Vågå Wave Circuit',points:[{name:'START GATE',x:1200,z:-500,radius:420},{name:'VÅGÅVATNET WEST',x:-4800,z:-1800,radius:520},{name:'NORTH RIDGE',x:-3000,z:-7000,radius:560},{name:'VALLEY RETURN',x:3200,z:-4200,radius:520},{name:'FINISH · VÅGÅ',x:0,z:0,radius:480}]},
 sisteron:{name:'Sisteron Alpine Circuit',points:[{name:'START GATE',x:900,z:-700,radius:420},{name:'DURANCE NORTH',x:1200,z:-6000,radius:520},{name:'ALPINE RIDGE',x:5200,z:-9000,radius:560},{name:'VAUMEILH WEST',x:-2600,z:-5200,radius:520},{name:'FINISH · LFNS',x:0,z:0,radius:480}]},
 omarama:{name:'Omarama Basin Circuit',points:[{name:'START GATE',x:1200,z:-500,radius:420},{name:'BENMORE EAST',x:5500,z:-2200,radius:520},{name:'AHURIRI NORTH',x:3000,z:-7600,radius:560},{name:'SOUTHERN RIDGE',x:-4200,z:-4300,radius:520},{name:'FINISH · NZOA',x:0,z:0,radius:480}]},
 starmoen:{name:'Starmoen Thermal Triangle',points:[{name:'START GATE',x:1100,z:-400,radius:420},{name:'FOREST EAST',x:6000,z:-1200,radius:520},{name:'GLÅMA NORTH',x:4800,z:-7000,radius:520},{name:'WESTERN FIELDS',x:-3200,z:-4200,radius:520},{name:'FINISH · ENSM',x:0,z:0,radius:480}]}
};
const activeTask=TASKS[selectedLocation]||TASKS.oppdal;
document.querySelector('.terrain-credit').textContent=selectedLocation==='wasserkuppe'
 ? 'EDER Wasserkuppe · Imagery: HVBG Hessen (free reuse), Bayerische Vermessungsverwaltung (CC BY 4.0), © GDI-Th / TLBG (CC BY 4.0), LGL www.lgl-bw.de (dl-de/by-2-0), © LGLN (2026), CC BY 4.0, Geobasis NRW (dl-de/zero-2-0) · Elevation: Mapzen / AWS · 120 km flying area'
 : selectedLocation==='aubenasson'
 ? `${AIRPORT.icao} ${AIRPORT.name} · Elevation: Mapzen / AWS · Imagery: © IGN BD ORTHO, Licence Ouverte 2.0 · 120 km flying area · Water boundary: © OpenStreetMap contributors`
 : selectedLocation==='schanis'
 ? 'LSZX Schänis · SWISSIMAGE / Swiss terrain service (swissALTI3D-derived): © Data: swisstopo · Fallback elevation: Mapzen / AWS'
 : selectedLocation==='bjorli'
 ? `${AIRPORT.icao} ${AIRPORT.name} · Elevation: © Kartverket DTM1 test area / DTM10 · Imagery: Esri, Maxar, Earthstar & GIS User Community · Map data: © OpenStreetMap contributors`
 : ['voss','starmoen'].includes(selectedLocation)
 ? `${AIRPORT.icao} ${AIRPORT.name} · Elevation: © Kartverket NHM (CC BY 4.0), Mapzen / AWS fallback · Imagery: Esri, Maxar, Earthstar & GIS User Community`
 : `${AIRPORT.icao} ${AIRPORT.name} · Elevation: Mapzen / AWS · Imagery: Esri, Maxar, Earthstar & GIS User Community · ${selectedLocation==='vaga'?'Map data':'Water boundary'}: © OpenStreetMap contributors`;
for(const [url,label] of [
 ['https://esa-worldcover.org/en/data-access','© ESA WorldCover project 2021'],
 ...(sr16TilesAt(AIRPORT).length?[
  ['https://www.nibio.no/tema/skog/kart-over-skogressurser/skogressurskart-sr16','Kilde: NIBIO SR16, adapted by RidgeWings'],
  ['https://data.norge.no/nlod/en/1.0','NLOD 1.0']
 ]:[]),
 ['https://www.openstreetmap.org/copyright','© OpenStreetMap contributors']
]){
 if(document.querySelector('.terrain-credit').textContent.includes(label))continue;
 const link=document.createElement('a');link.href=url;link.textContent=' · '+label;
 link.target='_blank';link.rel='noopener';link.style.color='inherit';
 document.querySelector('.terrain-credit').append(link);
}
if(contestMode||['voss','starmoen'].includes(selectedLocation)){const credit=document.createElement('a');credit.href='https://www.kartverket.no/';credit.textContent=' · Kartverket';credit.target='_blank';credit.rel='noopener';document.querySelector('.terrain-credit').append(credit);}
document.querySelector('#aircraft-description').textContent=AIRCRAFT.intro;
document.querySelector('#cockpit-limits').textContent=AIRCRAFT.limits;
cockpitUi.root.dataset.aircraftLabel=AIRCRAFT.name==='LS8'?'LS8 · D-8454 · 15 M':AIRCRAFT.name==='ASK 21'?'ASK 21 · D-2100 · TWO SEAT':AIRCRAFT.name;
cockpitUi.root.classList.toggle('ls8-panel',AIRCRAFT.name==='LS8');
document.querySelector('#location-description').textContent=townArrival?'Begin at 450 m over the fjord, inbound to Åndalsnes harbour.':`Begin 3,000 feet above the local terrain. ${AIRPORT.description}`;
if(exploring){
 document.body.classList.add('explorer-loading');
 import('../ui/scenery-review/explorer.css');
 q('#intro h1').textContent='Terrain Explorer';
 q('#aircraft-description').textContent='BJORLI · NORWAY';
 q('#location-description').textContent='Drag to move across the landscape. Right-drag to look around. Scroll to change height.';
 q('#intro .controls').style.display='none';
}
ui.powerLabel.textContent=AIRCRAFT.type==='powered'?'THROTTLE':'AIRBRAKE';
q('#power-control-help').textContent=AIRCRAFT.type==='powered'?'throttle':'airbrake';q('#gamepad-power-help').textContent=AIRCRAFT.type==='powered'?'throttle':'airbrake';
if(AIRCRAFT.type==='powered'){q('#intro h1').innerHTML='Ready to<br><em>fly.</em>';q('#performance-control-help').textContent='flaps';cockpitUi.settingTitle.textContent='FLAPS';cockpitUi.settingUnit.textContent='DEGREES';cockpitUi.speedReferenceLabel.textContent='BEST GLIDE'}
let returningToSetup=false;
const returnToLocationMenu=async()=>{if(returningToSetup)return;returningToSetup=true;running=false;const leaving=document.createElement('div');leaving.className='sim-flight-transition';leaving.setAttribute('role','status');leaving.textContent='Saving flight…';document.body.append(leaving);try{await finishRecording();}catch(error){console.warn('Flight could not be saved before returning to setup',error);}const url=new URL(location.href);url.searchParams.set('setup','1');url.searchParams.delete('plan');url.searchParams.delete('preview');location.assign(url);};
document.querySelector('#location-menu-button').onclick=returnToLocationMenu;
// This tint is calibrated to the custom sky shader after the renderer's tone
// mapping, so distant terrain blends into the visible (not raw) sky colour.
const scene=new THREE.Scene();scene.fog=new THREE.FogExp2(ATMOSPHERE_HORIZON_COLOR,.000026);
const moldeBridge=selectedLocation==='molde'?createMoldeBridge(scene,AIRPORT,(x,z)=>{const h=physicsTerrainMsl(x,z);return h===null?null:h-AIRPORT.elevationM;}):null;
const cityRoofLayers=selectedLocation==='molde'?createRoofLayers():null;
let aroPreview;
if(selectedLocation==='molde'&&new URLSearchParams(location.search).get('aroBuildings')==='1'){
 try{aroPreview=await import('../scenery/aro/aro-building-preview.js');}
 catch(error){console.warn('Årø building preview could not load',error);}
}
const moldeLandmarks=selectedLocation==='molde'?createMoldeLandmarks(scene,AIRPORT,(x,z)=>{const h=physicsTerrainMsl(x,z);return h===null?null:h-AIRPORT.elevationM;},cityRoofLayers,aroPreview):null;
const moldeTraffic=selectedLocation==='molde'?createMoldeTraffic(scene,AIRPORT,(x,z)=>{const h=physicsTerrainMsl(x,z);return h===null?null:h-AIRPORT.elevationM;},{onStatus:status=>{canvas.dataset.moldeTraffic=JSON.stringify(status);q('#molde-traffic-status').textContent=`${status.cars} simulated cars following mapped Molde roads.`;}}):null;
if(moldeTraffic){addEventListener('pagehide',()=>moldeTraffic.dispose(),{once:true});if(import.meta.hot)import.meta.hot.dispose(()=>moldeTraffic.dispose());}
if(moldeLandmarks){addEventListener('pagehide',()=>moldeLandmarks.dispose(),{once:true});if(import.meta.hot)import.meta.hot.dispose(()=>moldeLandmarks.dispose());}
if(moldeBridge){addEventListener('pagehide',()=>moldeBridge.dispose(),{once:true});if(import.meta.hot)import.meta.hot.dispose(()=>moldeBridge.dispose());}
const fjordVessels=selectedLocation==='molde'?createShowcaseVessels(scene,{site:AIRPORT,airportTraffic:true,extraBoats:18,coastalShip:true,coastalShipCount:4,deferInitialVisibility:Boolean(aroPreview)}):null;
let vesselTime=0;
if(fjordVessels){addEventListener('pagehide',()=>fjordVessels.dispose(),{once:true});if(import.meta.hot)import.meta.hot.dispose(()=>fjordVessels.dispose());}
const camera=new THREE.PerspectiveCamera(58,renderWidth()/renderHeight(),1,80000);
let terrainLightingTrial=null;
const environment=await createEnvironment(scene,renderer,AIRPORT,camera,{regionalWater,lightingSite:scenerySites.bjorli,onTerrainShadow:data=>{terrainLightingTrial?.sync(data);photographicTerrain?.sync(renderer.toneMappingExposure,environment.sunDirection.y);}});
if(gameplayCoast){
  const data=environment.water.material.metadata;
  data.coast=gameplayCoast;
  if(sharedSea)gameplayCoast.lake=environment.lakeInterior;
  if(sharedSea)data.seaAt=(x,z)=>gameplayCoast.isSea(x,z);
}
let coastRevision=-1;
function updateCoast(position){
 if(!gameplayCoast)return;
 gameplayCoast.update(position);
 if(coastRevision===gameplayCoast.revision)return;
 coastRevision=gameplayCoast.revision;
 canvas.dataset.coast=JSON.stringify({overview:!!gameplayCoast.loaded.value,revision:coastRevision,
  detail:gameplayCoast.slots.filter(s=>s.loaded.value).map(s=>s.key)});
 vegetation?.refresh();
}
// ENLB has a dedicated elevation grid, predictive rings and departure pack.
const streamBjorli=selectedLocation==='bjorli'&&renderer.policy.streaming;
const priorityLandmarks=streamBjorli&&new URLSearchParams(location.search).get('landmarks')!=='0';
const andalsnesCity=AIRPORT.lat>57?createAndalsnesScenery(scene,AIRPORT,(x,z)=>{
 const h=physicsTerrainMsl(x,z);return h===null?null:h-AIRPORT.elevationM;
},environment.sunDirection,priorityLandmarks):null;
if(andalsnesCity){
 addEventListener('pagehide',()=>andalsnesCity.dispose(),{once:true});
 if(import.meta.hot)import.meta.hot.dispose(()=>andalsnesCity.dispose());
}
if(!waterEditorMode&&!vegetationEditorMode){
 environment.setDaylightLightingTrial(new URLSearchParams(location.search).get('lightingtest')!=='0');
 if(developerInterface(location.search)){
 const removeLightingControl=installDaylightLightingControl(environment,{enabled:new URLSearchParams(location.search).get('lightingtest')!=='0'});
 addEventListener('pagehide',removeLightingControl,{once:true});
 if(import.meta.hot)import.meta.hot.dispose(removeLightingControl);
 }
}
const shorelineBlend=!sharedSea&&gameplayCoast&&new URLSearchParams(location.search).get('shoreblend')!=='0'?createShorelineImageryBlend(environment.water.material,{width:45,strength:.985}):null;
if(shorelineBlend){addEventListener('pagehide',()=>shorelineBlend.dispose(),{once:true});if(import.meta.hot)import.meta.hot.dispose(()=>shorelineBlend.dispose());}

const companions=createSoaringCompanions({scene,environment,ground:terrainAtWorld,canvas});
let companionLaunchRequest=0;
setSetupStage('scene',1,'LOADING TERRAIN AND SCENERY');

const taskMarkerRoot=new THREE.Group();scene.add(taskMarkerRoot);
function taskLabelTexture(text){const canvas=document.createElement('canvas');canvas.width=768;canvas.height=144;const context=canvas.getContext('2d');context.fillStyle='rgba(35,25,7,.78)';context.beginPath();context.roundRect(8,8,752,128,38);context.fill();context.strokeStyle='rgba(255,190,70,.9)';context.lineWidth=6;context.stroke();context.fillStyle='#ffd88c';context.font='700 39px Manrope, sans-serif';context.textAlign='center';context.textBaseline='middle';context.fillText(text,384,73);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture}
const taskMarkers=activeTask.points.map((point,index)=>{const group=new THREE.Group(),ring=new THREE.Mesh(new THREE.TorusGeometry(point.radius,8,6,72),new THREE.MeshBasicMaterial({color:index===activeTask.points.length-1?0x7ee99a:0xffb43b,transparent:true,opacity:.7,depthWrite:false}));ring.rotation.x=Math.PI/2;ring.position.y=16;group.add(ring);const beam=new THREE.Mesh(new THREE.CylinderGeometry(9,18,470,10,1,true),new THREE.MeshBasicMaterial({color:0xffb43b,transparent:true,opacity:.12,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));beam.position.y=250;group.add(beam);const label=new THREE.Sprite(new THREE.SpriteMaterial({map:taskLabelTexture(point.name),transparent:true,depthWrite:false,depthTest:true,toneMapped:false}));label.scale.set(460,86,1);label.position.y=520;group.add(label);group.position.set(point.x,0,point.z);group.visible=false;taskMarkerRoot.add(group);return group});

// Local airflow particles are deliberately modest in number: they teach wind
// and ridge behavior without bringing back the cloud-related frame drops.
const airflowCount=72,ridgeParticleCount=42,airflowSeeds=Array.from({length:airflowCount},(_,i)=>({phase:(i*.618033)%1,cross:((i*37)%71/70-.5)*2400,jitter:((i*19)%31)/31})),ridgeSeeds=Array.from({length:ridgeParticleCount},(_,i)=>({x:((i*43)%41/40-.5)*3000,z:((i*29)%37/36-.5)*3000,phase:(i*.414213)%1}));
function assistantPoints(count,size,opacity){const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3));geometry.setAttribute('color',new THREE.BufferAttribute(new Float32Array(count*3),3));const points=new THREE.Points(geometry,new THREE.PointsMaterial({size,vertexColors:true,transparent:true,opacity,depthWrite:false,sizeAttenuation:true,blending:THREE.AdditiveBlending}));points.frustumCulled=false;points.renderOrder=5;scene.add(points);return points}
const windParticles=assistantPoints(airflowCount,7,.64),ridgeParticles=assistantPoints(ridgeParticleCount,11,.72);
// Keep the teaching trail local to the aircraft. A minute-long additive white
// line could cross distant ridges and read as a terrain crack at the horizon.
const trailMax=90,trailGeometry=new THREE.BufferGeometry(),trailPositions=new Float32Array(trailMax*3),trailColors=new Float32Array(trailMax*3);trailGeometry.setAttribute('position',new THREE.BufferAttribute(trailPositions,3));trailGeometry.setAttribute('color',new THREE.BufferAttribute(trailColors,3));trailGeometry.setDrawRange(0,0);const flightTrail=new THREE.Line(trailGeometry,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.46,depthWrite:false,depthTest:true,blending:THREE.AdditiveBlending}));flightTrail.frustumCulled=false;flightTrail.renderOrder=5;scene.add(flightTrail);

const terrainRoot=new THREE.Group();scene.add(terrainRoot);const fallbackGround=new THREE.Mesh(new THREE.PlaneGeometry(30000,30000),new THREE.MeshStandardMaterial({color:0x527c3b,roughness:1}));fallbackGround.rotation.x=-Math.PI/2;fallbackGround.position.y=-.5;scene.add(fallbackGround);
const bjorliRollout=isAS33&&selectedLocation==='bjorli';
const contactRunway=bjorliRollout?{...AIRPORT,headingDeg:BJORLI_RUNWAY.headingDeg}:AIRPORT;
const departureStrip=createRunway(scene,renderer,AIRPORT,selectedLocation,m73,landingPractice);
const {runwayGroup,runwayMat,verge}=departureStrip;

function tileXY(lat,lon,z){let n=2**z;return{x:Math.floor((lon+180)/360*n),y:Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n)}}
function tileLon(x,z){return x/2**z*360-180}function tileLat(y,z){return Math.atan(Math.sinh(Math.PI*(1-2*y/2**z)))*180/Math.PI}
const moldeAvailability=selectedLocation==='molde'?createImageryAvailability():null;
const decodedImageCache=new Map(),MAX_DECODED_TILES=192;
// Opt out of Esri's placeholder image so a missing child can use its parent.
const bjorliTileUrl=(level,x,y)=>imageryUrl('bjorli',level,x,y)+'?blankTile=false';
const tileLoader=streamBjorli&&new URLSearchParams(location.search).get('terrainworker')!=='0'
 ?createTerrainTileLoader(decodeTile):null;
// Share demand scheduling and bitmap lifetimes. Keep the provider's cache,
// availability and CORS fallback behaviour, including Molde parent tiles.
const providerLoad=(url,signal,speculative)=>decodeTile(url,signal,speculative,moldeAvailability,{streamedCache:false});
const terrainStream=renderer.policy.streaming?createTerrainStream({
 load:streamBjorli?(tileLoader?.load??decodeTile):providerLoad,tileXY,airport:AIRPORT,
 urlFor:streamBjorli?bjorliTileUrl:(z,x,y)=>imageryUrl(selectedLocation,z,x,y),
 departureConcurrency:tileLoader?20:12}):null;
const altitudeLoading=streamBjorli&&!new URLSearchParams(location.search).has('airfieldinspect')&&new URLSearchParams(location.search).get('terrainaltitude')!=='0';
const transitions=createTerrainTransitions(streamBjorli&&new URLSearchParams(location.search).get('terrainblend')!=='0');
const vertexStats={fullWrites:0,partialWrites:0,unchanged:0,bytesSkipped:0,retained:0};
async function loadImage(url){
 if(decodedImageCache.has(url)){const cached=decodedImageCache.get(url);decodedImageCache.delete(url);decodedImageCache.set(url,cached);return cached}
 const request=decodeTile(url,undefined,false,moldeAvailability).catch(error=>{decodedImageCache.delete(url);throw error});
 decodedImageCache.set(url,request);while(decodedImageCache.size>MAX_DECODED_TILES)decodedImageCache.delete(decodedImageCache.keys().next().value);return request;
}
function withImage(url,read){
 return terrainStream?terrainStream.withImage(url,read):loadImage(url).then(read);
}
async function withTerrainImage(zoom,x,y,draw){
 if(streamBjorli)return terrainStream.withImage(bjorliTileUrl(zoom,x,y),draw);
 if(selectedLocation!=='molde')return withImage(imageryUrl(selectedLocation,zoom,x,y),draw);
 return withMoldeImageryTile(withImage,zoom,x,y,({image,column,row,scale})=>{
  if(scale===1)return draw(image);
  const tile=document.createElement('canvas');tile.width=tile.height=256;
  const width=image.width/scale,height=image.height/scale;
  tile.getContext('2d').drawImage(image,column*width,row*height,width,height,0,0,256,256);
  return draw(tile);
 });
}
async function runLimited(tasks,limit=8){let cursor=0;const yieldWork=createWorkSlice();const workers=Array.from({length:Math.min(limit,tasks.length)},async()=>{while(cursor<tasks.length){const task=tasks[cursor++];await task();const pause=yieldWork();if(pause)await pause;}});await Promise.all(workers)}
function imageData(url){
 return withImage(url,img=>{
  const c=document.createElement('canvas');c.width=c.height=256;
  const x=c.getContext('2d',{willReadFrequently:true});
  x.drawImage(img,0,0);
  return x.getImageData(0,0,256,256).data;
 });
}
async function imageryTexture(tx,ty,terrainZoom,detail=2){try{let size=256*(2**detail),canvas=document.createElement('canvas');canvas.width=canvas.height=size;let context=canvas.getContext('2d'),jobs=[];for(let y=0;y<2**detail;y++)for(let x=0;x<2**detail;x++){let ix=tx*(2**detail)+x,iy=ty*(2**detail)+y;jobs.push(()=>withTerrainImage(terrainZoom+detail,ix,iy,image=>context.drawImage(image,x*256,y*256,256,256)))}await runLimited(jobs);let texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());texture.wrapS=texture.wrapT=THREE.ClampToEdgeWrapping;return texture}catch(e){console.warn('Aerial imagery unavailable for tile',tx,ty);return null}}
function surfaceColor(elevation,east=0,north=0){
 let color;if(elevation<2)color=new THREE.Color(0x397a98);else if(elevation<350)color=new THREE.Color(0x4f7d3c);else if(elevation<800)color=new THREE.Color(0x65764a);else if(elevation<1500)color=new THREE.Color(0x716c59);else if(elevation<2200)color=new THREE.Color(0x777970);else color=new THREE.Color(0xaeb4b0);
 // Low-frequency, deterministic variation prevents the untextured horizon
 // mesh from reading as one repeated green material. It is broad enough not
 // to shimmer and fades naturally under the terrain's aerial perspective.
 const variation=.5+.3*Math.sin(east*.00031+north*.00017)+.2*Math.sin(east*-.00013+north*.00039);
 color.multiplyScalar(.88+variation*.18);if(elevation>650&&elevation<1900)color.lerp(new THREE.Color(0x817a69),.08+.08*variation);return color;
}
function makeTerrainTexture(){let c=document.createElement('canvas');c.width=c.height=256;let x=c.getContext('2d'),img=x.createImageData(256,256),d=img.data;for(let py=0;py<256;py++)for(let px=0;px<256;px++){let o=(py*256+px)*4,wave=Math.sin(px*.19)+Math.sin(py*.23)+Math.sin((px+py)*.071),grain=(Math.random()-.5)*34,value=clamp(218+wave*7+grain,165,255);d[o]=value*.98;d[o+1]=value;d[o+2]=value*.91;d[o+3]=255}x.putImageData(img,0,0);for(let i=0;i<950;i++){let px=Math.random()*256,py=Math.random()*256,r=.3+Math.random()*1.5;x.fillStyle=Math.random()>.45?'#61705038':'#c3bb9630';x.beginPath();x.arc(px,py,r,0,Math.PI*2);x.fill()}let texture=new THREE.CanvasTexture(c);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(22,22);texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());texture.colorSpace=THREE.SRGBColorSpace;return texture}
// Fade *detail*, rather than mesh opacity, at a clipmap boundary. The previous
// alpha-hash crossfade exposed the coarser mesh through random pixels and made
// the handoff look like overlapping/noisy texture patches. Here a downsampled
// copy of the same georeferenced image is baked around the edge, then blended
// back to full resolution in narrow square bands. The boundary remains opaque
// and geographic clipping selects the appropriate resolution.

// Fine-first rendering must not lock screen pixels: a coarser ring can contain
// a nearer mountain on either side of the fine patch. Geographic holes prevent
// duplicate surfaces; normal depth testing preserves the correct skyline.
const terrainStencil=TERRAIN_DEPTH_STATE;
const bjorliAlignmentPhoto={value:0};
const rgbTrialName=new URLSearchParams(location.search).get('rgbcloud');
const vossRgbTexture=selectedLocation==='voss'&&['voss','eidfjord'].includes(rgbTrialName)?createVossRgbTexture(rgbTrialName):null;
const vossGrassDetail=selectedLocation==='voss'&&new URLSearchParams(location.search).get('grassdetail')!=='0'?createVossGrassDetail(AIRPORT):null;
const vossGroundSample=selectedLocation==='voss'&&new URLSearchParams(location.search).get('groundsample')==='1'?createVossGroundSample({camera,canvas,rgbLayer:vossRgbTexture,grassDetail:vossGrassDetail,sampleHeight:(x,z)=>terrainAtWorld(x,z),isTerrainReady:()=>ready&&(!vossRgbTexture||vossRgbTexture.uniforms.vossRgbReady.value)&&!terrainLodUpdating&&!imageryLods.some(lod=>lod.loading)}):null;
const terrainReliefEnabled={value:new URLSearchParams(location.search).get('terrainrelief')==='0'?0:1};
const naturalPhotoTerrain=['aubenasson','wasserkuppe'].includes(selectedLocation);
const terrainNeutralGrade={value:naturalPhotoTerrain?1:0};
const terrainSourcePreview={value:0};
const photographicTerrain=naturalPhotoTerrain?createPhotographicTerrain():null;
const photoLightingComparison=new URLSearchParams(location.search).get('lightingcomparison')==='1';
if(photographicTerrain&&new URLSearchParams(location.search).get('colourcomparison')==='1')photographicTerrain.uniforms.photoLightingEnabled.value=0;
const ignSourceComparison=new URLSearchParams(location.search).get('igncomparison')==='1';
const terrainColourComparison=naturalPhotoTerrain&&(new URLSearchParams(location.search).get('colourcomparison')==='1'||ignSourceComparison||photoLightingComparison)?createTerrainColourComparison({camera,canvas,grade:photoLightingComparison?photographicTerrain.uniforms.photoLightingEnabled:terrainNeutralGrade,lightingComparison:photoLightingComparison,sourceComparison:ignSourceComparison,renderSource:()=>{
 const hidden=scene.children.filter(object=>object!==terrainRoot).map(object=>[object,object.visible]);
 try{for(const [object] of hidden)object.visible=false;terrainSourcePreview.value=1;renderer.render(scene,camera);}
 finally{terrainSourcePreview.value=0;for(const [object,visible] of hidden)object.visible=visible;}
},sampleHeight:(x,z)=>terrainAtWorld(x,z),isReady:()=>ready&&!terrainLodUpdating&&!imageryLods.some(lod=>lod.loading)}):null;
if(!waterEditorMode&&!vegetationEditorMode){terrainLightingTrial=createTerrainLightingTrial(camera);addEventListener('pagehide',()=>terrainLightingTrial.dispose(),{once:true});}
const forestRelief={map:crownRelief(),sun:environment.sunDirection};
const forestColour=createGroundColour(2);
function addTerrainAerialPerspective(material,strength=1,clipmap=false){
 if(gameplayCoast)material.userData.coast=gameplayCoast;
 material.userData.runway=selectedLocation==='bjorli'?BJORLI_RUNWAY:clipmap?siteTerrain.runway:null;
 if(selectedLocation==='bjorli'){
  material.userData.airfieldPhoto=bjorliAlignmentPhoto;
  material.userData.forestRelief=forestRelief;
  material.userData.aerialStrength=strength;
  material.userData.reliefEnabled=terrainReliefEnabled;
  if(material.isMeshStandardMaterial&&material.map)material.userData.groundTextures=bjorliGroundTextures(renderer.materials.sceneryLoader,atmosphereTier===3);
  if(new URLSearchParams(location.search).get('laketerrain')!=='0')material.userData.lake=environment.lakeInterior;
 }
 const neutralFrenchTerrain=naturalPhotoTerrain;
 if(clipmap){material.userData.clipMin=new THREE.Vector2(1e9,1e9);material.userData.clipMax=new THREE.Vector2(-1e9,-1e9)}
 material.onBeforeCompile=shader=>{
  shader.uniforms.terrainNeutralGrade=terrainNeutralGrade;
  shader.uniforms.terrainSourcePreview=terrainSourcePreview;
  shader.fragmentShader='uniform float terrainNeutralGrade,terrainSourcePreview;\n'+shader.fragmentShader;
  shader.vertexShader=`attribute float biome;\nvarying float vTerrainBiome;\nvarying vec3 vTerrainWorldPosition;\n${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>\n vTerrainBiome=biome;`).replace('#include <project_vertex>',`vTerrainWorldPosition=(modelMatrix*vec4(transformed,1.0)).xyz;\n#include <project_vertex>`);
  shader.fragmentShader=`varying float vTerrainBiome;\nvarying vec3 vTerrainWorldPosition;\n${shader.fragmentShader}`;
  if(selectedLocation==='molde'||selectedLocation==='bjorli'){
   // Cut the satellite pavement out under the authored runway, rather than
   // letting independently biased terrain LODs compete with the asphalt.
   const heading=THREE.MathUtils.degToRad(AIRPORT.headingDeg);
   shader.uniforms.runwayAxis={value:new THREE.Vector2(Math.sin(heading),-Math.cos(heading))};
   shader.uniforms.runwayHalfSize={value:new THREE.Vector2(AIRPORT.widthM/2-.05,AIRPORT.runwayM/2-.05)};
   shader.uniforms.terrainPhotoOnly=bjorliAlignmentPhoto;
   shader.uniforms.runwayCenter={value:selectedLocation==='bjorli'?new THREE.Vector2(BJORLI_RUNWAY.centerX,BJORLI_RUNWAY.centerZ):new THREE.Vector2()};
   shader.fragmentShader='uniform float terrainPhotoOnly;uniform vec2 runwayCenter;uniform vec2 runwayAxis;uniform vec2 runwayHalfSize;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('void main() {',`void main() {
    vec2 runwayPosition=vec2(dot(vTerrainWorldPosition.xz-runwayCenter,vec2(-runwayAxis.y,runwayAxis.x)),dot(vTerrainWorldPosition.xz-runwayCenter,runwayAxis));
    if(terrainPhotoOnly<.5&&all(lessThan(abs(runwayPosition),runwayHalfSize)))discard;`);
  }
  if(gameplayCoast){
   applyCoastTerrainMask(shader,gameplayCoast);
  }
  if(environment.lakeShoreline&&new URLSearchParams(location.search).get('laketerrain')!=='0')applyLakeTerrainMask(shader,environment.lakeShoreline);
  // Let mapped ground types participate in the standard physically based
  // lighting pass: wet ground is smoother, fields/settlements moderately
  // rough, and forest/scrub remain strongly diffuse.
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   float pbrBiome=floor(vTerrainBiome+.5);
   if(pbrBiome==5.0)roughnessFactor=mix(roughnessFactor,.72,.55);
   else if(pbrBiome==4.0)roughnessFactor=mix(roughnessFactor,.86,.45);
   else if(pbrBiome==6.0)roughnessFactor=mix(roughnessFactor,.82,.4);
   else if(pbrBiome>0.0)roughnessFactor=mix(roughnessFactor,.97,.5);`);
  if(clipmap){
   shader.uniforms.terrainClipMin={value:material.userData.clipMin};shader.uniforms.terrainClipMax={value:material.userData.clipMax};
   shader.vertexShader=`varying vec2 vTerrainClipPosition;\n${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>\n vTerrainClipPosition=position.xz;`);
   shader.fragmentShader=`uniform vec2 terrainClipMin;\nuniform vec2 terrainClipMax;\nvarying vec2 vTerrainClipPosition;\n${shader.fragmentShader}`.replace('void main() {',`void main() {\n if(vTerrainClipPosition.x>terrainClipMin.x&&vTerrainClipPosition.x<terrainClipMax.x&&vTerrainClipPosition.y>terrainClipMin.y&&vTerrainClipPosition.y<terrainClipMax.y)discard;`);
  }
  shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`#ifdef USE_FOG
    // Open mapping supplies the macro biome; stable world-space frequencies
    // restore close detail without magnifying or repeating the aerial image.
    float biomeCode=floor(vTerrainBiome+.5);
    float groundPixelFootprint=max(length(dFdx(vTerrainWorldPosition)),length(dFdy(vTerrainWorldPosition)));
    float groundFineFilter=1.0-smoothstep(1.0,4.0,groundPixelFootprint);
    float macroNoise=sin(vTerrainWorldPosition.x*.037+sin(vTerrainWorldPosition.z*.021))*sin(vTerrainWorldPosition.z*.043);
    float fineNoise=sin(vTerrainWorldPosition.x*.41)*sin(vTerrainWorldPosition.z*.37)+sin((vTerrainWorldPosition.x-vTerrainWorldPosition.z)*.17);
    macroNoise*=1.0-smoothstep(10.0,40.0,groundPixelFootprint);fineNoise*=groundFineFilter;
    vec3 biomeTint=gl_FragColor.rgb;float biomeMix=0.0;
    if(biomeCode==1.0){biomeTint=gl_FragColor.rgb*vec3(.72,.9,.72);biomeMix=.16;}
    else if(biomeCode==2.0){biomeTint=gl_FragColor.rgb*vec3(.91,.96,.75);biomeMix=.12;}
    else if(biomeCode==3.0){biomeTint=gl_FragColor.rgb*vec3(.94,1.08,.82);biomeMix=.13;}
    else if(biomeCode==4.0${selectedLocation==='bjorli'?' && max(abs(vTerrainWorldPosition.x),abs(vTerrainWorldPosition.z))>1600.':''}){float rows=.5+.5*sin((vTerrainWorldPosition.x+vTerrainWorldPosition.z*.24)*.48)*groundFineFilter;biomeTint=gl_FragColor.rgb*mix(vec3(.93,.98,.79),vec3(1.04,1.01,.82),rows);biomeMix=.18;}
    else if(biomeCode==5.0){biomeTint=gl_FragColor.rgb*vec3(.72,.86,.82);biomeMix=.2;}
    else if(biomeCode==6.0){biomeTint=gl_FragColor.rgb*vec3(.88,.88,.86);biomeMix=.14;}
    float mappedDetailFade=1.0-smoothstep(900.0,4200.0,vFogDepth);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,biomeTint,biomeMix*mappedDetailFade);
    gl_FragColor.rgb*=1.0+(macroNoise*.025+fineNoise*.012)*mappedDetailFade;
    gl_FragColor.rgb=pow(max(gl_FragColor.rgb,vec3(0.0)),vec3(1.015));
    float terrainNearLuma=dot(gl_FragColor.rgb,vec3(0.2126,0.7152,0.0722));
    float terrainGradeDistance=smoothstep(2500.0,18000.0,vFogDepth);
    float terrainSaturation=mix(mix(1.045,1.015,terrainGradeDistance),1.03,terrainNeutralGrade);
    gl_FragColor.rgb=max(mix(vec3(terrainNearLuma),gl_FragColor.rgb,terrainSaturation),vec3(0.0));
    // Multiplicative contrast preserves dark photographic detail instead of
    // clipping shadowed forest into solid black patches around an 18% pivot.
    float terrainContrast=mix(mix(.98,1.045,smoothstep(.04,.55,terrainNearLuma)),1.0,terrainGradeDistance);
    gl_FragColor.rgb*=terrainContrast;
    // Aerial photographs already contain natural vegetation colour and light.
    // Anchor their chroma to the source image rather than boosting green or
    // inheriting blue sky illumination twice. Keep rendered luminance so that
    // terrain shading, cloud shadows and time-of-day lighting still apply.
    gl_FragColor.rgb*=mix(mix(vec3(1.015,1.0,.99),vec3(1.0),terrainGradeDistance),vec3(1.0),terrainNeutralGrade);
    vec3 ignPhotoColour=linearToOutputTexel(vec4(diffuseColor.rgb,1.0)).rgb;
    float ignPhotoLuma=dot(ignPhotoColour,vec3(.2126,.7152,.0722));
    float ignRenderedLuma=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));
    vec3 ignNaturalColour=ignPhotoColour*(ignRenderedLuma/max(ignPhotoLuma,.001));
    gl_FragColor.rgb=mix(gl_FragColor.rgb,ignNaturalColour,terrainNeutralGrade*.8);
    // Use the same effective (rain-adjusted) visibility as Three's fog.
    // The former fixed ramps now represent a hazy 35 km reference day.
    // Higher visibility moves both terrain haze layers farther away live.
    float terrainHazeDistance=vFogDepth;
    #ifdef FOG_EXP2
     terrainHazeDistance=vFogDepth*max(fogDensity,0.0)*(35000.0/1.4);
    #endif
    float terrainAerial=smoothstep(3200.0,32000.0,terrainHazeDistance)*${strength.toFixed(2)};
    float terrainLuma=dot(gl_FragColor.rgb,vec3(0.2126,0.7152,0.0722));
    gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(terrainLuma),terrainAerial*mix(.14,.06,terrainNeutralGrade));
    gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,terrainAerial*mix(.14,.04,terrainNeutralGrade));
    // At long range, airborne moisture removes green saturation and local
    // contrast before the ridge disappears into the sky. This second, gentle
    // stage fixes the dark cut-out silhouette without bleaching the useful
    // middle-distance terrain.
    // The photographic clipmap itself often forms the visible skyline, so the
    // blue-distance treatment must begin before the untextured outer ring.
    // A linear ramp reads more naturally across successive mountain ridges
    // than a late smoothstep that leaves the first horizon ridge olive-brown.
    // Preserve local colour and contrast through the useful soaring view.
    // Starting this ramp too close produced a milky band over the first ridge.
    float horizonAerial=clamp((terrainHazeDistance-4200.0)/22000.0,0.0,1.0)*${strength.toFixed(2)};
    float hazedLuma=dot(gl_FragColor.rgb,vec3(0.2126,0.7152,0.0722));
    vec3 coolHorizon=fogColor*mix(vec3(.56,.68,.9),vec3(.70,.74,.77),terrainNeutralGrade);
    vec3 horizonTarget=mix(vec3(hazedLuma*.7),coolHorizon,.94);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,horizonTarget,horizonAerial*mix(.82,.30,terrainNeutralGrade));
   #endif
   #include <fog_fragment>`);
  if(material.isMeshStandardMaterial)addTerrainSurfaceDetail(shader,{aerialVegetation:true,forestRelief,scannedGround:selectedLocation==='bjorli'?bjorliGroundTextures(renderer.materials.sceneryLoader,atmosphereTier===3):null});
  if(material.userData.elevationNormals)applyElevationNormals(shader,material.userData.elevationNormals,terrainReliefEnabled);
  if(material.isMeshStandardMaterial&&vossGrassDetail&&!vossRgbTexture)addVossGrassDetail(shader,vossGrassDetail);
  if(material.isMeshStandardMaterial&&vossGroundSample&&!vossRgbTexture)addVossGroundSample(shader,vossGroundSample);
  if(material.isMeshStandardMaterial&&vossRgbTexture)addVossRgbTexture(shader,vossRgbTexture);
  if(material.isMeshStandardMaterial&&terrainLightingTrial)terrainLightingTrial.apply(shader);
  if(photographicTerrain)photographicTerrain.apply(shader);
  // Diagnostic only: raw decoded photo colour, directly to the display target.
  // Runs after every grading/lighting hook and bypasses the postprocess pass.
  shader.fragmentShader=shader.fragmentShader.replace(/}\s*$/,`\n#ifdef USE_MAP\nif(terrainSourcePreview>.5)gl_FragColor=linearToOutputTexel(vec4(texture2D(map,vMapUv).rgb,gl_FragColor.a));\n#endif\n}`);
 };
 material.customProgramCacheKey=()=>`terrain-aerial-detail-v3-${neutralFrenchTerrain?'neutral-ign':'standard'}-${strength.toFixed(2)}-${clipmap?'clip':'full'}-${!!material.userData.elevationNormals}`;return material;
}
const terrainMaterial=addTerrainAerialPerspective(new THREE.MeshStandardMaterial({map:makeTerrainTexture(),vertexColors:true,alphaTest:TERRAIN_WATER_ALPHA_TEST,alphaToCoverage:true,roughness:.96,metalness:0,...terrainStencil}),.9);
// At Bjorli use the same light direction and air as the photo rings. The
// horizon has no aerial image and does not need the close-up scan samplers.
const cinematicBjorli=selectedLocation==='bjorli'&&atmosphereTier===3;
if(cinematicBjorli&&!vegetationEditorMode)forestRelief.canopy=createCanopyField(forestRelief.map);
// Light the outer DEM without enabling the cinematic near-field budget.
const litHorizon=cinematicBjorli||(selectedLocation==='bjorli'&&valleyAirEnabled);
const horizonSettings={vertexColors:true,alphaTest:TERRAIN_WATER_ALPHA_TEST,alphaToCoverage:true,fog:true,...terrainStencil};
const distantTerrainMaterial=addTerrainAerialPerspective(litHorizon?
 new THREE.MeshStandardMaterial({...horizonSettings,roughness:.96}):
 new THREE.MeshBasicMaterial({...horizonSettings,color:0x8799aa}),1.12,true);
const heightTileCache=new Map();
const crossCountry=streamBjorli&&!regionalLakeIndex&&new URLSearchParams(location.search).get('scenery14')!=='0';
const trollDetail=regionalCoast&&new URLSearchParams(location.search).get('scenery20')!=='0'?createTrollDetail(undefined,priorityLandmarks):null;
const alpineDetail=trollDetail&&new URLSearchParams(location.search).get('scenery21')!=='0'?createAlpineDetail():null;
const regionalElevation=crossCountry?createRegionalElevation({airport:AIRPORT,cache:heightTileCache,imageData,loadTerrainTile}):null;
const bjorliTerrain=selectedLocation==='bjorli'?createBjorliTerrain(AIRPORT,heightTileCache):null;
const imageryLods=[
 ...(['aubenasson','wasserkuppe'].includes(selectedLocation)?[{name:'airfield-local',zoom:18,heightZoom:13,count:8,segments:160,maxAgl:900,fade:.035,lift:.04,offset:-2.5,mesh:null,key:'',loading:false,lastCheck:0,checkMs:1500}]:[]),
 ...(selectedLocation==='schanis'?[{name:'local',zoom:18,heightZoom:13,count:8,segments:160,maxAgl:900,fade:.035,lift:.04,offset:-2.5,mesh:null,key:'',loading:false,lastCheck:0,checkMs:1500}]:[]),
 {name:'near',zoom:selectedLocation==='schanis'?20:18,heightZoom:selectedLocation==='schanis'?14:13,count:8,segments:['bjorli','schanis','voss','starmoen'].includes(selectedLocation)?320:112,maxAgl:300,fade:.035,lift:.04,offset:-3,mesh:null,key:'',loading:false,lastCheck:0,checkMs:1000},
 {name:'middle',zoom:16,heightZoom:13,count:10,segments:['voss','starmoen'].includes(selectedLocation)?320:160,maxAgl:2600,fade:.025,lift:.04,offset:-2,mesh:null,key:'',loading:false,lastCheck:0,checkMs:2000},
 // At soaring altitude the old clipmap jumped straight from z16 to z14 just
 // outside its small centre patch. This z15 ring doubles mid-distance image
 // resolution without keeping the expensive near-ground z18 layer alive.
 // Use one elevation source across the visible mid/far handoffs. Different
 // DEM zooms produced slightly different ridge silhouettes, allowing a
 // coarse photographic triangle to protrude through a nearer ridge.
 {name:'midrange',zoom:15,heightZoom:12,count:8,segments:144,maxAgl:6000,fade:.065,lift:.04,offset:-1.5,mesh:null,key:'',loading:false,lastCheck:0,checkMs:3500},
 {name:'outer',zoom:14,heightZoom:12,count:12,segments:320,maxAgl:8500,fade:.075,lift:.04,offset:-1,mesh:null,key:'',loading:false,lastCheck:0,checkMs:5000},
 // Bridge z14 photography to the horizon layer. Previously z12 began only
 // 4–5 km from the aircraft, so its coarse, strongly hazed surface appeared
 // as a rectangular blue ridge. This ring moves that handoff beyond 11 km.
 {name:'horizon',zoom:13,heightZoom:12,count:12,segments:384,maxAgl:Infinity,fade:.075,lift:.04,offset:-.5,mesh:null,key:'',loading:false,lastCheck:0,checkMs:8000},
 {name:'far',zoom:12,heightZoom:12,count:10,segments:448,maxAgl:Infinity,fade:.075,lift:.04,offset:0,mesh:null,key:'',loading:false,lastCheck:0,checkMs:12000}
];
if(['aubenasson','wasserkuppe'].includes(selectedLocation)){
 const near=imageryLods.find(lod=>lod.name==='near');near.zoom=19;near.segments=224;
 const middle=imageryLods.find(lod=>lod.name==='middle');middle.zoom=17;middle.segments=224;
}
// Selected soaring airfields: keep the finest Norwegian source layer
// active at soaring altitude. Retain the normal 8x8-tile (2048px) atlas:
// the expanded 16x16 atlas caused costly rebuilds/uploads while flying.
if(['starmoen','bjorli','oppdal'].includes(selectedLocation)){
 const near=imageryLods.find(lod=>lod.name==='near');
 near.maxAgl=Infinity;
 imageryLods.find(lod=>lod.name==='middle').maxAgl=Infinity;
}
if(selectedLocation==='bjorli')imageryLods.push({name:'airfield-middle',zoom:17,heightZoom:13,count:8,segments:128,maxAgl:Infinity,fade:.035,lift:.04,offset:-2.5,mesh:null,key:'',loading:false,lastCheck:0,checkMs:2000});
if(selectedLocation==='molde'){
 const near=imageryLods.find(lod=>lod.name==='near');
 near.maxAgl=townArrival?1600:900;near.zoom=townArrival?20:19;near.segments=256;
 if(townArrival)imageryLods.push({...near,name:'town',zoom:19,count:12,heightZoom:14,offset:-2.8});
 imageryLods.push({name:'city',zoom:17,heightZoom:13,count:8,segments:112,maxAgl:1800,fade:.035,lift:.04,offset:-2.5,mesh:null,key:'',loading:false,lastCheck:0,checkMs:2000});
}
imageryLods.sort((a,b)=>b.zoom-a.zoom);
if(selectedLocation==='bjorli'){
 for(const lod of imageryLods){
  lod.normalSize=bjorliSlopeSize(lod.name,cinematicBjorli);
  lod.baseSegments=lod.segments;
 }
}
// Only the finer Bjorli rings use the transition shader. Share their
// existing depth biases with WebGPU preparation without retaining meshes.
const ringOffsets=streamBjorli?imageryLods.filter(lod=>lod.zoom>12)
 .map(({offset,normalSize})=>({...terrainDepth(offset,crossCountry),slope:!!normalSize})):null;
let nextLodCheck=0,terrainLodUpdating=false,vegetation=null,vectorScenery=null;
let riverScenery=null;
function disableTerrainClip(material){
 if(!material?.userData?.clipMin)return;
 material.userData.clipMin.set(1e9,1e9);material.userData.clipMax.set(-1e9,-1e9);
}
function setTerrainClip(material,bounds,overlap=8){
 if(!material?.userData?.clipMin||!bounds){disableTerrainClip(material);return}
 material.userData.clipMin.set(bounds.minX+overlap,bounds.minZ+overlap);
 material.userData.clipMax.set(bounds.maxX-overlap,bounds.maxZ-overlap);
}
function updateTerrainClipmapHoles(){
 terrainFocus?.validate();
 const active=imageryLods.filter(lod=>lod.mesh?.visible&&lod.bounds);
 for(const lod of imageryLods)disableTerrainClip(lod.mesh?.material);
 for(let i=1;i<active.length;i++)setTerrainClip(active[i].mesh.material,active[i-1].bounds);
 // The permanent low-resolution terrain is only the final outer ring. It must
 // not remain underneath the photographic clipmaps, where its differently
 // sampled ridges can protrude as flat blue shelves at the horizon.
 // Cover the z12 photo boundary by one z10 DEM texel at Bjorli. Its
 // independently sampled base can differ by more than the usual 8 m.
 if(active.length){
  const cover=regionalCoast?horizonCover(active,camera.position.x,camera.position.z):active.at(-1).bounds;
  setTerrainClip(distantTerrainMaterial,cover,litHorizon?72:8);
 }
 else disableTerrainClip(distantTerrainMaterial);
}
const morphTerrain=createTerrainMorpher(new URLSearchParams(location.search).get('terrainworker')==='0'?{workerFactory:()=>null}:{});
// Visual refinement only. Bjorli physics queries the elevation rasters directly.
const terrainFocus=cinematicBjorli&&streamBjorli&&!vegetationEditorMode&&!waterEditorMode&&
 new URLSearchParams(location.search).get('terrainfocus')!=='0'?createTerrainFocus({
 airport:AIRPORT,rings:imageryLods,camera,renderHeight:()=>canvas.height,sample:terrainAtWorld,elevation:sampleBjorliDtm10,
 load:lod=>updateImageryLod(lod,false,0,0,0),
 publish:(lod,slot)=>renderer.sky.ridge?.setFocus(lod,slot),
 status:state=>{canvas.dataset.terrainFocus=JSON.stringify(state);streamStatus();}
}):null;
const terrainRevision=()=>[morphTerrain.revision,...imageryLods.filter(lod=>lod.mesh?.visible).map(lod=>lod.key)].join('|');
const terrainCover=createTerrainCoverReader({enabled:new URLSearchParams(location.search).get('terrainworker')!=='0'});
function updateTerrainGeomorphing(){
 return flightStalls.measure('terrain morph chain',()=>morphTerrain(imageryLods));
}
const localContestWind=contestMode?contestWind(AIRPORT):null;
const norwayTerrain=contestMode?fryaContestTerrain(AIRPORT):createNorwayTerrain(selectedLocation);
if(crossCountry||regionalWater){
 const createHydro=regionalWater?.mount??createRegionalHydro;
 hydro=createHydro({scene,scenery26:expandedSea,mappedRiver:mappedRiver||!!regionalWater,coast:gameplayCoast,lakeLayers:environment.water.material.metadata,createLake:environment.createLake,sunDirection:environment.sunDirection,
  origin:AIRPORT.elevationM,rings:imageryLods,revision:terrainRevision,sampleHeight:terrainAtWorld,
  primary:regionalWater?inMardalChannel:priorityLandmarks?(x,z)=>inMardalChannel(x,z)||mappedWaterContains?.(x,z):mappedWaterContains,
  onMaskReady:()=>vegetation?.refresh(),
  localChannels:!['scenery12','scenery13'].some(key=>new URLSearchParams(location.search).get(key)==='0')});
 if(mappedRiver||regionalWater){
  installRaumaBanks(environment.lakeInterior);
  environment.water.material.metadata.riverAt=regionalWater?.riverAt??((x,z)=>{
   const p=channelAt(x,z);
   return p&&p.bank>0?p.level-AIRPORT.elevationM+.06:null;
  });
 }
 environment.water.material.metadata.levelAt=(x,z)=>{
  if(mappedWaterContains?.(x,z))return AIRPORT.waterElevationM-AIRPORT.elevationM+.04;
  if(regionalWater)return hydro.mirrorLevel(x,z);
  const level=hydro.level(x,z);
  return level==null?null:level-AIRPORT.elevationM+.06;
 };
 canvas.dataset.regionalLakes='streaming';
}
const terrainGrid=streamBjorli&&!regionalLakeIndex&&new URLSearchParams(location.search).get('terrainworker')!=='0'
 ?createTerrainGridWorker({airport:AIRPORT,heightTileCache,hydro,trollDetail,alpineDetail,coast:scenery26?'m26':regionalCoast,carve:mappedRiver,shelves:!!lakeBanks}):null;
function norwayBoundsCovered(north,west,south,east){return norwayTerrain?.ready&&Math.max(Math.abs((north-AIRPORT.lat)*111320),Math.abs((south-AIRPORT.lat)*111320),Math.abs((west-AIRPORT.lon)*111320*Math.cos(AIRPORT.lat*Math.PI/180)),Math.abs((east-AIRPORT.lon)*111320*Math.cos(AIRPORT.lat*Math.PI/180)))<=140000;}
function detailedElevation(lat,lon,fallback){if(selectedLocation==='molde')return sampleAndalsnesDtm(lat,lon,sampleMoldeDtm(lat,lon,fallback));if(norwayTerrain?.ready)return norwayTerrain.sample((lon-AIRPORT.lon)*111320*Math.cos(AIRPORT.lat*Math.PI/180),(AIRPORT.lat-lat)*111320,fallback);if(swissTerrain)return swissTerrain.sample(lat,lon,fallback);if(selectedLocation!=='bjorli')return fallback;const east=(lon-AIRPORT.lon)*111320*Math.cos(AIRPORT.lat*Math.PI/180),south=(AIRPORT.lat-lat)*111320,value=sampleBjorliDtm10(east,south);return sampleBjorliDtm1(east,south,value===null?fallback:value)}
// The local cliff survey refines the visual grid only.
function visualElevation(lat,lon,lod,pitch,x,z){
 const base=cachedElevation(lat,lon,lod.heightZoom);
 const h=alpineDetail?alpineDetail.sample(x,z,base,lod):base;
 return trollDetail?trollDetail.sample(lat,lon,h,pitch):siteTerrain.visual(lat,lon,x,z,h,lod,pitch);
}
function cachedElevation(lat,lon,zoom=11){
 return detailedElevation(lat,lon,sampleElevationTiles(heightTileCache,lat,lon,zoom,AIRPORT.elevationM,crossCountry));
}
function sampleTerrainImageryColor(east,north){
 const lat=AIRPORT.lat-north/111320,lon=AIRPORT.lon+east/(111320*Math.cos(AIRPORT.lat*Math.PI/180));
 for(const lod of imageryLods){const cover=lod.landCover;if(!cover)continue;const u=(lon-cover.lon0)/(cover.lon1-cover.lon0),v=(cover.lat0-lat)/(cover.lat0-cover.lat1);if(u<0||u>1||v<0||v>1)continue;const x=clamp(Math.round(u*(cover.width-1)),0,cover.width-1),y=clamp(Math.round(v*(cover.height-1)),0,cover.height-1),offset=(y*cover.width+x)*4;return[cover.data[offset]/255,cover.data[offset+1]/255,cover.data[offset+2]/255]}
 return null;
}
let buildingDeparture=false;
async function loadTerrain(){
 if(selectedLocation==='molde')await loadMoldeDtm().catch(e=>console.warn('Molde local terrain unavailable',e));
 // The permanent base carries elevation only. Photography is supplied by the
 // moving LOD meshes below, avoiding dozens of duplicate GPU textures.
 // The z10 ring omits its central 3×3 tiles. Align this z11 patch to that
 // exact parent-tile boundary (6×6 children), so no directional gaps appear.
 const zoom=11,center=tileXY(AIRPORT.lat,AIRPORT.lon,zoom),distantZoom=10,distantCenter=tileXY(AIRPORT.lat,AIRPORT.lon,distantZoom),tasks=[],baseStartX=(distantCenter.x-1)*2,baseStartY=(distantCenter.y-1)*2;
 for(let ty=baseStartY;ty<baseStartY+6;ty++)for(let tx=baseStartX;tx<baseStartX+6;tx++){let ring=Math.max(Math.abs(tx-center.x),Math.abs(ty-center.y)),segments=ring<=1?72:ring<=2?56:44;tasks.push(()=>loadTerrainTile(tx,ty,zoom,segments,null))}
 // The inner edge of this ring forms the visible mountain skyline. It needs
 // substantially more samples than the outermost tiles or the ridges become
 // a row of kilometre-wide triangular teeth, especially around Molde.
 for(let ty=distantCenter.y-3;ty<=distantCenter.y+3;ty++)for(let tx=distantCenter.x-3;tx<=distantCenter.x+3;tx++){let ring=Math.max(Math.abs(tx-distantCenter.x),Math.abs(ty-distantCenter.y));if(ring>=2){let segments=ring===2?128:72;tasks.push(()=>loadTerrainTile(tx,ty,distantZoom,segments,null))}}
 if(streamBjorli){
  // Prepare local and horizon images while the permanent base loads. The
  // initial heights are local DTM samples; the permanent meshes and flight
  // physics must still be ready before the flight buttons are enabled.
  const position=launchPlan?.mode==='home'&&AIRCRAFT.type!=='powered'&&!townArrival?makeHomeCourse(startHeading,terrainAtWorld).start:airborneDropoff();
  const count=departureRings(imageryLods,valleyStart(position.y-terrainAtWorld(position.x,position.z),altitudeLoading)).length;
  let built=0,images=0,failed=0;
  const progress=()=>{
   if(!runtimeDisposed)setSetupStage('terrain',.08+.42*built/tasks.length+.49*images/count,
    built<tasks.length?'BUILDING TERRAIN AND SCENERY':'LOADING AERIAL IMAGERY FOR DEPARTURE');
  };
  buildingDeparture=true;
  const base=runLimited(tasks.map(task=>async()=>{
   if(runtimeDisposed)return;
   try{await task();}catch(error){if(!failed++)console.warn('Incomplete base terrain',error);}
   built++;progress();
  }),6);
  const departure=streamRings(position,true,()=>{images++;progress();});
  const [,loaded]=await Promise.all([base,departure]).finally(()=>{buildingDeparture=false;terrainStream.finishDeparture();});
  if(runtimeDisposed)return;
  regionalElevation?.start();
  // A missing outer tile must never put a flat plane through valid valleys.
  if(failed===0||imageryLods.some(l=>l.mesh))fallbackGround.visible=false;
  else if(built>failed)fallbackGround.position.y=-AIRPORT.elevationM-500;
  launchSceneryLimited=failed>0||!loaded;
 }else{
  for(let i=0;i<tasks.length;i+=6){await Promise.all(tasks.slice(i,i+6).map(task=>task()));setSetupStage('terrain',.08+.42*Math.min(1,(i+6)/tasks.length),'BUILDING TERRAIN AND SCENERY')}
  fallbackGround.visible=false;
  const start=launchPlan?.mode==='home'&&AIRCRAFT.type!=='powered'&&!townArrival?makeHomeCourse(startHeading,terrainAtWorld).start:airborneDropoff();
  setSetupStage('terrain',.5,'LOADING AERIAL IMAGERY FOR DEPARTURE');
  launchSceneryLimited=!(await updateNearImagery(true,start,(loaded,total)=>{
   setSetupStage('terrain',.5+.49*loaded/total,'LOADING AERIAL IMAGERY FOR DEPARTURE');
  }).catch(error=>{console.warn('Local imagery will retry during flight',error);return false}));
  terrainStream?.finishDeparture();
 }
 // Include the parked aircraft behind the departure camera. The one-frame
 // submission starts their effects and queues the remaining GPU variants.
 if(!runtimeDisposed&&isMe)renderer.prepareScenery(vectorScenery?.airfield?.visible?vectorScenery.airfield:null,runwayGroup);
 // Let the render loop draw the finished launch terrain behind the briefing.
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 if(!runtimeDisposed&&renderer.preflightReady){
  setSetupStage('terrain',.995,'PREPARING AIRFIELD AND COCKPIT SHADERS');
  // A slow GPU must not indefinitely hold the briefing open. The regular
  // draw path can always compile a pipeline that is still pending.
  let timer;
  try{await Promise.race([renderer.preflightReady,new Promise(resolve=>{timer=setTimeout(resolve,2000);})]);}
  finally{clearTimeout(timer);}
  // Submit the ready materials once behind the briefing. The regular draw
  // path also covers the runway paint and pavement's distinct depth offsets.
  if(!runtimeDisposed&&renderer.finishSceneryPreparation()){
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  }
 }
 if(!runtimeDisposed){
  setSetupStage('terrain',1,'DEPARTURE SCENERY LOADED');
  if(terrainStream)nextLodCheck=0;
 }
}
async function loadTerrainTile(tx,ty,zoom,segments,imageryDetail=2){
 if(swissTerrain)await swissTerrain.ensure(tileLat(ty,zoom),tileLon(tx,zoom),tileLat(ty+1,zoom),tileLon(tx+1,zoom),zoom-1).catch(e=>console.warn('Swiss terrain fallback',e));
 const [pixels,photo]=await Promise.all([norwayBoundsCovered(tileLat(ty,zoom),tileLon(tx,zoom),tileLat(ty+1,zoom),tileLon(tx+1,zoom))?Promise.resolve(null):regionalElevation?.read(zoom,tx,ty)??imageData(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${zoom}/${tx}/${ty}.png`),imageryDetail===null?Promise.resolve(null):imageryTexture(tx,ty,zoom,imageryDetail)]),lon0=tileLon(tx,zoom),lon1=tileLon(tx+1,zoom),lat0=tileLat(ty,zoom),lat1=tileLat(ty+1,zoom),positions=[],colors=[],biomes=[],uvs=[],indices=[],waterMask=[],cosLat=Math.cos(AIRPORT.lat*Math.PI/180),heading=THREE.MathUtils.degToRad(AIRPORT.headingDeg);
 heightTileCache.set(`${zoom}/${tx}/${ty}`,pixels);
 const alpine=litHorizon&&imageryDetail===null,horizonTint=alpine?new THREE.Color():null;
 for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++){let u=i/segments,v=j/segments,px=Math.min(255,Math.round(u*255)),py=Math.min(255,Math.round(v*255)),o=(py*256+px)*4,lon=lon0+(lon1-lon0)*u,lat=lat0+(lat1-lat0)*v,elevation=detailedElevation(lat,lon,pixels?pixels[o]*256+pixels[o+1]+pixels[o+2]/256-32768:AIRPORT.elevationM),east=(lon-AIRPORT.lon)*111320*cosLat,north=(AIRPORT.lat-lat)*111320,along=east*Math.sin(heading)-north*Math.cos(heading),across=east*Math.cos(heading)+north*Math.sin(heading),height=elevation-AIRPORT.elevationM,runwayBlend=clamp((90-Math.abs(across))/35,0,1)*clamp((AIRPORT.runwayM/2+90-Math.abs(along))/55,0,1);height=mappedRiver?terrainSurfaceHeight(elevation,THREE.MathUtils.lerp(height,0,runwayBlend),east,north):THREE.MathUtils.lerp(terrainSurfaceHeight(elevation,height,east,north),0,runwayBlend);positions.push(east,height,north);biomes.push(selectedLocation==='bjorli'?bjorliLandClassAt(east,north):0);uvs.push(u,1-v);
  const c=alpine?horizonColour(horizonTint,elevation,AIRPORT.treelineM,east,north):photo?new THREE.Color(0xffffff):surfaceColor(elevation,east,north);
  const shoreAlpha=terrainWaterAlpha(elevation,east,north);
  if(imageryDetail===null&&!alpine){const elevationShade=.82+clamp((elevation-AIRPORT.elevationM)/1800,0,1)*.14,macro=.965+.025*Math.sin(east*.00037+north*.00021)+.015*Math.sin(east*-.00016+north*.00043);c.setRGB(elevationShade*macro*.97,elevationShade*macro,elevationShade*macro*1.025)}
  waterMask.push(shoreAlpha);colors.push(c.r,c.g,c.b,shoreAlpha);
 }
 for(let j=0;j<segments;j++)for(let i=0;i<segments;i++){let a=j*(segments+1)+i,b=a+1,c=a+segments+1,d=c+1;if(terrainTriangleVisible(waterMask,a,c,b))indices.push(a,c,b);if(terrainTriangleVisible(waterMask,b,c,d))indices.push(b,c,d)}
 let geometry;
 if(alpine)geometry=horizonTile(segments,positions,colors,biomes,uvs,indices);
 else{
  geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));geometry.setAttribute('biome',new THREE.Float32BufferAttribute(biomes,1));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);geometry.computeVertexNormals();
 }
 let material=imageryDetail===null?distantTerrainMaterial:photo?addTerrainAerialPerspective(new THREE.MeshStandardMaterial({map:photo,vertexColors:true,alphaTest:TERRAIN_WATER_ALPHA_TEST,alphaToCoverage:true,emissive:0x363a38,emissiveMap:photo,emissiveIntensity:.16,roughness:.9,metalness:0,...terrainStencil}),1.08):terrainMaterial,mesh=new THREE.Mesh(geometry,material);if(imageryDetail===null)mesh.position.y=-.75;mesh.receiveShadow=true;terrainRoot.add(mesh);
 return mesh;
}
async function ensureElevationTiles(latNorth,lonWest,latSouth,lonEast,zoom){
 if(norwayBoundsCovered(latNorth,lonWest,latSouth,lonEast))return;
 const nw=fractionalTile(latNorth,lonWest,zoom),se=fractionalTile(latSouth,lonEast,zoom),jobs=[];
 for(let ty=Math.floor(nw.y);ty<=Math.floor(se.y);ty++)for(let tx=Math.floor(nw.x);tx<=Math.floor(se.x);tx++){
  const key=`${zoom}/${tx}/${ty}`;
  if(heightTileCache.has(key))continue;
  if(streamBjorli&&isBjorliDtm10Ready()&&withinLocalDtm(AIRPORT,tileLat(ty,zoom),tileLon(tx,zoom),tileLat(ty+1,zoom),tileLon(tx+1,zoom),BJORLI_DTM10_HALF_EXTENT_M))continue;
  const read=()=>regionalElevation?.read(zoom,tx,ty)??imageData('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+key+'.png');
  jobs.push(terrainStream?()=>terrainStream.loadHeight(heightTileCache,key,read):async()=>heightTileCache.set(key,await read()));
 }
 // The wide departure grid has more than a hundred elevation tiles.
 // Keep its tail from serializing behind the other completed rings.
 if(streamBjorli)await runLimited(jobs,tileLoader&&setupStages.terrain<1?12:5);
 else await Promise.all(jobs.map(job=>job()));
}
// Ring completion snapshots can lag a new request. Read current counters
// only on demand in foundation runs, without trimming or polling per frame.
if(terrainStream&&new URLSearchParams(location.search).has('foundation')){
 canvas.readTerrainActivity=()=>({...terrainStream.stats,
  savedIndexBytes:morphTerrain.stats.savedIndexBytes,savedPositionBytes:morphTerrain.stats.savedPositionBytes,
  stitchRetries:morphTerrain.stats.staleRetries,stitchJobs:morphTerrain.stats.workerJobs,
  loadingRings:imageryLods.filter(lod=>lod.loading).length,blends:transitions.stats.active});
}
function streamStatus(){
 terrainStream.trimHeights(heightTileCache,imageryLods);
 const stats=terrainStream.stats;
 canvas.dataset.terrainLods=imageryLods.filter(l=>l.mesh?.visible&&!l.preview).map(l=>'z'+l.zoom).join(',');
 canvas.dataset.terrainTileSlots=String(imageryLods.filter(l=>l.mesh?.visible).reduce((n,l)=>n+l.count**2,0));
 if(cinematicBjorli)canvas.dataset.terrainSlopes=imageryLods.filter(l=>l.mesh?.visible&&l.mesh.material.userData.elevationNormals)
  .map(l=>'z'+l.zoom+'='+l.mesh.material.userData.elevationNormals.size).join(',');
 canvas.dataset.terrainPreview=imageryLods.some(l=>l.preview)?'z18-from-z16':'off';
 canvas.dataset.terrainCover=JSON.stringify(terrainCover.stats);
 canvas.dataset.terrainBlends=JSON.stringify(transitions.stats);
 canvas.dataset.terrainImages=stats.decoded;
 canvas.dataset.terrainStream=JSON.stringify({...stats,nearPriority,fallbackTiles:imageryLods.reduce((n,l)=>n+(l.fallbackTiles||0),0)});
 canvas.dataset.terrainVertices=JSON.stringify(vertexStats);
 if(tileLoader)canvas.dataset.tileLoader=JSON.stringify(tileLoader.stats);
 if(hydro)canvas.dataset.hydro=JSON.stringify(hydro.stats);
 if(regionalElevation)canvas.dataset.regionalElevation=JSON.stringify(regionalElevation.stats);
 if(alpineDetail)canvas.dataset.alpineDetail=JSON.stringify({...alpineDetail.stats,
  segments:imageryLods.filter(l=>l.mesh).map(l=>l.segments)});
 if(trollDetail)canvas.dataset.trollDetail=JSON.stringify(trollDetail.stats);
 if(terrainGrid)canvas.dataset.terrainGrid=JSON.stringify(terrainGrid.stats);
}
const motion=terrainMotion();
const movingNear=moldeAvailability&&imageryLods.find(l=>l.name==='near'&&l.zoom===19);
let nextNearCheck=0;
// Give the small high-resolution atlas its own clock. A slow distant DEM
// request must not block the next near update. Publication remains serialized.
function followNearAtlas(now){
 if(now<nextNearCheck||movingNear.loading)return;
 nextNearCheck=now+500;
 const {x,y,z}=worldPosition,agl=Math.max(0,y-terrainAtWorld(x,z));
 if(agl>movingNear.maxAgl)return;
 const point=nearAtlasCentre(x,z,get('velocities/v-east-fps')*.3048*simulationRate,
  -get('velocities/v-north-fps')*.3048*simulationRate);
 movingNear.lastCheck=performance.now();
 updateImageryLod(movingNear,false,point.x,point.z,agl);
}
let nearPriority,maskDeadline=0;
async function streamRings(position,launch=false,onReady){
 const {x,y,z}=position,now=performance.now(),agl=Math.max(0,y-terrainAtWorld(x,z));
 const {vx,vz}=motion.state;
 if(!launch)regionalElevation?.update(x,z,regionalCoast?vx:0,regionalCoast?vz:0);
 hydro?.predict({x,z,vx,vz});
 const active=imageryLods.filter(r=>agl<=r.maxAgl);
 const wide=launch&&valleyStart(agl,altitudeLoading);
 nearPriority=nearImageryPriority({agl,latitude:AIRPORT.lat,focalPixels:canvas.height*camera.projectionMatrix.elements[5]*.5,previous:nearPriority});
 const jobs=launch?departureRings(active,wide):refinementRings(active,now,nearPriority);
 for(const ring of imageryLods)if(ring.mesh)ring.mesh.visible=agl<=ring.maxAgl;
 updateTerrainGeomorphing();updateTerrainClipmapHoles();
 await Promise.all(jobs.map(async ring=>{
  ring.lastCheck=now;
  const filling=!ring.mesh||ring.preview;
  await updateImageryLod(ring,launch,x,z,agl,wide&&ring.zoom===18);
  // Start the next missing native ring on the following frame. Keep
  // normal polling for moves, retries and already resident layers.
  if(!launch&&filling&&ring.mesh&&!ring.preview&&!runtimeDisposed)nextLodCheck=0;
  if(!runtimeDisposed){onReady?.();if(jobs.length>1)streamStatus();}
 }));
 if(!runtimeDisposed){
  if(imageryLods.some(r=>r.mesh&&r.zoom===12))fallbackGround.visible=false;
  streamStatus();
 }
 return jobs.every(r=>r.mesh&&!r.fallbackTiles);
}
async function updateNearImagery(force=false,position=worldPosition,onRingLoaded){
 if((!heightTileCache.size&&!streamBjorli)||terrainLodUpdating||!force&&setupStages.terrain<1)return;
 if(streamBjorli)return streamRings(position,force,onRingLoaded);
 terrainLodUpdating=true;
 try{
  const {x,y,z}=position;
  hydro?.predict({x,z,vx:motion.state.vx,vz:motion.state.vz});
  if(hydro)canvas.dataset.hydro=JSON.stringify(hydro.stats);
  if(norwayTerrain?.ready)await norwayTerrain.ensure(x,z);
  const agl=Math.max(0,y-terrainAtWorld(x,z)),now=performance.now();
  const activeRings=imageryLods.filter(lod=>agl<=lod.maxAgl);
  let loaded=0;
  // High-altitude views cannot resolve sub-metre imagery. Disable those layers
  // until descent makes them visible, while retaining progressively wider rings.
  // Publish visibility, holes and edge heights together, before any network
  // await allows the render loop to observe an incomplete LOD chain.
  for(const lod of imageryLods)if(lod.mesh)lod.mesh.visible=agl<=lod.maxAgl;
  updateTerrainGeomorphing();updateTerrainClipmapHoles();
  // Stream the wide terrain alongside the local patch. Each lane uses four
  // image workers so the combined imagery request budget stays at eight.
  async function updateRingGroup(rings){
   for(const lod of rings){
    if(!force&&now-lod.lastCheck<lod.checkMs)continue;
    lod.lastCheck=now;
    await updateImageryLod(lod,force,x,z,agl);
    onRingLoaded?.(++loaded,activeRings.length);
   }
  }
  await Promise.all([
   updateRingGroup(activeRings.filter(lod=>lod.zoom>=16)),
   updateRingGroup(activeRings.filter(lod=>lod.zoom<16).reverse())
  ]);
  updateTerrainClipmapHoles();
  updateTerrainGeomorphing();
  canvas.dataset.terrainLods=imageryLods.filter(lod=>lod.mesh?.visible).map(lod=>`z${lod.zoom}`).join(',');canvas.dataset.terrainImages=terrainStream?.stats.decoded??decodedImageCache.size;
  return activeRings.every(lod=>lod.mesh);
 }finally{terrainLodUpdating=false}
}

async function buildImageryGrid(lod,lon0,lon1,lat0,lat1,yieldTerrainWork){
  const vertexCount=(lod.segments+1)**2,positions=new Float32Array(vertexCount*3),uvs=new Float32Array(vertexCount*2),colors=new Float32Array(vertexCount*4),biomes=new Float32Array(vertexCount),baseHeights=new Float32Array(vertexCount),waterMask=new Float64Array(vertexCount),indices=vertexCount>65535?new Uint32Array(lod.segments*lod.segments*6):new Uint16Array(lod.segments*lod.segments*6),cosLat=Math.cos(AIRPORT.lat*Math.PI/180),heading=startHeading;let indexCount=0;
  for(let j=0;j<=lod.segments;j++){for(let i=0;i<=lod.segments;i++){
   const u=i/lod.segments,v=j/lod.segments,tileLatValue=lat0+(lat1-lat0)*v,tileLonValue=lon0+(lon1-lon0)*u;
   const east=(tileLonValue-AIRPORT.lon)*111320*cosLat,north=(AIRPORT.lat-tileLatValue)*111320,elevation=visualElevation(tileLatValue,tileLonValue,lod,(lon1-lon0)*111320*cosLat/lod.segments,east,north);
   const along=east*Math.sin(heading)-north*Math.cos(heading),across=east*Math.cos(heading)+north*Math.sin(heading),height=elevation-AIRPORT.elevationM;
   const runwayBlend=clamp((90-Math.abs(across))/35,0,1)*clamp((AIRPORT.runwayM/2+90-Math.abs(along))/55,0,1);
   const surfaceHeight=terrainSurfaceHeight(elevation,THREE.MathUtils.lerp(height,0,runwayBlend)+lod.lift,east,north,lod.heightZoom),shoreAlpha=terrainWaterAlpha(elevation,east,north);
   const vertex=j*(lod.segments+1)+i,p=vertex*3,c=vertex*4;
   positions[p]=east;positions[p+1]=surfaceHeight;positions[p+2]=north;baseHeights[vertex]=surfaceHeight;
   biomes[vertex]=selectedLocation==='bjorli'?bjorliLandClassAt(east,north):0;uvs[vertex*2]=u;uvs[vertex*2+1]=1-v;
   colors[c]=colors[c+1]=colors[c+2]=1;colors[c+3]=shoreAlpha;waterMask[vertex]=shoreAlpha;
  }const pause=yieldTerrainWork();if(pause)await pause;}
  for(let j=0;j<lod.segments;j++){for(let i=0;i<lod.segments;i++){const a=j*(lod.segments+1)+i,b=a+1,c=a+lod.segments+1,d=c+1;if(terrainTriangleVisible(waterMask,a,c,b)){indices[indexCount++]=a;indices[indexCount++]=c;indices[indexCount++]=b;}if(terrainTriangleVisible(waterMask,b,c,d)){indices[indexCount++]=b;indices[indexCount++]=c;indices[indexCount++]=d;}}const pause=yieldTerrainWork();if(pause)await pause;}
  if(streamBjorli&&alpineRock)shapeCliffs(positions,baseHeights,biomes,lod.segments,AIRPORT.elevationM);
  return {positions,uvs,colors,biomes,baseHeights,indices,indexCount};
}

// One stitching worker serves the chain. Snapshot its dependencies only
// after the previous job has committed. Imagery and grid builds stay parallel.
let terrainPublication=Promise.resolve();
async function updateImageryLod(lod,force,x,z,agl,preview=false){
 let releasePublication;
 if(lod.loading)return;
 const lat=AIRPORT.lat-z/111320;
 const lon=AIRPORT.lon+x/(111320*Math.cos(AIRPORT.lat*Math.PI/180));
 const center=tileXY(lat,lon,lod.zoom),anchorStep=Math.max(1,Math.floor(lod.count/4));
 // Re-anchor before the aircraft reaches a feathered edge. Flooring in
 // half-ring steps previously allowed only one tile of detailed imagery on
 // one side of the aircraft; rounding in quarter-ring steps keeps it inside
 // the sharp central region while still avoiding an update every tile.
 const focus=lod.name==='focus';
 const anchorX=lod.ix??Math.round(center.x/anchorStep)*anchorStep,anchorY=lod.iy??Math.round(center.y/anchorStep)*anchorStep;
 const key=`${lod.zoom}/${anchorX}/${anchorY}`;
 const waterKey=hydro?.footprint(lod.bounds);
 if(!force&&!lod.preview&&waterKey===lod.waterKey&&key===lod.key&&(!lod.fallbackTiles||performance.now()<lod.retryAt))return;
 const generation=motion.state.generation;
 const obsolete=()=>terrainStream&&!force&&!focus&&generation!==motion.state.generation;
 lod.loading=true;
 try{
  const startX=anchorX-lod.count/2,startY=anchorY-lod.count/2;
  terrainStream?.beginHeightUpdate(lod,startX,startY);
  let fallbackTiles=0;
  const fallbackKeys=new Set();
  const reuseCover=!!(terrainStream||moldeAvailability)&&!force&&!lod.preview;
  // A mask revision changes the terrain mesh, not the underlying photography.
  const samePhoto=reuseCover&&key===lod.key&&!lod.fallbackTiles&&lod.sourceCanvas&&lod.landCover&&lod.mesh?.material.map.image;
  const mosaic=reuseCover&&!samePhoto?terrainCover.shift(lod,startX,startY):null;
  const sourceCanvas=samePhoto?lod.sourceCanvas:mosaic?.source??document.createElement('canvas');
  if(!samePhoto&&!mosaic)sourceCanvas.width=sourceCanvas.height=lod.count*(preview?64:256);
  // These mosaics are read by land-cover sampling and copied when a ring
  // moves. GPU-backed 2D canvases force a large readback at each such copy.
  const context=sourceCanvas.getContext('2d',{willReadFrequently:true}),jobs=[],yieldTerrainWork=createWorkSlice();
  for(let y=0;!samePhoto&&y<lod.count;y++){for(let x=0;x<lod.count;x++){
   const tx=startX+x,ty=startY+y;
   if(mosaic?.reuse(x,y))continue;
   if(preview){
    const {col,row,left,top}=valleyCrop(tx,ty);
    jobs.push(async()=>{
     let drawing=false;
     try{
      await withTerrainImage(16,col,row,image=>{
       drawing=true;
       context.drawImage(image,left,top,64,64,x*64,y*64,64,64);
      });
     }catch(error){
      if(drawing||runtimeDisposed||error.name==='AbortError')throw error;
      // The z15 valley layer also covers this provisional near grid.
      return withParentImagery(context,withTerrainImage,18,tx,ty,x*64,y*64,64,3);
     }
    });
    continue;
   }
   // The interior of the previous mosaic contains the original tile pixels.
   // Reuse only complete unfeathered tiles so repeated moves never blur them.
   const oldX=tx-lod.startX,oldY=ty-lod.startY;
   const margin=reuseCover&&lod.sourceCanvas?0:1;
   if(!mosaic&&!force&&!lod.preview&&!lod.fallbackTiles&&lod.mesh&&oldX>=margin&&oldY>=margin&&oldX<lod.count-margin&&oldY<lod.count-margin){
    flightStalls.measure('terrain cached tile blit',()=>context.drawImage(lod.sourceCanvas||lod.mesh.material.map.image,oldX*256,oldY*256,256,256,x*256,y*256,256,256));
   }else{
    jobs.push(async()=>{
     let drawing=false;
     try{
      if(obsolete())return;
      await withTerrainImage(lod.zoom,tx,ty,image=>{
       drawing=true;
       flightStalls.measure('terrain decoded tile blit',()=>context.drawImage(image,x*256,y*256,256,256));
      });
     }catch(error){
      if(drawing||runtimeDisposed||focus||(!streamBjorli&&AIRPORT.lat<57))throw error;
      await withParentImagery(context,withTerrainImage,lod.zoom,tx,ty,x*256,y*256);
      fallbackKeys.add(tx+'/'+ty);fallbackTiles++;
     }
    });
   }
  }const pause=yieldTerrainWork();if(pause)await pause;}
  const lon0=tileLon(startX,lod.zoom),lon1=tileLon(startX+lod.count,lod.zoom),lat0=tileLat(startY,lod.zoom),lat1=tileLat(startY+lod.count,lod.zoom);
  let waterFootprint;
  // Keep the outgoing grid's topology intact until morph preparation finishes.
  const incoming=alpineDetail?{...lod}:lod;
  const surveys=siteTerrain.prepare(lon0,lon1,lat0,lat1,incoming);
  const elevation=Promise.all([surveys,ensureElevationTiles(lat0,lon0,lat1,lon1,lod.heightZoom),
   trollDetail?.ensure(lat0,lon0,lat1,lon1),alpineDetail?.ensure(incoming,lon0,lon1,lat0,lat1)]);
  async function prepareGrid(){
   await elevation;
   // On a bookmark jump start imagery immediately, but allow local water
   // masks to arrive before baking seven grids that would need replacing.
   while(!runtimeDisposed&&!obsolete()&&hydro?.waiting&&performance.now()<maskDeadline){
    await new Promise(requestAnimationFrame);
   }
   if(runtimeDisposed||obsolete())return;
   waterFootprint=hydro?.footprint({minX:(lon0-AIRPORT.lon)*111320*Math.cos(AIRPORT.lat*Math.PI/180),
    maxX:(lon1-AIRPORT.lon)*111320*Math.cos(AIRPORT.lat*Math.PI/180),minZ:(AIRPORT.lat-lat0)*111320,maxZ:(AIRPORT.lat-lat1)*111320});
   if(alpineDetail){
    const scale=111320*Math.cos(AIRPORT.lat*Math.PI/180);
    const bounds={minX:(lon0-AIRPORT.lon)*scale,maxX:(lon1-AIRPORT.lon)*scale,
     minZ:(AIRPORT.lat-lat0)*111320,maxZ:(AIRPORT.lat-lat1)*111320};
    incoming.segments=alpineSegments(incoming,bounds,(x,z)=>
     visualElevation(AIRPORT.lat-z/111320,AIRPORT.lon+x/scale,incoming,0,x,z));
   }
   return terrainGrid?.build({lod:incoming,lon0,lon1,lat0,lat1,heading:startHeading});
  }
  const [grid]=await Promise.all([
   prepareGrid(),
   runLimited(jobs,focus?2:tileLoader?(force?12:8):4),swissTerrain?.ensure(lat0,lon0,lat1,lon1,lod.heightZoom).catch(e=>console.warn('Swiss detail fallback',e))
  ]);
  if(runtimeDisposed||obsolete()){
   grid?.elevationNormals?.texture.dispose();
   if(!samePhoto)terrainCover.release(sourceCanvas);
   return;
  }
  if(swissTerrain)q('#game').dataset.elevation=`swiss-terrain-${swissTerrain.count}-tiles`;
  // Downsample the georeferenced mosaic once for CPU land-cover sampling.
  // This is enough to separate dark forest from water, snow, rock and fields.
  // The bounded source mosaic is retained for CPU-only tile reuse; the
  // feathered display canvas stays GPU-backed for fast texture upload.
  if(samePhoto)terrainCover.stats.photoReuses++;
  const imagery=samePhoto?null:await flightStalls.measure('terrain cover snapshot',()=>terrainCover.read(sourceCanvas,{fadeFraction:lod.fade,reduction:lod.zoom>=16?8:4},mosaic));
  if(profileWholeFrame)renderer.domElement.dataset.terrainCover=JSON.stringify(terrainCover.stats);
  const landCover=samePhoto?lod.landCover:{data:imagery.pixels,width:256,height:256,lon0,lon1,lat0,lat1};
  if(!terrainStream&&!moldeAvailability)lod.landCover=landCover;
  const canvas=samePhoto||flightStalls.measure('terrain imagery commit',()=>terrainCover.compose(imagery,mosaic));
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());
  {const pause=yieldTerrainWork();if(pause)await pause;}
  const {positions,uvs,colors,biomes,baseHeights,indices,indexCount}=grid||await buildImageryGrid(incoming,lon0,lon1,lat0,lat1,yieldTerrainWork);
  const nearbySites=await surveys;
  siteTerrain.apply(nearbySites,positions,baseHeights,lod.lift,hydro);
  const field=nearbySites.find(r=>r.id==='bjorli');
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.BufferAttribute(uvs,2));geometry.setAttribute('color',new THREE.BufferAttribute(colors,4));geometry.setAttribute('biome',new THREE.BufferAttribute(biomes,1));geometry.setIndex(new THREE.BufferAttribute(indices.subarray(0,indexCount),1));
  {const pause=yieldTerrainWork();if(pause)await pause;}
  const material=addTerrainAerialPerspective(new THREE.MeshStandardMaterial({map:texture,color:0xffffff,vertexColors:true,alphaTest:TERRAIN_WATER_ALPHA_TEST,alphaToCoverage:true,emissive:0x303433,emissiveMap:texture,emissiveIntensity:.085,roughness:.88,polygonOffset:true,...terrainDepth(lod.offset,crossCountry),...terrainStencil}),1.08,true);
  if(regionalWater&&lon0<11&&lon1>5&&lat0>61&&lat1<64&&new URLSearchParams(location.search).get('laketerrain')!=='0'){
   material.userData.lake=environment.lakeInterior;
  }
  if(field||regionalWater&&material.userData.lake){
   // Keep clipping, water and the runway in the departure frame. The
   // authored scan and apron masks are sampled in ENLB metres.
   material.userData.siteFrame=field?.frame??regionalWater.frame;
   material.userData.groundTextures=bjorliGroundTextures(renderer.materials.sceneryLoader,atmosphereTier===3);
   material.userData.forestRelief=forestRelief;
   material.userData.reliefEnabled=terrainReliefEnabled;
  }
  if(grid)geometry.userData.regularTerrainGrid=true;
  if(grid?.elevationNormals)material.userData.elevationNormals=grid.elevationNormals;
  else if(lod.normalSize){
   const cosLat=Math.cos(AIRPORT.lat*Math.PI/180),heading=startHeading;
   const bounds={minX:(lon0-AIRPORT.lon)*111320*cosLat,maxX:(lon1-AIRPORT.lon)*111320*cosLat,minZ:(AIRPORT.lat-lat0)*111320,maxZ:(AIRPORT.lat-lat1)*111320};
   material.userData.elevationNormals=await createElevationNormals({bounds,size:lod.normalSize,sample:(east,south)=>{
    const elevation=visualElevation(AIRPORT.lat-south/111320,AIRPORT.lon+east/(111320*cosLat),incoming,(bounds.maxX-bounds.minX)/incoming.segments,east,south);
    const along=east*Math.sin(heading)-south*Math.cos(heading),across=east*Math.cos(heading)+south*Math.sin(heading);
    const blend=clamp((90-Math.abs(across))/35,0,1)*clamp((AIRPORT.runwayM/2+90-Math.abs(along))/55,0,1);
    return terrainSurfaceHeight(elevation,THREE.MathUtils.lerp(elevation-AIRPORT.elevationM,0,blend),east,south,lod.heightZoom);
   }});
  }
  if(cinematicBjorli&&material.userData.elevationNormals){
   material.userData.elevationNormals.texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  }
  let mesh=new THREE.Mesh(geometry,material);mesh.receiveShadow=true;mesh.renderOrder=-lod.zoom;
  if(terrainStream){
   mesh.userData.terrainVertices=vertexStats;
   if(ringOffsets&&lod.zoom>12)mesh.userData.terrainRingOffsets=ringOffsets;
   texture.userData.terrainAtlas={x:startX,y:startY,fade:lod.fade,allDirty:preview||fallbackTiles>0};
  }
  if(terrainStream&&!focus){
   const previous=terrainPublication;
   terrainPublication=new Promise(resolve=>{releasePublication=resolve;});
   await previous;
  }
  mesh.visible=(force?agl:Math.max(0,worldPosition.y-terrainAtWorld(worldPosition.x,worldPosition.z)))<=lod.maxAgl;
  const prepared={...incoming,mesh,key,bounds:{minX:Math.min(positions[0],positions[incoming.segments*3]),maxX:Math.max(positions[0],positions[incoming.segments*3]),minZ:Math.min(positions[2],positions[positions.length-1]),maxZ:Math.max(positions[2],positions[positions.length-1])},baseHeights};
  // The old complete tile stays visible while the worker stitches heights and
  // computes normals/bounds. A changed parent invalidates and retries the job.
  const resident=terrainStream&&canRetainTerrain(lod,incoming,mesh,constantShoreAlpha)?lod.mesh:null;
  const discard=()=>{geometry.dispose();material.userData.elevationNormals?.texture.dispose();material.dispose();texture.dispose();};
  const chain=focus?[lod,lod.parent]:imageryLods;
  if(runtimeDisposed||obsolete()){discard();if(!samePhoto)terrainCover.release(sourceCanvas);return;}
  try{
   const published=await morphTerrain.prepare(prepared,chain,resident?.geometry,
    terrainStream?()=>renderer.frameBudget.terrain(lod.zoom,force):null,obsolete);
   if(published===false){discard();if(!samePhoto)terrainCover.release(sourceCanvas);return;}
  }catch(error){discard();throw error;}
  if(profileWholeFrame)renderer.domElement.dataset.terrainPreparation=JSON.stringify(morphTerrain.stats);
  if(runtimeDisposed){discard();return;}
  if(resident){
   // Publish the new image, slopes, CPU heights and GPU indices together.
   // The resident's immutable colour, UV and index buffers stay attached.
   const old=resident.material,atlas=old.map;
   if(!samePhoto){atlas.image=canvas;atlas.userData.terrainAtlas=texture.userData.terrainAtlas;atlas.needsUpdate=true;}
   if(old.userData.elevationNormals){
    const slope=old.userData.elevationNormals,updated=material.userData.elevationNormals;
    slope.bounds=updated.bounds;slope.texture.image.data=updated.texture.image.data;slope.texture.needsUpdate=true;
   }
   resident.visible=mesh.visible;mesh=resident;vertexStats.retained++;discard();
  }else if(lod.mesh){terrainRoot.remove(lod.mesh);lod.mesh.geometry.dispose();lod.mesh.material.map.dispose();lod.mesh.material.userData.elevationNormals?.texture.dispose();lod.mesh.material.dispose()}
  if(streamBjorli)transitions.start(lod,mesh,prepared.bounds,chain,force);
  lod.segments=incoming.segments;lod.bounds=prepared.bounds;lod.baseHeights=prepared.baseHeights;
  if(!focus)renderer.sky.ridge?.setTerrain(lod);
  if(lod.name==='middle'||lod.name==='outer'||(streamBjorli&&lod.zoom===15&&!imageryLods.some(r=>r.zoom===14&&r.mesh))){
   const {minX,minZ,maxX,maxZ}=lod.bounds;
   forestColour.set(lod.name==='middle'?0:1,mesh.material.map,minX,minZ,maxX-minX,maxZ-minZ);
  }
  if(!samePhoto&&lod.sourceCanvas)terrainCover.release(lod.sourceCanvas);
  if(!resident)enableTerrainVisibility(mesh,lod.segments,camera,isMe&&!!renderer.lakeMirror);
  if(terrainStream||moldeAvailability){
   // Keep the previous land-cover sample until its replacement mesh is ready.
   lod.landCover=landCover;lod.preview=preview;lod.fallbackKeys=fallbackKeys;lod.fallbackTiles=fallbackTiles;lod.retryAt=performance.now()+30000;
  }
  lod.sourceCanvas=sourceCanvas;lod.mesh=mesh;lod.key=key;lod.waterKey=waterFootprint;lod.startX=startX;lod.startY=startY;if(!resident)terrainRoot.add(mesh);
  if(cityRoofLayers&&(lod.name==='city'||lod.name==='near'))cityRoofLayers.set(lod.name==='city'?0:1,mesh.material.map,lod.bounds);
  mesh.visible=(force?agl:Math.max(0,worldPosition.y-terrainAtWorld(worldPosition.x,worldPosition.z)))<=lod.maxAgl;
  if(focus)return;
  // Do not wait for the remaining imagery downloads to stitch this new mesh.
  updateTerrainGeomorphing();updateTerrainClipmapHoles();
 }catch(e){if(!runtimeDisposed)console.warn(`${lod.name} terrain imagery unavailable`,e)}finally{
  releasePublication?.();
  terrainStream?.endHeightUpdate(lod);lod.loading=false;
  if(obsolete()){lod.lastCheck=0;nextLodCheck=0;}
 }
}
setSetupStage('terrain',.03,'LOADING TERRAIN AND SCENERY');
let regionalTerrain=null,lxRelief=null;
const useRegionalAir=new URLSearchParams(location.search).get('m28')!=='0';
const regionalAirReady=bjorliTerrain&&(useRegionalAir||isMe)
 ?loadAirSurface(bjorliTerrain).then(surface=>{
  if(useRegionalAir){regionalTerrain=surface;canvas.dataset.airSurface='nhm100-worldcover';}
  if(isMe)lxRelief=lxTerrain(surface.regionalGrid,alpineDetail);
 })
  .catch(error=>{canvas.dataset.airSurface='fallback';console.warn('Regional air surface unavailable',error);})
 :null;
const departureTerrain=(norwayTerrain?norwayTerrain.init().then(()=>norwayTerrain.ensure(0,0)).then(()=>{canvas.dataset.elevation='kartverket-nhm-10m+1m';}).catch(error=>{console.warn('Kartverket terrain unavailable; retaining Mapzen',error);canvas.dataset.elevation='mapzen-fallback';}):selectedLocation==='bjorli'?loadBjorliDtm10().then(async()=>{canvas.dataset.elevation='kartverket-dtm10';try{await loadBjorliDtm1();canvas.dataset.elevation='kartverket-dtm1-patch+dtm10';}catch(error){console.warn('DTM1 patch unavailable; retaining DTM10',error);}}).catch(error=>{
 if(!streamBjorli)throw error;
 console.warn('Local Bjorli heights unavailable, using Terrarium',error);canvas.dataset.elevation='mapzen-fallback';
}):Promise.resolve()).then(()=>townArrival?loadAndalsnesDtm():undefined).then(async()=>{await regionalAirReady;return loadTerrain();}).catch(e=>{if(runtimeDisposed)return;console.error(e);launchSceneryLimited=true;setSetupStage('terrain',1,'TERRAIN FALLBACK READY')});

const aircraft=new THREE.Group();scene.add(aircraft);
const groundShadow=isMe?createMeGroundShadow(scene,siteFrame(AIRPORT,scenerySites.bjorli)):null;
// Legacy CPU asset builders accept an optional reflection texture. Babylon
// supplies the outdoor illumination and transparent surface materials.
const aircraftReflectionTarget={texture:null};
const cockpitReflectionCamera=new THREE.Object3D();

let ask21AoPass=null,ask21AoEnabled=true;
const canopyWorldToAircraft=new THREE.Matrix3();
const aircraftCanopyMaterials=[];
// Retired experimental interior reflection pipeline. Old diagnostic URLs must
// not enable it or freeze normal flight.
const canopyReflectionsEnabled=false;
// Isolated cockpit QA freezes dynamics without the cloud inspector's camera
// override. Normal gameplay never enters this path.
let canopyInspectionPaused=new URLSearchParams(location.search).has('cloudinspect')||new URLSearchParams(location.search).has('cockpitinspect')||(canopyReflectionsEnabled&&new URLSearchParams(location.search).has('canopy'));
if(canopyReflectionsEnabled&&canopyInspectionPaused){
 const controls=document.createElement('div');controls.style.cssText='position:fixed;right:16px;bottom:16px;z-index:1000;background:#17242ee8;color:white;padding:12px;border-radius:8px;font:13px sans-serif;display:flex;gap:12px;align-items:center';
 controls.innerHTML='<label>Canopy <select aria-label="Canopy diagnostic"><option value="0">Acrylic</option><option value="1">Mirror</option><option value="2">Coverage</option><option value="4">Glass off</option></select></label><label><input type="checkbox" checked> Freeze flight</label>';
 const select=controls.querySelector('select');select.value=String(({mirror:1,coverage:2,off:4})[new URLSearchParams(location.search).get('canopy')]??0);
 select.onchange=()=>{for(const material of aircraftCanopyMaterials)material.uniforms.uDiagnostic.value=Number(select.value)};
 controls.querySelector('input').onchange=event=>canopyInspectionPaused=event.target.checked;
 for(const name of ['pointerdown','pointerup','wheel','keydown'])controls.addEventListener(name,event=>event.stopPropagation());document.body.append(controls);
}
const cockpitInstrumentGlassMaterial=new THREE.MeshPhysicalMaterial({color:0xdce9ee,transparent:true,opacity:.082,depthWrite:false,depthTest:true,side:THREE.DoubleSide,roughness:.075,metalness:0,ior:1.49,clearcoat:1,clearcoatRoughness:.035,specularIntensity:.92,specularColor:0xffffff,envMap:aircraftReflectionTarget.texture,envMapIntensity:1.08,alphaToCoverage:false});cockpitInstrumentGlassMaterial.forceSinglePass=true;
if(AIRCRAFT.name==='ASK 21'||isAS33||['discus2b','discus2c','arcus'].includes(selectedAircraft)){
 // Dark diffuse contribution prevents a milky veil while the physical
 // specular/clearcoat lobes supply visible sky and sun reflections.
 cockpitInstrumentGlassMaterial.color.setHex(0x050708);
 cockpitInstrumentGlassMaterial.opacity=.1;
 cockpitInstrumentGlassMaterial.envMapIntensity=.35;
 cockpitInstrumentGlassMaterial.clearcoat=.45;
 cockpitInstrumentGlassMaterial.roughness=.045;
 cockpitInstrumentGlassMaterial.userData.clearInstrumentLens=true;
}
else cockpitInstrumentGlassMaterial.alphaToCoverage=true;
const cockpitCompassGlassMaterial=cockpitInstrumentGlassMaterial.clone();cockpitCompassGlassMaterial.opacity=.072;cockpitCompassGlassMaterial.roughness=.095;cockpitCompassGlassMaterial.clearcoatRoughness=.07;cockpitCompassGlassMaterial.envMapIntensity=.72;cockpitCompassGlassMaterial.forceSinglePass=true;
let wingtipView=false;
let pilotMeshes=[],cockpitOccluders=[],cockpitReflectionExclusions=[],cockpitReflectionMeshes=[],canopyInnerMeshes=[],canopyOuterMeshes=[],glassMesh=null,aircraftVisualModel=null,cockpitView=false,cockpitOffset=new THREE.Vector3(0,1,2.12);const controlSurfaces={aileronLeft:null,aileronRight:null,elevator:null,rudder:null,airbrakeLeft:null,airbrakeRight:null};const cockpitControls={stick:null};const landingGear={doorLeft:null,doorRight:null,wheel:null};const cockpit3d={compassCard:null,asiNeedle:null,altHundreds:null,altThousands:null,varioNeedle:null,varioMc:null,s3Needle:null};let gearCommand=(AIRCRAFT.initialGear??(AIRCRAFT.name==='LS8'?0:1)),gearPosition=gearCommand;
let cockpitTransponderTexture=null,cockpitTransponderFlightLevel=-1;
const cockpitDisplayTextures={s3:null,radio:null},cockpitDisplayState={s3:''};
let woolThreadVisual=null;
const cockpitString=createYawStringResponse(1.23,.15,.285);
let compassDampedRoll=null,compassDampedPitch=null,compassDampedHeading=null;
let soaringComputer=null;
function makeCockpitDisplayTexture(width=512,height=512){const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.flipY=false;texture.minFilter=THREE.LinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;texture.anisotropy=renderer.capabilities.getMaxAnisotropy();return texture}
function drawLs8S3(te,mc,average=0){const texture=cockpitDisplayTextures.s3;if(!texture)return;const key=`${te.toFixed(1)}/${mc.toFixed(1)}/${average.toFixed(1)}`;if(key===cockpitDisplayState.s3)return;cockpitDisplayState.s3=key;const c=texture.image,x=c.getContext('2d');x.fillStyle='#a1b7a6';x.fillRect(0,0,c.width,c.height);x.fillStyle='#17241d';x.textAlign='left';x.font='42px Arial';x.fillText('TE',30,58);x.textAlign='center';x.font='112px "DM Mono", monospace';x.fillText(`${te>=0?'+':''}${te.toFixed(1)}`,c.width*.52,c.height*.57);x.textAlign='right';x.font='34px Arial';x.fillText('m/s',c.width-24,c.height*.68);x.textAlign='left';x.font='36px Arial';x.fillText('MC',30,c.height-35);x.textAlign='right';x.font='48px "DM Mono", monospace';x.fillText(mc.toFixed(1),c.width-28,c.height-31);x.textAlign='right';x.font='26px Arial';x.fillText(`AVG ${average>=0?'+':''}${average.toFixed(1)}`,c.width-24,56);texture.needsUpdate=true}
function drawLs8Radio(){const texture=cockpitDisplayTextures.radio;if(!texture)return;const c=texture.image,x=c.getContext('2d');x.fillStyle='#a1d2cd';x.fillRect(0,0,c.width,c.height);x.fillStyle='#101b19';x.textAlign='left';x.font='32px Arial';x.fillText('COM',22,54);x.textAlign='center';x.font='82px "DM Mono", monospace';x.fillText('123.500',c.width*.52,c.height*.48);x.font='48px "DM Mono", monospace';x.fillText('123.500',c.width*.52,c.height*.82);texture.needsUpdate=true}
function addLs8SoaringComputer(model){
 const width=.066,height=.04,depth=.011,display=document.createElement('canvas');display.width=960;display.height=600;
 const mapRaster=document.createElement('canvas');mapRaster.width=168;mapRaster.height=67;const mapContext=mapRaster.getContext('2d'),mapImage=mapContext.createImageData(mapRaster.width,mapRaster.height),mapElevations=new Float32Array(mapRaster.width*mapRaster.height),mapWater=new Uint8Array(mapRaster.width*mapRaster.height);
 const texture=new THREE.CanvasTexture(display);texture.colorSpace=THREE.SRGBColorSpace;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
 const group=new THREE.Group();group.name='FLIGHTLINE_SOARING_COMPUTER';group.position.set(-.085,.025,-1.028);
 cockpitReflectionExclusions.push(group);
 const housingMaterial=new THREE.MeshPhysicalMaterial({color:0x171d20,roughness:.68,metalness:.06,clearcoat:.18,clearcoatRoughness:.42,envMap:aircraftReflectionTarget.texture,envMapIntensity:.28});
 const housing=new THREE.Mesh(new THREE.BoxGeometry(width+.009,height+.009,depth),housingMaterial);housing.name='LS8_SoaringComputer_Housing';housing.castShadow=true;housing.receiveShadow=true;group.add(housing);
 const screenMaterial=new THREE.MeshBasicMaterial({map:texture,toneMapped:false,depthTest:true,depthWrite:true});const screen=new THREE.Mesh(new THREE.PlaneGeometry(width,height),screenMaterial);screen.position.z=depth*.505+.00025;group.add(screen);
 const buttonMaterial=new THREE.MeshStandardMaterial({color:0x2b3438,roughness:.78,metalness:.04});for(let index=0;index<3;index++){const button=new THREE.Mesh(new THREE.CylinderGeometry(.0021,.0021,.0014,16),buttonMaterial);button.rotation.x=Math.PI/2;button.position.set((index-1)*.007,-height*.5-.003,depth*.54);group.add(button)}
 model.add(group);soaringComputer={group,display,context:display.getContext('2d'),mapRaster,mapContext,mapImage,mapElevations,mapWater,texture,materials:[housingMaterial,screenMaterial,buttonMaterial],pickWidth:width+.018,pickHeight:height+.018,lastUpdate:-Infinity};
}
function updateLs8SoaringComputer(speedKts,headingDeg){
 if(!soaringComputer)return;const now=performance.now();if(now-soaringComputer.lastUpdate<180)return;soaringComputer.lastUpdate=now;
 const {display:c,context:g,mapRaster,mapContext,mapImage,mapElevations,mapWater}=soaringComputer,scaleX=c.width/640,scaleY=c.height/400,w=640,h=400,mapTop=52,mapBottom=300,mapLeft=8,mapRight=w-8,mapWidth=mapRight-mapLeft,mapHeight=mapBottom-mapTop,range=8500,heading=THREE.MathUtils.degToRad(headingDeg),cosHeading=Math.cos(heading),sinHeading=Math.sin(heading);
 g.setTransform(scaleX,0,0,scaleY,0,0);g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
 g.fillStyle='#0b171b';g.fillRect(0,0,w,h);g.fillStyle='#d9eee5';g.font='700 25px "DM Mono", monospace';g.textBaseline='middle';g.textAlign='left';g.fillText('RidgeWings NAV',16,27);g.textAlign='right';g.fillStyle='#7fd5d3';g.fillText(`${String(Math.round(headingDeg)%360).padStart(3,'0')}°`,w-16,27);
 const columns=mapRaster.width,rows=mapRaster.height,cellWorldX=range*2/columns,cellWorldY=range*2/rows;
 for(let row=0;row<rows;row++)for(let column=0;column<columns;column++){
  const index=row*columns+column,right=((column+.5)/columns-.5)*range*2,forward=(.5-(row+.5)/rows)*range*2,east=right*cosHeading+forward*sinHeading,north=-right*sinHeading+forward*cosHeading,x=worldPosition.x+east,z=worldPosition.z-north,elevation=terrainAtWorld(x,z),absoluteElevation=elevation+AIRPORT.elevationM;mapElevations[index]=absoluteElevation;mapWater[index]=isMappedWater(absoluteElevation,x,z)?1:0
 }
 const pixels=mapImage.data;
 for(let row=0;row<rows;row++)for(let column=0;column<columns;column++){
  const index=row*columns+column,pixel=index*4,elevation=mapElevations[index];
  if(mapWater[index]){const waterLight=.92+row/rows*.08;pixels[pixel]=Math.round(24*waterLight);pixels[pixel+1]=Math.round(75*waterLight);pixels[pixel+2]=Math.round(94*waterLight)}else{
   const left=mapElevations[row*columns+Math.max(0,column-1)],right=mapElevations[row*columns+Math.min(columns-1,column+1)],up=mapElevations[Math.max(0,row-1)*columns+column],down=mapElevations[Math.min(rows-1,row+1)*columns+column],slopeX=(right-left)/(cellWorldX*2),slopeY=(down-up)/(cellWorldY*2),relief=clamp(.91-slopeX*.34+slopeY*.22,.62,1.2),altitude=clamp((elevation-(AIRPORT.elevationM+80))/1550,0,1),rock=clamp((altitude-.54)/.36,0,1),snow=clamp((altitude-.86)/.14,0,1),baseR=THREE.MathUtils.lerp(49,91,rock),baseG=THREE.MathUtils.lerp(82,91,rock),baseB=THREE.MathUtils.lerp(55,83,rock);pixels[pixel]=Math.round(THREE.MathUtils.lerp(baseR*relief,190,snow));pixels[pixel+1]=Math.round(THREE.MathUtils.lerp(baseG*relief,197,snow));pixels[pixel+2]=Math.round(THREE.MathUtils.lerp(baseB*relief,193,snow))
  }pixels[pixel+3]=255
 }
 mapContext.putImageData(mapImage,0,0);g.drawImage(mapRaster,mapLeft,mapTop,mapWidth,mapHeight);
 const project=(x,z)=>{const east=x-worldPosition.x,north=-(z-worldPosition.z),right=east*cosHeading-north*sinHeading,forward=east*sinHeading+north*cosHeading;return[mapLeft+mapWidth*.5+right/range*mapWidth*.5,mapTop+mapHeight*.5-forward/range*mapHeight*.5]};
 g.save();g.beginPath();g.rect(mapLeft,mapTop,mapWidth,mapHeight);g.clip();g.strokeStyle='rgba(255,190,68,.82)';g.lineWidth=5;g.beginPath();activeTask.points.forEach((point,index)=>{const [x,y]=project(point.x,point.z);index?g.lineTo(x,y):g.moveTo(x,y)});g.stroke();
 const point=activeTask.points[Math.min(taskIndex,activeTask.points.length-1)],waypoint=project(point.x,point.z);g.strokeStyle='#ffd36f';g.lineWidth=4;g.beginPath();g.arc(waypoint[0],waypoint[1],12,0,Math.PI*2);g.stroke();g.fillStyle='#fff3b0';g.beginPath();g.arc(waypoint[0],waypoint[1],4,0,Math.PI*2);g.fill();
 g.translate(mapLeft+mapWidth*.5,mapTop+mapHeight*.5);g.fillStyle='#ffffff';g.strokeStyle='#071014';g.lineWidth=3;g.beginPath();g.moveTo(0,-15);g.lineTo(10,12);g.lineTo(0,7);g.lineTo(-10,12);g.closePath();g.fill();g.stroke();g.restore();
 g.strokeStyle='#6c8d91';g.lineWidth=2;g.strokeRect(mapLeft+.5,mapTop+.5,mapWidth-1,mapHeight-1);
 const dx=point.x-worldPosition.x,dz=point.z-worldPosition.z,distance=Math.hypot(dx,dz),bearing=(THREE.MathUtils.radToDeg(Math.atan2(dx,-dz))+360)%360,arrivalM=Math.round(worldPosition.y-terrainAtWorld(point.x,point.z)-distance/50);
 g.fillStyle='#d9eee5';g.font='700 25px "DM Mono", monospace';g.textAlign='left';g.fillText(taskActive?point.name.slice(0,19):'FREE FLIGHT',14,326);g.font='22px "DM Mono", monospace';g.fillStyle='#8fb5b4';g.fillText(`GS ${Math.round(speedKts)}KT`,14,370);g.textAlign='center';g.fillText(`BRG ${String(Math.round(bearing)%360).padStart(3,'0')}°`,w*.5,370);g.textAlign='right';g.fillStyle=arrivalM>=0?'#8fe28d':'#ff9b75';g.fillText(`ARR ${arrivalM>=0?'+':''}${arrivalM}M`,w-14,370);soaringComputer.texture.needsUpdate=true;syncSoaringComputerPopout();
}
function addLs8WoolThread(model){
 // FlightGear places the attachment at (-1.23, 0, .15). The LS8 canopy
 // measurement puts its outer skin at z=.15194 there, so the pad is lifted
 // another 1.1 mm to remain unambiguously outside the transparent shell.
 woolThreadVisual?.dispose();woolThreadVisual=createYawStringVisual();woolThreadVisual.group.position.set(0,.15305,-1.23);model.add(woolThreadVisual.group);document.body.classList.add('external-yaw-string');
}
function updateYawStrings(dt){
 const input=yawStringAirflow(get,dt);
 if(as33Visual){as33Visual.yawString.update(input);return;}
 if(arcusVisual){arcusVisual.yawStrings.update(input);return;}
 if(discusVisual?.yawString){discusVisual.yawString.update(input);return;}
 cockpitString.update(input);
 if(woolThreadVisual){
  woolThreadVisual.update((t,target)=>{
   const x=-cockpitString.leftAt(t),aft=cockpitString.aftAt(t);
   return target.set(x,.285*aft-2.55*x*x+.0009,aft);
  });
 }
 cockpitUi.slip.style.transform=`rotate(${Math.atan2(cockpitString.lateral,cockpitString.aftAt(1))*180/Math.PI}deg)`;
}
function bindLs8FlightGearAvionics(model){
 cockpitDisplayTextures.s3=makeCockpitDisplayTexture(640,456);cockpitDisplayTextures.radio=makeCockpitDisplayTexture(768,432);cockpitTransponderTexture=makeCockpitDisplayTexture(768,432);
 const findMesh=fragment=>{let result=null;model.traverse(part=>{if(!result&&part.isMesh&&part.name.toLowerCase().includes(fragment))result=part});return result};
 const bind=(mesh,texture)=>{if(!mesh)return false;mesh.material=new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide,toneMapped:false,depthTest:true,depthWrite:true});mesh.renderOrder=1;return true};
 bind(findMesh('fgi_s3_s3display'),cockpitDisplayTextures.s3);bind(findMesh('fgi_ar6201_ar6201display'),cockpitDisplayTextures.radio);bind(findMesh('fgi_bxp6401_bxp6401display'),cockpitTransponderTexture);
 cockpitDisplayState.s3='';cockpitTransponderFlightLevel=40;drawLs8S3(0,macCready);drawLs8Radio();drawLs8TransponderFace(cockpitTransponderFlightLevel);
 for(const unit of [cockpitUi.flarmUnit,cockpitUi.s3Unit,cockpitUi.radioUnit,cockpitUi.transponderUnit])if(unit)unit.style.display='none';
}
function drawLs8TransponderFace(flightLevel){
 const texture=cockpitTransponderTexture;if(!texture)return;const context=texture.image.getContext('2d'),size=texture.image.width;
 context.clearRect(0,0,texture.image.width,texture.image.height);context.fillStyle='#a1d2cd';context.fillRect(0,0,texture.image.width,texture.image.height);
 context.fillStyle='#101b19';context.textAlign='left';context.font='42px Arial';context.fillText('ALT',24,58);context.textAlign='center';context.font='112px "DM Mono",monospace';context.fillText('7000',texture.image.width*.5,texture.image.height*.58);context.font='48px "DM Mono",monospace';context.fillText(`FL ${String(flightLevel).padStart(3,'0')}`,texture.image.width*.5,texture.image.height*.88);texture.needsUpdate=true;
}
function buildFallbackSailplane(){
 const white=new THREE.MeshPhysicalMaterial({color:0xf5f6f2,roughness:.25,metalness:0,ior:1.46,clearcoat:.76,clearcoatRoughness:.18,specularIntensity:.9,specularColor:0xffffff,envMapIntensity:1.12}),dark=new THREE.MeshStandardMaterial({color:0x132a3b,roughness:.28,metalness:.05}),red=new THREE.MeshStandardMaterial({color:0xc93b2d,roughness:.4});
 const add=(geometry,material,x,y,z,rx=0,ry=0,rz=0)=>{let mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.rotation.set(rx,ry,rz);mesh.castShadow=false;mesh.receiveShadow=true;aircraft.add(mesh);return mesh};
 add(new THREE.CapsuleGeometry(.34,5.8,10,20),white,0,0,0,Math.PI/2);
 add(new THREE.SphereGeometry(.38,20,12),dark,0,.31,1.15,0,0,0).scale.set(.82,.52,2.2);
 add(new THREE.BoxGeometry(17.2,.12,1.02),white,0,.12,.35);
 add(new THREE.BoxGeometry(17.0,.025,.22),red,0,.19,.15);
 add(new THREE.BoxGeometry(3.6,.09,.64),white,0,.2,-3.05);
 add(new THREE.BoxGeometry(.1,1.12,1.45),white,0,.56,-3.02,0,0,-.08);
 add(new THREE.TorusGeometry(.23,.075,10,20),dark,0,-.38,-.25,Math.PI/2);
}
const waterBallast=createBallastSystem({scene,aircraft,canvas,enabled:AIRCRAFT.name==='LS8'||selectedAircraft==='discus2c',keyboard:selectedAircraft!=='discus2c',get,set,getFlex:()=>aircraftWingFlex?.state,sunlight:environment.sunlight});
// World-aligned skylight keeps exterior shading consistent while orbiting.
// Layer 1 avoids changing terrain exposure or adding a world shadow pass.
const aircraftSkyDirection=new THREE.Vector3();
const aircraftFill=new THREE.DirectionalLight(0xe6f4fb,.085);aircraftFill.layers.set(1);aircraftFill.target.layers.set(1);scene.add(aircraftFill);scene.add(aircraftFill.target);
// A weak, warm upward bounce keeps the lower fuselage readable without
// flattening the sun-facing wing or adding another shadow map.
const aircraftGroundBounce=new THREE.DirectionalLight(0xb9b39d,.021);aircraftGroundBounce.layers.set(1);aircraftGroundBounce.target.layers.set(1);scene.add(aircraftGroundBounce);scene.add(aircraftGroundBounce.target);
// The world sun's broad terrain shadow map deliberately excludes the aircraft.
// A compact layer-1 shadow camera gives the sailplane accurate self-shadowing
// without projecting an enormous glider silhouette across the landscape.
const aircraftSun=new THREE.DirectionalLight(0xfff9ec,1.9);aircraftSun.userData.foregroundShadowLight=true;aircraftSun.layers.set(1);aircraftSun.target.layers.set(1);aircraftSun.castShadow=true;aircraftSun.shadow.mapSize.set(2048,2048);aircraftSun.shadow.camera.layers.set(1);aircraftSun.shadow.camera.left=-10;aircraftSun.shadow.camera.right=10;aircraftSun.shadow.camera.top=6.5;aircraftSun.shadow.camera.bottom=-6.5;aircraftSun.shadow.camera.near=.5;aircraftSun.shadow.camera.far=80;aircraftSun.shadow.bias=-.00012;aircraftSun.shadow.normalBias=.004;aircraftSun.shadow.radius=2;aircraftSun.shadow.intensity=.95;scene.add(aircraftSun);scene.add(aircraftSun.target);
const aircraftAmbient=new THREE.HemisphereLight(0xc6dce6,0x615d52,.034);aircraftAmbient.layers.set(1);scene.add(aircraftAmbient);
// The physical exterior canopy lives in the post-opaque glass layer. It must
// still see the actual aircraft sun for view-dependent specular highlights.
aircraftSun.layers.enable(2);
// The acrylic canopy exposes the cockpit to a broad sky dome. This low-level
// layer-1 fill approximates that diffuse IBL contribution and prevents the
// forward-facing panel from collapsing even when neither directional light
// happens to face it. It is disabled outside the pilot view.
const cockpitDiffuseFill=new THREE.AmbientLight(0xd9ddd8,0);cockpitDiffuseFill.layers.set(1);scene.add(cockpitDiffuseFill);
let cockpitDepthTrial=true;
const cockpitDepthButton=document.createElement('button');cockpitDepthButton.dataset.developerUi='true';
cockpitDepthButton.textContent='Cockpit depth: ON';cockpitDepthButton.setAttribute('aria-pressed','true');
cockpitDepthButton.style.cssText='display:none;position:fixed;left:12px;bottom:108px;z-index:30;padding:9px 14px;border:1px solid #8cabb5;border-radius:20px;background:#163744;color:white;cursor:pointer';
cockpitDepthButton.onclick=()=>{cockpitDepthTrial=!cockpitDepthTrial;cockpitDepthButton.textContent=`Cockpit depth: ${cockpitDepthTrial?'ON':'OFF'}`;cockpitDepthButton.setAttribute('aria-pressed',String(cockpitDepthTrial));cockpitDepthButton.blur();};
document.body.append(cockpitDepthButton);

const ask21AoButton=document.createElement('button');ask21AoButton.dataset.developerUi='true';
ask21AoButton.style.cssText=cockpitDepthButton.style.cssText.replace('bottom:108px','bottom:192px');
ask21AoButton.textContent='Cockpit contact AO: ON';ask21AoButton.setAttribute('aria-pressed','true');
ask21AoButton.onclick=()=>{ask21AoEnabled=!ask21AoEnabled;ask21AoButton.textContent=`Cockpit contact AO: ${ask21AoEnabled?'ON':'OFF'}`;ask21AoButton.setAttribute('aria-pressed',String(ask21AoEnabled));ask21AoButton.blur();};
document.body.append(ask21AoButton);
addEventListener('pagehide',()=>{ask21AoPass?.dispose();ask21AoButton.remove();},{once:true});
if(import.meta.hot)import.meta.hot.dispose(()=>{ask21AoPass?.dispose();ask21AoButton.remove();});

addEventListener('pagehide',()=>cockpitDepthButton.remove(),{once:true});
if(import.meta.hot)import.meta.hot.dispose(()=>cockpitDepthButton.remove());
// A directional canopy fill replaces part of the old uniform ambient term.
// It preserves panel readability in shade while allowing bezels, controls and
// the glareshield to retain modelling from their surface normals and baked AO.
const cockpitSkyFill=new THREE.DirectionalLight(0xd7e8ed,0);cockpitSkyFill.layers.set(1);cockpitSkyFill.target.layers.set(1);scene.add(cockpitSkyFill);scene.add(cockpitSkyFill.target);
// Resolve millimetre-scale knob/bezel shadows from the diffuse canopy lobe.
// Keep this extra map local to the imported Discus; exterior rendering skips it.
if(selectedAircraft==='discus2c'||isMe){
 cockpitSkyFill.userData.foregroundShadowLight=true;
 cockpitSkyFill.shadow.mapSize.set(2048,2048);
 Object.assign(cockpitSkyFill.shadow.camera,{left:-1.05,right:1.05,top:1.05,bottom:-1.05,near:5,far:11});
 cockpitSkyFill.shadow.camera.layers.set(1);cockpitSkyFill.shadow.camera.updateProjectionMatrix();
 cockpitSkyFill.shadow.bias=-.000015;cockpitSkyFill.shadow.normalBias=.00025;
 cockpitSkyFill.shadow.radius=2;cockpitSkyFill.shadow.intensity=.72;
}
if(as33PanelLighting)configureAS33MePanelShadow(cockpitSkyFill);
const meNeutral=new THREE.Color();
// Other cockpit profiles still use a local canopy light. The AS 33 Me
// routes this return through its shadowed skylight instead.
const cockpitCanopyBounce=new THREE.PointLight(0xd7e8ed,0,3,2);
renderer.aircraftLights={panelLighting:as33PanelLighting,weatherDirect:1,sky:cockpitSkyFill,bounce:cockpitCanopyBounce,ambient:aircraftAmbient,
 diffuse:cockpitDiffuseFill,fill:aircraftFill,ground:aircraftGroundBounce,sun:aircraftSun};
cockpitCanopyBounce.layers.set(1);scene.add(cockpitCanopyBounce);
// Layer 3 is a deliberately sparse reflection set. It contains only the
// coaming/front panel and canopy rails, avoiding the pale seat tub and legible
// instruments that produced implausible blocks in the canopy.
for(const light of [aircraftFill,aircraftGroundBounce,aircraftSun,aircraftAmbient,cockpitDiffuseFill,cockpitSkyFill,cockpitCanopyBounce])light.layers.enable(3);
let aircraftShadowCockpitMode=null;
function updateAircraftShadowFrustum(){
 const closeAS33=cockpitView && isAS33;
 const mode=`${cockpitView}:${!!arcusVisual}:${closeAS33}`;if(aircraftShadowCockpitMode===mode)return;aircraftShadowCockpitMode=mode;
 // Thin canopy rails and instrument bezels were sub-texel in the full 20 m
 // chase-view shadow map. A tightly framed pilot-view map resolves their soft
 // contact shadows without increasing the map allocation.
 const shadowCamera=aircraftSun.shadow.camera,horizontal=cockpitView?1.1:arcusVisual?11:10,vertical=cockpitView?1.05:arcusVisual?11:6.5;
 // The full-span Arcus map covers 22 m at 2048px. A two-texel-scale exterior
 // normal offset suppresses grazing-sun wing acne; cockpit precision and the
 // existing baked short-range root contacts remain separate.
 // The light sits 36 m from the eye. Keep the AS 33 hull and wing roots
 // in the light volume while reducing depth bias at belt and rail contacts.
 shadowCamera.near=cockpitView&&(selectedAircraft==='discus2c'||isMe)?30:closeAS33?25:.5;
 shadowCamera.far=cockpitView&&(selectedAircraft==='discus2c'||isMe)?42:closeAS33?47:80;
 shadowCamera.left=-horizontal;shadowCamera.right=horizontal;shadowCamera.top=vertical;shadowCamera.bottom=-vertical;shadowCamera.updateProjectionMatrix();aircraftSun.shadow.radius=cockpitView?1.6:arcusVisual?3.2:2;aircraftSun.shadow.normalBias=cockpitView?.00065:arcusVisual?.024:.004;aircraftSun.shadow.bias=cockpitView?-.00004:-.00012;if(cockpitView&&(selectedAircraft==='discus2c'||isMe)){aircraftSun.shadow.normalBias=.00025;aircraftSun.shadow.bias=-.00001;}
 if(cockpitView&&as33PanelLighting){
  aircraftSun.shadow.normalBias=.00016;aircraftSun.shadow.bias=-.000008;aircraftSun.shadow.radius=1.18;
 }
 aircraftSun.shadow.needsUpdate=true;
}
const aircraftGelcoatColor=new THREE.Color(0xffffff);
const aircraftTextureLoader=new THREE.TextureLoader();
const aircraftGelcoatNormal=aircraftTextureLoader.load('/textures/aircraft/ask21-gelcoat-normal.png');
const aircraftGelcoatRoughness=aircraftTextureLoader.load('/textures/aircraft/ask21-gelcoat-roughness.png');
const aircraftExteriorAo=aircraftTextureLoader.load('/textures/aircraft/ask21-exterior-ao.png');
const aircraftLs8ExteriorAo=aircraftTextureLoader.load('/textures/aircraft/ls8-exterior-ao.png');
const aircraftLs8CockpitAo=aircraftTextureLoader.load('/textures/aircraft/ls8-cockpit-ao.png');
const aircraftLs8InteriorAo=aircraftTextureLoader.load('/textures/aircraft/ls8-interior-ao.png');
const ask21ShellAo=AIRCRAFT.name==='ASK 21'?aircraftTextureLoader.load('/textures/aircraft/ask21-shell-ao.png'):null;
const ask21PanelAo=AIRCRAFT.name==='ASK 21'?aircraftTextureLoader.load('/textures/aircraft/ask21-panel-ao.png'):null;
for(const texture of [ask21ShellAo,ask21PanelAo])if(texture){texture.flipY=false;texture.channel=1;}
const disposeAsk21AoTextures=()=>{ask21ShellAo?.dispose();ask21PanelAo?.dispose();};
addEventListener('pagehide',disposeAsk21AoTextures,{once:true});
if(import.meta.hot)import.meta.hot.dispose(disposeAsk21AoTextures);
const aircraftLs8CockpitRoughness=aircraftTextureLoader.load('/textures/aircraft/ls8-cockpit-roughness.png');
const aircraftLs8CanopyThickness=aircraftTextureLoader.load('/textures/aircraft/ls8-canopy-thickness.png');
const aircraftLs8CanopyCurvature=aircraftTextureLoader.load('/textures/aircraft/ls8-canopy-curvature.png');
const aircraftLs8CanopyRoughness=aircraftTextureLoader.load('/textures/aircraft/ls8-canopy-roughness.png');
const aircraftLs8CanopyPerimeter=aircraftTextureLoader.load('/textures/aircraft/ls8-canopy-perimeter.png');
for(const texture of [aircraftGelcoatNormal,aircraftGelcoatRoughness]){texture.colorSpace=THREE.NoColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy())}
// This atlas is baked over a second, non-overlapping UV set. Keeping it on UV1
// leaves the FlightGear decal UVs untouched while adding real wing-root, tail,
// control-gap and lower-fuselage occlusion to the otherwise uniform gelcoat.
for(const texture of [aircraftExteriorAo,aircraftLs8ExteriorAo,aircraftLs8CockpitAo,aircraftLs8InteriorAo]){texture.colorSpace=THREE.NoColorSpace;texture.flipY=false;texture.channel=1;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())}
aircraftLs8CockpitRoughness.colorSpace=THREE.NoColorSpace;aircraftLs8CockpitRoughness.flipY=false;aircraftLs8CockpitRoughness.minFilter=THREE.LinearMipmapLinearFilter;aircraftLs8CockpitRoughness.magFilter=THREE.LinearFilter;aircraftLs8CockpitRoughness.generateMipmaps=true;aircraftLs8CockpitRoughness.anisotropy=Math.min(12,renderer.capabilities.getMaxAnisotropy());
for(const texture of [aircraftLs8CanopyThickness,aircraftLs8CanopyCurvature,aircraftLs8CanopyRoughness,aircraftLs8CanopyPerimeter]){texture.colorSpace=THREE.NoColorSpace;texture.flipY=false;texture.wrapS=texture.wrapT=THREE.ClampToEdgeWrapping;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.anisotropy=Math.min(12,renderer.capabilities.getMaxAnisotropy())}
// Separate scales keep the moulded surface texture visible at chase-camera
// distance: fine orange peel in the normal and broader polishing variation in
// roughness. The former shared 18x repeat mostly disappeared into minification.
const aircraftFinishScale=AIRCRAFT.name==='LS8'?{normal:8.5,roughness:5.5}:{normal:11,roughness:7};
aircraftGelcoatNormal.repeat.set(aircraftFinishScale.normal,aircraftFinishScale.normal);aircraftGelcoatRoughness.repeat.set(aircraftFinishScale.roughness,aircraftFinishScale.roughness);
function createCanopyMicroNormal(size=128){const data=new Uint8Array(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const index=(y*size+x)*4,sweep=Math.sin(x*.39+y*.11)*2.1+Math.sin(x*.08-y*.31)*1.25,scratch=(x*17+y*29)%251<2?4.4:0,dust=(x*73+y*151+x*y*7)%997<7?2.2:0;data[index]=128+Math.round(sweep+scratch+dust);data[index+1]=128+Math.round(Math.cos(y*.27+x*.07)*1.85-scratch*.35+dust*.45);data[index+2]=255;data[index+3]=255}const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);texture.colorSpace=THREE.NoColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(4,4);texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;return texture}
const aircraftCanopyMicroNormal=createCanopyMicroNormal();
const ask21CanopyMask=new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1);ask21CanopyMask.needsUpdate=true;
addEventListener('pagehide',()=>ask21CanopyMask.dispose(),{once:true});
if(import.meta.hot)import.meta.hot.dispose(()=>ask21CanopyMask.dispose());
const {pilotFabricNormal,cockpitRubberNormal,cockpitCompositeNormal,cockpitFabricNormal}=createAircraftDetailNormals(renderer);
// The ASK 21 is a moulded glass-fibre aircraft: its visible structural detail
// is made of narrow control gaps, Schempp-Hirth brake recesses and canopy
// seals, rather than the riveted panels found on a metal aircraft. Deriving
// these lines from the separate meshes keeps them aligned while they animate
// and avoids depending on the old FlightGear UVs for geometric detail.
const addAircraftStructuralSeams=createAircraftStructuralSeams();
function aircraftMarkingTexture(text,{width=1024,height=256,fontSize=150,color='#17242b',tracking=14}={}){
 const pixelRatio=2,canvas=document.createElement('canvas');canvas.width=width*pixelRatio;canvas.height=height*pixelRatio;const context=canvas.getContext('2d');context.scale(pixelRatio,pixelRatio);
 context.clearRect(0,0,width,height);context.fillStyle=color;context.font=`700 ${fontSize}px Arial, sans-serif`;context.textAlign='left';context.textBaseline='middle';
 const characters=[...text],measured=characters.map(character=>context.measureText(character).width),total=measured.reduce((sum,value)=>sum+value,0)+tracking*(characters.length-1);let x=(width-total)*.5;
 for(let index=0;index<characters.length;index++){context.fillText(characters[index],x,height*.5);x+=measured[index]+tracking}
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());return texture;
}
function addAsk21WingMarkings(model){
 if(AIRCRAFT.name!=='ASK 21'||model.getObjectByName('ASK21_WING_MARKINGS'))return;
 const markings=new THREE.Group();markings.name='ASK21_WING_MARKINGS';
 const add=(text,x,y,z,width,depth,underside=false,options={},tiltZ=0)=>{
  const geometry=new THREE.PlaneGeometry(width,depth);geometry.rotateX(underside?Math.PI/2:-Math.PI/2);
  const material=new THREE.MeshPhysicalMaterial({map:aircraftMarkingTexture(text,options),color:0xffffff,transparent:true,depthWrite:false,alphaTest:.08,alphaToCoverage:true,toneMapped:true,side:THREE.FrontSide,roughness:.48,metalness:0,ior:1.45,clearcoat:.22,clearcoatRoughness:.38,specularIntensity:.58,envMap:aircraftReflectionTarget.texture,envMapIntensity:.58,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const decal=new THREE.Mesh(geometry,material);decal.position.set(x,y,z);decal.rotation.z=tiltZ;decal.renderOrder=6;decal.castShadow=false;decal.receiveShadow=false;markings.add(decal);
 };
 // Large registration is readable in banked flight without overwhelming the
 // clean club-glider livery. The top marking sits on the opposite wing.
 add('D-2100',-3.55,.878,-1.15,2.28,.40,true,{fontSize:170,tracking:7},-.105);
 add('NO STEP',-1.22,.927,-.82,.72,.13,false,{fontSize:116,tracking:8,color:'#9c2724'},-.065);
 add('NO STEP',1.22,.927,-.82,.72,.13,false,{fontSize:116,tracking:8,color:'#9c2724'},.065);
 model.add(markings);
}
function createAircraftCanopyMaterial(meshName='',closedShell=false){
 if(['LS8','ASK 21'].includes(AIRCRAFT.name)&&!/int/i.test(meshName))return createExteriorCanopyMaterial(aircraftReflectionTarget.texture,{color:environment.canopyTransmissionTexture,depth:environment.canopyTransmissionDepth,size:environment.canopyTransmissionSize});
 if(!canopyReflectionsEnabled){
  if(/int/i.test(meshName)){const material=createCanopyCues({roughness:AIRCRAFT.name==='ASK 21'?ask21CanopyMask:aircraftLs8CanopyRoughness,perimeter:AIRCRAFT.name==='ASK 21'?ask21CanopyMask:aircraftLs8CanopyPerimeter,skyReflection:aircraftReflectionTarget.texture,closedShell,worldToAircraft:canopyWorldToAircraft,staticCockpit:['LS8','ASK 21'].includes(AIRCRAFT.name),nativeCanopyUv:AIRCRAFT.name==='ASK 21',transmission:{color:environment.canopyTransmissionTexture,depth:environment.canopyTransmissionDepth,size:environment.canopyTransmissionSize}});aircraftCanopyMaterials.push(material);return material;}
  return new THREE.MeshStandardMaterial({name:`SimpleCanopy_${meshName}`,color:0xc9dce0,transparent:true,opacity:.12,roughness:.12,metalness:0,depthWrite:false,side:THREE.FrontSide});
 }
 const isInner=/int/i.test(meshName),sunDirection=new THREE.Vector3(.35,.78,.22).normalize();
 const diagnostic=new URLSearchParams(location.search).get('canopy');
 const material=new THREE.ShaderMaterial({
  name:`FlightlineAcrylic_${meshName}`,side:closedShell?THREE.FrontSide:(isInner?THREE.BackSide:THREE.FrontSide),
  depthTest:true,depthWrite:false,transparent:true,blending:THREE.NoBlending,toneMapped:false,
  uniforms:{
   uExteriorReflection:{value:aircraftReflectionTarget.texture},uSceneColor:{value:environment.canopyTransmissionTexture},
   uSceneDepth:{value:environment.canopyTransmissionDepth},
   uRadiance:{value:null},uRadianceHistory:{value:null},uCaptureBlend:{value:1},
   uReflectionBuffer:{value:null},uReflectionPass:{value:0},
   uCockpitNodes:{value:null},uCockpitTriangles:{value:null},uCockpitNodeCount:{value:0},uRadianceGrid:{value:1},
   uRoughnessMap:{value:aircraftLs8CanopyRoughness},uPerimeterMap:{value:aircraftLs8CanopyPerimeter},uThicknessMap:{value:aircraftLs8CanopyThickness},
   uViewport:{value:environment.canopyTransmissionSize},uWorldToAircraft:{value:canopyWorldToAircraft},uProbeWorldPosition:{value:new THREE.Vector3()},
   uSunDirection:{value:sunDirection},uExposure:{value:renderer.toneMappingExposure},uIor:{value:1.49},uThickness:{value:.004},
   uDiagnostic:{value:({mirror:1,coverage:2,off:4})[diagnostic]??0}
  },vertexShader:canopyVertexShader,fragmentShader:canopyFragmentShader
 });
 material.userData.sunDirection=sunDirection;aircraftCanopyMaterials.push(material);return material;
}
const {createSurface:createAircraftSurfaceMaterial,finishPilot:addPilotMaterialShader}=createAircraftSurfaceFactory({AIRCRAFT,renderer,environment,aircraftReflectionTarget,aircraftGelcoatColor,aircraftGelcoatNormal,aircraftGelcoatRoughness,aircraftExteriorAo,aircraftLs8ExteriorAo,aircraftLs8CockpitAo,aircraftLs8InteriorAo,aircraftLs8CockpitRoughness,cockpitFabricNormal,cockpitRubberNormal,cockpitCompositeNormal});
function setCanopyViewMode(interior){
 arcusVisual?.setCockpit(interior);
 arcusCrew?.setView(interior,arcusSeat);
 if(glassMesh)glassMesh.visible=true;
 if(discusCanopyInterior&&glassMesh)glassMesh.material=interior?discusCanopyInterior:discusCanopyExterior;
 for(const mesh of canopyInnerMeshes)mesh.visible=interior;
 for(const mesh of canopyOuterMeshes)mesh.visible=!interior;
}
let frameDelta=1/60;

let arcusVisual=null,arcusPanel=null,arcusCrew=null,arcusSeat=0,arcusCanopy=0,arcusLock=0;
const arcusManual={frontWindow:0,rearWindow:0,frontPedals:0,rearPedals:0,vent:0,tow:0,lighting:1},arcusRadio={activeMHz:123.5,standbyMHz:122.475};
function arcusToggleCanopy(){arcusCanopy=arcusCanopy?0:1;arcusLock=arcusCanopy;}
function arcusToggleSeat(){arcusSeat=arcusSeat?0:1;arcusVisual?.setSeat(arcusSeat);arcusCrew?.setView(cockpitView,arcusSeat);arcusVisual?.getPilotEye(cockpitOffset);cockpitReflectionCamera.position.copy(cockpitOffset);for(const material of aircraftCanopyMaterials)if(material.uniforms.uPanelReady)material.uniforms.uPanelReady.value=0;recenterCockpitHead();}
let eurofoxVisual=null,disposeEurofoxInput=null;const eurofoxInputs={doorL:0,doorR:0,choke:0,ignition:2};
let masterViews=null,meBatches=null;
const meInput={aileron:0,elevator:0,rudder:0};
function clearMeInput(){meInput.aileron=meInput.elevator=meInput.rudder=0;}
const seatKey='ridgewings.as33me.seat.v1';
function restoreSeat(){
 if(!immersion||!as33Visual?.master)return;
 try{
  const saved=JSON.parse(localStorage.getItem(seatKey));
  if(Array.isArray(saved)){
   as33Visual.panelControls.setSeat('seatHeight',saved[0],false);
   as33Visual.panelControls.setSeat('backrest',saved[1],false);
  }
 }catch{/* Optional local preferences. */}
}
function masterCommand(id,value){
 if(id==='seat'){
  try{localStorage.setItem(seatKey,JSON.stringify(value));}catch{/* Storage unavailable. */}
  return;
 }
 switch(id){
  case 'stick': [meInput.aileron,meInput.elevator]=value;break;
  case 'pedal': meInput.rudder=value;break;
  case 'trim': set('fcs/pitch-trim-cmd-norm',clamp(get('fcs/pitch-trim-cmd-norm')-value,-1,1));break;
  case 'gear': if(meLaunch?.gearBlocked)return 'On ground';gearCommand=gearCommand>.5?0:1;set('gear/gear-cmd-norm',gearCommand);return gearCommand?'Down':'Up';
  case 'jettison': discusCanopyOpen=1;masterViews?.reset();break;
  case 'canopy': if(meLaunch){
   const status=meLaunch.canopy();discusCanopyOpen=meLaunch.open?1:0;return status;
  }
  discusCanopyOpen=1-discusCanopyOpen;return discusCanopyOpen?'Opening':'Closing';
  case 'tow': as33Visual.pullRelease();operateTow();break;
  case 'brake': if(meLaunch?.groundRun)meLaunch.groundRun.approach=false;throttle=value===null?(throttle>.5?0:1):clamp(throttle+value,0,1);break;
  case 'flap': as33Flap=clamp(as33Flap+value,0,7);return ['1','2','3','4','N','5','6','L'][as33Flap];
  case 'mc':setMacCready(value);break;
 }
}
function bindMasterInput(visual,active){
 const status=document.createElement('output');
 status.style.cssText='position:fixed;left:50%;bottom:13%;transform:translateX(-50%);z-index:90;padding:8px 14px;border-radius:5px;background:#12252eee;color:#fff;font:13px system-ui;pointer-events:none';
 status.hidden=true;document.body.append(status);
 let timer;
 function feedback(message){
  status.textContent=message;status.hidden=false;clearTimeout(timer);
  timer=setTimeout(()=>{status.hidden=true;},1650);
 }
 masterViews=createMasterViews(visual,active,(vertical,horizontal)=>{
  const fov=horizontal?vertical:vertical===null?defaultCockpitHorizontalFov:THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(vertical/2))*Math.max(camera.aspect,1.45)));
  cockpitHorizontalFov=targetCockpitHorizontalFov=fov;updateCameraProjection();
 });
 const disconnect=visual.panelControls.connect(canvas,{camera,active,pickPanel:(ray,mask,hits)=>renderer.deck?.pick?.(ray,mask,hits),onScreen:()=>as33NavigationPanel.open(),feedback});
 return ()=>{disconnect();masterViews?.dispose();masterViews=null;clearTimeout(timer);status.remove();clearMeInput();};
}
let disposeAS33LXInput=null,discusNavigationPanel=null,as33NavigationPanel=null,as33Visual=null,as33Flap=4,as33FlapPosition=4;
let discus2cVisual=null,discus2cPanel=null,disposeDiscus2cInput=null;const discus2cInputs={elevator:0,aileron:0,rudder:0,brake:0};
let updatePa18Animations=null,pistonAudio=null,discusVisual=null,discusCanopyOpen=0,discusFinish=null,discusSystems=null,discusDisplays=null,discusPanel=null,discusCanopyInterior=null,discusCanopyExterior=null;
function discus2cControl({id,before,state}){
 if(!fdm)return;
 if(id==='gear'){gearCommand=state.gear;set('gear/gear-cmd-norm',gearCommand);}
 if(id==='canopy')discusCanopyOpen=state.canopy;
 if(id==='spoilers')throttle=state.spoilers;
 if(id==='trim')elevatorTrim.adjust(state.trim-before.trim);
 if(id==='brake')discus2cInputs.brake=state.brake;
 if(id==='roll')discus2cInputs.aileron=state.roll;
 if(id==='pitch')discus2cInputs.elevator=-state.elevator;
 if(id==='pedals')discus2cInputs.rudder=state.rudder;
 if(id==='ballast')waterBallast.state.open=state.ballastValve;
 if(id==='rope')operateTow();
 if(state.mc!==before.mc)setMacCready(state.mc);
 varioVolume=state.varioVolume*(discus2cVisual?.state.powered('vario')?1:0);
}
async function loadSailplaneModel(){
 setSetupStage('aircraft',.08,'LOADING AIRCRAFT MODEL');
 try{
  if(selectedAircraft==='eurofox2k'){
   const visual=await loadEurofox(new GLTFLoader(),{rotationY:0,anisotropy:renderer.capabilities.getMaxAnisotropy(),reflection:aircraftReflectionTarget.texture,transmission:{color:environment.canopyTransmissionTexture,depth:environment.canopyTransmissionDepth,size:environment.canopyTransmissionSize}});
   if(runtimeDisposed){visual.dispose();return;}
   if(visual.triangles>200000){visual.dispose();throw Error('Eurofox triangle limit exceeded');}
   eurofoxVisual=visual;aircraft.clear();aircraft.add(visual.model);aircraftVisualModel=visual.model;
   visual.getPilotEye(cockpitOffset);glassMesh=visual.glass[0]??null;
   aircraft.add(cockpitReflectionCamera);cockpitReflectionCamera.position.copy(cockpitOffset);
   environment.setForegroundObject(aircraft);environment.setForegroundGlassObjects(visual.glass);
   visual.setElectrical({masterOn:true,avionicsOn:true});
   disposeEurofoxInput=bindEurofoxCockpit({visual,canvas,camera,isCockpit:()=>cockpitView&&!weatherOpen,onCommand:({channel,value})=>{
    if(channel==='throttle')throttle=clamp(value,0,1);
    else if(channel==='flap')setFlaps(value*AIRCRAFT.maxFlaps);
    else if(channel in eurofoxInputs)eurofoxInputs[channel]=value;
    else if(channel==='starter'){eurofoxInputs.ignition=value?3:2;if(fdm)set('propulsion/starter_cmd',value?1:0);}
    if(channel==='ignition'&&fdm)set('propulsion/magneto_cmd',value?3:0);
   }});
   canvas.dataset.eurofoxTriangles=String(visual.triangles);canvas.dataset.eurofoxMaterials=JSON.stringify(visual.materialFinish);canvas.dataset.eurofoxPhysics=EUROFOX.physicsReference;
   canvas.dataset.cockpit3d='active';return;
  }
  if(selectedAircraft==='arcus'){
   const exteriorSurface=new URLSearchParams(location.search).get('surfacefinish')==='0'?null:await loadArcusSurfaceTextures(undefined,{aoEnabled:new URLSearchParams(location.search).get('exteriorao')!=='0'});
   if(runtimeDisposed){exteriorSurface?.dispose();return;}
   let cockpitAssets;try{cockpitAssets=new URLSearchParams(location.search).get('cockpitfinish')==='0'?null:await loadArcusCockpitAssets();}catch(error){exteriorSurface?.dispose();throw error;}
   if(runtimeDisposed){exteriorSurface?.dispose();cockpitAssets?.dispose();return;}
   const visual=await loadArcus(new GLTFLoader(),{exteriorSurface,cockpitAssets,asiReference:new URLSearchParams(location.search).get('asireference')!=='0',anisotropy:renderer.capabilities.getMaxAnisotropy(),reflection:aircraftReflectionTarget.texture,instrumentGlass:cockpitInstrumentGlassMaterial,
    createCanopy:model=>bindArcusCanopy(model,{mask:ask21CanopyMask,reflection:aircraftReflectionTarget.texture,worldToAircraft:canopyWorldToAircraft,
     transmission:{color:environment.canopyTransmissionTexture,depth:environment.canopyTransmissionDepth,size:environment.canopyTransmissionSize},
     onInterior:material=>{aircraftCanopyMaterials.push(material);return()=>{const index=aircraftCanopyMaterials.indexOf(material);if(index>=0)aircraftCanopyMaterials.splice(index,1);};}})});
   if(runtimeDisposed){visual.dispose();return;}arcusVisual=visual;canvas.dataset.arcusExteriorAo=JSON.stringify(exteriorSurface?.aoStats??null);document.body.classList.add('external-yaw-string');
   aircraft.clear();aircraft.add(visual.model);aircraftVisualModel=visual.model;visual.getPilotEye(cockpitOffset);
   aircraft.add(cockpitReflectionCamera);cockpitReflectionCamera.position.copy(cockpitOffset);
   const crewSource=await new GLTFLoader().loadAsync('/models/sailplane/ask21-crew.glb');
   const faceTexture=await loadArcusCrewFace().catch(error=>{console.warn('Arcus face refinement unavailable; retaining original atlas',error);return null;});
   const crew=fitArcusCrew(crewSource.scene,[visual.levels.get(0).getPilotEye(0),visual.levels.get(0).getPilotEye(1)],{faceTexture,reflection:aircraftReflectionTarget.texture,getStickGrip:(seat,position,quaternion)=>visual.getStickGrip(seat,position,quaternion)});
   if(runtimeDisposed){crew.dispose();return;}arcusCrew=crew;aircraft.add(crew.root);crew.setView(cockpitView,arcusSeat);
   environment.setForegroundObject(aircraft);environment.setForegroundGlassObjects(visual.glass);
   visual.setCockpit(cockpitView);
   arcusPanel=createArcusPanel({onGear:()=>{gearCommand=gearCommand>.5?0:1;if(fdm)set('gear/gear-cmd-norm',gearCommand);},onCanopy:arcusToggleCanopy,onSeat:arcusToggleSeat,onFlaps:setFlaps,onState:(k,v)=>{if(k==='lock'){arcusLock=v;if(!v)arcusCanopy=0;}else arcusManual[k]=v;},onRadio:(k,v)=>arcusRadio[k]=v,getState:()=>({seat:arcusSeat,gear:gearCommand>.5,canopy:arcusCanopy,lock:arcusLock,flaps:flapDegrees})});
   canvas.dataset.arcus=JSON.stringify({triangles:visual.levels.get(0).triangles,physics:'Dedicated experimental Arcus configuration; estimated derivatives',pilot:'Separate ASK21 crew; visual fit only'});
   return;
  }
  if(isAS33){
   const loader=new GLTFLoader();
   const [glider,visibility,pilot]=await Promise.all([
    loader.loadAsync(AIRCRAFT.modelUrl),isMe?loadVisibility({cabinReturn:as33PanelLighting}):null,
    isMe?loadPilot(loader).catch(error=>{console.warn('AS 33 Me pilot unavailable',error);return null;}):null
   ]);
   if(isMe&&!glider.scene.getObjectByName('R2_Flight_deck'))throw Error('Expected the AS 33 Me flight deck');
   const visual=prepareAS33(glider, {
    reflection:aircraftReflectionTarget.texture,
    maxAnisotropy:renderer.capabilities.getMaxAnisotropy(),discusFinish:isMe,panelLighting:as33PanelLighting,onMacCready:setMacCready,drive:electricDrive,commands:masterCommand,visibility,pilot
   });
   const deck=visual.master&&await renderer.loadMeDeck(glider);
   if(runtimeDisposed){visual.dispose();return;}
   visual.setCockpitView(cockpitView);
   as33Visual=visual;as33NavigationPanel=isMe?createFlightPanel(visual.navigation,()=>running&&cockpitView&&!weatherOpen&&!visual.state?.jettisoned):createLXControlPanel(visual.navigation);
   const cockpitInputActive=()=>running&&cockpitView&&!weatherOpen;
   if(visual.master)disposeAS33LXInput=bindMasterInput(visual,cockpitInputActive);
   else{
    const disposeNavigation=bindAS33LXInteraction(canvas,visual,{camera,active:cockpitInputActive,onScreen:()=>as33NavigationPanel.open()});
    const disposeRadio=bindAS33RadioInteraction(canvas,visual,{camera,active:cockpitInputActive});
    const disposePanel=bindAS33PanelInteraction(canvas,visual,{camera,active:cockpitInputActive});
    disposeAS33LXInput=()=>{disposeNavigation();disposeRadio();disposePanel();};
   }
   document.body.classList.add('external-yaw-string');
   aircraftWingFlex=createWingFlex(visual.model,{span:9,branch:visual.master?null:/^(Port|Starboard)_(airbrake|fixed_(wing|root)|Flap|Inboard_aileron|Outer_aileron|Inner_panel|Outer_panel|wing)/i,shaderDeformation:true});
   aircraft.clear();aircraft.add(visual.model);aircraftVisualModel=visual.model;
   cockpitOffset.copy(visual.eye);
   aircraft.add(cockpitReflectionCamera);cockpitReflectionCamera.position.copy(cockpitOffset);

   environment.setForegroundObject(aircraft);environment.setForegroundGlassObjects(visual.glass);
   if(visual.master){
    renderer.installMeDeck(deck,meBatchKey);
    visual.setNeedleDriver(renderer.deck?.rotateNeedle);
    meBatches=createMeBatches(visual.model);
   }
   canvas.dataset.cockpit3d='true';if(isMe)canvas.dataset.as33MeFinish=JSON.stringify(visual.finish);
   return;
  }
  if(selectedAircraft==='discus2c'){
   const visual=await loadDiscus2c(new GLTFLoader(),{anisotropy:renderer.capabilities.getMaxAnisotropy(),onControl:discus2cControl,onNavigationScreen:()=>discusNavigationPanel?.open()});
   if(runtimeDisposed){visual.dispose();return;}discus2cVisual=visual;discusNavigationPanel=createLXControlPanel(visual.navigation);aircraft.clear();aircraft.add(visual.model);aircraftVisualModel=visual.model;visual.getPilotEye(cockpitOffset);glassMesh=visual.glass[0]??null;
   document.body.classList.add('external-yaw-string');aircraft.add(cockpitReflectionCamera);cockpitReflectionCamera.position.copy(cockpitOffset);
   for(const mesh of visual.glass)mesh.material.envMap=aircraftReflectionTarget.texture;
   visual.model.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.userData.discusInterior)return;
    if(mesh.userData.instrumentGlass||(!mesh.material.transparent&&mesh.material.isMeshStandardMaterial)){
     mesh.material.envMap=aircraftReflectionTarget.texture;mesh.material.envMapIntensity=.9;
    }
   });

   environment.setForegroundObject(aircraft);environment.setForegroundGlassObjects(visual.glass);
   discus2cPanel=createDiscus2cGamePanel(visual,{onCenter:()=>Object.assign(discus2cInputs,{elevator:0,aileron:0,rudder:0,brake:0})});
   disposeDiscus2cInput=bindDiscus2cInteraction(canvas,visual,{camera,active:()=>running&&cockpitView&&!weatherOpen,onFeedback:message=>discus2cPanel?.feedback(message)});
   canvas.dataset.cockpit3d='true';canvas.dataset.discus2c='loaded';canvas.dataset.discusPhysics='LS8 preview dynamics';return;
  }
  if(selectedAircraft==='discus2b'){
   discusVisual=await loadAuthoredDiscus(new GLTFLoader(),{anisotropy:renderer.capabilities.getMaxAnisotropy()});document.body.classList.add('external-yaw-string');
   const model=discusVisual.model;
   discusSystems=bindDiscusSystems(model);
   discusFinish=finishDiscus2b(model,{reflection:aircraftReflectionTarget.texture,instrumentGlass:cockpitInstrumentGlassMaterial});
   canvas.dataset.discusFinish=JSON.stringify(discusFinish.counts);
   discusDisplays=createDiscusDisplays(model,{traffic:()=>companions.getTraffic()});
   const radio={activeFrequency:123.5,standbyFrequency:121.5};
   discusPanel=createDiscusControlPanel({gear:()=>gearCommand>.5,canopy:()=>discusCanopyOpen,radio:()=>radio,
    onGear:()=>{gearCommand=gearCommand>.5?0:1;if(fdm)set('gear/gear-cmd-norm',gearCommand);},
    onCanopy:()=>{discusCanopyOpen=discusCanopyOpen?0:1;},
    onRadioSwap:()=>{[radio.activeFrequency,radio.standbyFrequency]=[radio.standbyFrequency,radio.activeFrequency];},
    onStandby:value=>{if(Number.isFinite(value))radio.standbyFrequency=Math.round(clamp(value,118,136.975)*40)/40;}});
   discusDisplays.radio=radio;
   aircraft.clear();aircraft.add(model);aircraftVisualModel=model;
   discusVisual.getPilotEye(cockpitOffset);glassMesh=discusVisual.glass[0];
   const transmission={color:environment.canopyTransmissionTexture,depth:environment.canopyTransmissionDepth,size:environment.canopyTransmissionSize};
   discusCanopyInterior=createCanopyCues({roughness:ask21CanopyMask,perimeter:ask21CanopyMask,skyReflection:aircraftReflectionTarget.texture,closedShell:false,worldToAircraft:canopyWorldToAircraft,staticCockpit:false,transmission,nativeCanopyUv:true});
   discusCanopyExterior=createExteriorCanopyMaterial(aircraftReflectionTarget.texture,transmission);discusCanopyExterior.toneMapped=false;
   aircraftCanopyMaterials.push(discusCanopyInterior);setCanopyViewMode(cockpitView);
   aircraft.add(cockpitReflectionCamera);cockpitReflectionCamera.position.copy(cockpitOffset);
   environment.setForegroundObject(aircraft);environment.setForegroundGlassObjects(discusVisual.glass);
   canvas.dataset.discusRevision='41';canvas.dataset.discusTriangles=String(discusVisual.triangles);canvas.dataset.discusDetailTriangles=String(discusFinish.counts.detailTriangles);
   canvas.dataset.discusPhysics='LS8 visual preview; not validated Discus dynamics';
   canvas.dataset.discusPilotEye=JSON.stringify(cockpitOffset.toArray());
   return;
  }
  const gltf=await new GLTFLoader().loadAsync(AIRCRAFT.modelUrl);
  const model=gltf.scene;
  if(AIRCRAFT.name==='ASK 21'){
   const instruments=await new GLTFLoader().loadAsync('/models/sailplane/ask21-panel.glb');
   ask21Cockpit=prepareAsk21Cockpit(model,instruments.scene,{fabricNormal:cockpitFabricNormal,rubberNormal:cockpitRubberNormal,compositeNormal:cockpitCompositeNormal,reflection:aircraftReflectionTarget.texture,instrumentGlass:cockpitInstrumentGlassMaterial});
   addEventListener('pagehide',()=>ask21Cockpit?.dispose(),{once:true});if(import.meta.hot)import.meta.hot.dispose(()=>ask21Cockpit?.dispose());
  }
  if(selectedAircraft==='pa18'){
   // Structural-coordinate CG for the loaded front-pilot/bush-wheel/fuel setup,
   // not the visual bounding-box centre (which lies well behind the pilot).
   const cg=new THREE.Object3D();cg.name='PHYSICS_CG';cg.position.set(0,-25.1*.0254,11.1*.0254);model.add(cg);
  }
  glassMesh=model.getObjectByName('GLASS');if(AIRCRAFT.modelRotationY)model.rotation.y=AIRCRAFT.modelRotationY;
  model.updateMatrixWorld(true);if(!model.getObjectByName(AIRCRAFT.marker)&&glassMesh&&new THREE.Box3().setFromObject(glassMesh).getCenter(new THREE.Vector3()).z<0)model.rotation.y=Math.PI;model.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
  const scale=AIRCRAFT.wingspanM/size.x;
  const physicsCg=model.getObjectByName('PHYSICS_CG'),reference=physicsCg?physicsCg.getWorldPosition(new THREE.Vector3()):center;model.scale.setScalar(scale);model.position.copy(reference.multiplyScalar(-scale));pilotMeshes=[];cockpitOccluders=[];cockpitReflectionExclusions=[];cockpitReflectionMeshes=[];canopyInnerMeshes=[];canopyOuterMeshes=[];
  let cockpitInteriorSource=null;
  if(selectedAircraft==='pa18'){
   const parts=preparePa18(model,{reflection:aircraftReflectionTarget.texture,worldToAircraft:canopyWorldToAircraft,anisotropy:renderer.capabilities.getMaxAnisotropy(),transmission:{color:environment.canopyTransmissionTexture,depth:environment.canopyTransmissionDepth,size:environment.canopyTransmissionSize}});
   canopyInnerMeshes.push(...parts.inner);canopyOuterMeshes.push(...parts.outer);aircraftCanopyMaterials.push(...parts.materials);
   updatePa18Animations=bindPa18Animations(model);
  }
  if(selectedAircraft==='p51d'){
   const parts=prepareP51(model,{reflection:aircraftReflectionTarget.texture,worldToAircraft:canopyWorldToAircraft,anisotropy:renderer.capabilities.getMaxAnisotropy(),fabricNormal:cockpitFabricNormal,rubberNormal:cockpitRubberNormal,instrumentGlass:cockpitInstrumentGlassMaterial,transmission:{color:environment.canopyTransmissionTexture,depth:environment.canopyTransmissionDepth,size:environment.canopyTransmissionSize}});
   canopyInnerMeshes.push(...parts.inner);canopyOuterMeshes.push(...parts.outer);aircraftCanopyMaterials.push(...parts.materials);pilotMeshes.push(...parts.pilots);cockpitReflectionMeshes.push(...parts.capture);
   updatePa18Animations=bindP51Animations(model);
   addEventListener('pagehide',()=>parts.dispose(),{once:true});if(import.meta.hot)import.meta.hot.dispose(()=>parts.dispose());
   for(const unit of Object.values(cockpitUi))if(unit?.classList?.contains('instrument-unit'))unit.style.display='none';
   for(const unit of [cockpitUi.flarmUnit,cockpitUi.s3Unit,cockpitUi.radioUnit,cockpitUi.transponderUnit])if(unit)unit.style.display='none';
  }
  model.traverse(object=>{
   if(!object.isMesh)return;
   if(selectedAircraft==='pa18'||selectedAircraft==='p51d')return;
   // The broad terrain shadow map still excludes the glider. Opaque aircraft
   // parts cast only into the compact layer-1 map, producing local wing-root,
   // cockpit and tail contact shadows without a giant terrain silhouette.
   const name=object.name.toLowerCase(),source=Array.isArray(object.material)?object.material[0]:object.material,isCanopyGlass=isAircraftCanopyGlass(name);if(name==='interior')cockpitInteriorSource=object;
   // Structural surfaces are collected here; instruments are collected after
   // their display textures, visibility and animation pivots are finalized.
   if(/^(canopyframeint|interior|interior2|panel1|panel2)$/i.test(object.name))cockpitReflectionMeshes.push(object);
   if(/wing|aileron|elevator|rudder|stabili[sz]er|airbrake|speedbrake|fuselage|canopy.*frame|gear.*door/i.test(name)){const threshold=/fuselage|canopy.*frame/i.test(name)?48:36,sharpened=toCreasedNormals(object.geometry,THREE.MathUtils.degToRad(threshold));if(sharpened!==object.geometry)object.geometry=sharpened}
   if(object.userData.ask21Native){if(!/glass/.test(name))cockpitReflectionMeshes.push(object);return}
   object.userData.foregroundCastsShadow=!isCanopyGlass&&!name.includes('pilot');object.castShadow=false;object.receiveShadow=!isCanopyGlass;
   if(name.startsWith('fgi_')){const isGlass=name.includes('glass'),isVarioOverlay=/fgi_vario_vario(face2|shadow)/i.test(name);if(isVarioOverlay){object.visible=false;return}for(const material of (Array.isArray(object.material)?object.material:[object.material]))if(material){material.side=THREE.DoubleSide;material.depthWrite=!isGlass;material.transparent=isGlass;if(material.map){material.map.minFilter=THREE.LinearFilter;material.map.magFilter=THREE.LinearFilter;material.map.generateMipmaps=false;material.map.anisotropy=renderer.capabilities.getMaxAnisotropy();material.map.needsUpdate=true}if(/(face|base|scale|needle)/i.test(name)&&material.map&&material.isMeshStandardMaterial){material.emissive.set(0xffffff);material.emissiveMap=material.map;material.emissiveIntensity=/needle/i.test(name)?.1:.21;material.roughness=Math.max(material.roughness,.46);material.envMapIntensity=.24}material.needsUpdate=true}object.renderOrder=0;if(isGlass){object.material=cockpitInstrumentGlassMaterial;object.renderOrder=4}}
   else if(isCanopyGlass){const isInner=/int/i.test(object.name),closedShell=object.userData.flightline_canopy_closed_shell===true;object.geometry=smoothCanopyNormals(object.geometry);if(isInner&&AIRCRAFT.name==='ASK 21')addCanopyEdgeDistance(object.geometry);object.material=createAircraftCanopyMaterial(object.name,closedShell);object.renderOrder=isInner?2:3;(isInner?canopyInnerMeshes:canopyOuterMeshes).push(object);addAircraftStructuralSeams(object)}
   else if(name.includes('pilot')){pilotMeshes.push(object);for(const material of (Array.isArray(object.material)?object.material:[object.material]))if(material){material.metalness=0;material.roughness=.82;material.envMapIntensity=.14;material.normalMap=pilotFabricNormal;if(material.normalScale)material.normalScale.set(.2,.2);if('clearcoat'in material)material.clearcoat=0;if('specularIntensity'in material)material.specularIntensity=.24;addPilotMaterialShader(material);material.needsUpdate=true}}
   else{object.material=Array.isArray(object.material)?object.material.map(material=>createAircraftSurfaceMaterial(material,object.name,object.geometry)):createAircraftSurfaceMaterial(source,object.name,object.geometry);addAircraftStructuralSeams(object);if(name.includes('front')&&(name.includes('panel')||name.includes('gauge')||name.includes('radio')))cockpitOccluders.push(object)}
  });
  // Capture the same lit cockpit surfaces that the pilot sees.
  addAsk21WingMarkings(model);
  if(AIRCRAFT.name==='LS8')addRedHatchGrip(model,aircraftReflectionTarget.texture);
  if(AIRCRAFT.name==='LS8'){bindLs8FlightGearAvionics(model);addLs8WoolThread(model);refineLs8Compass(model,renderer,cockpitCompassGlassMaterial);addLs8SoaringComputer(model)}
  if(AIRCRAFT.name==='ASK 21'){
   for(const unit of [cockpitUi.flarmUnit,cockpitUi.s3Unit,cockpitUi.radioUnit,cockpitUi.transponderUnit])if(unit)unit.style.display='none';
   cockpitFinishPass=createCockpitFinishPass(model,{fabricNormal:cockpitFabricNormal,rubberNormal:cockpitRubberNormal,compositeNormal:cockpitCompositeNormal,reflection:aircraftReflectionTarget.texture,glass:[cockpitInstrumentGlassMaterial,cockpitCompassGlassMaterial]});
   ask21AoPass=createAsk21AoPass(model,{shell:ask21ShellAo,panel:ask21PanelAo});
   addEventListener('pagehide',()=>cockpitFinishPass?.dispose(),{once:true});if(import.meta.hot)import.meta.hot.dispose(()=>cockpitFinishPass?.dispose());
  }
  // GLTFLoader sanitizes dots from source node names during import.
  if(AIRCRAFT.name==='LS8'){applyDashboardLeather(model);disposeAirspeedFinish=refineLs8Airspeed(model,renderer.capabilities.getMaxAnisotropy());disposeAirspeedFinish?.setEnabled(cockpitDepthTrial);
   cockpitFinishPass=createCockpitFinishPass(model,{fabricNormal:cockpitFabricNormal,rubberNormal:cockpitRubberNormal,compositeNormal:cockpitCompositeNormal,interiorAo:aircraftLs8InteriorAo,reflection:aircraftReflectionTarget.texture,glass:[cockpitInstrumentGlassMaterial,cockpitCompassGlassMaterial]});
   cockpitModelDetails=createCockpitModelDetails(model,{glass:cockpitInstrumentGlassMaterial,reflection:aircraftReflectionTarget.texture});
   addEventListener('pagehide',()=>{cockpitModelDetails?.dispose();cockpitFinishPass?.dispose();},{once:true});if(import.meta.hot)import.meta.hot.dispose(()=>{cockpitModelDetails?.dispose();cockpitFinishPass?.dispose();});
  }
  const compassScale=model.getObjectByName('FGI_COMPASS_compassscale');cockpit3d.asiNeedle=model.getObjectByName('FGI_ASI_asineedle');cockpit3d.altHundreds=model.getObjectByName('FGI_ALT_altneedle100m');cockpit3d.altThousands=model.getObjectByName('FGI_ALT_altneedle1000m');cockpit3d.varioNeedle=model.getObjectByName('FGI_VARIO_varioneedle');cockpit3d.varioMc=model.getObjectByName('FGI_VARIO_variomc-cready');cockpit3d.s3Needle=model.getObjectByName('FGI_S3_S3vario_needle');
  // Preserve FlightGear's exact C-2400 position, -7 degree mounting pitch and
  // 1:1 dimensions. Only the moving liquid card is re-parented to its authored
  // pivot so Flightline can reproduce the three FlightGear rotations.
  const compassMount=model.getObjectByName('FGI_COMPASS');if(compassMount&&compassScale){model.updateMatrixWorld(true);const compassPivot=new THREE.Group();compassPivot.name='FGI_COMPASS_SUSPENSION';compassPivot.position.set(0,0,-.027147);compassMount.add(compassPivot);compassPivot.updateMatrixWorld(true);compassPivot.attach(compassScale);cockpit3d.compassCard=compassPivot}
  for(const part of Object.values(cockpit3d))if(part)part.userData.neutralQuaternion=part.quaternion.clone();
  const hasFlightGearInstruments=AIRCRAFT.type==='powered'||selectedAircraft==='ask21'||Boolean(cockpit3d.compassCard&&cockpit3d.asiNeedle&&cockpit3d.altHundreds&&cockpit3d.varioNeedle);canvas.dataset.cockpit3d=hasFlightGearInstruments?'active':'missing';for(const unit of [cockpitUi.compassUnit,cockpitUi.asiUnit,cockpitUi.altimeterUnit,cockpitUi.varioUnit])if(unit)unit.style.display=hasFlightGearInstruments?'none':'';
  controlSurfaces.aileronLeft=model.getObjectByName('AILERON_L');controlSurfaces.aileronRight=model.getObjectByName('AILERON_R');controlSurfaces.elevator=model.getObjectByName('ELEVATOR');controlSurfaces.rudder=model.getObjectByName('RUDDER');controlSurfaces.airbrakeLeft=model.getObjectByName('AIRBRAKE_L');controlSurfaces.airbrakeRight=model.getObjectByName('AIRBRAKE_R');for(const surface of Object.values(controlSurfaces))if(surface)surface.userData.neutralQuaternion=surface.quaternion.clone();
  cockpitControls.stick=model.getObjectByName('STICK');if(cockpitControls.stick)cockpitControls.stick.userData.neutralQuaternion=cockpitControls.stick.quaternion.clone();
  if(usesLs8Dynamics)elevatorTrim.bind(model);
  landingGear.doorLeft=model.getObjectByName('GEAR_DOOR_L');landingGear.doorRight=model.getObjectByName('GEAR_DOOR_R');landingGear.wheel=model.getObjectByName('GEAR_WHEEL');for(const part of Object.values(landingGear))if(part)part.userData.neutralQuaternion=part.quaternion.clone();
  for(const [brake,mirror] of [[controlSurfaces.airbrakeLeft,-1],[controlSurfaces.airbrakeRight,1]])if(brake){const find=pattern=>brake.children.find(part=>pattern.test(part.name));brake.userData.mechanism=AIRCRAFT.airbrakeMechanism==='ls8'?{kind:'ls8',mirror,innerBlade:find(/speedbrake[lr]1_mesh$/i),outerBlade:find(/speedbrake[lr]2_mesh$/i),innerLink:find(/speedbrake[lr]3_mesh$/i),outerLink:find(/speedbrake[lr]4_mesh$/i)}:{kind:'ask21',mirror,blade:find(/speedbrake[lr]_mesh$/i),innerLink:find(/speedbrake[lr]ac1_mesh$/i),outerLink:find(/speedbrake[lr]ac2_mesh$/i)};for(const part of Object.values(brake.userData.mechanism))if(part?.isObject3D)part.userData.neutralMatrix=part.matrix.clone()}
  aircraftWingFlex?.dispose();aircraftWingFlex=AIRCRAFT.name==='LS8'?createWingFlex(model):null;
  waterBallast.bind(model);
  aircraft.clear();aircraft.add(model);aircraftVisualModel=model;updateLandingGearVisual(gearPosition);environment.setForegroundObject(aircraft);for(const part of cockpitReflectionMeshes)part.userData.reflectionProxy?part.layers.set(3):part.layers.enable(3);environment.setForegroundGlassObjects([...canopyInnerMeshes,...canopyOuterMeshes]);aircraft.updateMatrixWorld(true);const cameraMarker=model.getObjectByName('COCKPIT_CAMERA');if(cameraMarker){cockpitOffset.copy(cameraMarker.getWorldPosition(new THREE.Vector3()));aircraft.worldToLocal(cockpitOffset)}else if(AIRCRAFT.cockpitOffset)cockpitOffset.copy(AIRCRAFT.cockpitOffset);else if(glassMesh){const canopyBox=new THREE.Box3().setFromObject(glassMesh),canopySize=canopyBox.getSize(new THREE.Vector3());cockpitOffset=canopyBox.getCenter(new THREE.Vector3());cockpitOffset.y=canopyBox.min.y+canopySize.y*.64;cockpitOffset.z-=.12}aircraft.add(cockpitReflectionCamera);cockpitReflectionCamera.position.copy(cockpitOffset);nextCockpitReflectionUpdate=0;cockpitReflectionFrame=0;cockpitReflectionReady=false;setCanopyViewMode(cockpitView);for(const pilot of pilotMeshes)pilot.visible=!cockpitView;for(const part of cockpitOccluders)part.visible=!cockpitView;
 if(['LS8','ASK 21'].includes(AIRCRAFT.name)&&canopyInnerMeshes.length){
  const reports=canopyInnerMeshes.map(mesh=>auditCanopyShell(mesh,aircraft,cockpitOffset));
  canvas.dataset.canopyEye=reports.some(r=>r.eyeInsideBounds)?'inside-authored-shell':'check-required';
  canvas.dataset.canopyInwardNormals=reports.map(r=>r.inwardFraction.toFixed(3)).join(',');
  // Preserve FlightGear's authored pilot eye and curvature; add only a small
  // lower gasket where the shell actually has open boundary edges.
  const largest=canopyInnerMeshes.reduce((a,b)=>a.geometry.attributes.position.count>b.geometry.attributes.position.count?a:b);
  const seal=createCanopyLowerSeal(largest,aircraft,cockpitOffset);
  canvas.dataset.canopyLowerSeal=seal?'geometry':'authored-closed-rim';
  canvas.dataset.canopySealTriangles=String(seal?(seal.geometry.index?.count??seal.geometry.attributes.position.count)/3:0);
  if(seal){seal.layers.set(1);seal.userData.canopySeal=true;
   addEventListener('pagehide',()=>{seal.geometry.dispose();seal.material.dispose();},{once:true});
  }
  // Keep the authored frame depth. Matte, non-metallic rails should catch
  // window skylight without turning into black cut-outs or chrome borders.
  model.traverse(part=>{
   if(!part.isMesh||!/canopy.*frame/i.test(part.name))return;
   for(const material of (Array.isArray(part.material)?part.material:[part.material])){
    if(!material.isMeshStandardMaterial)continue;
    material.metalness=0;material.roughness=.58;material.envMapIntensity=.3;
    material.color.r=Math.max(.018,material.color.r);material.color.g=Math.max(.018,material.color.g);material.color.b=Math.max(.018,material.color.b);
    material.needsUpdate=true;
   }
  });
 }
 model.traverse(part=>{
  if(!part.isMesh||!part.visible||/glass|vario(face2|shadow)/i.test(part.name))return;
  let owner=part,isInstrument=false,isVisible=true;
  while(owner&&owner!==model){if(/^fgi_/i.test(owner.name)||owner===soaringComputer?.group)isInstrument=true;if(!owner.visible)isVisible=false;owner=owner.parent;}
  if(isInstrument&&isVisible&&!cockpitReflectionMeshes.includes(part))cockpitReflectionMeshes.push(part);
 });
 for(const part of cockpitReflectionMeshes)part.layers.disable(3);
 }catch(error){
  if(runtimeDisposed)return;
  console.warn(`${AIRCRAFT.name} model setup failed`,error);
  if(!aircraftVisualModel){
   buildFallbackSailplane();
  }
  environment.setForegroundObject(aircraft);
 }
}
loadSailplaneModel().finally(()=>setSetupStage('aircraft',1,'AIRCRAFT READY · LOADING PHYSICS'));

let fdm=null,running=false,runtimeDisposed=false,last=performance.now(),throttle=0;
const flightClock=createFlightClock();
const fixedDt=flightStepSeconds,startHeading=THREE.MathUtils.degToRad(AIRPORT.headingDeg),startAltitudeM=AIRPORT.startHeightAglFt*.3048,worldPosition=new THREE.Vector3(0,startAltitudeM,0),keys={};
const riverExtracts=import.meta.glob('../../river-data/*.json',{eager:true,import:'default'});
const riverExtract=riverExtracts[`../../river-data/${selectedLocation}.json`];
const regionalLakes=regionalLakeIndex?createRegionalLakes({scene:renderer.scene,processing:renderer.materials.processing,index:regionalLakeIndex,originElevation:AIRPORT.elevationM,renderBatches:bjorliRegionalLakes.renderBatches}):null;
addEventListener('pagehide',()=>regionalLakes?.dispose(),{once:true});
if(riverExtract?.rivers?.length)riverScenery=createRivers({scene,rivers:riverExtract.rivers,sampleHeight:(x,z)=>terrainAtWorld(x,z),isReady:()=>heightTileCache.size>0});
canvas.dataset.riverWays=String(riverExtract?.rivers?.length||0);
let soaringLandClass=selectedLocation==='bjorli'?bjorliLandClassAt:selectedLocation==='vaga'?createLandCoverIndex(VAGA_SCENERY_DATA):()=>0;
const moldeLandIndex=selectedLocation==='molde'?import('../scenery/molde/molde-vegetation.js')
 .then(({createMoldeVegetationMap})=>{
  const land=createMoldeVegetationMap(AIRPORT);soaringLandClass=land.landClassAt;
  return land;
 }).catch(error=>{console.warn('Molde land cover unavailable',error);return {};}):null;
const studioData=loadVegetation(selectedLocation);
const forestController=new AbortController();
function visualTreeHeight(x,z){
   const base=physicsTerrainMsl(x,z);
   if(base===null)return null;
   const h=alpineDetail?alpineDetail.sample(x,z,base):base;
   return (trollDetail?.detail?trollDetail.sample(AIRPORT.lat-z/111320,AIRPORT.lon+x/(111320*Math.cos(AIRPORT.lat*Math.PI/180)),h):h)-AIRPORT.elevationM;
  }
const landmarks=priorityLandmarks?createPriorityLandmarks(scene,imageryLods,
 stats=>{canvas.dataset.landmarks=JSON.stringify(stats);},environment.sunDirection):null;
const regionalSettlement=streamBjorli&&new URLSearchParams(location.search).get('scenery23')!=='0'
 ?createRegionalSettlement({scene,landmarks:!!landmarks,includeLocal:true,site:AIRPORT,rings:imageryLods,revision:terrainRevision,
   onChange:()=>vegetation?.refresh(),
   onStats:stats=>{canvas.dataset.regionalSettlement=JSON.stringify(stats);}})
 :null;
const rockField=streamBjorli&&terrainReliefEnabled.value&&!waterEditorMode&&!vegetationEditorMode&&
 new URLSearchParams(location.search).get('rockGeometry')!=='0'
 ?createRockField({
  scene,textures:bjorliGroundTextures(renderer.materials.sceneryLoader,atmosphereTier===3),
  rings:imageryLods,focus:terrainFocus,
  cover:(x,z)=>vegetation?.landCover?.(x,z),
  excluded:(x,z,y)=>y+AIRPORT.elevationM<2||regionalSettlement?.isExcluded(x,z)||
    gameplayCoast?.isSea(x,z)||hydro?.localWet(x,z)||isMappedWater(y+AIRPORT.elevationM,x,z)
 }):null;
if(rockField)canvas.rockStats=rockField.stats;
function createFlightForest(){
 // OSM masks and foliage load concurrently, separately from thermal land use.
 const masks={};
 let masksReady=false;
 loadFlightMasks(AIRPORT,riverExtract,selectedLocation==='vaga'?VAGA_SCENERY_DATA:null,moldeLandIndex,forestController.signal)
  .then(value=>{Object.assign(masks,value);masksReady=true;})
  .catch(error=>{if(!runtimeDisposed)console.warn('Vegetation exclusions unavailable',error);});
 return createVegetation({
  rockPlants:scenery26&&!vegetationEditorMode&&new URLSearchParams(location.search).get('scenery53')!=='0',
  scenery26,cinematicTrees:cinematicBjorli&&!vegetationEditorMode,canopy:forestRelief.canopy,
  scene,renderer,camera,location:AIRPORT,sunDirection:environment.sunDirection,terrainRevision,terrainRings:terrainStream?imageryLods:null,reliefMap:forestRelief.map,groundColour:forestColour,
  studioOnly:vegetationEditorMode,studioData:vegetationEditorMode||studioData.enabled?studioData:null,
  sampleLandClass:(x,z)=>soaringLandClass(x,z),
  isExcluded:(x,z,code)=>landmarks?.isExcluded(x,z)||masks.isExcluded(x,z,code)||!!regionalSettlement?.isExcluded(x,z),
  treesNear:(x,z,r)=>m74?clubhouseTrees:masks.treesNear?.(x,z,r),
  speciesAt:selectedLocation==='molde'?(x,z,roll)=>masks.speciesAt?.(x,z,roll)??2:null,
  // Use open IGN photography for a live snow/water veto and density cue.
  // The Esri mosaic remains a display layer, outside the derived dataset.
  sampleColor:selectedLocation==='aubenasson'?sampleTerrainImageryColor:null,
  sampleHeight:visualTreeHeight,
  isWater:(x,z,height)=>gameplayCoast?.isSea(x,z)||hydro?.localWet(x,z)||isMappedWater(height+AIRPORT.elevationM,x,z),
  isReady:()=>masksReady&&imageryLods.some(lod=>lod.mesh?.visible),
  applyCloudShade(shader){
   if(!terrainLightingTrial)return;
   terrainLightingTrial.apply(shader);
   shader.fragmentShader=shader.fragmentShader.replace('float cloudLight=1.0;','float cloudLight=groundCloudTransmission();');
  },
  onCounts:counts=>{
   if(m74)canvas.dataset.authoredTrees=counts.authoredTrees??0;
   canvas.dataset.vegetationNear=counts.near;canvas.dataset.vegetationMid=counts.mid;
   canvas.dataset.vegetationMappedRejected=counts.mappedRejected;canvas.dataset.vegetationClassifierRejected=counts.classifierRejected;
   canvas.dataset.vegetationMode=counts.mode;canvas.dataset.vegetationTreeTriangles=counts.treeTriangles;canvas.dataset.vegetationBatches=counts.batches;
   canvas.dataset.vegetationStats=JSON.stringify({...counts,bytes:counts.bytes+masks.bytes});
  }
 });
}
if(selectedLocation==='bjorli'||selectedLocation==='vaga'){
 const isBjorli=selectedLocation==='bjorli',mappedData=VAGA_SCENERY_DATA;
 const sampleHeight=(x,z)=>terrainAtWorld(x,z);
 const sceneryOptions={scene,terrainRings:terrainStream?imageryLods:null,getTerrainRevision:terrainRevision,onGroundRefresh:count=>{canvas.dataset.bjorliGroundRefreshes=count},sampleHeight:isBjorli?(x,z)=>(physicsTerrainMsl(x,z)??(terrainAtWorld(x,z)+AIRPORT.elevationM))-AIRPORT.elevationM:sampleHeight,isReady:()=>heightTileCache.size>0,onCounts:counts=>{canvas.dataset.sceneryBuildings=counts.buildings;canvas.dataset.sceneryRoads=counts.roads;canvas.dataset.sceneryCars=counts.cars;canvas.dataset.sceneryVisibleCars=counts.visibleCars}};
 vectorScenery=isBjorli?createBjorliScenery({...sceneryOptions,sampleWind:sampleAirfieldWind,windClock:()=>weatherTime+mast.elapsed,modernRoads:regionalSettlement?.modernRoads,localHomes:regionalSettlement?.localHomes,camera,mappedRiver,origin:AIRPORT.elevationM,riverTiles:hydro?.tiles,sunDirection:environment.sunDirection,sceneryLoader:renderer.materials.sceneryLoader}):createMappedScenery({...sceneryOptions,data:mappedData,name:'VAGA'});
}
if(selectedLocation==='schanis'){
 vectorScenery=createSchanisBuildings({
  scene,sampleHeight:(x,z)=>terrainAtWorld(x,z),isReady:()=>heightTileCache.size>0,
  onCounts:counts=>{canvas.dataset.sceneryBuildings=counts.buildings;canvas.dataset.sceneryRoads=0;canvas.dataset.sceneryCars=0;canvas.dataset.sceneryVisibleCars=0}
 });
}
let arrivalForest=false;
const arrivals=createArrivalScenery({
 scene,renderer,origin:AIRPORT,sites:scenerySites,rings:imageryLods,camera,revision:terrainRevision,
 sunDirection:environment.sunDirection,waterAt:(x,z)=>gameplayCoast?.isSea(x,z)||hydro?.localWet(x,z)||hydro?.level(x,z)!=null,riverTiles:hydro?.tiles,sampleHeight:terrainAtWorld,sampleWind:p=>sampleFlightAir(p,false),
 trees:()=>waterEditorMode||vegetationEditorMode?'off':q('#trees-setting').value,
 traffic:()=>q('#molde-traffic-setting').value!=='off',
 groundSpeed:()=>Math.abs(get('velocities/vg-fps'))*.3048,
 setLocalForest:value=>{
  arrivalForest=value;
  vegetation?.setEnabled(!value&&q('#trees-setting').value!=='off'&&!waterEditorMode);
 }
});
const ASK21=Object.freeze({stallDualKts:40,stallAirbrakeKts:42,minSinkKts:44,minSinkFpm:130,bestGlideKts:51,bestGlideRatio:33.5,approachKts:49,vaKts:97,vneKts:151});
let ELEVATOR_NEUTRAL=AIRCRAFT.elevatorNeutral;
let poweredControlNeutral={aileron:0,rudder:0};
const p51Handling=createP51HandlingController();
const VNE_KTS=AIRCRAFT.vneKts,STALL_KTS=AIRCRAFT.stallKts;
let windFromDeg=260,currentWindFrom=windFromDeg,baseWindKts=12,turbulence=.25,ridgeStrength=1,currentWindKts=baseWindKts,currentRidgeLift=0,currentOrographicLift=0,currentThermalLift=0,weatherTime=0,weatherOpen=false,resumeAfterWeather=false;
let assistantLevel=1,lastAssistantUpdate=-1;
let trailCount=0,lastTrailSample=-1;const thermalHistory=[];
let taskActive=false,taskStarted=false,taskIndex=0,taskStartTime=0,flightSeconds=0,taskElapsed=0,taskDistanceFlown=0,taskLowestAltitude=Infinity,taskClimbTotal=0,taskClimbSamples=0,taskPenaltySeconds=0,taskLastPosition=null,landingReported=false;
let varioSpeedMps=0,varioMechanicalMps=0,varioAverageMps=0,varioVolume=.55,varioAudioContext=null,varioOscillator=null,varioGain=null,varioAudible=0;
const variometer=createVariometer(),varioTone=createVarioTone();
let motorAudio=null,airflowAudio=null,airflowVolume=.55;
const guideSubtitle=document.createElement('div');guideSubtitle.className='radio-guide-subtitle';guideSubtitle.setAttribute('role','status');guideSubtitle.hidden=true;document.body.append(guideSubtitle);
const radioGuide=createRadioGuide({onStatus:status=>canvas.dataset.radioGuide=status,onSubtitle:text=>{guideSubtitle.textContent=text?`RADIO GUIDE · ${text}`:'';guideSubtitle.hidden=!text;}});
const firstThermal=createHomeChallenge();
let advancedThermal=null,previousAssistantLevel=null;
const terrainLiftGuide=createLiftGuide(scene),liftFlow=createLiftFlow(scene,canvas);
const liftFlowProbe=createLiftFlowProbe(scene,canvas);
const liftGuideSetting=q('#lift-guide-setting'),liftFlowKey=q('#lift-flow-key');
const liftBrightness=q('#lift-brightness-setting'),liftBrightnessQuick=q('#lift-brightness-quick');
const liftBrightnessLive=q('#lift-brightness-live'),liftBrightnessLiveValue=q('#lift-brightness-live-value');
const placeNamesSetting=q('#place-names-setting'),terrainFlowSetting=q('#terrain-flow-setting');
const placeLabels=createTerrainPlaceLabels(scene,AIRPORT,(x,z)=>(physicsTerrainMsl(x,z)??(AIRPORT.elevationM+terrainAtWorld(x,z)))-AIRPORT.elevationM);
canvas.tabIndex=-1;
const soaringMap=createSoaringMap({elevation:AIRPORT.elevationM,restoreFlightFocus:()=>canvas.focus({preventScroll:true})});
let homeCourse=null;
const missionHud=document.createElement('section');missionHud.className='first-thermal-hud';missionHud.hidden=true;
missionHud.innerHTML='<strong>Return to airfield</strong><h2 class="arrival"></h2><p></p><small></small><div class="choices"><button data-route="near">Nearby lift</button><button data-route="strong">Stronger lift</button><button data-route="home">Fly home</button></div><div><button data-action="retry">Retry course</button><button data-action="free">Free flight</button></div>';
document.body.append(missionHud);
const missionRing=new THREE.Mesh(new THREE.TorusGeometry(65,3,8,64),new THREE.MeshBasicMaterial({color:0xffce67,depthTest:true,transparent:true,opacity:.85}));scene.add(missionRing);missionRing.visible=false;
const challengeMarkers=['NEAR · WEAK','DETOUR · STRONG'].map(name=>{const group=new THREE.Group(),ring=missionRing.clone();ring.material=missionRing.material.clone();ring.visible=true;const label=new THREE.Sprite(new THREE.SpriteMaterial({map:taskLabelTexture(name),depthTest:true,depthWrite:false}));label.position.y=90;label.scale.set(240,45,1);group.add(ring,label);group.visible=false;scene.add(group);return group;});
const homeLabel=new THREE.Sprite(new THREE.SpriteMaterial({map:taskLabelTexture('HOME · AIRFIELD'),depthWrite:false}));homeLabel.position.y=95;homeLabel.scale.set(250,47,1);missionRing.add(homeLabel);
function launchFirstThermal(){if(!ready||AIRCRAFT.type==='powered')return;homeCourse??=makeHomeCourse(startHeading,terrainAtWorld);firstThermal.start(homeCourse);if(weatherOpen)toggleWeather(false);launchFlight(false);setAssistantLevel(0);if(!cockpitView)setAircraftView('cockpit');}
const firstThermalButton=document.createElement('button');firstThermalButton.textContent='CAN YOU MAKE IT HOME? · 3–5 MIN';firstThermalButton.className='secondary';firstThermalButton.title='Two lift choices. Limited height. Decide when to glide home. Authored challenge with a conservative arrival estimate.';firstThermalButton.hidden=AIRCRAFT.type==='powered';q('#intro-actions').append(firstThermalButton);firstThermalButton.onclick=launchFirstThermal;
const advancedThermalButton=document.createElement('button');
advancedThermalButton.className='secondary';advancedThermalButton.textContent='Advanced thermalling';
advancedThermalButton.hidden=AIRCRAFT.type==='powered';q('#intro-actions').append(advancedThermalButton);
const advancedBrief=document.createElement('section');
advancedBrief.className='first-thermal-hud';advancedBrief.hidden=true;
advancedBrief.innerHTML='<strong>Advanced thermalling</strong><p>Find the strongest part of the drifting thermal. Fly two full turns or more, then review your climb.</p>';
document.body.append(advancedBrief);
function launchAdvancedThermal(){
 if(!ready)return;
 firstThermal.reset();launchFlight(false,true);
 if(!cockpitView)setAircraftView('cockpit');
}
advancedThermalButton.onclick=launchAdvancedThermal;
missionHud.querySelector('[data-action="retry"]').onclick=launchFirstThermal;missionHud.querySelector('[data-action="free"]').onclick=()=>{firstThermal.reset();launchFlight(false);};
for(const button of missionHud.querySelectorAll('[data-route]'))button.onclick=()=>{if(button.dataset.route==='home')firstThermal.commit();else firstThermal.choose(button.dataset.route);};
function updateFirstThermal(dt){
 const active=running&&!weatherOpen&&!canopyInspectionPaused&&!document.hidden;
 firstThermal.update({p:worldPosition,bank:get('attitude/phi-rad'),climb:varioSpeedMps,thermal:currentThermalLift,dt,active,ground:terrainAtWorld(worldPosition.x,worldPosition.z),windEast:weatherFiltered?.east||0,windNorth:weatherFiltered?.north||0,height:terrainAtWorld});
 missionHud.hidden=!firstThermal.active;canvas.dataset.firstThermal=firstThermal.stage;
 const ended=['complete','failed'].includes(firstThermal.stage);missionRing.visible=firstThermal.active&&!ended;
 for(const marker of challengeMarkers)marker.visible=firstThermal.active&&!ended;
 if(!firstThermal.active)return;
 const target=firstThermal.target(),distance=Math.hypot(target.x-worldPosition.x,target.z-worldPosition.z);
 missionRing.position.set(firstThermal.home.x,firstThermal.home.y,firstThermal.home.z);missionRing.lookAt(camera.position);missionRing.material.color.set(0x7ee99a);
 challengeMarkers.forEach((marker,i)=>{const s=firstThermal.sources[i];marker.position.set(s.x,Math.max(terrainAtWorld(s.x,s.z)+100,worldPosition.y),s.z);marker.lookAt(camera.position);});
 const bearing=Math.atan2(target.x-worldPosition.x,-(target.z-worldPosition.z));
 const error=Math.atan2(Math.sin(bearing-get('attitude/psi-rad')),Math.cos(bearing-get('attitude/psi-rad')));
 const direction=Math.abs(error)<.15?'Ahead':error>0?'Turn right':'Turn left';
 const margin=Math.round(firstThermal.arrival),arrival=missionHud.querySelector('.arrival');arrival.textContent=`Arrival ${margin>=0?'+':''}${margin} m`;arrival.style.color=margin>30?'#99efa4':margin>=0?'#ffce67':'#ff9989';
 missionHud.querySelector('p').textContent=ended?firstThermal.result:firstThermal.stage==='glide'?'Committed to home. Cross the green airfield gate. You can still divert for lift.':`${firstThermal.core.name}: ${firstThermal.core.strength.toFixed(1)} m/s core. Take only the height you need, then commit.`;
 missionHud.querySelector('.choices').hidden=ended;
 for(const b of missionHud.querySelectorAll('[data-route]'))b.setAttribute('aria-pressed',String(b.dataset.route===(firstThermal.stage==='glide'?'home':firstThermal.core.id)));
 missionHud.querySelector('small').textContent=`${Math.floor(firstThermal.time/60)}:${String(Math.floor(firstThermal.time%60)).padStart(2,'0')} · ${ended?'Retry the same course':`${direction} · ${Math.round(distance)} m · estimated margin includes terrain/wind`}`;
}
let macCready=1,flapDegrees=0,speedToFlyKts=ASK21.bestGlideKts;
const controlInput={elevator:0,aileron:0,rudder:0};
const gamepadInput={elevator:0,aileron:0,rudder:0,airbrake:null,throttleDelta:0,absoluteThrottle:null};
let activeGamepadIndex=null,previousGamepadButtons=[],displayedGamepadId='';
const chaseCamera=createChaseCamera(),lookTarget=new THREE.Vector3(),upWorld=new THREE.Vector3(0,1,0);
const arcusAirbrakeInspection=new URLSearchParams(location.search).has('cockpitinspect')&&new URLSearchParams(location.search).has('airbrakeinspect');
const arcusDetailInspection=selectedAircraft==='arcus'&&new URLSearchParams(location.search).has('cockpitinspect')&&new URLSearchParams(location.search).has('detailinspect');
const arcusCrewInspection=arcusDetailInspection&&new URLSearchParams(location.search).has('crewinspect');
const arcusDetailTarget=new THREE.Vector3();
let cameraDragging=false,cameraPointerX=0,cameraPointerY=0,cameraOrbitYaw=0,cameraOrbitPitch=Math.atan2(4.7,14.6),cameraDistance=selectedAircraft==='arcus'?22:15.3,targetCameraDistance=selectedAircraft==='arcus'?22:15.3;
const defaultCockpitHorizontalFov=AIRCRAFT.cockpitFov||52;
let cockpitHorizontalFov=defaultCockpitHorizontalFov,targetCockpitHorizontalFov=defaultCockpitHorizontalFov;
let cockpitHeadYaw=0,cockpitHeadPitch=0,targetCockpitHeadYaw=0,targetCockpitHeadPitch=0;
const immersion=isAS33&&!cloudFilm&&!exploring?loadImmersion():undefined;
const cockpitHeadMotion=createPilotHeadMotion();
let cockpitEyeSway=0,cockpitEyeHeave=0,cockpitEyeFore=0,cockpitLagYaw=0,cockpitLagPitch=0,cockpitLagRoll=0;
let cockpitEyeExposure=1;
const cockpitLookDirection=new THREE.Vector3();
const cockpitClickRaycaster=new THREE.Raycaster(),cockpitClickPointer=new THREE.Vector2();
const soaringComputerPickCorners=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
function pointerHitsSoaringComputer(event){
 if(!cockpitView||!soaringComputer)return false;const bounds=canvas.getBoundingClientRect(),localX=event.clientX-bounds.left,localY=event.clientY-bounds.top;
 // The display is a very shallow mesh and can be missed by a strict raycast near
 // its bezel. Project its real moving corners into screen space to provide the
 // same reliable clickable area the pilot can actually see.
 const {group,pickWidth,pickHeight}=soaringComputer,halfWidth=pickWidth*.5,halfHeight=pickHeight*.5;group.updateWorldMatrix(true,false);
 soaringComputerPickCorners[0].set(-halfWidth,-halfHeight,0);soaringComputerPickCorners[1].set(halfWidth,-halfHeight,0);soaringComputerPickCorners[2].set(halfWidth,halfHeight,0);soaringComputerPickCorners[3].set(-halfWidth,halfHeight,0);
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,visible=false;
 for(const corner of soaringComputerPickCorners){group.localToWorld(corner);corner.project(camera);visible ||= corner.z>=-1&&corner.z<=1;const x=(corner.x+1)*.5*bounds.width,y=(1-corner.y)*.5*bounds.height;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}
 if(visible&&localX>=minX-14&&localX<=maxX+14&&localY>=minY-14&&localY<=maxY+14)return true;
 cockpitClickPointer.set(localX/bounds.width*2-1,-localY/bounds.height*2+1);cockpitClickRaycaster.setFromCamera(cockpitClickPointer,camera);return cockpitClickRaycaster.intersectObject(group,true).length>0
}
function recenterCockpitHead(){masterViews?.reset();targetCockpitHeadYaw=0;targetCockpitHeadPitch=0}
// Same-origin camera controls for the isolated side-by-side review viewer.
const discusReflectionComparison=['discus2c','as33me'].includes(selectedAircraft)&&new URLSearchParams(location.search).has('cockpitinspect')&&new URLSearchParams(location.search).has('reflectioncompare');
let discusReviewHeadX=0,discusPanelShadows=true;
if(discusReflectionComparison){
 document.body.classList.add('discus-reflection-comparison');

 addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='discus-instrument-review'||!running||!cockpitView||!discus2cVisual)return;
  const {id,gesture,direction}=event.data;
  if(!/^(radio(MHz|KHz|Volume|Swap|Memory|Monitor)|vario(Volume|MC|Up|Center|Down|Screen))$/.test(id??'')||!['click','rotate'].includes(gesture)||![1,-1].includes(direction))return;
  const accepted=discus2cVisual.control(id,gesture,direction),s=discus2cVisual.state.state;
  parent.postMessage({type:'discus-instrument-review-state',accepted,message:s.message,active:s.radioActive,standby:s.radioStandby,radioVolume:s.radioVolume,monitor:s.radioMonitor,memory:s.radioMemory,mc:s.mc,varioVolume:s.varioVolume,varioMode:s.varioMode,varioPage:s.varioPage,negativeTone:s.negativeTone,varioLinear:s.varioLinear},location.origin);
 });

 addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='discus-navigation-review'||!running||!cockpitView||!discus2cVisual)return;
  const action=event.data.action,s=discus2cVisual.state.state;
  if(action==='panel-shadows'){discusPanelShadows=!discusPanelShadows;}
  else if(action==='zoom-in'||action==='zoom-out')discus2cVisual.control('navKnob2','rotate',action==='zoom-in'?1:-1);
  else if(action==='north-up'||action==='track-up'){if(s.navNorthUp!==(action==='north-up'))discus2cVisual.control('navButton1','click',1);}
  else if(action!=='read')return;
  parent.postMessage({type:'discus-navigation-review-state',zoom:s.zoom,northUp:s.navNorthUp,page:s.navPage,panelShadows:discusPanelShadows},location.origin);
 });

 addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='discus-reflection-camera'||!running||!cockpitView)return;
  const {yaw,pitch,fov,head=0}=event.data;if(![yaw,pitch,fov,head].every(Number.isFinite))return;
  discusReviewHeadX=clamp(head,-.06,.06);
  targetCockpitHeadYaw=THREE.MathUtils.degToRad(clamp(yaw,-90,90));
  targetCockpitHeadPitch=THREE.MathUtils.degToRad(clamp(pitch,-55,45)-(AIRCRAFT.cockpitPitchDeg||0));
  targetCockpitHorizontalFov=clamp(fov,12,95);
  parent.postMessage({type:'discus-reflection-camera-ready'},location.origin);
 });
}

function resetCockpitEyeMotion(){cockpitHeadMotion.reset();cockpitEyeSway=cockpitEyeHeave=cockpitEyeFore=cockpitLagYaw=cockpitLagPitch=cockpitLagRoll=0}
canvas.style.cursor='grab';canvas.style.touchAction='none';
canvas.addEventListener('pointerdown',event=>{if(event.button!==0||!running||wingtipView)return;masterViews?.reset();canvas.focus({preventScroll:true});cameraPointerX=event.clientX;cameraPointerY=event.clientY;cameraDragging=true;canvas.setPointerCapture(event.pointerId);canvas.style.cursor='grabbing';event.preventDefault()});
canvas.addEventListener('pointermove',event=>{if(wingtipView){canvas.style.cursor='default';return}if(!cameraDragging){canvas.style.cursor=pointerHitsSoaringComputer(event)?'pointer':'grab';return}if(cockpitView){targetCockpitHeadYaw=clamp(targetCockpitHeadYaw-event.movementX*.0042,THREE.MathUtils.degToRad(-145),THREE.MathUtils.degToRad(145));targetCockpitHeadPitch=clamp(targetCockpitHeadPitch-event.movementY*.0038,THREE.MathUtils.degToRad(-65),THREE.MathUtils.degToRad(55))}else{cameraOrbitYaw-=event.movementX*.005;cameraOrbitPitch=clamp(cameraOrbitPitch+event.movementY*.0045,-.35,1.25)}});
const endCameraDrag=event=>{if(!cameraDragging)return;cameraDragging=false;canvas.style.cursor='grab';if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId)};
canvas.addEventListener('pointerup',event=>{const click=Math.hypot(event.clientX-cameraPointerX,event.clientY-cameraPointerY)<6;if(click&&pointerHitsSoaringComputer(event))openSoaringComputerPopout();endCameraDrag(event)});canvas.addEventListener('pointercancel',endCameraDrag);
canvas.addEventListener('pointermove',event=>{if(cameraDragging)elevatorTrim.hideTooltip();else if(elevatorTrim.hover(event,camera,cockpitView))canvas.style.cursor='pointer'});
canvas.addEventListener('pointerleave',()=>elevatorTrim.hideTooltip());
canvas.addEventListener('pointerup',event=>{if(event.button===0&&Math.hypot(event.clientX-cameraPointerX,event.clientY-cameraPointerY)<6)elevatorTrim.click(event,camera,cockpitView)});
canvas.addEventListener('dblclick',event=>{if(cockpitView){recenterCockpitHead();targetCockpitHorizontalFov=defaultCockpitHorizontalFov;event.preventDefault()}});
canvas.addEventListener('wheel',event=>{
 if(cockpitView)targetCockpitHorizontalFov=clamp(targetCockpitHorizontalFov*Math.exp(event.deltaY*.001),27,Math.max(72,defaultCockpitHorizontalFov));
 else if(!wingtipView)targetCameraDistance=clamp(targetCameraDistance*Math.exp(event.deltaY*.001),selectedAircraft==='arcus'&&new URLSearchParams(location.search).has('cockpitinspect')?(new URLSearchParams(location.search).has('detailinspect')?1.7:3.5):9.5,selectedAircraft==='arcus'?450:90);
 event.preventDefault();
},{passive:false});

async function loadText(path){let response=await fetch(path,{cache:'no-store'});if(!response.ok)throw new Error(`Could not load ${path}`);return response.text()}
function set(name,value){fdm.setPropertyValue(name,value)}
function get(name){if(!fdm)return 0;let value=fdm.getPropertyValue(name);return Number.isFinite(value)?value:0}
function startVarioAudio(){
 if(exploring)return;
 const AudioContextClass=window.AudioContext||window.webkitAudioContext;if(!AudioContextClass)return;
 if(!varioAudioContext){
  varioAudioContext=new AudioContextClass();varioOscillator=varioAudioContext.createOscillator();varioGain=varioAudioContext.createGain();
  varioOscillator.type='triangle';varioOscillator.frequency.value=480;varioGain.gain.value=0;varioOscillator.connect(varioGain).connect(varioAudioContext.destination);varioOscillator.start();
 }
 if(isMe&&!motorAudio)motorAudio=createElectricMotorAudio(varioAudioContext);
 if(!airflowAudio)airflowAudio=createAirflowAudio(varioAudioContext);
 if(['pa18','eurofox2k'].includes(selectedAircraft)&&!pistonAudio)pistonAudio=createPistonAudio(varioAudioContext);
 if(selectedAircraft==='p51d'&&!pistonAudio)pistonAudio=createPistonAudio(varioAudioContext,{sourceUrl:'/audio/p51d-rpm.wav',sections:[[.16,4]],referenceRpm:2700});
 radioGuide.attach(varioAudioContext);
 if(varioAudioContext.state==='suspended')varioAudioContext.resume().catch(()=>{});
}
// Preview/autostart may precede browser audio permission. Retry only on a real
// user gesture, using the same context as the variometer.
function unlockFlightAudio(){if(!runtimeDisposed&&running)startVarioAudio()}
addEventListener('pointerdown',unlockFlightAudio);
addEventListener('keydown',unlockFlightAudio);
function hideFlightAudio(){if(document.hidden){airflowAudio?.mute();motorAudio?.mute();pistonAudio?.mute();updateVarioAudio(false)}}
addEventListener('visibilitychange',hideFlightAudio);
function updateVarioAudio(active){
 if(AIRCRAFT.type==='powered')active=false;
 if(!varioAudioContext||!varioGain||!varioOscillator)return;
 const acoustic=variometer.read().audio;
 if(discus2cVisual&&!discus2cVisual.state.state.negativeTone&&acoustic<0)active=false;
 const now=varioAudioContext.currentTime,tone=varioTone.update(acoustic,now,active),frequency=tone.frequency,gain=tone.gain*(isMe&&as33Visual?
  (as33Visual.navigation.stage==='run'?as33Visual.navigation.volume/100:0):varioVolume);varioAudible=active?Math.min(1,gain/.035):0;
 varioOscillator.frequency.setTargetAtTime(frequency,now,.035);varioGain.gain.setTargetAtTime(gain,now,.012);
}
async function initFdm(){
 ui.status.textContent=`LOADING ${AIRCRAFT.name} PHYSICS…`;startButton.disabled=freeFlightButton.disabled=true;setSetupStage('physics',.08,`LOADING ${AIRCRAFT.name} FLIGHT PHYSICS`);
 const files=AIRCRAFT.fdmFiles?AIRCRAFT.fdmFiles.map(path=>({runtime:`aircraft/${AIRCRAFT.fdmModel}/${path}`,url:`/jsbsim-data/aircraft/${AIRCRAFT.fdmModel}/${path}`})):AIRCRAFT.type==='powered'?
  [{runtime:'aircraft/c172p/c172p.xml',url:'/jsbsim-data/aircraft/c172p/c172p.xml'},{runtime:'engine/eng_io320.xml',url:'/jsbsim-data/engine/eng_io320.xml'},{runtime:'engine/prop_75in2f.xml',url:'/jsbsim-data/engine/prop_75in2f.xml'}]:
  [{runtime:'aircraft/ask21/ask21.xml',url:'/jsbsim-data/aircraft/ask21/ask21.xml'},{runtime:'aircraft/ask21/Systems/ask21-aero.xml',url:'/jsbsim-data/aircraft/ask21/Systems/ask21-aero.xml'}];
 const contents=await Promise.all(files.map(file=>loadText(file.url)));
 setSetupStage('physics',.32,'COMPILING FLIGHT SIMULATOR');
 const createdFdm=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:wasmBinaryUrl,log:{console:false,stripAnsi:true}});
 // A Vite reload can dispose this page while WebAssembly is still compiling.
 // Destroy a late result instead of leaving its large linear memory orphaned.
 if(bjorliTerrain){
  const {x,z}=airborneDropoff();
  if(bjorliTerrain.elevationMsl(x,z)===null)await departureTerrain;
 }
 if(runtimeDisposed){createdFdm.destroy();return}fdm=createdFdm;setSetupStage('physics',.76,'CONFIGURING AIRCRAFT SYSTEMS');
 if(isMe)contents[0]=addMeTanks(electricAirframe(contents[0]));
 if(AIRCRAFT.fdmModel==='as33')contents[0]=withAs33WingAir(contents[0]);
 if(groundPractice)contents[0]=groundAirframe(contents[0],landingPractice);
 const towCg=modelCg(contents[0]);
 files.forEach((file,index)=>fdm.writeDataFile(file.runtime,AIRCRAFT.type==='sailplane'?withTowHook(contents[index],{cg:towCg}):contents[index]));
 fdm.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:AIRCRAFT.enginePath||'engine',systemsPath:AIRCRAFT.systemsPath||'systems'});fdm.setDt(fixedDt);
 if(!fdm.loadModel(AIRCRAFT.fdmModel))throw new Error(`JSBSim could not load ${AIRCRAFT.name}`);
 resetFlight(false);startButton.textContent='START TRAINING TASK';setSetupStage('physics',1,'FINALIZING SCENERY');
}
const towSite=towSiteForAirport(AIRPORT);
const towGround=(x,z)=>(physicsTerrainMsl(x,z)??(terrainAtWorld(x,z)+AIRPORT.elevationM))-AIRPORT.elevationM;
const aerotow=towSite&&AIRCRAFT.type==='sailplane'?createAerotow({scene,airport:AIRPORT,ground:towGround,site:towSite}):null;
const introTowLabel=`AIRPLANE TOW · ${AIRPORT.shortName.toUpperCase()} RUNWAY`;

const introTow=document.createElement('button');introTow.id='intro-aerotow';introTow.className='secondary';introTow.textContent=introTowLabel;introTow.hidden=!aerotow;q('#intro-actions').append(introTow);
function coldStart(mode=meLaunch?.groundRun?.mode??'cold'){
 if(!ready||!as33Visual?.master||!towSite)return;
 firstThermal.reset();launchFlight(false);
 const runway=launchRunway(towSite.runway,landingPractice?260:windFromDeg);
 const plan=landingPractice?practicePlan(runway,landingOptions):null;
 if(plan&&mode==='paved'&&plan.surface==='grass')plan.surface='dry';
 if(plan){
  Object.assign(controlInput,{aileron:0,elevator:0,rudder:0});
  const final=mode==='final';
  for(const [id,value] of [['direction',final?Math.round(plan.from):260],['speed',final?Math.hypot(plan.head,plan.cross):3]]){
   const input=q('#wind-'+id+'-setting');
   input.value=value;input.dispatchEvent(new Event('input'));
  }
  runwayMat.color.set(plan.surface==='wet'?0xabb9c4:0xffffff);
 }
 const {glider}=runwayTowPositions(towGround,runway);
 initializeTowAircraft(fdm,glider,AIRPORT,{headingDeg:runway.headingDeg});
 if(groundPractice)startGroundExercise(fdm,glider,AIRPORT,runway,towGround,mode,plan);
 gearCommand=gearPosition=1;set('gear/gear-cmd-norm',1);set('gear/gear-pos-norm',1);updateLandingGearVisual(1);
 worldPosition.copy(glider);aircraft.position.copy(glider);landingReported=true;throttle=0;
 ELEVATOR_NEUTRAL=AIRCRAFT.elevatorNeutral;
 meLaunch=createMeLaunch(as33Visual,electricDrive,runway,get,worldPosition,mode);
 if(groundPractice){
  meLaunch.groundRun=createGroundRun(meLaunch,get,set,mode,plan);
  meLaunch.groundRun.approach=mode==='final'&&!plan?.manual;
  meLaunch.step(0);meLaunch.groundRun.after(0);
  setAssistantLevel(0);
 }
 electricDrive.launch=meLaunch;
 if(mode==='cold'){
  meLaunch.open=true;discusCanopyOpen=1;
  as33Visual.panelControls.actuate('strap');
 }
 setAircraftView('cockpit');recenterCockpitHead();
 launchGuide=mountLaunchGuide(meLaunch,as33Visual,electricDrive,get,{
  mast:plan?mast:null,toggleMastView,
  compareField:m76&&plan?fieldComparison(location.href):null,
  focus:()=>canvas.focus(),flap:()=>as33Flap,airfield:AIRPORT.icao,restart:()=>coldStart(),exercise:coldStart,
  land:(options,mode)=>{landingOptions=options;coldStart(mode)},
  open:()=>{meLaunch.open=true;discusCanopyOpen=1;},
  end:()=>showFlightSummary(false,'Self-launch exercise complete')
 });
 flightClock.reset();canvas.focus();
}
if(isMe&&selectedLocation==='frya'&&!contestMode){
 const button=document.createElement('button');button.textContent='M69 · Fly a recorded track';
 button.onclick=()=>location.assign('/?location=frya&aircraft=as33me&m69=1');
 q('#intro-actions').append(button);
}
if(isMe&&towSite){
 const cold=document.createElement('button');
 cold.type='button';cold.id='me-cold';cold.textContent='Self-launch · Cold & dark';
 cold.onclick=()=>coldStart('cold');q('#intro-actions').prepend(cold);
 if(selectedLocation==='bjorli'&&!groundPractice){
  const practice=document.createElement('button');
  practice.textContent='M71 · Ground & landing';
  practice.onclick=()=>location.assign('/?location=bjorli&aircraft=as33me&cloudMode=m66&m71=1');
  q('#intro-actions').append(practice);
 }
 if(selectedLocation==='bjorli'&&!landingPractice){
  const landing=document.createElement('button');
  landing.textContent=m74?(m79?'M79':m78?'M78':m77?'M77':m76?'M76':m75?'M75':'M74')+' · Bjorli airfield':m73?'M73 · Bjorli ground detail':'M72 · Landing practice';
  landing.onclick=()=>location.assign('/?location=bjorli&aircraft=as33me&cloudMode=m66&m72=1');
  q('#intro-actions').append(landing);
 }
 if(m76&&landingPractice){
  const compare=document.createElement('button');
  compare.type='button';compare.className='secondary';
  compare.textContent=fieldComparison(location.href).label;
  compare.onclick=()=>location.assign(fieldComparison(location.href).href);
  introActions.append(compare);
 }
 if(landingPractice)cold.textContent=m74?(m79?'M79':m78?'M78':m77?'M77':m76?'M76':m75?'M75':'M74')+' scenery · Bjorli self-launch & landing':m73?'M73 · Bjorli self-launch & landing':'M72 · Set up landing practice';
 else if(groundPractice)cold.textContent='M71 · Ground, self-launch & landing';
 const launch=document.createElement('button');
 launch.type='button';launch.className='secondary';launch.textContent='Electric runway start';
 q('#intro-actions').append(launch);
 launch.onclick=()=>{
  if(!ready)return;
  firstThermal.reset();launchFlight(false);
  const {glider}=runwayTowPositions(towGround,towSite.runway);
  initializeTowAircraft(fdm,glider,AIRPORT,{headingDeg:towSite.runway.headingDeg});
  gearCommand=gearPosition=1;set('gear/gear-pos-norm',1);updateLandingGearVisual(1);
  worldPosition.copy(glider);aircraft.position.copy(glider);landingReported=true;
  ELEVATOR_NEUTRAL=AIRCRAFT.elevatorNeutral;flightClock.reset();canvas.focus();
 };
}
let preparingTow=false;
function syncTowTelemetry(){
 if(aerotow)canvas.dataset.aerotow=JSON.stringify(aerotow.telemetry());
}
async function prepareRunwayTow(){
 if(!aerotow||!ready||preparingTow)return;preparingTow=true;introTow.disabled=true;introTow.textContent='LOADING EUROFOX TOWPLANE…';
 try{await aerotow.load();if(runtimeDisposed)return;if(weatherOpen)toggleWeather(false);firstThermal.reset();launchFlight(false);
  const points=runwayTowPositions(towGround,towSite.runway),p=points.glider;initializeTowAircraft(fdm,p,AIRPORT,{headingDeg:towSite.runway.headingDeg});gearCommand=gearPosition=1;updateLandingGearVisual(1);throttle=0;ELEVATOR_NEUTRAL=AIRCRAFT.elevatorNeutral;controlInput.elevator=controlInput.aileron=controlInput.rudder=0;
  worldPosition.copy(p);aircraft.position.copy(p);aerotow.prepare(get,points);landingReported=true;flightClock.reset();canvas.focus();
 }catch(error){console.error('Aerotow could not start',error);ui.status.textContent='TOWPLANE COULD NOT LOAD · RETRY';}
 finally{preparingTow=false;introTow.disabled=false;introTow.textContent=introTowLabel;syncTowTelemetry();}
}
introTow.onclick=prepareRunwayTow;
function operateTow(){
 if(aerotow?.waiting)aerotow.start();
 else if(aerotow?.attached){
  as33Visual?.pullRelease();aerotow.release();
  set('external_reactions/flightline_tow/magnitude',0);
 }
}
function airborneDropoff(){
 if(cloudFilm)return cloudFilmStart;
 const plannedDropoff=fullFlightTest&&selectedLocation==='bjorli'?{x:-620,z:-265}:launchPlan?.location===selectedLocation?launchPlan.weather?.dropoff:null;
 const plannedHeight=fullFlightTest&&selectedLocation==='bjorli'?700:launchPlan?.location===selectedLocation?(launchPlan.weather?.['dropoff-height-ft']??1000):3000;
 return townArrival?andalsnesArrival(AIRPORT):flightStartPreview(selectedLocation,'free',selectedAircraft,terrainAtWorld,plannedDropoff,plannedHeight);
}
function initialGroundMsl({x,z}){
 if(!bjorliTerrain)return AIRPORT.elevationM+terrainAtWorld(x,z);
 const height=bjorliTerrain.elevationMsl(x,z);
 if(height===null)throw new Error('Bjorli launch elevation unavailable');
 return height;
}
function resetFlight(startFlight=false,advanced=false){
 if(startFlight&&replica&&!replica.live)return;
 if(startFlight&&replica?.live){
  weatherTime=replica.start;soaringWeather.setTime(weatherTime);replica.restart();
  for(const axis of ['north','east','down'])set('atmosphere/wind-'+axis+'-fps',0);
 }
 if(groundPractice)clearGround(set);
 mast.returnView=null;mast.automatic=false;
 launchGuide?.dispose();launchGuide=meLaunch=null;
 if(electricDrive)electricDrive.launch=null;
 flightClock.reset();
 flightFeedback.stop();flightCues.reset();airflowAudio?.mute();
 flightSeconds=0;simulationRate=1;rateInput.value="1";
 if(electricDrive){electricDrive.reset();set('external_reactions/me_drive/magnitude',0);set('external_reactions/me_mast/magnitude',0);}
 aerotow?.reset();if(fdm)set('external_reactions/flightline_tow/magnitude',0);

 finishRecording().catch(error=>console.warn('Previous flight recording could not be saved',error));
 if(pilotTrial){
  weatherTime=0;
  soaringWeather.setTime(0);
  for(const axis of ['north','east','down'])set('atmosphere/wind-'+axis+'-fps',0);
  q('#pilot-marker').textContent='Mark · F8';
  if(startFlight)setAircraftView('cockpit');
  lastRecordedFlight=null;
 }
 if(startFlight&&!cloudFilm)flightRecorder.start({...(pilotTrial?{trial:{id:pilotTrial.id,name:pilotTrial.name,protocol,weather:launchPlan.weather,
  headingDeg:AIRPORT.headingDeg,assistance:'realistic',seed:731},markers:[]}:{}),location:selectedLocation,name:AIRPORT.name,aircraft:AIRCRAFT.name,aircraftId:selectedAircraft,lat:AIRPORT.lat,lon:AIRPORT.lon,elevationM:AIRPORT.elevationM,...(advanced?{lesson:'advanced-thermalling'}:{}),conditions:pilotTrial?launchPlan.weather:Object.fromEntries(['condition-date','time-of-day','wind-direction-setting','wind-speed-setting','weather-preset','atmosphere-model','cloud-base','cloud-depth','cloud-cover','turbulence-setting','ridge-setting'].map(id=>[id,document.getElementById(id)?.value]))});
 const restartFirstThermal=startFlight&&firstThermal.active;
 firstThermal.reset();
 radioGuide.reset();
 if(AIRCRAFT.type==='powered')ELEVATOR_NEUTRAL=0;
 weatherTarget=weatherFiltered=null;nextWeatherSample=nextSoaringCloudSync=0;airBumps.reset();
 if(thermalWingLift){thermalWingLift.reset();set(thermalRollProperty,0);}
 waterBallast.reset();
 aircraftWingFlex?.reset();
 elevatorTrim.reset();
 const preview=replica?.live?contestStart:advanced?flightStartPreview(selectedLocation,'free',selectedAircraft,terrainAtWorld):airborneDropoff();
 const dropoff=bjorliTerrain&&Number.isFinite(preview.aglFt)?resolveBjorliDropoff(bjorliTerrain,preview):preview;
 advancedThermal=advanced?createAdvancedThermal(dropoff):null;
 if(advanced){previousAssistantLevel??=assistantLevel;setAssistantLevel(0);}
 else if(previousAssistantLevel!==null){setAssistantLevel(previousAssistantLevel);previousAssistantLevel=null;}
 const terrainFt=(dropoff.groundMslM??initialGroundMsl(dropoff))*3.28084;
 for(const [name,value] of AIRCRAFT.fdmInitProperties||[])set(name,value);
 discus2cVisual?.reset();Object.assign(discus2cInputs,{elevator:0,aileron:0,rudder:0,brake:0});as33Flap=as33FlapPosition=4;as33Visual?.reset();restoreSeat();clearMeInput();masterViews?.reset();discusCanopyOpen=0;Object.assign(eurofoxInputs,{doorL:0,doorR:0,choke:0,ignition:2});eurofoxVisual?.reset();eurofoxVisual?.setElectrical({masterOn:true,avionicsOn:true});arcusCanopy=arcusLock=0;Object.assign(arcusManual,{frontWindow:0,rearWindow:0,tow:0,vent:0});gearCommand=(AIRCRAFT.initialGear??(AIRCRAFT.name==='LS8'?0:1));if(advanced&&AIRCRAFT.retractableGear)gearCommand=0;gearPosition=gearCommand;set('gear/gear-cmd-norm',gearCommand);
 if(isAS33)set('gear/gear-pos-norm',gearCommand);
 updateLandingGearVisual(gearPosition);
 set('ic/h-sl-ft',(AIRPORT.elevationM+dropoff.y)*3.28084);set('ic/terrain-elevation-ft',terrainFt);set('ic/vt-kts',AIRCRAFT.initialSpeedKts);set('ic/gamma-deg',AIRCRAFT.initialGammaDeg);set('ic/alpha-deg',AIRCRAFT.initialAlphaDeg);set('ic/psi-true-deg',dropoff.headingDeg);set('ic/phi-deg',0);set('ic/lat-gc-deg',AIRPORT.lat-dropoff.z/111320);set('ic/long-gc-deg',AIRPORT.lon+dropoff.x/(111320*Math.cos(AIRPORT.lat*Math.PI/180)));if(usesLs8Dynamics)applyLs8LaunchTrim(set);fdm.runIc();
 flapDegrees=0;set('fcs/speedbrake-cmd-norm',0);set('fcs/flap-cmd-norm',0);set('fcs/pitch-trim-cmd-norm',0);set('fcs/roll-trim-cmd-norm',0);set('fcs/yaw-trim-cmd-norm',0);set('fcs/aileron-cmd-norm',0);set('fcs/elevator-cmd-norm',ELEVATOR_NEUTRAL);set('fcs/rudder-cmd-norm',0);throttle=AIRCRAFT.initialPower;if(AIRCRAFT.type==='powered'){set('fcs/mixture-cmd-norm',1);set('fcs/mixture-cmd-norm[0]',1);set('fcs/throttle-cmd-norm',throttle);set('fcs/throttle-cmd-norm[0]',throttle);set('propulsion/set-running',-1);cockpitUi.mc.textContent='0°'}controlInput.elevator=controlInput.aileron=controlInput.rudder=0;worldPosition.set(0,startAltitudeM,0);aircraft.position.copy(worldPosition);running=startFlight;
 worldPosition.set(dropoff.x,dropoff.y,dropoff.z);aircraft.position.copy(worldPosition);
 if(usesLs8Dynamics){
  const solution=solveLs8LaunchTrim({set,get,runIc:()=>fdm.runIc()});
  canvas.dataset.launchTrim=JSON.stringify(solution);
  if(!solution.converged)console.warn('LS8 launch equilibrium did not converge; using fallback launch settings.');
 }
 if(isAS33||selectedAircraft==='arcus'){const solution=solveArcusTrim({set,get,runIc:()=>fdm.runIc(),speedKts:AIRCRAFT.initialSpeedKts});ELEVATOR_NEUTRAL=solution.elevator;canvas.dataset.launchTrim=JSON.stringify(solution);if(!solution.converged)console.warn('Sailplane launch trim did not converge',solution);}
 if(AIRCRAFT.type==='powered'){
  fdm.doTrim(1);
  poweredControlNeutral={aileron:0,rudder:0};
  if(selectedAircraft==='p51d'){poweredControlNeutral=captureP51Neutral(get);p51Handling.reset();}
  else{
   set('fcs/roll-trim-cmd-norm',get('fcs/aileron-cmd-norm'));set('fcs/aileron-cmd-norm',0);
   set('fcs/yaw-trim-cmd-norm',get('fcs/rudder-cmd-norm'));set('fcs/rudder-cmd-norm',0);
  }
  // Retain the solved pitch trim and power; neutral stick is not zero trim.
  ELEVATOR_NEUTRAL=get('fcs/elevator-cmd-norm');throttle=clamp(get('fcs/throttle-cmd-norm'),0,1);
  canvas.dataset.launchTrim=JSON.stringify({aircraft:selectedAircraft,pitchTrim:get('fcs/pitch-trim-cmd-norm'),controlNeutral:poweredControlNeutral,throttle,alpha:get('aero/alpha-deg')});
 }
 compassDampedRoll=compassDampedPitch=compassDampedHeading=null;
 resetCockpitEyeMotion();
 varioSpeedMps=get('velocities/h-dot-fps')*.3048;varioMechanicalMps=varioAverageMps=varioSpeedMps;variometer.reset({altitudeM:get('position/h-sl-ft')*.3048,tasMps:get('velocities/vt-fps')*.3048,verticalMps:varioSpeedMps});varioTone.reset();trailCount=0;lastTrailSample=-1;thermalHistory.length=0;trailGeometry.setDrawRange(0,0);thermalCenter.classList.add('hidden');
 if(startFlight)companions.reset(worldPosition,startHeading);
 if(restartFirstThermal){
  weatherTime=0;
  if(weatherSnapshot){weatherSnapshot.loadedAt=0;weatherSnapshot.step=-1;}
  const p=homeCourse.start;
  set('ic/h-sl-ft',(p.y+AIRPORT.elevationM)*3.28084);set('ic/terrain-elevation-ft',initialGroundMsl(p)*3.28084);
  set('ic/lat-gc-deg',AIRPORT.lat-p.z/111320);set('ic/long-gc-deg',AIRPORT.lon+p.x/(111320*Math.cos(AIRPORT.lat*Math.PI/180)));fdm.runIc();
  worldPosition.set(p.x,p.y,p.z);aircraft.position.copy(worldPosition);firstThermal.start(homeCourse);
  variometer.reset({altitudeM:get('position/h-sl-ft')*.3048,tasMps:get('velocities/vt-fps')*.3048,verticalMps:get('velocities/h-dot-fps')*.3048});
 }
}
initFdm().catch(error=>{console.error(error);const memoryError=/out of memory|allocate wasm memory/i.test(String(error));ui.status.textContent=memoryError?'PHYSICS MEMORY FULL · RELOAD THIS TAB':`${AIRCRAFT.name} LOAD ERROR`;setSetupError(memoryError?'PHYSICS MEMORY FULL · RELOAD REQUIRED':'FLIGHT PHYSICS COULD NOT START')});
function resetTaskState(enabled){taskActive=enabled;taskStarted=false;taskIndex=0;taskStartTime=0;taskElapsed=0;taskDistanceFlown=0;taskLowestAltitude=Infinity;taskClimbTotal=0;taskClimbSamples=0;taskPenaltySeconds=0;taskLastPosition=worldPosition.clone();landingReported=false;taskUi.root.classList.toggle('hidden',!enabled);for(let i=0;i<taskMarkers.length;i++){const point=activeTask.points[i];taskMarkers[i].position.y=Math.max(terrainAtWorld(point.x,point.z)+4,4);taskMarkers[i].visible=enabled&&i===0}if(enabled){taskUi.progress.textContent='REACH START';taskUi.next.textContent=activeTask.points[0].name;taskUi.distance.textContent='—';taskUi.time.textContent='00:00'}}
function launchFlight(withTask,advanced=false){if(!ready)return;companionLaunchRequest++;companions.stop();startVarioAudio();resetFlight(true,advanced);resetTaskState(withTask);flightClock.reset();last=performance.now();summary.classList.add('hidden');intro.classList.add('hidden');if(new URLSearchParams(location.search).get('preview')==='cockpit'&&!cockpitView)setAircraftView('cockpit')}
startButton.onclick=()=>{firstThermal.reset();launchFlight(true);};freeFlightButton.onclick=()=>{firstThermal.reset();launchFlight(false);};
q('#start-companions').onclick=async()=>{if(!ready)return;const request=++companionLaunchRequest,button=q('#start-companions');button.disabled=true;button.textContent='LOADING FIVE LS8 COMPANIONS…';try{await companions.load();if(request===companionLaunchRequest&&!runtimeDisposed){launchFlight(false);companions.start(worldPosition,startHeading);}}catch(error){console.error('Companion aircraft could not load',error);ui.status.textContent='AI AIRCRAFT COULD NOT LOAD · PLEASE RETRY';}finally{button.disabled=false;button.textContent='AI SOARING COMPANIONS · 5 LS8s';}};
const rateInput=q('#simulation-rate');
let simulationRate=1;
rateInput.onchange=()=>{simulationRate=Number(rateInput.value);};
const weatherPanel=q('#weather-panel'),weatherToggle=q('#weather-toggle');
const flightHelp=createInFlightHelp();
addEventListener('pagehide',()=>flightHelp.dispose(),{once:true});
if(import.meta.hot)import.meta.hot.dispose(()=>flightHelp.dispose());
let weatherMenu=null;
function showMastWeather(open){
 const panel=weatherMenu?.panel;
 if(!panel)return;
 mast.editing=Boolean(open&&landingPractice&&meLaunch?.parked);
 if(mast.editing&&!mast.returnView){
  toggleMastView();
  mast.automatic=true;
 }else if(!mast.editing&&mast.automatic){
  if(mast.returnView)toggleMastView();
  mast.automatic=false;
 }
 panel.classList.toggle('mast-weather',mast.editing);
}
function toggleWeather(force,conditions=false){const wasOpen=weatherOpen;weatherOpen=force??!weatherOpen;if(weatherOpen){populateWaterPresets(q('#water-realism'));syncSharedWaterPresets().then(()=>populateWaterPresets(q('#water-realism'))).catch(()=>{});if(!wasOpen)resumeAfterWeather=running;running=false;Object.keys(keys).forEach(key=>keys[key]=0)}else {if(resumeAfterWeather)running=true;canvas.focus();}weatherPanel.classList.toggle('hidden',!weatherOpen||conditions);weatherMenu?.panel.classList.toggle('hidden',!weatherOpen||!conditions);showMastWeather(weatherOpen&&conditions)}
weatherToggle.onclick=()=>toggleWeather();q('#weather-close').onclick=()=>toggleWeather(false);
function bindWeatherSlider(id,valueId,format,onChange){const input=q(id),output=q(valueId),apply=()=>{const value=Number(input.value);output.textContent=format(value);onChange(value)};input.addEventListener('input',apply);apply()}
const rain=createRain({scene,camera}),rainVelocity=new THREE.Vector3(),canopyRainVelocity=new THREE.Vector3();let rainIntensity=0,rainTime=0;
addEventListener('pagehide',()=>rain.dispose(),{once:true});
const inspectionParams=new URLSearchParams(location.search);
// The scenery viewer is a paused Bjorli replay. Keep its light and tree
// choices independent of the pilot's saved weather settings.
const inspectScenery=isMe&&selectedLocation==='bjorli'&&streamBjorli&&canopyInspectionPaused&&
 inspectionParams.has('sceneryreview')&&inspectionParams.get('viewtrack')==='replay'&&
 inspectionParams.get('preview')==='cockpit';
if(selectedLocation==='bjorli'||contestMode){
 q('#weather-preset').add(new Option('FRYA · 24 MAY 2026','frya'));
 q('#atmosphere-model').add(new Option('Frya · 24 May 2026','frya'));
}
const weatherControlIds=['weather-preset','time-of-day','cloud-renderer','cloud-quality','cloud-realism','cloud-cover','cloud-base','cloud-depth','high-cloud-cover','high-cloud-base','visibility-setting','wind-direction-setting','wind-speed-setting','turbulence-setting','ridge-setting','vario-volume','airflow-volume','vario-damping','trees-setting','rain-setting'],weatherStorageKey='flightline-weather-v10';
const weatherDefaults={'weather-preset':'soaring','time-of-day':14,'cloud-renderer':'volumetric','cloud-quality':'cinematic','cloud-realism':86,'cloud-cover':38,'cloud-base':1600,'cloud-depth':1450,'high-cloud-cover':18,'high-cloud-base':6500,'visibility-setting':95,'wind-direction-setting':260,'wind-speed-setting':12,'turbulence-setting':25,'ridge-setting':100,'vario-volume':55};
weatherControlIds.push('lift-guide-setting','lift-brightness-setting','thermal-opacity','atmosphere-model','terrain-flow-setting');
weatherControlIds.push('condition-date');
weatherControlIds.push('molde-traffic-setting','place-names-setting','lens-flare-setting');
weatherControlIds.push('water-realism');
weatherDefaults['water-realism']=selectedLocation==='molde'||sharedSea?'summer':'standard';
populateWaterPresets(q('#water-realism'));
weatherControlIds.push('water-sky-detail');
weatherDefaults['water-sky-detail']='1';
for(const [id,value] of Object.entries(weatherDefaults))if(q(`#${id}`))q(`#${id}`).value=value;
if(cloudFilm)for(const [id,value] of Object.entries(cloudFilmWeather))q('#'+id).value=value;
if(!contestMode&&!cloudFilm&&!inspectScenery)try{const saved=JSON.parse(localStorage.getItem(weatherStorageKey)||'{}');for(const id of weatherControlIds)if(saved[id]!=null&&q(`#${id}`))q(`#${id}`).value=saved[id]}catch{}
if(groundPractice){
 q('#wind-direction-setting').value='260';q('#wind-speed-setting').value='3';q('#turbulence-setting').value='8';
}
if(launchPlan?.weather)for(const id of weatherControlIds){const input=q(`#${id}`),value=launchPlan.weather[id];if(value!=null){if(input.type==='date'){if(validConditionDate(value))input.value=value;}else if(input.tagName==='SELECT'){if([...input.options].some(o=>o.value===String(value)))input.value=value;}else if(input.tagName==='BUTTON'){input.value=String(value)==='0'?'0':'1';}else if(Number.isFinite(Number(value)))input.value=clamp(Number(value),Number(input.min),Number(input.max));}}
const saveWeatherSettings=()=>{if(groundPractice||contestMode||cloudFilm||inspectScenery||pilotTrial)return;try{localStorage.setItem(weatherStorageKey,JSON.stringify(Object.fromEntries(weatherControlIds.map(id=>[id,q(`#${id}`).value]))))}catch{}};
// Imported profiles are session snapshots, never silently restored as presets.
if(!q('#weather-preset').value)q('#weather-preset').value='custom';
if(!q('#atmosphere-model').value)q('#atmosphere-model').value='fair';
for(const id of weatherControlIds){const input=q(`#${id}`);input.addEventListener(input.tagName==='SELECT'?'change':'input',saveWeatherSettings)}
bindWeatherSlider('#thermal-opacity','#thermal-opacity-value',value=>`${value}%`,()=>{});
bindWeatherSlider('#lift-brightness-setting','#lift-brightness-value',value=>`${value}%`,value=>{
 liftFlow.setFarBrightness(value);
 liftBrightnessLive.value=value;
 liftBrightnessLiveValue.textContent=`${value}%`;
});
liftBrightnessLive.addEventListener('input',()=>{
 liftBrightness.value=liftBrightnessLive.value;
 liftBrightness.dispatchEvent(new Event('input'));
});
liftBrightnessLive.addEventListener('pointerup',()=>canvas.focus({preventScroll:true}));
liftBrightnessQuick.addEventListener('keydown',event=>{
 if(event.key!=='Escape'||!liftBrightnessQuick.open)return;
 event.stopPropagation();
 liftBrightnessQuick.open=false;
 canvas.focus({preventScroll:true});
});
let nearTrees=false;
function treeScale(){
 const automatic=m76&&adaptiveField&&q('#trees-setting').value==='on';
 return fieldTreeScale(nearTrees,automatic)*(automatic?1-.08*pressureTier:1);
}
function applyTreesSetting(){
 const mode=q('#trees-setting').value;
 const enabled=(mode!=='off'||vegetationEditorMode)&&!waterEditorMode;
 if(enabled&&!vegetation)vegetation=createFlightForest();
 if(enabled)vegetation.setSettings({quality:mode==='on'?'high':mode,adaptive:mode==='on'&&!vegetationEditorMode,...(m73?{lodScale:treeScale()}:{})});
 vegetation?.setEnabled(enabled&&!arrivalForest);canvas.dataset.treesEnabled=String(enabled);
}
q('#trees-setting').addEventListener('change',applyTreesSetting);applyTreesSetting();
const lensFlareSetting=q('#lens-flare-setting');
function applyLensFlare(){renderer.lensFlare=lensFlareSetting.value!=='off';}
lensFlareSetting.addEventListener('change',applyLensFlare);
applyLensFlare();
const applyMoldeTraffic=()=>{const enabled=q('#molde-traffic-setting').value!=='off';moldeTraffic?.setEnabled(enabled);q('#molde-traffic-status').textContent=enabled?'Simulated cars following mapped Molde roads.':'Molde road traffic is off.';};q('#molde-traffic-setting').addEventListener('change',applyMoldeTraffic);applyMoldeTraffic();
if(selectedLocation!=='molde'){q('#molde-traffic-setting').closest('.weather-row').style.display='none';q('#molde-traffic-status').hidden=true;}
bindWeatherSlider('#airflow-volume','#airflow-volume-value',v=>`${v}%`,v=>airflowVolume=v/100);
bindWeatherSlider('#vario-damping','#vario-damping-value',v=>`${v.toFixed(1)} s`,v=>variometer.setDamping(v));
bindWeatherSlider('#guide-volume','#guide-volume-value',v=>v?`${v}%`:'OFF',v=>radioGuide.setVolume(v/100));
const applyRainVisibility=()=>environment.setVisibility(rainVisibility(Number(q('#visibility-setting').value),rainIntensity));
bindWeatherSlider('#rain-setting','#rain-value',v=>v?`${v}%`:'OFF',v=>{rainIntensity=v/100;applyRainVisibility()});
let cloudBaseSetting=Number(q('#cloud-base').value),cloudDepthSetting=Number(q('#cloud-depth').value),highCloudCoverSetting=Number(q('#high-cloud-cover').value),highCloudBaseSetting=Number(q('#high-cloud-base').value);const updateCloudLayer=()=>{const model=q('#atmosphere-model').value,layer=model==='legacy'?{base:cloudBaseSetting,depth:cloudDepthSetting}:atmosphericCloudLayer(model,cloudDepthSetting);environment.setCloudLayer(layer.base,layer.depth);},updateHighCloudLayer=()=>environment.setHighCloudLayer(highCloudCoverSetting/100,highCloudBaseSetting);
q('#atmosphere-model').addEventListener('change',()=>{updateCloudLayer();q('#atmosphere-status').textContent='Atmosphere selected. Resume flight to update live ceiling and timing diagnostics.';});
q('#cloud-renderer').addEventListener('change',event=>environment.setCloudRendering(event.target.value));q('#cloud-quality').addEventListener('change',event=>environment.setCloudQuality(event.target.value));
const applyConditionTime=()=>environment.setTimeOfDay(Number(q('#time-of-day').value),true,conditionInstant(q('#condition-date').value,Number(q('#time-of-day').value),selectedLocation));
q('#condition-date').addEventListener('input',applyConditionTime);
bindWeatherSlider('#time-of-day','#time-of-day-value',v=>{const hours=Math.floor(v),minutes=Math.round((v-hours)*60);return`${String(hours).padStart(2,'0')}:${String(minutes).padStart(2,'0')}`},applyConditionTime);
bindWeatherSlider('#cloud-realism','#cloud-realism-value',v=>`${v}%`,v=>environment.setCloudRealism(v/100));bindWeatherSlider('#cloud-cover','#cloud-cover-value',v=>`${v}%`,v=>environment.setCloudCover(v/100));bindWeatherSlider('#cloud-base','#cloud-base-value',v=>`${v} m`,v=>{cloudBaseSetting=v;updateCloudLayer()});bindWeatherSlider('#cloud-depth','#cloud-depth-value',v=>`${v} m`,v=>{cloudDepthSetting=v;updateCloudLayer()});bindWeatherSlider('#high-cloud-cover','#high-cloud-cover-value',v=>`${v}%`,v=>{highCloudCoverSetting=v;updateHighCloudLayer()});bindWeatherSlider('#high-cloud-base','#high-cloud-base-value',v=>`${v} m`,v=>{highCloudBaseSetting=v;updateHighCloudLayer()});bindWeatherSlider('#visibility-setting','#visibility-value',v=>`${v} km`,v=>environment.setVisibility(v));bindWeatherSlider('#wind-direction-setting','#wind-direction-value',v=>`${v}°`,v=>{windFromDeg=v;environment.setWindDirection(v)});bindWeatherSlider('#wind-speed-setting','#wind-speed-value',v=>`${v} kt`,v=>{baseWindKts=v;environment.setWindSpeed(v)});bindWeatherSlider('#turbulence-setting','#turbulence-value',v=>`${v}%`,v=>turbulence=v/100);bindWeatherSlider('#ridge-setting','#ridge-value',v=>`${v}%`,v=>ridgeStrength=v/100);bindWeatherSlider('#vario-volume','#vario-volume-value',v=>`${v}%`,v=>varioVolume=v/100);
q('#visibility-setting').addEventListener('input',applyRainVisibility);applyRainVisibility();
const weatherPresets={
 frya:fryaDay,
 blue:{'cloud-cover':4,'cloud-base':2100,'cloud-depth':650,'high-cloud-cover':0,'high-cloud-base':7000,'visibility-setting':130,'wind-speed-setting':7,'turbulence-setting':18,'ridge-setting':75},
 soaring:{'cloud-cover':38,'cloud-base':1600,'cloud-depth':1450,'high-cloud-cover':18,'high-cloud-base':6500,'visibility-setting':95,'wind-speed-setting':12,'turbulence-setting':25,'ridge-setting':100},
 wave:{'cloud-cover':12,'high-cloud-cover':18,'high-cloud-base':6500,'visibility-setting':110,'wind-speed-setting':22,'turbulence-setting':32,'ridge-setting':100,'terrain-flow-setting':'on'},
 streets:{'terrain-flow-setting':'on','cloud-cover':62,'cloud-base':1450,'cloud-depth':1850,'high-cloud-cover':8,'high-cloud-base':7000,'visibility-setting':90,'wind-speed-setting':18,'turbulence-setting':42,'ridge-setting':120},
 cirrus:{'cloud-cover':32,'cloud-base':1750,'cloud-depth':1250,'high-cloud-cover':72,'high-cloud-base':6750,'visibility-setting':105,'wind-speed-setting':14,'turbulence-setting':22,'ridge-setting':90},
 front:{'cloud-cover':70,'cloud-base':1200,'cloud-depth':2000,'high-cloud-cover':88,'high-cloud-base':5000,'visibility-setting':55,'wind-speed-setting':22,'turbulence-setting':48,'ridge-setting':125},
 overcast:{'cloud-cover':96,'cloud-base':850,'cloud-depth':800,'high-cloud-cover':35,'high-cloud-base':4750,'visibility-setting':35,'wind-speed-setting':16,'turbulence-setting':35,'ridge-setting':80}
};
q('#weather-preset').addEventListener('change',event=>{
 const name=event.target.value,preset=weatherPresets[name];if(!preset)return;
 weatherImportRequest++;weatherSnapshot=null;environment.setWeatherFronts(null);delete canvas.dataset.liveWeather;
 const model=q('#atmosphere-model');
 model.value=name==='frya'?'frya':name==='blue'?'blue':name==='wave'||name==='overcast'?'stable':'fair';
 applySoaringAirMass();
 environment.setHighCloudLayer(highCloudCoverSetting/100,highCloudBaseSetting,0);
 weatherMenu.active(null);
 weatherSourceStatus.textContent='Manual weather preset active.';
 for(const [id,value] of Object.entries(preset)){const input=q(`#${id}`);input.value=value;input.dispatchEvent(new Event('input'));}
 saveWeatherSettings();
});
environment.setCloudRendering(q('#cloud-renderer').value);environment.setCloudQuality(q('#cloud-quality').value);
// Hidden legacy inputs remain adapters for import/rendering, never independent
// custom-weather authorities. Do not overwrite explicit imported snapshots.
function applySoaringAirMass(){
 const model=q('#atmosphere-model').value;if(model==='imported')return;
 const derived=soaringCloudSettings(model);
 if(cloudFilm)derived['cloud-cover']=String(cloudFilmWeather['cloud-cover']);
 for(const [id,value] of Object.entries(derived))q('#'+id).value=value;
 cloudBaseSetting=Number(derived['cloud-base']);cloudDepthSetting=Number(derived['cloud-depth']);
 highCloudCoverSetting=Number(derived['high-cloud-cover']);highCloudBaseSetting=Number(derived['high-cloud-base']);
 ridgeStrength=1;
 environment.setCloudCover(Number(derived['cloud-cover'])/100);
 environment.setCloudLayer(cloudBaseSetting,cloudDepthSetting);updateHighCloudLayer();
 q('#rain-setting').dispatchEvent(new Event('input'));
 environment.setCloudRealism(.86);
 q('#atmosphere-status').textContent=cloudDepthSetting>0
  ?`Estimated cloud base ${Math.round(cloudBaseSetting)} m above airfield / ${Math.round(cloudBaseSetting+AIRPORT.elevationM)} m MSL. Cloud depth limited by the air-mass inversion.`
  :'Dry air: no convective clouds. Blue thermals can still form over heated terrain.';
}
q('#atmosphere-model').addEventListener('change',()=>{
 if(q('#atmosphere-model').value==='frya'){
  q('#weather-preset').value='frya';
  q('#weather-preset').dispatchEvent(new Event('change'));
 }else applySoaringAirMass();
});
applySoaringAirMass();
let weatherImportRequest=0,weatherSnapshot=null;
const weatherSourceStatus=q('#weather-source-status');
weatherMenu=createWeatherMenu({regional:selectedLocation==='bjorli',met:!!metCell(AIRPORT),legacySnapshots,open:()=>toggleWeather(true,true),close:()=>toggleWeather(false)});
const cloudComparison=document.createElement('div');
cloudComparison.className='weather-row';
cloudComparison.innerHTML='<label for="cloud-comparison">CLOUD MODE</label><select id="cloud-comparison" style="display:block;width:100%;margin-top:8px"><option value="soaring">Soaring weather</option><option value="conditions">Weather profile</option><option value="takram">Takram Vanilla</option></select><small></small>';
if(plumeModeAvailable)cloudComparison.querySelector('select').add(new Option('M66 · Takram parcel transport','m66'));
if(plumeModeAvailable)cloudComparison.querySelector('select').add(new Option('M65 · Takram advected moisture','m65'));
if(plumeModeAvailable)cloudComparison.querySelector('select').add(new Option('M64 · Takram thermal continuity','m64'));
if(plumeModeAvailable)cloudComparison.querySelector('select').add(new Option('M63 · Takram 3D moisture','moisture'));
if(plumeModeAvailable)cloudComparison.querySelector('select').add(new Option('M62 · Takram thermal weather','thermal-map'));
if(plumeModeAvailable)cloudComparison.querySelector('select').add(new Option('M60 · Thermal plumes','plumes'));
if(plumeModeAvailable)cloudComparison.querySelector('select').add(new Option('M61 · Convective volumes','convection'));
q('#conditions-active').after(cloudComparison);
// A saved experimental renderer must not silently override the return
// to Vanilla. Flight and Explorer share subsequent explicit selections.
const playableBjorli=plumeModeAvailable&&selectedLocation==='bjorli'&&!cloudFilm&&!pilotTrial&&
 !inspectionParams.has('foundation')&&(exploring||(!canopyInspectionPaused&&!inspectionParams.has('viewtrack')));
const cloudModeKey=playableBjorli?'flightline-bjorli-cloud-mode':'flightline-cloud-mode';
let savedCloudMode=playableBjorli?'takram':'soaring';
if(!cloudFilm&&(!inspectScenery||exploring)&&!pilotTrial)try{savedCloudMode=localStorage.getItem(cloudModeKey)||savedCloudMode;}catch{}
function applyPlayableCloudMode(mode){
 const selected=mode==='conditions'||mode==='takram'||(plumeModeAvailable&&(mode==='plumes'||mode==='convection'||mode==='moisture'||mode==='m64'||mode==='m65'||mode==='m66'||mode==='thermal-map'))?mode:'soaring';
 const advected=selected==='m65'||selected==='m66';
 environment.setCloudComparisonMode(selected==='m64'||advected?'moisture':selected,advected);q('#cloud-comparison').value=selected;
 cloudComparison.querySelector('small').textContent=selected==='takram'
  ?'Clouds follow local weather. Thermal lift remains active, but individual clouds do not mark lift cores.'
  :selected==='m66'?'Local wind carries heat and moisture between rising cores. Cloud growth depends on how much moist air reaches condensation.'
  :selected==='m65'?'Cloud bases follow drifting thermals and moisture from the ground. Fading cloud can outlast the lift.'
  :selected==='m64'?'Fresh cloud bases follow connected updrafts and wind drift. Older cloud can linger as lift weakens.'
  :selected==='moisture'?'Nearby Takram cumulus follow rising parcels, condensation and wind shear. Older cloud can outlast the lift.'
  :selected==='thermal-map'?'Takram weather follows condensation from rising air. Clouds can linger after lift fades, and dry lift can be invisible.'
  :selected==='convection'?'Layered moisture and light follow evolving thermal sources. Residual cloud can persist after lift fades.'
  :selected==='plumes'?'Experimental cumulus with a shared base and wind-sheared plumes. Lift can fade before clouds clear.'
  :selected==='soaring'
  ?'Nearby cumulus can grow with rising air, drift and linger after lift fades. Look for fresh growth.'
  :'Weather-profile heights and native shapes, without thermal coverage modulation. Soaring physics remains active.';
}
applyPlayableCloudMode(inspectionParams.get('cloudMode')||savedCloudMode);
// Use the same render-only skies for the two paused inspection cameras.
const inspectionSky=inspectionParams.get(isMe?'meacceptance':'arcusacceptance');
if((isMe||selectedAircraft==='arcus')&&inspectionParams.has('cockpitinspect')&&Object.hasOwn(arcusAcceptanceCases,inspectionSky)){
 const fixture=arcusAcceptanceCases[inspectionSky];
 const time=conditionInstant('2026-06-19',fixture.hour,selectedLocation);
 canvas.dataset[isMe?'meAcceptance':'arcusAcceptance']=JSON.stringify(applyArcusAcceptanceCase(environment,inspectionSky,time));
}
q('#cloud-comparison').onchange=event=>{applyPlayableCloudMode(event.target.value);try{localStorage.setItem(cloudModeKey,event.target.value);}catch{}};
weatherMenu.onCustom(()=>{
 if(weatherSnapshot?.session){
  for(const id of ['wind-speed-setting','wind-direction-setting','visibility-setting','time-of-day'])q('#'+id).dispatchEvent(new Event('input'));
 }
 weatherImportRequest++;weatherSnapshot=null;environment.setWeatherFronts(null);delete canvas.dataset.liveWeather;
 q('#atmosphere-model').value='fair';q('#atmosphere-model').dispatchEvent(new Event('change'));
 q('#atmosphere-model option[value="imported"]')?.remove();
 environment.setHighCloudLayer(Number(q('#high-cloud-cover').value)/100,highCloudBaseSetting,0);
 applyConditionTime();
 weatherSourceStatus.textContent='Custom weather active. Imported atmosphere and middle layer cleared; surface sliders retained.';
 weatherMenu.active(null);saveWeatherSettings();
});
q('#weather-source').addEventListener('change',()=>{
 weatherImportRequest++;
 weatherSourceStatus.textContent='Import selection changed. Active conditions are unchanged until a snapshot loads successfully.';
});
let routeWeatherSession;
function applyRouteWeather(s){
 const fronts=s.profile.fronts;
 environment.setWeatherFronts(fronts);
 const {profile,wind,direction,cover,midCover,highCover,timestamp,localHour,lat,lon,stations,stale}=s;
 setImportedAtmosphere(profile);
 const select=q('#atmosphere-model');
 if(!select.querySelector('[value="imported"]'))select.add(new Option('Imported · estimated atmospheric profile','imported'));
 select.value='imported';q('#weather-preset').value='custom';
 // Keep exact vectors for the FDM. Sliders are capped, rounded displays only.
 baseWindKts=wind;windFromDeg=direction;weatherSnapshot.localHourExact=localHour;
 environment.setWindSpeed(wind);environment.setWindDirection(direction);
 environment.setTimeOfDay(localHour,true,timestamp,s);
 const layer=atmosphericCloudLayer('imported',4000);
 // A stratiform forecast deck can persist even when parcels cannot reach
 // condensation. Its estimated thickness must never increase thermal lift.
 weatherSnapshot.cloudBase=layer.base;
 environment.setCloudLayer(layer.base,Math.max(layer.depth,350*cover/100),true);
 environment.setCloudCover(cover/100);
 environment.setHighCloudLayer(highCover/100,6500,midCover/100);
 rainIntensity=1-Math.exp(-s.rainMm/3);
 environment.setVisibility(rainVisibility(s.visibility,rainIntensity));
 const time=new Date(timestamp).toLocaleTimeString('en-GB',{timeZone:s.timezone,hour:'2-digit',minute:'2-digit'});
 for(const [id,value] of Object.entries({'cloud-cover':cover,'high-cloud-cover':highCover,'rain-setting':rainIntensity*100,'visibility-setting':s.visibility,'wind-speed-setting':wind,'wind-direction-setting':direction,'time-of-day':localHour}))q('#'+id).value=value;
 q('#wind-speed-value').textContent=wind.toFixed(1)+' kt';q('#wind-direction-value').textContent=Math.round(direction)+'°';
 q('#visibility-value').textContent=s.visibility.toFixed(1)+' km';q('#time-of-day-value').textContent=time;
 const frostStatus={unconfigured:'Frost not configured',unavailable:'Frost unavailable',unauthorized:'Frost authorization failed',ok:'No eligible nearby reports'}[s.reportStatus];
 const shortLabel=stale||stations.length&&s.reportStatus!=='ok'?'CACHED':stations.length?'LIVE':'FORECAST';
 const routeLabel=shortLabel+' · '+new Date(timestamp).toLocaleDateString('en-GB',{timeZone:s.timezone})+' '+time+' Norway · '+lat.toFixed(3)+'° N '+lon.toFixed(3)+'° E';
 weatherMenu.active({routeLabel,shortLabel});
 weatherSourceStatus.textContent=s.provider+' '+(stale?'cached ':'')+'forecast · '+(stations.length?'Frost reports (age) '+stations.join(', ')+(s.reportStatus==='ok'?'':' · '+frostStatus):'Forecast only · '+frostStatus)+' · '+profile.temperature.toFixed(1)+'°C · '+Math.round(direction)+'° at '+wind.toFixed(1)+' kt · Low / middle / high clouds '+[cover,midCover,highCover].map(n=>Math.round(n)+'%').join(' / ');
 const low=fronts?.points.map(v=>v.low*100);
 const extent=low?[Math.min(...low),Math.max(...low)]:null;
 if(extent)weatherSourceStatus.textContent+=' · Regional low cover '+extent.map(Math.round).join('–')+'%';
 canvas.dataset.liveWeather=JSON.stringify({timestamp,lat,lon,wind,direction,cover,midCover,highCover,stations,stale,extent,frost:s.reportStatus});
}
function advanceRouteWeather(route,elapsed){
 void route.session.refresh(worldPosition).catch(()=>{}); // Sampling marks expired columns as cached.
 let sample;
 try{sample=route.session.sample(worldPosition,route.start+elapsed*1000);}
 catch(error){
  weatherSourceStatus.textContent=error.message+' Holding last weather.';
  weatherMenu.active({routeLabel:weatherSourceStatus.textContent,shortLabel:'HELD'});
  return;
 }
 applyRouteWeather(sample);
}
q('#weather-load').onclick=async()=>{
 const mode=q('#weather-source').value;if(mode==='manual'){weatherSourceStatus.textContent='Select latest or historical weather first.';return;}
 const request=++weatherImportRequest,button=q('#weather-load');button.disabled=true;
 weatherSourceStatus.textContent='Loading weather… The first regional forecast can take a few minutes to prepare.';
 try{
  if(mode==='route'||mode==='today'){
   if(firstThermal.active||advancedThermal)throw Error('Use free flight for route weather. Training uses scripted lift.');
   const hour=mode==='today'?q('#weather-hour').valueAsNumber:undefined;
   const requested=routeStart(Date.now(),hour);
   const session=routeWeatherSession??=createRouteWeather(AIRPORT,{groundMsl:(x,z)=>regionalTerrain?.atmosphereMsl(x,z)});
   await session.refresh(worldPosition,hour!==undefined&&requested<Date.now()?requested:undefined);
   if(request!==weatherImportRequest)return;
   const start=routeStart(Date.now(),hour),first=session.sample(worldPosition,start);
   weatherSnapshot={session,start,loadedAt:weatherTime,step:0};
   soaringWeather.configure({atmosphere:'legacy'});
   applyRouteWeather(first);
   return;
  }
  const snapshot=await fetchWeather(AIRPORT,mode,q('#weather-date').value,Number(q('#weather-hour').value));
  if(request!==weatherImportRequest)return;
  environment.setWeatherFronts(null);delete canvas.dataset.liveWeather;setImportedAtmosphere(snapshot.profile);
  const select=q('#atmosphere-model');if(![...select.options].some(o=>o.value==='imported'))select.add(new Option('Imported · estimated atmospheric profile','imported'));
  select.value='imported';
  const values={'cloud-cover':snapshot.cover,'high-cloud-cover':snapshot.highCover,'wind-speed-setting':snapshot.wind,'wind-direction-setting':snapshot.direction,'visibility-setting':snapshot.visibility,'time-of-day':snapshot.localHour};
  if(Number.isFinite(snapshot.rainMm))values['rain-setting']=100*(1-Math.exp(-snapshot.rainMm/3));
  q('#time-of-day').min='0';q('#time-of-day').max='23.99';
  const limited=[];
  for(const [id,value] of Object.entries(values)){
   const input=q(`#${id}`),applied=clamp(value,Number(input.min),Number(input.max));if(applied!==value)limited.push(id);
   input.value=applied;input.dispatchEvent(new Event('input'));
  }
  select.dispatchEvent(new Event('change'));environment.setTimeOfDay(snapshot.localHour,true,snapshot.timestamp);
  environment.setHighCloudLayer(snapshot.highCover/100,highCloudBaseSetting,snapshot.midCover/100);
  weatherSnapshot={...snapshot,loadedAt:weatherTime,step:-1};q('#weather-preset').value='custom';
  weatherMenu.active(snapshot);
  // Reset stored heat when replacing one imported atmosphere with another.
  soaringWeather.configure({atmosphere:'legacy'});soaringWeather.configure({atmosphere:'imported'});
  weatherSourceStatus.textContent=`${snapshot.provider} ${snapshot.stale?'cached ':''}${mode} snapshot · ${new Date(snapshot.timestamp).toLocaleString('en-GB',{timeZone:snapshot.timezone||'UTC'})} (${snapshot.timezone||'UTC'}) · ${snapshot.profile.temperature.toFixed(1)}°C / dew point ${snapshot.profile.dewPoint.toFixed(1)}°C. Cloud cover: total ${snapshot.totalCover}%, low ${snapshot.cover}%, middle ${snapshot.midCover}%, high ${snapshot.highCover}% (overlapping, not additive). Middle/high layer heights estimated; middle clouds require Volumetric rendering. Model grid, not station observations. ${snapshot.profile.windLayers?.length>1?`${snapshot.profile.windLayers.length} wind levels.`:'Only 10 m wind available locally.'}${limited.length?' Some values limited to game ranges.':''}`;
  const activeSnapshot=weatherSnapshot;
  void fetchRegionalWeather(AIRPORT,mode,q('#weather-date').value,Number(q('#weather-hour').value),{now:snapshot.timestamp})
   .then(regions=>{
    if(weatherSnapshot!==activeSnapshot||!regions.length)return;
    activeSnapshot.regions=regions;activeSnapshot.step=-1;
    weatherSourceStatus.textContent+=` Regional wind uses ${regions.length+1} forecast columns. Nearby columns can supply missing upper winds.`;
   }).catch(()=>{});
 }catch(error){if(request===weatherImportRequest)weatherSourceStatus.textContent=`Could not load weather: ${error.message} Current conditions retained.`;}
 finally{button.disabled=false;}
};
if(selectedLocation==='bjorli'&&launchPlan?.mode!=='home'&&['route','today'].includes(launchPlan?.liveWeather)){
 const source=q('#weather-source');
 source.value=launchPlan.liveWeather;source.dispatchEvent(new Event('change'));
 q('#weather-hour').value=launchPlan.liveHour??12;
 q('#conditions-toggle').textContent='WEATHER · O · LOADING';
 void q('#weather-load').onclick().then(()=>{
  if(!weatherSnapshot)q('#conditions-toggle').textContent='WEATHER · O · LOAD FAILED';
 });
}
const savedWaterDefault=loadWaterDefault();
populateWaterPresets(q('#water-realism'));
if(savedWaterDefault&&!launchPlan?.weather?.['water-realism']&&q('#water-realism').value!=='fjord-tuned'&&!q('#water-realism').value.startsWith('preset:'))q('#water-realism').value='saved';
// Explicit review links take precedence over a locally saved water preset.
const requestedWaterMode=new URLSearchParams(location.search).get('water');
if(['standard','realistic','advanced','reference','summer'].includes(requestedWaterMode))q('#water-realism').value=requestedWaterMode;
function applyWaterSelection(){const selected=q('#water-realism').value,profile=resolveWaterSelection(selected);environment.setWaterRealism(profile.mode,waterSkyDetailButton.value!=='0');environment.setWaterTuning(profile.tuning);canvas.dataset.waterProfile=selected==='saved'?savedWaterDefault?.name||'Standard':profile.mode;}
q('#water-realism').addEventListener('change',applyWaterSelection);
q('#water-realism').addEventListener('pointerdown',()=>populateWaterPresets(q('#water-realism')));
addEventListener('storage',event=>{if(event.key?.startsWith('ridgewings-water-'))populateWaterPresets(q('#water-realism'));});
const waterSkyDetailButton=q('#water-sky-detail');
function applyWaterSkyDetail(){const enabled=waterSkyDetailButton.value!=='0';waterSkyDetailButton.textContent=enabled?'On':'Off';waterSkyDetailButton.setAttribute('aria-pressed',String(enabled));applyWaterSelection();}
waterSkyDetailButton.addEventListener('click',()=>{waterSkyDetailButton.value=waterSkyDetailButton.value==='0'?'1':'0';waterSkyDetailButton.dispatchEvent(new Event('input'));});
waterSkyDetailButton.addEventListener('input',applyWaterSkyDetail);
applyWaterSkyDetail();
const waterEditor=vegetationEditorMode&&vegetation?createVegetationEditor({camera,canvas,scene,terrainRoot,layer:vegetation,locationId:selectedLocation,sampleHeight:visualTreeHeight,renderer}):waterEditorMode?createWaterEditor({camera,canvas,environment,elevation:AIRPORT.elevationM}):null;
if(waterEditor)addEventListener('pagehide',()=>waterEditor.dispose(),{once:true});
if(waterEditor){aircraft.visible=false;flightTrail.visible=false;windParticles.visible=false;ridgeParticles.visible=false;}
function setAssistantLevel(level){assistantLevel=(level+3)%3;const beginner=assistantLevel===1,assisted=assistantLevel===2,names=['REALISTIC','BEGINNER','ASSISTED'];assistantToggle.querySelector('b').textContent=names[assistantLevel];assistantToggle.querySelector('b').style.color=assistantLevel===0?'#a9bac2':beginner?'#9aea7e':'#ffcf72';soaringCoach.classList.toggle('hidden',!beginner);thermalFinder.classList.toggle('hidden',!beginner||!running);if(!assistantLevel)thermalCenter.classList.add('hidden');flightTrail.visible=beginner;windParticles.visible=false;ridgeParticles.visible=false;soaringCoach.innerHTML='Use the direction cue to find lift, then center it with the TE vario';if(assisted)lastTrailSample=-1;lastAssistantUpdate=-1}
function cycleAssistant(){if(!advancedThermal&&!pilotTrial)setAssistantLevel(assistantLevel+1)}
if(pilotTrial){
 assistantToggle.disabled=true;
 for(const id of [...Object.keys(launchPlan.weather),'simulation-rate','conditions-import','weather-load']){
  const control=document.getElementById(id);
  if(control)control.disabled=true;
 }
 q('#conditions-active').textContent='Pilot trial · fixed weather';
}
assistantToggle.onclick=cycleAssistant;setAssistantLevel(cloudFilm?0:['0','1','2'].includes(String(launchPlan?.realism))?Number(launchPlan.realism):selectedAircraft==='p51d'?0:1);
function setMacCready(value){macCready=clamp(Math.round(value*10)/10,0,5);cockpitUi.mc.textContent=macCready.toFixed(1)}
function setFlaps(value){const step=AIRCRAFT.hasFlaps?4:10;flapDegrees=clamp(Math.round(value/step)*step,AIRCRAFT.hasFlaps?-12:0,AIRCRAFT.maxFlaps||30);if(!AIRCRAFT.hasFlaps)cockpitUi.mc.textContent=`${flapDegrees}°`}
function adjustPerformanceSetting(direction){if(AIRCRAFT.type==='powered')setFlaps(flapDegrees+direction*10);else setMacCready(macCready+direction*.2)}
q('#mc-down').onclick=event=>{event.stopPropagation();adjustPerformanceSetting(-1)};q('#mc-up').onclick=event=>{event.stopPropagation();adjustPerformanceSetting(1)};AIRCRAFT.type==='powered'?setFlaps(0):setMacCready(1);
cockpitUi.asiFace.onclick=event=>event.stopPropagation();
let cockpitMapZoom=1;
function horizontalToVerticalFov(horizontalDegrees,aspect){return THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(horizontalDegrees)*.5)/Math.max(.1,aspect)))}
function updateCameraProjection(){camera.aspect=renderWidth()/renderHeight();camera.fov=cockpitView?horizontalToVerticalFov(cockpitHorizontalFov,camera.aspect):wingtipView?wingtipFov:58;camera.updateProjectionMatrix();canvas.dataset.cockpitFov=cockpitView?`${camera.fov.toFixed(1)}v/${cockpitHorizontalFov.toFixed(1)}h`:wingtipView?'wingtip':'chase'}
function toggleCockpitView(){
 setAircraftView(cockpitView?(selectedAircraft==='arcus'?'wingtip':'chase'):wingtipView?'chase':'cockpit');
}
function setAircraftView(view){
 mast.returnView=null;

 cockpitView=view==='cockpit';
 as33Visual?.setCockpitView(cockpitView);
 wingtipView=view==='wingtip';
 chaseCamera.reset();
 for(const pilot of pilotMeshes)pilot.visible=!cockpitView;for(const part of cockpitOccluders)part.visible=!cockpitView;setCanopyViewMode(cockpitView);canopyOverlay.style.opacity=cockpitView?'1':'0';cockpitUi.root.classList.toggle('hidden',!cockpitView);document.body.classList.toggle('cockpit-view',cockpitView);camera.near=cockpitView?.035:wingtipView?.08:arcusDetailInspection?.08:1;updateCameraProjection();
 if(!cockpitView){if(soaringComputerPopoutOpen)closeSoaringComputerPopout();cockpitHeadYaw=targetCockpitHeadYaw=0;cockpitHeadPitch=targetCockpitHeadPitch=0;resetCockpitEyeMotion()}else resetCockpitEyeMotion();
 if(cockpitView&&renderScale<cockpitMinimumRenderScale){renderScale=cockpitMinimumRenderScale;renderer.setPixelRatio(renderScale);renderer.setSize(renderWidth(),renderHeight(),!fixedInspection1080);environment.resize(renderWidth(),renderHeight());canvas.dataset.renderScale=renderScale.toFixed(2)}
}
function curvedAxis(value,deadzone=.09){
 const magnitude=Math.abs(value);if(magnitude<=deadzone)return 0;const normalized=(magnitude-deadzone)/(1-deadzone);return Math.sign(value)*(selectedAircraft==='p51d'?normalized:normalized*normalized);
}
function gamepadButton(gamepad,index){const button=gamepad.buttons[index];return button?button.value:0}
function setControllerStatus(gamepad){
 const id=gamepad?.id||'';if(id===displayedGamepadId)return;displayedGamepadId=id;
 if(!gamepad){controllerStatus.classList.add('hidden');return}
 controllerStatus.classList.remove('hidden');controllerStatus.querySelector('small').textContent=id.replace(/\s*\([^)]*\)\s*/g,' ').trim()||'Gamepad connected';
}
function pollGamepad(){
 gamepadInput.wheelBrake=0;gamepadInput.trimDirection=0;
 const detection=readControllers(),gamepad=selectController(detection.pads,inputSettings);
 if(gamepad&&activeGamepadIndex!==gamepad.index){activeGamepadIndex=gamepad.index;previousGamepadButtons=gamepad.buttons.map(b=>b.pressed||b.value>.55);}
 if(!gamepad){activeGamepadIndex=null;gamepadInput.elevator=gamepadInput.aileron=gamepadInput.rudder=gamepadInput.throttleDelta=0;gamepadInput.airbrake=gamepadInput.absoluteThrottle=null;setControllerStatus(null);return}
 setControllerStatus(gamepad);
 if(gamepad.mapping==='standard'){
  // Xbox layout: right stick flies the aircraft; left stick steers rudder.
  gamepadInput.aileron=curvedAxis(gamepad.axes[2]||0);
  // Browser gamepad Y is negative when the stick is pushed forward. Positive
  // simulator elevator input is the same command used by the ArrowUp key.
  gamepadInput.elevator=-curvedAxis(gamepad.axes[3]||0);
  gamepadInput.rudder=curvedAxis(gamepad.axes[0]||0,.12);
  gamepadInput.throttleDelta=clamp(gamepadButton(gamepad,7),0,1)-clamp(gamepadButton(gamepad,6),0,1);
  gamepadInput.airbrake=AIRCRAFT.type==='sailplane'?clamp(gamepadButton(gamepad,7),0,1):null;gamepadInput.absoluteThrottle=null;
 }else{
  // Conventional USB flight-stick fallback.
  gamepadInput.aileron=curvedAxis(gamepad.axes[0]||0);
  gamepadInput.elevator=-curvedAxis(gamepad.axes[1]||0);
  gamepadInput.rudder=curvedAxis(gamepad.axes[2]||0,.12);
  gamepadInput.throttleDelta=0;gamepadInput.airbrake=AIRCRAFT.type==='sailplane'&&gamepad.axes.length>3?clamp(((gamepad.axes[3]||0)+1)*.5,0,1):null;gamepadInput.absoluteThrottle=AIRCRAFT.type==='powered'&&gamepad.axes.length>3?clamp(1-((gamepad.axes[3]||0)+1)*.5,0,1):null;
 }
 const profile=inputSettings.profiles[gamepad.id];
 if(profile){
  const standard=gamepad.mapping==='standard',defaults={aileron:{index:standard?2:0,invert:false},elevator:{index:standard?3:1,invert:true},rudder:{index:standard?0:2,invert:false}};
  for(const key of ['aileron','elevator','rudder'])gamepadInput[key]=axisInput(gamepad,profile.axes[key]||defaults[key],profile.deadzone,selectedAircraft==='p51d'?1:1.35);
  const power=profile.axes.power;if(power){gamepadInput.throttleDelta=0;gamepadInput.airbrake=gamepadInput.absoluteThrottle=null;if(power.index>=0&&power.index<gamepad.axes.length){let value=clamp(((gamepad.axes[power.index]||0)+1)/2,0,1);if(power.invert)value=1-value;if(AIRCRAFT.type==='powered')gamepadInput.absoluteThrottle=value;else gamepadInput.airbrake=value;}}
 }
 // Browser horizontal axes are positive right. The AS 33 uses positive
 // left pedal, like Q. Convert once, after applying any saved axis reversal.
 if(isAS33)gamepadInput.rudder=-gamepadInput.rudder;
 const pressed=Array.from(gamepad.buttons,button=>button.pressed||button.value>.55),bindings=profile?.buttons||defaultButtons,justPressed=action=>{const index=bindings[action];return index>=0&&pressed[index]&&!previousGamepadButtons[index];};
 // Consume button edges while the pilot edits bindings in the pause menu.
 // Assigning a pause, camera or flap button must not operate it as well.
 if(weatherOpen&&document.querySelector('#sim-settings-controller[data-control-page="buttons"]:not([hidden])')){
  previousGamepadButtons=pressed;
  return gamepad;
 }
 if(running&&!weatherOpen&&!document.hidden){
  Object.assign(gamepadInput,heldAircraftControls(gamepad,bindings));
  if(AIRCRAFT.type==='powered'||AIRCRAFT.hasFlaps){const step=AIRCRAFT.hasFlaps?4:10;if(justPressed('flapsDown'))setFlaps(flapDegrees+step);if(justPressed('flapsUp'))setFlaps(flapDegrees-step);}
  if(justPressed('trimReset')){if(usesLs8Dynamics)elevatorTrim.center();else if(fdm)set('fcs/pitch-trim-cmd-norm',0);}
 }
 if(justPressed('start')&&ready&&!running&&!weatherOpen)launchFlight(true);
 if(justPressed('restart')&&ready&&running&&!weatherOpen){if(meLaunch)coldStart();else if(taskActive)launchFlight(true);else resetFlight(true)}
 if(justPressed('assistant'))cycleAssistant();
 if(justPressed('view')&&running&&!weatherOpen)toggleCockpitView();
 if(justPressed('pause'))toggleWeather();
 if(as33Visual){if(justPressed('flapsDown'))as33Flap=Math.min(7,as33Flap+1);if(justPressed('flapsUp'))as33Flap=Math.max(0,as33Flap-1);}
 if(justPressed('gear')&&!meLaunch?.gearBlocked&&running&&!weatherOpen&&(AIRCRAFT.name==='LS8'||AIRCRAFT.retractableGear)){gearCommand=gearCommand>.5?0:1;if(fdm)set('gear/gear-cmd-norm',gearCommand);}
 if(justPressed('recenter')&&cockpitView)recenterCockpitHead();
 previousGamepadButtons=pressed;
 return gamepad;
}
addEventListener('gamepadconnected',event=>{if(inputSettings.mode==='keyboard'||(inputSettings.device&&inputSettings.device!==event.gamepad.id))return;activeGamepadIndex=event.gamepad.index;previousGamepadButtons=event.gamepad.buttons.map(b=>b.pressed||b.value>.55);setControllerStatus(event.gamepad)});
addEventListener('keydown',event=>{if(!running||weatherOpen)return;if(discus2cVisual&&['PageUp','PageDown','End'].includes(event.key)&&!event.ctrlKey&&!event.metaKey&&!/^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName)){if(event.key==='End')elevatorTrim.center();else elevatorTrim.adjust(event.key==='PageUp'?.025:-.025);event.preventDefault();event.stopImmediatePropagation();}else if(usesLs8Dynamics&&elevatorTrim.key(event))event.stopImmediatePropagation();else if(['PageUp','PageDown','End'].includes(event.key)&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!/^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName)&&!event.target?.isContentEditable){event.preventDefault();if(event.key==='End'&&fdm)set('fcs/pitch-trim-cmd-norm',0);}},{capture:true});
addEventListener('visibilitychange',()=>{if(document.hidden)flightFeedback.stop();});
addEventListener('blur',()=>{flightFeedback.stop();for(const key of Object.keys(keys))delete keys[key];gamepadInput.wheelBrake=gamepadInput.trimDirection=0;});
addEventListener('gamepaddisconnected',event=>{if(activeGamepadIndex===event.gamepad.index){flightFeedback.stop();activeGamepadIndex=null;previousGamepadButtons=[];setControllerStatus(null)}});
addEventListener('keydown',event=>{if(event.key!=='Escape'&&event.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;let key=event.key.toLowerCase();if(!event.repeat&&key==='escape'&&soaringComputerPopoutOpen){closeSoaringComputerPopout();return}if(!event.repeat&&key==='m'){returnToLocationMenu();return}if(!event.repeat&&key==='h'){cycleAssistant();return}if(!event.repeat&&(key==='['||key===']')){adjustPerformanceSetting(key===']'?1:-1);return}if(!event.repeat&&(key==='p'||key==='escape')){if(key==='p'||weatherOpen)toggleWeather(key==='escape'?false:undefined);return}if(weatherOpen)return;if(running&&key==='t'&&!event.repeat&&!event.ctrlKey&&!event.metaKey&&!event.altKey)operateTow();if(isMe&&running&&!event.repeat){if(key==='e')electricDrive.toggle();if(key==='+'||key==='=')electricDrive.adjust(.05);if(key==='-')electricDrive.adjust(-.05);}if(arcusVisual&&!event.repeat){if(key==='j')arcusToggleSeat();if(key==='k')arcusToggleCanopy();if(key===','||key==='.')setFlaps(flapDegrees+(key==='.'?4:-4));}keys[key]=1;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(event.key))event.preventDefault();if(!event.repeat&&key==='a')throttle=clamp(throttle+.04,0,1);if(!event.repeat&&key==='z')throttle=clamp(throttle-.04,0,1);if(!event.repeat&&key==='c')toggleCockpitView();if(!event.repeat&&key==='k'&&eurofoxVisual){eurofoxInputs.doorL=eurofoxInputs.doorR=eurofoxInputs.doorL?0:1;}if(as33Visual&&!event.repeat&&(key===','||key==='.'))as33Flap=clamp(as33Flap+(key==='.'?1:-1),0,7);if(!event.repeat&&key==='k'&&meLaunch){masterCommand('canopy');return}if(!event.repeat&&key==='k'&&(discusVisual||discus2cVisual||as33Visual))discusCanopyOpen=discusCanopyOpen?0:1;if(!event.repeat&&(key==='v'||key==='home')&&cockpitView)recenterCockpitHead();if(!event.repeat&&key==='g'&&!meLaunch?.gearBlocked&&(AIRCRAFT.name==='LS8'||AIRCRAFT.retractableGear)){gearCommand=gearCommand>.5?0:1;if(fdm)set('gear/gear-cmd-norm',gearCommand)}if(key==='r'&&ready&&(!pilotTrial||running&&!event.repeat)){if(meLaunch)coldStart();else if(advancedThermal)launchAdvancedThermal();else if(taskActive)launchFlight(true);else resetFlight(true)}});addEventListener('keyup',event=>keys[event.key.toLowerCase()]=0);

const diagnoseTerrainAir=bjorliTerrain&&new URLSearchParams(location.search).has('foundation');
const soaringWeather=createSoaringWeather({terrain:bjorliTerrain,height:terrainAtWorld,
 isWater:(x,z,ground=terrainAtWorld(x,z))=>isMappedWater(ground+AIRPORT.elevationM,x,z),
 landClass:(x,z)=>soaringLandClass(x,z)});
const thermalVision=createThermalVision({canvas,guide:liftGuideSetting,opacity:q('#thermal-opacity'),
 scene,flow:liftFlow,air:soaringWeather,height:terrainAtWorld,cloudMode:q('#cloud-comparison'),exploring});
function visionAvailable(){
 return ready&&(running||exploring)&&!weatherOpen&&!document.hidden&&!advancedThermal&&!firstThermal.active&&!pilotTrial&&!cloudFilm;
}
addEventListener('keydown',event=>{
 if(event.key.toLowerCase()!=='l'||event.repeat||event.ctrlKey||event.metaKey||event.altKey||
  event.target?.closest?.('input,textarea,select,[contenteditable="true"]')||!visionAvailable())return;
 event.preventDefault();
 thermalVision.toggle();
});
environment.getThermalLift=p=>soaringWeather.thermal(p);
environment.getAirMotion=p=>soaringWeather.sample(p);
environment.getNearestThermal=p=>firstThermal.active?{...firstThermal.core,distance:Math.hypot(p.x-firstThermal.core.x,p.z-firstThermal.core.z),strength:3.6}:soaringWeather.nearest(p);
environment.getThermals=(position=worldPosition)=>soaringWeather.sources(position);

let nextWeatherSample=0,nextSoaringCloudSync=0,weatherTarget=null,weatherFiltered=null,fdmWeather=null;
function updateFdmAtmosphere(imported){
 if(!imported&&!fdmWeather)return;
 const air=imported?importedFlightAtmosphere(worldPosition.y,AIRPORT.elevationM):{deltaRankine:0,pressurePsf:101325/47.88025898};
 if(!fdmWeather||Math.abs(fdmWeather.deltaRankine-air.deltaRankine)>.08||!imported){
  set('atmosphere/delta-T',air.deltaRankine);
  if(fdmWeather)fdmWeather.deltaRankine=air.deltaRankine;
 }
 if(!fdmWeather||Math.abs(fdmWeather.pressurePsf-air.pressurePsf)>.1||!imported){
  set('atmosphere/P-sl-psf',air.pressurePsf);
  if(fdmWeather)fdmWeather.pressurePsf=air.pressurePsf;
 }
 if(!imported)fdmWeather=null;
 else if(!fdmWeather)fdmWeather=air;
}
const weatherSun=new THREE.Vector3();
// Experimental opt-in only: live gameplay regressed with the worker enabled.
// Normal flights retain the original synchronous path.
const ridgeCloudWorker=selectedLocation==='molde'&&new URLSearchParams(location.search).get('weatherworker')==='1'
 ?createRidgeCloudClient({airport:{lat:AIRPORT.lat,lon:AIRPORT.lon,elevationM:AIRPORT.elevationM},tiles:heightTileCache}):null;
addEventListener('pagehide',()=>ridgeCloudWorker?.dispose(),{once:true});
if(import.meta.hot)import.meta.hot.dispose(()=>ridgeCloudWorker?.dispose());
function sampleAirfieldWind(point){
 const exercise=meLaunch?.groundRun;
 // The physics loop normally configures the weather. While the pilot
 // edits conditions it is stopped, so refresh the sampler without stepping it.
 if(mast.editing)configureAir(q('#atmosphere-model').value);
 const fixed=exercise?.mode==='final'&&exercise.plan;
 const wind=fixed||sampleFlightAir(point,false);
 if(m77)mastWind=wind;
 mast.point.copy(point);
 const speed=Math.hypot(wind.east,wind.north)/.514444;
 const from=(Math.round(Math.atan2(-wind.east,-wind.north)*180/Math.PI)+360)%360;
 mast.report=(fixed?'Exercise':'Mast')+' · '+(speed<.2?'Calm':'from '+from+'° · '+speed.toFixed(1)+' kt');
 if(mast.editing){
  const output=q('#mast-weather-wind');
  const text=fixed?mast.report+' · Fixed for this landing':mast.report+' · Local surface wind';
  if(output.textContent!==text)output.textContent=text;
 }
 return wind;
}
function sampleFlightAir(p,evolve=true){
 if(advancedThermal){
  const thermal=advancedThermal.lift(p,flightSeconds);
  return {east:advancedThermal.windEast,north:advancedThermal.windNorth,up:thermal,thermal,ridge:0,
   shelter:0,agl:Math.max(0,p.y-terrainAtWorld(p.x,p.z))};
 }
 if(!firstThermal.active){
  const air=soaringWeather.sample(p,evolve);
  if(!replica?.live)return air;
  const corrected=q('#atmosphere-model').value==='frya'?localContestWind(p,air,baseWindKts*.514444,windFromDeg):air;
  return replica.air(p,corrected,flightSeconds);
 }
 const thermal=firstThermal.lift(p);
 return {east:-Math.sin(homeCourse.heading)*3,north:Math.cos(homeCourse.heading)*3,
  up:thermal+.08*Math.sin(weatherTime*.6),thermal,ridge:0,shelter:0,agl:Math.max(0,p.y-terrainAtWorld(p.x,p.z))};
}
const airBumps=createAirBumps();
const wingLiftSlope=thermalWingLiftSlopes[AIRCRAFT.fdmModel];
const thermalWingLift=wingLiftSlope?createThermalWingLift(p=>
 advancedThermal?advancedThermal.lift(p,flightSeconds):firstThermal.active?firstThermal.lift(p):
 AIRCRAFT.fdmModel==='as33'?sampleFlightAir(p,false).up:soaringWeather.convectiveAir(p,false).up,wingLiftSlope,{as33:AIRCRAFT.fdmModel==='as33'}):null;
function updateWeather(){
 return weatherPerformance.measure('weather total',updateWeatherProfiled);
}
function configureAir(atmosphere,solver=soaringWeather){
  solver.configure({atmosphere,regionalTerrain,terrainFlow:!!weatherSnapshot?.session||terrainFlowSetting.value==='on',windFrom:windFromDeg,windMps:baseWindKts*.514444,turbulence,ridge:ridgeStrength,cloudBase:cloudBaseSetting,cover:Number(q('#cloud-cover').value)/100,hourOfDay:weatherSnapshot?.localHourExact??Number(q('#time-of-day').value),sun:weatherSun});
}
const advectedColumns=createAdvectedColumns();
const transportedColumns=createAdvectedColumns(parcelTransport);
const sampleFeeders=createFeederSampler(),sampleMoisture=createFeederSampler(true);
const sampleConnected=createFeederSampler(true,connectedProfile),connectThermals=createThermalContinuity();
function sceneCloudSources(level,time,ridgeSources){
 const caps=soaringWeather.cloudSources(level,ridgeSources);
 const mode=q('#cloud-comparison').value;
 if(mode==='m65'||mode==='m66'){
  const model=q('#atmosphere-model').value;
  environment.setCloudWind(referenceWind(model,level.y,windFromDeg,baseWindKts*.514444));
  const columns=mode==='m66'?transportedColumns:advectedColumns;
  return columns(caps,soaringWeather,level,time,model);
 }
 if(mode!=='thermal-map'&&mode!=='moisture'&&mode!=='m64')return caps;
 const model=q('#atmosphere-model').value;
 const read=mode==='m64'?sampleConnected:mode==='moisture'?sampleMoisture:sampleFeeders;
 const fed=read(caps,soaringWeather,level,time,model==='imported');
 if(mode==='m64')return connectThermals(fed,soaringWeather,level,time,model);
 return mode==='moisture'?attachMoistColumns(fed,soaringWeather,level,model):fed;
}
// Explorer keeps the FDM paused. Drive condensation from its own elapsed
// time and camera location, never writing the resulting winds to JSBSim.
let nextExplorerCloud=0;
function explorerAir(time){
 if(time<nextExplorerCloud)return;
 nextExplorerCloud=time+1;
 weatherSun.subVectors(environment.sunlight.position,environment.sunlight.target.position).normalize();
 configureAir(q('#atmosphere-model').value);
 soaringWeather.setTime(time);
 const level={x:worldPosition.x,y:Math.max(300,cloudBaseSetting),z:worldPosition.z};
 environment.setSoaringClouds(sceneCloudSources(level,time),worldPosition);
 if(diagnoseTerrainAir)canvas.dataset.soaringWeather=JSON.stringify(soaringWeather.sample(worldPosition,false));
}
function updateWeatherProfiled(){
 weatherTime+=fixedDt;soaringWeather.setTime(weatherTime);
 if(weatherTime>=nextWeatherSample||!weatherTarget){
  nextWeatherSample=weatherTime+.1;
  weatherSun.subVectors(environment.sunlight.position,environment.sunlight.target.position).normalize();
  const weatherSampleStart=performance.now();
  const atmosphere=q('#atmosphere-model').value;
  if(atmosphere==='imported'&&weatherSnapshot){
   const elapsed=Math.max(0,weatherTime-weatherSnapshot.loadedAt),step=Math.floor(elapsed/15);
   if(step!==weatherSnapshot.step){
    weatherSnapshot.step=step;
    if(weatherSnapshot.session)advanceRouteWeather(weatherSnapshot,elapsed);
    else{
     setImportedAtmosphere(weatherProfileAt(weatherSnapshot,step*15));
     updateCloudLayer();
    }
   }
  }
  updateFdmAtmosphere(atmosphere==='imported'&&!!weatherSnapshot);
  configureAir(atmosphere);
  const column=soaringWeather.atmosphere();
  q('#atmosphere-status').textContent=(column?`Local air ${column.temperature.toFixed(0)}°C / dew point ${column.dewPoint.toFixed(0)}°C · condensation ${Math.round(column.condensation+AIRPORT.elevationM)} m MSL · estimated lift ceiling ${Math.round(column.top+AIRPORT.elevationM)} m MSL. Clouds form only where rising air reaches condensation.`:'Preparing atmospheric conditions.')+(firstThermal.active||advancedThermal?' Scripted training lift overrides this model.':regionalTerrain&&soaringWeather.airSurface()===regionalTerrain?' Regional terrain airflow active.':'');
  if(weatherTime>=nextSoaringCloudSync){
   nextSoaringCloudSync=weatherTime+.5;
   const cloudLevel={x:worldPosition.x,y:weatherSnapshot?.cloudBase??Math.max(300,cloudBaseSetting),z:worldPosition.z};
   const ridgeSources=weatherPerformance.measure('ridge worker dispatch',()=>atmosphere==='imported'?undefined:ridgeCloudWorker?.sources(soaringWeather,cloudLevel));
   const cloudSources=advancedThermal?[]:weatherPerformance.measure('cloud sources',()=>sceneCloudSources(cloudLevel,weatherTime,ridgeSources));
   weatherPerformance.status(ridgeCloudWorker?.status??{mode:'synchronous'});
   if(cloudFilm)cloudSources.push(cloudBank);
   if(firstThermal.active)cloudSources.push(...firstThermal.sources.map(source=>({...source,cloud:1,cloudDevelopment:.82,cloudRadius:source.radius*3.8})));
   weatherPerformance.measure('cloud field upload',()=>environment.setSoaringClouds(cloudSources,worldPosition));
  }
  weatherTarget=weatherPerformance.measure('aircraft air sample',()=>sampleFlightAir(worldPosition));
  const exercise=meLaunch?.groundRun;
  if(exercise?.plan&&exercise.mode==='final'){
   // Repeatable runway-relative winds, including tailwind on runway 30.
   weatherTarget={...weatherTarget,east:exercise.plan.east,north:exercise.plan.north,up:0,thermal:0,ridge:0};
  }else if(thermalWingLift)weatherPerformance.measure('wing thermal samples',()=>sampleWingAir(thermalWingLift,worldPosition,get));
  if(diagnoseTerrainAir){
   const {x,y,z}=worldPosition;
   // Same point and tick for both ground references. Keep display samples
   // out of the weather solver and its coverage counters.
   canvas.dataset.terrainAir=JSON.stringify({x,y,z,time:weatherTime,
    contactMslM:bjorliTerrain.elevationMsl(x,z),weather:soaringWeather.airSurface().atmosphereSample(x,z,110)});
  }
  canvas.dataset.weatherProfile=JSON.stringify({model:q('#atmosphere-model').value,column,updateMs:performance.now()-weatherSampleStart,...soaringWeather.stats()});
  canvas.dataset.soaringWeather=JSON.stringify(weatherTarget);
 }
 airBumps.step(fixedDt,weatherTarget);
 if(!weatherFiltered)weatherFiltered={...weatherTarget};
 const blend=1-Math.exp(-fixedDt/.25);
 for(const k of ['east','north','up'])weatherFiltered[k]+=(weatherTarget[k]-weatherFiltered[k])*blend;
 currentWindKts=Math.hypot(weatherFiltered.east,weatherFiltered.north)/.514444;
 currentWindFrom=currentWindKts>.2?(Math.atan2(-weatherFiltered.east,-weatherFiltered.north)*180/Math.PI+360)%360:windFromDeg;
 currentThermalLift=weatherTarget.thermal;currentOrographicLift=weatherTarget.ridge;currentRidgeLift=weatherFiltered.up;
 const gust=cloudFilm?cloudGust(flightSeconds):null;
 set('atmosphere/wind-east-fps',(weatherFiltered.east+(gust?.east??0))/.3048);set('atmosphere/wind-north-fps',weatherFiltered.north/.3048);set('atmosphere/wind-down-fps',-(weatherFiltered.up+(gust?.up??0))/.3048);
 if(thermalWingLift)set(thermalRollProperty,landingPractice&&meLaunch?.groundRun?.mode==='final'?0:thermalWingLift.step(fixedDt));
}

function terrainAtWorld(x,z){
 const local=siteTerrain.localHeight(x,z);
 if(local!==null)return local;
 const lat=AIRPORT.lat-z/111320,lon=AIRPORT.lon+x/(111320*Math.cos(AIRPORT.lat*Math.PI/180));
 if(selectedLocation==='bjorli'){
  // Use the same coordinate round trip and edge blend as detailedElevation.
  // Inside the local grid the Mercator tile sample would always be replaced.
  const east=(lon-AIRPORT.lon)*111320*Math.cos(AIRPORT.lat*Math.PI/180),south=(AIRPORT.lat-lat)*111320;
  const base=sampleBjorliDtm10(east,south);
  if(base!==null)return sampleBjorliDtm1(east,south,base)-AIRPORT.elevationM;
 }
 return cachedElevation(lat,lon)-AIRPORT.elevationM;
}
function physicsTerrainMsl(x,z){
 if(bjorliTerrain&&!siteTerrain.nearSite(x,z))return bjorliTerrain.elevationMsl(x,z);
 // Prefer the visible triangle surface: includes runway flattening and LOD
 // transitions, so physical ground agrees with the scenery under the glider.
 for(const lod of imageryLods){if(!lod.mesh?.visible)continue;const height=sampleLodSurfaceHeight(lod,x,z);if(Number.isFinite(height))return height+AIRPORT.elevationM;}
 if(bjorliTerrain)return bjorliTerrain.elevationMsl(x,z);
 const surveyed=siteTerrain.localHeight(x,z);
 if(surveyed!==null)return surveyed+AIRPORT.elevationM;
 if(norwayTerrain?.ready){const height=norwayTerrain.sample(x,z,null);if(Number.isFinite(height))return height;}

 const lat=AIRPORT.lat-z/111320,lon=AIRPORT.lon+x/(111320*Math.cos(AIRPORT.lat*Math.PI/180));
 // Far from the departure airfield z11 may be absent while streamed z12/13
 // data is available. Never replace those heights with Bjorli's elevation.
 for(const zoom of [13,12,11,10]){const tile=tileXY(lat,lon,zoom);if(heightTileCache.has(`${zoom}/${tile.x}/${tile.y}`))return cachedElevation(lat,lon,zoom);}
 return null; // Retain last known ground during a temporary streaming gap.
}
function updateFlightHistory(time){
 if(time-lastTrailSample<.22)return;lastTrailSample=time;
 let index=trailCount;if(trailCount===trailMax){trailPositions.copyWithin(0,3);trailColors.copyWithin(0,3);index=trailMax-1}else trailCount++;
 trailPositions[index*3]=worldPosition.x;trailPositions[index*3+1]=worldPosition.y+.4;trailPositions[index*3+2]=worldPosition.z;const climb=varioSpeedMps,color=climb>.35?[.82,.22,.06]:climb<-.45?[.1,.42,.82]:[.34,.52,.58];trailColors.set(color,index*3);trailGeometry.setDrawRange(0,trailCount);trailGeometry.attributes.position.needsUpdate=trailGeometry.attributes.color.needsUpdate=true;
 if(climb>.05)thermalHistory.push({time,x:worldPosition.x,z:worldPosition.z,climb});while(thermalHistory.length&&time-thermalHistory[0].time>28)thermalHistory.shift();
 if(thermalHistory.length<6){thermalCenter.classList.add('hidden');return}
 let total=0,cx=0,cz=0,average=0;for(const sample of thermalHistory){const weight=Math.max(.05,sample.climb+.15);total+=weight;cx+=sample.x*weight;cz+=sample.z*weight;average+=sample.climb}cx/=total;cz/=total;average/=thermalHistory.length;
 const dx=cx-worldPosition.x,dz=cz-worldPosition.z,targetHeading=Math.atan2(dx,-dz),psi=get('attitude/psi-rad'),relative=((targetHeading-psi+Math.PI*3)%(Math.PI*2))-Math.PI,range=clamp(Math.hypot(dx,dz)/450,0,1);thermalCenter.style.setProperty('--center-x',(Math.sin(relative)*range).toFixed(3));thermalCenter.style.setProperty('--center-y',(-Math.cos(relative)*range).toFixed(3));thermalCenterAverage.textContent=`HISTORY ${average>=0?'+':''}${Math.round(average*197)} fpm`;thermalCenter.classList.toggle('hidden',!assistantLevel||average<.1);
}
function updateAirflowAssistant(time){
 if(!assistantLevel||time-lastAssistantUpdate<.1)return;lastAssistantUpdate=time;
 // Paused review moves worldPosition between camera stations. Joining
 // those jumps draws the beginner trail through the landscape.
 if(!inspectScenery)updateFlightHistory(time);
 if(assistantLevel!==1)return;
 const bank=Math.abs(get('attitude/phi-rad'))*180/Math.PI;
 if(currentThermalLift>1.4)soaringCoach.innerHTML=bank<18?'<span class="assist-lift">STRONG LIFT</span> — begin a gentle 30–40° turn':bank>48?'<span class="assist-lift">THERMAL CORE</span> — reduce bank slightly':'<span class="assist-lift">CENTERING</span> — follow the rising TE vario';
 else if(currentThermalLift>.4)soaringCoach.innerHTML='<span class="assist-lift">WEAK LIFT</span> — turn toward the stronger vario reading';
 else if(currentOrographicLift>.55)soaringCoach.innerHTML='<span class="assist-key">RIDGE LIFT</span> — remain on the windward side with an escape route';
 else if(currentRidgeLift<-.65)soaringCoach.innerHTML='<span class="assist-sink">SINK</span> — increase speed slightly and leave the descending air';
 else soaringCoach.innerHTML='Use the direction cue to find lift, then center it with the TE vario';
}

function formatTaskTime(seconds){const whole=Math.max(0,Math.floor(seconds));return`${String(Math.floor(whole/60)).padStart(2,'0')}:${String(whole%60).padStart(2,'0')}`}
function officialTaskDistance(){let distance=0;for(let i=1;i<activeTask.points.length;i++)distance+=Math.hypot(activeTask.points[i].x-activeTask.points[i-1].x,activeTask.points[i].z-activeTask.points[i-1].z);return distance}
function showFlightSummary(completed,message){
 finishRecording().catch(error=>console.warn('Flight recording could not be saved',error));
 running=false;taskActive=false;taskUi.root.classList.add('hidden');for(const marker of taskMarkers)marker.visible=false;summary.classList.remove('hidden');const elapsed=taskStarted?taskElapsed:flightSeconds,penalties=Math.round(taskPenaltySeconds),score=completed?Math.max(0,Math.round(10000-elapsed*3-penalties*20)):0;
 q('#summary-title').textContent=completed?'Task complete':message;q('#summary-message').textContent=completed?`${activeTask.name} completed. Review the flight and try to improve your time.`:message;q('#summary-time').textContent=formatTaskTime(elapsed);q('#summary-score').textContent=score.toLocaleString();q('#summary-distance').textContent=`${((completed?officialTaskDistance():taskDistanceFlown)/1000).toFixed(1)} km`;q('#summary-lowest').textContent=Number.isFinite(taskLowestAltitude)?`${Math.round(taskLowestAltitude)} ft`:'—';q('#summary-climb').textContent=taskClimbSamples?`${Math.round(taskClimbTotal/taskClimbSamples*197)} fpm`:'—';q('#summary-penalties').textContent=`${penalties} s`;
}
function updateTask(dt,psi,speed,aoa,altitudeFt){
 if(!running||waterBallast.paused||canopyInspectionPaused||aerotow?.waiting)return;
 const heading=THREE.MathUtils.radToDeg(psi+Math.PI*2)%360,runwayHeading=THREE.MathUtils.degToRad(AIRPORT.headingDeg),along=worldPosition.x*Math.sin(runwayHeading)+worldPosition.z*Math.cos(runwayHeading),across=worldPosition.x*Math.cos(runwayHeading)-worldPosition.z*Math.sin(runwayHeading),onRunway=Math.abs(along)<AIRPORT.runwayM/2+60&&Math.abs(across)<AIRPORT.widthM/2+14;
 if(!taskActive){taskElapsed=flightSeconds;taskLowestAltitude=Math.min(taskLowestAltitude,altitudeFt);if(varioSpeedMps>.05){taskClimbTotal+=varioSpeedMps;taskClimbSamples++}if(aoa>14||speed<STALL_KTS&&aoa>8||speed>VNE_KTS)taskPenaltySeconds+=dt;if(taskLastPosition)taskDistanceFlown+=Math.hypot(worldPosition.x-taskLastPosition.x,worldPosition.z-taskLastPosition.z);if(taskLastPosition)taskLastPosition.copy(worldPosition)}
 // The flare is still flight. Preserve contact and braking through rollout.
 const landed=bjorliRollout
  ? get('gear/wow')>.5&&Math.abs(get('velocities/vg-fps'))*.3048<1&&insideRunway(worldPosition.x,worldPosition.z,contactRunway,runwayGroup.position)
  : onRunway&&worldPosition.y<3.2&&speed<48;
 if(!meLaunch&&!landingReported&&landed){landingReported=true;showFlightSummary(false,taskActive?'Landed before completing the course.':'Safe landing at the selected airfield.');return}
 if(!taskActive)return;
 const point=activeTask.points[taskIndex],dx=point.x-worldPosition.x,dz=point.z-worldPosition.z,distance=Math.hypot(dx,dz),targetHeading=(THREE.MathUtils.radToDeg(Math.atan2(dx,-dz))+360)%360,relative=THREE.MathUtils.degToRad(((targetHeading-heading+540)%360)-180);taskUi.arrow.style.transform=`rotate(${relative}rad)`;taskUi.distance.textContent=distance<1000?`${Math.round(distance/10)*10} m`:`${(distance/1000).toFixed(1)} km`;taskUi.bearing.textContent=`${String(Math.round(targetHeading)%360).padStart(3,'0')}°`;taskUi.time.textContent=taskStarted?formatTaskTime(taskElapsed):'ARMED';
 if(taskStarted){taskElapsed+=dt;taskLowestAltitude=Math.min(taskLowestAltitude,altitudeFt);if(varioSpeedMps>.05){taskClimbTotal+=varioSpeedMps;taskClimbSamples++}if(aoa>14||speed<STALL_KTS&&aoa>8||speed>VNE_KTS)taskPenaltySeconds+=dt;if(taskLastPosition)taskDistanceFlown+=Math.hypot(worldPosition.x-taskLastPosition.x,worldPosition.z-taskLastPosition.z)}if(taskLastPosition)taskLastPosition.copy(worldPosition);else taskLastPosition=worldPosition.clone();
 if(distance>=point.radius)return;
 taskMarkers[taskIndex].visible=false;
 if(!taskStarted){taskStarted=true;taskStartTime=performance.now();taskElapsed=0;taskLowestAltitude=altitudeFt;taskDistanceFlown=0;taskLastPosition.copy(worldPosition);taskIndex=1}
 else if(taskIndex===activeTask.points.length-1){showFlightSummary(true,'Task complete');return}else taskIndex++;
 taskMarkers[taskIndex].visible=true;taskUi.progress.textContent=taskIndex===activeTask.points.length-1?'FINAL GLIDE':`TURNPOINT ${taskIndex} / ${activeTask.points.length-2}`;taskUi.next.textContent=activeTask.points[taskIndex].name;
}
q('#task-retry').onclick=()=>advancedThermal?launchAdvancedThermal():launchFlight(!pilotTrial);q('#summary-free').onclick=()=>launchFlight(false);q('#summary-locations').onclick=returnToLocationMenu;
const analyseButton=document.createElement('button');analyseButton.id='analyse-flight';analyseButton.className='secondary';analyseButton.textContent='ANALYSE FLIGHT';summary.querySelector('.summary-actions').append(analyseButton);analyseButton.onclick=openFlightAnalysis;
const endReviewButton=document.createElement('button');endReviewButton.id='end-flight-button';endReviewButton.textContent='END & ANALYSE';endReviewButton.style.cssText='position:fixed;right:24px;bottom:28px;z-index:8;padding:10px 15px;border-radius:24px;background:#102f3ccc;color:white;border:1px solid #ffffff2c;font-size:11px';endReviewButton.hidden=true;document.body.append(endReviewButton);endReviewButton.onclick=()=>{
 if(!running)return;
 showFlightSummary(false,'Flight ended · ready to review');
};
if(pilotTrial){
 q('#task-retry').textContent='Repeat trial';
 q('#summary-free').hidden=true;
 analyseButton.textContent='Review & give feedback';
 endReviewButton.textContent='End & review';
 // Keep the lower cockpit navigation controls accessible during trials.
 Object.assign(endReviewButton.style,{bottom:'auto',top:'18px',right:'18px',zIndex:'35'});
 endReviewButton.onclick=()=>{
  if(!running||flightSeconds<.6)return;
  showFlightSummary(false,'Pilot trial ended');
  openFlightAnalysis();
 };
 const marker=document.createElement('button');
 marker.id='pilot-marker';marker.hidden=true;marker.textContent='Mark · F8';
 marker.style.cssText=endReviewButton.style.cssText;marker.style.right='146px';
 document.body.append(marker);
 marker.onclick=()=>{
  if(!running||weatherOpen)return;
  const count=flightRecorder.mark();
  marker.textContent=count?'Marked '+count+' · F8':'100 marks saved';
  canvas.focus();
 };
 addEventListener('keydown',event=>{
  if(event.key==='F8'&&!event.repeat&&running&&!weatherOpen){event.preventDefault();marker.click();}
 });
}
const reviewThermalButton=document.createElement('button');
reviewThermalButton.id='review-thermal-turns';reviewThermalButton.type='button';
reviewThermalButton.textContent='End lesson & review turns';reviewThermalButton.hidden=true;
document.body.append(reviewThermalButton);
reviewThermalButton.onclick=()=>{
 if(!running||!advancedThermal)return;
 showFlightSummary(false,'Thermalling lesson ended');openFlightAnalysis();
};

function stepPhysics(publishTelemetry){
 if(waterBallast.paused)return;
 if(aerotow?.waiting)return;
 if(!fdm||!running||canopyInspectionPaused)return;
 waterBallast.step(fixedDt);
 if(as33Visual?.master){
  const s=as33Visual.state;
  s.ground=!!get('gear/wow')&&Math.abs(get('velocities/vg-fps'))<1.5;
  s.waterLitres=ballastStep(s,fixedDt,set);
 }
 const groundMsl=physicsTerrainMsl(worldPosition.x,worldPosition.z);
 syncPhysicsGround(fdm,groundMsl);
 if(publishTelemetry) canvas.dataset.physicsGround=JSON.stringify({terrainMslM:groundMsl,physicsTerrainMslM:get('position/terrain-elevation-asl-ft')*.3048,altitudeMslM:get('position/h-sl-ft')*.3048});
 const joystickTrim=gamepadInput.trimDirection||0;
 if(usesLs8Dynamics){if(joystickTrim)elevatorTrim.adjust(joystickTrim*fixedDt*.12);set('fcs/pitch-trim-cmd-norm',elevatorTrim.step(fixedDt));}
 else set('fcs/pitch-trim-cmd-norm',clamp(get('fcs/pitch-trim-cmd-norm')-clamp((keys.pageup?1:0)-(keys.pagedown?1:0)+joystickTrim,-1,1)*fixedDt*.12,-1,1));
 const brakeDemand=Math.max(keys[' ']?1:0,(AIRCRAFT.type==='powered'||isAS33||['discus2b','discus2c','arcus'].includes(selectedAircraft))&&keys.b?1:0,gamepadInput.wheelBrake||0,discus2cInputs.brake||0);
 const groundRun=meLaunch?.groundRun;
 if(publishTelemetry&&selectedAircraft==='pa18'){
  canvas.dataset.pa18=JSON.stringify({rpm:get('propulsion/engine/engine-rpm'),thrustLbs:get('propulsion/engine/thrust-lbs'),fuelLbs:get('propulsion/tank/contents-lbs')+get('propulsion/tank[1]/contents-lbs'),flapDegrees:get('fcs/flap-pos-deg')});
 }
 if(publishTelemetry) canvas.dataset.trimPhysics=JSON.stringify({command:get('fcs/pitch-trim-cmd-norm'),elevatorRad:get('fcs/elevator-pos-rad')});
 const keyboardElevator=(keys.arrowup?1:0)-(keys.arrowdown?1:0),keyboardAileron=(keys.arrowright?1:0)-(keys.arrowleft?1:0),keyboardRudder=(keys.q?1:0)-(keys.w?1:0);
 const mustang=selectedAircraft==='p51d';
 if((meLaunch?.assist||groundRun?.approach)&&!meLaunch.held&&(keyboardElevator||keyboardAileron||keyboardRudder||
  (groundRun?.approach&&(keys.a||keys.z||gamepadInput.airbrake>.1||brakeDemand>.1))||
  Math.max(Math.abs(gamepadInput.elevator||0),Math.abs(gamepadInput.aileron||0),Math.abs(gamepadInput.rudder||0),
   Math.abs(meInput.elevator),Math.abs(meInput.aileron),Math.abs(meInput.rudder))>.2)){
  if(groundRun?.approach){groundRun.approach=false;meLaunch.record('Manual takeover');}
  meLaunch.takeOver();
 }
 const assisted=groundRun?.approach?finalDemand(meLaunch,get,AIRPORT.elevationM):meLaunch?.controls();
 const targets=mustang?p51PilotDemand({elevator:keyboardElevator,aileron:keyboardAileron,rudder:keyboardRudder},gamepadInput):assisted;
 const elevatorTarget=targets?.elevator??(keyboardElevator||gamepadInput.elevator||meInput.elevator||discus2cInputs.elevator)*.72,aileronTarget=targets?.aileron??(keyboardAileron||gamepadInput.aileron||meInput.aileron||discus2cInputs.aileron)*.9,rudderTarget=targets?.rudder??(keyboardRudder||gamepadInput.rudder||meInput.rudder||discus2cInputs.rudder)*.85;
 const moveControl=(current,target,rate)=>current<target?Math.min(target,current+rate*fixedDt):Math.max(target,current-rate*fixedDt);
 controlInput.elevator=moveControl(controlInput.elevator,elevatorTarget,mustang ? 8 : elevatorTarget===0?3.2:2.35);controlInput.aileron=moveControl(controlInput.aileron,aileronTarget,mustang?8:aileronTarget===0?3.5:2.8);controlInput.rudder=moveControl(controlInput.rudder,rudderTarget,mustang?1:rudderTarget===0?3.2:2.5);
 const wheelBrake=groundRun?groundRun.before(fixedDt,groundRun.approach&&meLaunch.landed?1:brakeDemand,controlInput.rudder)
  :meLaunch?meLaunch.wheelBrake(brakeDemand):brakeDemand;
 set('fcs/left-brake-cmd-norm',wheelBrake);set('fcs/right-brake-cmd-norm',wheelBrake);
 if(assisted?.airbrake!==undefined)throttle=assisted.airbrake;
 else if(AIRCRAFT.type==='powered'){
  if(gamepadInput.absoluteThrottle!==null)throttle=THREE.MathUtils.lerp(throttle,gamepadInput.absoluteThrottle,1-Math.exp(-fixedDt*8));
  else throttle=clamp(throttle+(((keys.a?1:0)-(keys.z?1:0))*.3+gamepadInput.throttleDelta*.38)*fixedDt,0,1);
 }else if(keys.a||keys.z)throttle=clamp(throttle+((keys.a?1:0)-(keys.z?1:0))*.3*fixedDt,0,1);
 else if(gamepadInput.airbrake!==null&&(!meLaunch||gamepadInput.airbrake>.01||meLaunch.padBrake)){if(meLaunch)meLaunch.padBrake=gamepadInput.airbrake>.01||throttle>.01;throttle=THREE.MathUtils.lerp(throttle,gamepadInput.airbrake,1-Math.exp(-fixedDt*12));}
 const handling=mustang?p51Handling.update(controlInput,{pitchRate:get('velocities/q-rad_sec'),rollRate:get('velocities/p-rad_sec'),speedKts:get('velocities/vc-kts')},fixedDt):null;
 const signedElevator=(handling?.elevator??controlInput.elevator)*AIRCRAFT.elevatorSign,elevatorCommand=ELEVATOR_NEUTRAL+(signedElevator>=0?(1-ELEVATOR_NEUTRAL)*signedElevator:(1+ELEVATOR_NEUTRAL)*signedElevator);
 const rollCommand=handling?.aileron??controlInput.aileron*(groundRun?.authority??1);
 set('fcs/elevator-cmd-norm',elevatorCommand);set('fcs/aileron-cmd-norm',mustang?p51Command(rollCommand,poweredControlNeutral.aileron):rollCommand);set('fcs/rudder-cmd-norm',mustang?p51Command(controlInput.rudder,poweredControlNeutral.rudder):controlInput.rudder);if(AIRCRAFT.type==='powered'){set('fcs/throttle-cmd-norm',throttle);set('fcs/throttle-cmd-norm[0]',throttle);set('fcs/mixture-cmd-norm[0]',1);set('fcs/flap-cmd-norm',flapDegrees/(AIRCRAFT.maxFlaps||30))}else{set('fcs/speedbrake-cmd-norm',throttle);if(isAS33){
  as33FlapPosition+=clamp(as33Flap-as33FlapPosition,-5*fixedDt,5*fixedDt);
  set('fcs/flap-cmd-norm',(as33FlapPosition-4)/(as33FlapPosition<4?4:3));
 }else if(AIRCRAFT.hasFlaps)set('fcs/flap-cmd-norm',flapDegrees/12);}
 if(electricDrive){
  electricDrive.adjust((((keys['+']||keys['='])?1:0)-(keys['-']?1:0))*fixedDt*.5);
  electricDrive.step(fixedDt,get('velocities/vt-fps')*.3048,get('atmosphere/rho-slugs_ft3')*515.379);
  set('external_reactions/me_drive/magnitude',electricDrive.thrust/4.44822);
  set('external_reactions/me_mast/magnitude',electricDrive.drag/4.44822);
 }
 if(cloudFilm){
  const commands=cloudPilot(flightSeconds,get,ELEVATOR_NEUTRAL,AIRCRAFT.initialSpeedKts);
  controlInput.aileron=commands.aileron;
  controlInput.rudder=commands.rudder;
  set('fcs/aileron-cmd-norm',commands.aileron);
  set('fcs/elevator-cmd-norm',commands.elevator);
  set('fcs/rudder-cmd-norm',commands.rudder);
 }
 updateWeather();aerotow?.step(fixedDt,worldPosition,get,set,new THREE.Vector3(weatherFiltered?.east||0,weatherFiltered?.up||0,-(weatherFiltered?.north||0)));fdm.run();flightSeconds+=fixedDt;if(updatePa18Animations)updatePa18Animations(get,fixedDt);
 const east=get('velocities/v-east-fps')*.3048,north=get('velocities/v-north-fps')*.3048,up=get('velocities/h-dot-fps')*.3048;
 const onGround=get('gear/wow')>.5;
 const cues=flightCues.step(fixedDt,{
  wheelSurface:onGround?wheelSurface(insideRunway(worldPosition.x,worldPosition.z,contactRunway,runwayGroup.position),
   groundRun?.plan?.surface==='grass'?AIRPORT.surface:groundRun?.plan?.surface??AIRPORT.surface):null,
  ground:onGround,verticalMps:up,groundMps:onGround?Math.abs(get('velocities/vg-fps'))*.3048:0,
  roughness:onGround?runwayRoughness(worldPosition.x,worldPosition.z,contactRunway,runwayGroup.position):0,
  // Body Z is positive down. Normalize the upward gear reaction by weight.
  gearLoad:onGround?-get('forces/fbz-gear-lbs')/Math.max(1,get('inertia/weight-lbs')):0,
  wheelBrake:onGround?get('fcs/left-brake-cmd-norm'):0,
  nx:get('accelerations/Nx'),ny:get('accelerations/Ny'),
  p:get('velocities/p-rad_sec'),q:get('velocities/q-rad_sec'),r:get('velocities/r-rad_sec'),
  bankRad:get('attitude/phi-rad'),manualLook:cameraDragging||Math.abs(targetCockpitHeadYaw)+Math.abs(targetCockpitHeadPitch)>.01,
  towAttached:!!aerotow?.attached,tensionN:aerotow?.tensionN??0,
  nz:get('accelerations/Nz'),wingRoll:thermalWingLift?.coefficient??0,airBump:airBumps.level,
  qbarPsf:get('aero/qbar-psf'),alphaDeg:get('aero/alpha-deg'),stallHysteresis:get('aero/stall-hyst-norm'),
  airbrake:AIRCRAFT.type==='powered'?0:get('fcs/speedbrake-pos-norm'),
  rpm:electricDrive?.rpm??(pistonAudio?get('propulsion/engine/engine-rpm'):0)
 });
 cues.scrape=groundRun?.scrub??0;
 cues.touchdown=groundRun?.plan?groundRun.strike:0;
 cues.wetRoll=groundRun?.plan?.surface==='wet'&&!groundRun.grass?cues.surface:0;
 if(groundRun){
  cues.impact=Math.max(cues.impact,groundRun.pulse);
  cues.surface=Math.min(1,cues.surface+.38*Math.abs(groundRun.bump));
  cues.roadPulse+=groundRun.bump*.45;
 }
 cockpitHeadMotion.update(fixedDt,cues,immersion);
 const vario=variometer.update({altitudeM:get('position/h-sl-ft')*.3048,tasMps:get('velocities/vt-fps')*.3048,dt:fixedDt});varioSpeedMps=vario.electronic;varioMechanicalMps=vario.mechanical;varioAverageMps=vario.average;
 worldPosition.x+=east*fixedDt;worldPosition.y=physicsSceneAltitude(fdm,AIRPORT.elevationM)??worldPosition.y;worldPosition.z-=north*fixedDt;
 if(isMe&&as33Visual){
  const msl=get('position/h-sl-ft')*.3048;
  as33Visual.navigation.update({
   tick:Math.round(flightSeconds*120),east,north,x:worldPosition.x,z:worldPosition.z,
   headingDeg:get('attitude/psi-rad')*180/Math.PI,altitudeM:msl,groundMsl,
   speedKts:get('velocities/vc-kts'),tasKts:get('velocities/vt-fps')*.3048*3.6/1.852,
   nettoMps:get('gear/wow')?null:varioSpeedMps+get('aero/force/as33-drag')*get('velocities/vt-fps')*.3048/Math.max(1,get('inertia/weight-lbs')),
   hostTask:taskActive?activeTask:null,hostIndex:taskIndex,te:varioSpeedMps,scale:Math.sqrt(1.070/(get("atmosphere/rho-slugs_ft3")*515.379)),
   origin:AIRPORT,fix:3,gpsM:msl,airborne:!get('gear/wow'),macCready,
   height:physicsTerrainMsl,lxRelief,windEast:weatherFiltered?.east,windNorth:weatherFiltered?.north,
   bank:get("attitude/phi-rad")*180/Math.PI,
   mapTerrain:terrainAtWorld,mapGeography:discusMapGeography,mapWater:mappedWaterPolygons
  });
 }
 meLaunch?.step(fixedDt);
 if(groundRun){
  groundRun.after(fixedDt);
  if(meLaunch.parked)groundRun.approach=false;
 }
 if((aerotow?.active||isMe)&&worldPosition.y-((groundMsl??AIRPORT.elevationM)-AIRPORT.elevationM)>15)landingReported=false;
 flightRecorder.step(fixedDt,()=>{
  const sample={x:worldPosition.x,y:worldPosition.y,z:worldPosition.z,ground:terrainAtWorld(worldPosition.x,worldPosition.z),speed:get('velocities/vc-kts'),vs:up,psi:get('attitude/psi-rad'),lift:weatherFiltered?.up??0,thermal:currentThermalLift??0,ridge:currentOrographicLift??0,windEast:weatherFiltered?.east??0,windNorth:weatherFiltered?.north??0};
  if(pilotTrial)Object.assign(sample,{bank:get('attitude/phi-rad')*180/Math.PI,teVario:varioSpeedMps,
   wave:weatherTarget?.wave??0,rotorUp:weatherTarget?.rotorUp??0,valleyEast:weatherTarget?.valleyEast??0,
   valleyNorth:weatherTarget?.valleyNorth??0,turbulence:weatherTarget?.turbulence??0,
   airbrake:get('fcs/speedbrake-pos-norm'),flaps:get('fcs/flap-pos-deg'),motorRpm:electricDrive?.rpm??0});
  if(advancedThermal){const core=advancedThermal.coreAt(flightSeconds,worldPosition.y);Object.assign(sample,{coreX:core.x,coreZ:core.z,bank:get('attitude/phi-deg')});}
  return sample;
 });
 if(publishTelemetry) canvas.dataset.telemetry=JSON.stringify({aircraft:AIRCRAFT.name,speed:get('velocities/vc-kts'),phi:get('attitude/phi-rad'),theta:get('attitude/theta-rad'),psi:get('attitude/psi-rad'),aoa:get('aero/alpha-deg'),beta:get('aero/beta-deg'),loadFactor:get('accelerations/Nz'),vs:up,teVario:varioSpeedMps,elevator:controlInput.elevator,aileron:controlInput.aileron,rudder:controlInput.rudder,power:throttle,electricDrive:electricDrive??undefined,flaps:isAS33?get('fcs/flap-pos-deg'):flapDegrees,airbrake:get('fcs/speedbrake-pos-norm'),macCready,speedToFlyKts,x:worldPosition.x,y:worldPosition.y,z:worldPosition.z});
}
const surfaceAxisX=new THREE.Vector3(1,0,0),surfaceAxisY=new THREE.Vector3(0,1,0),surfaceAxisYNegative=new THREE.Vector3(0,-1,0),surfaceAxisZ=new THREE.Vector3(0,0,1),surfaceAxisZNegative=new THREE.Vector3(0,0,-1),surfaceAxisXNegative=new THREE.Vector3(-1,0,0),surfaceDeflection=new THREE.Quaternion(),stickRollRotation=new THREE.Quaternion(),stickPitchRotation=new THREE.Quaternion(),compassRollRotation=new THREE.Quaternion(),compassPitchRotation=new THREE.Quaternion(),compassHeadingRotation=new THREE.Quaternion();
// FlightGear's two-point hinge axes converted into the exported glTF Y-up
// coordinate system: (FG x,y,z) -> (glTF y,z,x). The previous version used
// the intermediate Blender coordinates and therefore rotated off the hinge.
const aileronAxisLeft=new THREE.Vector3(...(AIRCRAFT.aileronAxes?.[0]||[-2.77751,.21863,-.32381])).normalize();
const aileronAxisRight=new THREE.Vector3(...(AIRCRAFT.aileronAxes?.[1]||[2.77751,.21863,-.32381])).normalize();
const gearDoorAxis=new THREE.Vector3(0,.045471,.350555).normalize(),gearWheelAxis=new THREE.Vector3(1,0,0);
const aircraftSunDirection=new THREE.Vector3(),aircraftShadowCenter=new THREE.Vector3(),cockpitSkyDirection=new THREE.Vector3(),cockpitLightCenter=new THREE.Vector3(),canopyProbeWorldPosition=new THREE.Vector3();
const airbrakeAxis=new THREE.Vector3(0,0,1),airbrakeTransformA=new THREE.Matrix4(),airbrakeTransformB=new THREE.Matrix4(),airbrakeTransformScratch=new THREE.Matrix4(),airbrakeResult=new THREE.Matrix4();
let aircraftWeatherDirect=1,aircraftWeatherDiffuse=1,aircraftWeatherLast=0;
function syncAircraftSun(){const now=performance.now(),response=1-Math.exp(-Math.min(.1,(now-aircraftWeatherLast)/1000)/.7);aircraftWeatherLast=now;const weather=environment.getAircraftWeather(worldPosition);aircraftWeatherDirect+=(weather.direct-aircraftWeatherDirect)*response;aircraftWeatherDiffuse+=(weather.diffuse-aircraftWeatherDiffuse)*response;aircraftFill.intensity*=aircraftWeatherDiffuse;aircraftAmbient.intensity*=aircraftWeatherDiffuse;cockpitDiffuseFill.intensity*=aircraftWeatherDiffuse;cockpitSkyFill.intensity*=aircraftWeatherDiffuse;aircraftFill.color.copy(environment.skyLightColor);aircraftAmbient.color.copy(environment.skyLightColor);cockpitSkyFill.color.copy(environment.skyLightColor);
 // White cockpit surfaces mix neutral reflected daylight into the sky lobe.
 // Preserve the weather-dependent luminance as daylight fades.
 if(as33PanelLighting&&cockpitView){
  cockpitSkyFill.color.lerp(meNeutral.setScalar(cockpitSkyFill.color.g),.74);
 }
 updateAircraftShadowFrustum();
 const source=environment.sunlight;
 aircraftSun.color.copy(source.color);
 aircraftSun.intensity=environment.clearSunIntensity*aircraftWeatherDirect;
 renderer.aircraftLights.weatherDirect=aircraftWeatherDirect;
 aircraftSunDirection.copy(source.position).sub(source.target.position).normalize();
 groundShadow?.update(aircraft,gearPosition);
 as33Visual?.screenLighting?.(aircraftSunDirection,aircraftSun.intensity,aircraftWeatherDiffuse*environment.skyLightColor.g,cockpitEyeExposure);
 aircraftShadowCenter.copy(cockpitView?cockpitOffset:worldPosition);
 // Centre the close shadow volume on the occupied cabin. A box centred on
 // the eye clips the forward footwell when sunlight enters from the side.
 if(cockpitView&&as33PanelLighting)aircraftShadowCenter.add(aircraftSkyDirection.set(0,-.245,.39));
 if(cockpitView)aircraft.localToWorld(aircraftShadowCenter);
 aircraftSun.position.copy(aircraftShadowCenter).addScaledVector(aircraftSunDirection,36);aircraftSun.target.position.copy(aircraftShadowCenter);canopyWorldToAircraft.setFromMatrix4(aircraft.matrixWorld).invert();cockpitReflectionCamera.getWorldPosition(canopyProbeWorldPosition);for(const material of aircraftCanopyMaterials){material.userData.sunDirection.copy(aircraftSunDirection);material.uniforms.uProbeWorldPosition?.value.copy(canopyProbeWorldPosition);if(material.uniforms.uExposure)material.uniforms.uExposure.value=renderer.toneMappingExposure}}

function deflectSurface(surface,axis,angle){if(!surface?.userData.neutralQuaternion)return;surface.quaternion.copy(surface.userData.neutralQuaternion).multiply(surfaceDeflection.setFromAxisAngle(axis,angle))}
function updateLandingGearVisual(position){
 if(AIRCRAFT.name!=='LS8')return;const doorOpen=THREE.MathUtils.smoothstep(position,0,.12);
 deflectSurface(landingGear.doorLeft,gearDoorAxis,-THREE.MathUtils.degToRad(105)*doorOpen);deflectSurface(landingGear.doorRight,gearDoorAxis,THREE.MathUtils.degToRad(105)*doorOpen);deflectSurface(landingGear.wheel,gearWheelAxis,-THREE.MathUtils.degToRad(55)*(1-position));if(landingGear.wheel)landingGear.wheel.visible=position>.045;
}
function rotationAboutAirbrakePivot(target,pivotX,pivotY,angle){
 target.makeTranslation(pivotX,pivotY,0);airbrakeTransformScratch.makeRotationAxis(airbrakeAxis,angle);target.multiply(airbrakeTransformScratch);airbrakeTransformScratch.makeTranslation(-pivotX,-pivotY,0);return target.multiply(airbrakeTransformScratch);
}
function applyAirbrakeTransform(part,transform){if(!part?.userData.neutralMatrix)return;airbrakeResult.copy(transform).multiply(part.userData.neutralMatrix);airbrakeResult.decompose(part.position,part.quaternion,part.scale)}
function deployAirbrake(surface,position){
 const mechanism=surface?.userData.mechanism;if(!mechanism)return;
 if(mechanism.kind==='ls8'){
  // LS8 Schempp-Hirth brakes use a scissor action, not a single rotating
  // plate. These are the four authored FlightGear pivots converted to the
  // exported glTF Y-up coordinates and expressed relative to each wing's
  // AIRBRAKE pivot. L/R motion is mirrored and reaches the source's 70 deg.
  const {mirror,innerBlade,outerBlade,innerLink,outerLink}=mechanism;
  const primaryAngle=mirror*THREE.MathUtils.degToRad(70)*position,counterAngle=-primaryAngle;
  airbrakeTransformB.makeRotationAxis(airbrakeAxis,primaryAngle);
  rotationAboutAirbrakePivot(airbrakeTransformA,mirror*.12561,.015936,counterAngle);airbrakeTransformA.multiply(airbrakeTransformB);applyAirbrakeTransform(innerBlade,airbrakeTransformA);
  rotationAboutAirbrakePivot(airbrakeTransformA,mirror*.06638,.007834,counterAngle);airbrakeTransformA.multiply(airbrakeTransformB);applyAirbrakeTransform(outerBlade,airbrakeTransformA);
  airbrakeTransformA.makeRotationAxis(airbrakeAxis,counterAngle);applyAirbrakeTransform(innerLink,airbrakeTransformA);
  rotationAboutAirbrakePivot(airbrakeTransformA,mirror*1.00373,.079376,counterAngle);applyAirbrakeTransform(outerLink,airbrakeTransformA);
  return;
 }
 // Reproduce the official FlightGear ASK 21 linkage: the blade receives two
 // opposite 34.65-degree rotations around displaced pivots, so it rises only
 // by the real scissor travel instead of rotating or translating far above the
 // wing. The two short actuator links each rotate around their authored pivot.
 const {mirror,blade,innerLink,outerLink}=mechanism,primaryAngle=-mirror*THREE.MathUtils.degToRad(34.65)*position,counterAngle=-primaryAngle;
 airbrakeTransformA.makeRotationAxis(airbrakeAxis,primaryAngle);applyAirbrakeTransform(innerLink,airbrakeTransformA);
 rotationAboutAirbrakePivot(airbrakeTransformA,mirror*.7001,.04545,primaryAngle);applyAirbrakeTransform(outerLink,airbrakeTransformA);
 airbrakeTransformA.makeRotationAxis(airbrakeAxis,primaryAngle);rotationAboutAirbrakePivot(airbrakeTransformB,-mirror*.24129,.04097,counterAngle);airbrakeTransformB.multiply(airbrakeTransformA);applyAirbrakeTransform(blade,airbrakeTransformB);
}
function updateControlSurfaces(){
 if(discus2cVisual)return;
 if(as33Visual){
  as33Visual.pose(frameDelta,{electricDrive,bank:get('attitude/phi-rad'),roll:controlInput.aileron,pitch:-get('fcs/elevator-pos-norm'),yaw:as33Visual.master?controlInput.rudder:-controlInput.rudder,flapIndex:as33FlapPosition,gearUp:1-get('gear/gear-pos-norm'),brake:get('fcs/speedbrake-pos-norm'),groundSpeed:get('gear/wow')?Math.max(0,get('velocities/vg-fps')*.3048):0,canopy:discusCanopyOpen,trim:-get('fcs/pitch-trim-cmd-norm')});
  if(as33Visual.master){
   cockpitOffset.copy(as33Visual.eye);
   const s=as33Visual.state;
   if(!cockpitView||!running||weatherOpen)clearMeInput();
   if(!s.reportAt||performance.now()>=s.reportAt){
    s.reportAt=performance.now()+175;
    canvas.dataset.as33Me=JSON.stringify({
     version:as33Visual.finish.version,revision:as33Visual.finish.revision,registration:as33Visual.finish.registration,
     setup:as33Visual.finish.setup,finish:as33Visual.finish.exteriorFinish,pilot:as33Visual.hasPilot,station:cockpitView?'cockpit':'exterior',
     seatHeight:s.seatHeight,backrest:s.backrest,controls:as33Visual.panelControls.ids.size,last:as33Visual.panelControls.lastControl,
     gear:gearCommand,flap:as33Flap,brake:throttle,trim:get('fcs/pitch-trim-cmd-norm'),
     canopy:as33Visual.canopy,ias:get('velocities/vc-kts')*1.852,heading:get('attitude/psi-rad')*180/Math.PI,
     altitude:get('position/h-sl-ft')*.3048,vario:varioSpeedMps,water:s.waterLitres,weight:get('inertia/weight-lbs')*.45359237,
     lx:as33Visual.navigation.stage,com:s.radioPowered?s.active:null,standby:s.standby,
     ptt:s.ptt,isolated:electricDrive.isolated,travel:electricDrive.travel,rpm:electricDrive.rpm,command:electricDrive.command});
   }
  }
  return;
 }
 if(eurofoxVisual){updateEurofox(eurofoxVisual,get,frameDelta||1/60,eurofoxInputs);return;}
 if(arcusVisual){const response=1-Math.exp(-Math.min(.05,frameDelta||1/60)*3);const canopy=THREE.MathUtils.lerp(arcusVisual.state.canopy,arcusCanopy,response);arcusVisual.update({...arcusManual,aileron:get('fcs/left-aileron-pos-norm'),elevator:-get('fcs/elevator-pos-norm'),rudder:get('fcs/rudder-pos-norm'),flaps:get('fcs/flap-pos-norm'),airbrake:arcusAirbrakeInspection?1:get('fcs/speedbrake-pos-norm'),gear:get('gear/gear-pos-norm'),canopy:Math.abs(canopy-arcusCanopy)<.001?arcusCanopy:canopy,lock:arcusLock,trim:-get('fcs/pitch-trim-cmd-norm'),wheelBrake:Math.max(get('fcs/left-brake-cmd-norm'),get('fcs/right-brake-cmd-norm'))},frameDelta||1/60);return;}

 if(discusVisual){discusVisual.update({...discusControlState(controlInput,get),canopyOpen:discusCanopyOpen});discusSystems.setGear(get('gear/gear-pos-norm'));return;}
 const airbrakePosition=AIRCRAFT.type==='powered'?0:get('fcs/speedbrake-pos-norm'),aileronAngle=-controlInput.aileron*THREE.MathUtils.degToRad(24);
 deflectSurface(controlSurfaces.aileronLeft,aileronAxisLeft,aileronAngle);deflectSurface(controlSurfaces.aileronRight,aileronAxisRight,aileronAngle);
 deflectSurface(controlSurfaces.elevator,surfaceAxisX,AIRCRAFT.name==='LS8'?get('fcs/elevator-pos-rad'):controlInput.elevator*.36);deflectSurface(controlSurfaces.rudder,surfaceAxisY,controlInput.rudder*.38);deployAirbrake(controlSurfaces.airbrakeLeft,airbrakePosition);deployAirbrake(controlSurfaces.airbrakeRight,airbrakePosition);gearPosition=THREE.MathUtils.lerp(gearPosition,gearCommand,1-Math.exp(-fixedDt*2.8));updateLandingGearVisual(gearPosition);
 const stick=cockpitControls.stick;if(stick?.userData.neutralQuaternion){stickRollRotation.setFromAxisAngle(surfaceAxisZ,-controlInput.aileron*THREE.MathUtils.degToRad(30));stickPitchRotation.setFromAxisAngle(surfaceAxisX,-controlInput.elevator*THREE.MathUtils.degToRad(30));stick.quaternion.copy(stick.userData.neutralQuaternion).multiply(stickRollRotation).multiply(stickPitchRotation)}
}
const flightGearAsiScale=[[0,0],[40,30.15],[50,59.3],[60,83.4],[70,114.5],[80,140.7],[90,165.8],[100,189.6],[110,210],[120,228],[130,244],[140,261],[150,280],[160,294],[170,314],[180,331],[190,347],[200,363],[210,378],[220,392],[230,410],[240,425],[250,441],[260,460],[270,475],[280,488],[290,500],[300,510]];
function flightGearAsiAngle(speedKmh){const value=clamp(speedKmh,0,300);for(let i=1;i<flightGearAsiScale.length;i++){const [highSpeed,highAngle]=flightGearAsiScale[i];if(value<=highSpeed){const [lowSpeed,lowAngle]=flightGearAsiScale[i-1],mix=(value-lowSpeed)/(highSpeed-lowSpeed);return 90+THREE.MathUtils.lerp(lowAngle,highAngle,mix)}}return 600}
// Exact placements from FlightGear LS8 Models/ls8.xml. FlightGear offsets use
// X forward, Y left, Z up. Blender first stores these as (Y,-X,Z), then its
// glTF exporter changes Z-up to Y-up, yielding runtime coordinates (Y,Z,X).
// Keeping these as 3D anchors makes every face stay inside its authored panel
// aperture across viewport sizes, camera FOV changes and aircraft motion.
const flightGearCockpitAnchors=[
 {element:cockpitUi.compassUnit,offset:[-1.13386,0,.115],widthM:.057,heightM:.057,baseWidth:46,baseHeight:46},
 {element:cockpitUi.flarmUnit,offset:[-1.028,-.035,.07],widthM:.046,heightM:.038,baseWidth:42,baseHeight:35},
 // FlightGear's ASI attachment origin sits below the centre of the large
 // circular panel recess in this exported cockpit variant. Offset the visible
 // face to the recess centre while retaining the authored X/Y attachment.
 {element:cockpitUi.asiUnit,offset:[-1.033,0,.030829],widthM:.08,heightM:.08,baseWidth:70,baseHeight:70},
 {element:cockpitUi.s3Unit,offset:[-1.03,.08,.04],widthM:.057,heightM:.057,baseWidth:64,baseHeight:64},
 {element:cockpitUi.altimeterUnit,offset:[-1.03,-.08,-.038],widthM:.057,heightM:.057,baseWidth:70,baseHeight:70},
 {element:cockpitUi.varioUnit,offset:[-1.03,.08,-.038],widthM:.057,heightM:.057,baseWidth:70,baseHeight:70},
 {element:cockpitUi.radioUnit,offset:[-1.03,0,-.091247],widthM:.057,heightM:.057,baseWidth:64,baseHeight:64},
 // The BXP6401 is mounted just left of the stick. Move its screen-space face
 // to the clear side of the authored stick because HTML cannot depth-test.
 {element:cockpitUi.transponderUnit,offset:[-1.03,-.017,-.170831],widthM:.057,heightM:.057,baseWidth:64,baseHeight:64}
];
const cockpitProjectionPoint=new THREE.Vector3(),cockpitProjectionLeft=new THREE.Vector3(),cockpitProjectionRight=new THREE.Vector3(),cockpitProjectionTop=new THREE.Vector3(),cockpitProjectionBottom=new THREE.Vector3();
function projectFlightGearOffset(offset,target){
 target.set(offset[1],offset[2],offset[0]);aircraftVisualModel.localToWorld(target);return target.project(camera);
}
function updateCockpitInstrumentPlacement(){
 if(AIRCRAFT.name!=='LS8'||!aircraftVisualModel)return;
 aircraftVisualModel.updateWorldMatrix(true,false);camera.updateMatrixWorld(true);
 for(const anchor of flightGearCockpitAnchors){
  const {element,offset,widthM,heightM,baseWidth,baseHeight}=anchor;if(!element)continue;
  projectFlightGearOffset(offset,cockpitProjectionPoint);
  projectFlightGearOffset([offset[0],offset[1]-widthM*.5,offset[2]],cockpitProjectionLeft);
  projectFlightGearOffset([offset[0],offset[1]+widthM*.5,offset[2]],cockpitProjectionRight);
  projectFlightGearOffset([offset[0],offset[1],offset[2]+heightM*.5],cockpitProjectionTop);
  projectFlightGearOffset([offset[0],offset[1],offset[2]-heightM*.5],cockpitProjectionBottom);
  const x=(cockpitProjectionPoint.x*.5+.5)*innerWidth,y=(-cockpitProjectionPoint.y*.5+.5)*innerHeight;
  const projectedWidth=Math.abs(cockpitProjectionRight.x-cockpitProjectionLeft.x)*innerWidth*.5;
  const projectedHeight=Math.abs(cockpitProjectionTop.y-cockpitProjectionBottom.y)*innerHeight*.5;
  const scale=clamp(Math.sqrt(projectedWidth/baseWidth*projectedHeight/baseHeight),.35,3.5);
  element.style.left=`${x.toFixed(2)}px`;element.style.top=`${y.toFixed(2)}px`;element.style.setProperty('--fg-panel-scale',scale.toFixed(4));element.style.visibility='visible';
 }
}
function updateCockpitInstruments(speed,altitudeFt,headingDeg,betaDeg,rollRad=0,pitchRad=0,dt=0){
 if(discus2cVisual){
  discus2cVisual.update(running&&!weatherOpen?dt:0,{speedKts:speed,altitudeM:altitudeFt*.3048,varioMps:varioSpeedMps,headingDeg,bankRad:rollRad,pitchRad,aileron:controlInput.aileron,elevator:controlInput.elevator,rudder:controlInput.rudder,airbrake:get('fcs/speedbrake-pos-norm'),gear:get('gear/gear-pos-norm'),wheelBrake:Math.max(get('fcs/left-brake-cmd-norm'),get('fcs/right-brake-cmd-norm')),trim:elevatorTrim.value,canopy:discusCanopyOpen,macCready,x:worldPosition.x,z:worldPosition.z,ballastFraction:waterBallast.state.total/202,ballastOpen:waterBallast.state.open,gearCommand,airbrakeCommand:throttle,y:worldPosition.y,traffic:companions.getTraffic(),taskPoints:taskActive?activeTask.points:[],taskWaypointIndex:taskActive?taskIndex:0,mapWater:mappedWaterPolygons??[],mapGeography:discusMapGeography,mapThermals:environment.getThermals(),mapTerrain:terrainAtWorld,airportCode:AIRPORT.icao,temperatureC:get('atmosphere/T-R')>0?get('atmosphere/T-R')*5/9-273.15:15});
  canvas.dataset.discus2cInstruments=JSON.stringify({speedKph:discus2cVisual.state.state.speed,altitudeM:discus2cVisual.state.state.altitude,varioMps:discus2cVisual.state.state.verticalSpeed,gear:discus2cVisual.state.state.gear,canopy:discusCanopyOpen,airbrake:get('fcs/speedbrake-pos-norm'),gearCommand,trim:elevatorTrim.value,wheelBrake:Math.max(get('fcs/left-brake-cmd-norm'),get('fcs/right-brake-cmd-norm')),busPowered:discus2cVisual.state.busPowered(),radioActive:discus2cVisual.state.state.radioActive});
  varioVolume=discus2cVisual.state.powered('vario')?discus2cVisual.state.state.varioVolume:0;
 }

 if(running&&!weatherOpen&&!canopyInspectionPaused&&!document.hidden)updateYawStrings(dt);
 ask21Cockpit?.update?.({speed,altitudeFt,vario:varioMechanicalMps,heading:headingDeg,beta:betaDeg,roll:rollRad,dt,macCready});
 if(arcusVisual)arcusVisual.setFlightData({iasKph:speed*1.852,altitudeM:altitudeFt*.3048,varioMps:varioSpeedMps,backupVarioMps:varioMechanicalMps,headingDeg,qnhHpa:get('atmosphere/P-sl-psf')*47.88025898/100,...arcusRadio,latitude:get('position/lat-gc-deg'),longitude:get('position/long-gc-deg')});
 as33Visual?.mechanical?.(speed*1.852,varioMechanicalMps,headingDeg);
 if(as33Visual)as33Visual.display(performance.now(),()=>({sampled:isMe,averageMps:varioAverageMps,oat:get('atmosphere/T-R')*5/9-273.15,origin:AIRPORT,height:physicsTerrainMsl,lxRelief,tick:Math.round(flightSeconds*120),electricDrive,iasKph:speed*1.852,altitudeM:altitudeFt*.3048,varioMps:varioSpeedMps,mechanicalMps:varioMechanicalMps,nettoMps:get('gear/wow')?null:varioSpeedMps+get('aero/force/as33-drag')*get('velocities/vt-fps')*.3048/Math.max(1,get('inertia/weight-lbs')),taskPoints:taskActive?activeTask.points:[],taskWaypointIndex:taskActive?taskIndex:0,mapTerrain:terrainAtWorld,mapGeography:discusMapGeography,mapWater:mappedWaterPolygons??[],mapThermals:environment.getThermals(),airportCode:AIRPORT.icao,macCready,bankRad:rollRad,pitchRad,headingDeg,x:worldPosition.x,z:worldPosition.z}));
 if(discusSystems){const liveDiscus={speedKts:speed,altitudeM:altitudeFt*.3048,varioMps:varioSpeedMps,backupVarioMps:varioMechanicalMps,headingDeg,x:worldPosition.x,z:worldPosition.z,...discusDisplays?.radio};
 const angles=discusSystems.updateGauges(liveDiscus);canvas.dataset.discusInstruments=JSON.stringify({...liveDiscus,angles,gear:get('gear/gear-pos-norm'),canopy:discusCanopyOpen});discusDisplays.update(performance.now(),liveDiscus);}
 const speedKmh=speed*1.852,altitudeM=altitudeFt*.3048,te=clamp(varioSpeedMps,-5,5),mechanicalTe=clamp(varioMechanicalMps,-6.33,6.33);
 cockpitUi.asiNeedle.style.transform=`rotate(${flightGearAsiAngle(speedKmh)}deg)`;cockpitUi.asi.textContent=String(Math.round(speedKmh));
 cockpitUi.altNeedle.style.transform=`rotate(${90+altitudeFt*.10973}deg)`;cockpitUi.altThousandsNeedle.style.transform=`rotate(${90+altitudeFt*.010973}deg)`;cockpitUi.alt.textContent=String(Math.max(0,Math.round(altitudeM))).padStart(4,'0');
 cockpitUi.varioNeedle.style.transform=`rotate(${180+mechanicalTe/6.33*171}deg)`;cockpitUi.vario.textContent=`${mechanicalTe>=0?'+':''}${mechanicalTe.toFixed(1)}`;cockpitUi.s3Vario.textContent=`${te>=0?'+':''}${te.toFixed(1)}`;cockpitUi.climbAverage.textContent=varioAverageMps.toFixed(1);cockpitUi.mcRing.style.transform=`rotate(${macCready/5*300}deg)`;
 speedToFlyKts=AIRCRAFT.type==='powered'?AIRCRAFT.bestGlideKts:clamp(AIRCRAFT.bestGlideKts+macCready*7+Math.max(0,-te)*3-Math.max(0,te)*2,AIRCRAFT.stallKts+5,95);
 const flightLevel=Math.max(0,Math.round(altitudeFt/100));cockpitUi.compass.style.transform=`rotate(${-headingDeg}deg)`;cockpitUi.heading.textContent=String(Math.round(headingDeg)%360).padStart(3,'0');cockpitUi.transponderAltitude.textContent=String(flightLevel).padStart(3,'0');if(flightLevel!==cockpitTransponderFlightLevel){cockpitTransponderFlightLevel=flightLevel;drawLs8TransponderFace(flightLevel)}
 drawLs8S3(te,macCready,varioAverageMps);
 updateLs8SoaringComputer(speed,headingDeg);
 const axisNeedle=surfaceAxisZNegative;
 deflectSurface(cockpit3d.asiNeedle,axisNeedle,THREE.MathUtils.degToRad(flightGearAsiAngle(speedKmh)-90));
 deflectSurface(cockpit3d.altHundreds,axisNeedle,THREE.MathUtils.degToRad(altitudeFt*.10973));deflectSurface(cockpit3d.altThousands,axisNeedle,THREE.MathUtils.degToRad(altitudeFt*.010973));
 deflectSurface(cockpit3d.varioNeedle,axisNeedle,THREE.MathUtils.degToRad(mechanicalTe/6.33*171));deflectSurface(cockpit3d.varioMc,axisNeedle,THREE.MathUtils.degToRad(macCready/5*300));deflectSurface(cockpit3d.s3Needle,axisNeedle,THREE.MathUtils.degToRad(clamp(te*24,-132,132)));
 if(cockpit3d.compassCard?.userData.neutralQuaternion){
  // Reproduce the animation signs authored in FlightGear's compass.xml:
  // roll about +X, pitch about -Y and heading about +Z after conversion into
  // Flightline coordinates. Roll/pitch follow the gravity suspension without
  // lag; only the fluid magnetic heading receives mild damping.
  const targetRoll=rollRad,targetPitch=pitchRad,targetHeading=THREE.MathUtils.degToRad(headingDeg),headingResponse=1-Math.exp(-Math.max(dt,0)*3.2);
  if(compassDampedHeading===null){compassDampedRoll=targetRoll;compassDampedPitch=targetPitch;compassDampedHeading=targetHeading}else{compassDampedRoll=targetRoll;compassDampedPitch=targetPitch;const headingDelta=Math.atan2(Math.sin(targetHeading-compassDampedHeading),Math.cos(targetHeading-compassDampedHeading));compassDampedHeading+=headingDelta*headingResponse}
  compassRollRotation.setFromAxisAngle(surfaceAxisZ,compassDampedRoll);compassPitchRotation.setFromAxisAngle(surfaceAxisXNegative,compassDampedPitch);compassHeadingRotation.setFromAxisAngle(surfaceAxisY,compassDampedHeading);cockpit3d.compassCard.quaternion.copy(cockpit3d.compassCard.userData.neutralQuaternion).multiply(compassRollRotation).multiply(compassPitchRotation).multiply(compassHeadingRotation)
 }
}
const forward=new THREE.Vector3(),right=new THREE.Vector3(),aircraftUp=new THREE.Vector3();
const viewTrack=isMe&&streamBjorli?createViewTrack(canvas,new URLSearchParams(location.search).get('viewtrack'),canopyInspectionPaused):null;
if(inspectScenery&&viewTrack){
 import('../ui/scenery-review/viewer.js').then(({mountSceneryReview})=>{
  if(!runtimeDisposed)mountSceneryReview(canvas,bjorliTerrain,alpineDetail);
 });
}
function updateAircraft(dt,gamepad,now){
 if(!meLaunch?.parked){
  if(mast.returnView)toggleMastView();
 }
 launchGuide?.update(now,running&&!weatherOpen&&!canopyInspectionPaused);
 if(!fdm){flightFeedback.stop();return;}
 if(cockpitView){const previousFov=cockpitHorizontalFov;cockpitHorizontalFov=THREE.MathUtils.lerp(cockpitHorizontalFov,targetCockpitHorizontalFov,1-Math.exp(-dt*12));if(Math.abs(cockpitHorizontalFov-previousFov)>.0001)updateCameraProjection()}
 frameDelta=dt;aerotow?.render();syncTowTelemetry();updateControlSurfaces();as33NavigationPanel?.update(running&&!weatherOpen);discusNavigationPanel?.update(running&&!weatherOpen);discusPanel?.update(running&&!weatherOpen);discus2cPanel?.update(running&&!weatherOpen);arcusPanel?.update(running&&!weatherOpen);if(arcusVisual){arcusCrew?.update(running&&!weatherOpen&&!canopyInspectionPaused&&!document.hidden?dt:0,{bank:get('attitude/phi-rad')});arcusCrew?.setDistance(cockpitView?0:camera.position.distanceTo(worldPosition));arcusVisual.updateFlex(get('gear/wow')>.5?0:get('accelerations/Nz'),running&&!weatherOpen&&!canopyInspectionPaused&&!document.hidden?dt:0);arcusVisual.selectLod(camera.position.distanceTo(worldPosition),cockpitView).then(changed=>{if(runtimeDisposed||!arcusVisual||!changed)return;environment.setForegroundObject(aircraft);const allGlass=[...arcusVisual.levels.values()].flatMap(a=>a.glass);environment.setForegroundGlassObjects(allGlass);}).catch(e=>console.warn('Arcus LOD unavailable',e));canvas.dataset.arcusState=JSON.stringify({cameraDistance,targetCameraDistance,visible:arcusVisual.model.visible,levels:[...arcusVisual.levels].map(([lod,a])=>({lod,visible:a.model.visible,triangles:a.triangles})),lod:arcusVisual.currentLod,seat:arcusSeat,crewHeads:arcusCrew?.heads.map(head=>head.pose),flexM:arcusVisual.flexMetres,flexBudget:arcusVisual.flexBudget,...arcusVisual.state,cockpit:arcusVisual.cockpitState});}
 aircraftWingFlex?.update(running&&!canopyInspectionPaused?dt:0,{load:flightCues.state.nz,speed:get('velocities/vc-kts')*.514444,roll:controlInput.aileron+(AIRCRAFT.fdmModel==='as33'?flightCues.state.wingRoll*125:0),ground:get('gear/wow')>.5});
 if(aircraftWingFlex)canvas.dataset.wingFlex=JSON.stringify({leftM:aircraftWingFlex.state.left,rightM:aircraftWingFlex.state.right});
 const phi=get('attitude/phi-rad'),theta=get('attitude/theta-rad'),psi=get('attitude/psi-rad');aircraft.position.copy(worldPosition);aircraft.rotation.set(-theta,Math.PI-psi,phi,'YXZ');if(discusVisual)alignDiscusFlightFrame(aircraft);
 cameraDistance=THREE.MathUtils.lerp(cameraDistance,targetCameraDistance,1-Math.exp(-dt*9));
 forward.set(0,0,discusVisual?-1:1).applyQuaternion(aircraft.quaternion);
 right.set(discusVisual?-1:1,0,0).applyQuaternion(aircraft.quaternion);
 aircraftUp.set(0,1,0).applyQuaternion(aircraft.quaternion);
 const nearestThermal=assistantLevel===1?environment.getNearestThermal(worldPosition):null;thermalFinder.classList.toggle('hidden',assistantLevel!==1||!nearestThermal);if(nearestThermal){const targetHeading=Math.atan2(nearestThermal.x-worldPosition.x,-(nearestThermal.z-worldPosition.z)),relative=((targetHeading-psi+Math.PI*3)%(Math.PI*2))-Math.PI;thermalArrow.style.transform=`rotate(${relative}rad)`;thermalDistance.textContent=currentThermalLift>.7?`+${Math.round(currentThermalLift*197)} fpm`:nearestThermal.distance<1000?`${Math.round(nearestThermal.distance/50)*50} m`:`${(nearestThermal.distance/1000).toFixed(1)} km`}
 if(cockpitView){
  chaseCamera.reset();
  const head=cockpitHeadMotion.state;cockpitEyeSway=head.sway;cockpitEyeHeave=head.heave;cockpitEyeFore=head.fore;cockpitLagYaw=head.yaw;cockpitLagPitch=head.pitch;cockpitLagRoll=head.roll;
  aircraft.localToWorld(camera.position.copy(cockpitOffset)).addScaledVector(right,cockpitEyeSway+discusReviewHeadX).addScaledVector(aircraftUp,cockpitEyeHeave).addScaledVector(forward,cockpitEyeFore);camera.up.copy(aircraftUp).applyAxisAngle(forward,cockpitLagRoll);
  const headResponse=1-Math.exp(-dt*(cameraDragging?18:11));cockpitHeadYaw=THREE.MathUtils.lerp(cockpitHeadYaw,targetCockpitHeadYaw,headResponse);cockpitHeadPitch=THREE.MathUtils.lerp(cockpitHeadPitch,targetCockpitHeadPitch,headResponse);const naturalYaw=cockpitLagYaw,cockpitPitch=THREE.MathUtils.degToRad(AIRCRAFT.cockpitPitchDeg||0)+cockpitHeadPitch+cockpitLagPitch,headYaw=cockpitHeadYaw+naturalYaw,cosPitch=Math.cos(cockpitPitch);cockpitLookDirection.copy(forward).multiplyScalar(Math.cos(headYaw)*cosPitch).addScaledVector(right,Math.sin(headYaw)*cosPitch).addScaledVector(aircraftUp,Math.sin(cockpitPitch)).normalize();lookTarget.copy(camera.position).addScaledVector(cockpitLookDirection,120);camera.lookAt(lookTarget);const canopyYawPx=THREE.MathUtils.radToDeg(headYaw)*-.42,canopyPitchPx=THREE.MathUtils.radToDeg(cockpitHeadPitch)*.3;canopyOverlay.style.setProperty('--canopy-yaw-shift',`${canopyYawPx}px`);canopyOverlay.style.setProperty('--canopy-pitch-shift',`${canopyPitchPx}px`);canopyOverlay.style.setProperty('--canopy-yaw-counter',`${canopyYawPx*-.55}px`);canopyOverlay.style.setProperty('--canopy-pitch-counter',`${canopyPitchPx*-.35}px`);canopyOverlay.style.setProperty('--canopy-glare-roll',`${THREE.MathUtils.radToDeg(headYaw)*-.035}deg`);updateCockpitInstrumentPlacement()
 }
 else if(wingtipView)frameArcusWingtip(camera,aircraft,arcusVisual?.flexMetres);
 else chaseCamera.update(camera,{position:arcusDetailInspection?aircraft.localToWorld(arcusDetailTarget.set(arcusAirbrakeInspection?3.3:0,arcusCrewInspection?-.45:arcusAirbrakeInspection?-.15:.25,arcusCrewInspection?1.65:arcusAirbrakeInspection?.28:1.2)):aircraft.position,heading:psi,orbitYaw:cameraOrbitYaw,orbitPitch:cameraOrbitPitch,distance:cameraDistance,dt,dragging:cameraDragging});
 const meFocus=as33PanelLighting&&cockpitView;
 masterViews?.frame(camera,aircraftUp,immersion?cockpitHeadMotion.state:null,right,forward,weatherOpen&&cockpitView);
 if(mast.returnView&&mast.report){
  const {x,y,z}=mast.point;
  camera.position.set(x,y+2.7,z+6);
  camera.lookAt(x,y-.7,z);
  if(mast.editing&&innerWidth>=960)camera.rotateY(-Math.atan(.46*camera.aspect*Math.tan(camera.fov*Math.PI/360)));
 }
 if(cloudFilm)frameCloudFilm(flightSeconds,camera,aircraft,reducedFilmMotion);
 if(cockpitView)viewTrack?.apply(aircraft,camera,worldPosition);
 // Explorer uses the cockpit projection and exposure, but reviewPose places
 // the entire glider behind the eye. There are no aircraft receivers.
 camera.userData.landscapeOnly=!!(exploring&&inspectScenery&&ready&&cockpitView);
 // Centre the scenery raster at rest, then restore full sampling by walking speed.
 camera.userData.sceneryJitterScale=!exploring&&get('gear/wow')>.5
  ?THREE.MathUtils.smoothstep(Math.abs(get('velocities/vg-fps'))*.3048,.1,1.5):1;
 if(meFocus){
  const gaze=camera.getWorldDirection(aircraftSkyDirection);
  cockpitEyeExposure=as33MeEyeExposure(cockpitEyeExposure,dt,{
   gazeY:gaze.dot(upWorld),fov:camera.fov,sunDot:gaze.dot(environment.sunDirection),exterior:environment.exteriorLight
  });
 }else{
  const skyAttention=clamp((cockpitLookDirection.dot(upWorld)+.16)/.72,0,1);
  const target=cockpitView?THREE.MathUtils.lerp(1.075,1.035,skyAttention):1;
  cockpitEyeExposure=THREE.MathUtils.lerp(cockpitEyeExposure,target,1-Math.exp(-dt*(target<cockpitEyeExposure?1.8:.7)));
 }
 if(m77){
  const gaze=camera.getWorldDirection(aircraftSkyDirection);
  gazeGain=adaptEye(gazeGain,dt,gaze.dot(upWorld),gaze.dot(environment.sunDirection),aircraftWeatherDirect,cockpitView);
 }
 environment.setExposureCompensation(cockpitEyeExposure*gazeGain);
 const baseCockpitLighting=cockpitLightingProfile(cockpitView,cockpitDepthTrial,AIRCRAFT.name==='ASK 21'||selectedAircraft==='p51d'||!!discusVisual||!!discus2cVisual||!!arcusVisual);

 const cockpitLighting=as33PanelLighting&&as33Visual?as33MePanelLighting(cockpitView,baseCockpitLighting,aircraftWeatherDirect):(discus2cVisual||(isMe&&as33Visual))?discusCockpitLighting(cockpitView,baseCockpitLighting):arcusVisual?arcusCockpitLighting(cockpitView,baseCockpitLighting):baseCockpitLighting;
 if(meFocus&&as33Visual){
  cockpitSkyFill.shadow.radius=cockpitLighting.shadowRadius;
  cockpitSkyFill.shadow.intensity=cockpitLighting.shadowStrength;
 }
 for(const part of aircraft.children)if(part.userData.canopySeal)part.visible=cockpitView&&cockpitDepthTrial;
 cockpitLeatherEnabled.value=cockpitView&&cockpitDepthTrial?1:0;
 cockpitFinishPass?.setEnabled(cockpitView&&cockpitDepthTrial);
 ask21AoPass?.setEnabled(cockpitView&&ask21AoEnabled);
 ask21AoButton.style.display=cockpitView&&!weatherOpen&&AIRCRAFT.name==='ASK 21'?'':'none';
 cockpitModelDetails?.setEnabled(cockpitView&&cockpitDepthTrial);
 disposeAirspeedFinish?.setEnabled(cockpitView&&cockpitDepthTrial);
 cockpitDepthButton.style.display=cockpitView&&!weatherOpen&&!discusVisual&&!discus2cVisual&&!arcusVisual?'':'none';

 aircraftFill.intensity=cockpitLighting.fill;
 aircraftGroundBounce.intensity=cockpitLighting.bounce;
 aircraftAmbient.intensity=cockpitLighting.ambient;
 const as33Skylight=isAS33&&cockpitView;
 cockpitDiffuseFill.intensity=cockpitLighting.diffuse+(as33Skylight&&!as33PanelLighting ? .14 : 0);
 cockpitSkyFill.intensity=cockpitLighting.sky+(as33Skylight&&!as33PanelLighting ? .60 : 0);
 cockpitCanopyBounce.intensity=(cockpitLighting.canopyBounce??0)*aircraftWeatherDiffuse;
 if(cockpitCanopyBounce.intensity>0){
  cockpitCanopyBounce.color.copy(environment.skyLightColor);
  cockpitCanopyBounce.position.copy(cockpitOffset).add(aircraftSkyDirection.set(-.42,.3,.15));
  aircraft.localToWorld(cockpitCanopyBounce.position);
 }
 for(const material of aircraftCanopyMaterials)if(material.uniforms.uCockpitDepthTrial){material.uniforms.uCockpitDepthTrial.value=cockpitLighting.glass;material.uniforms.uDirectSun.value=aircraftWeatherDirect*clamp(environment.clearSunIntensity/1.9,0,1);}
 aircraftAmbient.color.setHex(cockpitView?0xd8e2e1:0xc6dce6);aircraftAmbient.groundColor.setHex(cockpitView?0x746e62:0x615d52);
 if(cockpitView&&!isAS33)aircraftFill.position.copy(camera.position);
 else aircraftFill.position.copy(worldPosition).addScaledVector(exteriorSkyDirection(aircraftSkyDirection,upWorld,aircraftSunDirection),12);
 aircraftFill.target.position.copy(worldPosition);
 aircraftGroundBounce.position.copy(worldPosition).addScaledVector(upWorld,-12);aircraftGroundBounce.target.position.copy(worldPosition);
 cockpitLightCenter.copy(cockpitOffset);aircraft.localToWorld(cockpitLightCenter);cockpitSkyDirection.copy(upWorld).multiplyScalar(.82).addScaledVector(aircraftSunDirection,.18);
 // The open canopy also admits sky from behind/above the panel. This lobe is
 // aircraft-fixed, never head-camera-fixed, so looking around cannot relight it.
 if(AIRCRAFT.name==='ASK 21'||discusVisual||discus2cVisual||arcusVisual)cockpitSkyDirection.addScaledVector(aircraftSkyDirection.set(0,.4,(discusVisual||discus2cVisual)?-.7:.7).transformDirection(aircraft.matrixWorld),1.05);
 // The AS 33 panel faces aft. Admit diffuse light through the canopy
 // above the pilot while the world-space sun casts the coaming shadow.
 if(as33Skylight){
  if(as33PanelLighting){
   const aperture=aircraftSkyDirection.set(.59,.22,-.88).transformDirection(aircraft.matrixWorld);
   const sky=renderer.sky?.directionalSky;
   if(atmosphereTier===3&&sky)orientPanelSky(cockpitSkyDirection,aperture,sky,aircraftWeatherDirect);
   else cockpitSkyDirection.addScaledVector(aperture,1.02);
  }else cockpitSkyDirection.addScaledVector(aircraftSkyDirection.set(0,.35,-.8).transformDirection(aircraft.matrixWorld),.85);
 }
 if(arcusVisual&&cockpitView)arcusSkyDirection(cockpitSkyDirection,upWorld,aircraft.quaternion);
 cockpitSkyFill.castShadow=Boolean((discus2cVisual||(isMe&&as33Visual))&&cockpitView&&discusPanelShadows);
 if(as33PanelLighting&&cockpitView){cockpitLightCenter.copy(cockpitOffset).add(aircraftSkyDirection.set(0,-.16,.65));aircraft.localToWorld(cockpitLightCenter);}
 cockpitSkyDirection.normalize();cockpitSkyFill.position.copy(cockpitLightCenter).addScaledVector(cockpitSkyDirection,8);cockpitSkyFill.target.position.copy(cockpitLightCenter);
 const speed=get('velocities/vc-kts'),alt=(worldPosition.y+AIRPORT.elevationM)*3.28084,vs=get('velocities/h-dot-fps')*60,aoa=get('aero/alpha-deg'),beta=get('aero/beta-deg'),powerPosition=AIRCRAFT.type==='powered'?throttle:get('fcs/speedbrake-pos-norm'),heading=(THREE.MathUtils.radToDeg(psi)+360)%360;ui.speed.textContent=Math.round(speed);ui.alt.textContent=Math.max(0,Math.round(alt));ui.vs.textContent=Math.round(vs/10)*10;ui.throttle.textContent=Math.round(powerPosition*100);
 if(electricDrive){
  motorHud.firstElementChild.textContent=electricDrive.travel===0?'MOTOR STOWED':electricDrive.travel===12?'MOTOR EXTENDED':electricDrive.extended?'EXTENDING':'RETRACTING';
  motorHud.querySelector('b').textContent=Math.round(electricDrive.command*100)+'%';
  motorHud.lastElementChild.textContent=Math.round(electricDrive.rpm)+' rpm · '+Math.round(electricDrive.chargeAh/18*100)+'% battery';
 }
 ui.windDirection.textContent=`${Math.round(currentWindFrom)%360}°`;ui.windSpeed.textContent=`${currentWindKts.toFixed(0)} kt`;ui.ridgeLift.textContent=Math.round(varioSpeedMps*196.85/10)*10;updateCockpitInstruments(speed,alt,heading,beta,phi,theta,dt);updateTask(dt,psi,speed,aoa,alt);
 const highLiftDeployed=AIRCRAFT.type==='powered'?flapDegrees>0:powerPosition>.2,calibratedStall=highLiftDeployed?AIRCRAFT.stallDirtyKts:AIRCRAFT.stallKts,stalled=aoa>14.5||speed<calibratedStall&&aoa>8,buffeting=aoa>12.5||speed<calibratedStall+3&&aoa>7,overspeed=speed>VNE_KTS;ui.status.textContent=overspeed?`⚠ VNE ${VNE_KTS} KT — REDUCE SPEED`:stalled?'⚠ STALL — LOWER THE NOSE':buffeting?'⚠ STALL BUFFET':worldPosition.y<30?`LANDING · TARGET ${AIRCRAFT.approachKts} KT · ${AIRCRAFT.type==='powered'?'MANAGE POWER':'AIRBRAKES AS NEEDED'}`:currentThermalLift>.8?'THERMAL':'';
 // Device I/O stays on the presentation clock, outside JSBSim.
 if(gamepad&&running&&!weatherOpen&&!canopyInspectionPaused&&!document.hidden&&document.hasFocus()&&rumbleActuator(gamepad)){
  flightFeedback.update(gamepad,rumbleStrength(inputSettings,gamepad.id),now,flightCues.state,immersion);
 }else flightFeedback.stop();
 ui.status.classList.toggle('flight-warning',overspeed||stalled||buffeting||worldPosition.y<30);
 controlDisplay.style.setProperty('--roll',controlInput.aileron);controlDisplay.style.setProperty('--pitch',controlInput.elevator);controlDisplay.style.setProperty('--yaw',isAS33?-controlInput.rudder:controlInput.rudder);
 const rainDt=running&&!weatherOpen&&!canopyInspectionPaused&&!document.hidden?dt:0;rainTime+=rainDt;
 const windAngle=THREE.MathUtils.degToRad(windFromDeg+180),rainWind=currentWindKts*.514444;
 rainVelocity.set(get('velocities/v-east-fps')*.3048,-get('velocities/v-down-fps')*.3048,-get('velocities/v-north-fps')*.3048);
 rain.update({dt:rainDt,intensity:rainIntensity,windX:Math.sin(windAngle)*rainWind,windZ:-Math.cos(windAngle)*rainWind,velocity:rainVelocity,cockpit:cockpitView});
 canopyRainAirflow(canopyRainVelocity,get('velocities/vt-fps')*.3048,THREE.MathUtils.degToRad(aoa),THREE.MathUtils.degToRad(beta)).applyQuaternion(aircraft.quaternion);
 for(const material of aircraftCanopyMaterials)if(material.uniforms?.uRain){material.uniforms.uRain.value=rainIntensity;material.uniforms.uRainTime.value=rainTime;material.uniforms.uRainAirflow.value.copy(canopyRainVelocity)}
 updateVarioAudio(running&&!weatherOpen&&!canopyInspectionPaused&&!document.hidden);
}
const bjorliInspection=selectedLocation==='bjorli'&&new URLSearchParams(location.search).get('airfieldinspect')==='1'?createBjorliInspection({camera,cancelPerformance:()=>flightPerformance.cancelBenchmark(),measurePerformance:settings=>flightPerformance.startBenchmark(()=>({...settings,view:canvas.dataset.bjorliInspection,trees:canvas.dataset.bjorliTreesVisible==='true',photo:canvas.dataset.bjorliPhotoOnly==='true',clouds:canvas.dataset.cloudEngine,cloudResolution:canvas.dataset.cloudResolution,composite:canvas.dataset.foregroundComposite,cloudBudget:canvas.dataset.localCloudBudget,gpuTiming:canvas.dataset.flightGpuTiming,gpuMs:canvas.dataset.flightGpuMs,gpuSamples:canvas.dataset.flightGpuSamples,renderScale:canvas.dataset.renderScale,ready:bjorliGroundTextures(renderer.materials.sceneryLoader,atmosphereTier===3).ready.value&&!!vectorScenery?.status.grounded&&vectorScenery.status.loaded===vectorScenery.status.total&&!imageryLods.some(lod=>lod.loading),terrain:canvas.dataset.terrainLods,treeInstances:vegetation?.stats.submitted,groundRefreshes:canvas.dataset.bjorliGroundRefreshes})),sampleHeight:(x,z)=>(physicsTerrainMsl(x,z)??(terrainAtWorld(x,z)+AIRPORT.elevationM))-AIRPORT.elevationM,canvas,setTreesVisible:value=>vegetation?.setEnabled(value&&q('#trees-setting').value!=='off'),setSceneryVisible:value=>{bjorliAlignmentPhoto.value=value?0:1;vectorScenery?.setVisible(value);runwayGroup.visible=value;vegetation?.setEnabled(value&&q('#trees-setting').value!=='off');}}):null;
const nativeFlightBenchmark=fullFlightTest?createFullFlightBenchmark({canvas,getContext:()=>({view:cockpitView?'cockpit':wingtipView?'wingtip':'chase',running:running&&!weatherOpen&&!canopyInspectionPaused,ready:ready&&!!fdm&&(!vectorScenery||(!!vectorScenery.status.grounded&&vectorScenery.status.loaded===vectorScenery.status.total)),cloudResolution:canvas.dataset.cloudResolution,trees:q('#trees-setting').value,position:{x:worldPosition.x,y:worldPosition.y,z:worldPosition.z},speedKts:get('velocities/vc-kts'),aglM:worldPosition.y-terrainAtWorld(worldPosition.x,worldPosition.z),assets:vectorScenery?.status,renderScale,aircraft:selectedAircraft,controls:fullFlightAutoTest?'neutral controls; gamepad disabled for repeatability':'normal controls'})}):null;
let animationFrame=0,performanceWindowStart=performance.now(),performanceFrames=0;
function tuneRenderScale(fps){
 if(document.hidden||!running||weatherOpen||canopyInspectionPaused){environment.tuneCloudResolution(0,performance.now());return;}
 if(fullFlightTest&&['preparing','warming','measuring','complete'].includes(nativeFlightBenchmark?.phase))return;
 const now=performance.now();

 if(m77&&adaptiveField){
  const nextTier=fieldBudget(fps);
  if(pressureTier!==nextTier){
   pressureTier=nextTier;
   canvas.dataset.fieldPressure=String(pressureTier);
   if(q('#trees-setting').value==='on')vegetation?.setSettings({lodScale:treeScale()});
  }
 }
 const loadingRings=cinematicBjorli&&streamBjorli&&fps>=24&&
  (canvas.dataset.terrainLods?.split(',').length??0)<7;
 const protectImage=(environment.tuneCloudResolution(fps,now,pressureTier)||loadingRings)&&pressureTier===0;
 const minimumRenderScale=pressureTier===2?Math.max(.61,fieldMinimum-.06):cockpitView?cockpitMinimumRenderScale:adaptiveField?fieldMinimum:.85;
 const targetFps=environment.sceneryTargetFps;
 const next=fixedInspection1080?1:renderScaleController.update({fps:protectImage?Math.max(targetFps,fps):fps,scale:renderScale,min:minimumRenderScale,max:maximumRenderScale,now,targetFps});
 if(next!==renderScale){renderScale=next;renderer.setPixelRatio(renderScale);renderer.setSize(renderWidth(),renderHeight(),!fixedInspection1080);environment.resize(renderWidth(),renderHeight());canvas.dataset.renderScale=renderScale.toFixed(2)}
}
const renderEnvironmentFrame=environment.render;
// Compile the seat-only passes while the departure tiles are loading.
// Use an independent eye and draw the briefing camera again in the same
// animation frame. Never toggle the player's station, controls or HUD.
function prepareMeSeat(){
 const eye=camera.clone();
 eye.near=.035;
 eye.fov=horizontalToVerticalFov(cockpitHorizontalFov,eye.aspect);
 eye.updateProjectionMatrix();
 aircraft.localToWorld(eye.position.copy(cockpitOffset));
 eye.up.set(0,1,0).transformDirection(aircraft.matrixWorld);
 const pitch=THREE.MathUtils.degToRad(AIRCRAFT.cockpitPitchDeg||0);
 eye.lookAt(new THREE.Vector3(0,Math.sin(pitch),Math.cos(pitch)).transformDirection(aircraft.matrixWorld).add(eye.position));
 const {castShadow,intensity}=cockpitSkyFill;
 try{
  as33Visual.setCockpitView(true);
  cockpitSkyFill.castShadow=discusPanelShadows;
  cockpitSkyFill.intensity=1;
  as33Visual.mirror.update(renderer,scene,performance.now(),eye);
  meBatches.draw(()=>renderer.render(scene,eye));
 }finally{
  as33Visual.setCockpitView(false);
  cockpitSkyFill.castShadow=castShadow;
  cockpitSkyFill.intensity=intensity;
 }
}
// The intermittent observer would turn off a continuous pass capture.
const flightGpuTimer=profileWholeFrame&&new URLSearchParams(location.search).get('passprofile')!=='gpu'&&new URLSearchParams(location.search).get('gputiming')!=='0'?createWaterGpuTimer(renderer,{metric:'flightGpuMs',statusKey:'flightGpuTiming',samplesKey:'flightGpuSamples',sampleEvery:15}):null;
// Background simulator tabs must release the GPU. Physics keeps its existing
// behaviour; the first visible frame updates weather/camera before rendering.
let renderedFlightFrames=0,lastBriefingPreview=-Infinity;
environment.render=(dt)=>{
 const visibility=document.hidden?'hidden':'visible';
 if(canvas.dataset.renderVisibility!==visibility)canvas.dataset.renderVisibility=visibility;
 if(document.hidden)return;
 if(!ready&&!running&&!cockpitView&&meBatches){
  // Coalesce only the background behind the loading panel. Leave time
  // for tile decoding and uploads between full-resolution previews.
  // The final terrain and airfield submissions always render immediately.
  if(cinematicBjorli&&buildingDeparture&&!cameraDragging){
   const now=performance.now();
   if(now-lastBriefingPreview<100)return;
   lastBriefingPreview=now;
  }
  renderer.prepareCockpit(prepareMeSeat);
 }
 if(profileWholeFrame)canvas.dataset.renderedFrames=String(++renderedFlightFrames);
 return flightPerformance.render(()=>{flightGpuTimer?.begin();try{return meBatches&&!camera.userData.landscapeOnly?meBatches.draw(renderEnvironmentFrame):renderEnvironmentFrame(dt);}finally{flightGpuTimer?.end();}});
};
let nativeFlightPrevious=performance.now(),nativeFlightCpuStart=0,nativeFlightAutoStarted=false,nativeFlightPreviousCpu=0;
// Takram advances weather with the same capped frame delta passed to
// environment.render. A stalled loading frame must not move the cloud deck.
let flightCloudTime=0;
// Compare actual switch positions so changing between live supplies still clicks.
function switchPositions(s,stage){
 return s.flightBattery|(s.comBattery<<2)|(s.mainBus<<4)|(s.reserveBus<<5)|
  (s.breaker<<6)|(s.motorBus<<7)|(s.motorFuse<<8)|(s.isolated<<9)|((stage!=='off')<<10);
}
function startReplica(){
 const preview=()=>{
  if(flightRecorder.active)finishRecording().catch(console.warn);
  running=false;taskActive=false;flightFeedback.stop();airflowAudio?.mute();
  intro.classList.add('hidden');summary.classList.add('hidden');
  document.body.classList.add('rep-watch');setAircraftView('chase');
  flightTrail.visible=false;setAssistantLevel(0);nextExplorerCloud=0;
 };
 preview();
 return mountReplica({airport:AIRPORT,scene,camera,aircraft,position:worldPosition,preview,
  focus:()=>canvas.focus(),ground:p=>(physicsTerrainMsl(p.x,p.z)??NaN)-AIRPORT.elevationM,
  weather:(historical,day)=>{
   const preset=q('#weather-preset');
   preset.value=historical?'frya':'soaring';preset.dispatchEvent(new Event('change'));
   if(!historical){q('#condition-date').value=day;q('#condition-date').dispatchEvent(new Event('input'));}
   weatherSun.subVectors(environment.sunlight.position,environment.sunlight.target.position).normalize();
   const independent=createSoaringWeather({height:terrainAtWorld,isWater:(x,z,h)=>isMappedWater(h+AIRPORT.elevationM,x,z),landClass:(x,z)=>soaringLandClass(x,z)});
   configureAir(q('#atmosphere-model').value,independent);
   return (p,t)=>{independent.setTime(t);return independent.sample(p,false);};
  },
  launch:p=>{
   document.body.classList.remove('rep-watch');contestStart=p;
   launchFlight(false);setAircraftView('cockpit');canvas.focus();
  }});
}
function animate(now){
 if(profileWholeFrame)renderer.info.reset();
 transitions.update(now);
 if(!document.hidden)terrainFocus?.update(now);
 if(!document.hidden&&ready&&!runtimeDisposed)arrivals.update(worldPosition,now,Math.min(.1,(now-last)/1000));
 nativeFlightCpuStart=performance.now();
 if(cloudFilm&&!filmStarted){
  cloudFilm.progress(setupProgressLabel.textContent);
  if(ready&&!document.hidden&&++filmWarmup>=10){
   filmStarted=true;
   launchFlight(false);
   cloudFilm.play();
   last=now;
  }
 }
 if(fullFlightAutoTest&&!nativeFlightAutoStarted&&ready&&fdm&&!document.hidden&&document.hasFocus()){nativeFlightAutoStarted=true;launchFlight(false);nativeFlightBenchmark.start();}
 endReviewButton.hidden=!running||weatherOpen||!!advancedThermal;analyseButton.disabled=!lastRecordedFlight;
 if(pilotTrial){
  const marker=q('#pilot-marker');marker.hidden=endReviewButton.hidden;

  endReviewButton.disabled=flightSeconds<.6;
 }
 reviewThermalButton.hidden=!advancedThermal||!running||weatherOpen||flightSeconds<1;
 advancedBrief.hidden=!advancedThermal||!running||weatherOpen||flightSeconds>12;
 flightPerformance.begin(now);
 // Hidden inspection tabs must release GPU work, especially during native tests.
 if((bjorliInspection||vossGroundSample||terrainColourComparison)&&(document.hidden||vossGroundSample?.held||terrainColourComparison?.held)){animationFrame=requestAnimationFrame(animate);last=now;performanceWindowStart=now;performanceFrames=0;flightPerformance.end();return;}
 moldeTraffic?.update(now*.001,camera.position);
 regionalLakes?.update(worldPosition,now*.001);
 if(ready)hydro?.update(worldPosition,now*.001);
 if(bjorliInspection||vossGroundSample||terrainColourComparison){
  animationFrame=requestAnimationFrame(animate);const dt=Math.min(.05,(now-last)/1000);last=now;
  flightPerformance.measure('inspection',()=>(bjorliInspection||vossGroundSample||terrainColourComparison).update(vectorScenery?.status));worldPosition.copy(camera.position);aircraft.visible=false;flightTrail.visible=false;windParticles.visible=false;ridgeParticles.visible=false;
  if(m78&&bjorliInspection)verge?.update(camera.position,dt,mastWind?.east,mastWind?.north,renderer.frameBudget?.stats);
  if(now>nextLodCheck&&!terrainColourComparison?.lockTerrain){nextLodCheck=now+2000;updateNearImagery();}
  updateCoast(worldPosition);
  flightPerformance.measure('vegetation',()=>vegetation?.update(worldPosition));flightPerformance.measure('scenery',()=>vectorScenery?.update(worldPosition,now*.001));riverScenery?.update(worldPosition,now*.001);
  flightPerformance.measure('environment',()=>environment.update(worldPosition,(vossGroundSample||terrainColourComparison)?0:now*.001));environment.render(dt);vossGroundSample?.afterRender();terrainColourComparison?.afterRender();
  performanceFrames++;
  if(now-performanceWindowStart>=1000){
   const fps=performanceFrames*1000/(now-performanceWindowStart),phase=canvas.dataset.flightBenchmarkState;
   // Use the flight-mode cloud budget, never lower terrain/output resolution.
   // Freeze sampling during a timed capture so every frame has equal quality.
   if(!document.hidden&&phase!=='warming'&&phase!=='measuring'&&phase!=='complete')environment.tuneCloudResolution(fps,now);
   canvas.dataset.fps=fps.toFixed(1);performanceFrames=0;performanceWindowStart=now;
  }
  flightPerformance.end();return;
 }
 if(waterEditor){
  animationFrame=requestAnimationFrame(animate);const dt=Math.min(.05,(now-last)/1000);last=now;
  waterEditor.update();worldPosition.copy(camera.position);aircraft.visible=false;flightTrail.visible=false;windParticles.visible=false;ridgeParticles.visible=false;
  if(m78&&bjorliInspection)verge?.update(camera.position,dt,mastWind?.east,mastWind?.north,renderer.frameBudget?.stats);
  if(now>nextLodCheck&&!terrainColourComparison?.lockTerrain){nextLodCheck=now+2000;updateNearImagery();}
  updateCoast(worldPosition);shorelineBlend?.update(imageryLods,gameplayCoast,worldPosition);
 vegetation?.update(worldPosition);vectorScenery?.update(worldPosition,now*.001);riverScenery?.update(worldPosition,now*.001);
  vesselTime+=dt;fjordVessels?.update(vesselTime,true,camera.position);moldeBridge?.update(now*.001);moldeLandmarks?.update(now*.001,camera.position);andalsnesCity?.update(now*.001,camera.position);
  environment.update(worldPosition,now*.001);environment.render(dt);flightPerformance.end();return;
 }
 const wallDt=Math.max(0,Math.min(.05,(now-last)/1000));
 if(contestMode&&ready&&!replica)replica=startReplica();
 const watching=replica&&!replica.live;
 const flying=!watching&&running&&(!cloudFilm||!document.hidden)&&!weatherOpen&&!canopyInspectionPaused&&!waterBallast.paused&&!aerotow?.waiting;
 const ticks=flightClock.advance(bjorliTerrain?(now-last)/1000:wallDt,flying?simulationRate:0);
 const simDt=flying?wallDt*simulationRate:0;
 placeLabels.update(running&&!weatherOpen&&placeNamesSetting.value==='on',now,camera,canvas.clientHeight);
 const liftGuideMode=replica||advancedThermal?'off':liftGuideSetting.value;
 const learningMapEnabled=running&&!weatherOpen&&!document.hidden&&(liftGuideMode==='on'||liftGuideMode==='flow'||liftGuideMode==='auto'&&(assistantLevel>0||firstThermal.active));
 const flowEnabled=liftGuideMode==='flow'||liftGuideMode==='auto';
 liftBrightnessQuick.hidden=!(learningMapEnabled&&flowEnabled);
 const getLiftSources=(position=worldPosition)=>firstThermal.active?firstThermal.sources:soaringWeather.sources(position,false);
 liftFlowKey.hidden=!flowEnabled;
 flightPerformance.measure('learning map',()=>weatherPerformance.measure('map total',()=>soaringMap.update({enabled:learningMapEnabled,time:weatherTime,p:worldPosition,heading:get('attitude/psi-rad'),windFrom:currentWindFrom,windKts:currentWindKts,
  height:terrainAtWorld,sources:getLiftSources,sample:p=>weatherPerformance.measure('map air sample',()=>sampleFlightAir(p,false)),
  localAir:weatherTarget??{up:0,thermal:0,ridge:0,shelter:0}})));
 terrainLiftGuide.update({time:weatherTime,enabled:learningMapEnabled&&!flowEnabled,p:worldPosition,getSources:getLiftSources,lift:p=>firstThermal.active?firstThermal.lift(p):soaringWeather.thermal(p,false),height:terrainAtWorld});
 flightPerformance.measure('lift flow',()=>liftFlow.update({time:weatherTime,active:learningMapEnabled&&flowEnabled,focus:worldPosition,height:terrainAtWorld,
  sample:p=>sampleFlightAir(p,false),getSources:getLiftSources,
  getThermalCeiling:()=>firstThermal.active?firstThermal.course.start.y+1450:soaringWeather.thermalCeiling(),ridgeBands:!firstThermal.active}));
 canvas.dataset.liftFlow=String(liftFlow.visibleCount);
 canvas.dataset.liftBands=String(liftFlow.bandCount);
 canvas.dataset.thermalStreaks=String(liftFlow.thermalCount);
 canvas.dataset.thermalSinkStreaks=String(liftFlow.thermalSinkCount);
 motorAudio?.update(electricDrive.rpm,electricDrive.command,cockpitView,airflowVolume*(immersion?.mechanical??1),running&&!weatherOpen&&!canopyInspectionPaused&&!document.hidden);
 pistonAudio?.update({rpm:get('propulsion/engine/engine-rpm'),power:throttle,cockpit:cockpitView,volume:airflowVolume,active:running&&!weatherOpen&&!canopyInspectionPaused&&!document.hidden});
 if(pistonAudio)renderer.domElement.dataset.engineAudio=JSON.stringify(pistonAudio.status);
 updateFirstThermal(simDt);
 radioGuide.update({active:running&&!weatherOpen&&!canopyInspectionPaused&&!document.hidden,cockpit:cockpitView,mission:firstThermal,dt:(now-last)/1000});
 airflowAudio?.update({
  immersion,feedback:immersion?flightCues.state:null,
  gear:immersion?get('gear/gear-pos-norm'):0,trim:immersion?get('fcs/pitch-trim-cmd-norm'):0,
  mastTravel:electricDrive?.travel??0,flap:as33FlapPosition,
  instrumentPower:as33Visual?.master?switchPositions(as33Visual.state,as33Visual.navigation.stage):as33Visual?.state?.flightPowered,windowOpen:as33Visual?.state?.vent,
  airBump:flightCues.state.roughAir,separation:flightCues.state.separation,dynamicBrakes:isAS33||!!arcusVisual,canopyOpen:as33Visual?.master?Math.max(as33Visual.canopy,.3*as33Visual.state.vent):arcusVisual?Math.max(arcusVisual.state.canopy,.3*arcusVisual.state.frontWindow,.3*arcusVisual.state.rearWindow):discus2cVisual?discus2cVisual.state.state.canopy:0,ventilation:as33Visual?.state?.nozzleFlow??arcusVisual?.state.vent??discus2cVisual?.state.state.vent??0,varioSignal:isAS33||arcusVisual?varioAudible:0,airspeedKts:get('velocities/vc-kts'),alphaDeg:get('aero/alpha-deg'),betaDeg:get('aero/beta-deg'),airbrake:AIRCRAFT.type==='powered'?0:get('fcs/speedbrake-pos-norm'),loadFactor:flightCues.state.nz,cockpit:cockpitView,volume:airflowVolume,active:running&&!weatherOpen&&!canopyInspectionPaused&&!document.hidden});
 companions.update(simDt,camera,worldPosition,windFromDeg,currentWindKts);
 updateCoast(worldPosition);
 shorelineBlend?.update(imageryLods,gameplayCoast,worldPosition);
 canvas.dataset.shorelineBlend=shorelineBlend?.uniforms.shoreBlendReady.value?'active':'off';
 if(running&&!weatherOpen&&!canopyInspectionPaused&&!document.hidden)vesselTime+=simDt;
 fjordVessels?.update(vesselTime,true,camera.position);
 moldeBridge?.update(now*.001);
 moldeLandmarks?.update(now*.001,camera.position);andalsnesCity?.update(now*.001,camera.position);
 elevatorTrim.update(camera,running&&!weatherOpen&&!canopyInspectionPaused,cockpitView);
 waterBallast.update(Math.min(.05,(now-last)/1000),camera,running&&!weatherOpen&&!canopyInspectionPaused,cockpitView);
 animationFrame=requestAnimationFrame(animate);last=now;
 const gamepad=fullFlightAutoTest||cloudFilm||watching?null:pollGamepad();
 for(let tick=0;tick<ticks;tick++){
  // Only the last snapshot can be observed before the browser presents this frame.
  flightPerformance.measure('physics + weather',()=>stepPhysics(tick===ticks-1));
  if(cloudFilm&&flightSeconds>=cloudFilmSeconds-1e-8){
   running=false;cloudFilm.end();break;
  }
 }
 if(cloudFilm){
  const interior=cloudCockpit(flightSeconds);
  if(cockpitView!==interior)setAircraftView(interior?'cockpit':'chase');
  canvas.dataset.filmTime=flightSeconds.toFixed(3);
 }
 if(replica){
  replica.panel.hidden=weatherOpen||!summary.classList.contains('hidden');
  if(watching&&cockpitView)setAircraftView('chase');
  replica.update(wallDt,flightSeconds,{gs:get('velocities/vg-fps')*.3048,vs:get('velocities/h-dot-fps')*.3048},weatherOpen||document.hidden);
  if(watching&&replica.loaded)explorerAir(flightCloudTime);
 }
 if(!watching)flightPerformance.measure('aircraft',()=>updateAircraft(flying?simDt:wallDt,flying?gamepad:null,now));
 if(mast.editing&&!document.hidden)mast.elapsed+=wallDt;
 const localWind=m77&&mastWind&&camera.position.distanceToSquared(mast.point)<1200**2?mastWind:weatherFiltered;
 if(m77)plantWind(fieldWind,localWind?.east??0,localWind?.north??0,wallDt);
 if(verge){
  const groundSpeed=Math.abs(get('velocities/vg-fps'))*.3048;
  verge.update(camera.position,wallDt,localWind?.east,localWind?.north,renderer.frameBudget?.stats,groundSpeed);
  if(m73){
   const detailedTrees=verge.near&&groundSpeed<(nearTrees?12:8);
   if(nearTrees!==detailedTrees){
    nearTrees=detailedTrees;
    vegetation?.setSettings({lodScale:treeScale()});
   }
   const quality=Math.round(verge.quality*10);
   if(canvas.dataset.vergeQuality!==String(quality))canvas.dataset.vergeQuality=String(quality);
  }
 }
 if(replica?.live)replica.guide();
 liftFlowProbe.update({enabled:learningMapEnabled&&flowEnabled&&!cameraDragging,now,camera,
  focus:worldPosition,height:terrainAtWorld,streaks:liftFlow.streakGeometry});
 if(terrainStream&&ready&&(!flying||now>nextLodCheck)){
  const jump=motion.update(worldPosition,now,flying,
   flying?get('velocities/v-east-fps')*.3048*simulationRate:0,
   flying?-get('velocities/v-north-fps')*.3048*simulationRate:0);
  if(jump){
   maskDeadline=performance.now()+350;
   for(const ring of imageryLods)ring.lastCheck=0;
   nextLodCheck=0;
  }
 }
 if(movingNear&&ready&&flying&&!terrainColourComparison?.lockTerrain)followNearAtlas(now);
 if(now>nextLodCheck){
  nextLodCheck=now+(streamBjorli?1000:2000);
  updateNearImagery();
  if(streamBjorli&&ready)terrainStream.predict({x:worldPosition.x,z:worldPosition.z,
   vx:motion.state.vx,vz:motion.state.vz,rings:imageryLods});
 }
 flightPerformance.measure('scenery',()=>{landmarks?.update(worldPosition,now);regionalSettlement?.update(worldPosition);vegetation?.update(worldPosition);rockField?.update(worldPosition,now);vectorScenery?.update(worldPosition,now*.001);riverScenery?.update(worldPosition,now*.001);});
 flightCloudTime+=wallDt;
 if(exploring&&ready&&regionalTerrain)explorerAir(flightCloudTime);
 if(liftGuideMode==='vision'&&visionAvailable()){
  flightPerformance.measure('thermal vision',()=>thermalVision.update({camera,focus:worldPosition,
   time:exploring?flightCloudTime:weatherTime,
   base:exploring?Math.max(300,cloudBaseSetting):weatherSnapshot?.cloudBase??Math.max(300,cloudBaseSetting),
   caps:environment.cloudSources??[]}));
 }else thermalVision.clear();
 flightPerformance.measure('environment',()=>environment.update(worldPosition,now*.001,!exploring&&environment.advected?weatherTime:flightCloudTime));
 flightPerformance.measure('aircraft lighting',()=>{syncAircraftSun();});
 if(cockpitView&&!camera.userData.landscapeOnly&&!wingtipView&&as33Visual?.master&&!as33Visual.state.jettisoned){
  as33Visual.mirror.update(renderer,scene,now,camera);
 }
 updateAirflowAssistant(now*.001);environment.render(wallDt);
 flightPerformance.end();
 flightStalls.frame({now,cpu:performance.now()-nativeFlightCpuStart,render:flightPerformance.lastFrame?.render??0,stages:flightPerformance.lastFrame?.stages});
 nativeFlightBenchmark?.sample({now,gap:now-nativeFlightPrevious,cpu:nativeFlightPreviousCpu,render:0});nativeFlightPreviousCpu=performance.now()-nativeFlightCpuStart;nativeFlightPrevious=now;
 performanceFrames++;if(now-performanceWindowStart>=1000){const fps=performanceFrames*1000/(now-performanceWindowStart);canvas.dataset.fps=fps.toFixed(1);canvas.dataset.drawCalls=renderer.info.render.calls;canvas.dataset.renderScale=renderScale.toFixed(2);tuneRenderScale(fps);performanceFrames=0;performanceWindowStart=now}
}
animationFrame=requestAnimationFrame(animate);
addEventListener('resize',()=>{
 updateCameraProjection();

 renderer.setSize(renderWidth(),renderHeight(),!fixedInspection1080);
 environment.resize(renderWidth(),renderHeight());
});
function disposeRuntime(){if(runtimeDisposed)return;runtimeDisposed=true;arrivals.dispose();siteTerrain.dispose();departureStrip.dispose();groundShadow?.dispose();replica?.dispose();launchGuide?.dispose();landmarks?.dispose();hydro?.dispose();regionalElevation?.dispose();trollDetail?.dispose();alpineDetail?.dispose();flightFeedback.stop();meBatches?.dispose();disposeAS33LXInput?.();as33NavigationPanel?.dispose();discusNavigationPanel?.dispose();disposeDiscus2cInput?.();discus2cPanel?.dispose();if(discus2cVisual){environment.setForegroundGlassObjects([]);environment.setForegroundObject(null);discus2cVisual.dispose();discus2cVisual=null;}placeLabels.dispose();disposeEurofoxInput?.();eurofoxVisual?.dispose();eurofoxVisual=null;aerotow?.dispose();introTow.remove();flightGpuTimer?.dispose();flightStalls.dispose();viewTrack?.dispose();terrainFocus?.dispose();morphTerrain.dispose();terrainCover.dispose();terrainStream?.dispose();tileLoader?.dispose();terrainGrid?.dispose();for(const lod of imageryLods)if(lod.sourceCanvas){lod.sourceCanvas.width=lod.sourceCanvas.height=0;lod.sourceCanvas=null;}bjorliInspection?.dispose();nativeFlightBenchmark?.dispose();rockField?.dispose();regionalSettlement?.dispose();vectorScenery?.dispose();arcusCrew?.dispose();arcusCrew=null;if(arcusVisual){environment.setForegroundGlassObjects([]);environment.setForegroundObject(null);arcusPanel?.dispose();arcusVisual.dispose();arcusVisual=null;}if(as33Visual){environment.setForegroundGlassObjects([]);environment.setForegroundObject(null);aircraftWingFlex?.dispose();aircraftWingFlex=null;as33Visual.dispose();as33Visual=null;}if(discusVisual){environment.setForegroundGlassObjects([]);environment.setForegroundObject(null);discusVisual.model.removeFromParent();discusDisplays?.dispose();discusPanel?.dispose();discusSystems?.dispose();discusCanopyExterior?.dispose();discusFinish?.dispose();discusFinish=null;discusVisual.dispose();discusVisual=null;}disposeAirspeedFinish?.();running=false;cancelAnimationFrame(animationFrame);if(varioAudioContext)varioAudioContext.close();if(fdm){fdm.destroy();fdm=null}forestController.abort();forestRelief.map.dispose();vegetation?.dispose();regionalSettlement?.dispose();vectorScenery?.dispose();riverScenery?.dispose();environment.dispose();for(const part of cockpitReflectionMeshes)if(part.userData.reflectionProxy){part.geometry.dispose();part.material.dispose()}for(const material of aircraftCanopyMaterials)material.dispose();if(soaringComputer){soaringComputer.texture.dispose();for(const material of soaringComputer.materials)material.dispose()}cockpitInstrumentGlassMaterial.dispose();cockpitCompassGlassMaterial.dispose();aircraftCanopyMicroNormal.dispose();cockpitRubberNormal.dispose();cockpitCompositeNormal.dispose();cockpitFabricNormal.dispose();aircraftGelcoatNormal.dispose();aircraftGelcoatRoughness.dispose();aircraftExteriorAo.dispose();aircraftLs8ExteriorAo.dispose();aircraftLs8CockpitAo.dispose();aircraftLs8InteriorAo.dispose();aircraftLs8CockpitRoughness.dispose();aircraftLs8CanopyThickness.dispose();aircraftLs8CanopyCurvature.dispose();aircraftLs8CanopyRoughness.dispose();aircraftLs8CanopyPerimeter.dispose();renderer.dispose()}
addEventListener('pagehide',()=>{pistonAudio?.dispose();disposeRuntime();},{once:true});
function disposeFlightAudio(){motorAudio?.dispose();motorAudio=null;airflowAudio?.dispose();airflowAudio=null;removeEventListener('pointerdown',unlockFlightAudio);removeEventListener('keydown',unlockFlightAudio);removeEventListener('visibilitychange',hideFlightAudio)}
addEventListener('pagehide',disposeFlightAudio,{once:true});
const hideGuide=()=>{if(document.hidden)radioGuide.mute();};
const disposeLiftViews=()=>{thermalVision.dispose();terrainLiftGuide.dispose();liftFlow.dispose();liftFlowProbe.dispose();};
addEventListener('pagehide',disposeLiftViews,{once:true});
addEventListener('pagehide',()=>soaringMap.dispose(),{once:true});
if(import.meta.hot)import.meta.hot.dispose(()=>soaringMap.dispose());
if(import.meta.hot)import.meta.hot.dispose(disposeLiftViews);
const disposeGuide=()=>{radioGuide.dispose();guideSubtitle.remove();missionHud.remove();firstThermalButton.remove();advancedThermalButton.remove();advancedBrief.remove();reviewThermalButton.remove();scene.remove(missionRing);missionRing.geometry.dispose();missionRing.material.dispose();homeLabel.material.map.dispose();homeLabel.material.dispose();for(const g of challengeMarkers){scene.remove(g);g.children[0].material.dispose();g.children[1].material.map.dispose();g.children[1].material.dispose();}removeEventListener('visibilitychange',hideGuide);};
addEventListener('pagehide',disposeGuide,{once:true});
addEventListener('visibilitychange',hideGuide);
if(import.meta.hot)import.meta.hot.dispose(disposeGuide);
if(import.meta.hot)import.meta.hot.dispose(disposeFlightAudio);
// Development hot reloads do not always produce a normal pagehide event.
// Explicit cleanup prevents each edit from retaining another JSBSim heap.
if(import.meta.hot)import.meta.hot.dispose(()=>{pistonAudio?.dispose();disposeRuntime();});
addEventListener('pagehide',()=>companions.dispose(),{once:true});
addEventListener('pagehide',()=>waterBallast.dispose(),{once:true});
addEventListener('pagehide',()=>woolThreadVisual?.dispose(),{once:true});
if(import.meta.hot)import.meta.hot.dispose(()=>woolThreadVisual?.dispose());
if(import.meta.hot)import.meta.hot.dispose(()=>waterBallast.dispose());
addEventListener('pagehide',()=>aircraftWingFlex?.dispose(),{once:true});
if(import.meta.hot)import.meta.hot.dispose(()=>aircraftWingFlex?.dispose());
if(import.meta.hot)import.meta.hot.dispose(()=>companions.dispose());
const chaseInformation=createChaseInformation(()=>running&&!cockpitView&&!weatherOpen&&!document.querySelector('[role="dialog"]:not(.hidden) input:focus'));
addEventListener('pagehide',()=>chaseInformation.dispose(),{once:true});
if(import.meta.hot)import.meta.hot.dispose(()=>chaseInformation.dispose());
import {createAircraftSurfaceFactory,createAircraftDetailNormals} from '../aircraft/aircraft-surface-materials.js';
import {smoothCanopyNormals,refineLs8Compass,createAircraftStructuralSeams} from '../aircraft/aircraft-mesh-details.js';

if(!cloudFilm&&!exploring&&!waterEditorMode&&!vegetationEditorMode)createSimulatorInterface({immersion,getSeat:isMe?()=>as33Visual?.panelControls:null,pauseInformation:()=>{const resume=running;running=false;Object.keys(keys).forEach(key=>keys[key]=0);return()=>{if(resume&&!weatherOpen)running=true;canvas.focus();};}});
