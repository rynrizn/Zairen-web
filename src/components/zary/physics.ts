export interface Point { x: number; y: number }
export interface Sample extends Point { time: number }
export const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));

export function landingPoint(position: Point, samples: Sample[], bounds: Point): Point {
  const end = samples.at(-1);
  const start = end && samples.find(sample => end.time - sample.time <= 100);
  const projection = end && start ? 180 / Math.max(16, end.time - start.time) : 0;
  const x = clamp(position.x + (end && start ? end.x - start.x : 0) * projection, bounds.x);
  const y = clamp(position.y + (end && start ? end.y - start.y : 0) * projection, bounds.y);
  const edgeX = x < bounds.x / 2 ? 0 : bounds.x;
  const edgeY = y < bounds.y / 2 ? 0 : bounds.y;
  const dx = Math.abs(x - edgeX);
  const dy = Math.abs(y - edgeY);
  return { x: dx <= dy || dx < 40 ? edgeX : x, y: dy <= dx || dy < 40 ? edgeY : y };
}
