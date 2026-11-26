// Runs grading/*/autograder.mjs, each of which prints a report (grading/report.mjs)
// and exits with whether its checks passed. A test fails with that report as its
// message. Tests run with the project as their working directory.

import { execFile } from "node:child_process";
import { promisify } from "node:util";

// A browser check of a submission that never loads waits two minutes for its editor
// before it reports that.
export const AUTOGRADER_TIMEOUT_MS = 300_000;

export async function runAutograder(script: string, args: string[]) {
  try {
    await promisify(execFile)(process.execPath, [script, ...args]);
  } catch (e) {
    const { stdout, message } = e as { stdout?: string; message: string };
    throw new Error(stdout?.trim() || message);
  }
}
