//// The test entry point: which tests belong to which question of the project.
////
//// `gleam test` runs every Gleam test in this directory with gleeunit, as usual;
//// `gleam test -- q1` runs one question's tests and `gleam test -- score` reports
//// every question's. grader.gleam is the whole of that machinery.
////
//// Phase 1's questions test the interpreter, in Gleam, and they are listed in
//// interpreter_questions.gleam, which proj/animator shares. Problems 9 to 11 and 13
//// to 14 test the TypeScript app, with vitest, so each just runs the tests in test/app
//// named after that question (see app_tests.gleam), which `npm test -- -t q9` also
//// does. Problems 9 to 11 are scored on Gradescope, by tests that aren't distributed
//// with the project. The tests for q9 to q11 in a student's copy only check that the
//// app has the elements that Gradescope's tests look for, so they are worth no points
//// there. The test for q12 only checks that extension.txt has been filled in, so it's
//// worth no points; it is extension_test.gleam, which proj/animator shares.

import app_tests
import extension_test as extension
import gleam/list
import grader.{check, question, untimed_check}
import interpreter_questions

pub fn main() -> Nil {
  grader.main(
    list.append(interpreter_questions.all(), [
      question("q9", 0, [
        untimed_check("animation_test", app_tests.vitest("q9")),
      ]),
      question("q10", 0, [
        untimed_check("control_panel_test", app_tests.vitest("q10")),
      ]),
      question("q11", 0, [
        untimed_check("drawing_library_test", app_tests.vitest("q11")),
      ]),
      question("q12", 0, [
        check("extension_description_test", extension.description_test),
      ]),
      question("q13", 1, [
        untimed_check("deployment_test", app_tests.vitest("q13")),
      ]),
      question("q14", 1, [untimed_check("video_test", app_tests.vitest("q14"))]),
    ]),
  )
}
