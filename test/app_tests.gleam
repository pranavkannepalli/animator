//// Running the TypeScript app's tests, which are in test/app/, as checks of a
//// question. See app_tests_ffi.mjs for how.

@external(javascript, "./app_tests_ffi.mjs", "run_vitest")
fn run_vitest(question: String) -> Nil

/// A check that runs the vitest tests with this question's name in their own.
pub fn vitest(question: String) -> fn() -> Nil {
  fn() { run_vitest(question) }
}
