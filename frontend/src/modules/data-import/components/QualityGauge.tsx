type QualityGaugeProps = {
  value: number;
  label: string;
  caption?: string;
};

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function gaugeColor(value: number): string {
  if (value >= 90) return "var(--status-green)";
  if (value >= 70) return "var(--status-yellow)";
  return "var(--status-red)";
}

export function QualityGauge({ value, label, caption }: QualityGaugeProps) {
  const percent = clampPercent(value);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const filled = (percent / 100) * circumference;

  return (
    <div
      className="quality-gauge"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
    >
      <div className="quality-gauge-ring">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle
            className="quality-gauge-track"
            cx="60"
            cy="60"
            r={radius}
            fill="none"
          />
          <circle
            className="quality-gauge-value-ring"
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke={gaugeColor(percent)}
            strokeLinecap="round"
            strokeDasharray={`${filled} ${circumference}`}
            transform="rotate(-90 60 60)"
          />
        </svg>
        <strong className="quality-gauge-percent">{Math.round(percent)}%</strong>
      </div>
      <span className="quality-gauge-label">{label}</span>
      {caption ? <small className="quality-gauge-caption">{caption}</small> : null}
    </div>
  );
}
