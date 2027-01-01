# たわわエンジン / Tawawa Engine

[**デモを開く（GitHub Pages）**](https://cartelet0423.github.io/Tawawa_Engine/)

乳房の解剖学的な支持構造を参考にした、ブラウザ上で動作するリアルタイム軟組織物理シミュレーターです。

[OpenOPPAI](https://openoppai.com/) に着想を得た独立プロジェクトであり、OpenOPPAI公式実装ではありません。

[English](README.md) · [実装構成](docs/ARCHITECTURE.md) · [ライセンス・素材情報](docs/LICENSING.md)

## 主な機能

- 乳腺を模した内部質点、乳管・クーパー靱帯、皮膚の力学的相互作用
- 脂肪量・組織の硬さ、靱帯の緩み・段階的な破断の調整
- 立位・仰向け・うつ伏せ・横向き・無重力、動作プリセットと端末加速度入力
- DQS/LBSハイブリッド肩リグ、肩・上腕姿勢と乳房の支持位置の連動、腕との接触
- 左右乳房の接触、局所的な自己交差補正、直接ドラッグによる外力、空間固定のガラス板、太さ・向き・摩擦を調整できる棒との接触
- 衣服の支持・寄せ効果、体表面に追従する衣服表示、透視・格子・ワイヤー表示

## 実行方法

`index.html` をWebGL対応ブラウザで開くか、リポジトリのルートで以下を実行して `http://localhost:8000/` を開いてください。

```sh
python3 -m http.server 8000
```

Three.js r128をCDNから読み込むため、その取得にはインターネット接続が必要です。端末のモーションセンサーにはHTTPSまたはlocalhost、端末・ブラウザの対応、権限許可が必要な場合があります。UIは日英対応で、初期設定の「自動」はブラウザの優先言語に従います（対応言語がない場合は英語）。「表示」→「言語」で手動切り替えができ、ブラウザの保存機能が利用可能なら次回も設定を保持します。

端末の揺動加速度は実時間基準の2段ローパス（合成遮断周波数4 Hz）、重力方向は別の1 Hzローパスで平滑化します。

## 開発方法

`src/` に物理演算・リグ・描画・入力・UI、`assets/` にメッシュおよび事前計算データを配置しています。ルートの `index.html` はGitHub Pages向けの生成物です。

```sh
python3 scripts/build.py          # HTML生成
python3 scripts/build.py --check  # ソースと生成物の一致確認
node tests/physics.test.cjs       # 物理演算の簡易テスト
node tests/sensors.test.cjs
node tests/i18n.test.cjs          # 言語切り替えのテスト
```

ソースを編集し、HTMLを再生成して両方をコミットしてください。詳細は[実装構成](docs/ARCHITECTURE.md)を参照してください。

## 物理モデルと制約

粗い表面メッシュ、内部質点、ばねと位置拘束を組み合わせたモデルです。描画には別の高解像度メッシュを用います。体積FEMではありません。経験的な復元力・減衰、近似的な衝突判定、左右それぞれの全体体積拘束を使用しており、局所体積保存や乳腺内部の変形を厳密に計算するものではありません。HUDの体積は基準値に計算上の体積変化を加えた表示です。実測による妥当性検証は未実施であり、医療用途のモデルではありません。

## コントリビューションとライセンス

Issue・Pull Requestによる改善を歓迎します。変更の目的と再現手順を記載し、必要に応じてテストを追加してください。

### 素材クレジット

人体メッシュは [HyeonE](https://sketchfab.com/shindh0021) 氏の [basemash_female_facetypeC](https://sketchfab.com/3d-models/basemash-female-facetypec-1d2ccc938e2445098d4077130d7ef8d3)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）を改変して使用しています。胴体部分の抽出、物理演算・描画用メッシュへの加工、リグの追加を行っています。

ソフトウェアは [MITライセンス](LICENSE) で公開します。改変人体メッシュおよびその派生メッシュデータは CC BY 4.0 の対象です。詳細は[ライセンス・素材情報](docs/LICENSING.md)を参照してください。
