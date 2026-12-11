import React, { useRef } from 'react';

interface RotaryKnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  defaultValue?: number;
  unit?: string;
  accentColor?: string;
  killed?: boolean;
  onChange: (value: number) => void;
  formatValue?: (value: number) => string;
  size?: 'sm' | 'md';
}

export function RotaryKnob({
  label,
  value,
  min,
  max,
  defaultValue = 0,
  unit = '',
  accentColor = '#F59E0B',
  killed = false,
  onChange,
  formatValue,
  size = 'md',
}: RotaryKnobProps) {
  const dragRef = useRef<{ startY: number; startVal: number } | null>(null);

  const normalized = (value - min) / (max - min);
  const angle = -135 + normalized * 270;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startVal: value };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const deltaY = dragRef.current.startY - e.clientY;
    const range = max - min;
    const next = Math.max(min, Math.min(max, dragRef.current.startVal + (deltaY / 110) * range));
    onChange(Number(next.toFixed(2)));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      dragRef.current = null;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = (max - min) / 24;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(Number(Math.min(max, value + step).toFixed(2)));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(Number(Math.max(min, value - step).toFixed(2)));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(defaultValue);
    }
  };

  const dim = size === 'sm' ? 42 : 48;
  const center = dim / 2;
  const radius = dim / 2 - 4;
  const circumference = 2 * Math.PI * radius;
  const arcFraction = 0.75;
  const filledLen = circumference * arcFraction * normalized;
  const trackLen = circumference * arcFraction;

  const displayStr = formatValue
    ? formatValue(value)
    : `${value > 0 && min < 0 ? '+' : ''}${Math.round(value)}${unit}`;

  return (
    <div className="flex flex-col items-center select-none">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        title={`${label}: ${displayStr} (drag up/down, double-click to reset)`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={() => onChange(defaultValue)}
        onKeyDown={handleKeyDown}
        className="relative flex items-center justify-center cursor-ns-resize rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
        style={{ width: dim, height: dim }}
      >
        <svg width={dim} height={dim} className="-rotate-[225deg]">
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="#242A34"
            strokeWidth={3}
            strokeDasharray={`${trackLen} ${circumference}`}
            strokeLinecap="round"
          />
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={killed ? '#475569' : accentColor}
            strokeWidth={3}
            strokeDasharray={`${filledLen} ${circumference}`}
            strokeLinecap="round"
          />
        </svg>

        <div
          className="absolute rounded-full border border-[#323A46] bg-[#161A20] shadow-inner"
          style={{
            width: dim - 14,
            height: dim - 14,
            transform: `rotate(${angle}deg)`,
          }}
        >
          <span
            className="absolute left-1/2 top-1 h-2.5 w-0.5 -translate-x-1/2 rounded-full"
            style={{ backgroundColor: killed ? '#64748B' : accentColor }}
          />
        </div>
      </div>

      <span className="mt-1 text-[11px] font-medium text-slate-400 leading-none">{label}</span>
      <span className="mt-0.5 font-mono text-[10px] text-slate-300 tabular-nums leading-none">
        {killed ? 'KILL' : displayStr}
      </span>
    </div>
  );
}
