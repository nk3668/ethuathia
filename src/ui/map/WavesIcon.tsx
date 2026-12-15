/** Deep water's offline icon (ETH-254): the same two waves the map draws, as inline SVG. No font and no network. */
import { DEEP_WATER_COLOR, wavesPath } from './waves';

export interface WavesIconProps {
  /** Box size: CSS px, or a CSS length such as `1em` to scale with the surrounding text. */
  size?: number | string;
  /** Defaults to deep water's blue. */
  color?: string;
}

/** The drawing's own coordinate box; `size` only scales it, so the icon works at any length. */
const VIEW = 16;

export function WavesIcon({ size = VIEW, color = DEEP_WATER_COLOR }: WavesIconProps) {
  return (
    <svg width={size} height={size} viewBox={`0 0 ${VIEW} ${VIEW}`} role="img" aria-label="Deep water" focusable="false">
      <path d={wavesPath(VIEW)} fill="none" stroke={color} strokeWidth={VIEW / 9} strokeLinecap="round" />
    </svg>
  );
}
