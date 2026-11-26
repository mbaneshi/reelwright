"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Info } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { launchTemplate } from "./template-actions";
import type { Template } from "./template-schema";

type Props = Template;

export function TemplateCard({
  id,
  name,
  description,
  targetScene,
  sourceOverrides,
  autoStartRecording,
}: Props) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [launched, setLaunched] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  function onLaunch() {
    setError(null);
    setLaunched(false);
    startTransition(async () => {
      try {
        await launchTemplate(id);
        setLaunched(true);
        setTimeout(() => setLaunched(false), 4000);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Launch failed");
      }
    });
  }

  return (
    <Card className="flex h-56 w-full flex-col">
      <CardHeader className="flex-row items-start justify-between">
        <CardTitle>{name}</CardTitle>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label={showDetails ? "Hide details" : "Show details"}
          onClick={() => setShowDetails((v) => !v)}
        >
          <Info /> {showDetails ? "Less" : "Details"}
        </Button>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col justify-between gap-3 overflow-y-auto">
        {showDetails ? (
          <div className="space-y-1 text-sm text-muted-foreground">
            {description && <p>{description}</p>}
            <p>Scene: {targetScene}</p>
            <p>{sourceOverrides.length} source override{sourceOverrides.length === 1 ? "" : "s"}</p>
            <p>Auto-start recording: {autoStartRecording ? "yes" : "no"}</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Scene: {targetScene}</p>
        )}
        {launched && <p className="text-sm text-accent">✓ Launched — scene switched in OBS.</p>}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="flex gap-2">
          <Button size="sm" disabled={isPending} onClick={onLaunch}>
            {isPending ? "Launching…" : "Launch"}
          </Button>
          <Link href={`/content/templates/${id}`}>
            <Button size="sm" variant="outline">
              Edit
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
