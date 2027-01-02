// UI localization. Auto follows the browser's preferred language list.
// A manual override is local to this browser and does not reset simulation state.
const UI_STRINGS = {
  "density.title": {"ja": "脂肪密度（軽さ・重さ）", "en": "Fat density (light / heavy)"},
  "density.amount": {"ja": "脂肪組織の密度", "en": "Adipose tissue density"},
  "density.hint": {"ja": "人体脂肪の実測値は約920 kg/m³です。低いほど軽く小刻みに弾み、高いほど重力下垂と揺れの慣性・重みが増します。", "en": "Human adipose tissue has a typical measured density of about 920 kg/m³. Lower values produce lighter, quicker oscillations; higher values increase gravitational sag, inertia and weight."},
  "density.light": {"ja": "軽め", "en": "Light"},
  "density.normal": {"ja": "実測標準", "en": "Measured standard"},
  "density.heavy": {"ja": "重め", "en": "Heavy"},
  "gland.title": {"ja": "乳腺の重心分布（分散・先端集中）", "en": "Gland mass distribution (dispersed / tip-focused)"},
  "gland.amount": {"ja": "乳腺の先端集中度", "en": "Gland tip concentration"},
  "gland.hint": {"ja": "0%で胸壁寄りに広く分散（張り・小刻みな揺れ）、50%が標準、100%で乳頭・先端側へ強く集中（下垂と振り子揺れが増大）します。", "en": "0%: widely dispersed near the chest wall (firmer, smaller oscillations). 50%: standard. 100%: concentrated toward the nipple/tip (greater sag and pendular motion)."},
  "gland.dispersed": {"ja": "分散", "en": "Dispersed"},
  "gland.normal": {"ja": "標準", "en": "Standard"},
  "gland.focused": {"ja": "先端集中", "en": "Tip-focused"},
  "hud.volume": {
    "ja": "体積",
    "en": "Volume"
  },
  "hud.nipple": {
    "ja": "乳頭dY",
    "en": "Nipple dY"
  },
  "hud.lobe": {
    "ja": "上葉dY",
    "en": "Upper lobe dY"
  },
  "bra.short": {
    "ja": "ブラ",
    "en": "Bra"
  },
  "sensor.short": {
    "ja": "センサー",
    "en": "Sensor"
  },
  "view.xray": {
    "ja": "透視",
    "en": "X-ray"
  },
  "panel": {
    "ja": "操作",
    "en": "Controls"
  },
  "pose.stand": {
    "ja": "立位",
    "en": "Stand"
  },
  "pose.supine": {
    "ja": "仰向け",
    "en": "Supine"
  },
  "pose.prone": {
    "ja": "うつ伏せ",
    "en": "Prone"
  },
  "pose.side": {
    "ja": "横向き",
    "en": "Side"
  },
  "pose.inverted": {
    "ja": "逆さま",
    "en": "Upside down"
  },
  "tab.motion": {
    "ja": "動き",
    "en": "Motion"
  },
  "tab.breast": {
    "ja": "胸",
    "en": "Breast"
  },
  "tab.contact": {
    "ja": "接触・腕",
    "en": "Contact / arms"
  },
  "tab.view": {
    "ja": "表示",
    "en": "View"
  },
  "anim.title": {
    "ja": "アニメーション（慣性＋トルソー連動）",
    "en": "Animation (inertia + torso motion)"
  },
  "anim.none": {
    "ja": "静止",
    "en": "Still"
  },
  "anim.walk": {
    "ja": "歩行",
    "en": "Walk"
  },
  "anim.run": {
    "ja": "走行",
    "en": "Run"
  },
  "anim.jump": {
    "ja": "連跳",
    "en": "Jump"
  },
  "anim.stairs": {
    "ja": "階段下り",
    "en": "Stairs down"
  },
  "anim.twist": {
    "ja": "横ひねり",
    "en": "Twist"
  },
  "anim.breath": {
    "ja": "深呼吸",
    "en": "Deep breath"
  },
  "anim.speed": {
    "ja": "アニメーション速度",
    "en": "Animation speed"
  },
  "imp.jump": {
    "ja": "単発: 着地衝撃",
    "en": "Impulse: landing"
  },
  "imp.side": {
    "ja": "単発: 横揺らし",
    "en": "Impulse: lateral"
  },
  "sensor.title": {
    "ja": "デバイス加速度センサー ＆ 指シェイク",
    "en": "Device motion & shake pad"
  },
  "sensor.off": {
    "ja": "加速度: OFF",
    "en": "Motion: OFF"
  },
  "sensor.cal": {
    "ja": "基準リセット",
    "en": "Reset baseline"
  },
  "sensor.tilt": {
    "ja": "端末の傾きで重力姿勢も連動",
    "en": "Link gravity direction to device tilt"
  },
  "sensor.sensitivity": {
    "ja": "振り感度",
    "en": "Shake sensitivity"
  },
  "sensor.idle": {
    "ja": "待機中（ONで端末センサー接続を試行）",
    "en": "Standby (turn ON to connect to device sensors)"
  },
  "sensor.pad": {
    "ja": "ドラッグして直接揺らす",
    "en": "Drag to shake"
  },
  "size.title": {
    "ja": "サイズ",
    "en": "Size"
  },
  "size.scale": {
    "ja": "脂肪ボリューム倍率",
    "en": "Fat volume multiplier"
  },
  "size.hint": {
    "ja": "脂肪の量と重さを変えます。大きいほど重力による下垂や揺れ幅が増えます。",
    "en": "Changes fat volume and mass. Larger values increase gravitational sag and motion amplitude."
  },
  "lig.title": {
    "ja": "クーパー靭帯（内部の吊り下げ組織）",
    "en": "Cooper’s ligaments (internal support)"
  },
  "lig.hint": {
    "ja": "乳腺と皮膚を胸壁に吊り下げる繊維です。緩んだり切れたりすると支えを失い、下垂や揺れが大きくなります。",
    "en": "Fibers supporting the mammary tissue and skin from the chest wall. Loosening or rupture reduces support and increases sag and motion."
  },
  "lig.stretch": {
    "ja": "靭帯の緩み（伸び）",
    "en": "Ligament laxity (elongation)"
  },
  "lig.stretchHint": {
    "ja": "靭帯の自然長が伸びて張りが弱まる度合いです。値が大きいほど全体的に垂れ下がりやすくなります。",
    "en": "Increases the resting length and reduces ligament tension. Higher values allow more sag."
  },
  "lig.cut": {
    "ja": "靭帯の破断（切れ）",
    "en": "Ligament rupture"
  },
  "lig.cutHint": {
    "ja": "上部から順に靭帯が切れて支えを失う割合です。値が大きいほど上側の支えが抜けて大きく揺れます。",
    "en": "Fraction of ligaments disabled from the top down. Higher values reduce upper support and increase motion."
  },
  "arm.title": {
    "ja": "腕・肩の角度（胸寄せ・鎖骨連動）",
    "en": "Arm & shoulder angles (clavicle coupling)"
  },
  "arm.elev": {
    "ja": "上げ下げ (肩＋腕)",
    "en": "Elevation (shoulder + arm)"
  },
  "arm.fwd": {
    "ja": "前後 (水平内転)",
    "en": "Horizontal adduction"
  },
  "arm.natural": {
    "ja": "自然",
    "en": "Relaxed"
  },
  "arm.down": {
    "ja": "気をつけ",
    "en": "Down"
  },
  "arm.tpose": {
    "ja": "横",
    "en": "T-pose"
  },
  "arm.up": {
    "ja": "バンザイ",
    "en": "Overhead"
  },
  "arm.squeeze": {
    "ja": "胸寄せ",
    "en": "Inward"
  },
  "glass.title": {
    "ja": "前面ガラス板",
    "en": "Front glass plane"
  },
  "glass.amount": {
    "ja": "押し当て量",
    "en": "Compression"
  },
  "glass.pitch": {
    "ja": "上下角",
    "en": "Pitch"
  },
  "glass.yaw": {
    "ja": "左右角",
    "en": "Yaw"
  },
  "glass.friction": {
    "ja": "表面摩擦（肌グリップ）",
    "en": "Surface friction (skin grip)"
  },
  "glass.hint": {
    "ja": "ガラス面に触れた皮膚の滑りにくさ（0%=ツルツル滑る / 100%=肌に張り付く）",
    "en": "Resistance to sliding on the glass (0% = freely sliding; 100% = gripping)."
  },
  "squeeze.title": {
    "ja": "左右ガラス板（挟み込み）",
    "en": "Side glass plates (compression)"
  },
  "squeeze.amount": {
    "ja": "挟み込み量",
    "en": "Compression amount"
  },
  "bra.title": {
    "ja": "ブラジャー（ホールド物理＋フィット表示）",
    "en": "Bra (physical support + fitted rendering)"
  },
  "bra.on": {
    "ja": "ブラ: ON",
    "en": "Bra: ON"
  },
  "pasties.on": {
    "ja": "ニップレス: ON",
    "en": "Pasties: ON"
  },
  "bra.support": {
    "ja": "ホールド力（持ち上げ・揺れ抑制）",
    "en": "Support (lift & motion control)"
  },
  "bra.gather": {
    "ja": "寄せ効果（脇高・谷間寄せ）",
    "en": "Gathering (inward support)"
  },
  "bra.opacity": {
    "ja": "不透明度",
    "en": "Opacity"
  },
  "color.black": {
    "ja": "黒",
    "en": "Black"
  },
  "color.white": {
    "ja": "白",
    "en": "White"
  },
  "color.pink": {
    "ja": "桃",
    "en": "Pink"
  },
  "color.navy": {
    "ja": "紺",
    "en": "Navy"
  },
  "color.red": {
    "ja": "赤",
    "en": "Red"
  },
  "light.title": {
    "ja": "光源位置",
    "en": "Lighting"
  },
  "light.az": {
    "ja": "左右 (方位)",
    "en": "Azimuth"
  },
  "light.el": {
    "ja": "上下 (仰角)",
    "en": "Elevation"
  },
  "view.title": {
    "ja": "表示モード",
    "en": "Display mode"
  },
  "view.skin": {
    "ja": "肌",
    "en": "Skin"
  },
  "view.grid": {
    "ja": "格子",
    "en": "Grid"
  },
  "view.wire": {
    "ja": "線",
    "en": "Wire"
  },
  "controls.hint": {
    "ja": "乳房ドラッグ: 触る / 背景ドラッグ: 回転 / 2本指・右ドラッグ・Shift+左: 移動 / ピンチ・ホイール: ズーム / R: 全体表示",
    "en": "Drag breast: interact / Drag background: orbit / Two fingers, right drag or Shift+left drag: pan / Pinch or wheel: zoom / R: reset view"
  },
  "credit.mesh": {
    "ja": "人体メッシュ:",
    "en": "Body mesh:"
  },
  "credit.by": {
    "ja": "作者:",
    "en": "by"
  },
  "credit.modified": {
    "ja": "シミュレーション用に改変（切り出し、メッシュ加工、リグ追加）。",
    "en": "Modified for simulation (cropping, mesh processing and rigging)."
  },
  "lang.label": {
    "ja": "言語 / Language",
    "en": "Language / 言語"
  },
  "lang.auto": {
    "ja": "自動（端末設定）",
    "en": "Auto (device setting)"
  },
  "bra.off": {
    "ja": "ブラ: OFF",
    "en": "Bra: OFF"
  },
  "pasties.off": {
    "ja": "ニップレス: OFF",
    "en": "Pasties: OFF"
  },
  "sensor.stopped": {
    "ja": "停止中",
    "en": "Stopped"
  },
  "sensor.denied": {
    "ja": "センサー許可が拒否されました",
    "en": "Sensor permission denied"
  },
  "sensor.permissionError": {
    "ja": "許可エラー: {error}",
    "en": "Permission error: {error}"
  },
  "sensor.connecting": {
    "ja": "加速度: 接続中…",
    "en": "Motion: connecting…"
  },
  "sensor.trying": {
    "ja": "接続試行中 ({proto} / Secure={secure})…",
    "en": "Connecting ({proto} / Secure={secure})…"
  },
  "sensor.noReadings": {
    "ja": "加速度: 未受信",
    "en": "Motion: no data"
  },
  "sensor.localBlocked": {
    "ja": "Androidの仕様によりローカル起動 ({proto}, Secure={secure}) ではブラウザがセンサーを遮断します。HTTPSまたはlocalhostで開くか、下の「指シェイクパッド」で揺らせます。",
    "en": "Android browsers block sensor access in local contexts ({proto}, Secure={secure}). Open via HTTPS or localhost, or use the shake pad below."
  },
  "sensor.browserBlocked": {
    "ja": "Chromeでモーションセンサーがブロックされています。アドレスバー左のアイコン → 権限 → モーションセンサーを許可してください。",
    "en": "Motion sensors are blocked in Chrome. Open the icon left of the address bar, then Permissions, and allow motion sensors."
  },
  "sensor.noResponse": {
    "ja": "センサー応答なし ({proto} / perm={permission} {error})。アプリ内ビューアの場合はChromeで開き直すか、下の「指シェイクパッド」をお使いください。",
    "en": "No sensor response ({proto} / perm={permission} {error}). If using an in-app viewer, open in Chrome or use the shake pad below."
  },
  "sensor.on": {
    "ja": "加速度: ON",
    "en": "Motion: ON"
  },
  "sensor.connected": {
    "ja": "接続中 ({source}) | 揺れ a=({x}, {y}, {z}) m/s²",
    "en": "Connected ({source}) | Shake a=({x}, {y}, {z}) m/s²"
  },
  "rod.short": {
    "ja": "棒",
    "en": "Rod"
  },
  "firm.title": {
    "ja": "脂肪の硬さ（張り・柔らかさ）",
    "en": "Tissue firmness (softness / stiffness)"
  },
  "firm.amount": {
    "ja": "脂肪・組織の硬さ",
    "en": "Tissue firmness"
  },
  "firm.hint": {
    "ja": "低いほどマシュマロのように柔らかく潰れ・揺れやすくなり、高いほど張りと弾力が増します。",
    "en": "Lower values make tissue softer, easier to compress and more mobile; higher values increase firmness and elasticity."
  },
  "firm.soft": {
    "ja": "やわらか",
    "en": "Soft"
  },
  "firm.normal": {
    "ja": "標準",
    "en": "Normal"
  },
  "firm.hard": {
    "ja": "ハリ強め",
    "en": "Firm"
  },
  "squeeze.hint": {
    "ja": "左右のガラス板で胸を挟み込みます。アニメ・ドラッグ中もガラスは空間固定で相対移動します。",
    "en": "Compress the breasts between two side plates. The plates remain fixed in space during animation and dragging."
  },
  "rod.title": {
    "ja": "棒インタラクト（細い物体の押し当て・持ち上げ）",
    "en": "Rod interaction (pressing and lifting)"
  },
  "rod.off": {
    "ja": "棒モード: OFF",
    "en": "Rod: OFF"
  },
  "rod.on": {
    "ja": "棒モード: ON",
    "en": "Rod: ON"
  },
  "rod.reset": {
    "ja": "位置リセット",
    "en": "Reset position"
  },
  "rod.horiz": {
    "ja": "横",
    "en": "Horizontal"
  },
  "rod.vert": {
    "ja": "縦",
    "en": "Vertical"
  },
  "rod.diag": {
    "ja": "斜め",
    "en": "Diagonal"
  },
  "rod.poke": {
    "ja": "先端突き",
    "en": "Tip press"
  },
  "rod.depth": {
    "ja": "押し込み（奥行き）",
    "en": "Press depth"
  },
  "rod.diameter": {
    "ja": "棒の太さ（直径）",
    "en": "Rod diameter"
  },
  "rod.roll": {
    "ja": "回転角",
    "en": "Rotation"
  },
  "rod.pitch": {
    "ja": "前後傾き",
    "en": "Pitch"
  },
  "rod.friction": {
    "ja": "棒の表面摩擦",
    "en": "Rod friction"
  },
  "rod.hint": {
    "ja": "棒モードON時は棒や胸を直接ドラッグして3D移動できます（横・斜め視点からの押し込み・持ち上げも可）。背景ドラッグで視点回転。",
    "en": "With rod mode on, drag the rod or breast directly in 3D. Press or lift from side or oblique views. Drag the background to orbit."
  }
};
const UI_LANGUAGE_KEY = 'tawawa-engine.ui-language';
function resolveUILanguage(preferences) {
  for (const preference of preferences) {
    const base = String(preference).toLowerCase().split(/[-_]/)[0];
    if (base === 'ja' || base === 'en') return base;
  }
  return 'en';
}
function isUILanguageMode(mode) { return mode === 'auto' || mode === 'ja' || mode === 'en'; }
let uiLanguageMode = 'auto';
try {
  const saved = localStorage.getItem(UI_LANGUAGE_KEY);
  if (isUILanguageMode(saved)) uiLanguageMode = saved;
} catch (_) { /* Storage may be disabled for local HTML or private browsers. */ }
let uiLanguage = 'en';
const uiDynamicMessages = new Map();
function translateUI(key, params = {}) {
  const entry = UI_STRINGS[key];
  if (!entry) throw new Error('Unknown UI translation: ' + key);
  return entry[uiLanguage].replace(/\{(\w+)\}/g, (match, name) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match);
}
function renderUIMessage(element, key, params) {
  const text = translateUI(key, params);
  if (element.textContent !== text) element.textContent = text;
}
function setUIMessage(element, key, params = {}) {
  uiDynamicMessages.set(element, { key, params });
  renderUIMessage(element, key, params);
}
function applyUILanguage(mode, persist = false) {
  if (!isUILanguageMode(mode)) mode = 'auto';
  uiLanguageMode = mode;
  uiLanguage = mode === 'auto'
    ? resolveUILanguage(navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language])
    : mode;
  document.documentElement.lang = uiLanguage;
  document.querySelectorAll('[data-i18n]').forEach(element => {
    if (!uiDynamicMessages.has(element)) renderUIMessage(element, element.dataset.i18n, {});
  });
  for (const [element, message] of uiDynamicMessages) renderUIMessage(element, message.key, message.params);
  document.getElementById('ui-language').value = mode;
  if (persist) {
    try { localStorage.setItem(UI_LANGUAGE_KEY, mode); } catch (_) {}
  }
}
document.getElementById('ui-language').addEventListener('change', event => applyUILanguage(event.target.value, true));
window.addEventListener('languagechange', () => { if (uiLanguageMode === 'auto') applyUILanguage('auto'); });
applyUILanguage(uiLanguageMode);
