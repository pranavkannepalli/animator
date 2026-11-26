// Checks that the app has the elements that Gradescope's tests look for, so that a
// submission can be scored. They check nothing about how those elements behave: the
// tests that earn points for Problems 9 to 11 run only on Gradescope.
//
// renderToStaticMarkup renders the app without a browser and never runs its effects.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import App from "../../app/App";

const page = renderToStaticMarkup(<App />);

function tagsNamed(tag: string): string[] {
  return page.match(new RegExp(`<${tag}\\b[^>]*>`, "g")) ?? [];
}

describe("q9 animation ids", () => {
  test("animation-canvas", () => {
    expect(
      tagsNamed("canvas").some((tag) => tag.includes('id="animation-canvas"')),
      'When the app opens, there is no <canvas id="animation-canvas"> element. Add one to the page.',
    ).toBe(true);
  });

  test("code-editor", () => {
    expect(
      page,
      'When the app opens, no element has the id "code-editor", which CodeEditor provides. Keep it on the page.',
    ).toContain('id="code-editor"');
  });
});

describe("q10 control panel ids", () => {
  test("shape-slider", () => {
    expect(
      page,
      'When the app opens, no element has data-test-id="shape-slider". Tag the slider that sets shape_slider with data-test-id="shape-slider", and keep it on the page.',
    ).toContain('data-test-id="shape-slider"');
  });

  test("speed-slider", () => {
    expect(
      page,
      'When the app opens, no element has data-test-id="speed-slider". Tag the speed slider with data-test-id="speed-slider", and keep it on the page.',
    ).toContain('data-test-id="speed-slider"');
  });
});

describe("q11 drawing library ids", () => {
  test("drawing-select", () => {
    expect(
      tagsNamed("select").some((tag) =>
        tag.includes('data-test-id="drawing-select"'),
      ),
      'When the app opens, there is no <select> with data-test-id="drawing-select". Tag the drop-down menu with data-test-id="drawing-select".',
    ).toBe(true);
  });
});
