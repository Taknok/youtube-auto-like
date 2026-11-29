(function() {
	const methods = ["debug", "info", "log", "warn", "error"];
	const isBackground = Array.isArray(globalThis.YAL_DEBUG_LOGS);
	const context = isBackground
		? "background"
		: location.protocol === "moz-extension:"
			? location.pathname.split("/").pop().replace(/\.html$/, "")
			: "content";
	const localLogs = isBackground
		? globalThis.YAL_DEBUG_LOGS
		: null;
	const reportError = console.error.bind(console);
	const maxLogs = 500;
	const maxMessageLength = 4000;

	function formatArgument(value) {
		if (value instanceof Error) {
			return `${value.name}: ${value.message}${value.stack ? `\n${value.stack}` : ""}`;
		}
		if (typeof value === "string") return value;
		try {
			const json = JSON.stringify(value, (key, item) => {
				if (typeof item === "bigint") return `${item}n`;
				if (typeof Element !== "undefined" && item instanceof Element) {
					return `[Element ${item.tagName.toLowerCase()}]`;
				}
				return item;
			});
			return json === undefined ? String(value) : json;
		} catch (error) {
			return String(value);
		}
	}

	function record(entry) {
		if (localLogs) {
			localLogs.push(entry);
			if (localLogs.length > maxLogs) localLogs.shift();
			return;
		}

		browser.runtime.sendMessage({type: "yal_debug_log", entry}).catch((error) => {
			reportError("Unable to send addon log to the background script.", error);
		});
	}

	function recordMessage(level, args) {
		record({
			time: new Date().toISOString(),
			level,
			context,
			url: isBackground ? undefined : location.href.slice(0, 2048),
			message: args.map(formatArgument).join(" ").slice(0, maxMessageLength)
		});
	}

	globalThis.YALConsoleLog = console.log.bind(console, "yal :");
	globalThis.YALDebugLog = (...args) => {
		recordMessage("log", ["yal :", ...args]);
		return args;
	};

	for (const method of methods) {
		const original = console[method].bind(console);
		console[method] = function(...args) {
			original(...args);
			recordMessage(method, args);
		};
	}
})();
