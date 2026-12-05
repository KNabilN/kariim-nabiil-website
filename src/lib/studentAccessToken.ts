import { supabase } from "@/integrations/supabase/client";
import { getDeviceFingerprint } from "@/lib/deviceFingerprint";
import type { StudentSession } from "@/lib/studentSession";

type IssueResult = {
  accessToken: string;
  expiresAt: string;
  studentId: string;
};

export async function issueStudentAccessToken(studentId: string): Promise<IssueResult> {
  const { data, error } = await supabase.rpc("issue_student_access_token", {
    p_student_id: studentId,
    p_device_fingerprint: getDeviceFingerprint(),
    p_ttl_hours: 720,
  });

  if (error) throw error;
  const payload = data as { accessToken?: string; expiresAt?: string; studentId?: string } | null;
  if (!payload?.accessToken || !payload.expiresAt) {
    throw new Error("Could not issue student access token");
  }

  return {
    accessToken: payload.accessToken,
    expiresAt: payload.expiresAt,
    studentId: payload.studentId || studentId,
  };
}

export async function withAccessToken(session: StudentSession): Promise<StudentSession> {
  const issued = await issueStudentAccessToken(session.id);
  return {
    ...session,
    accessToken: issued.accessToken,
    accessTokenExpiresAt: issued.expiresAt,
  };
}
