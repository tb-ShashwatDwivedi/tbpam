/** @type {import('tailwindcss').Config} */
export default {
    content: ['./src/**/*.{js,ts,jsx,tsx}'],
    darkMode: 'class',
    theme: {
      extend: {
        colors: {
          gray: {
            950: '#0a0a0a',
          }
        }
      },
    },
    plugins: [],
    safelist: [
      // Padding classes that might be used dynamically
      'pl-10',
      'pl-12', 
      'pl-16',
      'pl-20',
      'pr-10',
      'pr-12',
      'pr-16',
      'pr-20',
      // Common spacing utilities
      'px-3',
      'px-4',
      'py-2',
      'py-3',
      'py-4',
      // Common sizing utilities
      'min-h-[36px]',
      'min-h-[44px]',
      'min-h-[52px]',
      'text-sm',
      'text-base',
      'text-lg'
    ]
  };