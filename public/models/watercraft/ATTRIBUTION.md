# Moldefjord vessels

Small boats: Kenney, Watercraft Kit 2.1, CC0 1.0.
https://kenney.nl/assets/watercraft-kit
Original licence retained as License.txt. Files: boat-speed-a.glb,
boat-sail-a.glb, boat-fishing-small.glb. Scaled and shaded for aerial scenery.

Ferries: original RidgeWings procedural double-ended car-ferry geometry in
showcase-vessels.js. Generic 84, 60 and 65 m vessels; not exact replicas of
the operators' fleets. No operator logos. Five shared-material meshes per ferry.

Routes: © OpenStreetMap contributors, ODbL 1.0.
https://www.openstreetmap.org/copyright
Source extract: public/scenery/molde/ferry-routes.json, retrieved 2026-09-20
from https://maps.mail.ru/osm/tools/overpass/api/interpreter.
Ways 16797483 (Molde–Vestnes/Furneset), 73267813 (Molde–Sekken),
44935360 (Solholmen–Mordalsvågen). Route existence cross-checked against FRAM:
https://frammr.no/journey/timetables-and-line-maps/ferry/?sprak=3
These follow mapped crossing polylines, not live AIS or current departures.
Crossing durations 35/40/15 minutes; one-minute terminal holds are illustrative.

24 leisure-boat paths are authored scenery, validated against the OSM-derived
water mask with a 60 m shoreline buffer. Not navigational guidance.
Reproduce with scripts/build-molde-boat-paths.py (Pillow).

Six stationary leisure boats near Tøndergård småbåthavn, east of Molde.
Harbour location reference: https://velihavn.no/gjestehavner/molde-bathavnlag-sa
Positions are illustrative water-mask-checked placements, not surveyed berths.
No real-time harbour occupancy is represented.

## MF Vestrefjord

Original photo-referenced exterior model created in Blender for the Molde–Vestnes crossing. The simulator asset uses metric scale, Y up, +Z along the hull and Y=0 at the painted waterline.

The R6 variant is derived from the project’s photo-referenced Blender master. Its two embedded textures include baked ambient occlusion. Cars are generated separately at runtime.
