import {createFlightRenderer} from '../../rendering/babylon/renderer.js';
import {createFilmAudio} from '../../audio/romsdal-film-audio.js';
import {trollRim} from '../../scenery/trollveggen/trollveggen-pass.js';
import {romsdalFilmDuration,romsdalFilmShotAt,reverseShotSeconds,trollReverseShotAt} from '../../showcase/romsdal-film.js';
import {createRain} from '../../rendering/clouds/rain.js';
import {sceneCaption} from '../scene-caption.js';
import {bjorliPhotoHour,bjorliPhotoInstant,cloudCreditShot,createLandingCameras,harbourFlybyStart,landingCloudBase,landingFlightRate,landingSequenceDuration,landingShotAt} from './landing-camera.js';
import {dressLandingRidge,ridgeAlong,ridgeAcross} from './landing-ridge.js';
import {createLandingPage} from './landing-intro.js';
import * as THREE from 'three';
import {addFlightlineEmblem} from './flightline-brand.js';
import {lesjaValleyHeading,CLOUD_CREDIT_GROUPS,CREDIT_GROUPS,creditFrame,creditEnding,creditShot,creditHeadingOffset,frameRidgeCredits,creditScrollOffset} from '../../showcase/showcase-credits.js';
import {createCloudBudget} from '../../showcase/showcase-cloud-budget.js';
import {createEnvironment} from '../../app/environment.js';
import {createRivers} from '../../scenery/water/river-water.js';
import valleyBanks from '../../../public/terrain/trollveggen/rauma-river.json' with {type:'json'};
import {createAndalsnesScenery,mappedRaumaReaches} from '../../scenery/andalsnes/andalsnes-scenery.js';
import {createHarbourTrain} from './landing-harbour-train.js';
import {harbourOrigin} from './landing-andalsnes.js';
import {createMoldeLandmarks} from '../../scenery/molde/molde-landmarks.js';
import {createMoldeBridge} from '../../scenery/molde/molde-bridge.js';
import {createShowcaseTerrain,SHOWCASE_SITE,showcasePath,showcaseMotionTime,showcaseHeading} from '../../showcase/showcase-terrain.js';
import {createShowcaseVegetation} from '../../showcase/showcase-vegetation.js';
import {createShowcaseBalloons,showcaseCameraTime} from '../../showcase/showcase-balloons.js';
import {createShowcaseGliders} from '../../showcase/showcase-gliders.js';
import balloonCredits from '../../../public/models/balloons/ATTRIBUTION.md?raw';
import credits from '../../../ATTRIBUTION.md?raw';
import {disposeSceneResources} from '../../showcase/showcase-dispose.js';
import {SHOWCASE_SUBTITLE,SHOWCASE_STORY,SHOWCASE_CARDS,showcaseLocation,showcaseCardOpacity} from '../../showcase/showcase-text.js';
import threeLicense from '../../../node_modules/three/LICENSE?raw';
import babylonLicense from '../../../node_modules/@babylonjs/core/license.md?raw';
import ls8 from '../../../public/models/sailplane/LICENSE-LS8-FLIGHTGEAR.txt?raw';
import ask21 from '../../../public/models/sailplane/LICENSE-ASK21-FLIGHTGEAR.txt?raw';
import pa18 from '../../../public/models/pa18/ATTRIBUTION.md?raw';
import audioCredits from '../../../public/audio/ATTRIBUTION.md?raw';
import waterCredits from '../../../public/scenery/molde/WATER-NOTES.md?raw';
import './about-demo.css';
import {createShowcaseMusic,LANDING_MUSIC,LANDING_LOOP_MUSIC,SHOWCASE_MUSIC_DURATION,SHOWCASE_MUSIC_SRC,SHOWCASE_MUSIC_TITLE} from '../../audio/showcase-music.js';
import {MOLDE_SHOWCASE_SITE,applyMoldeFlyby,moldeShotFade} from '../../showcase/showcase-molde.js';
import {createShowcaseFjord} from '../../showcase/showcase-fjord.js';
import {WaterSystem} from '../../scenery/water/WaterSystem.ts';
import {loadWaterPresets} from '../../scenery/water/WaterTuning.ts';
import sharedWaterPresets from '../../../public/water-presets.json';
import {createShowcaseVessels} from '../../showcase/showcase-vessels.js';
import vesselCredits from '../../../public/models/watercraft/ATTRIBUTION.md?raw';
import {createShowcaseDirector,showcaseChapter,showcaseOpeningTitle,showcaseClosingTitle} from '../../showcase/showcase-director.js';
import {ACTION_AIRFIELD,ACTION_MUSIC,actionChapter} from '../../showcase/showcase-action.js';
import {trailerChapter} from '../../showcase/showcase-trailer.js';
import {ELECTRIC_SHOWCASE_DURATION} from '../../showcase/showcase-as33.js';
import {discoverChapter,discoverCaptionOpacity,frameDiscover} from '../../showcase/showcase-discover.js';
import {createActionAirfield,createLandingAirfield,showcaseRunwayCenter} from '../../showcase/showcase-action-airfield.js';

export function createAboutDemo(host,onExit,startedMusic=null){
 const cloudCredits=startedMusic?.variant==='cloud-credits';
 const home=!!startedMusic?.landing,landing=home||cloudCredits;
 const reversePreview=home&&startedMusic.variant==='trollveggen-reverse';
 const film=reversePreview||(home&&startedMusic.variant==='romsdal');
 const filmAudio=film?createFilmAudio():null;
 const shotAt=reversePreview?trollReverseShotAt:film?romsdalFilmShotAt:landingShotAt;
 let previewHarbour=home&&!film&&location.hash==='#andalsnes';
 const attract=!!startedMusic?.attract;
 const showcase=!landing&&!attract&&!startedMusic?.creditsOnly;
 const action=showcase&&startedMusic?.variant==='action';
 const trailer=showcase&&startedMusic?.variant==='trailer';
 const discover=showcase&&startedMusic?.variant==='discover';
 const reel=trailer||discover;
 const soundtrack=home?LANDING_LOOP_MUSIC:cloudCredits?LANDING_MUSIC:action?ACTION_MUSIC:{src:SHOWCASE_MUSIC_SRC,title:SHOWCASE_MUSIC_TITLE,duration:SHOWCASE_MUSIC_DURATION};
 const chapterAt=(time,total)=>discover?discoverChapter(time,total):trailer?trailerChapter(time,total):action?actionChapter(time):showcaseChapter(time,total);
 if(showcase)onExit=startedMusic?.onLanding??(()=>{window.location.assign('/');});
 host.className='about-demo';host.setAttribute('role','dialog');host.setAttribute('aria-label','About RidgeWings — sky showcase');host.setAttribute('aria-modal','true');
 if(landing){host.classList.add('about-landing');host.setAttribute('aria-label',cloudCredits?'Cloud-edge cockpit credits':'Welcome to RidgeWings');}
 if(attract)host.classList.add('about-attract');
 if(showcase)host.classList.add('about-showcase-clean');
 host.innerHTML='<div class="about-sky"></div><div class="about-shade"></div><header><span>RidgeWings <small>REAL-TIME SKY SHOWCASE</small></span><div><button data-pause>Pause</button><button data-credits>Hide credits</button><button data-notices>Notices</button><button data-exit>Exit · Esc</button></div></header><p class="about-status" role="status">Preparing atmosphere and cloud lighting…</p><div class="about-credit-window"><div class="about-credit-roll"></div></div><section class="about-notices" hidden><h2>Attributions and source notices</h2><p>Project records are reproduced below. These credits are not a completed distribution-compliance audit. Individual asset notices and licence terms still apply.</p><button data-close-notices>Back to sky</button><div></div></section>';
 const blocks=[
  ['RidgeWings',SHOWCASE_SUBTITLE],
  ['Created by Eivind Stormyr','Aircraft modelling · scenery · flight testing'],
  ['Rendered in real time',''],
  ['Sky & atmosphere','RidgeWings · WGSL'],
  ['Graphics technology','Babylon.js · WebGPU\nThree.js · asset processing'],
  ['Flight dynamics','JSBSim\n@0x62/jsbsim-wasm'],
  ['Aircraft artists','LS8 · Benedikt Wolf (D-ECHO)\nWith the FlightGear community'],
  ['The world below','Terrain · Kartverket / Mapzen\nImagery · Esri, Maxar, Earthstar Geographics\nGIS User Community\nLand cover · © ESA WorldCover project 2021\nKilde: NIBIO SR16 (NLOD 1.0), adapted by RidgeWings\nCoastline and land use · © OpenStreetMap contributors (ODbL)'],
  ['Sound','Engine recordings · stereostereo\nRadio recordings · deleted_user_2906614\nFreesound contributors'],
  ['With thanks','The flight simulation and graphics communities\nAnd everyone who shares their work'],
  ['RidgeWings','Your turn.']
 ];
 blocks.splice(blocks.length-2,0,['Fjord traffic','Boats · Kenney / CC0\nFerries · RidgeWings\nCrossing routes · OpenStreetMap contributors']);
 blocks.splice(blocks.length-1,0,...SHOWCASE_STORY);
 const roll=host.querySelector('.about-credit-roll');for(const [title,body] of blocks){const section=document.createElement('section'),h=document.createElement('h2'),p=document.createElement('p');h.textContent=title;p.textContent=body;section.append(h,p);roll.append(section);}
 const notices=host.querySelector('.about-notices');for(const [title,text] of [['Project attributions',credits],['Three.js licence',threeLicense],['Babylon.js licence',babylonLicense],['LS8',ls8],['ASK 21',ask21],['PA-18',pa18],['Audio',audioCredits]]){const d=document.createElement('details'),s=document.createElement('summary'),pre=document.createElement('pre');s.textContent=title;pre.textContent=text;d.append(s,pre);notices.lastElementChild.append(d);}
 const fullCredits=document.createElement('details'),creditsHeading=document.createElement('summary'),creditsBody=document.createElement('pre');
 creditsHeading.textContent='Production and technology credits';creditsBody.textContent=blocks.map(([title,body])=>title+'\n'+body).join('\n\n');fullCredits.append(creditsHeading,creditsBody);notices.lastElementChild.prepend(fullCredits);
 const motorCaption=document.createElement('div');motorCaption.className='about-electric-caption';motorCaption.hidden=true;
 const motorTitle=document.createElement('strong'),motorDetail=document.createElement('span');motorCaption.append(motorTitle,motorDetail);host.append(motorCaption);
 const locationLabel=document.createElement('div');locationLabel.className='about-location';host.append(locationLabel);
 const vesselNotice=document.createElement('details'),vesselSummary=document.createElement('summary'),vesselText=document.createElement('pre');vesselSummary.textContent='Fjord vessels and routes';vesselText.textContent=vesselCredits;vesselNotice.append(vesselSummary,vesselText);notices.lastElementChild.append(vesselNotice);
 const musicButton=startedMusic?.musicButton??document.createElement('button');host.querySelector('header > div').prepend(musicButton);
 // Homepage motion must not depend on browser audio-autoplay permission.
 const music=startedMusic?.music??createShowcaseMusic(musicButton,Audio,{...soundtrack,loop:home,icon:landing||attract||showcase});
 host.dataset.showcaseVariant=discover?'discover':trailer?'trailer':action?'action':'original';
 const promo=document.createElement('div');promo.className='showcase-promo';promo.hidden=true;
 const promoTitle=document.createElement('h2'),promoDetail=document.createElement('p');promo.append(promoTitle,promoDetail);host.append(promo);
 const promoFly=document.createElement('button');promoFly.type='button';promoFly.textContent='Start your flight';promoFly.hidden=true;promoFly.onclick=()=>window.location.assign('/?setup=1');promo.append(promoFly);
 if(landing||attract||showcase){musicButton.className='landing-music';host.append(musicButton);}
 let endCredits=false,creditScene=cloudCredits?4:startedMusic?.creditScene||1;
 const trackDuration=()=>music.duration||(endCredits&&!cloudCredits?119.712:soundtrack.duration);
 music.update(0,true);music.seek(home?15:0);
 const musicCredit=document.createElement('section');
 musicCredit.innerHTML='<h2>Music</h2><p>“Clear Skies” — Scott Buckley<br>www.scottbuckley.com.au · CC BY 4.0<br>creativecommons.org/licenses/by/4.0/</p>';
 if(action)musicCredit.innerHTML='<h2>Music</h2><p>Advertising Music With Bright Confident Tone — Alex Morgan<br>User-supplied recording · redistribution licence unverified</p>';
 roll.insertBefore(musicCredit,roll.lastElementChild);
 const creditWindow=document.createElement('div');creditWindow.className='about-end-credits';creditWindow.hidden=true;
 const creditScroll=document.createElement('div');creditScroll.className='about-end-scroll';creditWindow.append(creditScroll);host.append(creditWindow);
 const groups=cloudCredits?CLOUD_CREDIT_GROUPS:CREDIT_GROUPS;
 for(const [title,body,note] of groups){const section=document.createElement('section'),h=document.createElement('h2'),p=document.createElement('p'),small=document.createElement('small');h.textContent=title;p.textContent=body;small.textContent=note;section.append(h,p);if(!cloudCredits)section.append(small);creditScroll.append(section);}
 const cloudCards=cloudCredits?[...creditScroll.children].map((section,i)=>({
  heading:section.querySelector('h2'),body:section.querySelector('p'),
  details:[...groups[i][1].split(/(?<=\.)\s+/),groups[i][2]].filter(Boolean)
 })):null;
 const endTitle=document.createElement('div');endTitle.className='about-credit-end-title';endTitle.textContent='RidgeWings';endTitle.hidden=true;host.append(endTitle);
 const yourTurn=document.createElement('button');yourTurn.className='about-your-turn';yourTurn.textContent='Your turn';yourTurn.hidden=true;yourTurn.onclick=onExit;endTitle.append(yourTurn);
 addFlightlineEmblem(endTitle,'stacked');
 if(!landing){const portfolioLink=document.createElement('a');portfolioLink.href='/behind-the-scenes.html';portfolioLink.className='about-portfolio-link';portfolioLink.textContent='Behind the scenes';endTitle.append(portfolioLink);}
 addFlightlineEmblem(host.querySelector('header > span'));
 roll.querySelectorAll('h2').forEach(h=>{if(h.textContent==='RidgeWings')addFlightlineEmblem(h,'stacked');});
 const labelLandingAircraft=home?createLandingPage(host,{onFly:onExit,musicButton,onMenu:startedMusic?.onMenu}):null;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const balloonNotice=document.createElement('details'),balloonSummary=document.createElement('summary'),balloonText=document.createElement('pre');balloonSummary.textContent='Balloon models · CC0';balloonText.textContent=balloonCredits;balloonNotice.append(balloonSummary,balloonText);notices.lastElementChild.append(balloonNotice);
 let landingFrameShown=false;
 let vegetation,valleyRiver,urbanLayer,urbanBuildings,harbourTrain,renderer,environment,terrain,moldeTerrain,fjord,fjordWaterSystem,vessels,moldeScenery,moldeLandmarks,moldeBridge,balloons,gliders,director,actionAirfield,frame=0,disposed=false,ready=false,paused=reduced&&!startedMusic?.onMenu,elapsed=0,last=0,aircraftReady=false;
 const fade=document.createElement('div');fade.className='about-shot-fade';host.append(fade);
 const nextShot=document.createElement('button');nextShot.textContent='Next scene';host.querySelector('header > div').append(nextShot);
 const setupButton=document.createElement('button');setupButton.className='about-flight-setup';setupButton.textContent='Flight setup ›';setupButton.onclick=onExit;host.append(setupButton);
 if(attract){setupButton.textContent='Flight setup';setupButton.onclick=startedMusic.onSetup;}
 if(showcase){setupButton.textContent='Exit';setupButton.title='Return to landing page';}
 let controlsTimer;
 const revealControls=()=>{host.classList.remove('controls-idle');clearTimeout(controlsTimer);controlsTimer=setTimeout(()=>host.classList.add('controls-idle'),3000);};
 host.addEventListener('pointermove',revealControls);host.addEventListener('pointerdown',revealControls);host.addEventListener('keydown',revealControls);revealControls();
 let hold=0;
 function switchSequence(credits){endCredits=credits;hold=0;elapsed=0;music.setTrack(credits?'/audio/man-from-hyde-park-amarent.mp3':soundtrack.src,credits?'The Man from Hyde Park — Ambient Mix · Amarent':soundtrack.title);music.seek(0);}
 const creditsButton=document.createElement('button');creditsButton.textContent='Credits';creditsButton.onclick=()=>switchSequence(true);host.querySelector('header > div').append(creditsButton);
 for(const number of [1,2,3]){const b=document.createElement('button');b.textContent=`Credit scene ${number}`;b.onclick=()=>{creditScene=number;delete host.dataset.lightingChapter;switchSequence(true);};host.querySelector('header > div').append(b);}
 if(cloudCredits)endCredits=true;
 else if(startedMusic?.creditsOnly)switchSequence(true);
 if(cloudCredits){setupButton.textContent='Exit credits';setupButton.classList.add('cloud-credit-exit');}
 nextShot.onclick=()=>{if(home){const shot=shotAt(elapsed-(landingShotStart??elapsed));landingShotStart=(landingShotStart??elapsed)-(shot.filmRemaining??(shot.seconds-shot.local))-.00001;return;}if(endCredits){switchSequence(false);return;}const chapter=chapterAt(elapsed,trackDuration());if(chapter.index===3){if(action||reel){onExit();return;}switchSequence(true);return;}elapsed=elapsed-chapter.local+chapter.duration;hold=0;music.seek(elapsed);};
 const intro=roll.firstElementChild;intro.classList.add('about-intro');
 intro.querySelector('p').textContent=SHOWCASE_SUBTITLE;
 const cards=[...roll.children].slice(1);let activeCard=null;
 const presenter=document.createElement('section');presenter.className='about-presenter';
 const studio=document.createElement('h2');studio.textContent='STORMDATA';
 const presenting=document.createElement('p');presenting.textContent='RidgeWings';
 presenter.append(studio,presenting);presenter.hidden=true;roll.prepend(presenter);
 const designer=document.createElement('section');designer.className='about-designer';
 const designerText=document.createElement('h2');designerText.textContent='Created by Eivind Stormyr';
 const creatorDetail=document.createElement('p');creatorDetail.textContent='Aircraft, scenery and flight simulation';designer.append(designerText,creatorDetail);designer.hidden=true;roll.prepend(designer);
 function titles(chapter){
  promo.hidden=!discover||endCredits||landing;
  if(home){
   roll.parentElement.hidden=true;creditWindow.hidden=true;setupButton.hidden=true;
   endTitle.hidden=true;yourTurn.hidden=true;
   fade.style.opacity=String(chapter.fade);
   locationLabel.hidden=true;
   return;
  }
  host.dataset.creditScene=endCredits?String(creditScene):'';
  creditWindow.hidden=!endCredits;
  endTitle.hidden=!endCredits;
  setupButton.hidden=cloudCredits?false:attract||showcase?false:endCredits;
  yourTurn.hidden=attract||showcase||!endCredits||!creditEnding(elapsed,trackDuration(),hold).buttonVisible;
  host.querySelector('.about-credit-window').hidden=endCredits;
  if(endCredits){
   host.dataset.chapter='credits';host.dataset.closing='false';host.dataset.presenting='false';
   const duration=trackDuration(),cue=creditFrame(elapsed,duration,groups.length);
   const scrolling=creditScene===1;
   [...creditScroll.children].forEach((section,i)=>{section.hidden=!scrolling&&i!==cue.index;});
   let opacity=cue.opacity;
   if(cloudCredits&&cue.index>=0){
    const card=cloudCards[cue.index],phase=sceneCaption(cue.local,Math.min(cue.slot,18),card.details.length);

    const line=card.details[phase.index]??'';
    card.body.style.opacity=String(line?phase.opacity:0);
    if(card.body.textContent!==line)card.body.textContent=line;
    opacity=1;
   }
   creditScroll.style.opacity=scrolling?'1':String(opacity);
   creditScroll.style.transform=scrolling?`translate3d(0,${creditScrollOffset(elapsed,duration,creditWindow.clientHeight,creditScroll.scrollHeight)}px,0)`:'';
   endTitle.style.opacity=String(cue.finalOpacity);
   fade.style.opacity=String(Math.max(0,1-elapsed/2));
   locationLabel.textContent=creditScene===1?'Bjorli → Lesja / Dombås':'Bjorli · Romsdalen';return;
  }
  host.dataset.chapter=String(chapter.index);
  promo.hidden=!discover||endCredits;
  if(discover){
   for(const card of [presenter,designer,intro,...cards])card.hidden=true;
   activeCard=null;roll.style.opacity='0';endTitle.hidden=true;locationLabel.hidden=true;
   promoTitle.textContent=chapter.title;promoDetail.textContent=chapter.detail;
   promoFly.hidden=chapter.index!==3||chapter.local<2;
   promo.style.opacity=String(chapter.index===3?Math.min(1,chapter.local/2):discoverCaptionOpacity(chapter.local,chapter.duration));
   fade.style.opacity=String(chapter.fade);host.dataset.closing='false';host.dataset.presenting='false';
   yourTurn.hidden=true;return;
  }
  if(action){
   presenter.hidden=designer.hidden=true;for(const card of cards)card.hidden=true;intro.hidden=chapter.index!==0;
   intro.querySelector('p').style.opacity='1';roll.style.opacity=String(Math.min(1,chapter.local/1.2));
   host.dataset.closing='false';host.dataset.presenting='false';
   endTitle.hidden=chapter.index!==3;endTitle.style.opacity=String(Math.min(1,chapter.local/1.2));
   yourTurn.textContent='Fly now';yourTurn.hidden=chapter.index!==3||chapter.local<1.5;yourTurn.onclick=()=>{window.location.assign('/?setup=1');};
   fade.style.opacity=String(chapter.fade);locationLabel.hidden=true;return;
  }
  const opening=showcaseOpeningTitle(chapter.local,chapter.duration);
  const closing=showcaseClosingTitle(elapsed,music.duration||SHOWCASE_MUSIC_DURATION,hold);
  host.dataset.closing=String(chapter.index===3&&closing.active);
  host.dataset.presenting=String(chapter.index===0&&opening.stage!=='title');
  intro.querySelector('p').style.opacity=String(opening.subtitleOpacity);
  fade.style.opacity=String(chapter.index===3?Math.max(chapter.fade,closing.darkness):chapter.fade);
  locationLabel.textContent=showcaseLocation(chapter.index);
  if(trailer&&chapter.index!==0&&chapter.index!==3){
   for(const card of [presenter,designer,intro,...cards])card.hidden=true;
   activeCard=null;roll.style.opacity='0';
   locationLabel.textContent=chapter.label;
   return;
  }
  const headings=SHOWCASE_CARDS[chapter.index]??['RidgeWings'];
  const pool=headings.map(heading=>cards.find(card=>card.querySelector('h2').textContent===heading)).filter(Boolean);
  const creditDuration=chapter.duration;
  const slot=creditDuration/Math.max(1,pool.length);
  const selected=chapter.index===0?({studio:presenter,designer,title:intro}[opening.stage]):pool[Math.min(pool.length-1,Math.floor(chapter.local/slot))];
  if(selected!==activeCard){for(const card of [presenter,designer,intro,...cards])card.hidden=card!==selected;activeCard=selected;}
  roll.style.opacity=String(chapter.index===3?closing.opacity:chapter.index===0?opening.opacity:showcaseCardOpacity(chapter.local,creditDuration,pool.length));
 }
 let terrainProgress={complete:0,total:49,failed:0},skyReady=false,cloudAvailable=false;
 const stage=host.querySelector('.about-sky'),status=host.querySelector('.about-status'),pause=host.querySelector('[data-pause]');
 const scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0xb7bccb,1.7/65000);
 function updateStatus(){ready=skyReady&&terrainProgress.complete>=9&&aircraftReady;const p=terrainProgress;status.textContent=`BJORLI / ROMSDALEN · © Kartverket / Mapzen · Esri, Maxar, Earthstar Geographics & GIS User Community · © ESA WorldCover 2021 · © OpenStreetMap contributors (ODbL) · ${!aircraftReady?'Preparing launch aircraft…':p.complete<p.total?`Scenery ${p.complete}/${p.total}`:p.detailed<p.detailTotal?`High detail ${p.detailed}/${p.detailTotal}`:p.failed?'Some scenery unavailable':'LIVE'}${skyReady&&!cloudAvailable?' · Fallback clouds':''}`;}
 const camera=new THREE.PerspectiveCamera(50,1,1,500000),target=new THREE.Vector3(),sunView=new THREE.Vector3(-1,.1,-.3);
 // Keep the ridge dressing in its surveyed runway-relative location.
 const valleyHeading=ACTION_AIRFIELD.heading+Math.PI;
 const ridgeGround=showcaseRunwayCenter();
 const landingBearing=showcaseHeading(sunView,0)+THREE.MathUtils.degToRad(12);
 // Stand off from Bjorli station so the village is visible below the opening horizon.
 const stationEast=(8.2015-SHOWCASE_SITE.lon)*111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180);
 const stationSouth=(SHOWCASE_SITE.lat-62.25856)*111320;
 const orbitCenterX=stationEast-2500*Math.sin(landingBearing);
 const orbitCenterZ=stationSouth+2500*Math.cos(landingBearing);
 ridgeGround.x+=ridgeAlong*Math.sin(valleyHeading)+ridgeAcross*Math.cos(valleyHeading);
 ridgeGround.z+=-ridgeAlong*Math.cos(valleyHeading)+ridgeAcross*Math.sin(valleyHeading);
 const runwayHeight=(x,z)=>terrain?.surfaceHeightAt(x,z)??terrain?.heightAt(x,z)??583;
 const landingCamera=landing?createLandingCameras({runway:showcaseRunwayCenter(),ridge:ridgeGround,
  station:new THREE.Vector3(stationEast,0,stationSouth),bearing:landingBearing,heightAt:runwayHeight,reducedMotion:reduced}):null;
 let landingShotStart=null,landingHoldUntil=null,nextLandingEnd=reversePreview?reverseShotSeconds:film?romsdalFilmDuration:landingSequenceDuration;
 const landingHoldMs=30_000;
 let skyRate=1,extraCloudTime=0;
 let ridgeDressed=false;
 let landingAirfield;
 function resize(){if(!renderer||disposed)return;const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();environment?.resize(w,h);}
 const observer=new ResizeObserver(resize);observer.observe(host);
 const syncPause=()=>{pause.textContent=paused?'Play':'Pause';pause.setAttribute('aria-pressed',String(paused));};syncPause();
 pause.onclick=()=>{paused=!paused;syncPause();};
 host.querySelector('[data-credits]').onclick=event=>{const hidden=host.classList.toggle('credits-hidden');event.currentTarget.textContent=hidden?'Show credits':'Hide credits';};
 host.querySelector('[data-notices]').onclick=()=>{notices.hidden=false;host.querySelector('[data-close-notices]').focus();};
 host.querySelector('[data-close-notices]').onclick=()=>{notices.hidden=true;host.querySelector('[data-notices]').focus();};
 host.querySelector('[data-exit]').onclick=onExit;
 const key=e=>{if(import.meta.env.DEV&&showcase&&!e.altKey&&['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();elapsed=Math.max(0,Math.min(trackDuration()-.1,elapsed+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?5:30)));music.seek(elapsed);pose();return;}if(showcase&&e.code==='Space'&&e.target===host){e.preventDefault();pause.click();return;}if(import.meta.env.DEV&&action&&e.key==='Home'){e.preventDefault();elapsed=0;hold=0;music.seek(0);return;}if(import.meta.env.DEV&&e.altKey&&e.key==='ArrowRight'){e.preventDefault();nextShot.click();return;}if(e.key==='Escape'&&!home){e.preventDefault();e.stopPropagation();if(!notices.hidden)notices.hidden=true;else onExit();}};host.addEventListener('keydown',key);
 host.tabIndex=-1;host.focus();
 let fjordReady=false;
  function prepareMolde(){
  vegetation.prepareMolde();
  moldeTerrain=createShowcaseTerrain(scene,renderer,()=>{},{site:MOLDE_SHOWCASE_SITE,radius:4,detailLimit:4});moldeTerrain.setVisible(false);
  fjord=createShowcaseFjord(scene,(x,z)=>moldeTerrain.heightAt(x,z),moldeTerrain.baseReady,(mask,bounds)=>moldeTerrain.excludeWater(mask,bounds),environment.renderWaterClouds,{mainCamera:camera,gameplayShading:true,getWeather:environment.getAircraftWeather});
  fjord.setWind(7,260);
  // Apply the named editor preset to the actual showcase fjord material,
  // rather than the environment's hidden fallback water plane.
  const fjordProfile=loadWaterPresets().find(p=>p.name==='My fjord water2')
   ??sharedWaterPresets.presets.find(p=>p.name==='My fjord water2');
  if(fjordProfile){
   fjordWaterSystem=new WaterSystem(fjord.mesh.material,environment.sunDirection);
   fjordWaterSystem.setMode(fjordProfile.mode);fjordWaterSystem.setTuning(fjordProfile.tuning);
   fjordWaterSystem.setWeather(7,260);
   host.dataset.waterProfile=fjordProfile.name;
  }
  fjord.ready.then(ok=>{fjordReady=ok;});
  vessels=createShowcaseVessels(scene,{site:SHOWCASE_SITE,waterDemo:home,airportTraffic:!home});
  if(home&&!film)return;
  moldeScenery=new THREE.Group();moldeScenery.name='Shared Molde gameplay scenery';moldeScenery.visible=false;scene.add(moldeScenery);
  const moldeHeight=(x,z)=>moldeTerrain.heightAt(x,z);
  moldeLandmarks=createMoldeLandmarks(moldeScenery,SHOWCASE_SITE,moldeHeight);
  if(!home)moldeBridge=createMoldeBridge(moldeScenery,SHOWCASE_SITE,moldeHeight);
  }
 let showcaseRain;
 const stillAir=new THREE.Vector3();
 function pose(dt=0){
  const motionTime=showcaseMotionTime(elapsed);
  // Keep lighting updated while the camera follows its independent valley route.
  if(environment)environment.update(camera.position,motionTime);
  // Near balloons reveal camera parallax much more strongly than mountains.
  // Slow the flyby, not just the balloons; keep them anchored in the world.
  const cameraTime=landing?0:showcaseCameraTime(motionTime);
  // The landing camera adds its lateral move to this valley-facing baseline.
  const heading=landing?landingBearing:showcaseHeading(sunView,cameraTime)+(endCredits?creditHeadingOffset(creditScene):0);
  const path=showcasePath(cameraTime);
  if(landing){
   path.x=orbitCenterX-580*Math.sin(heading);
   path.z=orbitCenterZ+580*Math.cos(heading);
   path.y=1800;
  }
  camera.position.set(path.x,Math.max(path.y,(terrain?.heightAt(path.x,path.z)||0)+(landing?120:650)),path.z);
  target.copy(camera.position).add(new THREE.Vector3(Math.sin(heading)*6000,landing?-450:-1100+70*Math.sin(cameraTime/95),-Math.cos(heading)*6000));camera.lookAt(target);camera.updateMatrixWorld();
  // Flames run in presentation seconds, not the slowed scenic flight clock.
  // Pause still freezes both, since elapsed only advances while playing.
  balloons?.update(landing?elapsed:motionTime,camera,elapsed);
  if(previewHarbour&&landingFrameShown&&terrain?.harbourPhotoReady&&urbanLayer?.children.length&&terrain?.surfaceHeightAt(harbourOrigin.x,harbourOrigin.z)!=null){
   landingShotStart=elapsed-harbourFlybyStart;
   previewHarbour=false;
  }
  if(landing&&landingFrameShown)landingShotStart??=elapsed;
  let landingTime=landingShotStart===null?0:elapsed-landingShotStart;
  if(home&&!reversePreview&&landingFrameShown&&!moldeTerrain)prepareMolde();
  let landingShot=cloudCredits?cloudCreditShot(landingTime,trackDuration()):home?shotAt(landingTime):null;
  while(landingShot?.name==='molde-fjord'&&(!fjordReady||!moldeTerrain?.hasTerrain)){
   const remaining=(landingShot.filmRemaining??(landingShot.seconds-landingShot.local))+.000001;
   landingShotStart-=remaining;
   landingTime+=remaining;
   landingShot=shotAt(landingTime);
  }
  const urbanFlyby=landingShot?.name==='andalsnes-flyby';
  if(urbanLayer){
   urbanLayer.visible=urbanFlyby;
   if(urbanFlyby){
    harbourTrain??=createHarbourTrain(urbanLayer,(x,z)=>terrain.surfaceHeightAt(x,z)??terrain.heightAt(x,z));
    harbourTrain.update(landingShot.local);
   }
   // Assemble one spatial cell per frame during the preceding water chapter.
   if((film||previewHarbour||urbanFlyby||landingShot?.name==='molde-fjord')&&terrain.surfaceHeightAt(harbourOrigin.x,harbourOrigin.z)!=null)urbanBuildings.update(elapsed,harbourOrigin);
  }
  if(landingShot?.name==='molde-fjord'&&vessels){
   vessels.update(landingShot.local,true);
   landingShot.fjordTraffic=vessels.featured;
  }
  skyRate=landingShot?.skyRate??1;
  const chapter=landing?{index:0,local:elapsed,duration:Infinity,fade:0}:endCredits?creditShot(creditScene,elapsed,trackDuration()):chapterAt(elapsed,trackDuration());
  if(environment&&host.dataset.lightingChapter!==String(chapter.index)){
   environment.setCloudQuality(chapter.index===7?'high':'cinematic');
   if(!landing)environment.setTimeOfDay(chapter.index===7||chapter.index===6||chapter.index===5?14.5:chapter.index===3?22.15:chapter.index===2?15.5:chapter.index===1||chapter.index===4?14:18.8,!landing&&(chapter.index===0||chapter.index===2));
   environment.setVisibility(landing?93:chapter.index===2?120:65);
   environment.setCloudCover(landing?.28:chapter.index===7?.50:chapter.index===5?.38:chapter.index===6?.28:chapter.index===3?.34:chapter.index===4?.38:chapter.index===2?.32:.30);
   // Shallow fair-weather cumulus, not 2.4 km-deep convective towers.
   environment.setCloudLayer(landing?landingCloudBase:chapter.index===7?2300:chapter.index===5?1800:chapter.index===6?2520:chapter.index===3?3500:chapter.index===4?3050:chapter.index===2?2100:2650,landing?1450:chapter.index===7?4000:chapter.index===5||chapter.index===6?1250:chapter.index===3?950:chapter.index===4?1000:1100,{street:chapter.index===5||chapter.index===6});
   host.dataset.lightingChapter=String(chapter.index);
  }
  if(landingShot&&environment){
   const weather=landingShot.weather??landingShot.cloudProfile;
   const panorama=landingShot.opening||landingShot.name==='valley-return';
   const sky=weather?.id??(['arcus-model','arcus-cloud-cockpit'].includes(landingShot.name)?'cloud-edge':panorama?'overview':'valley');
   const hero=gliders?.getHero();
   if(host.dataset.landingSky!==sky){
    host.dataset.landingSky=sky;
    environment.setCloudCover(weather?.cover??(sky==='cloud-edge'?.60:.28));
    environment.setHighCloudLayer(weather?.high??.015,weather?6500:8500,weather?.mid??0);
    environment.setCloudLayer(weather?.base??landingCloudBase,weather?.depth??1450);
   }
   const visibility=landingShot.visibility??weather?.visibility??(panorama?78:93);
   if(host.dataset.landingVisibility!==String(visibility)){
    environment.setVisibility(visibility);
    host.dataset.landingVisibility=String(visibility);
   }
  }
  const lightingInstant=landingShot?.lightingInstant??'';
  if(landingShot&&environment&&(host.dataset.landingHour!==String(landingShot.hour)||host.dataset.lightingInstant!==lightingInstant)){
    const sunset=(landingShot.name==='ridge'||landingShot.filmTow)&&landingShot.hour>21;
    const previousHour=Number(host.dataset.landingHour);
    const refreshReflection=!sunset||Math.floor(previousHour*240)!==Math.floor(landingShot.hour*240);
    environment.setTimeOfDay(landingShot.hour,false,lightingInstant||(sunset||landingShot.name==='molde-fjord'?null:bjorliPhotoInstant),refreshReflection);
    host.dataset.lightingInstant=lightingInstant;
    host.dataset.landingHour=String(landingShot.hour);
    environment.sunlight.color.lerp(new THREE.Color(0xffedcf),.14);
    environment.sunlight.intensity*=1.06;
    scene.traverse(light=>{
     if(!light.userData.worldOnly)return;
     if(light.isHemisphereLight)light.intensity*=.88;
     if(light.isAmbientLight)light.intensity*=.84;
    });
   }
  gliders?.stageChapter(chapter);
  gliders?.update(elapsed,landingShot,reduced?1:landingFlightRate(landingShot));
  gliders?.setShowcaseCockpit(action&&chapter.index===8);

  const shotFov=action&&chapter.index===8?65:chapter.index===7?48:50,shotNear=[1,4,8,9,10,11].includes(chapter.index)?.08:1;
  if(!landing&&(camera.fov!==shotFov||camera.near!==shotNear)){camera.fov=shotFov;camera.near=shotNear;camera.updateProjectionMatrix();}
  if(endCredits&&creditScene===2&&gliders?.getHero())frameRidgeCredits(camera,gliders.getHero().position);
  if(landing){
   const shot=landingCamera(landingTime,camera,gliders?.getAircraft()??[],landingShot,environment?.sunDirection);
   if(shot.rainIntensity>0&&!showcaseRain)showcaseRain=createRain({scene,camera,count:3200});
   if(shot.rainIntensity>0||showcaseRain?.mesh.visible){
    showcaseRain.update({dt,intensity:shot.rainIntensity??0,cockpit:true,
     windX:7.1,windZ:-1.25,velocity:gliders?.getHero()?.userData.showcaseVelocity??stillAir});
   }
   if(film){
    filmAudio.update(shot,gliders?.getHero()?.userData,landingTime,music.audible&&dt>0);
   }
   chapter.fade=shot.fade;
   stage.dataset.landingView=shot.name;
   gliders?.animateAirframe(chapter,elapsed,camera);
  }
  const landingFjord=landingShot?.name==='molde-fjord';
  const inMolde=chapter.index===2||landingFjord;
  if(landing&&!ridgeDressed&&terrain?.surfaceHeightAt(ridgeGround.x,ridgeGround.z)!=null){
   ridgeGround.y=terrain.surfaceHeightAt(ridgeGround.x,ridgeGround.z);
   dressLandingRidge(scene,ridgeGround,(x,z)=>terrain.surfaceHeightAt(x,z)??terrain.heightAt(x,z));
   ridgeDressed=true;
  }
  landingAirfield?.update(camera.position,inMolde,elapsed);
  if(actionAirfield)actionAirfield.visible=chapter.index===8;
  terrain?.setVisible(!inMolde&&chapter.index!==7);moldeTerrain?.setVisible(inMolde);
  if(inMolde)moldeTerrain?.update(motionTime);
  fjord?.update(elapsed,inMolde);
  if(inMolde)fjordWaterSystem?.update(elapsed);
  if(!landingFjord)vessels?.update(chapter.local,inMolde);
  if(inMolde){
   if(!landing)applyMoldeFlyby(chapter.local,camera,gliders?.getHero(),chapter.duration);
   moldeLandmarks?.update(elapsed,camera.position);
   moldeBridge?.update(elapsed);
   if(!landing)chapter.fade=Math.max(chapter.fade,moldeShotFade(chapter.local,chapter.duration));
  }
  if(moldeScenery)moldeScenery.visible=inMolde;
  if(!landing)gliders?.animateAirframe(chapter,elapsed,camera);
  if(discover&&!endCredits&&![4,8,11].includes(chapter.index))frameDiscover(chapter,camera,gliders?.getHero());
  motorCaption.hidden=landing||chapter.index!==11;
  if(!motorCaption.hidden){
   const cue=chapter.local/chapter.duration*ELECTRIC_SHOWCASE_DURATION;
   motorTitle.textContent='AS33 Me · electric flight';
   motorDetail.textContent=cue<1.5?'From soaring to electric power':cue<14?'Deploying the retractable motor':cue<16?'Starting the electric motor':'Electric-powered flight';
   motorCaption.style.opacity=String(1-chapter.fade);
  }
  const valleyPass=landingShot?.name==='romsdalen-valley';
  if(valleyRiver){
   valleyRiver.root.visible=valleyPass;
   if(valleyPass)valleyRiver.update(camera.position,elapsed);
  }
  if(home)labelLandingAircraft(landingShot.aircraft==='as33'?'AS33 Me':landingShot.formation?'Arcus S · AS33 Me':valleyPass?'Arcus S':urbanFlyby?'Arcus S':!inMolde&&gliders?.getHero()?gliders.hasCompanions?'Arcus S · 3 Discus gliders':'Arcus S':'',valleyPass?'Trollveggen · Romsdalen':urbanFlyby?'Åndalsnes · Romsdal':landingShot.fjordView==='city'?'Molde waterfront':landingFjord?'Moldefjord':'Bjorli',landingShot,gliders?.getHero());
  let thermalReadout=host.querySelector('.about-thermal-readout');
  if(!thermalReadout){thermalReadout=document.createElement('div');thermalReadout.className='about-thermal-readout';thermalReadout.style.cssText='position:absolute;right:24px;top:72px;color:#e5f8ff;font:12px/1.8 sans-serif;letter-spacing:.08em;text-shadow:0 1px 8px #000;pointer-events:none';host.append(thermalReadout);}
  thermalReadout.hidden=chapter.index!==4;
  const thermalData=gliders?.getThermalTelemetry?.();
  if(chapter.index===4&&thermalData){const a=thermalData[0],d=thermalData[1];if(a&&d)thermalReadout.textContent=`RISING AIR ${a.up.toFixed(1)} m/s · ARCUS ${a.vario.toFixed(1)} m/s · AS33 ${d.vario.toFixed(1)} m/s`;}

  const region=urbanFlyby?'ÅNDALSNES / ROMSDAL':inMolde?'MOLDE / MOLDEFJORD':'BJORLI / ROMSDALEN';
  if(!status.textContent.startsWith(region))status.textContent=status.textContent.replace(/^(BJORLI \/ ROMSDALEN|MOLDE \/ MOLDEFJORD|ÅNDALSNES \/ ROMSDAL)/,region);
  if(!inMolde&&chapter.index!==7)terrain?.update(motionTime,camera.position,valleyPass);
  camera.updateMatrixWorld();
  vegetation?.update(inMolde?moldeTerrain:chapter.index===7?null:terrain,motionTime,inMolde);
  titles(chapter);
 }
 function loop(now){
  if(disposed)return;frame=requestAnimationFrame(loop);
  if(document.hidden){music.update(0,true);last=now;return;}
  // Close physics-driven tracking benefits from every available display
  // frame; retain the existing lower-rate budget for the scenic chapters.
  if(!action&&!reel&&showcaseChapter(elapsed,music.duration||SHOWCASE_MUSIC_DURATION).index!==4&&now-last<32)return;
  const wallDt=Math.max(0,(now-last)/1000),dt=Math.min(wallDt,.06);last=now;

  const moving=!paused&&notices.hidden&&ready;
  if(landingHoldUntil!==null){
   if(now<landingHoldUntil||!moving)return;
   landingHoldUntil=null;
   elapsed=landingShotStart+nextLandingEnd;
   nextLandingEnd+=landingSequenceDuration;
  }

  if(!home)music.update(dt,cloudCredits?!moving||!landingFrameShown:!moving||music.ended);
  if(moving||(attract&&ready)){
   // The media clock is authoritative: frame-rate dips cannot desynchronise
   // the credits. Muting leaves that clock running; pausing freezes both.
   elapsed=cloudCredits?(landingFrameShown?Math.max(elapsed+wallDt,music.time):0):home?elapsed+Math.min(wallDt,.25):attract?Math.max(elapsed+wallDt,music.time):music.time;
   if(home&&landingShotStart!==null&&elapsed>=landingShotStart+nextLandingEnd){
    if(film){startedMusic.onMenu();return;}
    // Render the last valley frame once, then hold it until the next lap.
    elapsed=landingShotStart+nextLandingEnd-.001;
    landingHoldUntil=now+landingHoldMs;
   }
   // Idle presentation must finish even when the browser blocks autoplay.
   if(cloudCredits&&(music.ended||elapsed>=trackDuration())){onExit();return;}
   if(attract&&(music.ended||elapsed>=trackDuration())){startedMusic.onComplete?.();return;}
   if((action||reel)&&music.ended){hold+=wallDt;if(hold>=8){onExit();return;}}
   if(!landing&&!action&&!reel&&music.ended){hold+=wallDt;if(endCredits?creditEnding(elapsed,trackDuration(),hold).restart:hold>=10){switchSequence(endCredits?!!startedMusic?.creditsOnly:true);music.update(0,false);}}
  }
  if(home)music.update(dt,landingHoldUntil!==null);
  pose(moving?dt:0);
  const cloudDelta=moving&&(landing||!music.ended)?(landing?dt:showcaseMotionTime(dt)):0;
  extraCloudTime+=showcaseMotionTime(cloudDelta)*(skyRate-1);
  const sceneTime=showcaseMotionTime(elapsed);
  environment.update(camera.position,sceneTime,sceneTime+extraCloudTime);
  // The aircraft owns its compact gameplay shadow map; leave the world sun
  // broad enough for the scenery and other showcase objects.
  gliders?.updateRendering(elapsed);
  environment.render(cloudDelta*skyRate);
  // Hand off only after a ready, unobscured scene has actually rendered.
  if(landing&&!landingFrameShown&&(reversePreview?terrain?.hasTerrain:terrain?.runwayTileReady)&&(!home||terrain.openingTerrainReady)&&gliders?.getHero()&&ready){
   landingFrameShown=true;host.dataset.skyVisible='';
  }
 }
 async function startScene(){try{
  renderer=await createFlightRenderer({antialias:true,stencil:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));if(disposed){renderer.dispose();return;}stage.append(renderer.domElement);resize();pose();
  environment=await createEnvironment(scene,renderer,SHOWCASE_SITE,camera,{geodeticCloudCoordinates:true,skyShowcase:true,landingDaylight:landing,cloudSkylightScale:cloudCredits?1.42:1.35});
  if(disposed){environment.dispose();return;}
  environment.setWindSpeed(landing?14:7);environment.setWindDirection(260);
  environment.water.visible=false;environment.setCloudRendering('volumetric');environment.setCloudQuality('cinematic');environment.setCloudCover(.30);environment.setCloudLayer(2650,1100);environment.setHighCloudLayer(.015,8500);environment.setCloudRealism(.96);environment.setVisibility(65);environment.setTimeOfDay(21);
  vegetation=createShowcaseVegetation({scene,renderer,camera,sunDirection:environment.sunDirection,landing});
  terrain=createShowcaseTerrain(scene,renderer,progress=>{terrainProgress=progress;updateStatus();},{landingFinish:landing,actionAirfield:landing||action,urbanFlyby:home&&!reversePreview,romsdalenFilm:film,...(reversePreview?{site:trollRim,radius:2,detailLimit:0}:null)});
  if(film){
   valleyRiver=createRivers({scene,rivers:mappedRaumaReaches(valleyBanks,SHOWCASE_SITE),
    sampleHeight:(x,z)=>terrain.surfaceHeightAt(x,z)??terrain.heightAt(x,z),
    isReady:()=>terrain.hasTerrain,sunDirection:environment.sunDirection});
   valleyRiver.root.visible=false;
  }
  if(home&&!reversePreview){
   urbanLayer=new THREE.Group();urbanLayer.name='Åndalsnes landing scenery';urbanLayer.visible=false;scene.add(urbanLayer);
   urbanBuildings=createAndalsnesScenery(urbanLayer,SHOWCASE_SITE,(x,z)=>terrain.surfaceHeightAt(x,z)??terrain.heightAt(x,z),environment.sunDirection);
  }
  if(landing&&!reversePreview)landingAirfield=createLandingAirfield(scene,terrain);
  if(action)actionAirfield=createActionAirfield(scene);
  const waterNotice=document.createElement('details'),waterSummary=document.createElement('summary'),waterText=document.createElement('pre');
  waterSummary.textContent='Moldefjord coastline · OpenStreetMap / ODbL';waterText.textContent=waterCredits;
  waterNotice.append(waterSummary,waterText);notices.lastElementChild.append(waterNotice);
  if(!landing)prepareMolde();
  environment.update(camera.position,0);sunView.subVectors(environment.sunlight.position,environment.sunlight.target.position).normalize();
  // Early evening side-light preserves readable terrain and fabric colours.
  environment.setTimeOfDay(landing?bjorliPhotoHour:18.8,!landing,landing?bjorliPhotoInstant:null);
  if(!landing)balloons=createShowcaseBalloons(scene,{heading:showcaseHeading(sunView),heightAt:(x,z)=>terrain.heightAt(x,z),sunlight:environment.sunlight,count:21});
  gliders=createShowcaseGliders(scene,{landing,as33Showcase:home&&!reversePreview,thermalValley:showcaseRunwayCenter(),creditCourse:cloudCredits?{start:new THREE.Vector3(stationEast,landingCloudBase-45,stationSouth),heading:lesjaValleyHeading}:null,origin:camera.position.clone(),heading:landing?landingBearing:showcaseHeading(sunView),heightAt:(x,z)=>terrain.heightAt(x,z),renderer,environment,anisotropy:renderer.capabilities.getMaxAnisotropy()});
  // Aircraft are integrated by the showcase runtime; camera shots only observe them.
  gliders.ready.then(ok=>{
   if(disposed)return;
   stage.dataset.showcaseGliders=ok?String(gliders.getAircraft().length):'unavailable';
   aircraftReady=landing||(ok&&gliders.physicsReady);updateStatus();
   if(!ok&&!landing)status.textContent+=' · Launch aircraft unavailable — return to setup and retry';
  });
  environment.ready.then(ok=>{if(disposed)return;skyReady=true;cloudAvailable=!!ok;updateStatus();host.classList.add('about-ready');});
  frame=requestAnimationFrame(loop);
 }catch(error){status.textContent='WebGPU sky showcase could not start. You can still read the notices or return to setup.';console.error('About sky demo',error);}}
 startScene();
 function dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);observer.disconnect();vegetation?.dispose();valleyRiver?.dispose();showcaseRain?.dispose();harbourTrain?.dispose();urbanBuildings?.dispose();urbanLayer?.removeFromParent();gliders?.dispose();landingAirfield?.dispose();balloons?.dispose();moldeLandmarks?.dispose();moldeBridge?.dispose();moldeScenery?.removeFromParent();terrain?.dispose();window.removeEventListener('pagehide',dispose);const release=()=>{environment?.dispose();disposeSceneResources(scene);renderer?.dispose();};if(environment)environment.ready.then(release,release);else release();host.replaceChildren();}
 const close=()=>{clearTimeout(controlsTimer);host.removeEventListener('keydown',key);host.removeEventListener('pointermove',revealControls);host.removeEventListener('pointerdown',revealControls);host.removeEventListener('keydown',revealControls);filmAudio?.dispose();music.dispose();director?.dispose();fjordWaterSystem?.dispose();fjord?.dispose();vessels?.dispose();moldeTerrain?.dispose();document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',close);dispose();};
 const visibility=()=>{if(document.hidden)filmAudio?.silence();last=performance.now();music.update(0,document.hidden||paused||!notices.hidden||!ready||landingHoldUntil!==null);};
 document.addEventListener('visibilitychange',visibility);
 window.addEventListener('pagehide',close);if(import.meta.hot)import.meta.hot.dispose(close);
 return {dispose:close};
}
