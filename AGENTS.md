# Emoji Sheet guidance

## Product intent

Emoji Sheet turns a sequence of still images into a VRChat-compatible animated
emoji sprite sheet. It is for illustrators, avatar creators, and VRChat users
who want a quick local workflow without opening a full image editor.

## Important decisions

- Keep all image processing local in the browser.
- Keep the export canvas at 1024 × 1024 pixels.
- Choose a 2 × 2, 4 × 4, or 8 × 8 grid for 2–4, 5–16, or 17–64 frames.
- Preserve transparent pixels in PNG exports.
- Discord GIF exports must remain 128 × 128 pixels and below 256 KiB. Reduce
  colors, frames, and rendered detail automatically when needed.
- Loop and ping-pong are preview guidance; the uploaded sprite sheet contains
  frames only and playback behavior is selected in VRChat.
- Do not imply that this is an official VRChat product.
- Keep the gifenc MIT notice in `public/licenses/`.
- Preserve the quiet iruagaru visual language used by the existing tool suite.

## Required checks

Run before committing functional changes:

```bash
npm run check
```
