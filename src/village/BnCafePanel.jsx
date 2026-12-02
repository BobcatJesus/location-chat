// BnCafePanel.jsx — the cafe menu in Barnes & Noble
// (Barnes & Noble Cafe v1, `sq-barnes-noble-cafe-v1`).
//
// Opens from the ☕ cafe counter in Barnes & Noble: walk up and
// press E (or click the counter). The menu is the same three
// drinks as the Agora bar — coffee, hot cocoa, iced coffee — 2
// coins each, drunk on the spot. Same feel as the bread shop
// panel (BreadShopPanel.jsx): a DOM overlay, polls getState()
// while open (same 500ms rhythm), so coins stay live.
//
// A drink is drunk on the spot, not a pocket item — buying is a
// coin sink, like the Agora coffee. Too few coins refuses before
// any coins are taken (the system checks first).
//
// Props:
//   getState() — () => { drinks: [{ kind, emoji, label, blurb,
//     price }], coins }
//     (BnCafeSystem.getState)
//   onBuyDrink(kind) — returns { ok, reason?, coins? }
//     (BnCafeSystem.buyDrink)
//   onClose()

import React, { useEffect, useState } from 'react';

const REASON_TEXT = {
  'not-enough-coins': 'Not enough coins for that yet — come back when you have 2.',
  cooldown: 'Give it a second — the last drink is still coming.',
  offline: 'You seem to be offline — try again when you’re connected.',
  'not-joined': 'Still joining the room — try again in a moment.',
  'bad-kind': 'That drink is not on the menu here.',
  'not-available': 'The cafe is not open here.',
  error: 'Something went wrong — try again.',
};

const btnStyle = {
  background: '#0f766e', color: '#fff', border: 'none', borderRadius: 8,
  padding: '8px 12px', fontSize: 14, fontWeight: 'bold',
};

export default function BnCafePanel({ getState, onBuyDrink, onClose }) {
  const [state, setState] = useState(() => {
    try { return getState ? getState() : null; } catch { return null; }
  });
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const t = setInterval(() => {
      try {
        const next = getState ? getState() : null;
        if (next) setState(next);
      } catch {}
    }, 500);
    return () => clearInterval(t);
  }, [getState]);

  const refresh = () => {
    try {
      const next = getState ? getState() : null;
      if (next) setState(next);
    } catch {}
  };

  const runBuy = async (fn, okText) => {
    let res = { ok: false, reason: 'error' };
    try { res = (await (fn ? fn() : res)) || { ok: false, reason: 'error' }; } catch { res = { ok: false, reason: 'error' }; }
    if (res && res.ok) {
      setNotice(okText || '');
      refresh();
      return true;
    }
    setNotice(REASON_TEXT[res?.reason] || REASON_TEXT.error);
    refresh();
    return false;
  };

  if (!state) return null;
  const drinks = state.drinks || [];
  const coins = Number(state.coins) || 0;

  return (
    <div
      style={{
        position: 'absolute', inset: 0, zIndex: 1100,
        background: 'rgba(15,23,42,0.72)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 12,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#fff7e6', color: '#1a4971', borderRadius: 12,
          padding: 16, width: 'min(420px, calc(100vw - 24px))',
          maxHeight: 'calc(100vh - 48px)', overflowY: 'auto',
          boxShadow: '0 4px 24px rgba(0,0,0,0.4)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: 'bold', fontSize: 18 }}>☕ Barnes &amp; Noble Café</div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent', border: '1px solid #1a4971', borderRadius: 6,
              color: '#1a4971', cursor: 'pointer', fontSize: 14, padding: '4px 10px',
            }}
          >
            Close ✕
          </button>
        </div>
        <div style={{ fontSize: 13, marginTop: 4, color: '#3d6a8a' }}>
          🪙 {coins} coins
        </div>
        <div style={{ fontSize: 13, marginTop: 6, color: '#3d6a8a' }}>
          Coffee, cocoa, and iced coffee, 2 coins each — same as the
          Agora bar. Drunk on the spot, warms you up or cools you
          down.
        </div>

        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {drinks.map((item) => {
            const afford = coins >= item.price;
            return (
              <div
                key={item.kind}
                style={{
                  border: '1px solid #e2b46c', borderRadius: 8, padding: '10px 12px',
                  background: '#fffdf5', display: 'flex', justifyContent: 'space-between',
                  alignItems: 'center', gap: 8,
                }}
              >
                <div>
                  <div style={{ fontWeight: 'bold', fontSize: 14 }}>
                    {item.emoji} {item.label}
                  </div>
                  <div style={{ fontSize: 12.5, color: '#3d6a8a', marginTop: 2 }}>
                    {item.blurb}
                  </div>
                </div>
                <button
                  onClick={() => runBuy(
                    () => onBuyDrink && onBuyDrink(item.kind),
                    `${item.emoji} ${item.label} — enjoy!`,
                  )}
                  disabled={!afford}
                  title={!afford ? `Need ${item.price} coins` : `Buy a ${item.label} for ${item.price} coins`}
                  style={{
                    ...btnStyle, flexShrink: 0,
                    opacity: !afford ? 0.55 : 1,
                    cursor: !afford ? 'not-allowed' : 'pointer',
                  }}
                >
                  Buy · {item.price} 🪙
                </button>
              </div>
            );
          })}
        </div>

        {notice && (
          <div style={{ fontSize: 13, marginTop: 10, color: '#92400e' }}>{notice}</div>
        )}

        <div style={{ fontSize: 12, marginTop: 12, color: '#64748b' }}>
          Buying costs coins — drinks are a coin sink, like the
          Agora coffee. No quest, just a good drink.
        </div>
      </div>
    </div>
  );
}
