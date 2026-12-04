# chill

動くドット絵の、チルな場面を眺めるための小さな Web サイトです。最初の場面は「雨の降る窓辺」です。

- 雨、窓ガラスの水滴、マグの湯気、植物の葉、遠くの窓明かりが動きます
- ランプをクリックすると引き紐が引かれて揺れ、点灯・消灯します
- マグをクリックすると湯気が立ちます
- 窓ガラスをクリックすると、その位置に水滴が生まれて流れ落ちます
- 右下のスピーカーをクリックすると、雨音が鳴ります（もう一度クリックで消えます）

画面は内部解像度 320×180 で、ウィンドウに収まる最大の整数倍に拡大して表示します。色は 17 色のパレットだけを使います。画像はすべて `tools/scene.py` がコードから生成し、音は Web Audio API でその場で合成しています。外部の画像・音源・フォントは使っていません。

## セットアップ

Node.js 22 以上が必要です。

```bash
npm ci
npm run dev        # 開発サーバー（http://localhost:5173/）
npm run build      # 型チェックしてから dist/ にビルド
npm run preview    # ビルド結果を確認（http://localhost:4173/chill/）
```

## 素材を再生成する

静的なレイヤー（PNG）と `scene.json` は `tools/scene.py` から書き出します。Python 3 と Pillow が必要です。

```bash
python3 tools/scene.py export    # public/assets/scenes/rainy-window/ に書き出す
python3 tools/scene.py preview   # 元の静止画と GIF を tools/out/ に書き出す（見た目の確認用）
```

書き出した PNG と `scene.json` はリポジトリに含めます（CI では Python を使わないため）。`scene.py` の絵を変えたら、`export` してから一緒にコミットしてください。

## 音について

雨音は録音ではなく、ノイズを加工して作っています。

- **ベース音**：ブラウンノイズの低い「ゴー」、ピンクノイズの「ザー」、高い「シャー」に、ごく短いプチッという音をランダムに散らした「パラパラ」を加えた 4 層を重ね、強さをゆっくり揺らして、窓ガラス越しのようにこもらせています
- **ガラスに当たる音**：短いノイズの「チッ」と、音程が少し上がる「ポツ」を、ランダムな間隔で鳴らしています

ブラウザはユーザーの操作なしに音を出せないので、最初は無音です。スピーカーで音をオンにしたときに初めて `AudioContext` を作ります。オン・オフは 0.5 秒かけてフェードし、タブが隠れている間は止めます。

音の設定値（音量や回数など）は `src/scenes/rainy-window/index.ts` にあります。

## 場面を追加する

場面は「素材」と「定義」の 2 つでできています。エンジン（`src/engine/`）を変える必要はありません。

1. **素材を用意する**：`public/assets/scenes/<場面のid>/` に、次のものを置きます
   - レイヤーの PNG（320×180）。使えるのはパレットの色と、完全な透明・完全な不透明だけです。守っていないと、読み込み時にエラーになります
   - `scene.json`。必須の項目は `size`、`palette`、`background`（余白の色のパレット番号）、`rects`（名前付きの矩形）、`points`（名前付きの点）です。場面ごとの項目を足すのは自由です
2. **定義を書く**：`src/scenes/<場面のid>/index.ts` に `SceneDefinition` を書きます。`setup(meta)` で次のものを返します
   - `layers`：奥から順に並べた描画リスト。画像（`image`）、2 枚を切り替える画像（`toggle`）、動くもの（`effect`）が使えます
   - `hotspots`：クリックできる矩形と、クリックしたときの処理
   - `sounds`（なくてもよい）：場面全体の音量、鳴らす音の一覧、スピーカーの位置と色。省くと無音の場面になり、スピーカーも出ません
3. **登録する**：`src/scenes/index.ts` の一覧に追加します。今は一覧の先頭の場面が表示されます

動くものは `src/effects/` にある部品（雨、水滴、湯気、葉の揺れ、窓明かり、ランプの引き紐）を、音は `src/sounds/` にある部品（雨のベース音、ガラスに当たる音）を、それぞれ設定値を渡して作ります。例は `src/scenes/rainy-window/index.ts` を見てください。

## ディレクトリ構成

```
tools/scene.py              場面の絵を描くスクリプト（素材の書き出し）
public/assets/scenes/       場面ごとの素材（PNG と scene.json）
src/engine/                 ループ、拡大表示、入力、レイヤーの合成、音の出力など、場面に依存しない部分
src/effects/                場面で使い回せる、動くものの部品
src/sounds/                 場面で使い回せる、音の部品
src/scenes/                 場面の定義
.github/workflows/          GitHub Pages へのデプロイ
```

## デプロイ（GitHub Pages）

`main` に push すると、GitHub Actions がビルドして GitHub Pages に公開します。最初に一度だけ、GitHub のリポジトリで **Settings → Pages → Build and deployment → Source** を「GitHub Actions」にしてください。

公開先のパス（Vite の `base`）は、ワークフローがリポジトリ名から自動で設定します。
