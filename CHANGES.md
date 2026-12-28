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

## Pass 4 — traffic life, stamp juice, rain & market sound (28 Dec, overnight)
- Traffic variety: per-vehicle paint tints (scooters/cars/bicycles in
  pastel variants, autos stay green-yellow-ish, walkers get clothing
  tints) via cloned body material — no extra models.
- Honk and the street answers: pressing horn (H / horn button) makes
  nearby riders peep back staggered, walkers hop aside.
- Food-passport stamp slam: new stamp slams onto screen like ink on
  paper (rotated pink seal, dish + Gujarati + count), confetti rain at
  6 / 12 / 21 stamps. Pointer-events none, HUD untouched.
- Steam curling off food spots (locho tawas, chai kettles): soft
  points rising and drifting at every dish place, brighter at night,
  only simulated near the rider.
- Monsoon sound: rain hiss loop with gust swells + patter bursts,
  eased in/out with the rain toggle.
- Textile Market ambience: crowd murmur bed that grows as you approach,
  vendor call-outs and cloth-snap sounds in the lanes.
- Verified: build passes; headless screenshots mobile 390x844
  (noon locho, golden textile, night clock, stamp slam) and desktop
  1280x720 noon textile; no page errors. Night/golden blends look
  mid-transition under SwiftShader's slow frames — real devices blend
  in ~2.6s as before.

## Pass 5 — landmarks, first-ride hints, perf tiers, neon night (28 Dec, overnight)
- Clock Tower: big readable clock faces on all four sides (canvas texture,
  numerals + ticks), hands set to actual Surat time, warm beacon on top.
- Surat Castle: floodlit bastions (beacons + soft uplight cones after
  dark) and a "સુરતનો કિલ્લો · Surat Castle" board over the gate.
- Cable-stayed Bridge: stay cables fanning from both pylon legs to the
  deck edges, red tip beacons, deck edge lights after dark.
- Diamond Bourse: ring of light around the plaza after dark.
- First-ride hints: one small chip at a time for the first minute
  (joystick/WASD → yellow arrow → horn → stamp), advances on the action
  itself, skippable with ✕, shown once ever (localStorage).
- Mission edge pointer: when the target is off-screen, a compact chip
  clamps to the screen edge with a rotated arrow, place name and
  distance (m/km); hides when the target is in view.
- Performance tiers (0 full / 1 balanced / 2 saver) with hysteresis on
  frame cost: pixel ratio, shadow-map size (2048/1024/512), bloom
  (tier 0 only) and particle draw-ranges (motes/steam/rain, birds and
  clouds off at saver) scale together. Weak phones (≤4 cores or ≤4 GB)
  start at balanced.
- Night life: facade families light differently (homes patchy, glass
  cooler, shops brightest); shared sign materials (banners, BRTS,
  venue boards, clock face, castle board) get a neon boost after dark.
- Verified: build passes; headless screenshots mobile 390x844 (noon
  clock, golden castle, night bridge, hint chip, edge chip) and desktop
  1280x720 night. Edge-chip show/hide verified in DOM (mission forced);
  chip visual verified with the render loop paused, since the camera
  swing kept bringing the target back on-screen. Night blends still
  read mid-transition under SwiftShader's slow frames.

## Pass 6 — QA, share, loading, tap targets (28 Dec, overnight)
- Full headless playthrough QA (390x844): load → intro → arrival skip →
  ride → vehicle switch → all 4 times of day → monsoon on/off → mission
  skip → places → play menu → passport → share download → horn/U-turn/
  reset/sound. No HUD overlaps; only console noise is /api/* 404s in
  local preview (Vercel functions, expected) and a THREE.Sky deprecation.
- Bug found & fixed: unknown saved vibe crashed mission start
  (`VIBES[vibe].trail`); now falls back to history trail.
- Loading screen: gradient progress bar with real model-load %, rotating
  Surti tips (honk back, passport stamps, monsoon, kites, diamonds…),
  friendlier error line.
- Share: caption now carries points, spots stamped, dishes tasted and
  crashes; desktop download also copies the caption to clipboard.
  OG/Twitter meta completed (og:url, site_name, locale, twitter title/
  description).
- Mobile tap targets: tools/switch/moves/horn ≥40-48px, close/skip
  buttons ≥34-38px; tools row trimmed to 8 buttons that fit 390px
  (chat/connect/coffee remain on intro + nudges). Small-text contrast up.
- Chai-break heal: buying food with damage >25 fully repairs, with toast.
- Uncle Goons (Treat Food Mall, Piplod) added to favourites — 48 spots.
- Verified: build passes; screenshots mobile loading/start/ride/car/
  4 times/rain/places/play-menu/passport/share-card + desktop intro.
  Night frame still reads mid-blend under SwiftShader slow frames.

## Pass 7 (28 Dec): Mumbai Auto identity
Locality line (અડાજણ પશ્ચિમ · Adajan West), big સુરત Gujarati title over SURAT,
GJ 05 number plate on intro + HUD mini-plate + actual plate mesh on auto/scooter/car,
quieter glass HUD, pill enter button.

## Pass 8+9 (28 Dec)
- WebView guard: postMessage/Java-object errors swallowed; in-app browsers get open-in-browser hint.
- HUD declutter: chrome fades at speed, speedo arc, quieter panels; camera gaze leads into turns/ahead at speed.
- Headlight cone + tail glow after dark, scooter/auto exhaust puffs, near-miss +25 bonus, HUD road scan throttled.

## Pass 10 (28 Dec): Uttarayan mode + fixes
- HEADLINE: 🪁 Uttarayan mode (tools button / K key): sky fills with 120 kites
  (was 36), sunset over Tapi, camera tilts skyward, festive banner with
  ⚔️ Kite fight shortcut into the existing kite-fight mini-game, toast
  prompts 📸 share shot. Toggle off restores normal sky.
- Mobile help-text media gap fixed: keyboard help hidden on any phone
  width/pointer (was coarse-pointer only, overlapped controls).
- Headlights verified visually (cone + new warm light pool on road);
  brake light brightens when braking, even in daylight.
- Near-miss chain combo x2/x3/x4 (50/75/100 pts).
- Perf: vehicle lights cached, no per-frame rig traverse.
- prefers-reduced-motion respected for slam/confetti/boom.
