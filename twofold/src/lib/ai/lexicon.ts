import type { Aisle } from "./schema";

/*
  Word lists for the on-device parser. They make the no-key fallback genuinely useful: "we're out of diapers and
  detergent" becomes two shopping items in the right aisles without calling any AI.
*/

const AISLE_WORDS: Record<Exclude<Aisle, "other">, string[]> = {
  produce: [
    "spring mix", "arugula", "romaine", "cabbage", "cauliflower", "asparagus", "brussels sprouts", "squash", "butternut squash", "jalapenos", "jalapeno", "shallots", "scallions", "green onions", "radishes", "beets", "eggplant", "snap peas", "cherries", "kiwi", "nectarines", "grapefruit", "cantaloupe", "clementines", "cuties", "dates", "figs", "coleslaw mix", "salad kit", "yams", "dill", "rosemary", "thyme", "mint", "sprouts",
    "apple", "apples", "banana", "bananas", "berries", "strawberries", "blueberries", "raspberries", "grapes", "orange", "oranges",
    "lemon", "lemons", "lime", "limes", "avocado", "avocados", "tomato", "tomatoes", "onion", "onions", "garlic", "potato",
    "potatoes", "sweet potatoes", "carrot", "carrots", "celery", "lettuce", "spinach", "kale", "broccoli", "cucumber",
    "cucumbers", "peppers", "bell peppers", "zucchini", "mushrooms", "cilantro", "basil", "parsley", "ginger", "salad",
    "pears", "peaches", "plums", "mango", "mangoes", "pineapple", "watermelon", "melon", "corn", "green beans", "herbs", "fruit", "veggies", "vegetables",
  ],
  dairy: [
    "hummus", "dip", "guacamole", "guac", "queso", "tzatziki", "pesto", "salsa fresca", "pico de gallo", "feta", "goat cheese", "brie", "ricotta", "swiss cheese", "provolone", "pepper jack", "shredded cheese", "sliced cheese", "american cheese", "cheese sticks", "creamer", "coffee creamer", "whipped cream", "cool whip", "kefir", "buttermilk", "margarine", "egg whites", "pudding", "yogurt cups", "go-gurt", "deli", "deli turkey", "salami", "pepperoni", "prosciutto", "lunch meat", "lunchmeat", "rotisserie chicken", "pizza dough", "biscuits", "crescent rolls", "cookie dough", "tempeh",
    "milk", "oat milk", "almond milk", "eggs", "egg", "butter", "cheese", "cheddar", "mozzarella", "parmesan", "yogurt",
    "yoghurt", "greek yogurt", "cream", "heavy cream", "sour cream", "cream cheese", "half and half", "cottage cheese", "string cheese",
  ],
  bakery: [
    "sourdough", "baguette", "hamburger buns", "hot dog buns", "sandwich bread", "wheat bread", "donuts", "doughnuts", "pastries", "brownies", "pie", "cupcakes", "flatbread", "wraps","bread", "bagels", "tortillas", "buns", "rolls", "english muffins", "croissants", "pita", "naan", "muffins", "cake"],
  meat: [
    "ground turkey", "ground chicken", "brisket", "ribs", "pork tenderloin", "pork shoulder", "lamb", "chicken wings", "wings", "drumsticks", "tilapia", "cod", "crab", "lobster", "scallops", "bratwurst", "brats", "chorizo", "kielbasa", "roast", "pot roast", "veal", "duck", "jerky",
    "chicken", "chicken breasts", "chicken thighs", "ground beef", "beef", "steak", "pork", "pork chops", "bacon", "sausage",
    "ham", "turkey", "deli meat", "salmon", "fish", "shrimp", "tuna", "hot dogs", "meatballs", "tofu",
  ],
  pantry: [
    "tortilla chips", "pita chips", "salsa", "queso dip", "nacho cheese", "olives", "pickles", "relish", "capers", "sriracha", "bbq sauce", "barbecue sauce", "ranch", "ranch dressing", "dressing", "salad dressing", "italian dressing", "teriyaki", "worcestershire", "marinara", "alfredo", "taco seasoning", "taco shells", "seasoning", "cinnamon", "paprika", "cumin", "oregano", "chili powder", "garlic powder", "onion powder", "bread crumbs", "panko", "cornstarch", "yeast", "cake mix", "brownie mix", "pancake mix", "bisquick", "quinoa", "couscous", "lentils", "chickpeas", "garbanzo beans", "pinto beans", "kidney beans", "refried beans", "canned corn", "tuna fish", "canned tuna", "chicken broth", "ramen", "cup noodles", "lasagna noodles", "macaroni", "penne", "tortellini", "cookies", "oreos", "fruit snacks", "applesauce", "trail mix", "peanuts", "cashews", "pistachios", "walnuts", "pecans", "sunflower seeds", "protein bars", "protein powder", "cocoa", "hot chocolate", "k-cups", "coffee pods", "coffee beans", "creamer pods", "nutella", "almond butter", "marshmallows", "sprinkles", "powdered sugar", "evaporated milk", "condensed milk", "coconut milk", "canned soup", "chili", "spaghetti sauce", "pizza sauce", "rice cakes", "pita bread chips", "cheez-its", "cheez its", "doritos", "tostitos", "fritos",
    "rice", "pasta", "spaghetti", "noodles", "flour", "sugar", "brown sugar", "salt", "pepper", "olive oil", "oil", "vinegar",
    "cereal", "oatmeal", "oats", "granola", "peanut butter", "jelly", "jam", "honey", "maple syrup", "syrup", "crackers", "chips",
    "pretzels", "popcorn", "snacks", "granola bars", "beans", "black beans", "canned tomatoes", "tomato sauce", "pasta sauce",
    "soup", "broth", "stock", "spices", "ketchup", "mustard", "mayo", "mayonnaise", "salsa", "hot sauce", "soy sauce", "coffee",
    "tea", "baking soda", "baking powder", "vanilla", "chocolate chips", "nuts", "almonds", "raisins", "goldfish", "mac and cheese",
  ],
  frozen: [
    "frozen fries", "fries", "french fries", "tater tots", "frozen burritos", "burritos", "frozen meals", "lean cuisine", "frozen dinners", "frozen waffles", "eggos", "frozen shrimp", "frozen chicken", "frozen berries", "frozen corn", "frozen broccoli", "pie crust", "ice cream sandwiches", "frozen yogurt", "pierogies", "egg rolls", "dumplings", "potstickers", "hash browns","ice cream", "frozen pizza", "pizza", "frozen peas", "frozen vegetables", "frozen fruit", "waffles", "ice", "popsicles", "nuggets", "chicken nuggets", "fish sticks"],
  drinks: [
    "coke", "diet coke", "pepsi", "sprite", "la croix", "lacroix", "iced tea", "sweet tea", "energy drinks", "red bull", "monster", "liquor", "vodka", "tequila", "whiskey", "bourbon", "rum", "gin", "seltzers", "white claw", "hard seltzer", "cider", "coconut water", "sports drinks", "powerade", "capri sun", "juice boxes", "milk boxes", "bottled water", "smoothies","juice", "orange juice", "apple juice", "water", "sparkling water", "seltzer", "soda", "beer", "wine", "kombucha", "lemonade", "gatorade"],
  baby: [
    "diapers", "diaper", "wipes", "baby wipes", "formula", "baby food", "pouches", "pull-ups", "pullups", "diaper cream",
    "baby shampoo", "teething", "sippy cups", "bottles", "pacifier", "pacifiers",
  ],
  household: [
    "detergent", "laundry detergent", "dish soap", "dishwasher pods", "dishwasher detergent", "paper towels", "toilet paper",
    "tissues", "kleenex", "trash bags", "garbage bags", "sponges", "bleach", "cleaner", "all-purpose cleaner", "windex",
    "lysol", "light bulbs", "lightbulbs", "batteries", "aa batteries", "aaa batteries", "aluminum foil", "foil", "plastic wrap",
    "ziploc bags", "ziplocs", "sandwich bags", "parchment paper", "napkins", "paper plates", "fabric softener", "dryer sheets",
    "air filter", "furnace filter", "water filter", "hand soap", "soap", "candles", "matches",
  ],
  personal: [
    "toothpaste", "toothbrush", "toothbrushes", "floss", "shampoo", "conditioner", "body wash", "deodorant", "lotion",
    "sunscreen", "razors", "shaving cream", "tampons", "pads", "contact solution", "vitamins", "ibuprofen", "tylenol",
    "advil", "bandaids", "band-aids", "medicine", "allergy medicine", "cough drops", "q-tips", "cotton balls", "makeup remover",
  ],
  pets: ["dog food", "cat food", "kitty litter", "cat litter", "litter", "dog treats", "treats", "poop bags", "flea medicine", "fish food"],
};

const WORD_TO_AISLE = new Map<string, Aisle>();
for (const [aisle, words] of Object.entries(AISLE_WORDS) as [Aisle, string[]][]) for (const w of words) WORD_TO_AISLE.set(w, aisle);

/** Finds the aisle for a shopping item ("2 gallons of milk" → dairy). Unknown items return null. */
export function aisleFor(item: string): Aisle | null {
  const s = item
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s'-]/g, " ").replace(/\s+/g, " ").trim();
  if (WORD_TO_AISLE.has(s)) return WORD_TO_AISLE.get(s)!;
  // Longest known phrase inside the item ("organic whole milk" → milk).
  let best: { len: number; aisle: Aisle } | null = null;
  for (const [w, aisle] of WORD_TO_AISLE) {
    if (w.length > (best?.len ?? 0) && new RegExp(`(^|\\s)${w.replace(/[-]/g, "\\-")}(\\s|$)`).test(s)) best = { len: w.length, aisle };
  }
  if (best) return best.aisle;
  // Plurals and singulars the lists don't spell out ("tortilla chip", "avocado", "jalapeño" with its accent folded above).
  const words = s.split(" ");
  const flip = (w: string) => [w.endsWith("es") && w.length > 4 ? w.slice(0, -2) : null, w.endsWith("s") && w.length > 3 ? w.slice(0, -1) : null, w.endsWith("s") ? null : `${w}s`].filter((x): x is string => Boolean(x));
  for (let i = 0; i < words.length; i++) {
    for (const f of flip(words[i])) {
      const alt = [...words.slice(0, i), f, ...words.slice(i + 1)].join(" ");
      for (const [w, aisle] of WORD_TO_AISLE) {
        if (w.length > (best?.len ?? 0) && new RegExp(`(^|\\s)${w.replace(/[-]/g, "\\-")}(\\s|$)`).test(alt)) best = { len: w.length, aisle };
      }
    }
  }
  return best?.aisle ?? null;
}

const JOINED = [...WORD_TO_AISLE.keys()].filter((w) => / and /.test(w)).sort((a, b) => b.length - a.length);
const GLUE = "\u0001";

/**
  Splits a run of things at "and" (and "&", "plus") without breaking names that have "and" in them:
  "mac and cheese and milk" → "mac and cheese", "milk".
*/
export function splitAtAnd(text: string): string[] {
  let t = text;
  for (const w of JOINED) {
    const words = w.split(" and ").map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    t = t.replace(new RegExp(`\\b${words[0]}\\s+(?:and|&)\\s+${words[1]}\\b`, "gi"), (m) => m.replace(/\s+(and|&)\s+/i, (_, c: string) => `${GLUE}${c === "&" ? "\u0002" : c}${GLUE}`));
  }
  return t.split(/\s+and\s+|\s*&\s*|\s+plus\s+/i).map((p) => p.replaceAll(GLUE, " ").replaceAll("\u0002", "&"));
}

export function listForAisle(aisle: Aisle): "groceries" | "household" | "kids" | "other" {
  if (aisle === "household" || aisle === "personal" || aisle === "pets") return "household";
  if (aisle === "other") return "other";
  return "groceries";
}

/** Home maintenance and how often it's usually done (used to suggest a schedule). */
export const MAINTENANCE: { pattern: RegExp; title: string; months: number }[] = [
  { pattern: /(furnace|hvac|air)\s+filter/i, title: "Change the furnace filter", months: 3 },
  { pattern: /smoke\s+(detector|alarm)s?/i, title: "Test smoke detectors and replace batteries", months: 6 },
  { pattern: /carbon monoxide/i, title: "Test the carbon monoxide detector", months: 6 },
  { pattern: /water\s+filter|fridge\s+filter|refrigerator\s+filter/i, title: "Replace the water filter", months: 6 },
  { pattern: /gutters?/i, title: "Clean the gutters", months: 6 },
  { pattern: /oil\s+change|change\s+the\s+oil/i, title: "Get the oil changed", months: 6 },
  { pattern: /tires?\s+(rotat|rotation)|rotate\s+the\s+tires/i, title: "Rotate the tires", months: 6 },
  { pattern: /dryer\s+vent/i, title: "Clean the dryer vent", months: 12 },
  { pattern: /water\s+heater/i, title: "Flush the water heater", months: 12 },
  { pattern: /(hvac|furnace|a\/?c|air conditioner)\s+(service|tune[- ]?up|check)/i, title: "Service the HVAC", months: 12 },
  { pattern: /chimney/i, title: "Sweep the chimney", months: 12 },
  { pattern: /dishwasher\s+filter/i, title: "Clean the dishwasher filter", months: 1 },
  { pattern: /range\s+hood|hood\s+filter/i, title: "Clean the range hood filter", months: 3 },
];

export const KID_WORDS = /\b(kids?|children|child|son|daughter|baby|toddler|school|daycare|preschool|teacher|pediatrician|homework|soccer|practice|recital|playdate|babysitter)\b/i;
export const CLEANING_WORDS = /\b(clean|vacuum|mop|dust|laundry|dishes|wipe down|declutter|tidy|scrub|fold)\b/i;
export const ERRAND_WORDS = /\b(pick up|pickup|drop off|dropoff|return|post office|ship|mail|dry clean|bank|pharmacy|prescription|library)\b/i;
export const FINANCIAL_WORDS = /\b(pay|bill|bills|invoice|tax|taxes|budget|insurance|mortgage|rent|tuition|refund|bank|credit card|loan|401k|savings)\b/i;
export const ADMIN_WORDS = /\b(renew|renewal|registration|register|passport|license|dmv|form|forms|paperwork|sign up|enroll|appointment|schedule|book|call|email|permit|vaccination records)\b/i;

export const APPOINTMENT_WORDS = /\b(dentist|doctor|dr\.?|checkup|check-up|physical|pediatrician|orthodontist|optometrist|eye exam|vet|haircut|therapist|appointment|appt|dermatologist|ob[- ]?gyn)\b/i;
export const EVENT_WORDS = /\b(practice|game|recital|party|class|lesson|lessons|meeting|rehearsal|concert|tournament|conference|wedding|shower|graduation|play date|playdate|field trip|open house|swim|dance|piano|karate|gymnastics|church|service)\b/i;
export const BILL_WORDS = /\b(bill|bills|due|renew|renewal|registration|insurance|premium|subscription|rent|mortgage|tuition|property tax|taxes|car payment|invoice|statement)\b/i;
