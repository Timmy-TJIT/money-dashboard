const SHEET_CONFIG = {
  spreadsheetId: "1VzCLGTGmk9jt0Nea1nEa7ihcCHzklnNNhEKRPdvjr60",
  sheetName: "dashboard_feed",
};

const TREND_CONFIG = {
  dailySheetName: "daily_snapshots",
  portfolioSheetName: "portfolio_snapshots",
  defaultRange: "all",
  defaultLabels: "key",
};

const fallbackSnapshot = {
  date: "2026-04-18",
  source: "Local fallback snapshot / 實時表格",
  total: 2520324,
  positions: [
    { category: "基金", name: "國泰科技生化基金", twd: 768287, currency: "TWD", ratio: 30.48, account: "國泰", note: "" },
    { category: "美股", name: "VOO (美股)", symbol: "VOO", twd: 566415, currency: "USD", ratio: 22.47, dayChangePct: 0, account: "", note: "" },
    { category: "台股", name: "國泰永續高股息00878", symbol: "00878", twd: 168420, currency: "TWD", ratio: 6.68, dayChangePct: 0, account: "", note: "" },
    { category: "基金", name: "國泰美國ESG基金", twd: 163422, currency: "TWD", ratio: 6.48, account: "國泰", note: "" },
    { category: "美股", name: "NVDA", symbol: "NVDA", twd: 150327, currency: "USD", ratio: 5.96, dayChangePct: 0, account: "", note: "" },
    { category: "台股", name: "台積電2330", symbol: "2330", twd: 142100, currency: "TWD", ratio: 5.64, dayChangePct: 0, account: "", note: "" },
    { category: "台股", name: "0050", symbol: "0050", twd: 99129, currency: "TWD", ratio: 3.93, dayChangePct: 0, account: "", note: "" },
    { category: "台股", name: "國泰網路資安00875", symbol: "00875", twd: 79080, currency: "TWD", ratio: 3.14, dayChangePct: 0, account: "", note: "" },
    { category: "活存", name: "國泰 (活存)", twd: 70615, currency: "TWD", ratio: 2.8, account: "國泰", note: "" },
    { category: "美股", name: "TSLA", symbol: "TSLA", twd: 63112, currency: "USD", ratio: 2.5, dayChangePct: 0, account: "", note: "" },
    { category: "台股", name: "0050正二", symbol: "00631L", twd: 51180, currency: "TWD", ratio: 2.03, dayChangePct: 0, account: "", note: "" },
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

const formatSignedTwd = (value) => `${value >= 0 ? "+" : "-"}${formatTwd(Math.abs(value))}`;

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

function getGvizUrl(sheetName = SHEET_CONFIG.sheetName) {
  const { spreadsheetId } = SHEET_CONFIG;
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
      dayChange: toNumber(row.day_change),
      dayChangePct: toNumber(row.day_change_pct),
      previousClose: toNumber(row.previous_close),
      financeSource: row.finance_source || "",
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

async function loadSheetRows(sheetName) {
  const response = await fetch(getGvizUrl(sheetName));
  if (!response.ok) {
    throw new Error(`Failed to load ${sheetName}: ${response.status}`);
  }

  const text = await response.text();
  return extractSheetRows(parseGvizResponse(text));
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

function isGoogleFinanceTrackable(item) {
  return Boolean(item.symbol) && ["美股", "台股"].includes(item.category);
}

function renderGoogleFinanceWatch(positions, total) {
  const tracked = positions.filter(isGoogleFinanceTrackable);
  const withTrend = tracked
    .filter((item) => Number.isFinite(item.dayChangePct) && item.dayChangePct !== 0)
    .map((item) => ({
      ...item,
      portfolioImpact: (item.ratio * item.dayChangePct) / 100,
    }))
    .sort((a, b) => Math.abs(b.portfolioImpact) - Math.abs(a.portfolioImpact));
  const summary = document.getElementById("finance-summary");
  const movers = document.getElementById("finance-movers");
  const notes = document.getElementById("finance-notes");
  const trackedValue = tracked.reduce((sum, item) => sum + item.twd, 0);
  const weightedMove = withTrend.reduce((sum, item) => sum + item.portfolioImpact, 0);
  const upCount = withTrend.filter((item) => item.dayChangePct > 0).length;
  const downCount = withTrend.filter((item) => item.dayChangePct < 0).length;
  const coverageRatio = total ? (trackedValue / total) * 100 : 0;
  const topMover = withTrend[0];
  const trendTone = weightedMove > 0.12 ? "偏多" : weightedMove < -0.12 ? "偏空" : "震盪";

  summary.innerHTML = [
    { label: "追蹤覆蓋", value: formatPct(coverageRatio), note: `${tracked.length} 檔 Google Finance 標的` },
    { label: "加權日變動", value: `${weightedMove >= 0 ? "+" : ""}${weightedMove.toFixed(2)}%`, note: `目前盤面 ${trendTone}` },
    { label: "漲跌家數", value: `${upCount} / ${downCount}`, note: "上漲 / 下跌" },
  ]
    .map(
      (item) => `
        <div class="finance-kpi">
          <span>${item.label}</span>
          <strong>${item.value}</strong>
          <small>${item.note}</small>
        </div>
      `
    )
    .join("");

  movers.innerHTML =
    withTrend.length > 0
      ? withTrend
          .slice(0, 5)
          .map((item) => {
            const direction = item.dayChangePct >= 0 ? "up" : "down";
            return `
              <div class="mover-row ${direction}">
                <div>
                  <small>${item.symbol} / ${item.category}</small>
                  <strong>${item.name}</strong>
                </div>
                <div class="mover-values">
                  <span>${item.dayChangePct >= 0 ? "+" : ""}${formatPct(item.dayChangePct)}</span>
                  <small>權重影響 ${item.portfolioImpact >= 0 ? "+" : ""}${item.portfolioImpact.toFixed(2)}%</small>
                </div>
              </div>
            `;
          })
          .join("")
      : `<div class="empty-trend">尚未取得 Google Finance 漲跌資料。執行 Apps Script 的「刷新 prices」後，這裡會顯示日內趨勢。</div>`;

  const notesList = [
    topMover
      ? `今天最影響組合的標的是 ${topMover.name}，對總資產約 ${topMover.portfolioImpact >= 0 ? "+" : ""}${topMover.portfolioImpact.toFixed(2)}%。`
      : "目前只有價格或權重資料，還沒有可用的 Google Finance 日漲跌欄位。",
    `Google Finance 可追蹤部位約占總資產 ${formatPct(coverageRatio)}，基金、現金與加密仍以手動或其他資料源觀察。`,
    Math.abs(weightedMove) >= 0.35
      ? "加權日變動已經明顯，適合回頭看持倉清單與集中度是否同方向放大。"
      : "加權日變動不大，目前更像部位內部輪動，先觀察不用急著調整。",
  ];

  notes.innerHTML = notesList.map((item) => `<li>${item}</li>`).join("");
}

const TREND_CATEGORY_COLORS = ["#ff854a", "#a1ff6c", "#ffd37a", "#b58cff", "#7aa7ff", "#ff8a73", "#7cf3d5", "#f5a3ff"];
const trendState = {
  range: TREND_CONFIG.defaultRange,
  labels: TREND_CONFIG.defaultLabels,
  totalSeries: [],
  categories: [],
  visibleCategories: new Set(),
  tooltipIndex: new Map(),
};

function padDatePart(value) {
  return String(value).padStart(2, "0");
}

function normalizeSheetDate(value) {
  if (!value) return "";
  const text = String(value).trim();
  const gvizDate = text.match(/^Date\((\d{4}),(\d{1,2}),(\d{1,2})/);
  if (gvizDate) {
    const year = gvizDate[1];
    const month = padDatePart(Number(gvizDate[2]) + 1);
    const day = padDatePart(gvizDate[3]);
    return `${year}-${month}-${day}`;
  }

  const dashed = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (dashed) {
    return `${dashed[1]}-${padDatePart(dashed[2])}-${padDatePart(dashed[3])}`;
  }

  const slashed = text.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (slashed) {
    return `${slashed[1]}-${padDatePart(slashed[2])}-${padDatePart(slashed[3])}`;
  }

  return "";
}

function formatCompactTwd(value) {
  const amount = Math.abs(value || 0);
  const sign = value < 0 ? "-" : "";
  if (amount >= 100000000) {
    return `${sign}${(amount / 100000000).toFixed(1)}億`;
  }
  if (amount >= 10000) {
    return `${sign}${(amount / 10000).toFixed(1)}萬`;
  }
  return `${sign}${Math.round(amount).toLocaleString("zh-TW")}`;
}

function dateKeyToTime(dateKey) {
  return new Date(`${dateKey}T00:00:00`).getTime();
}

function dateFromTime(time) {
  const date = new Date(time);
  return `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(date.getDate())}`;
}

function buildDailyTrendRows(rows) {
  const latestCategoryByDate = new Map();

  rows.forEach((row) => {
    const date = normalizeSheetDate(row.snapshot_date);
    const category = String(row.category || "").trim();
    const value = Math.round(toNumber(row.market_value_twd));
    if (!date || !category || value <= 0) {
      return;
    }
    latestCategoryByDate.set(`${date}::${category}`, { date, category, value });
  });

  const totalByDate = new Map();
  const pointsByCategory = new Map();
  latestCategoryByDate.forEach((point) => {
    totalByDate.set(point.date, (totalByDate.get(point.date) || 0) + point.value);
    if (!pointsByCategory.has(point.category)) {
      pointsByCategory.set(point.category, []);
    }
    pointsByCategory.get(point.category).push({ date: point.date, value: point.value });
  });

  const totalSeries = Array.from(totalByDate, ([date, value]) => ({ date, value })).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const categorySeries = Array.from(pointsByCategory, ([name, points], index) => {
    const sortedPoints = points.sort((a, b) => a.date.localeCompare(b.date));
    return {
      name,
      points: sortedPoints,
      latest: sortedPoints[sortedPoints.length - 1]?.value || 0,
      color: TREND_CATEGORY_COLORS[index % TREND_CATEGORY_COLORS.length],
    };
  }).sort((a, b) => b.latest - a.latest);

  return { totalSeries, categorySeries };
}

function buildPortfolioTrendRows(rows) {
  const latestByDate = new Map();
  rows.forEach((row) => {
    const date = normalizeSheetDate(row.snapshot_at);
    const value = Math.round(toNumber(row.total_market_value_twd));
    if (!date || value <= 0) {
      return;
    }
    latestByDate.set(date, { date, value });
  });

  return Array.from(latestByDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

function mergeTotalTrendSeries(dailySeries, portfolioSeries) {
  const merged = new Map();
  portfolioSeries.forEach((point) => merged.set(point.date, point));
  dailySeries.forEach((point) => merged.set(point.date, point));
  return Array.from(merged.values()).sort((a, b) => a.date.localeCompare(b.date));
}

function getRangeStartDate(series, selectedRange) {
  if (selectedRange === "all" || series.length === 0) {
    return "";
  }

  const days = Number(selectedRange);
  if (!Number.isFinite(days) || series.length <= days) {
    return "";
  }

  const latest = series[series.length - 1];
  return dateFromTime(dateKeyToTime(latest.date) - (days - 1) * 24 * 60 * 60 * 1000);
}

function filterTrendPoints(points, startDate) {
  return startDate ? points.filter((point) => point.date >= startDate) : [...points];
}

function getTrendDomain(seriesList) {
  const dates = seriesList.flatMap((series) => series.points.map((point) => point.date)).sort();
  const values = seriesList.flatMap((series) => series.points.map((point) => point.value));
  if (dates.length === 0 || values.length === 0) {
    return null;
  }

  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const spread = Math.max(maxValue - minValue, maxValue * 0.04, 1);

  return {
    startDate: dates[0],
    endDate: dates[dates.length - 1],
    minValue: Math.max(0, minValue - spread * 0.18),
    maxValue: maxValue + spread * 0.18,
  };
}

function buildLinePath(points, xForDate, yForValue) {
  if (points.length < 2) {
    return "";
  }
  return points.map((point, index) => `${index === 0 ? "M" : "L"} ${xForDate(point.date)} ${yForValue(point.value)}`).join(" ");
}

function selectLabelIndexes(points, mode, xForDate, minGap) {
  if (mode === "off" || points.length === 0) {
    return new Set();
  }
  if (points.length === 1) {
    return new Set([0]);
  }

  let maxIndex = 0;
  let minIndex = 0;
  points.forEach((point, index) => {
    if (point.value > points[maxIndex].value) maxIndex = index;
    if (point.value < points[minIndex].value) minIndex = index;
  });
  const anchors = new Set([0, points.length - 1, maxIndex, minIndex]);
  if (mode === "key") {
    return anchors;
  }

  // 密集模式：先保留關鍵點，再依最小水平間距補上其他點，避免文字互相重疊
  const anchorXs = Array.from(anchors, (index) => xForDate(points[index].date));
  const chosen = new Set(anchors);
  let lastX = -Infinity;
  points.forEach((point, index) => {
    const x = xForDate(point.date);
    if (anchors.has(index)) {
      lastX = x;
      return;
    }
    if (x - lastX < minGap) return;
    if (anchorXs.some((anchorX) => Math.abs(anchorX - x) < minGap)) return;
    chosen.add(index);
    lastX = x;
  });
  return chosen;
}

function estimateLabelWidth(text) {
  // 估算 font-size 11 的文字寬度（CJK 字元約兩倍寬），用來做碰撞檢查
  let width = 0;
  for (const char of text) {
    width += /[\u4e00-\u9fff\u3000-\u303f]/.test(char) ? 11.5 : 6.3;
  }
  return width + 4;
}

function buildTrendLabels(points, geometry) {
  const { mode, xForDate, yForValue, left, right, top, bottom } = geometry;
  const indexes = selectLabelIndexes(points, mode, xForDate, mode === "all" ? 30 : 56);
  if (indexes.size === 0) {
    return "";
  }

  const dense = mode === "all";
  const placed = [];
  const overlaps = (box) =>
    placed.some((other) => Math.abs(box.cx - other.cx) < (box.w + other.w) / 2 + 3 && Math.abs(box.cy - other.cy) < 14);

  const candidates = Array.from(indexes)
    .sort((a, b) => a - b)
    .map((index, order) => ({ index, order, isAnchor: false }));
  // 首、尾、最高、最低這四個關鍵點優先佔位，其他點遇到重疊就讓位
  const anchorSet = selectLabelIndexes(points, "key", xForDate, 0);
  candidates.forEach((item) => {
    item.isAnchor = anchorSet.has(item.index);
  });
  const ordered = [...candidates.filter((item) => item.isAnchor), ...candidates.filter((item) => !item.isAnchor)];

  const drawn = new Map();
  ordered.forEach(({ index, order, isAnchor }) => {
    const point = points[index];
    const x = xForDate(point.date);
    const y = yForValue(point.value);
    const text = formatCompactTwd(point.value);
    const w = estimateLabelWidth(text);
    const prev = points[index - 1];
    const next = points[index + 1];
    const isTrough = prev && next ? point.value <= prev.value && point.value <= next.value : Boolean(prev) && point.value < prev.value;
    const preferBelow = dense ? order % 2 === 1 : isTrough;

    const options = [preferBelow ? 20 : -13, preferBelow ? -13 : 20];
    let chosen = null;
    for (const dy of options) {
      const cy = y + dy;
      if (cy < top + 9 || cy > bottom - 4) continue;
      const box = { cx: x, cy, w };
      if (!overlaps(box)) {
        chosen = box;
        break;
      }
    }
    if (!chosen && isAnchor) {
      chosen = { cx: x, cy: clamp(y + options[0], top + 9, bottom - 4), w };
    }
    if (!chosen) return;

    placed.push(chosen);
    const anchor = x <= left + 26 ? "start" : x >= right - 26 ? "end" : "middle";
    drawn.set(index, `<text class="trend-point-label" x="${x}" y="${chosen.cy}" text-anchor="${anchor}">${text}</text>`);
  });

  return Array.from(drawn.keys())
    .sort((a, b) => a - b)
    .map((index) => drawn.get(index))
    .join("");
}

function buildTooltipIndex(totalSeries, categorySeries) {
  const index = new Map();
  totalSeries.forEach((point) => {
    index.set(point.date, { date: point.date, total: point.value, rows: [] });
  });
  categorySeries.forEach((series) => {
    series.points.forEach((point) => {
      const entry = index.get(point.date);
      if (entry) {
        entry.rows.push({ name: series.name, color: series.color, value: point.value });
      }
    });
  });
  index.forEach((entry) => entry.rows.sort((a, b) => b.value - a.value));
  return index;
}

function buildTrendSvg(totalSeries, categorySeries) {
  const visibleSeries = [
    { name: "總資產", points: totalSeries, color: "#62e5ff", width: 3, area: true },
    ...categorySeries
      .filter((item) => trendState.visibleCategories.has(item.name))
      .map((item) => ({ name: item.name, points: item.points, color: item.color, width: 1.8, area: false })),
  ].filter((series) => series.points.length > 0);
  const domain = getTrendDomain(visibleSeries);
  if (!domain) {
    return "";
  }

  const width = 980;
  const height = 360;
  const margin = { top: 26, right: 28, bottom: 48, left: 86 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const startTime = dateKeyToTime(domain.startDate);
  const endTime = dateKeyToTime(domain.endDate);
  const valueRange = domain.maxValue - domain.minValue || 1;
  const xForDate = (date) =>
    startTime === endTime ? margin.left + plotWidth / 2 : margin.left + ((dateKeyToTime(date) - startTime) / (endTime - startTime)) * plotWidth;
  const yForValue = (value) => margin.top + ((domain.maxValue - value) / valueRange) * plotHeight;
  const yTicks = Array.from({ length: 4 }, (_, index) => {
    const ratio = index / 3;
    const value = domain.maxValue - valueRange * ratio;
    const y = margin.top + plotHeight * ratio;
    return { value, y };
  });
  const totalDates = totalSeries.map((point) => point.date);
  const middleDate = totalDates[Math.floor((totalDates.length - 1) / 2)] || domain.startDate;
  const xTicks = Array.from(new Set([domain.startDate, middleDate, domain.endDate]));
  const totalAreaPath =
    totalSeries.length > 1
      ? `${buildLinePath(totalSeries, xForDate, yForValue)} L ${xForDate(totalSeries[totalSeries.length - 1].date)} ${margin.top + plotHeight} L ${xForDate(
          totalSeries[0].date
        )} ${margin.top + plotHeight} Z`
      : "";

  const gridMarkup = yTicks
    .map(
      (tick) => `
        <line class="trend-grid-line" x1="${margin.left}" y1="${tick.y}" x2="${width - margin.right}" y2="${tick.y}"></line>
        <text class="trend-axis-label" x="${margin.left - 12}" y="${tick.y + 4}" text-anchor="end">${formatCompactTwd(tick.value)}</text>
      `
    )
    .join("");
  const xAxisMarkup = xTicks
    .map((date, index) => {
      const anchor = index === 0 ? "start" : index === xTicks.length - 1 ? "end" : "middle";
      return `<text class="trend-axis-label" x="${xForDate(date)}" y="${height - 15}" text-anchor="${anchor}">${date.slice(5)}</text>`;
    })
    .join("");
  const areaMarkup = totalAreaPath ? `<path class="trend-total-area" d="${totalAreaPath}"></path>` : "";
  const lineMarkup = visibleSeries
    .map((series) => {
      const path = buildLinePath(series.points, xForDate, yForValue);
      const dots = series.points
        .map(
          (point) =>
            `<circle class="trend-point" data-date="${point.date}" cx="${xForDate(point.date)}" cy="${yForValue(point.value)}" r="${
              series.area ? 4 : 3
            }" fill="${series.color}"></circle>`
        )
        .join("");
      return `${path ? `<path class="trend-line" d="${path}" stroke="${series.color}" stroke-width="${series.width}"></path>` : ""}${dots}`;
    })
    .join("");

  const labelMarkup = buildTrendLabels(totalSeries, {
    mode: trendState.labels,
    xForDate,
    yForValue,
    left: margin.left,
    right: width - margin.right,
    top: margin.top,
    bottom: margin.top + plotHeight,
  });

  const lastIndex = totalSeries.length - 1;
  const hitMarkup = totalSeries
    .map((point, index) => {
      const x = xForDate(point.date);
      const prevX = index > 0 ? xForDate(totalSeries[index - 1].date) : x;
      const nextX = index < lastIndex ? xForDate(totalSeries[index + 1].date) : x;
      const left = index === 0 ? margin.left : (x + prevX) / 2;
      const right = index === lastIndex ? width - margin.right : (x + nextX) / 2;
      const ratio = plotHeight ? (yForValue(point.value) - margin.top) / plotHeight : 0;
      return `<rect class="trend-hit" data-date="${point.date}" data-x="${x.toFixed(2)}" data-ratio="${ratio.toFixed(4)}" x="${left.toFixed(
        2
      )}" y="${margin.top}" width="${Math.max(right - left, 1).toFixed(2)}" height="${plotHeight}"></rect>`;
    })
    .join("");

  return `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="資產走勢折線圖">
      <defs>
        <linearGradient id="trendAreaGradient" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="#62e5ff" stop-opacity="0.28"></stop>
          <stop offset="100%" stop-color="#62e5ff" stop-opacity="0"></stop>
        </linearGradient>
      </defs>
      ${gridMarkup}
      ${areaMarkup}
      <line class="trend-crosshair" x1="0" y1="${margin.top}" x2="0" y2="${margin.top + plotHeight}" opacity="0"></line>
      ${lineMarkup}
      ${labelMarkup}
      <line class="trend-axis-line" x1="${margin.left}" y1="${margin.top + plotHeight}" x2="${width - margin.right}" y2="${margin.top + plotHeight}"></line>
      ${xAxisMarkup}
      ${hitMarkup}
    </svg>
  `;
}

function renderTrendSummary(totalSeries, selectedRange) {
  const summary = document.getElementById("trend-summary");
  const start = totalSeries[0];
  const latest = totalSeries[totalSeries.length - 1];
  const change = latest.value - start.value;
  const changePct = start.value ? (change / start.value) * 100 : 0;
  const tone = change > 0 ? "up" : change < 0 ? "down" : "flat";
  const rangeLabel = selectedRange === "all" ? "全部" : `近${selectedRange}天`;

  summary.innerHTML = `
    <div class="trend-summary-main">
      <span>${rangeLabel} / 起點 → 最新</span>
      <strong>${formatCompactTwd(start.value)} → ${formatCompactTwd(latest.value)}</strong>
    </div>
    <div class="trend-summary-delta ${tone}">
      <span>變化</span>
      <strong>${formatSignedTwd(change)} / ${change >= 0 ? "+" : ""}${formatPct(changePct)}</strong>
    </div>
  `;
}

function renderTrendLegend(categories) {
  const legend = document.getElementById("trend-legend");
  legend.innerHTML = [
    `<div class="legend-chip total is-active"><i style="background:#62e5ff"></i><span>總資產</span><strong>${formatCompactTwd(
      trendState.totalSeries[trendState.totalSeries.length - 1]?.value || 0
    )}</strong></div>`,
    ...categories.map(
      (item) => `
        <button type="button" class="legend-chip ${trendState.visibleCategories.has(item.name) ? "is-active" : ""}" data-category="${item.name}">
          <i style="background:${item.color}"></i>
          <span>${item.name}</span>
          <strong>${formatCompactTwd(item.latest)}</strong>
        </button>
      `
    ),
  ].join("");
}

function renderTrendEmpty() {
  document.getElementById("trend-summary").hidden = true;
  document.querySelector(".trend-chart-shell").hidden = true;
  document.getElementById("trend-legend").hidden = true;
  document.getElementById("trend-empty").hidden = false;
}

function renderTrendPanel() {
  if (trendState.totalSeries.length === 0) {
    renderTrendEmpty();
    return;
  }

  const startDate = getRangeStartDate(trendState.totalSeries, trendState.range);
  const totalSeries = filterTrendPoints(trendState.totalSeries, startDate);
  const categories = trendState.categories.map((item) => ({
    ...item,
    points: filterTrendPoints(item.points, startDate),
  }));

  document.getElementById("trend-summary").hidden = false;
  document.querySelector(".trend-chart-shell").hidden = false;
  document.getElementById("trend-legend").hidden = false;
  document.getElementById("trend-empty").hidden = true;
  renderTrendSummary(totalSeries, trendState.range);
  const visibleCategories = categories.filter((item) => trendState.visibleCategories.has(item.name));
  trendState.tooltipIndex = buildTooltipIndex(totalSeries, visibleCategories);
  const chart = document.getElementById("trend-chart");
  chart.innerHTML = buildTrendSvg(totalSeries, categories) + '<div class="trend-tooltip" hidden></div>';
  bindTrendHover(chart);
  renderTrendLegend(trendState.categories);
}

function hideTrendTooltip(chart) {
  const tooltip = chart.querySelector(".trend-tooltip");
  if (tooltip) tooltip.hidden = true;
  const crosshair = chart.querySelector(".trend-crosshair");
  if (crosshair) crosshair.setAttribute("opacity", "0");
  chart.querySelectorAll(".trend-point.is-active").forEach((dot) => dot.classList.remove("is-active"));
}

function showTrendTooltip(chart, hit) {
  const entry = trendState.tooltipIndex.get(hit.dataset.date);
  if (!entry) return;

  const tooltip = chart.querySelector(".trend-tooltip");
  const crosshair = chart.querySelector(".trend-crosshair");
  const x = hit.dataset.x;
  if (crosshair) {
    crosshair.setAttribute("x1", x);
    crosshair.setAttribute("x2", x);
    crosshair.setAttribute("opacity", "1");
  }

  chart.querySelectorAll(".trend-point.is-active").forEach((dot) => dot.classList.remove("is-active"));
  chart.querySelectorAll(`.trend-point[data-date="${entry.date}"]`).forEach((dot) => dot.classList.add("is-active"));

  tooltip.innerHTML = `
    <span class="trend-tooltip-date">${entry.date}</span>
    <div class="trend-tooltip-row is-total"><i style="background:#62e5ff"></i><span>總資產</span><strong>${formatTwd(entry.total)}</strong></div>
    ${entry.rows
      .map(
        (row) =>
          `<div class="trend-tooltip-row"><i style="background:${row.color}"></i><span>${row.name}</span><strong>${formatTwd(row.value)}</strong></div>`
      )
      .join("")}
  `;
  tooltip.hidden = false;

  const chartRect = chart.getBoundingClientRect();
  const hitRect = hit.getBoundingClientRect();
  const pointX = hitRect.left - chartRect.left + hitRect.width / 2;
  const pointY = hitRect.top - chartRect.top + hitRect.height * Number(hit.dataset.ratio || 0);
  const left = clamp(pointX - tooltip.offsetWidth / 2, 8, Math.max(chart.clientWidth - tooltip.offsetWidth - 8, 8));
  let top = pointY - tooltip.offsetHeight - 16;
  if (top < 4) {
    top = pointY + 18;
  }
  // 夾在圖表框內，否則外層 overflow 容器會冒出捲軸
  top = clamp(top, 4, Math.max(chart.clientHeight - tooltip.offsetHeight - 4, 4));
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function bindTrendHover(chart) {
  const svg = chart.querySelector("svg");
  if (!svg) return;

  svg.addEventListener("pointermove", (event) => {
    const hit = event.target.closest(".trend-hit");
    if (hit) {
      showTrendTooltip(chart, hit);
    } else {
      hideTrendTooltip(chart);
    }
  });
  svg.addEventListener("pointerdown", (event) => {
    const hit = event.target.closest(".trend-hit");
    if (hit) showTrendTooltip(chart, hit);
  });
  svg.addEventListener("pointerleave", () => hideTrendTooltip(chart));
}

function initTrendControls() {
  document.getElementById("trend-range")?.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-range]");
    if (!button) return;
    trendState.range = button.dataset.range;
    document.querySelectorAll("#trend-range button").forEach((item) => item.classList.toggle("is-active", item === button));
    renderTrendPanel();
  });

  document.getElementById("trend-labels")?.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-labels]");
    if (!button) return;
    trendState.labels = button.dataset.labels;
    document.querySelectorAll("#trend-labels button").forEach((item) => item.classList.toggle("is-active", item === button));
    renderTrendPanel();
  });

  document.getElementById("trend-legend")?.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-category]");
    if (!button) return;
    const category = button.dataset.category;
    if (trendState.visibleCategories.has(category)) {
      trendState.visibleCategories.delete(category);
    } else {
      trendState.visibleCategories.add(category);
    }
    renderTrendPanel();
  });
}

async function bootTrendLines() {
  initTrendControls();
  const [dailyResult, portfolioResult] = await Promise.allSettled([
    loadSheetRows(TREND_CONFIG.dailySheetName),
    loadSheetRows(TREND_CONFIG.portfolioSheetName),
  ]);

  if (dailyResult.status === "rejected") {
    console.warn("daily_snapshots unavailable:", dailyResult.reason);
  }
  if (portfolioResult.status === "rejected") {
    console.warn("portfolio_snapshots unavailable:", portfolioResult.reason);
  }

  const dailyRows = dailyResult.status === "fulfilled" ? dailyResult.value : [];
  const portfolioRows = portfolioResult.status === "fulfilled" ? portfolioResult.value : [];
  const dailyTrend = buildDailyTrendRows(dailyRows);
  const portfolioSeries = buildPortfolioTrendRows(portfolioRows);
  trendState.totalSeries = mergeTotalTrendSeries(dailyTrend.totalSeries, portfolioSeries);
  trendState.categories = dailyTrend.categorySeries;
  renderTrendPanel();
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
  renderGoogleFinanceWatch(sorted, total);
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
bootTrendLines();
