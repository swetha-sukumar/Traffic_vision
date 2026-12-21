import { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Junction } from '../types/traffic';
import { getForecastInputSeries } from '../data/seedData';
import { runTrafficForecast } from '../utils/forecasting';

interface ForecastingPageProps {
  junctions: Junction[];
}

export function ForecastingPage({ junctions }: ForecastingPageProps) {
  const [junctionId, setJunctionId] = useState(junctions[0].id);
  const [maWindow, setMaWindow] = useState(4);
  const [arOrder, setArOrder] = useState(3);
  const [diffOrder, setDiffOrder] = useState<0 | 1>(1);
  const [horizon, setHorizon] = useState(12);

  const selectedJunction = junctions.find((j) => j.id === junctionId) || junctions[0];

  const inputSeries = useMemo(() => getForecastInputSeries(junctionId), [junctionId]);

  const result = useMemo(
    () => runTrafficForecast(inputSeries, { maWindow, arOrder, diffOrder, horizon }),
    [inputSeries, maWindow, arOrder, diffOrder, horizon]
  );

  // Convert upper/lower into stacked band values for clean Recharts shading
  const chartData = useMemo(
    () =>
      result.points.map((p) => ({
        ...p,
        bandRange:
          p.arimaLower !== null && p.arimaUpper !== null
            ? [p.arimaLower, p.arimaUpper]
            : null,
      })),
    [result.points]
  );

  const betterModel =
    result.metrics.arimaRMSE <= result.metrics.maRMSE ? `ARIMA(${arOrder},${diffOrder},0)` : `Moving Avg (${maWindow})`;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#12161C]">
            Traffic Forecasting
          </h1>
          <p className="mt-1 text-sm text-[#5B6472]">
            Compare Moving Average baseline against an ARIMA differenced autoregressive model evaluated on holdout intervals.
          </p>
        </div>

        <select
          aria-label="Select junction for forecasting"
          value={junctionId}
          onChange={(e) => setJunctionId(e.target.value)}
          className="border border-[#D4D9E0] bg-white px-3 py-2 text-xs font-medium text-[#12161C] focus:border-[#1D4ED8] focus:outline-none self-start sm:self-auto"
        >
          {junctions.map((j) => (
            <option key={j.id} value={j.id}>
              {j.name} ({j.code})
            </option>
          ))}
        </select>
      </div>

      {/* Metrics summary strip */}
      <div className="grid grid-cols-1 divide-y divide-[#E3E6EA] border border-[#E3E6EA] bg-white sm:grid-cols-2 lg:grid-cols-4 lg:divide-y-0 lg:divide-x">
        <div className="p-5 sm:border-b lg:border-b-0 sm:border-r lg:border-r-0 border-[#E3E6EA]">
          <div className="text-xs font-medium text-[#5B6472]">Moving Avg MAE / RMSE</div>
          <div className="mt-2 font-mono text-xl font-semibold text-[#12161C] tabular-nums">
            {result.metrics.maMAE} <span className="text-sm font-normal text-[#5B6472]">/ {result.metrics.maRMSE}</span>
          </div>
          <div className="mt-1 text-xs text-[#5B6472]">Window k = {maWindow} intervals</div>
        </div>

        <div className="p-5 sm:border-b lg:border-b-0 border-[#E3E6EA]">
          <div className="text-xs font-medium text-[#5B6472]">ARIMA({arOrder},{diffOrder},0) MAE / RMSE</div>
          <div className="mt-2 font-mono text-xl font-semibold text-[#1D4ED8] tabular-nums">
            {result.metrics.arimaMAE} <span className="text-sm font-normal text-[#5B6472]">/ {result.metrics.arimaRMSE}</span>
          </div>
          <div className="mt-1 text-xs text-[#5B6472]">Holdout: {result.metrics.validationSize} intervals</div>
        </div>

        <div className="p-5 sm:border-r lg:border-r-0 border-[#E3E6EA]">
          <div className="text-xs font-medium text-[#5B6472]">Lower RMSE on holdout</div>
          <div className="mt-2 text-lg font-semibold text-[#12161C]">{betterModel}</div>
          <div className="mt-1 text-xs text-[#5B6472]">Measured in vehicles / 15 min</div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-[#5B6472]">Forecast peak volume</div>
          <div className="mt-2 font-mono text-xl font-semibold text-[#12161C] tabular-nums">
            {result.peakForecastValue} <span className="font-sans text-xs font-normal text-[#5B6472]">at {result.peakForecastLabel}</span>
          </div>
          <div className="mt-1 text-xs text-[#5B6472]">Next {horizon * 15} minutes ({horizon} steps)</div>
        </div>
      </div>

      {/* Main Forecast Chart + Controls */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="border border-[#E3E6EA] bg-white p-6 lg:col-span-9">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#12161C]">
                15-minute traffic forecast — {selectedJunction.name}
              </h2>
              <p className="mt-0.5 text-xs text-[#5B6472]">
                Historical counts (06:15–18:00), validation overlay, and {horizon}-step future prediction with shaded uncertainty range.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#5B6472]">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="inline-block h-0.5 w-3.5 bg-[#12161C]" aria-hidden="true" />
                Actual
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="inline-block h-0.5 w-3.5 bg-[#B45309]" aria-hidden="true" />
                Moving Avg
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="inline-block h-0.5 w-3.5 bg-[#1D4ED8]" aria-hidden="true" />
                ARIMA
              </span>
            </div>
          </div>

          <div className="mt-5 h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3E6EA" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#5B6472', fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: '#E3E6EA' }}
                  tickLine={false}
                  interval={4}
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
                <Area
                  type="monotone"
                  dataKey="arimaUpper"
                  stroke="none"
                  fill="#1D4ED8"
                  fillOpacity={0.1}
                  connectNulls
                  legendType="none"
                  name="ARIMA upper"
                />
                <Area
                  type="monotone"
                  dataKey="arimaLower"
                  stroke="none"
                  fill="#FFFFFF"
                  fillOpacity={1}
                  connectNulls
                  legendType="none"
                  name="ARIMA lower"
                />
                <Line
                  type="monotone"
                  dataKey="actual"
                  name="Actual count"
                  stroke="#12161C"
                  strokeWidth={2}
                  dot={false}
                  connectNulls={false}
                />
                <Line
                  type="monotone"
                  dataKey="movingAverage"
                  name={`Moving Avg (k=${maWindow})`}
                  stroke="#B45309"
                  strokeWidth={1.75}
                  strokeDasharray="5 3"
                  dot={false}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="arima"
                  name={`ARIMA(${arOrder},${diffOrder},0)`}
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="border border-[#E3E6EA] bg-white p-5 lg:col-span-3 space-y-5">
          <h2 className="text-sm font-semibold text-[#12161C]">Model parameters</h2>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="ma-window" className="font-medium text-[#12161C]">Moving avg window (k)</label>
              <span className="font-mono text-[#5B6472] tabular-nums">{maWindow}</span>
            </div>
            <input
              id="ma-window"
              type="range"
              min={2}
              max={8}
              value={maWindow}
              onChange={(e) => setMaWindow(Number(e.target.value))}
              className="mt-2 w-full accent-[#B45309] cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="ar-order" className="font-medium text-[#12161C]">AR lag order (p)</label>
              <span className="font-mono text-[#5B6472] tabular-nums">{arOrder}</span>
            </div>
            <input
              id="ar-order"
              type="range"
              min={1}
              max={5}
              value={arOrder}
              onChange={(e) => setArOrder(Number(e.target.value))}
              className="mt-2 w-full accent-[#1D4ED8] cursor-pointer"
            />
          </div>

          <div>
            <div className="text-xs font-medium text-[#12161C]">Differencing order (d)</div>
            <div className="mt-2 inline-flex w-full border border-[#E3E6EA] p-0.5">
              {([0, 1] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDiffOrder(d)}
                  className={`flex-1 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                    diffOrder === d ? 'bg-[#1D4ED8] text-white' : 'text-[#5B6472] hover:text-[#12161C]'
                  }`}
                >
                  d = {d}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="horizon-slider" className="font-medium text-[#12161C]">Forecast horizon</label>
              <span className="font-mono text-[#5B6472] tabular-nums">{horizon} steps</span>
            </div>
            <input
              id="horizon-slider"
              type="range"
              min={6}
              max={20}
              step={2}
              value={horizon}
              onChange={(e) => setHorizon(Number(e.target.value))}
              className="mt-2 w-full accent-[#1D4ED8] cursor-pointer"
            />
          </div>

          <div className="border-t border-[#E3E6EA] pt-4">
            <div className="text-[11px] font-medium text-[#5B6472]">Fitted AR weights</div>
            <div className="mt-1.5 font-mono text-xs text-[#12161C] tabular-nums">
              {result.metrics.arCoefficients.map((c, idx) => `φ${idx + 1}: ${c}`).join(' · ')}
            </div>
          </div>
        </section>
      </div>

      {/* Upcoming forecast table */}
      <section className="border border-[#E3E6EA] bg-white">
        <div className="border-b border-[#E3E6EA] px-6 py-4">
          <h2 className="text-base font-semibold text-[#12161C]">Upcoming predicted intervals</h2>
          <p className="mt-0.5 text-xs text-[#5B6472]">
            Forecast values (vehicles per 15 minutes) generated directly by the browser-side OLS ARIMA and Moving Average solvers.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b border-[#E3E6EA] bg-[#FAFBFC] text-xs font-medium text-[#5B6472]">
              <tr>
                <th className="py-2.5 pl-6 pr-3">Interval</th>
                <th className="py-2.5 px-3 text-right">Moving Avg (k={maWindow})</th>
                <th className="py-2.5 px-3 text-right">ARIMA({arOrder},{diffOrder},0)</th>
                <th className="py-2.5 pl-3 pr-6 text-right">Confidence range</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0F3]">
              {result.points
                .filter((pt) => pt.isForecast)
                .map((pt) => (
                  <tr key={pt.index} className="hover:bg-[#F9FAFB]">
                    <td className="py-2.5 pl-6 pr-3 font-mono text-xs text-[#12161C] tabular-nums">
                      {pt.label}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-[#5B6472] tabular-nums">
                      {pt.movingAverage}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums">
                      {pt.arima}
                    </td>
                    <td className="py-2.5 pl-3 pr-6 text-right font-mono text-xs text-[#5B6472] tabular-nums">
                      {pt.arimaLower} – {pt.arimaUpper}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
