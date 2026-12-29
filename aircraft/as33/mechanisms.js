import {bindPoseTracks} from './pose-tracks.js';

import {bindAS33Gaiter} from './gaiter-cloth.js';

export const flapSettings = ['1', '2', '3', '4', 'N', '5', '6', 'L'];

// Inputs are independent because camber and roll have nested, coaxial hinge nodes.
// Positive roll and yaw command right, positive pitch commands nose up.
export class AS33Mechanisms {
  constructor(model, clips) {
    this.gaiter=bindAS33Gaiter(model);
    this.poseTracks=bindPoseTracks(model,clips);
    this.actions=this.poseTracks.actions;
  }

  pose({ roll, pitch, yaw, flapIndex, gearUp, brake, groundDistance, canopy = 0, trim = 0, towRelease = 0 },dt) {
    const sample=this.poseTracks.fraction;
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
    this.poseTracks.update();
    this.gaiter(dt);
  }
}
