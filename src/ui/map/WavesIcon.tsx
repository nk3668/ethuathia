/** Deep water's offline icon (ETH-254): the same two waves the map draws, as inline SVG. No font and no network. */
import { DEEP_WATER_COLOR, wavesPath } from './waves';

export interface WavesIconProps {
  /** Box size in CSS px. */
  size?: number;
  /** Defaults to deep water's blue. */
  color?: string;
}

export function WavesIcon({ size = 16, color = DEEP_WATER_COLOR }: WavesIconProps) {
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Deep water" focusable="false">
      <path d={wavesPath(size)} fill="none" stroke={color} strokeWidth={Math.max(1, size / 9)} strokeLinecap="round" />
    </svg>
  );
}
