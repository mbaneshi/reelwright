"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, useFieldArray, useWatch, type Control } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createTemplate,
  updateTemplate,
  deleteTemplate,
  fetchLiveScenes,
  fetchLiveSources,
} from "./template-actions";
import { templateInputSchema, type TemplateInput } from "./template-schema";

type TemplateWithId = TemplateInput & { id: string };

type Props = { mode: "create" } | { mode: "edit"; template: TemplateWithId };

function SourceOverrideRow({
  control,
  index,
  availableSources,
  error,
  onChangeSourceName,
  onChangeVisible,
  onRemove,
}: {
  control: Control<TemplateInput>;
  index: number;
  availableSources: string[];
  error?: string;
  onChangeSourceName: (value: string) => void;
  onChangeVisible: (value: boolean) => void;
  onRemove: () => void;
}) {
  const sourceName = useWatch({ control, name: `sourceOverrides.${index}.sourceName` });
  const visible = useWatch({ control, name: `sourceOverrides.${index}.visible` });

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <Select value={sourceName} onValueChange={onChangeSourceName}>
          <SelectTrigger className="flex-1">
            <SelectValue placeholder="Choose a source" />
          </SelectTrigger>
          <SelectContent>
            {availableSources.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-1.5">
          <Switch checked={visible} onCheckedChange={onChangeVisible} />
          <span className="text-xs text-muted-foreground">
            {visible ? "Visible on launch" : "Hidden on launch"}
          </span>
        </div>
        <Button type="button" size="sm" variant="ghost" onClick={onRemove}>
          Remove
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

export function TemplateForm(props: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [scenes, setScenes] = useState<string[] | null>(null);
  const [sceneLoadError, setSceneLoadError] = useState<string | null>(null);
  const [loadingScenes, setLoadingScenes] = useState(false);
  const [availableSources, setAvailableSources] = useState<string[]>([]);
  const [sourcesLoadedCount, setSourcesLoadedCount] = useState<number | null>(null);
  const [loadingSources, setLoadingSources] = useState(false);
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, startDeleteTransition] = useTransition();

  const defaultValues: TemplateInput =
    props.mode === "edit"
      ? props.template
      : { name: "", description: "", targetScene: "", sourceOverrides: [], autoStartRecording: false };

  const { register, handleSubmit, control, setValue, formState } =
    useForm<TemplateInput>({
      resolver: zodResolver(templateInputSchema),
      defaultValues,
    });
  const { fields, append, remove } = useFieldArray({ control, name: "sourceOverrides" });
  const targetScene = useWatch({ control, name: "targetScene" });
  const autoStartRecording = useWatch({ control, name: "autoStartRecording" });

  async function loadScenes() {
    setSceneLoadError(null);
    setLoadingScenes(true);
    try {
      const { scenes, currentScene } = await fetchLiveScenes();
      setScenes(scenes);
      // Pre-select OBS's current scene so the picker isn't left empty after a successful load.
      if (!targetScene) setValue("targetScene", currentScene);
    } catch (e) {
      setSceneLoadError(e instanceof Error ? e.message : "Failed to load scenes");
    } finally {
      setLoadingScenes(false);
    }
  }

  async function loadSources() {
    setSceneLoadError(null);
    setLoadingSources(true);
    setSourcesLoadedCount(null);
    try {
      const { sources } = await fetchLiveSources();
      setAvailableSources(sources.map((s) => s.name));
      setSourcesLoadedCount(sources.length);
    } catch (e) {
      setSceneLoadError(e instanceof Error ? e.message : "Failed to load sources");
    } finally {
      setLoadingSources(false);
    }
  }

  function onDelete() {
    if (props.mode !== "edit") return;
    if (!deleteArmed) {
      setDeleteArmed(true);
      return;
    }
    setDeleteError(null);
    startDeleteTransition(async () => {
      try {
        await deleteTemplate(props.template.id);
        router.push("/content/templates");
      } catch (e) {
        setDeleteError(e instanceof Error ? e.message : "Delete failed");
        setDeleteArmed(false);
      }
    });
  }

  function onSubmit(values: TemplateInput) {
    setSubmitError(null);
    startTransition(async () => {
      try {
        if (props.mode === "create") {
          await createTemplate(values);
        } else {
          await updateTemplate(props.template.id, values);
        }
        router.push("/content/templates");
      } catch (e) {
        setSubmitError(e instanceof Error ? e.message : "Save failed");
      }
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="max-w-lg space-y-4">
      <h1 className="text-4xl font-medium">
        {props.mode === "create" ? "New Template" : "Edit Template"}
      </h1>

      <div className="space-y-1">
        <Label htmlFor="name">Name</Label>
        <Input id="name" {...register("name")} />
        {formState.errors.name && (
          <p className="text-sm text-destructive">{formState.errors.name.message}</p>
        )}
      </div>

      <div className="space-y-1">
        <Label htmlFor="description">Description</Label>
        <Input id="description" {...register("description")} />
      </div>

      <div className="space-y-1">
        <Label>Target scene</Label>
        {scenes === null ? (
          <Button type="button" size="sm" variant="outline" disabled={loadingScenes} onClick={loadScenes}>
            {loadingScenes ? "Loading scenes…" : "Load scenes from OBS"}
          </Button>
        ) : (
          <>
            <Select value={targetScene} onValueChange={(v) => setValue("targetScene", v)}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a scene" />
              </SelectTrigger>
              <SelectContent>
                {scenes.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              ✓ Loaded {scenes.length} scene{scenes.length === 1 ? "" : "s"} from OBS.
            </p>
          </>
        )}
        {sceneLoadError && <p className="text-sm text-destructive">{sceneLoadError}</p>}
        {formState.errors.targetScene && (
          <p className="text-sm text-destructive">{formState.errors.targetScene.message}</p>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Source overrides</Label>
          <Button type="button" size="sm" variant="outline" disabled={loadingSources} onClick={loadSources}>
            {loadingSources ? "Loading sources…" : "Load sources from OBS's current scene"}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Optional: force specific sources on or off whenever this template launches (e.g. hide
          a webcam for a screen-only recording). Leave empty to launch the scene exactly as
          it&apos;s already configured in OBS. Sources load from whatever scene is currently
          live in OBS, not necessarily the scene selected above — switch to it in OBS first if
          they don&apos;t match.
        </p>
        {sourcesLoadedCount !== null && (
          <p className="text-xs text-muted-foreground">
            ✓ Loaded {sourcesLoadedCount} source{sourcesLoadedCount === 1 ? "" : "s"} from OBS.
          </p>
        )}
        {fields.map((field, index) => (
          <SourceOverrideRow
            key={field.id}
            control={control}
            index={index}
            availableSources={availableSources}
            error={formState.errors.sourceOverrides?.[index]?.sourceName?.message}
            onChangeSourceName={(v) => setValue(`sourceOverrides.${index}.sourceName`, v, { shouldValidate: true })}
            onChangeVisible={(v) => setValue(`sourceOverrides.${index}.visible`, v)}
            onRemove={() => remove(index)}
          />
        ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={availableSources.length === 0}
          onClick={() => append({ sourceName: "", visible: true })}
        >
          Add source override
        </Button>
        {availableSources.length === 0 && (
          <p className="text-xs text-muted-foreground">
            Load sources from OBS above before adding an override.
          </p>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Switch
          checked={autoStartRecording}
          onCheckedChange={(v) => setValue("autoStartRecording", v)}
        />
        <Label>Start recording on launch</Label>
      </div>

      {submitError && <p className="text-sm text-destructive">{submitError}</p>}

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save"}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.push("/content/templates")}>
          Cancel
        </Button>
        {props.mode === "edit" && (
          <Button
            type="button"
            variant="destructive"
            disabled={isDeleting}
            onClick={onDelete}
            className="ms-auto"
          >
            {isDeleting ? "Deleting…" : deleteArmed ? "Click again to confirm delete" : "Delete"}
          </Button>
        )}
      </div>
      {deleteError && <p className="text-sm text-destructive">{deleteError}</p>}
    </form>
  );
}
