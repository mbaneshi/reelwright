
// The only path to application data: withDb(ctx, fn) / withSql(ctx, fn) as app_rls under RLS (P1.3,
// #341). The BYPASSRLS `db` export was removed in P1.6 (#366); privileged work goes through the
// explicit escape hatch @reelwright/db/admin.
export { withDb, withSql, membershipsFor, createWithDb, endWithDb, type Tx, type Db, type Membership } from "./with-db";
export { ExecutionContext } from "./context";

export * from "./domains/core/schema";
export * from "./domains/tasks/schema";
export * from "./domains/chat/schema";
export * from "./domains/content/schema";
export * from "./domains/content/status";
