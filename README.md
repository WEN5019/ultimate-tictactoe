# 終極井字棋：宿舍九宮格

**作者：資通四勤 121271008 林文皓**

GitHub Pages：<https://wen5019.github.io/ultimate-tictactoe/>

## 遊戲規則

大棋盤由 3×3 間寢室構成，每間寢室內都有一個 3×3 小井字棋。X 是枕頭，O 是甜甜圈。

1. X 先下。每次選一間寢室裡的一格。
2. 你下在小棋盤的哪一格，對手下一步就必須下在大棋盤上相同位置編號的寢室。
3. 若指定寢室已有人獲勝或已下滿，對手可選任何尚未結束的寢室。
4. 小棋盤連成三格即可贏得該寢室；大棋盤上三間寢室連線即獲勝。
5. 所有寢室都結束而大棋盤無人連線時，結果為和局。

## 操作模式

- **同一台練習**：兩位玩家在同一畫面輪流操作。
- **開房／加入**：開房方分享四碼房間代碼或邀請連結；對手加入後，雙方以 WebRTC DataChannel 直接交換遊戲訊息。
- **再來一局**：兩邊都按下按鈕後才重開，先手在每局輪流換邊。

## 架構

| 檔案 | 負責內容 |
| --- | --- |
| `index.html` | 首頁、房間操作、棋盤與 PeerJS 1.5.5 CDN 載入。 |
| `style.css` | 首頁、棋盤、棋子、連線狀態與手機版版面。 |
| `ui.js` | 畫面更新、按鈕互動、模式切換；加入方只把落子請求交給裁判，並顯示裁判回傳的狀態。 |
| `game.js` | 純遊戲規則：建立狀態、檢查落子、套用落子與判定勝負／和局。線上模式只由開房方動態載入。 |
| `net.js` | PeerJS 配對、JSON 訊息傳送、心跳、離線偵測、等待配對時重連與除錯記錄。 |
| `package.json` | 設定 JavaScript 使用 ES modules；不需安裝套件或建置步驟。 |
| `README.md` | 遊戲規則、程式架構與網路訊息格式。 |

### 開房方當裁判

房主用 `jit1151-05-` 加上四碼房間代碼作為 PeerJS ID；代碼字元不包含 `0`、`O`、`1`、`I`。若 PeerJS 回報 `unavailable-id`，房主會自動產生新代碼。

PeerJS 伺服器只協助雙方找到彼此與交換連線資訊。DataChannel 建立後，遊戲訊息直接在兩個瀏覽器間傳送。開房方是唯一執行 `game.js` 的線上玩家：

1. 加入方送出 `move` 請求，不先改自己的棋盤。
2. 開房方把請求交給 `game.js` 檢查。合法時套用落子並廣播完整 `state`；不合法時回傳 `reject` 和中文原因。
3. 加入方只採用開房方送來的 `state`，並以其中的 `nextBoard` 標亮下一間寢室。

雙方每兩秒互送 `ping`／`pong`；超過六秒沒有收到訊息、收到 `bye` 或 DataChannel 關閉時，畫面顯示「對手已離線」。PeerJS 配對伺服器中斷時，已建立的 DataChannel 對戰會繼續；尚在等待配對時會嘗試重新連線。

## 訊息格式

下表是程式實際使用的 JSON 訊息。`at` 是時間戳記毫秒值。`state` 是裁判產生的完整遊戲狀態；狀態結構例子在表格後方。

| `type` | 方向 | 其他欄位 | JSON 例子 |
| --- | --- | --- | --- |
| `hello` | 雙方互送 | `nickname`：暱稱，最多 20 字 | `{"type":"hello","nickname":"玩家"}` |
| `move` | 加入方 → 開房方 | `boardIndex`、`cellIndex`：0–8 的索引 | `{"type":"move","boardIndex":4,"cellIndex":2}` |
| `state` | 開房方 → 加入方 | `state`：裁判算出的完整遊戲狀態 | 見下方狀態例子 |
| `reject` | 開房方 → 加入方 | `reason`：中文拒絕原因 | `{"type":"reject","reason":"這一步要下在第 5 間寢室。"}` |
| `restart` | 加入方 → 開房方 | `vote`：加入方送 `true` | `{"type":"restart","vote":true}` |
| `restart` | 開房方 → 加入方 | `hostVote`、`guestVote`：兩邊目前的同意狀態 | `{"type":"restart","hostVote":true,"guestVote":false}` |
| `ping` | 雙方互送 | `at`：送出時間 | `{"type":"ping","at":1766476800000}` |
| `pong` | 收到 `ping` 的一方 → 對方 | `at`：原 ping 的時間 | `{"type":"pong","at":1766476800000}` |
| `bye` | 關閉分頁的一方 → 對方 | 無 | `{"type":"bye"}` |

新局的 `state` 範例：

```json
{
  "type": "state",
  "state": {
    "boards": [
      [null, null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null, null]
    ],
    "smallWinners": [null, null, null, null, null, null, null, null, null],
    "smallResults": [null, null, null, null, null, null, null, null, null],
    "nextBoard": null,
    "currentPlayer": "X",
    "firstPlayer": "X",
    "outcome": null,
    "moves": 0
  }
}
```

線上訊息只包含暱稱和遊戲資料，不包含網頁署名中的學號或姓名。

## 本機執行

請以本機 HTTP 網址或 HTTPS 開啟，不要直接雙擊 `index.html`。PeerJS 需要網路連線；部分校園、公司或行動網路可能會限制瀏覽器之間的直接連線。

## 授權

本專案尚未指定開源授權條款。
