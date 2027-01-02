/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './js/**/*.js'],
  theme: {
    extend: {
      colors: {
        darkBg: '#0b0f19',
        accentYellow: '#f59e0b',
        accentCyan: '#06b6d4',
        accentGreen: '#10b981',
        accentRed: '#ef4444',
      },
    },
  },
  plugins: [],
};
