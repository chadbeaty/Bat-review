/*
  Starter ideas TwoFold can suggest when you ask for one. They're generic on purpose (no venues, prices or hours are
  invented); saving one puts it in your own Date ideas, and planning one puts it on the calendar.
*/

export type ArtKind = "dinner" | "outdoors" | "coffee" | "movie" | "music" | "cook" | "home" | "night" | "family";

export type Idea = { title: string; art: ArtKind; for: "date" | "family" };

export const IDEAS: Idea[] = [
  { title: "Cook something new together", art: "cook", for: "date" },
  { title: "Picnic at sunset", art: "outdoors", for: "date" },
  { title: "Coffee and a long walk", art: "coffee", for: "date" },
  { title: "Movie night at home", art: "movie", for: "date" },
  { title: "Try a new restaurant", art: "dinner", for: "date" },
  { title: "Find some live music", art: "music", for: "date" },
  { title: "Board games and takeout", art: "home", for: "date" },
  { title: "Stargazing with a blanket", art: "night", for: "date" },
  { title: "Park and a playground picnic", art: "family", for: "family" },
  { title: "Pancake breakfast together", art: "cook", for: "family" },
  { title: "Bike ride and ice cream", art: "outdoors", for: "family" },
  { title: "Blanket fort movie afternoon", art: "movie", for: "family" },
];

/** Pick an illustration for any idea or event title. */
export function artFor(title: string): ArtKind {
  const t = title.toLowerCase();
  if (/dinner|restaurant|brunch|lunch|eat|wine|tapas|sushi|pizza|ramen|noodle|taco|thai|bistro|steak/.test(t)) return "dinner";
  if (/coffee|cafe|café|tea|bakery|walk/.test(t)) return "coffee";
  if (/movie|film|cinema|show|theater|theatre|netflix/.test(t)) return "movie";
  if (/music|concert|jazz|band|dance|karaoke/.test(t)) return "music";
  if (/cook|bake|pancake|kitchen|class/.test(t)) return "cook";
  if (/star|night|moon|sunset drive|rooftop/.test(t)) return "night";
  if (/kid|family|playground|zoo|aquarium|museum|garden/.test(t)) return "family";
  if (/picnic|hike|park|beach|lake|bike|trail|outside|garden|farm|camp/.test(t)) return "outdoors";
  return "home";
}

/** A few ideas, different on different days so suggestions don't repeat every time you ask. */
export function pickIdeas(kind: "date" | "family", today: string, n = 3, skip: string[] = []): Idea[] {
  const pool = IDEAS.filter((i) => i.for === kind && !skip.some((s) => s.toLowerCase() === i.title.toLowerCase()));
  const start = Number(today.replace(/-/g, "")) % Math.max(pool.length, 1);
  return [...pool.slice(start), ...pool.slice(0, start)].slice(0, n);
}

/*
  Dinner ideas: everyday home meals with a plain ingredient list, nothing branded and no recipes invented beyond the
  basics. "Quick" ones are for busy evenings (about 30 minutes). Adding the ingredients puts them on the shopping list,
  where anything already there is skipped.
*/
export type Meal = { title: string; quick: boolean; kids: boolean; ingredients: string[] };

export const MEALS: Meal[] = [
  { title: "Sheet-pan chicken and veggies", quick: false, kids: true, ingredients: ["Chicken thighs", "Potatoes", "Broccoli", "Olive oil"] },
  { title: "Tacos", quick: true, kids: true, ingredients: ["Ground beef", "Tortillas", "Shredded cheese", "Lettuce", "Salsa"] },
  { title: "Spaghetti and meatballs", quick: true, kids: true, ingredients: ["Spaghetti", "Meatballs", "Marinara sauce", "Parmesan"] },
  { title: "Breakfast for dinner", quick: true, kids: true, ingredients: ["Eggs", "Pancake mix", "Bacon", "Berries"] },
  { title: "Stir-fry with rice", quick: true, kids: false, ingredients: ["Chicken breast", "Frozen stir-fry vegetables", "Rice", "Soy sauce"] },
  { title: "Homemade pizza night", quick: false, kids: true, ingredients: ["Pizza dough", "Pizza sauce", "Mozzarella", "Pepperoni"] },
  { title: "Salmon, rice and green beans", quick: true, kids: false, ingredients: ["Salmon", "Rice", "Green beans", "Lemon"] },
  { title: "Chili", quick: false, kids: true, ingredients: ["Ground beef", "Kidney beans", "Diced tomatoes", "Onion", "Chili powder"] },
  { title: "Grilled cheese and tomato soup", quick: true, kids: true, ingredients: ["Bread", "Cheddar", "Butter", "Tomato soup"] },
  { title: "Burrito bowls", quick: true, kids: true, ingredients: ["Rice", "Black beans", "Chicken breast", "Salsa", "Avocados"] },
];

/** Three dinners, different each day; quick ones first on a busy evening. */
export function pickMeals(today: string, opts: { busy: boolean; kids: boolean }, n = 3): Meal[] {
  const pool = MEALS.filter((m) => !opts.kids || m.kids);
  const start = Number(today.replace(/-/g, "")) % Math.max(pool.length, 1);
  const rotated = [...pool.slice(start), ...pool.slice(0, start)];
  const ordered = opts.busy ? [...rotated.filter((m) => m.quick), ...rotated.filter((m) => !m.quick)] : rotated;
  return ordered.slice(0, n);
}
