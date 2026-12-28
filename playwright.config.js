// Tests de l'appli dans un vrai navigateur (Chromium, le moteur de Chrome, Edge et Samsung Internet).
const { defineConfig } = require("@playwright/test");

const PORT = 8123;
module.exports = defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:" + PORT + "/",
    browserName: "chromium",
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    trace: "retain-on-failure"
  },
  webServer: {
    command: "python3 -m http.server " + PORT,
    url: "http://localhost:" + PORT + "/index.html",
    reuseExistingServer: !process.env.CI,
    stdout: "ignore",
    stderr: "ignore"
  }
});
