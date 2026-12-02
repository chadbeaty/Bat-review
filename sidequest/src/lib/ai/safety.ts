import type { Quest } from "../quests/types";

/*
  Safety rules for AI-written quests. A quest is dropped if it involves anything on the hard-no list, and gets the
  standard safety line added where water, heat or streets are involved and the model forgot to say so.
  These rules run on every AI quest; the library is written by hand to the same rules.
*/

const HARD_NO: [RegExp, string][] = [
  [/\b(matches|lighter|candles?|bonfire|campfire|fire ?pit|fireworks?|sparklers?|blowtorch|flame)\b/i, "open flame"],
  [/(?<!(butter|plastic|table) )\b(knife|knives)\b|\b(blades?|razors?|box cutter|axe|hatchet|handsaw|power tools?)\b/i, "blades"],
  [/\b(gun|guns|bb gun|airsoft|pellet|slingshot|bow and arrow|archery)\b/i, "weapons"],
  [/\b(bleach|ammonia|drain cleaner|dry ice|lye|gasoline|lighter fluid|rubbing alcohol)\b/i, "dangerous chemicals"],
  [/\b(alcohol|beer|wine|cocktail|vape|cigarette|cannabis|medicine|pills?)\b/i, "adult substances"],
  [/\b(roof|rooftop|ladder|tree ?climb(ing)?|climb (a|the) tree|balcony)\b/i, "falls from height"],
  [/\b(trampoline (flip|backflip)|backflip|parkour)\b/i, "risky stunts"],
  [/\b(swim alone|unsupervised|without (an? )?(adult|grown-?up)|talk to strangers|hitchhik|knock on strangers)\b/i, "unsupervised risk"],
  [/\b(play in the (street|road)|on the highway|train tracks?|railroad)\b/i, "traffic"],
  [/\b(prank call|steal|trespass|graffiti|vandal)\b/i, "not okay"],
];

const NEEDS_NOTE: [RegExp, RegExp, string][] = [
  [/\b(pool|lake|river|ocean|creek|pond|bath ?tub|beach|wading)\b/i, /(arm'?s reach|supervis|watch)/i, "Stay within arm's reach of any child near water, even shallow water."],
  [/\b(oven|stove|stovetop|boil|hot water|baking|bake)\b/i, /(grown-?up|adult)/i, "A grown-up handles the oven, stove and anything hot."],
  [/\b(street|sidewalk|crosswalk|parking lot|neighborhood walk)\b/i, /(hold hands|cross|traffic)/i, "Hold hands near streets. A grown-up decides when it's safe to cross."],
  [/\b(scissors|cut out|cutting)\b/i, /(safety scissors|grown-?up)/i, "Little ones use safety scissors; a grown-up does any cutting with real blades."],
  [/\b(beads?|marbles?|coins?|buttons?|small (toys|pieces|parts))\b/i, /chok/i, "Small parts are a choking risk for kids under 3."],
];

function text(q: Quest): string {
  return [q.title, q.tagline, ...q.supplies, ...q.steps.flatMap((s) => [s.title ?? "", s.text, s.tip ?? ""])].join(" \n ");
}

export function checkSafety(q: Quest, youngest?: number): { ok: true; quest: Quest } | { ok: false; reason: string } {
  const t = text(q);
  for (const [re, reason] of HARD_NO) if (re.test(t)) return { ok: false, reason };
  if (youngest !== undefined && q.ages.min > youngest) return { ok: false, reason: "too old for the youngest child" };
  const safety = [...q.safety];
  const all = `${t} ${safety.join(" ")}`;
  for (const [trigger, covered, note] of NEEDS_NOTE) if (trigger.test(t) && !covered.test(all) && safety.length < 6) safety.push(note);
  return { ok: true, quest: { ...q, safety } };
}
