"use client";

import { useRef } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { createTask } from "./tasks-actions";

export function NewTaskForm() {
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form
      ref={formRef}
      action={async (formData) => {
        await createTask(formData);
        formRef.current?.reset();
      }}
      className="mb-6 flex flex-col gap-2 sm:flex-row"
    >
      <Input name="title" placeholder="New task title" required className="sm:max-w-xs" />
      <Input name="notes" placeholder="Notes (optional)" className="sm:max-w-xs" />
      <Button type="submit">Add</Button>
    </form>
  );
}
