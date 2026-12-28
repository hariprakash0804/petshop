import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#1B4332',
          light: '#2D6A4F',
          dark: '#122E22',
        },
        secondary: {
          DEFAULT: '#F5F0E6',
          dark: '#E8DFCE',
        },
        accent: {
          DEFAULT: '#E07A5F',
          hover: '#C8644A',
        },
        surface: '#FAF9F6',
        charcoal: '#1F2937',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
