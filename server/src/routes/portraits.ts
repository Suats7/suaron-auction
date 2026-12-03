import { Router } from 'express';
import type { IRepository } from '../db/repository.ts';
import type { PortraitResolver } from '../services/portraitResolver.ts';

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function sanitizeHexColor(color: string | undefined, fallback: string): string {
  if (!color) return fallback;
  return /^#[0-9A-Fa-f]{6}$/.test(color) ? color : fallback;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0);
  if (parts.length === 0) return 'SA';
  if (parts.length === 1) {
    return (parts[0] ?? 'SA').slice(0, 2).toUpperCase();
  }
  const first = parts[0]?.[0] ?? 'S';
  const last = parts[parts.length - 1]?.[0] ?? 'A';
  return `${first}${last}`.toUpperCase();
}

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function buildPortraitSvg(params: {
  name: string;
  subtitle: string;
  accent: string;
  badgeText: string;
  photoDataUri?: string | null;
}): string {
  const [rawBaseName, rawVariantLabel] = params.name.split(' · ');
  const baseName = (rawBaseName ?? params.name).trim() || params.name;
  const variantLabel = rawVariantLabel?.trim();
  const displayName = baseName.slice(0, 30);
  const safeName = escapeXml(displayName);
  const subtitleSource = variantLabel || params.subtitle;
  const safeSubtitle = escapeXml(subtitleSource.slice(0, 34));
  const safeBadge = escapeXml(params.badgeText.slice(0, 20));
  const accent = sanitizeHexColor(params.accent, '#F5C542');
  const initials = escapeXml(getInitials(baseName));
  const seed = hashString(params.name + params.subtitle);
  const serialNo = String((seed % 899) + 100);
  const hueOffset = seed % 360;
  const secondary = `hsl(${hueOffset}, 82%, 58%)`;
  const titleFontSize = displayName.length > 21 ? 19 : 23;
  const safePhotoUri =
    params.photoDataUri && params.photoDataUri.startsWith('data:image/')
      ? escapeXml(params.photoDataUri)
      : null;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500" width="400" height="500" role="img" aria-label="${safeName}">
  <defs>
    <linearGradient id="studioBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#090B10"/>
      <stop offset="50%" stop-color="#141925"/>
      <stop offset="100%" stop-color="#0A0D14"/>
    </linearGradient>
    <pattern id="carbon" width="12" height="12" patternUnits="userSpaceOnUse">
      <rect width="12" height="12" fill="none"/>
      <path d="M0 6 L6 0 L12 6 L6 12 Z" fill="#FFFFFF" fill-opacity="0.025"/>
      <path d="M0 0 L6 6 L0 12" stroke="#000000" stroke-opacity="0.35" stroke-width="1" fill="none"/>
    </pattern>
    <radialGradient id="spotlight" cx="50%" cy="38%" r="54%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.42"/>
      <stop offset="52%" stop-color="${secondary}" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="#090B10" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="goldFrame" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${accent}"/>
      <stop offset="48%" stop-color="#F5C542"/>
      <stop offset="100%" stop-color="${secondary}"/>
    </linearGradient>
    <linearGradient id="metallicSheen" x1="0%" y1="0%" x2="100%" y2="40%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.14"/>
      <stop offset="45%" stop-color="#FFFFFF" stop-opacity="0.02"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="photoTopVignette" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#090B10" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#090B10" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="photoBottomFade" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#090B10" stop-opacity="0"/>
      <stop offset="55%" stop-color="#090B10" stop-opacity="0.62"/>
      <stop offset="100%" stop-color="#090B10" stop-opacity="0.96"/>
    </linearGradient>
    <clipPath id="portraitFrameClip">
      <polygon points="28,14 372,14 386,28 386,472 372,486 28,486 14,472 14,28"/>
    </clipPath>
  </defs>

  <rect width="400" height="500" rx="20" fill="url(#studioBg)"/>
  <rect width="400" height="500" rx="20" fill="url(#carbon)"/>
  <rect width="400" height="500" rx="20" fill="url(#spotlight)"/>

  ${
    safePhotoUri
      ? `<g clip-path="url(#portraitFrameClip)">
    <image href="${safePhotoUri}" x="16" y="16" width="368" height="395" preserveAspectRatio="xMidYMin slice"/>
    <rect x="14" y="14" width="372" height="92" fill="url(#photoTopVignette)"/>
    <rect x="14" y="236" width="372" height="250" fill="url(#photoBottomFade)"/>
  </g>`
      : `<!-- Broadcast Diagonal Speed Slashes -->
  <g opacity="0.18">
    <polygon points="270,0 325,0 140,500 85,500" fill="${accent}"/>
    <polygon points="338,0 358,0 173,500 153,500" fill="#F5C542"/>
  </g>

  <!-- Center Telemetry Crosshair & Hex Crest -->
  <g stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="1">
    <line x1="48" y1="205" x2="98" y2="205"/>
    <line x1="302" y1="205" x2="352" y2="205"/>
    <line x1="200" y1="78" x2="200" y2="108"/>
    <line x1="200" y1="302" x2="200" y2="332"/>
  </g>

  <polygon
    points="200,98 292,151 292,259 200,312 108,259 108,151"
    fill="#0D111A"
    fill-opacity="0.92"
    stroke="url(#goldFrame)"
    stroke-width="3"
  />
  <polygon
    points="200,112 279,158 279,252 200,298 121,252 121,158"
    fill="#151B28"
    stroke="#FFFFFF"
    stroke-opacity="0.12"
    stroke-width="1.2"
  />

  <text x="200" y="226" text-anchor="middle" font-family="'Chakra Petch', 'Space Grotesk', Arial, sans-serif" font-size="64" font-weight="700" fill="#FFFFFF" letter-spacing="3">
    ${initials}
  </text>`
  }

  <!-- Chamfered Outer Metallic Frame -->
  <polygon
    points="28,14 372,14 386,28 386,472 372,486 28,486 14,472 14,28"
    fill="none"
    stroke="url(#goldFrame)"
    stroke-width="2.5"
    stroke-opacity="0.92"
  />
  <polygon
    points="34,24 366,24 376,34 376,466 366,476 34,476 24,466 24,34"
    fill="none"
    stroke="#FFFFFF"
    stroke-width="1"
    stroke-opacity="0.14"
  />

  <!-- Top Broadcast Header Strip -->
  <polygon points="34,34 226,34 214,62 34,62" fill="#0B0D12" fill-opacity="0.92" stroke="${accent}" stroke-opacity="0.78"/>
  <rect x="34" y="34" width="6" height="28" fill="#F5C542"/>
  <text x="128" y="52" text-anchor="middle" font-family="'Chakra Petch', 'Segoe UI', Arial, sans-serif" font-size="11" font-weight="700" fill="#F5C542" letter-spacing="1.4">
    ${safeBadge}
  </text>

  <polygon points="292,34 366,34 366,62 280,62" fill="#0B0D12" fill-opacity="0.9" stroke="#FFFFFF" stroke-opacity="0.18"/>
  <text x="326" y="52" text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="11" font-weight="700" fill="#E5E7EB">
    NO.${serialNo}
  </text>

  <!-- TV Lower-Third Nameplate -->
  <polygon points="34,352 366,352 366,456 34,456" fill="#0A0D13" fill-opacity="0.94" stroke="#FFFFFF" stroke-opacity="0.16"/>
  <polygon points="34,352 366,352 366,360 34,360" fill="url(#goldFrame)"/>
  <rect x="34" y="360" width="8" height="96" fill="${accent}"/>

  <text x="206" y="402" text-anchor="middle" font-family="'Chakra Petch', 'Space Grotesk', Arial, sans-serif" font-size="${titleFontSize}" font-weight="700" fill="#FFFFFF">
    ${safeName}
  </text>
  <text x="206" y="432" text-anchor="middle" font-family="'Inter', 'Segoe UI', Arial, sans-serif" font-size="13" font-weight="600" fill="#F5C542" letter-spacing="0.6">
    ${safeSubtitle}
  </text>

  <!-- Subtle Studio Specular Top Glare -->
  <polygon points="0,0 400,0 400,175 0,95" fill="url(#metallicSheen)"/>
</svg>`;
}

export function createPortraitsRouter(
  repo: IRepository,
  portraitResolver?: PortraitResolver
): Router {
  const router = Router();

  router.get('/:file', async (req, res) => {
    const rawFile = req.params.file ?? '';
    const charId = rawFile.endsWith('.svg') ? rawFile.slice(0, -4) : rawFile;
    const cachedOnly = req.query.cached === '1';

    let name =
      typeof req.query.name === 'string' && req.query.name.trim()
        ? req.query.name.trim()
        : 'SUARON KARTI';
    let subtitle = 'SUARON BROADCAST';
    let accent =
      typeof req.query.accent === 'string' ? req.query.accent : '#F5C542';
    let badgeText = 'SUARON EDITION';
    let categorySlug = 'genel';
    let photoDataUri: string | null = null;

    if (charId && charId !== 'preview') {
      const character = await repo.getCharacterById(charId);
      if (character) {
        name = character.name;
        const category = await repo.getCategoryById(character.categoryId);
        if (category) {
          subtitle = category.name;
          accent = category.accentColor;
          categorySlug = category.slug;
          badgeText = category.slug.toUpperCase().replaceAll('-', ' ');
        }
        if (portraitResolver) {
          photoDataUri = await portraitResolver.getPortraitDataUri({
            name,
            categorySlug,
            cachedOnly,
          });
        }
      }
    }

    const svg = buildPortraitSvg({
      name,
      subtitle,
      accent,
      badgeText,
      photoDataUri,
    });
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; img-src data:; style-src 'unsafe-inline'"
    );
    res.setHeader(
      'Cache-Control',
      photoDataUri ? 'public, max-age=86400' : 'public, max-age=30'
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(svg);
  });

  return router;
}
