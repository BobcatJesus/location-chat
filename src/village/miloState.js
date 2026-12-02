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
// In the Agora Practice Room the painted Milo reads ~118px tall
// (215px visible in the illustration × 0.55 scale), so the player
// figure (opaque figure 751/768 of the frame → ~117px at display
// height 120) matches her within ~1px — the same person, the
// same height, not taller, not shorter. The NPC's own figure is
// the same 751/768 × 120 ≈ 117px, so player and NPC figures are
// identical heights wherever they stand.
export const MILO_PLAYER_AVATAR_MARKER = 'sq-human-avatar-milo-v1';
export const MILO_PLAYER_AVATAR_TARGET_HEIGHT = MILO_DISPLAY_HEIGHT;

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
