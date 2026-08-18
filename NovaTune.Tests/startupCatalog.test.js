const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");

test("opens the YouTube Music catalog as the default desktop surface", () => {
  const renderer = fs.readFileSync(path.join(root, "renderer", "renderer.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "renderer", "index.html"), "utf8");
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

  expect(renderer).toContain('activeNavSection: "online"');
  expect(renderer).toContain('_navigateTo("online")');
  expect(renderer).toContain('id: "online"');
  expect(html).toMatch(/class="nav-item active" data-section="online"/);
  expect(packageJson.scripts.dev).toContain("build:main");
});
