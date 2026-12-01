const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const source = path.join(root, "app");
const dist = path.join(root, "dist");

fs.mkdirSync(dist, {recursive: true});
const destination = fs.mkdtempSync(path.join(dist, "production-"));
fs.cpSync(source, destination, {recursive: true});

const manifestPath = path.join(destination, "manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
if (manifest.browser_specific_settings.gecko.id !== "youtube-auto-like-development@taknok.github.io") {
	throw new Error("The source manifest does not have the expected development add-on ID.");
}
manifest.browser_specific_settings.gecko.id = "{21b3b6ae-1582-4db8-84b3-b6cc45a4a92c}";
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");

console.log(destination);
