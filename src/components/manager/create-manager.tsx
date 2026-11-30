"use client";

import { DicesIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createManager } from "@/lib/engine/manager/career";
import type { ManagerSave } from "@/lib/engine/manager/types";
import { newSeed } from "@/lib/engine/rng";
import type { World } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { Face, faceCount } from "../career/face";
import { isHebrewName } from "../career/helpers";
import type { ManagerDict } from "./common";

function threeFaces(not: number[] = []) {
  const n = faceCount("manager");
  const out = new Set<number>();
  while (out.size < 3) {
    const f = newSeed() % n;
    if (!not.includes(f) || n <= 6) out.add(f);
  }
  return [...out];
}

/** A name in Hebrew and a face: that's a manager. */
export function CreateManager({ t, world, onDone }: { t: ManagerDict; world: World; onDone: (s: ManagerSave) => void }) {
  const c = t.create;
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const [faces, setFaces] = useState(() => threeFaces());
  const [face, setFace] = useState(() => faces[0]);
  const valid = isHebrewName(name);
  return (
    <section className="mx-auto grid max-w-md gap-5 px-4 py-6">
      <div>
        <h1 className="font-heading text-3xl font-black">{c.title}</h1>
        <p className="text-sm text-muted-foreground">{c.subtitle}</p>
      </div>
      <div className="rounded-3xl border bg-card p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-bold">{c.face}</p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              const f = threeFaces(faces);
              setFaces(f);
              setFace(f[0]);
            }}
          >
            <DicesIcon aria-hidden /> {c.newFace}
          </Button>
        </div>
        <div key={faces.join()} className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={c.face}>
          {faces.map((f, i) => (
            <button key={f} type="button" role="radio" aria-checked={face === f} onClick={() => setFace(f)} className={cn("animate-pop overflow-hidden rounded-2xl ring-offset-2 ring-offset-card transition", face === f ? "scale-[1.03] ring-4 ring-sky-500" : "opacity-70 hover:opacity-100")} style={{ animationDelay: `${i * 70}ms` }}>
              <Face seed={f} kind="manager" className="aspect-square w-full" />
            </button>
          ))}
        </div>
      </div>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (valid) onDone(createManager({ name: name.trim().replace(/\s+/g, " ").slice(0, 24), face }, world));
        }}
      >
        <div className="grid gap-2">
          <Label htmlFor="mname">{c.name}</Label>
          <Input id="mname" dir="rtl" lang="he" autoComplete="off" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => setTouched(true)} aria-invalid={touched && !valid} className="h-12 text-lg font-bold" />
          <p className={cn("text-xs", touched && !valid ? "font-semibold text-destructive" : "text-muted-foreground")}>{c.nameHint}</p>
        </div>
        <Button type="submit" size="lg" className="shine h-14 bg-sky-600 text-lg font-black text-white hover:bg-sky-700">
          {c.go}
        </Button>
      </form>
    </section>
  );
}
