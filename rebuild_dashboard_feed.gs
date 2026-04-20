const DASHBOARD_FEED_CONFIG = {
  sheetNames: {
    realtimePositions: "realtime_positions",
    prices: "prices",
    dashboardFeed: "dashboard_feed",
  },
  headers: {
    dashboardFeed: [
      "category",
      "name",
      "symbol",
      "price",
      "currency",
      "fx_rate",
      "units",
      "market_value_twd",
      "weight",
      "liquidity_bucket",
      "risk_bucket",
      "account",
      "price_updated_at",
      "note",
    ],
  },
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("資產儀表板")
    .addItem("刷新 prices", "refreshPricesSheet")
    .addItem("建立起始持倉快照", "snapshotOpeningPositionsFromRealtime")
    .addItem("重建 realtime_positions", "rebuildRealtimePositions")
    .addItem("重建 dashboard_feed", "rebuildDashboardFeed")
    .addItem("全部重建", "rebuildAllAssetDashboardSheets")
    .addToUi();
}

function rebuildDashboardFeed() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const realtimeSheet = spreadsheet.getSheetByName(DASHBOARD_FEED_CONFIG.sheetNames.realtimePositions);
  const pricesSheet = spreadsheet.getSheetByName(DASHBOARD_FEED_CONFIG.sheetNames.prices);
  const dashboardSheet = spreadsheet.getSheetByName(DASHBOARD_FEED_CONFIG.sheetNames.dashboardFeed);

  if (!realtimeSheet || !pricesSheet || !dashboardSheet) {
    throw new Error("找不到 realtime_positions、prices 或 dashboard_feed 分頁。");
  }

  const positions = readSheetObjects_(realtimeSheet);
  const prices = readSheetObjects_(pricesSheet);
  const rows = buildDashboardFeed_(positions, prices);

  writeDashboardFeed_(dashboardSheet, rows);
}

function rebuildAllAssetDashboardSheets() {
  refreshPricesSheet();
  rebuildRealtimePositions();
  rebuildDashboardFeed();
}

function buildDashboardFeed_(positions, prices) {
  const priceMetaBySymbol = new Map();
  const priceMetaByName = new Map();

  prices.forEach((row) => {
    const meta = {
      priceUpdatedAt: normalizeString_(row.price_updated_at),
      note: normalizeString_(row.note),
    };

    const symbol = normalizeString_(row.symbol);
    const name = normalizeString_(row.name);
    if (symbol) priceMetaBySymbol.set(symbol, meta);
    if (name) priceMetaByName.set(name, meta);
  });

  return positions
    .map((row) => {
      const category = normalizeString_(row.category);
      const name = normalizeString_(row.name);
      const symbol = normalizeString_(row.symbol);
      const priceMeta = (symbol && priceMetaBySymbol.get(symbol)) || priceMetaByName.get(name) || {};
      const note = normalizeString_(row.note) || priceMeta.note || "";

      return {
        category,
        name,
        symbol,
        price: toNumber_(row.price),
        currency: normalizeString_(row.currency) || "TWD",
        fx_rate: toNumber_(row.fx_rate) || 1,
        units: toNumber_(row.units),
        market_value_twd: toNumber_(row.market_value_twd),
        weight: toNumber_(row.weight),
        liquidity_bucket: getLiquidityBucket_(category),
        risk_bucket: getRiskBucket_(category, name),
        account: normalizeString_(row.account),
        price_updated_at: priceMeta.priceUpdatedAt || "",
        note,
      };
    })
    .filter((row) => row.name && row.market_value_twd > 0)
    .sort((a, b) => b.market_value_twd - a.market_value_twd);
}

function writeDashboardFeed_(sheet, rows) {
  const headers = DASHBOARD_FEED_CONFIG.headers.dashboardFeed;
  const values = rows.map((row) => [
    row.category,
    row.name,
    row.symbol,
    row.price,
    row.currency,
    row.fx_rate,
    row.units,
    row.market_value_twd,
    row.weight,
    row.liquidity_bucket,
    row.risk_bucket,
    row.account,
    row.price_updated_at,
    row.note,
  ]);

  sheet.clearContents();
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);

  if (values.length > 0) {
    sheet.getRange(2, 1, values.length, headers.length).setValues(values);
    sheet.getRange(2, 9, values.length, 1).setNumberFormat("0.00%");
    sheet.autoResizeColumns(1, headers.length);
  }
}

function getLiquidityBucket_(category) {
  return category === "活存" || category === "外幣" ? "liquid" : "invested";
}

function getRiskBucket_(category, name) {
  if (category === "加密貨幣" || name.indexOf("正二") !== -1) {
    return "volatile";
  }

  if (
    category === "基金" ||
    category === "活存" ||
    category === "外幣" ||
    name.indexOf("高股息") !== -1
  ) {
    return "defensive";
  }

  return "growth";
}
