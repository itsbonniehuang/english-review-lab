# 題庫更新指引（給 Claude Code）

使用者說「幫我加入最新下載的錯題照片」或類似的話時，照這份指引做。目標：加入新錯題，同時不讓學生過去的學習紀錄失效。

## 0. 不可違反的規則

- **只讀取**原始照片，不修改、不刪除、不搬移 Downloads 裡的檔案。
- 只處理英文教材照片。看起來不是教材的照片（個人照片、截圖、文件）不要打開；不確定時先列出檔名請使用者確認。若誤開了非教材照片，不轉錄任何內容，並刪除複本。
- 不捏造照片中不存在的題目、選項或答案。
- 不確定的題目一律標記 `status: "pending"`，不進正式題庫，並列入待老師確認清單。
- **題目 ID 永遠不變**：不重新編號、不刪除、不重複使用。新題接續最大編號（目前原題到 orig-0084）。`scripts/id-registry.json` 記錄所有發布過的 ID，`validate-data.mjs` 會擋下遺失的 ID。
- 公開檔案（`content/`、`data/`、程式碼）不得出現：學生姓名、學校、班級座號、聯絡方式、照片、學生手寫答案、老師私人批改、本機路徑。
- 學生紙本原答案只寫進 `data/private-original-answers.json`，老師批改註記只寫進 `private/original-notes.json`（兩者都在 .gitignore 裡）。`content/` 會公開，不可以放 teacherNote、studentAnswer 等私人欄位。
- 使用臺灣繁體中文，寫「臺灣」不寫「台灣」，避免中國大陸用語；語氣鼓勵、不責備。
- 部署前先讓使用者確認新增內容與隱私檢查結果。

## 1. 找出新照片

1. 依修改時間列出 Downloads 中的圖片（JPG、JPEG、PNG、HEIC、WEBP）。
2. 比對 `private/photos/` 已處理的照片，只處理新的。
3. 把新照片複製到 `private/photos/`，接續編號（p52.jpg…）。

## 2. 逐題轉錄

在 `private/transcription-notes.md` 新增段落，格式沿用既有內容：

```
## p52 第九回 一、字彙 Q1-15
- Q3 <完整題目> (A) … (B) … (C) … (D) … | student B, red C -> W
```

狀態：`W` 確定答錯、`R` 答對、`?` 需要老師確認（模糊、裁切、未批改、答案有爭議、缺上下文）。閱讀與克漏字要轉錄完整文章。

## 3. 去重

比對既有 `content/originals/*.json` 的 stem 與選項。同一題重拍只留一份；相同觀念但不同題目不算重複。

## 4. 觀念

`content/concepts.json` 的觀念 ID（例如 `g-sv-agree`、`v-context`、`r-detail`）優先沿用。真的出現新觀念才新增，並同時：

- 在 `content/grammar.json` 加講義（欄位：intro、formulas、usage、forms、examples、mistakes、compare、tips、memo）。
- 在 `content/practice/` 加至少 5 題延伸題（建議 6 題：L1 mc、L2 mc、L2 mc、L3 fill、L4 mc 找錯、L5 order 或 self）。

## 5. 新增原題

新增 `content/originals/o05.json`（或接在最後一個檔案）。每題欄位：

```
id, source{paper,section,no}, ctx?, type:"mc", stem, options{A..D}, answer, shuffle,
concepts[], topics[], level(1-5), tr, full, steps[5], point{name,formula,tip},
opts{每個選項}, err{每個錯誤選項}, vocab[[word,pos,zh,inContext]], memo, hints[3]
```

- 閱讀與克漏字文章放 `content/contexts.json`，題目用 `ctx` 指向它；克漏字空格寫成 `__31__`。
- `err` 用推測語氣（「可能是因為…」），不要斷言學生的想法。
- 提示不可以直接說出答案。
- 解析提到選項字母（「答案是 C」）時，建置會自動保持選項順序；`err` 裡的「如果你選 A」會自動換成畫面上的字母。
- 依賴選項順序的題目（以上皆是等）設 `shuffle: false`。

## 6. 延伸題

每個新原題的觀念都要確認延伸題至少 5 題。延伸題要換句子、情境、單字和切入角度，不能只換人名；單選題只能有一個合理答案；每題都有完整解析。ID 格式 `prac-<觀念>-NN`，接續編號。

## 7. 字典

```powershell
node scripts/build-data.mjs
```

`scripts/missing-words.json` 會列出還沒有字典資料的字形。為每個字準備一行 TSV：

```
字形<TAB>原形<TAB>詞性<TAB>中文意思<TAB>字形說明<TAB>英文例句<TAB>例句翻譯
```

然後執行 `node scripts/merge-dictionary.mjs new-words.tsv`。合併只補缺少的資料，不會覆蓋手動修改過的詞條。字典例句裡的新字也要補，重複到 `missing-words.json` 為空。IPA 只在確定正確時才加入 `ipa` 欄位。

## 8. 驗證

```powershell
node scripts/build-data.mjs
node scripts/validate-data.mjs
npx playwright test
```

`validate-data.mjs` 必須顯示 `All checks passed.`。另外人工抽查：英文文法、拼字、中文翻譯、答案合理性、干擾選項、解析與答案一致、沒有兩個合理答案。

## 9. 更新私人資料

- 更新 `private/recognition-report.md`：照片數、題數、各分類數、待確認清單、弱點分析。
- 學生紙本答案加到 `data/private-original-answers.json`（`{"orig-0085":{"answer":"B"}}`）。

## 10. 發布

1. `git status`、`git diff --cached --stat`，確認沒有 `private/`、`data/private-*`、照片或本機路徑。
2. 把新增題目摘要和待老師確認清單給使用者確認。
3. 確認後 commit、push 到 `main`，GitHub Pages 會自動部署。
4. 部署完成後實際開啟公開網址，抽測新題目。
