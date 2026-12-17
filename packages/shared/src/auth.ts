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

export const ForgotPasswordRequest = z.object({ email });
export type ForgotPasswordRequest = z.input<typeof ForgotPasswordRequest>;

export const ResetPasswordRequest = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(MIN_PASSWORD_LENGTH).max(200),
});
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequest>;

export const ChangePasswordRequest = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(MIN_PASSWORD_LENGTH).max(200),
});
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequest>;

export const UpdateAccountRequest = z
  .object({
    displayName: z.string().trim().min(1).max(80),
    emailNotifications: z.boolean(),
  })
  .partial();
export type UpdateAccountRequest = z.infer<typeof UpdateAccountRequest>;

/** What the sign-in page needs to know about the server. */
export interface ServerStatus {
  signupOpen: boolean;
  firstUser: boolean;
  /** Whether the server can send email (password reset, email notifications). */
  mailEnabled: boolean;
}
