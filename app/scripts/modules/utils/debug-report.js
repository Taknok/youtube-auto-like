var DebugReportZip = (function() {
	const encoder = new TextEncoder();
	const crcTable = new Uint32Array(256);

	for (let n = 0; n < 256; n++) {
		let value = n;
		for (let bit = 0; bit < 8; bit++) {
			value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
		}
		crcTable[n] = value >>> 0;
	}

	function crc32(bytes) {
		let crc = 0xffffffff;
		for (const byte of bytes) {
			crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
		}
		return (crc ^ 0xffffffff) >>> 0;
	}

	function write16(view, offset, value) {
		view.setUint16(offset, value, true);
	}

	function write32(view, offset, value) {
		view.setUint32(offset, value, true);
	}

	function create(files) {
		const localParts = [];
		const centralParts = [];
		let localSize = 0;

		for (const file of files) {
			const name = encoder.encode(file.name);
			const data = encoder.encode(file.content);
			const checksum = crc32(data);
			const localHeader = new Uint8Array(30 + name.length);
			const localView = new DataView(localHeader.buffer);
			write32(localView, 0, 0x04034b50);
			write16(localView, 4, 20);
			write16(localView, 6, 0x0800);
			write16(localView, 8, 0);
			write32(localView, 14, checksum);
			write32(localView, 18, data.length);
			write32(localView, 22, data.length);
			write16(localView, 26, name.length);
			write16(localView, 12, 0x21);
			localHeader.set(name, 30);
			localParts.push(localHeader, data);

			const centralHeader = new Uint8Array(46 + name.length);
			const centralView = new DataView(centralHeader.buffer);
			write32(centralView, 0, 0x02014b50);
			write16(centralView, 4, 20);
			write16(centralView, 6, 20);
			write16(centralView, 8, 0x0800);
			write16(centralView, 10, 0);
			write32(centralView, 16, checksum);
			write32(centralView, 20, data.length);
			write32(centralView, 24, data.length);
			write16(centralView, 28, name.length);
			write32(centralView, 42, localSize);
			write16(centralView, 14, 0x21);
			centralHeader.set(name, 46);
			centralParts.push(centralHeader);
			localSize += localHeader.length + data.length;
		}

		const centralSize = centralParts.reduce((size, part) => size + part.length, 0);
		const end = new Uint8Array(22);
		const endView = new DataView(end.buffer);
		write32(endView, 0, 0x06054b50);
		write16(endView, 8, files.length);
		write16(endView, 10, files.length);
		write32(endView, 12, centralSize);
		write32(endView, 16, localSize);

		return new Blob([...localParts, ...centralParts, end], {type: "application/zip"});
	}

	return {create};
})();
