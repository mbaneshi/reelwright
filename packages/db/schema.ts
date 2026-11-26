// The whole Drizzle schema, assembled once and shared by withDb, the admin client and the
// transitional `db` export.
import * as core from "./domains/core/schema";
import * as tasks from "./domains/tasks/schema";
import * as chat from "./domains/chat/schema";
import * as content from "./domains/content/schema";

export const schema = { ...core, ...tasks, ...chat, ...content };
