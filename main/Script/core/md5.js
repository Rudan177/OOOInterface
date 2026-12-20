/**
 * 纯 JS MD5：B 站 WBI 签名需要对参数字符串做 MD5，扩展里没有可用的加密库。
 * 输入按 UTF-8 编码处理，输出小写十六进制字符串。
 */

function utf8Bytes(text) {
    const bytes = [];
    for (let i = 0; i < text.length; i += 1) {
        let code = text.charCodeAt(i);
        if (code < 0x80) {
            bytes.push(code);
        } else if (code < 0x800) {
            bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
        } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
            const low = text.charCodeAt(i + 1);
            const point = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
            i += 1;
            bytes.push(
                0xf0 | (point >> 18),
                0x80 | ((point >> 12) & 0x3f),
                0x80 | ((point >> 6) & 0x3f),
                0x80 | (point & 0x3f)
            );
        } else {
            bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
        }
    }
    return bytes;
}

const MD5_SHIFT = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
];

const MD5_K = [];
for (let i = 0; i < 64; i += 1) {
    MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
}

export function md5Hex(input) {
    const bytes = utf8Bytes(String(input));
    const bitLength = bytes.length * 8;
    const buffer = bytes.slice();
    buffer.push(0x80);
    while (buffer.length % 64 !== 56) {
        buffer.push(0);
    }
    const lengthLow = bitLength >>> 0;
    const lengthHigh = Math.floor(bitLength / 4294967296) >>> 0;
    for (let i = 0; i < 4; i += 1) buffer.push((lengthLow >>> (8 * i)) & 0xff);
    for (let i = 0; i < 4; i += 1) buffer.push((lengthHigh >>> (8 * i)) & 0xff);

    let a0 = 0x67452301;
    let b0 = 0xefcdab89;
    let c0 = 0x98badcfe;
    let d0 = 0x10325476;

    for (let offset = 0; offset < buffer.length; offset += 64) {
        const words = new Array(16);
        for (let i = 0; i < 16; i += 1) {
            const base = offset + i * 4;
            words[i] = buffer[base] |
                (buffer[base + 1] << 8) |
                (buffer[base + 2] << 16) |
                (buffer[base + 3] << 24);
        }

        let a = a0;
        let b = b0;
        let c = c0;
        let d = d0;

        for (let i = 0; i < 64; i += 1) {
            let f;
            let g;
            if (i < 16) {
                f = (b & c) | (~b & d);
                g = i;
            } else if (i < 32) {
                f = (d & b) | (~d & c);
                g = (5 * i + 1) % 16;
            } else if (i < 48) {
                f = b ^ c ^ d;
                g = (3 * i + 5) % 16;
            } else {
                f = c ^ (b | ~d);
                g = (7 * i) % 16;
            }
            f = (f + a + MD5_K[i] + words[g]) | 0;
            a = d;
            d = c;
            c = b;
            b = (b + ((f << MD5_SHIFT[i]) | (f >>> (32 - MD5_SHIFT[i])))) | 0;
        }

        a0 = (a0 + a) | 0;
        b0 = (b0 + b) | 0;
        c0 = (c0 + c) | 0;
        d0 = (d0 + d) | 0;
    }

    return [a0, b0, c0, d0]
        .map((word) => {
            let hex = '';
            for (let i = 0; i < 4; i += 1) {
                hex += ((word >>> (8 * i)) & 0xff).toString(16).padStart(2, '0');
            }
            return hex;
        })
        .join('');
}
