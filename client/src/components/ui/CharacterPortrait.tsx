import { useEffect, useRef, useState } from 'react';

interface CharacterPortraitProps {
  name: string;
  imageUrl?: string;
  accentColor?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  interactive3d?: boolean;
  foilTone?: 'gold' | 'blue' | 'red';
  lotLabel?: string;
  cachedOnly?: boolean;
}

function appendPortraitVersion(url: string, cachedOnly = false): string {
  if (!url.startsWith('/api/portraits/')) return url;
  const separator = url.includes('?') ? '&' : '?';
  return cachedOnly ? `${url}${separator}v=3&cached=1` : `${url}${separator}v=3`;
}

function getPortraitInitials(name: string): string {
  const baseName = (name.split(' · ')[0] ?? name).trim();
  const parts = baseName.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SA';
  if (parts.length === 1) return (parts[0] ?? 'SA').slice(0, 2).toUpperCase();
  return `${parts[0]?.[0] ?? 'S'}${parts[parts.length - 1]?.[0] ?? 'A'}`.toUpperCase();
}

export function CharacterPortrait({
  name,
  imageUrl,
  accentColor = '#F5C542',
  className = '',
  size = 'lg',
  interactive3d = false,
  foilTone = 'gold',
  lotLabel,
  cachedOnly = false,
}: CharacterPortraitProps) {
  const fallbackSrc = `/api/portraits/preview.svg?name=${encodeURIComponent(
    name || 'SUARON'
  )}&accent=${encodeURIComponent(accentColor)}&v=3`;

  const resolvedInitial = imageUrl?.trim()
    ? appendPortraitVersion(imageUrl.trim(), cachedOnly)
    : fallbackSrc;

  const [src, setSrc] = useState(resolvedInitial);
  const cardRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    setSrc(
      imageUrl?.trim()
        ? appendPortraitVersion(imageUrl.trim(), cachedOnly)
        : fallbackSrc
    );
  }, [imageUrl, fallbackSrc, cachedOnly]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive3d || !cardRef.current || e.pointerType === 'touch') return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const rx = ((0.5 - py) * 14).toFixed(2);
    const ry = ((px - 0.5) * 16).toFixed(2);
    const mx = `${(px * 100).toFixed(1)}%`;
    const my = `${(py * 100).toFixed(1)}%`;

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const el = cardRef.current;
      if (!el) return;
      el.style.setProperty('--rx', `${rx}deg`);
      el.style.setProperty('--ry', `${ry}deg`);
      el.style.setProperty('--mx', mx);
      el.style.setProperty('--my', my);
      el.style.setProperty('--foil-opacity', '0.58');
    });
  };

  const handlePointerLeave = () => {
    if (!interactive3d || !cardRef.current) return;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    const el = cardRef.current;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--mx', '50%');
    el.style.setProperty('--my', '35%');
    el.style.setProperty('--foil-opacity', '0.24');
  };

  const sizeClass =
    size === 'sm'
      ? 'h-12 w-10 rounded-lg'
      : size === 'md'
        ? 'h-20 w-16 rounded-xl'
        : 'w-full max-w-[260px] aspect-[4/5] rounded-2xl';

  const toneBorder =
    foilTone === 'blue'
      ? 'border-[#2196F3]/65 shadow-[0_18px_42px_rgba(33,150,243,0.22)]'
      : foilTone === 'red'
        ? 'border-[#F44336]/65 shadow-[0_18px_42px_rgba(244,67,54,0.22)]'
        : 'border-[#F5C542]/55 shadow-[0_18px_42px_rgba(245,197,66,0.18)]';

  const initials = getPortraitInitials(name || 'SUARON');

  const cardBody = (
    <div
      ref={cardRef}
      onPointerMove={interactive3d ? handlePointerMove : undefined}
      onPointerLeave={interactive3d ? handlePointerLeave : undefined}
      className={`foil-card-inner relative overflow-hidden border bg-[#0B0D12] ${
        interactive3d ? toneBorder : 'border-white/15'
      } ${sizeClass} ${className}`}
    >
      {/* Static initials backdrop so portrait stays visible while SVG loads */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-0 flex flex-col items-center justify-center bg-gradient-to-br from-[#141925] via-[#0D111A] to-[#090B10] p-2 text-center"
      >
        <span
          className={`font-display flex items-center justify-center rounded-xl border border-[#F5C542]/45 bg-[#151B28] font-bold tracking-wider text-white ${
            size === 'sm'
              ? 'h-7 w-7 text-[10px]'
              : size === 'md'
                ? 'h-10 w-10 text-xs'
                : 'h-14 w-14 text-lg'
          }`}
          style={{ borderColor: accentColor }}
        >
          {initials}
        </span>
      </div>

      <img
        src={src}
        alt={name}
        loading={size === 'lg' ? 'eager' : 'lazy'}
        onError={() => {
          if (src !== fallbackSrc) {
            setSrc(fallbackSrc);
          }
        }}
        className="relative z-[1] block h-full w-full object-cover"
      />

      {interactive3d ? (
        <>
          <div className="foil-sheen z-[2]" aria-hidden="true" />
          <div className="foil-prism z-[2]" aria-hidden="true" />
          {lotLabel ? (
            <div className="broadcast-skew pointer-events-none absolute right-2.5 bottom-2.5 z-[2] border border-[#F5C542]/60 bg-[#0B0D12]/90 px-2 py-0.5 shadow-lg">
              <span className="broadcast-unskew font-mono-num block text-[10px] font-extrabold tracking-wider text-[#F5C542]">
                {lotLabel}
              </span>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );

  if (!interactive3d) {
    return cardBody;
  }

  return <div className="foil-card-stage">{cardBody}</div>;
}
