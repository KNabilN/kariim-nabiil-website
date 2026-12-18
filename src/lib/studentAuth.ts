import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

const STUDENT_AUTH_FN = "student-auth";
export const DEFAULT_STUDENT_PASSWORD = "123456";

export type StudentAuthErrorCode = "not_registered" | "deactivated";

type ProvisionResponse = {
  success?: boolean;
  userId?: string;
  created?: boolean;
  defaultPassword?: string;
  error?: string;
  code?: StudentAuthErrorCode;
};

type ResetPasswordResponse = {
  success?: boolean;
  password?: string;
  error?: string;
  code?: StudentAuthErrorCode;
};

async function readFnError(
  error: unknown,
  fallback: string,
): Promise<{ error: string; code?: StudentAuthErrorCode }> {
  if (error instanceof FunctionsHttpError) {
    try {
      const body = (await error.context.json()) as {
        error?: string;
        code?: StudentAuthErrorCode;
      };
      if (body?.error) {
        return {
          error: String(body.error),
          code: body.code,
        };
      }
    } catch {
      /* ignore parse errors */
    }
  }
  return {
    error: error instanceof Error ? error.message || fallback : fallback,
  };
}

export async function provisionStudentAuth(email: string): Promise<ProvisionResponse> {
  const { data, error } = await supabase.functions.invoke(STUDENT_AUTH_FN, {
    body: { action: "provision", email: email.trim().toLowerCase() },
  });
  const payload = (data || {}) as ProvisionResponse;
  if (payload.error) return payload;
  if (error) {
    return readFnError(error, "Could not provision student login");
  }
  return payload;
}

export async function resetStudentPassword(studentId: string): Promise<ResetPasswordResponse> {
  const { data, error } = await supabase.functions.invoke(STUDENT_AUTH_FN, {
    body: { action: "reset-password", studentId },
  });
  const payload = (data || {}) as ResetPasswordResponse;
  if (payload.error) return payload;
  if (error) {
    return readFnError(error, "Could not reset password");
  }
  return payload;
}

/** Provision Auth for a course student; if Auth already existed, force default password. */
export async function ensureStudentLogin(
  email: string,
  studentId: string,
): Promise<{ ok: boolean; created?: boolean; error?: string }> {
  const provision = await provisionStudentAuth(email);
  if (provision.error) {
    return { ok: false, error: provision.error };
  }
  if (!provision.created) {
    const reset = await resetStudentPassword(studentId);
    if (reset.error) {
      return { ok: false, created: false, error: reset.error };
    }
  }
  return { ok: true, created: Boolean(provision.created) };
}
