import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import {
  CongestionThresholds,
  Junction,
  PageId,
  TrafficAlert,
} from '../types/traffic';
import {
  classifyCongestion,
  HOURLY_SERIES,
  sumVehicleCounts,
} from '../data/seedData';
import { CongestionLabel } from './CongestionLabel';

interface OverviewPageProps {
  junctions: Junction[];
  alerts: TrafficAlert[];
  thresholds: CongestionThresholds;
  onInspectJunction: (junctionId: string) => void;
  onNavigate: (page: PageId) => void;
}

export function OverviewPage({
  junctions,
  alerts,
  thresholds,
  onInspectJunction,
  onNavigate,
}: OverviewPageProps) {
  const totals = useMemo(() => {
    const classSum = junctions.reduce(
      (acc, j) => ({
        car: acc.car + j.countsToday.car,
        motorcycle: acc.motorcycle + j.countsToday.motorcycle,
        bus: acc.bus + j.countsToday.bus,
        truck: acc.truck + j.countsToday.truck,
      }),
      { car: 0, motorcycle: 0, bus: 0, truck: 0 }
    );
    const totalVehicles = sumVehicleCounts(classSum);
    const avgOccupancy = Math.round(
      junctions.reduce((sum, j) => sum + j.baseOccupancy, 0) / Math.max(1, junctions.length)
    );
    const avgSpeed = Math.round(
      junctions.reduce((sum, j) => sum + j.avgSpeedKmh, 0) / Math.max(1, junctions.length)
    );
    const openHighAlerts = alerts.filter((a) => a.severity === 'High' && a.status !== 'Resolved').length;
    return { classSum, totalVehicles, avgOccupancy, avgSpeed, openHighAlerts };
  }, [junctions, alerts]);

  const hourlyAggregate = useMemo(() => {
    const map = new Map<string, { hour: string; total: number; baseline: number }>();
    for (const point of HOURLY_SERIES) {
      const existing = map.get(point.hour);
      if (existing) {
        existing.total += point.total;
        existing.baseline += point.baseline;
      } else {
        map.set(point.hour, {
          hour: point.hour,
          total: point.total,
          baseline: point.baseline,
        });
      }
    }
    return Array.from(map.values());
  }, []);

  const classBreakdown = [
    { label: 'Cars & vans', count: totals.classSum.car, color: '#1D4ED8' },
    { label: 'Motorcycles', count: totals.classSum.motorcycle, color: '#0F766E' },
    { label: 'Buses', count: totals.classSum.bus, color: '#B45309' },
    { label: 'Trucks', count: totals.classSum.truck, color: '#475569' },
  ];

  const recentOpenAlerts = alerts.filter((a) => a.status !== 'Resolved').slice(0, 3);

  return (
    <div className="space-y-8">
      {/* Page lead */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#12161C] [text-wrap:balance]">
            City Corridor Overview
          </h1>
          <p className="mt-1 text-sm text-[#5B6472]">
            Daily vehicle counts, occupancy levels, and junction summaries across four monitored intersections.
          </p>
        </div>
        <p className="text-xs text-[#5B6472] whitespace-nowrap">
          Synthetic demo dataset · Updated 18:00 local
        </p>
      </div>

      {/* Flat hairline KPI strip */}
      <div className="grid grid-cols-1 divide-y divide-[#E3E6EA] border border-[#E3E6EA] bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="p-5 sm:border-b lg:border-b-0 sm:border-r lg:border-r-0 border-[#E3E6EA]">
          <div className="text-xs font-medium text-[#5B6472]">Total vehicles counted</div>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-[#12161C] tabular-nums">
            {totals.totalVehicles.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-[#5B6472]">Today across 4 junctions</div>
        </div>

        <div className="p-5 sm:border-b lg:border-b-0 border-[#E3E6EA]">
          <div className="text-xs font-medium text-[#5B6472]">Average road occupancy</div>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-[#12161C] tabular-nums">
            {totals.avgOccupancy}%
          </div>
          <div className="mt-1 text-xs text-[#5B6472]">
            High threshold at {thresholds.highOccupancy}%
          </div>
        </div>

        <div className="p-5 sm:border-r lg:border-r-0 border-[#E3E6EA]">
          <div className="text-xs font-medium text-[#5B6472]">Average corridor speed</div>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-[#12161C] tabular-nums">
            {totals.avgSpeed} <span className="font-sans text-sm font-normal text-[#5B6472]">km/h</span>
          </div>
          <div className="mt-1 text-xs text-[#5B6472]">Mean across active lanes</div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-[#5B6472]">Open high-congestion alerts</div>
          <div className={`mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums ${totals.openHighAlerts > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'}`}>
            {totals.openHighAlerts}
          </div>
          <div className="mt-1 flex items-center justify-between text-xs text-[#5B6472]">
            <span>{alerts.filter((a) => a.status === 'Open').length} awaiting review</span>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View alerts
            </button>
          </div>
        </div>
      </div>

      {/* Main chart + vehicle class breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="border border-[#E3E6EA] bg-white p-6 lg:col-span-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#12161C]">Hourly traffic volume</h2>
              <p className="mt-0.5 text-xs text-[#5B6472]">
                Aggregate counts across all four corridors compared with historical weekday average.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#5B6472]">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="inline-block h-2 w-2 bg-[#1D4ED8]" aria-hidden="true" />
                Observed
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="inline-block h-0.5 w-3 bg-[#94A3B8]" aria-hidden="true" />
                Baseline
              </span>
            </div>
          </div>

          <div className="mt-5 h-68 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={hourlyAggregate} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="volumeFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3E6EA" vertical={false} />
                <XAxis
                  dataKey="hour"
                  tick={{ fontSize: 11, fill: '#5B6472', fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: '#E3E6EA' }}
                  tickLine={false}
                  interval={2}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#5B6472', fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E3E6EA',
                    borderRadius: '2px',
                    fontSize: '12px',
                    boxShadow: '0 2px 6px rgba(18,22,28,0.06)',
                  }}
                  labelStyle={{ fontWeight: 600, color: '#12161C', marginBottom: '4px' }}
                />
                <Area
                  type="monotone"
                  dataKey="baseline"
                  name="Historical avg"
                  stroke="#94A3B8"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  fill="none"
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Vehicles / hour"
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  fill="url(#volumeFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="flex flex-col justify-between border border-[#E3E6EA] bg-white p-6 lg:col-span-4">
          <div>
            <h2 className="text-base font-semibold text-[#12161C]">Vehicle classification mix</h2>
            <p className="mt-0.5 text-xs text-[#5B6472]">
              Share of tracked detections by vehicle category today.
            </p>

            <div className="mt-6 space-y-4">
              {classBreakdown.map((item) => {
                const pct = totals.totalVehicles > 0 ? Math.round((item.count / totals.totalVehicles) * 100) : 0;
                return (
                  <div key={item.label}>
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-medium text-[#12161C]">{item.label}</span>
                      <span className="font-mono text-[#5B6472] tabular-nums">
                        {item.count.toLocaleString()} · {pct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full bg-[#EEF0F3]">
                      <div
                        className="h-full transition-transform duration-300 origin-left"
                        style={{ width: `${pct}%`, backgroundColor: item.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 border-t border-[#E3E6EA] pt-4 flex items-center justify-between">
            <span className="text-xs text-[#5B6472]">Need 7-day or 30-day trends?</span>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Vehicle Analytics
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      </div>

      {/* Junction status table */}
      <section className="border border-[#E3E6EA] bg-white">
        <div className="flex flex-col gap-2 border-b border-[#E3E6EA] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#12161C]">Monitored junctions</h2>
            <p className="mt-0.5 text-xs text-[#5B6472]">
              Select any intersection to open its camera view, virtual counting line, and simulation controls.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('congestion')}
            className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            Configure thresholds
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-[#E3E6EA] bg-[#FAFBFC] text-xs font-medium text-[#5B6472]">
              <tr>
                <th className="py-2.5 pl-6 pr-3">Junction</th>
                <th className="py-2.5 px-3">Camera feed</th>
                <th className="py-2.5 px-3 text-right">Volume today</th>
                <th className="py-2.5 px-3 text-right">Occupancy</th>
                <th className="py-2.5 px-3 text-right">Avg speed</th>
                <th className="py-2.5 px-3">Congestion</th>
                <th className="py-2.5 pl-3 pr-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0F3]">
              {junctions.map((j) => {
                const level = classifyCongestion(j.baseOccupancy, thresholds);
                const total = sumVehicleCounts(j.countsToday);
                return (
                  <tr key={j.id} className="hover:bg-[#F9FAFB] transition-colors">
                    <td className="py-3 pl-6 pr-3">
                      <div className="font-medium text-[#12161C]">{j.name}</div>
                      <div className="text-xs text-[#5B6472]">
                        {j.code} · {j.corridor} · {j.lanes} lanes
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs text-[#5B6472]">
                      <div className="flex items-center gap-3">
                        <div className="relative h-9 w-16 shrink-0 overflow-hidden border border-[#E3E6EA] bg-[#E5E7EB]">
                          <img
                            src={j.imageUrl}
                            alt={`Traffic view of ${j.name}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <span className="truncate max-w-[160px]">{j.cameraLabel}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-[#12161C] tabular-nums">
                      {total.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-[#12161C] tabular-nums">
                      {j.baseOccupancy}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-[#5B6472] tabular-nums">
                      {j.avgSpeedKmh} km/h
                    </td>
                    <td className="py-3 px-3">
                      <CongestionLabel level={level} />
                    </td>
                    <td className="py-3 pl-3 pr-6 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectJunction(j.id)}
                        className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Inspect feed
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom split: recent alerts + scope & dataset note */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="border border-[#E3E6EA] bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#12161C]">Recent operator alerts</h2>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage all
            </button>
          </div>
          {recentOpenAlerts.length === 0 ? (
            <p className="mt-4 text-sm text-[#5B6472]">No unresolved congestion alerts right now.</p>
          ) : (
            <ul className="mt-4 divide-y divide-[#EEF0F3]">
              {recentOpenAlerts.map((alert) => (
                <li key={alert.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 pr-4">
                    <div className="flex items-center gap-2 text-xs text-[#5B6472]">
                      <CongestionLabel level={alert.severity} />
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[#12161C]">{alert.junctionName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {new Date(alert.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#5B6472]">{alert.message}</p>
                  </div>
                  <span className="text-xs font-medium text-[#5B6472] whitespace-nowrap shrink-0">
                    {alert.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="border border-[#E3E6EA] bg-white p-6 lg:col-span-5">
          <h2 className="text-base font-semibold text-[#12161C]">Scope & data transparency</h2>
          <p className="mt-2 text-xs leading-relaxed text-[#5B6472]">
            Pre-loaded junction counts and historical intervals are synthetic demonstration data shaped around open traffic research benchmarks (UA-DETRAC, AI City Challenge, and METR-LA). Live camera views simulate ByteTrack line-crossing counts in the browser; upload your own traffic video or frame under Live Monitoring to run server-side vehicle detection.
          </p>
          <p className="mt-3 text-xs leading-relaxed text-[#5B6472]">
            All signal timing and field dispatch decisions remain the responsibility of human traffic operators.
          </p>
        </section>
      </div>
    </div>
  );
}
