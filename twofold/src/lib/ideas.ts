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
