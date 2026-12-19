/**
 * Probabilistic Normal weighted-sum model for Soil Organic Carbon (SOC)
 * and Mineral-Associated Organic Carbon (MAOC) on the log10 scale.
 */

export interface SoilRecord {
  soc: number;
  maoc: number;
  poc: number;
  map: number;
  mat: number;
  clay: number;
  ph: number;
  npp: number;
  depth: number;
  lat: number;
  lon: number;
  lc: string;
  cont: string;
}

export type PoolTarget = 'soc' | 'maoc';

export type ContinuousFeature = 'map' | 'mat' | 'clay' | 'ph' | 'npp' | 'depth';
export type FeatureKey = ContinuousFeature | 'forestWetland';

export interface FeatureMeta {
  key: FeatureKey;
  label: string;
  shortLabel: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}

export const FEATURE_LIST: FeatureMeta[] = [
  {key: 'map', label: 'Mean Annual Precipitation (MAP)', shortLabel: 'Rainfall (MAP)', unit: '+1 SD (~508 mm)', min: -0.35, max: 0.35, step: 0.01},
  {key: 'mat', label: 'Mean Annual Temperature (MAT)', shortLabel: 'Temp (MAT)', unit: '+1 SD (~7.3 °C)', min: -0.35, max: 0.35, step: 0.01},
  {key: 'clay', label: 'Soil Clay Content', shortLabel: 'Clay %', unit: '+1 SD (~15.3%)', min: -0.35, max: 0.35, step: 0.01},
  {key: 'ph', label: 'Soil pH (H2O)', shortLabel: 'Soil pH', unit: '+1 SD (~1.1 pH)', min: -0.35, max: 0.35, step: 0.01},
  {key: 'npp', label: 'Net Primary Productivity (NPP)', shortLabel: 'NPP', unit: '+1 SD (~330 gC/m²/yr)', min: -0.35, max: 0.35, step: 0.01},
  {key: 'depth', label: 'Sampled Depth Midpoint', shortLabel: 'Depth (cm)', unit: '+1 SD (~6.5 cm)', min: -0.35, max: 0.35, step: 0.01},
  {key: 'forestWetland', label: 'Forest or Wetland Cover', shortLabel: 'Forest/Wetland', unit: 'indicator (0 or 1)', min: -0.35, max: 0.35, step: 0.01},
];

const CONTINUOUS_KEYS: ContinuousFeature[] = ['map', 'mat', 'clay', 'ph', 'npp', 'depth'];

export interface FeatureStats {
  means: Record<ContinuousFeature, number>;
  stds: Record<ContinuousFeature, number>;
}

export interface ModelParams {
  w0: number;
  weights: Record<FeatureKey, number>;
  sigma: number;
}

export interface BaselineParams {
  mu0: number;
  sigma0: number;
}

export interface CalibrationBin {
  label: string;
  expectedPct: number;
  actualPct: number;
  gapPct: number;
}

export type CalibrationStatus = 'calibrated' | 'overconfident' | 'underconfident';

export interface EvalSummary {
  n: number;
  totalScore: number;
  meanScore: number;
  baselineTotalScore: number;
  baselineMeanScore: number;
  scoreGain: number;
  rmseLog10: number;
  avgGapPct: number;
  meanSignedGapPct: number;
  calibrationStatus: CalibrationStatus;
  bins: CalibrationBin[];
}

export interface ScatterPoint {
  predicted: number;
  actual: number;
  lc: string;
}

export interface LandCoverBar {
  landCover: string;
  displayName: string;
  count: number;
  observedGeoMean: number;
  predictedGeoMean: number;
}

/** Computes feature means and standard deviations on the training set only. */
export function computeFeatureStats(trainRows: SoilRecord[]): FeatureStats {
  const n = trainRows.length;
  const means = {} as Record<ContinuousFeature, number>;
  const stds = {} as Record<ContinuousFeature, number>;
  for (const key of CONTINUOUS_KEYS) {
    const m = trainRows.reduce((acc, r) => acc + r[key], 0) / n;
    const variance = trainRows.reduce((acc, r) => acc + (r[key] - m) ** 2, 0) / n;
    means[key] = m;
    stds[key] = Math.sqrt(variance) || 1;
  }
  return {means, stds};
}

/** Standardizes continuous traits using training statistics and adds land-cover indicator. */
export function extractFeatures(row: SoilRecord, stats: FeatureStats): Record<FeatureKey, number> {
  return {
    map: (row.map - stats.means.map) / stats.stds.map,
    mat: (row.mat - stats.means.mat) / stats.stds.mat,
    clay: (row.clay - stats.means.clay) / stats.stds.clay,
    ph: (row.ph - stats.means.ph) / stats.stds.ph,
    npp: (row.npp - stats.means.npp) / stats.stds.npp,
    depth: (row.depth - stats.means.depth) / stats.stds.depth,
    forestWetland: row.lc === 'Tree_Cover' || row.lc === 'Wetland' ? 1 : 0,
  };
}

/** Solves a small dense linear system Ax = b via Gauss-Jordan elimination. */
function solveLinearSystem(A: number[][], b: number[]): number[] {
  const p = b.length;
  const aug = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < p; col++) {
    let pivot = col;
    for (let r = col + 1; r < p; r++) {
      if (Math.abs(aug[r][col]) > Math.abs(aug[pivot][col])) {
        pivot = r;
      }
    }
    [aug[col], aug[pivot]] = [aug[pivot], aug[col]];
    const div = aug[col][col] || 1e-12;
    for (let k = col; k <= p; k++) {
      aug[col][k] /= div;
    }
    for (let r = 0; r < p; r++) {
      if (r === col) continue;
      const factor = aug[r][col];
      for (let k = col; k <= p; k++) {
        aug[r][k] -= factor * aug[col][k];
      }
    }
  }
  return aug.map(row => row[p]);
}

/** Fits the 2-parameter flat Normal baseline (same mean everywhere) on training rows. */
export function fitBaselineNormal(trainRows: SoilRecord[], target: PoolTarget): BaselineParams {
  const ys = trainRows.map(r => Math.log10(r[target]));
  const mu0 = ys.reduce((a, b) => a + b, 0) / ys.length;
  const variance = ys.reduce((a, y) => a + (y - mu0) ** 2, 0) / ys.length;
  return {mu0, sigma0: Math.sqrt(variance)};
}

/** Fits the Normal weighted-sum parameters that maximize the training log10 likelihood score. */
export function fitWeightedNormal(
  trainRows: SoilRecord[],
  target: PoolTarget,
  stats: FeatureStats,
): ModelParams {
  const keys = FEATURE_LIST.map(f => f.key);
  const p = keys.length + 1;
  const A = Array.from({length: p}, () => Array(p).fill(0));
  const b = Array(p).fill(0);

  const designRows = trainRows.map(row => {
    const feats = extractFeatures(row, stats);
    return [1, ...keys.map(k => feats[k])];
  });
  const ys = trainRows.map(r => Math.log10(r[target]));

  for (let i = 0; i < designRows.length; i++) {
    const x = designRows[i];
    const y = ys[i];
    for (let j = 0; j < p; j++) {
      b[j] += x[j] * y;
      for (let k = 0; k < p; k++) {
        A[j][k] += x[j] * x[k];
      }
    }
  }

  const beta = solveLinearSystem(A, b);
  const weights = {} as Record<FeatureKey, number>;
  keys.forEach((key, idx) => {
    weights[key] = beta[idx + 1];
  });

  let sqErr = 0;
  for (let i = 0; i < designRows.length; i++) {
    const mu = designRows[i].reduce((sum, val, idx) => sum + val * beta[idx], 0);
    sqErr += (ys[i] - mu) ** 2;
  }
  const sigma = Math.sqrt(sqErr / designRows.length);

  return {w0: beta[0], weights, sigma};
}

/** Predicts the mean log10 carbon value for one site under the given parameters. */
export function predictLog10Carbon(row: SoilRecord, params: ModelParams, stats: FeatureStats): number {
  const feats = extractFeatures(row, stats);
  let mu = params.w0;
  for (const meta of FEATURE_LIST) {
    mu += params.weights[meta.key] * feats[meta.key];
  }
  return mu;
}

/** Computes total Normal log10 likelihood score for paired observations and means. */
function normalLog10Score(ys: number[], mus: number[], sigma: number): number {
  const safeSigma = Math.max(sigma, 1e-4);
  const logNorm = -0.5 * Math.log10(2 * Math.PI * safeSigma * safeSigma);
  const denom = 2 * safeSigma * safeSigma * Math.LN10;
  let total = 0;
  for (let i = 0; i < ys.length; i++) {
    const diff = ys[i] - mus[i];
    total += logNorm - (diff * diff) / denom;
  }
  return total;
}

const INTERVAL_LEVELS = [
  {label: '50%', prob: 0.5, z: 0.67449},
  {label: '68%', prob: 0.68, z: 0.99446},
  {label: '80%', prob: 0.8, z: 1.28155},
  {label: '90%', prob: 0.9, z: 1.64485},
  {label: '95%', prob: 0.95, z: 1.95996},
];

/** Evaluates log10 likelihood score and Normal interval calibration on any dataset split. */
export function evaluateModel(
  rows: SoilRecord[],
  target: PoolTarget,
  params: ModelParams,
  baseline: BaselineParams,
  stats: FeatureStats,
): EvalSummary {
  const ys = rows.map(r => Math.log10(r[target]));
  const mus = rows.map(r => predictLog10Carbon(r, params, stats));

  const totalScore = normalLog10Score(ys, mus, params.sigma);
  const baselineTotalScore = normalLog10Score(
    ys,
    ys.map(() => baseline.mu0),
    baseline.sigma0,
  );
  const mse = ys.reduce((acc, y, i) => acc + (y - mus[i]) ** 2, 0) / ys.length;

  const bins: CalibrationBin[] = INTERVAL_LEVELS.map(level => {
    const inside = ys.filter((y, i) => Math.abs(y - mus[i]) <= level.z * params.sigma).length;
    const actual = inside / ys.length;
    const gap = Math.abs(actual - level.prob);
    return {
      label: level.label,
      expectedPct: Number((level.prob * 100).toFixed(1)),
      actualPct: Number((actual * 100).toFixed(1)),
      gapPct: Number((gap * 100).toFixed(2)),
    };
  });

  const avgGapPct = bins.reduce((acc, b) => acc + b.gapPct, 0) / bins.length;
  const meanSignedGapPct =
    bins.reduce((acc, b) => acc + (b.actualPct - b.expectedPct), 0) / bins.length;

  let calibrationStatus: CalibrationStatus = 'calibrated';
  if (avgGapPct > 3.0) {
    calibrationStatus = meanSignedGapPct < 0 ? 'overconfident' : 'underconfident';
  }

  return {
    n: rows.length,
    totalScore,
    meanScore: totalScore / rows.length,
    baselineTotalScore,
    baselineMeanScore: baselineTotalScore / rows.length,
    scoreGain: totalScore - baselineTotalScore,
    rmseLog10: Math.sqrt(mse),
    avgGapPct,
    meanSignedGapPct,
    calibrationStatus,
    bins,
  };
}

/** Picks an evenly spaced deterministic sample of points for the scatter plot. */
export function buildScatterSample(
  rows: SoilRecord[],
  target: PoolTarget,
  params: ModelParams,
  stats: FeatureStats,
  maxPoints = 180,
): ScatterPoint[] {
  const step = Math.max(1, Math.floor(rows.length / maxPoints));
  const points: ScatterPoint[] = [];
  for (let i = 0; i < rows.length && points.length < maxPoints; i += step) {
    const row = rows[i];
    points.push({
      predicted: Number(predictLog10Carbon(row, params, stats).toFixed(3)),
      actual: Number(Math.log10(row[target]).toFixed(3)),
      lc: formatLandCover(row.lc),
    });
  }
  return points;
}

const LAND_COVER_LABELS: Record<string, string> = {
  Tree_Cover: 'Tree Cover',
  Rangeland: 'Rangeland',
  Cropland: 'Cropland',
  Wetland: 'Wetland',
  Built_Area: 'Built Area',
  Bare_Ground: 'Bare Ground',
};

export function formatLandCover(lc: string): string {
  return LAND_COVER_LABELS[lc] ?? lc;
}

/** Summarizes observed vs. model geometric mean carbon (g/kg) by ecosystem type. */
export function buildLandCoverSummary(
  rows: SoilRecord[],
  target: PoolTarget,
  params: ModelParams,
  stats: FeatureStats,
): LandCoverBar[] {
  const groups = new Map<string, {obsSum: number; predSum: number; count: number}>();
  for (const row of rows) {
    const obs = Math.log10(row[target]);
    const pred = predictLog10Carbon(row, params, stats);
    const cur = groups.get(row.lc) ?? {obsSum: 0, predSum: 0, count: 0};
    cur.obsSum += obs;
    cur.predSum += pred;
    cur.count += 1;
    groups.set(row.lc, cur);
  }
  return Array.from(groups.entries())
    .map(([lc, g]) => ({
      landCover: lc,
      displayName: formatLandCover(lc),
      count: g.count,
      observedGeoMean: Number((10 ** (g.obsSum / g.count)).toFixed(1)),
      predictedGeoMean: Number((10 ** (g.predSum / g.count)).toFixed(1)),
    }))
    .sort((a, b) => b.observedGeoMean - a.observedGeoMean);
}

export interface ParameterComparisonRow {
  key: FeatureKey;
  label: string;
  shortLabel: string;
  socWeight: number;
  maocWeight: number;
  maxAbsWeight: number;
}

export interface PoolSynthesis {
  target: PoolTarget;
  params: ModelParams;
  baseline: BaselineParams;
  evalSummary: EvalSummary;
  factorSpread: number;
  within50Pct: number;
  beyond2SdPct: number;
}

export interface EcosystemGroupStats {
  group: string;
  count: number;
  meanMap: number;
  meanMat: number;
  meanSoc: number;
  meanMaoc: number;
}

/** Compares fitted trait weights side by side between SOC and MAOC on training data. */
export function buildParameterComparison(
  trainRows: SoilRecord[],
  stats: FeatureStats,
): ParameterComparisonRow[] {
  const socParams = fitWeightedNormal(trainRows, 'soc', stats);
  const maocParams = fitWeightedNormal(trainRows, 'maoc', stats);
  return FEATURE_LIST.map(meta => {
    const socWeight = Number(socParams.weights[meta.key].toFixed(4));
    const maocWeight = Number(maocParams.weights[meta.key].toFixed(4));
    return {
      key: meta.key,
      label: meta.label,
      shortLabel: meta.shortLabel,
      socWeight,
      maocWeight,
      maxAbsWeight: Math.max(Math.abs(socWeight), Math.abs(maocWeight)),
    };
  }).sort((a, b) => b.maxAbsWeight - a.maxAbsWeight);
}

/** Evaluates fitted score, multiplicative spread (10^sigma), and tail behavior for one pool. */
export function buildPoolSynthesis(
  evalRows: SoilRecord[],
  trainRows: SoilRecord[],
  target: PoolTarget,
  stats: FeatureStats,
): PoolSynthesis {
  const params = fitWeightedNormal(trainRows, target, stats);
  const baseline = fitBaselineNormal(trainRows, target);
  const evalSummary = evaluateModel(evalRows, target, params, baseline, stats);

  const residuals = evalRows.map(r => Math.log10(r[target]) - predictLog10Carbon(r, params, stats));
  const within50 = residuals.filter(e => Math.abs(e) <= 0.67449 * params.sigma).length / residuals.length;
  const beyond2Sd = residuals.filter(e => Math.abs(e) > 2 * params.sigma).length / residuals.length;

  return {
    target,
    params,
    baseline,
    evalSummary,
    factorSpread: Number((10 ** params.sigma).toFixed(2)),
    within50Pct: Number((within50 * 100).toFixed(1)),
    beyond2SdPct: Number((beyond2Sd * 100).toFixed(1)),
  };
}

/** Summarizes climate and raw carbon averages for Forest/Wetland vs. other ecosystems. */
export function buildEcosystemComparison(rows: SoilRecord[]): EcosystemGroupStats[] {
  const groups = [
    {
      group: 'Forest & Wetland (Tree Cover / Wetland)',
      items: rows.filter(r => r.lc === 'Tree_Cover' || r.lc === 'Wetland'),
    },
    {
      group: 'Cropland, Rangeland & Other',
      items: rows.filter(r => r.lc !== 'Tree_Cover' && r.lc !== 'Wetland'),
    },
  ];
  return groups.map(g => {
    const n = g.items.length || 1;
    return {
      group: g.group,
      count: g.items.length,
      meanMap: Math.round(g.items.reduce((a, r) => a + r.map, 0) / n),
      meanMat: Number((g.items.reduce((a, r) => a + r.mat, 0) / n).toFixed(1)),
      meanSoc: Number((g.items.reduce((a, r) => a + r.soc, 0) / n).toFixed(1)),
      meanMaoc: Number((g.items.reduce((a, r) => a + r.maoc, 0) / n).toFixed(1)),
    };
  });
}
