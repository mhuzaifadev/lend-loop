import {
  customMutation,
  customQuery,
} from "convex-helpers/server/customFunctions";
import {
  action,
  httpAction,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "../_generated/server";
import { requireAdmin, requireUser } from "./auth";

export { action, httpAction, internalAction, internalMutation, internalQuery };

export const publicQuery = query;

export const publicMutation = mutation;

export const userQuery = customQuery(query, {
  args: {},
  input: async (ctx) => ({ ctx: { user: await requireUser(ctx) }, args: {} }),
});

export const userMutation = customMutation(mutation, {
  args: {},
  input: async (ctx) => ({ ctx: { user: await requireUser(ctx) }, args: {} }),
});

export const adminQuery = customQuery(query, {
  args: {},
  input: async (ctx) => ({ ctx: { user: await requireAdmin(ctx) }, args: {} }),
});

export const adminMutation = customMutation(mutation, {
  args: {},
  input: async (ctx) => ({ ctx: { user: await requireAdmin(ctx) }, args: {} }),
});
