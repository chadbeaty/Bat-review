"use client";

import { Sheet } from "./Sheet";
import type { Household } from "@/lib/household";
import { BUDGETS, BUDGET_LABEL, CATEGORIES, type Budget, type CategoryId, type Energy, type Setting } from "@/lib/quests/types";

export type Tune = { budget?: Budget; participants?: string[]; setting?: Setting; energy?: Energy | "any"; radiusMiles?: number; categories?: CategoryId[] };

const LAUNCH_CATS = Object.values(CATEGORIES).filter((c) => c.launch);

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <fieldset className="mb-5">
      <legend className="mb-2 text-[13px] font-bold text-pine-3">{label}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className="chip rounded-full px-3.5 py-2 text-[14px] font-semibold">
      {children}
    </button>
  );
}

/** The full Quest Generator controls, tucked behind "Tune it" so the default path stays one tap. */
export function TuneSheet({ open, onClose, household, value, onChange, onDeal }: { open: boolean; onClose: () => void; household: Household; value: Tune; onChange: (t: Tune) => void; onDeal: () => void }) {
  const set = (patch: Tune) => onChange({ ...value, ...patch });
  const who = value.participants ?? [];
  const budget = value.budget ?? household.budget;
  const setting = value.setting ?? household.setting;
  const energy = value.energy ?? "any";
  const radius = value.radiusMiles ?? household.radiusMiles;
  const cats = value.categories ?? [];

  return (
    <Sheet open={open} onClose={onClose} title="Tune it">
      <Group label="Who's coming">
        <Chip on={!who.length} onClick={() => set({ participants: [] })}>
          Everyone
        </Chip>
        {household.members.map((m, i) => {
          const label = m.name || (m.kind === "child" ? `Kid${m.age !== undefined ? `, ${m.age}` : ""}` : i === 0 ? "Me" : "Grown-up");
          const on = who.includes(m.id);
          return (
            <Chip key={m.id} on={on} onClick={() => set({ participants: on ? who.filter((x) => x !== m.id) : [...who, m.id] })}>
              {label}
            </Chip>
          );
        })}
      </Group>
      <Group label="Budget">
        {BUDGETS.map((b) => (
          <Chip key={b} on={budget === b} onClick={() => set({ budget: b })}>
            {BUDGET_LABEL[b]}
          </Chip>
        ))}
      </Group>
      <Group label="Inside or out">
        {(["either", "indoor", "outdoor"] as const).map((s) => (
          <Chip key={s} on={setting === s} onClick={() => set({ setting: s })}>
            {s === "either" ? "Either" : s === "indoor" ? "Indoors" : "Outdoors"}
          </Chip>
        ))}
      </Group>
      <Group label="Energy level">
        {(["any", "low", "medium", "high"] as const).map((e) => (
          <Chip key={e} on={energy === e} onClick={() => set({ energy: e })}>
            {e === "any" ? "Read the room" : e === "low" ? "Low-key" : e === "medium" ? "Medium" : "Bouncing off walls"}
          </Chip>
        ))}
      </Group>
      <Group label="How far will you go">
        {[0, 1, 5, 10, 25].map((r) => (
          <Chip key={r} on={radius === r} onClick={() => set({ radiusMiles: r })}>
            {r === 0 ? "Stay home" : `${r} mi`}
          </Chip>
        ))}
      </Group>
      <Group label="Kind of quest (optional)">
        {LAUNCH_CATS.map((c) => {
          const on = cats.includes(c.id);
          return (
            <Chip key={c.id} on={on} onClick={() => set({ categories: on ? cats.filter((x) => x !== c.id) : [...cats, c.id] })}>
              {c.label}
            </Chip>
          );
        })}
      </Group>
      <div className="safe-bottom sticky bottom-0 -mx-5 flex gap-2 bg-oat px-5 pt-2">
        <button type="button" onClick={() => onChange({})} className="chip h-14 rounded-full px-5 text-[15px] font-bold">
          Reset
        </button>
        <button type="button" onClick={onDeal} className="h-14 flex-1 rounded-full bg-persimmon text-[16px] font-bold text-cream">
          Deal with these
        </button>
      </div>
    </Sheet>
  );
}
