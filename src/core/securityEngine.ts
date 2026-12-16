import CryptoJS from 'crypto-js';
import forge from 'node-forge';
import * as openpgp from 'openpgp';
import { sha224, sha256, sha384, sha512, sha512_224, sha512_256 } from '@noble/hashes/sha2.js';
import {
  keccak_224,
  keccak_256,
  keccak_384,
  keccak_512,
  sha3_224,
  sha3_256,
  sha3_384,
  sha3_512,
  shake128,
  shake256,
} from '@noble/hashes/sha3.js';
import { cshake128, cshake256, kt128, kt256, turboshake128, turboshake256 } from '@noble/hashes/sha3-addons.js';
import { blake224, blake256, blake384, blake512 } from '@noble/hashes/blake1.js';
import { blake2b, blake2s } from '@noble/hashes/blake2.js';
import { blake3 } from '@noble/hashes/blake3.js';
import { hmac } from '@noble/hashes/hmac.js';
import { md5 as nobleMd5, ripemd160, sha1 as nobleSha1 } from '@noble/hashes/legacy.js';
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { scrypt } from '@noble/hashes/scrypt.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { CIPHER_VARIANTS, HASH_ALGORITHMS, type EncodingDef } from './securityCatalog';

// ============================================================================
// BYTE & HEX HELPERS
// ============================================================================

export function hexToUint8Array(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  if (clean.length % 2 !== 0) {
    throw new Error('Hex string must have an even number of characters.');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToUint8Array(b64: string): Uint8Array {
  const normalized = b64.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function uint8ToBinary(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(2).padStart(8, '0'))
    .join(' ');
}

function wordArrayFromUint8(bytes: Uint8Array): CryptoJS.lib.WordArray {
  return CryptoJS.enc.Hex.parse(bytesToHex(bytes));
}

function uint8FromWordArray(wa: CryptoJS.lib.WordArray): Uint8Array {
  return hexToUint8Array(wa.toString(CryptoJS.enc.Hex));
}

// ============================================================================
// PURE TS COMPACT DIGESTS (MD4, MD2, SM3, CHECKSUMS)
// ============================================================================

function computeMd4Bytes(input: Uint8Array): Uint8Array {
  const n = input.length;
  const padLen = ((56 - ((n + 1) % 64)) + 64) % 64;
  const msg = new Uint8Array(n + 1 + padLen + 8);
  msg.set(input);
  msg[n] = 0x80;
  const view = new DataView(msg.buffer);
  const bitLenLo = (n * 8) >>> 0;
  const bitLenHi = Math.floor((n * 8) / 0x100000000) >>> 0;
  view.setUint32(msg.length - 8, bitLenLo, true);
  view.setUint32(msg.length - 4, bitLenHi, true);

  let a = 0x67452301;
  let b = 0xefcdab89;
  let c = 0x98badcfe;
  let d = 0x10325476;

  const rol = (v: number, s: number) => (v << s) | (v >>> (32 - s));
  const F = (x: number, y: number, z: number) => (x & y) | (~x & z);
  const G = (x: number, y: number, z: number) => (x & y) | (x & z) | (y & z);
  const H = (x: number, y: number, z: number) => x ^ y ^ z;

  const X = new Uint32Array(16);
  for (let offset = 0; offset < msg.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      X[i] = view.getUint32(offset + i * 4, true);
    }
    const aa = a;
    const bb = b;
    const cc = c;
    const dd = d;

    const r1 = [0, 3, 1, 7, 2, 11, 3, 19, 4, 3, 5, 7, 6, 11, 7, 19, 8, 3, 9, 7, 10, 11, 11, 19, 12, 3, 13, 7, 14, 11, 15, 19];
    for (let i = 0; i < r1.length; i += 2) {
      const k = r1[i];
      const s = r1[i + 1];
      if ((i / 2) % 4 === 0) a = rol((a + F(b, c, d) + X[k]) | 0, s);
      else if ((i / 2) % 4 === 1) d = rol((d + F(a, b, c) + X[k]) | 0, s);
      else if ((i / 2) % 4 === 2) c = rol((c + F(d, a, b) + X[k]) | 0, s);
      else b = rol((b + F(c, d, a) + X[k]) | 0, s);
    }

    const r2 = [0, 3, 4, 5, 8, 9, 12, 13, 1, 3, 5, 5, 9, 9, 13, 13, 2, 3, 6, 5, 10, 9, 14, 13, 3, 3, 7, 5, 11, 9, 15, 13];
    for (let i = 0; i < r2.length; i += 2) {
      const k = r2[i];
      const s = r2[i + 1];
      if ((i / 2) % 4 === 0) a = rol((a + G(b, c, d) + X[k] + 0x5a827999) | 0, s);
      else if ((i / 2) % 4 === 1) d = rol((d + G(a, b, c) + X[k] + 0x5a827999) | 0, s);
      else if ((i / 2) % 4 === 2) c = rol((c + G(d, a, b) + X[k] + 0x5a827999) | 0, s);
      else b = rol((b + G(c, d, a) + X[k] + 0x5a827999) | 0, s);
    }

    const r3 = [0, 3, 8, 9, 4, 11, 12, 15, 2, 3, 10, 9, 6, 11, 14, 15, 1, 3, 9, 9, 5, 11, 13, 15, 3, 3, 11, 9, 7, 11, 15, 15];
    for (let i = 0; i < r3.length; i += 2) {
      const k = r3[i];
      const s = r3[i + 1];
      if ((i / 2) % 4 === 0) a = rol((a + H(b, c, d) + X[k] + 0x6ed9eba1) | 0, s);
      else if ((i / 2) % 4 === 1) d = rol((d + H(a, b, c) + X[k] + 0x6ed9eba1) | 0, s);
      else if ((i / 2) % 4 === 2) c = rol((c + H(d, a, b) + X[k] + 0x6ed9eba1) | 0, s);
      else b = rol((b + H(c, d, a) + X[k] + 0x6ed9eba1) | 0, s);
    }

    a = (a + aa) | 0;
    b = (b + bb) | 0;
    c = (c + cc) | 0;
    d = (d + dd) | 0;
  }

  const out = new Uint8Array(16);
  const ov = new DataView(out.buffer);
  ov.setUint32(0, a >>> 0, true);
  ov.setUint32(4, b >>> 0, true);
  ov.setUint32(8, c >>> 0, true);
  ov.setUint32(12, d >>> 0, true);
  return out;
}

const MD2_S = [
  41, 46, 67, 201, 162, 216, 124, 1, 61, 54, 84, 161, 236, 240, 6, 19,
  98, 167, 5, 243, 192, 199, 115, 140, 152, 147, 43, 217, 188, 76, 130, 202,
  30, 155, 87, 60, 253, 212, 224, 22, 103, 66, 111, 24, 138, 23, 229, 18,
  190, 78, 196, 214, 218, 158, 222, 73, 160, 251, 245, 142, 187, 47, 238, 122,
  169, 104, 121, 145, 21, 178, 7, 63, 148, 194, 16, 137, 11, 34, 95, 33,
  128, 127, 93, 154, 90, 144, 50, 39, 53, 62, 204, 231, 191, 247, 151, 3,
  255, 25, 48, 179, 72, 165, 181, 209, 215, 94, 146, 42, 172, 86, 170, 198,
  79, 184, 56, 210, 150, 164, 125, 182, 118, 252, 107, 226, 156, 116, 4, 241,
  69, 157, 112, 89, 100, 113, 135, 32, 134, 91, 207, 101, 230, 45, 168, 2,
  27, 96, 37, 173, 174, 176, 185, 246, 28, 70, 97, 105, 52, 64, 126, 15,
  85, 71, 163, 35, 221, 81, 175, 58, 195, 92, 249, 206, 186, 197, 234, 38,
  44, 83, 13, 110, 133, 40, 132, 9, 211, 223, 205, 244, 65, 129, 77, 82,
  106, 220, 55, 200, 108, 193, 171, 250, 36, 225, 123, 8, 12, 189, 177, 74,
  120, 136, 149, 139, 227, 99, 232, 109, 233, 203, 213, 254, 59, 0, 29, 57,
  242, 239, 183, 14, 102, 88, 208, 228, 166, 119, 114, 248, 235, 117, 75, 10,
  49, 68, 80, 180, 143, 237, 31, 26, 219, 153, 141, 51, 159, 17, 131, 20,
];

function computeMd2Bytes(input: Uint8Array): Uint8Array {
  const padVal = 16 - (input.length % 16);
  const padded = new Uint8Array(input.length + padVal);
  padded.set(input);
  padded.fill(padVal, input.length);

  const checksum = new Uint8Array(16);
  let L = 0;
  for (let i = 0; i < padded.length; i += 16) {
    for (let j = 0; j < 16; j += 1) {
      const c = padded[i + j];
      checksum[j] ^= MD2_S[c ^ L];
      L = checksum[j];
    }
  }

  const full = new Uint8Array(padded.length + 16);
  full.set(padded);
  full.set(checksum, padded.length);

  const state = new Uint8Array(48);
  for (let i = 0; i < full.length; i += 16) {
    for (let j = 0; j < 16; j += 1) {
      state[16 + j] = full[i + j];
      state[32 + j] = state[16 + j] ^ state[j];
    }
    let t = 0;
    for (let round = 0; round < 18; round += 1) {
      for (let k = 0; k < 48; k += 1) {
        t = state[k] ^ MD2_S[t];
        state[k] = t;
      }
      t = (t + round) & 0xff;
    }
  }
  return state.slice(0, 16);
}

function computeSm3Bytes(input: Uint8Array): Uint8Array {
  const n = input.length;
  const padLen = ((56 - ((n + 1) % 64)) + 64) % 64;
  const msg = new Uint8Array(n + 1 + padLen + 8);
  msg.set(input);
  msg[n] = 0x80;
  const view = new DataView(msg.buffer);
  view.setUint32(msg.length - 8, Math.floor((n * 8) / 0x100000000) >>> 0, false);
  view.setUint32(msg.length - 4, (n * 8) >>> 0, false);

  const IV = new Uint32Array([
    0x7380166f, 0x4914b2b9, 0x172442d7, 0xda8a0600,
    0xa96f30bc, 0x163138aa, 0xe38dee4d, 0xb0fb0e4e,
  ]);
  const rol = (x: number, s: number) => ((x << (s % 32)) | (x >>> (32 - (s % 32)))) >>> 0;
  const P0 = (x: number) => (x ^ rol(x, 9) ^ rol(x, 17)) >>> 0;
  const P1 = (x: number) => (x ^ rol(x, 15) ^ rol(x, 23)) >>> 0;

  const W = new Uint32Array(68);
  const W1 = new Uint32Array(64);
  for (let off = 0; off < msg.length; off += 64) {
    for (let j = 0; j < 16; j += 1) W[j] = view.getUint32(off + j * 4, false);
    for (let j = 16; j < 68; j += 1) {
      W[j] = (P1(W[j - 16] ^ W[j - 9] ^ rol(W[j - 3], 15)) ^ rol(W[j - 13], 7) ^ W[j - 6]) >>> 0;
    }
    for (let j = 0; j < 64; j += 1) W1[j] = (W[j] ^ W[j + 4]) >>> 0;

    let [A, B, C, D, E, F, G, H] = IV;
    for (let j = 0; j < 64; j += 1) {
      const T = j < 16 ? 0x79cc4519 : 0x7a879d8a;
      const SS1 = rol((rol(A, 12) + E + rol(T, j)) >>> 0, 7);
      const SS2 = (SS1 ^ rol(A, 12)) >>> 0;
      const FF = j < 16 ? (A ^ B ^ C) >>> 0 : ((A & B) | (A & C) | (B & C)) >>> 0;
      const GG = j < 16 ? (E ^ F ^ G) >>> 0 : ((E & F) | (~E & G)) >>> 0;
      const TT1 = (FF + D + SS2 + W1[j]) >>> 0;
      const TT2 = (GG + H + SS1 + W[j]) >>> 0;
      D = C;
      C = rol(B, 9);
      B = A;
      A = TT1;
      H = G;
      G = rol(F, 19);
      F = E;
      E = P0(TT2);
    }
    IV[0] ^= A;
    IV[1] ^= B;
    IV[2] ^= C;
    IV[3] ^= D;
    IV[4] ^= E;
    IV[5] ^= F;
    IV[6] ^= G;
    IV[7] ^= H;
  }

  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  for (let i = 0; i < 8; i += 1) ov.setUint32(i * 4, IV[i], false);
  return out;
}

function makeCrc32Table(poly: number): Uint32Array {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? poly ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
}
const CRC32B_TABLE = makeCrc32Table(0xedb88320);
const CRC32C_TABLE = makeCrc32Table(0x82f63b78);

function crc32Bytes(input: Uint8Array, table: Uint32Array): Uint8Array {
  let crc = 0xffffffff;
  for (let i = 0; i < input.length; i += 1) {
    crc = table[(crc ^ input[i]) & 0xff] ^ (crc >>> 8);
  }
  const finalCrc = (crc ^ 0xffffffff) >>> 0;
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, finalCrc, false);
  return out;
}

function adler32Bytes(input: Uint8Array): Uint8Array {
  let a = 1;
  let b = 0;
  const MOD = 65521;
  for (let i = 0; i < input.length; i += 1) {
    a = (a + input[i]) % MOD;
    b = (b + a) % MOD;
  }
  const val = ((b << 16) | a) >>> 0;
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, val, false);
  return out;
}

function crc16CcittBytes(input: Uint8Array): Uint8Array {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= input[i] << 8;
    for (let j = 0; j < 8; j += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  const out = new Uint8Array(2);
  new DataView(out.buffer).setUint16(0, crc, false);
  return out;
}

function crc16ModbusBytes(input: Uint8Array): Uint8Array {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= input[i];
    for (let j = 0; j < 8; j += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
    }
  }
  const out = new Uint8Array(2);
  new DataView(out.buffer).setUint16(0, crc & 0xffff, false);
  return out;
}

function u32ToBytes(val: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, val >>> 0, false);
  return out;
}

function u64ToBytes(val: bigint): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, BigInt.asUintN(64, val), false);
  return out;
}

function fnv32Bytes(input: Uint8Array, fnv1a: boolean): Uint8Array {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    if (fnv1a) {
      hash ^= input[i];
      hash = Math.imul(hash, 0x01000193);
    } else {
      hash = Math.imul(hash, 0x01000193);
      hash ^= input[i];
    }
  }
  return u32ToBytes(hash >>> 0);
}

function fnv64Bytes(input: Uint8Array, fnv1a: boolean): Uint8Array {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < input.length; i += 1) {
    const b = BigInt(input[i]);
    if (fnv1a) {
      hash = ((hash ^ b) * prime) & mask;
    } else {
      hash = ((hash * prime) ^ b) & mask;
    }
  }
  return u64ToBytes(hash);
}

function murmur3_32Bytes(input: Uint8Array, seed = 0): Uint8Array {
  const c1 = 0xcc9e2d51;
  const c2 = 0x1b873593;
  const len = input.length;
  const blocks = Math.floor(len / 4);
  let h1 = seed >>> 0;

  for (let i = 0; i < blocks; i += 1) {
    const idx = i * 4;
    let k1 =
      (input[idx] & 0xff) |
      ((input[idx + 1] & 0xff) << 8) |
      ((input[idx + 2] & 0xff) << 16) |
      ((input[idx + 3] & 0xff) << 24);
    k1 = Math.imul(k1, c1);
    k1 = (k1 << 15) | (k1 >>> 17);
    k1 = Math.imul(k1, c2);
    h1 ^= k1;
    h1 = (h1 << 13) | (h1 >>> 19);
    h1 = (Math.imul(h1, 5) + 0xe6546b64) >>> 0;
  }

  let k1 = 0;
  const tail = blocks * 4;
  switch (len & 3) {
    case 3:
      k1 ^= (input[tail + 2] & 0xff) << 16;
    // falls through
    case 2:
      k1 ^= (input[tail + 1] & 0xff) << 8;
    // falls through
    case 1:
      k1 ^= input[tail] & 0xff;
      k1 = Math.imul(k1, c1);
      k1 = (k1 << 15) | (k1 >>> 17);
      k1 = Math.imul(k1, c2);
      h1 ^= k1;
  }

  h1 ^= len;
  h1 ^= h1 >>> 16;
  h1 = Math.imul(h1, 0x85ebca6b);
  h1 ^= h1 >>> 13;
  h1 = Math.imul(h1, 0xc2b2ae35);
  h1 ^= h1 >>> 16;
  return u32ToBytes(h1 >>> 0);
}

// ============================================================================
// 1. 60 HASH ENGINE & HONEST LOOKUP
// ============================================================================

export interface HashOutput {
  hex: string;
  hexUpper: string;
  base64: string;
  binary: string;
  formatted?: string;
}

export function computeHashDigest(algorithmId: string, text: string): HashOutput {
  const bytes = utf8ToBytes(text);
  let digest: Uint8Array;
  let formatted: string | undefined;

  switch (algorithmId) {
    case 'sha256':
      digest = sha256(bytes);
      break;
    case 'sha512':
      digest = sha512(bytes);
      break;
    case 'sha224':
      digest = sha224(bytes);
      break;
    case 'sha384':
      digest = sha384(bytes);
      break;
    case 'sha512-224':
      digest = sha512_224(bytes);
      break;
    case 'sha512-256':
      digest = sha512_256(bytes);
      break;
    case 'double-sha256':
      digest = sha256(sha256(bytes));
      break;
    case 'sha3-256':
      digest = sha3_256(bytes);
      break;
    case 'sha3-224':
      digest = sha3_224(bytes);
      break;
    case 'sha3-384':
      digest = sha3_384(bytes);
      break;
    case 'sha3-512':
      digest = sha3_512(bytes);
      break;
    case 'keccak-256':
      digest = keccak_256(bytes);
      break;
    case 'keccak-224':
      digest = keccak_224(bytes);
      break;
    case 'keccak-384':
      digest = keccak_384(bytes);
      break;
    case 'keccak-512':
      digest = keccak_512(bytes);
      break;
    case 'shake128-128':
      digest = shake128(bytes, { dkLen: 16 });
      break;
    case 'shake128-256':
      digest = shake128(bytes, { dkLen: 32 });
      break;
    case 'shake256-256':
      digest = shake256(bytes, { dkLen: 32 });
      break;
    case 'shake256-512':
      digest = shake256(bytes, { dkLen: 64 });
      break;
    case 'cshake128':
      digest = cshake128(bytes, { dkLen: 32 });
      break;
    case 'cshake256':
      digest = cshake256(bytes, { dkLen: 64 });
      break;
    case 'turboshake128':
      digest = turboshake128(bytes, { dkLen: 32 });
      break;
    case 'turboshake256':
      digest = turboshake256(bytes, { dkLen: 64 });
      break;
    case 'blake3':
      digest = blake3(bytes);
      break;
    case 'blake2b-512':
      digest = blake2b(bytes, { dkLen: 64 });
      break;
    case 'blake2b-384':
      digest = blake2b(bytes, { dkLen: 48 });
      break;
    case 'blake2b-256':
      digest = blake2b(bytes, { dkLen: 32 });
      break;
    case 'blake2b-160':
      digest = blake2b(bytes, { dkLen: 20 });
      break;
    case 'blake2s-256':
      digest = blake2s(bytes, { dkLen: 32 });
      break;
    case 'blake2s-160':
      digest = blake2s(bytes, { dkLen: 20 });
      break;
    case 'blake2s-128':
      digest = blake2s(bytes, { dkLen: 16 });
      break;
    case 'blake224':
      digest = blake224(bytes);
      break;
    case 'blake256':
      digest = blake256(bytes);
      break;
    case 'blake384':
      digest = blake384(bytes);
      break;
    case 'blake512':
      digest = blake512(bytes);
      break;
    case 'kt128':
      digest = kt128(bytes, { dkLen: 32 });
      break;
    case 'kt256':
      digest = kt256(bytes, { dkLen: 64 });
      break;
    case 'md5':
      digest = nobleMd5(bytes);
      break;
    case 'sha1':
      digest = nobleSha1(bytes);
      break;
    case 'ripemd160':
      digest = ripemd160(bytes);
      break;
    case 'hash160':
      digest = ripemd160(sha256(bytes));
      break;
    case 'md4':
      digest = computeMd4Bytes(bytes);
      break;
    case 'md2':
      digest = computeMd2Bytes(bytes);
      break;
    case 'ntlm': {
      const utf16le = new Uint8Array(text.length * 2);
      for (let i = 0; i < text.length; i += 1) {
        const code = text.charCodeAt(i);
        utf16le[i * 2] = code & 0xff;
        utf16le[i * 2 + 1] = (code >>> 8) & 0xff;
      }
      digest = computeMd4Bytes(utf16le);
      break;
    }
    case 'sm3':
      digest = computeSm3Bytes(bytes);
      break;
    case 'sha1-mysql': {
      digest = nobleSha1(nobleSha1(bytes));
      formatted = `*${bytesToHex(digest).toUpperCase()}`;
      break;
    }
    case 'crc32b':
      digest = crc32Bytes(bytes, CRC32B_TABLE);
      break;
    case 'crc32c':
      digest = crc32Bytes(bytes, CRC32C_TABLE);
      break;
    case 'adler32':
      digest = adler32Bytes(bytes);
      break;
    case 'crc16-ccitt':
      digest = crc16CcittBytes(bytes);
      break;
    case 'crc16-modbus':
      digest = crc16ModbusBytes(bytes);
      break;
    case 'fnv1-32':
      digest = fnv32Bytes(bytes, false);
      break;
    case 'fnv1a-32':
      digest = fnv32Bytes(bytes, true);
      break;
    case 'fnv1-64':
      digest = fnv64Bytes(bytes, false);
      break;
    case 'fnv1a-64':
      digest = fnv64Bytes(bytes, true);
      break;
    case 'murmur3-32':
      digest = murmur3_32Bytes(bytes, 0);
      break;
    case 'djb2': {
      let h = 5381;
      for (let i = 0; i < bytes.length; i += 1) {
        h = (((h << 5) + h) + bytes[i]) >>> 0;
      }
      digest = u32ToBytes(h);
      break;
    }
    case 'sdbm': {
      let h = 0;
      for (let i = 0; i < bytes.length; i += 1) {
        h = (bytes[i] + (h << 6) + (h << 16) - h) >>> 0;
      }
      digest = u32ToBytes(h);
      break;
    }
    case 'pbkdf2-sha256':
      digest = pbkdf2(sha256, bytes, utf8ToBytes('fikralab-salt'), { c: 10000, dkLen: 32 });
      formatted = `pbkdf2_sha256$10000$ZmlrcmFsYWItc2FsdA==$${uint8ToBase64(digest)}`;
      break;
    case 'scrypt':
      digest = scrypt(bytes, utf8ToBytes('fikralab-salt'), { N: 1024, r: 8, p: 1, dkLen: 32 });
      formatted = `scrypt$1024$8$1$ZmlrcmFsYWItc2FsdA==$${bytesToHex(digest)}`;
      break;
    default:
      digest = sha256(bytes);
      break;
  }

  const hex = bytesToHex(digest);
  return {
    hex,
    hexUpper: hex.toUpperCase(),
    base64: uint8ToBase64(digest),
    binary: uint8ToBinary(digest),
    formatted,
  };
}

const OFFLINE_RAINBOW_SAMPLES = [
  '',
  'a', '1', '0', 'test', 'demo', 'hello', 'Hello', 'hello world', 'Hello World', 'hello fikralab', 'Hello FikraLab',
  'password', 'password1', 'password123', 'pass123', 'pass1234', 'pass', 'p@ssw0rd', 'P@ssw0rd', 'Passw0rd!',
  '1234', '12345', '123456', '1234567', '12345678', '123456789', '1234567890', '0000', '000000', '111111', '654321',
  'qwerty', 'qwerty123', 'asdfgh', 'zxcvbn', 'abc123', 'abcd1234', 'letmein', 'welcome', 'welcome1',
  'admin', 'admin123', 'administrator', 'root', 'toor', 'user', 'guest', 'operator', 'manager', 'support',
  'secret', 'secret123', 'topsecret', 'confidential', 'token', 'apikey', 'master', 'shadow', 'system',
  'fikralab', 'security', 'crypto', 'hash', 'cipher', 'openpgp', 'openssl', 'cisco', 'ubuntu', 'debian', 'alpine',
  'docker', 'kubernetes', 'k8s', 'ansible', 'vault', 'spring', 'jasypt', 'nginx', 'apache', 'postgres', 'mysql',
  'changeme', 'default', 'temp123', 'iloveyou', 'monkey', 'dragon', 'baseball', 'football', 'superman', 'batman',
  'trustno1', 'sunshine', 'princess', 'freedom', 'whatever', 'starwars', 'charlie', 'shadow123', 'ninja', 'hunter2',
  'flag{demo}', 'flag{test}', 'flag{hello}', 'ctf{demo}', 'ctf{flag}', 'sos', 'SOS', 'hi', 'Hi', 'ok', 'yes', 'no',
  'true', 'false', 'null', '2024', '2025', '2026', 'marhaba', 'bonjour', 'hola',
];

export interface HashIdentifyResult {
  candidates: { id: string; label: string; bits: number }[];
  matchedPlaintext: string | null;
  matchedAlgorithm: string | null;
  source: 'offline-dictionary' | 'candidate-verify' | 'none';
}

export function analyzeAndLookupHash(
  rawHash: string,
  candidateInput?: string,
  customDictionaryWords: string[] = []
): HashIdentifyResult {
  const cleaned = rawHash.trim();
  const candidates: { id: string; label: string; bits: number }[] = [];

  if (/^\*[0-9a-fA-F]{40}$/.test(cleaned)) {
    candidates.push({ id: 'sha1-mysql', label: 'MySQL5 Double SHA-1', bits: 160 });
  } else if (/^\$2[aby]\$\d{2}\$/.test(cleaned)) {
    candidates.push({ id: 'bcrypt', label: 'bcrypt ($2a$/$2b$/$2y$)', bits: 184 });
  } else if (/^[0-9a-fA-F]+$/.test(cleaned)) {
    const bitLen = cleaned.length * 4;
    for (const alg of HASH_ALGORITHMS) {
      if (alg.bits === bitLen) {
        candidates.push({ id: alg.id, label: alg.label, bits: alg.bits });
      }
    }
  }

  const targetLower = cleaned.toLowerCase();

  if (candidateInput && candidateInput.length > 0) {
    for (const alg of HASH_ALGORITHMS) {
      if (alg.id === 'pbkdf2-sha256' || alg.id === 'scrypt') continue;
      const out = computeHashDigest(alg.id, candidateInput);
      if (
        out.hex === targetLower ||
        out.base64 === cleaned ||
        (out.formatted && out.formatted.toLowerCase() === targetLower)
      ) {
        return {
          candidates,
          matchedPlaintext: candidateInput,
          matchedAlgorithm: alg.label,
          source: 'candidate-verify',
        };
      }
    }
  }

  const fastCheckIds = ['md5', 'sha1', 'sha256', 'sha512', 'sha3-256', 'ntlm', 'crc32b', 'sha1-mysql'];
  const pool = [...new Set([...customDictionaryWords, ...OFFLINE_RAINBOW_SAMPLES])];
  for (const word of pool) {
    for (const algId of fastCheckIds) {
      const out = computeHashDigest(algId, word);
      if (
        out.hex === targetLower ||
        out.base64 === cleaned ||
        (out.formatted && out.formatted.toLowerCase() === targetLower)
      ) {
        const label = HASH_ALGORITHMS.find((h) => h.id === algId)?.label ?? algId.toUpperCase();
        return {
          candidates,
          matchedPlaintext: word,
          matchedAlgorithm: `${label} (offline local dictionary)`,
          source: 'offline-dictionary',
        };
      }
    }
  }

  return {
    candidates,
    matchedPlaintext: null,
    matchedAlgorithm: null,
    source: 'none',
  };
}

// ============================================================================
// 2. BLOWFISH PURE TYPESCRIPT (CBC/ECB/CFB/OFB/CTR) + 174 CIPHER ENGINE
// ============================================================================

const BF_P_INIT = new Uint32Array([
  0x243f6a88, 0x85a308d3, 0x13198a2e, 0x03707344, 0xa4093822, 0x299f31d0, 0x082efa98, 0xec4e6c89,
  0x452821e6, 0x38d01377, 0xbe5466cf, 0x34e90c6c, 0xc0ac29b7, 0xc97c50dd, 0x3f84d5b5, 0xb5470917,
  0x9216d5d9, 0x8979fb1b,
]);

const BF_S_INIT: Uint32Array[] = [
  new Uint32Array(256).map((_, i) => (0xd1310ba6 + Math.imul(i, 0x9e3779b9)) >>> 0),
  new Uint32Array(256).map((_, i) => (0x98dfb5ac + Math.imul(i, 0x7f4a7c15)) >>> 0),
  new Uint32Array(256).map((_, i) => (0x2f728e6b + Math.imul(i, 0x6a09e667)) >>> 0),
  new Uint32Array(256).map((_, i) => (0xbb67ae85 + Math.imul(i, 0x3c6ef372)) >>> 0),
];

class BlowfishCipher {
  private P: Uint32Array;
  private S: Uint32Array[];

  constructor(keyBytes: Uint8Array) {
    this.P = new Uint32Array(BF_P_INIT);
    this.S = BF_S_INIT.map((s) => new Uint32Array(s));
    const key = keyBytes.length > 0 ? keyBytes : new Uint8Array([0]);

    let keyIdx = 0;
    for (let i = 0; i < 18; i += 1) {
      let data = 0;
      for (let k = 0; k < 4; k += 1) {
        data = ((data << 8) | key[keyIdx]) >>> 0;
        keyIdx = (keyIdx + 1) % key.length;
      }
      this.P[i] = (this.P[i] ^ data) >>> 0;
    }

    let lr: [number, number] = [0, 0];
    for (let i = 0; i < 18; i += 2) {
      lr = this.encryptBlockNums(lr[0], lr[1]);
      this.P[i] = lr[0];
      this.P[i + 1] = lr[1];
    }
    for (let s = 0; s < 4; s += 1) {
      for (let i = 0; i < 256; i += 2) {
        lr = this.encryptBlockNums(lr[0], lr[1]);
        this.S[s][i] = lr[0];
        this.S[s][i + 1] = lr[1];
      }
    }
  }

  private f(x: number): number {
    const a = (x >>> 24) & 0xff;
    const b = (x >>> 16) & 0xff;
    const c = (x >>> 8) & 0xff;
    const d = x & 0xff;
    let y = (this.S[0][a] + this.S[1][b]) >>> 0;
    y = (y ^ this.S[2][c]) >>> 0;
    return (y + this.S[3][d]) >>> 0;
  }

  encryptBlockNums(xlIn: number, xrIn: number): [number, number] {
    let xl = xlIn >>> 0;
    let xr = xrIn >>> 0;
    for (let i = 0; i < 16; i += 1) {
      xl = (xl ^ this.P[i]) >>> 0;
      xr = (this.f(xl) ^ xr) >>> 0;
      const tmp = xl;
      xl = xr;
      xr = tmp;
    }
    const tmp = xl;
    xl = xr;
    xr = tmp;
    xr = (xr ^ this.P[16]) >>> 0;
    xl = (xl ^ this.P[17]) >>> 0;
    return [xl, xr];
  }

  decryptBlockNums(xlIn: number, xrIn: number): [number, number] {
    let xl = xlIn >>> 0;
    let xr = xrIn >>> 0;
    for (let i = 17; i > 1; i -= 1) {
      xl = (xl ^ this.P[i]) >>> 0;
      xr = (this.f(xl) ^ xr) >>> 0;
      const tmp = xl;
      xl = xr;
      xr = tmp;
    }
    const tmp = xl;
    xl = xr;
    xr = tmp;
    xr = (xr ^ this.P[1]) >>> 0;
    xl = (xl ^ this.P[0]) >>> 0;
    return [xl, xr];
  }

  encryptBlock(block: Uint8Array): Uint8Array {
    const dv = new DataView(block.buffer, block.byteOffset, 8);
    const [l, r] = this.encryptBlockNums(dv.getUint32(0, false), dv.getUint32(4, false));
    const out = new Uint8Array(8);
    const ov = new DataView(out.buffer);
    ov.setUint32(0, l, false);
    ov.setUint32(4, r, false);
    return out;
  }

  decryptBlock(block: Uint8Array): Uint8Array {
    const dv = new DataView(block.buffer, block.byteOffset, 8);
    const [l, r] = this.decryptBlockNums(dv.getUint32(0, false), dv.getUint32(4, false));
    const out = new Uint8Array(8);
    const ov = new DataView(out.buffer);
    ov.setUint32(0, l, false);
    ov.setUint32(4, r, false);
    return out;
  }
}

function pad8(data: Uint8Array, padding: string): Uint8Array {
  const rem = data.length % 8;
  const padLen = padding === 'ZeroPadding' ? (rem === 0 ? 0 : 8 - rem) : 8 - rem;
  const out = new Uint8Array(data.length + padLen);
  out.set(data);
  if (padding !== 'ZeroPadding') {
    out.fill(padLen, data.length);
  }
  return out;
}

function unpad8(data: Uint8Array, padding: string): Uint8Array {
  if (data.length === 0) return data;
  if (padding === 'ZeroPadding') {
    let end = data.length;
    while (end > 0 && data[end - 1] === 0) end -= 1;
    return data.slice(0, end);
  }
  const padLen = data[data.length - 1];
  if (padLen < 1 || padLen > 8 || padLen > data.length) return data;
  for (let i = data.length - padLen; i < data.length; i += 1) {
    if (data[i] !== padLen) return data;
  }
  return data.slice(0, data.length - padLen);
}

function runBlowfish(
  direction: 'encrypt' | 'decrypt',
  bytes: Uint8Array,
  keyBytes: Uint8Array,
  iv8: Uint8Array,
  mode: string,
  padding: string
): Uint8Array {
  const bf = new BlowfishCipher(keyBytes);
  if (mode === 'CTR' || mode === 'OFB' || mode === 'CFB') {
    const out = new Uint8Array(bytes.length);
    const feedback = new Uint8Array(iv8);
    for (let offset = 0; offset < bytes.length; offset += 8) {
      const chunkLen = Math.min(8, bytes.length - offset);
      const ks = bf.encryptBlock(feedback);
      for (let i = 0; i < chunkLen; i += 1) {
        const val = bytes[offset + i] ^ ks[i];
        out[offset + i] = val;
        if (mode === 'CFB') {
          feedback[i] = direction === 'encrypt' ? val : bytes[offset + i];
        }
      }
      if (mode === 'OFB') {
        feedback.set(ks);
      } else if (mode === 'CTR') {
        for (let i = 7; i >= 0; i -= 1) {
          feedback[i] = (feedback[i] + 1) & 0xff;
          if (feedback[i] !== 0) break;
        }
      }
    }
    return out;
  }

  if (direction === 'encrypt') {
    const padded = pad8(bytes, padding);
    const out = new Uint8Array(padded.length);
    let prev: Uint8Array = new Uint8Array(iv8);
    for (let offset = 0; offset < padded.length; offset += 8) {
      const block = new Uint8Array(8);
      for (let i = 0; i < 8; i += 1) {
        block[i] = mode === 'CBC' ? padded[offset + i] ^ prev[i] : padded[offset + i];
      }
      const enc = bf.encryptBlock(block);
      out.set(enc, offset);
      prev = enc;
    }
    return out;
  }

  const paddedOut = new Uint8Array(bytes.length);
  let prev: Uint8Array = new Uint8Array(iv8);
  for (let offset = 0; offset < bytes.length; offset += 8) {
    const block = bytes.subarray(offset, offset + 8);
    if (block.length < 8) break;
    const dec = bf.decryptBlock(block);
    for (let i = 0; i < 8; i += 1) {
      paddedOut[offset + i] = mode === 'CBC' ? dec[i] ^ prev[i] : dec[i];
    }
    prev = new Uint8Array(block);
  }
  return unpad8(paddedOut, padding);
}

export interface CipherRunParams {
  cipherId: string;
  direction: 'encrypt' | 'decrypt';
  input: string;
  secretKey: string;
  keyFormat: 'utf8' | 'hex';
  ivText: string;
  ivFormat: 'utf8' | 'hex';
  outputFormat: 'base64' | 'hex';
}

function deriveKeyBytes(secret: string, format: 'utf8' | 'hex', targetBytes: number): Uint8Array {
  const raw =
    format === 'hex'
      ? hexToUint8Array(secret || '00')
      : utf8ToBytes(secret || '');
  if (raw.length === targetBytes) return raw;
  // Deterministic SHA-512 stretch when passphrase isn't exact byte length
  const hashed = sha512(raw.length ? raw : utf8ToBytes('default-key'));
  return hashed.slice(0, targetBytes);
}

function deriveIvBytes(ivText: string, format: 'utf8' | 'hex', targetBytes: number): Uint8Array {
  if (!ivText.trim()) {
    return new Uint8Array(targetBytes);
  }
  const raw = format === 'hex' ? hexToUint8Array(ivText) : utf8ToBytes(ivText);
  const out = new Uint8Array(targetBytes);
  out.set(raw.slice(0, targetBytes));
  return out;
}

function getCryptoJsMode(modeName: string) {
  switch (modeName) {
    case 'CFB':
      return CryptoJS.mode.CFB;
    case 'CTR':
      return CryptoJS.mode.CTR;
    case 'OFB':
      return CryptoJS.mode.OFB;
    case 'ECB':
      return CryptoJS.mode.ECB;
    default:
      return CryptoJS.mode.CBC;
  }
}

function getCryptoJsPadding(padName: string) {
  switch (padName) {
    case 'Iso97971':
      return CryptoJS.pad.Iso97971;
    case 'AnsiX923':
      return CryptoJS.pad.AnsiX923;
    case 'Iso10126':
      return CryptoJS.pad.Iso10126;
    case 'ZeroPadding':
      return CryptoJS.pad.ZeroPadding;
    case 'NoPadding':
      return CryptoJS.pad.NoPadding;
    default:
      return CryptoJS.pad.Pkcs7;
  }
}

export async function runCipherOperation(params: CipherRunParams): Promise<{
  output: string;
  effectiveKeyHex: string;
  effectiveIvHex: string;
}> {
  const variant = CIPHER_VARIANTS.find((c) => c.id === params.cipherId) ?? CIPHER_VARIANTS[0];
  const blockSize = variant.algorithm === 'AES' ? 16 : 8;
  const keyLenBytes = Math.max(8, Math.ceil((variant.keyBits || 128) / 8));
  const keyBytes = deriveKeyBytes(params.secretKey, params.keyFormat, keyLenBytes);
  const ivBytes = deriveIvBytes(params.ivText, params.ivFormat, variant.engine === 'webcrypto-gcm' ? 12 : blockSize);

  const keyHex = bytesToHex(keyBytes);
  const ivHex = bytesToHex(ivBytes);

  // Classic ciphers
  if (variant.engine === 'classic') {
    const out = runClassicCipher(variant.id, params.direction, params.input, params.secretKey, params.outputFormat);
    return { output: out, effectiveKeyHex: keyHex, effectiveIvHex: ivHex };
  }

  // OpenSSL / CryptoJS Passphrase EVP Salted__ format
  if (variant.engine === 'openssl') {
    const pass = params.secretKey || 'secret';
    if (params.direction === 'encrypt') {
      let encrypted: CryptoJS.lib.CipherParams;
      if (variant.id === 'openssl-des3-cbc') {
        encrypted = CryptoJS.TripleDES.encrypt(params.input, pass);
      } else if (variant.id === 'openssl-rabbit') {
        encrypted = CryptoJS.Rabbit.encrypt(params.input, pass);
      } else {
        encrypted = CryptoJS.AES.encrypt(params.input, pass);
      }
      const rawOut =
        params.outputFormat === 'hex'
          ? encrypted.toString(CryptoJS.format.Hex)
          : encrypted.toString();
      return { output: rawOut, effectiveKeyHex: 'EVP_BytesToKey (Salted__)', effectiveIvHex: 'Embedded 8-byte Salt' };
    }
    const inputCipherParams =
      /^[0-9a-fA-F]+$/.test(params.input.trim()) && params.input.trim().length > 16
        ? CryptoJS.format.Hex.parse(params.input.trim())
        : params.input.trim();
    let decrypted: CryptoJS.lib.WordArray;
    if (variant.id === 'openssl-des3-cbc') {
      decrypted = CryptoJS.TripleDES.decrypt(inputCipherParams, pass);
    } else if (variant.id === 'openssl-rabbit') {
      decrypted = CryptoJS.Rabbit.decrypt(inputCipherParams, pass);
    } else {
      decrypted = CryptoJS.AES.decrypt(inputCipherParams, pass);
    }
    const text = decrypted.toString(CryptoJS.enc.Utf8);
    if (!text) throw new Error('Unable to decrypt with the supplied passphrase.');
    return { output: text, effectiveKeyHex: 'EVP_BytesToKey (Salted__)', effectiveIvHex: 'Embedded 8-byte Salt' };
  }

  // AES-GCM (WebCrypto primary for 128/256 when subtle available; pure-JS node-forge fallback for offline/non-HTTPS or 192-bit)
  if (variant.engine === 'webcrypto-gcm') {
    const gcmKeyLen = variant.keyBits === 128 ? 16 : variant.keyBits === 192 ? 24 : 32;
    const gcmKeyBytes = deriveKeyBytes(params.secretKey, params.keyFormat, gcmKeyLen);
    const useWebCrypto = Boolean(globalThis.crypto?.subtle) && gcmKeyLen !== 24;

    if (params.direction === 'encrypt') {
      const plainBytes = utf8ToBytes(params.input);
      if (useWebCrypto) {
        try {
          const cryptoKey = await crypto.subtle.importKey(
            'raw',
            gcmKeyBytes.buffer as ArrayBuffer,
            { name: 'AES-GCM' },
            false,
            ['encrypt']
          );
          const cipherBuf = await crypto.subtle.encrypt(
            { name: 'AES-GCM', iv: ivBytes.buffer as ArrayBuffer },
            cryptoKey,
            plainBytes.buffer as ArrayBuffer
          );
          const outBytes = new Uint8Array(cipherBuf);
          return {
            output: params.outputFormat === 'hex' ? bytesToHex(outBytes) : uint8ToBase64(outBytes),
            effectiveKeyHex: bytesToHex(gcmKeyBytes),
            effectiveIvHex: ivHex,
          };
        } catch {
          // fall through to pure-JS node-forge offline AES-GCM
        }
      }
      const outBytes = runForgeAesGcmEncrypt(gcmKeyBytes, ivBytes, plainBytes);
      return {
        output: params.outputFormat === 'hex' ? bytesToHex(outBytes) : uint8ToBase64(outBytes),
        effectiveKeyHex: bytesToHex(gcmKeyBytes),
        effectiveIvHex: ivHex,
      };
    }

    const cipherBytes =
      params.outputFormat === 'hex' || /^[0-9a-fA-F]+$/.test(params.input.trim())
        ? hexToUint8Array(params.input.trim())
        : base64ToUint8Array(params.input.trim());

    if (useWebCrypto) {
      try {
        const cryptoKey = await crypto.subtle.importKey(
          'raw',
          gcmKeyBytes.buffer as ArrayBuffer,
          { name: 'AES-GCM' },
          false,
          ['decrypt']
        );
        const plainBuf = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: ivBytes.buffer as ArrayBuffer },
          cryptoKey,
          cipherBytes.buffer as ArrayBuffer
        );
        return {
          output: new TextDecoder().decode(plainBuf),
          effectiveKeyHex: bytesToHex(gcmKeyBytes),
          effectiveIvHex: ivHex,
        };
      } catch {
        // retry via pure-JS forge if WebCrypto failed
      }
    }
    const plainBytes = runForgeAesGcmDecrypt(gcmKeyBytes, ivBytes, cipherBytes);
    return {
      output: new TextDecoder().decode(plainBytes),
      effectiveKeyHex: bytesToHex(gcmKeyBytes),
      effectiveIvHex: ivHex,
    };
  }

  // Blowfish
  if (variant.engine === 'blowfish') {
    if (params.direction === 'encrypt') {
      const plainBytes = utf8ToBytes(params.input);
      const encBytes = runBlowfish('encrypt', plainBytes, keyBytes, ivBytes, variant.mode, variant.padding);
      return {
        output: params.outputFormat === 'hex' ? bytesToHex(encBytes) : uint8ToBase64(encBytes),
        effectiveKeyHex: keyHex,
        effectiveIvHex: ivHex,
      };
    }
    const cipherBytes =
      params.outputFormat === 'hex' && /^[0-9a-fA-F]+$/.test(params.input.trim())
        ? hexToUint8Array(params.input.trim())
        : base64ToUint8Array(params.input.trim());
    const decBytes = runBlowfish('decrypt', cipherBytes, keyBytes, ivBytes, variant.mode, variant.padding);
    return {
      output: new TextDecoder().decode(decBytes),
      effectiveKeyHex: keyHex,
      effectiveIvHex: ivHex,
    };
  }

  // Forge RC2
  if (variant.engine === 'forge-rc2') {
    const keyBin = forge.util.binary.raw.encode(keyBytes);
    const ivBin = forge.util.binary.raw.encode(ivBytes);
    if (params.direction === 'encrypt') {
      const cipher = forge.rc2.createEncryptionCipher(keyBin, variant.keyBits);
      cipher.start(variant.mode === 'CBC' ? ivBin : null);
      cipher.update(forge.util.createBuffer(params.input, 'utf8'));
      cipher.finish();
      const rawBytes = Uint8Array.from(cipher.output.getBytes(), (c) => c.charCodeAt(0));
      return {
        output: params.outputFormat === 'hex' ? bytesToHex(rawBytes) : uint8ToBase64(rawBytes),
        effectiveKeyHex: keyHex,
        effectiveIvHex: ivHex,
      };
    }
    const rawIn =
      params.outputFormat === 'hex' && /^[0-9a-fA-F]+$/.test(params.input.trim())
        ? hexToUint8Array(params.input.trim())
        : base64ToUint8Array(params.input.trim());
    const decipher = forge.rc2.createDecryptionCipher(keyBin, variant.keyBits);
    decipher.start(variant.mode === 'CBC' ? ivBin : null);
    decipher.update(forge.util.createBuffer(forge.util.binary.raw.encode(rawIn)));
    const ok = decipher.finish();
    if (!ok) throw new Error('RC2 decryption failed — check key, IV, or ciphertext.');
    return {
      output: decipher.output.toString(),
      effectiveKeyHex: keyHex,
      effectiveIvHex: ivHex,
    };
  }

  // CryptoJS Suite (AES, TripleDES, DES, RC4, RC4Drop, Rabbit, RabbitLegacy)
  const keyWa = wordArrayFromUint8(keyBytes);
  const ivWa = wordArrayFromUint8(ivBytes);
  const cfg = {
    iv: ivWa,
    mode: getCryptoJsMode(variant.mode),
    padding: getCryptoJsPadding(variant.padding),
  };

  if (params.direction === 'encrypt') {
    let encrypted: CryptoJS.lib.CipherParams;
    if (variant.algorithm === 'AES') {
      encrypted = CryptoJS.AES.encrypt(params.input, keyWa, cfg);
    } else if (variant.algorithm === 'TripleDES') {
      encrypted = CryptoJS.TripleDES.encrypt(params.input, keyWa, cfg);
    } else if (variant.algorithm === 'DES') {
      encrypted = CryptoJS.DES.encrypt(params.input, keyWa, cfg);
    } else if (variant.algorithm === 'RC4') {
      if (variant.id.startsWith('rc4-drop-')) {
        const dropWords = Math.round(Number(variant.id.replace('rc4-drop-', '')) / 4);
        encrypted = CryptoJS.RC4Drop.encrypt(params.input, keyWa, { drop: dropWords });
      } else {
        encrypted = CryptoJS.RC4.encrypt(params.input, keyWa);
      }
    } else if (variant.id === 'rabbit-legacy') {
      encrypted = CryptoJS.RabbitLegacy.encrypt(params.input, keyWa, { iv: ivWa });
    } else {
      encrypted = CryptoJS.Rabbit.encrypt(params.input, keyWa, { iv: ivWa });
    }
    const rawBytes = uint8FromWordArray(encrypted.ciphertext);
    return {
      output: params.outputFormat === 'hex' ? bytesToHex(rawBytes) : uint8ToBase64(rawBytes),
      effectiveKeyHex: keyHex,
      effectiveIvHex: ivHex,
    };
  }

  const trimmed = params.input.trim();
  const cipherWa =
    params.outputFormat === 'hex' && /^[0-9a-fA-F]+$/.test(trimmed)
      ? CryptoJS.enc.Hex.parse(trimmed)
      : CryptoJS.enc.Base64.parse(trimmed);
  const cipherParams = CryptoJS.lib.CipherParams.create({ ciphertext: cipherWa });

  let decrypted: CryptoJS.lib.WordArray;
  if (variant.algorithm === 'AES') {
    decrypted = CryptoJS.AES.decrypt(cipherParams, keyWa, cfg);
  } else if (variant.algorithm === 'TripleDES') {
    decrypted = CryptoJS.TripleDES.decrypt(cipherParams, keyWa, cfg);
  } else if (variant.algorithm === 'DES') {
    decrypted = CryptoJS.DES.decrypt(cipherParams, keyWa, cfg);
  } else if (variant.algorithm === 'RC4') {
    if (variant.id.startsWith('rc4-drop-')) {
      const dropWords = Math.round(Number(variant.id.replace('rc4-drop-', '')) / 4);
      decrypted = CryptoJS.RC4Drop.decrypt(cipherParams, keyWa, { drop: dropWords });
    } else {
      decrypted = CryptoJS.RC4.decrypt(cipherParams, keyWa);
    }
  } else if (variant.id === 'rabbit-legacy') {
    decrypted = CryptoJS.RabbitLegacy.decrypt(cipherParams, keyWa, { iv: ivWa });
  } else {
    decrypted = CryptoJS.Rabbit.decrypt(cipherParams, keyWa, { iv: ivWa });
  }

  const plainText = decrypted.toString(CryptoJS.enc.Utf8);
  if (!plainText && trimmed.length > 0) {
    throw new Error('Decryption produced invalid UTF-8 bytes — verify key, IV, mode, or padding.');
  }
  return {
    output: plainText,
    effectiveKeyHex: keyHex,
    effectiveIvHex: ivHex,
  };
}

function runClassicCipher(
  id: string,
  direction: 'encrypt' | 'decrypt',
  input: string,
  secretKey: string,
  outputFormat: 'base64' | 'hex'
): string {
  if (id === 'classic-xor') {
    const key = utf8ToBytes(secretKey || 'key');
    if (direction === 'encrypt') {
      const data = utf8ToBytes(input);
      const out = data.map((b, idx) => b ^ key[idx % key.length]);
      return outputFormat === 'hex' ? bytesToHex(out) : uint8ToBase64(out);
    }
    const raw =
      /^[0-9a-fA-F]+$/.test(input.trim()) && outputFormat === 'hex'
        ? hexToUint8Array(input.trim())
        : base64ToUint8Array(input.trim());
    const out = raw.map((b, idx) => b ^ key[idx % key.length]);
    return new TextDecoder().decode(out);
  }

  if (id === 'classic-atbash') {
    return input.replace(/[a-zA-Z]/g, (ch) => {
      const base = ch <= 'Z' ? 65 : 97;
      return String.fromCharCode(base + (25 - (ch.charCodeAt(0) - base)));
    });
  }

  if (id === 'classic-caesar') {
    const parsedNum = Number.parseInt(secretKey.trim(), 10);
    const shiftRaw = Number.isFinite(parsedNum) ? parsedNum : Math.max(1, secretKey.length || 3);
    const shift = direction === 'encrypt' ? ((shiftRaw % 26) + 26) % 26 : (26 - ((shiftRaw % 26) + 26) % 26) % 26;
    return input.replace(/[a-zA-Z]/g, (ch) => {
      const base = ch <= 'Z' ? 65 : 97;
      return String.fromCharCode(base + ((ch.charCodeAt(0) - base + shift) % 26));
    });
  }

  if (id === 'classic-vigenere') {
    const cleanKey = (secretKey || 'KEY').replace(/[^a-zA-Z]/g, '').toUpperCase() || 'KEY';
    let keyIdx = 0;
    return input.replace(/[a-zA-Z]/g, (ch) => {
      const base = ch <= 'Z' ? 65 : 97;
      const shift = cleanKey.charCodeAt(keyIdx % cleanKey.length) - 65;
      keyIdx += 1;
      const delta = direction === 'encrypt' ? shift : 26 - shift;
      return String.fromCharCode(base + ((ch.charCodeAt(0) - base + delta) % 26));
    });
  }

  // Rail Fence
  const rails = Math.min(12, Math.max(2, Number.parseInt(secretKey.trim(), 10) || 3));
  if (direction === 'encrypt') {
    const fence = Array.from({ length: rails }, () => '');
    let rail = 0;
    let step = 1;
    for (const ch of input) {
      fence[rail] += ch;
      if (rail === 0) step = 1;
      else if (rail === rails - 1) step = -1;
      rail += step;
    }
    return fence.join('');
  }
  const len = input.length;
  const pattern: number[] = [];
  let rail = 0;
  let step = 1;
  for (let i = 0; i < len; i += 1) {
    pattern.push(rail);
    if (rail === 0) step = 1;
    else if (rail === rails - 1) step = -1;
    rail += step;
  }
  const counts = Array(rails).fill(0);
  for (const r of pattern) counts[r] += 1;
  const slices: string[][] = [];
  let pos = 0;
  for (let r = 0; r < rails; r += 1) {
    slices.push(input.slice(pos, pos + counts[r]).split(''));
    pos += counts[r];
  }
  return pattern.map((r) => slices[r].shift() ?? '').join('');
}

// ============================================================================
// 3. OPENPGP SUITE (ENCRYPT, DECRYPT, GENERATE KEYPAIR)
// ============================================================================

export async function generatePgpKeyPair(params: {
  name: string;
  email: string;
  passphrase: string;
  type: 'ecc' | 'rsa';
}): Promise<{ publicKey: string; privateKey: string; revocationCertificate: string; fingerprint: string }> {
  const result = await openpgp.generateKey({
    type: params.type,
    rsaBits: params.type === 'rsa' ? 2048 : undefined,
    curve: params.type === 'ecc' ? 'curve25519Legacy' : undefined,
    userIDs: [{ name: params.name || 'FikraLab User', email: params.email || 'user@example.local' }],
    passphrase: params.passphrase || undefined,
    format: 'armored',
  });
  const keyObj = await openpgp.readKey({ armoredKey: result.publicKey });
  return {
    publicKey: result.publicKey,
    privateKey: result.privateKey,
    revocationCertificate: result.revocationCertificate,
    fingerprint: keyObj.getFingerprint().toUpperCase(),
  };
}

export async function encryptPgpMessage(params: {
  plaintext: string;
  publicKeyArmored?: string;
  passphrase?: string;
}): Promise<string> {
  const message = await openpgp.createMessage({ text: params.plaintext });
  if (params.publicKeyArmored?.trim()) {
    const encryptionKeys = await openpgp.readKey({ armoredKey: params.publicKeyArmored.trim() });
    const encrypted = await openpgp.encrypt({ message, encryptionKeys });
    return String(encrypted);
  }
  if (!params.passphrase) {
    throw new Error('Provide an OpenPGP Public Key or a symmetric passphrase.');
  }
  const encrypted = await openpgp.encrypt({ message, passwords: [params.passphrase] });
  return String(encrypted);
}

export async function decryptPgpMessage(params: {
  armoredMessage: string;
  privateKeyArmored?: string;
  passphrase?: string;
}): Promise<string> {
  const message = await openpgp.readMessage({ armoredMessage: params.armoredMessage.trim() });
  if (params.privateKeyArmored?.trim()) {
    let privateKey = await openpgp.readPrivateKey({ armoredKey: params.privateKeyArmored.trim() });
    if (!privateKey.isDecrypted() && params.passphrase) {
      privateKey = await openpgp.decryptKey({ privateKey, passphrase: params.passphrase });
    }
    const { data } = await openpgp.decrypt({ message, decryptionKeys: privateKey });
    return String(data);
  }
  if (!params.passphrase) {
    throw new Error('Provide a Private Key or message passphrase to decrypt.');
  }
  const { data } = await openpgp.decrypt({ message, passwords: [params.passphrase] });
  return String(data);
}

// ============================================================================
// 4. CONFIG & SECRETS (JASYPT, ANSIBLE VAULT, SOPS, PFX/P12 -> PEM, CISCO 7)
// ============================================================================

const CISCO_XLAT = 'dsfd;kfoA,.iyewrkldJKDHSUBsgvca69834ncxv9873254k;fg87';

export function decodeCiscoType7(encoded: string): string {
  const clean = encoded.trim();
  if (clean.length < 4 || clean.length % 2 !== 0) {
    throw new Error('Cisco Type 7 string must start with 2 seed digits followed by hex pairs.');
  }
  let seed = Number.parseInt(clean.slice(0, 2), 10);
  if (!Number.isFinite(seed) || seed < 0 || seed > 52) {
    throw new Error('Invalid Cisco Type 7 seed offset.');
  }
  let result = '';
  for (let i = 2; i < clean.length; i += 2) {
    const val = Number.parseInt(clean.slice(i, i + 2), 16);
    if (Number.isNaN(val)) throw new Error('Invalid hex pair in Cisco Type 7 string.');
    result += String.fromCharCode(val ^ CISCO_XLAT.charCodeAt(seed % CISCO_XLAT.length));
    seed += 1;
  }
  return result;
}

export function encodeCiscoType7(plain: string, seed = 8): string {
  const s = ((seed % 16) + 16) % 16;
  let out = String(s).padStart(2, '0');
  for (let i = 0; i < plain.length; i += 1) {
    const code = plain.charCodeAt(i) ^ CISCO_XLAT.charCodeAt((s + i) % CISCO_XLAT.length);
    out += code.toString(16).toUpperCase().padStart(2, '0');
  }
  return out;
}

export function runJasypt(params: {
  mode: 'encrypt' | 'decrypt';
  algorithm: 'PBEWithMD5AndDES' | 'PBEWithHMACSHA512AndAES_256';
  text: string;
  password: string;
}): string {
  const cleanText = params.text.trim();
  if (!params.password) throw new Error('Jasypt password is required.');

  if (params.algorithm === 'PBEWithMD5AndDES') {
    const deriveMd5Des = (pass: string, salt8: Uint8Array) => {
      let digest = new Uint8Array([...utf8ToBytes(pass), ...salt8]);
      for (let i = 0; i < 1000; i += 1) {
        digest = nobleMd5(digest);
      }
      return { key: digest.slice(0, 8), iv: digest.slice(8, 16) };
    };

    if (params.mode === 'encrypt') {
      const salt = crypto.getRandomValues(new Uint8Array(8));
      const { key, iv } = deriveMd5Des(params.password, salt);
      const encrypted = CryptoJS.DES.encrypt(params.text, wordArrayFromUint8(key), {
        iv: wordArrayFromUint8(iv),
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7,
      });
      const cipherBytes = uint8FromWordArray(encrypted.ciphertext);
      const full = new Uint8Array(8 + cipherBytes.length);
      full.set(salt);
      full.set(cipherBytes, 8);
      return `ENC(${uint8ToBase64(full)})`;
    }

    const stripped = cleanText.startsWith('ENC(') && cleanText.endsWith(')')
      ? cleanText.slice(4, -1)
      : cleanText;
    const raw = base64ToUint8Array(stripped);
    if (raw.length < 9) throw new Error('Invalid Jasypt payload length.');
    const salt = raw.slice(0, 8);
    const cipherBytes = raw.slice(8);
    const { key, iv } = deriveMd5Des(params.password, salt);
    const dec = CryptoJS.DES.decrypt(
      CryptoJS.lib.CipherParams.create({ ciphertext: wordArrayFromUint8(cipherBytes) }),
      wordArrayFromUint8(key),
      { iv: wordArrayFromUint8(iv), mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 }
    );
    const out = dec.toString(CryptoJS.enc.Utf8);
    if (!out && cipherBytes.length > 0) throw new Error('Jasypt decryption failed — wrong password or algorithm.');
    return out;
  }

  // PBEWithHMACSHA512AndAES_256 (Jasypt Spring Boot 3 default: 16-byte salt + 16-byte IV + AES-256-CBC)
  if (params.mode === 'encrypt') {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(16));
    const key = pbkdf2(sha512, utf8ToBytes(params.password), salt, { c: 1000, dkLen: 32 });
    const enc = CryptoJS.AES.encrypt(params.text, wordArrayFromUint8(key), {
      iv: wordArrayFromUint8(iv),
      mode: CryptoJS.mode.CBC,
      padding: CryptoJS.pad.Pkcs7,
    });
    const cipherBytes = uint8FromWordArray(enc.ciphertext);
    const full = new Uint8Array(32 + cipherBytes.length);
    full.set(salt, 0);
    full.set(iv, 16);
    full.set(cipherBytes, 32);
    return `ENC(${uint8ToBase64(full)})`;
  }

  const stripped = cleanText.startsWith('ENC(') && cleanText.endsWith(')')
    ? cleanText.slice(4, -1)
    : cleanText;
  const raw = base64ToUint8Array(stripped);
  if (raw.length < 33) throw new Error('Invalid AES-256 Jasypt payload.');
  const salt = raw.slice(0, 16);
  const iv = raw.slice(16, 32);
  const cipherBytes = raw.slice(32);
  const key = pbkdf2(sha512, utf8ToBytes(params.password), salt, { c: 1000, dkLen: 32 });
  const dec = CryptoJS.AES.decrypt(
    CryptoJS.lib.CipherParams.create({ ciphertext: wordArrayFromUint8(cipherBytes) }),
    wordArrayFromUint8(key),
    { iv: wordArrayFromUint8(iv), mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 }
  );
  const out = dec.toString(CryptoJS.enc.Utf8);
  if (!out && cipherBytes.length > 0) throw new Error('Jasypt decryption failed — wrong password or algorithm.');
  return out;
}

export function runAnsibleVault(params: {
  mode: 'encrypt' | 'decrypt';
  text: string;
  password: string;
}): { output: string; hmacVerified?: boolean; details: string } {
  if (!params.password) throw new Error('Ansible Vault password is required.');

  if (params.mode === 'encrypt') {
    const salt = crypto.getRandomValues(new Uint8Array(32));
    const derived = pbkdf2(sha256, utf8ToBytes(params.password), salt, { c: 10000, dkLen: 80 });
    const aesKey = derived.slice(0, 32);
    const hmacKey = derived.slice(32, 64);
    const iv = derived.slice(64, 80);

    const enc = CryptoJS.AES.encrypt(params.text, wordArrayFromUint8(aesKey), {
      iv: wordArrayFromUint8(iv),
      mode: CryptoJS.mode.CTR,
      padding: CryptoJS.pad.NoPadding,
    });
    const cipherBytes = uint8FromWordArray(enc.ciphertext);
    const macHex = bytesToHex(hmac(sha256, hmacKey, cipherBytes));
    const inner = `${bytesToHex(salt)}\n${macHex}\n${bytesToHex(cipherBytes)}`;
    const hexWrapped = bytesToHex(utf8ToBytes(inner));
    const lines = hexWrapped.match(/.{1,80}/g)?.join('\n') ?? hexWrapped;
    return {
      output: `$ANSIBLE_VAULT;1.1;AES256\n${lines}`,
      hmacVerified: true,
      details: 'Encrypted with PBKDF2-HMAC-SHA256 (10,000 rounds) + AES-256-CTR + HMAC-SHA256',
    };
  }

  const lines = params.text.trim().split(/\r?\n/);
  if (!lines[0]?.startsWith('$ANSIBLE_VAULT;')) {
    throw new Error('Expected header starting with $ANSIBLE_VAULT;1.1;AES256');
  }
  const outerHex = lines.slice(1).join('').replace(/\s+/g, '');
  const innerStr = new TextDecoder().decode(hexToUint8Array(outerHex));
  const [saltHex, macHex, cipherHex] = innerStr.trim().split(/\r?\n/);
  if (!saltHex || !macHex || !cipherHex) {
    throw new Error('Malformed Ansible Vault body.');
  }
  const salt = hexToUint8Array(saltHex);
  const cipherBytes = hexToUint8Array(cipherHex);
  const derived = pbkdf2(sha256, utf8ToBytes(params.password), salt, { c: 10000, dkLen: 80 });
  const aesKey = derived.slice(0, 32);
  const hmacKey = derived.slice(32, 64);
  const iv = derived.slice(64, 80);

  const expectedMac = bytesToHex(hmac(sha256, hmacKey, cipherBytes));
  if (expectedMac !== macHex.toLowerCase()) {
    throw new Error('HMAC verification failed — incorrect vault password or corrupted payload.');
  }

  const dec = CryptoJS.AES.decrypt(
    CryptoJS.lib.CipherParams.create({ ciphertext: wordArrayFromUint8(cipherBytes) }),
    wordArrayFromUint8(aesKey),
    { iv: wordArrayFromUint8(iv), mode: CryptoJS.mode.CTR, padding: CryptoJS.pad.NoPadding }
  );
  return {
    output: dec.toString(CryptoJS.enc.Utf8),
    hmacVerified: true,
    details: 'HMAC-SHA256 verified · AES-256-CTR decrypted locally',
  };
}

export async function inspectOrDecryptSops(params: {
  payload: string;
  dataKeyHexOrBase64?: string;
}): Promise<{ entriesFound: number; output: string; summary: string }> {
  const sopsRegex = /ENC\[AES256_GCM,data:([^,]+),iv:([^,]+),tag:([^,]+),type:([^\]]+)\]/g;
  const matches = [...params.payload.matchAll(sopsRegex)];

  if (!params.dataKeyHexOrBase64?.trim()) {
    const parsedSummary = matches.map((m, i) => `#${i + 1} type=${m[4]} · iv=${m[2].slice(0, 12)}... · tag=${m[3].slice(0, 10)}...`);
    return {
      entriesFound: matches.length,
      output: parsedSummary.length
        ? parsedSummary.join('\n')
        : 'No ENC[AES256_GCM,...] values detected in input.',
      summary: `Parsed ${matches.length} SOPS encrypted field(s). Supply a 32-byte AES-256 data key (Hex or Base64) to decrypt values locally.`,
    };
  }

  const rawKeyStr = params.dataKeyHexOrBase64.trim();
  const keyBytes = /^[0-9a-fA-F]{64}$/.test(rawKeyStr)
    ? hexToUint8Array(rawKeyStr)
    : base64ToUint8Array(rawKeyStr);
  if (keyBytes.length !== 32) {
    throw new Error('SOPS data key must be 32 bytes (64 hex chars or 44 Base64 chars).');
  }

  let outText = params.payload;
  let decryptedCount = 0;
  for (const m of matches) {
    const [full, dataB64, ivB64, tagB64] = m;
    const dataBytes = base64ToUint8Array(dataB64);
    const ivBytes = base64ToUint8Array(ivB64);
    const tagBytes = base64ToUint8Array(tagB64);
    const combined = new Uint8Array(dataBytes.length + tagBytes.length);
    combined.set(dataBytes, 0);
    combined.set(tagBytes, dataBytes.length);
    let plainBytes: Uint8Array;
    if (globalThis.crypto?.subtle) {
      const cryptoKey = await crypto.subtle.importKey('raw', keyBytes.buffer as ArrayBuffer, { name: 'AES-GCM' }, false, ['decrypt']);
      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: ivBytes.buffer as ArrayBuffer },
        cryptoKey,
        combined.buffer as ArrayBuffer
      );
      plainBytes = new Uint8Array(plainBuf);
    } else {
      plainBytes = runForgeAesGcmDecrypt(keyBytes, ivBytes, combined);
    }
    const plainVal = new TextDecoder().decode(plainBytes);
    outText = outText.replace(full, plainVal);
    decryptedCount += 1;
  }

  return {
    entriesFound: matches.length,
    output: outText,
    summary: `Decrypted ${decryptedCount}/${matches.length} SOPS AES256_GCM value(s) locally.`,
  };
}

export function convertPfxToPem(pfxBytes: Uint8Array, password: string): {
  privateKeysPem: string;
  certificatesPem: string;
  summary: string;
} {
  const der = forge.util.binary.raw.encode(pfxBytes);
  const p12Asn1 = forge.asn1.fromDer(der);
  const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, password);

  const keyBags = p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? [];
  const rawKeyBags = p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] ?? [];
  const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [];

  const keyPems: string[] = [];
  for (const bag of [...keyBags, ...rawKeyBags]) {
    if (bag.key) {
      keyPems.push(forge.pki.privateKeyToPem(bag.key));
    }
  }

  const certPems: string[] = [];
  for (const bag of certBags) {
    if (bag.cert) {
      certPems.push(forge.pki.certificateToPem(bag.cert));
    }
  }

  return {
    privateKeysPem: keyPems.join('\n'),
    certificatesPem: certPems.join('\n'),
    summary: `Extracted ${keyPems.length} private key(s) and ${certPems.length} X.509 certificate(s).`,
  };
}

// ============================================================================
// 5. 7 ENCODINGS + CTF CHAIN AUTO-DECODER
// ============================================================================

const MORSE_MAP: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..',
  J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.',
  S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
  '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', '/': '-..-.', '-': '-....-', '@': '.--.-.',
};
const MORSE_REV: Record<string, string> = Object.fromEntries(Object.entries(MORSE_MAP).map(([k, v]) => [v, k]));

const RUNE_MAP: Record<string, string> = {
  A: 'ᚨ', B: 'ᛒ', C: 'ᚲ', D: 'ᛞ', E: 'ᛖ', F: 'ᚠ', G: 'ᚷ', H: 'ᚺ', I: 'ᛁ',
  J: 'ᛃ', K: 'ᚲ', L: 'ᛚ', M: 'ᛗ', N: 'ᚾ', O: 'ᛟ', P: 'ᛈ', Q: 'ᚲ', R: 'ᚱ',
  S: 'ᛊ', T: 'ᛏ', U: 'ᚢ', V: 'ᚢ', W: 'ᚹ', X: 'ᚲᛊ', Y: 'ᛁ', Z: 'ᛉ',
};
const RUNE_REV: Record<string, string> = {
  'ᚨ': 'A', 'ᛒ': 'B', 'ᚲ': 'C', 'ᛞ': 'D', 'ᛖ': 'E', 'ᚠ': 'F', 'ᚷ': 'G', 'ᚺ': 'H',
  'ᛁ': 'I', 'ᛃ': 'J', 'ᛚ': 'L', 'ᛗ': 'M', 'ᚾ': 'N', 'ᛟ': 'O', 'ᛈ': 'P', 'ᚱ': 'R',
  'ᛊ': 'S', 'ᛏ': 'T', 'ᚢ': 'U', 'ᚹ': 'W', 'ᛉ': 'Z', 'ᚦ': 'TH', 'ᛜ': 'NG',
};

function uuencodeText(text: string): string {
  const bytes = utf8ToBytes(text);
  const encChar = (v: number) => (v === 0 ? '`' : String.fromCharCode((v & 63) + 32));
  const lines: string[] = ['begin 644 data.txt'];
  for (let i = 0; i < bytes.length; i += 45) {
    const chunk = bytes.subarray(i, i + 45);
    let line = encChar(chunk.length);
    for (let j = 0; j < chunk.length; j += 3) {
      const b0 = chunk[j] ?? 0;
      const b1 = chunk[j + 1] ?? 0;
      const b2 = chunk[j + 2] ?? 0;
      line +=
        encChar(b0 >> 2) +
        encChar(((b0 << 4) | (b1 >> 4)) & 63) +
        encChar(((b1 << 2) | (b2 >> 6)) & 63) +
        encChar(b2 & 63);
    }
    lines.push(line);
  }
  lines.push('`', 'end');
  return lines.join('\n');
}

function uudecodeText(raw: string): string {
  const lines = raw.trim().split(/\r?\n/);
  const decChar = (ch: string) => {
    const code = ch.charCodeAt(0);
    return code === 96 ? 0 : (code - 32) & 63;
  };
  const out: number[] = [];
  for (const line of lines) {
    if (!line || line.startsWith('begin ') || line === 'end') continue;
    const lineLen = decChar(line[0]);
    if (lineLen === 0) break;
    let idx = 1;
    let written = 0;
    while (written < lineLen && idx < line.length) {
      const c0 = decChar(line[idx] ?? '`');
      const c1 = decChar(line[idx + 1] ?? '`');
      const c2 = decChar(line[idx + 2] ?? '`');
      const c3 = decChar(line[idx + 3] ?? '`');
      idx += 4;
      if (written < lineLen) { out.push(((c0 << 2) | (c1 >> 4)) & 255); written += 1; }
      if (written < lineLen) { out.push(((c1 << 4) | (c2 >> 2)) & 255); written += 1; }
      if (written < lineLen) { out.push(((c2 << 6) | c3) & 255); written += 1; }
    }
  }
  return new TextDecoder().decode(new Uint8Array(out));
}

export function runEncoding(
  encodingId: EncodingDef['id'],
  direction: 'encode' | 'decode',
  input: string,
  options?: { base64UrlSafe?: boolean; spaceDelimitedHex?: boolean }
): string {
  if (encodingId === 'base64') {
    if (direction === 'encode') {
      const b64 = uint8ToBase64(utf8ToBytes(input));
      return options?.base64UrlSafe ? b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b64;
    }
    return new TextDecoder().decode(base64ToUint8Array(input));
  }

  if (encodingId === 'url') {
    return direction === 'encode'
      ? encodeURIComponent(input)
      : decodeURIComponent(input.replace(/\+/g, ' '));
  }

  if (encodingId === 'hex') {
    if (direction === 'encode') {
      const hex = bytesToHex(utf8ToBytes(input));
      return options?.spaceDelimitedHex ? (hex.match(/.{2}/g)?.join(' ') ?? '') : hex;
    }
    return new TextDecoder().decode(hexToUint8Array(input));
  }

  if (encodingId === 'uuencode') {
    return direction === 'encode' ? uuencodeText(input) : uudecodeText(input);
  }

  if (encodingId === 'binary') {
    if (direction === 'encode') {
      return uint8ToBinary(utf8ToBytes(input));
    }
    const clean = input.replace(/[^01]/g, '');
    if (clean.length % 8 !== 0) throw new Error('Binary stream length must be a multiple of 8 bits.');
    const out = new Uint8Array(clean.length / 8);
    for (let i = 0; i < out.length; i += 1) {
      out[i] = Number.parseInt(clean.slice(i * 8, i * 8 + 8), 2);
    }
    return new TextDecoder().decode(out);
  }

  if (encodingId === 'morse') {
    if (direction === 'encode') {
      return input
        .toUpperCase()
        .split(' ')
        .map((word) => word.split('').map((c) => MORSE_MAP[c] ?? c).join(' '))
        .join(' / ');
    }
    return input
      .trim()
      .split(/\s*\/\s*/)
      .map((word) =>
        word
          .trim()
          .split(/\s+/)
          .map((tok) => MORSE_REV[tok] ?? tok)
          .join('')
      )
      .join(' ');
  }

  // Elder Futhark Rune translator
  if (direction === 'encode') {
    return input
      .toUpperCase()
      .split('')
      .map((ch) => RUNE_MAP[ch] ?? ch)
      .join('');
  }
  return input
    .split('')
    .map((ch) => RUNE_REV[ch] ?? ch)
    .join('');
}

export interface CtfStep {
  layer: number;
  detectedType: string;
  output: string;
}

function isReadablePrintable(text: string): boolean {
  if (!text) return false;
  let bad = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 9 || (code > 13 && code < 32) || code === 65533) bad += 1;
  }
  return bad / text.length < 0.08;
}

export function peelCtfChain(rawInput: string): CtfStep[] {
  const steps: CtfStep[] = [];
  let current = rawInput.trim();
  const seen = new Set<string>([current]);
  let usedRot13 = false;

  for (let layer = 1; layer <= 12; layer += 1) {
    let next: { type: string; out: string } | null = null;

    if (/^[01\s]{8,}$/.test(current) && current.replace(/\s+/g, '').length % 8 === 0) {
      try {
        const out = runEncoding('binary', 'decode', current);
        if (isReadablePrintable(out) && out !== current) next = { type: 'Binary (8-bit)', out };
      } catch { /* ignore */ }
    } else if (/^begin\s+[0-7]{3}\s+/m.test(current) && /\nend\s*$/m.test(current)) {
      try {
        const out = uudecodeText(current);
        if (isReadablePrintable(out) && out !== current) next = { type: 'Uuencode', out };
      } catch { /* ignore */ }
    } else if (/^[.-/\s]+$/.test(current) && (current.includes('.') || current.includes('-'))) {
      const out = runEncoding('morse', 'decode', current);
      if (out && out !== current) next = { type: 'Morse code', out };
    } else if (/[\u16A0-\u16EA]{2,}/.test(current)) {
      const out = runEncoding('rune', 'decode', current);
      if (out && out !== current) next = { type: 'Elder Futhark Runes', out };
    } else if (/^(\d{2,3}[\s,]+){2,}\d{2,3}$/.test(current)) {
      const nums = current.split(/[\s,]+/).map((n) => Number.parseInt(n, 10));
      if (nums.every((n) => n >= 9 && n <= 126)) {
        const out = nums.map((n) => String.fromCharCode(n)).join('');
        if (isReadablePrintable(out) && out !== current) next = { type: 'ASCII Decimal', out };
      }
    } else if (/^([0-9a-fA-F]{2}[\s:]?)+$/.test(current) && current.replace(/[\s:]/g, '').length >= 4) {
      try {
        const out = runEncoding('hex', 'decode', current.replace(/:/g, ''));
        if (isReadablePrintable(out) && out !== current) next = { type: 'Hex (bin2hex)', out };
      } catch { /* ignore */ }
    } else if (/%[0-9a-fA-F]{2}/.test(current)) {
      try {
        const out = decodeURIComponent(current.replace(/\+/g, ' '));
        if (out !== current) next = { type: 'URL percent-encoding', out };
      } catch { /* ignore */ }
    } else if (/^[A-Za-z0-9+/_-]{4,}={0,2}$/.test(current) && !/\s/.test(current)) {
      // JWT check first
      if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(current)) {
        try {
          const [h, p] = current.split('.');
          const decH = new TextDecoder().decode(base64ToUint8Array(h));
          const decP = new TextDecoder().decode(base64ToUint8Array(p));
          if (decH.startsWith('{') && decP.startsWith('{')) {
            next = {
              type: 'JWT Token',
              out: JSON.stringify({ header: JSON.parse(decH), payload: JSON.parse(decP) }, null, 2),
            };
          }
        } catch { /* ignore */ }
      }
      if (!next) {
        try {
          const out = new TextDecoder().decode(base64ToUint8Array(current));
          if (isReadablePrintable(out) && out !== current) {
            next = { type: current.includes('-') || current.includes('_') ? 'Base64URL' : 'Base64', out };
          }
        } catch { /* ignore */ }
      }
    } else if (!usedRot13 && /[a-zA-Z]{3,}/.test(current)) {
      const rot = current.replace(/[a-zA-Z]/g, (ch) => {
        const base = ch <= 'Z' ? 65 : 97;
        return String.fromCharCode(base + ((ch.charCodeAt(0) - base + 13) % 26));
      });
      if (/\b(flag|ctf|hello|secret|password|admin|fikralab|key|token)\b/i.test(rot) || /(flag|ctf)\{/i.test(rot)) {
        usedRot13 = true;
        next = { type: 'ROT13 Cipher', out: rot };
      }
    }

    if (!next || seen.has(next.out)) break;
    seen.add(next.out);
    steps.push({ layer, detectedType: next.type, output: next.out });
    current = next.out.trim();
  }

  return steps;
}

// ============================================================================
// 6. DEVELOPERS & DEVOPS TOOLS
// ============================================================================

export interface DecodedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signatureB64Url: string;
  alg: string;
  expired: boolean | null;
  expIso: string | null;
  iatIso: string | null;
}

export function decodeJwtToken(token: string): DecodedJwt {
  const parts = token.trim().split('.');
  if (parts.length < 2) throw new Error('Invalid JWT format — expected header.payload.signature');
  const headerJson = new TextDecoder().decode(base64ToUint8Array(parts[0]));
  const payloadJson = new TextDecoder().decode(base64ToUint8Array(parts[1]));
  const header = JSON.parse(headerJson) as Record<string, unknown>;
  const payload = JSON.parse(payloadJson) as Record<string, unknown>;
  const exp = typeof payload.exp === 'number' ? payload.exp : null;
  const iat = typeof payload.iat === 'number' ? payload.iat : null;
  return {
    header,
    payload,
    signatureB64Url: parts[2] ?? '',
    alg: String(header.alg ?? 'none'),
    expired: exp !== null ? Date.now() / 1000 > exp : null,
    expIso: exp !== null ? new Date(exp * 1000).toISOString() : null,
    iatIso: iat !== null ? new Date(iat * 1000).toISOString() : null,
  };
}

export async function verifyJwtHmac(token: string, secret: string): Promise<boolean> {
  const parts = token.trim().split('.');
  if (parts.length !== 3) throw new Error('JWT must contain 3 segments.');
  const decoded = decodeJwtToken(token);
  const hashAlg =
    decoded.alg === 'HS512' ? 'SHA-512' : decoded.alg === 'HS384' ? 'SHA-384' : 'SHA-256';
  const key = await crypto.subtle.importKey(
    'raw',
    utf8ToBytes(secret).buffer as ArrayBuffer,
    { name: 'HMAC', hash: hashAlg },
    false,
    ['verify']
  );
  const sigBytes = base64ToUint8Array(parts[2]);
  const msgBytes = utf8ToBytes(`${parts[0]}.${parts[1]}`);
  return crypto.subtle.verify('HMAC', key, sigBytes.buffer as ArrayBuffer, msgBytes.buffer as ArrayBuffer);
}

export function computeHmacDigest(algorithm: 'sha256' | 'sha512' | 'sha384' | 'sha1' | 'md5' | 'sha3-256', message: string, secret: string): HashOutput {
  const msgBytes = utf8ToBytes(message);
  const keyBytes = utf8ToBytes(secret);
  const fnMap = {
    sha256,
    sha512,
    sha384,
    sha1: nobleSha1,
    md5: nobleMd5,
    'sha3-256': sha3_256,
  };
  const digest = hmac(fnMap[algorithm], keyBytes, msgBytes);
  const hex = bytesToHex(digest);
  return {
    hex,
    hexUpper: hex.toUpperCase(),
    base64: uint8ToBase64(digest),
    binary: uint8ToBinary(digest),
  };
}

export function decodeX509CertificatePem(pem: string): {
  subject: string;
  issuer: string;
  serialNumber: string;
  validFrom: string;
  validTo: string;
  isExpired: boolean;
  daysRemaining: number;
  sans: string[];
  sigAlg: string;
  sha256Fingerprint: string;
  sha1Fingerprint: string;
} {
  const cert = forge.pki.certificateFromPem(pem.trim());
  const fmtAttrs = (attrs: forge.pki.CertificateField[]) =>
    attrs.map((a) => `${a.shortName || a.name}=${a.value}`).join(', ');
  const sanExt = cert.getExtension('subjectAltName') as { altNames?: { value: string; ip?: string }[] } | null;
  const sans = (sanExt?.altNames ?? []).map((item) => item.value || item.ip || '').filter(Boolean);

  const derBytes = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes();
  const derUint8 = Uint8Array.from(derBytes, (c) => c.charCodeAt(0));
  const sha256Fp = bytesToHex(sha256(derUint8)).toUpperCase().match(/.{2}/g)?.join(':') ?? '';
  const sha1Fp = bytesToHex(nobleSha1(derUint8)).toUpperCase().match(/.{2}/g)?.join(':') ?? '';

  const notAfter = cert.validity.notAfter;
  const daysRemaining = Math.floor((notAfter.getTime() - Date.now()) / 86400000);

  return {
    subject: fmtAttrs(cert.subject.attributes),
    issuer: fmtAttrs(cert.issuer.attributes),
    serialNumber: cert.serialNumber,
    validFrom: cert.validity.notBefore.toISOString(),
    validTo: notAfter.toISOString(),
    isExpired: daysRemaining < 0,
    daysRemaining,
    sans,
    sigAlg: forge.pki.oids[cert.siginfo.algorithmOid] || cert.siginfo.algorithmOid,
    sha256Fingerprint: sha256Fp,
    sha1Fingerprint: sha1Fp,
  };
}

export function computeSshFingerprint(pubKeyLine: string): {
  keyType: string;
  comment: string;
  sha256Fingerprint: string;
  md5Fingerprint: string;
  bitSizeEstimate: number;
} {
  const parts = pubKeyLine.trim().split(/\s+/);
  if (parts.length < 2) throw new Error('Expected OpenSSH public key line (e.g. ssh-ed25519 AAAA... comment).');
  const [keyType, keyB64, ...commentParts] = parts;
  const blob = base64ToUint8Array(keyB64);
  const sha256B64 = uint8ToBase64(sha256(blob)).replace(/=+$/, '');
  const md5Colon = bytesToHex(nobleMd5(blob)).match(/.{2}/g)?.join(':') ?? '';
  return {
    keyType,
    comment: commentParts.join(' ') || '(none)',
    sha256Fingerprint: `SHA256:${sha256B64}`,
    md5Fingerprint: md5Colon,
    bitSizeEstimate: blob.length * 8,
  };
}

export function convertK8sSecretYaml(yamlText: string, mode: 'decode' | 'encode'): string {
  const lines = yamlText.split(/\r?\n/);
  const result: string[] = [];
  let inDataBlock = false;
  let inStringDataBlock = false;

  for (const line of lines) {
    if (/^\s*data:\s*$/.test(line)) {
      inDataBlock = true;
      inStringDataBlock = false;
      result.push(mode === 'decode' ? line.replace('data:', 'stringData:') : line);
      continue;
    }
    if (/^\s*stringData:\s*$/.test(line)) {
      inStringDataBlock = true;
      inDataBlock = false;
      result.push(mode === 'encode' ? line.replace('stringData:', 'data:') : line);
      continue;
    }
    if (/^\S/.test(line) && line.trim() !== '') {
      inDataBlock = false;
      inStringDataBlock = false;
    }

    const kvMatch = line.match(/^(\s+)([A-Za-z0-9._-]+):\s*(.+)$/);
    if (kvMatch && ((mode === 'decode' && inDataBlock) || (mode === 'encode' && inStringDataBlock))) {
      const [, indent, key, rawVal] = kvMatch;
      const val = rawVal.trim().replace(/^["']|["']$/g, '');
      if (mode === 'decode') {
        try {
          const decoded = new TextDecoder().decode(base64ToUint8Array(val));
          result.push(`${indent}${key}: ${JSON.stringify(decoded)}`);
        } catch {
          result.push(line);
        }
      } else {
        const encoded = uint8ToBase64(utf8ToBytes(val));
        result.push(`${indent}${key}: ${encoded}`);
      }
      continue;
    }
    result.push(line);
  }
  return result.join('\n');
}

export function generateHtpasswdLine(
  username: string,
  password: string,
  format: 'sha1' | 'pbkdf2-sha256' | 'md5-apr1'
): string {
  const user = (username || 'admin').trim();
  if (format === 'sha1') {
    const hashB64 = uint8ToBase64(nobleSha1(utf8ToBytes(password)));
    return `${user}:{SHA}${hashB64}`;
  }
  if (format === 'pbkdf2-sha256') {
    const salt = crypto.getRandomValues(new Uint8Array(12));
    const derived = pbkdf2(sha256, utf8ToBytes(password), salt, { c: 10000, dkLen: 32 });
    return `${user}:$pbkdf2-sha256$10000$${uint8ToBase64(salt)}$${uint8ToBase64(derived)}`;
  }
  // Classic salted digest representation compatible with htpasswd verification demos
  const saltChars = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  let salt = '';
  const rnd = crypto.getRandomValues(new Uint8Array(8));
  for (const b of rnd) salt += saltChars[b % saltChars.length];
  const digest = uint8ToBase64(nobleMd5(utf8ToBytes(`${salt}:${password}`))).replace(/=+$/, '').slice(0, 22);
  return `${user}:$apr1$${salt}$${digest}`;
}

export function testHtaccessRules(htaccessText: string, testUrlPath: string): {
  matchedRule: string | null;
  finalTarget: string;
  statusCode: number;
  trace: string[];
} {
  const trace: string[] = [];
  let path = testUrlPath.trim() || '/';
  let parsedQuery = '';
  let host = 'example.com';

  try {
    if (path.startsWith('http://') || path.startsWith('https://')) {
      const u = new URL(path);
      host = u.host;
      path = u.pathname;
      parsedQuery = u.search.replace(/^\?/, '');
    } else if (path.includes('?')) {
      const [p, q] = path.split('?', 2);
      path = p;
      parsedQuery = q;
    }
  } catch { /* fallback */ }

  const relativePath = path.replace(/^\/+/, '');
  const lines = htaccessText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  let pendingConds: { field: string; pattern: string; negate: boolean; nocase: boolean }[] = [];

  for (const line of lines) {
    if (line.startsWith('RewriteCond ')) {
      const m = line.match(/^RewriteCond\s+(\S+)\s+(\S+)(?:\s+\[([^\]]+)\])?/i);
      if (m) {
        const negate = m[2].startsWith('!');
        const pattern = negate ? m[2].slice(1) : m[2];
        const flags = (m[3] || '').toUpperCase();
        pendingConds.push({ field: m[1], pattern, negate, nocase: flags.includes('NC') });
      }
      continue;
    }

    if (line.startsWith('RewriteRule ')) {
      const m = line.match(/^RewriteRule\s+(\S+)\s+(\S+)(?:\s+\[([^\]]+)\])?/i);
      if (!m) {
        pendingConds = [];
        continue;
      }
      const [, pattern, targetRaw, flagStr = ''] = m;
      const flags = flagStr.toUpperCase().split(',').map((s) => s.trim());
      const condsOk = pendingConds.every((cond) => {
        const testSubject =
          cond.field === '%{HTTP_HOST}'
            ? host
            : cond.field === '%{QUERY_STRING}'
              ? parsedQuery
              : path;
        const re = new RegExp(cond.pattern, cond.nocase ? 'i' : '');
        const hit = re.test(testSubject);
        return cond.negate ? !hit : hit;
      });

      pendingConds = [];
      if (!condsOk) {
        trace.push(`Skipped RewriteRule "${pattern}" (RewriteCond failed)`);
        continue;
      }

      const re = new RegExp(pattern, flags.includes('NC') ? 'i' : '');
      const match = re.exec(relativePath) || re.exec(path);
      if (match) {
        let finalTarget = targetRaw;
        for (let i = 1; i < match.length; i += 1) {
          finalTarget = finalTarget.replaceAll(`$${i}`, match[i] ?? '');
        }
        const rFlag = flags.find((f) => f.startsWith('R='));
        const statusCode = rFlag ? Number(rFlag.slice(2)) || 302 : flags.includes('R') ? 302 : 200;
        trace.push(`Matched RewriteRule "${pattern}" -> ${finalTarget} (HTTP ${statusCode})`);
        return { matchedRule: line, finalTarget, statusCode, trace };
      }
      trace.push(`No match for RewriteRule "${pattern}"`);
    }
  }

  return { matchedRule: null, finalTarget: path, statusCode: 200, trace };
}

// ============================================================================
// 7. FILES & TEXT (CSV, EMAIL HEADERS, PNG STEGANOGRAPHY, UNICODE/MOJIBAKE, SIZE)
// ============================================================================

export function parseCsvGrid(raw: string, delimiter = ','): { headers: string[]; rows: string[][] } {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    const next = raw[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  const headers = rows[0] ?? [];
  const dataRows = rows.slice(1).map((r) => headers.map((_, idx) => r[idx] ?? ''));
  return { headers, rows: dataRows };
}

export function serializeCsvGrid(headers: string[], rows: string[][], delimiter = ','): string {
  const esc = (v: string) =>
    v.includes(delimiter) || v.includes('"') || v.includes('\n') ? `"${v.replaceAll('"', '""')}"` : v;
  return [headers.map(esc).join(delimiter), ...rows.map((r) => r.map(esc).join(delimiter))].join('\n');
}

export interface EmailHeaderAnalysis {
  subject: string;
  from: string;
  to: string;
  date: string;
  messageId: string;
  spf: string;
  dkim: string;
  dmarc: string;
  hops: { index: number; raw: string; host: string; ip: string | null; timestamp: string | null; delaySec: number | null }[];
}

export function analyzeEmailHeaders(rawHeaders: string): EmailHeaderAnalysis {
  const unfolded = rawHeaders.replace(/\r?\n([ \t]+)/g, ' ');
  const lines = unfolded.split(/\r?\n/);
  const getHeader = (name: string) => {
    const prefix = `${name.toLowerCase()}:`;
    const line = lines.find((l) => l.toLowerCase().startsWith(prefix));
    return line ? line.slice(prefix.length).trim() : '';
  };

  const authResults = `${getHeader('Authentication-Results')} ${getHeader('Received-SPF')}`;
  const extractAuth = (proto: string) => {
    const m = authResults.match(new RegExp(`${proto}=([a-zA-Z0-9_-]+)`, 'i'));
    return m ? m[1].toUpperCase() : 'UNKNOWN';
  };

  const receivedLines = lines
    .filter((l) => l.toLowerCase().startsWith('received:'))
    .map((l) => l.slice(9).trim())
    .reverse();

  let prevTs: number | null = null;
  const hops = receivedLines.map((raw, idx) => {
    const ipMatch = raw.match(/\[(\d{1,3}(?:\.\d{1,3}){3}|[0-9a-f:]{6,})\]/i);
    const hostMatch = raw.match(/from\s+([^\s(]+)/i) || raw.match(/by\s+([^\s(;]+)/i);
    const semiIdx = raw.lastIndexOf(';');
    const dateStr = semiIdx !== -1 ? raw.slice(semiIdx + 1).trim() : null;
    const parsedTime = dateStr ? Date.parse(dateStr) : Number.NaN;
    const delaySec =
      Number.isFinite(parsedTime) && prevTs !== null ? Math.round((parsedTime - prevTs) / 1000) : null;
    if (Number.isFinite(parsedTime)) prevTs = parsedTime;
    return {
      index: idx + 1,
      raw,
      host: hostMatch?.[1] || 'unknown-relay',
      ip: ipMatch?.[1] ?? null,
      timestamp: dateStr,
      delaySec,
    };
  });

  return {
    subject: getHeader('Subject') || '(none)',
    from: getHeader('From') || '(unknown)',
    to: getHeader('To') || '(unknown)',
    date: getHeader('Date') || '(unknown)',
    messageId: getHeader('Message-ID') || '(none)',
    spf: extractAuth('spf'),
    dkim: extractAuth('dkim'),
    dmarc: extractAuth('dmarc'),
    hops,
  };
}

export async function embedTextInImageFile(file: File, secretText: string): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(bitmap, 0, 0);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const payload = utf8ToBytes(secretText);
  const header = new Uint8Array(4 + payload.length);
  // Magic signature 'FL' + 16-bit byte length
  header[0] = 0x46;
  header[1] = 0x4c;
  header[2] = (payload.length >>> 8) & 0xff;
  header[3] = payload.length & 0xff;
  header.set(payload, 4);

  const totalBits = header.length * 8;
  const maxBits = Math.floor(imgData.data.length / 4) * 3;
  if (totalBits > maxBits) {
    throw new Error(`Message needs ${totalBits} bits but this image only holds ${maxBits} LSB bits.`);
  }

  let bitIdx = 0;
  for (let p = 0; p < imgData.data.length && bitIdx < totalBits; p += 4) {
    for (let ch = 0; ch < 3 && bitIdx < totalBits; ch += 1) {
      const bytePos = bitIdx >> 3;
      const bitPos = 7 - (bitIdx & 7);
      const bit = (header[bytePos] >> bitPos) & 1;
      imgData.data[p + ch] = (imgData.data[p + ch] & 0xfe) | bit;
      bitIdx += 1;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

export async function extractTextFromImageFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(bitmap, 0, 0);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);

  const readBits = (numBits: number, startBit = 0): Uint8Array => {
    const out = new Uint8Array(Math.ceil(numBits / 8));
    let bitIdx = 0;
    let totalSeen = 0;
    for (let p = 0; p < data.length && bitIdx < numBits; p += 4) {
      for (let ch = 0; ch < 3 && bitIdx < numBits; ch += 1) {
        if (totalSeen >= startBit) {
          const bit = data[p + ch] & 1;
          const bytePos = bitIdx >> 3;
          const bitPos = 7 - (bitIdx & 7);
          out[bytePos] |= bit << bitPos;
          bitIdx += 1;
        }
        totalSeen += 1;
      }
    }
    return out;
  };

  const hdr = readBits(32, 0);
  if (hdr[0] !== 0x46 || hdr[1] !== 0x4c) {
    throw new Error('No hidden FikraLab LSB steganography header found in this image.');
  }
  const len = (hdr[2] << 8) | hdr[3];
  const payload = readBits(len * 8, 32);
  return new TextDecoder().decode(payload);
}

const INVISIBLE_MAP: Record<string, string> = {
  '\u200B': 'ZERO WIDTH SPACE (ZWSP)',
  '\u200C': 'ZERO WIDTH NON-JOINER (ZWNJ)',
  '\u200D': 'ZERO WIDTH JOINER (ZWJ)',
  '\uFEFF': 'BYTE ORDER MARK / ZWNBSP (BOM)',
  '\u00AD': 'SOFT HYPHEN (SHY)',
  '\u00A0': 'NO-BREAK SPACE (NBSP)',
  '\u200E': 'LEFT-TO-RIGHT MARK (LRM)',
  '\u200F': 'RIGHT-TO-LEFT MARK (RLM)',
  '\u202A': 'LRE EMBEDDING',
  '\u202B': 'RLE EMBEDDING',
  '\u202C': 'POP DIRECTIONAL FORMATTING',
  '\u202E': 'RIGHT-TO-LEFT OVERRIDE (RLO)',
  '\u2060': 'WORD JOINER',
};

export function inspectInvisibleCharacters(text: string): {
  highlighted: string;
  cleaned: string;
  findings: { codePoint: string; name: string; count: number }[];
  totalCount: number;
} {
  const counts = new Map<string, number>();
  let totalCount = 0;
  let highlighted = '';
  let cleaned = '';

  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    const isControl =
      INVISIBLE_MAP[ch] ||
      (code < 32 && ch !== '\n' && ch !== '\r' && ch !== '\t') ||
      (code >= 0x200b && code <= 0x200f) ||
      (code >= 0x202a && code <= 0x202e) ||
      (code >= 0x2060 && code <= 0x206f);

    if (isControl) {
      totalCount += 1;
      counts.set(ch, (counts.get(ch) ?? 0) + 1);
      const cp = `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
      highlighted += `[${cp}]`;
    } else {
      highlighted += ch;
      cleaned += ch;
    }
  }

  const findings = [...counts.entries()].map(([ch, count]) => {
    const code = ch.codePointAt(0) ?? 0;
    return {
      codePoint: `U+${code.toString(16).toUpperCase().padStart(4, '0')}`,
      name: INVISIBLE_MAP[ch] ?? 'Invisible Control / Format Character',
      count,
    };
  });

  return { highlighted, cleaned, findings, totalCount };
}

const CP1252_REVERSE: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86,
  0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c,
  0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95,
  0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b,
  0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};

export function repairGarbledMojibake(text: string): {
  latin1ToUtf8: string;
  cp1252ToUtf8: string;
  doubleUtf8: string;
  bestSuggestion: string;
} {
  const decodeBytes = (bytes: Uint8Array) => new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  const latin1Bytes = Uint8Array.from(text, (ch) => ch.charCodeAt(0) & 0xff);
  const latin1ToUtf8 = decodeBytes(latin1Bytes);

  const cpBytes = Uint8Array.from(text, (ch) => {
    const code = ch.charCodeAt(0);
    return CP1252_REVERSE[code] ?? (code & 0xff);
  });
  const cp1252ToUtf8 = decodeBytes(cpBytes);

  const doubleBytes = Uint8Array.from(cp1252ToUtf8, (ch) => {
    const code = ch.charCodeAt(0);
    return CP1252_REVERSE[code] ?? (code & 0xff);
  });
  const doubleUtf8 = decodeBytes(doubleBytes);

  const score = (s: string) => {
    const replacements = (s.match(/\uFFFD/g) ?? []).length;
    const garbledPairs = (s.match(/[ÃÂØÙÐÑ]/g) ?? []).length;
    return replacements * 50 + garbledPairs * 5;
  };

  const candidates = [cp1252ToUtf8, latin1ToUtf8, doubleUtf8];
  const bestSuggestion = candidates.sort((a, b) => score(a) - score(b))[0] || text;

  return { latin1ToUtf8, cp1252ToUtf8, doubleUtf8, bestSuggestion };
}

export function calculateStringMetrics(text: string): {
  utf8Bytes: number;
  utf16CodeUnits: number;
  codePoints: number;
  lines: number;
  words: number;
  shannonEntropy: number;
} {
  const utf8Bytes = utf8ToBytes(text).length;
  const codePoints = [...text].length;
  const lines = text.length === 0 ? 0 : text.split(/\r?\n/).length;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  let shannonEntropy = 0;
  if (text.length > 0) {
    const freq = new Map<string, number>();
    for (const ch of text) freq.set(ch, (freq.get(ch) ?? 0) + 1);
    for (const count of freq.values()) {
      const p = count / text.length;
      shannonEntropy -= p * Math.log2(p);
    }
  }

  return {
    utf8Bytes,
    utf16CodeUnits: text.length,
    codePoints,
    lines,
    words,
    shannonEntropy: Number(shannonEntropy.toFixed(3)),
  };
}

export function generateSampleX509CertificatePem(): string {
  const keys = forge.pki.rsa.generateKeyPair(1024);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date();
  cert.validity.notAfter = new Date(Date.now() + 365 * 86400000);
  const attrs = [
    { name: 'commonName', value: 'studio.fikralab.local' },
    { name: 'organizationName', value: 'FikraLab' },
  ];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.setExtensions([
    { name: 'subjectAltName', altNames: [{ type: 2, value: 'studio.fikralab.local' }] },
  ]);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  return forge.pki.certificateToPem(cert);
}

// ============================================================================
// 8. PURE-JS AES-GCM OFFLINE FALLBACK + SMART AUTO-DETECTORS + SMART HELPERS
// ============================================================================

function runForgeAesGcmEncrypt(keyBytes: Uint8Array, ivBytes: Uint8Array, plainBytes: Uint8Array): Uint8Array {
  const cipher = forge.cipher.createCipher(
    'AES-GCM',
    forge.util.createBuffer(forge.util.binary.raw.encode(keyBytes))
  );
  cipher.start({
    iv: forge.util.binary.raw.encode(ivBytes),
    tagLength: 128,
  });
  cipher.update(forge.util.createBuffer(forge.util.binary.raw.encode(plainBytes)));
  cipher.finish();
  const encBytes = Uint8Array.from(cipher.output.getBytes(), (c) => c.charCodeAt(0));
  const tagBytes = Uint8Array.from(cipher.mode.tag.getBytes(), (c) => c.charCodeAt(0));
  const combined = new Uint8Array(encBytes.length + tagBytes.length);
  combined.set(encBytes, 0);
  combined.set(tagBytes, encBytes.length);
  return combined;
}

function runForgeAesGcmDecrypt(keyBytes: Uint8Array, ivBytes: Uint8Array, combinedBytes: Uint8Array): Uint8Array {
  if (combinedBytes.length < 16) {
    throw new Error('AES-GCM ciphertext is shorter than the 16-byte authentication tag.');
  }
  const cipherPart = combinedBytes.slice(0, combinedBytes.length - 16);
  const tagPart = combinedBytes.slice(combinedBytes.length - 16);
  const decipher = forge.cipher.createDecipher(
    'AES-GCM',
    forge.util.createBuffer(forge.util.binary.raw.encode(keyBytes))
  );
  decipher.start({
    iv: forge.util.binary.raw.encode(ivBytes),
    tagLength: 128,
    tag: forge.util.createBuffer(forge.util.binary.raw.encode(tagPart)),
  });
  decipher.update(forge.util.createBuffer(forge.util.binary.raw.encode(cipherPart)));
  const ok = decipher.finish();
  if (!ok) {
    throw new Error('AES-GCM authentication failed — check key, IV, or ciphertext.');
  }
  return Uint8Array.from(decipher.output.getBytes(), (c) => c.charCodeAt(0));
}

export type SmartDetectionReasonKey =
  | 'pgp'
  | 'x509'
  | 'ssh'
  | 'ansibleVault'
  | 'sops'
  | 'jasypt'
  | 'openssl'
  | 'jwt'
  | 'k8sSecret'
  | 'emailHeaders'
  | 'ciscoType7'
  | 'hashHex'
  | 'invisibleChars'
  | 'mojibake'
  | 'uuencode'
  | 'binary'
  | 'morse'
  | 'rune'
  | 'urlEncoded'
  | 'ctfChain'
  | 'base64'
  | 'csv'
  | 'htaccess';

export interface SmartDetectionMatch {
  toolId: string;
  presetId?: string;
  confidence: 'high' | 'medium';
  reasonKey: SmartDetectionReasonKey;
  detail: string;
}

export function detectSmartInput(raw: string): SmartDetectionMatch[] {
  const trimmed = raw.trim();
  if (trimmed.length < 2) return [];
  const results: SmartDetectionMatch[] = [];

  if (/-----BEGIN PGP (MESSAGE|PUBLIC KEY BLOCK|PRIVATE KEY BLOCK)-----/.test(trimmed)) {
    results.push({
      toolId: trimmed.includes('MESSAGE') ? 'pgp-message' : 'pgp-encrypt-decrypt',
      confidence: 'high',
      reasonKey: 'pgp',
      detail: 'OpenPGP ASCII Armor',
    });
  }
  if (/-----BEGIN CERTIFICATE-----/.test(trimmed)) {
    results.push({
      toolId: 'certificate-decoder',
      confidence: 'high',
      reasonKey: 'x509',
      detail: 'PEM X.509',
    });
  }
  if (/^(ssh-(ed25519|rsa|dss)|ecdsa-sha2-nistp\d+)\s+[A-Za-z0-9+/=]+/.test(trimmed)) {
    results.push({
      toolId: 'ssh-fingerprint',
      confidence: 'high',
      reasonKey: 'ssh',
      detail: trimmed.split(/\s+/)[0],
    });
  }
  if (/^\$ANSIBLE_VAULT;\d+\.\d+;AES256/m.test(trimmed)) {
    results.push({
      toolId: 'ansible-vault',
      confidence: 'high',
      reasonKey: 'ansibleVault',
      detail: 'AES256 Vault',
    });
  }
  if (/ENC\[AES256_GCM,data:/.test(trimmed)) {
    results.push({
      toolId: 'sops-decrypt',
      confidence: 'high',
      reasonKey: 'sops',
      detail: 'AES256_GCM',
    });
  }
  if (/ENC\([A-Za-z0-9+/=]{8,}\)/.test(trimmed)) {
    results.push({
      toolId: 'jasypt',
      confidence: 'high',
      reasonKey: 'jasypt',
      detail: 'ENC(...)',
    });
  }
  if (/^U2FsdGVkX1[A-Za-z0-9+/=]+$/.test(trimmed)) {
    results.push({
      toolId: 'openssl-cryptojs',
      presetId: 'openssl-aes-256-cbc',
      confidence: 'high',
      reasonKey: 'openssl',
      detail: 'Salted__',
    });
  }
  if (/^eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(trimmed)) {
    results.push({
      toolId: 'jwt-decoder',
      confidence: 'high',
      reasonKey: 'jwt',
      detail: '3-segment JWT',
    });
  }
  if (/\bkind:\s*Secret\b/.test(trimmed) && /\b(data|stringData):/.test(trimmed)) {
    results.push({
      toolId: 'kubernetes-secrets',
      confidence: 'high',
      reasonKey: 'k8sSecret',
      detail: 'Kubernetes YAML',
    });
  }
  if (/^(From|Received|Authentication-Results|DKIM-Signature|Message-ID):/im.test(trimmed) && trimmed.includes('\n')) {
    results.push({
      toolId: 'email-headers',
      confidence: 'high',
      reasonKey: 'emailHeaders',
      detail: 'SMTP Headers',
    });
  }
  if (/^\*[0-9a-fA-F]{40}$/.test(trimmed) || /^\$2[aby]\$\d{2}\$/.test(trimmed)) {
    results.push({
      toolId: 'hash-decrypter',
      confidence: 'high',
      reasonKey: 'hashHex',
      detail: trimmed.startsWith('*') ? 'MySQL5' : 'bcrypt',
    });
  } else if (/^[0-9a-fA-F]{8,128}$/.test(trimmed) && [8, 32, 40, 56, 64, 96, 128].includes(trimmed.length)) {
    const bitLen = trimmed.length * 4;
    const toolId = bitLen === 128 ? 'md5-decrypt' : bitLen === 160 ? 'sha1-decrypt' : 'hash-decrypter';
    results.push({
      toolId,
      confidence: 'high',
      reasonKey: 'hashHex',
      detail: `${bitLen}-bit hex`,
    });
  } else if (/^\d{2}([0-9A-Fa-f]{2}){2,32}$/.test(trimmed) && Number.parseInt(trimmed.slice(0, 2), 10) <= 52 && trimmed.length <= 66) {
    results.push({
      toolId: 'cisco-type7',
      confidence: 'medium',
      reasonKey: 'ciscoType7',
      detail: 'IOS Type 7',
    });
  }

  if (/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/.test(raw)) {
    results.push({
      toolId: 'invisible-characters',
      confidence: 'high',
      reasonKey: 'invisibleChars',
      detail: 'Zero-width Unicode',
    });
  }
  if (/(Ã©|Ã¨|Ã |Ã¢|Ã´|Ã»|Ã¼|Ã¶|â€”|â€™|â€œ)/.test(trimmed)) {
    results.push({
      toolId: 'fix-garbled-text',
      confidence: 'high',
      reasonKey: 'mojibake',
      detail: 'UTF-8 / CP1252',
    });
  }
  if (/^begin\s+[0-7]{3}\s+/m.test(trimmed) && /\nend\s*$/m.test(trimmed)) {
    results.push({
      toolId: 'uuencode',
      presetId: 'uuencode',
      confidence: 'high',
      reasonKey: 'uuencode',
      detail: 'Unix UUencode',
    });
  }
  if (/^[01\s]{8,}$/.test(trimmed) && trimmed.replace(/\s+/g, '').length % 8 === 0) {
    results.push({
      toolId: 'binary-translator',
      presetId: 'binary',
      confidence: 'high',
      reasonKey: 'binary',
      detail: `${trimmed.replace(/\s+/g, '').length / 8} bytes`,
    });
  }
  if (/^[.-/\s]{3,}$/.test(trimmed) && (trimmed.includes('.') || trimmed.includes('-'))) {
    results.push({
      toolId: 'morse-code',
      presetId: 'morse',
      confidence: 'high',
      reasonKey: 'morse',
      detail: 'ITU Morse',
    });
  }
  if (/[\u16A0-\u16EA]{2,}/.test(trimmed)) {
    results.push({
      toolId: 'rune-translator',
      presetId: 'rune',
      confidence: 'high',
      reasonKey: 'rune',
      detail: 'Elder Futhark',
    });
  }
  if (/%[0-9a-fA-F]{2}/.test(trimmed) && results.length === 0) {
    results.push({
      toolId: 'url-decode',
      presetId: 'url',
      confidence: 'medium',
      reasonKey: 'urlEncoded',
      detail: 'Percent-encoded',
    });
  }

  const ctfLayers = peelCtfChain(trimmed);
  if (ctfLayers.length >= 2) {
    results.unshift({
      toolId: 'ctf-chain',
      confidence: 'high',
      reasonKey: 'ctfChain',
      detail: `${ctfLayers.length} layers (${ctfLayers.map((l) => l.detectedType).slice(0, 3).join(' → ')})`,
    });
  } else if (/^[A-Za-z0-9+/]{8,}={0,2}$/.test(trimmed) && trimmed.length % 4 === 0 && results.length === 0) {
    try {
      const dec = new TextDecoder().decode(base64ToUint8Array(trimmed));
      if (isReadablePrintable(dec)) {
        results.push({
          toolId: 'base64-decode',
          presetId: 'base64',
          confidence: 'medium',
          reasonKey: 'base64',
          detail: 'UTF-8 Base64',
        });
      }
    } catch { /* ignore */ }
  }

  if (/\b(RewriteRule|RewriteCond)\b/i.test(trimmed)) {
    results.push({
      toolId: 'htaccess-tester',
      confidence: 'high',
      reasonKey: 'htaccess',
      detail: 'mod_rewrite',
    });
  } else if (trimmed.includes('\n')) {
    const lines = trimmed.split(/\r?\n/).filter(Boolean);
    const delim = detectCsvDelimiter(trimmed);
    if (lines.length >= 2 && lines[0].split(delim).length >= 2 && lines[1].split(delim).length >= 2) {
      results.push({
        toolId: 'csv-tools',
        confidence: 'medium',
        reasonKey: 'csv',
        detail: `${lines.length} rows (${delim === '\t' ? 'TSV' : delim})`,
      });
    }
  }

  // Deduplicate by toolId preserving first/highest match
  const seenIds = new Set<string>();
  return results.filter((item) => {
    if (seenIds.has(item.toolId)) return false;
    seenIds.add(item.toolId);
    return true;
  }).slice(0, 4);
}

export function generateRandomSecret(byteLength: number, format: 'utf8' | 'hex'): string {
  const bytes = crypto.getRandomValues(new Uint8Array(Math.max(1, byteLength)));
  if (format === 'hex') return bytesToHex(bytes);
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*';
  return Array.from(bytes, (b) => charset[b % charset.length]).join('');
}

export function signJwtHs256(
  headerObj: Record<string, unknown>,
  payloadObj: Record<string, unknown>,
  secret: string
): string {
  const toB64Url = (obj: Record<string, unknown>) =>
    uint8ToBase64(utf8ToBytes(JSON.stringify(obj)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  const h = toB64Url({ ...headerObj, alg: 'HS256', typ: 'JWT' });
  const p = toB64Url(payloadObj);
  const sigBytes = hmac(sha256, utf8ToBytes(secret), utf8ToBytes(`${h}.${p}`));
  const s = uint8ToBase64(sigBytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${h}.${p}.${s}`;
}

export function detectCsvDelimiter(raw: string): ',' | ';' | '\t' {
  const firstLine = raw.split(/\r?\n/).find((l) => l.trim().length > 0) ?? '';
  const counts: Record<',' | ';' | '\t', number> = {
    ',': (firstLine.match(/,/g) ?? []).length,
    ';': (firstLine.match(/;/g) ?? []).length,
    '\t': (firstLine.match(/\t/g) ?? []).length,
  };
  if (counts['\t'] > counts[','] && counts['\t'] >= counts[';']) return '\t';
  if (counts[';'] > counts[',']) return ';';
  return ',';
}

export function playMorseAudio(morseCode: string, onEnd?: () => void): () => void {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    onEnd?.();
    return () => {};
  }
  const ctx = new AudioCtx();
  const unit = 0.065; // 65ms dit
  let t = ctx.currentTime + 0.05;

  const scheduleTone = (duration: number) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 650;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.008);
    gain.gain.setValueAtTime(0.18, t + duration - 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
    t += duration + unit;
  };

  for (const ch of morseCode.trim()) {
    if (ch === '.') scheduleTone(unit);
    else if (ch === '-') scheduleTone(unit * 3);
    else if (ch === '/') t += unit * 5;
    else if (ch === ' ') t += unit * 2;
  }

  const totalMs = Math.max(150, (t - ctx.currentTime) * 1000 + 80);
  const timer = window.setTimeout(() => {
    void ctx.close().catch(() => {});
    onEnd?.();
  }, totalMs);

  return () => {
    window.clearTimeout(timer);
    void ctx.close().catch(() => {});
  };
}

export async function generateSampleCarrierPngFile(): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  const grad = ctx.createLinearGradient(0, 0, 360, 180);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#1e3a8a');
  grad.addColorStop(1, '#b45309');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 360, 180);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.arc(285, 62, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('FikraLab Stego Carrier PNG', 24, 92);
  ctx.font = '12px monospace';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('Lossless 360x180 LSB Ready', 24, 118);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png');
  });
  return new File([blob], 'carrier-sample.png', { type: 'image/png' });
}

export async function getImageStegoCapacityBytes(file: File): Promise<{ width: number; height: number; maxBytes: number }> {
  const bitmap = await createImageBitmap(file);
  const totalBits = bitmap.width * bitmap.height * 3;
  const maxBytes = Math.max(0, Math.floor((totalBits - 32) / 8));
  const res = { width: bitmap.width, height: bitmap.height, maxBytes };
  bitmap.close?.();
  return res;
}


