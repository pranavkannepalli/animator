// The checks for Problems 13 and 14, which don't need a browser.

import { describe, test } from "vitest";
import { publicUrl, videoUrl } from "../../app/submission";
import { AUTOGRADER_TIMEOUT_MS, runAutograder } from "./autograders";

describe("q13 deploy your app", () => {
  test(
    "publicUrl serves the app",
    async () => {
      await runAutograder("grading/deployment/autograder.mjs", [publicUrl]);
    },
    AUTOGRADER_TIMEOUT_MS,
  );
});

describe("q14 record your extension", () => {
  test(
    "anyone with the videoUrl link can view it",
    async () => {
      await runAutograder("grading/video/autograder.mjs", [videoUrl]);
    },
    AUTOGRADER_TIMEOUT_MS,
  );
});
