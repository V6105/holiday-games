import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'Segoe UI', 'sans-serif'] },
      colors: {
        primary: { a: '#18163E' },
        neutral: { a: '#2A2A2A', b: '#4B4B4B', c: '#6D6D6D', d: '#989898', e: '#E0E0E0', f: '#F2F2F2', g: '#F6F6F6' },
      },
    },
  },
  plugins: [],
}

export default config
