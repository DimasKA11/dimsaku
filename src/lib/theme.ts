export type Theme = 'light' | 'dark' | 'system';

declare global {
  interface Window {
    applyTheme: () => void;
  }
}

/**
 * Sets the theme on the page. The colors of each theme are in src/global.css.
 * +html.tsx runs this before anything is drawn, so a light screen never starts with a dark flash.
 */
export const themeScript = `(function () {
  var light = matchMedia('(prefers-color-scheme: light)');
  window.applyTheme = function () {
    var saved = localStorage.getItem('theme');
    var theme = saved || (light.matches ? 'light' : 'dark');
    document.documentElement.dataset.theme = theme;
    // The same as --screen in global.css, which is not loaded yet when this runs first.
    document.querySelector('meta[name=theme-color]').content = theme === 'light' ? '#f2f5f8' : '#0b0e11';
  };
  light.addEventListener('change', window.applyTheme);
  window.applyTheme();
})()`;

/** The user's choice on this device. 'system' follows the phone or PC. */
export function getTheme(): Theme {
  return (localStorage.getItem('theme') as Theme | null) ?? 'system';
}

export function setTheme(theme: Theme) {
  if (theme === 'system') localStorage.removeItem('theme');
  else localStorage.setItem('theme', theme);
  window.applyTheme();
}
