import { ChartPoint } from '../types/analytics';
import { formatChartDate } from '../utils/chartDate';
import './AnalyticsChart.css';

interface AnalyticsChartProps {
  points: ChartPoint[];
  // Nom de la mètrica en singular i plural, per a les etiquetes accessibles
  unit: string;
  unitPlural: string;
}

const WIDTH = 1000;
const HEIGHT = 260;
const LABEL_SPACE = 50;
const BOTTOM = HEIGHT - 30;
const STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];

// Escala de l'eix Y: quatre línies de graella amb un pas "rodó"
const niceStep = (max: number) => STEPS.find((step) => step * 4 >= max) ?? Math.ceil(max / 4);

export default function AnalyticsChart({ points, unit, unitPlural }: AnalyticsChartProps) {
  if (points.length === 0) return null;

  const max = Math.max(...points.map((point) => point.value));
  const step = niceStep(max);
  const top = step * 4;
  const plotWidth = WIDTH - LABEL_SPACE;
  const x = (index: number) => (points.length === 1 ? plotWidth / 2 : (index * plotWidth) / (points.length - 1));
  const y = (value: number) => BOTTOM - (value / top) * (BOTTOM - 10);
  const coords = points.map((point, index) => `${x(index).toFixed(1)},${y(point.value).toFixed(1)}`);
  const line = `M${coords.join(' L')}`;
  const area = `M${x(0).toFixed(1)},${BOTTOM} L${coords.join(' L')} L${x(points.length - 1).toFixed(1)},${BOTTOM} Z`;
  const labelIndexes = Array.from(new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]));
  const total = points.reduce((sum, point) => sum + point.value, 0);
  const summary = `${unitPlural} per day from ${formatChartDate(points[0].date)} to ${formatChartDate(
    points[points.length - 1].date
  )}: ${total} ${total === 1 ? unit : unitPlural} in total`;

  return (
    <svg className="analytics-chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={summary}>
      {[0, 1, 2, 3, 4].map((line) => (
        <g key={line}>
          <line className="analytics-chart-grid" x1="0" x2={plotWidth} y1={y(line * step)} y2={y(line * step)} />
          <text className="analytics-chart-label" x={plotWidth + 10} y={y(line * step) + 4}>
            {line * step}
          </text>
        </g>
      ))}
      <path className="analytics-chart-area" d={area} />
      <path className="analytics-chart-line" d={line} />
      {points.map((point, index) => (
        <circle key={point.date} className="analytics-chart-point" cx={x(index)} cy={y(point.value)} r="4">
          <title>{`${formatChartDate(point.date)}: ${point.value} ${point.value === 1 ? unit : unitPlural}`}</title>
        </circle>
      ))}
      {labelIndexes.map((index, position) => (
        <text
          key={points[index].date}
          className="analytics-chart-label"
          x={x(index)}
          y={HEIGHT - 6}
          textAnchor={position === 0 ? 'start' : position === labelIndexes.length - 1 ? 'end' : 'middle'}
        >
          {formatChartDate(points[index].date)}
        </text>
      ))}
    </svg>
  );
}
