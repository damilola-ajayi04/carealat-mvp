/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-body)', 'Georgia', 'serif'],
        display: ['var(--font-display)', 'Georgia', 'serif'],
      },
      colors: {
        sage: {
          50: '#f4f7f4',
          100: '#e6ede6',
          200: '#cddccd',
          300: '#a8c1a8',
          400: '#7da07d',
          500: '#5a8060',
          600: '#456650',
          700: '#385241',
          800: '#2d4235',
          900: '#26372d',
        },
        cream: '#faf8f4',
        sand: '#f0ebe1',
        stone: '#8a8070',
        ink: '#1a1a18',
      },
    },
  },
  plugins: [],
}
