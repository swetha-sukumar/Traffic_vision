import { CongestionThresholds, TrafficAlert, TrafficRecord } from '../types/traffic';
import { DEFAULT_THRESHOLDS, INITIAL_ALERTS, INITIAL_RECORDS } from '../data/seedData';

const KEYS = {
  records: 'trafficvision_records_v1',
  alerts: 'trafficvision_alerts_v1',
  thresholds: 'trafficvision_thresholds_v1',
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota failures gracefully
  }
}

export function loadRecords(): TrafficRecord[] {
  const data = safeRead<TrafficRecord[]>(KEYS.records, INITIAL_RECORDS);
  return Array.isArray(data) && data.length > 0 ? data : INITIAL_RECORDS;
}

export function saveRecords(records: TrafficRecord[]): void {
  safeWrite(KEYS.records, records);
}

export function loadAlerts(): TrafficAlert[] {
  const data = safeRead<TrafficAlert[]>(KEYS.alerts, INITIAL_ALERTS);
  return Array.isArray(data) ? data : INITIAL_ALERTS;
}

export function saveAlerts(alerts: TrafficAlert[]): void {
  safeWrite(KEYS.alerts, alerts);
}

export function loadThresholds(): CongestionThresholds {
  const data = safeRead<CongestionThresholds>(KEYS.thresholds, DEFAULT_THRESHOLDS);
  if (
    typeof data?.moderateOccupancy === 'number' &&
    typeof data?.highOccupancy === 'number' &&
    data.moderateOccupancy < data.highOccupancy
  ) {
    return data;
  }
  return DEFAULT_THRESHOLDS;
}

export function saveThresholds(thresholds: CongestionThresholds): void {
  safeWrite(KEYS.thresholds, thresholds);
}

export function exportRecordsToCsv(records: TrafficRecord[]): void {
  const headers = [
    'ID',
    'Timestamp',
    'Junction Code',
    'Junction Name',
    'Source',
    'Cars',
    'Motorcycles',
    'Buses',
    'Trucks',
    'Total Vehicles',
    'Occupancy (%)',
    'Density (veh/100m)',
    'Avg Speed (km/h)',
    'Congestion Level',
    'Notes',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = records.map((r) => [
    r.id,
    r.timestamp,
    r.junctionId.toUpperCase(),
    r.junctionName,
    r.source,
    r.car,
    r.motorcycle,
    r.bus,
    r.truck,
    r.total,
    r.occupancyPercent,
    r.densityPer100m,
    r.avgSpeedKmh,
    r.congestionLevel,
    r.notes,
  ]);

  const csvContent = [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `trafficvision_report_${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
