import { z } from "zod";
import { SystemRole } from "./planning.js";

export const MIN_PASSWORD_LENGTH = 10;

const email = z
  .email()
  .max(254)
  .transform((e) => e.trim().toLowerCase());

export const RegisterRequest = z.object({
  email,
  displayName: z.string().trim().min(1).max(80),
  password: z.string().min(MIN_PASSWORD_LENGTH).max(200),
});
export type RegisterRequest = z.infer<typeof RegisterRequest>;

export const LoginRequest = z.object({
  email,
  password: z.string().min(1).max(200),
});
export type LoginRequest = z.infer<typeof LoginRequest>;

export const UpdateRoleRequest = z.object({ systemRole: SystemRole });
export type UpdateRoleRequest = z.infer<typeof UpdateRoleRequest>;

/** Header every state-changing request must carry; browsers block it on cross-site requests. */
export const CSRF_HEADER = "x-consilium-request";

/** Whether a user may create new projects. */
export function canCreateProjects(role: SystemRole): boolean {
  return role === "admin" || role === "projectCreator";
}
