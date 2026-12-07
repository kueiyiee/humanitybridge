export function hasValidMagicSignature(buffer: Buffer, mimeType: string): boolean {
  if (mimeType === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return buffer.length >= 8 &&
      buffer[0] === 0x89 && buffer[1] === 0x50 &&
      buffer[2] === 0x4e && buffer[3] === 0x47 &&
      buffer[4] === 0x0d && buffer[5] === 0x0a &&
      buffer[6] === 0x1a && buffer[7] === 0x0a;
  }
  if (mimeType === 'image/webp') {
    return buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  if (mimeType === 'image/avif') {
    return buffer.length >= 12 &&
      buffer.subarray(4, 12).toString('ascii').includes('avif');
  }
  if (mimeType === 'application/pdf') {
    return buffer.length >= 8 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  return false;
}

export interface ImageDimensions {
  width: number;
  height: number;
}

export function getImageDimensions(buffer: Buffer, mimeType: string): ImageDimensions | null {
  if (mimeType === 'image/png' && buffer.length >= 24 &&
    buffer.toString('ascii', 12, 16) === 'IHDR') {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }

  if (mimeType === 'image/jpeg' && buffer.length >= 4) {
    let offset = 2;
    while (offset + 4 <= buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buffer[offset + 1];
      offset += 2;
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 ||
        (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > buffer.length) return null;
      const segmentLength = buffer.readUInt16BE(offset);
      if (segmentLength < 2 || offset + segmentLength > buffer.length) return null;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        if (segmentLength < 7) return null;
        return {
          height: buffer.readUInt16BE(offset + 3),
          width: buffer.readUInt16BE(offset + 5),
        };
      }
      offset += segmentLength;
    }
    return null;
  }

  if (mimeType === 'image/webp' && buffer.length >= 30 && buffer.toString('ascii', 0, 4) === 'RIFF') {
    const chunk = buffer.toString('ascii', 12, 16);
    if (chunk === 'VP8X') {
      return {
        width: 1 + buffer.readUIntLE(24, 3),
        height: 1 + buffer.readUIntLE(27, 3),
      };
    }
    if (chunk === 'VP8L' && buffer[20] === 0x2f) {
      return {
        width: 1 + buffer[21] + ((buffer[22] & 0x3f) << 8),
        height: 1 + (buffer[22] >> 6) + (buffer[23] << 2) + ((buffer[24] & 0x0f) << 10),
      };
    }
    if (chunk === 'VP8 ' && buffer.length >= 30 &&
      buffer[23] === 0x9d && buffer[24] === 0x01 && buffer[25] === 0x2a) {
      return {
        width: buffer.readUInt16LE(26) & 0x3fff,
        height: buffer.readUInt16LE(28) & 0x3fff,
      };
    }
    return null;
  }

  if (mimeType === 'image/avif' && buffer.length >= 20) {
    const typeIndex = buffer.indexOf('ispe', 12, 'ascii');
    if (typeIndex >= 4 && typeIndex + 16 <= buffer.length) {
      const boxSize = buffer.readUInt32BE(typeIndex - 4);
      if (boxSize >= 20 && typeIndex - 4 + boxSize <= buffer.length) {
        return {
          width: buffer.readUInt32BE(typeIndex + 8),
          height: buffer.readUInt32BE(typeIndex + 12),
        };
      }
    }
  }

  return null;
}

export function validateHeroImageDimensions(dimensions: ImageDimensions | null): boolean {
  if (!dimensions) return false;
  const { width, height } = dimensions;
  return Number.isSafeInteger(width) && Number.isSafeInteger(height) &&
    width >= 640 && height >= 360 &&
    width <= 12_000 && height <= 8_000 &&
    width * height <= 60_000_000;
}
