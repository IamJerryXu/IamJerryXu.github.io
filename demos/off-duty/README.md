# Off the clock — interest section demo

Local preview: http://127.0.0.1:18743/blog/#off-duty

Published section: https://jerrysnow.me/blog/#off-duty

Linked from Playground → Goodies → Music & table tennis. Homepage markup and avatar remain unchanged.

## Behavior
- Nine songs: David Tao’s 普通朋友、爱很简单、小镇姑娘、就是爱你、二十二、天天、寂寞的季节、蝴蝶 and Bruno Mars’s Talking to the Moon. Optional Full songs mode opens official YouTube videos in a new tab; default Previews mode streams Apple’s official preview URLs. No full-song media is stored here.
- Music starts paused. Transport, seek after loading, volume, record click, playlist and official full-track links work. Loading/error/end states are visible.
- Existing Blog sound preference and recordings are reused separately from music playback.
- Over-net table-tennis match: legal serve bounces, paddle contact, table bounce, net/out/miss scoring, 11-point win-by-two. Mouse/touch/four arrow keys control the actual paddle trajectory; spin is sampled at contact, never selected from a mode button.
- Light/dark and reduced-motion support.

## Reference sources
- Existing Blog typography and colors: ../../blog/blog.css and ../../blog/fonts/wotfard-regular.woff2.
- Existing Blog short spring feedback: ../../blog/icons.js and ../../blog/link-motion.js. Active-frame spring uses stiffness 380/friction 18; paddle uses 300/16.
- Existing Blog panel reveal cadence: ../../blog/navigation.css.
- Existing Blog clouds: ../../blog/clouds/home-clouds-{front,back}.svg. Local masks retain shapes and replace variable fills with opaque mask fills.
- Sounds: ../../blog/tools.js and ../../assets/sounds/josh/SOURCES.md. Existing recording provenance applies; recordings are not represented as MIT-licensed.
- Josh reference modules examined from prior public-source cache: /tmp/joshjs/3374-d424f71bcafb5130.js module 75332 and page-6d4ff67cadd30b52.js modules 50999/36199.
- Song data and links: tracks.js, Apple iTunes Search API, Taiwan storefront. Verified official preview and artwork responses; preview lengths and chorus cue points recorded in tracks.js. Remote availability may change.

## Verification (2026-12-01)
Chrome: 1280, 390 and 360px widths, no horizontal overflow or page errors. Playback advances on actual official audio, pauses, selects another track, and seeks. Initial silence, playlist expansion, first successful rally, restart and theme switch verified. Reduced motion disables record rotation.

## Revised direction
Default song is now 普通朋友 (Apple track 905206479). Removed decorative slogans and duplicated metadata. Uses the actual Blog name mark, open main-column/aside arrangement, cloud-colored object surfaces and physical playback-key travel. Further measured reference: Josh About CSS `.bmn5fjc` uses 16px rounding, no border/shadow and hsl(202 68% 92%)/#1b2532 surfaces; `.s18vzfoa` key travels from -4px to -1px, with 200ms release. New visual rules are scoped to editorial.css. Revised 1280/390/360px playback, layout, game, theme and reduced-motion checks pass.

## Tactile controls
Player buttons now use fixed hit areas and independently moving keycaps. Play/pause morphs as two animated shapes; track-skip has a short directional gesture. Seek and volume keep their native keyboard behavior and show a value bubble while adjusting; progress follows actual audio frames without overwriting a dragged thumb. Music mute restores the last volume. Existing Blog sound preference is retained; playlist emits a single open/close voice, and interrupted presses clear. Slider/icon duplicate volume ID was corrected.

Verified actual preview playback, pressed/drag-out cancellation, one playlist sound event, mute/restore, animated play/pause, scrub stability, keyboard volume, reduced motion, and 1280/390/360px layouts.


## Trajectory-driven table tennis
Current controls: mouse hover directly moves the paddle in both axes; clicking only tosses the ball, then an actual moving paddle must strike it to serve. Touch uses drag; keyboard uses arrows and Space. Leaving, pausing or releasing clears stale motion without moving the paddle back automatically. The manual vertical range remains expanded and maps screen movement 1:1.

Top/back/side spin comes from the recent paddle trajectory and affects flight and bounce. Incoming rotation persists across a return; the current brush can offset or reinforce it. The opponent compensates imperfectly and adds its own varied brushes. The near-end catch uses bounded swept visual contact, with real serve bounces, net/out/miss scoring. This is a forgiving portfolio mini-game with assisted launch and simplified physics, not a professional simulator.

Public source inspected for concepts (independent implementation, no source transplanted):
- [Rally MouseController](https://github.com/oplosy/table-tennis/blob/cde2da564cb36ca6a66a03384f6cf7a7b2ac40e4/web/src/game/input/MouseController.ts): bounded paddle movement, recent-position velocity window, velocity/contact offset converted to stroke intent.
- [Rally paddle contact](https://github.com/oplosy/table-tennis/blob/cde2da564cb36ca6a66a03384f6cf7a7b2ac40e4/packages/core/src/paddle.ts): swept crossing against moving paddle and contact offset.
- [Rally physics](https://github.com/oplosy/table-tennis/blob/cde2da564cb36ca6a66a03384f6cf7a7b2ac40e4/packages/core/src/physics.ts): angular velocity, Magnus acceleration, spin decay and table friction.
- [CannonSmash input](https://github.com/jgbrwn/cannonsmash-web/blob/7e9055fd1f22d0ae1e4753acbe0310cb6a833f6d/src/input.ts): recent 130ms trajectory determines flick direction, power and signed spin. Unlike its release-triggered stroke, this demo samples when paddle meets ball.
- [CannonSmash physics](https://github.com/jgbrwn/cannonsmash-web/blob/7e9055fd1f22d0ae1e4753acbe0310cb6a833f6d/src/physics.ts): continuous topspin modifies vertical acceleration and forward bounce velocity.

Input: enter the court, move freely in two dimensions, and click to toss. Vertical motion is relative to the entry location; no held button is required. Touch drags are distinguished from taps; secondary touches are ignored. Pause, blur and cancellation clear motion history without repositioning the paddle.


Trajectory revision verification (2026-12-01):
- `node demos/off-duty/tests/table-tennis-engine.cjs`: up/down/left/right/mixed/ reversed strokes; speed changes; stationary and cancelled motion; 30/60/120/144fps; spin flight/bounce; legal serves, sustained rallies, misses, net/out/double-bounce and scoring.
- Browser at 1280/390px: real mouse gestures produce opposite signed top/back and left/right spin, mixed strokes combine both, neutral contact is flat. Pause, keyboard up/down, blur reset, light/dark, no overflow or page errors verified.
- Real Chrome touch events: diagonal brushing, secondary-touch rejection, dragged release without automatic next serve, missed return/scoring/reset, reduced motion, and player/AI returns verified.
- Music regression: actual preview playback, play/pause morph, seek drag retention, key press cancellation, volume/mute restore, keyboard controls and single playlist sound event all passed.


Horizontal receiving correction (2026-12-01): demo enables assisted height. Hover and horizontal touch drags only aim x; intentional held vertical brushing temporarily controls z. Automatic height changes never generate topspin. Legal near-end contacts are swept against the projected paddle face across a bounded receiving zone, replacing the single-depth instant that disagreed with visible overlap. Horizontal response is faster. Strict physics mode remains available for baseline tests.

Verified actual mouse and touch left/right swings at 1280/390px, entry from below without a stuck high paddle, zero automatic topspin, genuine misses when displaced, pause, and held upward/downward brushing with opposite spin signs. Assisted engine checks cover 30/60/120/144/240fps, late visible contacts, high/low height recovery, unbounced/distant ball exclusion and sustained rallies.


Vertical travel correction: assisted-mode manual height now spans -0.15 to 1.85 (172.4 SVG units of visible travel, formerly 66.4), with exact screen-distance mapping and faster manual following. Height assistance retains its original catch range. Releasing a held stroke schedules recovery even after the idle animation loop has stopped. Browser checks at 1280/390px verified a 100-unit mouse/touch drag yields 100-unit paddle travel, full-range endpoints, immediate reversal at a limit, and release recovery without cropping. Horizontal receiving and held topspin/backspin checks still pass.


## Current opponent and stroke behavior
- Three game-persona presets: 马龙 (fast reaction, fast movement, balanced, occasional error); 王楚钦 (default, more errors, occasional diving power shot); 许昕 (stronger spin). These are game tuning choices, not factual player ratings. Switching starts a fresh match; ordinary reset retains the choice.
- Positive screen-up stroke speed continuously increases launch speed, independently of sideways spin. Serve power has a smaller range so both required bounces stay playable. Serve spin comes from actual motion and is included in flight/bounce physics.
- Incoming spin remains on the ball. Travel-relative coordinates reverse on a return; retained rotation is combined with the new brush, so cancellation and reinforcement are possible. AI compensates imperfectly and varies its own rotation.
- The paddle is controlled by ordinary mouse movement in both axes, with no press gate or automatic repositioning on mouse release, leave or pause. Touch remains drag-based. Click/Space tosses, and an actual moving paddle must meet the falling ball to serve. Failed tosses allow retry without awarding a point.

Final verification: 1280/390px actual hover movement, click toss, idle toss miss/retry, real moving-paddle spin serve, legal own/opponent bounces, AI spinning return, toss pause, three profile switches and reset retention, real triggered dive feedback, dark/light and no overflow/page errors. Engine regression covers five frame rates, incoming-spin cancellation/reinforcement, visible flight/bounce differences, monotonic forward-speed power for serves and returns, and seeded profile trials (240 AI shots each). Music implementation remains unchanged.


## Chorus-first playback (2026-12-02)
Original studio recordings are retained. Regular Friends and I Love You now use the public Apple Music embed's official 90-second preview assets, discovered from the normal public catalog response (not by modifying or guessing media URLs). They begin at 42s and 24s within those preview clips respectively; Small Town Girl begins at 5.4s within its existing 30-second preview. Cue points were checked against local analysis of the public preview audio. Only original remote streaming URLs are shipped; no downloaded audio or transcript is stored in this demo.

Metadata loading applies each cue before playback. Pause/resume retains the current position; manually seeking backward remains possible; replay after the end returns to the chorus cue. The badge says Chorus preview, and progress/accessible duration follows each actual asset. Browser checks confirm real official-stream playback, initial silence, cue positions, pause/resume, manual rewind, replay and track switching.

## Playground integration (2026-12-02)
Music and table tennis now expand inside the Playground page. The old demo URL redirects to this section; `?standalone=1` is retained for development. `embed.js` removes the duplicate header in the embedded view, follows the parent theme, reports content height and pauses music/game when collapsed. The frame loads only when opened.

The court appears first at full content width, with a 600px desktop height limit and intact SVG proportions. Pointer coordinates use the SVG screen transform so the wider stage does not displace the paddle. The compact player follows below. Slider hints recompute on resize and remain within the rails.

Verified locally at 1440/1280/390/360px: inline navigation and legacy redirect, no horizontal overflow, dark/light theme, pointer movement, keyboard toss, real song preview playback, collapse/escape pause, playlist expansion and frame height. Existing spin, serve, pace, scoring and opponent tests pass.


## Full songs and 11-point games (2026-12-05)
- Games finish at 11 or more points with a two-point lead. Service alternates every two points until 10–10, then every point.
- Nine official full recordings, including Butterfly, are listed in tracks.js. YouTube embeds returned error 150 in browser verification, so Full songs explicitly opens the official platform instead of shipping an unavailable embedded player.
- With Auto-next enabled, the full-song action opens YouTube's temporary nine-song playlist, rotated to begin with the selected song. With it disabled, it opens the selected official video. Once opened, YouTube controls playback. Platform/network availability and its own autoplay preference apply.
- Default Previews mode retains the native player, official Apple previews, the existing chorus cues, and automatic advance (including wraparound). Auto-next can be disabled; preference is saved locally.
- Initial entry, mode changes and reopening the section remain paused. Collapsing stops the in-page preview; an independently opened YouTube tab has its own playback controls.

Verified: 11-point/deuce/service and physics regressions; full-playlist URL rotation, single-song choice, preview transport and pause tests; browser preview auto-next/on-off, section collapse pause, new-tab full nine-song playlist, and light/dark controls. Embedded full-song failure 150 was reproduced in Chrome and removed from the shipped experience.


## Extended previews (2026-12-06)
All nine tracks now use official 90-second previews returned by Apple Music’s public web-embed catalog. Seven formerly short tracks were measured with ffprobe before replacement, including Butterfly and Talking to the Moon. Existing Regular Friends and I Love You chorus cues remain; other new long excerpts begin at zero. Small Town Girl’s old cue was specific to its 30-second asset and is reset for the new excerpt. Source pages and measured durations are recorded in tracks.js. No full music or authentication material is stored in the site.

## Game sound control (2026-12-06)
The embedded court now shares the parent Blog’s sound preference and unlocked audio context. A visible Sound on/off control beside the match controls mirrors the Blog sound switch; first visits stay muted. Paddle contact, table bounce, toss and points use the existing Blog recordings with distinct rates. Pausing and leaving stop the game’s sound group. Browser verification used actual Howler play events through a real game iframe: enabled play produced feedback; disabling via the court also disabled the parent and subsequent play remained silent.

## Physical contact audio (2026-12-06)
Game collisions no longer reuse Blog menu/character pops. Paddle and table contacts use separately licensed CC0 recordings from el_boss (Freesound, padded paddle) and Aj_ (OpenGameArt, ping-pong table); original sources and edits are in assets/sounds/table-tennis/SOURCES.json. Contact strength changes gain, court position changes stereo balance, and opponent contacts are quieter. A short synthesized rubber-friction layer follows the actual stroke brush, not the incoming ball's rotation; a flat hit does not add it. Net contact uses soft noise. Tosses, misses and point announcements have no decorative sound. The existing Blog preference still controls all game audio, and pause/mute/leave stop active voices. The real sound switch, unlike automatic collision playback, may resume the shared audio context.
