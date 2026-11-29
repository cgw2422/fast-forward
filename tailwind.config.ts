import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Every brand colour resolves through a CSS variable so the whole app
        // can switch between the signature dark theme and a light theme
        // without touching a single utility class.
        midnight: 'rgb(var(--c-midnight) / <alpha-value>)',
        surface: 'rgb(var(--c-surface) / <alpha-value>)',
        raised: 'rgb(var(--c-raised) / <alpha-value>)',
        lime: 'rgb(var(--c-lime) / <alpha-value>)',
        cream: 'rgb(var(--c-cream) / <alpha-value>)',
        electric: 'rgb(var(--c-electric) / <alpha-value>)',
        coral: 'rgb(var(--c-coral) / <alpha-value>)',
        mint: 'rgb(var(--c-mint) / <alpha-value>)',
        slate: 'rgb(var(--c-slate) / <alpha-value>)',
        hairline: 'rgb(var(--c-hairline) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      borderRadius: { xl2: '1.25rem', xl3: '1.75rem' },
      boxShadow: {
        card: 'var(--shadow-card)',
        glow: '0 0 24px -6px rgba(199,244,61,0.45)',
      },
      keyframes: {
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'none' } },
        'pop-in': { '0%': { opacity: '0', transform: 'scale(0.94)' }, '100%': { opacity: '1', transform: 'scale(1)' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        // A brief acknowledgement after a quick log — small enough not to nag.
        nudge: {
          '0%': { transform: 'scale(1)' },
          '45%': { transform: 'scale(1.025)' },
          '100%': { transform: 'scale(1)' },
        },
        'count-up': { '0%': { opacity: '0.35' }, '100%': { opacity: '1' } },
      },
      animation: {
        'fade-up': 'fade-up 0.35s ease-out both',
        'pop-in': 'pop-in 0.2s ease-out both',
        shimmer: 'shimmer 1.6s infinite',
        nudge: 'nudge 0.45s ease-out',
        'count-up': 'count-up 0.4s ease-out both',
      },
    },
  },
  plugins: [],
};
export default config;
