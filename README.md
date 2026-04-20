# 資產儀表板 Prototype

這一版已經優先讀取 Google Sheet 的 `dashboard_feed`，讀取失敗時才退回本地快照。

目前 Apps Script 端也已補上兩層保護：

- 如果 `opening_positions` 與 `transactions` 都是空的，`rebuildRealtimePositions()` 會直接跳過，不再把既有 `realtime_positions` 清空
- 你可以把某一天整理完成的 `realtime_positions` 快照成 `opening_positions`，之後只需要往 `transactions` 記錄新交易

## 目前包含

- 總資產、流動性、風險資產、最大單一持倉
- 資產配置與幣別曝險
- 中央 Portfolio Signal 環形中控
- Top 持倉排行榜
- 持倉熱區
- 即時提示區

## 檔案

- `index.html`：主控台版面
- `styles.css`：科幻 HUD 視覺風格
- `app.js`：Google Sheet `dashboard_feed` 載入器、fallback 快照與前端轉換邏輯

## 怎麼打開

直接用瀏覽器開 `index.html` 就可以看。

## Live 資料來源

目前前端會讀：

- spreadsheet id: `1EKyFu9M-ttTUX3KUOq-j19upf_YhIhJv_ryxc6lJerU`
- sheet name: `dashboard_feed`

使用的是 Google Sheets `gviz` JSON feed。

如果畫面還是 fallback 資料，通常代表：

- `dashboard_feed` 還沒填資料
- 試算表或分頁沒有開放可讀
- 欄位名稱和預期不一致

預期欄位：
`category`, `name`, `symbol`, `price`, `currency`, `fx_rate`, `units`, `market_value_twd`, `weight`, `liquidity_bucket`, `risk_bucket`, `account`, `price_updated_at`, `note`

## 現在最值得做的下一步

1. 先把 `transactions` 接進來，開始累積交易紀錄
2. 做 `transactions -> realtime_positions -> dashboard_feed` 的公式或 Apps Script 流程
3. 如果之後想做更穩的 private access，再改成 `Next.js API route + Google Sheets API`

## 仍建議的資料欄位

`dashboard_feed` 上游仍建議保持這些欄位：
`category`, `name`, `price`, `currency`, `fx_rate`, `units`, `twd_value`, `ratio`, `note`

## 目前這版的定位

這不是最終產品，而是你的儀表板視覺方向與資訊架構第一版。
如果要繼續，下一步最合理的是直接把它升級成 `Next.js + live Google Sheet`。
