"use client";

import { useState, useTransition } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { updateTaskStatus, dropTask } from "./tasks-actions";

const STATUSES = ["inbox", "next", "in_progress", "waiting", "done"] as const;

export function TaskRow({
  id,
  title,
  notes,
  status,
}: {
  id: string;
  title: string;
  notes: string | null;
  status: string;
}) {
  const [value, setValue] = useState(status);
  const [isPending, startTransition] = useTransition();

  return (
    <Card className="flex flex-row flex-wrap items-center justify-between gap-4 p-4">
      <div className="min-w-0 flex-1 basis-48 break-words">
        <p className="font-medium">{title}</p>
        {notes && <p className="text-sm text-muted-foreground">{notes}</p>}
      </div>
      <div className="flex items-center gap-2">
        <Select
          value={value}
          disabled={isPending}
          onValueChange={(next) => {
            setValue(next as string);
            startTransition(() => {
              updateTaskStatus(id, next as string);
            });
          }}
        >
          <SelectTrigger size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          size="sm"
          disabled={isPending}
          onClick={() => startTransition(() => dropTask(id))}
        >
          Drop
        </Button>
      </div>
    </Card>
  );
}
