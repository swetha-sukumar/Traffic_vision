import { useMemo, useState } from 'react';
import { Download, RotateCcw, Search, Trash2 } from 'lucide-react';
import { CongestionLevel, Junction, TrafficRecord } from '../types/traffic';
import { DATASET_REFERENCES, SQLITE_SCHEMA_TABLES } from '../data/seedData';
import { exportRecordsToCsv } from '../utils/storage';
import { CongestionLabel } from './CongestionLabel';

interface ReportsPageProps {
  records: TrafficRecord[];
  junctions: Junction[];
  onDeleteRecord: (id: string) => void;
  onResetRecords: () => void;
}

export function ReportsPage({
  records,
  junctions,
  onDeleteRecord,
  onResetRecords,
}: ReportsPageProps) {
  const [tab, setTab] = useState<'records' | 'schema'>('records');
  const [search, setSearch] = useState('');
  const [junctionFilter, setJunctionFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState<'all' | CongestionLevel>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (junctionFilter !== 'all' && r.junctionId !== junctionFilter) return false;
      if (levelFilter !== 'all' && r.congestionLevel !== levelFilter) return false;
      if (
        q &&
        !r.junctionName.toLowerCase().includes(q) &&
        !r.notes.toLowerCase().includes(q) &&
        !r.source.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [records, search, junctionFilter, levelFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#12161C]">
            Reports & Records
          </h1>
          <p className="mt-1 text-sm text-[#5B6472]">
            Historical traffic logs saved from monitoring sessions, CSV export, and database schema documentation.
          </p>
        </div>

        <div className="inline-flex border border-[#E3E6EA] bg-white p-0.5 self-start sm:self-auto" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'records'}
            onClick={() => setTab('records')}
            className={`px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'records' ? 'bg-[#1D4ED8] text-white' : 'text-[#5B6472] hover:text-[#12161C]'
            }`}
          >
            Historical Records ({records.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'schema'}
            onClick={() => setTab('schema')}
            className={`px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'schema' ? 'bg-[#1D4ED8] text-white' : 'text-[#5B6472] hover:text-[#12161C]'
            }`}
          >
            Schema & Datasets
          </button>
        </div>
      </div>

      {tab === 'records' ? (
        <div className="space-y-4">
          {/* Filter bar */}
          <div className="flex flex-col gap-3 border border-[#E3E6EA] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center flex-1">
              <div className="relative flex-1 max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5B6472]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search junction, source, or notes"
                  className="w-full border border-[#D4D9E0] bg-white py-2 pl-9 pr-3 text-xs text-[#12161C] placeholder:text-[#8A94A3] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <select
                aria-label="Filter records by junction"
                value={junctionFilter}
                onChange={(e) => setJunctionFilter(e.target.value)}
                className="border border-[#D4D9E0] bg-white px-3 py-2 text-xs text-[#12161C] focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="all">All junctions</option>
                {junctions.map((j) => (
                  <option key={j.id} value={j.id}>{j.name}</option>
                ))}
              </select>

              <select
                aria-label="Filter records by congestion level"
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value as 'all' | CongestionLevel)}
                className="border border-[#D4D9E0] bg-white px-3 py-2 text-xs text-[#12161C] focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="all">All congestion levels</option>
                <option value="Low">Low</option>
                <option value="Moderate">Moderate</option>
                <option value="High">High</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onResetRecords}
                className="inline-flex items-center gap-1.5 border border-[#D4D9E0] bg-white px-3 py-2 text-xs font-medium text-[#12161C] hover:bg-[#F6F7F8] cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset demo data
              </button>
              <button
                type="button"
                onClick={() => exportRecordsToCsv(filtered)}
                disabled={filtered.length === 0}
                className="inline-flex items-center gap-1.5 bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Download CSV
              </button>
            </div>
          </div>

          {/* Records table */}
          <div className="border border-[#E3E6EA] bg-white overflow-x-auto">
            {filtered.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-[#12161C]">No matching traffic records</p>
                <p className="mt-1 text-xs text-[#5B6472]">
                  Adjust your search filters or save a snapshot from Live Monitoring.
                </p>
              </div>
            ) : (
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="border-b border-[#E3E6EA] bg-[#FAFBFC] text-xs font-medium text-[#5B6472]">
                  <tr>
                    <th className="py-2.5 pl-5 pr-3">Timestamp</th>
                    <th className="py-2.5 px-3">Junction & source</th>
                    <th className="py-2.5 px-3 text-right">Cars</th>
                    <th className="py-2.5 px-3 text-right">Moto</th>
                    <th className="py-2.5 px-3 text-right">Bus</th>
                    <th className="py-2.5 px-3 text-right">Truck</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 px-3 text-right">Occ.</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 pl-3 pr-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF0F3]">
                  {filtered.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F9FAFB] align-top">
                      <td className="py-3 pl-5 pr-3 font-mono text-xs text-[#5B6472] whitespace-nowrap tabular-nums">
                        {new Date(r.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' })}{' '}
                        {new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-xs font-medium text-[#12161C]">{r.junctionName}</div>
                        <div className="mt-0.5 text-[11px] text-[#5B6472]">{r.source}</div>
                        {r.notes && (
                          <div className="mt-1 max-w-xs text-[11px] text-[#5B6472] line-clamp-1" title={r.notes}>
                            {r.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{r.car}</td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{r.motorcycle}</td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{r.bus}</td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{r.truck}</td>
                      <td className="py-3 px-3 text-right font-mono text-xs font-semibold text-[#12161C] tabular-nums">{r.total}</td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{r.occupancyPercent}%</td>
                      <td className="py-3 px-3">
                        <CongestionLabel level={r.congestionLevel} />
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteRecord(r.id)}
                          aria-label={`Delete record ${r.id}`}
                          className="inline-flex items-center p-1 text-[#8A94A3] hover:text-[#B91C1C] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <p className="text-xs text-[#5B6472]">
            Showing {filtered.length} of {records.length} stored records (persisted in local browser storage).
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="border border-[#E3E6EA] bg-white p-6 lg:col-span-7">
            <h2 className="text-base font-semibold text-[#12161C]">Relational database schema (SQLite blueprint)</h2>
            <p className="mt-1 text-xs text-[#5B6472]">
              Target table design for the Python/SQLite backend aligned with TrafficVision Module 6.
            </p>
            <div className="mt-5 divide-y divide-[#EEF0F3]">
              {SQLITE_SCHEMA_TABLES.map((tbl) => (
                <div key={tbl.name} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-mono text-sm font-semibold text-[#1D4ED8]">{tbl.name}</h3>
                    <span className="text-xs text-[#5B6472]">{tbl.columns.length} columns</span>
                  </div>
                  <p className="mt-1 text-xs text-[#5B6472]">{tbl.purpose}</p>
                  <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#334155]">
                    {tbl.columns.join('  ·  ')}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="border border-[#E3E6EA] bg-white p-6 lg:col-span-5">
            <h2 className="text-base font-semibold text-[#12161C]">Open dataset references</h2>
            <p className="mt-1 text-xs text-[#5B6472]">
              Research benchmarks referenced during system design. Verify license terms prior to downloading external video datasets.
            </p>
            <div className="mt-5 divide-y divide-[#EEF0F3]">
              {DATASET_REFERENCES.map((ds) => (
                <div key={ds.name} className="py-4 first:pt-0 last:pb-0">
                  <h3 className="text-sm font-semibold text-[#12161C]">{ds.name}</h3>
                  <p className="mt-0.5 text-xs text-[#5B6472]">{ds.focus} · {ds.format}</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#334155]">{ds.usageNote}</p>
                  <p className="mt-1 text-[11px] text-[#5B6472]">{ds.license}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
