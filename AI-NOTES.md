# AI notes

## What the student decided
- **Topic & question (`1A`):** Chose Soil Carbon Sequestration over SAR deforestation (no labeled polygons available) and soil eDNA—asking how well climate and soil traits explain Total Soil Organic Carbon (SOC) and Mineral-Associated Organic Carbon (MAOC) storage.
- **Before-looking guess (`2A`):** ~75% sure that a model using climate and soil traits would beat a flat "same average everywhere" baseline score, with wetter, cooler, and clay-rich soils storing more carbon.
- **Locked test set (`3C`):** Chose a stratified ~20% holdout balanced across land-cover types, sealed before inspecting target values and opened once at the end.
- **Probability model (`4A`):** Chose a Normal distribution model whose mean $\mu$ is a weighted sum of traits and whose spread $\sigma$ measures natural site-to-site variation.
- **Synthesis & interpretation:** Requested a full side-by-side synthesis explaining which parameters drive SOC vs. MAOC, how well the Normal model predicted each pool, and what ecological and mineralogical factors explain the remaining variation.
- **Thumbnail, video script & locked test reveal:** Approved fixing two `14 px` chart axis labels to `16 px`, requested a custom thumbnail and 60-second video script, and chose Option B to evaluate the locked test set once now so exact test numbers appear in the script.

## What the AI did
- Helped narrow the student's interests (deforestation risk, soil eDNA, soil carbon sequestration) into concrete questions with open data.
- Downloaded `rf.dat.xlsx` from Chen et al. (2026) on Figshare (`10.6084/m9.figshare.29266967.v1`) into a scratch folder, inspected only column headers and ecosystem counts first, and split 2,212 complete rows (excluding 59 rows with non-numeric/non-range depth text) by unique `xy` coordinates into `app/soil_carbon_train.json` (1,726 rows) and `app/soil_carbon_test.json` (486 locked test rows) before examining any carbon values.
- Wrote `app/model.ts` (Normal $\log_{10}$ likelihood **score**, ordinary least squares + MLE spread $\sigma$ parameter fitting on training data only, 5-interval calibration **average gap**, and side-by-side SOC vs. MAOC synthesis helpers), `app/App.css`, and `app/App.tsx` (interactive parameter sliders, SOC/MAOC toggle, charts with `>= 16 px` labels, calibration check, Section 4 synthesis, and one-time locked test set reveal).
- Evaluated `app/soil_carbon_test.json` once at the end without changing any model parameters (`SOC` test gain `+30.25`, `9.31%` avg gap `overconfident`; `MAOC` test gain `+5.43`, `0.99%` avg gap `calibrated`).
- Created `thumbnail/soil-carbon-thumbnail.svg` and exported `thumbnail/soil-carbon-thumbnail.png` (`1280 × 720`), and drafted the 140-word 60-second script in `video/VIDEO-SCRIPT.md`.
- Removed the starter `app/flips.json` example, recorded dataset details in `SOURCES.md`, and verified `node tools/check.mjs` passes.
- Ran a final polish audit (contrast check caught `#7aa68b` bar fill at 2.74:1 on white; darkened to `#4d8566` at 4.32:1 in `app/App.tsx`), drafted the 2-page writeup in `writeup/WRITEUP-DRAFT.md`, drafted submission-form answers, and started the local `npm run dev` preview.
- Rewrote `video/VIDEO-SCRIPT.md` (~132 words) into a smoother, story-driven script with synchronized top-to-bottom screen cues and fewer spoken numbers.
