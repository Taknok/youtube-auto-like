const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {execFileSync} = require("node:child_process");

const productionDir = process.argv[2];
if (!productionDir) throw new Error("Usage: node scripts/update-amo-branch.js <production-source-directory>");

const manifestPath = path.join(productionDir, "manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
if (manifest.browser_specific_settings.gecko.id !== "{21b3b6ae-1582-4db8-84b3-b6cc45a4a92c}") {
	throw new Error("The production manifest does not have the published add-on ID.");
}

function git(args, env = process.env) {
	return execFileSync("git", args, {encoding: "utf8", env}).trim();
}

const releaseCommit = git(["rev-parse", "HEAD"]);
const remoteBranch = git(["ls-remote", "--heads", "origin", "refs/heads/amo"]);
let parent = releaseCommit;
if (remoteBranch) {
	git(["fetch", "--no-tags", "origin", "refs/heads/amo"]);
	parent = git(["rev-parse", "FETCH_HEAD"]);
}

const indexDir = fs.mkdtempSync(path.join(os.tmpdir(), "yal-amo-index-"));
try {
	const env = {
		...process.env,
		GIT_INDEX_FILE: path.join(indexDir, "index"),
		GIT_AUTHOR_NAME: "github-actions[bot]",
		GIT_AUTHOR_EMAIL: "41898282+github-actions[bot]@users.noreply.github.com",
		GIT_COMMITTER_NAME: "github-actions[bot]",
		GIT_COMMITTER_EMAIL: "41898282+github-actions[bot]@users.noreply.github.com"
	};
	git(["read-tree", releaseCommit], env);
	const manifestBlob = git(["hash-object", "-w", manifestPath], env);
	git(["update-index", "--cacheinfo", `100644,${manifestBlob},app/manifest.json`], env);
	const tree = git(["write-tree"], env);
	if (tree === git(["rev-parse", `${parent}^{tree}`])) {
		console.log("The amo branch already matches the published source.");
	} else {
		const commit = git(["commit-tree", tree, "-p", parent, "-m", `Update published source for ${releaseCommit}`], env);
		git(["push", "origin", `${commit}:refs/heads/amo`]);
		console.log(`Updated amo to ${commit}`);
	}
} finally {
	fs.rmSync(indexDir, {recursive: true, force: true});
}
