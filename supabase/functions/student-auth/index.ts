import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const DEFAULT_STUDENT_PASSWORD = "123456";

type Body = {
  action?: "provision" | "reset-password";
  email?: string;
  studentId?: string;
};

type ErrorCode = "not_registered" | "deactivated";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function escapeIlike(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const body = (await req.json()) as Body;
    const action = body.action || "provision";

    if (action === "reset-password") {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader?.startsWith("Bearer ")) {
        return json({ error: "Unauthorized" }, 401);
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const token = authHeader.replace("Bearer ", "");
      const { data: claimsData, error: claimsError } = await callerClient.auth.getClaims(token);
      if (claimsError || !claimsData?.claims?.sub) {
        return json({ error: "Unauthorized" }, 401);
      }

      const callerId = claimsData.claims.sub as string;
      const { data: roleData } = await callerClient
        .from("user_roles")
        .select("role")
        .eq("user_id", callerId)
        .in("role", ["admin", "team"])
        .maybeSingle();
      if (!roleData) {
        return json({ error: "Admin or team access required" }, 403);
      }

      if (!body.studentId) {
        return json({ error: "studentId required" }, 400);
      }

      const { data: student, error: studentError } = await adminClient
        .from("course_students")
        .select("id, email, auth_user_id, is_active")
        .eq("id", body.studentId)
        .maybeSingle();
      if (studentError || !student) {
        return json({ error: studentError?.message || "Student not found" }, 404);
      }
      if (!student.is_active) {
        return json({ error: "Student is deactivated", code: "deactivated" satisfies ErrorCode }, 400);
      }

      let authUserId = student.auth_user_id as string | null;
      if (!authUserId) {
        const provisioned = await provisionStudent(adminClient, student.email);
        if ("error" in provisioned) {
          return json(
            { error: provisioned.error, code: provisioned.code },
            provisioned.status,
          );
        }
        authUserId = provisioned.userId;
      }

      const { error: updateError } = await adminClient.auth.admin.updateUserById(authUserId, {
        password: DEFAULT_STUDENT_PASSWORD,
      });
      if (updateError) {
        return json({ error: updateError.message }, 400);
      }

      return json({ success: true, password: DEFAULT_STUDENT_PASSWORD });
    }

    // action === "provision" (public)
    const email = (body.email || "").trim().toLowerCase();
    if (!email) {
      return json({ error: "email required" }, 400);
    }

    const result = await provisionStudent(adminClient, email);
    if ("error" in result) {
      return json({ error: result.error, code: result.code }, result.status);
    }
    return json({
      success: true,
      userId: result.userId,
      created: result.created,
      defaultPassword: result.created ? DEFAULT_STUDENT_PASSWORD : undefined,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return json({ error: message }, 500);
  }
});

async function applyDefaultPasswordIfNeverSignedIn(
  adminClient: ReturnType<typeof createClient>,
  userId: string,
): Promise<boolean> {
  const { data, error } = await adminClient.auth.admin.getUserById(userId);
  if (error || !data.user) return false;
  // Only force default password for accounts that have never completed a sign-in.
  if (data.user.last_sign_in_at) return false;
  const { error: updateError } = await adminClient.auth.admin.updateUserById(userId, {
    password: DEFAULT_STUDENT_PASSWORD,
  });
  return !updateError;
}

async function provisionStudent(
  adminClient: ReturnType<typeof createClient>,
  email: string,
): Promise<
  | { userId: string; created: boolean }
  | { error: string; status: number; code?: ErrorCode }
> {
  const normalized = email.trim().toLowerCase();

  // Prefer exact match (post-normalization), then case-insensitive for legacy rows.
  let student: {
    id: string;
    email: string;
    auth_user_id: string | null;
    is_active: boolean;
  } | null = null;

  const exact = await adminClient
    .from("course_students")
    .select("id, email, auth_user_id, is_active")
    .eq("email", normalized)
    .maybeSingle();
  if (exact.error) {
    return { error: exact.error.message, status: 500 };
  }
  student = exact.data;

  if (!student) {
    const fuzzy = await adminClient
      .from("course_students")
      .select("id, email, auth_user_id, is_active")
      .ilike("email", escapeIlike(normalized))
      .limit(1)
      .maybeSingle();
    if (fuzzy.error) {
      return { error: fuzzy.error.message, status: 500 };
    }
    student = fuzzy.data;
    // Heal mixed-case / whitespace emails so later lookups use the exact path.
    if (student && student.email !== normalized) {
      await adminClient
        .from("course_students")
        .update({ email: normalized })
        .eq("id", student.id);
      student = { ...student, email: normalized };
    }
  }

  if (!student) {
    return {
      error: "This email is not registered. Please purchase the course first.",
      status: 404,
      code: "not_registered",
    };
  }
  if (!student.is_active) {
    return {
      error: "Your access has been deactivated. Please contact support.",
      status: 403,
      code: "deactivated",
    };
  }

  if (student.auth_user_id) {
    const applied = await applyDefaultPasswordIfNeverSignedIn(adminClient, student.auth_user_id);
    return { userId: student.auth_user_id, created: applied };
  }

  // Prefer linking an existing auth user; apply default password only if never signed in.
  const existing = await findAuthUserByEmail(adminClient, normalized);
  if (existing) {
    const { error: linkError } = await adminClient
      .from("course_students")
      .update({ auth_user_id: existing.id })
      .eq("id", student.id)
      .is("auth_user_id", null);
    if (linkError) {
      return { error: linkError.message, status: 500 };
    }
    const applied = await applyDefaultPasswordIfNeverSignedIn(adminClient, existing.id);
    return { userId: existing.id, created: applied };
  }

  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    email: normalized,
    password: DEFAULT_STUDENT_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: student.email, student: true },
  });

  if (createError || !created.user) {
    // Race: user may have been created between list and create.
    const raced = await findAuthUserByEmail(adminClient, normalized);
    if (raced) {
      await adminClient
        .from("course_students")
        .update({ auth_user_id: raced.id })
        .eq("id", student.id)
        .is("auth_user_id", null);
      const applied = await applyDefaultPasswordIfNeverSignedIn(adminClient, raced.id);
      return { userId: raced.id, created: applied };
    }
    return { error: createError?.message || "Could not create auth user", status: 400 };
  }

  const { error: linkError } = await adminClient
    .from("course_students")
    .update({ auth_user_id: created.user.id })
    .eq("id", student.id);

  if (linkError) {
    return { error: linkError.message, status: 500 };
  }

  return { userId: created.user.id, created: true };
}

async function findAuthUserByEmail(
  adminClient: ReturnType<typeof createClient>,
  email: string,
): Promise<{ id: string } | null> {
  const { data: rpcId, error: rpcError } = await adminClient.rpc(
    "find_auth_user_id_by_email",
    { p_email: email },
  );
  if (!rpcError && rpcId) {
    return { id: rpcId as string };
  }

  // Fallback if RPC is not deployed yet: page through all auth users.
  for (let page = 1; ; page++) {
    const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 200 });
    if (error) break;
    const match = data.users.find((u) => (u.email || "").toLowerCase() === email);
    if (match) return { id: match.id };
    if (data.users.length < 200) break;
  }
  return null;
}
