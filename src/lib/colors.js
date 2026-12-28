/**
 * Every theme color. Change one here and it changes everywhere:
 * - Tailwind classes read it through tailwind.config.js, so `gain` becomes `bg-gain` and `text-gain`.
 * - Code that cannot use classes (headers, switches, SVG icons) imports this file.
 *
 * DEFAULT is for text and buttons, soft for backgrounds, mark for bars and lines in charts.
 * After a change, restart with `npx expo start --clear`.
 */
module.exports = {
  screen: '#0b0e11', // screen background, and text on bright buttons
  card: '#151a21', // card background
  line: '#2a323d', // borders
  idle: '#5b6675', // things that are off or neutral
  ink: '#eef2f6', // main text
  muted: '#9aa5b4', // secondary text
  gain: { DEFAULT: '#2bd9a0', soft: '#10302a', mark: '#12ab84' }, // main action, income
  loss: { DEFAULT: '#ff7a93', soft: '#3a1a24', mark: '#cf2b5c' }, // expense, delete
  warn: { DEFAULT: '#f5c451', mark: '#d99a1f' }, // budget almost used up
};
