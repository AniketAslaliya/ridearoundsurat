# Ride Around Surat — improvement pass (27 Dec 2026)

A cohesive pass on real-city feel and Surti character, plus a humanized,
regional voice. No gameplay rules changed; everything new is atmosphere,
street detail, sound, or three extra places to stamp.

## Run it

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/ (verified passing)
```

## What changed, file by file

### New: `src/atmosphere.js`
The living layer over the real streets, all instanced/points and wrapping
around the rider:
- Drifting clouds that tint at sunset and darken at night (kept away from
  the camera so a billboard can never swallow the view).
- Three bird flocks circling at dawn/dusk, quieter at noon, gone at night.
- Golden dust motes hanging in the air at morning and sunset.
- Three boats working the Tapi past the riverfront, bobbing as they go.
- Saree drapes and stacked fabric rolls flanking the Textile Market and
  the cloth shop, breathing in the breeze.
- Diamond sparkle over the Diamond Bourse and the Mahidharpura workshop,
  twinkling harder after dark.

### `src/sky.js` — the day turns, it doesn't snap
- Switching time of day (T key, onboarding) now blends sun position,
  colour, fog, exposure, stars and lamp glow smoothly over ~2.6 seconds,
  taking the short arc across the sky. Stars fade in with the glow.

### `src/city.js` — street-level realism
- Zebra crossings at every signalised junction.
- Yellow-and-black speed breakers on smaller streets.
- Gujarati-first banners strung across the big roads (કાપડ માર્કેટ,
  હીરા બજાર, લોચો ખાધો?, ઉત્તરાયણ આવી રહ્યું છે!, ચા પીશો?, …), shared
  materials so tiles stay cheap; disposal updated to never free them.
- Chai/locho/bhajiya carts with a vendor and a Gujarati board on
  footpaths in shopping areas.
- Striped shop awnings over commercial frontages.
- Rooftop solar panels and dish antennas beside the water tanks.
- Cones of lamplight under street lamps after dark; the Tapi darkens and
  picks up city light at night (`setNight`).

### `src/textures.js` — surfaces that read as Surat
- Shop signboards now carry real Gujarati words (લોચો, ખમણ, ચા, સાડી,
  હીરા, કાપડ, ઘારી, ભજિયા, પાન…) instead of painted gibberish bars.
- Facades gained half-drawn curtains and tulsi/money plants on balconies.
- New `BANNERS` + `bannerTexture()` for the road banners.

### `src/announce.js` — a Surti host, not a robot (rewritten)
- Voice picker prefers Gujarati, then Hindi, then Indian-English voices,
  warmer named voices first.
- Every line exists in Gujarati script (for a Gujarati voice) and roman
  Surti-Hinglish (which Hindi/Indian-English voices pronounce warmly):
  “Kem cho! Surat Junction aavi gayu chhe, dheeme dheeme utarjo.”
- Human pacing: phrase-by-phrase with breaths between, pitch and rate
  wandering slightly, greeting lifts, tips settle.
- New `speakSurti()`: short soft remarks while riding (“Locho khaadho?”,
  “Cha peesho?”, “Kaypo chhe!”), respecting mute and never overlapping.

### `src/audio.js` — sounds with a throat
- Horns rebuilt: soft fundamental + fifth, pitch sag on release, the
  double peep-peep of autos/scooters, air-horn chord for bus/boat, a real
  cycle-bell ding.
- The pedestrian shout is now two syllables with a wobble (“arre—bhai!”).
- Two-stroke putt-putt at low revs for auto/scooter, smoothing with speed.
- Ambient street layers: temple bell, chai-stall kettle hiss and glass,
  an auto puttering past, a cycle bell behind you — on top of the
  existing distant horns, birds and crickets.

### `src/main.js`
- Wires in the atmosphere layer and follows the sky blend's glow each
  frame (windows, lamps, bloom all fade together).
- Time-of-day button shows 🌅/☀️/🌇/🌙 and toasts “Saanj · sunset over
  the Tapi” etc.
- Surti chatter toasts while riding (કેમ છો? / લોચો ખાધો? / કાયપો છે!…),
  spoken softly every other time.
- Adaptive quality: pixel ratio eases down if frames drag on weaker
  phones and comes back when there is headroom.

### `src/ui.js`
- First visit opens at whatever time it actually is in Surat right now
  (Asia/Kolkata), instead of always morning.
- Minimap gets a north indicator.

### `src/places.js`
- Three more real spots to stamp (47 total): Sarthana Nature Park,
  Bose Aquarium (Pal), VR Surat (Dumas Road).

### `src/kites.js`
- Sky kites now stream twisting paper tails.

### `index.html`
- Help line mentions the T time-of-day key.

## Verified
- `npm run build` passes (80 modules).
- Headless Chromium (SwiftShader software rendering) screenshots: intro,
  sunset at the station, Textile Market with saree drapes, night blend —
  no page errors. Software rendering is far slower than a real GPU, so
  frame-rate numbers from that run are not meaningful; the adaptive
  quality step protects real devices.

## Suggested next improvements
- Real-device pass on a mid-range Android phone (touch controls, thermal).
- Direction boards for Vesu/Adajan/Dumas/Hazira at the big junctions.
- BRTS corridor + buses on their own lane on the ring road.
- Monsoon mode: wet roads, reflections, rain streaks (seasonal like kites).
- More recorded-feeling voice: short pre-rendered Gujarati clips for the
  greeting if TTS quality on target phones disappoints.
- Photo mode / postcard export with the share card.

## Pass 2 — mobile + daylight fix (27 Dec, late night)
- First load never opens pitch black: after dark in Surat the game opens
  at golden-hour sunset; night is one tap away.
- Night preset is a lit city, not a void: stronger moonlight/hemisphere,
  brighter fog/background, higher exposure and environment light.
- Mobile portrait HUD decluttered: compact top stack, scrollable tools
  row that fits width, smaller minimap, mission card capped, place card
  is a bottom sheet above controls, safe-area padding, smaller
  joystick/speedo/vehicle column, announce banner below the tools.
- Portrait camera pulls back so more street is visible.
- Verified by headless screenshots at 390x844 (noon, sunset, night)
  and 1280x720 night; build passes.

## Pass 3 — direction boards, BRTS, monsoon (27 Dec, overnight)
- Green direction boards at big junctions (max 2 per tile): Gujarati +
  English for Vesu, Adajan, Dumas, Athwa Lines, Textile Market, Station,
  Airport, Diamond Bourse, Pal, Udhana — arrow (straight/left/right by
  real bearing) and kilometres, on twin poles at the left kerb.
- BRTS corridor on wide roads: muted-red bus lane with white edge lines,
  plus station shelters (platform, red roof, back screen, bench, posts,
  "BRTS · બસ સ્ટેશન" sign) on footpaths.
- Monsoon mode (🌧️ button / G key): rain streaks wrapping the rider
  (950 points on touch, 1700 desktop), grey clouded sky and fog eased in
  via the sky blend, wet roads darken and shine (roughness/env change),
  Surti toast on toggle. Toggling off eases back.
- Feel: steering and lean ease in/out instead of snapping; camera gaze
  glides slightly behind the rider through turns.
- Verified: build passes; headless screenshots mobile 390x844
  (noon/sunset/night/rain/rain-night/board+BRTS) and desktop
  (noon/rain). Rain streaks strengthened after first screenshot pass;
  BRTS red muted and boards enlarged after junction screenshot.
