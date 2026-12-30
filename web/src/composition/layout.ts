export type Rect = { x: number; y: number; width: number; height: number };
export type SplitLayout = { video: Rect; balls: Rect };

/**
 * Splits the frame vertically: the video takes the top, the preset the bottom.
 * `share` is the preset's fraction of the height (0..1).
 */
export function splitLayout(width: number, height: number, share: number): SplitLayout {
  const clamped = Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 0.5;
  const ballsHeight = Math.min(height, Math.max(0, Math.round(height * clamped)));
  const videoHeight = height - ballsHeight;
  return {
    video: { x: 0, y: 0, width, height: videoHeight },
    balls: { x: 0, y: videoHeight, width, height: ballsHeight },
  };
}
