const ASSET_DASHBOARD_CONFIG = {
  sheetNames: {
    openingPositions: "opening_positions",
    transactions: "transactions",
    prices: "prices",
    realtimePositions: "realtime_positions",
  },
  headers: {
    openingPositions: [
      "category",
      "symbol",
      "name",
      "units",
      "avg_cost_twd",
      "cost_basis_twd",
      "price",
      "currency",
      "fx_rate",
      "market_value_twd",
      "unrealized_pnl_twd",
      "weight",
      "account",
      "note",
    ],
    realtimePositions: [
      "category",
      "symbol",
      "name",
      "units",
      "avg_cost_twd",
      "cost_basis_twd",
      "price",
      "currency",
      "fx_rate",
      "market_value_twd",
      "unrealized_pnl_twd",
      "weight",
      "account",
      "note",
    ],
  },
};

function rebuildRealtimePositions() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const openingPositionsSheet = spreadsheet.getSheetByName(ASSET_DASHBOARD_CONFIG.sheetNames.openingPositions);
  const transactionsSheet = spreadsheet.getSheetByName(ASSET_DASHBOARD_CONFIG.sheetNames.transactions);
  const pricesSheet = spreadsheet.getSheetByName(ASSET_DASHBOARD_CONFIG.sheetNames.prices);
  const positionsSheet = spreadsheet.getSheetByName(ASSET_DASHBOARD_CONFIG.sheetNames.realtimePositions);

  if (!transactionsSheet || !pricesSheet || !positionsSheet) {
    throw new Error("找不到 transactions、prices 或 realtime_positions 分頁。");
  }

  const openingPositions = openingPositionsSheet ? readSheetObjects_(openingPositionsSheet) : [];
  const transactions = readSheetObjects_(transactionsSheet);
  const prices = readSheetObjects_(pricesSheet);

  if (openingPositions.length === 0 && transactions.length === 0) {
    const existingPositionCount = Math.max(positionsSheet.getLastRow() - 1, 0);
    const message =
      existingPositionCount > 0
        ? "opening_positions 與 transactions 都沒有資料，已跳過重建，保留既有 realtime_positions。"
        : "opening_positions 與 transactions 都沒有資料，已跳過重建；realtime_positions 目前也沒有既有資料可保留。";
    Logger.log(message);
    SpreadsheetApp.getActive().toast(message, "資產儀表板", 5);
    return {
      status: "skipped",
      reason: "no_opening_positions_or_transactions",
      existingPositionCount,
    };
  }

  const positions = buildRealtimePositions_(openingPositions, transactions, prices);

  writeRealtimePositions_(positionsSheet, positions);

  const message =
    openingPositions.length > 0
      ? `realtime_positions 重建完成，共 ${positions.length} 筆部位（含 opening_positions 基線）。`
      : `realtime_positions 重建完成，共 ${positions.length} 筆部位。`;
  Logger.log(message);
  SpreadsheetApp.getActive().toast(message, "資產儀表板", 5);
  return {
    status: "rebuilt",
    positionCount: positions.length,
    openingPositionCount: openingPositions.length,
  };
}

function snapshotOpeningPositionsFromRealtime() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const realtimeSheet = spreadsheet.getSheetByName(ASSET_DASHBOARD_CONFIG.sheetNames.realtimePositions);

  if (!realtimeSheet) {
    throw new Error("找不到 realtime_positions 分頁。");
  }

  const realtimePositions = readSheetObjects_(realtimeSheet);
  if (realtimePositions.length === 0) {
    throw new Error("realtime_positions 沒有資料，無法建立起始持倉快照。");
  }

  const openingPositionsSheet = ensureSheetWithHeaders_(
    spreadsheet,
    ASSET_DASHBOARD_CONFIG.sheetNames.openingPositions,
    ASSET_DASHBOARD_CONFIG.headers.openingPositions
  );

  writeRealtimePositions_(openingPositionsSheet, realtimePositions, ASSET_DASHBOARD_CONFIG.headers.openingPositions);

  const snapshotDate = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
  const message = `opening_positions 已更新，共 ${realtimePositions.length} 筆起始持倉快照（${snapshotDate}）。`;
  Logger.log(message);
  SpreadsheetApp.getActive().toast(message, "資產儀表板", 5);
  return {
    status: "snapshotted",
    openingPositionCount: realtimePositions.length,
    snapshotDate,
  };
}

function buildRealtimePositions_(openingPositions, transactions, prices) {
  const grouped = new Map();
  const priceBySymbol = new Map();
  const priceByName = new Map();

  prices.forEach((row) => {
    const priceRecord = {
      price: toNumber_(row.price),
      currency: row.currency || "TWD",
      fxRate: toNumber_(row.fx_rate) || 1,
      note: row.note || "",
      accountHint: row.account_hint || "",
    };

    if (row.symbol) {
      priceBySymbol.set(String(row.symbol).trim(), priceRecord);
    }
    if (row.name) {
      priceByName.set(String(row.name).trim(), priceRecord);
    }
  });

  openingPositions.forEach((row) => {
    const name = normalizeString_(row.name);
    if (!name) return;

    const symbol = normalizeString_(row.symbol);
    const category = normalizeString_(row.category);
    const account = normalizeString_(row.account);
    const note = normalizeString_(row.note);
    const key = symbol || name;

    if (!grouped.has(key)) {
      grouped.set(key, {
        category,
        symbol,
        name,
        units: 0,
        costBasisTwd: 0,
        lastAccount: "",
        lastNote: "",
      });
    }

    const position = grouped.get(key);
    position.category = position.category || category;
    position.symbol = position.symbol || symbol;
    position.units += toNumber_(row.units);
    position.costBasisTwd += toNumber_(row.cost_basis_twd);

    if (account) position.lastAccount = account;
    if (note) position.lastNote = note;
  });

  transactions.forEach((row) => {
    const name = normalizeString_(row.name);
    if (!name) return;

    const unitsChange = toNumber_(row.units_change);
    const amountTwd = toNumber_(row.amount_twd);
    const symbol = normalizeString_(row.symbol);
    const category = normalizeString_(row.category);
    const account = normalizeString_(row.account);
    const note = normalizeString_(row.note);
    const key = symbol || name;

    if (!grouped.has(key)) {
      grouped.set(key, {
        category,
        symbol,
        name,
        units: 0,
        costBasisTwd: 0,
        lastAccount: "",
        lastNote: "",
      });
    }

    const position = grouped.get(key);
    position.category = position.category || category;
    position.symbol = position.symbol || symbol;
    position.units += unitsChange;
    position.costBasisTwd += amountTwd;

    if (account) position.lastAccount = account;
    if (note) position.lastNote = note;
  });

  const rows = [];
  grouped.forEach((position) => {
    const units = roundNumber_(position.units, 8);
    if (Math.abs(units) < 1e-8) return;

    const priceRecord =
      (position.symbol && priceBySymbol.get(position.symbol)) || priceByName.get(position.name) || null;

    const price = priceRecord ? priceRecord.price : 0;
    const currency = priceRecord ? priceRecord.currency : "TWD";
    const fxRate = priceRecord ? priceRecord.fxRate : 1;
    const marketValueTwd = roundNumber_(units * price * fxRate, 2);
    const costBasisTwd = roundNumber_(position.costBasisTwd, 2);
    const avgCostTwd = units !== 0 ? roundNumber_(costBasisTwd / units, 4) : 0;
    const unrealizedPnlTwd = roundNumber_(marketValueTwd - costBasisTwd, 2);

    rows.push({
      category: position.category,
      symbol: position.symbol,
      name: position.name,
      units,
      avg_cost_twd: avgCostTwd,
      cost_basis_twd: costBasisTwd,
      price,
      currency,
      fx_rate: fxRate,
      market_value_twd: marketValueTwd,
      unrealized_pnl_twd: unrealizedPnlTwd,
      weight: 0,
      account: position.lastAccount || (priceRecord ? priceRecord.accountHint : ""),
      note: position.lastNote || (priceRecord ? priceRecord.note : ""),
    });
  });

  rows.sort((a, b) => b.market_value_twd - a.market_value_twd);

  const totalMarketValue = rows.reduce((sum, row) => sum + row.market_value_twd, 0);
  rows.forEach((row) => {
    row.weight = totalMarketValue > 0 ? row.market_value_twd / totalMarketValue : 0;
  });

  return rows;
}

function writeRealtimePositions_(sheet, positions, headers) {
  const outputHeaders = headers || ASSET_DASHBOARD_CONFIG.headers.realtimePositions;
  const values = positions.map((row) => [
    row.category,
    row.symbol,
    row.name,
    row.units,
    row.avg_cost_twd,
    row.cost_basis_twd,
    row.price,
    row.currency,
    row.fx_rate,
    row.market_value_twd,
    row.unrealized_pnl_twd,
    row.weight,
    row.account,
    row.note,
  ]);

  sheet.clearContents();
  sheet.getRange(1, 1, 1, outputHeaders.length).setValues([outputHeaders]);

  if (values.length > 0) {
    sheet.getRange(2, 1, values.length, outputHeaders.length).setValues(values);
    sheet.getRange(2, 12, values.length, 1).setNumberFormat("0.00%");
    sheet.autoResizeColumns(1, outputHeaders.length);
  }
}

function ensureSheetWithHeaders_(spreadsheet, sheetName, headers) {
  let sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(sheetName);
  }

  sheet.clearContents();
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  return sheet;
}

function readSheetObjects_(sheet) {
  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  if (lastRow < 2 || lastColumn < 1) return [];

  const headers = sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map((header) => normalizeString_(header));
  const values = sheet.getRange(2, 1, lastRow - 1, lastColumn).getValues();

  return values
    .map((row) => {
      const obj = {};
      headers.forEach((header, index) => {
        obj[header] = row[index];
      });
      return obj;
    })
    .filter((row) => Object.values(row).some((value) => value !== ""));
}

function toNumber_(value) {
  if (typeof value === "number") return value;
  if (value === null || value === undefined || value === "") return 0;
  const normalized = String(value).replace(/[,%$\s]/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeString_(value) {
  return value === null || value === undefined ? "" : String(value).trim();
}

function roundNumber_(value, digits) {
  const factor = Math.pow(10, digits);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}
