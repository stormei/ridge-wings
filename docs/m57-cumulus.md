# M57 · Broken summer cumulus

Use the Eikesdalen valley Explorer viewpoint with Weather profile. Append `&scenery57=0` to compare with the previous cloud shader. The change applies to the Bjorli weather and soaring profiles in both flight and Explorer. Takram Vanilla retains its original path.

The supplied Eikesdalen image guides the balance of sunlit crowns, darker recesses and uneven shoulders. The regional field now broadens the strong towers. Standard atmosphere offsets the existing shape lookup with height and uses a larger coherent detail scale. All tiers reduce lower-deck density in the hollows of the shape field, including saturated banks, and use transmitted sunlight to separate exposed faces from shade. The optical contrast depends on low cloud cover and can also tint overlapping layers. This approximates relief without new volume reads or march steps. Thermal positions, supply, lifecycle and wind remain simulation inputs. The resulting silhouettes can change the visual cues.

Run `node --test tests/m{39,40,43,47,48,49,50,51,52,53,57}*.test.mjs tests/babylon-sky.test.mjs` and `npm run build`. Chrome WebGPU Explorer comparison at 1672 × 942, Standard atmosphere, Weather profile, scenery53=1, cloud clock pinned at 30 s. Checked Eikesdalen at 187 m AGL heading 303° at 14 and 17 local, and Romsdalen at 1150 m AGL at 15. The second iteration reduced the oversized towers and blue tint of the first. Edges still appear softer than the supplied reference and some distant bases look flat. Short capture windows varied in frame time. These checks do not establish performance parity or validate cloud cues in a moving flight.

## Side profiles at cloud base

The follow-up uses each source's stable cloudLobe value to vary the width and skew of the rising column, the position and prominence of a secondary summit and the cuts between them. Only the roof channel of the CPU guide changes. It stays bounded by the simulated parcel top. Weak parts of the advected volume now cut into the upper flanks and regional cloud banks. The field is an artistic density envelope and does not simulate entrainment or modify the air mass. Use `&cloudBanks=0` to isolate this change from the preceding M57 work.

For the matched comparison use Soaring weather on 21 June at 14 local with the cloud clock fixed to 30 s. The landscape replay is centred at x −5604.71 m and z −4074.31 m relative to Bjorli. The first three views use 38% cover and the last uses 52%. The base control is 1550 and the depth control is 2150. Chrome WebGPU uses a 1440 × 900 viewport.

| View | Eye altitude above airfield datum (m) | Pitch (°) | Heading (°) |
| --- | ---: | ---: | ---: |
| Side | 1350 | 4 | 140 |
| Above | 1850 | 0 | 331 |
| Crown | 1260 | 12 | 331 |
| Base | 1120 | 24 | 331 |

Add `tests/thermal-*.test.mjs` to the command above. The 106 tests include six seeded roofs, checking asymmetry, translation, depth bounds and unchanged supply and coverage. The M27 and M35 reference files remain unchanged. The older M51 source checksum for thermal-cloud-field.js now differs because it includes the visual roof generator.
