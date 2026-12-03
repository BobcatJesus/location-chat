// chibiSit.test.js — SITTING for the eight chibi avatars
// (Chibi Sit v1.1, `sq-chibi-sit-v1.1`).
//
// The user asked: "Let the CHIBI avatars sit on seats too —
// jump up on them cutely. One on the couch, one on the
// chairs." The v1 answer, no new art needed:
//
// * POSE: a seated chibi reuses its normal standing sprite,
//   PERCHED at FULL standing size — no squash (v1.1: v1
//   squashed to 72% and the user said there was no need, they
//   already fit the furniture at full size). Feet dangle just
//   below the seat point. No per-model sit art exists; the
//   full-size sprite IS the pose. A proper sit pose (tucked
//   legs, tail curled, ears down) would need new art — stated
//   here, not blocking.
// * HOP: sitting reads as a little jump up onto the seat —
//   the sprite bounces 12px up and back down over ~260ms
//   (130ms each way) when the sit starts. Snappy, not a float.
// * SIZE: no shrink (v1.1) — seated height IS the standing
//   height: 64px for the 64px Bunny/OG, 40px for the 40px
//   Wisp/Gator. Chibis already fit the furniture at full size.
// * SEATS: the same 10 seats as Milo — both couches AND the
//   tables/chairs, in the live Agora and the practice room.
//   Same flow: walk up, "Sit [E]" prompt, E or click/tap the
//   seat to sit, E / click / walk key to stand.
// * MULTIPLAYER: the same `sitting` flag Milo uses (server
//   relay untouched — it never was Milo-specific), so other
//   players see a seated chibi perch (and hop).
// * MILO UNCHANGED: her sit art, her sizes, her poses, her
//   flow — the scene branches Milo vs chibi sizing in
//   _sitDown, and MiloAvatar never touches the chibi code.
//
// What is covered, and how:
// * The sizing math (pure functions in chibiSit.js), per model.
// * The fit against the real couch/chair geometry (live +
//   practice): head near the couch back, feet on the floor.
// * The base avatar pose swap, squash, hop, label and face
//   height — by the repo's established pattern for scene
//   behaviour (source-pattern checks, as in miloSit.test.js).
// * The scene wiring: the gate is gone, _sitDown branches,
//   the prompt shows, stand-up paths work, the broadcast is
//   the same flag, remotes perch too.
// * Milo sitting unchanged, and the west-door exit still works.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  CHIBI_SIT_MARKER,
  CHIBI_SIT_SQUASH_Y,
  CHIBI_SIT_WIDEN_X,
  CHIBI_SIT_FOOT_DROP_FRACTION,
  CHIBI_SIT_HOP_HEIGHT,
  CHIBI_SIT_HOP_MS,
  chibiSitDisplayHeight,
  chibiSitFootDrop,
} from '../src/game/entities/chibiSit.js';
import {
  MILO_SIT_MARKER,
  miloSitDisplayHeight,
  miloSitPoseDisplayHeight,
} from '../src/village/miloState.js';
import {
  MILO_SIT_MARKER as SEATS_MARKER,
  seatsForRoom,
  nearestSeat,
} from '../src/village/seats.js';
import { agora } from '../src/village/layouts/agora.js';
import {
  agoraPractice,
  PRACTICE_WEST_DOOR_EXIT,
  PRACTICE_ROOM_W,
  PRACTICE_ROOM_H,
  PRACTICE_COUCH_TEAL,
} from '../src/village/layouts/agoraPractice.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = (...parts) => readFileSync(join(HERE, '..', 'src', ...parts), 'utf8');
const SERVER = (...parts) => readFileSync(join(HERE, '..', 'server', ...parts), 'utf8');

// Standing target heights, read off each avatar class — the
// single source of truth for how tall each chibi stands.
const CHIBI_STANDING_HEIGHTS = {
  og: 64, bunny: 64, bat: 51, turtle: 43, snake: 43, sheep: 43, wisp: 40, gator: 40,
};
const CHIBI_CLASS_FILES = {
  og: 'OgDemonAvatar.js', bunny: 'ModularAvatar.js', bat: 'BatAvatar.js',
  turtle: 'TurtleAvatar.js', snake: 'SnakeAvatar.js', sheep: 'SheepAvatar.js',
  wisp: 'WispAvatar.js', gator: 'GatorAvatar.js',
};

describe('chibi sit sizing: full standing size, no squash', () => {
  it('has the marker and the no-shrink constants', () => {
    expect(CHIBI_SIT_MARKER).toBe('sq-chibi-sit-v1.1');
    // v1.1: no squash, no widen — seated size is the standing
    // size. The constants stay at 1 so the scale call in
    // SpriteAvatarBase keeps working unchanged.
    expect(CHIBI_SIT_SQUASH_Y).toBe(1);
    expect(CHIBI_SIT_WIDEN_X).toBe(1);
    // Feet dangle 12% of the sit height below the seat point.
    expect(CHIBI_SIT_FOOT_DROP_FRACTION).toBe(0.12);
    // The hop: 12px up and back, 130ms each way (~260ms total).
    expect(CHIBI_SIT_HOP_HEIGHT).toBe(12);
    expect(CHIBI_SIT_HOP_MS).toBe(130);
  });

  it('every chibi model has the standing height the sit math uses', () => {
    // Cross-check the table above against the avatar classes
    // themselves, so a height change in a class breaks this
    // test instead of silently mis-sizing a seated chibi.
    for (const [model, height] of Object.entries(CHIBI_STANDING_HEIGHTS)) {
      const src = SRC('game', 'entities', CHIBI_CLASS_FILES[model]);
      expect(src).toContain(`targetHeight: ${height},`);
    }
    expect(Object.keys(CHIBI_STANDING_HEIGHTS)).toHaveLength(8);
  });

  it('seated height IS the standing height: 64 tallest, 40 smallest — no shrink', () => {
    expect(chibiSitDisplayHeight(64)).toBe(64); // OG Demon, Bunny
    expect(chibiSitDisplayHeight(51)).toBe(51); // Bat
    expect(chibiSitDisplayHeight(43)).toBe(43); // Turtle, Snake, Sheep
    expect(chibiSitDisplayHeight(40)).toBe(40); // Wisp, Gator
    expect(chibiSitDisplayHeight(0)).toBe(0);
    // Seated equals standing for every model — the v1 shrink
    // is gone. Still never scaled UP.
    for (const h of Object.values(CHIBI_STANDING_HEIGHTS)) {
      const sit = chibiSitDisplayHeight(h);
      expect(sit).toBe(h);
    }
  });

  it('feet dangle 12% of the sit height below the seat point: 5-8px at full size', () => {
    expect(chibiSitFootDrop(64)).toBe(8);
    expect(chibiSitFootDrop(51)).toBe(6);
    expect(chibiSitFootDrop(43)).toBe(5);
    expect(chibiSitFootDrop(40)).toBe(5);
    expect(chibiSitFootDrop(0)).toBe(0);
  });
});

describe('chibi sit fit: on the couch, in both rooms', () => {
  it('fits the live couch: head at the couch back, feet on the floor in front', () => {
    // Live couch zone (230,330,220x100): back top y330, seat
    // centre y380, bottom y430. Head top = seat + drop - sit
    // height; feet = seat + drop.
    const liveCouch = agora.floors[0].zones.find((z) => z.type === 'couch');
    expect(liveCouch.h).toBe(100);
    for (const h of Object.values(CHIBI_STANDING_HEIGHTS)) {
      const sit = chibiSitDisplayHeight(h);
      const drop = chibiSitFootDrop(sit);
      const headTop = 380 + drop - sit;
      const feet = 380 + drop;
      // Furniture Human Scale v1 (`sq-furniture-human-scale-v1`):
      // the couch is human-scale now, so a tiny chibi sits
      // LOWER relative to the back than it did on the 60px
      // couch — the smallest chibis' heads sit below the
      // back-top line (324-345 across models). That is correct,
      // not sunk: avatars draw over ground graphics, so the
      // whole chibi stays visible, reading as a tiny animal on
      // a big human couch. What must never happen is the head
      // dropping to the seat point itself (invisible) — so the
      // head stays above the seat line, 324-345.
      expect(headTop).toBeLessThan(380);
      expect(headTop).toBeGreaterThanOrEqual(320);
      // Feet on the floor in front of the couch front, not on
      // the seat and not through the floor.
      expect(feet).toBeGreaterThan(380);
      expect(feet).toBeLessThanOrEqual(430);
      // And the figure is a visible fraction of the couch, not
      // a speck: 0.40-0.64x the 100px couch height — a tiny
      // animal on a big human couch, which is the point.
      expect(sit / liveCouch.h).toBeGreaterThanOrEqual(0.4);
      expect(sit / liveCouch.h).toBeLessThanOrEqual(0.64);
    }
  });

  it('fits the practice couch: nestled in the sofa, head above the seat, feet on the floor', () => {
    // Practice couch crop footprint (8, 198, 283x199): back top
    // y198, seat y315, front bottom y397 — the solid is
    // notched around the west-door exit strip, so the
    // footprint (not the first zone rect) is the size the fit
    // is measured against. The chibi is the same size as the
    // chibi walking around the room — its head sits well above
    // the back-top line on the bigger human-scale couch (a
    // tiny animal on a big human couch, like the live room),
    // but above the seat point, so it is never sunk below the
    // seat or invisible.
    expect(PRACTICE_COUCH_TEAL.h).toBe(199);
    for (const h of Object.values(CHIBI_STANDING_HEIGHTS)) {
      const sit = chibiSitDisplayHeight(h);
      const drop = chibiSitFootDrop(sit);
      const headTop = 315 + drop - sit;
      const feet = 315 + drop;
      expect(headTop).toBeGreaterThanOrEqual(198);
      expect(headTop).toBeLessThan(315);
      expect(feet).toBeGreaterThan(315);
      expect(feet).toBeLessThanOrEqual(397);
      expect(sit).toBeGreaterThanOrEqual(40);
    }
  });

  it('fits the mustard chair too — same geometry as the teal couch', () => {
    // Both rooms' second couch is the mustard chair, same size
    // as the teal one, seat 120px below it in the live Agora —
    // the same fit.
    const liveMustard = seatsForRoom('agora-houston', 0).find((s) => s.id === 'agora-couch-mustard');
    expect([liveMustard.x, liveMustard.y]).toEqual([340, 500]);
    const practiceMustard = seatsForRoom('agora-practice', 0).find((s) => s.id === 'practice-couch-mustard');
    // Practice Room Bigger v1 (`sq-practice-room-bigger-v1`):
    // the mustard seat moved south with the bigger chair.
    expect([practiceMustard.x, practiceMustard.y]).toEqual([180, 482]);
    for (const seat of [liveMustard, practiceMustard]) {
      for (const h of Object.values(CHIBI_STANDING_HEIGHTS)) {
        const sit = chibiSitDisplayHeight(h);
        const drop = chibiSitFootDrop(sit);
        // Head above the seat point, feet just below it.
        expect(seat.y + drop - sit).toBeLessThan(seat.y);
        expect(seat.y + drop).toBeGreaterThan(seat.y);
      }
    }
  });
});

describe('chibi sit fit: at the tables / chairs', () => {
  it('fits the live tables: a small figure at the table, feet on open floor', () => {
    // Live table seats sit 45-50px off the 60px table centre,
    // on open floor — north-side seats (Tables 3, 4) sit north
    // of the table, south-side seats (Tables 1, 2) south of it.
    // Either way the perched chibi (29-46px) is smaller than
    // the table it sits at, and its feet land OUTSIDE the 30px
    // table circle, on open floor.
    const ground = agora.floors[0];
    const tables = ground.zones.filter((z) => z.type === 'cafe_table');
    expect(tables).toHaveLength(4);
    for (const table of tables) {
      const seat = seatsForRoom('agora-houston', 0).find((s) => s.label === table.label);
      expect(seat).toBeDefined();
      expect(seat.kind).toBe('table');
      for (const h of Object.values(CHIBI_STANDING_HEIGHTS)) {
        const sit = chibiSitDisplayHeight(h);
        const drop = chibiSitFootDrop(sit);
        expect(sit).toBeLessThanOrEqual(64); // full standing size, at most the table's 60px + a little
        const feetD = Math.hypot(seat.x - table.x, seat.y + drop - table.y);
        expect(feetD).toBeGreaterThan(30); // feet outside the table circle
      }
    }
  });

  it('fits the practice table chairs: on the painted chairs, like Milo', () => {
    // Practice table seats sit ON the painted chairs (407,330)
    // and (450,424) — the same seats Milo uses, no new seat
    // points for chibis. The perched chibi is smaller than
    // Milo's 212px there, so it fits inside the chair the same
    // way, feet on the floor.
    expect(nearestSeat('agora-practice', 0, 407, 330).id).toBe('practice-table-1');
    expect(nearestSeat('agora-practice', 0, 450, 424).id).toBe('practice-table-2');
    for (const seat of seatsForRoom('agora-practice', 0).filter((s) => s.kind === 'table')) {
      for (const h of Object.values(CHIBI_STANDING_HEIGHTS)) {
        const sit = chibiSitDisplayHeight(h);
        expect(sit).toBeLessThan(miloSitDisplayHeight(244)); // smaller than Milo's practice sit
        expect(seat.y + chibiSitFootDrop(sit) - sit).toBeLessThan(seat.y);
      }
    }
  });
});

describe('chibi sit coverage: all 10 seats, both rooms', () => {
  it('the same 10 seats as Milo — 2 couches + 4 tables live, 2 + 2 in practice', () => {
    expect(seatsForRoom('agora-houston', 0)).toHaveLength(6);
    expect(seatsForRoom('agora-practice', 0)).toHaveLength(4);
    expect(SEATS_MARKER).toBe('sq-milo-sit-v1');
    // Couch AND chairs/tables, not couch-only.
    expect(seatsForRoom('agora-houston', 0).filter((s) => s.kind === 'couch')).toHaveLength(2);
    expect(seatsForRoom('agora-houston', 0).filter((s) => s.kind === 'table')).toHaveLength(4);
    expect(seatsForRoom('agora-practice', 0).filter((s) => s.kind === 'couch')).toHaveLength(2);
    expect(seatsForRoom('agora-practice', 0).filter((s) => s.kind === 'table')).toHaveLength(2);
    // The seat map never was model-specific — nearestSeat takes
    // no model, so every seat is a chibi seat the moment the
    // scene gate is gone (see the _canSit check below).
    for (const seat of [...seatsForRoom('agora-houston', 0), ...seatsForRoom('agora-practice', 0)]) {
      expect(nearestSeat(seat.roomId, 0, seat.x, seat.y).id).toBe(seat.id);
    }
  });

  it('nowhere else has seats — upstairs, patio and other rooms are unchanged', () => {
    expect(seatsForRoom('agora-houston', 1)).toEqual([]);
    expect(seatsForRoom('agora-practice', 1)).toEqual([]);
    expect(seatsForRoom('lolas-beer-garden', 0)).toEqual([]);
  });
});

describe('SpriteAvatarBase: the perched pose + the hop', () => {
  it('setSitting is real now — full-size sprite while seated, standing sprite on stand-up', () => {
    const base = SRC('game', 'entities', 'SpriteAvatarBase.js');
    expect(base).toContain('sq-chibi-sit-v1.1');
    expect(base).toContain('setSitting(sitting, kind, opts = {})');
    // The kind sticks while seated ('chair' at a table seat,
    // 'couch' anywhere else), like Milo's.
    expect(base).toContain("if (this._sitting && (kind === 'chair' || kind === 'couch')) {");
    // Standing up re-applies the standing frame at once.
    expect(base).toContain('this._applyTexture(this._dir, this._moving ? this._stepFrame : 0)');
    // The old no-op is gone.
    expect(base).not.toContain('setSitting(_sitting)');
  });

  it('the seated sprite is the normal front frame, full size — no squash, no widen', () => {
    const base = SRC('game', 'entities', 'SpriteAvatarBase.js');
    // _applyTexture — re-applied every tick, so the pose sticks
    // while seated — swaps the scale, not the texture: no sit
    // art exists for chibis, the full-size sprite IS the pose.
    // v1.1: the scale factors are both 1, so seated == standing.
    expect(base).toContain('if (this._sitting) {');
    expect(base).toContain('this._sprite.setScale(this._baseScale * CHIBI_SIT_WIDEN_X, this._baseScale * CHIBI_SIT_SQUASH_Y);');
    expect(CHIBI_SIT_SQUASH_Y).toBe(1);
    expect(CHIBI_SIT_WIDEN_X).toBe(1);
    // Standing still uses the plain base scale.
    expect(base).toContain('this._sprite.setScale(this._baseScale);');
  });

  it('sitting hops up onto the seat: 12px, 130ms each way, only when newly seated', () => {
    const base = SRC('game', 'entities', 'SpriteAvatarBase.js');
    expect(base).toContain('_playSitHop()');
    expect(base).toContain('_hopY: -CHIBI_SIT_HOP_HEIGHT');
    expect(base).toContain('duration: CHIBI_SIT_HOP_MS');
    expect(base).toContain('yoyo: true');
    // The hop rides on _hopY, added to the walk bob in tick() —
    // a tween on sprite.y itself would be overwritten by the
    // next tick.
    expect(base).toContain('this._sprite.y = bob + (this._hopY || 0);');
    // Only the sit-DOWN hops, and only the first time: a remote
    // chibi's repeated setSitting(true) while already seated
    // (every player_moved) must not re-hop.
    expect(base).toContain("if (!wasSitting && opts?.hop !== false) this._playSitHop();");
    // Standing up (or destroying the avatar) kills the hop and
    // resets the offset, so no bounce leaks into walking.
    expect(base).toContain('this._endHop();');
    expect(base).toContain('this._hopY = 0;');
  });

  it('the snake hops too — its own tick() carries _hopY', () => {
    // SnakeAvatar is the only chibi that overrides tick(), and
    // its stopped branch used to hard-set sprite.y = -0.2,
    // which would have swallowed the hop. It carries _hopY now.
    const snake = SRC('game', 'entities', 'SnakeAvatar.js');
    expect(snake).toContain('sq-chibi-sit-v1.1');
    expect(snake).toContain('this._sprite.y = -0.2 + (this._hopY || 0);');
  });

  it('the label parks above the seated head and the face follows the pose', () => {
    const base = SRC('game', 'entities', 'SpriteAvatarBase.js');
    // Label: sit height + 8 while seated — the sit height
    // is the standing height now, so the label sits above a
    // full-size seated chibi's head.
    expect(base).toContain('if (this._sitting) return Math.round(chibiSitDisplayHeight(this._targetHeight) * scale + 8);');
    // Face: the drink mug and drunk stars meet the seated face,
    // not the standing one.
    expect(base).toContain('_faceHeight()');
    expect(base).toContain('return this._sitting ? chibiSitDisplayHeight(this._targetHeight) : this._targetHeight;');
  });
});

describe('VillageScene: how a chibi sits and stands', () => {
  it('the sit gate is gone — _canSit allows any avatar', () => {
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('sq-chibi-sit-v1.1');
    expect(scene).toContain('this._chibiSitMarker = CHIBI_SIT_MARKER;');
    const canSitAt = scene.indexOf('_canSit() {');
    expect(canSitAt).toBeGreaterThan(-1);
    expect(scene.slice(canSitAt, canSitAt + 200)).toContain('return Boolean(this.player);');
  });

  it('the sit prompt appears near a seat for chibis too — same wording as Milo', () => {
    const scene = SRC('village', 'VillageScene.js');
    // The prompt block is the getInteractKind 'sit'/'stand'
    // kind — no model check in it, so a chibi near a seat sees
    // the same "Sit on the teal couch [E]" / "Sit at Table 1
    // [E]" / "Stand up [E]" a Milo sees.
    expect(scene).toContain("} else if (interactKind === 'sit') {");
    expect(scene).toContain("const sitVerb = seat?.kind === 'table' ? 'Sit at' : 'Sit on';");
    expect(scene).toContain('🪑 Stand up [E]');
    expect(scene).toContain("if (interactKind === 'stand') {");
  });

  it('_sitDown branches the sizing: Milo keeps her sit art, chibis get the perch', () => {
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain("const isMilo = String(this.avatarState?.avatarModel || '') === 'milo';");
    expect(scene).toContain('miloSitPoseDisplayHeight(targetHeight, sitKind)');
    expect(scene).toContain('chibiSitDisplayHeight(targetHeight)');
    expect(scene).toContain('chibiSitFootDrop(sitHeight)');
    expect(scene).toContain('this.player.gy = seat.y + footDrop;');
    // The pose kind still goes to setSitting — 'chair' at a
    // table seat, 'couch' anywhere else — for both models.
    expect(scene).toContain("this.player.avatar?.setSitting?.(true, sitKind);");
    expect(scene).toContain("const sitKind = seat.kind === 'table' ? 'chair' : 'couch';");
  });

  it('a chibi stands back up the same ways Milo does — E, click, walk key, floor switch', () => {
    const scene = SRC('village', 'VillageScene.js');
    // E while seated always stands you up (getInteractKind).
    expect(scene).toContain("if (this._seated) return 'stand';");
    expect(scene).toContain("} else if (kind === 'stand') {");
    // _standUp returns you to where you sat down from and swaps
    // back to the standing sprite — no model check in it.
    expect(scene).toContain('const { standX, standY } = this._seated;');
    expect(scene).toContain('this.player.gx = standX;');
    expect(scene).toContain('this.player.gy = standY;');
    expect(scene).toContain("this.player.avatar?.setSitting?.(false);");
    // A walk key stands you up; clicking your seat stands you
    // up; changing floors stands you up.
    expect(scene).toContain('if (this._seated && (kbL || kbR || kbU || kbD)) this._standUp();');
    expect(scene).toContain('Math.hypot(ptr.worldX - seat.x, ptr.worldY - seat.y) <= SIT_CLICK_RADIUS');
    expect(scene).toContain('if (this._seated) {\n      this._seated = null;\n      this.player.avatar?.setSitting?.(false);');
    // And a respawned avatar keeps the pose.
    expect(scene).toContain("if (this._seated) localAvatar.setSitting?.(true, this._seated.seat?.kind === 'table' ? 'chair' : 'couch');");
  });

  it('a seated chibi draws at visual scale 1 at every zoom, like a seated Milo', () => {
    // _avatarVisualScaleFor keys off avatar._sitting, which the
    // base class now sets for chibis too — so a seated chibi
    // is drawn at world size against the furniture, never 1.3x
    // at Wide zoom. Standing keeps the mode scale.
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('if (avatar?._sitting) return 1;');
    expect(scene).toContain('this._applyAvatarVisualScale();');
  });

  it('sitting broadcasts on the same `sitting` flag — other players see the perch (and the hop)', () => {
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('sitting !== this._lastSentSitting');
    expect(scene).toContain("this.socket.emit('send_move', { roomId: this.roomId, x: gx, y: gy, direction: this.dir, sitting });");
    // All three remote apply sites call setSitting on the
    // remote avatar — the base implementation perches a remote
    // chibi (and hops it up the first time it sits), so no
    // per-model code is needed there.
    expect(scene).toContain("remotePlayer.avatar?.setSitting?.(Boolean(player.sitting), this._sitKindAt(player.x, player.y));");
    expect(scene).toContain("remotePlayer.avatar?.setSitting?.(Boolean(sitting), this._sitKindAt(nextPoint.x, nextPoint.y));");
    expect(scene).toContain("avatar.setSitting?.(Boolean(player?.sitting), this._sitKindAt(spawnPoint.x, spawnPoint.y));");
    // The server relay is untouched — it never was
    // Milo-specific, it just stores and relays `sitting`.
    const socket = SERVER('socket.js');
    expect(socket).toContain("socket.on('send_move', ({ roomId, x, y, direction, sitting }) => {");
    expect(socket).toContain('rooms[roomId][socket.id].sitting = sitting === true;');
    expect(socket).not.toContain('sq-chibi-sit-v1.1');
  });
});

describe('Milo sitting is unchanged', () => {
  it('MiloAvatar still swaps to her sit art, never the chibi perch', () => {
    const milo = SRC('game', 'entities', 'MiloAvatar.js');
    expect(milo).toContain('sq-milo-sit-v1');
    expect(milo).toContain('setSitting(sitting, kind)');
    expect(milo).toContain('MILO_SIT_TEXTURE_KEY');
    expect(milo).toContain('MILO_SIT_CHAIR_TEXTURE_KEY');
    expect(milo).toContain('this._sprite.setTexture(MILO_SIT_TEXTURE_KEY);');
    expect(milo).toContain('this._sprite.setTexture(MILO_SIT_CHAIR_TEXTURE_KEY);');
    // No chibi code in Milo's class: no squash, no hop. (The
    // word "chibi" does appear in one old prose comment about
    // the 42px label offset, so the check is on the code
    // tokens, not the word.)
    expect(milo).not.toContain('_playSitHop');
    expect(milo).not.toContain('CHIBI_SIT');
    expect(milo).not.toContain('chibiSit');
  });

  it('her sizes are the head-matched ones: 104/119 live, 212/242 practice', () => {
    expect(MILO_SIT_MARKER).toBe('sq-milo-sit-v1');
    expect(miloSitDisplayHeight(120)).toBe(104);
    expect(miloSitDisplayHeight(244)).toBe(212);
    expect(miloSitPoseDisplayHeight(120, 'chair')).toBe(119);
    expect(miloSitPoseDisplayHeight(120, 'couch')).toBe(104);
    expect(miloSitPoseDisplayHeight(244, 'chair')).toBe(242);
    expect(miloSitPoseDisplayHeight(244, 'couch')).toBe(212);
  });

  it('the marker is in every changed source file', () => {
    for (const file of [
      'game/entities/chibiSit.js',
      'game/entities/SpriteAvatarBase.js',
      'game/entities/SnakeAvatar.js',
      'village/VillageScene.js',
      'village/seats.js',
    ]) {
      expect(SRC(...file.split('/'))).toContain('sq-chibi-sit-v1.1');
    }
  });
});

describe('west-door exit still works', () => {
  it('the Agora west door zone is intact (seats avoid it, exit untouched)', () => {
    const ground = agora.floors[0];
    const doors = ground.zones.filter((z) => z.westDoorExit);
    expect(doors).toHaveLength(1);
    expect(doors[0].type).toBe('door');
    expect(doors[0].toFloor).toBe(2);
    expect(doors[0].x).toBe(200);
    expect(doors[0].y).toBe(210);
    expect(doors[0].w).toBe(70);
    expect(doors[0].h).toBe(120);
  });

  it('the practice west door exit is intact', () => {
    const ground = agoraPractice.floors[0];
    const doors = ground.zones.filter((z) => z.westDoorExit);
    expect(doors).toHaveLength(1);
    expect(doors[0].type).toBe('door');
    expect(doors[0].toFloor).toBe(1);
    expect(doors[0].x).toBe(PRACTICE_WEST_DOOR_EXIT.x);
    expect(doors[0].y).toBe(PRACTICE_WEST_DOOR_EXIT.y);
    expect(doors[0].w).toBe(PRACTICE_WEST_DOOR_EXIT.w);
    expect(doors[0].h).toBe(PRACTICE_WEST_DOOR_EXIT.h);
  });
});
