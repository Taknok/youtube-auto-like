const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {execFileSync, spawnSync} = require("node:child_process");

const developmentId = "youtube-auto-like-development@taknok.github.io";
const productionId = "{21b3b6ae-1582-4db8-84b3-b6cc45a4a92c}";

test("production copy and amo branch contain the published source without changing development", () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yal-release-test-"));
	const repo = path.join(root, "repo");
	const remote = path.join(root, "remote.git");
	const env = {
		...process.env,
		GIT_AUTHOR_NAME: "Test",
		GIT_AUTHOR_EMAIL: "test@example.invalid",
		GIT_COMMITTER_NAME: "Test",
		GIT_COMMITTER_EMAIL: "test@example.invalid"
	};
	const git = (cwd, ...args) => execFileSync("git", args, {cwd, env, encoding: "utf8"}).trim();
	const remoteGit = (...args) => git(root, "--git-dir", remote, ...args);
	const node = (script, ...args) => execFileSync(process.execPath, [script, ...args], {cwd: repo, env, encoding: "utf8"}).trim();
	const runUpdate = (source) => spawnSync(process.execPath, ["scripts/update-amo-branch.js", source], {
		cwd: repo, env, encoding: "utf8"
	});

	try {
		fs.mkdirSync(repo);
		fs.mkdirSync(path.join(repo, "app"));
		fs.mkdirSync(path.join(repo, "scripts"));
		fs.copyFileSync("app/manifest.json", path.join(repo, "app", "manifest.json"));
		for (const script of ["prepare-production.js", "update-amo-branch.js"]) {
			fs.copyFileSync(path.join("scripts", script), path.join(repo, "scripts", script));
		}
		fs.writeFileSync(path.join(repo, "app", "example.txt"), "first release");
		git(root, "init", "--bare", remote);
		git(repo, "init");
		git(repo, "remote", "add", "origin", remote);
		git(repo, "add", "app", "scripts");
		git(repo, "commit", "-m", "First release");

		const developmentManifest = fs.readFileSync(path.join(repo, "app", "manifest.json"), "utf8");
		const source = node("scripts/prepare-production.js");
		const productionManifest = JSON.parse(fs.readFileSync(path.join(source, "manifest.json"), "utf8"));
		assert.equal(productionManifest.browser_specific_settings.gecko.id, productionId);
		productionManifest.browser_specific_settings.gecko.id = developmentId;
		assert.deepEqual(productionManifest, JSON.parse(developmentManifest));
		assert.equal(fs.readFileSync(path.join(source, "example.txt"), "utf8"), "first release");
		assert.equal(fs.readFileSync(path.join(repo, "app", "manifest.json"), "utf8"), developmentManifest);

		let result = runUpdate(source);
		assert.equal(result.status, 0, result.stderr);
		const first = remoteGit("rev-parse", "refs/heads/amo");
		const published = JSON.parse(remoteGit("show", "amo:app/manifest.json"));
		assert.equal(published.browser_specific_settings.gecko.id, productionId);
		assert.equal(remoteGit("show", "amo:app/example.txt"), "first release");

		fs.writeFileSync(path.join(repo, "app", "example.txt"), "second release");
		git(repo, "add", "app/example.txt");
		git(repo, "commit", "-m", "Second release");
		const secondSource = node("scripts/prepare-production.js");
		result = runUpdate(secondSource);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(remoteGit("show", "amo:app/example.txt"), "second release");
		remoteGit("merge-base", "--is-ancestor", first, "amo");
		assert.equal(JSON.parse(fs.readFileSync(path.join(repo, "app", "manifest.json"), "utf8")).browser_specific_settings.gecko.id, developmentId);
		const second = remoteGit("rev-parse", "refs/heads/amo");
		result = runUpdate(secondSource);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(remoteGit("rev-parse", "refs/heads/amo"), second);
		const invalid = runUpdate(path.join(repo, "app"));
		assert.notEqual(invalid.status, 0);
		assert.match(invalid.stderr, /published add-on ID/);
		assert.equal(remoteGit("show", "amo:app/example.txt"), "second release");

		git(repo, "remote", "set-url", "origin", path.join(root, "missing.git"));
		const unavailable = runUpdate(secondSource);
		assert.notEqual(unavailable.status, 0);
		assert.match(unavailable.stderr, /fatal:/);
		assert.equal(remoteGit("rev-parse", "refs/heads/amo"), second);
	} finally {
		function makeWritable(dir) {
			for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
				const name = path.join(dir, entry.name);
				if (entry.isDirectory()) makeWritable(name);
				else fs.chmodSync(name, 0o666);
			}
		}
		makeWritable(root);
		fs.rmSync(root, {recursive: true, force: true});
	}
});
