"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { TemplateCard } from "./template-card";
import type { Template } from "./template-schema";

export function TemplatesView({ templates }: { templates: Template[] }) {
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-4xl font-medium">OBS Templates</h1>
        <Link href="/content/templates/new">
          <Button size="sm">New Template</Button>
        </Link>
      </div>
      {templates.length === 0 ? (
        <p className="text-muted-foreground">No templates yet.</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((t) => (
            <TemplateCard key={t.id} {...t} />
          ))}
        </div>
      )}
    </div>
  );
}
