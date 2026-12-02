import type { Aisle } from "./schema";

/*
  Word lists for the on-device parser. They make the no-key fallback genuinely useful: "we're out of diapers and
  detergent" becomes two shopping items in the right aisles without calling any AI.
*/

const AISLE_WORDS: Record<Exclude<Aisle, "other">, string[]> = {
  produce: [
    "apple", "apples", "banana", "bananas", "berries", "strawberries", "blueberries", "raspberries", "grapes", "orange", "oranges",
    "lemon", "lemons", "lime", "limes", "avocado", "avocados", "tomato", "tomatoes", "onion", "onions", "garlic", "potato",
    "potatoes", "sweet potatoes", "carrot", "carrots", "celery", "lettuce", "spinach", "kale", "broccoli", "cucumber",
    "cucumbers", "peppers", "bell peppers", "zucchini", "mushrooms", "cilantro", "basil", "parsley", "ginger", "salad",
    "pears", "peaches", "plums", "mango", "mangoes", "pineapple", "watermelon", "melon", "corn", "green beans", "herbs", "fruit", "veggies", "vegetables",
  ],
  dairy: [
    "milk", "oat milk", "almond milk", "eggs", "egg", "butter", "cheese", "cheddar", "mozzarella", "parmesan", "yogurt",
    "yoghurt", "greek yogurt", "cream", "heavy cream", "sour cream", "cream cheese", "half and half", "cottage cheese", "string cheese",
  ],
  bakery: ["bread", "bagels", "tortillas", "buns", "rolls", "english muffins", "croissants", "pita", "naan", "muffins", "cake"],
  meat: [
    "chicken", "chicken breasts", "chicken thighs", "ground beef", "beef", "steak", "pork", "pork chops", "bacon", "sausage",
    "ham", "turkey", "deli meat", "salmon", "fish", "shrimp", "tuna", "hot dogs", "meatballs", "tofu",
  ],
  pantry: [
    "rice", "pasta", "spaghetti", "noodles", "flour", "sugar", "brown sugar", "salt", "pepper", "olive oil", "oil", "vinegar",
    "cereal", "oatmeal", "oats", "granola", "peanut butter", "jelly", "jam", "honey", "maple syrup", "syrup", "crackers", "chips",
    "pretzels", "popcorn", "snacks", "granola bars", "beans", "black beans", "canned tomatoes", "tomato sauce", "pasta sauce",
    "soup", "broth", "stock", "spices", "ketchup", "mustard", "mayo", "mayonnaise", "salsa", "hot sauce", "soy sauce", "coffee",
    "tea", "baking soda", "baking powder", "vanilla", "chocolate chips", "nuts", "almonds", "raisins", "goldfish", "mac and cheese",
  ],
  frozen: ["ice cream", "frozen pizza", "pizza", "frozen peas", "frozen vegetables", "frozen fruit", "waffles", "ice", "popsicles", "nuggets", "chicken nuggets", "fish sticks"],
  drinks: ["juice", "orange juice", "apple juice", "water", "sparkling water", "seltzer", "soda", "beer", "wine", "kombucha", "lemonade", "gatorade"],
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
  const s = item.toLowerCase().replace(/[^a-z0-9\s'-]/g, " ").replace(/\s+/g, " ").trim();
  if (WORD_TO_AISLE.has(s)) return WORD_TO_AISLE.get(s)!;
  // Longest known phrase inside the item ("organic whole milk" → milk).
  let best: { len: number; aisle: Aisle } | null = null;
  for (const [w, aisle] of WORD_TO_AISLE) {
    if (w.length > (best?.len ?? 0) && new RegExp(`(^|\\s)${w.replace(/[-]/g, "\\-")}(\\s|$)`).test(s)) best = { len: w.length, aisle };
  }
  return best?.aisle ?? null;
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
