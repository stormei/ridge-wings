# Bjorli 1 m elevation test patch

Source: Kartverket, https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer
Retrieved 2026-09-16. National terrain model (DTM), not buildings/trees (DOM).
Public terrain-data information: https://www.kartverket.no/en/api-and-data/terrengdata
Usage terms: https://www.kartverket.no/api-og-data/vilkar-for-bruk
Attribution: © Kartverket.

2 x 2 km around 62.235 N, 8.245278 E. Source service pixel size 1 m.
Geographic export resampled onto simulator east/south axes, approximately 1 m
spacing at centre; encoded height precision 0.1 m (not claimed survey accuracy).
Runtime blends a 120 m border into the existing DTM10. Missing asset falls back
to DTM10. Original aerial photography is unchanged.
See scripts/build-bjorli-dtm1.py for export bounds and encoding.
