// ==========================================
// 🌀 台風情報のイベント型
// ==========================================
// 📌 ハブの types.ts から分離 (台風種別)。封筒 (A2sEventBase) は
// aegis-lib-core が正で、本ファイルは台風固有の形だけを持つ
import type { A2sEventBase } from "aegis-lib-core";

// 💨 風域の片側 (方向) ごとの半径 (台風ごとの詳細 JSON の
// stormWarning / galeWarning の1要素)。area は発表表記のまま
// ("全域" = 全周、その他は "北東" "南西" 等の方位ラベル)
export interface TyphoonWindArea {
  // 🧭 対象方位の表記 (原文)
  area: string;
  // 📏 半径 (km)
  rangeKm: number;
}

// 🌀 台風の実況・予報点1件 (台風ごとの詳細 JSON
// data/<tcId>/specifications.json の title 以外の要素)。予報円・
// 暴風警戒域・強風域はすべて気象庁の発表値そのまま (判断記録 23)
export interface TyphoonForecastPoint {
  // 🕐 対象時刻 (ISO 8601、JST 表記)
  validTime: string;
  // 🕐 実況からの経過時間 (時間)。実況は 0
  advancedHours: number;
  // 📍 中心位置 (10進数)
  lat: number;
  lon: number;
  // ⭕ 予報円の半径 (km)。実況には無いため null
  circleRadiusKm: number | null;
  // 🌀 中心気圧 (hPa)。読めなければ null
  pressureHpa: number | null;
  // 💨 最大風速 (m/s、中心付近の持続風速)。読めなければ null
  maxWindMs: number | null;
  // 💨 暴風域 (実況) / 暴風警戒域 (予報) の方位別半径。予報側の
  // 半径は予報円を含む発表値そのまま
  stormWarning: TyphoonWindArea[];
  // 💨 強風域の方位別半径。予報側には発表が無いため通常は空
  galeWarning: TyphoonWindArea[];
}

// 📌 同一視キーは "typhoon:<台風番号>"。番号が取れない場合は名称ベース
// ("typhoon:<名称>")。targetTc の要素の形は不定なため、表示行 (lines)
// は防御的規則で作り、要素に含まれるスカラー値は fields として落とさず保持する
export interface TyphoonEvent extends A2sEventBase {
  kind: "typhoon";
  // 🌀 熱帯低気圧番号 (targetTc の tropicalCyclone、例 "TC2632")。
  // 台風ごとの詳細 JSON の取得キー。取れなければ null
  tcId: string | null;
  // 🌀 台風番号 (typhoonNumber / number / tcNumber)。取れなければ null
  number: string | null;
  // 🌀 名称 (name / typhoonName / title)。取れなければ null
  name: string | null;
  // 🌀 英語名 (englishName / enName / english)。取れなければ null
  englishName: string | null;
  // 📍 中心位置 (10進数)。上流の targetTc.json は座標を数値で持たず
  // 位置表記 ("北緯20.5度 東経130.0度付近") しか無いため、その文字列
  // を数値化したもの。読めなければ lat / lon ともに null (判断記録 15)
  lat: number | null;
  lon: number | null;
  // 🌀 中心気圧 (hPa)。上流の pressure (無ければ centerPressure)
  // から取る。どちらも無ければ null
  pressureHpa: number | null;
  // 💨 最大風速 (m/s)。上流の maxWindSpeed から取る。無ければ null
  maxWindMs: number | null;
  // 📝 表示行 (台風1件につき1行)
  lines: string[];
  // 📦 要素に含まれる全スカラー値 (文字列・数値)。位置・中心気圧・
  // 進路予報など、データ源に含まれる項目はここ経由で保持される
  fields: Record<string, string | number>;
  // 🌀 実況+予報点列 (台風ごとの詳細 JSON から取得)。詳細が取得
  // できなかった場合は null (台風自体の取り込みは継続する)
  forecast: TyphoonForecastPoint[] | null;
  // 🕐 代表時刻。要素内の日時らしいスカラー値があればそれ、無ければ ""。
  // 保持期間の判定には使わない (台風は最終確認時刻で判定する)
  time: string;
}

export type TyphoonDraft = Omit<TyphoonEvent, "id" | "source" | "sources" | "receivedAt" | "updatedAt">;
