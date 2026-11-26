import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import { seedStage, type Recipe } from "@reelwright/preproduction";
import { fmt, gateLabel, recipeLabel, stageLabel, type Dict } from "@/lib/i18n";
import { createRun } from "./preproduction-actions";

export function NewRunForm({ recipe, recipes, t }: { recipe: Recipe; recipes: Recipe[]; t: Dict }) {
  const seed = seedStage(recipe.key);
  return (
    <form action={createRun} className="max-w-2xl space-y-5">
      <h1 className="text-4xl font-medium">{fmt(t.newRun.title, { recipe: recipeLabel(t, recipe.key, recipe.label) })}</h1>
      <nav aria-label={t.newRun.recipeNav} className="flex flex-wrap gap-2">
        {recipes.map((r) => (
          <Link key={r.key} href={`/content/runs/new/${r.key}`} aria-current={r.key === recipe.key ? "page" : undefined}
            className={`rounded-md border px-3 py-1 text-sm ${r.key === recipe.key ? "bg-foreground text-background" : ""}`}>
            {recipeLabel(t, r.key, r.label)}
          </Link>
        ))}
      </nav>
      <input type="hidden" name="recipe" value={recipe.key} />
      <div className="space-y-2">
        <Label htmlFor="idea" className="capitalize">{stageLabel(t, seed)}</Label>
        <textarea id="idea" name="idea" required minLength={3} rows={3} dir="auto"
          className="w-full rounded-md border bg-background p-2" placeholder={t.newRun.ideaPlaceholder} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="notes">{t.newRun.notes}</Label>
        <textarea id="notes" name="notes" rows={2} dir="auto" className="w-full rounded-md border bg-background p-2" />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t.newRun.gatesLegend}</legend>
        {recipe.stages.filter((s) => s.runner.type !== "human").map((s) => (
          <div key={s.key} className="flex items-center gap-3">
            <label htmlFor={`gate-${s.key}`} className="w-32 text-sm">{stageLabel(t, s.key)}</label>
            <select id={`gate-${s.key}`} name={`gate:${s.key}`} defaultValue={s.gate} className="rounded-md border bg-background px-2 py-1 text-sm">
              {(["auto", "notify", "approve"] as const).map((g) => <option key={g} value={g}>{gateLabel(t, g)}</option>)}
            </select>
          </div>
        ))}
      </fieldset>
      <Button type="submit">{t.newRun.start}</Button>
    </form>
  );
}
