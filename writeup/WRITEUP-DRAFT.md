# How Well Do Climate and Soil Traits Predict Soil Carbon Storage?

*[Your Name]* · Probability for AI, Fall 2026

*(Format this draft in Google Docs, Word, or LaTeX at 11 pt or larger, add 1–2 screenshots/charts from your app as Figures 1–2, and export as a PDF of at most two pages.)*

## The question

Soils store more organic carbon than the atmosphere and all living plants combined, yet not all soil carbon behaves the same way. Total Soil Organic Carbon (**SOC**) mixes fast-cycling plant litter with older carbon, whereas Mineral-Associated Organic Carbon (**MAOC**) binds to soil minerals and can remain stored for much longer. I wanted to know how well simple, widely measured climate and soil traits—rainfall, temperature, clay percentage, pH, plant productivity, sampling depth, and land cover—predict **SOC** and **MAOC**, and how much natural uncertainty remains around those predictions. Climate modelers, ecologists, and land managers care about both the prediction and the uncertainty when estimating real soil carbon sequestration. Before looking at any carbon values, I estimated that I was about **75% sure** a trait-based model would clearly beat a flat “same average everywhere” baseline, with wetter, cooler, and clay-rich soils storing more carbon.

## The data

The data come from the global compilation by Chen et al. (2026), *Global patterns and drivers of different soil organic carbon pools in terrestrial ecosystems* (`rf.dat.xlsx` on Figshare, `https://doi.org/10.6084/m9.figshare.29266967.v1`). Out of the original spreadsheet, **2,212 complete rows** were usable after dropping **59 rows** whose sampled depth text could not be converted into a numeric midpoint in centimeters. Across the training set, raw SOC spans **2.0 to 243.7 g/kg** and raw MAOC spans **0.03 to 97.5 g/kg**. Because carbon measurements span orders of magnitude, both targets were modeled on the $\log_{10}(\text{g/kg})$ scale. Six continuous predictors were standardized using **training-set means and standard deviations only**: rainfall (MAP, mean 856.9 mm, SD 508.3 mm), temperature (MAT, mean 11.5 °C, SD 7.3 °C), clay content (mean 26.2%, SD 15.3%), soil pH (mean 6.2, SD 1.1), net primary productivity (NPP, mean 440.9 gC/m²/yr, SD 329.6 gC/m²/yr), and sampling depth midpoint (mean 10.7 cm, SD 6.5 cm). A seventh binary indicator marks Forest or Wetland cover (`Tree_Cover` or `Wetland` = 1; `Cropland`, `Rangeland`, `Built_Area`, or `Bare_Ground` = 0).

## The model

For each soil observation $i$ and each carbon pool (SOC or MAOC separately), the probabilistic story is:

1. Compute an expected $\log_{10}(\text{g/kg})$ carbon level $\mu_i$ as a weighted sum of the site’s standardized climate, soil, depth, and vegetation traits:
   $$\mu_i = w_0 + w_{\text{MAP}}\text{MAP}_i + w_{\text{MAT}}\text{MAT}_i + w_{\text{clay}}\text{Clay}_i + w_{\text{pH}}\text{pH}_i + w_{\text{NPP}}\text{NPP}_i + w_{\text{depth}}\text{Depth}_i + w_{\text{forest}}\text{ForestOrWetland}_i$$
2. Draw the observed $\log_{10}(\text{carbon}_i)$ from a **Normal$(\mu_i, \sigma)$** bell curve, where $\sigma$ captures natural site-to-site variation left unexplained by the seven traits.

The **parameters** are the baseline level $w_0$ (expected $\log_{10}$ carbon at an average non-forest site), the seven trait weights ($w_1\dots w_7$), and the natural spread $\sigma$. I compared this trait model against a 2-parameter **flat baseline** $\text{Normal}(\mu_0, \sigma_0)$ that predicts the same average everywhere. All parameters were found directly from closed-form formulas on the training set to maximize the **score** ($\log_{10}$ likelihood): ordinary least squares (solved via Gauss-Jordan elimination in `app/model.ts`) for $w_0\dots w_7$, and the maximum-likelihood residual standard deviation for $\sigma$.

## The test

Before examining any SOC or MAOC values, all 2,212 rows were grouped by unique coordinate pair (`xy`) so observations from the same site never leaked between splits. A **stratified ~20% locked test set** balanced across all six land-cover types was sealed away: **1,726 training rows** (Tree Cover 345, Rangeland 505, Cropland 776, Built Area 46, Bare Ground 28, Wetland 26) and **486 locked test rows** (Tree Cover 122, Rangeland 171, Cropland 164, Built Area 11, Bare Ground 2, Wetland 16). Neither feature standardization nor parameter fitting touched the test set. It was opened once at the end, without refitting any parameters.

## Results

On both training and unseen test data, the trait model beat the flat baseline, but **SOC** responded far more strongly to global climate and depth than **MAOC** (Table 1 and Figure 1 placeholder).

| Metric | Total SOC (Train, $n=1{,}726$) | Total SOC (Test, $n=486$) | Stable MAOC (Train, $n=1{,}726$) | Stable MAOC (Test, $n=486$) |
| --- | --- | --- | --- | --- |
| Total score ($\log_{10}$ likelihood) | −83.8 | −96.6 | −320.2 | −112.2 |
| Flat baseline score | −238.9 | −126.8 | −351.4 | −117.6 |
| **Score gain over baseline** | **+155.1** | **+30.3** | **+31.2** | **+5.4** |
| RMSE ($\log_{10}$ g/kg) | 0.271 | 0.352 | 0.371 | 0.408 |
| Natural spread $\sigma$ (multiplicative factor) | 0.271 (~1.86×) | 0.271 (fixed) | 0.371 (~2.35×) | 0.371 (fixed) |
| **Calibration average gap** | **0.57%** (calibrated) | **9.31%** (overconfident) | **6.33%** (underconfident) | **0.99%** (calibrated) |

> **Figure 1 (insert screenshot of Section 4 “Standardized Parameter Weights: SOC vs. MAOC” bar chart from the app):** *Fitted weights per +1 SD of each trait (or Forest/Wetland vs. other covers), holding other traits fixed. Temperature (MAT: −0.178), rainfall (MAP: +0.132), and depth (−0.097) dominate SOC. For MAOC, Forest/Wetland (−0.141) and rainfall (+0.116) lead while depth (−0.001) barely matters. Bulk clay has near-zero partial weight for both SOC (+0.004) and MAOC (−0.008).*

> **Figure 2 (insert screenshot of Section 3 calibration bar chart or Section 5 locked test table):** *Interval coverage on the 50%, 68%, 80%, 90%, and 95% Normal bands. On the locked test set, SOC falls short at every band (43.8%, 59.3%, 69.1%, 80.7%, 83.5%), making its fixed $\sigma=0.271$ **overconfident** (9.31% average gap). MAOC closely tracks expected coverage (52.5%, 68.3%, 80.0%, 92.0%, 94.9%), staying **calibrated** (0.99% average gap).*

One surprising result was the **negative partial weight** for Forest/Wetland, especially for MAOC (−0.141). In raw training averages, Forest & Wetland sites ($n=371$) actually hold more SOC (**30.6 vs. 27.0 g/kg**) because they occur in much wetter (1,072 vs. 798 mm) and slightly cooler (10.8 vs. 11.7 °C) regions. Once rainfall and temperature are already credited in the weighted sum, Forest & Wetland holds slightly less MAOC (**13.6 vs. 14.7 g/kg**) than grasslands and croplands, consistent with forests accumulating more unprotected surface litter while grassland and crop roots deliver organic carbon closer to soil minerals.

## How sure are you?

My **75% before-looking guess** was largely right about the **score gain**, but partly wrong about **clay** and **uncertainty**. On the 486 locked test sites, climate and soil traits beat the flat baseline by **+30.3** $\log_{10}$-likelihood units for SOC and **+5.4** for MAOC, confirming that cooler and wetter soils store more carbon. However, total clay percentage added almost nothing once climate was included—mineral protection depends on *clay type and iron/aluminum oxides*, not bulk clay %. I am **moderately confident** in the direction of the main climate drivers (temperature, rainfall, and SOC depth), because they held up out of sample, but **cautious about exact SOC prediction ranges**: the Normal spread learned on training sites ($\sigma=0.271$, ~1.86× typical factor) was **overconfident** on unseen test locations (9.31% average gap, RMSE rising from 0.271 to 0.352). For MAOC, the training residuals were peaked in the center (61.1% inside the 50% band) with heavy tails that inflated $\sigma$ to 0.371 (~2.35×), leaving it underconfident on training data (6.33% gap) yet calibrated on the test set (0.99% gap). Unobserved local variables—mineralogy, land-use and tillage history, microbial efficiency, and mineral saturation—would be most likely to shrink this uncertainty and change my mind about how tightly global traits can predict individual sites.

## Sources

- Chen, S., Zhao, M., Yan, H., Georgiou, K., Liu, S., Rillig, M. C., et al. (2026). *Global patterns and drivers of different soil organic carbon pools in terrestrial ecosystems*. Figshare dataset (`rf.dat.xlsx`). https://doi.org/10.6084/m9.figshare.29266967.v1 (Publicly available on Figshare; no explicit license tag specified in the Figshare record).
- Interactive website and full code: `app/` folder in this project (built with React, TypeScript, Recharts, and `react-icons/fa`).
- AI assistance disclosure: See `AI-NOTES.md` for details on how AI helped with data preparation, coding, visualization, checking, and drafting this writeup.
