# Google Sheet Migration Blueprint

目標：在既有 `個人資產覆盤` 試算表中新增 4 張工作表，保留舊分頁不動。

## 1. `transactions`

用途：所有買入、賣出、配息、入金、出金只記在這裡。

建議欄位：

| 欄位 | 說明 |
| --- | --- |
| `date` | 交易日期 |
| `category` | 台股 / 美股 / 基金 / 活存 / 外幣 / 加密貨幣 |
| `symbol` | 代碼，沒有可留空 |
| `name` | 標的名稱 |
| `action` | buy / sell / dividend / deposit / withdraw / transfer_in / transfer_out |
| `units_change` | 單位變動，買入為正，賣出為負 |
| `unit_price` | 單價 |
| `currency` | TWD / USD / JPY |
| `fx_rate` | 匯率 |
| `fee_twd` | 手續費台幣 |
| `amount_twd` | 台幣總額 |
| `account` | 國泰 / 富邦 / 幣安... |
| `tag` | 可選，像定期定額 / 一次性加碼 |
| `note` | 備註 |

## 2. `realtime_positions`

用途：從 `transactions` 彙總出目前持有部位，作為主持倉表。

建議欄位：

| 欄位 | 說明 |
| --- | --- |
| `category` | 資產分類 |
| `symbol` | 代碼 |
| `name` | 標的名稱 |
| `units` | 目前持有單位數 |
| `avg_cost_twd` | 平均持有成本（台幣） |
| `cost_basis_twd` | 總成本（台幣） |
| `price` | 最新單價 |
| `currency` | 幣別 |
| `fx_rate` | 匯率 |
| `market_value_twd` | 市值（台幣） |
| `unrealized_pnl_twd` | 未實現損益 |
| `weight` | 資產占比 |
| `account` | 主要帳戶或平台 |
| `note` | 備註 |

## 2.5 `opening_positions`

用途：保存某一天已盤點完成的起始持倉，作為之後 `transactions` 的基線。

建議欄位與 `realtime_positions` 完全一致：

| 欄位 | 說明 |
| --- | --- |
| `category` | 資產分類 |
| `symbol` | 代碼 |
| `name` | 標的名稱 |
| `units` | 起始持有單位數 |
| `avg_cost_twd` | 起始平均持有成本 |
| `cost_basis_twd` | 起始總成本 |
| `price` | 建檔當下價格 |
| `currency` | 幣別 |
| `fx_rate` | 匯率 |
| `market_value_twd` | 建檔當下市值 |
| `unrealized_pnl_twd` | 建檔當下未實現損益 |
| `weight` | 建檔當下占比 |
| `account` | 主要帳戶或平台 |
| `note` | 備註 |

## 3. `prices`

用途：集中放最新價格，允許部分自動、部分手動。

建議欄位：

| 欄位 | 說明 |
| --- | --- |
| `symbol` | 代碼 |
| `name` | 標的名稱 |
| `category` | 資產分類 |
| `price` | 現價 / 淨值 |
| `currency` | 幣別 |
| `fx_rate` | 匯率 |
| `price_twd` | 換算台幣價格 |
| `price_updated_at` | 價格更新時間 |
| `source` | 手動 / GoogleFinance / Apps Script / API |
| `update_mode` | manual / auto |
| `account_hint` | 可選 |
| `note` | 備註 |

## 4. `dashboard_feed`

用途：專門給前端讀，避免直接吃原始交易資料。

建議欄位：

| 欄位 | 說明 |
| --- | --- |
| `category` | 資產分類 |
| `name` | 標的名稱 |
| `symbol` | 代碼 |
| `price` | 現價 |
| `currency` | 幣別 |
| `fx_rate` | 匯率 |
| `units` | 單位數 |
| `market_value_twd` | 台幣市值 |
| `weight` | 占比 |
| `liquidity_bucket` | liquid / invested |
| `risk_bucket` | defensive / growth / volatile |
| `account` | 帳戶 |
| `price_updated_at` | 更新時間 |
| `note` | 備註 |

## 初始資料遷移原則

1. 舊的 `實時表格` 保留，不覆寫。
2. 先把 `實時表格` 目前持倉複製進：
   - `prices`
   - `realtime_positions`
   - `opening_positions`
   - `dashboard_feed`
3. `transactions` 先只建立欄位，不強迫回填所有歷史交易。
4. 之後新買入 / 賣出 / 入金都只記 `transactions`。
5. `rebuildRealtimePositions()` 會先吃 `opening_positions`，再套用 `transactions` 的增量。

## 初始分類規則

- `活存`、`外幣` => `liquidity_bucket = liquid`
- `加密貨幣`、含 `正二` 槓桿標的 => `risk_bucket = volatile`
- `基金`、高股息、廣泛 ETF => `risk_bucket = defensive`
- `美股`、台股成長股 => `risk_bucket = growth`

## 接下來實作順序

1. 新增 4 張工作表
2. 寫入標題列
3. 依 `實時表格` 匯入初始持倉
4. 將 `dashboard_feed` 對齊目前前端欄位
5. 之後再補 `transactions -> realtime_positions` 自動彙總公式

## 目前阻塞

在 2026-04-16 嘗試寫入 Google Sheet 時，Google 連線回傳：

- `401 Reauthentication required`

等 Google Drive 連線重新授權後，就可以把這份 blueprint 直接套用到原表。
