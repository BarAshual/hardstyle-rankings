// ZIP store format. PNG is already compressed, so deflate would add work without benefit.
const encoder = new TextEncoder();
const u16 = (view: DataView, offset: number, value: number) => view.setUint16(offset, value, true);
const u32 = (view: DataView, offset: number, value: number) => view.setUint32(offset, value >>> 0, true);
function crc32(data: Uint8Array) { let crc = -1; for (const byte of data) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); } return (crc ^ -1) >>> 0; }
export async function zipFiles(files: { name: string; blob: Blob }[]) {
  const parts: BlobPart[] = []; const central: BlobPart[] = []; let offset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name.replace(/[^a-zA-Z0-9._-]/g, "-"));
    const data = new Uint8Array(await file.blob.arrayBuffer()); const crc = crc32(data);
    const local = new Uint8Array(30 + name.length), l = new DataView(local.buffer);
    u32(l, 0, 0x04034b50); u16(l, 4, 20); u16(l, 8, 0); u32(l, 14, crc); u32(l, 18, data.length); u32(l, 22, data.length); u16(l, 26, name.length); local.set(name, 30);
    parts.push(local, data);
    const header = new Uint8Array(46 + name.length), h = new DataView(header.buffer);
    u32(h, 0, 0x02014b50); u16(h, 4, 20); u16(h, 6, 20); u32(h, 16, crc); u32(h, 20, data.length); u32(h, 24, data.length); u16(h, 28, name.length); u32(h, 42, offset); header.set(name, 46); central.push(header);
    offset += local.length + data.length;
  }
  const centralLength = central.reduce((n, p) => n + (p as Uint8Array).length, 0);
  const end = new Uint8Array(22), e = new DataView(end.buffer);
  u32(e, 0, 0x06054b50); u16(e, 8, files.length); u16(e, 10, files.length); u32(e, 12, centralLength); u32(e, 16, offset);
  return new Blob([...parts, ...central, end], { type: "application/zip" });
}
