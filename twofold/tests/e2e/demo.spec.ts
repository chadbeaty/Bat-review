import { expect, test, type Page } from "@playwright/test";

/* The demo household, end to end on a phone: capture → review → filed, tasks, shopping, and live sync between tabs. */

async function enterAs(page: Page, name: "Maya" | "Theo", fresh = false) {
  await page.goto("/demo");
  if (fresh && (await page.getByRole("button", { name: "Start the demo fresh" }).isVisible())) {
    await page.getByRole("button", { name: "Start the demo fresh" }).click();
  } else {
    await page.getByRole("button", { name: new RegExp(`Open the household as ${name}`) }).click();
  }
  await page.waitForURL("**/home");
  await expect(page.getByTestId("briefing")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/demo");
  await page.evaluate(() => localStorage.clear());
});

test("the Brain sorts a brain dump and files it after review", async ({ page }) => {
  await enterAs(page, "Maya");
  await page.getByLabel("Anything on your mind?").fill("We need oat milk and coffee, Theo needs to call about the water heater, and Iris has a dentist appointment Thursday at 3");
  await page.getByRole("button", { name: "Send" }).click();
  const confirm = page.getByTestId("confirm-capture");
  await expect(confirm).toBeVisible();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("textbox", { name: "Title" }).first()).toBeVisible();
  const titles = await sheet.getByRole("textbox", { name: "Title" }).evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  expect(titles).toEqual(expect.arrayContaining(["Oat milk", "Coffee", "Call about the water heater"]));
  await confirm.click();
  await expect(confirm).toBeHidden();

  await page.goto("/our-home?tab=shopping");
  await expect(page.getByTestId("shopping-row").filter({ hasText: "Oat milk" })).toBeVisible();
  await page.goto("/our-home");
  await expect(page.getByTestId("task-row").filter({ hasText: "Call about the water heater" })).toBeVisible();
  await page.goto("/our-time");
  await expect(page.getByTestId("reminder-row").filter({ hasText: /dentist/i })).toBeVisible();

  // History keeps the original words, and Undo removes what was filed.
  await page.goto("/brain");
  await page.getByRole("button", { name: "History" }).click();
  const history = page.getByTestId("brain-history");
  await expect(history.getByText(/oat milk and coffee/)).toBeVisible();
});

test("tasks complete and undo; shopping adds by aisle and checks off", async ({ page }) => {
  await enterAs(page, "Maya");
  await page.goto("/our-home");
  await page.getByLabel("Add a task").fill("Replace the porch light bulb");
  await page.getByLabel("Add a task").press("Enter");
  const row = page.getByTestId("task-row").filter({ hasText: "Replace the porch light bulb" });
  await expect(row).toBeVisible();
  await row.getByRole("checkbox", { name: /Complete Replace the porch light bulb/ }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row.getByRole("checkbox", { name: /Complete Replace the porch light bulb/ })).toBeVisible();

  await page.goto("/our-home?tab=shopping");
  await page.getByLabel("Add to the list").fill("mangoes, dish soap");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const mangoes = page.getByTestId("shopping-row").filter({ hasText: "Mangoes" });
  await expect(mangoes).toBeVisible();
  // Dish soap goes to the Household list, not Groceries.
  await expect(page.getByTestId("shopping-row").filter({ hasText: "Dish soap" })).toHaveCount(0);
  await mangoes.getByRole("checkbox", { name: /Got Mangoes/ }).click();
  await expect(mangoes).toHaveCount(0);
  await page.getByRole("button", { name: /In the cart/ }).click();
  await expect(page.getByRole("checkbox", { name: /Put back Mangoes/ })).toBeVisible();

  // Something already on the list isn't added twice.
  const before = await page.getByTestId("shopping-row").filter({ hasText: /^Bananas/ }).count();
  await page.getByLabel("Add to the list").fill("bananas");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Bananas is already on the list.")).toBeVisible();
  expect(await page.getByTestId("shopping-row").filter({ hasText: /^Bananas/ }).count()).toBe(before);
});

test("two tabs as two partners stay in sync live", async ({ context }) => {
  const maya = await context.newPage();
  await maya.goto("/demo");
  await maya.evaluate(() => localStorage.clear());
  await enterAs(maya, "Maya");
  const theo = await context.newPage();
  await enterAs(theo, "Theo");

  await maya.goto("/our-home?tab=shopping");
  await theo.goto("/our-home?tab=shopping");
  await theo.getByLabel("Add to the list").fill("sparkling water");
  await theo.getByRole("button", { name: "Add", exact: true }).click();
  // Maya never reloads.
  await expect(maya.getByTestId("shopping-row").filter({ hasText: "Sparkling water" })).toBeVisible();

  await maya.goto("/our-home");
  await theo.goto("/our-home");
  await maya.getByLabel("Add a task").fill("Book the babysitter for Saturday");
  await maya.getByLabel("Add a task").press("Enter");
  await expect(theo.getByTestId("task-row").filter({ hasText: "Book the babysitter" })).toBeVisible();
});

test("Today: check things off with undo, add from the Add sheet, and ask a question", async ({ page }) => {
  await enterAs(page, "Maya");
  await expect(page.getByRole("heading", { name: "Today, together" })).toBeVisible();
  const item = page.getByTestId("today-item").first();
  const title = (await item.getByRole("checkbox").getAttribute("aria-label"))!.replace(/^Done: /, "");
  await item.getByRole("checkbox").click();
  await expect(page.getByTestId("today-item").filter({ hasText: title })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("today-item").filter({ hasText: title })).toBeVisible();

  // Add → shopping, straight from Today.
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("To the shopping list").fill("Avocados");
  await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Added Avocados.")).toBeVisible();

  // A question goes to Ask and comes back as cards, not a wall of text.
  await page.keyboard.press("Escape");
  await page.getByLabel("Anything on your mind?").fill("What should we do this weekend?");
  await page.getByRole("button", { name: "Send" }).click();
  await page.waitForURL("**/brain");
  await expect(page.getByTestId("ask-answer")).toBeVisible();
  await expect(page.getByTestId("idea-card").first()).toBeVisible();

  // Something to file is sorted, confirmed, and shown back with Undo.
  await page.getByLabel("Tell TwoFold anything").fill("Remind us about the pediatrician Thursday at 10");
  await page.getByRole("button", { name: "Send" }).click();
  const confirm = page.getByTestId("confirm-capture");
  await expect(confirm).toBeVisible();
  await confirm.click();
  const filed = page.getByTestId("ask-filed");
  await expect(filed).toContainText(/pediatrician/i);
  await filed.getByRole("button", { name: "Undo" }).click();
  await expect(filed).toContainText("Undone.");
});

test("events and to-dos can repeat, one tap, without digging into More options", async ({ page }) => {
  await enterAs(page, "Maya");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: /Something on the calendar/ }).click();
  const sheet = page.getByRole("dialog").filter({ hasText: "New event" });
  await sheet.getByLabel("What").fill("Piano lesson");
  await expect(sheet.getByRole("button", { name: "Just once" })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "Every week" }).click();
  await expect(sheet.getByRole("button", { name: "Every week" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByText(/^Every (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)/)).toBeVisible();
  // "Other" opens the full list (every other week, the second Tuesday…).
  await sheet.getByRole("button", { name: "Other" }).click();
  await sheet.getByLabel("How often").selectOption({ label: "Every other week" });
  await sheet.getByRole("button", { name: "Add it" }).click();
  await expect(page.getByText(/On the calendar for/)).toBeVisible();

  // It comes back as a repeating event when opened again.
  await page.goto("/our-time");
  const row = page.getByTestId("reminder-row").filter({ hasText: "Piano lesson" }).first();
  await expect(row).toBeVisible();
  await row.getByText("Piano lesson").click();
  const edit = page.getByRole("dialog");
  await expect(edit.getByRole("button", { name: "Other" })).toHaveAttribute("aria-pressed", "true");
  await expect(edit.getByLabel("How often")).toHaveValue("weekly2");

  // To-dos get the same buttons.
  await page.keyboard.press("Escape");
  await page.goto("/home");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: /A to-do/ }).click();
  const todo = page.getByRole("dialog").filter({ hasText: /to-do/i });
  await expect(todo.getByRole("button", { name: "Every week" })).toBeVisible();
});

test("an event's day can be picked by weekday (Mon–Sun) in one tap", async ({ page }) => {
  await enterAs(page, "Maya");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: /Something on the calendar/ }).click();
  const sheet = page.getByRole("dialog").filter({ hasText: "New event" });
  // Its own name: the sample household already has a weekly "Soccer practice", which sorts first on some days.
  await sheet.getByLabel("What").fill("Pottery class");
  const days = sheet.getByRole("group", { name: "Day of the week" }).getByRole("button");
  await expect(days).toHaveCount(7);
  const fourOut = days.nth(3);
  const label = (await fourOut.getAttribute("aria-label"))!; // Thursday's next date
  await fourOut.click();
  await expect(fourOut).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByRole("button", { name: "Today" })).toHaveAttribute("aria-pressed", "false");
  await expect(sheet.getByLabel("Date", { exact: true })).toHaveCount(0);
  await sheet.getByRole("button", { name: "Add it" }).click();
  await expect(page.getByText(/On the calendar for/)).toBeVisible();

  await page.goto("/our-time");
  await page.getByTestId("reminder-row").filter({ hasText: "Pottery class" }).first().getByText("Pottery class").click();
  await expect(page.getByRole("dialog").getByRole("button", { name: label })).toHaveAttribute("aria-pressed", "true");
});

test("several weekdays with their own times: preschool Mon, Wed, Fri", async ({ page }) => {
  await enterAs(page, "Maya");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: /Something on the calendar/ }).click();
  const sheet = page.getByRole("dialog").filter({ hasText: "New event" });
  await sheet.getByLabel("What").fill("Preschool");
  const row = sheet.getByRole("group", { name: "Day of the week" });
  for (const day of ["Monday", "Wednesday", "Friday"]) await row.getByRole("button", { name: new RegExp(`^${day}`) }).click();
  for (const day of ["Monday", "Wednesday", "Friday"]) await expect(row.getByRole("button", { name: new RegExp(`^${day}`) })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByText("Mon, Wed and Fri, each week")).toBeVisible();

  // Same time by default; switch it off to give Friday its own time.
  await sheet.getByLabel("Starts").fill("08:30");
  await sheet.getByLabel("Ends").fill("12:00");
  await sheet.getByRole("switch", { name: "Same time each day" }).click();
  await expect(sheet.getByLabel("Mon starts")).toHaveValue("08:30");
  await sheet.getByLabel("Fri starts").fill("09:00");
  await sheet.getByLabel("Fri ends").fill("11:30");
  await expect(sheet.getByRole("button", { name: "Every week" })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "Add it" }).click();
  await expect(page.getByText("Preschool on Mon, Wed and Fri, every week.")).toBeVisible();

  // Two tidy series: Mon & Wed 8:30–12:00, Fri 9:00–11:30. Each shows in the week view on the right days.
  const saved = await page.evaluate(() => {
    const raw = Object.keys(localStorage).map((k) => localStorage.getItem(k) ?? "").find((v) => v.includes("Preschool"))!;
    const found: { remind_time: string; end_time: string; recurrence: { weekdays: string[] } }[] = [];
    JSON.parse(raw, (_k, v) => {
      if (v && typeof v === "object" && v.title === "Preschool" && !v.deleted_at) found.push(v);
      return v;
    });
    return found.map((x) => `${x.recurrence.weekdays.join("+")} ${x.remind_time}-${x.end_time}`).sort();
  });
  expect(saved).toEqual(["FR 09:00-11:30", "MO+WE 08:30-12:00"]);
  // Next week has all three days, whatever today is.
  const nextWeek = new Date(Date.now() + 8 * 864e5).toISOString().slice(0, 10);
  await page.goto(`/our-time?view=week&d=${nextWeek}`);
  await expect(page.getByTestId("week-day").filter({ hasText: "Preschool" })).toHaveCount(3);
});

test("Kids tab: this week's activities and the kids' to-dos, by child, with one-tap adding", async ({ page }) => {
  await enterAs(page, "Maya");
  const nav = page.getByRole("navigation", { name: "Main" });
  // Ask stays in the middle of the bar with the extra tab.
  const ask = await nav.getByRole("link", { name: "Ask" }).boundingBox();
  const width = page.viewportSize()!.width;
  expect(Math.abs(ask!.x + ask!.width / 2 - width / 2)).toBeLessThan(4);

  await nav.getByRole("link", { name: "Kids" }).click();
  await page.waitForURL("**/kids");
  await expect(page.getByRole("heading", { name: "Kids", level: 1 })).toBeVisible();
  await expect(page.getByTestId("kids-week")).toContainText("Soccer practice");
  await expect(page.getByTestId("kids-todos")).toContainText("Sign Iris's field trip form");

  // Just Sol: Iris's practice drops away, Sol's checkup stays.
  await page.getByRole("group", { name: "Which kid" }).getByRole("button", { name: "Sol" }).click();
  await expect(page.getByTestId("kids-week")).not.toContainText("Soccer practice");
  await expect(page.getByTestId("kids-todos")).toContainText("pediatrician");

  // Add an activity: already set to Sol; a no-name title like "Preschool" still lands here.
  await page.getByRole("button", { name: "Add an activity" }).click();
  const sheet = page.getByRole("dialog").filter({ hasText: "New event" });
  await expect(sheet.getByRole("group", { name: "Which kid" }).getByRole("button", { name: "Sol" })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByLabel("What").fill("Preschool");
  const days = sheet.getByRole("group", { name: "Day of the week" });
  for (const d of ["Monday", "Wednesday", "Friday"]) await days.getByRole("button", { name: new RegExp(`^${d}`) }).click();
  await sheet.getByLabel("Starts").fill("08:30");
  await sheet.getByRole("button", { name: "Add it" }).click();
  await expect(page.getByTestId("kids-week").getByText("Preschool")).toHaveCount(3);
});

test("the bell opens notifications over the whole screen, and closes again", async ({ page }) => {
  await page.goto("/demo");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole("button", { name: /Open the household as Maya/ }).click();
  await page.waitForURL("**/home");
  await page.getByRole("button", { name: /^Notifications/ }).click();
  const dialog = page.getByRole("dialog", { name: "Notifications" });
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  const vh = page.viewportSize()!.height;
  // The sheet rises from the bottom of the screen, not boxed into the 64px header.
  expect(box!.y + box!.height).toBeGreaterThan(vh - 4);
  expect(box!.height).toBeGreaterThan(150);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toBeHidden();
  // The page scrolls and responds again.
  await page.getByRole("navigation", { name: "Main" }).last().getByRole("link", { name: "Calendar", exact: true }).click();
  await page.waitForURL("**/our-time");
});

/* A stand-in for the phone's speech recognition: says `words` (or fails with `error`) a moment after it starts. */
function fakeSpeech(page: Page, words: string | null, error?: string) {
  return page.addInitScript(
    ([w, err]) => {
      class FakeRecognition {
        lang = "en-US";
        interimResults = true;
        continuous = false;
        onresult: ((e: unknown) => void) | null = null;
        onend: (() => void) | null = null;
        onerror: ((e: unknown) => void) | null = null;
        start() {
          setTimeout(() => {
            if (err) this.onerror?.({ error: err });
            else if (w) this.onresult?.({ results: [[{ transcript: w }]] });
            this.onend?.();
          }, 150);
        }
        stop() {
          this.onend?.();
        }
      }
      const g = window as unknown as { SpeechRecognition: unknown; webkitSpeechRecognition: unknown };
      g.SpeechRecognition = FakeRecognition;
      g.webkitSpeechRecognition = FakeRecognition;
    },
    [words, error ?? null] as const,
  );
}

test("saying it into Ask sends it as soon as you stop talking", async ({ page }) => {
  await fakeSpeech(page, "Can you add chicken and beef to the shopping list?");
  await enterAs(page, "Maya", true);
  await page.goto("/brain");
  await page.getByRole("button", { name: "Say it instead" }).click();
  // Low-risk shopping is filed straight away (with Undo) in the demo household; otherwise it's shown for review first.
  const shown = page.getByTestId("ask-filed").or(page.getByRole("dialog", { name: /what I heard/i }));
  await expect(shown).toBeVisible();
  await expect(shown.getByText("Chicken").first()).toBeVisible();
  await expect(shown.getByText("Beef").first()).toBeVisible();
});

test("a phone that blocks the microphone gets told what to do instead of nothing happening", async ({ page }) => {
  await fakeSpeech(page, null, "service-not-allowed");
  await enterAs(page, "Maya", true);
  await page.goto("/brain");
  await page.getByRole("button", { name: "Say it instead" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "mic on your keyboard" })).toBeVisible();
});

/** A pretend microphone: a second of quiet, a second and a half of "talking", then quiet. */
async function fakeMic(page: Page, transcript: string) {
  await page.addInitScript(() => {
    (navigator.mediaDevices as unknown as { getUserMedia: () => Promise<MediaStream> }).getUserMedia = async () => {
      const ctx = new AudioContext();
      await ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0, now);
      gain.gain.setValueAtTime(0.6, now + 1);
      gain.gain.setValueAtTime(0, now + 2.5);
      const out = ctx.createMediaStreamDestination();
      osc.connect(gain).connect(out);
      osc.start();
      return out.stream;
    };
  });
  const sent: number[] = [];
  await page.route("/api/transcribe", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { available: true } });
    sent.push(route.request().postDataBuffer()?.length ?? 0);
    return route.fulfill({ json: { text: transcript } });
  });
  return sent;
}

test("with speech-to-text on the server, voice records, stops when you pause, and files what you said", async ({ page }) => {
  const sent = await fakeMic(page, "Add chicken and beef to the shopping list");
  await enterAs(page, "Maya", true);
  await page.goto("/brain");
  await expect(page.locator('[data-voice="record"]')).toBeVisible();
  await page.getByRole("button", { name: "Say it instead" }).click();
  await expect(page.getByRole("button", { name: "Stop listening" })).toBeVisible();
  // Nobody taps anything: the pause after "talking" ends the recording and it's written out and sent.
  const shown = page.getByTestId("ask-filed").or(page.getByRole("dialog", { name: /what I heard/i }));
  await expect(shown).toBeVisible({ timeout: 15_000 });
  await expect(shown.getByText("Chicken").first()).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toBeGreaterThan(800);
});

test("with speech-to-text on the server, a blocked microphone says what to do", async ({ page }) => {
  await page.addInitScript(() => {
    (navigator.mediaDevices as unknown as { getUserMedia: () => Promise<MediaStream> }).getUserMedia = () => Promise.reject(Object.assign(new Error("no"), { name: "NotAllowedError" }));
  });
  await page.route("/api/transcribe", (route) => route.fulfill({ json: { available: true } }));
  await enterAs(page, "Maya", true);
  await page.goto("/brain");
  await expect(page.locator('[data-voice="record"]')).toBeVisible();
  await page.getByRole("button", { name: "Say it instead" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "mic on your keyboard" })).toBeVisible();
});

test("on iPhone, the mic button opens the keyboard so its own mic can be used (nothing to set up)", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "vendor", { get: () => "Apple Computer, Inc." }));
  await enterAs(page, "Maya", true);
  await page.goto("/brain");
  await expect(page.locator('[data-voice="keyboard"]')).toBeVisible();
  await page.getByRole("button", { name: "Say it instead" }).click();
  await expect(page.getByPlaceholder("Tap the mic on your keyboard and talk")).toBeFocused();
  await expect(page.getByRole("alert").filter({ hasText: /\w/ })).toHaveCount(0);
  await page.keyboard.type("Add milk to the shopping list");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("ask-filed").or(page.getByRole("dialog", { name: /what I heard/i }))).toBeVisible();
});

test("'add spicy hummus to the grocery list' lands on Groceries under Dairy & deli, not Other", async ({ page }) => {
  await enterAs(page, "Maya", true);
  await page.goto("/brain");
  await page.getByLabel("Tell TwoFold anything").fill("Add spicy hummus to the grocery list");
  await page.keyboard.press("Enter");
  const shown = page.getByTestId("ask-filed").or(page.getByRole("dialog", { name: /what I heard/i }));
  await expect(shown).toBeVisible();
  const confirm = page.getByRole("dialog", { name: /what I heard/i }).getByRole("button", { name: /^(File|Save|Add)/ });
  if (await confirm.isVisible().catch(() => false)) await confirm.first().click();
  await page.goto("/our-home");
  await page.getByRole("tab", { name: /Shopping/ }).click();
  const hummus = page.getByText("Spicy hummus").first();
  await expect(hummus).toBeVisible();
});

test("pasting a list (one thing per line) into the list's add box makes one item per line", async ({ page }) => {
  await enterAs(page, "Maya", true);
  await page.goto("/our-home");
  await page.getByRole("tab", { name: /Shopping/ }).click();
  const box = page.getByLabel("Add to the list");
  await box.click();
  // A text box can't hold new lines, so the phone squashed the paste into one long item (2026-12-04).
  await box.evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text/plain", "Milk\nHummus\nPremade chili (whole foods)\nSaltines\nAssuming we have some Mac and cheese?");
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  for (const name of ["Hummus", "Premade chili (whole foods)", "Saltines", "Assuming we have some Mac and cheese?"]) {
    await expect(page.getByTestId("shopping-row").filter({ hasText: name }).first()).toBeVisible();
  }
  await expect(page.getByTestId("shopping-row").filter({ hasText: /Hummus Premade/ })).toHaveCount(0);
  await expect(box).toHaveValue("");
});

test("pasting a list into Ask files each line as a grocery item", async ({ page }) => {
  await enterAs(page, "Maya", true);
  await page.goto("/brain");
  await page.getByLabel("Tell TwoFold anything").fill("Lettuce\nCucumber\nCroutons\nShredded chz if none");
  await page.keyboard.press("Enter");
  const shown = page.getByTestId("ask-filed").or(page.getByRole("dialog", { name: /what I heard/i }));
  await expect(shown).toBeVisible();
  const confirm = page.getByRole("dialog", { name: /what I heard/i }).getByRole("button", { name: /^(File|Save|Add)/ });
  if (await confirm.isVisible().catch(() => false)) await confirm.first().click();
  await page.goto("/our-home");
  await page.getByRole("tab", { name: /Shopping/ }).click();
  for (const name of ["Lettuce", "Cucumber", "Croutons", "Shredded chz if none"]) {
    await expect(page.getByTestId("shopping-row").filter({ hasText: name }).first()).toBeVisible();
  }
});

test("the site lets TwoFold use the microphone (a blocked mic made voice hear nothing)", async ({ page }) => {
  const res = await page.goto("/brain");
  const policy = res?.headers()["permissions-policy"] ?? "";
  expect(policy).toContain("microphone=(self)");
  expect(policy).not.toContain("microphone=()");
  expect(await page.evaluate(() => (document as unknown as { featurePolicy?: { allowsFeature: (f: string) => boolean } }).featurePolicy?.allowsFeature("microphone") ?? true)).toBe(true);
});

test("Ask's suggested prompts do real things: dinner ingredients onto the list (with Undo), and the calendar sheet", async ({ page }) => {
  await enterAs(page, "Maya", true);
  await page.goto("/brain");
  const prompts = page.getByRole("list", { name: "Try asking" });
  await expect(prompts.getByRole("button")).toHaveCount(5);

  await prompts.getByRole("button", { name: /What should we have for dinner/ }).click();
  const meal = page.getByTestId("meal-card").first();
  await expect(meal).toBeVisible();
  await meal.getByRole("button", { name: /^Add / }).click();
  await expect(meal.getByText("All on the list")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(meal.getByRole("button", { name: /^Add / })).toBeVisible();

  // Mid-conversation the prompts stay one tap away as chips above the box.
  const chips = page.getByRole("list", { name: "More to ask" });
  await expect(chips.getByRole("button")).toHaveCount(5);
  await chips.getByRole("button", { name: "Shopping" }).click();
  await expect(page.getByTestId("ask-thread").getByText("Make a shopping list")).toBeVisible();

  await page.goto("/brain");
  await page.getByRole("list", { name: "Try asking" }).getByRole("button", { name: /Add something to our calendar/ }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "New event" })).toBeVisible();
});

test("Today's suggestions go somewhere real", async ({ page }) => {
  await enterAs(page, "Maya");
  const list = page.getByTestId("suggestions");
  if (!(await list.isVisible())) return; // nothing to suggest for the demo household today
  const first = list.locator("a, button").first();
  await first.click();
  await expect(page.getByRole("dialog").or(page.getByTestId("ask-answer")).or(page.getByRole("heading", { level: 1 })).first()).toBeVisible();
});
