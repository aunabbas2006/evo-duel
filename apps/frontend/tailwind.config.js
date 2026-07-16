/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './hooks/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'serif'],
        mono: ['var(--font-mono)', 'monospace'],
      },
      colors: {
        bg: {
          deep: '#0e120b',
          dark: '#141a10',
          panel: '#1b2415',
          card: '#222d1a',
          border: '#4a3b26',
        },
        wood: {
          DEFAULT: '#8b5e3c',
          dark: '#5c3d24',
        },
        accent: {
          gold: '#d9a441',
          'gold-dim': '#a87729',
          purple: '#95c65c',
          'purple-dim': '#6da53e',
          cyan: '#7fb59a',
          green: '#7cb342',
          red: '#ef4444',
          orange: '#fb923c',
        },
        enemy: {
          brute: '#ef4444',
          specter: '#a855f7',
          archer: '#22c55e',
          tank: '#f97316',
          wisp: '#06b6d4',
        },
        attack: {
          melee: '#ef4444',
          range: '#22c55e',
          magic: '#a855f7',
        },
      },
      animation: {
        'pulse-glow': 'pulseGlow 2s ease-in-out infinite',
        'slide-up': 'slideUp 0.3s ease-out',
        'fade-in': 'fadeIn 0.4s ease-out',
        'float': 'float 3s ease-in-out infinite',
      },
      keyframes: {
        pulseGlow: {
          '0%, 100%': { boxShadow: '0 0 8px rgba(149,198,92,0.4)' },
          '50%': { boxShadow: '0 0 24px rgba(149,198,92,0.8)' },
        },
        slideUp: {
          from: { opacity: '0', transform: 'translateY(12px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        fadeIn: {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-8px)' },
        },
      },
    },
  },
  plugins: [],
};
