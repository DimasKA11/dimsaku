/**
 * The names of the theme colors. The colors themselves, for dark and light, are in src/global.css.
 * - Tailwind classes read these names through tailwind.config.js, so `gain` becomes `bg-gain` and `text-gain`.
 * - Code that cannot use classes (headers, switches, SVG icons) imports this file.
 *
 * DEFAULT is for text and buttons, soft for backgrounds, mark for bars and lines in charts.
 */
module.exports = {
  screen: 'var(--screen)', // screen background, and text on bright buttons
  card: 'var(--card)', // card background
  line: 'var(--line)', // borders
  wash: 'var(--wash)', // the row or month under the mouse, or selected
  idle: 'var(--idle)', // things that are off or neutral
  ink: 'var(--ink)', // main text
  muted: 'var(--muted)', // secondary text
  gain: { DEFAULT: 'var(--gain)', soft: 'var(--gain-soft)', mark: 'var(--gain-mark)' }, // main action, income
  loss: { DEFAULT: 'var(--loss)', soft: 'var(--loss-soft)', mark: 'var(--loss-mark)' }, // expense, delete
  warn: { DEFAULT: 'var(--warn)', mark: 'var(--warn-mark)' }, // budget almost used up
};
