/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f2f8f4',
          100: '#e0efe6',
          200: '#c2dfce',
          300: '#96c7ab',
          400: '#65a883',
          500: '#3f8a65',
          600: '#2d6f50',
          700: '#245941',
          800: '#1f4735',
          900: '#1a3a2d',
        },
        accent: '#c9a227'
      },
      boxShadow: {
        soft: '0 1px 2px rgba(16,24,40,0.04), 0 4px 12px rgba(16,24,40,0.03)'
      }
    },
  },
  plugins: [],
}
