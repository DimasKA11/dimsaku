/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  // NativeWind needs this in the browser.
  darkMode: 'class',
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: require('./src/lib/colors'),
      // Android needs one font family per weight.
      fontFamily: {
        body: ['SpaceGrotesk_500Medium'],
        strong: ['SpaceGrotesk_600SemiBold'],
        heavy: ['SpaceGrotesk_700Bold'],
      },
    },
  },
};
