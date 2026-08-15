/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(${name}) / <alpha-value>)`;

module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{astro,html,js,jsx,ts,tsx,md,mdx}'],
  theme: {
    extend: {
      colors: {
        // --- theme-flippable semantic tokens (driven by CSS vars) ---
        background: v('--c-background'),
        surface: v('--c-surface'),
        card: v('--c-card'),
        'surface-container-lowest': v('--c-card'),
        'surface-container-low': v('--c-surface-container-low'),
        'surface-container': v('--c-surface-container'),
        'surface-container-high': v('--c-surface-container-high'),
        'surface-container-highest': v('--c-surface-container-highest'),
        'surface-variant': v('--c-surface-variant'),
        'surface-dim': v('--c-surface-container-high'),
        'surface-bright': v('--c-card'),
        'on-surface': v('--c-on-surface'),
        'on-background': v('--c-on-surface'),
        'on-surface-variant': v('--c-on-surface-variant'),
        primary: v('--c-primary'),
        'primary-container': v('--c-primary'),
        'surface-tint': v('--c-primary'),
        'on-primary': v('--c-on-primary'),
        outline: v('--c-outline'),
        'outline-variant': v('--c-outline'),
        hair: v('--c-hair'),

        // --- fixed accent colors (identical in both themes) ---
        secondary: '#544fc0', // deep indigo — "the ink"
        'secondary-container': '#8f8bff',
        'on-secondary': '#ffffff',
        'on-secondary-container': '#231791',
        error: '#ba1a1a',
        tertiary: '#97000c', // alert red
        'tertiary-container': '#c20c17',
        'on-tertiary': '#ffffff',
        'on-tertiary-container': '#ffd1cc',
        neutral: '#1c1b1b',
        // functional / status colors from the palette
        'success-green': '#4caf50',
        'warning-amber': '#ffc107',
        'danger-red': '#f44336',
        'info-blue': '#2196f3',
        'accent-pink': '#e91e63',
        'terminal-bg': '#e8f5e9',
        'verdict-killed': '#f44336',
        'verdict-wounded': '#ffc107',
        'verdict-survived': '#00552e',
      },
      // Neo-Brutalist "Indigo Archive": strictly sharp corners (0px everywhere)
      borderRadius: {
        none: '0',
        sm: '0',
        DEFAULT: '0',
        md: '0',
        lg: '0',
        xl: '0',
        '2xl': '0',
        '3xl': '0',
        full: '0',
      },
      spacing: {
        gutter: '16px',
        'margin-mobile': '16px',
        unit: '4px',
        'margin-desktop': '40px',
        'container-max': '1200px',
      },
      // Geist Sans for headings, Geist Mono for body / labels / UI
      fontFamily: {
        'headline-md': ['Geist', 'Inter', '-apple-system', 'system-ui', 'sans-serif'],
        'headline-sm': ['Geist', 'Inter', '-apple-system', 'system-ui', 'sans-serif'],
        'headline-lg': ['Geist', 'Inter', '-apple-system', 'system-ui', 'sans-serif'],
        'ui-label-sm': ['Geist Mono', 'ui-monospace', 'Space Mono', 'Fira Code', 'monospace'],
        'ui-label-lg': ['Geist Mono', 'ui-monospace', 'Space Mono', 'Fira Code', 'monospace'],
        'code-sm': ['Geist Mono', 'ui-monospace', 'Space Mono', 'Fira Code', 'monospace'],
        'body-md': ['Geist Mono', 'ui-monospace', 'Space Mono', 'Fira Code', 'monospace'],
      },
      fontSize: {
        'headline-md': ['32px', { lineHeight: '1.2', fontWeight: '700' }],
        'ui-label-sm': ['12px', { lineHeight: '16px', fontWeight: '500' }],
        'code-sm': ['13px', { lineHeight: '1.5', fontWeight: '400' }],
        'headline-sm': ['24px', { lineHeight: '1.2', fontWeight: '600' }],
        'ui-label-lg': ['16px', { lineHeight: '20px', fontWeight: '600' }],
        'body-md': ['14px', { lineHeight: '1.6', fontWeight: '400' }],
        'headline-lg': ['56px', { lineHeight: '1.1', letterSpacing: '-0.02em', fontWeight: '700' }],
      },
    },
  },
  plugins: [],
};
