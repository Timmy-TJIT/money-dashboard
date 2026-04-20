# 以 2026-04-18 實時表格作為起始資料

這份說明是給現在這個專案的正式切點用。

你的策略是：

- 先把 `realtime_positions` 整理成 2026-04-18 當下的真實持倉
- 用這份持倉建立 `opening_positions`
- 2026-04-18 之後的新交易，才開始手動記到 `transactions`

這樣你不需要回補很久以前的歷史交易，也不會在第一次重建時把既有持倉漏掉。

## 一次性設定

1. 確認 `realtime_positions` 已經是 2026-04-18 的最新盤點結果
2. 在 Google Sheet 點：
   - `資產儀表板 -> 建立起始持倉快照`
3. 確認試算表中已出現 `opening_positions` 分頁
4. 檢查 `opening_positions` 的內容是否和你的 2026-04-18 持倉一致

## 之後的日常流程

1. 新交易只新增到 `transactions`
2. 新價格只更新 `prices`
3. 執行：
   - `資產儀表板 -> 刷新 prices`
   - `資產儀表板 -> 重建 realtime_positions`
   - `資產儀表板 -> 重建 dashboard_feed`

## 重建邏輯

`rebuildRealtimePositions()` 現在會用下面順序組資料：

1. `opening_positions`：作為 2026-04-18 的起始持倉
2. `transactions`：只加上 2026-04-18 之後的增量交易
3. `prices`：補最新價格、幣別與匯率

所以只要 `opening_positions` 已經建好，就算 `transactions` 只有最近的新交易，`realtime_positions` 也能正確重建。

## 什麼時候要重做快照

只有在下面情況才需要重新執行 `建立起始持倉快照`：

- 你重新盤點一次整體資產，決定更換基準日
- 你發現 2026-04-18 的起始持倉有錯，要整包修正

如果只是一般的新買賣，不要重做快照，直接記到 `transactions` 就好。
