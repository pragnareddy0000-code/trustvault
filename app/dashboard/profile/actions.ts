"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import { HttpError } from "@/lib/authz/errors";
import {
  changeUserPassword,
  revokeAllOtherSessions,
  revokeOneOtherSession,
  updateUserName,
} from "@/lib/profile/service";

export interface NameUpdateActionState {
  error: string | null;
  success: string | null;
  name?: string;
}

export interface PasswordChangeActionState {
  error: string | null;
  success: string | null;
}

export interface SessionRevokeResult {
  error: string | null;
  success: string | null;
}

function extractActionError(err: unknown, fallback: string): string {
  if (err instanceof ZodError) {
    return err.issues[0]?.message || fallback;
  }
  if (err instanceof HttpError) {
    return err.message;
  }
  return fallback;
}

export async function updateNameAction(
  _prevState: NameUpdateActionState,
  formData: FormData
): Promise<NameUpdateActionState> {
  try {
    const user = await requireUser();
    // Ignore any client-sent role, email, or userId fields; read only `name`.
    const { name } = await updateUserName(user, formData.get("name"));
    revalidatePath("/dashboard/profile");
    revalidatePath("/dashboard");
    return {
      error: null,
      success: "Display name updated.",
      name,
    };
  } catch (err) {
    return {
      error: extractActionError(err, "Failed to update name."),
      success: null,
    };
  }
}

export async function changePasswordAction(
  _prevState: PasswordChangeActionState,
  formData: FormData
): Promise<PasswordChangeActionState> {
  try {
    const user = await requireUser();
    const res = await changeUserPassword(user, {
      currentPassword: formData.get("currentPassword"),
      newPassword: formData.get("newPassword"),
      confirmPassword: formData.get("confirmPassword"),
    });
    revalidatePath("/dashboard/profile");
    return {
      error: null,
      success: res.otherSessionsRevoked
        ? "Password updated and other devices signed out."
        : "Password updated.",
    };
  } catch (err) {
    return {
      error: extractActionError(err, "Failed to change password."),
      success: null,
    };
  }
}

export async function revokeSingleSessionAction(
  sessionId: string
): Promise<SessionRevokeResult> {
  try {
    const user = await requireUser();
    await revokeOneOtherSession(user, sessionId);
    revalidatePath("/dashboard/profile");
    return { error: null, success: "Device signed out." };
  } catch (err) {
    return {
      error: extractActionError(err, "Failed to revoke session."),
      success: null,
    };
  }
}

export async function revokeOtherSessionsAction(): Promise<SessionRevokeResult> {
  try {
    const user = await requireUser();
    const res = await revokeAllOtherSessions(user);
    revalidatePath("/dashboard/profile");
    return {
      error: null,
      success:
        res.count > 0
          ? `Signed out ${res.count} other device${res.count === 1 ? "" : "s"}.`
          : "No other active devices to sign out.",
    };
  } catch (err) {
    return {
      error: extractActionError(err, "Failed to sign out other devices."),
      success: null,
    };
  }
}
