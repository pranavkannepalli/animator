// Runs the vitest tests of one question as an ordinary (synchronous, from Gleam's
// point of view) test check. `gleam test` runs with the project as its working
// directory, and it has already compiled the interpreter these tests import.

import { execFileSync } from "node:child_process";

export function run_vitest(question) {
  try {
    execFileSync(
      "npx",
      ["vitest", "run", "--reporter=dot", "--testNamePattern", `\\b${question}\\b`],
      { stdio: "pipe", encoding: "utf8" },
    );
  } catch (e) {
    // A failure is thrown shaped like a Gleam `panic`, carrying what vitest printed,
    // so that grader.gleam prints it as the test's failure.
    const error = new Error(`${e.stdout ?? ""}${e.stderr ?? ""}`.trim() || e.message);
    error.gleam_error = "panic";
    error.file = "test/app_tests_ffi.mjs";
    error.line = 1;
    throw error;
  }
}
