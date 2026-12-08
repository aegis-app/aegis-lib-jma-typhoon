# aegis-lib-jma-typhoon

台風情報 (気象庁 bosai) の取り込みライブラリ。
Aegis ハブ (aegis-alert-system) の `src/sources/jma.ts` /
`src/convert/jma.ts` (台風部分) / `src/convert/jma-typhoon-detail.ts`
から分離した種別ライブラリ (台風種別)。

- 変換 (`convert`): `targetTc.json` を台風イベントの下書き
  (TyphoonDraft) へ変換する。位置表記 ("北緯20.5度 東経130.0度
  付近") の数値化、表示行の組み立て、スカラー値の保持 (fields)。
  最上位が配列でない応答は形式変更として例外にする (構造の
  番人。季節的に正当な0件 = 空配列とは区別する)
- 詳細 (`detail`): 台風ごとの詳細 JSON (specifications.json) を
  実況+予報点列 (TyphoonForecastPoint) へ変換する。進路予報・
  予報円・風域は気象庁の発表値そのまま
- 取得 (`source`): `fetchTyphoons()` が targetTc を取得し、
  熱帯低気圧番号を持つ台風には詳細も取得して下書きへ付ける。
  詳細の取得失敗は台風自体の取り込みを止めない
- 型 (`types`): `TyphoonEvent` / `TyphoonDraft` /
  `TyphoonForecastPoint` / `TyphoonWindArea`
  (封筒 `A2sEventBase` は aegis-lib-core が正)

依存: `aegis-lib-core` (JSON 取得・数値解釈・封筒型)

Python 版: 兄弟リポジトリ `aegis-lib-jma-typhoon-py` (同じ
フィクスチャを契約として、出力の一致を契約テストで固定して
いる。二言語方針は `https://github.com/aegis-app/aegis-lib-core/blob/main/SPLIT-PLAN.md` 参照)

## 使い方

```ts
import { fetchTyphoons } from "aegis-lib-jma-typhoon";

const drafts = await fetchTyphoons();
for (const draft of drafts) {
  console.log(draft.name, draft.lat, draft.lon, draft.forecast?.length);
}
```

```python
# Python 版 (aegis-lib-jma-typhoon-py)
from aegis_lib_jma_typhoon import fetch_typhoons

drafts = fetch_typhoons()
for draft in drafts:
    print(draft.name, draft.lat, draft.lon)
```

## テスト

```sh
npm test   # tsc ビルド + node --test (12件、実フィクスチャ使用)
```
