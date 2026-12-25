// One demo film, one address: on the site and in the README.
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { FILM } from "../../src/shared/film";

test("the demo link is a real video, and the README has the same one", () => {
  expect(FILM).toMatch(/^https:\/\/(youtu\.be\/|www\.youtube\.com\/watch\?v=)[\w-]{11}$/);
  expect(FILM).not.toContain("PASTE");
  expect(readFileSync("README.md", "utf8")).toContain(FILM);
});

test("nothing on the page links to an empty address", () => {
  expect(readFileSync("index.html", "utf8").match(/%FILM%/g)).toHaveLength(2);
});
