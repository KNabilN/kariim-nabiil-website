/**
 * Optional live DB integration checks.
 * Skipped unless QUIZ_DB_INTEGRATION=1 and service credentials are present.
 *
 * Preferred path for full coverage: `npm run test:db` (pgTAP in supabase/tests)
 * which covers cross-student access, lost-response retries, and concurrent-safe attempts.
 */
import { describe, expect, it } from "vitest";

const enabled = process.env.QUIZ_DB_INTEGRATION === "1";

describe.skipIf(!enabled)("quiz DB integration (live)", () => {
  it("placeholder: enable QUIZ_DB_INTEGRATION=1 after migration + use supabase test db", () => {
    expect(enabled).toBe(true);
  });
});
