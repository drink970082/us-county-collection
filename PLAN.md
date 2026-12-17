# US Map Collection: 驗證與開發計畫

日期: 2026-12-16
狀態: 階段 0 完成, county 通過, Interstate 里程在門檻邊緣 (`phase0/RESULTS.md`). 階段 1-3 的 county 部分已完成 (已公開上線), Interstate 主線已完成, 標為實驗功能 (已公開上線).

## 定位

免費開源的純靜態網站. 匯入 Google Timeline, 播放軌跡時 county 逐一亮起,
Interstate 里程跟著累加, 最後輸出圖卡或影片.

- 不營利, 沒有後端, 沒有帳號.
- 位置資料不離開瀏覽器.
- 參考對象: [Timeline Visualizer](https://github.com/mahlernim/google-timeline-visualizer)
  (MIT, 保留授權聲明即可借用程式碼).
- 差異: 它做軌跡動畫影片, 這裡做 county 和 Interstate 的收集統計.

## 一, 驗證計畫

要回答的問題: Timeline 的資料夠不夠密, 能不能算出可信的 county 和 Interstate?

### 1. 先寫標準答案, 再跑程式

避免看到結果才改口.

- 選 3-5 趟記得路線的 road trip, 要有新有舊, 至少一趟走 I-40.
- 每趟寫下: 日期, 走哪條路, 從哪個 exit 到哪個 exit.
- 用 Google Maps 重建路線, 列出經過的 county 和里程.
- 另選一趟飛行, 和一趟走 Interstate 旁平行道路的路程, 專門測誤判.

### 2. 看資料品質

- 每年的點數.
- 開車時相鄰兩點的距離 (中位數和 P90).
- 交通方式標籤的覆蓋率.

### 3. 比較三種算法

| 算法 | 做法 |
|---|---|
| A. 只算點 | 點落在哪個 county 就算哪個 |
| B. 直線連點 | 相鄰兩點連線, 經過的都算 |
| C. 沿公路補點 | 前後兩點都在同一條 Interstate 上, 就沿公路走, 否則用 B |

預期 C 最好: 不需要路由伺服器, county 和里程也能一起變準.

County 分兩級:

- 確定: 有可信的定位點落在裡面.
- 推測: 只靠兩點之間的連線或補點推出來.

### 4. 通過標準

門檻是初步建議, 可以調整, 但要在跑程式之前定案.

| 指標 | 通過 |
|---|---|
| 「確定」的 county | 誤報 0-1 個 |
| 「確定」+「推測」合計 | 抓到 95% 以上 |
| I-40 里程誤差 | 10% 以內 |
| 飛行經過的 county | 0 個 |
| 平行道路 | 不算成 Interstate |

### 5. 依結果決定

- 全過: 進入開發.
- 只有 county 過: 先上 county 版, Interstate 標為實驗功能.
- 只有舊資料不過: 照做, 舊年份標「推測」.
- 都不過: 試 Valhalla map matching, 還是不行就停.

## 二, 開發計畫

技術: TypeScript + Vite, MapLibre, Web Worker 負責解析和計算, 部署到 GitHub Pages.

| 階段 | 內容 | 完成標準 |
|---|---|---|
| 0. 驗證 | Python 腳本 + HTML 地圖 | 通過上面的標準 |
| 1. 參考資料 | County 邊界, Interstate 合併成單一中心線 | 各條全長和官方里程相差 2% 內 |
| 2. 計算核心 | Android / iOS / 舊 Records.json 解析, 去雜訊, 排除飛行, 算法 C | 結果和 Python 版一致 |
| 3. 網站 MVP | 拖入檔案, county 地圖, 各州 %, 各條 Interstate 里程 | 100 MB 檔案不卡頁面, 手機能用 |
| 4. 動畫與分享 | 播放軌跡, county 亮起, PNG 圖卡, 之後再做 MP4 | 成品不露出住家位置 |
| 5. 公開 | 匯出教學, 範例資料, 開源, 發 Threads | 沒有 Timeline 的人也能試玩 |

- 階段 0 會先做一份 I-40 和 county 的簡易參考資料, 階段 1 再擴充到全部 Interstate.
- 階段 3 結束就可以先給朋友試用.
- PNG 先於 MP4, 因為瀏覽器影片編碼的相容性問題比較多.

### 進度 (2026-12-16)

順序改為 county 優先, 全部 Interstate 的中心線延後, 先不擋 county 版.

| 項目 | 狀態 |
|---|---|
| County 邊界, 3,144 個 (`npm run build:counties`) | 完成. 計算用含水域, 顯示用沿海岸線裁切 |
| Android 解析 | 完成, 用真實檔案驗證 |
| iOS 解析 | 已寫, 只用虛構資料測過, 需要一份真實檔案 |
| 舊 Records.json 解析 | 未開始, 目前會顯示不支援 |
| 排除飛行和 GPS 飄移 | 完成 (飛行標籤 + 速度) |
| County 計算 | 完成, 和 Python 版的 county 清單一致 (過濾飄移前) |
| 網站: 拖入檔案, county 地圖, 各州 % (`npm run dev`) | 完成, 已公開上線. 手機只用模擬尺寸測過 |
| 每個 county 去過幾天, 地圖依天數分 5 級顏色 | 完成, 已公開上線 |
| 範例資料, 虛構行程 (`npm run build:sample`) | 完成, 已公開上線 |
| PNG 分享圖卡, 1080x1080 | 完成, 已公開上線 |
| Interstate 1-2 位數主線: 中心線 (`npm run build:interstates`), C2 移植, 各條里程 | 完成, 已公開上線. 三趟 road trip 合計 -10.8%, 和 Python 版 (-10.5%) 相近 |
| 年度回顧: 每年的新 county, 去過的 county 數, Interstate 里程 | 完成, 已公開上線 |
| Interstate 3 位數環線和支線 | 未開始 |

- 不提供手動修正, 結果只看 Timeline 檔.
- 轉機機場的 county 算去過.
- 網站只在瀏覽器存 county 清單, 首次到訪日期和天數, 不存座標. CSP 限制頁面只能連自己的網域.
- Connecticut 採用 Census 2025 的 9 個 planning region.
- 計算用邊界簡化到 10 公尺. 40 公尺時會誤報一個 county.

### 先不做

帳號, 排行榜, 即時 GPS, 原生 app, H3 探索率, US Routes, 美國以外地區.
Travel Mapping `.list` 匯出放到公開之後.

## 三, 資料來源與注意事項

| 用途 | 來源 | 注意 |
|---|---|---|
| County 邊界 | [us-atlas](https://github.com/topojson/us-atlas) 或 Census TIGER | Connecticut 已從 8 個 county 改成 9 個 planning region, 要確認版本 |
| Interstate 路線 | Census TIGER primary roads | 雙向車道要合併, 否則里程會重複 |
| 公路分段 (備選) | [TravelMapping/HighwayData](https://github.com/TravelMapping/HighwayData) | GitHub 沒標授權, 座標源自 OSM, 使用前要先問 |
| 匯出格式 | [Dawarich 的欄位解析](https://dawarich.app/blog/whats-inside-your-google-timeline-export/) | 歷年有多種格式, 座標寫法也不同 |

- Dawarich 是 AGPL, google-maps-timeline-viewer 是 GPL. 可以參考, 不要直接抄程式碼.
- Timeline 檔含有住家和公司位置. 建立 git repo 時, 先把它和 `trips.md` 加進 `.gitignore`.

## 四, 開始階段 0 之前需要

- [ ] 從手機匯出 Timeline, 放進這個資料夾.
  - Android: 設定 -> 位置 -> 定位服務 -> 時間軸 -> 匯出時間軸資料
  - iPhone: Google Maps -> 個人資料相片 -> 設定 -> 個人內容 -> 匯出時間軸資料
- [ ] 寫一份 `trips.md`, 列出 3-5 趟 road trip, 一趟飛行, 一趟平行道路的日期和路線.
- [ ] 確認通過標準的門檻.
