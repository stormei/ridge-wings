# AS 33 Me instrument materials

The Me panel viewer and the flight cockpit use the same material selection in `aircraft/as33-me/discus-finish.js`. Bind the live avionics textures first. The Winter ASI and mechanical vario have curved glass over printed dials. Their covers use a neutral highlight with lower environment intensity than the digital covers. The sustainer controller uses the navigation display lens profile. Instrument housings and mounting seats use a satin finish and retain their authored occlusion maps.

The roughness and reflection strengths are visual estimates from the D-KLME in-flight cockpit photograph. Inspect `/aircraft/as33/view.html?aircraft=as33me#panel` under Outdoor and Grazing light, then compare against the pilot view in `/?location=bjorli&aircraft=as33me&preview=cockpit`. Run `node --test tests/as33me-discus-finish.test.mjs tests/as33-triangle-budget.test.mjs` for the optics and model budgets.

## D-KLME cockpit revision

The [Nordic Gliding cockpit photograph](https://nordicgliding.com/wp-content/uploads/2023/04/AS-33-Me-cockpit-in-flight.jpg) informed the fixed selector arcs, switch labels, starter trim and charcoal cockpit finish. The printed artwork is original. Its scale, dial numbering, spacing, colour and roughness are visual estimates. The 0/1/2 positions follow the simulated battery selectors. The right console can look pale in direct sunlight.

The master shares the four revised placard meshes between the assembled aircraft and Source 5. Keep their packed lettering, fixed mounting and both UV channels when exporting AS33-Me-cockpit-fit.glb. Source 4 supplies the liner, console and footwell finishes for AS33-Me-interior-quality.glb. No avionics logic or flight physics changed.

Run `node --test tests/as33*.test.mjs tests/lx*.test.mjs` and `npm run build`. The December 12 run passed 84 of 85 tests. The unchanged interior report lists a maximum frame edge distance of 4.96 mm, above the 2 mm forward cover test limit. Both packaged GLBs matched their respective sources byte for byte.
