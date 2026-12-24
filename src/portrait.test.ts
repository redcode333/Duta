// Hedra's video takes the shape of the photo, so the photo is cut to 9:16.
import { expect, test } from "vitest";
import { portraitCrop } from "./portrait";

test.each([
  ["a square", 512, 512, { x: 112, y: 0, width: 288, height: 512 }],
  ["a landscape", 1600, 900, { x: 547, y: 0, width: 506, height: 900 }],
  ["a very tall one", 900, 2000, { x: 0, y: 200, width: 900, height: 1600 }],
])("%s photo is cut to 9:16 about its middle", (_, width, height, crop) => {
  expect(portraitCrop(width, height)).toEqual(crop);
});
