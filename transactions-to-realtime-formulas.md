# `transactions -> realtime_positions` 公式設計

這一版先以 Google Sheets 原生公式完成「可用版」。

目標：

- 你之後只需要維護 `transactions`
- `realtime_positions` 自動彙總目前持有部位
- 再由 `prices` 補上最新價格與匯率

## 前提

請確認欄位順序如下。

### `transactions`

| 欄 | 欄位 |
| --- | --- |
| A | `date` |
| B | `category` |
| C | `symbol` |
| D | `name` |
| E | `action` |
| F | `units_change` |
| G | `unit_price` |
| H | `currency` |
| I | `fx_rate` |
| J | `fee_twd` |
| K | `amount_twd` |
| L | `account` |
| M | `tag` |
| N | `note` |

### `realtime_positions`

| 欄 | 欄位 |
| --- | --- |
| A | `category` |
| B | `symbol` |
| C | `name` |
| D | `units` |
| E | `avg_cost_twd` |
| F | `cost_basis_twd` |
| G | `price` |
| H | `currency` |
| I | `fx_rate` |
| J | `market_value_twd` |
| K | `unrealized_pnl_twd` |
| L | `weight` |
| M | `account` |
| N | `note` |

### `prices`

| 欄 | 欄位 |
| --- | --- |
| A | `symbol` |
| B | `name` |
| C | `category` |
| D | `price` |
| E | `currency` |
| F | `fx_rate` |
| G | `price_twd` |
| H | `price_updated_at` |
| I | `source` |
| J | `update_mode` |
| K | `account_hint` |
| L | `note` |

## Step 1: 自動產生持倉清單

在 `realtime_positions!A2` 放這個公式：

```gs
=QUERY(
  {
    transactions!B2:B,
    transactions!C2:C,
    transactions!D2:D,
    transactions!F2:F
  },
  "select Col1, Col2, Col3, sum(Col4)
   where Col3 is not null
   group by Col1, Col2, Col3
   having sum(Col4) <> 0
   label sum(Col4) ''",
  0
)
```

這會直接吐出：

- A: `category`
- B: `symbol`
- C: `name`
- D: `units`

也就是目前還有持倉的標的。

## Step 2: 總成本 `cost_basis_twd`

在 `realtime_positions!F2` 放：

```gs
=ARRAYFORMULA(
  IF(
    C2:C="",
    ,
    SUMIF(
      transactions!D:D,
      C2:C,
      transactions!K:K
    )
  )
)
```

這是第一版務實寫法，意思是：

- 同一個 `name` 的所有 `amount_twd` 加總成總成本

注意：

- 這要求你在 `transactions` 裡，買入填正數，賣出填負數
- 如果你之後要做更精準的 FIFO 或移動平均成本，才再升級

## Step 3: 平均成本 `avg_cost_twd`

在 `realtime_positions!E2` 放：

```gs
=ARRAYFORMULA(
  IF(
    D2:D="",
    ,
    IFERROR(F2:F / D2:D, )
  )
)
```

## Step 4: 從 `prices` 帶最新價格

在 `realtime_positions!G2` 放：

```gs
=ARRAYFORMULA(
  IF(
    C2:C="",
    ,
    IFERROR(
      XLOOKUP(B2:B, prices!A:A, prices!D:D, XLOOKUP(C2:C, prices!B:B, prices!D:D, )),
      
    )
  )
)
```

邏輯：

- 先用 `symbol` 對價格
- 如果 `symbol` 空白或沒對到，再退回用 `name`

## Step 5: 從 `prices` 帶幣別

在 `realtime_positions!H2` 放：

```gs
=ARRAYFORMULA(
  IF(
    C2:C="",
    ,
    IFERROR(
      XLOOKUP(B2:B, prices!A:A, prices!E:E, XLOOKUP(C2:C, prices!B:B, prices!E:E, )),
      "TWD"
    )
  )
)
```

## Step 6: 從 `prices` 帶匯率

在 `realtime_positions!I2` 放：

```gs
=ARRAYFORMULA(
  IF(
    C2:C="",
    ,
    IFERROR(
      XLOOKUP(B2:B, prices!A:A, prices!F:F, XLOOKUP(C2:C, prices!B:B, prices!F:F, )),
      1
    )
  )
)
```

## Step 7: 計算市值 `market_value_twd`

在 `realtime_positions!J2` 放：

```gs
=ARRAYFORMULA(
  IF(
    D2:D="",
    ,
    D2:D * G2:G * I2:I
  )
)
```

## Step 8: 計算未實現損益 `unrealized_pnl_twd`

在 `realtime_positions!K2` 放：

```gs
=ARRAYFORMULA(
  IF(
    J2:J="",
    ,
    J2:J - F2:F
  )
)
```

## Step 9: 計算權重 `weight`

在 `realtime_positions!L2` 放：

```gs
=ARRAYFORMULA(
  IF(
    J2:J="",
    ,
    J2:J / SUM(J2:J)
  )
)
```

把這欄格式設成百分比。

## Step 10: 主帳戶 `account`

先做簡單版，抓最後一筆有值的帳戶。

在 `realtime_positions!M2` 放：

```gs
=ARRAYFORMULA(
  IF(
    C2:C="",
    ,
    IFERROR(
      LOOKUP(
        2,
        1 / (transactions!D$2:D = C2:C),
        transactions!L$2:L
      ),
      ""
    )
  )
)
```

如果你的 Google Sheets 對這個 `ARRAYFORMULA + LOOKUP` 不穩，先改成逐列公式：

```gs
=IFERROR(LOOKUP(2,1/(transactions!D$2:D=D2),transactions!L$2:L),"")
```

再往下拖。

## Step 11: 備註 `note`

同樣先做簡單版，抓 `prices` 裡的備註。

在 `realtime_positions!N2` 放：

```gs
=ARRAYFORMULA(
  IF(
    C2:C="",
    ,
    IFERROR(
      XLOOKUP(B2:B, prices!A:A, prices!L:L, XLOOKUP(C2:C, prices!B:B, prices!L:L, )),
      ""
    )
  )
)
```

## 你之後怎麼更新

### 有新買入 / 賣出

只新增 `transactions` 一列。

規則：

- 買入：`units_change` 填正數，`amount_twd` 填正數
- 賣出：`units_change` 填負數，`amount_twd` 填負數

### 價格更新

只更新 `prices`。

規則：

- 基金：手動或日更
- 股票 / ETF / 加密：可逐步改成自動
- 匯率：一起更新到 `prices`

## 第一版的限制

這一版很適合先跑起來，但你要知道它有兩個限制：

1. `cost_basis_twd` 是淨額概念
不是嚴格 FIFO，也不是完整移動平均法。

2. 若同名標的跨多帳戶
目前是合併成同一個持倉。

## 我建議你現在就先做到的程度

先把這版公式跑起來，讓你：

- 新交易只記 `transactions`
- 新價格只改 `prices`
- `realtime_positions` 自動更新

等這版穩了，再做第二階段：

- 精準平均成本
- 多帳戶拆分
- 自動生成 `dashboard_feed`

## 補充

如果你的 Google Sheets 因為地區設定要求分號分隔參數，請把公式中的 `,` 改成 `;`。
