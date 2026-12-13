import { scoreToneClass } from '../lib/utils';

interface ScoreRingProps {
  score: number;
  size?: number;
  stroke?: number;
  pending?: boolean;
}

export function ScoreRing({ score, size = 56, stroke = 4, pending = false }: ScoreRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = pending ? circumference * 0.72 : circumference - (clamped / 100) * circumference;
  const tone = scoreToneClass(clamped);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={pending ? 'AI evaluation pending' : `AI potential score ${clamped} out of 100`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.09)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={pending ? '#A19C96' : tone.ring}
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-[stroke-dashoffset] duration-300 [transition-timing-function:var(--ease-out)]"
        />
      </svg>
      <span
        className={`absolute font-mono tabular-nums font-semibold leading-none tracking-tight ${
          size >= 76 ? 'text-2xl' : size >= 56 ? 'text-sm' : 'text-[13px]'
        } ${pending ? 'text-[#A19C96]' : tone.text}`}
      >
        {pending ? '—' : clamped}
      </span>
    </div>
  );
}
