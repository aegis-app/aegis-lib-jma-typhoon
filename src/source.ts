// ==========================================
// 🌀 気象庁 (台風) の取り込み
// ==========================================
// 📌 気象庁 bosai の台風 JSON をポーリングし、変換器 (convert.ts)
// で共通フォーマットの下書きへ変換する。
//   台風: https://www.jma.go.jp/bosai/typhoon/data/targetTc.json
//   台風ごとの詳細: https://www.jma.go.jp/bosai/typhoon/data/<tcId>/specifications.json
// ⚠️ 警報・注意報は防災情報XML (VPWW53) 経由へ移行したためここには
// 無い (aegis-lib-jma-xml の担当)
import { fetchJson } from "aegis-lib-core";
import { TYPHOON_URL, parseTyphoons } from "./convert.js";
import { buildTyphoonSpecificationsUrl, parseTyphoonSpecifications } from "./detail.js";
import type { TyphoonDraft } from "./types.js";

// 🌐 JSON の取得は共有基盤 (aegis-lib-core) の fetchJson を使う
// (User-Agent + 15秒タイムアウト。エラーメッセージの名乗りは
// 「気象庁」で従来どおり)
const fetchJsonDefault = (url: string): Promise<unknown> =>
  fetchJson(url, { label: "気象庁" });

// 🌀 台風情報を取得する。進路予報・予報円・風域は targetTc.json
// には無く台風ごとの詳細 JSON にしか無いため、熱帯低気圧番号
// (tropicalCyclone) を持つ台風については詳細も取得して下書きへ
// 付ける (判断記録 23)。詳細の取得に失敗しても台風自体の取り
// 込みは継続する (詳細なし = forecast: null)。台風が消滅すると
// 詳細ファイルは気象庁側で削除されるため、404 は通常起こる
export async function fetchTyphoons(
  fetchJson: (url: string) => Promise<unknown> = fetchJsonDefault,
): Promise<TyphoonDraft[]> {
  const drafts = parseTyphoons(await fetchJson(TYPHOON_URL));
  for (const draft of drafts) {
    if (!draft.tcId) continue;
    try {
      draft.forecast = parseTyphoonSpecifications(
        await fetchJson(buildTyphoonSpecificationsUrl(draft.tcId)),
      );
    } catch {
      draft.forecast = null;
    }
  }
  return drafts;
}
