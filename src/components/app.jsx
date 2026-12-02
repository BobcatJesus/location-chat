import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { io } from 'socket.io-client';
import RetroAuthModal from './RetroAuthModal';
import AvatarSetupFields from './AvatarSetupFields';
import { useGeofencedMap } from '../hooks/UseGeofencingApp';
import { createUserRoom, deleteUserRoom, loadUserRooms, acceptRoomInvite, getAllRooms, replaceOwnerHomeRooms } from '../../rooms/rooms.js';
import { getDistanceMeters } from '../geo';
import { normalizeAvatarModel } from '../game/entities/avatarModels.js';
import { deriveLocationPalette } from '../utils/locationPalette';
import { signOut } from '../lib/authClient';
import { getRoomAccessRadius, isOpenAccessRoom } from '../accessPolicy';
import { RIVER_OAKS_CENTER, BARNES_AND_NOBLE_ROOM_ID, BARNES_AND_NOBLE_POI, resolveEffectiveLocation } from '../village/riverOaksPreview.js';
// River Oaks Preview v1 (`sq-river-oaks-preview-v1`): the
// Barnes & Noble center + the effective-location helper. The
// preview is a TEMPORARY testing arrangement (see
// riverOaksPreview.js): while it is active, entry checks use
// the preview center instead of the real GPS location.
import { findHomeRooms, homeCreateState, defaultHomeName, HOME_ROOM_RADIUS, ownerKeyFromProfile } from '../village/homeStorage.js';
// Entry Radius 200 Everywhere v1 (`sq-entry-radius-200-everywhere-v1`):
// one shared entry radius for every room type.
// Top Buttons Enlarge v1 (`sq-top-buttons-enlarge-v1`): the
// top-right header buttons ("edit avatar" and "Log out") are
// enlarged to fontSize 14 with 6px 12px padding so they are
// easy to tap. Client-only; the button actions are unchanged.
// Top Buttons Enlarge v1.1 (`sq-top-buttons-enlarge-v1.1`):
// both buttons go to fontSize 16 with 8px 14px padding, and
// the font color becomes brilliant blue (#38bdf8) so it stands
// out against the dark background. Borders unchanged.
import { ENTRY_RADIUS_METERS, resolveEntryRadius } from '../village/roomRadius.js';
// Places Sync v1 (`sq-places-sync-v1`): the player's places follow
// them between devices — each device uploads its local home places
// on connect, the server merges by id and returns the merged list.
import {
  PLACES_SYNC_MARKER_V1,
  PLACES_SYNC_INTERVAL_MS,
  isGuestProfile,
  homePlacesForUpload,
  applyPlacesState,
  getBlockedPlaceIds,
  addBlockedPlaceIds,
  placesSignature,
} from '../village/placesSync.js';
import { clearPuzzlePieces, clearPuzzlePiecesForNewSession } from '../village/items.js';
import {
  hasSeenWelcome,
  markWelcomeSeen,
  WELCOME_TITLE,
  WELCOME_BODY,
  WELCOME_FIRST_STEP,
  WELCOME_GO_LABEL,
  WELCOME_DISMISS_LABEL,
} from '../village/onboarding.js';
import { HOME_LINK_MARKER_V1, shouldShowLanding, resolveLandingRoomAction } from '../village/homeLink.js';

const VillageCanvas = lazy(() => import('../village/VillageCanvas.jsx'));
const MapView = lazy(() => import('./MapView.jsx'));

const hasText = (value) => typeof value === 'string' && value.trim().length > 0;
const normalizeHairStyle = (hairStyle) => {
  const allowed = new Set(['bun', 'bob', 'curly', 'lob', 'messy', 'combed']);
  if (allowed.has(hairStyle)) return hairStyle;
  if (hairStyle === 'side' || hairStyle === 'mohawk') return 'messy';
  return 'bun';
};

const normalizeAvatarGender = (value) => (String(value || '').toLowerCase() === 'female' ? 'female' : 'male');

const normalizeEmailKey = (value = '') => String(value || '').trim().toLowerCase();

const isAvatarOnboardingComplete = (savedProfile) => {
  if (!savedProfile) return false;
  if (savedProfile.avatarOnboardingComplete === true) return true;
  return hasText(savedProfile.firstName)
    && hasText(savedProfile.characterName)
    && hasText(savedProfile.skinId)
    && hasText(savedProfile.hairStyle)
    && hasText(savedProfile.bodyType)
    && hasText(savedProfile.topStyle)
    && hasText(savedProfile.bottomStyle)
    && hasText(savedProfile.footwear);
};

// Entry Radius 200 Everywhere v1 (`sq-entry-radius-200-everywhere-v1`):
// community rooms resolve to the 200m entry radius.
const normalizeCommunityRoom = (room) => {
  if (!room || room.lat == null || room.lng == null) return null;
  return {
    id: room.id,
    name: room.name || 'Community Location',
    lat: Number(room.lat),
    lng: Number(room.lng),
    radiusMeters: resolveEntryRadius(room.radius ?? room.radiusMeters),
    kind: 'community',
    category: room.category || 'social',
    emoji: room.emoji || '📍',
    color: room.color || '#f97316',
    ownerId: room.creator || 'community',
    contributors: [room.creator || 'community'],
    isPublic: true,
  };
};

const mergeRoomsById = (...roomSets) => {
  const byId = new Map();
  roomSets.flat().forEach((room) => {
    if (!room?.id) return;
    byId.set(room.id, room);
  });
  return Array.from(byId.values());
};

export const hasTemporaryAccess = () => {
  // GPS proximity is required to enter any GPS-anchored location; no bypasses.
  return false;
};

const migrateProfileForAvatar = (savedProfile) => {
  const profile = savedProfile || {};
  const emailStem = (profile.email || 'traveler').split('@')[0] || 'traveler';
  const migrated = {
    ...profile,
    characterName: hasText(profile.characterName) ? profile.characterName : emailStem,
    skinId: hasText(profile.skinId) ? profile.skinId : 'slate',
    avatarGender: normalizeAvatarGender(profile.avatarGender),
    hairStyle: normalizeHairStyle(profile.hairStyle),
    bodyType: hasText(profile.bodyType) ? profile.bodyType : 'standard',
    skinTone: profile.skinTone ?? profile.pigment ?? 45,
    hairHue: profile.hairHue ?? profile.eyeHue ?? 26,
    outfitHue: profile.outfitHue ?? profile.scarfHue ?? 220,
    topStyle: hasText(profile.topStyle) ? profile.topStyle : 'hoodie',
    bottomStyle: hasText(profile.bottomStyle) ? profile.bottomStyle : 'pants',
    footwear: hasText(profile.footwear) ? profile.footwear : 'sneakers',
    glasses: Boolean(profile.glasses),
    hasScythe: Boolean(profile.hasScythe),
    avatarModel: normalizeAvatarModel(profile.avatarModel),
  };

  const changed = (
    migrated.characterName !== profile.characterName
    || migrated.skinId !== profile.skinId
    || migrated.avatarGender !== profile.avatarGender
    || migrated.hairStyle !== profile.hairStyle
    || migrated.bodyType !== profile.bodyType
    || migrated.skinTone !== profile.skinTone
    || migrated.hairHue !== profile.hairHue
    || migrated.outfitHue !== profile.outfitHue
    || migrated.topStyle !== profile.topStyle
    || migrated.bottomStyle !== profile.bottomStyle
    || migrated.footwear !== profile.footwear
    || migrated.glasses !== profile.glasses
    || migrated.hasScythe !== profile.hasScythe
    || migrated.avatarModel !== profile.avatarModel
  );

  return { migrated, changed };
};

function AvatarStudioPage({
  formData,
  setFormData,
  profileError,
  onSave,
  onCancel,
  onForceEnter,
  onboardingRequired,
}) {
  const emergencyAction = onboardingRequired ? onForceEnter : onCancel;
  const emergencyLabel = onboardingRequired ? 'Exit To World' : 'Exit Editor';

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 20000, minHeight: '100vh', width: '100%', background: 'radial-gradient(120% 100% at 0% 0%, #12203a 0%, #0f172a 45%, #020617 100%)', color: '#f8fafc', fontFamily: 'Courier New, monospace', overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
      {emergencyAction && (
        <a
          href="?quickStart=complete"
          onClick={(e) => {
            e.preventDefault();
            emergencyAction();
          }}
          style={{ position: 'fixed', top: 10, right: 10, zIndex: 20050, padding: '8px 12px', border: '2px solid #f59e0b', background: '#111827', color: '#fde68a', fontFamily: 'Courier New, monospace', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.07em', cursor: 'pointer', textDecoration: 'none' }}
        >
          {emergencyLabel}
        </a>
      )}
      <div style={{ maxWidth: 560, margin: '0 auto', padding: '22px 14px 34px' }}>
        <section style={{ border: '4px solid #fff', background: '#0f172a', padding: 4, boxShadow: '8px 8px 0 #000' }}>
          <div style={{ border: '2px solid #3b82f6', background: '#0f172a', padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 14, borderBottom: '2px solid #1e293b', paddingBottom: 10 }}>
              <h2 style={{ margin: 0, color: '#fbbf24', fontSize: 16, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                {onboardingRequired ? 'Complete Avatar Setup' : 'Edit Avatar'}
              </h2>
              {!onboardingRequired && onCancel && (
                <button onClick={onCancel} style={{ background: 'none', border: '1px solid #334155', color: '#94a3b8', fontFamily: 'Courier New, monospace', fontSize: 11, cursor: 'pointer', padding: '3px 8px', textTransform: 'uppercase' }}>
                  Back to map
                </button>
              )}
            </div>

            {profileError && (
              <div style={{ marginBottom: 12, padding: '8px 10px', border: '2px solid #ef4444', background: 'rgba(127,29,29,0.8)', color: '#fca5a5', fontSize: 11 }}>
                {profileError}
              </div>
            )}

            <AvatarSetupFields
              formData={formData}
              setFormData={setFormData}
              photoDataUrl={formData.photo}
              setPhotoDataUrl={(photo) => setFormData((f) => ({ ...f, photo }))}
              firstNameLabel="First Name"
              characterNameLabel="Display Name"
            />

            <div style={{ display: 'flex', gap: 8, marginTop: 14, position: 'sticky', bottom: 0, zIndex: 20, background: 'linear-gradient(180deg, rgba(15,23,42,0.25) 0%, rgba(15,23,42,0.98) 40%)', paddingTop: 10, paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 8px)' }}>
              {!onboardingRequired && onCancel && (
                <button onClick={onCancel} style={{ flex: 1, padding: '10px 0', background: 'transparent', border: '2px solid #334155', color: '#94a3b8', fontFamily: 'Courier New, monospace', fontSize: 12, textTransform: 'uppercase', cursor: 'pointer' }}>
                  Cancel
                </button>
              )}
              {onboardingRequired && onForceEnter && (
                <button
                  onClick={onForceEnter}
                  style={{ flex: 1, padding: '10px 0', background: 'transparent', border: '2px dashed #f59e0b', color: '#fde68a', fontFamily: 'Courier New, monospace', fontSize: 12, textTransform: 'uppercase', cursor: 'pointer' }}
                >
                  Enter World Now
                </button>
              )}
              <button
                onClick={onSave}
                style={{ flex: 1, padding: '10px 0', background: '#16a34a', border: '2px solid #000', boxShadow: '2px 2px 0 #000', color: '#fff', fontWeight: 'bold', fontFamily: 'Courier New, monospace', fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer' }}
              >
                {onboardingRequired ? 'Save and Enter World' : 'Save Avatar'}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function RetroLandingPage({ onEnter, onOpenShepherdPark, onOpenMdAndersonLibrary, onOpenAsgardGames, onOpenLolasDepot, onOpenAgora, onOpenAgoraPractice, onOpenRiverOaks, onOpenBarnesAndNoble }) {
  const referenceArtCandidates = ['/assets/landing-original.png', '/assets/landing-reference.png'];
  const [useReferenceArt, setUseReferenceArt] = useState(true);
  const [referenceArtIndex, setReferenceArtIndex] = useState(0);
  const avatarDots = [
    { left: '3%', top: '3%', size: 108, bg: '#cfe6ff', photo: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '26%', top: '9%', size: 154, bg: '#fff2cc', photo: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '64%', top: '5%', size: 130, bg: '#d8ecff', photo: 'https://images.unsplash.com/photo-1542206395-9feb3edaa68d?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '82%', top: '10%', size: 138, bg: '#fce7ea', photo: 'https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '98%', top: '3%', size: 118, bg: '#ffe1d8', photo: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '93%', top: '16%', size: 112, bg: '#fff1cf', photo: 'https://images.unsplash.com/photo-1506863530036-1efeddceb993?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '79%', top: '24%', size: 138, bg: '#bfe9ff', photo: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '0%', top: '24.5%', size: 108, bg: '#fff0d7', photo: 'https://images.unsplash.com/photo-1506277886164-e25aa3f4ef7f?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '5%', top: '48.5%', size: 150, bg: '#cfe4ff', photo: 'https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '93.5%', top: '41%', size: 136, bg: '#fff0d7', photo: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '72.2%', top: '60.7%', size: 146, bg: '#fff0d7', photo: 'https://images.unsplash.com/photo-1552058544-f2b08422138a?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '89%', top: '71.9%', size: 120, bg: '#fff1c7', photo: 'https://images.unsplash.com/photo-1504593811423-6dd665756598?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '87.9%', top: '86.9%', size: 128, bg: '#fff0d7', photo: 'https://images.unsplash.com/photo-1521119989659-a83eee488004?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '66.2%', top: '81.8%', size: 140, bg: '#fff0d7', photo: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '41.1%', top: '87.5%', size: 122, bg: '#f8cbe0', photo: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '16.3%', top: '79.6%', size: 145, bg: '#fde2c8', photo: 'https://images.unsplash.com/photo-1546961329-78bef0414d7c?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '28.4%', top: '79.7%', size: 118, bg: '#fff0d7', photo: 'https://images.unsplash.com/photo-1525134479668-1bee5c7c6845?auto=format&fit=crop&w=320&h=320&q=80' },
    { left: '4%', top: '67%', size: 138, bg: '#cbe9ff', photo: 'https://images.unsplash.com/photo-1541577141970-eebc83ebe30e?auto=format&fit=crop&w=320&h=320&q=80' },
  ];

  const useNextReferenceArtOrFallback = () => {
    if (referenceArtIndex < referenceArtCandidates.length - 1) {
      setReferenceArtIndex((value) => value + 1);
      return;
    }
    setUseReferenceArt(false);
  };

  const validateArt = (event) => {
    try {
      const img = event.currentTarget;
      const width = img.naturalWidth || 0;
      const height = img.naturalHeight || 0;
      if (!width || !height) {
        useNextReferenceArtOrFallback();
        return;
      }

      const canvas = document.createElement('canvas');
      canvas.width = Math.min(48, width);
      canvas.height = Math.min(48, height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        useNextReferenceArtOrFallback();
        return;
      }

      const sx = Math.floor(width * 0.2);
      const sy = Math.floor(height * 0.2);
      const sw = Math.max(1, Math.floor(width * 0.6));
      const sh = Math.max(1, Math.floor(height * 0.6));
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let alphaSum = 0;
      let minLuma = 255;
      let maxLuma = 0;
      for (let i = 3; i < pixels.length; i += 4) alphaSum += pixels[i];
      for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        const luma = Math.round((r + g + b) / 3);
        if (luma < minLuma) minLuma = luma;
        if (luma > maxLuma) maxLuma = luma;
      }

      // Reject transparent or near-flat placeholder images.
      if (alphaSum === 0 || maxLuma - minLuma < 8) {
        useNextReferenceArtOrFallback();
      }
    } catch {
      useNextReferenceArtOrFallback();
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 22000,
        minHeight: '100vh',
        width: '100%',
        overflow: 'hidden',
        color: '#111',
        fontFamily: 'Helvetica Neue, Arial, sans-serif',
        background: 'radial-gradient(circle at center, #f0c12a 0%, #e5b61f 60%, #d8ab16 100%)',
      }}
    >
      {!useReferenceArt && (
        <>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: 'radial-gradient(rgba(0,0,0,0.08) 1px, transparent 1px)',
              backgroundSize: '6px 6px',
              opacity: 0.45,
              pointerEvents: 'none',
            }}
          />
          {avatarDots.map((dot, index) => (
            <div
              key={`${dot.left}-${dot.top}-${index}`}
              style={{
                position: 'absolute',
                left: dot.left,
                top: dot.top,
                width: dot.size,
                height: dot.size,
                transform: 'translate(-50%, -50%)',
                borderRadius: '50%',
                border: '2px solid rgba(0,0,0,0.8)',
                background: `radial-gradient(circle at 50% 35%, ${dot.bg} 0 58%, rgba(255,255,255,0.94) 59% 100%)`,
                boxShadow: '0 3px 0 rgba(0,0,0,0.2)',
                display: 'grid',
                placeItems: 'center',
                backgroundColor: dot.bg,
              }}
            >
              <img
                src={dot.photo}
                alt="person"
                style={{
                  width: Math.round(dot.size * 0.9),
                  height: Math.round(dot.size * 0.9),
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '2px solid rgba(255,255,255,0.95)',
                }}
              />
            </div>
          ))}
        </>
      )}

      {useReferenceArt && (
        <img
          src={referenceArtCandidates[referenceArtIndex]}
          alt="Landing art"
          onLoad={validateArt}
          onError={useNextReferenceArtOrFallback}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center',
            pointerEvents: 'none',
            userSelect: 'none',
          }}
        />
      )}

      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: useReferenceArt ? 'auto' : '50%',
          bottom: useReferenceArt ? '7.5%' : 'auto',
          transform: useReferenceArt ? 'translateX(-50%)' : 'translate(-50%, -50%)',
          textAlign: 'center',
          zIndex: 2,
          width: 'min(640px, calc(100vw - 32px))',
        }}
      >
        {!useReferenceArt && (
          <>
            <h1
              style={{
                margin: 0,
                color: '#111',
                fontSize: 'clamp(2.8rem, 6.8vw, 5rem)',
                lineHeight: 0.95,
                letterSpacing: '-0.04em',
                textTransform: 'uppercase',
                fontWeight: 900,
                textShadow: '2px 2px 0 rgba(255,255,255,0.08)',
                fontFamily: 'Impact, Haettenschweiler, Arial Narrow Bold, sans-serif',
              }}
            >
              A Location
              <br />
              Based
              <br />
              Adventure
            </h1>
            <p
              style={{
                margin: '16px 0 22px',
                fontSize: 'clamp(1.15rem, 2.5vw, 1.9rem)',
                lineHeight: 1.05,
                color: '#111',
                fontWeight: 500,
              }}
            >
              Meet your people.
              <br />
              In the real world.
            </p>
          </>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            onClick={onEnter}
            style={{
              padding: '12px 24px',
              background: '#111',
              border: '3px solid #111',
              color: '#f6d24a',
              fontWeight: 900,
              cursor: 'pointer',
              borderRadius: 999,
              fontSize: 12,
              textTransform: 'uppercase',
              letterSpacing: '0.14em',
              boxShadow: '0 5px 0 rgba(0,0,0,0.32)',
            }}
          >
            Enter Map
          </button>
          <button
            onClick={onOpenShepherdPark}
            style={{
              padding: '12px 20px',
              background: '#0f172a',
              border: '3px solid #0f172a',
              color: '#bae6fd',
              fontWeight: 900,
              cursor: 'pointer',
              borderRadius: 999,
              fontSize: 11,
              textTransform: 'uppercase',
              letterSpacing: '0.1em',
              boxShadow: '0 5px 0 rgba(0,0,0,0.32)',
            }}
          >
            Open Shepherd Park
          </button>
          <button
            onClick={onOpenMdAndersonLibrary}
            style={{
              padding: '12px 20px',
              background: '#1f2937',
              border: '3px solid #1f2937',
              color: '#fde68a',
              fontWeight: 900,
              cursor: 'pointer',
              borderRadius: 999,
              fontSize: 11,
              textTransform: 'uppercase',
              letterSpacing: '0.1em',
              boxShadow: '0 5px 0 rgba(0,0,0,0.32)',
            }}
          >
            Open MD Anderson Library
          </button>
          <button
            onClick={onOpenAsgardGames}
            style={{
              padding: '12px 20px',
              background: '#7c2d12',
              border: '3px solid #7c2d12',
              color: '#ffedd5',
              fontWeight: 900,
              cursor: 'pointer',
              borderRadius: 999,
              fontSize: 11,
              textTransform: 'uppercase',
              letterSpacing: '0.1em',
              boxShadow: '0 5px 0 rgba(0,0,0,0.32)',
            }}
          >
            Open Asgard Games
          </button>
          <button
            onClick={onOpenLolasDepot}
            style={{
              padding: '12px 20px',
              background: '#0e7490',
              border: '3px solid #0e7490',
              color: '#ecfeff',
              fontWeight: 900,
              cursor: 'pointer',
              borderRadius: 999,
              fontSize: 11,
              textTransform: 'uppercase',
              letterSpacing: '0.1em',
              boxShadow: '0 5px 0 rgba(0,0,0,0.32)',
            }}
          >
            Lola's Depot
          </button>
          <button
            onClick={onOpenAgora}
            style={{
              padding: '12px 20px',
              background: '#9333ea',
              border: '3px solid #9333ea',
              color: '#f3e8ff',
              fontWeight: 900,
              cursor: 'pointer',
              borderRadius: 999,
              fontSize: 11,
              textTransform: 'uppercase',
              letterSpacing: '0.1em',
              boxShadow: '0 5px 0 rgba(0,0,0,0.32)',
            }}
          >
            🍷 Open Agora
          </button>
          {/* Agora Practice Room v1 (`sq-practice-room-v1`):
              the practice room — the reference illustration as
              its own room — on the landing page next to the
              live Agora button, same pill-button pattern. */}
          <button
            onClick={onOpenAgoraPractice}
            style={{
              padding: '12px 20px',
              background: '#b45309',
              border: '3px solid #b45309',
              color: '#fef3c7',
              fontWeight: 900,
              cursor: 'pointer',
              borderRadius: 999,
              fontSize: 11,
              textTransform: 'uppercase',
              letterSpacing: '0.1em',
              boxShadow: '0 5px 0 rgba(0,0,0,0.32)',
            }}
          >
            🎨 Agora, practice
          </button>
          {/* River Oaks Preview v1 (`sq-river-oaks-preview-v1`):
              preview the River Oaks Shopping Center map from
              anywhere — centers the map on the Barnes & Noble
              and loads that area's OSM pins. TEMPORARY testing
              arrangement: while previewing, entry checks measure
              from the preview center (see riverOaksPreview.js).
              Teal, so it never reads as Agora's purple. */}
          <button
            onClick={onOpenRiverOaks}
            style={{
              padding: '12px 20px',
              background: '#0f766e',
              border: '3px solid #0f766e',
              color: '#ccfbf1',
              fontWeight: 900,
              cursor: 'pointer',
              borderRadius: 999,
              fontSize: 11,
              textTransform: 'uppercase',
              letterSpacing: '0.1em',
              boxShadow: '0 5px 0 rgba(0,0,0,0.32)',
            }}
          >
            🛍️ Open River Oaks Shopping Center
          </button>
          {/* Barnes & Noble Landing v1 (`sq-barnes-noble-landing-v1`):
              enter the Barnes & Noble bookshop directly — one tap
              from the landing page, straight into the room, no map
              stop. (The River Oaks button above only opens the map.)
              Warm bookstore amber, so it reads as neither Agora's
              purple nor River Oaks' teal. */}
          <button
            onClick={onOpenBarnesAndNoble}
            style={{
              padding: '12px 20px',
              background: '#b45309',
              border: '3px solid #b45309',
              color: '#fef3c7',
              fontWeight: 900,
              cursor: 'pointer',
              borderRadius: 999,
              fontSize: 11,
              textTransform: 'uppercase',
              letterSpacing: '0.1em',
              boxShadow: '0 5px 0 rgba(0,0,0,0.32)',
            }}
          >
            📚 Barnes & Noble
          </button>
        </div>
      </div>
    </div>
  );
}

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [profile, setProfile] = useState(null);
  // Places Sync v1 (`sq-places-sync-v1`): profileRef so the socket
  // effect's callbacks always read the current profile (the effect
  // only re-runs on login, but the owner key never changes while
  // logged in); placesSocketRef so place creation can upload
  // immediately; placesVersion bumps when the merged place list
  // actually changes, so allRooms recomputes and the map remounts
  // with the new pins; lastPlacesSigRef remembers the last applied
  // list so the 30s re-syncs don't re-render for nothing.
  const profileRef = useRef(null);
  profileRef.current = profile;
  const placesSocketRef = useRef(null);
  const [placesVersion, setPlacesVersion] = useState(0);
  const lastPlacesSigRef = useRef('');
  const [showLanding, setShowLanding] = useState(true);
  // Home Link v1 (`sq-home-link-v1`): set only by a "Return home"
  // button (map or room). The landing gate (below) is `showLanding && (!isLoggedIn
  // || homeLandingOpen)` — without this flag, gating on showLanding
  // alone would show the landing to every returning signed-in player
  // on load, because showLanding starts true and the saved session is
  // restored after first paint. Cleared by Enter, by any landing room
  // shortcut, and by logout.
  const [homeLandingOpen, setHomeLandingOpen] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState('shepherd-park');
  const [activeScene, setActiveScene] = useState('world');
  // River Oaks Preview v1 (`sq-river-oaks-preview-v1`): whether
  // the map is previewing River Oaks Shopping Center from the
  // landing page. TEMPORARY testing arrangement — while true,
  // entry checks measure from the Barnes & Noble center instead
  // of the real GPS location (see riverOaksPreview.js). The real
  // `location` state is never changed. Cleared by the map's
  // "Back to my location" button.
  const [riverOaksPreview, setRiverOaksPreview] = useState(false);
  const [gpsToast, setGpsToast] = useState(null);
  // Onboarding v1 (`sq-onboarding-v1`): the welcome card shows once
  // ever, per browser — initialized from the flag, so a return visit
  // never flashes it.
  const [welcomeDismissed, setWelcomeDismissed] = useState(() => hasSeenWelcome());
  const [editingProfile, setEditingProfile] = useState(false);
  const [onboardingRequired, setOnboardingRequired] = useState(false);
  const [profileError, setProfileError] = useState(null);
  const [editForm, setEditForm] = useState({
    characterName: '',
    firstName: '',
    photo: null,
    skinId: 'slate',
    avatarGender: 'male',
    hairStyle: 'combed',
    bodyType: 'standard',
    skinTone: 45,
    hairHue: 26,
    outfitHue: 220,
    topStyle: 'hoodie',
    bottomStyle: 'pants',
    footwear: 'sneakers',
    glasses: false,
    hasScythe: false,
    avatarModel: 'bunny',
  });
  const [osmRoom, setOsmRoom] = useState(null);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomCategory, setNewRoomCategory] = useState('social');
  const [newRoomPublic, setNewRoomPublic] = useState(false);
  const [inviteToast, setInviteToast] = useState(null);
  const [communityRooms, setCommunityRooms] = useState([]);
  const [venueEvents, setVenueEvents] = useState([]);
  const [venuePermissions, setVenuePermissions] = useState({ canManage: false });
  const [creatingEvent, setCreatingEvent] = useState(false);
  const [eventForm, setEventForm] = useState({ title: '', description: '', startsAt: '', endsAt: '' });
  const osmHydrationTokenRef = useRef(0);
  const OSM_STRICT_READY_MODE = import.meta.env.DEV && String(import.meta.env.VITE_OSM_STRICT_READY || 'true').toLowerCase() !== 'false';

  const SOCKET_SERVER_URL = import.meta.env.VITE_BACKEND_URL ||
    (import.meta.env.PROD ? 'https://location-chat-production.up.railway.app' : 'http://localhost:4000');

  const clearQuickStartParam = () => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (!params.has('quickStart')) return;
      params.delete('quickStart');
      const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', next);
    } catch {}
  };

  const persistAuthProfile = async (nextProfile) => {
    const email = String(nextProfile?.email || '').trim().toLowerCase();
    if (!email || profile?.mode === 'guest') return;
    try {
      await fetch(`${SOCKET_SERVER_URL}/api/auth/profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, profile: nextProfile }),
      });
    } catch {
      // Keep local avatar updates even if profile sync fails.
    }
  };

  const openEditProfile = () => {
    setEditForm({
      characterName: profile?.profile?.characterName || '',
      firstName: profile?.profile?.firstName || '',
      photo: profile?.profile?.photo || null,
      skinId: profile?.profile?.skinId || 'slate',
      avatarGender: normalizeAvatarGender(profile?.profile?.avatarGender),
      hairStyle: normalizeHairStyle(profile?.profile?.hairStyle),
      bodyType: profile?.profile?.bodyType || 'standard',
      skinTone: profile?.profile?.skinTone ?? profile?.profile?.pigment ?? 45,
      hairHue: profile?.profile?.hairHue ?? profile?.profile?.eyeHue ?? 26,
      outfitHue: profile?.profile?.outfitHue ?? profile?.profile?.scarfHue ?? 220,
      topStyle: profile?.profile?.topStyle || 'hoodie',
      bottomStyle: profile?.profile?.bottomStyle || 'pants',
      footwear: profile?.profile?.footwear || 'sneakers',
      glasses: Boolean(profile?.profile?.glasses),
      hasScythe: Boolean(profile?.profile?.hasScythe),
      avatarModel: normalizeAvatarModel(profile?.profile?.avatarModel),
    });
    setProfileError(null);
    setEditingProfile(true);
  };

  const startAvatarOnboarding = (authProfile) => {
    const p = authProfile?.profile || {};
    setEditForm({
      characterName: p.characterName || '',
      firstName: p.firstName || '',
      photo: p.photo || null,
      skinId: p.skinId || 'slate',
      avatarGender: normalizeAvatarGender(p.avatarGender),
      hairStyle: normalizeHairStyle(p.hairStyle),
      bodyType: p.bodyType || 'standard',
      skinTone: p.skinTone ?? p.pigment ?? 45,
      hairHue: p.hairHue ?? p.eyeHue ?? 26,
      outfitHue: p.outfitHue ?? p.scarfHue ?? 220,
      topStyle: p.topStyle || 'hoodie',
      bottomStyle: p.bottomStyle || 'pants',
      footwear: p.footwear || 'sneakers',
      glasses: Boolean(p.glasses),
      hasScythe: Boolean(p.hasScythe),
      avatarModel: normalizeAvatarModel(p.avatarModel),
    });
    setProfileError(null);
    setOnboardingRequired(true);
    setEditingProfile(true);
  };

  const saveEditProfile = async () => {
    if (!editForm.firstName.trim()) {
      setProfileError('Enter your first name before saving.');
      return;
    }
    if (editForm.characterName.trim().length < 3) {
      setProfileError('Avatar name must be at least 3 characters.');
      return;
    }
    const handleRegex = /^[a-zA-Z0-9_]+$/;
    if (!handleRegex.test(editForm.characterName.trim())) {
      setProfileError('Avatar name can only contain letters, numbers, and underscores.');
      return;
    }
    if (onboardingRequired && !editForm.photo) {
      setProfileError('Choose a profile photo before entering the world.');
      return;
    }

    const updated = {
      ...profile.profile,
      characterName: editForm.characterName.trim() || profile.profile.characterName,
      firstName: editForm.firstName.trim(),
      photo: editForm.photo,
      skinId: editForm.skinId || 'slate',
      avatarGender: normalizeAvatarGender(editForm.avatarGender),
      hairStyle: normalizeHairStyle(editForm.hairStyle),
      bodyType: editForm.bodyType || 'standard',
      skinTone: editForm.skinTone ?? 45,
      hairHue: editForm.hairHue ?? 26,
      outfitHue: editForm.outfitHue ?? 220,
      topStyle: editForm.topStyle || 'hoodie',
      bottomStyle: editForm.bottomStyle || 'pants',
      footwear: editForm.footwear || 'sneakers',
      glasses: Boolean(editForm.glasses),
      hasScythe: Boolean(editForm.hasScythe),
      avatarModel: normalizeAvatarModel(editForm.avatarModel),
      avatarOnboardingComplete: true,
    };
    localStorage.setItem('sidequest_profile', JSON.stringify(updated));
    setProfile({ ...profile, profile: updated });
    await persistAuthProfile(updated);
    setProfileError(null);
    setOnboardingRequired(false);
    setEditingProfile(false);
  };

  const forceEnterWorld = async () => {
    const base = profile?.profile || {};
    const fallbackFirst = editForm.firstName.trim() || base.firstName || 'Traveler';
    const rawName = editForm.characterName.trim() || base.characterName || fallbackFirst;
    const safeName = rawName.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 24) || `traveler_${Date.now().toString().slice(-4)}`;

    const updated = {
      ...base,
      characterName: safeName,
      firstName: fallbackFirst,
      photo: editForm.photo,
      skinId: editForm.skinId || 'slate',
      avatarGender: normalizeAvatarGender(editForm.avatarGender),
      hairStyle: normalizeHairStyle(editForm.hairStyle),
      bodyType: editForm.bodyType || 'standard',
      skinTone: editForm.skinTone ?? 45,
      hairHue: editForm.hairHue ?? 26,
      outfitHue: editForm.outfitHue ?? 220,
      topStyle: editForm.topStyle || 'hoodie',
      bottomStyle: editForm.bottomStyle || 'pants',
      footwear: editForm.footwear || 'sneakers',
      glasses: Boolean(editForm.glasses),
      hasScythe: Boolean(editForm.hasScythe),
      avatarModel: normalizeAvatarModel(editForm.avatarModel),
      avatarOnboardingComplete: true,
    };

    localStorage.setItem('sidequest_profile', JSON.stringify(updated));
    setProfile((prev) => ({ ...(prev || {}), profile: updated }));
    await persistAuthProfile(updated);
    setProfileError(null);
    setOnboardingRequired(false);
    setEditingProfile(false);
  };

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const quickStart = params.get('quickStart');
      if (!quickStart) return;

      if (quickStart === 'guest' && !isLoggedIn) {
        const stamp = Date.now().toString().slice(-4);
        const guestProfile = {
          email: `guest_${stamp}@side.quest`,
          characterName: `guest_${stamp}`,
          firstName: '',
          photo: null,
          skinId: 'slate',
          avatarGender: 'male',
          hairStyle: 'combed',
          bodyType: 'standard',
          skinTone: 45,
          hairHue: 26,
          outfitHue: 220,
          topStyle: 'hoodie',
          bottomStyle: 'pants',
          footwear: 'sneakers',
          glasses: false,
          hasScythe: false,
          avatarModel: 'bunny',
          avatarOnboardingComplete: false,
          guestMode: true,
        };
        localStorage.setItem('sidequest_profile', JSON.stringify(guestProfile));
        const guestAuthProfile = { mode: 'guest', profile: guestProfile };
        setProfile(guestAuthProfile);
        setIsLoggedIn(true);
        loadUserRooms(guestProfile.email);
        clearQuickStartParam();
        startAvatarOnboarding(guestAuthProfile);
        return;
      }

      if (quickStart === 'complete' && isLoggedIn) {
        if (profile?.profile) {
          const updated = {
            ...profile.profile,
            avatarOnboardingComplete: true,
          };
          localStorage.setItem('sidequest_profile', JSON.stringify(updated));
          setProfile((prev) => ({ ...(prev || {}), profile: updated }));
        }
        setOnboardingRequired(false);
        setEditingProfile(false);
        clearQuickStartParam();
      }
    } catch {
      clearQuickStartParam();
    }
  }, [isLoggedIn, profile]);
  const { location, currentVenue, isInsideVenue, error, isLocating, retryLocation } = useGeofencedMap('/api/geofence/check', isLoggedIn);

  const handleLogin = (authProfile) => {
    let cachedProfile = null;
    try {
      const raw = localStorage.getItem('sidequest_profile');
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object') cachedProfile = parsed;
    } catch {
      cachedProfile = null;
    }

    const authSource = authProfile?.profile && typeof authProfile.profile === 'object'
      ? authProfile.profile
      : {};
    const sameAccount = normalizeEmailKey(cachedProfile?.email) &&
      normalizeEmailKey(cachedProfile?.email) === normalizeEmailKey(authSource?.email);
    const mergedSource = sameAccount
      ? {
        ...cachedProfile,
        ...authSource,
        photo: authSource.photo || cachedProfile.photo || null,
      }
      : authSource;

    const { migrated, changed } = migrateProfileForAvatar(mergedSource);
    const normalizedAuthProfile = { ...authProfile, profile: migrated };
    setProfile(normalizedAuthProfile);
    setIsLoggedIn(true);
    if (changed || migrated.photo !== authSource.photo) {
      localStorage.setItem('sidequest_profile', JSON.stringify(migrated));
    }
    const uid = migrated?.email || authProfile?.mode || 'guest';
    loadUserRooms(uid);
    // Accept invite from URL if present
    try {
      const params = new URLSearchParams(window.location.search);
      const inv = params.get('invite');
      if (inv) {
        const room = JSON.parse(decodeURIComponent(inv));
        acceptRoomInvite(room, uid);
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {}

    if (!isAvatarOnboardingComplete(migrated)) {
      startAvatarOnboarding(normalizedAuthProfile);
    } else {
      setOnboardingRequired(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut();
    } catch (signOutError) {
      setProfileError(signOutError.message || 'Could not end your session.');
      return;
    }
    localStorage.removeItem('sidequest_profile');
    localStorage.removeItem('sidequest_signup_draft_v1');
    // Shared Puzzle Quest v1.3 (`sq-puzzle-v1-3`): puzzle pieces
    // disappear as soon as you log out (user decision, 2026-11-16).
    try { clearPuzzlePieces(); } catch {}
    setIsLoggedIn(false);
    setProfile(null);
    setShowLanding(true);
    // Home Link v1 (`sq-home-link-v1`): reset the flag — the landing
    // shows after logout through the logged-out branch of the gate
    // anyway, so a stale flag must not leak into the next session.
    setHomeLandingOpen(false);
    setOnboardingRequired(false);
    setEditingProfile(false);
    setProfileError(null);
    setActiveScene('world');
    setCommunityRooms([]);
  };

  useEffect(() => {
    if (!isLoggedIn) return;
    let cancelled = false;

    const fetchCommunityRooms = async () => {
      try {
        const resp = await fetch(`${SOCKET_SERVER_URL}/api/community-locations`);
        if (!resp.ok) return;
        const raw = await resp.json();
        if (cancelled) return;
        const normalized = (Array.isArray(raw) ? raw : []).map(normalizeCommunityRoom).filter(Boolean);
        setCommunityRooms(normalized);
      } catch {
        // Keep existing list if fetch fails.
      }
    };

    fetchCommunityRooms();
    const timer = setInterval(fetchCommunityRooms, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isLoggedIn, SOCKET_SERVER_URL]);

  // Places Sync v1 (`sq-places-sync-v1`): upload my local home
  // places to the server and get the merged list back. Called on
  // socket connect, every 30s while logged in, and right after a
  // place is created. Guests stay local-only (their identity is a
  // per-device random stamp, so cross-device sync is meaningless
  // for them). Offline, this is a no-op — the socket isn't
  // connected, local places keep working, nothing is wiped. The
  // marker rides in the payload so the string survives
  // minification into the built bundle (a comment alone would be
  // stripped); the server ignores unknown fields.
  const emitPlacesSync = (sock) => {
    try {
      const socket = sock || placesSocketRef.current;
      if (!socket || !socket.connected) return;
      const prof = profileRef.current;
      if (!prof || isGuestProfile(prof)) return;
      const ownerKey = ownerKeyFromProfile(prof);
      if (!ownerKey) return;
      const places = homePlacesForUpload(getAllRooms(), prof, getBlockedPlaceIds());
      socket.emit('places_sync', { ownerKey, places, marker: PLACES_SYNC_MARKER_V1 });
    } catch {}
  };

  useEffect(() => {
    if (!isLoggedIn) return;
    const socket = io(SOCKET_SERVER_URL, { transports: ['websocket'] });
    placesSocketRef.current = socket;

    socket.on('community_location_added', (room) => {
      const normalized = normalizeCommunityRoom(room);
      if (!normalized) return;
      setCommunityRooms((prev) => mergeRoomsById(prev, [normalized]));
    });

    socket.on('community_location_removed', ({ id }) => {
      if (!id) return;
      setCommunityRooms((prev) => prev.filter((room) => room.id !== id));
    });

    // Places Sync v1 (`sq-places-sync-v1`): the server's merged
    // place list. Applying it replaces this owner's home rooms
    // with the merged list (map pins, create-option count, and the
    // mailbox resolution all read allRooms, so they all see both
    // places at once — no mailbox changes). A place this device
    // knows that the server hasn't seen yet (created offline) is
    // kept, and a place that conflicts with the server's record
    // for the same id keeps the local copy on THIS device only
    // (see applyPlacesState) — the server's copy wins everywhere
    // else. Only bumps the version (and remounts the map) when the
    // merged list actually changes, so the 30s re-syncs don't
    // re-render for nothing.
    socket.on('places_state', (payload = {}) => {
      try {
        const prof = profileRef.current;
        if (!prof || isGuestProfile(prof)) return;
        const ownerKey = ownerKeyFromProfile(prof);
        if (!ownerKey) return;
        const { rooms, newConflicts } = applyPlacesState({
          localRooms: findHomeRooms(getAllRooms(), prof),
          serverPlaces: payload.places,
          blockedIds: getBlockedPlaceIds(),
        });
        if (Array.isArray(newConflicts) && newConflicts.length) {
          addBlockedPlaceIds(newConflicts);
          setGpsToast('A place on this device differs from the one saved on your other device — this device keeps its own copy.');
          setTimeout(() => setGpsToast(null), 6000);
        }
        const sig = placesSignature(rooms);
        if (sig === lastPlacesSigRef.current) return;
        lastPlacesSigRef.current = sig;
        replaceOwnerHomeRooms(ownerKey, rooms);
        setPlacesVersion((v) => v + 1);
      } catch {}
    });

    // Seed the applied signature from the local places already
    // loaded, so the first places_state only bumps the map when
    // the server actually adds something (best-effort: if the
    // rooms aren't loaded yet the seed is '' and the first sync
    // remounts the map once — harmless).
    try {
      lastPlacesSigRef.current = placesSignature(findHomeRooms(getAllRooms(), profileRef.current));
    } catch {}
    socket.on('connect', () => emitPlacesSync(socket));
    const placesTimer = setInterval(() => emitPlacesSync(socket), PLACES_SYNC_INTERVAL_MS);

    return () => {
      clearInterval(placesTimer);
      placesSocketRef.current = null;
      socket.disconnect();
    };
  }, [isLoggedIn, SOCKET_SERVER_URL]);

  const allRooms = mergeRoomsById(getAllRooms(), communityRooms);

  // Two Places v1 (`sq-two-places-v1`): the player's personal
  // places are user rooms (kind 'home', ids `home-<owner>` and
  // `home-<owner>_2`). Up to two per player — once both are in
  // allRooms, the "Create your place" option disappears from the
  // create-location flow. There is NO teleport home any more: you
  // enter a place from the map when you are next to it (the
  // `home-` open-access exemption is gone from accessPolicy.js),
  // so there is no Home button anywhere in the app now.
  const homeRooms = findHomeRooms(allRooms, profile);
  const homeCount = homeRooms.length;

  const staticRoomMatch = location
    ? (() => {
      for (const room of allRooms) {
        const distance = getDistanceMeters(location.latitude, location.longitude, room.lat, room.lng);
        if (distance <= room.radiusMeters) return { room, distance: Math.round(distance) };
      }
      return null;
    })()
    : null;
  const roomMatch = staticRoomMatch;

  const handleCreateRoom = () => {
    if (!location) {
      setGpsToast('Waiting for GPS. Use Retry Location before creating a place.');
      setTimeout(() => setGpsToast(null), 4000);
      retryLocation();
      return;
    }
    setNewRoomName('');
    setNewRoomCategory('social');
    setNewRoomPublic(false);
    setCreatingRoom(true);
  };

  const handleDeleteRoom = async (room) => {
    if (!room || room.kind === 'gps') return;
    const ownerId = profile?.profile?.email || profile?.mode || 'guest';
    const creatorName = profile?.profile?.characterName || '';
    const ownsRoom = room.ownerId === ownerId || room.ownerId === creatorName;

    if (!ownsRoom) {
      setGpsToast('You can only delete rooms you created.');
      setTimeout(() => setGpsToast(null), 3000);
      return;
    }

    const ok = window.confirm(`Delete "${room.name}"? This cannot be undone.`);
    if (!ok) return;

    if (room.kind === 'community' || room.isPublic === true) {
      try {
        const qs = creatorName ? `?creator=${encodeURIComponent(creatorName)}` : '';
        await fetch(`${SOCKET_SERVER_URL}/api/community-locations/${encodeURIComponent(room.id)}${qs}`, {
          method: 'DELETE',
        });
      } catch {}
      setCommunityRooms((prev) => prev.filter((r) => r.id !== room.id));
    }

    deleteUserRoom(room.id, ownerId);
    setSelectedRoom('downtown-hub');
    setOsmRoom(null);
    setActiveScene('world');
    setGpsToast(`Deleted room: ${room.name}`);
    setTimeout(() => setGpsToast(null), 3000);
  };

  const COMMUNITY_CATEGORIES = [
    { id: 'social',    emoji: '🔥', label: 'Social',    color: '#f97316' },
    { id: 'nature',    emoji: '🌲', label: 'Nature',    color: '#16a34a' },
    { id: 'trail',     emoji: '🥾', label: 'Trail',     color: '#a16207' },
    { id: 'culture',   emoji: '🏛️', label: 'Culture',   color: '#7c3aed' },
    { id: 'spiritual', emoji: '🙏', label: 'Spiritual', color: '#d97706' },
    { id: 'water',     emoji: '🏖️', label: 'Water',     color: '#0369a1' },
    { id: 'arts',      emoji: '🎭', label: 'Arts',      color: '#e11d48' },
    { id: 'sport',     emoji: '🏃', label: 'Sport',     color: '#0891b2' },
  ];

  const confirmCreateRoom = async () => {
    const contributorName = profile?.profile?.characterName || profile?.mode || 'guest';
    const ownerId = profile?.profile?.email || profile?.mode || 'guest';
    const roomName = newRoomName.trim() || `${contributorName}'s Spot`;
    const cat = COMMUNITY_CATEGORIES.find(c => c.id === newRoomCategory) || COMMUNITY_CATEGORIES[0];
    const roomId = `user-${Date.now()}`;

    let publicRoomCreated = !newRoomPublic;
    let localRoomIsPublic = newRoomPublic;

    if (newRoomPublic) {
      const THREE_DAYS = 3 * 24 * 60 * 60 * 1000;
      const lastTs = parseInt(localStorage.getItem('sidequest_loc_ts') || '0', 10);
      const resetIn = Math.ceil((lastTs + THREE_DAYS - Date.now()) / 3600000);
      if (Date.now() - lastTs < THREE_DAYS) {
        setCreatingRoom(false);
        setGpsToast(`You can create 1 community location every 3 days. Try again in ~${resetIn}h.`);
        setTimeout(() => setGpsToast(null), 4000);
        return;
      }
      // Save to server so everyone can discover it
      try {
        const resp = await fetch(`${SOCKET_SERVER_URL}/api/community-locations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: roomId, name: roomName,
            lat: location.latitude, lng: location.longitude,
            radius: ENTRY_RADIUS_METERS, category: cat.id,
            emoji: cat.emoji, color: cat.color,
            creator: contributorName, description: '',
          }),
        });
        if (!resp.ok) {
          const err = await resp.json().catch(() => ({}));
          if (resp.status === 503 && err.error === 'No database') {
            localRoomIsPublic = false;
            setGpsToast('Database unavailable. Saved this place privately on this device.');
            setTimeout(() => setGpsToast(null), 5000);
          } else {
            setCreatingRoom(false);
            setGpsToast(`Community save failed: ${err.error || resp.status}`);
            setTimeout(() => setGpsToast(null), 5000);
            return;
          }
        } else {
          const created = normalizeCommunityRoom(await resp.json().catch(() => null));
          if (created) {
            setCommunityRooms((prev) => mergeRoomsById(prev, [created]));
            publicRoomCreated = true;
          }
          localStorage.setItem('sidequest_loc_ts', Date.now().toString());
        }
      } catch (e) {
        setCreatingRoom(false);
        setGpsToast(`Community save error: ${e.message}`);
        setTimeout(() => setGpsToast(null), 5000);
        return;
      }
    }

    let newRoom = null;
    if (!newRoomPublic || publicRoomCreated) {
      newRoom = createUserRoom({
        id: roomId, name: roomName,
        lat: location.latitude, lng: location.longitude,
        radiusMeters: ENTRY_RADIUS_METERS, contributor: contributorName, ownerId, isPublic: localRoomIsPublic,
      });
    }

    setCreatingRoom(false);
    if (newRoom) {
      setSelectedRoom(newRoom.id);
      setActiveScene('room');
    }
  };

  // Two Places v1 (`sq-two-places-v1`): "Create your place" from
  // the map page's Create a Place flow. Same GPS capture as
  // creating a location — the place is created at the player's real
  // current location. Up to two places per player: homeCreateState
  // refuses a third, and the option disappears from the modal once
  // two exist (homeCount above). The name comes from the modal's
  // name input (same as creating any location); blank defaults to
  // "Your Place" (place #1) / "Your Place 2" (place #2). After
  // creation the player is taken straight into their place, like a
  // newly created room — so the pin appears on the map the next
  // time the map mounts (MapView builds its pins once on mount,
  // same as other rooms).
  const confirmCreatePlace = () => {
    const state = homeCreateState({ location, profile, rooms: allRooms });
    if (state.status === 'no-location') {
      setCreatingRoom(false);
      setGpsToast('Waiting for GPS. Use Retry Location before creating your place.');
      setTimeout(() => setGpsToast(null), 4000);
      retryLocation();
      return;
    }
    if (state.status === 'no-profile') {
      setCreatingRoom(false);
      setGpsToast('Sign in to create your place.');
      setTimeout(() => setGpsToast(null), 4000);
      return;
    }
    if (state.status === 'already-exists') {
      setCreatingRoom(false);
      setGpsToast('You already have two places — find them on the map.');
      setTimeout(() => setGpsToast(null), 4000);
      return;
    }
    const ownerId = profile?.profile?.email || profile?.mode || 'guest';
    const contributorName = profile?.profile?.characterName || profile?.mode || 'guest';
    const placeName = newRoomName.trim() || state.defaultName || defaultHomeName(state.placeIndex);
    const home = createUserRoom({
      id: state.homeId, name: placeName,
      lat: location.latitude, lng: location.longitude,
      radiusMeters: HOME_ROOM_RADIUS, contributor: contributorName, ownerId, isPublic: false,
      kind: 'home',
    });
    setNewRoomName('');
    setCreatingRoom(false);
    if (home) {
      setSelectedRoom(home.id);
      setActiveScene('room');
      setGpsToast(`🏠 ${placeName} created — welcome home.`);
      setTimeout(() => setGpsToast(null), 5000);
      // Places Sync v1 (`sq-places-sync-v1`): upload the new place
      // right away, so the player's other device learns about it
      // within one re-sync (or on its next connect) instead of
      // waiting for the next 30s tick.
      emitPlacesSync(placesSocketRef.current);
    }
  };

  const roomCards = [
    ...allRooms.map((room) => {
      const palette = deriveLocationPalette(room);
      return ({
      id: room.id,
      name: room.name,
      kind: room.kind,
      amenity: room.amenity,
      shop: room.shop,
      buildingLevels: room.buildingLevels,
      tags: room.tags,
      roomShape: room.roomShape,
      footprint: room.footprint,
      lat: room.lat,
      lng: room.lng,
      radiusMeters: room.radiusMeters,
      ownerId: room.ownerId,
      contributors: room.contributors,
      icon: room.kind === 'home' ? '🏠' : (room.kind === 'user-created' || room.kind === 'community') ? (room.emoji || '🔥') : { 'starbucks-spring': '☕', 'mcdonalds-practice': '🍟', 'agora-houston': '🍷', 'agora-practice': '🎨', 'downtown-hub': '🏙️', 'forest-gate': '🌲', 'sunset-temple': '⛩️', 'hermann-park': '🦆' }[room.id] || '🏛️',
      blurb: room.kind === 'home'
        ? 'Your place · store things here'
        : (room.kind === 'user-created' || room.kind === 'community')
        ? `Community space · ${room.contributors.join(', ')}`
        : `GPS-anchored · ${room.radiusMeters}m radius`,
      status: roomMatch?.room?.id === room.id ? '✦ You are here' : room.kind === 'home' ? 'Your Place' : (room.kind === 'user-created' || room.kind === 'community') ? 'Community' : 'GPS room',
      accent: (room.kind === 'user-created' || room.kind === 'community') ? (room.color || palette.accent) : palette.accent,
      bg: (room.kind === 'user-created' || room.kind === 'community')
        ? `linear-gradient(135deg, ${palette.floor1} 0%, ${palette.wall} 100%)`
        : palette.cardBg,
      paletteProfile: palette.profile,
    });
    })
  ];

  const activeRoom = roomCards.find((room) => room.id === selectedRoom) || roomMatch?.room || roomCards[0];

  useEffect(() => {
    if (activeScene !== 'room' || !activeRoom?.id) {
      setVenueEvents([]);
      return undefined;
    }
    let cancelled = false;
    const loadEvents = async () => {
      try {
        const response = await fetch(`${SOCKET_SERVER_URL}/api/venue-events?roomId=${encodeURIComponent(activeRoom.id)}`);
        const nextEvents = response.ok ? await response.json() : [];
        if (!cancelled) setVenueEvents(Array.isArray(nextEvents) ? nextEvents : []);
      } catch {
        if (!cancelled) setVenueEvents([]);
      }
    };
    loadEvents();
    const timer = setInterval(loadEvents, 60000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [activeScene, activeRoom?.id, SOCKET_SERVER_URL]);

  useEffect(() => {
    if (activeScene !== 'room' || !activeRoom?.id) {
      setVenuePermissions({ canManage: false });
      return undefined;
    }
    const actorId = profile?.profile?.email || profile?.mode || 'guest';
    let cancelled = false;
    fetch(`${SOCKET_SERVER_URL}/api/venue-permissions?roomId=${encodeURIComponent(activeRoom.id)}&actorId=${encodeURIComponent(actorId)}`, { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : { canManage: false })
      .then((permissions) => { if (!cancelled) setVenuePermissions(permissions || { canManage: false }); })
      .catch(() => { if (!cancelled) setVenuePermissions({ canManage: false }); });
    return () => { cancelled = true; };
  }, [activeScene, activeRoom?.id, profile, SOCKET_SERVER_URL]);

  // Shared Puzzle Quest v1.3 (`sq-puzzle-v1-3`): puzzle pieces belong
  // to one browser session. A fresh tab has no sessionStorage marker,
  // so this is a new session (tab closed = logged out, or a second
  // tab) — drop pieces carried over from the previous session. A
  // refresh in the SAME tab keeps the marker, so legit pieces survive
  // a reload and only the applyState reconcile drops stale ones.
  // Runs once, on app boot, before any room is entered.
  useEffect(() => {
    try { clearPuzzlePiecesForNewSession(); } catch {}
  }, []);

  // Shared Puzzle Quest v1.3 (`sq-puzzle-v1-3`): puzzle pieces
  // disappear the moment you leave the venue (user decision,
  // 2026-11-16). Tracked here, at the room-change path — NOT in the
  // scene's destroy(): the scene is also destroyed when the camera
  // mode toggles or an approved layout lands mid-session, and that
  // must NOT wipe pieces. Floor switches never reach this effect
  // (same room id). Leaving to the map, entering another room, and
  // going home all funnel through activeScene / osmRoom, so one
  // watch covers them.
  const prevPuzzleRoomRef = useRef(null);
  useEffect(() => {
    const inRoom = activeScene === 'room' ? (osmRoom?.id || activeRoom?.id || null) : null;
    const prev = prevPuzzleRoomRef.current;
    prevPuzzleRoomRef.current = inRoom;
    if (prev === 'agora-houston' && inRoom !== 'agora-houston') {
      try { clearPuzzlePieces(); } catch {}
    }
  }, [activeScene, osmRoom?.id, activeRoom?.id]);

  const openCreateEvent = () => {
    const start = new Date(Date.now() + 60 * 60 * 1000);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    const toLocalInput = (date) => {
      const offset = date.getTimezoneOffset() * 60000;
      return new Date(date.getTime() - offset).toISOString().slice(0, 16);
    };
    setEventForm({ title: '', description: '', startsAt: toLocalInput(start), endsAt: toLocalInput(end) });
    setCreatingEvent(true);
  };

  const submitCreateEvent = async (event) => {
    event.preventDefault();
    try {
      const response = await fetch(`${SOCKET_SERVER_URL}/api/venue-events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: activeRoom.id,
          ...eventForm,
          creator: profile?.profile?.email || profile?.mode || 'guest',
        }),
      });
      const created = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(created.error || 'Event could not be created.');
      setVenueEvents((previous) => [...previous, created].sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt)));
      setCreatingEvent(false);
      setGpsToast('Event created for this location.');
      setTimeout(() => setGpsToast(null), 3000);
    } catch (error) {
      setGpsToast(error.message || 'Event could not be created.');
      setTimeout(() => setGpsToast(null), 4000);
    }
  };
  const visibleRoomName = osmRoom?.name || activeRoom?.name || '';
  // Remove "overworld" v1 (`sq-remove-overworld-v1`): the heading is
  // just the room name now ("Agora"), fallback "The Lost".
  const worldTitle = visibleRoomName ? visibleRoomName : 'The Lost';
  const activeRoomSummary = selectedRoom === 'your-room'
    ? 'You are now standing inside your own room.'
    : roomMatch?.room?.id === selectedRoom
      ? `You are close enough to enter ${activeRoom.name}.`
      : `You have selected ${activeRoom.name}.`;
  const activeRoomScene = selectedRoom === 'your-room'
    ? {
        title: 'Your Room',
        mood: 'A retro top-down simulacrum of your current space, drawn in simple pixel tones.',
        accent: '#38bdf8',
        tile: '▣▣▣\n▣▓▓▣\n▣▣▣'
      }
    : allRooms.find((room) => room.id === selectedRoom)
      ? {
          title: activeRoom.name,
          mood: activeRoom.name === "Campfire Circle" || activeRoom.name === "Guest's Spot"
            ? 'A community hearth glows warmly in a tiny top-down map of the gathering place.'
            : 'A retro map of the real location, rendered as a simple blocky landscape.',
          accent: activeRoom?.accent || '#fbbf24',
          tile: '◼◻◼\n◻◼◻\n◼◻◼'
        }
      : {
          title: 'The Threshold',
          mood: 'A quiet border between the map and the place you are about to enter.',
          accent: '#64748b',
          tile: '◻◻◻\n◻◼◻\n◻◻◻'
        };
  const presentDistance = roomMatch ? roomMatch.distance : null;

  const fetchJsonWithTimeout = async (url, timeoutMs = 4500) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) return null;
      try {
        return await response.json();
      } catch {
        return null;
      }
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  };

  const hydrateRoomWithOsm = async (roomSeed = null) => {
    const strictBypass = hasTemporaryAccess(roomSeed?.id, roomSeed?.name || '');
    const lat = Number(roomSeed?.lat);
    const lng = Number(roomSeed?.lng);
    const seedTags = roomSeed && typeof roomSeed.tags === 'object' ? roomSeed.tags : {};
    const radiusMeters = Math.max(40, Math.min(260, Number(roomSeed?.radiusMeters ?? roomSeed?.radius ?? 90) || 90));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      const status = 'skipped';
      return {
        osmContextStatus: status,
        osmContextSource: 'missing-coordinates',
        osmReady: status === 'ready',
          osmStrictBlocked: OSM_STRICT_READY_MODE && status !== 'ready' && !strictBypass,
      };
    }

    const nearbyUrl = `${SOCKET_SERVER_URL}/api/nearby-places?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}&radius=${encodeURIComponent(radiusMeters)}`;
    const footprintUrl = `${SOCKET_SERVER_URL}/api/building-footprint?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}&radius=${encodeURIComponent(radiusMeters)}`;
    const indoorRadius = Math.max(80, Math.min(280, Math.round(radiusMeters * 2)));
    const indoorUrl = `${SOCKET_SERVER_URL}/api/indoor-layout?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}&radius=${encodeURIComponent(indoorRadius)}`;

    const [nearby, footprint, indoor] = await Promise.all([
      fetchJsonWithTimeout(nearbyUrl),
      fetchJsonWithTimeout(footprintUrl),
      fetchJsonWithTimeout(indoorUrl, 6500),
    ]);
    const requestError = nearby == null || footprint == null;

    const nearbyElements = Array.isArray(nearby)
      ? nearby
      : (Array.isArray(nearby?.elements) ? nearby.elements : []);
    const nearestElement = nearbyElements
      .filter((el) => Number.isFinite(Number(el?.lat)) && Number.isFinite(Number(el?.lng)))
      .sort((a, b) => {
        const dA = getDistanceMeters(lat, lng, Number(a.lat), Number(a.lng));
        const dB = getDistanceMeters(lat, lng, Number(b.lat), Number(b.lng));
        return dA - dB;
      })[0] || null;

    const nearestTags = nearestElement?.tags && typeof nearestElement.tags === 'object'
      ? nearestElement.tags
      : null;
    const footprintTags = footprint?.tags && typeof footprint.tags === 'object'
      ? footprint.tags
      : null;
    const mergedTags = {
      ...(seedTags || {}),
      ...(nearestTags || {}),
      ...(footprintTags || {}),
    };

    const normalizedFootprint = Array.isArray(footprint?.geometry)
      ? footprint.geometry
          .map((point) => ({ lat: Number(point?.lat), lon: Number(point?.lng ?? point?.lon) }))
          .filter((point) => Number.isFinite(point.lat) && Number.isFinite(point.lon))
      : null;
    const hasFootprint = Array.isArray(normalizedFootprint) && normalizedFootprint.length >= 3;
    const indoorElements = Array.isArray(indoor?.elements) ? indoor.elements : [];
    const indoorSource = typeof indoor?.source === 'string' ? indoor.source : '';
    const indoorQueryPlan = Array.isArray(indoor?.queryPlan) ? indoor.queryPlan : undefined;
    const indoorHitCounts = Array.isArray(indoor?.hitCounts) ? indoor.hitCounts : undefined;
    const indoorIsLive = indoorSource.startsWith('live-overpass');
    const indoorLayout = indoorElements.length
      ? {
          id: `osm-indoor-${String(roomSeed?.id || 'room')}`,
          width: 1600,
          height: 900,
          elements: indoorElements,
        }
      : undefined;

    const hasLiveContext = Object.keys(mergedTags).length > 0 || hasFootprint || indoorElements.length > 0;
    const status = hasLiveContext ? 'ready' : 'partial';
    const contextSource = requestError
      ? (indoorIsLive ? indoorSource : 'seed-fallback')
      : (indoorSource || 'live-overpass');
    return {
      tags: Object.keys(mergedTags).length ? mergedTags : undefined,
      footprint: hasFootprint ? normalizedFootprint : undefined,
      footprintSource: hasFootprint ? 'provider-footprint' : (indoorIsLive ? 'indoor-derived' : 'radius-fallback'),
      indoorLayout,
      elements: indoorElements.length ? indoorElements : undefined,
      osmIndoorSource: indoorSource || undefined,
      osmIndoorQueryPlan: indoorQueryPlan,
      osmIndoorHitCounts: indoorHitCounts,
      osmWayId: footprint?.id ? String(footprint.id) : (nearestElement?.id ? String(nearestElement.id) : undefined),
      osmContextStatus: status,
      osmContextSource: contextSource,
      osmContextUpdatedAt: new Date().toISOString(),
      osmReady: status === 'ready',
      osmStrictBlocked: OSM_STRICT_READY_MODE && status !== 'ready' && !strictBypass,
    };
  };

  // Two Places v1 (`sq-two-places-v1`): there is NO go-home
  // button any more. Your places are real locations — you enter
  // one from the map when you are next to it (GPS proximity, like
  // any other place), via its pin, its room-list card, or a
  // ?openRoom link. handleEnterRoom enforces the gate; the server
  // still refuses strangers at the door (join_denied, owner-only).
  const handleEnterRoom = (roomId, poiMeta = null, options = {}) => {
    const hasOpenAccess = isOpenAccessRoom(roomId);
    // River Oaks Preview v1 (`sq-river-oaks-preview-v1`): the
    // location the GPS gates measure from. Normally the real GPS
    // location; while the River Oaks preview is active, the
    // Barnes & Noble center — so a River Oaks OSM pin is
    // enterable from home. TEMPORARY testing arrangement (see
    // riverOaksPreview.js): clearing the preview puts the real
    // GPS location back, and River Oaks is NOT open-access.
    // Barnes & Noble Landing v1 (`sq-barnes-noble-landing-v1`):
    // an entryLocationOverride lets the landing page's direct
    // Barnes & Noble entry measure the gate from the preview
    // center in the SAME tick it turns the preview on — React
    // state is async, so setRiverOaksPreview(true) has not
    // committed yet when handleEnterRoom runs, and without the
    // override the gate would measure from the real GPS location
    // (home, ~4km away) and refuse. No caller passes it except
    // openBarnesAndNoble; every other call path is untouched.
    const entryLocation = options.entryLocationOverride || resolveEffectiveLocation({
      location,
      previewCenter: riverOaksPreview ? RIVER_OAKS_CENTER : null,
    });
    const canonicalRoom = allRooms.find((room) => room.id === roomId) || null;
    const mergedPoiMeta = poiMeta
      ? {
          ...(canonicalRoom || {}),
          ...poiMeta,
          id: roomId,
          tags: {
            ...(canonicalRoom?.tags || {}),
            ...(poiMeta?.tags || {}),
          },
        }
      : null;
    const temporaryAccess = hasTemporaryAccess(roomId, mergedPoiMeta?.name || canonicalRoom?.name || '');
    const strictModeEnabled = OSM_STRICT_READY_MODE && !temporaryAccess && !hasOpenAccess;
    const baseRoomData = {
      ...(mergedPoiMeta || canonicalRoom || {}),
      id: roomId,
      osmContextStatus: 'loading',
      osmContextSource: 'entry-hydration',
      osmReady: false,
      osmStrictMode: strictModeEnabled,
      osmStrictBlocked: false,
    };

    const beforePalette = deriveLocationPalette(baseRoomData, { includeDiagnostics: true });
    baseRoomData.paletteProfile = beforePalette.profile;
    baseRoomData.paletteDiagnostics = beforePalette.diagnostics;
    baseRoomData.osmPaletteTransition = [
      {
        stage: 'before-osm',
        at: Date.now(),
        profile: beforePalette.profile,
        status: 'loading',
      },
    ];

    // GPS gating for named GPS rooms (no poiMeta)
    if (!hasOpenAccess && !poiMeta) {
      const target = allRooms.find(r => r.id === roomId);
      if (target && target.kind === 'gps') {
        if (!entryLocation) {
          setGpsToast(`Waiting for GPS lock. You must be within ${target.radiusMeters}m of ${target.name} to enter.`);
          setTimeout(() => setGpsToast(null), 3500);
          return;
        }
        const dist = getDistanceMeters(entryLocation.latitude, entryLocation.longitude, target.lat, target.lng);
        if (dist > target.radiusMeters) {
          setGpsToast(`You need to be within ${target.radiusMeters}m of ${target.name} to enter. You are ${Math.round(dist)}m away.`);
          setTimeout(() => setGpsToast(null), 3500);
          return;
        }
      }
    }
    // GPS gating for all map locations passed through poiMeta.
    const accessRadius = getRoomAccessRadius(mergedPoiMeta || {});
    if (!hasOpenAccess && Number.isFinite(accessRadius) && accessRadius > 0 && Number.isFinite(Number(mergedPoiMeta?.lat)) && Number.isFinite(Number(mergedPoiMeta?.lng))) {
      if (!entryLocation) {
        setGpsToast(`Waiting for GPS lock. You must be within ${accessRadius}m of ${mergedPoiMeta.name || 'this location'} to enter.`);
        setTimeout(() => setGpsToast(null), 3500);
        return;
      }
      const dist = getDistanceMeters(entryLocation.latitude, entryLocation.longitude, mergedPoiMeta.lat, mergedPoiMeta.lng);
      if (dist > accessRadius) {
        setGpsToast(`You need to be within ${accessRadius}m of ${mergedPoiMeta.name || 'this location'} to enter. You are ${Math.round(dist)}m away.`);
        setTimeout(() => setGpsToast(null), 3500);
        return;
      }
    }
    setOsmRoom(baseRoomData);
    setSelectedRoom(roomId);
    setActiveScene('room');

    const hydrationToken = ++osmHydrationTokenRef.current;
    hydrateRoomWithOsm(baseRoomData)
      .then((osmPatch) => {
        if (hydrationToken !== osmHydrationTokenRef.current) return;
        setOsmRoom((prev) => {
          if (!prev || prev.id !== roomId) return prev;
          const mergedRoom = {
            ...prev,
            ...osmPatch,
            osmStrictMode: strictModeEnabled,
            tags: {
              ...(prev.tags || {}),
              ...(osmPatch?.tags || {}),
            },
          };
          const afterPalette = deriveLocationPalette(mergedRoom, { includeDiagnostics: true });
          const prevFeed = Array.isArray(prev?.osmPaletteTransition) ? prev.osmPaletteTransition : [];
          const lastStage = prevFeed[prevFeed.length - 1]?.stage || '';
          const nextFeed = lastStage === 'after-osm'
            ? prevFeed
            : [
                ...prevFeed,
                {
                  stage: 'after-osm',
                  at: Date.now(),
                  profile: afterPalette.profile,
                  status: String(mergedRoom.osmContextStatus || 'unknown'),
                },
              ];
          return {
            ...mergedRoom,
            paletteProfile: afterPalette.profile,
            paletteDiagnostics: afterPalette.diagnostics,
            osmPaletteTransition: nextFeed,
          };
        });
      })
      .catch(() => {
        if (hydrationToken !== osmHydrationTokenRef.current) return;
        setOsmRoom((prev) => {
          if (!prev || prev.id !== roomId) return prev;
          const failedRoom = {
            ...prev,
            osmContextStatus: 'error',
            osmContextSource: 'live-overpass',
            osmReady: false,
            osmStrictMode: strictModeEnabled,
            osmStrictBlocked: strictModeEnabled,
          };
          const failedPalette = deriveLocationPalette(failedRoom, { includeDiagnostics: true });
          const prevFeed = Array.isArray(prev?.osmPaletteTransition) ? prev.osmPaletteTransition : [];
          const lastStage = prevFeed[prevFeed.length - 1]?.stage || '';
          const nextFeed = lastStage === 'after-osm-error'
            ? prevFeed
            : [
                ...prevFeed,
                {
                  stage: 'after-osm-error',
                  at: Date.now(),
                  profile: failedPalette.profile,
                  status: 'error',
                },
              ];
          return {
            ...failedRoom,
            paletteProfile: failedPalette.profile,
            paletteDiagnostics: failedPalette.diagnostics,
            osmPaletteTransition: nextFeed,
          };
        });
      });
  };

  useEffect(() => {
    if (!isLoggedIn) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const openRoom = String(params.get('openRoom') || '').trim().toLowerCase();
      if (!openRoom) return;

      const target = allRooms.find((room) => String(room.id || '').toLowerCase() === openRoom);
      if (!target) return;

      handleEnterRoom(target.id, target);
      params.delete('openRoom');
      const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', next);
    } catch {}
  }, [isLoggedIn, allRooms, location?.latitude, location?.longitude]);

  // Home Link v1 (`sq-home-link-v1`): one shared direct-entry helper
  // for the five featured rooms. SAME path as tapping a room's pin on
  // the map (MapView calls onEnterRoom(id, room) the same way), so
  // the GPS gates behave exactly as the pins do — and all five
  // featured rooms are open-access (accessPolicy
  // OPEN_ACCESS_ROOM_IDS), so no gate applies to any of them.
  const openFeaturedRoomDirect = (roomId, displayName) => {
    const room = allRooms.find((r) => r.id === roomId);
    if (!room) {
      setGpsToast(`${displayName} is not available yet.`);
      setTimeout(() => setGpsToast(null), 3000);
      return;
    }
    handleEnterRoom(roomId, room);
  };

  const openShepherdParkDirect = () => {
    openFeaturedRoomDirect('shepherd-park', 'Shepherd Park');
  };

  const openMdAndersonLibraryDirect = () => {
    openFeaturedRoomDirect('md-anderson-library', 'MD Anderson Library');
  };

  const openAsgardGamesDirect = () => {
    openFeaturedRoomDirect('asgard-games', 'Asgard Games');
  };

  const openLolasDepotDirect = () => {
    openFeaturedRoomDirect('lolas-depot', "Lola's Depot");
  };

  // Onboarding v1 (`sq-onboarding-v1`): the welcome card's "Take me
  // to Agora" button. SAME path as tapping Agora's pin on the map
  // (MapView calls onEnterRoom(id, room) the same way) — Agora is
  // open-access (accessPolicy OPEN_ACCESS_ROOM_IDS), so no GPS gate
  // applies, and this bypasses nothing: if Agora ever left open
  // access, the button would hit the same too-far toast as the pin.
  const openAgoraDirect = () => {
    openFeaturedRoomDirect('agora-houston', 'Agora');
  };

  // Home Link v1 (`sq-home-link-v1`): one dispatcher for all five
  // landing-page room shortcuts. Signed in, the room opens right
  // away through the direct path (see resolveLandingRoomAction — the
  // ?openRoom= URL trick only works through the login transition,
  // because the openRoom effect fires when isLoggedIn flips; a
  // signed-in player tapping a shortcut would set the URL and nothing
  // would happen). Logged out, the existing flow is untouched: the
  // param survives the auth modal and the effect enters the room
  // once the player logs in.
  const openLandingRoom = (roomId, displayName) => {
    setShowLanding(false);
    setHomeLandingOpen(false);
    if (resolveLandingRoomAction({ isLoggedIn }) === 'direct') {
      openFeaturedRoomDirect(roomId, displayName);
    } else {
      window.history.replaceState({}, '', `${window.location.pathname}?openRoom=${roomId}`);
    }
  };

  // River Oaks Preview v1 (`sq-river-oaks-preview-v1`): the
  // landing page's River Oaks shortcut. It is NOT a room in
  // allRooms, so it cannot go through openLandingRoom /
  // openFeaturedRoomDirect (that would hit "not available yet").
  // Instead it hides the landing, opens the map, and turns the
  // preview on — MapView centers on the Barnes & Noble and
  // loads that area's OSM pins. Works for guests too (the map
  // is open to guests, same as Enter Map). TEMPORARY testing
  // arrangement: while the preview is on, entry checks measure
  // from the preview center (see riverOaksPreview.js).
  const openRiverOaksPreview = () => {
    setShowLanding(false);
    setHomeLandingOpen(false);
    setRiverOaksPreview(true);
    setActiveScene('world');
  };
  const clearRiverOaksPreview = () => {
    setRiverOaksPreview(false);
  };

  // Barnes & Noble Landing v1 (`sq-barnes-noble-landing-v1`):
  // the landing page's Barnes & Noble shortcut. It is NOT a
  // room in allRooms (it is an OSM place), so it cannot go
  // through openLandingRoom / openFeaturedRoomDirect (that
  // would hit "not available yet"). Instead it enters the
  // bookshop DIRECTLY — one tap, straight into the room, no
  // map stop: it hides the landing, turns the River Oaks
  // preview on (so the map stays in preview mode when the
  // player leaves the room, and the GPS gate stays lifted),
  // and calls the same handleEnterRoom path a pin tap uses,
  // with the POI constructed from the known OSM id and coords
  // (see riverOaksPreview.js) and an entryLocationOverride so
  // the gate measures from the preview center in this same
  // tick (the preview state has not committed yet). The room
  // id is the pin's id ('osm-2180297848'), so a button entry
  // and a pin entry land in the same room. Works for guests
  // too — there is no login gate here, same as the River Oaks
  // preview button.
  const openBarnesAndNoble = () => {
    setShowLanding(false);
    setHomeLandingOpen(false);
    setRiverOaksPreview(true);
    handleEnterRoom(BARNES_AND_NOBLE_ROOM_ID, BARNES_AND_NOBLE_POI, {
      entryLocationOverride: { latitude: RIVER_OAKS_CENTER.lat, longitude: RIVER_OAKS_CENTER.lng },
    });
  };

  // Onboarding v1: either welcome-card button dismisses the card
  // for good (the flag is set on dismiss AND on going to Agora).
  const dismissWelcome = () => {
    markWelcomeSeen();
    setWelcomeDismissed(true);
  };
  const goAgoraFromWelcome = () => {
    markWelcomeSeen();
    setWelcomeDismissed(true);
    openAgoraDirect();
  };

  const _THREE_DAYS = 3 * 24 * 60 * 60 * 1000;
  const _lastLocTs = parseInt(localStorage.getItem('sidequest_loc_ts') || '0', 10);
  const locCooldown = Date.now() - _lastLocTs < _THREE_DAYS;
  const locCooldownHours = Math.ceil((_lastLocTs + _THREE_DAYS - Date.now()) / 3600000);
  const avatarComplete = isAvatarOnboardingComplete(profile?.profile);
  const onboardingStepLabel = onboardingRequired ? 'Onboarding Step 2/2: Complete Avatar Setup' : null;
  const avatarStudioOpen = isLoggedIn && editingProfile;

  return (
    <div
      style={{
        position: 'relative',
        width: '100vw',
        minHeight: '100vh',
        height: isLoggedIn && !avatarStudioOpen ? '100vh' : 'auto',
        overflowX: 'hidden',
        overflowY: isLoggedIn && !avatarStudioOpen ? 'hidden' : 'auto',
        background: 'linear-gradient(180deg, #0f172a 0%, #1e293b 100%)',
        color: '#f8fafc',
        fontFamily: 'monospace',
      }}
    >

      {/* GPS block toast */}
      {gpsToast && (
        <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 9999, background: '#1e293b', border: '2px solid #ef4444', color: '#fca5a5', padding: '10px 20px', fontFamily: 'Courier New', fontSize: 13, maxWidth: 360, textAlign: 'center', boxShadow: '0 4px 20px #000' }}>
          📍 {gpsToast}
        </div>
      )}

      {/* Create room name prompt */}
      {!avatarStudioOpen && creatingRoom && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', zIndex: 10001, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setCreatingRoom(false)}>
          <div onClick={e => e.stopPropagation()} style={{ background: '#0f172a', border: '4px solid #fbbf24', padding: 28, maxWidth: 340, width: '100%', margin: 16, boxShadow: '8px 8px 0 #000', fontFamily: 'Courier New, monospace' }}>
            <div style={{ color: '#fbbf24', fontSize: 13, textTransform: 'uppercase', letterSpacing: 2, marginBottom: 16 }}>📍 Create a Place</div>
            <input
              autoFocus
              type="text"
              placeholder="Name this place…"
              value={newRoomName}
              onChange={e => setNewRoomName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && confirmCreateRoom()}
              maxLength={32}
              style={{ width: '100%', boxSizing: 'border-box', background: '#000', border: '2px solid #475569', padding: '10px 12px', color: '#f8fafc', fontFamily: 'Courier New, monospace', fontSize: 14, outline: 'none', marginBottom: 14 }}
            />
            {/* Category picker */}
            <div style={{ fontSize: 10, color: '#64748b', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 }}>Category</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 16 }}>
              {COMMUNITY_CATEGORIES.map(cat => (
                <button key={cat.id} onClick={() => setNewRoomCategory(cat.id)}
                  style={{ background: newRoomCategory === cat.id ? cat.color : '#1e293b', border: `2px solid ${newRoomCategory === cat.id ? cat.color : '#334155'}`, color: '#fff', padding: '4px 10px', fontFamily: 'Courier New, monospace', fontSize: 11, cursor: 'pointer', borderRadius: 4 }}>
                  {cat.emoji} {cat.label}
                </button>
              ))}
            </div>
            {/* Public toggle */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16, padding: '10px 12px', background: '#1e293b', border: `2px solid ${newRoomPublic && !locCooldown ? '#16a34a' : '#334155'}`, cursor: locCooldown ? 'not-allowed' : 'pointer', opacity: locCooldown && !newRoomPublic ? 0.5 : 1 }} onClick={() => !locCooldown && setNewRoomPublic(p => !p)}>
              <div style={{ width: 36, height: 20, background: newRoomPublic && !locCooldown ? '#16a34a' : '#475569', borderRadius: 10, position: 'relative', transition: 'background 0.2s' }}>
                <div style={{ position: 'absolute', top: 2, left: newRoomPublic && !locCooldown ? 18 : 2, width: 16, height: 16, background: '#fff', borderRadius: '50%', transition: 'left 0.2s' }} />
              </div>
              <div>
                <div style={{ color: newRoomPublic && !locCooldown ? '#4ade80' : '#94a3b8', fontSize: 12, fontWeight: 'bold' }}>
                  {locCooldown ? `⏳ Cooldown — ${locCooldownHours}h remaining` : newRoomPublic ? '🌍 Community — visible to everyone' : '🔒 Private — only you'}
                </div>
                <div style={{ color: '#475569', fontSize: 10 }}>
                  {locCooldown ? '1 community location per 3 days' : newRoomPublic ? "Appears on all users' maps" : 'Share via invite link to add others'}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={confirmCreateRoom} style={{ flex: 1, padding: '10px 0', background: '#16a34a', border: '2px solid #000', boxShadow: '2px 2px 0 #000', color: '#fff', fontWeight: 'bold', fontFamily: 'Courier New, monospace', fontSize: 12, cursor: 'pointer', textTransform: 'uppercase' }}>
                Create
              </button>
              <button onClick={() => setCreatingRoom(false)} style={{ padding: '10px 16px', background: 'none', border: '2px solid #334155', color: '#94a3b8', fontFamily: 'Courier New, monospace', fontSize: 12, cursor: 'pointer' }}>
                Cancel
              </button>
            </div>
            {/* Two Places v1 (`sq-two-places-v1`): Create your place
                lives in the same flow as Create a Place, at your
                current location. Up to two places per player — once
                two exist this whole block is GONE (not disabled, not
                relabelled). The name comes from the input above;
                blank defaults to "Your Place" / "Your Place 2".
                There is no teleport home any more: you enter your
                places from the map when you are next to them. */}
            {homeCount < 2 && (
              <div style={{ marginTop: 16, borderTop: '2px solid #334155', paddingTop: 14 }}>
                <div style={{ fontSize: 10, color: '#64748b', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 }}>— or —</div>
                <button onClick={confirmCreatePlace} style={{ width: '100%', padding: '10px 0', background: '#7c3aed', border: '2px solid #000', boxShadow: '2px 2px 0 #000', color: '#fff', fontWeight: 'bold', fontFamily: 'Courier New, monospace', fontSize: 12, cursor: 'pointer', textTransform: 'uppercase' }}>
                  🏠 Create your place here
                </button>
                <div style={{ color: '#64748b', fontSize: 10, marginTop: 8 }}>Your private place, at your current location. Two places per player — once you have two, this option disappears. You enter your places from the map when you are next to them.</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Invite copied toast */}
      {!avatarStudioOpen && inviteToast && (
        <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 9999, background: '#16a34a', border: '2px solid #000', color: '#fff', padding: '10px 20px', fontFamily: 'Courier New', fontSize: 13, boxShadow: '0 4px 20px #000' }}>
          ✓ Invite link copied!
        </div>
      )}

      {/* Home Link v1 (`sq-home-link-v1`): the landing used to render
          only when logged out (`!isLoggedIn && showLanding`), so a
          signed-in player could never get back to it. The gate is now
          the shared shouldShowLanding() truth table: logged out, it
          behaves exactly as before; signed in, the landing shows only
          when the player asked for it from the map (homeLandingOpen),
          so a returning session never lands on the front door. The
          auth-modal gate below is UNCHANGED. */}
      {shouldShowLanding({ isLoggedIn, showLanding, homeLandingOpen }) && (
        <RetroLandingPage
          onEnter={() => { setShowLanding(false); setHomeLandingOpen(false); }}
          onOpenShepherdPark={() => openLandingRoom('shepherd-park', 'Shepherd Park')}
          onOpenMdAndersonLibrary={() => openLandingRoom('md-anderson-library', 'MD Anderson Library')}
          onOpenAsgardGames={() => openLandingRoom('asgard-games', 'Asgard Games')}
          onOpenLolasDepot={() => openLandingRoom('lolas-depot', "Lola's Depot")}
          onOpenAgora={() => openLandingRoom('agora-houston', 'Agora')}
          onOpenAgoraPractice={() => openLandingRoom('agora-practice', 'Agora Practice')}
          onOpenRiverOaks={openRiverOaksPreview}
          onOpenBarnesAndNoble={openBarnesAndNoble}
        />
      )}

      {!isLoggedIn && !showLanding && <RetroAuthModal onLogin={handleLogin} />}

      {avatarStudioOpen && (
        <AvatarStudioPage
          formData={editForm}
          setFormData={setEditForm}
          profileError={profileError}
          onSave={saveEditProfile}
          onCancel={onboardingRequired ? null : () => setEditingProfile(false)}
          onForceEnter={onboardingRequired ? forceEnterWorld : null}
          onboardingRequired={onboardingRequired}
        />
      )}

      {isLoggedIn && !avatarStudioOpen && (
        <div style={{ height: '100%', display: 'flex', flexDirection: 'column', padding: 20, boxSizing: 'border-box', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #64748b', paddingBottom: 8 }}>
            <div>
              <div style={{ fontSize: 12, color: '#fbbf24', letterSpacing: 2, textTransform: 'uppercase' }}>Side Quest</div>
              <h1 style={{ margin: '4px 0 0', fontSize: 24 }}>{worldTitle}</h1>
            </div>
            <div style={{ textAlign: 'right', fontSize: 12, color: '#cbd5e1' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
                {profile?.profile?.photo && (
                  <img src={profile.profile.photo} alt="profile" style={{ width: 24, height: 24, borderRadius: '50%', border: '1px solid #fbbf24' }} />
                )}
                <div style={{ color: '#fbbf24', fontWeight: 'bold' }}>
                  {profile?.mode === 'guest' ? 'Guest Traveler' : profile?.profile?.characterName || profile?.profile?.email?.split('@')[0] || 'Traveler'}
                </div>
                {/* Top Buttons Enlarge v1 (`sq-top-buttons-enlarge-v1`): the
                    edit button is enlarged and renamed to "edit avatar" so
                    it is easy to tap. */}
                {/* Top Buttons Enlarge v1.1 (`sq-top-buttons-enlarge-v1.1`):
                    a little bigger again (fontSize 16, 8px 14px padding) and
                    the font is brilliant blue (#38bdf8) so it is not hidden
                    in the dark background. */}
                <button onClick={openEditProfile} style={{ background: 'none', border: '1px solid #334155', color: '#38bdf8', fontSize: 16, cursor: 'pointer', padding: '8px 14px', fontFamily: 'monospace' }}>
                  edit avatar
                </button>
              </div>
              <button
                type="button"
                onClick={openEditProfile}
                style={{ marginTop: 4, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '2px 8px', border: `1px solid ${avatarComplete ? '#16a34a' : '#ef4444'}`, color: avatarComplete ? '#86efac' : '#fca5a5', background: avatarComplete ? 'rgba(20,83,45,0.35)' : 'rgba(127,29,29,0.35)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: 'pointer', fontFamily: 'monospace' }}
                title="Open avatar settings"
              >
                <span>{avatarComplete ? 'Avatar Complete' : 'Avatar Incomplete'}</span>
              </button>
              {onboardingStepLabel && (
                <div style={{ marginTop: 4, border: '1px solid #f59e0b', color: '#fde68a', background: 'rgba(120,53,15,0.35)', padding: '2px 8px', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  {onboardingStepLabel}
                </div>
              )}
              <div>{isLocating ? 'Scanning the land…' : isInsideVenue ? 'Within the sacred bounds' : 'Outside the marked realm'}</div>
              {error && (
                <div style={{ marginTop: 4, color: '#fca5a5', maxWidth: 260 }}>
                  {error}
                  <button
                    type="button"
                    onClick={retryLocation}
                    style={{ display: 'block', marginTop: 6, background: '#7f1d1d', border: '1px solid #ef4444', color: '#fee2e2', fontSize: 10, cursor: 'pointer', padding: '4px 8px', fontFamily: 'monospace', textTransform: 'uppercase' }}
                  >
                    Retry Location
                  </button>
                </div>
              )}
              <button
                onClick={openShepherdParkDirect}
                style={{ marginTop: 4, background: '#0f172a', border: '1px solid #38bdf8', color: '#bae6fd', fontSize: 10, cursor: 'pointer', padding: '2px 6px', fontFamily: 'monospace', textTransform: 'uppercase' }}
              >
                Open Shepherd Park
              </button>
              {/* Top Buttons Enlarge v1 (`sq-top-buttons-enlarge-v1`): the
                  Log out button is enlarged to match the edit avatar button. */}
              {/* Top Buttons Enlarge v1.1 (`sq-top-buttons-enlarge-v1.1`):
                  a little bigger again (fontSize 16, 8px 14px padding) and
                  the font is brilliant blue (#38bdf8) to match edit avatar. */}
              <button onClick={handleLogout} style={{ marginTop: 4, background: 'none', border: '1px solid #334155', color: '#38bdf8', fontSize: 16, cursor: 'pointer', padding: '8px 14px', fontFamily: 'monospace', textTransform: 'uppercase' }}>
                Log out
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 16, flex: 1, minHeight: 0 }}>
            {activeScene === 'world' ? (
              /* Map view fills the main area */
              <div style={{ flex: 1, borderRadius: 12, overflow: 'hidden', border: '2px solid #334155', position: 'relative' }}>
                <Suspense fallback={<div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#94a3b8', background: '#0f172a' }}>Loading map…</div>}>
                  {/* Places Sync v1 (`sq-places-sync-v1`): MapView
                      builds its pins once on mount, so a place that
                      arrives from another device would not appear
                      until the next mount. The key changes only when
                      the merged place list changes, so the map
                      remounts exactly then — with both pins — and
                      never on the routine 30s re-syncs. */}
                  <MapView
                    key={`places-${placesVersion}`}
                    location={location}
                    rooms={allRooms.map((r) => ({ ...r, radiusMeters: r.radiusMeters || r.radius || ENTRY_RADIUS_METERS }))}
                    onEnterRoom={handleEnterRoom}
                    // River Oaks Preview v1 (`sq-river-oaks-preview-v1`):
                    // the preview center (or null). MapView centers
                    // on it and loads its OSM pins while it is set;
                    // the GPS `location` above is unchanged.
                    previewCenter={riverOaksPreview ? RIVER_OAKS_CENTER : null}
                    onClearPreview={clearRiverOaksPreview}
                  />
                </Suspense>
                {/* Create room at current GPS location */}
                {/* River Oaks Preview v1 (`sq-river-oaks-preview-v1`):
                    hidden while previewing — the button creates a
                    room at the real GPS location, which would be
                    confusing while the map is showing River Oaks. */}
                {location && !isLocating && !riverOaksPreview ? (
                  <button
                    onClick={handleCreateRoom}
                    style={{ position: 'absolute', top: 12, left: 12, zIndex: 1000, background: '#fbbf24', border: 'none', padding: '8px 14px', fontWeight: 'bold', cursor: 'pointer', fontFamily: 'Courier New', fontSize: 12, boxShadow: '2px 2px 0 #000' }}>
                    + Create room here
                  </button>
                ) : riverOaksPreview ? (
                  null
                ) : (
                  <div style={{ position: 'absolute', top: 12, left: 12, zIndex: 1000, background: '#1e293b', border: '1px solid #475569', padding: '8px 14px', fontFamily: 'Courier New', fontSize: 11, color: '#64748b', boxShadow: '2px 2px 0 #000' }}>
                    📍 Waiting for GPS…
                  </div>
                )}
                {/* Return Home v1 (`sq-return-home-v1`): "← Return home"
                    on the MAP — the old Home button, same spot, same
                    amber style, clearer label. Rooms have the same
                    "← Return home" button now (it replaced the old
                    return-to-map button), so both map and room go to
                    the landing page. Same amber style as "+ Create room
                    here", top-right so the two never collide (the
                    map's centred title chip sits between them).
                    Shows the RetroLandingPage again: sets the flag
                    AND showLanding — the gate needs both for a
                    signed-in player. The landing's Enter button takes
                    you straight back to this map. */}
                <button
                  type="button"
                  data-home-link={HOME_LINK_MARKER_V1}
                  title="Back to the landing page"
                  onClick={() => { setHomeLandingOpen(true); setShowLanding(true); }}
                  style={{ position: 'absolute', top: 12, right: 12, zIndex: 1000, background: '#fbbf24', border: 'none', padding: '8px 14px', fontWeight: 'bold', cursor: 'pointer', fontFamily: 'Courier New', fontSize: 12, boxShadow: '2px 2px 0 #000' }}>
                  ← Return home
                </button>
                {/* Onboarding v1 (`sq-onboarding-v1`): the welcome card.
                    First visit only (per browser — guests included):
                    once dismissed, welcomeDismissed stays true for
                    the session and hasSeenWelcome() keeps it gone on
                    every return visit. Copy lives in onboarding.js. */}
                {!welcomeDismissed && (
                  <div style={{ position: 'absolute', top: 56, left: '50%', transform: 'translateX(-50%)', zIndex: 1001, width: 'min(420px, calc(100% - 24px))', background: '#111827', border: '2px solid #fbbf24', boxShadow: '6px 6px 0 #000', padding: 18, color: '#f8fafc', fontFamily: 'Courier New, monospace' }}>
                    <h2 style={{ margin: '0 0 6px', color: '#fbbf24', fontSize: 20 }}>{WELCOME_TITLE}</h2>
                    <div style={{ fontSize: 13, lineHeight: 1.5, color: '#e2e8f0' }}>{WELCOME_BODY}</div>
                    <div style={{ marginTop: 10, fontSize: 13, lineHeight: 1.5, color: '#fde68a' }}>{WELCOME_FIRST_STEP}</div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                      <button onClick={goAgoraFromWelcome} style={{ flex: 1, padding: '10px 12px', background: '#fbbf24', color: '#111827', border: '2px solid #111827', cursor: 'pointer', fontWeight: 'bold', fontFamily: 'inherit', fontSize: 13 }}>{WELCOME_GO_LABEL}</button>
                      <button onClick={dismissWelcome} style={{ padding: '10px 12px', background: 'transparent', color: '#cbd5e1', border: '1px solid #475569', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13 }}>{WELCOME_DISMISS_LABEL}</button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ flex: 1, border: '2px solid #334155', borderRadius: 12, overflow: 'hidden', position: 'relative' }}>
                <Suspense fallback={<div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#94a3b8', background: '#0f172a' }}>Loading room…</div>}>
                  {/* Mailbox v1.1 (`sq-mailbox-v1.1`): the pocket's
                      "Go to my mailbox" button enters the mailbox
                      room through openFeaturedRoomDirect — the same
                      path as tapping the room's pin on the map
                      (handleEnterRoom with the canonical room, GPS
                      gates included). */}
                  {/* Create Event top bar (`sq-create-event-topbar-v1`):
                      "+ Create event" used to live here as an overlay
                      (top:12, left:12, zIndex 1001) and covered
                      "Return home" in the room's top bar. It is in
                      the top bar now — VillageCanvas renders it from
                      the onCreateEvent prop below. */}
                  <VillageCanvas room={osmRoom ? { ...osmRoom, id: osmRoom.id } : activeRoom} venueEvents={venueEvents} canManageVenue={venuePermissions.canManage} isModerator={venuePermissions.isModerator} profile={profile} location={location} onLeave={() => { setActiveScene('world'); setOsmRoom(null); }} onReturnHome={() => { setHomeLandingOpen(true); setShowLanding(true); setActiveScene('world'); setOsmRoom(null); }} onEnterRoom={(roomId, displayName) => openFeaturedRoomDirect(roomId, displayName)} onCreateEvent={openCreateEvent} />
                </Suspense>
                {(activeRoom?.kind === 'user-created' || activeRoom?.kind === 'community') && (activeRoom.ownerId === (profile?.profile?.email || profile?.mode || 'guest') || activeRoom.ownerId === (profile?.profile?.characterName || '')) && (
                  <button
                    onClick={() => handleDeleteRoom(activeRoom)}
                    style={{ position: 'absolute', bottom: 16, left: 12, zIndex: 1000, background: '#7f1d1d', border: '1px solid #ef4444', color: '#fecaca', padding: '6px 12px', fontFamily: 'Courier New', fontSize: 11, cursor: 'pointer', boxShadow: '2px 2px 0 #000' }}>
                    🗑 Delete room
                  </button>
                )}
                {/* Invite button for user-created private rooms */}
                {activeRoom?.kind === 'user-created' && (
                  <button
                    onClick={() => {
                      const link = `${window.location.origin}${window.location.pathname}?invite=${encodeURIComponent(JSON.stringify(activeRoom))}`;
                      try {
                        navigator.clipboard.writeText(link).then(() => {
                          setInviteToast(true);
                          setTimeout(() => setInviteToast(null), 2500);
                        }).catch(() => {
                          prompt('Copy this invite link:', link);
                        });
                      } catch {
                        prompt('Copy this invite link:', link);
                      }
                    }}
                    style={{ position: 'absolute', bottom: 16, right: 12, zIndex: 1000, background: '#1e293b', border: '1px solid #fbbf24', color: '#fbbf24', padding: '6px 12px', fontFamily: 'Courier New', fontSize: 11, cursor: 'pointer', boxShadow: '2px 2px 0 #000' }}>
                    🔗 Copy invite link
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {creatingEvent && activeRoom && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(2,6,23,0.75)', display: 'grid', placeItems: 'center', padding: 20 }}>
          <form onSubmit={submitCreateEvent} style={{ width: 'min(440px, 100%)', background: '#111827', border: '2px solid #fbbf24', boxShadow: '6px 6px 0 #000', padding: 18, color: '#f8fafc', fontFamily: 'Courier New, monospace' }}>
            <h2 style={{ margin: '0 0 4px', color: '#fbbf24', fontSize: 20 }}>Create event</h2>
            <div style={{ marginBottom: 14, color: '#94a3b8', fontSize: 11 }}>{activeRoom.name || 'This location'}</div>
            <label style={{ display: 'block', marginBottom: 10, fontSize: 11 }}>Title<input required maxLength={80} value={eventForm.title} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} style={{ display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 4, padding: 8, background: '#020617', color: '#fff', border: '1px solid #475569', fontFamily: 'inherit' }} /></label>
            <label style={{ display: 'block', marginBottom: 10, fontSize: 11 }}>What is happening?<textarea required maxLength={240} value={eventForm.description} onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })} style={{ display: 'block', width: '100%', boxSizing: 'border-box', minHeight: 70, marginTop: 4, padding: 8, resize: 'vertical', background: '#020617', color: '#fff', border: '1px solid #475569', fontFamily: 'inherit' }} /></label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={{ fontSize: 11 }}>Starts<input required type="datetime-local" value={eventForm.startsAt} onChange={(e) => setEventForm({ ...eventForm, startsAt: e.target.value })} style={{ display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 4, padding: 7, background: '#020617', color: '#fff', border: '1px solid #475569', fontFamily: 'inherit' }} /></label>
              <label style={{ fontSize: 11 }}>Ends<input required type="datetime-local" value={eventForm.endsAt} onChange={(e) => setEventForm({ ...eventForm, endsAt: e.target.value })} style={{ display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 4, padding: 7, background: '#020617', color: '#fff', border: '1px solid #475569', fontFamily: 'inherit' }} /></label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <button type="button" onClick={() => setCreatingEvent(false)} style={{ padding: '8px 12px', background: 'transparent', color: '#cbd5e1', border: '1px solid #475569', cursor: 'pointer', fontFamily: 'inherit' }}>Cancel</button>
              <button type="submit" style={{ padding: '8px 12px', background: '#fbbf24', color: '#111827', border: '2px solid #111827', cursor: 'pointer', fontWeight: 'bold', fontFamily: 'inherit' }}>Publish event</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default App;


