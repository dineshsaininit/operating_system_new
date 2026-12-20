/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

// Tailwind's hues, softened to sit with the cream, navy and clay of the front page. 700 and 800 are darker, to read on the paper.
// Neighbouring hues share one family: every badge, tint and chart dot on every page comes from these seven.
const blue = { 50: '#f2f5fb', 100: '#e2e9f4', 200: '#ccd9ee', 300: '#adc2e3', 400: '#85a4d4', 500: '#6088c5', 600: '#4470b5', 700: '#254576', 800: '#24426f', 900: '#28426a', 950: '#1b2a41' };
const plum = { 50: '#fbf6f8', 100: '#f5eaef', 200: '#ecd8e3', 300: '#ddbbcd', 400: '#c893b0', 500: '#b27096', 600: '#9f5982', 700: '#633550', 800: '#60344e', 900: '#5d334b', 950: '#401e32' };
const green = { 50: '#f3fbf7', 100: '#e4f8ed', 200: '#ccf1db', 300: '#a5e6c2', 400: '#7bd4a6', 500: '#5cbc8c', 600: '#499b73', 700: '#2b5841', 800: '#29513c', 900: '#2a4f3c', 950: '#142b1f' };
const teal = { 50: '#f2fcfd', 100: '#d3f7fb', 200: '#aaeff7', 300: '#7fe1ec', 400: '#60cbd7', 500: '#4eb0bb', 600: '#3f8e96', 700: '#255157', 800: '#234c51', 900: '#244b4f', 950: '#122d30' };
const amber = { 50: '#fefbee', 100: '#fcf3d0', 200: '#f8e69f', 300: '#f5d573', 400: '#f1c25b', 500: '#e9a44c', 600: '#cd7f3c', 700: '#794222', 800: '#723c20', 900: '#703b21', 950: '#401e0d' };
const orange = { 50: '#fff6f2', 100: '#ffeae1', 200: '#ffd4c2', 300: '#fbb89b', 400: '#ef9770', 500: '#e78053', 600: '#d56c3c', 700: '#7e3d1e', 800: '#75391d', 900: '#70381f', 950: '#3c1b0c' };
const red = { 50: '#fdf3f1', 100: '#fbe4e0', 200: '#f9cdc7', 300: '#f4aba2', 400: '#ed7c71', 500: '#e2564d', 600: '#d03f38', 700: '#7e2421', 800: '#792420', 900: '#782823', 950: '#41110e' };

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Noto Sans Devanagari', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
        display: ['Anek Devanagari Variable', 'Inter', 'Noto Sans Devanagari', 'system-ui', 'sans-serif'],
      },
      colors: {
        blue, sky: blue, indigo: blue, cyan: teal, teal, green, emerald: green, lime: green,
        purple: plum, violet: plum, fuchsia: plum, pink: plum, amber, yellow: amber, orange, red, rose: red,
        bg: v('bg'),
        surface: v('surface'),
        'surface-2': v('surface-2'),
        line: v('line'),
        ink: v('ink'),
        muted: v('muted'),
        primary: v('primary'),
        'primary-soft': v('primary-soft'),
        'on-primary': v('on-primary'),
        brass: v('brass'),
        exec: v('exec'),
        gov: v('gov'),
        priv: v('priv'),
        ai: v('ai'),
        danger: v('danger'),
        warn: v('warn'),
        ok: v('ok'),
        navy: { 900: '#07142A', 800: '#0B1D3A', 700: '#112A52', 600: '#1A3A6B' },
      },
      boxShadow: {
        card: '0 1px 2px rgb(60 44 20 / 0.05), 0 1px 3px rgb(60 44 20 / 0.07)',
        lift: '0 10px 30px -10px rgb(60 44 20 / 0.28)',
        glow: '0 0 0 4px rgb(var(--primary) / 0.15)',
      },
      keyframes: {
        'fade-in': { from: { opacity: 0, transform: 'translateY(4px)' }, to: { opacity: 1, transform: 'none' } },
        'fade-up': { from: { opacity: 0, transform: 'translateY(14px)' }, to: { opacity: 1, transform: 'none' } },
        'scale-in': { from: { opacity: 0, transform: 'scale(.96) translateY(6px)' }, to: { opacity: 1, transform: 'none' } },
        'backdrop-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        'slide-in': { from: { transform: 'translateX(100%)' }, to: { transform: 'none' } },
        'toast-in': { from: { opacity: 0, transform: 'translateX(24px) scale(.97)' }, to: { opacity: 1, transform: 'none' } },
        pulseRing: { '0%': { boxShadow: '0 0 0 0 rgb(220 38 38 / .5)' }, '100%': { boxShadow: '0 0 0 12px rgb(220 38 38 / 0)' } },
        float: { '0%,100%': { transform: 'translate3d(0,0,0) scale(1)' }, '50%': { transform: 'translate3d(18px,-22px,0) scale(1.06)' } },
        'float-slow': { '0%,100%': { transform: 'translate3d(0,0,0)' }, '50%': { transform: 'translate3d(-26px,18px,0)' } },
        'ping-soft': { '0%': { transform: 'scale(1)', opacity: .7 }, '100%': { transform: 'scale(2.4)', opacity: 0 } },
        wiggle: { '0%,100%': { transform: 'rotate(0)' }, '20%': { transform: 'rotate(-12deg)' }, '40%': { transform: 'rotate(10deg)' }, '60%': { transform: 'rotate(-6deg)' }, '80%': { transform: 'rotate(4deg)' } },
      },
      animation: {
        'fade-in': 'fade-in .3s ease-out both',
        'fade-up': 'fade-up .5s cubic-bezier(.2,.8,.2,1) both',
        'scale-in': 'scale-in .22s cubic-bezier(.2,.8,.2,1) both',
        'backdrop-in': 'backdrop-in .2s ease-out both',
        'slide-in': 'slide-in .3s cubic-bezier(.2,.8,.2,1)',
        'toast-in': 'toast-in .35s cubic-bezier(.2,.8,.2,1) both',
        'pulse-ring': 'pulseRing 1.4s infinite',
        float: 'float 14s ease-in-out infinite',
        'float-slow': 'float-slow 18s ease-in-out infinite',
        'ping-soft': 'ping-soft 1.6s cubic-bezier(0,0,.2,1) infinite',
        wiggle: 'wiggle .6s ease-in-out',
      },
    },
  },
  plugins: [],
};
