// miloState.js — Milo the barista, the Agora's bartender NPC
// (Milo NPC v1, `sq-milo-npc-v1`).
//
// Pure data + helpers for Milo, so the scene, the layout and the tests
// all agree on who she is, where she stands, what she says, and what
// she serves. No Phaser here — the scene owns all rendering.
//
// Milo is the person behind the Agora coffee bar (ground floor only).
// She replaces the old patrolling "Barista" animal avatar: she stays
// at the bar, she does not wander, and she is the face of the bar's
// existing systems — talking to her IS the hello for the "Say Hello
// to the Bartender" quest, and her drink rows call the same purchases
// the bar already had (coffee via the shop's instant buy, cocoa and
// iced coffee via buyBarDrink, 2 coins each).

export const MILO_MARKER = 'sq-milo-npc-v1';

// The sprite: the full-body Milo illustration with its brown
// background removed (transparent PNG, 260x768), copied into the
// game's asset folder. The background was stripped with a
// region-growing flood fill stopped at her black outline, plus a
// keep-one-component pass that dropped the dark vignette corners —
// so the in-world figure has no brown box around it. The same file
// is her dialogue portrait (shown on a warm backdrop in the panel).
export const MILO_SPRITE_KEY = 'milo';
export const MILO_SPRITE_PATH = '/assets/sprites/milo.png';
export const MILO_SPRITE_W = 260;
export const MILO_SPRITE_H = 768;

// Where she stands: at the coffee bar on the Agora ground floor
// (1200x700, walkable boundary x 200..1100, y 200..650). The bar
// counter is at (280, 210, 600x64); she stands just south of it at
// y 300, centred on the bar — the old Barista's home spot, now
// stationary (no patrol: she is behind the bar, not wandering).
export const MILO_ROOM_ID = 'agora-houston';
export const MILO_POSITION = { x: 580, y: 300 };

// In-world size: a person among chibi animals — clearly taller than
// the ~56px chibis, still small enough to stand at the bar. Width
// follows the sprite's aspect (260/768). Walls image v2.1
// (`sq-agora-walls-image-v2.1`): 96 -> 120 — at 96 her head top
// was y204, a 4px sliver under the north wall panel (bottom y200),
// so at the user's Ultra zoom she read as a name label with
// almost no figure under it (screenshot `image-830fb287.png`).
// At 120 her head top is y180, in front of the panel's
// transparent Milo mask, against the wall above the counter —
// like the reference, where her head and shoulders are the part
// of her you see over the bar. Feet stay at (580, 300); only
// the display size changes, and the click radius below uses
// MILO_DISPLAY_HEIGHT, so it scales with her.
export const AGORA_WALLS_IMAGE_V21_MARKER = 'sq-agora-walls-image-v2.1';
export const MILO_DISPLAY_HEIGHT = 120;
export const MILO_DISPLAY_WIDTH = Math.round(
  (MILO_DISPLAY_HEIGHT * MILO_SPRITE_W) / MILO_SPRITE_H,
);

// Playable human avatar (`sq-human-avatar-milo-v1`): Milo as a
// PLAYER avatar uses this same sprite at this same height — the
// yardstick is the NPC above, not the chibis: display height 120
// in every room (MiloAvatar.js passes this as its targetHeight).
export const MILO_PLAYER_AVATAR_MARKER = 'sq-human-avatar-milo-v1';
export const MILO_PLAYER_AVATAR_TARGET_HEIGHT = MILO_DISPLAY_HEIGHT;

// Playable Milo in the AGORA PRACTICE ROOM — v1.3
// (`sq-human-avatar-milo-v1.3`): REVERT of v1.2. v1.2 masked the
// painted Milo OUT of the practice image and put a code Milo NPC
// at the bar at 180px — the user corrected that: the original
// painted barista stays behind the bar, and a code sprite there
// is a cut-out that does not sit in the bar environment (it
// floats in front of the counter instead of being part of it).
// So the painted Milo is back (original image), no code NPC
// spawns at the practice bar, and ONLY the player is sized —
// to match the PAINTED barista, in her environment, by the parts
// of her that are actually visible above the counter: her HEAD
// size and her torso/apron size relative to the bar.
//
// MEASUREMENTS (all from the reference illustration
// `image-c3522aeb.png`, 1280x854, and the sprite
// `public/assets/sprites/milo.png`, 260x768 — pixel scans, not
// eyeballed):
//   * Painted Milo head: beanie top ~y130 (teal starts y135,
//     outline ~y130) to chin ~y238 (face skin continuous
//     y180–235, gone by y240) = PAINTED_MILO_HEAD_PX (108).
//     Visual-grounding gave 95–122 for the same span; the pixel
//     scan (108) sits in the middle of that range.
//   * Painted Milo at the bar: counter top at her x (~620) is
//     ~y310 (bright tile starts y310); her shoulders/neck sit
//     ~y245–260, so her shoulders are only ~28–36px above the
//     counter in the illustration — she stands on the BACK
//     floor, her feet hidden behind the bar at ~y330.
//   * Sprite head: beanie top y14 (opaque bbox top) to chin
//     ~y197 (face skin ends y195, none at y200) = 183px of the
//     768px frame; opaque figure 751px (bbox y14–765).
//   * Practice scale 0.55: painted head in the room is
//     108 × 0.55 = 59.4 world px. Player figure height for the
//     same head = 59.4 / (183/751) = 243.7 → 244px.
// WHY v1.1's 285 was wrong: it used sprite head 161 (chin
// guessed at y175 — the face actually runs to ~y197), so the
// figure came out 277–285. And 285's on-screen giant look was
// not just the head math: at Ultra zoom the avatar ALSO gets a
// 1.3x visual scale the painted background never gets (see the
// zoom note below), so the player rendered ~1.5x the painted
// head, and a 285px figure is taller than the whole Ultra
// visible slice (~280 world px in a 470px room) — legs filling
// the frame, screenshot `image-f346ece7.png`.
// WHY 120 was wrong: player head 120 × 183/751 = 29px world,
// about half the painted 59px — screenshot `image-6fbbe6c5.png`.
// HONEST LIMITS (state them, don't hide them): head size is the
// yardstick that CAN match. Two things cannot also match, and
// that is the illustration's perspective, not a size error:
//   (a) torso: painted torso chin→counter is ~77px in the
//       illustration (42 world) — foreshortened, she leans over
//       the bar; the sprite's torso (chin→waist ~203 frame px,
//       0.27 of the figure) is ~66 world at 244px, ~1.6x.
//   (b) shoulders above the counter: painted shoulders sit
//       ~28–36px above the counter because she stands on the
//       BACK floor; a player standing on the FRONT floor at
//       244px has shoulders ~108–136 world above the counter.
//       Matching head size and shoulder height at once would
//       need the player to stand on the back floor too —
//       behind the bar, where players cannot go.
// The live Agora is NOT changed: there the Milo NPC is 120px
// and the player at 120 matches her exactly, because the live
// room is code-drawn at game scale, not a scaled illustration.
export const MILO_PLAYER_AVATAR_V13_MARKER = 'sq-human-avatar-milo-v1.3';
// Painted Milo head, illustration px (beanie top ~y130 → chin ~y238).
export const PAINTED_MILO_HEAD_PX = 108;
// Counter top at the painted Milo's x (~620), illustration px.
export const PAINTED_MILO_COUNTER_TOP_PX = 310;
// Sprite head, frame px (beanie top y14 → chin ~y197).
export const MILO_SPRITE_HEAD_PX = 183;
// Opaque figure height of the sprite, frame px (bbox y14–765).
export const MILO_SPRITE_FIGURE_PX = 751;
// Head-matched player height in the practice room: painted head
// 108 × 0.55 practice scale = 59.4 world px; figure height for
// that head = 59.4 / (183/751) = 243.7 → 244.
export const PRACTICE_MILO_PLAYER_TARGET_HEIGHT = Math.round(
  (PAINTED_MILO_HEAD_PX * 0.55) / (MILO_SPRITE_HEAD_PX / MILO_SPRITE_FIGURE_PX),
);

// ZOOM — why the match holds at every zoom now, not just default
// follow (v1.3, `sq-human-avatar-milo-v1.3`): the camera zoom
// applies to the whole scene, avatar and background alike, so it
// can never break a world-size match. The CAMERA-MODE avatar
// visual scale CAN: _applyAvatarVisualScale sets the player and
// remote avatars' container scale to 1.3 at Ultra, 1.18 at close,
// 1.3 at wide and 1.42 at overview (VillageScene.js) — the
// painted background gets none of that, so at Ultra a
// head-matched player rendered 1.3x the painted head. In the
// practice room's ground floor, Milo player avatars get visual
// scale 1 (see _avatarVisualScaleFor in VillageScene.js), so
// on-screen size is world × camera zoom for both figures at
// every zoom. At default follow the base scale is already 1.0,
// so the match was exact there even before this fix — the
// screenshots were all taken at Ultra, which is why the match
// kept looking wrong on screen while the world math said it
// was right. Verified at default follow first; Ultra now
// matches too, by the scale rule, not by a different size.
export const PRACTICE_MILO_VISUAL_SCALE = 1;

// Interaction radii (px), matching the bartender's: click her within
// MILO_CLICK_RADIUS of her centre, talk to her (E) within
// MILO_TALK_RADIUS, and the panel follows her while you stay within
// MILO_PANEL_WALKOFF.
export const MILO_CLICK_RADIUS = 60;
export const MILO_TALK_RADIUS = 150;
export const MILO_ORDER_RADIUS = 170;
export const MILO_PANEL_TIMEOUT_MS = 25000;
export const MILO_PANEL_WALKOFF = 200;

// Her lines — warm, welcoming, a little playful. Shown one at a time
// as the greeting in her dialogue panel, rotating each time you open
// it. (The AI chat replies come from the server's generic Agora
// persona; these canned lines are her voice in the panel itself.)
export const MILO_LINES = [
  "Hey, welcome to the Agora! What can I get you?",
  "Pull up a chair — the coffee's hot and the cat's asleep, so it's quiet.",
  "Gingerbread latte's the special today. Just saying.",
  "You look like you could use a coffee. Or cocoa. I don't judge.",
  "The jukebox is all yours, but the coffee's mine to make.",
];

// What she serves — the bar's existing drinks, same prices as the
// bar already had (2 coins each, BAR_DRINK_COST in CoinWallet.js).
// 'coffee' goes through the shop's instant buy (puzzle coffee roll
// and buzz included); 'cocoa' and 'iced-coffee' go through
// buyBarDrink (temperature effect included).
export const MILO_DRINKS = [
  { id: 'coffee', label: '☕ Coffee', price: 2 },
  { id: 'cocoa', label: '🍫 Hot cocoa', price: 2 },
  { id: 'iced-coffee', label: '🧊 Iced coffee', price: 2 },
];

export const MILO_BROKE_LINE =
  "Looks like you're a little short — it's 2 coins a cup.";
export const MILO_BYE_LABEL = '👋 Just saying hi';

/** The greeting for this open of her panel — rotates through her lines. */
export function miloGreeting(index) {
  const i = Number.isFinite(index) ? Math.abs(Math.floor(index)) : 0;
  return MILO_LINES[i % MILO_LINES.length];
}

// Milo Sit v1 (`sq-milo-sit-v1`): Milo SITTING — cross-legged on
// the floor, chin on her hand, same outfit (teal beanie, red hair,
// glasses, yellow hoodie, brown MILO apron, green pants, brown/white
// sneakers). One front-facing SIT pose only — no back/side sit poses
// exist, so every seat shows this front pose (a stated v1 limit).
//
// The sprite: the sitting illustration with its dark background
// removed (transparent PNG, 690x1131), cut out the same way as the
// standing sprite — a region-growing flood fill from the borders,
// stopped at her black outline, plus a keep-largest-component pass
// — but with a TIGHT tolerance (4, not 24): the background here is
// near-black with a brown glow, and tolerance 24 walked straight
// through the soft anti-aliased edges into the flat-shaded green
// pants and ate half of them. Tolerance 4 still follows the smooth
// glow gradient (max step 4) and stops at the outline. A 1-2px warm
// fringe survives on the hair edge — sub-pixel at game scale.
//
// SIZING — Furniture Human Scale v1
// (`sq-furniture-human-scale-v1`): the furniture is human-scale
// now, so the sit pose goes back to HEAD-MATCHING the standing
// sprite — the v1 sizing v1.1 replaced. The user called it out
// himself: when Milo sits, her head shrinks, and a seated
// person gets SHORTER because the legs fold — the head does NOT
// shrink. v1.1 shrank the whole figure (80px live, head 22px
// vs 28.6px standing) to fit a 60px couch built for ~52px
// chibis; that reads as shrinking, i.e. a glitch. The fix is
// the furniture, not the avatar: the live couches are 220x100
// now (layouts/agora.js), so a head-matched sitter fits them
// with her head ~38px above the back — the same fit v1.1 had,
// but at the right head size.
//
// PRACTICE FURNITURE HUMAN SCALE v1
// (`sq-practice-furniture-human-scale-v1`): the practice room
// gets the same fix now. Its furniture was PAINTED in the
// reference image (107px couch) and could not grow — so
// practice kept the couch-fit 110 (head 30px vs 58.1px
// standing). The painted couches are covered by LARGER
// code-drawn couches now (RoomLayout's practice branch draws
// them over the picture, in the reference style — teal with
// the star pillow + plaid blanket, mustard chair — bigger
// than the painted ones in every direction, so no painted
// couch peeks out and no mask is needed): teal 212x162,
// mustard 212x176 (layouts/agoraPractice.js). The practice
// sit sizes go head-matched too — 212 couch, 242 chair —
// the same head (58.1px) sitting and standing. The band the
// west wall allows (door bottom y198 to floor edge y457)
// caps the growth: the teal couch grows 107 -> 162 (+51%,
// not the live +67%) and the mustard 116 -> 176 (+52%),
// and the two code couches overlap in screen space (the
// mustard chair in front of the teal couch, like the
// painting) — so a seated Milo on the teal couch draws over
// the mustard chair's back, the same draw-over the room
// already does for every painted object. Her head is fully
// above the back and her feet are on the floor either way.
//
// THE HEAD MATH (measured from the cut-outs, all frame px):
//   * Standing sprite (milo.png, 260x768): head = beanie top
//     ~y14 to chin ~y197 = 183px, i.e. 183/768 of the frame.
//     At 120px display the head is 28.6px; at 244px (practice)
//     it is 58.1px.
//   * Couch sit sprite (milo-sit.png, 690x1131): head =
//     beanie top ~y10 to chin ~y320 = 310px, i.e. 310/1131 of
//     the frame. For the same 28.6px head live: 28.6 x 1131 /
//     310 = 104px. Practice: 58.1 x 1131 / 310 = 212px.
//   * Chair sit sprite (milo-sit-chair.png, 520x1233): head =
//     beanie top ~y4 to chin ~y300 = 296px, i.e. 296/1233 of
//     the frame. For the same 28.6px head live: 28.6 x 1233 /
//     296 = 119px. Practice: 58.1 x 1233 / 296 = 242px.
//   The seated figure IS shorter overall than standing — 104px
//   vs 120px live on the couch, 119px in a chair (212px vs
//   244px practice on the couch, 242px in a chair) — but only
//   because the legs are folded, not because the head shrank:
//   the head is 28.6px sitting and standing live, 58.1px
//   sitting and standing in the practice room. The old v1
//   sizes (104 live couch) were right for the head and wrong
//   for the furniture; now the furniture matches them.
//   Live: couch 104px, chair 119px — head 28.6px both.
//   Practice: couch 212px, chair 242px — head 58.1px both.
export const MILO_SIT_MARKER = 'sq-milo-sit-v1';
export const MILO_SIT_V11_MARKER = 'sq-milo-sit-v1.1';
// Furniture Human Scale v1 (`sq-furniture-human-scale-v1`):
// the live couches/tables grew to human scale, so the sit
// poses go back to head-matching the standing sprite.
export const FURNITURE_HUMAN_SCALE_MARKER = 'sq-furniture-human-scale-v1';
export const MILO_SIT_SPRITE_KEY = 'milo-sit';
export const MILO_SIT_SPRITE_PATH = '/assets/sprites/milo-sit.png';
export const MILO_SIT_SPRITE_W = 690;
export const MILO_SIT_SPRITE_H = 1131;
// Sit head, frame px (beanie top ~y10 -> chin ~y320, measured from
// the cut-out — the face close-up, not the skin scan: her hand
// under the chin makes the skin run continue past the chin).
export const MILO_SIT_HEAD_PX = 310;
// Opaque figure height of the sit sprite, frame px (bbox y4..1126).
export const MILO_SIT_FIGURE_PX = 1123;

// Practice Furniture Human Scale v1
// (`sq-practice-furniture-human-scale-v1`): the practice
// room's couches grew too (code-drawn over the painted ones),
// so the practice sit poses go head-matched like the live
// ones — see the SIZING note above.
export const PRACTICE_FURNITURE_HUMAN_SCALE_MARKER = 'sq-practice-furniture-human-scale-v1';

// Couch heights the sit sizes are fitted to (zone heights
// from the layouts above): live Agora couch 100 (Furniture
// Human Scale v1, `sq-furniture-human-scale-v1` — was 60),
// practice couch 162 (code-drawn art height, Practice
// Furniture Human Scale v1 — was 107 painted).
export const MILO_SIT_LIVE_COUCH_H = 100;
export const MILO_SIT_PRACTICE_COUCH_H = 162;
// Mustard chair art height in the practice room (code-drawn,
// Practice Furniture Human Scale v1 — was 116 painted).
export const MILO_SIT_PRACTICE_CHAIR_H = 176;
// Seated display heights — head-matched to standing live
// (Furniture Human Scale v1) AND in the practice room now
// (Practice Furniture Human Scale v1): live 104 / 119,
// practice 212 / 242.
export const MILO_SIT_DISPLAY_HEIGHT_LIVE = 104;
export const MILO_SIT_DISPLAY_HEIGHT_PRACTICE = 212;
// Where the seat line sits in the sprite: in the cross-legged
// pose her butt/seat contact is ~85% down the figure (pants
// bottom ~y950 of the 1123px figure; the shoes below it are
// tucked at the floor). So when seated, the sprite's bottom
// (her feet) hangs this fraction of the sit height BELOW the
// seat point — her butt lands on the seat, her feet on the
// floor in front of the couch front, instead of the whole
// figure perching on top of the seat.
export const MILO_SIT_FOOT_DROP_FRACTION = 0.15;

/** Display height for the seated pose — head-matched to
 *  standing live (Furniture Human Scale v1,
 *  `sq-furniture-human-scale-v1`) AND in the practice room
 *  now (Practice Furniture Human Scale v1,
 *  `sq-practice-furniture-human-scale-v1` — the practice
 *  couches grew to code-drawn 212x162 / 212x176, so the
 *  head-matched 212px sitter fits them). The practice room's
 *  standing height is 244, so a 244 targetHeight means the
 *  practice size; anything else is the live size. */
export function miloSitDisplayHeight(targetHeight) {
  const standing = Number(targetHeight) || MILO_DISPLAY_HEIGHT;
  return standing === PRACTICE_MILO_PLAYER_TARGET_HEIGHT
    ? MILO_SIT_DISPLAY_HEIGHT_PRACTICE
    : MILO_SIT_DISPLAY_HEIGHT_LIVE;
}

/** How far below the seat point the seated sprite's feet hang
 *  (so her butt lands on the seat, not the whole figure on top
 *  of it): 15% of the sit height — 16px live, 32px practice. */
export function miloSitFootDrop(sitHeight) {
  return Math.round(MILO_SIT_FOOT_DROP_FRACTION * (Number(sitHeight) || 0));
}

// Milo Sit v1.2 (`sq-milo-sit-v1.2`): Milo SITTING IN A CHAIR — a
// DIFFERENT pose for chairs/tables. The cross-legged couch pose
// is a floor sit: on a couch it reads as lounging (screenshot
// `image-4282bae3.png` — it works great, DO NOT CHANGE it), but
// at a table it reads as sitting on the floor NEXT to the chair
// (screenshot `image-4bc0a451.png` — legs crossed in front of
// her, the painted chair behind her, the table to her side).
// The user supplied new art for this: Milo sitting upright in a
// chair, front view, legs down in front of her, feet on the
// floor, knees bent, hands resting on her lap
// (`image-c959c9e6.png`, 1024x1536, plain black background).
// It is cut out the same way as the couch pose (flood fill,
// tolerance 4 — tolerance 24 ate the green pants last time)
// and saved as a SEPARATE asset: the couch pose stays the
// cross-legged one at every couch, the chair pose is used ONLY
// at table seats.
//
// SIZING — Furniture Human Scale v1
// (`sq-furniture-human-scale-v1`): like the couch pose, the
// chair pose is head-matched to standing live now — the same
// head (28.6px) sitting and standing, at 119px live (chair
// head 296/1233 of the frame: 28.6 x 1233 / 296 = 119px).
// Practice Furniture Human Scale v1
// (`sq-practice-furniture-human-scale-v1`): practice is
// head-matched now too, at 242px (58.1 x 1233 / 296 — the
// same 58.1px head as standing at 244). The chair pose is the
// SAME head scale as the couch pose — she is the same person
// sitting down, in both.
// PLACEMENT — same rule as the couch pose: the feet hang 15% of
// the sit height below the seat point (18px live, 36px
// practice), so her knees land just north of the seat point and
// her feet just south of it, on the floor. The practice table
// seats moved onto the painted chairs to go with it (seats.js):
// the old east-side seat put her on the sleeping cat.
export const MILO_SIT_CHAIR_MARKER = 'sq-milo-sit-v1.2';
export const MILO_SIT_CHAIR_SPRITE_KEY = 'milo-sit-chair';
export const MILO_SIT_CHAIR_SPRITE_PATH = '/assets/sprites/milo-sit-chair.png';
export const MILO_SIT_CHAIR_SPRITE_W = 520;
export const MILO_SIT_CHAIR_SPRITE_H = 1233;
// Chair head, frame px (beanie top y4 -> chin ~y300; the
// face-band skin scan runs to ~y410 because the neck/chest V
// below the chin is skin too, so the chin is read off the
// preview, not the scan).
export const MILO_SIT_CHAIR_HEAD_PX = 296;
// Opaque figure height of the chair sprite, frame px (bbox y4..1228).
export const MILO_SIT_CHAIR_FIGURE_PX = 1225;
// Seated display heights for the chair pose — head-matched
// live (119) and in the practice room now (242, Practice
// Furniture Human Scale v1).
export const MILO_SIT_CHAIR_DISPLAY_HEIGHT_LIVE = 119;
export const MILO_SIT_CHAIR_DISPLAY_HEIGHT_PRACTICE = 242;
// Same 15% foot-drop rule as the couch pose.
export const MILO_SIT_CHAIR_FOOT_DROP_FRACTION = 0.15;

/** Display height for the chair pose — same seated scale as the couch pose. */
export function miloSitChairDisplayHeight(targetHeight) {
  const standing = Number(targetHeight) || MILO_DISPLAY_HEIGHT;
  return standing === PRACTICE_MILO_PLAYER_TARGET_HEIGHT
    ? MILO_SIT_CHAIR_DISPLAY_HEIGHT_PRACTICE
    : MILO_SIT_CHAIR_DISPLAY_HEIGHT_LIVE;
}

/** Foot drop for the chair pose — 15% of the chair display height. */
export function miloSitChairFootDrop(sitHeight) {
  return Math.round(MILO_SIT_CHAIR_FOOT_DROP_FRACTION * (Number(sitHeight) || 0));
}

/** Display height for whichever sit pose `kind` is — 'chair' for
 *  table seats, anything else (couch seats) for the cross-legged pose. */
export function miloSitPoseDisplayHeight(targetHeight, kind) {
  return kind === 'chair'
    ? miloSitChairDisplayHeight(targetHeight)
    : miloSitDisplayHeight(targetHeight);
}

/** Foot drop for whichever sit pose `kind` is. */
export function miloSitPoseFootDrop(sitHeight, kind) {
  return kind === 'chair'
    ? miloSitChairFootDrop(sitHeight)
    : miloSitFootDrop(sitHeight);
}

/** True when this static-NPC entry is Milo (by name). */
export function isMiloNpc(npc) {
  return Boolean(npc && npc.name === 'Milo');
}

/** True when this layout employee zone is Milo (label + sprite key). */
export function isMiloZone(zone) {
  return Boolean(
    zone && zone.type === 'employee' && zone.label === 'Milo' && zone.sprite === MILO_SPRITE_KEY,
  );
}
