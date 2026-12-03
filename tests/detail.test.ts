// ==========================================
// 🧪 テスト: 台風ごとの詳細 JSON の変換
// ==========================================
// 📌 フィクスチャ jma-typhoon-specifications-tc2632.json は
// 2026-09-26 18:45 発表の TC2632 (台風第26号 Surigae) について
// 気象庁 bosai の台風ごとの詳細 JSON
// (https://www.jma.go.jp/bosai/typhoon/data/TC2632/specifications.json)
// を取得した実ファイル。台風消滅後は気象庁側で削除されるため、
// 検証はこの実キャプチャで行う (判断記録 23)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import {
  buildTyphoonSpecificationsUrl,
  parseTyphoonSpecifications,
} from "../src/detail.js";

function fixture(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url), "utf-8"));
}

describe("typhoon specifications conversion", () => {
  test("builds the per-typhoon URL from the tropical cyclone id", () => {
    assert.equal(
      buildTyphoonSpecificationsUrl("TC2632"),
      "https://www.jma.go.jp/bosai/typhoon/data/TC2632/specifications.json",
    );
  });

  test("parses the real TC2632 capture into analysis + forecast points", () => {
    const points = parseTyphoonSpecifications(fixture("jma-typhoon-specifications-tc2632.json"));
    assert.ok(points);
    assert.equal(points.length, 7);
    assert.deepEqual(
      points.map((p) => p.advancedHours),
      [0, 12, 24, 45, 69, 93, 117],
    );

    // 📍 実況 (18:00 実況、沖縄の南)
    const now = points[0];
    assert.equal(now.validTime, "2026-09-26T18:00:00+09:00");
    assert.equal(now.lat, 23.2);
    assert.equal(now.lon, 126.9);
    assert.equal(now.circleRadiusKm, null); // 予報円は実況には無い
    assert.equal(now.pressureHpa, 990); // 文字列 "990" を数値化
    assert.equal(now.maxWindMs, 30);
    assert.deepEqual(now.stormWarning, [{ area: "全域", rangeKm: 55 }]);
    // 💨 強風域は方位別 (文字列の area はそのまま保持する)
    assert.deepEqual(now.galeWarning, [
      { area: "南西", rangeKm: 280 },
      { area: "北東", rangeKm: 220 },
    ]);

    // ⭕ 12時間後: 予報円 65km、暴風警戒域 120km (予報円を含む発表値)
    const h12 = points[1];
    assert.equal(h12.validTime, "2026-09-27T06:00:00+09:00");
    assert.equal(h12.lat, 24.0);
    assert.equal(h12.lon, 127.3);
    assert.equal(h12.circleRadiusKm, 65);
    assert.equal(h12.pressureHpa, 985);
    assert.deepEqual(h12.stormWarning, [{ area: "全域", rangeKm: 120 }]);
    assert.deepEqual(h12.galeWarning, []); // 予報側に強風域の発表は無い

    // ⭕ 117時間後: 予報円 460km、暴風警戒域 560km
    const h117 = points[6];
    assert.equal(h117.lat, 31.9);
    assert.equal(h117.lon, 138.5);
    assert.equal(h117.circleRadiusKm, 460);
    assert.deepEqual(h117.stormWarning, [{ area: "全域", rangeKm: 560 }]);
  });

  test("sorts points by advanced hours and drops unusable elements", () => {
    const points = parseTyphoonSpecifications([
      { part: "title", typhoonNumber: "2626" },
      {
        advancedHours: 24,
        position: { deg: [25.1, 128.2] },
        validtime: { JST: "2026-09-27T18:00:00+09:00" },
      },
      { advancedHours: 0, position: { deg: [23.2, 126.9] } },
      { advancedHours: 12, position: { deg: [95, 127.3] } }, // 範囲外は落とす
      { advancedHours: 48 }, // 位置が無ければ落とす
      "junk",
    ]);
    assert.ok(points);
    assert.deepEqual(
      points.map((p) => p.advancedHours),
      [0, 24],
    );
  });

  test("no usable points yields null", () => {
    assert.equal(parseTyphoonSpecifications(null), null);
    assert.equal(parseTyphoonSpecifications({}), null);
    assert.equal(parseTyphoonSpecifications([]), null);
    assert.equal(parseTyphoonSpecifications([{ part: "title" }]), null);
  });
});
