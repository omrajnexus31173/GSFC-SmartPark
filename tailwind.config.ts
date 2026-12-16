import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#eef3fa',
          100: '#d7e2f2',
          200: '#b0c6e4',
          300: '#7fa2d1',
          400: '#4f7dbb',
          500: '#2d5fa3',
          600: '#1f4a86',
          700: '#173a6b',
          800: '#122e55',
          900: '#0d2242',
          950: '#071628',
        },
        accent: {
          50: '#eef7ff',
          100: '#d9edff',
          500: '#2f80ed',
          600: '#1f6fd6',
          700: '#1a5ab0',
        },
      },
      fontFamily: {
        sans: [
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 1px 2px rgba(13, 34, 66, 0.06), 0 4px 12px rgba(13, 34, 66, 0.06)',
        pop: '0 8px 30px rgba(13, 34, 66, 0.12)',
      },
    },
  },
  plugins: [],
};

export default config;
