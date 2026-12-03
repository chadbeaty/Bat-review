import { describe, expect, it } from "vitest";
import { BAT_BRANDS, BAT_CERTS, BAT_MODEL_COUNT, catalogBrand, catalogModel, searchCatalog } from "@/lib/batcatalog";

describe("bat catalog", () => {
  it("covers the slowpitch brands and hundreds of models", () => {
    const names = BAT_BRANDS.map((b) => b.brand);
    for (const b of ["Anarchy", "Axe", "Combat", "DeMarini", "Easton", "Louisville Slugger", "Marucci", "Miken", "Monsta", "Short Porch", "Suncoast", "Victus", "Worth"]) {
      expect(names).toContain(b);
    }
    expect(BAT_MODEL_COUNT).toBeGreaterThan(400);
  });

  it("is sorted and has no duplicate models within a brand", () => {
    const names = BAT_BRANDS.map((b) => b.brand);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base", numeric: true })));
    for (const b of BAT_BRANDS) {
      const ms = b.models.map((m) => m.name.toLowerCase());
      expect(new Set(ms).size, b.brand).toBe(ms.length);
    }
  });

  it("only uses known loads and stamps", () => {
    for (const b of BAT_BRANDS)
      for (const m of b.models) {
        for (const l of m.loads ?? []) expect(["end-loaded", "half-end", "balanced"]).toContain(l);
        for (const c of m.certs ?? []) expect(BAT_CERTS as readonly string[]).toContain(c);
      }
  });

  it("finds brands and models regardless of case and punctuation", () => {
    expect(catalogBrand("miken")?.brand).toBe("Miken");
    expect(catalogBrand("louisville  slugger")?.brand).toBe("Louisville Slugger");
    expect(catalogModel("Miken", "freak primo")?.name).toBe("Freak Primo");
    expect(catalogModel("Miken", "Not a bat")).toBeNull();
    expect(catalogBrand("Acme")).toBeNull();
  });

  it("searches brand and model together, base model first", () => {
    const r = searchCatalog("freak primo");
    expect(r[0]).toMatchObject({ brand: "Miken", model: { name: "Freak Primo" } });
    expect(searchCatalog("miken kp23").every((h) => h.brand === "Miken")).toBe(true);
    expect(searchCatalog("melee")[0].model.name).toBe("Melee");
    expect(searchCatalog("")).toEqual([]);
    expect(searchCatalog("zzzz not a bat")).toEqual([]);
  });
});
