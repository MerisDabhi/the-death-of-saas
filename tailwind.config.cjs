/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(${name}) / <alpha-value>)`;

module.exports = {
  // dark is the canonical theme; `.light` on <html> flips to paper mode
  darkMode: ['class', '.dark'],
  content: ['./src/**/*.{astro,html,js,jsx,ts,tsx,md,mdx}'],
  theme: {
    extend: {
      colors: {
        background: v('--c-background'),
        surface: v('--c-surface'),
        card: v('--c-card'),
        'card-hover': v('--c-card-hover'),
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
        faint: v('--c-on-surface-faint'),

        primary: v('--c-primary'),
        'primary-container': v('--c-primary'),
        'surface-tint': v('--c-primary'),
        'on-primary': v('--c-on-primary'),

        secondary: v('--c-accent'),
        accent: v('--c-accent'),
        'secondary-container': v('--c-accent'),
        'on-secondary': '#ffffff',

        outline: v('--c-outline'),
        'outline-variant': v('--c-outline'),
        hair: v('--c-hair'),
        'hair-strong': v('--c-hair-strong'),

        killed: v('--c-killed'),
        wounded: v('--c-wounded'),
        survived: v('--c-survived'),
        // legacy aliases kept so older markup keeps compiling
        'verdict-killed': v('--c-killed'),
        'verdict-wounded': v('--c-wounded'),
        'verdict-survived': v('--c-survived'),
        error: v('--c-killed'),
        tertiary: v('--c-killed'),
        'success-green': v('--c-survived'),
        'warning-amber': v('--c-wounded'),
        'danger-red': v('--c-killed'),
        'info-blue': v('--c-accent'),
      },

      borderRadius: {
        none: '0',
        sm: '4px',
        DEFAULT: '6px',
        md: '8px',
        lg: '10px',
        xl: '14px',
        '2xl': '18px',
        '3xl': '24px',
        full: '9999px',
      },

      spacing: {
        gutter: '16px',
        'margin-mobile': '18px',
        unit: '4px',
        'margin-desktop': '40px',
        'container-max': '1280px',
      },

      maxWidth: {
        content: '1280px',
        prose: '68ch',
      },

      fontFamily: {
        // Space Grotesk carries every headline; JetBrains Mono carries everything else.
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
        // legacy aliases → mapped onto the new stacks
        'headline-lg': ['"Space Grotesk"', 'Inter', 'sans-serif'],
        'headline-md': ['"Space Grotesk"', 'Inter', 'sans-serif'],
        'headline-sm': ['"Space Grotesk"', 'Inter', 'sans-serif'],
        'ui-label-sm': ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
        'ui-label-lg': ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
        'code-sm': ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
        'body-md': ['Inter', 'system-ui', 'sans-serif'],
      },

      fontSize: {
        'display-xl': ['clamp(2.25rem, 5.2vw, 3.6rem)', { lineHeight: '1.04', letterSpacing: '-0.02em', fontWeight: '700' }],
        'display-lg': ['clamp(1.9rem, 4vw, 2.75rem)', { lineHeight: '1.06', letterSpacing: '-0.02em', fontWeight: '700' }],
        'display-md': ['clamp(1.75rem, 3.5vw, 2.5rem)', { lineHeight: '1.08', letterSpacing: '-0.025em', fontWeight: '700' }],
        'headline-lg': ['clamp(1.9rem, 4.5vw, 2.75rem)', { lineHeight: '1.06', letterSpacing: '-0.02em', fontWeight: '700' }],
        'headline-md': ['clamp(1.6rem, 3vw, 2.25rem)', { lineHeight: '1.1', letterSpacing: '-0.02em', fontWeight: '700' }],
        'headline-sm': ['1.25rem', { lineHeight: '1.25', fontWeight: '600' }],
        'ui-label-sm': ['11px', { lineHeight: '16px', letterSpacing: '0.06em', fontWeight: '500' }],
        'ui-label-lg': ['15px', { lineHeight: '20px', fontWeight: '600' }],
        'code-sm': ['13px', { lineHeight: '1.6', fontWeight: '400' }],
        'body-md': ['15px', { lineHeight: '1.7', fontWeight: '400' }],
      },

      boxShadow: {
        card: '0 1px 0 0 rgb(255 255 255 / 0.03) inset, 0 10px 30px -18px rgb(0 0 0 / 0.7)',
        lift: '0 1px 0 0 rgb(255 255 255 / 0.05) inset, 0 18px 40px -20px rgb(0 0 0 / 0.8)',
        glow: '0 0 0 1px rgb(var(--c-primary) / 0.35), 0 0 28px -6px rgb(var(--c-primary) / 0.35)',
      },

      transitionTimingFunction: {
        out: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
