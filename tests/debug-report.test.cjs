const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const {TextEncoder} = require("node:util");
const {Blob} = require("node:buffer");
const yaml = require("js-yaml");

const read = (file) => fs.readFileSync(file, "utf8");
const logger = read("app/scripts/modules/utils/debug-logger.js");
const content = read("app/scripts/content.js");
const background = read("app/scripts/background.js");
const zip = read("app/scripts/modules/utils/debug-report.js");

function createExtension(debug) {
	const listeners = [];
	const printed = [];
	const printedStacks = [];
	let report;
	const browser = {
		runtime: {
			id: "test-addon",
			getManifest: () => ({version: "1.0"}),
			onInstalled: {addListener() {}},
			onMessage: {addListener(listener) { listeners.push(listener); }},
			sendMessage(message) {
				try {
					const result = listeners.map((listener) => listener(message, {id: "test-addon"}))
						.find((value) => value !== undefined);
					return Promise.resolve(result);
				} catch (error) {
					return Promise.reject(error);
				}
			}
		},
		downloads: {
			download: async () => 1,
			search: async () => [{state: "complete"}],
			onChanged: {addListener() {}, removeListener() {}}
		}
	};
	const makeConsole = () => Object.fromEntries(
		["debug", "info", "log", "warn", "error"].map((method) => [method, (...args) => {
			printed.push(args);
			printedStacks.push(new Error().stack);
		}])
	);
	const backgroundContext = vm.createContext({
		browser,
		console: makeConsole(),
		document: {},
		location: {protocol: "moz-extension:", pathname: "/_generated_background_page.html"},
		TextEncoder,
		Blob,
		URL: {createObjectURL(blob) { report = blob; return "blob:test"; }, revokeObjectURL() {}}
	});
	vm.runInContext(background, backgroundContext);
	vm.runInContext(logger, backgroundContext);
	vm.runInContext(zip, backgroundContext);

	const contentContext = vm.createContext({
		browser: {
			runtime: {
				sendMessage: browser.runtime.sendMessage,
				onMessage: {addListener() {}}
			}
		},
		console: makeConsole(),
		document: {addEventListener() {}},
		location: {protocol: "https:", hostname: "www.youtube.com", pathname: "/watch", href: "https://www.youtube.com/watch?v=test"},
		OptionManager: class { async get() { return {debug, plugin_version: "1.0"}; } },
		OPTIONS: {},
		getVariableFromPage: () => new Promise(() => {}),
		URL
	});
	contentContext.window = contentContext;
	vm.runInContext(logger, contentContext, {filename: "debug-logger.js"});
	vm.runInContext(content, contentContext, {filename: "content.js"});
	return {browser, backgroundContext, contentContext, printed, printedStacks, getReport: () => report};
}

function readZipFile(bytes, wanted) {
	let offset = 0;
	while (bytes.readUInt32LE(offset) === 0x04034b50) {
		const size = bytes.readUInt32LE(offset + 18);
		const nameLength = bytes.readUInt16LE(offset + 26);
		const extraLength = bytes.readUInt16LE(offset + 28);
		const name = bytes.toString("utf8", offset + 30, offset + 30 + nameLength);
		const start = offset + 30 + nameLength + extraLength;
		if (name === wanted) return bytes.toString("utf8", start, start + size);
		offset = start + size;
	}
	throw new Error(`Missing ZIP entry: ${wanted}`);
}

test("exports content diagnostics with debug console output disabled", async () => {
	const extension = createExtension(false);
	await Promise.resolve();
	await extension.browser.runtime.sendMessage({
		type: "yal_create_debug_report",
		pageUrl: "https://www.youtube.com/watch?v=test",
		pageHtml: "<html></html>"
	});
	const bytes = Buffer.from(await extension.getReport().arrayBuffer());
	const logs = yaml.load(readZipFile(bytes, "addon-logs.yaml"));
	assert.ok(logs.some((entry) => entry.context === "content" && entry.message.includes("youtube auto like 1.0 injected")));
	assert.equal(extension.printed.length, 0);
});

test("exports valid YAML literal blocks preserving quotes, indentation and newlines", async () => {
	const extension = createExtension(false);
	await Promise.resolve();
	const messages = [
		'text with "quotes" and \\slashes',
		"\n  indented\nsecond line",
		"one trailing newline\n",
		"two trailing newlines\n\n",
		"",
		"\n\n",
		"control:\u0000"
	];
	for (const message of messages) {
		await extension.browser.runtime.sendMessage({
			type: "yal_debug_log",
			entry: {time: "2026-01-01", level: "log", context: "test", message}
		});
	}
	await extension.browser.runtime.sendMessage({
		type: "yal_create_debug_report",
		pageUrl: "https://www.youtube.com/watch?v=test",
		pageHtml: "<html></html>"
	});
	const bytes = Buffer.from(await extension.getReport().arrayBuffer());
	const output = readZipFile(bytes, "addon-logs.yaml");
	assert.match(output, /message: \|2-/);
	assert.ok(output.includes('text with "quotes" and \\slashes'));
	const logs = yaml.load(output).filter((entry) => entry.context === "test");
	assert.deepEqual(logs.map((entry) => entry.message), [
		...messages.slice(0, -1), "control:\\u0000"
	]);
});

test("exports an empty log buffer as a YAML sequence", () => {
	const extension = createExtension(false);
	assert.deepEqual(yaml.load(extension.backgroundContext.formatDebugLogs([])), []);
});

test("captures background and enabled debug console messages without duplication and bounds the buffer", async () => {
	const extension = createExtension(true);
	await Promise.resolve();
	assert.match(extension.printedStacks[0], /at content\.js:\d+:\d+/);
	assert.doesNotMatch(extension.printedStacks[0], /debug-logger\.js/);
	assert.equal(extension.backgroundContext.YAL_DEBUG_LOGS.filter(
		(entry) => entry.message.includes("youtube auto like 1.0 injected")
	).length, 1);
	extension.backgroundContext.console.warn("background warning");
	for (let i = 0; i < 501; i++) {
		extension.contentContext.YALDebugLog(`message ${i}`);
	}
	const logs = extension.backgroundContext.YAL_DEBUG_LOGS;
	assert.equal(logs.length, 500);
	assert.equal(logs[0].message, "yal : message 1");
	assert.equal(logs[499].message, "yal : message 500");
	assert.equal(extension.printed.filter((args) => args.includes("youtube auto like 1.0 injected")).length, 1);
});

test("evaluates diagnostic arguments once and records them without console output when debug is disabled", async () => {
	const extension = createExtension(false);
	await Promise.resolve();
	vm.runInContext('let calls = 0; debugLog(...log("value", ++calls));', extension.contentContext);
	assert.equal(vm.runInContext("calls", extension.contentContext), 1);
	assert.equal(extension.backgroundContext.YAL_DEBUG_LOGS.at(-1).message, "yal : value 1");
	assert.equal(extension.printed.length, 0);
});

test("records messages from a background page with a document", () => {
	const extension = createExtension(false);
	extension.backgroundContext.console.warn("background warning");
	assert.ok(extension.backgroundContext.YAL_DEBUG_LOGS.some(
		(entry) => entry.context === "background" && entry.message === "background warning"
	));
});
