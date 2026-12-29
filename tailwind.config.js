/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: '#85101F', dark: '#600010', hover: '#6B0C18' },
        bg: '#FCF9F8',
        panel: { DEFAULT: '#F6F3F2', 2: '#F0EDED', 3: '#F0EDEC', 4: '#EAE7E7', 5: '#E4E2E1' },
        ink: { DEFAULT: '#1B1C1B', 2: '#584140', 3: '#6E5655' },
        line: { DEFAULT: '#DFBFBE', soft: '#F0EDEC' },
        process: { DEFAULT: '#904D00', orange: '#FE932C', soft: '#FFDCC3' },
        success: { DEFAULT: '#00682E', dark: '#003413', deep: '#005323', soft: '#DCFCE7' },
        danger: { DEFAULT: '#BA1A1A', dark: '#93000A', soft: '#FFDAD6', soft2: '#FFDAD8' },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'Segoe UI', 'sans-serif'],
        display: ['"Space Grotesk"', 'ui-monospace', 'Consolas', 'monospace'],
        serif: ['Georgia', '"Times New Roman"', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(27,28,27,0.06), 0 1px 3px rgba(27,28,27,0.04)',
        lift: '0 12px 32px rgba(27,28,27,0.14)',
        modal: '0 24px 64px rgba(0,0,0,0.24)',
      },
      keyframes: {
        slideUp: { from: { transform: 'translateY(24px)', opacity: '0' }, to: { transform: 'translateY(0)', opacity: '1' } },
        fadeIn: { from: { opacity: '0' }, to: { opacity: '1' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        spinSlow: { to: { transform: 'rotate(360deg)' } },
      },
      animation: {
        slideUp: 'slideUp .22s ease-out',
        fadeIn: 'fadeIn .18s ease-out',
        shimmer: 'shimmer 1.4s infinite',
      },
    },
  },
  plugins: [],
}
