# Apps Script 用法

把下面兩支都貼進 Google Apps Script：

- [rebuild_realtime_positions.gs](/Users/timmy/Documents/New%20project/rebuild_realtime_positions.gs)
- [rebuild_dashboard_feed.gs](/Users/timmy/Documents/New%20project/rebuild_dashboard_feed.gs)
- [refresh_prices_sheet.gs](/Users/timmy/Documents/New%20project/refresh_prices_sheet.gs)

## 步驟

1. 在你的 Google Sheet 點 `擴充功能 -> Apps Script`
2. 建立新專案
3. 把預設的 `Code.gs` 內容清空
4. 將兩支 `.gs` 檔內容都貼進 Apps Script 專案
5. 儲存
6. 回到試算表並重新整理頁面
7. 上方會出現 `資產儀表板` 選單
8. 你可以點：
   - `刷新 prices`
   - `建立起始持倉快照`
   - `重建 realtime_positions`
   - `重建 dashboard_feed`
   - `全部重建`

## 這三支腳本做什麼

### `refresh_prices_sheet.gs`

- 刷新 `prices`
- 自動替可自動更新的標的寫入 `GOOGLEFINANCE` 公式
- 自動刷新匯率
- 自動計算 `price_twd`
- 回填 `price_updated_at`
- 基金與加密先保留手動

### `rebuild_realtime_positions.gs`

- 可把 `realtime_positions` 快照成 `opening_positions`
- 讀取 `transactions`
- 讀取 `opening_positions`
- 讀取 `prices`
- 依 `symbol` 或 `name` 合併起始持倉與新交易
- 如果 `opening_positions` 與 `transactions` 都沒有資料，才會跳過重建並保留既有 `realtime_positions`
- 計算：
  - `units`
  - `cost_basis_twd`
  - `avg_cost_twd`
  - `price`
  - `currency`
  - `fx_rate`
  - `market_value_twd`
  - `unrealized_pnl_twd`
  - `weight`
  - `account`
  - `note`
- 覆寫 `realtime_positions`

### `建立起始持倉快照`

- 從目前的 `realtime_positions` 複製一份基線到 `opening_positions`
- 適合在你把 2026-04-18 的持倉整理完成後執行一次
- 之後 `transactions` 只需要記 2026-04-18 之後的新交易

### `rebuild_dashboard_feed.gs`

- 讀取 `realtime_positions`
- 讀取 `prices` 的 `price_updated_at`
- 自動分類 `liquidity_bucket`
- 自動分類 `risk_bucket`
- 覆寫 `dashboard_feed`

## 你之後怎麼更新

1. 先把 `realtime_positions` 更新到你認可的最新持倉
2. 執行一次：
   - `資產儀表板 -> 建立起始持倉快照`
3. 之後新交易：只新增到 `transactions`
4. 新價格：只更新 `prices`
5. 然後執行：
   - `資產儀表板 -> 刷新 prices`
   - `資產儀表板 -> 重建 realtime_positions`
   - `資產儀表板 -> 重建 dashboard_feed`

最省事的是直接按：

- `資產儀表板 -> 全部重建`

## 目前限制

- `prices` 目前的自動化策略：
  - 美股 / 台股 / ETF：`GOOGLEFINANCE`
  - 外幣匯率：`GOOGLEFINANCE`
  - 活存：固定 `1`
  - 基金：手動
  - 加密：手動

- 成本基礎現在是 `amount_twd` 的淨額加總
- 還不是 FIFO
- 同一標的跨帳戶會先合併
- `opening_positions` 與 `transactions` 若都為空，才會跳過重建
- 如果你重做一次期初盤點，可以重新執行 `建立起始持倉快照` 覆蓋基線

這一版的目的是先把流程穩定下來，讓你不需要手貼一堆公式。
