module.exports = {
  content: ["public/*.html", "public/**/*.html", "public/*.js", "public/**/*.js"],
  css: ["public/uwcs-bootstrap.css"],
  // --preserve-paths keeps public/ in each input path; output relative to cwd.
  output: ".",
  dynamicAttributes: ["data-bs-theme", "data-state", "data-view", "data-filtered", "aria-pressed", "aria-disabled"],
  safelist: [],
  variables: true,
  keyframes: true,
}
