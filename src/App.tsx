import { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  FileSpreadsheet,
  Gauge,
  LayoutDashboard,
  Menu,
  TrendingUp,
  Video,
  X,
} from 'lucide-react';
import {
  AlertStatus,
  CongestionThresholds,
  PageId,
  TrafficAlert,
  TrafficRecord,
} from './types/traffic';
import { INITIAL_RECORDS, JUNCTIONS } from './data/seedData';
import {
  exportRecordsToCsv,
  loadAlerts,
  loadRecords,
  loadThresholds,
  saveAlerts,
  saveRecords,
  saveThresholds,
} from './utils/storage';
import { OverviewPage } from './components/OverviewPage';
import { LiveMonitoringPage } from './components/LiveMonitoringPage';
import { VehicleAnalyticsPage } from './components/VehicleAnalyticsPage';
import { CongestionPage } from './components/CongestionPage';
import { ForecastingPage } from './components/ForecastingPage';
import { ReportsPage } from './components/ReportsPage';
import { AlertsPage } from './components/AlertsPage';

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'monitoring', label: 'Live Monitoring', icon: Video },
  { id: 'analytics', label: 'Vehicle Analytics', icon: BarChart3 },
  { id: 'congestion', label: 'Congestion', icon: Gauge },
  { id: 'forecasting', label: 'Forecasting', icon: TrendingUp },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet },
  { id: 'alerts', label: 'Alerts', icon: Bell },
];

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [selectedJunctionId, setSelectedJunctionId] = useState<string>(JUNCTIONS[0].id);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [records, setRecords] = useState<TrafficRecord[]>(() => loadRecords());
  const [alerts, setAlerts] = useState<TrafficAlert[]>(() => loadAlerts());
  const [thresholds, setThresholds] = useState<CongestionThresholds>(() => loadThresholds());

  useEffect(() => {
    saveRecords(records);
  }, [records]);

  useEffect(() => {
    saveAlerts(alerts);
  }, [alerts]);

  useEffect(() => {
    saveThresholds(thresholds);
  }, [thresholds]);

  const openAlertsCount = alerts.filter((a) => a.status === 'Open').length;

  const handleNavigate = (page: PageId) => {
    setActivePage(page);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleInspectJunction = (junctionId: string) => {
    setSelectedJunctionId(junctionId);
    handleNavigate('monitoring');
  };

  const handleAddRecord = (record: TrafficRecord, maybeAlert?: TrafficAlert) => {
    setRecords((prev) => [record, ...prev]);
    if (maybeAlert) {
      setAlerts((prev) => [maybeAlert, ...prev]);
    }
  };

  const handleDeleteRecord = (id: string) => {
    setRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const handleResetRecords = () => {
    setRecords(INITIAL_RECORDS);
  };

  const handleUpdateAlertStatus = (id: string, status: AlertStatus) => {
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status } : a))
    );
  };

  const currentNavLabel = NAV_ITEMS.find((n) => n.id === activePage)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-[#F6F7F8] text-[#12161C] flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col border-r border-[#E3E6EA] bg-white sticky top-0 h-screen">
        <div className="flex h-14 items-center border-b border-[#E3E6EA] px-6">
          <button
            type="button"
            onClick={() => handleNavigate('overview')}
            className="font-display text-lg font-bold tracking-tight text-[#12161C] whitespace-nowrap shrink-0 cursor-pointer"
          >
            TrafficVision
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-0.5" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex w-full items-center justify-between px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#EEF3FC] text-[#1D4ED8]'
                    : 'text-[#4B5563] hover:bg-[#F6F7F8] hover:text-[#12161C]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={active ? 2 : 1.75} />
                  <span>{item.label}</span>
                </span>
                {item.id === 'alerts' && openAlertsCount > 0 && (
                  <span className="font-mono text-xs font-medium text-[#B91C1C] tabular-nums">
                    {openAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#E3E6EA] px-6 py-4 text-xs text-[#5B6472]">
          <p className="font-medium text-[#12161C]">Municipal Demo Mode</p>
          <p className="mt-1 leading-relaxed">
            4 corridors loaded with synthetic benchmarks.
          </p>
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/30"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 max-w-[82vw] flex-col bg-white border-r border-[#E3E6EA]">
            <div className="flex h-14 items-center justify-between border-b border-[#E3E6EA] px-5">
              <span className="font-display text-lg font-bold tracking-tight text-[#12161C]">
                TrafficVision
              </span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-[#5B6472] hover:text-[#12161C] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-0.5" aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`flex w-full items-center justify-between px-3 py-2.5 text-sm font-medium cursor-pointer ${
                      active
                        ? 'bg-[#EEF3FC] text-[#1D4ED8]'
                        : 'text-[#4B5563] hover:bg-[#F6F7F8] hover:text-[#12161C]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      {item.label}
                    </span>
                    {item.id === 'alerts' && openAlertsCount > 0 && (
                      <span className="font-mono text-xs font-medium text-[#B91C1C] tabular-nums">
                        {openAlertsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main workspace column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[#E3E6EA] bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="p-1.5 text-[#5B6472] hover:text-[#12161C] lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#5B6472] whitespace-nowrap">TrafficVision</span>
              <span className="hidden sm:inline text-[#CBD5E1]" aria-hidden="true">/</span>
              <span className="font-medium text-[#12161C] truncate">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activePage === 'reports' ? (
              <button
                type="button"
                onClick={() => exportRecordsToCsv(records)}
                className="bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Export CSV
              </button>
            ) : activePage === 'monitoring' ? (
              <button
                type="button"
                onClick={() => handleNavigate('reports')}
                className="border border-[#D4D9E0] bg-white px-4 py-2 text-xs font-medium text-[#12161C] hover:bg-[#F6F7F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                View Reports
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNavigate('monitoring')}
                className="bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Live Feed
              </button>
            )}
          </div>
        </header>

        {/* Page content */}
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {activePage === 'overview' && (
            <OverviewPage
              junctions={JUNCTIONS}
              alerts={alerts}
              thresholds={thresholds}
              onInspectJunction={handleInspectJunction}
              onNavigate={handleNavigate}
            />
          )}
          {activePage === 'monitoring' && (
            <LiveMonitoringPage
              junctions={JUNCTIONS}
              selectedJunctionId={selectedJunctionId}
              onSelectJunction={setSelectedJunctionId}
              thresholds={thresholds}
              onAddRecord={handleAddRecord}
            />
          )}
          {activePage === 'analytics' && <VehicleAnalyticsPage junctions={JUNCTIONS} />}
          {activePage === 'congestion' && (
            <CongestionPage
              junctions={JUNCTIONS}
              thresholds={thresholds}
              onUpdateThresholds={setThresholds}
              onInspectJunction={handleInspectJunction}
            />
          )}
          {activePage === 'forecasting' && <ForecastingPage junctions={JUNCTIONS} />}
          {activePage === 'reports' && (
            <ReportsPage
              records={records}
              junctions={JUNCTIONS}
              onDeleteRecord={handleDeleteRecord}
              onResetRecords={handleResetRecords}
            />
          )}
          {activePage === 'alerts' && (
            <AlertsPage
              alerts={alerts}
              onUpdateStatus={handleUpdateAlertStatus}
              onInspectJunction={handleInspectJunction}
            />
          )}
        </main>

        <footer className="border-t border-[#E3E6EA] bg-white px-4 py-4 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-[1280px] flex-col gap-1 text-xs text-[#5B6472] sm:flex-row sm:items-center sm:justify-between">
            <span>TrafficVision — Traffic monitoring & forecasting workbench</span>
            <span>Advisory tool only · Human operators remain responsible for traffic control decisions.</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
