/**
 * Real multi-connection concurrency checks against a Postgres URL.
 *
 * Usage:
 *   DATABASE_URL=postgres://... node scripts/quiz-db-concurrent.mjs
 *
 * Expects migrations through 20261207120000_student_password_auth.sql.
 */
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
if (!databaseUrl) {
  console.error("UNEXECUTED: set DATABASE_URL (or SUPABASE_DB_URL) to run concurrent DB checks.");
  process.exit(2);
}

const { Client } = pg;

async function main() {
  const setup = new Client({ connectionString: databaseUrl });
  await setup.connect();

  const authUserId = crypto.randomUUID();
  const email = `concurrent-a-${crypto.randomUUID()}@example.com`;

  await setup.query(
    `INSERT INTO auth.users (
       instance_id, id, aud, role, email, encrypted_password,
       email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
       created_at, updated_at, confirmation_token, email_change,
       email_change_token_new, recovery_token
     ) VALUES (
       '00000000-0000-0000-0000-000000000000', $1::uuid,
       'authenticated', 'authenticated', $2,
       crypt('123456', gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
       now(), now(), '', '', '', ''
     )`,
    [authUserId, email],
  );

  const fixture = await setup.query(
    `
    WITH c AS (
      INSERT INTO public.paid_courses (title, price, currency, is_active, slug)
      VALUES ('Concurrent Quiz Course', 0, 'EGP', true, 'concurrent-quiz-' || gen_random_uuid()::text)
      RETURNING id
    ),
    a AS (
      INSERT INTO public.course_students (email, full_name, is_active, auth_user_id)
      VALUES ($2, 'Concurrent A', true, $1::uuid)
      RETURNING id
    )
    INSERT INTO public.course_student_access (student_id, course_id)
    SELECT a.id, c.id FROM a, c
    RETURNING student_id, course_id;
  `,
    [authUserId, email],
  );

  const { student_id: studentId, course_id: courseId } = fixture.rows[0];
  await setup.query(
    `INSERT INTO public.student_devices (student_id, device_fingerprint, device_name)
     VALUES ($1, $2, 'Concurrent Runner')`,
    [studentId, `fp-concurrent-${crypto.randomUUID()}`],
  );
  await setup.end();

  const claims = JSON.stringify({ sub: authUserId, role: "authenticated" });
  const clients = [new Client({ connectionString: databaseUrl }), new Client({ connectionString: databaseUrl })];
  await Promise.all(clients.map((c) => c.connect()));

  async function asUser(client) {
    await client.query(`SELECT set_config('request.jwt.claims', $1, false)`, [claims]);
    await client.query(`SELECT set_config('request.jwt.claim.sub', $1, false)`, [authUserId]);
  }

  await Promise.all(clients.map((c) => asUser(c)));

  const startReqs = [crypto.randomUUID(), crypto.randomUUID()];

  const starts = await Promise.all(
    clients.map((client, i) =>
      client.query(
        `SELECT public.start_quiz_attempt($1::uuid, 'l01-llms', 'lecture-1-ai-v2-website-names', $2::uuid) AS payload`,
        [courseId, startReqs[i]],
      ),
    ),
  );

  const attemptNos = starts.map((r) => r.rows[0].payload.attempt.attemptNo);
  const distinctStarts = new Set(attemptNos).size;

  const retryId = crypto.randomUUID();
  await Promise.all(
    clients.map((client) =>
      client.query(
        `SELECT public.submit_quiz_answer(
           $1::uuid, 'l01-prompt-engineering', 'lecture-1-ai-v2-website-names',
           'retry-q', 'a', false, $2::uuid
         ) AS payload`,
        [courseId, retryId],
      ),
    ),
  );

  const countRes = await clients[0].query(
    `SELECT q.attempt_count
     FROM public.quiz_question_answers q
     JOIN public.quiz_attempts a ON a.id = q.attempt_id
     WHERE a.student_id = $1::uuid
       AND a.quiz_id = 'l01-prompt-engineering'
       AND q.question_id = 'retry-q'`,
    [studentId],
  );

  await Promise.all(clients.map((c) => c.end()));

  const attemptCount = countRes.rows[0]?.attempt_count;
  const report = {
    executed: [
      {
        name: "concurrent start_quiz_attempt distinct attempt numbers",
        pass: distinctStarts === 2,
        detail: { attemptNos },
      },
      {
        name: "concurrent identical request_id submit counts once",
        pass: attemptCount === 1,
        detail: { attemptCount },
      },
    ],
  };

  console.log(JSON.stringify(report, null, 2));
  if (report.executed.some((x) => !x.pass)) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
