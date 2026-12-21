import { useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  Save,
  ScanEye,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CongestionLevel,
  CongestionThresholds,
  DetectedBox,
  FrameAnalysisResult,
  Junction,
  TrafficAlert,
  TrafficRecord,
  VehicleClass,
  VehicleCountsByClass,
} from '../types/traffic';
import { classifyCongestion, sumVehicleCounts } from '../data/seedData';
import { CongestionLabel } from './CongestionLabel';

interface LiveMonitoringPageProps {
  junctions: Junction[];
  selectedJunctionId: string;
  onSelectJunction: (id: string) => void;
  thresholds: CongestionThresholds;
  onAddRecord: (record: TrafficRecord, maybeAlert?: TrafficAlert) => void;
}

interface TrackedVehicle {
  id: number;
  label: VehicleClass;
  x: number; // normalized 0..1 center
  y: number; // normalized 0..1 center
  w: number; // normalized width
  h: number; // normalized height
  vx: number; // normalized velocity per second
  vy: number;
  confidence: number;
  trail: Array<{ x: number; y: number }>;
  prevSide: -1 | 1;
  counted: boolean;
}

const CLASS_COLORS: Record<VehicleClass, string> = {
  car: '#1D4ED8',
  motorcycle: '#0F766E',
  bus: '#B45309',
  truck: '#475569',
};

const CLASS_LABELS: Record<VehicleClass, string> = {
  car: 'Car',
  motorcycle: 'Motorcycle',
  bus: 'Bus',
  truck: 'Truck',
};

const CLASS_SIZES: Record<VehicleClass, { w: number; h: number }> = {
  car: { w: 0.064, h: 0.072 },
  motorcycle: { w: 0.032, h: 0.045 },
  bus: { w: 0.088, h: 0.115 },
  truck: { w: 0.078, h: 0.105 },
};

// Lane trajectories per junction matching generated CCTV angles
interface LaneSpec {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  speedMin: number;
  speedMax: number;
}

const JUNCTION_LANES: Record<string, LaneSpec[]> = {
  'jcn-01': [
    { startX: 0.18, startY: 0.24, endX: 0.88, endY: 0.82, speedMin: 0.11, speedMax: 0.19 },
    { startX: 0.26, startY: 0.20, endX: 0.94, endY: 0.72, speedMin: 0.12, speedMax: 0.2 },
    { startX: 0.84, startY: 0.22, endX: 0.12, endY: 0.86, speedMin: 0.11, speedMax: 0.18 },
    { startX: 0.76, startY: 0.20, endX: 0.05, endY: 0.74, speedMin: 0.1, speedMax: 0.16 },
  ],
  'jcn-02': [
    { startX: 0.44, startY: 0.14, endX: 0.16, endY: 1.04, speedMin: 0.2, speedMax: 0.3 },
    { startX: 0.47, startY: 0.14, endX: 0.31, endY: 1.04, speedMin: 0.22, speedMax: 0.34 },
    { startX: 0.55, startY: 1.04, endX: 0.52, endY: 0.14, speedMin: 0.21, speedMax: 0.32 },
    { startX: 0.74, startY: 1.04, endX: 0.56, endY: 0.14, speedMin: 0.19, speedMax: 0.29 },
  ],
  'jcn-03': [
    { startX: 0.14, startY: 0.42, endX: 0.88, endY: 0.90, speedMin: 0.11, speedMax: 0.18 },
    { startX: 0.24, startY: 0.36, endX: 0.96, endY: 0.76, speedMin: 0.12, speedMax: 0.19 },
    { startX: 0.78, startY: 0.28, endX: 0.16, endY: 0.94, speedMin: 0.1, speedMax: 0.17 },
  ],
  'jcn-04': [
    { startX: 0.49, startY: 0.48, endX: 0.46, endY: 1.05, speedMin: 0.07, speedMax: 0.11 },
    { startX: 0.56, startY: 0.48, endX: 0.61, endY: 1.05, speedMin: 0.06, speedMax: 0.1 },
    { startX: 0.63, startY: 0.48, endX: 0.77, endY: 1.05, speedMin: 0.07, speedMax: 0.11 },
    { startX: 0.36, startY: 1.05, endX: 0.44, endY: 0.46, speedMin: 0.09, speedMax: 0.14 },
    { startX: 0.22, startY: 1.05, endX: 0.38, endY: 0.46, speedMin: 0.1, speedMax: 0.15 },
  ],
};

function pickVehicleClass(): VehicleClass {
  const r = Math.random();
  if (r < 0.56) return 'car';
  if (r < 0.80) return 'motorcycle';
  if (r < 0.91) return 'bus';
  return 'truck';
}

export function LiveMonitoringPage({
  junctions,
  selectedJunctionId,
  onSelectJunction,
  thresholds,
  onAddRecord,
}: LiveMonitoringPageProps) {
  const junction = junctions.find((j) => j.id === selectedJunctionId) || junctions[0];

  const [mode, setMode] = useState<'demo' | 'upload'>('demo');
  const [isPlaying, setIsPlaying] = useState(true);
  const [showBoxes, setShowBoxes] = useState(true);
  const [showIds, setShowIds] = useState(true);
  const [showTrails, setShowTrails] = useState(true);
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.6);
  const [lineYPercent, setLineYPercent] = useState(58);
  const [loadFactor, setLoadFactor] = useState(junction.defaultLoadFactor);
  const [counts, setCounts] = useState<VehicleCountsByClass>({ car: 0, motorcycle: 0, bus: 0, truck: 0 });
  const [activeObjects, setActiveObjects] = useState(0);
  const [snapshotNotice, setSnapshotNotice] = useState<string | null>(null);

  // Upload & real AI frame detection state
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [uploadedType, setUploadedType] = useState<'image' | 'video' | null>(null);
  const [uploadedName, setUploadedName] = useState<string>('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<FrameAnalysisResult | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const uploadedImgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const vehiclesRef = useRef<TrackedVehicle[]>([]);
  const nextIdRef = useRef(101);
  const spawnAccumRef = useRef(0);
  const lastFrameRef = useRef<number>(0);
  const lineFlashRef = useRef<number>(0);
  const countsRef = useRef<VehicleCountsByClass>({ car: 0, motorcycle: 0, bus: 0, truck: 0 });
  const draggingLineRef = useRef(false);

  // Keep simulation config synced inside refs for smooth animation frame access
  const simConfigRef = useRef({
    isPlaying,
    showBoxes,
    showIds,
    showTrails,
    confidenceThreshold,
    lineYPercent,
    loadFactor,
    junctionId: junction.id,
  });

  useEffect(() => {
    simConfigRef.current = {
      isPlaying,
      showBoxes,
      showIds,
      showTrails,
      confidenceThreshold,
      lineYPercent,
      loadFactor,
      junctionId: junction.id,
    };
  }, [isPlaying, showBoxes, showIds, showTrails, confidenceThreshold, lineYPercent, loadFactor, junction.id]);

  // Reset tracks when switching junction
  useEffect(() => {
    setLoadFactor(junction.defaultLoadFactor);
    vehiclesRef.current = [];
    nextIdRef.current = 101;
    countsRef.current = { car: 0, motorcycle: 0, bus: 0, truck: 0 };
    setCounts({ car: 0, motorcycle: 0, bus: 0, truck: 0 });
    setActiveObjects(0);
    setSnapshotNotice(null);
  }, [junction.id, junction.defaultLoadFactor]);

  // Clean up object URL on unmount or replace
  useEffect(() => {
    return () => {
      if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
    };
  }, [uploadedUrl]);

  // Demo ByteTrack simulation loop
  useEffect(() => {
    if (mode !== 'demo') return;

    let rafId = 0;
    const width = 1280;
    const height = 720;

    // Seed initial vehicles so the scene feels immediately active
    const spawnVehicle = (initialProgress?: number) => {
      const cfg = simConfigRef.current;
      const lanes = JUNCTION_LANES[cfg.junctionId] || JUNCTION_LANES['jcn-01'];
      const lane = lanes[Math.floor(Math.random() * lanes.length)];
      const dx = lane.endX - lane.startX;
      const dy = lane.endY - lane.startY;
      const len = Math.hypot(dx, dy) || 1;
      const speed = lane.speedMin + Math.random() * (lane.speedMax - lane.speedMin);
      const cls = pickVehicleClass();
      const baseSize = CLASS_SIZES[cls];
      const t = initialProgress ?? 0;
      const x = lane.startX + dx * t;
      const y = lane.startY + dy * t;
      const lineY = cfg.lineYPercent / 100;

      const veh: TrackedVehicle = {
        id: nextIdRef.current++,
        label: cls,
        x,
        y,
        w: baseSize.w,
        h: baseSize.h,
        vx: (dx / len) * speed,
        vy: (dy / len) * speed,
        confidence: Number((0.68 + Math.random() * 0.29).toFixed(2)),
        trail: [{ x, y }],
        prevSide: y < lineY ? -1 : 1,
        counted: initialProgress !== undefined && t > 0.55,
      };
      vehiclesRef.current.push(veh);
    };

    if (vehiclesRef.current.length === 0) {
      for (let i = 0; i < 6; i++) {
        spawnVehicle(0.15 + Math.random() * 0.55);
      }
    }

    lastFrameRef.current = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const cfg = simConfigRef.current;

      if (canvas && ctx) {
        ctx.clearRect(0, 0, width, height);

        // Draw CCTV background image if ready
        const bgImg = imgRef.current;
        if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
          ctx.drawImage(bgImg, 0, 0, width, height);
          // Slight subtle contrast scrim so thin tracking lines read cleanly
          ctx.fillStyle = 'rgba(12, 16, 22, 0.08)';
          ctx.fillRect(0, 0, width, height);
        } else {
          ctx.fillStyle = '#1E242E';
          ctx.fillRect(0, 0, width, height);
        }

        const lineYNorm = cfg.lineYPercent / 100;
        const lineY = lineYNorm * height;

        // Advance simulation when playing
        if (cfg.isPlaying) {
          spawnAccumRef.current += dt * cfg.loadFactor * 1.45;
          while (spawnAccumRef.current >= 1) {
            spawnAccumRef.current -= 1;
            if (vehiclesRef.current.length < Math.round(14 * cfg.loadFactor + 4)) {
              spawnVehicle(0);
            }
          }

          let countsChanged = false;
          const surviving: TrackedVehicle[] = [];

          for (const v of vehiclesRef.current) {
            const speedScale = cfg.loadFactor > 1.15 ? 0.68 : cfg.loadFactor < 0.65 ? 1.12 : 0.92;
            v.x += v.vx * dt * speedScale;
            v.y += v.vy * dt * speedScale;

            // Perspective scaling as vehicle sits lower in frame
            const scale = 0.68 + Math.max(0, Math.min(1, v.y)) * 0.56;
            const base = CLASS_SIZES[v.label];
            v.w = base.w * scale;
            v.h = base.h * scale;

            // Record trajectory trail
            if (v.trail.length === 0 || Math.hypot(v.x - v.trail[v.trail.length - 1].x, v.y - v.trail[v.trail.length - 1].y) > 0.015) {
              v.trail.push({ x: v.x, y: v.y });
              if (v.trail.length > 10) v.trail.shift();
            }

            // Virtual counting-line crossing check (duplicate-free via v.counted)
            const currentSide: -1 | 1 = v.y < lineYNorm ? -1 : 1;
            if (!v.counted && currentSide !== v.prevSide && v.confidence >= cfg.confidenceThreshold) {
              v.counted = true;
              countsRef.current[v.label] += 1;
              countsChanged = true;
              lineFlashRef.current = 0.35;
            }
            v.prevSide = currentSide;

            if (v.x > -0.15 && v.x < 1.15 && v.y > -0.15 && v.y < 1.15) {
              surviving.push(v);
            }
          }

          vehiclesRef.current = surviving;
          if (countsChanged) {
            setCounts({ ...countsRef.current });
          }
          setActiveObjects(
            surviving.filter((v) => v.confidence >= cfg.confidenceThreshold).length
          );
        }

        if (lineFlashRef.current > 0) {
          lineFlashRef.current = Math.max(0, lineFlashRef.current - dt);
        }

        // Draw virtual counting line
        ctx.save();
        ctx.strokeStyle = lineFlashRef.current > 0 ? '#16A34A' : '#1D4ED8';
        ctx.lineWidth = lineFlashRef.current > 0 ? 3.5 : 2.5;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.moveTo(0, lineY);
        ctx.lineTo(width, lineY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Line label tag
        const lineTag = `Counting Line · Y=${cfg.lineYPercent}%`;
        ctx.font = '500 13px "IBM Plex Mono", monospace';
        const tagW = ctx.measureText(lineTag).width + 16;
        ctx.fillStyle = lineFlashRef.current > 0 ? '#15803D' : '#1D4ED8';
        ctx.fillRect(16, Math.max(8, lineY - 28), tagW, 22);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(lineTag, 24, Math.max(24, lineY - 12));
        ctx.restore();

        // Draw tracks & bounding boxes
        for (const v of vehiclesRef.current) {
          if (v.confidence < cfg.confidenceThreshold) continue;
          const color = CLASS_COLORS[v.label];
          const cx = v.x * width;
          const cy = v.y * height;
          const bw = v.w * width;
          const bh = v.h * height;
          const bx = cx - bw / 2;
          const by = cy - bh / 2;

          if (cfg.showTrails && v.trail.length > 1) {
            ctx.save();
            ctx.strokeStyle = color;
            ctx.globalAlpha = 0.55;
            ctx.lineWidth = 2;
            ctx.beginPath();
            v.trail.forEach((pt, idx) => {
              if (idx === 0) ctx.moveTo(pt.x * width, pt.y * height);
              else ctx.lineTo(pt.x * width, pt.y * height);
            });
            ctx.stroke();
            ctx.restore();
          }

          if (cfg.showBoxes) {
            ctx.save();
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.strokeRect(bx, by, bw, bh);

            // Subtle corner ticks for crisp computer vision look
            const tick = Math.min(10, bw * 0.25, bh * 0.25);
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(bx, by + tick); ctx.lineTo(bx, by); ctx.lineTo(bx + tick, by);
            ctx.moveTo(bx + bw - tick, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + tick);
            ctx.moveTo(bx, by + bh - tick); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + tick, by + bh);
            ctx.moveTo(bx + bw - tick, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw, by + bh - tick);
            ctx.stroke();

            if (cfg.showIds) {
              const labelText = `#${v.id} ${CLASS_LABELS[v.label]} ${Math.round(v.confidence * 100)}%`;
              ctx.font = '500 11px "IBM Plex Mono", monospace';
              const tw = ctx.measureText(labelText).width + 10;
              const ly = by > 20 ? by - 18 : by + bh + 2;
              ctx.fillStyle = color;
              ctx.fillRect(bx, ly, tw, 17);
              ctx.fillStyle = '#FFFFFF';
              ctx.fillText(labelText, bx + 5, ly + 12);
            }
            ctx.restore();
          }
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [mode, junction.id]);

  // Live computed metrics for demo mode
  const demoOccupancy = Math.min(
    96,
    Math.max(12, Math.round(junction.baseOccupancy * (loadFactor / junction.defaultLoadFactor)))
  );
  const demoDensity = Number((junction.densityPer100m * (loadFactor / junction.defaultLoadFactor)).toFixed(1));
  const demoSpeed = Math.max(
    8,
    Math.round(junction.avgSpeedKmh / Math.pow(loadFactor / junction.defaultLoadFactor, 0.7))
  );
  const demoCongestion: CongestionLevel = classifyCongestion(demoOccupancy, thresholds);
  const demoTotalCount = sumVehicleCounts(counts);

  const handleResetCounts = () => {
    countsRef.current = { car: 0, motorcycle: 0, bus: 0, truck: 0 };
    vehiclesRef.current.forEach((v) => {
      v.counted = false;
      v.prevSide = v.y < lineYPercent / 100 ? -1 : 1;
    });
    setCounts({ car: 0, motorcycle: 0, bus: 0, truck: 0 });
    setSnapshotNotice('Counters reset for this session.');
  };

  const handleSaveDemoSnapshot = () => {
    const nowIso = new Date().toISOString();
    const record: TrafficRecord = {
      id: `rec-${Date.now()}`,
      timestamp: nowIso,
      junctionId: junction.id,
      junctionName: junction.name,
      source: 'Simulated Feed',
      car: counts.car,
      motorcycle: counts.motorcycle,
      bus: counts.bus,
      truck: counts.truck,
      total: demoTotalCount,
      occupancyPercent: demoOccupancy,
      densityPer100m: demoDensity,
      avgSpeedKmh: demoSpeed,
      congestionLevel: demoCongestion,
      notes: `Captured from simulated demo feed at load factor ${loadFactor.toFixed(2)}x (line Y=${lineYPercent}%).`,
    };

    const maybeAlert: TrafficAlert | undefined =
      demoCongestion === 'High' || demoCongestion === 'Moderate'
        ? {
            id: `alt-${Date.now()}`,
            junctionId: junction.id,
            junctionName: junction.name,
            createdAt: nowIso,
            severity: demoCongestion,
            occupancyPercent: demoOccupancy,
            densityPer100m: demoDensity,
            message: `Simulated snapshot recorded ${demoOccupancy}% occupancy (${demoCongestion}) with ${demoTotalCount} counted vehicles.`,
            recommendedAction:
              demoCongestion === 'High'
                ? 'Inspect adjacent approaches and review signal green-split duration.'
                : 'Continue monitoring queue recovery across next two signal cycles.',
            status: 'Open',
            source: 'Threshold Rule',
          }
        : undefined;

    onAddRecord(record, maybeAlert);
    setSnapshotNotice(`Saved snapshot (${demoTotalCount} vehicles) to Reports${maybeAlert ? ' and generated an alert' : ''}.`);
  };

  // Dragging counting line directly on the canvas
  const updateLineFromClientY = (clientY: number, el: HTMLElement | null) => {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = Math.round(((clientY - rect.top) / rect.height) * 100);
    setLineYPercent(Math.min(88, Math.max(15, pct)));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);

    const isVideo = file.type.startsWith('video/');
    const url = URL.createObjectURL(file);
    setUploadedUrl(url);
    setUploadedType(isVideo ? 'video' : 'image');
    setUploadedName(file.name);
    setAnalysisResult(null);
    setAnalysisError(null);
    setSnapshotNotice(null);
    e.target.value = '';
  };

  const handleClearUpload = () => {
    if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
    setUploadedUrl(null);
    setUploadedType(null);
    setUploadedName('');
    setAnalysisResult(null);
    setAnalysisError(null);
  };

  const handleAnalyzeFrame = async () => {
    setAnalysisError(null);
    setSnapshotNotice(null);
    setAnalyzing(true);

    try {
      let sourceEl: HTMLImageElement | HTMLVideoElement | null = null;
      let natW = 0;
      let natH = 0;

      if (uploadedType === 'video' && videoRef.current) {
        sourceEl = videoRef.current;
        natW = videoRef.current.videoWidth;
        natH = videoRef.current.videoHeight;
      } else if (uploadedType === 'image' && uploadedImgRef.current) {
        sourceEl = uploadedImgRef.current;
        natW = uploadedImgRef.current.naturalWidth;
        natH = uploadedImgRef.current.naturalHeight;
      }

      if (!sourceEl || natW === 0 || natH === 0) {
        throw new Error('Wait until the image or video frame finishes loading before running detection.');
      }

      const maxDim = 1280;
      const scale = Math.min(1, maxDim / Math.max(natW, natH));
      const offscreen = document.createElement('canvas');
      offscreen.width = Math.max(1, Math.round(natW * scale));
      offscreen.height = Math.max(1, Math.round(natH * scale));
      const ctx = offscreen.getContext('2d');
      if (!ctx) throw new Error('Unable to capture frame from media.');

      ctx.drawImage(sourceEl, 0, 0, offscreen.width, offscreen.height);
      const dataUrl = offscreen.toDataURL('image/jpeg', 0.85);

      const response = await fetch('/api/analyze-frame', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: 'image/jpeg',
          junctionName: uploadedName || junction.name,
        }),
      });

      const payload = (await response.json()) as FrameAnalysisResult & { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || `Detection failed with status ${response.status}`);
      }

      setAnalysisResult(payload);
    } catch (err: unknown) {
      setAnalysisError(err instanceof Error ? err.message : 'Frame analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveAnalysisSnapshot = () => {
    if (!analysisResult) return;
    const filtered = analysisResult.detections.filter((d) => d.confidence >= confidenceThreshold);
    const byClass: VehicleCountsByClass = { car: 0, motorcycle: 0, bus: 0, truck: 0 };
    filtered.forEach((d) => {
      byClass[d.label] += 1;
    });
    const total = sumVehicleCounts(byClass);
    const level = classifyCongestion(analysisResult.occupancyPercent, thresholds);

    const record: TrafficRecord = {
      id: `rec-${Date.now()}`,
      timestamp: analysisResult.analyzedAt,
      junctionId: junction.id,
      junctionName: uploadedName ? `${uploadedName} (${junction.code})` : junction.name,
      source: 'AI Frame Analysis',
      ...byClass,
      total,
      occupancyPercent: analysisResult.occupancyPercent,
      densityPer100m: Number((total * 1.15).toFixed(1)),
      avgSpeedKmh: Math.max(10, Math.round(60 - analysisResult.occupancyPercent * 0.58)),
      congestionLevel: level,
      notes: analysisResult.summary,
    };

    const maybeAlert: TrafficAlert | undefined =
      level === 'High'
        ? {
            id: `alt-${Date.now()}`,
            junctionId: junction.id,
            junctionName: uploadedName || junction.name,
            createdAt: analysisResult.analyzedAt,
            severity: 'High',
            occupancyPercent: analysisResult.occupancyPercent,
            densityPer100m: Number((total * 1.15).toFixed(1)),
            message: `Uploaded frame analysis detected ${total} vehicles with ${analysisResult.occupancyPercent}% estimated occupancy.`,
            recommendedAction: analysisResult.summary,
            status: 'Open',
            source: 'AI Frame Analysis',
          }
        : undefined;

    onAddRecord(record, maybeAlert);
    setSnapshotNotice(`Saved AI frame analysis (${total} vehicles) to Reports.`);
  };

  const filteredUploadDetections: DetectedBox[] = analysisResult
    ? analysisResult.detections.filter((d) => d.confidence >= confidenceThreshold)
    : [];

  const uploadClassCounts: VehicleCountsByClass = filteredUploadDetections.reduce(
    (acc, d) => {
      acc[d.label] += 1;
      return acc;
    },
    { car: 0, motorcycle: 0, bus: 0, truck: 0 }
  );

  return (
    <div className="space-y-6">
      {/* Header row + source mode switcher */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#12161C]">
            Live Monitoring
          </h1>
          <p className="mt-1 text-sm text-[#5B6472]">
            Inspect simulated multi-object tracking feeds or upload your own traffic video or frame for detection.
          </p>
        </div>

        <div className="inline-flex border border-[#E3E6EA] bg-white p-0.5 self-start sm:self-auto" role="tablist" aria-label="Video source mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'demo'}
            onClick={() => { setMode('demo'); setSnapshotNotice(null); }}
            className={`px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              mode === 'demo' ? 'bg-[#1D4ED8] text-white' : 'text-[#5B6472] hover:text-[#12161C]'
            }`}
          >
            Demo Junction Feeds
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'upload'}
            onClick={() => { setMode('upload'); setSnapshotNotice(null); }}
            className={`px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              mode === 'upload' ? 'bg-[#1D4ED8] text-white' : 'text-[#5B6472] hover:text-[#12161C]'
            }`}
          >
            Upload Video / Frame
          </button>
        </div>
      </div>

      {/* Hidden source image preloader for demo canvas */}
      <img
        ref={imgRef}
        src={junction.imageUrl}
        alt=""
        referrerPolicy="no-referrer"
        className="hidden"
      />

      {snapshotNotice && (
        <div className="flex items-center justify-between border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-xs text-[#166534]">
          <span>{snapshotNotice}</span>
          <button
            type="button"
            onClick={() => setSnapshotNotice(null)}
            className="font-medium hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Primary camera viewport */}
        <div className="space-y-4 xl:col-span-8">
          {/* Junction tabs when in demo mode */}
          {mode === 'demo' && (
            <div className="flex flex-wrap items-center gap-1 border-b border-[#E3E6EA]">
              {junctions.map((j) => {
                const active = j.id === junction.id;
                return (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => onSelectJunction(j.id)}
                    className={`border-b-2 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'border-[#1D4ED8] text-[#12161C]'
                        : 'border-transparent text-[#5B6472] hover:text-[#12161C]'
                    }`}
                  >
                    {j.name}
                  </button>
                );
              })}
            </div>
          )}

          {/* Camera Canvas / Upload Stage */}
          <div className="border border-[#E3E6EA] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3E6EA] px-4 py-2.5 text-xs text-[#5B6472]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-medium text-[#12161C] truncate">
                  {mode === 'demo' ? junction.cameraLabel : uploadedName || 'No file selected'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">
                  {mode === 'demo' ? 'Simulated Demo Feed' : 'AI Frame Analysis'}
                </span>
              </div>

              {mode === 'demo' ? (
                <div className="flex items-center gap-3">
                  <CongestionLabel level={demoCongestion} />
                  <span className="font-mono tabular-nums whitespace-nowrap">{demoOccupancy}% occ.</span>
                </div>
              ) : (
                analysisResult && (
                  <div className="flex items-center gap-3">
                    <CongestionLabel level={classifyCongestion(analysisResult.occupancyPercent, thresholds)} />
                    <span className="font-mono tabular-nums whitespace-nowrap">
                      {analysisResult.occupancyPercent}% occ.
                    </span>
                  </div>
                )
              )}
            </div>

            {mode === 'demo' ? (
              <div
                className="relative aspect-video w-full overflow-hidden bg-[#1E242E] select-none cursor-ns-resize"
                title="Drag vertically to reposition the virtual counting line"
                onPointerDown={(e) => {
                  draggingLineRef.current = true;
                  updateLineFromClientY(e.clientY, e.currentTarget);
                }}
                onPointerMove={(e) => {
                  if (draggingLineRef.current) {
                    updateLineFromClientY(e.clientY, e.currentTarget);
                  }
                }}
                onPointerUp={() => { draggingLineRef.current = false; }}
                onPointerLeave={() => { draggingLineRef.current = false; }}
              >
                <canvas
                  ref={canvasRef}
                  width={1280}
                  height={720}
                  className="block h-full w-full"
                />
              </div>
            ) : (
              <div className="relative aspect-video w-full overflow-hidden bg-[#F1F3F5]">
                {!uploadedUrl ? (
                  <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                    <Upload className="h-8 w-8 text-[#5B6472]" strokeWidth={1.5} />
                    <h2 className="mt-3 text-sm font-semibold text-[#12161C]">
                      Upload traffic video or frame image
                    </h2>
                    <p className="mt-1 max-w-md text-xs text-[#5B6472]">
                      Supports MP4, WebM, MOV videos (pause on any frame to analyze) or JPG, PNG, WebP camera stills. Files remain in your browser until you run detection.
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-4 inline-flex items-center gap-2 bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] transition-colors cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Choose file
                    </button>
                  </div>
                ) : (
                  <>
                    {uploadedType === 'video' ? (
                      <video
                        ref={videoRef}
                        src={uploadedUrl}
                        controls
                        playsInline
                        className="h-full w-full object-contain bg-black"
                      />
                    ) : (
                      <img
                        ref={uploadedImgRef}
                        src={uploadedUrl}
                        alt="Uploaded traffic camera frame"
                        className="h-full w-full object-contain bg-[#181C23]"
                      />
                    )}

                    {/* SVG overlay for counting line + real detected boxes */}
                    <svg
                      viewBox="0 0 1000 1000"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                    >
                      <line
                        x1="0"
                        y1={lineYPercent * 10}
                        x2="1000"
                        y2={lineYPercent * 10}
                        stroke="#1D4ED8"
                        strokeWidth="2.5"
                        strokeDasharray="10 6"
                      />
                      {showBoxes &&
                        filteredUploadDetections.map((det, idx) => {
                          const x = det.xmin;
                          const y = det.ymin;
                          const w = det.xmax - det.xmin;
                          const h = det.ymax - det.ymin;
                          const stroke = CLASS_COLORS[det.label];
                          return (
                            <g key={`${det.label}-${idx}`}>
                              <rect
                                x={x}
                                y={y}
                                width={w}
                                height={h}
                                fill="none"
                                stroke={stroke}
                                strokeWidth="3"
                              />
                              {showIds && (
                                <g>
                                  <rect
                                    x={x}
                                    y={Math.max(0, y - 24)}
                                    width={Math.max(92, w * 0.7)}
                                    height="22"
                                    fill={stroke}
                                  />
                                  <text
                                    x={x + 6}
                                    y={Math.max(15, y - 8)}
                                    fill="#FFFFFF"
                                    fontSize="14"
                                    fontFamily="IBM Plex Mono, monospace"
                                  >
                                    {CLASS_LABELS[det.label]} {Math.round(det.confidence * 100)}%
                                  </text>
                                </g>
                              )}
                            </g>
                          );
                        })}
                    </svg>
                  </>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/*,image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
            )}

            {/* Playback / action toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E3E6EA] px-4 py-3">
              {mode === 'demo' ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPlaying((p) => !p)}
                      className="inline-flex items-center gap-1.5 bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {isPlaying ? 'Pause' : 'Resume'}
                    </button>
                    <button
                      type="button"
                      onClick={handleResetCounts}
                      className="inline-flex items-center gap-1.5 border border-[#D4D9E0] bg-white px-3.5 py-2 text-xs font-medium text-[#12161C] hover:bg-[#F6F7F8] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset counts
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveDemoSnapshot}
                    className="inline-flex items-center gap-1.5 border border-[#D4D9E0] bg-white px-3.5 py-2 text-xs font-medium text-[#12161C] hover:bg-[#F6F7F8] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save snapshot
                  </button>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 border border-[#D4D9E0] bg-white px-3.5 py-2 text-xs font-medium text-[#12161C] hover:bg-[#F6F7F8] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {uploadedUrl ? 'Replace file' : 'Choose file'}
                    </button>

                    <button
                      type="button"
                      disabled={!uploadedUrl || analyzing}
                      onClick={handleAnalyzeFrame}
                      className="inline-flex items-center gap-1.5 bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <ScanEye className="h-3.5 w-3.5" />
                      {analyzing ? 'Analyzing frame...' : 'Detect vehicles in frame'}
                    </button>

                    {uploadedUrl && (
                      <button
                        type="button"
                        onClick={handleClearUpload}
                        className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-[#5B6472] hover:text-[#B91C1C] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Clear
                      </button>
                    )}
                  </div>

                  {analysisResult && (
                    <button
                      type="button"
                      onClick={handleSaveAnalysisSnapshot}
                      className="inline-flex items-center gap-1.5 border border-[#D4D9E0] bg-white px-3.5 py-2 text-xs font-medium text-[#12161C] hover:bg-[#F6F7F8] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save to reports
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {mode === 'upload' && analysisError && (
            <div className="border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
              {analysisError}
            </div>
          )}

          {mode === 'upload' && analysisResult && (
            <div className="border border-[#E3E6EA] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#12161C]">Frame analysis summary</h2>
                <span className="font-mono text-xs text-[#5B6472] tabular-nums">
                  {filteredUploadDetections.length} vehicles above {Math.round(confidenceThreshold * 100)}% confidence
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#5B6472]">{analysisResult.summary}</p>
            </div>
          )}
        </div>

        {/* Right: Live counts & detector controls */}
        <div className="space-y-6 xl:col-span-4">
          <section className="border border-[#E3E6EA] bg-white p-5">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-[#12161C]">
                {mode === 'demo' ? 'Line-crossing counts' : 'Detected vehicles'}
              </h2>
              <span className="font-mono text-xl font-semibold text-[#12161C] tabular-nums">
                {mode === 'demo' ? demoTotalCount : filteredUploadDetections.length}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#5B6472]">
              {mode === 'demo'
                ? `${activeObjects} active tracks currently in view`
                : 'Counts update dynamically with the confidence filter'}
            </p>

            <div className="mt-4 divide-y divide-[#EEF0F3] border-t border-[#EEF0F3]">
              {(['car', 'motorcycle', 'bus', 'truck'] as VehicleClass[]).map((cls) => {
                const value = mode === 'demo' ? counts[cls] : uploadClassCounts[cls];
                return (
                  <div key={cls} className="flex items-center justify-between py-2.5 text-xs">
                    <span className="inline-flex items-center gap-2 font-medium text-[#12161C]">
                      <span
                        className="inline-block h-2 w-2 shrink-0"
                        style={{ backgroundColor: CLASS_COLORS[cls] }}
                        aria-hidden="true"
                      />
                      {CLASS_LABELS[cls]}
                    </span>
                    <span className="font-mono text-sm font-medium text-[#12161C] tabular-nums">
                      {value}
                    </span>
                  </div>
                );
              })}
            </div>

            {mode === 'demo' && (
              <div className="mt-4 grid grid-cols-3 divide-x divide-[#E3E6EA] border-t border-[#E3E6EA] pt-3 text-center">
                <div>
                  <div className="text-[11px] text-[#5B6472]">Occupancy</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-[#12161C] tabular-nums">
                    {demoOccupancy}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#5B6472]">Density</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-[#12161C] tabular-nums">
                    {demoDensity}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#5B6472]">Avg speed</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-[#12161C] tabular-nums">
                    {demoSpeed} km/h
                  </div>
                </div>
              </div>
            )}
          </section>

          <section className="border border-[#E3E6EA] bg-white p-5 space-y-5">
            <h2 className="text-sm font-semibold text-[#12161C]">Detector & line settings</h2>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="line-y-slider" className="font-medium text-[#12161C]">
                  Virtual counting line
                </label>
                <span className="font-mono text-[#5B6472] tabular-nums">{lineYPercent}%</span>
              </div>
              <input
                id="line-y-slider"
                type="range"
                min={15}
                max={88}
                value={lineYPercent}
                onChange={(e) => setLineYPercent(Number(e.target.value))}
                className="mt-2 w-full accent-[#1D4ED8] cursor-pointer"
              />
              <p className="mt-1 text-[11px] text-[#5B6472]">
                Adjust line position or drag directly on the demo camera view.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="conf-slider" className="font-medium text-[#12161C]">
                  Confidence threshold
                </label>
                <span className="font-mono text-[#5B6472] tabular-nums">
                  {Math.round(confidenceThreshold * 100)}%
                </span>
              </div>
              <input
                id="conf-slider"
                type="range"
                min={45}
                max={92}
                value={Math.round(confidenceThreshold * 100)}
                onChange={(e) => setConfidenceThreshold(Number(e.target.value) / 100)}
                className="mt-2 w-full accent-[#1D4ED8] cursor-pointer"
              />
            </div>

            {mode === 'demo' && (
              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="load-slider" className="font-medium text-[#12161C]">
                    Simulated traffic load
                  </label>
                  <span className="font-mono text-[#5B6472] tabular-nums">
                    {loadFactor.toFixed(2)}×
                  </span>
                </div>
                <input
                  id="load-slider"
                  type="range"
                  min={0.35}
                  max={1.65}
                  step={0.05}
                  value={loadFactor}
                  onChange={(e) => setLoadFactor(Number(e.target.value))}
                  className="mt-2 w-full accent-[#1D4ED8] cursor-pointer"
                />
                <p className="mt-1 text-[11px] text-[#5B6472]">
                  Increase load to test Moderate and High congestion rules.
                </p>
              </div>
            )}

            <div className="space-y-2 border-t border-[#E3E6EA] pt-4 text-xs">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showBoxes}
                  onChange={(e) => setShowBoxes(e.target.checked)}
                  className="h-4 w-4 accent-[#1D4ED8]"
                />
                <span className="text-[#12161C]">Show bounding boxes</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showIds}
                  onChange={(e) => setShowIds(e.target.checked)}
                  className="h-4 w-4 accent-[#1D4ED8]"
                />
                <span className="text-[#12161C]">Show class labels & tracking IDs</span>
              </label>
              {mode === 'demo' && (
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showTrails}
                    onChange={(e) => setShowTrails(e.target.checked)}
                    className="h-4 w-4 accent-[#1D4ED8]"
                  />
                  <span className="text-[#12161C]">Show motion trails</span>
                </label>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
