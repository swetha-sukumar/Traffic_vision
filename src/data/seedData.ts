import {
  CongestionLevel,
  CongestionThresholds,
  HourlyDataPoint,
  Junction,
  TrafficAlert,
  TrafficRecord,
} from '../types/traffic';

export const DEFAULT_THRESHOLDS: CongestionThresholds = {
  moderateOccupancy: 40,
  highOccupancy: 68,
};

export function classifyCongestion(
  occupancy: number,
  thresholds: CongestionThresholds = DEFAULT_THRESHOLDS
): CongestionLevel {
  if (occupancy >= thresholds.highOccupancy) return 'High';
  if (occupancy >= thresholds.moderateOccupancy) return 'Moderate';
  return 'Low';
}

export function sumVehicleCounts(counts: {
  car: number;
  motorcycle: number;
  bus: number;
  truck: number;
}): number {
  return counts.car + counts.motorcycle + counts.bus + counts.truck;
}

export const JUNCTIONS: Junction[] = [
  {
    id: 'jcn-01',
    code: 'JCN-01',
    name: 'MG Road Crossing',
    corridor: 'Central Arterial',
    lanes: 4,
    cameraLabel: 'Cam 01 · Eastbound Approach',
    imageUrl: '/src/assets/images/junction_mg_road_1797833383721.jpg',
    baseOccupancy: 54,
    avgSpeedKmh: 28,
    densityPer100m: 14.2,
    countsToday: { car: 1248, motorcycle: 612, bus: 146, truck: 94 },
    historicalCounts7d: { car: 8740, motorcycle: 4215, bus: 1018, truck: 662 },
    historicalCounts30d: { car: 37210, motorcycle: 18040, bus: 4340, truck: 2810 },
    defaultLoadFactor: 0.95,
  },
  {
    id: 'jcn-02',
    code: 'JCN-02',
    name: 'Outer Ring Highway',
    corridor: 'North Bypass',
    lanes: 6,
    cameraLabel: 'Cam 02 · Overpass Deck',
    imageUrl: '/src/assets/images/junction_ring_highway_1797833384273.jpg',
    baseOccupancy: 31,
    avgSpeedKmh: 62,
    densityPer100m: 8.6,
    countsToday: { car: 1924, motorcycle: 388, bus: 92, truck: 284 },
    historicalCounts7d: { car: 13480, motorcycle: 2690, bus: 644, truck: 1988 },
    historicalCounts30d: { car: 57620, motorcycle: 11430, bus: 2740, truck: 8510 },
    defaultLoadFactor: 0.58,
  },
  {
    id: 'jcn-03',
    code: 'JCN-03',
    name: 'Central Station Avenue',
    corridor: 'Transit Hub Loop',
    lanes: 4,
    cameraLabel: 'Cam 03 · South Plaza Gate',
    imageUrl: '/src/assets/images/junction_central_station_1797833381270.jpg',
    baseOccupancy: 46,
    avgSpeedKmh: 33,
    densityPer100m: 12.1,
    countsToday: { car: 982, motorcycle: 474, bus: 268, truck: 112 },
    historicalCounts7d: { car: 6850, motorcycle: 3310, bus: 1876, truck: 784 },
    historicalCounts30d: { car: 29480, motorcycle: 14190, bus: 8040, truck: 3360 },
    defaultLoadFactor: 0.82,
  },
  {
    id: 'jcn-04',
    code: 'JCN-04',
    name: 'Tech Corridor Boulevard',
    corridor: 'West Business Park',
    lanes: 6,
    cameraLabel: 'Cam 04 · Signalized Main',
    imageUrl: '/src/assets/images/junction_tech_corridor_1797833384965.jpg',
    baseOccupancy: 76,
    avgSpeedKmh: 16,
    densityPer100m: 22.8,
    countsToday: { car: 2156, motorcycle: 742, bus: 184, truck: 138 },
    historicalCounts7d: { car: 15092, motorcycle: 5194, bus: 1288, truck: 966 },
    historicalCounts30d: { car: 64680, motorcycle: 22260, bus: 5520, truck: 4140 },
    defaultLoadFactor: 1.38,
  },
];

// Deterministic pseudo-random helper so demo data stays consistent across reloads
function seededValue(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

const HOUR_WEIGHTS = [
  0.18, 0.14, 0.11, 0.1, 0.14, 0.28, 0.56, 0.88, 1.05, 0.92, 0.74, 0.68,
  0.72, 0.69, 0.76, 0.89, 1.08, 1.18, 1.04, 0.78, 0.58, 0.42, 0.31, 0.22,
];

export const HOURLY_SERIES: HourlyDataPoint[] = JUNCTIONS.flatMap((junction, jIdx) => {
  const dailyTotal = sumVehicleCounts(junction.countsToday);
  const weightSum = HOUR_WEIGHTS.reduce((acc, v) => acc + v, 0);
  const carRatio = junction.countsToday.car / dailyTotal;
  const motoRatio = junction.countsToday.motorcycle / dailyTotal;
  const busRatio = junction.countsToday.bus / dailyTotal;

  return HOUR_WEIGHTS.map((weight, hour) => {
    const jitter = 0.9 + seededValue(jIdx * 100 + hour + 7) * 0.2;
    const total = Math.round((dailyTotal * (weight / weightSum)) * jitter);
    const baseline = Math.round(dailyTotal * (weight / weightSum) * (0.94 + seededValue(jIdx * 50 + hour + 31) * 0.12));
    const car = Math.round(total * carRatio);
    const motorcycle = Math.round(total * motoRatio);
    const bus = Math.round(total * busRatio);
    const truck = Math.max(0, total - car - motorcycle - bus);
    const occupancy = Math.min(
      96,
      Math.max(10, Math.round(junction.baseOccupancy * (0.42 + weight * 0.78) * (0.93 + seededValue(hour * 13 + jIdx) * 0.14)))
    );

    return {
      hour: `${String(hour).padStart(2, '0')}:00`,
      junctionId: junction.id,
      total,
      baseline,
      car,
      motorcycle,
      bus,
      truck,
      occupancy,
    };
  });
});

// 48 x 15-minute intervals for real Moving Average vs ARIMA forecasting
export function getForecastInputSeries(junctionId: string): { label: string; value: number }[] {
  const jIdx = Math.max(0, JUNCTIONS.findIndex((j) => j.id === junctionId));
  const junction = JUNCTIONS[jIdx];
  const baseScale = sumVehicleCounts(junction.countsToday) / 96; // avg per 15-min window
  const result: { label: string; value: number }[] = [];

  // 12 hours ending at 18:00 (06:15 to 18:00)
  const startMinutes = 6 * 60 + 15;
  for (let i = 0; i < 48; i++) {
    const totalMin = startMinutes + i * 15;
    const hh = Math.floor(totalMin / 60) % 24;
    const mm = totalMin % 60;
    const hourFrac = hh + mm / 60;

    // Dual-peak commuter wave (morning peak ~08:30, evening peak ~17:30)
    const morningPeak = Math.exp(-Math.pow(hourFrac - 8.6, 2) / 3.2) * 0.72;
    const middayPlateau = 0.58;
    const eveningPeak = Math.exp(-Math.pow(hourFrac - 17.5, 2) / 4.0) * 0.92;
    const wave = middayPlateau + morningPeak + eveningPeak;
    const noise = (seededValue(jIdx * 311 + i * 17 + 5) - 0.5) * 0.22;

    const value = Math.max(12, Math.round(baseScale * (wave + noise)));
    result.push({
      label: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
      value,
    });
  }

  return result;
}

export const INITIAL_RECORDS: TrafficRecord[] = [
  {
    id: 'rec-1001',
    timestamp: '2026-12-20T18:00:00',
    junctionId: 'jcn-04',
    junctionName: 'Tech Corridor Boulevard',
    source: 'Synthetic Benchmark',
    car: 142,
    motorcycle: 56,
    bus: 12,
    truck: 9,
    total: 219,
    occupancyPercent: 78,
    densityPer100m: 23.4,
    avgSpeedKmh: 15,
    congestionLevel: 'High',
    notes: 'Evening peak queue spanning 3 inbound lanes near main signal.',
  },
  {
    id: 'rec-1002',
    timestamp: '2026-12-20T17:45:00',
    junctionId: 'jcn-01',
    junctionName: 'MG Road Crossing',
    source: 'Synthetic Benchmark',
    car: 98,
    motorcycle: 44,
    bus: 11,
    truck: 7,
    total: 160,
    occupancyPercent: 58,
    densityPer100m: 15.1,
    avgSpeedKmh: 26,
    congestionLevel: 'Moderate',
    notes: 'Steady cross-flow; transit bus stop occupancy slightly slows outer lane.',
  },
  {
    id: 'rec-1003',
    timestamp: '2026-12-20T17:30:00',
    junctionId: 'jcn-03',
    junctionName: 'Central Station Avenue',
    source: 'Synthetic Benchmark',
    car: 76,
    motorcycle: 38,
    bus: 22,
    truck: 8,
    total: 144,
    occupancyPercent: 49,
    densityPer100m: 12.6,
    avgSpeedKmh: 31,
    congestionLevel: 'Moderate',
    notes: 'Elevated bus arrivals matching suburban rail departure timetable.',
  },
  {
    id: 'rec-1004',
    timestamp: '2026-12-20T17:15:00',
    junctionId: 'jcn-02',
    junctionName: 'Outer Ring Highway',
    source: 'Synthetic Benchmark',
    car: 132,
    motorcycle: 26,
    bus: 6,
    truck: 21,
    total: 185,
    occupancyPercent: 32,
    densityPer100m: 8.8,
    avgSpeedKmh: 61,
    congestionLevel: 'Low',
    notes: 'Free-flow expressway conditions across all six lanes.',
  },
  {
    id: 'rec-1005',
    timestamp: '2026-12-20T16:45:00',
    junctionId: 'jcn-04',
    junctionName: 'Tech Corridor Boulevard',
    source: 'Synthetic Benchmark',
    car: 128,
    motorcycle: 48,
    bus: 10,
    truck: 8,
    total: 194,
    occupancyPercent: 71,
    densityPer100m: 20.9,
    avgSpeedKmh: 19,
    congestionLevel: 'High',
    notes: 'Outbound office egress building steadily ahead of 17:00 peak.',
  },
  {
    id: 'rec-1006',
    timestamp: '2026-12-20T16:15:00',
    junctionId: 'jcn-01',
    junctionName: 'MG Road Crossing',
    source: 'Synthetic Benchmark',
    car: 84,
    motorcycle: 39,
    bus: 9,
    truck: 6,
    total: 138,
    occupancyPercent: 47,
    densityPer100m: 12.8,
    avgSpeedKmh: 32,
    congestionLevel: 'Moderate',
    notes: 'Balanced directional volume.',
  },
  {
    id: 'rec-1007',
    timestamp: '2026-12-20T15:30:00',
    junctionId: 'jcn-02',
    junctionName: 'Outer Ring Highway',
    source: 'Synthetic Benchmark',
    car: 118,
    motorcycle: 21,
    bus: 5,
    truck: 19,
    total: 163,
    occupancyPercent: 28,
    densityPer100m: 7.9,
    avgSpeedKmh: 64,
    congestionLevel: 'Low',
    notes: 'Light afternoon freight movement in left lane.',
  },
  {
    id: 'rec-1008',
    timestamp: '2026-12-20T14:00:00',
    junctionId: 'jcn-03',
    junctionName: 'Central Station Avenue',
    source: 'Synthetic Benchmark',
    car: 58,
    motorcycle: 28,
    bus: 16,
    truck: 7,
    total: 109,
    occupancyPercent: 34,
    densityPer100m: 9.2,
    avgSpeedKmh: 39,
    congestionLevel: 'Low',
    notes: 'Midday off-peak period with minimal queue length.',
  },
  {
    id: 'rec-1009',
    timestamp: '2026-12-20T09:00:00',
    junctionId: 'jcn-04',
    junctionName: 'Tech Corridor Boulevard',
    source: 'Synthetic Benchmark',
    car: 138,
    motorcycle: 51,
    bus: 13,
    truck: 6,
    total: 208,
    occupancyPercent: 74,
    densityPer100m: 22.1,
    avgSpeedKmh: 17,
    congestionLevel: 'High',
    notes: 'Morning commuter surge peaking at junction entry.',
  },
  {
    id: 'rec-1010',
    timestamp: '2026-12-20T08:30:00',
    junctionId: 'jcn-01',
    junctionName: 'MG Road Crossing',
    source: 'Synthetic Benchmark',
    car: 106,
    motorcycle: 49,
    bus: 12,
    truck: 5,
    total: 172,
    occupancyPercent: 62,
    densityPer100m: 16.4,
    avgSpeedKmh: 24,
    congestionLevel: 'Moderate',
    notes: 'Morning school and office rush; signal cycle holding steady.',
  },
];

export const INITIAL_ALERTS: TrafficAlert[] = [
  {
    id: 'alt-1',
    junctionId: 'jcn-04',
    junctionName: 'Tech Corridor Boulevard',
    createdAt: '2026-12-20T18:02:00',
    severity: 'High',
    occupancyPercent: 78,
    densityPer100m: 23.4,
    message: 'Road occupancy reached 78% (threshold 68%) with average speed dropping to 15 km/h.',
    recommendedAction: 'Review east–west green phase duration and monitor spillback toward side ramps.',
    status: 'Open',
    source: 'Threshold Rule',
  },
  {
    id: 'alt-2',
    junctionId: 'jcn-04',
    junctionName: 'Tech Corridor Boulevard',
    createdAt: '2026-12-20T16:48:00',
    severity: 'High',
    occupancyPercent: 71,
    densityPer100m: 20.9,
    message: 'Sustained evening buildup exceeded High congestion limit for two consecutive intervals.',
    recommendedAction: 'Confirm camera view is clear and prepare corridor advisory signage.',
    status: 'Acknowledged',
    source: 'Threshold Rule',
  },
  {
    id: 'alt-3',
    junctionId: 'jcn-01',
    junctionName: 'MG Road Crossing',
    createdAt: '2026-12-20T17:46:00',
    severity: 'Moderate',
    occupancyPercent: 58,
    densityPer100m: 15.1,
    message: 'Occupancy rose to 58% during commuter peak with elevated bus frequency.',
    recommendedAction: 'Keep standard adaptive timing; check if queue clears within one cycle.',
    status: 'Open',
    source: 'Threshold Rule',
  },
  {
    id: 'alt-4',
    junctionId: 'jcn-03',
    junctionName: 'Central Station Avenue',
    createdAt: '2026-12-20T09:14:00',
    severity: 'Moderate',
    occupancyPercent: 52,
    densityPer100m: 13.4,
    message: 'Morning rail transfer wave pushed intersection density above Moderate threshold.',
    recommendedAction: 'Verify bus bay clearance and pedestrian crossing wait times.',
    status: 'Resolved',
    source: 'Historical Log',
  },
];

export const DATASET_REFERENCES = [
  {
    name: 'UA-DETRAC',
    focus: 'Multi-object vehicle detection & tracking',
    format: 'Video sequences (960×540, annotated)',
    usageNote: 'Academic research reference for YOLO detection & ByteTrack ID stability.',
    license: 'Non-commercial research license — verify terms before external download.',
  },
  {
    name: 'AI City Challenge',
    focus: 'Traffic video analytics & vehicle counting',
    format: 'Intersection camera clips & ground-truth tracks',
    usageNote: 'Benchmark design reference for virtual line-crossing accuracy evaluation.',
    license: 'Competition research agreement required for dataset access.',
  },
  {
    name: 'METR-LA',
    focus: 'Traffic speed & flow time-series forecasting',
    format: '5-minute sensor readings (CSV / HDF5)',
    usageNote: 'Reference pattern for interval aggregation, peak-hour cycles, and MAE/RMSE validation.',
    license: 'Openly cited academic benchmark; verify repository license.',
  },
];

export const SQLITE_SCHEMA_TABLES = [
  {
    name: 'junctions',
    purpose: 'Stores monitored intersection metadata and camera configuration.',
    columns: ['id TEXT PK', 'code TEXT', 'name TEXT', 'corridor TEXT', 'lanes INTEGER', 'camera_label TEXT'],
  },
  {
    name: 'vehicle_counts',
    purpose: 'Interval-aggregated vehicle crossing totals per junction.',
    columns: ['id TEXT PK', 'junction_id TEXT FK', 'timestamp TEXT', 'car_count INTEGER', 'motorcycle_count INTEGER', 'bus_count INTEGER', 'truck_count INTEGER', 'total_count INTEGER'],
  },
  {
    name: 'vehicle_categories',
    purpose: 'Lookup definitions for tracked classes and pixel occupancy weights.',
    columns: ['id TEXT PK', 'label TEXT', 'pcu_weight REAL', 'description TEXT'],
  },
  {
    name: 'congestion_records',
    purpose: 'Computed density, occupancy %, speed, and Low/Moderate/High status.',
    columns: ['id TEXT PK', 'junction_id TEXT FK', 'timestamp TEXT', 'occupancy_pct REAL', 'density_per_100m REAL', 'avg_speed_kmh REAL', 'level TEXT'],
  },
  {
    name: 'predictions',
    purpose: 'Moving Average and ARIMA forecast outputs with evaluation metrics.',
    columns: ['id TEXT PK', 'junction_id TEXT FK', 'target_timestamp TEXT', 'model_name TEXT', 'predicted_count REAL', 'actual_count REAL', 'mae REAL', 'rmse REAL'],
  },
];
