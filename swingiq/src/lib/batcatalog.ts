import type { BatBalance } from "./store/types";

/**
 * Gapper's slowpitch bat catalog: brands and models a hitter can pick instead of typing.
 *
 * Built 2026-12 from the USSSA licensed slowpitch/senior manufacturer lists (as of 3/14/2026 and 11/23/2025),
 * the brands' own stores (Anarchy, Axe, Monsta, Proton) and the slowpitch catalogs at Smash It Sports and
 * Headbanger Sports, plus well-known older models still common at the field. Lengths, weights, years and
 * one-piece/two-piece builds are collapsed into one entry per model. Anything missing can still be typed in
 * ("Not listed"), so this list never blocks saving a bat.
 *
 * Shorthand for compact entries: loads E = end-loaded (incl. Maxload, Supermax, XL, Ya Ya, Big Boy, Motherload),
 * H = half-ounce / mid load, B = balanced. Stamps U = USSSA, A = USA/ASA, N = NSA, I = ISA, S = SSUSA senior.
 * Loads and stamps are what the model is sold in; the player can still change them on the form.
 */

export const BAT_CERTS = ["USSSA", "USA/ASA", "NSA", "ISA", "SSUSA (senior)", "Multi-stamp", "Other"] as const;

export type CatalogModel = {
  name: string;
  /** Load options this model comes in (first is the most common). */
  loads?: Exclude<BatBalance, "unknown">[];
  /** Stamps this model comes in (first is the most common). */
  certs?: string[];
};
export type CatalogBrand = { brand: string; models: CatalogModel[] };

const LOAD: Record<string, Exclude<BatBalance, "unknown">> = { E: "end-loaded", H: "half-end", B: "balanced" };
const CERT: Record<string, string> = { U: "USSSA", A: "USA/ASA", N: "NSA", I: "ISA", S: "SSUSA (senior)" };

/** "Name|EB|UA" → model. Loads and stamps are optional. */
function parse(entry: string): CatalogModel {
  const [name, l = "", c = ""] = entry.split("|");
  const m: CatalogModel = { name: name.trim() };
  if (l) m.loads = [...l].map((k) => LOAD[k]).filter(Boolean);
  if (c) m.certs = [...c].map((k) => CERT[k]).filter(Boolean);
  return m;
}

const RAW: Record<string, string[]> = {
  Anarchy: [
    "100 Proof|E|U", "1776|E|A", "22 A Day|EH|UAS", "33 Forever||UAS", "All Aloha|E|UA", "All Love|E|UAS", "Always Humble|B|UAS",
    "Ambush|E|U", "America|E|UAS", "American|E|A", "Annihilation|E|S", "Apocalyptic|E|U", "Archaic|E|U", "Atomic|E|UA",
    "Aurora|B|UAS", "Autism Awareness|EBH|UAS", "Awakening|E|AS", "Baked|EH|UA", "Bazooka|E|UAS", "Bazooka Grape Edition|E|UAS",
    "Bazooka Pink Edition|E|UAS", "Beer|E|U", "Blizzard|E|S", "Blood Money|E|U", "Bloodline|E|UAS", "Bowser|E|US", "BR14|E|S",
    "Brownie|E|U", "Bubble Bubble|BE|UA", "Busch Apple|E|UAS", "Busch Lime|E|UAS", "Cammed|E|S", "Carpe Diem|E|A",
    "Cerberus|EH|UA", "Childhood Cancer|E|UA", "Chomper|E|UA", "Code Green|B|UA", "Code Red|E|UA", "Como La Flor|E|U",
    "Crush Cancer|E|UA", "Demon|E|A", "Demon Black|E|A", "Demon Fire|E|A", "Demon LC|E|A", "Dia De Los Muertos|E|UA", "Diablo|E|S",
    "Disciple||A", "Don't Blink|E|UA", "Doodlebob|E|UA", "Double Dip Cookie Dough|E|UA", "Double Dip Cookies n Cream|E|UA",
    "Double Dip Mint Chocolate Chip|E|A", "Double Dip Neapolitan|E|UAS", "Double Dip Peanut Butter|E|UAS", "Double Dip Strawberry|E|UA",
    "El Capitan|E|S", "El Capitan 2.0|E|S", "El Capitan Black|E|UAS", "El Capitan Whiteout|E|S", "Every Child Matters|E|UA",
    "Fenrir|E|UA", "Fireball|E|UAS", "Firestick|E|UA", "Flip|EB|U", "Flip Money|EB|UA", "Foolish|EB|S", "Four Horsemen|E|U",
    "Free Smoke|E|UAS", "Fresh|E|UAS", "GAS|E|US", "GAS Nimmo|E|S", "GAS Pearson|E|U", "Gimmiedat|E|U", "GOAT|EB|UA", "God Mode|E|UA",
    "Groovy|B|UAS", "Hades|E|UA", "Happy Holidays from Whoville|E|UA", "Helix|E|U", "Hellfire Club|E|UA", "Invictus|E|S", "Jekyll|E|A",
    "Jester|E|UA", "Joker|E|UAS", "Keep Going|E|UA", "Killshot|E|UAS", "King of Kings|EB|U", "Kings of Anarchy|E|UA", "Klutch|EB|U",
    "Lemonhead|E|UAS", "Magic Mike|E|UA", "McQuades|E|A", "Memento Mori|E|UA", "Mic Drop|E|U", "Minotaur|E|UA", "Moon Child|E|U",
    "Mountain Dawe|B|UA", "MPT|E|U", "Nation||U", "Naughty or Nice|E|UA", "New Beginnings|E|U", "Nimmo|E|US", "Nitrous|E|US",
    "OG|EB|S", "OGKP|E|U", "Ol' Reliable|E|UA", "Open Szn|E|UAS", "Outkast|E|S", "Pasifika|E|UA", "Pathfinder|E|U", "Performer|E|S",
    "Phat Boy|E|U", "Pigskin|E|UAS", "Pineapple X|E|UA", "Pink|B|U", "Pitbull||A", "Poseidon|B|UA", "Prototype|EB|U",
    "Psychedelic|E|UA", "PTSD Awareness|E|UAS", "Pura Calidad|E|U", "Purge|E|U", "Radioactive|E|US", "Reawakening||A", "Rebellion||A",
    "Reign|E|A", "Relentless|E|UA", "Retro Man|E|UAS", "Rosa Reaper|E|UA", "Salvation|E|UA", "Samurai|E|UAS", "Save 2nd Base|E|UA",
    "Seven|E|UA", "Shatter|E|U", "Shock & Dawe|B|UA", "Slick|E|UA", "Slick v2|E|UA", "Solo|E|U", "Sour Diesel|E|UA",
    "Still Dangerous|E|S", "Streets|E|U", "Subzero|E|U", "Syndicate|E|UA", "Tank|E|U", "Team Omen|E|S", "Temptation|E|UA",
    "Texas Smoke|E|U", "Thin Blue Line|E|UAS", "Thin Red Line|E|UAS", "Too Hefty|E|UA", "Trebellion|E|UAS", "Tribe|E|U",
    "Trick or Treat|E|UA", "Two Face|E|UA", "Unbroken Rose|E|UA", "Vibranium|E|UA", "Viper|EB|U", "Vittoria|E|U", "War Club|E|U",
    "War Ready|E|US", "War Ready Spec Ops|E|UAS", "Wet N Wild|E|UA", "Whaley|E|UAS", "Whatabat||U", "Young Money|E|UA", "Zeus|E|UA",
  ],
  Axe: [
    "Dabacle|HB|UA", "Disturbance|HEB|AS", "Disturbance Kyle Pearson|H|A", "Fury Bravo|HEB|U", "Fury Bravo 1 Piece|H|U",
    "Fury Bravo i57 Team Edition|H|U", "Fury Bravo Joey Kampfer|H|U", "Fury Bravo John Radich|H|U", "Fury Bravo Justine Smith|B|U",
    "Fury Bravo Money Mac Rio Edition|H|U", "Fury Bravo OG KP|H|U", "Fury Bravo Zane Migues|E|U", "Avenge|EB|UA", "Element|EB|UA",
  ],
  "Boombah Pure": [
    "Boom Load (Royal Blue)|E|U", "Nuke Load (Red)|E|U", "Nuke Load (Orange)|E|U", "Balanced (Teal)|B|U", "Balanced (Purple)|B|U",
    "Ciara Lovato \"Yang\"|E|U", "Vanessa Owsley \"Yin\"|E|U", "Kylee Studioso \"Double Shot\"|E|U", "WOC Boom|E|U", "Strike Eagle||S",
  ],
  "California Bat Company": ["California Blue||S", "California Love||S"],
  Combat: [
    "CR1 Badman (Bradley Jones)|E|U", "CR1 Coastal (Bradley Jones)|E|UA", "CR1 Cookie Jar (Bradley Jones)|E|UA",
    "CR1 Country Club|BE|U", "CR1 Midnight Rodeo (Bradley Jones)|E|U", "CR1 Mint Militia (Bradley Jones)|E|U",
    "CR1 Outdoor \"Big Barrels\" (Bradley Jones)|E|U", "CR1 Outdoor \"Shooters Shoot\" (Bradley Jones)|E|UA", "CR1 Rodeo|BE|U",
    "Sinister|EB|UA",
  ],
  DeMarini: [
    "Caligold Midload|H|S", "Corndog|E|U", "El Mero Mero|E|U", "Flipper|E|A", "Flyswatter Midload|H|S", "Island Kings|E|U",
    "Juggy|E|A", "Juggy Extended|E|A", "Kingpin Midload|H|S", "Mercy|E|A", "Merciless|E|A", "Silva Gorilla|E|S", "Stadium|E|U",
    "The Culture|E|U", "The Standard|H|U", "Twisted Mistress|EH|U", "Twisted Mistress Jeremy Yates|E|U",
    "Twisted Mistress V2 Jeremy Yates|E|U", "Ultimate Weapon|E|UA", "Vanilla Gorilla Jason Magnum|E|U", "Steaktastic|E|U",
  ],
  Dudley: [
    "Lightning Legend|E|UN", "Lightning Legend Player Series McSadler|E|S", "Lightning Legend Retro 2.0|EB|S",
    "Undertaker Player Series|E|U",
  ],
  Easton: [
    "Alpha|EB|UA", "Empire|E|S", "Empire Dennis Rulli|E|S", "Empire Greg Connell|E|S", "Empire Mike Foster|E|S", "Fire Flex|E|U",
    "Hammer|E|UA", "Hype Fire|E|UA", "Marsh|E|UA", "Power Brigade|E|U", "Rebel|E|UA", "Rival|E|UA", "Ronin|E|UA", "Salvo|E|UA",
    "Stealth|E|U", "Stealth Camo|E|U", "Synergy|E|UA", "Synergy Throwback|E|UA", "Tantrum|EB|UAS", "Tantrum Black|E|UA",
    "Tantrum Gold|E|U", "Tantrum Greg Connell|E|US", "Tantrum Negotiator|E|UA", "Tantrum World Series Edition|E|U", "Thing|E|U",
  ],
  "Evil Sports": ["BamBoom Diablo (hybrid wood)", "BamBoom OG (hybrid wood)"],
  Ikonic: ["B Ikonic Balanced|B|U", "EMC 2|E|U", "FireCracker|E|U", "Suicide Awareness Prevention|E|U"],
  "Juno Athletics": [],
  "Louisville Slugger": [
    "Genesis|BE|U", "Genesis Adam Ussery|E|U", "Genesis APG|E|U", "Genesis Ice Cream|EB|U", "Genesis Ice Cream 3rd Edition|E|U",
    "Genesis Ironman|B|U", "Genesis Justin Lutheran|E|U", "Genesis Love The Moment|E|U", "Genesis Mangia Mangia|E|U",
    "Genesis Matt Brady|E|U", "Genesis Scott Hartling|E|U", "Genesis Splatter|B|U", "Genesis Stripes|E|U",
    "Genesis Tyler Marshburn|E|U", "Genesis VICE|E|U", "KK41|E|U", "Super Z|EB|UA", "Z1000|EB|UA",
  ],
  Marucci: [
    "Block Party|EB|U", "CAT 1776|E|A", "Chocolate Crush|EB|UA", "Cypher|E|US", "Cypher V2|E|US", "Cypher V2 Brad Reckart|E|S",
    "Cypher V2 Fiana Finau|E|U", "Driipped|E|U", "Driippy|E|A", "Driippz|E|U", "Gridlock|E|UAS", "Neon Pencil|E|U",
    "NY Yankees|E|U", "Rckless|EB|UAS", "Rckless Camo|E|UA", "Rckless Cream Rewind|E|U", "Rckless Resmondo|E|U",
  ],
  Miken: [
    "Blueline|E|U", "DC41|E|U", "DC41 Supermax|E|U", "Freak|EB|UA", "Freak 12 Throwback|E|S", "Freak 23|E|UA", "Freak 30|E|U",
    "Freak Black|E|UA", "Freak Cancer Awareness|E|UA", "Freak Dirty Money|E|UA", "Freak Gold|E|UA", "Freak Lucky 8|E|U",
    "Freak Platinum|B|UA", "Freak Primo|EB|UA", "Freak Purple|E|UA", "Freak Splatter|EB|UA", "Freak Whiteout|E|U",
    "Freak12|E|U", "Freakadelic|E|UA", "FreakZilla|E|UA", "HB12|E|UA", "HEROES Caledonia Fire|B|U", "Hot Sauce|E|U", "JR9 Supermax|E|U",
    "KP23|E|UA", "KP23 Neon|E|UA", "KP23 Pro|E|U", "Lucky 8|E|U", "M2950 Pro (bamboo/maple wood)", "MV1|E|U",
    "Psycho|E|UA", "Psycho Throwback|E|UA", "Riot|E|U", "Super Freak Highlighter|E|UA", "Tunnel 2 Towers|E|U",
    "Ultra|E|S", "Ultra II|E|S", "Ultra Gamer Series|E|S", "Ultra Gamer Bob O'Brien|E|S", "Ultra Gamer Johnny Bailey JB26|E|S",
    "Ultra Gamer Mike Dill MD22|EB|S", "Ultra Gamer Mike Macenko|E|S", "Velo|EB|UA",
  ],
  Mizuno: ["Crush Andy Purcell|E|U", "Logan Rogers|E|U", "Terry Lambright|E|U"],
  Monsta: [
    "DNA|E|A", "DNA Comp Series|E|A", "KoD Comp Series|E|A", "Mad Hatter|E|U", "Platinum DNA|E|A", "SB-1|E|A", "SB-2|E|A",
    "Torch|EHB|USA", "Torch Comp Series|E|A", "Torch Rasta|HB|U", "Torch Vice|H|U", "Trippin'|E|U", "Trippin' David Johnson|E|U",
    "Trippin' Tanner Gilmore|E|U",
  ],
  Onyx: ["Big Chef \"The Kitchen\"|E|U"],
  Proton: [
    "98.0", "AtomCam", "Buttercam", "DT34", "Hot Butter After Dark", "Legacy Inverse", "Legacy Series 3", "Roadrunner",
    "Series 3 Big Jon", "Series 3 Harvey", "Series 3 Herren", "Series 3 Neon", "Series 3 Roxby", "Series 3 Streets",
    "Series 3 WeeHoo", "Series 4 Hot Butter", "Series 4 Unique Abilities", "Series 4 WeeHoo", "Series 4 Yee Yee", "The Ervine Semicolon",
  ],
  "Short Porch": [
    "Aim Higher|E|U", "Angry Troll|E|U", "B*Power|B|U", "Bah, Humbug!|E|U", "Banana Milkshake|B|U", "Blackout X|E|U",
    "Blackout X Monster|E|U", "Blackout X Noah Coleman|E|U", "Blueberry Jawbreaker|E|U", "BombPop Jawbreaker|E|U", "Cheeseburger|E|U",
    "Chili Dipper Kevlar|E|U", "DDT|E|U", "DDT Autism Stay Cool|E|U", "DDT Bayou Brandon Murray|E|U", "DDT Blackout|E|U",
    "DDT Caged|E|U", "DDT Dave Velasquez|E|U", "DDT Hot|E|U", "DDT Kevlar Alan Hancock Jawbreaker|E|U", "DDT Scared|E|U",
    "Fat Guy BP|E|U", "Hell's Jalapeno|E|U", "Horror Shop|E|U", "Hot Chicken|B|U", "Jawbreaker|E|U", "Kevlar Brew Town|E|U",
    "Kevlar Milkshake|B|U", "Kevlar MoonDoggy|E|U", "Kevlar Platano Power|E|U", "KV25|B|U", "Mike Macenko Big Cat|E|S",
    "Mint Milkshake|B|U", "Nightlight|E|U", "One Hot Mama|E|U", "Peach Jawbreaker|E|U", "Player Brandon Murray|E|U",
    "Psycho Tomato|E|U", "Recipe DDT|E|U", "Scared Summer Series|EB|U", "Sour Apple Jawbreaker|E|U", "Sour Grape|E|U",
    "Sour Pickle Juice|E|U", "Tax Man|E|U", "The BOB Kevlar Bob Downs|E|U", "Wig Popper|EB|U", "Wig Popper Shawn Thompson|E|U",
    "X Girlfriend|E|U",
  ],
  Suncoast: [
    "Melee|EB|U", "Melee 3|EB|U", "Melee 4 Megaload|E|U", "Melee Diamond OG|EB|U", "Melee Diamond Pro Elite|EB|U",
    "Melee Fleadog Edition|E|U", "Melee Max 2|B|U", "Melee Max 3|EB|U", "Melee Megaload|E|U", "Melee Superload|E|U",
    "Ruckus|EB|UA", "Ruckus Max|EB|UA", "Ruckus Max Megaload|E|U", "Ruckus Resurgence|EB|U",
  ],
  Victus: [
    "Beacon|E|U", "Beacon Bomb Pop|E|U", "Beacon Copper|B|S", "Beacon Gold|E|U", "Beacon Neon|E|UA", "Beacon Silver|E|U",
    "Beacon Stars and Stripes|E|A", "Beacon Travis Clark|E|U", "Black Pencil|E|U", "Drop The Mic|E|U", "LA Dodgers|E|U",
    "NOX|EB|U", "Obsession JT|E|U", "Obsession Sarah Davis|E|U", "Obsession Steele Lewis|E|U", "Pencil Neon Pink|E|A",
    "Uncle Lucky|E|US", "Uncle Lucky Travis Clark|E|US", "Vandalized|E|UA", "Vibe|EB|UA", "Vibe 14|E|A", "Vibe 36|E|U",
    "Vibe 44|E|S", "Yellow Pencil|E|U",
  ],
  Worth: [
    "2 Legit XL|EB|UA", "AT18 Alan Tanner Gamer|E|S", "Bedlam|EB|UA", "Bedlam Black XL|E|UA", "Bedlam Gamer XL|E|S",
    "Bedlam Gold XL|E|U", "Bedlam Josh Riley|E|UA", "Bedlam Phil Matte|EB|UA", "EST|E|UA", "Krecher XL|E|U",
    "Krecher XL Jeremy Fry|E|U", "Legit|E|UA", "Legit Highlighter XL|E|U", "Legit Watermelon|E|U", "Mach 1|EB|UA",
    "Mayhem|EB|UA", "Mayhem 312|E|U", "Mutant XXL|E|U", "Mutant Purple Haze XXL|E|U", "Powercell XXL|E|U", "Resmondo|E|U",
    "Silverback XLT|E|U", "Thumper XL|E|U", "Watermelon Throwback XL|E|UA",
  ],
  "Wood (any brand)": ["Bamboo", "Bamboo/maple", "Brett Bros Thunder", "BamBooBat", "Maple"],
};

const byName = (a: string, b: string) => a.localeCompare(b, "en", { sensitivity: "base", numeric: true });

/** Every brand A–Z, each with its models A–Z. */
export const BAT_BRANDS: CatalogBrand[] = Object.entries(RAW)
  .map(([brand, models]) => ({ brand, models: models.map(parse).sort((a, b) => byName(a.name, b.name)) }))
  .sort((a, b) => byName(a.brand, b.brand));

export const BAT_MODEL_COUNT = BAT_BRANDS.reduce((n, b) => n + b.models.length, 0);

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();

export function catalogBrand(brand: string): CatalogBrand | null {
  const k = norm(brand);
  if (!k) return null;
  return BAT_BRANDS.find((b) => norm(b.brand) === k) ?? null;
}

export function catalogModel(brand: string, model: string): CatalogModel | null {
  const b = catalogBrand(brand);
  const k = norm(model);
  if (!b || !k) return null;
  return b.models.find((m) => norm(m.name) === k) ?? null;
}

/** Search brand + model together ("freak primo", "miken kp", "melee"). Every word must match; best matches first. */
export function searchCatalog(query: string, limit = 8): { brand: string; model: CatalogModel }[] {
  const words = norm(query).split(" ").filter(Boolean);
  if (!words.length) return [];
  const hits: { brand: string; model: CatalogModel; rank: number }[] = [];
  for (const b of BAT_BRANDS) {
    const bn = norm(b.brand);
    for (const m of b.models) {
      const mn = norm(m.name);
      const hay = `${bn} ${mn}`;
      if (!words.every((w) => hay.includes(w))) continue;
      // Model names that start with the first word rank first, then shorter names (the base model before its editions).
      const rank = (mn.startsWith(words[0]) ? 0 : hay.split(" ").some((t) => t.startsWith(words[0])) ? 1 : 2) * 1000 + mn.length;
      hits.push({ brand: b.brand, model: m, rank });
    }
  }
  return hits
    .sort((a, b) => a.rank - b.rank || byName(a.brand, b.brand))
    .slice(0, limit)
    .map(({ brand, model }) => ({ brand, model }));
}
