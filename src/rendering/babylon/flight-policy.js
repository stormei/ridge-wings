// The flight runtime supplies its resolved aircraft. Standalone tools that
// share the WebGPU factory do not acquire flight resources from URL defaults.
export function flightPolicy(aircraft, options) {
  const flight = Boolean(aircraft);
  const enabled = key => options.get(key) !== '0';
  const resident = flight && enabled('m76');
  const nativeDeckEnabled = aircraft === 'as33me' && enabled('m77');
  const nativePanelEnabled = nativeDeckEnabled && enabled('m78');
  const nativeSubmissionEnabled = nativePanelEnabled && enabled('m79');
  const optimizeMe = nativeSubmissionEnabled && enabled('m80');
  return Object.freeze({
    flight, resident, nativeDeckEnabled, nativePanelEnabled, nativeSubmissionEnabled, optimizeMe,
    uniformCache: flight && enabled('m75'),
    indirect: resident && enabled('indirect'),
    paceTransitions: flight && enabled('m81'),
    paceMe: optimizeMe && enabled('m81'),
    streaming: flight && enabled('terrainstream'),
    prewarm: enabled('prewarm'),
  });
}
