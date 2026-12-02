// comicStyle.js — Agora Graphic-Novel Reskin v1 (`sq-agora-reskin-v1`)
// + Agora Graphic-Novel v1 (`sq-agora-graphic-novel-v1`).
//
// GRADUATION (sq-agora-graphic-novel-v1): the graphic-novel look is
// now the Agora's permanent look, not a toggleable test. The user
// chose this direction from the reference image and wants to SEE it
// — so the Agora renders the comic treatment unconditionally, even
// with the menu toggle off. The toggle itself is NOT removed or
// broken: `isComicStyleOn` / `setComicStyleOn` still read and write
// the localStorage flag, and the "🎨 Comic style" menu button still
// flips it and updates its label — it just no longer gates the
// Agora's appearance (the look is now the shipped default). The
// room gate is Agora-only and flag-independent; the cat frames are
// always the comic set (the only consumer is CafeCat, Agora-only,
// and it falls back to vector art if a texture is missing).
//
// The flag lives in localStorage (per browser, like the
// onboarding-seen flag). The room gate lives here as a pure function
// so it is unit-testable. Every other room draws exactly as before.

export const COMIC_STYLE_KEY = 'sidequest-comic-test';
export const COMIC_STYLE_MARKER_V1 = 'sq-agora-reskin-v1';
// Agora Graphic-Novel v1 (`sq-agora-graphic-novel-v1`): the look
// graduated from a toggleable test to the Agora's default.
export const AGORA_GRAPHIC_NOVEL_MARKER = 'sq-agora-graphic-novel-v1';

function storage() {
  try {
    const ls = globalThis?.localStorage;
    return ls && typeof ls.getItem === 'function' && typeof ls.setItem === 'function' ? ls : null;
  } catch {
    return null;
  }
}

/** True when the comic-style test flag is on. Default OFF. */
export function isComicStyleOn() {
  try {
    return storage()?.getItem(COMIC_STYLE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Flip the test flag. Returns the value written. Never throws. */
export function setComicStyleOn(on) {
  const next = Boolean(on);
  try {
    storage()?.setItem(COMIC_STYLE_KEY, next ? '1' : '0');
  } catch {}
  return next;
}

/** Texture key for a cat frame: the Agora cat is always the comic
 *  set now (`sq-agora-graphic-novel-v1`) — comic frames live under
 *  '<base>-comic' (public/assets/sprites/comic/), originals
 *  untouched. The only consumer is CafeCat (Agora-only), and it
 *  falls back to vector art if a texture is missing, so always
 *  returning the comic key is safe. The flag no longer picks the
 *  key; it is retained for the menu toggle only. */
export function comicCatKey(base) {
  return `${base}-comic`;
}

/** Pure gate: the comic room art is for the Agora, period
 *  (`sq-agora-graphic-novel-v1`). The flag no longer gates it —
 *  the graphic-novel look is the Agora's default look now. */
export function isComicRoom(isAgora, comicOn) {
  return Boolean(isAgora);
}
