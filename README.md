# English Review Lab｜我的英文錯題實驗室

以學生真實錯題為基礎的英文學習網站：

**原始錯題 → 重新作答 → 理解錯誤原因 → 學習文法與單字 → 練習全新題目 → 間隔複習 → 真正掌握觀念**

網站：https://itsbonniehuang.github.io/english-review-lab/

純靜態網站（HTML、CSS、原生 JavaScript ES Modules、JSON），可以直接部署到 GitHub Pages。不需要後端、不呼叫任何 AI API、沒有追蹤工具。學習紀錄只存在使用者的瀏覽器（localStorage）。

## 功能

| 頁面 | 內容 |
|---|---|
| 首頁 Dashboard | 學習總覽、今日推薦（依真實紀錄）、快速開始、觀念掌握度 |
| 原題重練 | 依全部、觀念、單字主題、考卷、尚未練習、再次答錯、尚未掌握、收藏篩選；5／10／20／全部題 |
| 觀念延伸 | 每個觀念 6 題（Level 1–5），可指定觀念、混合、弱點優先、依難度、隨機 |
| 觀念知識庫 | 23 個觀念的專屬講義：公式、使用時機、例句、常見錯誤、比較表、記憶技巧、相關原題 |
| 個人單字本 | 收藏單字、熟悉程度、英選中／中選英／拼寫／翻卡／例句填空 |
| 弱點特訓 | 多因素掌握度判定、間隔複習（1／3／7／14 天）、快速複習 |
| 學習紀錄 | 歷次正確率、七天紀錄、原題與延伸題比較、複製摘要、匯出報告、匯出／匯入／清除紀錄、門檻設定 |

每一題都有：題目翻譯、完整句子、五步解題思路、文法重點、每個選項的解析、依所選答案的錯誤原因、單字表、一句話記憶重點、三層提示。全站英文單字都可以點擊查詢（本機靜態字典）。

## 專案結構

```
english-review-lab/
├── index.html
├── css/            main.css、components.css、responsive.css
├── js/             app.js（入口）、router.js、quiz.js、dictionary.js、pages.js、lab.js、
│                   vocab.js、progress.js、review.js、storage.js、data.js、text.js、ui.js
├── content/        ← 可編輯的題庫原始檔
│   ├── originals/  原始錯題 o01.json…（orig-0001…）
│   ├── practice/   延伸題 grammar.json、vocabulary.json、reading.json（prac-<觀念>-01…）
│   ├── concepts.json   觀念清單
│   ├── grammar.json    觀念知識庫講義內容
│   ├── contexts.json   閱讀文章、克漏字文章、表格、地圖
│   └── dictionary.json 單字字典（words、forms、phrases）
├── data/           ← 網站實際讀取的檔案（由 build-data.mjs 產生，不要手動改）
├── scripts/
│   ├── build-data.mjs       content/ → data/，移除私人欄位、排除待確認題目
│   ├── merge-dictionary.mjs 把新的字典資料（TSV）併入 content/dictionary.json
│   ├── validate-data.mjs    題庫與字典完整性檢查
│   └── id-registry.json     所有發布過的題目 ID（不可刪除）
├── tests/          Playwright 端對端測試
├── private/        ← 本機私人資料（照片、轉錄、辨識報告），已列入 .gitignore
├── CONTENT_UPDATE_GUIDE.md  給 Claude Code 的題庫更新規則
└── README.md
```

## 本機預覽

```powershell
node scripts/build-data.mjs
node scripts/validate-data.mjs
node scripts/serve.mjs 8000
```

然後打開 `http://127.0.0.1:8000/english-review-lab/`（和 GitHub Pages 相同的子路徑）。直接用檔案總管打開 `index.html` 無法載入題庫，必須透過網址開啟。

## 測試

```powershell
npx playwright test
```

測試會啟動本機伺服器，並以 `/english-review-lab/` 子路徑模擬 GitHub Pages，涵蓋 375、390、768、1440 px 四種寬度。

部署後對線上網站跑同一組測試：`npx playwright test -c playwright.live.config.js`

## 更新題庫（新增錯題照片）

完整規則在 [CONTENT_UPDATE_GUIDE.md](CONTENT_UPDATE_GUIDE.md)。下次只要對 Claude Code 說：

> 幫我加入最新下載的錯題照片

流程摘要：

1. 讀取 Downloads 裡新的照片（只讀不改），複本放到 `private/photos/`。
2. 逐題轉錄到 `private/transcription-notes.md`，分成：確定錯題、待老師確認、答對、無法辨識。
3. 與現有題庫比對，避免重複。
4. 沿用既有觀念 ID，或新增觀念（同時補講義和至少 5 題延伸題）。
5. 新題目使用**接續的新 ID**（例如 orig-0085），絕不重新編號或刪除舊 ID。
6. 寫完整解析、延伸題。
7. 執行 `node scripts/build-data.mjs`，把 `scripts/missing-words.json` 列出的新字補進字典（`merge-dictionary.mjs`）。
8. `node scripts/validate-data.mjs` 必須全部通過，再跑 `npx playwright test`。
9. 檢查 `git status` / `git diff --cached`，確認沒有私人資料後再 push，GitHub Pages 會自動更新。

## 隱私與資料

- 不會上傳：原始照片、學生手寫答案、老師批改紀錄、辨識報告、本機路徑、學生姓名或學校。
- `data/private-original-answers.json`（學生紙本原答案）只在本機私人版使用，已列入 `.gitignore`。公開網站載入時找不到這個檔案，「紙本原答案」區塊就不會顯示，主控台出現一筆 404 是正常的。
- 學習紀錄存在瀏覽器 localStorage，不會傳送到任何伺服器。換裝置或清除瀏覽器資料，紀錄可能消失，請用「匯出學習紀錄」備份。
- 網站是公開網址，沒有登入機制；不要把需要保密的內容放進 `content/`。

## 內容來源

原始題目來自老師提供的公開練習教材；解析、延伸題、觀念講義與字典內容由 AI 協助撰寫，並經過結構檢查與逐題審閱。
