# Emoji Sheet

複数の画像から、VRChat対応の1024 × 1024pxアニメーション絵文字シートとDiscord用GIFを作るWebツールです。

- 1〜64枚のPNG／JPEG／WebPを読み込み
- ドラッグまたは矢印ボタンで並べ替え
- contain／cover配置と余白の調整
- FPS、ループ／往復のプレビュー
- フレーム数に応じて1 × 1、2 × 2、4 × 4、8 × 8を自動選択
- iPhone／iPadでは共有シート、PCでは通常ダウンロードで保存
- 透過PNGをブラウザ内で生成
- Discord向け128 × 128pxアニメーションGIFを生成
- 256KB未満になるよう色数・フレーム数・描画精度を自動調整
- 画像はサーバーへ送信しない

GIF生成にはMITライセンスの [`gifenc`](https://github.com/mattdesl/gifenc) を使用しています。ライセンス全文は `public/licenses/gifenc-MIT.txt` に収録しています。

## ローカル確認

```bash
npm install
npm run dev
```

## 検証とビルド

```bash
npm run check
```

静的出力は `out/` に生成されます。公開先は `https://tools.iruagaru.com/emoji-sheet/` です。
