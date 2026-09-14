export const getLocalTheme = () => {
    const theme = localStorage.getItem("theme");
    if (theme === "light") {
        return "light";
    } else {
        return "dark";
    }
}

export const setLocalTheme = (theme) => {
    localStorage.setItem("theme", theme);
}