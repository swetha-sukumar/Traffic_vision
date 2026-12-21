import { useMemo, useState } from 'react';
import { AlertStatus, TrafficAlert } from '../types/traffic';
import { CongestionLabel } from './CongestionLabel';

interface AlertsPageProps {
  alerts: TrafficAlert[];
  onUpdateStatus: (id: string, status: AlertStatus) => void;
  onInspectJunction: (junctionId: string) => void;
}

export function AlertsPage({
  alerts,
  onUpdateStatus,
  onInspectJunction,
}: AlertsPageProps) {
  const [filter, setFilter] = useState<'All' | AlertStatus>('All');

  const counts = useMemo(
    () => ({
      All: alerts.length,
      Open: alerts.filter((a) => a.status === 'Open').length,
      Acknowledged: alerts.filter((a) => a.status === 'Acknowledged').length,
      Resolved: alerts.filter((a) => a.status === 'Resolved').length,
    }),
    [alerts]
  );

  const visible = useMemo(
    () => (filter === 'All' ? alerts : alerts.filter((a) => a.status === filter)),
    [alerts, filter]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#12161C]">
            Alerts
          </h1>
          <p className="mt-1 text-sm text-[#5B6472]">
            Congestion threshold notifications requiring human operator verification and follow-up.
          </p>
        </div>

        <div className="inline-flex flex-wrap border border-[#E3E6EA] bg-white p-0.5 self-start sm:self-auto" role="tablist" aria-label="Alert status filter">
          {(['All', 'Open', 'Acknowledged', 'Resolved'] as const).map((status) => (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={filter === status}
              onClick={() => setFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                filter === status ? 'bg-[#1D4ED8] text-white' : 'text-[#5B6472] hover:text-[#12161C]'
              }`}
            >
              {status} ({counts[status]})
            </button>
          ))}
        </div>
      </div>

      {/* Alert feed */}
      <div className="border border-[#E3E6EA] bg-white divide-y divide-[#E3E6EA]">
        {visible.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-[#12161C]">No {filter === 'All' ? '' : filter.toLowerCase() + ' '}alerts</p>
            <p className="mt-1 text-xs text-[#5B6472]">
              New alerts appear automatically when a saved monitoring snapshot exceeds your configured congestion threshold.
            </p>
          </div>
        ) : (
          visible.map((alert) => (
            <article key={alert.id} className="p-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-1.5 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#5B6472]">
                    <CongestionLabel level={alert.severity} />
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#12161C]">{alert.junctionName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(alert.createdAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{alert.source}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#12161C]">{alert.status}</span>
                  </div>

                  <p className="text-sm text-[#12161C]">{alert.message}</p>
                  <p className="text-xs leading-relaxed text-[#5B6472]">
                    Suggested review: {alert.recommendedAction}
                  </p>
                  <div className="pt-1 font-mono text-xs text-[#5B6472] tabular-nums">
                    Occupancy: {alert.occupancyPercent}% · Density: {alert.densityPer100m} veh/100m
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onInspectJunction(alert.junctionId)}
                    className="border border-[#D4D9E0] bg-white px-3 py-1.5 text-xs font-medium text-[#12161C] hover:bg-[#F6F7F8] cursor-pointer whitespace-nowrap"
                  >
                    Inspect feed
                  </button>
                  {alert.status === 'Open' && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(alert.id, 'Acknowledged')}
                      className="border border-[#D4D9E0] bg-white px-3 py-1.5 text-xs font-medium text-[#12161C] hover:bg-[#F6F7F8] cursor-pointer whitespace-nowrap"
                    >
                      Acknowledge
                    </button>
                  )}
                  {alert.status !== 'Resolved' ? (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(alert.id, 'Resolved')}
                      className="bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF] cursor-pointer whitespace-nowrap"
                    >
                      Mark resolved
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(alert.id, 'Open')}
                      className="border border-[#D4D9E0] bg-white px-3 py-1.5 text-xs font-medium text-[#5B6472] hover:text-[#12161C] cursor-pointer whitespace-nowrap"
                    >
                      Reopen
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))
        )}
      </div>

      <p className="text-xs text-[#5B6472]">
        Alerts are advisory notifications generated from configured density and occupancy thresholds. Traffic signal changes and field dispatch remain human-operator decisions.
      </p>
    </div>
  );
}
