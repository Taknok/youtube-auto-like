/*
 * Script running in background for the plugin
 * Currently detect update, and smooth transition between versions
 */
globalThis.YAL_DEBUG_LOGS = [];

function isNewVersion(stored_version, manifest_version) {
	for (var i = 0; i <= stored_version.split(".").length - 1; i++) {
		if (stored_version.split(".")[i] < manifest_version.split(".")[i]) {
			return true;
		}
	}
	return false;
}

function handleInstalled(details) {
	let optionManager = new OptionManager(OPTIONS);
	optionManager.get().then((options) => {
		// if this is a new version display patch note
		if ( options.notify_update && isNewVersion(options.plugin_version, browser.runtime.getManifest().version) ) {
			browser.tabs.create({
				url: "update_info.html"
			});
			// save the new version number
			options.plugin_version = browser.runtime.getManifest().version;
			optionManager.set(options);
		}
		//browser.storage.local.clear();
	});	
}
// triggered when new  version installed
browser.runtime.onInstalled.addListener(handleInstalled);

const MAX_DEBUG_LOGS = 500;

function storeDebugLog(entry) {
	if (!entry || typeof entry.message !== "string") return;
	globalThis.YAL_DEBUG_LOGS.push({
		time: String(entry.time || new Date().toISOString()),
		level: String(entry.level || "log"),
		context: String(entry.context || "unknown"),
		url: typeof entry.url === "string" ? entry.url : undefined,
		message: entry.message.slice(0, 4000)
	});
	if (globalThis.YAL_DEBUG_LOGS.length > MAX_DEBUG_LOGS) {
		globalThis.YAL_DEBUG_LOGS.splice(0, globalThis.YAL_DEBUG_LOGS.length - MAX_DEBUG_LOGS);
	}
}

function formatDebugLogs(logs) {
	if (logs.length === 0) return "[]\n";
	return logs.map((entry) => {
		const fields = ["time", "level", "context", "url"]
			.filter((key) => entry[key] !== undefined)
			.map((key) => `  ${key}: ${JSON.stringify(entry[key]).replace(/[\x7f-\x9f\ufffe\uffff]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`)}`);
		const message = entry.message.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\ufffe\uffff]/g, (char) =>
			`\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`
		);
		const trailingNewlines = (message.match(/\n+$/) || [""])[0].length;
		const body = message.slice(0, message.length - trailingNewlines);
		const chomping = trailingNewlines === 0 ? "-" : trailingNewlines === 1 ? "" : "+";
		const lines = body ? body.split("\n").map((line) => `    ${line}`).join("\n") : "";
		return `- ${fields[0].trimStart()}\n${fields.slice(1).join("\n")}\n  message: |2${chomping}\n${lines}${"\n".repeat(Math.max(1, trailingNewlines))}`;
	}).join("");
}

async function downloadDebugReport(pageUrl, pageHtml) {
	const manifest = browser.runtime.getManifest();
	const timestamp = new Date().toISOString();
	const files = [
		{
			name: "page.html",
			content: pageHtml
		},
		{
			name: "addon-logs.yaml",
			content: formatDebugLogs(globalThis.YAL_DEBUG_LOGS)
		},
		{
			name: "report-info.txt",
			content: [
				"YouTube Auto Like debug report",
				`Extension version: ${manifest.version}`,
				`Created: ${timestamp}`,
				`Page URL: ${pageUrl}`
			].join("\n")
		}
	];
	const zipUrl = URL.createObjectURL(DebugReportZip.create(files));
	let downloadId;
	try {
		downloadId = await browser.downloads.download({
			url: zipUrl,
			filename: `youtube-auto-like-debug-${timestamp.replace(/[:.]/g, "-")}.zip`,
			saveAs: true
		});
	} catch (error) {
		URL.revokeObjectURL(zipUrl);
		throw error;
	}

	function releaseUrl() {
		browser.downloads.onChanged.removeListener(onChanged);
		URL.revokeObjectURL(zipUrl);
	}

	function onChanged(delta) {
		if (delta.id === downloadId && delta.state &&
			(delta.state.current === "complete" || delta.state.current === "interrupted")) {
			releaseUrl();
		}
	}

	browser.downloads.onChanged.addListener(onChanged);
	const [download] = await browser.downloads.search({id: downloadId});
	if (download && (download.state === "complete" || download.state === "interrupted")) {
		releaseUrl();
	}
	return {downloadId};
}

browser.runtime.onMessage.addListener((message, sender) => {
	if (!message || sender.id !== browser.runtime.id) return;

	if (message.type === "yal_debug_log") {
		storeDebugLog(message.entry);
		return;
	}

	if (message.type === "yal_create_debug_report") {
		if (typeof message.pageUrl !== "string" || typeof message.pageHtml !== "string") {
			throw new Error("The debug report is missing page data.");
		}
		return downloadDebugReport(message.pageUrl, message.pageHtml);
	}
});
