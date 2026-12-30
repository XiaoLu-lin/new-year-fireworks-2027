/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Noto Serif SC"', '"Songti SC"', 'Georgia', 'serif'],
        sans: ['"Noto Sans SC"', '"PingFang SC"', '"Microsoft YaHei"', 'sans-serif'],
      },
      colors: {
        midnight: '#050914',
        gold: {
          100: '#fff4cf',
          200: '#f8e0a0',
          300: '#eec46b',
          400: '#d9a441',
          500: '#b97e22',
        },
      },
    },
  },
  plugins: [],
};
