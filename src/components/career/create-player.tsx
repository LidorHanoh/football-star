"use client";

import { DicesIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { NewPlayerInput } from "@/lib/engine/career";
import { DEFAULT_KIT } from "@/lib/engine/attrs";
import { newSeed } from "@/lib/engine/rng";
import { type Position } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { Face, faceCount } from "./face";
import type { Locale } from "@/i18n/config";
import { type CareerDict, isHebrewName } from "./helpers";
import { KIT_STYLES, KitPreview } from "./kit-preview";
import { Flag } from "./region-picker";
import { typicalBody } from "@/lib/engine/body";
import { BodyPicker } from "./v16";

/** Where each position sits on the mini pitch (x: 0 left → 100 right, y: 0 attack → 100 own goal). */
const SPOTS: Record<Position, { x: number; y: number }> = {
  ST: { x: 50, y: 12 }, LW: { x: 16, y: 22 }, RW: { x: 84, y: 22 }, AM: { x: 50, y: 34 },
  CM: { x: 50, y: 50 }, DM: { x: 50, y: 64 }, LB: { x: 14, y: 72 }, RB: { x: 86, y: 72 }, CB: { x: 50, y: 78 }, GK: { x: 50, y: 92 },
};

/** Three different faces, drawn at random from the whole pack (1,000 of them). */
function randomFaces(not: number[] = []) {
  const n = faceCount();
  const out = new Set<number>();
  while (out.size < 3) {
    const f = newSeed() % n;
    if (!not.includes(f)) out.add(f);
  }
  return [...out];
}

/** The shirt on this screen: Israel blue and white. */
const SHIRT = { ...KIT_STYLES[0], primary: "#f8fafc", secondary: "#1d4ed8", text: "#1d4ed8", pattern: "plain" as const };

export function CreatePlayer({ t, locale, onDone }: { t: CareerDict; locale: Locale; onDone: (input: NewPlayerInput) => void }) {
  const c = t.create;
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const [position, setPosition] = useState<Position>("ST");
  const [foot, setFoot] = useState<"right" | "left">("right");
  const [kit, setKit] = useState<number | null>(null);
  // Your build: starts at the usual one for the position until you move a slider.
  const [body, setBody] = useState<{ h: number; w: number } | null>(null);
  const build = body ?? typicalBody(position);
  const [faces, setFaces] = useState(() => randomFaces());
  const [face, setFace] = useState(() => faces[0]);
  const number = kit ?? DEFAULT_KIT[position];
  const valid = isHebrewName(name);
  void locale;

  return (
    <section className="mx-auto max-w-3xl px-3 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-8">
      <div className="mb-4 flex items-center gap-3">
        <Flag code="il" className="h-8 w-11 rounded-md shadow" />
        <div>
          <h1 className="font-heading text-2xl leading-tight font-extrabold sm:text-3xl">{c.title}</h1>
          <p className="text-sm text-muted-foreground">{c.subtitle}</p>
        </div>
      </div>
      <form
        className="grid gap-5 md:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (valid) onDone({ name: name.trim().replace(/\s+/g, " ").slice(0, 24), position, foot, kit: number, face, height: build.h, weight: build.w });
        }}
      >
        <div className="grid content-start gap-5">
          {/* Face: three to choose from, roll for three new ones */}
          <div className="rounded-3xl border bg-card p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-bold">{c.face}</p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  const next = randomFaces(faces);
                  setFaces(next);
                  setFace(next[0]);
                }}
              >
                <DicesIcon aria-hidden /> {c.newFace}
              </Button>
            </div>
            <div key={faces.join()} className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={c.face}>
              {faces.map((f, i) => (
                <button
                  key={f}
                  type="button"
                  role="radio"
                  aria-checked={face === f}
                  onClick={() => setFace(f)}
                  className={cn("animate-pop relative overflow-hidden rounded-2xl ring-offset-2 ring-offset-card transition duration-200", face === f ? "scale-[1.03] ring-4 ring-primary" : "opacity-70 hover:opacity-100")}
                  style={{ animationDelay: `${i * 70}ms` }}
                >
                  <Face seed={f} number={face === f ? number : undefined} className="aspect-square w-full" />
                  {face === f && <span className="absolute end-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-primary text-xs font-black text-primary-foreground shadow">✓</span>}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="pname">{c.name}</Label>
            <Input
              id="pname"
              dir="rtl"
              lang="he"
              autoComplete="off"
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setTouched(true)}
              aria-invalid={touched && !valid}
              className="h-12 text-lg font-bold"
            />
            <p className={cn("text-xs", touched && !valid ? "font-semibold text-destructive" : "text-muted-foreground")}>{touched && !valid ? c.hebrewOnly : c.nameHint}</p>
          </div>

          <div className="grid grid-cols-[auto_1fr] items-end gap-3">
            <div className="grid gap-2">
              <Label htmlFor="pkit">{c.kit}</Label>
              <Input id="pkit" type="number" inputMode="numeric" min={1} max={99} value={number} onChange={(e) => setKit(Math.max(1, Math.min(99, Number(e.target.value) || 1)))} className="h-12 w-24 text-center font-heading text-xl font-bold" />
            </div>
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm font-medium">{c.foot}</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["right", "left"] as const).map((f) => (
                  <Button key={f} type="button" variant={foot === f ? "default" : "outline"} className="h-12" onClick={() => setFoot(f)} aria-pressed={foot === f}>
                    {c[f]}
                  </Button>
                ))}
              </div>
            </fieldset>
          </div>
        </div>

        <div className="grid content-start gap-5">
          {/* Your shirt, live: name + number on the back */}
          <div className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(circle_at_50%_30%,#1e3a8a_0%,#0b1220_75%)] p-4 shadow-sm">
            <span aria-hidden className="absolute inset-x-1/4 top-0 h-2/3 rounded-full bg-white/10 blur-2xl" />
            <KitPreview name={name} number={number} kit={SHIRT} className="relative mx-auto w-full max-w-[13rem] drop-shadow-[0_12px_24px_rgba(0,0,0,0.5)]" />
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">
              {c.position}: <strong>{t.positions[position]}</strong>
            </legend>
            {/* Mini pitch, always drawn left-to-right so LW is on the left in every language */}
            <div dir="ltr" className="relative mx-auto aspect-[4/3] w-full max-w-sm overflow-hidden rounded-2xl border-2 border-white/30 bg-[repeating-linear-gradient(0deg,#15803d_0_12.5%,#166534_12.5%_25%)] shadow-inner">
              <div className="absolute inset-x-0 top-1/2 h-px bg-white/30" />
              <div className="absolute top-1/2 left-1/2 size-16 -translate-1/2 rounded-full border border-white/30" />
              <div className="absolute bottom-0 left-1/2 h-[16%] w-1/2 -translate-x-1/2 border border-b-0 border-white/30" />
              <div className="absolute top-0 left-1/2 h-[16%] w-1/2 -translate-x-1/2 border border-t-0 border-white/30" />
              {(Object.keys(SPOTS) as Position[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPosition(p)}
                  aria-pressed={position === p}
                  aria-label={t.positions[p]}
                  style={{ left: `${SPOTS[p].x}%`, top: `${SPOTS[p].y}%` }}
                  className={cn("absolute grid h-8 min-w-11 -translate-1/2 place-items-center rounded-full px-2 text-xs font-bold shadow transition", position === p ? "scale-110 bg-white text-emerald-900 ring-4 ring-amber-300" : "bg-emerald-950/70 text-white hover:bg-emerald-950")}
                >
                  {p}
                </button>
              ))}
            </div>
          </fieldset>
          <BodyPicker pos={position} h={build.h} w={build.w} t={t} onChange={(h, w) => setBody({ h, w })} />
        </div>

        <div className="sticky bottom-0 -mx-3 border-t bg-background/90 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:static md:col-span-2 md:mx-0 md:border-0 md:bg-transparent md:p-0">
          <Button type="submit" size="lg" className="shine h-14 w-full text-lg font-black md:ms-auto md:w-auto md:px-10">
            {c.go}
          </Button>
        </div>
      </form>
    </section>
  );
}
