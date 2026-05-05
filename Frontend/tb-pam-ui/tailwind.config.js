module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}"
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
