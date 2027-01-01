import { DIMENSION_KEYS, type DimensionAssessment } from '../types';
import { DIMENSIONS } from '../data/roles';

interface RadarChartProps {
  dimensions: DimensionAssessment[];
}

const WIDTH = 380;
const HEIGHT = 340;
const CX = 190;
const CY = 174;
const RADIUS = 104;
const LABEL_RADIUS = 144;

function polar(index: number, radius: number): [number, number] {
  const angle = ((-90 + index * 72) * Math.PI) / 180;
  return [CX + Math.cos(angle) * radius, CY + Math.sin(angle) * radius];
}

function polygonPoints(radius: number): string {
  return DIMENSION_KEYS.map((_, index) => polar(index, radius).join(',')).join(' ');
}

export function RadarChart({ dimensions }: RadarChartProps) {
  const scoreByKey = Object.fromEntries(dimensions.map((item) => [item.key, item.score]));
  const dataPoints = DIMENSION_KEYS.map((key, index) => {
    const score = Math.max(0, Math.min(100, scoreByKey[key] ?? 0));
    return polar(index, (score / 100) * RADIUS);
  });
  const ariaLabel = DIMENSION_KEYS.map(
    (key) => `${DIMENSIONS[key].label} ${scoreByKey[key] ?? 0} 分`,
  ).join('，');

  return (
    <svg
      className="radar-svg"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`能力雷达图：${ariaLabel}`}
    >
      <defs>
        <linearGradient id="radar-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2d7a5d" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#e8a23a" stopOpacity="0.22" />
        </linearGradient>
      </defs>

      {[0.2, 0.4, 0.6, 0.8, 1].map((level) => (
        <polygon
          key={level}
          points={polygonPoints(RADIUS * level)}
          className={level === 1 ? 'radar-grid radar-grid-outer' : 'radar-grid'}
        />
      ))}

      {DIMENSION_KEYS.map((key, index) => {
        const [x, y] = polar(index, RADIUS);
        return <line key={key} x1={CX} y1={CY} x2={x} y2={y} className="radar-axis" />;
      })}

      <polygon points={dataPoints.map((point) => point.join(',')).join(' ')} fill="url(#radar-fill)" stroke="#1f5d45" strokeWidth="2.2" strokeLinejoin="round" />

      {dataPoints.map(([x, y], index) => (
        <g key={DIMENSION_KEYS[index]}>
          <circle cx={x} cy={y} r="5.5" fill="#ffffff" stroke="#e8a23a" strokeWidth="2.6" />
        </g>
      ))}

      {DIMENSION_KEYS.map((key, index) => {
        const [x, y] = polar(index, LABEL_RADIUS);
        const anchor = index === 0 ? 'middle' : index === 1 || index === 2 ? 'start' : 'end';
        const isBottom = index === 2 || index === 3;
        const info = DIMENSIONS[key];
        return (
          <g key={key}>
            <text x={x} y={y - 5} textAnchor={anchor} className="radar-label">
              {info.shortLabel}
            </text>
            <text
              x={x}
              y={y + (isBottom ? 12 : 13)}
              textAnchor={anchor}
              className="radar-value"
            >
              {scoreByKey[key] ?? 0}
              <tspan className="radar-unit"> 分</tspan>
            </text>
          </g>
        );
      })}
    </svg>
  );
}
