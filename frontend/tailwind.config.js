/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
      },
      colors: {
        navy: {
          950: "#07142B",
          900: "#0B1E3D",
          800: "#122B54",
          700: "#1D3B6E",
        },
        brand: {
          blue: "#2563EB",
          blueDark: "#1D4ED8",
        },
      },
    },
  },
  plugins: [],
};
