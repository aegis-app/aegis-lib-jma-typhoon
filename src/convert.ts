// ==========================================
// 🌀 台風 (targetTc.json) の変換 (気象庁 bosai)
// ==========================================
// 📌 気象庁 bosai の台風 JSON (targetTc.json) を共通フォーマットへ
// 変換する。規則は Aegis ファミリー各実装 (Discord Bot の jma.ts)
// と一致させる。
// 📌 ハブの convert/jma.ts から台風部分だけを分離したもの。同
// ファイルに残る官署コード表・警報コード表・重要度は防災情報XML
// 変換 (VPWW53) と共有する正本のため、jma-xml パッケージ側の
// 担当であり本パッケージには含めない (SPLIT-PLAN §2)
import { numOrNull } from "aegis-lib-core";
import type { TyphoonDraft } from "./types.js";

// 🌐 台風情報 (targetTc.json) の URL
export const TYPHOON_URL = "https://www.jma.go.jp/bosai/typhoon/data/targetTc.json";

// 📌 表示行の組み立てで優先的に拾うキー
const TYPHOON_KNOWN_KEYS = ["name", "typhoonName", "title", "number", "typhoonNumber", "tcNumber"] as const;

// 🔁 連結部品の重複排除: 完全一致に加え、他の部品に含まれる部品
// (例: 台風名「台風第10号」に対する号数「10」) も落とす
export function dropContainedParts(parts: string[]): string[] {
  return parts.filter(
    (v, i) => !parts.some((o, j) => j !== i && o.length > v.length && o.includes(v)),
  );
}

// 🌀 targetTc.json の内容を防御的に整形する。台風が無ければ []。
// フィールド構成が不明な要素は文字列フィールドを連結して表示する
export function typhoonLines(data: unknown): string[] {
  const lines: string[] = [];
  if (!Array.isArray(data)) return lines;
  for (const el of data) {
    if (typeof el === "string") {
      if (el.trim()) lines.push(el.trim());
      continue;
    }
    if (!el || typeof el !== "object") continue;
    const record = el as Record<string, unknown>;
    const picked: string[] = [];
    for (const key of TYPHOON_KNOWN_KEYS) {
      const v = record[key];
      if (typeof v === "string" && v.trim() && !picked.includes(v.trim())) picked.push(v.trim());
    }
    const parts =
      picked.length > 0
        ? dropContainedParts(picked)
        : dropContainedParts(
            Object.values(record)
              .filter((v): v is string => typeof v === "string" && v.trim() !== "")
              .map((v) => v.trim()),
          );
    if (parts.length > 0) lines.push("・" + parts.join(" "));
  }
  return lines;
}

// 📝 文字列として読める最初の値を返す (無ければ null)
function firstString(record: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const v = record[key];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
  }
  return null;
}

// 📍 台風の位置表記 ("北緯20.5度 東経130.0度付近") を10進数の緯度
// 経度へ変換する。上流の targetTc.json は中心位置を数値フィールド
// で持たず、この日本語表記しか無い (2026-11-30 に実データ・実
// フィクスチャで確認)。度分形式 ("北緯20度30分") と南緯・西経にも
// 対応し、「付近」等の接尾は無視する。読めない値は null (判断記録 15)
export function parseTyphoonPosition(text: string): { lat: number; lon: number } | null {
  const m =
    /(北緯|南緯)\s*(\d+(?:\.\d+)?)\s*度(?:\s*(\d+(?:\.\d+)?)\s*分)?\s*(東経|西経)\s*(\d+(?:\.\d+)?)\s*度(?:\s*(\d+(?:\.\d+)?)\s*分)?/.exec(
      text ?? "",
    );
  if (!m) return null;
  const toDecimal = (deg: string, min: string | undefined): number =>
    Number(deg) + (min !== undefined ? Number(min) / 60 : 0);
  let lat = toDecimal(m[2], m[3]);
  let lon = toDecimal(m[5], m[6]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (m[1] === "南緯") lat = -lat;
  if (m[4] === "西経") lon = -lon;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

// 🔢 数値として読める最初の値を返す (無ければ null)
function firstNumber(record: Record<string, unknown>, keys: readonly string[]): number | null {
  for (const key of keys) {
    const n = numOrNull(record[key]);
    if (n !== null) return n;
  }
  return null;
}

// 🌀 targetTc の1要素を台風イベントの下書きにする。表示行が作れなければ
// 台風なしとして null を返す
export function buildTyphoonDraft(el: unknown): TyphoonDraft | null {
  const lines = typhoonLines([el]);
  if (lines.length === 0) return null;
  if (!el || typeof el !== "object" || typeof el === "string") {
    // 📌 文字列要素は名称ベースのキーで最低限のイベントにする
    const label = typeof el === "string" ? el.trim() : lines[0];
    return {
      kind: "typhoon",
      key: `typhoon:${label}`,
      tcId: null,
      number: null,
      name: label,
      englishName: null,
      lat: null,
      lon: null,
      pressureHpa: null,
      maxWindMs: null,
      lines,
      fields: {},
      forecast: null,
      time: "",
    };
  }
  const record = el as Record<string, unknown>;
  // 📦 要素のスカラー値 (文字列・数値) は落とさず fields に保持する。
  // 位置・中心気圧・進路予報なども、データ源に含まれていればここに入る
  const fields: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(record)) {
    if (typeof v === "string" && v.trim()) fields[k] = v;
    else if (typeof v === "number" && Number.isFinite(v)) fields[k] = v;
  }
  const number = firstString(record, ["typhoonNumber", "number", "tcNumber"]);
  const name = firstString(record, ["name", "typhoonName", "title"]);
  const englishName = firstString(record, ["englishName", "enName", "english"]);
  // 🕐 日時らしいスカラーがあれば代表時刻にする (無ければ捏造せず "")
  let time = "";
  for (const [k, v] of Object.entries(fields)) {
    if (/time|date/i.test(k) && typeof v === "string") {
      time = v;
      break;
    }
  }
  // 📍 型付きの地理・強度フィールド (判断記録 15)。位置は文字列表記
  // から数値化し、気圧・風速は上流の数値フィールドから取る。予報点
  // 列 (進路予報の各時刻の中心位置) は targetTc.json には含まれず、
  // 台風ごとの詳細 JSON 側にしか無いため、ここでは詳細の取得キー
  // (tropicalCyclone) だけを保持し、点列の取得は取得層
  // (source.ts) が tcId を使って行う (判断記録 23)
  const positionText = firstString(record, ["position"]);
  const coord = positionText !== null ? parseTyphoonPosition(positionText) : null;
  const pressureHpa = firstNumber(record, ["pressure", "centerPressure", "centralPressure"]);
  const maxWindMs = firstNumber(record, ["maxWindSpeed", "maxWind"]);
  const keyLabel = number ?? name ?? englishName ?? lines[0].replace(/^・/, "");
  return {
    kind: "typhoon",
    key: `typhoon:${keyLabel}`,
    tcId: firstString(record, ["tropicalCyclone"]),
    number,
    name,
    englishName,
    lat: coord?.lat ?? null,
    lon: coord?.lon ?? null,
    pressureHpa,
    maxWindMs,
    lines,
    fields,
    forecast: null,
    time,
  };
}

// 🌀 targetTc.json 全体を台風イベントの下書き一覧に変換する。
// 台風が無ければ (実データの [] を含む) 空配列を返す
// 🛡️ 構造の番人 (判断記録 37): 最上位が配列でない応答は形式変更として
// 例外にする。台風の有無は件数ではなく形で判定する (季節的に正当な
// 0件と区別するため)
export function parseTyphoons(data: unknown): TyphoonDraft[] {
  if (!Array.isArray(data)) {
    throw new Error("気象庁 台風の応答が配列ではありません (形式変更の疑い)");
  }
  const out: TyphoonDraft[] = [];
  for (const el of data) {
    const draft = buildTyphoonDraft(el);
    if (draft) out.push(draft);
  }
  return out;
}
