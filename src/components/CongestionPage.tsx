import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CongestionThresholds, Junction } from '../types/traffic';
import { classifyCongestion, DEFAULT_THRESHOLDS } from '../data/seedData';
import { CongestionLabel } from './CongestionLabel';

interface CongestionPageProps {
  junctions: Junction[];
  thresholds: CongestionThresholds;
  onUpdateThresholds: (next: CongestionThresholds) => void;
  onInspectJunction: (junctionId: string) => void;
}

const LEVEL_BAR_COLOR = {
  Low: '#15803D',
  Moderate: '#B45309',
  High: '#B91C1C',
};

export function CongestionPage({
  junctions,
  thresholds,
  onUpdateThresholds,
  onInspectJunction,
}: CongestionPageProps) {
  const counts = {
    Low: 0,
    Moderate: 0,
    High: 0,
  };

  const enriched = junctions.map((j) => {
    const level = classifyCongestion(j.baseOccupancy, thresholds);
    counts[level] += 1;
    return { ...j, level };
  });

  const chartData = enriched.map((j) => ({
    name: j.code,
    fullName: j.name,
    occupancy: j.baseOccupancy,
    level: j.level,
  }));

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#12161C]">
            Congestion Monitoring
          </h1>
          <p className="mt-1 text-sm text-[#5B6472]">
            Junction-wise density, road occupancy, and Low / Moderate / High classification rules.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onUpdateThresholds(DEFAULT_THRESHOLDS)}
          className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          Reset default thresholds
        </button>
      </div>

      {/* Distribution summary strip */}
      <div className="grid grid-cols-1 divide-y divide-[#E3E6EA] border border-[#E3E6EA] bg-white sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
        <div className="p-5">
          <CongestionLabel level="Low" />
          <div className="mt-2 font-mono text-2xl font-semibold text-[#12161C] tabular-nums">
            {counts.Low} <span className="font-sans text-sm font-normal text-[#5B6472]">junctions</span>
          </div>
          <div className="mt-1 text-xs text-[#5B6472]">Occupancy below {thresholds.moderateOccupancy}%</div>
        </div>
        <div className="p-5">
          <CongestionLabel level="Moderate" />
          <div className="mt-2 font-mono text-2xl font-semibold text-[#12161C] tabular-nums">
            {counts.Moderate} <span className="font-sans text-sm font-normal text-[#5B6472]">junctions</span>
          </div>
          <div className="mt-1 text-xs text-[#5B6472]">
            Between {thresholds.moderateOccupancy}% and {thresholds.highOccupancy - 1}%
          </div>
        </div>
        <div className="p-5">
          <CongestionLabel level="High" />
          <div className="mt-2 font-mono text-2xl font-semibold text-[#12161C] tabular-nums">
            {counts.High} <span className="font-sans text-sm font-normal text-[#5B6472]">junctions</span>
          </div>
          <div className="mt-1 text-xs text-[#5B6472]">Occupancy at or above {thresholds.highOccupancy}%</div>
        </div>
      </div>

      {/* Chart + Threshold Controls */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="border border-[#E3E6EA] bg-white p-6 lg:col-span-8">
          <h2 className="text-base font-semibold text-[#12161C]">Road occupancy against thresholds</h2>
          <p className="mt-0.5 text-xs text-[#5B6472]">
            Dashed lines indicate your active Moderate ({thresholds.moderateOccupancy}%) and High ({thresholds.highOccupancy}%) alert limits.
          </p>

          <div className="mt-5 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 14, right: 20, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3E6EA" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#5B6472', fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: '#E3E6EA' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  unit="%"
                  tick={{ fontSize: 11, fill: '#5B6472', fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => [`${value}%`, 'Road occupancy']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E3E6EA',
                    borderRadius: '2px',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine
                  y={thresholds.moderateOccupancy}
                  stroke="#B45309"
                  strokeDasharray="4 4"
                />
                <ReferenceLine
                  y={thresholds.highOccupancy}
                  stroke="#B91C1C"
                  strokeDasharray="4 4"
                />
                <Bar dataKey="occupancy" barSize={56}>
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={LEVEL_BAR_COLOR[entry.level]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="border border-[#E3E6EA] bg-white p-6 lg:col-span-4 space-y-6">
          <div>
            <h2 className="text-base font-semibold text-[#12161C]">Classification rules</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#5B6472]">
              Adjust occupancy thresholds to recalculate statuses across Overview, Live Monitoring, and Alerts.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="mod-threshold" className="font-medium text-[#12161C]">
                Moderate threshold
              </label>
              <span className="font-mono text-[#B45309] tabular-nums">{thresholds.moderateOccupancy}%</span>
            </div>
            <input
              id="mod-threshold"
              type="range"
              min={20}
              max={60}
              value={thresholds.moderateOccupancy}
              onChange={(e) => {
                const mod = Number(e.target.value);
                onUpdateThresholds({
                  moderateOccupancy: mod,
                  highOccupancy: Math.max(mod + 10, thresholds.highOccupancy),
                });
              }}
              className="mt-2 w-full accent-[#B45309] cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="high-threshold" className="font-medium text-[#12161C]">
                High congestion threshold
              </label>
              <span className="font-mono text-[#B91C1C] tabular-nums">{thresholds.highOccupancy}%</span>
            </div>
            <input
              id="high-threshold"
              type="range"
              min={45}
              max={90}
              value={thresholds.highOccupancy}
              onChange={(e) => {
                const high = Number(e.target.value);
                onUpdateThresholds({
                  moderateOccupancy: Math.min(high - 10, thresholds.moderateOccupancy),
                  highOccupancy: high,
                });
              }}
              className="mt-2 w-full accent-[#B91C1C] cursor-pointer"
            />
          </div>

          <div className="border-t border-[#E3E6EA] pt-4 text-xs leading-relaxed text-[#5B6472]">
            Changes are saved locally in this browser. Field signal changes always require review by a human traffic operator.
          </div>
        </section>
      </div>

      {/* Per-junction density breakdown */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {enriched.map((j) => (
          <div key={j.id} className="border border-[#E3E6EA] bg-white p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-[#12161C]">{j.name}</h3>
                <p className="mt-0.5 text-xs text-[#5B6472]">
                  {j.code} · {j.corridor} · {j.lanes} lanes
                </p>
              </div>
              <CongestionLabel level={j.level} />
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#5B6472]">Road occupancy</span>
                <span className="font-mono font-medium text-[#12161C] tabular-nums">{j.baseOccupancy}%</span>
              </div>
              <div className="mt-1.5 h-2 w-full bg-[#EEF0F3]">
                <div
                  className="h-full"
                  style={{ width: `${j.baseOccupancy}%`, backgroundColor: LEVEL_BAR_COLOR[j.level] }}
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF0F3] pt-3 text-xs">
              <div className="flex items-center gap-4 text-[#5B6472] font-mono tabular-nums">
                <span>{j.densityPer100m} veh/100m</span>
                <span>{j.avgSpeedKmh} km/h</span>
              </div>
              <button
                type="button"
                onClick={() => onInspectJunction(j.id)}
                className="font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Inspect camera
              </button>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
