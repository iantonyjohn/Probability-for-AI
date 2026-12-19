import {useMemo, useState} from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  FaBalanceScale,
  FaChartBar,
  FaCheckCircle,
  FaLock,
  FaLockOpen,
  FaSeedling,
  FaSlidersH,
  FaUndo,
} from 'react-icons/fa';
import './App.css';
import {
  buildEcosystemComparison,
  buildLandCoverSummary,
  buildParameterComparison,
  buildPoolSynthesis,
  buildScatterSample,
  computeFeatureStats,
  evaluateModel,
  FEATURE_LIST,
  fitBaselineNormal,
  fitWeightedNormal,
  type FeatureKey,
  type ModelParams,
  type PoolTarget,
  type SoilRecord,
} from './model';
import rawTrain from './soil_carbon_train.json';
import rawTest from './soil_carbon_test.json';

const trainRows = rawTrain as SoilRecord[];
const testRows = rawTest as SoilRecord[];

const POOL_INFO: Record<PoolTarget, {name: string; short: string; blurb: string}> = {
  soc: {
    name: 'Total Soil Organic Carbon (SOC)',
    short: 'SOC',
    blurb: 'All organic carbon stored in the soil (includes both fast-cycling plant matter and mineral-bound carbon).',
  },
  maoc: {
    name: 'Mineral-Associated Organic Carbon (MAOC)',
    short: 'MAOC',
    blurb: 'Long-lived organic carbon bonded to soil minerals—slower to break down and critical for durable sequestration.',
  },
};

export default function App() {
  const [target, setTarget] = useState<PoolTarget>('soc');
  const [customParams, setCustomParams] = useState<ModelParams | null>(null);
  const [testOpened, setTestOpened] = useState(false);

  const featureStats = useMemo(() => computeFeatureStats(trainRows), []);

  const baseline = useMemo(() => fitBaselineNormal(trainRows, target), [target]);

  const bestParams = useMemo(
    () => fitWeightedNormal(trainRows, target, featureStats),
    [target, featureStats],
  );

  const params = customParams ?? bestParams;

  const trainEval = useMemo(
    () => evaluateModel(trainRows, target, params, baseline, featureStats),
    [target, params, baseline, featureStats],
  );

  const scatterData = useMemo(
    () => buildScatterSample(trainRows, target, params, featureStats),
    [target, params, featureStats],
  );

  const landCoverBars = useMemo(
    () => buildLandCoverSummary(trainRows, target, params, featureStats),
    [target, params, featureStats],
  );

  const testEval = useMemo(() => {
    if (!testOpened) return null;
    return evaluateModel(testRows, target, params, baseline, featureStats);
  }, [testOpened, target, params, baseline, featureStats]);

  const paramComparison = useMemo(
    () => buildParameterComparison(trainRows, featureStats),
    [featureStats],
  );

  const trainSocSynth = useMemo(
    () => buildPoolSynthesis(trainRows, trainRows, 'soc', featureStats),
    [featureStats],
  );

  const trainMaocSynth = useMemo(
    () => buildPoolSynthesis(trainRows, trainRows, 'maoc', featureStats),
    [featureStats],
  );

  const ecoComparison = useMemo(() => buildEcosystemComparison(trainRows), []);

  const testSocSynth = useMemo(() => {
    if (!testOpened) return null;
    return buildPoolSynthesis(testRows, trainRows, 'soc', featureStats);
  }, [testOpened, featureStats]);

  const testMaocSynth = useMemo(() => {
    if (!testOpened) return null;
    return buildPoolSynthesis(testRows, trainRows, 'maoc', featureStats);
  }, [testOpened, featureStats]);

  function handleTargetChange(nextTarget: PoolTarget) {
    setTarget(nextTarget);
    setCustomParams(null);
  }

  function updateWeight(key: FeatureKey, value: number) {
    setCustomParams(prev => {
      const base = prev ?? bestParams;
      return {
        ...base,
        weights: {
          ...base.weights,
          [key]: value,
        },
      };
    });
  }

  function updateIntercept(value: number) {
    setCustomParams(prev => ({
      ...(prev ?? bestParams),
      w0: value,
    }));
  }

  function updateSigma(value: number) {
    setCustomParams(prev => ({
      ...(prev ?? bestParams),
      sigma: value,
    }));
  }

  function setFlatBaseline() {
    const zeroWeights = {} as Record<FeatureKey, number>;
    for (const f of FEATURE_LIST) {
      zeroWeights[f.key] = 0;
    }
    setCustomParams({
      w0: baseline.mu0,
      weights: zeroWeights,
      sigma: baseline.sigma0,
    });
  }

  const pool = POOL_INFO[target];
  const isAtBest = customParams === null;

  return (
    <main className="page-shell">
      <header className="hero">
        <p className="eyebrow">Probability for AI · Soil Carbon Sequestration</p>
        <h1>How well do climate and soil traits predict soil carbon storage?</h1>
        <p>
          Soils hold more carbon than the atmosphere and all living plants combined. Here we ask how well simple
          climate and soil measurements—like rainfall, temperature, clay, pH, productivity, sampling depth, and
          vegetation cover—predict both <strong>Total Soil Organic Carbon (SOC)</strong> and durable{' '}
          <strong>Mineral-Associated Organic Carbon (MAOC)</strong>, and how wide the natural uncertainty remains.
        </p>
        <div className="guess-box">
          <strong>My guess before looking at the data:</strong> I am about <strong>75% sure</strong> that a model
          using climate and soil traits will clearly beat a flat &ldquo;same average everywhere&rdquo; baseline score,
          with wetter, cooler, and clay-rich soils storing more carbon.
        </div>

        <div className="pool-bar" role="group" aria-label="Choose carbon pool to model">
          <span className="pool-label">Carbon pool:</span>
          <button
            type="button"
            className={`btn ${target === 'soc' ? 'btn-active' : ''}`}
            aria-pressed={target === 'soc'}
            onClick={() => handleTargetChange('soc')}
          >
            <FaSeedling aria-hidden="true" /> Total SOC (g/kg)
          </button>
          <button
            type="button"
            className={`btn ${target === 'maoc' ? 'btn-active' : ''}`}
            aria-pressed={target === 'maoc'}
            onClick={() => handleTargetChange('maoc')}
          >
            <FaSeedling aria-hidden="true" /> Stable MAOC (g/kg)
          </button>
        </div>
      </header>

      <section className="card" aria-labelledby="data-heading">
        <h2 id="data-heading">
          <FaChartBar aria-hidden="true" /> 1. The Global Dataset &amp; Locked Split
        </h2>
        <p>
          We use <strong>{trainRows.length + testRows.length}</strong> complete terrestrial soil observations from a
          global compilation (excluding 59 rows whose sampled depth text could not be converted to a midpoint in cm).
          Before inspecting any carbon measurements, we grouped observations by exact location (<code>xy</code>) and
          sealed a stratified <strong>20% locked test set</strong> balanced across all six land-cover types.
        </p>
        <div className="stats-grid">
          <div className="stat-tile">
            <div className="stat-title">Training observations</div>
            <div className="stat-value">{trainRows.length}</div>
            <div className="stat-sub">Used to fit parameters &amp; explore</div>
          </div>
          <div className="stat-tile">
            <div className="stat-title">Locked test observations</div>
            <div className="stat-value">{testRows.length}</div>
            <div className="stat-sub">Stratified by land cover; sealed until end</div>
          </div>
          <div className="stat-tile">
            <div className="stat-title">Active carbon pool</div>
            <div className="stat-value">{pool.short}</div>
            <div className="stat-sub">Modeled on log₁₀(g/kg) scale</div>
          </div>
        </div>
        <p>{pool.blurb}</p>
      </section>

      <section className="card" aria-labelledby="model-heading">
        <h2 id="model-heading">
          <FaSlidersH aria-hidden="true" /> 2. The Model Story &amp; Parameters
        </h2>
        <div className="story-box">
          <p>
            <strong>Probabilistic story:</strong> Raw soil carbon measurements span orders of magnitude (from ~2 to over
            200 g/kg), so on the <strong>log₁₀(g/kg)</strong> scale they form a clean bell curve. For each site{' '}
            <em>i</em>, our model computes an expected log₁₀ carbon level <strong>μᵢ</strong> as a weighted sum of
            standardized climate and soil traits, and then assumes the observed log₁₀ carbon comes from a{' '}
            <strong>Normal(μᵢ, σ)</strong> bell curve whose spread <strong>σ</strong> captures natural site-to-site
            variation:
          </p>
          <div className="formula-line">
            μᵢ = w₀ + w_MAP·MAP + w_MAT·MAT + w_clay·Clay + w_pH·pH + w_NPP·NPP + w_depth·Depth + w_forest·ForestOrWetland
          </div>
          <p>
            <strong>Parameters:</strong> baseline level <strong>w₀</strong>, seven trait weights{' '}
            <strong>w₁…w₇</strong> (change in log₁₀ carbon per +1 standard deviation, or for Forest/Wetland vs. other
            land covers), and natural spread <strong>σ</strong>.
          </p>
        </div>

        <div className="stats-grid">
          <div className="stat-tile">
            <div className="stat-title">Training score (log₁₀ likelihood)</div>
            <div className="stat-value">{trainEval.totalScore.toFixed(1)}</div>
            <div className="stat-sub">Mean {trainEval.meanScore.toFixed(4)} per site (higher is better)</div>
          </div>
          <div className="stat-tile">
            <div className="stat-title">Flat baseline score</div>
            <div className="stat-value">{trainEval.baselineTotalScore.toFixed(1)}</div>
            <div className="stat-sub">Same mean μ₀ = {baseline.mu0.toFixed(2)} everywhere</div>
          </div>
          <div className="stat-tile">
            <div className="stat-title">Score gain over baseline</div>
            <div className="stat-value">
              {trainEval.scoreGain >= 0 ? '+' : ''}
              {trainEval.scoreGain.toFixed(1)}
            </div>
            <div className="stat-sub">
              RMSE: {trainEval.rmseLog10.toFixed(3)} log₁₀(g/kg)
            </div>
          </div>
        </div>

        <div className="controls-actions">
          <button
            type="button"
            className={`btn ${isAtBest ? 'btn-primary' : ''}`}
            onClick={() => setCustomParams(null)}
          >
            <FaCheckCircle aria-hidden="true" /> Snap to Best-Scoring Parameters
          </button>
          <button type="button" className="btn btn-secondary" onClick={setFlatBaseline}>
            <FaUndo aria-hidden="true" /> Set to Flat Baseline (Weights = 0)
          </button>
        </div>

        <div className="sliders-grid">
          <div className="slider-item">
            <label htmlFor="param-w0">
              <span>Baseline mean (w₀)</span>
              <strong>{params.w0.toFixed(3)}</strong>
            </label>
            <div className="slider-unit">Expected log₁₀({pool.short}) at average non-forest site</div>
            <input
              id="param-w0"
              type="range"
              min={0.6}
              max={1.8}
              step={0.01}
              value={params.w0}
              onChange={e => updateIntercept(Number(e.target.value))}
            />
          </div>

          <div className="slider-item">
            <label htmlFor="param-sigma">
              <span>Natural spread (σ)</span>
              <strong>{params.sigma.toFixed(3)}</strong>
            </label>
            <div className="slider-unit">Bell-curve standard deviation in log₁₀(g/kg)</div>
            <input
              id="param-sigma"
              type="range"
              min={0.1}
              max={0.6}
              step={0.005}
              value={params.sigma}
              onChange={e => updateSigma(Number(e.target.value))}
            />
          </div>

          {FEATURE_LIST.map(feat => (
            <div className="slider-item" key={feat.key}>
              <label htmlFor={`param-${feat.key}`}>
                <span>{feat.label}</span>
                <strong>
                  {params.weights[feat.key] >= 0 ? '+' : ''}
                  {params.weights[feat.key].toFixed(3)}
                </strong>
              </label>
              <div className="slider-unit">{feat.unit}</div>
              <input
                id={`param-${feat.key}`}
                type="range"
                min={feat.min}
                max={feat.max}
                step={feat.step}
                value={params.weights[feat.key]}
                onChange={e => updateWeight(feat.key, Number(e.target.value))}
              />
            </div>
          ))}
        </div>

        <div className="charts-grid">
          <div className="chart-panel">
            <h3>Observed vs. Predicted log₁₀({pool.short})</h3>
            <div
              className="chart-box"
              role="img"
              aria-label={`Scatter plot of predicted versus observed log10 ${pool.short} across a sample of training sites`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{top: 12, right: 16, bottom: 26, left: 10}}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    dataKey="predicted"
                    name="Predicted"
                    domain={[0, 2.5]}
                    tick={{fontSize: 16}}
                    label={{value: `Predicted log₁₀(${pool.short})`, position: 'insideBottom', offset: -14, fontSize: 16}}
                  />
                  <YAxis
                    type="number"
                    dataKey="actual"
                    name="Observed"
                    domain={[-1, 2.6]}
                    tick={{fontSize: 16}}
                    label={{value: `Observed`, angle: -90, position: 'insideLeft', fontSize: 16}}
                  />
                  <Tooltip cursor={{strokeDasharray: '3 3'}} />
                  <ReferenceLine
                    segment={[
                      {x: 0, y: 0},
                      {x: 2.5, y: 2.5},
                    ]}
                    stroke="#9e3f18"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                  />
                  <Scatter name="Training sites" data={scatterData} fill="#1b5e3a" fillOpacity={0.65} />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <p className="chart-caption">
              Points near the dashed diagonal match closely; vertical spread around the line reflects σ ={' '}
              {params.sigma.toFixed(2)}.
            </p>
          </div>

          <div className="chart-panel">
            <h3>Typical {pool.short} (g/kg) by Land Cover</h3>
            <div
              className="chart-box"
              role="img"
              aria-label={`Bar chart comparing observed and model geometric mean ${pool.short} across six land-cover types`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={landCoverBars} margin={{top: 12, right: 12, bottom: 48, left: 6}}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="displayName" tick={{fontSize: 16}} interval={0} angle={-18} textAnchor="end" />
                  <YAxis tick={{fontSize: 16}} label={{value: 'g/kg', angle: -90, position: 'insideLeft', fontSize: 16}} />
                  <Tooltip />
                  <Legend wrapperStyle={{fontSize: 16}} />
                  <Bar dataKey="observedGeoMean" name="Observed mean" fill="#1b5e3a" />
                  <Bar dataKey="predictedGeoMean" name="Model mean" fill="#4d8566" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="chart-caption">
              Geometric means (10^mean log₁₀) across ecosystems in the {trainRows.length} training rows.
            </p>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="cal-heading">
        <h2 id="cal-heading">
          <FaBalanceScale aria-hidden="true" /> 3. Are the Uncertainty Ranges Calibrated?
        </h2>
        <p>
          A Normal model doesn&apos;t just guess one number—it predicts a bell curve with spread <strong>σ</strong>. If
          the model is <strong>calibrated</strong>, then roughly 50% of real sites should land inside its 50% interval,
          80% inside its 80% interval, and 95% inside its 95% interval. Try moving the <strong>σ</strong> slider above to
          see how too small a σ makes the model <strong>overconfident</strong> and too wide a σ makes it{' '}
          <strong>underconfident</strong>.
        </p>

        <div className="stats-grid">
          <div className="stat-tile">
            <div className="stat-title">Training calibration status</div>
            <div className="stat-value">
              <span className={`badge badge-${trainEval.calibrationStatus}`}>{trainEval.calibrationStatus}</span>
            </div>
            <div className="stat-sub">
              {trainEval.calibrationStatus === 'calibrated'
                ? 'Predicted bell-curve widths match real spread well'
                : trainEval.calibrationStatus === 'overconfident'
                  ? 'Intervals are too narrow; real sites fall outside too often'
                  : 'Intervals are slightly wider than central spread (heavy tails)'}
            </div>
          </div>
          <div className="stat-tile">
            <div className="stat-title">Average gap (training)</div>
            <div className="stat-value">{trainEval.avgGapPct.toFixed(2)}%</div>
            <div className="stat-sub">Mean |actual − expected| across 5 intervals</div>
          </div>
        </div>

        <div
          className="chart-box"
          role="img"
          aria-label="Bar chart comparing expected Normal interval probabilities against actual coverage on training data"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trainEval.bins} margin={{top: 12, right: 20, bottom: 20, left: 10}}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{fontSize: 16}} />
              <YAxis domain={[0, 100]} tick={{fontSize: 16}} unit="%" />
              <Tooltip />
              <Legend wrapperStyle={{fontSize: 16}} />
              <Bar dataKey="expectedPct" name="Expected %" fill="#1b4d7a" />
              <Bar dataKey="actualPct" name="Actual inside interval %" fill="#1b5e3a" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="card" aria-labelledby="synth-heading">
        <h2 id="synth-heading">
          <FaSeedling aria-hidden="true" /> 4. Synthesis: Key Parameters &amp; Why Variation Differs Between SOC and MAOC
        </h2>
        <p>
          Comparing the best-scoring <strong>SOC</strong> and <strong>MAOC</strong> models side by side on the{' '}
          {trainRows.length} training sites shows which environmental drivers matter most—and why durable mineral-bound
          carbon behaves differently from total soil carbon.
        </p>

        <div className="chart-panel">
          <h3>Standardized Parameter Weights: SOC vs. MAOC</h3>
          <div
            className="chart-box"
            role="img"
            aria-label="Grouped bar chart comparing fitted standardized parameter weights between Total SOC and Stable MAOC"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={paramComparison} margin={{top: 12, right: 16, bottom: 52, left: 10}}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="shortLabel" tick={{fontSize: 16}} interval={0} angle={-18} textAnchor="end" />
                <YAxis
                  tick={{fontSize: 16}}
                  label={{value: 'Weight (log₁₀)', angle: -90, position: 'insideLeft', fontSize: 16}}
                />
                <Tooltip />
                <Legend wrapperStyle={{fontSize: 16}} />
                <ReferenceLine y={0} stroke="#3d4d42" strokeWidth={1.5} />
                <Bar dataKey="socWeight" name="Total SOC weight" fill="#1b5e3a" />
                <Bar dataKey="maocWeight" name="Stable MAOC weight" fill="#1b4d7a" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="chart-caption">
            Each bar shows how much log₁₀ carbon shifts per +1 standard deviation of a trait (or for Forest/Wetland vs.
            other covers), holding the other traits fixed.
          </p>
        </div>

        <div className="synthesis-grid">
          <div className="synthesis-card">
            <h3>Which Parameters Drive Each Pool?</h3>
            <ul className="callout-list">
              <li>
                <strong>Total SOC is climate- and depth-driven:</strong> Temperature (<strong>MAT</strong>:{' '}
                {trainSocSynth.params.weights.mat.toFixed(3)}), rainfall (<strong>MAP</strong>: +
                {trainSocSynth.params.weights.map.toFixed(3)}), and <strong>Depth</strong> (
                {trainSocSynth.params.weights.depth.toFixed(3)}) have the largest weights. Cool, wet surface soils slow
                down decomposition and accumulate plant litter.
              </li>
              <li>
                <strong>Stable MAOC is less sensitive to depth and temperature:</strong> Rainfall (<strong>MAP</strong>:{' '}
                +{trainMaocSynth.params.weights.map.toFixed(3)}) and land cover (<strong>Forest/Wetland</strong>:{' '}
                {trainMaocSynth.params.weights.forestWetland.toFixed(3)}) lead, while <strong>Depth</strong> (
                {trainMaocSynth.params.weights.depth.toFixed(3)}) barely shifts MAOC across these topsoil samples.
              </li>
              <li>
                <strong>Why bulk Clay % has a tiny linear weight:</strong> Clay is only{' '}
                {trainSocSynth.params.weights.clay >= 0 ? '+' : ''}
                {trainSocSynth.params.weights.clay.toFixed(3)} (SOC) and{' '}
                {trainMaocSynth.params.weights.clay.toFixed(3)} (MAOC) once climate is included, because mineral binding
                depends on <em>clay type and iron/aluminum oxides</em>—not just total clay percentage.
              </li>
            </ul>
          </div>

          <div className="synthesis-card">
            <h3>Why Forest/Wetland Has a Negative Partial Weight</h3>
            <p>
              In raw averages, Forest &amp; Wetland sites actually store <strong>more SOC</strong> (
              {ecoComparison[0].meanSoc} vs. {ecoComparison[1].meanSoc} g/kg) because they sit in much wetter climates (
              {ecoComparison[0].meanMap} vs. {ecoComparison[1].meanMap} mm rainfall) and slightly cooler regions (
              {ecoComparison[0].meanMat}°C vs. {ecoComparison[1].meanMat}°C).
            </p>
            <p>
              Once rainfall and temperature are already credited in the weighted sum, Forest &amp; Wetland stores slightly{' '}
              <em>less</em> <strong>MAOC</strong> ({ecoComparison[0].meanMaoc} vs. {ecoComparison[1].meanMaoc} g/kg)
              than grasslands and croplands—consistent with forests holding more unprotected surface litter (POC) while
              grassland/crop roots feed carbon closer to soil minerals.
            </p>
          </div>
        </div>

        <div className="synthesis-grid">
          <div className="synthesis-card">
            <h3>How the Model Performed: SOC vs. MAOC</h3>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Metric (Training)</th>
                  <th>Total SOC</th>
                  <th>Stable MAOC</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Score gain over flat baseline</td>
                  <td>+{trainSocSynth.evalSummary.scoreGain.toFixed(1)}</td>
                  <td>+{trainMaocSynth.evalSummary.scoreGain.toFixed(1)}</td>
                </tr>
                <tr>
                  <td>Natural spread (σ on log₁₀ scale)</td>
                  <td>
                    {trainSocSynth.params.sigma.toFixed(3)} (~{trainSocSynth.factorSpread}×)
                  </td>
                  <td>
                    {trainMaocSynth.params.sigma.toFixed(3)} (~{trainMaocSynth.factorSpread}×)
                  </td>
                </tr>
                <tr>
                  <td>Calibration (average gap)</td>
                  <td>
                    {trainSocSynth.evalSummary.avgGapPct.toFixed(2)}% ({trainSocSynth.evalSummary.calibrationStatus})
                  </td>
                  <td>
                    {trainMaocSynth.evalSummary.avgGapPct.toFixed(2)}% ({trainMaocSynth.evalSummary.calibrationStatus})
                  </td>
                </tr>
                <tr>
                  <td>Sites inside 50% interval</td>
                  <td>{trainSocSynth.within50Pct}% (expected 50%)</td>
                  <td>{trainMaocSynth.within50Pct}% (peaked center)</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="synthesis-card">
            <h3>What Explains the Remaining Variation?</h3>
            <ul className="callout-list">
              <li>
                <strong>SOC beats the baseline ~5× more than MAOC:</strong> Total SOC includes fast-cycling
                plant-detritus carbon (POC) that closely tracks global rainfall, temperature, and depth, yielding a +
                {trainSocSynth.evalSummary.scoreGain.toFixed(1)} score gain vs. +
                {trainMaocSynth.evalSummary.scoreGain.toFixed(1)} for MAOC.
              </li>
              <li>
                <strong>Why MAOC is underconfident ({trainMaocSynth.within50Pct}% in the 50% band):</strong> Most sites
                cluster tightly around the MAOC prediction, while a smaller tail of extreme mineral-poor or
                mineral-rich soils inflates σ to {trainMaocSynth.params.sigma.toFixed(3)}, widening the central bell
                curve.
              </li>
              <li>
                <strong>Unobserved local drivers:</strong> Even for SOC, a spread of σ ={' '}
                {trainSocSynth.params.sigma.toFixed(3)} means real sites typically vary by ~{trainSocSynth.factorSpread}×
                around the prediction due to local soil mineralogy, land-use/tillage history, microbial carbon-use
                efficiency, and mineral saturation limits.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="test-heading">
        <h2 id="test-heading">
          {testOpened ? <FaLockOpen aria-hidden="true" /> : <FaLock aria-hidden="true" />} 5. Locked Test Set
        </h2>
        {!testOpened ? (
          <div className="sealed-panel">
            <p>
              <strong>{testRows.length} observations</strong> stratified across all six land-cover types are still
              sealed. Neither the feature means, the model weights, nor σ ever saw these sites. Open the locked test
              set once you are satisfied with your model story and parameters on the training set.
            </p>
            <button type="button" className="btn btn-primary" onClick={() => setTestOpened(true)}>
              <FaLockOpen aria-hidden="true" /> Open Locked Test Set (One-Time Reveal)
            </button>
          </div>
        ) : (
          testEval && (
            <div>
              <p>
                Here is how the <strong>{pool.short}</strong> model performs on the <strong>{testEval.n}</strong>{' '}
                never-before-seen test sites (without refitting any parameters):
              </p>
              <div className="stats-grid">
                <div className="stat-tile">
                  <div className="stat-title">Locked test score</div>
                  <div className="stat-value">{testEval.totalScore.toFixed(1)}</div>
                  <div className="stat-sub">
                    Mean {testEval.meanScore.toFixed(4)} per site (baseline {testEval.baselineMeanScore.toFixed(4)})
                  </div>
                </div>
                <div className="stat-tile">
                  <div className="stat-title">Test score gain vs. baseline</div>
                  <div className="stat-value">
                    {testEval.scoreGain >= 0 ? '+' : ''}
                    {testEval.scoreGain.toFixed(1)}
                  </div>
                  <div className="stat-sub">Train gain was {trainEval.scoreGain >= 0 ? '+' : ''}{trainEval.scoreGain.toFixed(1)}</div>
                </div>
                <div className="stat-tile">
                  <div className="stat-title">Test calibration</div>
                  <div className="stat-value">
                    <span className={`badge badge-${testEval.calibrationStatus}`}>{testEval.calibrationStatus}</span>
                  </div>
                  <div className="stat-sub">Average gap: {testEval.avgGapPct.toFixed(2)}%</div>
                </div>
              </div>

              <table className="data-table">
                <thead>
                  <tr>
                    <th>Interval</th>
                    <th>Expected %</th>
                    <th>Test actual %</th>
                    <th>Gap</th>
                  </tr>
                </thead>
                <tbody>
                  {testEval.bins.map(bin => (
                    <tr key={bin.label}>
                      <td>{bin.label}</td>
                      <td>{bin.expectedPct.toFixed(1)}%</td>
                      <td>{bin.actualPct.toFixed(1)}%</td>
                      <td>{bin.gapPct.toFixed(2)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {testSocSynth && testMaocSynth && (
                <>
                  <h3>Locked Test Synthesis: SOC vs. MAOC Side by Side</h3>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Locked Test Metric ({testRows.length} unseen sites)</th>
                        <th>Total SOC</th>
                        <th>Stable MAOC</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Test score (log₁₀ likelihood)</td>
                        <td>{testSocSynth.evalSummary.totalScore.toFixed(1)}</td>
                        <td>{testMaocSynth.evalSummary.totalScore.toFixed(1)}</td>
                      </tr>
                      <tr>
                        <td>Test score gain over flat baseline</td>
                        <td>
                          {testSocSynth.evalSummary.scoreGain >= 0 ? '+' : ''}
                          {testSocSynth.evalSummary.scoreGain.toFixed(1)}
                        </td>
                        <td>
                          {testMaocSynth.evalSummary.scoreGain >= 0 ? '+' : ''}
                          {testMaocSynth.evalSummary.scoreGain.toFixed(1)}
                        </td>
                      </tr>
                      <tr>
                        <td>Test calibration (average gap)</td>
                        <td>
                          {testSocSynth.evalSummary.avgGapPct.toFixed(2)}% ({testSocSynth.evalSummary.calibrationStatus})
                        </td>
                        <td>
                          {testMaocSynth.evalSummary.avgGapPct.toFixed(2)}% ({testMaocSynth.evalSummary.calibrationStatus})
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </>
              )}

              <div className="guess-box">
                <strong>Checking my before-looking guess:</strong>{' '}
                {testEval.scoreGain > 0
                  ? `On the locked test set, the trait model beat the flat baseline by +${testEval.scoreGain.toFixed(1)} log₁₀-likelihood units (test average gap: ${testEval.avgGapPct.toFixed(2)}%, ${testEval.calibrationStatus}). `
                  : `With the current parameter values, the trait model did not beat the flat baseline on the locked test set (${testEval.scoreGain.toFixed(1)}). `}
                In the fitted {pool.short} model, precipitation (MAP weight {params.weights.map >= 0 ? '+' : ''}
                {params.weights.map.toFixed(3)}) and cooler temperatures (MAT weight{' '}
                {params.weights.mat >= 0 ? '+' : ''}
                {params.weights.mat.toFixed(3)}) match the direction of the initial guess, while clay has a{' '}
                {Math.abs(params.weights.clay) < 0.02 ? 'much smaller' : 'notable'} weight (
                {params.weights.clay >= 0 ? '+' : ''}
                {params.weights.clay.toFixed(3)}).
              </div>
            </div>
          )
        )}
      </section>

      <footer className="source-footer">
        <strong>Data:</strong> Chen, S., Zhao, M., Yan, H., Georgiou, K., Liu, S., Rillig, M. C., et al. (2026).{' '}
        <em>Global patterns and drivers of different soil organic carbon pools in terrestrial ecosystems</em>. Figshare
        dataset ({trainRows.length + testRows.length} complete rows used from <code>rf.dat.xlsx</code>).{' '}
        <a href="https://doi.org/10.6084/m9.figshare.29266967.v1" target="_blank" rel="noreferrer">
          https://doi.org/10.6084/m9.figshare.29266967.v1
        </a>{' '}
        (Public Figshare record; no explicit license tag specified on Figshare).
      </footer>
    </main>
  );
}
