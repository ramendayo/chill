import type { Point, Rect } from "./types";

export function containsPoint(area: Rect, point: Point): boolean {
  return point.x >= area.x && point.x < area.x + area.w && point.y >= area.y && point.y < area.y + area.h;
}
