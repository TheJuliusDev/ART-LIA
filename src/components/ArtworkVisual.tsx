import { Pause, Play, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Artwork } from '../types/artelia';

interface ArtworkVisualProps {
  artwork: Artwork;
  className?: string;
  interactiveAudio?: boolean;
  forcedAspectClass?: string;
}

export function ArtworkVisual({
  artwork,
  className = '',
  interactiveAudio = false,
  forcedAspectClass,
}: ArtworkVisualProps) {
  const [imageError, setImageError] = useState(false);
  const [playingAudio, setPlayingAudio] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioTimerRef = useRef<number | null>(null);

  const primaryMedia = artwork.media[0];
  const hasRealMedia = Boolean(primaryMedia?.mediaUrl) && !imageError;

  const stopAudio = useCallback(() => {
    if (audioTimerRef.current !== null) {
      window.clearTimeout(audioTimerRef.current);
      audioTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setPlayingAudio(false);
  }, []);

  useEffect(() => {
    setImageError(false);
    stopAudio();
  }, [artwork.id, primaryMedia?.mediaUrl, stopAudio]);

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, [stopAudio]);

  const aspectClass =
    forcedAspectClass ||
    (primaryMedia?.aspectRatio === '3:4'
      ? 'aspect-[3/4]'
      : primaryMedia?.aspectRatio === '1:1'
        ? 'aspect-square'
        : primaryMedia?.aspectRatio === '16:9'
          ? 'aspect-video'
          : 'aspect-[4/3]');

  if (hasRealMedia && primaryMedia.mimeType.startsWith('video/')) {
    return (
      <div
        className={`relative overflow-hidden bg-[#EAE0D5] dark:bg-[#24201D] ${aspectClass} ${className}`}
      >
        <video
          src={primaryMedia.mediaUrl}
          controls={interactiveAudio}
          autoPlay={!interactiveAudio}
          loop
          muted={!interactiveAudio}
          playsInline
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  if (hasRealMedia && !primaryMedia.mimeType.startsWith('audio/')) {
    return (
      <div
        className={`relative overflow-hidden bg-[#EAE0D5] dark:bg-[#24201D] ${aspectClass} ${className}`}
      >
        <img
          src={primaryMedia.mediaUrl}
          alt={artwork.title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImageError(true)}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const variant = primaryMedia?.generativeVariant || 'kinetic-grid';

  const handleToggleAudioTone = () => {
    if (playingAudio) {
      stopAudio();
      return;
    }
    stopAudio();
    setPlayingAudio(true);
    try {
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(146.83, now);
      osc2.frequency.setValueAtTime(220.0, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.4);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 2.5);
      osc2.stop(now + 2.5);
      audioTimerRef.current = window.setTimeout(() => {
        stopAudio();
      }, 2500);
    } catch {
      stopAudio();
    }
  };

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden border border-[#E8DDD3] bg-[#F2E8DC] p-5 text-[#211816] dark:border-[#39312C] dark:bg-[#1F1B18] dark:text-[#F7EFE6] ${aspectClass} ${className}`}
    >
      {variant === 'type-specimen' && (
        <svg
          viewBox="0 0 300 400"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <rect width="300" height="400" className="fill-[#EFE4D7] dark:fill-[#1D1917]" />
          <line x1="28" y1="0" x2="28" y2="400" stroke="#F04432" strokeWidth="1" opacity="0.45" />
          <line x1="0" y1="130" x2="300" y2="130" stroke="currentColor" strokeWidth="0.75" opacity="0.2" />
          <line x1="0" y1="275" x2="300" y2="275" stroke="currentColor" strokeWidth="0.75" opacity="0.2" />
          <text
            x="38"
            y="112"
            fontFamily="Instrument Serif, Georgia, serif"
            fontSize="86"
            className="fill-[#211816] dark:fill-[#F7EFE6]"
          >
            Aa
          </text>
          <circle cx="222" cy="210" r="46" fill="#F04432" />
          <rect x="38" y="295" width="180" height="8" fill="#D7F36A" />
          <rect x="38" y="314" width="120" height="4" fill="currentColor" opacity="0.35" />
        </svg>
      )}

      {variant === 'sound-wave' && (
        <svg
          viewBox="0 0 400 300"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <rect width="400" height="300" className="fill-[#211816] dark:fill-[#141110]" />
          {Array.from({ length: 34 }).map((_, i) => {
            const h = 24 + Math.abs(Math.sin(i * 0.45) * Math.cos(i * 0.17)) * 130;
            return (
              <rect
                key={i}
                x={26 + i * 10.5}
                y={150 - h / 2}
                width="4"
                height={h}
                rx="2"
                fill={i % 7 === 0 ? '#FF624C' : i % 11 === 0 ? '#D7F36A' : '#F7EFE6'}
                opacity={i % 7 === 0 ? 0.95 : 0.65}
              />
            );
          })}
        </svg>
      )}

      {variant === 'botanical-ink' && (
        <svg
          viewBox="0 0 300 400"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <rect width="300" height="400" className="fill-[#F9F3EC] dark:fill-[#221E1B]" />
          <path
            d="M150 370 C145 270, 128 210, 92 140 M148 310 C178 245, 210 190, 232 125 M146 250 C115 200, 82 165, 58 145 M152 215 C165 155, 162 100, 146 54"
            fill="none"
            className="stroke-[#211816] dark:stroke-[#F7EFE6]"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <circle cx="212" cy="84" r="18" fill="#F04432" opacity="0.88" />
        </svg>
      )}

      {variant === 'motion-reel' && (
        <svg
          viewBox="0 0 320 320"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <rect width="320" height="320" className="fill-[#171412]" />
          <circle cx="160" cy="160" r="106" fill="none" stroke="#39312C" strokeWidth="1" />
          <circle cx="160" cy="160" r="72" fill="none" stroke="#FF624C" strokeWidth="2.5" />
          <path
            d="M160 54 A106 106 0 0 1 266 160"
            fill="none"
            stroke="#D7F36A"
            strokeWidth="3"
          />
          <circle cx="232" cy="160" r="10" fill="#FF624C" />
        </svg>
      )}

      {(variant === 'kinetic-grid' || variant === 'spatial-wireframe') && (
        <svg
          viewBox="0 0 400 300"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <rect width="400" height="300" className="fill-[#EDE2D6] dark:fill-[#24201D]" />
          <polygon points="60,240 200,48 340,240" fill="none" stroke="#F04432" strokeWidth="2" />
          <circle cx="200" cy="162" r="56" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.5" />
          <rect x="172" y="134" width="56" height="56" fill="#D7F36A" opacity="0.7" />
        </svg>
      )}

      <div className="relative z-10 flex items-center justify-between text-[11px] font-medium uppercase tracking-[0.14em] text-[#756A64] dark:text-[#B9ACA3]">
        <span className={variant === 'sound-wave' || variant === 'motion-reel' ? 'text-[#EAE0D5]' : ''}>
          {artwork.mediumType.replace('_', ' ')}
        </span>
        <span>{artwork.yearCreated}</span>
      </div>

      {artwork.mediumType === 'audio' && interactiveAudio && (
        <div className="relative z-10 mt-auto flex items-center justify-between pt-4">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleToggleAudioTone();
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F04432] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#d83827] dark:bg-[#FF624C] dark:text-[#171412]"
          >
            {playingAudio ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{playingAudio ? 'Stop audio' : 'Listen'}</span>
          </button>
          <Volume2 className="h-4 w-4 text-[#F7EFE6]" />
        </div>
      )}
    </div>
  );
}
