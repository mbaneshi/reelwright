"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { launchObs } from "./obs-actions";

export function RunObsButton() {
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={isPending}
      onClick={() => startTransition(() => launchObs())}
    >
      {isPending ? "Launching…" : "Run OBS"}
    </Button>
  );
}
