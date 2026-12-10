import { describe, expect, it } from "vitest";
import { timeMapper, bodyFit, compareRows } from "@/lib/swingCompare";
import { BLAZE_NAMES, type PackedFrame } from "@/lib/swingReplay";
import { drillsForMetric, drillsForSequence, MAPPED_DRILL_NAMES } from "@/lib/swingDrills";
import { LIBRARY } from "@/lib/library";
import { METRICS } from "@/lib/swingBaseline";

describe("timeMapper", () => {
  const a = [{ key: "P1", t: 1000 }, { key: "P4", t: 1900 }, { key: "P7", t: 2200 }];
  const b = [{ key: "P1", t: 500 }, { key: "P4", t: 1700 }, { key: "P7", t: 2100 }];
  const map = timeMapper(a, b);

  it("maps each shared position onto the other swing's", () => {
    expect(map(1000)).toBe(500);
    expect(map(1900)).toBe(1700);
    expect(map(2200)).toBe(2100);
  });

  it("stretches the time between positions", () => {
    expect(map(2050)).toBe(1900); // halfway through each downswing
  });

  it("runs at the same rate outside the shared positions", () => {
    expect(map(800)).toBe(300);
    expect(map(2500)).toBe(2400);
  });

  it("ignores positions only one swing has, and is the identity with none shared", () => {
    expect(timeMapper([{ key: "P9", t: 5 }], [{ key: "P2", t: 9 }])(123)).toBe(123);
  });
});

// a body at address: hips at (hx, 600), shoulders `torso` pixels above
function packedBody(hx: number, torso: number): PackedFrame[] {
  const k = new Array(33 * 3).fill(0);
  const put = (n: string, x: number, y: number) => {
    const i = BLAZE_NAMES.indexOf(n as (typeof BLAZE_NAMES)[number]);
    k[i * 3] = x; k[i * 3 + 1] = y; k[i * 3 + 2] = 0.9;
  };
  put("left_hip", hx + 20, 600); put("right_hip", hx - 20, 600);
  put("left_shoulder", hx + 30, 600 - torso); put("right_shoulder", hx - 30, 600 - torso);
  return [{ t: 0, k }, { t: 100, k }];
}

describe("bodyFit", () => {
  it("puts the other golfer's hips on this golfer's and scales to their torso", () => {
    const fit = bodyFit(packedBody(300, 200), 0, packedBody(500, 100), 0)!;
    expect(fit(500, 600)).toEqual([300, 600]); // hips onto hips
    expect(fit(500, 500)).toEqual([300, 400]); // shoulders, scaled ×2
  });

  it("gives up rather than guess without both bodies", () => {
    expect(bodyFit(packedBody(300, 200), 0, [], 0)).toBeNull();
  });
});

describe("compareRows", () => {
  it("compares only measurements both camera angles can make", () => {
    const rows = compareRows({ tempo: 3, hipSwayTop: 4 }, "face", { tempo: 2.5, spineBendAddress: 40 }, "dtl");
    expect(rows.map((r) => r.def.key)).toEqual(["tempo"]);
    expect(rows[0].diff).toBe(0.5);
  });

  it("keeps a row one swing has, with no change shown", () => {
    const rows = compareRows({ shoulderTurnTop: 90 }, "face", {}, "face");
    expect(rows).toHaveLength(1);
    expect(rows[0].diff).toBeNull();
  });
});

describe("drill links", () => {
  it("every drill named exists in the library", () => {
    const names = new Set(LIBRARY.flatMap((g) => g.drills.map((d) => d.name)));
    for (const n of MAPPED_DRILL_NAMES) expect(names.has(n), n).toBe(true);
  });

  it("only out-of-range readings get a drill", () => {
    for (const m of METRICS) expect(drillsForMetric(m.key, "in")).toEqual([]);
    expect(drillsForMetric("shoulderTurnTop", "low")[0].name).toBe("Turn your back on the target");
  });

  it("a sequence that starts from the hips needs no drill; one that doesn't gets one", () => {
    expect(drillsForSequence(["hips", "shoulders", "arms"])).toEqual([]);
    expect(drillsForSequence(["shoulders", "hips", "arms"])[0].name).toBe("Sync arm-swing with body-turn");
  });
});
