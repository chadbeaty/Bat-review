import { z } from "zod";
import { QuestSchema, type Quest } from "./types";
import { rng } from "../engine/engine";

/*
  Scavenger Hunt Builder. Builds an age-appropriate hunt on the device, instantly and for free.
  Reading level follows the youngest hunter: read-aloud clues under 6, simple clues 6-7, riddles 8+.
  Every location has its own safety notes. Custom AI themes (e.g. "dinosaurs") are a premium add-on that runs
  through the AI route and falls back to this builder if the AI is unavailable.
*/

export const HUNT_PLACES = ["house", "backyard", "park", "neighborhood", "car", "store"] as const;
export const HUNT_THEMES = ["mixed", "colors", "shapes", "nature", "senses", "alphabet", "opposites"] as const;
export type HuntPlace = (typeof HUNT_PLACES)[number];
export type HuntTheme = (typeof HUNT_THEMES)[number];

export const HuntRequestSchema = z.object({
  where: z.enum(HUNT_PLACES),
  theme: z.enum(HUNT_THEMES),
  items: z.union([z.literal(6), z.literal(10), z.literal(15)]),
  ages: z.array(z.number().int().min(2).max(17)).max(10),
  seed: z.number().int(),
});
export type HuntRequest = z.infer<typeof HuntRequestSchema>;

export const HUNT_PLACE_LABEL: Record<HuntPlace, string> = {
  house: "Inside the house",
  backyard: "Backyard",
  park: "At the park",
  neighborhood: "Neighborhood walk",
  car: "Car ride",
  store: "Grocery store",
};

/** [themes, simple clue, riddle (8+)] */
type Item = [HuntTheme[], string, string];

const ANY: Item[] = [
  [["colors"], "something red", "Something the color of a fire truck, but much smaller."],
  [["colors"], "something blue", "Something the color of the sky on a good day."],
  [["colors"], "something yellow", "Something as yellow as a banana that isn't a banana."],
  [["colors"], "something green", "Something green that isn't a plant. Tricky."],
  [["colors"], "something purple", "Something purple. Grape-colored counts."],
  [["colors"], "something with stripes", "Something with at least three stripes."],
  [["shapes"], "something round", "Something round you could roll across the floor."],
  [["shapes"], "something square", "Something with four equal sides."],
  [["shapes"], "a triangle", "Something with exactly three corners."],
  [["shapes"], "a circle inside a circle", "Something with a circle inside a circle."],
  [["senses"], "something soft", "Something softer than your cheek."],
  [["senses"], "something that makes a sound", "Something that makes a noise when you touch it, but isn't a button."],
  [["senses"], "something bumpy", "Something bumpy enough to feel with your eyes closed."],
  [["senses"], "something shiny", "Something shiny enough to see yourself in."],
  [["opposites"], "something tiny and something huge", "Two things: one that fits in your fist and one you can't lift."],
  [["opposites"], "something hot and something cold (look, don't touch)", "One thing that's meant to be warm and one that's meant to be cold. Look only."],
  [["opposites"], "something heavy and something light", "Find a heavy thing and a light thing that are the same color."],
  [["alphabet"], "something that starts with B", "Something that starts with B and is not a ball."],
  [["alphabet"], "something that starts with S", "Something that starts with S and ends with S."],
  [["alphabet"], "something that starts with your first letter", "Something that starts with the first letter of your name."],
  [["alphabet"], "something that starts with M", "Something starting with M that you'd find in a kitchen or a park."],
];

const PLACES: Record<HuntPlace, Item[]> = {
  house: [
    [["mixed"], "a spoon", "I have a bowl but no soup, a handle but no door."],
    [["mixed"], "something with a face on it", "Something with eyes that can't see."],
    [["mixed"], "a sock with no partner", "My twin is missing. Find me in the land of lost laundry."],
    [["mixed", "senses"], "something that smells good", "Something that smells better than your shoes."],
    [["mixed"], "a book with an animal on the cover", "A story that starts with a creature on the outside."],
    [["mixed"], "something that tells time", "I have hands but can't clap."],
    [["mixed"], "a key", "I open doors but I'm not a hand."],
    [["mixed", "shapes"], "a pillow", "I hold your head every night but never complain."],
    [["mixed"], "something older than you", "Something in this house that's older than you are."],
    [["mixed"], "something that uses batteries", "Something that stops working when its tiny power cans run out."],
    [["mixed"], "a hat", "I sit on top of you but I'm not a bird."],
    [["mixed", "senses"], "something fuzzy", "Something fuzzy that isn't alive."],
  ],
  backyard: [
    [["nature", "mixed"], "a leaf bigger than your hand", "A leaf that could cover your whole palm."],
    [["nature", "mixed"], "a smooth rock", "A stone so smooth it might have been in a river."],
    [["nature", "mixed"], "a stick shaped like a letter", "A stick that looks like a letter of the alphabet."],
    [["nature", "senses"], "something that smells like outside", "Something that smells like rain, grass or dirt."],
    [["nature", "mixed"], "a flower (look, don't pick)", "Something colorful that bees visit. Look only."],
    [["nature", "mixed"], "a feather", "Something a bird left behind."],
    [["nature", "mixed"], "a bug (look, don't touch)", "A creature with six legs or more. Look only."],
    [["nature", "shapes"], "a heart-shaped leaf or rock", "Nature made a heart. Find it."],
    [["nature", "mixed"], "a spiderweb (look, don't touch)", "A sticky trap with no spider in sight, hopefully."],
    [["nature"], "three different kinds of grass or weeds", "Three plants that look alike but aren't."],
    [["nature", "mixed"], "a pinecone or seed", "A baby tree, waiting to happen."],
  ],
  park: [
    [["mixed"], "a bench with a sign or plaque", "A seat with something written on it."],
    [["nature", "mixed"], "the biggest tree", "The tree that's been here the longest."],
    [["mixed"], "a slide", "I go up by stairs and down by bottom."],
    [["nature", "mixed"], "a bird", "Something with wings that isn't an airplane."],
    [["mixed"], "a trash can (and put one piece of litter in it)", "Feed me something that doesn't belong on the ground."],
    [["nature"], "a leaf that's changed color", "A leaf that forgot to stay green."],
    [["mixed"], "someone walking a dog", "A four-legged walker with a two-legged helper."],
    [["nature", "mixed"], "a puddle or water", "A spot where the sky is reflected on the ground."],
    [["mixed", "shapes"], "a swing", "I go back and forth but never get anywhere."],
    [["nature", "mixed"], "a squirrel", "A fluffy-tailed acrobat."],
  ],
  neighborhood: [
    [["mixed"], "a mailbox", "I eat letters but I'm never full."],
    [["mixed", "alphabet"], "a house number with a 3 in it", "An address with a 3 hiding in it."],
    [["mixed"], "a cat in a window", "A furry face watching from inside."],
    [["mixed", "shapes"], "a stop sign", "Eight sides and one word."],
    [["mixed"], "a flag", "Something that waves without a hand."],
    [["mixed", "colors"], "a red door", "A door the color of a strawberry."],
    [["mixed"], "a garden gnome or yard decoration", "A little figure guarding a yard."],
    [["nature", "mixed"], "a tree taller than a house", "A tree that could peek on a roof."],
    [["mixed"], "a bike", "Two wheels, no engine."],
    [["mixed"], "a crack in the sidewalk shaped like a letter", "The sidewalk wrote a letter. Find it."],
  ],
  car: [
    [["mixed", "colors"], "a yellow car", "A car the color of the sun."],
    [["mixed", "alphabet"], "a license plate from another state", "A car that's a long way from home."],
    [["mixed"], "a cow, horse or dog", "An animal that isn't a bird or a bug."],
    [["mixed"], "a bridge", "Something that helps a road cross something."],
    [["mixed", "shapes"], "a round sign", "A sign with no corners."],
    [["mixed"], "a truck with more than 4 wheels", "A truck with more wheels than a car."],
    [["mixed"], "a restaurant sign", "A place where somebody else does the cooking."],
    [["mixed", "alphabet"], "a word that starts with Q", "A sign with a Q on it. Boss level."],
    [["mixed"], "a person waving", "Someone saying hello without words."],
    [["mixed"], "a water tower", "A giant cup on stilts."],
  ],
  store: [
    [["mixed", "colors"], "an orange fruit or vegetable", "Produce that's the same color as its name, maybe."],
    [["mixed"], "the biggest box of cereal", "The cereal that needs the biggest bowl."],
    [["mixed", "alphabet"], "something that starts with your first letter", "A product starting with your first letter."],
    [["mixed"], "a vegetable you've never tried", "A vegetable you can't name yet."],
    [["mixed", "shapes"], "something in a triangle package", "Something sold in a three-cornered package."],
    [["mixed"], "the coldest aisle", "The aisle where you can see your breath, almost."],
    [["mixed"], "a fruit that grows on trees", "A fruit that started life high up."],
    [["mixed", "senses"], "the best-smelling section", "Follow your nose to the best smell in the store."],
    [["mixed"], "something that costs exactly $1 or less", "A treasure worth a dollar or less. Read the price tag."],
    [["mixed"], "a food from another country", "A food with a passport."],
  ],
};

const SAFETY: Record<HuntPlace, string[]> = {
  house: ["Skip anything high up, sharp, hot, or under the kitchen sink."],
  backyard: ["Look, don't touch: bugs, mushrooms, berries and anything you can't name.", "Stay inside the yard."],
  park: ["Agree on a home base and stay where a grown-up can see you.", "Look, don't touch: bugs, mushrooms and berries."],
  neighborhood: ["Hold hands near streets. Grown-up decides when it's safe to cross.", "Look from the sidewalk; don't go into anyone's yard."],
  car: ["The driver doesn't play. A passenger keeps the list."],
  store: ["Stay with a grown-up the whole time.", "Look, don't open or squeeze anything."],
};

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Builds a hunt with a fresh random seed (for UI event handlers). */
export function buildFreshHunt(input: Omit<HuntRequest, "seed">): Quest {
  return buildHunt({ ...input, seed: Math.floor(Math.random() * 1e9) });
}

export function buildHunt(input: HuntRequest): Quest {
  const req = HuntRequestSchema.parse(input);
  const rand = rng(req.seed);
  const youngest = req.ages.length ? Math.min(...req.ages) : 6;
  const level = youngest < 6 ? "read-aloud" : youngest < 8 ? "simple" : "riddle";
  const local = PLACES[req.where];
  const themed = (items: Item[]) => (req.theme === "mixed" ? items : items.filter((i) => i[0].includes(req.theme)));
  // Generic items only fit places where you can see lots of objects up close.
  const genericOk = req.where !== "car";
  let picked: Item[];
  if (req.theme === "mixed") {
    // Mostly things that belong to this place, seasoned with a few colors and shapes.
    const own = shuffle(local, rand).slice(0, Math.ceil(req.items * 0.7));
    const extra = genericOk ? shuffle(ANY, rand) : shuffle(local.filter((i) => !own.includes(i)), rand);
    picked = shuffle([...own, ...extra].slice(0, req.items), rand);
  } else {
    let pool = [...themed(local), ...(genericOk ? themed(ANY) : [])];
    if (pool.length < req.items) pool = [...pool, ...shuffle(local.filter((i) => !pool.includes(i)), rand)];
    picked = shuffle(pool, rand).slice(0, req.items);
  }

  const clue = (i: Item) => {
    if (level === "riddle") return i[2];
    return level === "read-aloud" ? `Find ${i[1]}!` : `Find ${i[1]}.`;
  };

  const minutes = Math.round(req.items * (req.where === "car" ? 4 : 2.5) + 5);
  const themeWord = req.theme === "mixed" ? "" : ` ${req.theme}`;
  const title = `${HUNT_PLACE_LABEL[req.where].replace("Inside the house", "House")}${themeWord} hunt`.replace(/^./, (c) => c.toUpperCase());

  return QuestSchema.parse({
    key: `hunt:${req.where}:${req.theme}:${req.items}:${req.seed}`,
    source: "hunt",
    title: title.length > 3 ? title : "Scavenger hunt",
    tagline: `${req.items} things to find${level === "riddle" ? ", every clue a riddle" : level === "read-aloud" ? ", read-aloud clues for little hunters" : ""}.`,
    category: "scavenger-hunt",
    tags: ["scavenger-hunt", "exploring", req.where === "car" ? "car-friendly" : req.where === "house" ? "calm" : "walk", req.theme],
    difficulty: level === "riddle" ? "medium" : "easy",
    minutes: { min: Math.max(5, minutes - 10), max: minutes + 15 },
    cost: { min: 0, max: 0 },
    setting: req.where === "house" || req.where === "car" || req.where === "store" ? "indoor" : "outdoor",
    energy: req.where === "car" ? "low" : "medium",
    ages: { min: Math.max(2, youngest), max: 12 },
    audience: ["family"],
    kind: "anywhere",
    supplies: ["This checklist (or print it)", req.where === "car" ? "A pencil" : "A bag or basket for finds that can be carried", ...(level === "read-aloud" ? ["A grown-up reader"] : [])],
    steps: picked.map((i, n) => ({ title: `Clue ${n + 1}`, text: clue(i), tip: level === "riddle" ? `Answer: ${i[1]}` : undefined })),
    safety: SAFETY[req.where],
    quality: 0.75,
    weather: ["any"],
  });
}
