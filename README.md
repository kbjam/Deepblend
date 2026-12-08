# Scanly

ブラウザ内で動作する日本語バーコードリーダー。カメラと画像アップロード（ドロップも可）から、JAN/EAN、UPC、Code 128、Code 39、ITF、QR、Data Matrix 等を読み取れます。

## 起動

```sh
npm install
npm run dev
```

ポート3000で起動します。カメラの利用にはHTTPSまたはlocalhostと、カメラ使用許可が必要です。スマートフォンから利用する場合はHTTPSでホストしてください。

## 機能

- 「スキャンする」を押すたびに1件だけ読み取り、自動停止（10秒で読み取れない場合も停止）。キャンセル・カメラ切り替え・読み取り音に対応
- 最大20MBの画像を端末内で一時的に解析。処理後に画像への参照と一時URLを解放し、プレビュー・画像ファイルを保存しません
- コードのコピー、履歴検索・形式フィルター・個別削除・全件削除
- 読み取ったコード・フォーマット・読み取り日時のみをCSVエクスポート（表計算での数式実行を防ぐエスケープ付き）
- 履歴はlocalStorageに最大200件保存。ブラウザのデータ削除で消えます
- 画像・映像・コードを外部サーバーに送信しません

## 検証

```sh
npm run build
npx playwright test
```

テストは `/usr/bin/chromium` を利用します。必要に応じて `playwright.config.js` のパスを変更してください。

## GitHub Pages で公開

`npm run build:pages` で `docs/` に公開用ファイルを生成します。ソースを変更したらこのコマンドを実行し、`docs/` も一緒にコミットしてください。
GitHub の Settings → Pages で、Deploy from a branch / main / docs を選びます。iPhone の Safari から公開URLを開き、カメラへのアクセスを許可してください。
