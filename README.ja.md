<div align="center">

# 🧞 AppGenie · App 願いの泉（App 许愿池）

**これまでは、PCの前でAIにお願いしてミニツールを作るしかありませんでした。**  
**AppGenie を一度デプロイすれば、いつでもスマホからAIにお願いするだけで、数分後には自分だけのアプリやミニゲームがスマホ＆PCの両方でそのまま使えます！**

[简体中文](./README.md) · [English](./README.en.md) · **日本語**

[![Version](https://img.shields.io/badge/version-v1.2.0-6366F1?style=flat-square)](https://github.com/Peteren/AppGenie)
[![License: MIT](https://img.shields.io/badge/license-MIT-2E8B57?style=flat-square)](./LICENSE)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?style=flat-square)](https://www.python.org/)
[![React](https://img.shields.io/badge/React-19%20%2B%20Vite-61DAFB?style=flat-square)](https://react.dev/)

<br />

![AppGenie Hero Banner](./docs/images/hero-banner.jpg)

</div>

> **💬 作者からのちょっとした本音メモ**
> - **コードについて**：実はこのツール自体も、私がAIに「こんなの作って！」とお願いして作り上げたものです。不具合が出たら自分でテストしてAIに直してもらっていますが、**コード自体は一行も読んでいません** 😅 もし興味を持っていただけたら、ぜひデプロイしてご自身のAIと相談しながらカスタマイズしてみてください！
> - **ちなみに**：このGitHubリポジトリの作成、READMEの執筆、コミット＆プッシュまで全部AIがやってくれました 😂
> - **言語対応について**：現在のUIは**中国語のみ**となっています。今週のAI利用枠を使い切ってしまったため😅、次回のアップデートで多言語UI（日本語 / English / 中国語）を追加する予定です！

---

## ✨ なぜ AppGenie を作ったのか？

AIでちょっとした便利ツールやミニゲームを作るとき、こんな悩みがありました：
- **PCの前でしか作れない**：外出中に「家計簿」「ポモドーロタイマー」「2048ゲーム」が欲しくなっても、家に帰るまで作れない。
- **スマホで使いにくい**：ツールごとにポート番号がバラバラで、スマホ表示が崩れたり、LANやHTTPS設定が面倒。
- **増えると管理が大変**：小さなスクリプトが散らばって、起動・停止・改修・バージョン戻しが手間。

**AppGenie** は「個人用ミニアプリ基盤 ＋ スマホ風ウィジェットホーム画面 ＋ AI App 願いの泉」をひとつに統合しました：
1. 自宅PCに一度デプロイして常駐（Windows向け独立デスクトップアプリ＆システムトレイ常駐に対応）。
2. スマホでQRコードを読み取り、「ホーム画面に追加」すればネイティブアプリ感覚で全画面利用可能。
3. **いつでもスマホから「願いの泉」を開いて一言入力するだけ**（例：「電子木魚を作って」「2048ゲームを作って」）。自宅PCが自動で Antigravity AI を起動して開発・検証・ポート割当・ホットデプロイまで完了——**スマホでもPCでもすぐに遊べます！**

---

## 🚀 主な機能

| モジュール | 主なハイライト |
| --- | --- |
| **✨ AI App 願いの泉** | • スマホ／PCから一言でアプリ生成。**参考画像や手描きスケッチの添付**にも対応<br>• **100種類のアイデア集**を内蔵（実用ツール70種＋ミニゲーム30種）。毎回ランダムに5件表示＆ワンタップで入れ替え<br>• 完全自動パイプライン：**AI開発 → 8項目仕様チェック → 失敗時のAI自動修復 → ポート割当＆自動デプロイ**<br>• ライフサイクル管理：**追加改修（イテレーション）**、**複数バージョンのスナップショット復元**、**ワンタップAIバグ修正**、名前・テーマ色変更、ZIPエクスポート／インポート、データバックアップ＆初期化<br>• 生成待ち時間に遊べる二次元ネタ風「⚡ AI様を加速する」ボタン付き（完了時の誤タップ防止シールド搭載） |
| **📱 スマホ 4×7 マルチ画面ホーム** | • 最大 **8画面** の自由な増減、長押しによる滑らかなドラッグ＆ドロップ並べ替え、画面またぎ移動、2×2 すりガラスフォルダに対応<br>• **宣言的ウィジェット基盤**：`1×2 / 1×4 / 2×2 / 2×4` の4サイズと左上固定リサイズに対応<br>• モバイル誤ズーム防止、オフライン高速起動、ライト／ダーク2テーマ、カスタム壁紙＆すりガラスUI |
| **🖥️ PC版統合管理画面** | • 固定左サイドバー ＋ Windows ネイティブウィンドウ（`pywebview`）＋ トレイ常駐 ＋ Windows 自動起動対応<br>• 全ミニアプリの一括起動／停止／再起動、リアルタイムログ確認、フォルダ一発オープン<br>• `toolbox.json` 仕様に準拠した外部プロジェクトフォルダや `.zip` パッケージのワンクリック導入 |
| **🌐 単一ポート＆リモートHTTPS** | • **単一ポート（`:9000`）リバースプロキシ**：アプリを何個増やしてもスマホのアクセス先は1つだけ。ファイアウォール設定不要<br>• **Tailscale 固定 HTTPS の自動検出（推奨）**：ずっと変わらない専用HTTPSドメイン＆自分だけのプライベートVPN接続で、DNS待ちゼロ・スマホカメラも即利用可能<br>• ワンクリックの **Cloudflare Quick Tunnel（HTTPS）** もバックアップとして保持。公開トンネル用 **PINロック**（LAN／ローカル／Tailscaleは免除） |

---

## 🔄 仕組みと生成フロー

![AppGenie ワークフロー](./docs/images/workflow-diagram.jpg)

1. **① スマホからいつでもお願い**：願いの泉タブを開き、アイデア集から選ぶか作りたいものを入力して送信（スケッチ画像添付も可）。
2. **② 自宅PCでAIが自動開発**：PC側が専用ディレクトリとポートを用意し、Antigravity CLI（`agy`）を呼び出して FastAPI バックエンド・オフライン対応モバイルUI・ウィジェットAPIを自動生成。
3. **③ 自動チェック＆デプロイ**：構文と8項目のプラグイン仕様を自動検証（エラー時は自動でAI修復を実行）し、登録・起動してスマホへ完了通知。
4. **④ スマホ＆PCですぐに利用**：ホーム画面に新しいアイコンが即登場。そのまま開いて使えるほか、ウィジェット配置や機能追加・バージョン戻しもいつでも可能です。

---

## 🎨 すぐに試せる4つのサンプルミニアプリ

`examples/` フォルダには、**願いの泉のAIで自動生成したクリーンなサンプル4本**を同梱しています（初回起動時に自動読み込み・個人データなし・すべてウィジェット対応）：

![内蔵サンプルミニアプリ](./docs/images/examples-showcase.jpg)

| サンプルアプリ | ディレクトリ | 特徴 | デフォルトポート |
| --- | --- | --- | :---: |
| **📒 かんたん家計簿（随手记账）** | [`examples/sample-ledger`](./examples/sample-ledger) | 金額・カテゴリ・メモを素早く記録。今月の合計支出・カテゴリ割合・明細一覧とホーム画面ウィジェットに対応 | `:8805` |
| **🍅 ポモドーロタイマー（番茄钟）** | [`examples/sample-pomodoro`](./examples/sample-pomodoro) | 25分集中／5分休憩カウントダウン、オフライン Web Audio 通知音、今日の達成数＆7日間推移グラフ、ウィジェット対応 | `:8806` |
| **🪵 電子木魚（电子木鱼）** | [`examples/sample-muyu`](./examples/sample-muyu) | タップで心地よい木魚音＆「功徳 +1」が舞うストレス解消ツール。カスタム表示文言・自動タップ・累計功徳ボード付き | `:8807` |
| **💎 QQ秀シミュレーター（QQ秀模拟器）** | [`examples/qqshow-simulator`](./examples/qqshow-simulator) · [独立リポジトリ](https://github.com/Peteren/QQShow-Simulator) | 2004–2015年のクラシックQQ秀を再現。1,300+素材・紅ダイヤLV8試着・アルバム＆合成写真・名刺カード＆70種アイコン点灯（v21まで連続イテレーション） | `:8808` |

---

## 📸 実機スクリーンショット

### スマホ版（4×7 ウィジェットホーム · 願いの泉 · AI生成の電子木魚）

<table>
  <tr>
    <td align="center"><img src="./docs/images/screenshots/mobile-home.png" width="260" alt="スマホ版ホーム画面" /><br /><sub><b>スマホ版ホーム＆ウィジェット</b></sub></td>
    <td align="center"><img src="./docs/images/screenshots/mobile-wish.png" width="260" alt="スマホ版願いの泉" /><br /><sub><b>スマホ版 App 願いの泉</b></sub></td>
    <td align="center"><img src="./docs/images/screenshots/mobile-muyu.png" width="260" alt="スマホ版電子木魚" /><br /><sub><b>AI生成の電子木魚（実機画面）</b></sub></td>
  </tr>
</table>

### PC版（アプリ広場 · 願いの泉コンソール · 3つのサンプルアプリ同時実行）

| PC版アプリ広場 | PC版 App 願いの泉 |
| :---: | :---: |
| ![PC版アプリ広場](./docs/images/screenshots/pc-apps.png) | ![PC版 App 願いの泉](./docs/images/screenshots/pc-wish.png) |

<p align="center">
  <img src="./docs/images/screenshots/pc-sample.png" alt="PC版3つのサンプルミニアプリ" />
  <br />
  <sub><b>独立ウィンドウで動作する3つのサンプルアプリ（電子木魚 · ポモドーロ · かんたん家計簿）</b></sub>
</p>

---

## 🛠️ デプロイ方法

### 動作環境

- **Python 3.11+**
- **Node.js 18+**（初回フロントエンドビルド用）
- **Antigravity CLI（`agy`）** *（任意：AI願いの泉で新しいアプリを自動生成する場合のみ必要。未導入でも既存アプリの管理・実行は利用可能です）*
- **cloudflared** *（任意：外出先からリモートHTTPS接続したい場合のみ必要）*

### 方法1：ソースコードから起動（Windows / macOS / Linux）

```bash
# 1. リポジトリをクローン
git clone https://github.com/Peteren/AppGenie.git
cd AppGenie

# 2. Python 仮想環境を作成し、依存関係をインストール
python -m venv .venv
# Windows (PowerShell):
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate
pip install -r requirements.txt

# 3. フロントエンドをビルド
cd frontend
npm install
npm run build
cd ..

# 4. サーバーを起動（0.0.0.0:9000 で待ち受け）
python -m uvicorn backend.main:app --host 0.0.0.0 --port 9000
```

- **PC**：ブラウザで `http://127.0.0.1:9000` を開きます（初回起動時に3つのサンプルアプリが自動登録されます）。
- **スマホ（同一Wi-Fi）**：PC画面の「設定 → スマホ接続」からQRコードを読み取るだけ。「ホーム画面に追加」するとフルスクリーンアプリとして快適に使えます。

### 方法2：Windows 独立デスクトップアプリをビルド（トレイ常駐対応）

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\build_exe.ps1
```

完了後、`release\MyAppMG\MyAppMG.exe` をダブルクリックするだけで起動できます。

### 方法3：Tailscale で固定 HTTPS リモートアクセス（強くおすすめ ⭐）

毎回URLが変わる無料の Cloudflare 臨時トンネルとは異なり、**Tailscale** を使うと**ずっと変わらない自分専用のプライベート HTTPS ドメイン**が無料で手に入ります：

1. 自宅PCとスマホの両方に [Tailscale](https://tailscale.com/download) をインストールし、**同じアカウント**でログインします。
2. 自宅PCで一度だけ以下を実行します：
   ```bash
   tailscale serve --bg 9000
   ```
   `https://<マシン名>.<tailnet>.ts.net/` の固定HTTPS URLが発行されます。（必要であれば管理画面で HTTPS Certificates を有効化してください。）
3. スマホで Tailscale をオンにして上記URLを開くだけで、外出先からも即HTTPS接続＆カメラ利用が可能です。
4. AppGenie は `tailscale serve` を**自動検出**します（優先順位：**Tailscale HTTPS > Cloudflare トンネル > LAN HTTP**）。公開トンネル用PINは Cloudflare 公開時のみ適用され、Tailscale プライベート接続では不要です。

---

## 📚 開発者向けドキュメント

- 📖 [プラグイン開発・API仕様ガイド（v2.0・中国語）](./docs/PLUGIN_DEV_AND_API_GUIDE.md)
- 📱 [モバイルUI・ウィジェット設計ガイド（v2.0・中国語）](./docs/MOBILE_UI_SPEC.md)

---

## 🏷️ リリース履歴

### v1.2.0（最新）
- **願いの泉の大幅強化**：**思考深度（`low/medium/high/xhigh/max`）＆AIモデル選択**を追加（`--model`/`--effort` 競合修正＆高負荷タイムアウト `1500s` 拡張）、**切り詰めなしの完全ログ**表示＆`.log`ダウンロード、App Store風**更新ログ**、**週間／5時間クォータ残量バー**、**複数参考画像（最大6枚）**、**アプリ間 `@参照`**、**ウィジェット生成オン／オフ切替**、**スマートアイコン生成器**（`backend/wish_icons.py`）に対応。
- **新規／改修の2タブ分離＆プラグイン管理連携**：願いの泉を **「許愿（新規）」** と **「迭代（改修）」** タブに分離し、**プラグイン管理**カード上でも願いの泉由来アプリ（`category === 'wish'`）に全操作ボタンを表示（記録削除時も自動再リンク）。改修ごとにPC側のアプリ説明文を自動更新。
- **中断復帰＆リトライ**：VM／PC再起動で中断されたタスクでも全操作を維持し、**「利用可能として復帰」** と同一アプリでの **「前回タスクを再試行」** を追加。実行中タスクの誤操作防止ガードも実装。
- **個人利用習慣メニュー**：設定に **「個人使用習慣」** サブメニューを追加し、過去の指示履歴から共通の好みをワンクリック抽出（AI＋ローカル規則フォールバック）・手動編集・新規／改修時の自動注入オン／オフに対応。
- **アイコン調整＆強制リフレッシュ**：スマホ編集モードに **`42–72px` アイコンサイズスライダー**、更新アプリの**青い通知ドット**を追加。アイコンの1時間強キャッシュを解消（`ETag`/`no-cache`＋`icon_ver`）し、ワンタップの **「強制刷新」** ボタンを追加。名前変更時に専用アイコンが上書きされる不具合も修正（デフォルト保持・再描画時は `.png.bak` 自動バックアップ）。
- **信頼性・セキュリティ強化**：`settings.json`／`plugins.json`／`wishes.json` をアトミック書き込み化し、ZIP展開時のパストラバーサル対策とロールバック時のメタデータ同期を追加。

### v1.1.0
- サンプルアプリに **QQ秀シミュレーター** を追加（[`examples/qqshow-simulator`](./examples/qqshow-simulator)、独立リポジトリ：[Peteren/QQShow-Simulator](https://github.com/Peteren/QQShow-Simulator)）。
- **Tailscale Serve 固定HTTPSの自動検出**に対応（`Tailscale HTTPS > Cloudflare トンネル > LAN HTTP`）。
- Cloudflare トンネル診断・DoH確認・IP/PIN設定保持・手動起動デフォルト化、独立子ウィンドウのクローズ修正、全プラグイン `embed=1` プロキシ統一を反映。

### v1.0.0
- 初回オープンソース公開：AI App 願いの泉、スマホ 4×7 マルチ画面ウィジェットホーム、単一ポートプロキシ＆Cloudflare HTTPSトンネル／PINロック、Windows 独立デスクトップ版、AI生成サンプルミニアプリ3種を収録。

---

## 📄 ライセンス

[MIT License](./LICENSE) の下で公開しています。セルフホスト・改造・AIとの共同開発をぜひ自由に楽しんでください！
