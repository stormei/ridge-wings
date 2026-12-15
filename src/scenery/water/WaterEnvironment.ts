export type WaterRealism = 'standard' | 'realistic' | 'advanced' | 'reference' | 'summer';
/** Art-directed whitecap onset, knots converted to m/s. Not measured sea state. */
export function whitecapStrength(speedMps:number):number {
 if(!Number.isFinite(speedMps))return 0;
 const t=Math.max(0,Math.min(1,(speedMps/.514444-12)/16));
 return t*t*(3-2*t);
}
export interface WaterWeatherState {
  windSpeedMps: number;
  windDirectionDeg: number;
}
export interface WaterEnvironment {
  fetchMeters: number;
  depthMeters: number;
  shelterFactor: number;
  localWindEnergy: number;
  swellEnergy: number;
}
export interface WaterOptics {
  /** Absorption and scattering coefficients in inverse metres; approximate,
   * tunable coastal-water values, not claimed to be measured Molde samples. */
  absorption: readonly [number, number, number];
  scattering: readonly [number, number, number];
}
export const FJORD_ENVIRONMENT: Readonly<WaterEnvironment> = {
  fetchMeters: 6000, depthMeters: 80, shelterFactor: .35,
  localWindEnergy: 1, swellEnergy: .03,
};
export const FJORD_OPTICS: Readonly<WaterOptics> = {
  absorption: [.32, .085, .055], scattering: [.00070, .00146, .00166],
};
export function waterWindEnergy(weather: WaterWeatherState, environment: WaterEnvironment): number {
  const speed = Number.isFinite(weather.windSpeedMps) ? Math.max(0, weather.windSpeedMps) : 0;
  const fetch = 1 - Math.exp(-Math.max(0, environment.fetchMeters) / 3500);
  const shelter = 1 - Math.min(1, Math.max(0, environment.shelterFactor));
  return Math.min(1.5, speed / 10 * Math.sqrt(fetch) * shelter * Math.max(0, environment.localWindEnergy));
}
