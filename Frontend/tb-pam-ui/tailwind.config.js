module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,jsx,tsx}",
    "!./src/**/node_modules/**",
  ],
  theme: {
    extend: {},
  },
  darkMode: "class",
  plugins: [],
  safelist: [
    {
      pattern: /(bg|text)-(green|blue|yellow|red|indigo)-(100|300|600|700|900)/,
    },
  ],
  
}
