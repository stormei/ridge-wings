# Open-Meteo weather snapshots

In the in-flight Weather panel choose Latest weather snapshot or Historical
snapshot, then Load airport weather. Historical selection uses the airport's
API-reported local timezone. Latest selects the nearest available hourly model
sample, not a station observation. Date/time is also applied to sun direction.

Coordinates and elevation come from the selected airport, including Norwegian
locations and Schänis. Requests occur only on button press, time out after 20 s,
and use a bounded eight-entry / ten-minute memory cache. Failed or incomplete
responses do not replace current conditions. No API key is required for the
free non-commercial endpoint; review Open-Meteo's commercial terms before release.

The importer uses geopotential height, wind, temperature and dew point at up to
ten pressure levels. Profiles drop levels below the airport datum and interpolate
wind components. The provider's boundary-layer height supplies an approximate
convective cap. Shortwave radiation scales the heating proxy. Four additional
columns around the airfield blend into the regional wind as available. The
loaded upper-air profiles can advance through up to four following model hours
using simulation time. The surface controls and precipitation start from the
selected hour.

Sea-level pressure and the temperature departure from standard feed JSBSim.
Rain and showers set the existing intensity control when provided. Cloud
coverage is kept in separate low, middle and high layers.

Total coverage is displayed as reported, not added to the overlapping layer
percentages. Middle clouds use a separate native Takram green-channel layer
(estimated 3500 m above airport datum, 650 m deep), independent of thermal caps.
It is available in Volumetric mode only. Switching to Manual removes this
imported middle layer. High-cloud optical density no longer scales down with
coverage: coverage controls occurrence, not transparency. Very sparse cloud
coverage still does not guarantee a cloud in every camera view.

The profile blends winds on a regional scale and resolves thermals, slope flow
and wave locally with terrain parameterizations. The convective cap, land heat
flux and imported cloud-layer altitudes are approximations. The import uses
forecast grids rather than observations and remains session-only. Switching
to Manual keeps the sliders available for editing and returns the flight model
to the standard temperature and pressure.

References: https://open-meteo.com/en/docs and
https://open-meteo.com/en/docs/historical-forecast-api . Archived forecasts are
model history, not an exact reconstruction of individual clouds or thermals.

Verified public API requests: Schänis 19 June 2026 14:00 local historical sample,
and latest snapshots for Bjorli and Molde. Unit tests cover endpoints, units,
timezone conversion, incomplete data, invalid dates and service failures.
