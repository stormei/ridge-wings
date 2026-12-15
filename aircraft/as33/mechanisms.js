import { AnimationMixer, LoopOnce } from 'three';

import {bindAS33Gaiter} from './gaiter-cloth.js';

export const flapSettings = ['1', '2', '3', '4', 'N', '5', '6', 'L'];

// Inputs are independent because camber and roll have nested, coaxial hinge nodes.
// Positive roll and yaw command right, positive pitch commands nose up.
export class AS33Mechanisms {
  constructor(model, clips) {
    this.gaiter=bindAS33Gaiter(model);
    this.mixer = new AnimationMixer(model);
    this.actions = new Map(clips.map(clip => {
      const action = this.mixer.clipAction(clip);
      action.setLoop(LoopOnce, 1);
      action.clampWhenFinished = true;
      action.play();
      action.paused = true;
      return [clip.name, action];
    }));
  }

  pose({ roll, pitch, yaw, flapIndex, gearUp, brake, groundDistance, canopy = 0, trim = 0, towRelease = 0 },dt) {
    const sample = (name, fraction) => {
      const action = this.actions.get(name);
      action.time = Math.max(0, Math.min(1, fraction)) * action.getClip().duration;
    };
    if(this.actions.has('TowRelease'))sample('TowRelease',towRelease);
    sample('Ailerons', (roll + 1) / 2);
    sample('Elevator', (pitch + 1) / 2);
    if (this.actions.has('PitchTrim')) sample('PitchTrim', (trim + 1) / 2);
    sample('Rudder', (yaw + 1) / 2);
    sample('FlapDetents', flapIndex / (flapSettings.length - 1));
    sample('LandingGear', gearUp);
    sample('Airbrakes', brake);
    if (this.actions.has('Canopy')) sample('Canopy', canopy);
    for (const [name, radius] of [['MainWheelSpin', .174], ['TailWheelSpin', .1]]) {
      const turns = groundDistance / (2 * Math.PI * radius);
      sample(name, turns - Math.floor(turns));
    }
    this.mixer.update(0);
    this.gaiter(dt);
  }
}
