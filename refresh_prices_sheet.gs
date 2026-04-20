function refreshPricesSheet() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const pricesSheet = spreadsheet.getSheetByName("prices");

  if (!pricesSheet) {
    throw new Error("找不到 prices 分頁。");
  }

  const rows = readSheetObjects_(pricesSheet);
  if (rows.length === 0) return;

  const headers = pricesSheet.getRange(1, 1, 1, pricesSheet.getLastColumn()).getValues()[0];
  const indexByHeader = Object.fromEntries(headers.map((header, index) => [String(header).trim(), index]));
  const now = new Date();

  rows.forEach((row, rowIndex) => {
    const actualRow = rowIndex + 2;
    const category = normalizeString_(row.category);
    const symbol = normalizeString_(row.symbol);
    const name = normalizeString_(row.name);
    const currency = normalizeString_(row.currency) || "TWD";
    const updateMode = normalizeString_(row.update_mode).toLowerCase() || "manual";

    const priceCell = pricesSheet.getRange(actualRow, indexByHeader.price + 1);
    const fxRateCell = pricesSheet.getRange(actualRow, indexByHeader.fx_rate + 1);
    const priceTwdCell = pricesSheet.getRange(actualRow, indexByHeader.price_twd + 1);
    const updatedAtCell = pricesSheet.getRange(actualRow, indexByHeader.price_updated_at + 1);
    const sourceCell = pricesSheet.getRange(actualRow, indexByHeader.source + 1);

    if (updateMode === "manual") {
      priceTwdCell.setFormula(`=IF(OR(D${actualRow}=\"\",F${actualRow}=\"\"),,D${actualRow}*F${actualRow})`);
      return;
    }

    const priceFormula = getPriceFormula_(category, symbol, name, currency, actualRow);
    const fxFormula = getFxRateFormula_(currency, actualRow);

    if (priceFormula) {
      priceCell.setFormula(priceFormula);
    }

    if (fxFormula) {
      fxRateCell.setFormula(fxFormula);
    }

    priceTwdCell.setFormula(`=IF(OR(D${actualRow}=\"\",F${actualRow}=\"\"),,D${actualRow}*F${actualRow})`);
    updatedAtCell.setValue(now);
    sourceCell.setValue(getSourceLabel_(category, symbol, currency));
  });

  pricesSheet.getRange(2, indexByHeader.price_updated_at + 1, Math.max(rows.length, 1), 1).setNumberFormat("yyyy-mm-dd hh:mm:ss");
}

function getPriceFormula_(category, symbol, name, currency, rowNumber) {
  const effectiveSymbol = symbol || name;

  if (category === "基金") {
    return "";
  }

  if (category === "活存") {
    return "=1";
  }

  if (category === "外幣") {
    if (currency === "USD") return '=GOOGLEFINANCE("CURRENCY:USDTWD")';
    if (currency === "JPY") return '=GOOGLEFINANCE("CURRENCY:JPYTWD")';
    return "=1";
  }

  if (category === "美股") {
    if (!effectiveSymbol) return "";
    return `=IFERROR(GOOGLEFINANCE("${escapeFormulaString_(effectiveSymbol)}","price"),D${rowNumber})`;
  }

  if (category === "台股") {
    const marketSymbol = toTaiwanTicker_(effectiveSymbol);
    if (!marketSymbol) return "";
    return `=IFERROR(GOOGLEFINANCE("${escapeFormulaString_(marketSymbol)}","price"),D${rowNumber})`;
  }

  return "";
}

function getFxRateFormula_(currency, rowNumber) {
  if (currency === "TWD") return "=1";
  if (currency === "USD") return '=GOOGLEFINANCE("CURRENCY:USDTWD")';
  if (currency === "JPY") return '=GOOGLEFINANCE("CURRENCY:JPYTWD")';
  return `=IF(F${rowNumber}="",1,F${rowNumber})`;
}

function getSourceLabel_(category, symbol, currency) {
  if (category === "基金") return "manual";
  if (category === "活存") return "manual";
  if (category === "外幣" && currency !== "TWD") return "googlefinance-fx";
  if (category === "外幣") return "manual";
  if (category === "美股" || category === "台股") return "googlefinance";
  if (category === "加密貨幣") return "manual";
  return symbol ? "googlefinance" : "manual";
}

function toTaiwanTicker_(symbol) {
  const cleaned = normalizeString_(symbol);
  if (!cleaned) return "";
  if (/^\d{4}$/.test(cleaned)) return `TPE:${cleaned}`;
  if (/^\d{5}[A-Z]$/.test(cleaned)) return `TPE:${cleaned}`;
  if (/^\d{4,5}$/.test(cleaned)) return `TPE:${cleaned}`;
  if (/^[A-Z]{2,5}:\S+$/.test(cleaned)) return cleaned;
  return cleaned.indexOf(":") !== -1 ? cleaned : `TPE:${cleaned}`;
}

function escapeFormulaString_(value) {
  return String(value).replace(/"/g, '""');
}
