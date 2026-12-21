import { ForecastPoint, ForecastResult } from '../types/traffic';

/**
 * Solves A * x = b via Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(matrix: number[][], rhs: number[]): number[] {
  const n = rhs.length;
  const a = matrix.map((row, idx) => [...row, rhs[idx]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(a[row][col]) > Math.abs(a[pivotRow][col])) {
        pivotRow = row;
      }
    }
    if (Math.abs(a[pivotRow][col]) < 1e-10) {
      return new Array(n).fill(0);
    }
    [a[col], a[pivotRow]] = [a[pivotRow], a[col]];

    const pivot = a[col][col];
    for (let j = col; j <= n; j++) {
      a[col][j] /= pivot;
    }
    for (let row = 0; row < n; row++) {
      if (row !== col) {
        const factor = a[row][col];
        for (let j = col; j <= n; j++) {
          a[row][j] -= factor * a[col][j];
        }
      }
    }
  }

  return a.map((row) => row[n]);
}

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((sum, v) => sum + v, 0) / arr.length;
}

function differenceSeries(series: number[], d: number): number[] {
  let out = [...series];
  for (let step = 0; step < d; step++) {
    const next: number[] = [];
    for (let i = 1; i < out.length; i++) {
      next.push(out[i] - out[i - 1]);
    }
    out = next;
  }
  return out;
}

/**
 * Fits an AR(p) model with intercept on a stationary (optionally differenced) series
 * using ridge-stabilized Ordinary Least Squares.
 */
function fitAR(series: number[], p: number): { intercept: number; coeffs: number[]; residualStd: number } {
  if (series.length <= p + 2) {
    return { intercept: mean(series), coeffs: new Array(p).fill(0), residualStd: 4 };
  }

  const m = series.length - p;
  const cols = p + 1; // intercept + p lags
  const xtx = Array.from({ length: cols }, () => new Array(cols).fill(0));
  const xty = new Array(cols).fill(0);

  for (let t = p; t < series.length; t++) {
    const row = [1];
    for (let lag = 1; lag <= p; lag++) {
      row.push(series[t - lag]);
    }
    const y = series[t];
    for (let i = 0; i < cols; i++) {
      xty[i] += row[i] * y;
      for (let j = 0; j < cols; j++) {
        xtx[i][j] += row[i] * row[j];
      }
    }
  }

  // Light ridge penalty on AR weights to keep forecasts well-behaved
  for (let i = 1; i < cols; i++) {
    xtx[i][i] += 0.25;
  }

  const beta = solveLinearSystem(xtx, xty);
  const intercept = beta[0];
  const coeffs = beta.slice(1);

  // Residual standard deviation
  let sqErr = 0;
  for (let t = p; t < series.length; t++) {
    let pred = intercept;
    for (let lag = 1; lag <= p; lag++) {
      pred += coeffs[lag - 1] * series[t - lag];
    }
    sqErr += Math.pow(series[t] - pred, 2);
  }
  const residualStd = Math.sqrt(sqErr / Math.max(1, m - cols));

  return { intercept, coeffs, residualStd: Number.isFinite(residualStd) ? residualStd : 5 };
}

function advanceTimeLabel(lastLabel: string, stepsAhead: number, stepMinutes = 15): string {
  const [hStr, mStr] = lastLabel.split(':');
  const start = (Number(hStr) || 0) * 60 + (Number(mStr) || 0);
  const next = (start + stepsAhead * stepMinutes) % (24 * 60);
  const hh = Math.floor(next / 60);
  const mm = next % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function computeMAE(actuals: number[], preds: number[]): number {
  if (actuals.length === 0) return 0;
  const total = actuals.reduce((acc, a, i) => acc + Math.abs(a - preds[i]), 0);
  return Number((total / actuals.length).toFixed(2));
}

export function computeRMSE(actuals: number[], preds: number[]): number {
  if (actuals.length === 0) return 0;
  const total = actuals.reduce((acc, a, i) => acc + Math.pow(a - preds[i], 2), 0);
  return Number(Math.sqrt(total / actuals.length).toFixed(2));
}

/**
 * Generates Moving Average (MA-k) baseline and ARIMA(p, d, 0) forecasts with
 * real holdout validation metrics (MAE & RMSE).
 */
export function runTrafficForecast(
  series: { label: string; value: number }[],
  options: {
    maWindow: number;
    arOrder: number;
    diffOrder: 0 | 1;
    horizon: number;
  }
): ForecastResult {
  const { maWindow, arOrder, diffOrder, horizon } = options;
  const values = series.map((s) => s.value);
  const n = values.length;
  const valSize = Math.min(10, Math.max(6, Math.floor(n * 0.2)));
  const trainEnd = n - valSize;

  // --- 1. One-step-ahead Moving Average on holdout validation split ---
  const valActuals: number[] = [];
  const valMA: number[] = [];
  const maPredsByIdx = new Map<number, number>();

  for (let i = Math.max(maWindow, 1); i < n; i++) {
    const windowSlice = values.slice(Math.max(0, i - maWindow), i);
    const pred = Math.max(0, Math.round(mean(windowSlice)));
    maPredsByIdx.set(i, pred);
    if (i >= trainEnd) {
      valActuals.push(values[i]);
      valMA.push(pred);
    }
  }

  // --- 2. ARIMA(p, d, 0) fit on training split for holdout validation ---
  const trainValues = values.slice(0, trainEnd);
  const trainDiff = differenceSeries(trainValues, diffOrder);
  const arModelVal = fitAR(trainDiff, arOrder);

  const valArima: number[] = [];
  const arimaPredsByIdx = new Map<number, number>();

  for (let i = trainEnd; i < n; i++) {
    const historyUpToI = values.slice(0, i);
    const diffHistory = differenceSeries(historyUpToI, diffOrder);
    let predStationary = arModelVal.intercept;
    for (let lag = 1; lag <= arOrder; lag++) {
      const idx = diffHistory.length - lag;
      predStationary += arModelVal.coeffs[lag - 1] * (idx >= 0 ? diffHistory[idx] : 0);
    }
    const rawPred = diffOrder === 1 ? values[i - 1] + predStationary : predStationary;
    const bounded = Math.max(0, Math.round(rawPred));
    arimaPredsByIdx.set(i, bounded);
    valArima.push(bounded);
  }

  // --- 3. Refit ARIMA(p, d, 0) on full history for future horizon forecast ---
  const fullDiff = differenceSeries(values, diffOrder);
  const arModelFull = fitAR(fullDiff, arOrder);

  const futureDiffHistory = [...fullDiff];
  let lastLevel = values[n - 1];
  const maFutureBuffer = [...values];
  const lastLabel = series[n - 1]?.label || '18:00';

  const points: ForecastPoint[] = series.map((item, idx) => ({
    index: idx,
    label: item.label,
    actual: item.value,
    movingAverage: idx >= trainEnd ? (maPredsByIdx.get(idx) ?? null) : null,
    arima: idx >= trainEnd ? (arimaPredsByIdx.get(idx) ?? null) : null,
    arimaLower: null,
    arimaUpper: null,
    isForecast: false,
  }));

  // Anchor last observed point so the forecast line connects cleanly
  if (points.length > 0) {
    const lastPt = points[points.length - 1];
    lastPt.movingAverage = lastPt.actual;
    lastPt.arima = lastPt.actual;
    lastPt.arimaLower = lastPt.actual;
    lastPt.arimaUpper = lastPt.actual;
  }

  let peakForecastValue = -1;
  let peakForecastLabel = '';

  for (let step = 1; step <= horizon; step++) {
    // Iterative MA-k forecast
    const maSlice = maFutureBuffer.slice(Math.max(0, maFutureBuffer.length - maWindow));
    const maPred = Math.max(0, Math.round(mean(maSlice)));
    maFutureBuffer.push(maPred);

    // Iterative ARIMA(p, d, 0) forecast
    let statPred = arModelFull.intercept;
    for (let lag = 1; lag <= arOrder; lag++) {
      const idx = futureDiffHistory.length - lag;
      statPred += arModelFull.coeffs[lag - 1] * (idx >= 0 ? futureDiffHistory[idx] : 0);
    }
    futureDiffHistory.push(statPred);

    const levelPred = diffOrder === 1 ? lastLevel + statPred : statPred;
    const clampedPred = Math.max(8, Math.round(levelPred));
    lastLevel = clampedPred;

    const spread = Math.round(arModelFull.residualStd * Math.sqrt(step) * 1.45);
    const label = advanceTimeLabel(lastLabel, step, 15);

    if (clampedPred > peakForecastValue) {
      peakForecastValue = clampedPred;
      peakForecastLabel = label;
    }

    points.push({
      index: n - 1 + step,
      label,
      actual: null,
      movingAverage: maPred,
      arima: clampedPred,
      arimaLower: Math.max(0, clampedPred - spread),
      arimaUpper: clampedPred + spread,
      isForecast: true,
    });
  }

  return {
    points,
    metrics: {
      maMAE: computeMAE(valActuals, valMA),
      maRMSE: computeRMSE(valActuals, valMA),
      arimaMAE: computeMAE(valActuals, valArima),
      arimaRMSE: computeRMSE(valActuals, valArima),
      validationSize: valSize,
      arCoefficients: arModelFull.coeffs.map((c) => Number(c.toFixed(3))),
    },
    peakForecastValue: Math.max(0, peakForecastValue),
    peakForecastLabel: peakForecastLabel || lastLabel,
  };
}
