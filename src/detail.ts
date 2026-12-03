// ==========================================
// 🌀 台風ごとの詳細 JSON の変換 (気象庁 bosai)
// ==========================================
// 📌 台風の進路予報・予報円・風域は targetTc.json には含まれず、
// 台風ごとの詳細 JSON にしか無い (判断記録 15 の既知の欠落)。
// 気象庁 bosai の台風ページが使うのと同じ配置:
//   https://www.jma.go.jp/bosai/typhoon/data/<tcId>/specifications.json
// (tcId は targetTc.json の tropicalCyclone、例 "TC2632")。
// 同じディレクトリの forecast.json は気象庁自身の地図描画用に
// 累積した円弧ジオメトリ (メートル単位) であり、意味値はこちら
// specifications.json 側が持つため取り込まない。
// 🔍 形式 (2026-09-26 発表 TC2632 / 台風第26号 Surigae の実ファイル
// で確認。tests/fixtures/jma-typhoon-specifications-tc2632.json):
// - 配列の先頭は { part: "title", issue, typhoonNumber, name,
//   category } の見出し要素
// - 以降は実況 (advancedHours 0) + 予報点 (12/24/45/69/93/117
//   時間後) の要素列。各要素は position.deg [緯度, 経度]、
//   probabilityCircleRadius { km, nm } (予報のみ)、pressure
//   (文字列)、maximumWind.sustained { "m/s", kt }、stormWarning /
//   galeWarning (方位ごとの { area, range { km, nm } } の配列) を持つ
// - 予報側の stormWarning は「暴風警戒域」であり、半径は予報円を
//   含む発表値 (実況の暴風域半径 + 予報円半径と一致する)。引かず
//   に発表値そのまま保持する (描画側の解釈は Bot 側の判断)
// - galeWarning は実況にのみ現れる。area は文字列 ("南西") の
//   場合と { jp, en } の場合があるため jp 表記へ寄せる
// ⚠️ 台風が消滅すると台風ごとのファイルは気象庁側で削除される
// ため、取得失敗は異常ではない (呼び出し側で詳細なしに倒す)
import { numOrNull } from "aegis-lib-core";
import type { TyphoonForecastPoint, TyphoonWindArea } from "./types.js";

// 🌐 台風ごとの詳細 JSON の配置ベース (targetTc.json と同階層)
export const TYPHOON_DETAIL_BASE = "https://www.jma.go.jp/bosai/typhoon/data";

// 🌐 台風ごとの詳細 JSON (specifications.json) の URL を作る
export function buildTyphoonSpecificationsUrl(tcId: string): string {
  return `${TYPHOON_DETAIL_BASE}/${encodeURIComponent(tcId)}/specifications.json`;
}

// 🧭 風域の方位表記を読む。文字列ならそのまま、{ jp, en } なら
// jp を優先する。どちらでもなければ null
function windAreaLabel(v: unknown): string | null {
  if (typeof v === "string" && v.trim()) return v.trim();
  if (v && typeof v === "object") {
    const rec = v as Record<string, unknown>;
    if (typeof rec.jp === "string" && rec.jp.trim()) return rec.jp.trim();
    if (typeof rec.en === "string" && rec.en.trim()) return rec.en.trim();
  }
  return null;
}

// 💨 風域 (stormWarning / galeWarning) の配列を読む。半径 (km) が
// 正数で読める要素だけを残す
function parseWindAreas(v: unknown): TyphoonWindArea[] {
  if (!Array.isArray(v)) return [];
  const out: TyphoonWindArea[] = [];
  for (const el of v) {
    if (!el || typeof el !== "object") continue;
    const rec = el as Record<string, unknown>;
    const area = windAreaLabel(rec.area);
    const range = rec.range && typeof rec.range === "object" ? (rec.range as Record<string, unknown>) : {};
    const rangeKm = numOrNull(range.km);
    if (area === null || rangeKm === null || rangeKm <= 0) continue;
    out.push({ area, rangeKm });
  }
  return out;
}

// 🌀 詳細 JSON の1要素 (実況・予報点) を予報点へ変換する。
// 中心位置が読めなければ null
function parseSpecPoint(el: unknown): TyphoonForecastPoint | null {
  if (!el || typeof el !== "object") return null;
  const rec = el as Record<string, unknown>;
  const pos = rec.position && typeof rec.position === "object" ? (rec.position as Record<string, unknown>) : {};
  const deg = Array.isArray(pos.deg) ? pos.deg : [];
  const lat = numOrNull(deg[0]);
  const lon = numOrNull(deg[1]);
  if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  const advancedHours = numOrNull(rec.advancedHours);
  if (advancedHours === null || advancedHours < 0) return null;
  const circle =
    rec.probabilityCircleRadius && typeof rec.probabilityCircleRadius === "object"
      ? (rec.probabilityCircleRadius as Record<string, unknown>)
      : {};
  const circleRadiusKm = numOrNull(circle.km);
  const wind =
    rec.maximumWind && typeof rec.maximumWind === "object" ? (rec.maximumWind as Record<string, unknown>) : {};
  const sustained =
    wind.sustained && typeof wind.sustained === "object" ? (wind.sustained as Record<string, unknown>) : {};
  const valid =
    rec.validtime && typeof rec.validtime === "object" ? (rec.validtime as Record<string, unknown>) : {};
  return {
    validTime: typeof valid.JST === "string" ? valid.JST : "",
    advancedHours,
    lat,
    lon,
    circleRadiusKm: circleRadiusKm !== null && circleRadiusKm > 0 ? circleRadiusKm : null,
    pressureHpa: numOrNull(rec.pressure),
    maxWindMs: numOrNull(sustained["m/s"]),
    stormWarning: parseWindAreas(rec.stormWarning),
    galeWarning: parseWindAreas(rec.galeWarning),
  };
}

// 🌀 台風ごとの詳細 JSON (specifications.json) を実況+予報点列へ
// 変換する。見出し要素 (part: "title") は除き、対象時刻順に並べる。
// 点が1件も読めなければ null (詳細なしとして扱う)
export function parseTyphoonSpecifications(data: unknown): TyphoonForecastPoint[] | null {
  if (!Array.isArray(data)) return null;
  const points: TyphoonForecastPoint[] = [];
  for (const el of data) {
    if (el && typeof el === "object" && (el as Record<string, unknown>).part === "title") continue;
    const point = parseSpecPoint(el);
    if (point) points.push(point);
  }
  if (points.length === 0) return null;
  points.sort((a, b) => a.advancedHours - b.advancedHours);
  return points;
}
