// ==========================================
// 🧪 テスト: 台風 (targetTc.json) の変換
// ==========================================
// 📌 ハブの tests/convert-jma.test.ts から台風分を移したもの。
// 同ファイルの警報共通表 (官署コード表・警報コード表・重要度)
// のテストは防災情報XML 変換と共有する正本のためハブ側
// (aegis-lib-jma-xml の担当) に残る
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import {
  dropContainedParts,
  parseTyphoons,
  parseTyphoonPosition,
  typhoonLines,
} from "../src/convert.js";

function fixture(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url), "utf-8"));
}

describe("typhoon conversion", () => {
  test("one draft per typhoon with number and name keys", () => {
    const drafts = parseTyphoons(fixture("jma-typhoon.json"));
    assert.equal(drafts.length, 2);
    const t10 = drafts[0];
    assert.equal(t10.kind, "typhoon");
    assert.equal(t10.number, "10");
    assert.equal(t10.name, "台風第10号");
    assert.equal(t10.englishName, "SANBA");
    assert.equal(t10.key, "typhoon:10");
    // 📌 号数 "10" は台風名に含まれるため表示行では重複排除される
    assert.deepEqual(t10.lines, ["・台風第10号"]);
    // 📦 スカラー値は fields として落とさず保持する
    assert.equal(t10.fields.pressure, 985);
    assert.equal(t10.fields.maxWindSpeed, 35);
    assert.equal(t10.fields.position, "北緯20.5度 東経130.0度付近");
    assert.equal(t10.fields.englishName, "SANBA");

    const td = drafts[1];
    assert.equal(td.number, null); // 番号が取れない場合は名称ベースのキー
    assert.equal(td.key, "typhoon:熱帯低気圧a");
    assert.equal(td.fields.centerPressure, 1002);
  });

  test("typed position, pressure and wind are extracted from the fixture", () => {
    const drafts = parseTyphoons(fixture("jma-typhoon.json"));
    const t10 = drafts[0];
    // 📍 位置表記 "北緯20.5度 東経130.0度付近" を数値化したもの
    assert.equal(t10.lat, 20.5);
    assert.equal(t10.lon, 130.0);
    assert.equal(t10.pressureHpa, 985); // pressure
    assert.equal(t10.maxWindMs, 35); // maxWindSpeed
    const td = drafts[1];
    // 📍 位置表記が無い要素は座標なし。気圧は centerPressure 側から取る
    assert.equal(td.lat, null);
    assert.equal(td.lon, null);
    assert.equal(td.pressureHpa, 1002);
    assert.equal(td.maxWindMs, null);
  });

  test("the position parser handles hemispheres, degree-minute form and junk", () => {
    assert.deepEqual(parseTyphoonPosition("北緯20.5度 東経130.0度付近"), { lat: 20.5, lon: 130 });
    assert.deepEqual(parseTyphoonPosition("南緯15.2度 西経175.8度"), { lat: -15.2, lon: -175.8 });
    assert.deepEqual(parseTyphoonPosition("北緯20度30分 東経130度15分付近"), {
      lat: 20.5,
      lon: 130.25,
    });
    assert.equal(parseTyphoonPosition("日本の南の海上"), null);
    assert.equal(parseTyphoonPosition(""), null);
    assert.equal(parseTyphoonPosition("北緯95.0度 東経130.0度"), null); // 範囲外
  });

  test("the tropical cyclone id is carried as the detail fetch key", () => {
    const drafts = parseTyphoons([
      {
        tropicalCyclone: "TC2632",
        typhoonNumber: "2626",
        name: "台風第26号",
        position: "北緯23.2度 東経126.9度付近",
        pressure: 990,
      },
    ]);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].tcId, "TC2632");
    // 📌 点列そのものは取得層が tcId で別途取得する (ここでは null)
    assert.equal(drafts[0].forecast, null);
    // 📌 既存フィクスチャ (tropicalCyclone 無し) では null
    assert.equal(parseTyphoons(fixture("jma-typhoon.json"))[0].tcId, null);
  });

  test("no typhoons yields an empty array, non-array input throws (判断記録 37)", () => {
    assert.deepEqual(parseTyphoons([]), []);
    assert.deepEqual(parseTyphoons([{}]), []); // lines が作れなければ台風なし
    // 🛡️ 最上位が配列でない応答は形式変更として例外にする
    assert.throws(() => parseTyphoons(null));
    assert.throws(() => parseTyphoons({}));
    assert.deepEqual(typhoonLines([]), []);
    assert.deepEqual(dropContainedParts(["台風第10号", "10", "SANBA"]), ["台風第10号", "SANBA"]);
  });
});
