import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Junction, VehicleCountsByClass } from '../types/traffic';
import { HOURLY_SERIES, sumVehicleCounts } from '../data/seedData';

interface VehicleAnalyticsPageProps {
  junctions: Junction[];
}

type RangeKey = 'today' | '7d' | '30d';

export function VehicleAnalyticsPage({ junctions }: VehicleAnalyticsPageProps) {
  const [range, setRange] = useState<RangeKey>('today');
  const [selectedJunction, setSelectedJunction] = useState<string>('all');

  const getCounts = (j: Junction): VehicleCountsByClass => {
    if (range === '7d') return j.historicalCounts7d;
    if (range === '30d') return j.historicalCounts30d;
    return j.countsToday;
  };

  const activeJunctions = useMemo(
    () => (selectedJunction === 'all' ? junctions : junctions.filter((j) => j.id === selectedJunction)),
    [junctions, selectedJunction]
  );

  const summaryCounts = useMemo(() => {
    return activeJunctions.reduce(
      (acc, j) => {
        const c = getCounts(j);
        return {
          car: acc.car + c.car,
          motorcycle: acc.motorcycle + c.motorcycle,
          bus: acc.bus + c.bus,
          truck: acc.truck + c.truck,
        };
      },
      { car: 0, motorcycle: 0, bus: 0, truck: 0 }
    );
  }, [activeJunctions, range]);

  const grandTotal = sumVehicleCounts(summaryCounts);

  const junctionChartData = useMemo(
    () =>
      junctions.map((j) => {
        const c = getCounts(j);
        return {
          name: j.code,
          fullName: j.name,
          Cars: c.car,
          Motorcycles: c.motorcycle,
          Buses: c.bus,
          Trucks: c.truck,
        };
      }),
    [junctions, range]
  );

  const hourlyCategoryData = useMemo(() => {
    const map = new Map<string, { hour: string; Cars: number; Motorcycles: number; Buses: number; Trucks: number }>();
    const allowed = new Set(activeJunctions.map((j) => j.id));
    for (const pt of HOURLY_SERIES) {
      if (!allowed.has(pt.junctionId)) continue;
      const existing = map.get(pt.hour);
      if (existing) {
        existing.Cars += pt.car;
        existing.Motorcycles += pt.motorcycle;
        existing.Buses += pt.bus;
        existing.Trucks += pt.truck;
      } else {
        map.set(pt.hour, {
          hour: pt.hour,
          Cars: pt.car,
          Motorcycles: pt.motorcycle,
          Buses: pt.bus,
          Trucks: pt.truck,
        });
      }
    }
    return Array.from(map.values());
  }, [activeJunctions]);

  const rangeLabel = range === 'today' ? 'Today' : range === '7d' ? 'Last 7 days' : 'Last 30 days';

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#12161C]">
            Vehicle Analytics
          </h1>
          <p className="mt-1 text-sm text-[#5B6472]">
            Category-wise traffic volumes across cars, motorcycles, buses, and commercial trucks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter by junction"
            value={selectedJunction}
            onChange={(e) => setSelectedJunction(e.target.value)}
            className="border border-[#D4D9E0] bg-white px-3 py-1.5 text-xs font-medium text-[#12161C] focus:border-[#1D4ED8] focus:outline-none"
          >
            <option value="all">All junctions</option>
            {junctions.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </select>

          <div className="inline-flex border border-[#E3E6EA] bg-white p-0.5" role="group" aria-label="Time range">
            {([
              { id: 'today', label: 'Today' },
              { id: '7d', label: '7 Days' },
              { id: '30d', label: '30 Days' },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setRange(item.id)}
                className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  range === item.id ? 'bg-[#1D4ED8] text-white' : 'text-[#5B6472] hover:text-[#12161C]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Category KPI strip */}
      <div className="grid grid-cols-2 divide-y divide-[#E3E6EA] border border-[#E3E6EA] bg-white lg:grid-cols-5 lg:divide-y-0 lg:divide-x">
        <div className="col-span-2 p-5 lg:col-span-1">
          <div className="text-xs font-medium text-[#5B6472]">Total ({rangeLabel})</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#12161C] tabular-nums">
            {grandTotal.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-[#5B6472]">
            {activeJunctions.length === 1 ? activeJunctions[0].name : `${activeJunctions.length} junctions`}
          </div>
        </div>

        {[
          { label: 'Cars & vans', value: summaryCounts.car, color: '#1D4ED8' },
          { label: 'Motorcycles', value: summaryCounts.motorcycle, color: '#0F766E' },
          { label: 'Buses', value: summaryCounts.bus, color: '#B45309' },
          { label: 'Trucks', value: summaryCounts.truck, color: '#475569' },
        ].map((item) => {
          const share = grandTotal > 0 ? Math.round((item.value / grandTotal) * 100) : 0;
          return (
            <div key={item.label} className="p-5">
              <div className="flex items-center gap-2 text-xs font-medium text-[#5B6472]">
                <span className="inline-block h-2 w-2 shrink-0" style={{ backgroundColor: item.color }} aria-hidden="true" />
                {item.label}
              </div>
              <div className="mt-2 font-mono text-xl font-semibold text-[#12161C] tabular-nums">
                {item.value.toLocaleString()}
              </div>
              <div className="mt-1 font-mono text-xs text-[#5B6472] tabular-nums">{share}% of volume</div>
            </div>
          );
        })}
      </div>

      {/* Charts grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="border border-[#E3E6EA] bg-white p-6 lg:col-span-5">
          <h2 className="text-base font-semibold text-[#12161C]">Volume by junction</h2>
          <p className="mt-0.5 text-xs text-[#5B6472]">
            Stacked vehicle categories for {rangeLabel.toLowerCase()}.
          </p>
          <div className="mt-5 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={junctionChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3E6EA" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#5B6472', fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: '#E3E6EA' }}
                  tickLine={false}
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
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <Bar dataKey="Cars" stackId="a" fill="#1D4ED8" />
                <Bar dataKey="Motorcycles" stackId="a" fill="#0F766E" />
                <Bar dataKey="Buses" stackId="a" fill="#B45309" />
                <Bar dataKey="Trucks" stackId="a" fill="#475569" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="border border-[#E3E6EA] bg-white p-6 lg:col-span-7">
          <h2 className="text-base font-semibold text-[#12161C]">Hourly category profile</h2>
          <p className="mt-0.5 text-xs text-[#5B6472]">
            Typical 24-hour vehicle composition showing morning and evening peak hours.
          </p>
          <div className="mt-5 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlyCategoryData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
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
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <Bar dataKey="Cars" stackId="h" fill="#1D4ED8" />
                <Bar dataKey="Motorcycles" stackId="h" fill="#0F766E" />
                <Bar dataKey="Buses" stackId="h" fill="#B45309" />
                <Bar dataKey="Trucks" stackId="h" fill="#475569" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Comparative breakdown table */}
      <section className="border border-[#E3E6EA] bg-white">
        <div className="border-b border-[#E3E6EA] px-6 py-4">
          <h2 className="text-base font-semibold text-[#12161C]">Junction comparison matrix</h2>
          <p className="mt-0.5 text-xs text-[#5B6472]">
            Exact totals and heavy-vehicle share (buses + trucks) for {rangeLabel.toLowerCase()}.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-[#E3E6EA] bg-[#FAFBFC] text-xs font-medium text-[#5B6472]">
              <tr>
                <th className="py-2.5 pl-6 pr-3">Junction</th>
                <th className="py-2.5 px-3 text-right">Cars</th>
                <th className="py-2.5 px-3 text-right">Motorcycles</th>
                <th className="py-2.5 px-3 text-right">Buses</th>
                <th className="py-2.5 px-3 text-right">Trucks</th>
                <th className="py-2.5 px-3 text-right">Total</th>
                <th className="py-2.5 pl-3 pr-6 text-right">Heavy share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0F3]">
              {junctions.map((j) => {
                const c = getCounts(j);
                const t = sumVehicleCounts(c);
                const heavyShare = t > 0 ? (((c.bus + c.truck) / t) * 100).toFixed(1) : '0.0';
                return (
                  <tr key={j.id} className="hover:bg-[#F9FAFB]">
                    <td className="py-3 pl-6 pr-3">
                      <div className="font-medium text-[#12161C]">{j.name}</div>
                      <div className="text-xs text-[#5B6472]">{j.code} · {j.corridor}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{c.car.toLocaleString()}</td>
                    <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{c.motorcycle.toLocaleString()}</td>
                    <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{c.bus.toLocaleString()}</td>
                    <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{c.truck.toLocaleString()}</td>
                    <td className="py-3 px-3 text-right font-mono text-xs font-semibold text-[#12161C] tabular-nums">{t.toLocaleString()}</td>
                    <td className="py-3 pl-3 pr-6 text-right font-mono text-xs text-[#5B6472] tabular-nums">{heavyShare}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
