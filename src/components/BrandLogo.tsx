import { useState } from 'react';
import { useTheme } from '../core/theme';
import type { ThemeMode } from '../core/types';

interface BrandLogoProps {
  variant?: 'wordmark' | 'icon';
  size?: 'sm' | 'md' | 'lg';
  forceTheme?: ThemeMode;
  showBetaBadge?: boolean;
  className?: string;
  onAssetStatusChange?: (available: boolean) => void;
}

const WORDMARK_BOX_MAP: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-8 sm:h-9',
  md: 'h-10 sm:h-11',
  lg: 'h-12 sm:h-14',
};

const ICON_BOX_MAP: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-12 h-12',
};

function BetaTag() {
  return (
    <span className="inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] leading-none rounded-md border border-amber-500/35 bg-amber-500/12 text-amber-700 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300 select-none shrink-0">
      BETA
    </span>
  );
}

export function BrandLogo({
  variant = 'wordmark',
  size = 'sm',
  forceTheme,
  showBetaBadge,
  className = '',
  onAssetStatusChange,
}: BrandLogoProps) {
  const { theme } = useTheme();
  const [imgFailed, setImgFailed] = useState(false);

  const effectiveTheme = forceTheme ?? theme;
  const shouldShowBeta = showBetaBadge ?? variant === 'wordmark';
  const src =
    variant === 'icon'
      ? '/images/appicon.png'
      : effectiveTheme === 'dark'
        ? '/images/dark-logo.png'
        : '/images/light-logo.png';

  if (!imgFailed) {
    if (variant === 'icon') {
      return (
        <span
          className={`inline-flex items-center justify-center overflow-hidden shrink-0 select-none ${ICON_BOX_MAP[size]} ${className}`}
        >
          <img
            src={src}
            alt="FikraLab"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain scale-[1.12]"
            onLoad={() => onAssetStatusChange?.(true)}
            onError={() => {
              setImgFailed(true);
              onAssetStatusChange?.(false);
            }}
          />
        </span>
      );
    }

    // Wordmark PNGs are 3840x2160 with ~30% top/bottom transparent padding;
    // enlarging the inner image inside a fixed-height overflow-hidden box renders crisp full-scale typography without inflating header height.
    return (
      <span className={`inline-flex items-center gap-2 shrink-0 select-none ${className}`}>
        <span
          className={`inline-flex items-center overflow-hidden shrink-0 ${WORDMARK_BOX_MAP[size]}`}
        >
          <img
            src={src}
            alt="FikraLab"
            referrerPolicy="no-referrer"
            className="h-[210%] w-auto max-w-none object-contain"
            onLoad={() => onAssetStatusChange?.(true)}
            onError={() => {
              setImgFailed(true);
              onAssetStatusChange?.(false);
            }}
          />
        </span>
        {shouldShowBeta && <BetaTag />}
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2.5 select-none shrink-0 ${className}`}>
      <span
        aria-hidden="true"
        className="w-8 h-8 rounded-lg border border-amber-400/50 bg-slate-950 flex items-center justify-center text-xs font-bold text-amber-400 font-mono"
      >
        FL
      </span>
      {variant === 'wordmark' && (
        <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
          Fikra<span className="text-amber-500">Lab</span>
        </span>
      )}
      {shouldShowBeta && <BetaTag />}
    </span>
  );
}
