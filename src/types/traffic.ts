export type VehicleClass = 'car' | 'motorcycle' | 'bus' | 'truck';

export type CongestionLevel = 'Low' | 'Moderate' | 'High';

export type PageId =
  | 'overview'
  | 'monitoring'
  | 'analytics'
  | 'congestion'
  | 'forecasting'
  | 'reports'
  | 'alerts';

export interface VehicleCountsByClass {
  car: number;
  motorcycle: number;
  bus: number;
  truck: number;
}

export interface Junction {
  id: string;
  code: string;
  name: string;
  corridor: string;
  lanes: number;
  cameraLabel: string;
  imageUrl: string;
  baseOccupancy: number;
  avgSpeedKmh: number;
  densityPer100m: number;
  countsToday: VehicleCountsByClass;
  historicalCounts7d: VehicleCountsByClass;
  historicalCounts30d: VehicleCountsByClass;
  defaultLoadFactor: number; // 0.3 to 1.6 for simulation demo
}

export interface HourlyDataPoint {
  hour: string;
  junctionId: string;
  total: number;
  baseline: number;
  car: number;
  motorcycle: number;
  bus: number;
  truck: number;
  occupancy: number;
}

export interface TrafficRecord {
  id: string;
  timestamp: string;
  junctionId: string;
  junctionName: string;
  source: 'Simulated Feed' | 'AI Frame Analysis' | 'Synthetic Benchmark';
  car: number;
  motorcycle: number;
  bus: number;
  truck: number;
  total: number;
  occupancyPercent: number;
  densityPer100m: number;
  avgSpeedKmh: number;
  congestionLevel: CongestionLevel;
  notes: string;
}

export type AlertStatus = 'Open' | 'Acknowledged' | 'Resolved';

export interface TrafficAlert {
  id: string;
  junctionId: string;
  junctionName: string;
  createdAt: string;
  severity: 'Moderate' | 'High';
  occupancyPercent: number;
  densityPer100m: number;
  message: string;
  recommendedAction: string;
  status: AlertStatus;
  source: 'Threshold Rule' | 'AI Frame Analysis' | 'Historical Log';
}

export interface CongestionThresholds {
  moderateOccupancy: number; // e.g. 40%
  highOccupancy: number; // e.g. 68%
}

export interface DetectedBox {
  label: VehicleClass;
  confidence: number;
  ymin: number; // 0-1000
  xmin: number; // 0-1000
  ymax: number; // 0-1000
  xmax: number; // 0-1000
}

export interface FrameAnalysisResult {
  detections: DetectedBox[];
  occupancyPercent: number;
  congestionLevel: CongestionLevel;
  summary: string;
  analyzedAt: string;
}

export interface ForecastPoint {
  index: number;
  label: string;
  actual: number | null;
  movingAverage: number | null;
  arima: number | null;
  arimaLower: number | null;
  arimaUpper: number | null;
  isForecast: boolean;
}

export interface ForecastMetrics {
  maMAE: number;
  maRMSE: number;
  arimaMAE: number;
  arimaRMSE: number;
  validationSize: number;
  arCoefficients: number[];
}

export interface ForecastResult {
  points: ForecastPoint[];
  metrics: ForecastMetrics;
  peakForecastValue: number;
  peakForecastLabel: string;
}
