import { CongestionLevel } from '../types/traffic';

interface CongestionLabelProps {
  level: CongestionLevel;
  className?: string;
}

const STYLE_MAP: Record<CongestionLevel, { text: string; bar: string }> = {
  Low: { text: 'text-[#15803D]', bar: 'bg-[#15803D]' },
  Moderate: { text: 'text-[#B45309]', bar: 'bg-[#B45309]' },
  High: { text: 'text-[#B91C1C]', bar: 'bg-[#B91C1C]' },
};

/**
 * Unboxed semantic congestion indicator pairing text with a subtle geometric mark
 * (avoids pill badge enclosures and avoids color-only signaling).
 */
export function CongestionLabel({ level, className = '' }: CongestionLabelProps) {
  const styles = STYLE_MAP[level];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${styles.text} ${className}`}>
      <span className={`inline-block h-1.5 w-1.5 shrink-0 ${styles.bar}`} aria-hidden="true" />
      {level}
    </span>
  );
}
