const SHEET_CONFIG = {
  spreadsheetId: "1EKyFu9M-ttTUX3KUOq-j19upf_YhIhJv_ryxc6lJerU",
  sheetName: "dashboard_feed",
};

const fallbackSnapshot = {
  date: "2026-04-18",
  source: "Local fallback snapshot / 實時表格",
  total: 2520324,
  positions: [
    { category: "基金", name: "國泰科技生化基金", twd: 768287, currency: "TWD", ratio: 30.48, account: "國泰", note: "" },
    { category: "美股", name: "VOO (美股)", twd: 566415, currency: "USD", ratio: 22.47, account: "", note: "" },
    { category: "台股", name: "國泰永續高股息00878", twd: 168420, currency: "TWD", ratio: 6.68, account: "", note: "" },
    { category: "基金", name: "國泰美國ESG基金", twd: 163422, currency: "TWD", ratio: 6.48, account: "國泰", note: "" },
    { category: "美股", name: "NVDA", twd: 150327, currency: "USD", ratio: 5.96, account: "", note: "" },
    { category: "台股", name: "台積電2330", twd: 142100, currency: "TWD", ratio: 5.64, account: "", note: "" },
    { category: "台股", name: "0050", twd: 99129, currency: "TWD", ratio: 3.93, account: "", note: "" },
    { category: "台股", name: "國泰網路資安00875", twd: 79080, currency: "TWD", ratio: 3.14, account: "", note: "" },
    { category: "活存", name: "國泰 (活存)", twd: 70615, currency: "TWD", ratio: 2.8, account: "國泰", note: "" },
    { category: "美股", name: "TSLA", twd: 63112, currency: "USD", ratio: 2.5, account: "", note: "" },
    { category: "台股", name: "0050正二", twd: 51180, currency: "TWD", ratio: 2.03, account: "", note: "" },
    { category: "外幣", name: "國泰-美金", twd: 47282, currency: "USD", ratio: 1.88, account: "國泰", note: "cash" },
    { category: "台股", name: "英業達", twd: 45750, currency: "TWD", ratio: 1.82, account: "", note: "" },
    { category: "活存", name: "遠東", twd: 33976, currency: "TWD", ratio: 1.35, account: "遠東", note: "" },
    { category: "美股", name: "VXUS", twd: 31100, currency: "USD", ratio: 1.23, account: "", note: "" },
    { category: "加密貨幣", name: "幣安 (加密貨幣)", twd: 24107, currency: "USD", ratio: 0.96, account: "幣安", note: "" },
    { category: "外幣", name: "玉山-日圓", twd: 13182, currency: "JPY", ratio: 0.52, account: "玉山", note: "cash" },
    { category: "活存", name: "台新", twd: 83, currency: "TWD", ratio: 0.0, account: "台新", note: "" },
  ],
};

const LIQUID_CATEGORIES = new Set(["活存", "外幣"]);

const formatTwd = (value) =>
  new Intl.NumberFormat("zh-TW", {
    style: "currency",
    currency: "TWD",
    maximumFractionDigits: 0,
  }).format(value || 0);

const formatPct = (value) => `${(value || 0).toFixed(1)}%`;

const sumBy = (items, key) =>
  items.reduce((acc, item) => {
    acc[item[key]] = (acc[item[key]] || 0) + item.twd;
    return acc;
  }, {});

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

function toNumber(value) {
  if (typeof value === "number") return value;
  if (value == null) return 0;
  const normalized = String(value).replace(/[%,$,\s,]/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getGvizUrl() {
  const { spreadsheetId, sheetName } = SHEET_CONFIG;
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?sheet=${encodeURIComponent(
    sheetName
  )}&tqx=out:json`;
}

function parseGvizResponse(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error("Unexpected Google Sheets response");
  }
  return JSON.parse(text.slice(start, end + 1));
}

function getCellValue(cell) {
  if (!cell) return "";
  return cell.v ?? cell.f ?? "";
}

function normalizeHeaderKey(value) {
  return String(value || "").trim();
}

function extractSheetRows(parsed) {
  const table = parsed?.table;
  const rawRows = table?.rows || [];
  const columnLabels = (table?.cols || []).map((col) => normalizeHeaderKey(col.label));
  const hasColumnLabels = columnLabels.every(Boolean);

  if (rawRows.length === 0) {
    return [];
  }

  const headerValues = hasColumnLabels ? columnLabels : rawRows[0].c.map((cell) => normalizeHeaderKey(getCellValue(cell)));
  const dataRows = hasColumnLabels ? rawRows : rawRows.slice(1);

  return dataRows.map((row) => {
    const values = row.c.map((cell) => getCellValue(cell));
    return Object.fromEntries(headerValues.map((key, index) => [key, values[index] ?? ""]));
  });
}

function snapshotFromRows(rows) {
  const positions = rows
    .map((row) => ({
      category: row.category || "",
      name: row.name || "",
      symbol: row.symbol || "",
      price: toNumber(row.price),
      currency: row.currency || "TWD",
      fxRate: toNumber(row.fx_rate) || 1,
      units: toNumber(row.units),
      twd: toNumber(row.market_value_twd),
      ratio: toNumber(row.weight) <= 1 ? toNumber(row.weight) * 100 : toNumber(row.weight),
      liquidityBucket: row.liquidity_bucket || "",
      riskBucket: row.risk_bucket || "",
      account: row.account || "",
      priceUpdatedAt: row.price_updated_at || "",
      note: row.note || "",
    }))
    .filter((item) => item.name && item.twd > 0);

  const total = positions.reduce((sum, item) => sum + item.twd, 0);
  const latestDate = positions.map((item) => item.priceUpdatedAt).find(Boolean) || fallbackSnapshot.date;

  return {
    date: latestDate,
    source: "Google Sheet / dashboard_feed",
    total,
    positions,
  };
}

async function loadSheetSnapshot() {
  const response = await fetch(getGvizUrl());
  if (!response.ok) {
    throw new Error(`Failed to load sheet: ${response.status}`);
  }

  const text = await response.text();
  const parsed = parseGvizResponse(text);
  const rows = extractSheetRows(parsed);

  if (rows.length === 0) {
    throw new Error("dashboard_feed is empty");
  }

  return snapshotFromRows(rows);
}

function renderBars(containerId, items, formatter = formatPct) {
  const container = document.getElementById(containerId);
  container.innerHTML = items
    .map(
      (item) => `
        <div class="bar-row">
          <div class="bar-label">${item.label}</div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${clamp(item.value, 2, 100)}%"></div>
          </div>
          <div class="bar-value">${formatter(item.value, item.raw)}</div>
        </div>
      `
    )
    .join("");
}

function renderHoldings(positions) {
  const container = document.getElementById("holdings-table");
  container.innerHTML = positions
    .slice(0, 8)
    .map(
      (item, index) => `
        <div class="holding-row">
          <div class="holding-main">
            <small>#${String(index + 1).padStart(2, "0")} / ${item.category}</small>
            <strong>${item.name}</strong>
          </div>
          <div class="holding-side">
            <span>${formatTwd(item.twd)}</span>
            <small>${formatPct(item.ratio)}</small>
          </div>
        </div>
      `
    )
    .join("");
}

function renderHeatGrid(positions) {
  const container = document.getElementById("heat-grid");
  container.innerHTML = positions
    .slice(0, 12)
    .map((item) => {
      const alpha = clamp(item.ratio / 30, 0.16, 0.92);
      return `
        <div class="heat-cell" style="--cell-alpha:${alpha}">
          <small>${item.category}</small>
          <strong>${item.name}</strong>
          <span>${formatPct(item.ratio)}</span>
        </div>
      `;
    })
    .join("");
}

function renderFxGrid(currencyTotals, total) {
  const container = document.getElementById("fx-micro-grid");
  const currencies = Object.entries(currencyTotals)
    .sort((a, b) => b[1] - a[1])
    .map(([currency, amount]) => ({
      currency,
      amount,
      ratio: (amount / total) * 100,
    }));

  container.innerHTML = currencies
    .map(
      (item) => `
        <div class="micro-card">
          <span>${item.currency}</span>
          <strong>${formatPct(item.ratio)}</strong>
          <small>${formatTwd(item.amount)}</small>
        </div>
      `
    )
    .join("");
}

function renderAlerts(metrics) {
  const alerts = [
    `目前前兩大持倉合計 ${formatPct(metrics.topTwoRatio)}，首頁應持續保留「集中度」視覺警示。`,
    `流動性資產 ${formatTwd(metrics.liquidityAssets)}，約占總資產 ${formatPct(metrics.liquidityRatio)}，短期安全墊算充足。`,
    `美元相關資產 ${formatTwd(metrics.usdAssets)}，占比 ${formatPct(metrics.usdRatio)}，這張面板後續可以接美元匯率即時變化。`,
    `高波動部位目前約 ${formatPct(metrics.volatilityRatio)}，先包含加密與槓桿型部位，適合獨立做風險開關。`,
    `配置風險指數目前是 ${metrics.riskScore} / 100，屬於 ${metrics.riskLabelZh}，可用來快速判斷現在偏保守還是偏進攻。`,
  ];

  document.getElementById("alerts").innerHTML = alerts.map((item) => `<li>${item}</li>`).join("");
}

function getRiskLabel(score) {
  if (score >= 75) {
    return { en: "high risk", zh: "高風險配置" };
  }
  if (score >= 55) {
    return { en: "medium-high risk", zh: "中高風險配置" };
  }
  if (score >= 35) {
    return { en: "balanced", zh: "中性配置" };
  }
  return { en: "defensive", zh: "偏防守配置" };
}

function hydrate(snapshot, meta = {}) {
  const { positions, total, date, source } = snapshot;
  const sorted = [...positions].sort((a, b) => b.twd - a.twd);
  const categoryTotals = sumBy(positions, "category");
  const currencyTotals = sumBy(positions, "currency");
  const liquidityAssets = positions
    .filter((item) => LIQUID_CATEGORIES.has(item.category))
    .reduce((sum, item) => sum + item.twd, 0);
  const riskAssets = total - liquidityAssets;
  const usdAssets = positions.filter((item) => item.currency === "USD").reduce((sum, item) => sum + item.twd, 0);
  const volatileAssets = positions
    .filter((item) => item.category === "加密貨幣" || item.name.includes("正二"))
    .reduce((sum, item) => sum + item.twd, 0);
  const largest = sorted[0];
  const topTwoRatio = sorted.length > 1 ? ((sorted[0].twd + sorted[1].twd) / total) * 100 : 0;
  const liquidityRatio = (liquidityAssets / total) * 100;
  const usdRatio = (usdAssets / total) * 100;
  const defenseRatio =
    ((((categoryTotals["活存"] || 0) + (categoryTotals["外幣"] || 0) + (categoryTotals["基金"] || 0)) / total) * 100) || 0;
  const volatilityRatio = (volatileAssets / total) * 100;
  const riskScore = Math.round(
    topTwoRatio * 0.34 + (100 - liquidityRatio) * 0.22 + usdRatio * 0.14 + volatilityRatio * 0.3
  );
  const riskMeta = getRiskLabel(riskScore);
  const needleRotation = -90 + (clamp(riskScore, 0, 100) / 100) * 180;

  document.getElementById("sync-date").textContent = `${date} / ${meta.mode || source}`;
  document.getElementById("total-assets").textContent = formatTwd(total);
  document.getElementById("position-count").textContent = `${positions.length} 個持倉節點`;
  document.getElementById("liquidity-assets").textContent = formatTwd(liquidityAssets);
  document.getElementById("liquidity-ratio").textContent = `活存 + 外幣 ${formatPct(liquidityRatio)}`;
  document.getElementById("risk-assets").textContent = formatTwd(riskAssets);
  document.getElementById("risk-ratio").textContent = `投資資產 ${formatPct((riskAssets / total) * 100)}`;
  document.getElementById("largest-position").textContent = largest?.name || "-";
  document.getElementById("largest-ratio").textContent = largest
    ? `${formatPct((largest.twd / total) * 100)} / ${formatTwd(largest.twd)}`
    : "-";
  document.getElementById("risk-score").textContent = riskScore;
  document.getElementById("risk-label").textContent = `${riskMeta.en} / ${riskMeta.zh}`;
  document.getElementById("risk-needle").style.transform = `translateX(-50%) rotate(${needleRotation}deg)`;
  document.getElementById("concentration-score").textContent = formatPct(topTwoRatio);
  document.getElementById("usd-score").textContent = formatPct(usdRatio);
  document.getElementById("defense-score").textContent = formatPct(defenseRatio);
  document.getElementById("volatility-score").textContent = formatPct(volatilityRatio);

  const categoryBars = Object.entries(categoryTotals)
    .map(([label, raw]) => ({ label, raw, value: (raw / total) * 100 }))
    .sort((a, b) => b.raw - a.raw);

  const currencyBars = Object.entries(currencyTotals)
    .map(([label, raw]) => ({ label, raw, value: (raw / total) * 100 }))
    .sort((a, b) => b.raw - a.raw);

  renderBars("allocation-chart", categoryBars);
  renderBars("currency-chart", currencyBars, (_, raw) => formatTwd(raw));
  renderHoldings(sorted);
  renderHeatGrid(sorted);
  renderFxGrid(currencyTotals, total);
  renderAlerts({
    topTwoRatio,
    liquidityAssets,
    liquidityRatio,
    usdAssets,
    usdRatio,
    volatilityRatio,
    riskScore,
    riskLabelZh: riskMeta.zh,
  });
}

async function boot() {
  try {
    const liveSnapshot = await loadSheetSnapshot();
    hydrate(liveSnapshot, { mode: "live sheet" });
  } catch (error) {
    console.warn("Falling back to local snapshot:", error);
    hydrate(fallbackSnapshot, { mode: "fallback snapshot" });
  }
}

boot();
