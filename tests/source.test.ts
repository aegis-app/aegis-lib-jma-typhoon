// ==========================================
// 🧪 テスト: 台風の取り込み (targetTc + 台風ごとの詳細)
// ==========================================
// 📌 取得は注入した fetchJson で差し替え、実ネットワークには
// 出ない。詳細 JSON の実キャプチャは変換テスト側のフィクス
// チャ (TC2632) を使い、ここでは取得の配線だけを固定する
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { TYPHOON_URL } from "../src/convert.js";
import { fetchTyphoons } from "../src/source.js";

function fixture(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url), "utf-8"));
}

const TARGET_TC = [
  {
    tropicalCyclone: "TC2632",
    typhoonNumber: "2626",
    name: "台風第26号",
    englishName: "Surigae",
    position: "北緯23.2度 東経126.9度付近",
    pressure: 990,
    maxWindSpeed: 30,
  },
];

describe("fetchTyphoons", () => {
  test("attaches the parsed detail forecast to drafts with a tropical cyclone id", async () => {
    const requested: string[] = [];
    const fetchJson = async (url: string): Promise<unknown> => {
      requested.push(url);
      if (url === TYPHOON_URL) return TARGET_TC;
      if (url.endsWith("/TC2632/specifications.json")) return fixture("jma-typhoon-specifications-tc2632.json");
      throw new Error(`unexpected url: ${url}`);
    };
    const drafts = await fetchTyphoons(fetchJson);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].tcId, "TC2632");
    assert.ok(drafts[0].forecast);
    assert.equal(drafts[0].forecast.length, 7);
    assert.equal(drafts[0].forecast[0].stormWarning[0].rangeKm, 55);
    assert.deepEqual(requested, [
      TYPHOON_URL,
      "https://www.jma.go.jp/bosai/typhoon/data/TC2632/specifications.json",
    ]);
  });

  test("a failed detail fetch keeps the typhoon itself (forecast stays null)", async () => {
    const fetchJson = async (url: string): Promise<unknown> => {
      if (url === TYPHOON_URL) return TARGET_TC;
      throw new Error("404");
    };
    const drafts = await fetchTyphoons(fetchJson);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].tcId, "TC2632");
    assert.equal(drafts[0].forecast, null);
  });

  test("no tropical cyclone id means no detail fetch", async () => {
    const requested: string[] = [];
    const fetchJson = async (url: string): Promise<unknown> => {
      requested.push(url);
      return [{ name: "熱帯低気圧a", centerPressure: 1002 }];
    };
    const drafts = await fetchTyphoons(fetchJson);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].tcId, null);
    assert.equal(drafts[0].forecast, null);
    assert.deepEqual(requested, [TYPHOON_URL]);
  });
});
