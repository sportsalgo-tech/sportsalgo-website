/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          red: '#C41E1E',
          redHover: '#A81919',
          redDark: '#8E1414',
          redSubtle: 'rgba(196, 30, 30, 0.12)',
        },
        dark: {
          bg: '#0A0A0D',
          surface1: '#0D0D11',
          surface2: '#08080B',
          card: '#0F0F14',
          field: '#111116',
          border: 'rgba(255, 255, 255, 0.08)',
          borderHover: 'rgba(255, 255, 255, 0.18)',
        },
        light: {
          bg: '#FFFFFF',
          surface1: '#F6F6F7',
          surface2: '#F1F1F3',
          card: '#FAFAFB',
          field: '#F6F6F8',
          border: 'rgba(0, 0, 0, 0.08)',
          borderHover: 'rgba(0, 0, 0, 0.18)',
        },
        typography: {
          muted: '#B4B4BC',
          subtle: '#9A9AA3',
          soft: '#D6D6DC',
          faint: '#6F6F78',
          faint2: '#55555E',
        },
        status: {
          new: '#C41E1E',
          contacted: '#D97706',
          confirmed: '#2563EB',
          advancePaid: '#059669',
          completed: '#64748B',
          cancelled: '#71717A',
        },
      },
      fontFamily: {
        heading: ['"Barlow Condensed"', 'sans-serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
    },
  },
  plugins: [],
};
