import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';

export function RoyalLibraryLogo({
  size = 'md',
  showWordmark = true,
  subtitle,
}: {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  subtitle?: string;
}) {
  const iconDim = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <span className="inline-flex items-center gap-2.5 shrink-0">
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0`}
        aria-hidden="true"
      >
        {/* Outer Royal Shield / Crest */}
        <rect
          x="2"
          y="2"
          width="44"
          height="44"
          rx="12"
          fill="#EEF5FD"
          stroke="#DFC78F"
          strokeWidth="1.75"
        />
        <rect
          x="5.5"
          y="5.5"
          width="37"
          height="37"
          rx="9"
          fill="#FFFFFF"
          stroke="#DCEBFA"
          strokeWidth="1"
        />
        {/* Royal Crown */}
        <path
          d="M15 18L17.5 11.5L24 15.5L30.5 11.5L33 18H15Z"
          fill="#FCE4EC"
          stroke="#B68D3B"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="17.5" cy="11" r="1.4" fill="#B68D3B" />
        <circle cx="24" cy="10.2" r="1.6" fill="#C94D7C" />
        <circle cx="30.5" cy="11" r="1.4" fill="#B68D3B" />
        {/* Open Hardcover Book */}
        <path
          d="M12.5 22.5C16.2 21 20.5 21.5 24 24C27.5 21.5 31.8 21 35.5 22.5V34.5C31.8 33 27.5 33.5 24 36C20.5 33.5 16.2 33 12.5 34.5V22.5Z"
          fill="#DCEBFA"
          stroke="#1E3A8A"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M24 24V36" stroke="#1E3A8A" strokeWidth="1.5" />
        {/* Delicate Page Lines */}
        <path d="M15.5 26.2H21" stroke="#831843" strokeWidth="1.2" strokeLinecap="round" />
        <path d="M15.5 29.5H20.5" stroke="#1E3A8A" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
        <path d="M27 26.2H32.5" stroke="#831843" strokeWidth="1.2" strokeLinecap="round" />
        <path d="M27.5 29.5H32.5" stroke="#1E3A8A" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
      </svg>

      {showWordmark && (
        <span className="flex flex-col leading-tight">
          <span
            className={`font-royal-display ${textSize} font-bold tracking-tight text-[#162040] whitespace-nowrap`}
          >
            SovereignBooks
          </span>
          {subtitle && (
            <span className="text-[11px] font-medium text-[#831843] whitespace-nowrap">
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}

const CATEGORY_COVER_MAP: Array<[string, string]> = [
  ['computer', '/src/assets/images/book_algorithms_royal_1796719317196.jpg'],
  ['software', '/src/assets/images/book_algorithms_royal_1796719317196.jpg'],
  ['algorithm', '/src/assets/images/book_algorithms_royal_1796719317196.jpg'],
  ['architecture', '/src/assets/images/book_architecture_urban_1796719319101.jpg'],
  ['urban', '/src/assets/images/book_architecture_urban_1796719319101.jpg'],
  ['science', '/src/assets/images/book_astrophysics_celestial_1796719319623.jpg'],
  ['physics', '/src/assets/images/book_astrophysics_celestial_1796719319623.jpg'],
  ['astronomy', '/src/assets/images/book_astrophysics_celestial_1796719319623.jpg'],
  ['psychology', '/src/assets/images/book_psychology_economics_1796719317692.jpg'],
  ['economics', '/src/assets/images/book_psychology_economics_1796719317692.jpg'],
  ['history', '/src/assets/images/book_classics_vintage_1796719318561.jpg'],
  ['classic', '/src/assets/images/book_classics_vintage_1796719318561.jpg'],
  ['literature', '/src/assets/images/book_literature_blush_1796719316341.jpg'],
];

export function resolveBookCoverSrc(coverUrl: string | undefined | null, category: string, title = ''): string {
  if (coverUrl && coverUrl.trim()) return coverUrl.trim();
  const hay = `${category} ${title}`.toLowerCase();
  if (hay.includes('1984') || hay.includes('orwell')) {
    return '/src/assets/images/book_classics_vintage_1796719318561.jpg';
  }
  for (const [key, path] of CATEGORY_COVER_MAP) {
    if (hay.includes(key)) return path;
  }
  return '/src/assets/images/book_literature_blush_1796719316341.jpg';
}

export function BookCoverImage({
  coverUrl,
  title,
  category,
  className = '',
}: {
  coverUrl?: string | null;
  title: string;
  category: string;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = resolveBookCoverSrc(coverUrl, category, title);
  const failed = failedSrc === src;

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-lg border border-[#DFC78F] bg-gradient-to-br from-[#DCEBFA] via-[#EEF5FD] to-[#FCE4EC] p-3 text-center ${className}`}
      >
        <BookOpen className="h-6 w-6 text-[#1E3A8A]" aria-hidden="true" />
        <span className="mt-1.5 line-clamp-2 font-royal-display text-xs font-bold text-[#162040]">
          {title}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`Hardcover edition of ${title}`}
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      className={`rounded-lg border border-[#DFC78F]/70 object-cover ${className}`}
    />
  );
}
