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

// Playable Milo in the AGORA PRACTICE ROOM — v1.2
// (`sq-human-avatar-milo-v1.2`): ONE common height, 180px, for
// BOTH the player Milo AND the barista Milo in the practice
// room, head to shoe. The painted Milo is GONE from the
// practice image (masked out of
// `agora-practice-room-v12.jpg`; see agoraPractice.js) and a
// CODE Milo NPC stands at the bar at the same 180px, using the
// same sprite, the same targetHeight and the same render path
// as the player — so the two figures match BY CONSTRUCTION,
// whatever the camera/zoom does to either of them. That is the
// fix for the v1.1 overshoot: v1.1 scaled ONLY the player,
// to 285px, from head math (painted head ~131px in the
// illustration, ~72px at the 0.55 practice scale; sprite head
// ~161/768, so 285 gave a ~60px head on paper). On screen it
// was ridiculous — screenshot `image-f346ece7.png`: the
// player's legs fill the frame and one shoe alone is as big
// as the painted Milo's head. The on-screen measurements:
//   * At 120 (screenshot `image-6fbbe6c5.png`): painted face
//     ~110 screen px wide, player face ~60 — ratio ~1.8, the
//     player about half the painted Milo.
//   * At 285 (screenshot `image-f346ece7.png`): player shoe
//     height ≈ painted head height on screen. A shoe is
//     ~52/768 of the sprite, a head ~131/854 of the picture —
//     the world math said the shoe should be ~0.35 of the
//     painted head, so the player rendered ~2.4–2.9x the size
//     the world math predicted. The exact extra factor was
//     never pinned down (avatar visual scale × camera zoom
//     applies to the avatar but not the background image, and
//     the two screenshots are different crops, so absolute
//     pixels across them do not compare) — which is exactly
//     why v1.2 stops chasing the painted figure with a bigger
//     player and instead makes BOTH figures the same code
//     sprite at the same height.
//   * 180 is the meeting point: between 120 (about half) and
//     285 (giant), 1.5x the live 120px, 38% of the 470px
//     practice-room height — a person standing at the bar,
//     head above the counter, feet on the floor, not a giant
//     and not a doll. At 180 her head is ~38px in world
//     (161/768 × 180) and her shoe ~12px; the barista's are
//     identical, because it is the same sprite at the same
//     height through the same code.
// The live Agora is NOT changed: there the Milo NPC is 120px
// and the player at 120 matches her exactly, because the live
// room is code-drawn at game scale, not a scaled illustration.
export const MILO_PLAYER_AVATAR_V12_MARKER = 'sq-human-avatar-milo-v1.2';
export const PRACTICE_MILO_COMMON_HEIGHT = 180;
export const PRACTICE_MILO_PLAYER_TARGET_HEIGHT = PRACTICE_MILO_COMMON_HEIGHT;
export const PRACTICE_MILO_NPC_HEIGHT = PRACTICE_MILO_COMMON_HEIGHT;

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
