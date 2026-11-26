"use server";

import { exec } from "node:child_process";
import { promisify } from "node:util";
import { requireExecutionContext } from "@/lib/auth/context";

const execAsync = promisify(exec);

export async function launchObs() {
  await requireExecutionContext();
  await execAsync("open -a OBS");
}
