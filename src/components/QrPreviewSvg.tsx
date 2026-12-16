import { useMemo } from 'react';
import { computeQrRenderModel } from '../core/qrEngine';
import type { QrStudioConfig } from '../core/qrTypes';

interface QrPreviewSvgProps {
  config: QrStudioConfig;
  className?: string;
}

export function QrPreviewSvg({ config, className = 'w-full h-full' }: QrPreviewSvgProps) {
  const model = useMemo(() => computeQrRenderModel(config), [config]);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${model.totalUnits} ${model.totalUnits}`}
      shapeRendering="geometricPrecision"
      className={className}
      role="img"
      aria-label={config.name || 'QR Code preview'}
    >
      {config.colors.mode === 'gradient' && (
        <defs>
          {config.colors.gradientType === 'radial' ? (
            <radialGradient id={model.gradId} cx="50%" cy="50%" r="65%">
              <stop offset="0%" stopColor={config.colors.foregroundColor} />
              <stop offset="100%" stopColor={config.colors.gradientColor2} />
            </radialGradient>
          ) : (
            <linearGradient
              id={model.gradId}
              x1={model.gradientCoords.x1}
              y1={model.gradientCoords.y1}
              x2={model.gradientCoords.x2}
              y2={model.gradientCoords.y2}
            >
              <stop offset="0%" stopColor={config.colors.foregroundColor} />
              <stop offset="100%" stopColor={config.colors.gradientColor2} />
            </linearGradient>
          )}
        </defs>
      )}

      {!config.colors.transparentBg && (
        <rect
          x={0}
          y={0}
          width={model.totalUnits}
          height={model.totalUnits}
          fill={config.colors.backgroundColor}
        />
      )}

      <path d={model.bodyPathD} fill={model.bodyFill} />
      <path d={model.framesD} fill={model.frameFill} fillRule="evenodd" />
      <path d={model.ballsD} fill={model.ballFill} />

      {model.logoBox && (
        <>
          {model.logoBox.padBg && (
            <rect
              x={model.logoBox.x - 0.35}
              y={model.logoBox.y - 0.35}
              width={model.logoBox.size + 0.7}
              height={model.logoBox.size + 0.7}
              rx={model.logoBox.size * 0.16}
              fill={config.colors.backgroundColor}
            />
          )}
          <image
            href={model.logoBox.src}
            x={model.logoBox.x}
            y={model.logoBox.y}
            width={model.logoBox.size}
            height={model.logoBox.size}
            preserveAspectRatio="xMidYMid meet"
          />
        </>
      )}
    </svg>
  );
}
