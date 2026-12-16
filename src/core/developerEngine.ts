import bcrypt from 'bcryptjs';
import CryptoJS from 'crypto-js';
import forge from 'node-forge';
import * as yaml from 'js-yaml';
import { format as formatSql } from 'sql-formatter';
import {
  entropyToMnemonic,
  generateMnemonic,
  mnemonicToEntropy,
  mnemonicToSeedSync,
  validateMnemonic,
} from '@scure/bip39';
import { wordlist as englishWordlist } from '@scure/bip39/wordlists/english.js';
import { wordlist as frenchWordlist } from '@scure/bip39/wordlists/french.js';
import { wordlist as spanishWordlist } from '@scure/bip39/wordlists/spanish.js';
import { sha224, sha256, sha384, sha512 } from '@noble/hashes/sha2.js';
import { ripemd160, sha1 } from '@noble/hashes/legacy.js';
import { sha3_256, sha3_512 } from '@noble/hashes/sha3.js';
import { hmac } from '@noble/hashes/hmac.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

// ---------------------------------------------------------------------------
// 1. TOKEN, UUID, ULID GENERATORS
// ---------------------------------------------------------------------------

export interface TokenOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
  excludeSimilar?: boolean;
  count?: number;
}

export function generateTokens(opts: TokenOptions): string[] {
  let pool = '';
  if (opts.uppercase) pool += opts.excludeSimilar ? 'ABCDEFGHJKLMNPQRSTUVWXYZ' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (opts.lowercase) pool += opts.excludeSimilar ? 'abcdefghijkmnopqrstuvwxyz' : 'abcdefghijklmnopqrstuvwxyz';
  if (opts.numbers) pool += opts.excludeSimilar ? '23456789' : '0123456789';
  if (opts.symbols) pool += '!@#$%^&*()-_=+[]{}|;:,.<>?';
  if (!pool) pool = 'abcdefghijklmnopqrstuvwxyz0123456789';

  const len = Math.max(4, Math.min(256, opts.length || 32));
  const count = Math.max(1, Math.min(50, opts.count || 1));
  const results: string[] = [];

  for (let c = 0; c < count; c++) {
    const bytes = new Uint32Array(len);
    crypto.getRandomValues(bytes);
    let out = '';
    for (let i = 0; i < len; i++) {
      out += pool[bytes[i] % pool.length];
    }
    results.push(out);
  }
  return results;
}

export function generateUuidBatch(version: 'v4' | 'v1' | 'nil', count: number): string[] {
  const n = Math.max(1, Math.min(100, count || 5));
  if (version === 'nil') {
    return Array.from({ length: n }, () => '00000000-0000-0000-0000-000000000000');
  }
  if (version === 'v4') {
    return Array.from({ length: n }, () => {
      if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
      const b = new Uint8Array(16);
      crypto.getRandomValues(b);
      b[6] = (b[6] & 0x0f) | 0x40;
      b[8] = (b[8] & 0x3f) | 0x80;
      const h = bytesToHex(b);
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    });
  }
  // RFC 4122 time-ordered v1-like UUID (timestamp + random clock/node)
  const results: string[] = [];
  const gregorianOffsetMs = 12219292800000;
  for (let i = 0; i < n; i++) {
    const nowNs = BigInt(Date.now() + gregorianOffsetMs) * 10000n + BigInt(i);
    const timeLow = Number(nowNs & 0xffffffffn).toString(16).padStart(8, '0');
    const timeMid = Number((nowNs >> 32n) & 0xffffn).toString(16).padStart(4, '0');
    const timeHi = (Number((nowNs >> 48n) & 0x0fffn) | 0x1000).toString(16).padStart(4, '0');
    const rand = new Uint8Array(8);
    crypto.getRandomValues(rand);
    rand[0] = (rand[0] & 0x3f) | 0x80;
    rand[2] |= 0x01; // multicast MAC bit for random node ID
    const tail = bytesToHex(rand);
    results.push(`${timeLow}-${timeMid}-${timeHi}-${tail.slice(0, 4)}-${tail.slice(4)}`);
  }
  return results;
}

const ULID_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function generateUlidBatch(count: number, customTimeMs?: number): string[] {
  const n = Math.max(1, Math.min(100, count || 5));
  const baseMs = customTimeMs ?? Date.now();
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    let time = baseMs;
    let timeChars = '';
    for (let t = 9; t >= 0; t--) {
      timeChars = ULID_ALPHABET[time % 32] + timeChars;
      time = Math.floor(time / 32);
    }
    const rand = new Uint8Array(16);
    crypto.getRandomValues(rand);
    let randChars = '';
    for (let r = 0; r < 16; r++) {
      randChars += ULID_ALPHABET[rand[r] % 32];
    }
    out.push(timeChars + randChars);
  }
  return out;
}

export function decodeUlid(ulid: string): { valid: boolean; timestampMs?: number; isoDate?: string; randomPart?: string } {
  const clean = ulid.trim().toUpperCase();
  if (!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(clean)) return { valid: false };
  let ts = 0;
  for (let i = 0; i < 10; i++) {
    const idx = ULID_ALPHABET.indexOf(clean[i]);
    if (idx < 0) return { valid: false };
    ts = ts * 32 + idx;
  }
  return {
    valid: true,
    timestampMs: ts,
    isoDate: new Date(ts).toISOString(),
    randomPart: clean.slice(10),
  };
}

// ---------------------------------------------------------------------------
// 2. HASH, HMAC, BCRYPT, ENCRYPT/DECRYPT, BIP39, RSA, PASSWORD, PDF SIG
// ---------------------------------------------------------------------------

export type DevHashAlgo =
  | 'MD5'
  | 'SHA1'
  | 'SHA256'
  | 'SHA224'
  | 'SHA512'
  | 'SHA384'
  | 'SHA3-256'
  | 'SHA3-512'
  | 'RIPEMD160';

export const DEV_HASH_ALGOS: DevHashAlgo[] = [
  'MD5',
  'SHA1',
  'SHA256',
  'SHA224',
  'SHA512',
  'SHA384',
  'SHA3-256',
  'SHA3-512',
  'RIPEMD160',
];

export type HashOutputEncoding = 'hex' | 'HEX' | 'base64' | 'base64url' | 'binary';

function formatDigestBytes(bytes: Uint8Array, encoding: HashOutputEncoding): string {
  if (encoding === 'hex') return bytesToHex(bytes);
  if (encoding === 'HEX') return bytesToHex(bytes).toUpperCase();
  if (encoding === 'binary') return Array.from(bytes).map((b) => b.toString(2).padStart(8, '0')).join(' ');
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = btoa(bin);
  if (encoding === 'base64url') return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return b64;
}

export function hashTextDev(text: string, algo: DevHashAlgo, encoding: HashOutputEncoding = 'hex'): string {
  if (algo === 'MD5') {
    const wa = CryptoJS.MD5(text);
    const hex = wa.toString(CryptoJS.enc.Hex);
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return formatDigestBytes(bytes, encoding);
  }
  const input = utf8ToBytes(text);
  let bytes: Uint8Array;
  switch (algo) {
    case 'SHA1': bytes = sha1(input); break;
    case 'SHA256': bytes = sha256(input); break;
    case 'SHA224': bytes = sha224(input); break;
    case 'SHA512': bytes = sha512(input); break;
    case 'SHA384': bytes = sha384(input); break;
    case 'SHA3-256': bytes = sha3_256(input); break;
    case 'SHA3-512': bytes = sha3_512(input); break;
    case 'RIPEMD160': bytes = ripemd160(input); break;
    default: bytes = sha256(input);
  }
  return formatDigestBytes(bytes, encoding);
}

export function computeHmacDev(
  message: string,
  secret: string,
  algo: DevHashAlgo,
  encoding: HashOutputEncoding = 'hex'
): string {
  if (algo === 'MD5') {
    const wa = CryptoJS.HmacMD5(message, secret);
    const hex = wa.toString(CryptoJS.enc.Hex);
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return formatDigestBytes(bytes, encoding);
  }
  const m = utf8ToBytes(message);
  const k = utf8ToBytes(secret);
  const fnMap = {
    SHA1: sha1,
    SHA256: sha256,
    SHA224: sha224,
    SHA512: sha512,
    SHA384: sha384,
    'SHA3-256': sha3_256,
    'SHA3-512': sha3_512,
    RIPEMD160: ripemd160,
  } as const;
  const fn = fnMap[algo] ?? sha256;
  return formatDigestBytes(hmac(fn, k, m), encoding);
}

export function bcryptHashDev(text: string, rounds: number): string {
  const safeRounds = Math.max(4, Math.min(12, rounds || 10));
  const salt = bcrypt.genSaltSync(safeRounds);
  return bcrypt.hashSync(text, salt);
}

export function bcryptVerifyDev(text: string, hash: string): boolean {
  if (!text || !hash.trim()) return false;
  try {
    return bcrypt.compareSync(text, hash.trim());
  } catch {
    return false;
  }
}

export type ClassicCipherAlgo = 'AES' | 'TripleDES' | 'Rabbit' | 'RC4';

export function encryptClassicCipher(algo: ClassicCipherAlgo, text: string, secret: string): string {
  if (!secret) throw new Error('Secret passphrase is required');
  switch (algo) {
    case 'AES': return CryptoJS.AES.encrypt(text, secret).toString();
    case 'TripleDES': return CryptoJS.TripleDES.encrypt(text, secret).toString();
    case 'Rabbit': return CryptoJS.Rabbit.encrypt(text, secret).toString();
    case 'RC4': return CryptoJS.RC4.encrypt(text, secret).toString();
  }
}

export function decryptClassicCipher(algo: ClassicCipherAlgo, ciphertext: string, secret: string): string {
  if (!secret) throw new Error('Secret passphrase is required');
  let wa: CryptoJS.lib.WordArray;
  switch (algo) {
    case 'AES': wa = CryptoJS.AES.decrypt(ciphertext.trim(), secret); break;
    case 'TripleDES': wa = CryptoJS.TripleDES.decrypt(ciphertext.trim(), secret); break;
    case 'Rabbit': wa = CryptoJS.Rabbit.decrypt(ciphertext.trim(), secret); break;
    case 'RC4': wa = CryptoJS.RC4.decrypt(ciphertext.trim(), secret); break;
  }
  const decoded = wa.toString(CryptoJS.enc.Utf8);
  if (!decoded && ciphertext.trim()) {
    throw new Error('Decryption failed: check cipher algorithm or secret passphrase.');
  }
  return decoded;
}

export type Bip39Lang = 'english' | 'french' | 'spanish';

function getBip39Wordlist(lang: Bip39Lang): string[] {
  if (lang === 'french') return frenchWordlist;
  if (lang === 'spanish') return spanishWordlist;
  return englishWordlist;
}

export function generateBip39Data(wordCount: 12 | 15 | 18 | 21 | 24, lang: Bip39Lang, passphrase = '') {
  const strengthMap: Record<number, number> = { 12: 128, 15: 160, 18: 192, 21: 224, 24: 256 };
  const wl = getBip39Wordlist(lang);
  const mnemonic = generateMnemonic(wl, strengthMap[wordCount] || 128);
  const entropyBytes = mnemonicToEntropy(mnemonic, wl);
  const seedBytes = mnemonicToSeedSync(mnemonic, passphrase);
  return {
    mnemonic,
    entropyHex: bytesToHex(entropyBytes),
    seedHex: bytesToHex(seedBytes),
    valid: true,
  };
}

export function inspectBip39Mnemonic(mnemonic: string, lang: Bip39Lang, passphrase = '') {
  const wl = getBip39Wordlist(lang);
  const clean = mnemonic.trim().replace(/\s+/g, ' ');
  const valid = validateMnemonic(clean, wl);
  if (!valid) {
    return { valid: false, entropyHex: '', seedHex: '' };
  }
  const entropyBytes = mnemonicToEntropy(clean, wl);
  const seedBytes = mnemonicToSeedSync(clean, passphrase);
  return {
    valid: true,
    entropyHex: bytesToHex(entropyBytes),
    seedHex: bytesToHex(seedBytes),
  };
}

export function entropyHexToBip39(hex: string, lang: Bip39Lang, passphrase = '') {
  const cleanHex = hex.trim().replace(/^0x/i, '').replace(/\s+/g, '');
  if (!/^[0-9a-fA-F]+$/.test(cleanHex) || ![32, 40, 48, 56, 64].includes(cleanHex.length)) {
    throw new Error('Entropy hex must be 32, 40, 48, 56, or 64 hex characters (128–256 bits).');
  }
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(cleanHex.slice(i * 2, i * 2 + 2), 16);
  const wl = getBip39Wordlist(lang);
  const mnemonic = entropyToMnemonic(bytes, wl);
  const seedBytes = mnemonicToSeedSync(mnemonic, passphrase);
  return {
    mnemonic,
    seedHex: bytesToHex(seedBytes),
    valid: true,
  };
}

export async function generateRsaKeyPairPem(bits: 1024 | 2048 | 4096): Promise<{ publicKey: string; privateKey: string }> {
  return new Promise((resolve, reject) => {
    forge.pki.rsa.generateKeyPair({ bits, workers: -1 }, (err, keypair) => {
      if (err || !keypair) {
        reject(err || new Error('Failed to generate RSA key pair'));
        return;
      }
      resolve({
        publicKey: forge.pki.publicKeyToPem(keypair.publicKey),
        privateKey: forge.pki.privateKeyToPem(keypair.privateKey),
      });
    });
  });
}

export interface PasswordStrengthReport {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Very Weak' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
  entropyBits: number;
  charsetSize: number;
  crackTimeOfflineSlow: string;
  crackTimeOfflineFast: string;
  crackTimeOnline: string;
  warnings: string[];
  checks: {
    length12: boolean;
    lowercase: boolean;
    uppercase: boolean;
    digits: boolean;
    symbols: boolean;
    noCommonPattern: boolean;
  };
}

function formatDurationSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec > 1e18) return 'Centuries+';
  if (sec < 1) return 'Instant';
  if (sec < 60) return `${Math.round(sec)} sec`;
  if (sec < 3600) return `${Math.round(sec / 60)} min`;
  if (sec < 86400) return `${Math.round(sec / 3600)} hours`;
  if (sec < 2592000) return `${Math.round(sec / 86400)} days`;
  if (sec < 31536000) return `${Math.round(sec / 2592000)} months`;
  const years = sec / 31536000;
  if (years < 1000) return `${Math.round(years)} years`;
  if (years < 1e6) return `${(years / 1000).toFixed(1)}K years`;
  if (years < 1e9) return `${(years / 1e6).toFixed(1)}M years`;
  return `${(years / 1e9).toFixed(1)}B+ years`;
}

export function analyzePasswordStrength(password: string): PasswordStrengthReport {
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigits = /\d/.test(password);
  const hasSymbols = /[^a-zA-Z0-9]/.test(password);
  let charsetSize = 0;
  if (hasLower) charsetSize += 26;
  if (hasUpper) charsetSize += 26;
  if (hasDigits) charsetSize += 10;
  if (hasSymbols) charsetSize += 32;

  const uniqueChars = new Set(password).size;
  const warnings: string[] = [];
  if (password.length < 8) warnings.push('Shorter than 8 characters');
  if (/(.)\1{2,}/.test(password)) warnings.push('Contains repeated consecutive characters');
  if (/1234|abcd|qwerty|password|admin|letmein/i.test(password)) warnings.push('Contains a common predictable pattern');
  if (password.length > 0 && uniqueChars / password.length < 0.5) warnings.push('Low character variety');

  const penalty = warnings.length * 10;
  const rawEntropy = charsetSize > 0 ? password.length * Math.log2(charsetSize) : 0;
  const entropyBits = Math.max(0, Math.round(rawEntropy - penalty));
  const guesses = Math.pow(2, entropyBits) / 2;

  let score: 0 | 1 | 2 | 3 | 4 = 0;
  if (entropyBits >= 80) score = 4;
  else if (entropyBits >= 60) score = 3;
  else if (entropyBits >= 40) score = 2;
  else if (entropyBits >= 22) score = 1;

  const labels: Record<number, PasswordStrengthReport['label']> = {
    0: 'Very Weak',
    1: 'Weak',
    2: 'Fair',
    3: 'Strong',
    4: 'Very Strong',
  };

  return {
    score,
    label: labels[score],
    entropyBits,
    charsetSize,
    crackTimeOnline: formatDurationSeconds(guesses / 10),
    crackTimeOfflineSlow: formatDurationSeconds(guesses / 1e4),
    crackTimeOfflineFast: formatDurationSeconds(guesses / 1e10),
    warnings,
    checks: {
      length12: password.length >= 12,
      lowercase: hasLower,
      uppercase: hasUpper,
      digits: hasDigits,
      symbols: hasSymbols,
      noCommonPattern: warnings.length === 0 && password.length > 0,
    },
  };
}

export interface PdfSignatureEntry {
  index: number;
  subFilter: string;
  byteRange?: number[];
  coversFullFile: boolean;
  reason?: string;
  signingTime?: string;
  signerCn?: string;
  issuerCn?: string;
  validFrom?: string;
  validTo?: string;
  serialNumber?: string;
  certificateCount: number;
  status: 'valid-structure' | 'partial-coverage' | 'unparsed-cms';
}

export function inspectPdfSignatures(buffer: ArrayBuffer): {
  fileSize: number;
  isPdf: boolean;
  signatureCount: number;
  signatures: PdfSignatureEntry[];
} {
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder('latin1');
  const raw = decoder.decode(bytes);
  const isPdf = raw.startsWith('%PDF-');
  if (!isPdf) {
    return { fileSize: bytes.length, isPdf: false, signatureCount: 0, signatures: [] };
  }

  const signatures: PdfSignatureEntry[] = [];
  const byteRangeRegex = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g;
  let match: RegExpExecArray | null;
  let idx = 1;

  while ((match = byteRangeRegex.exec(raw)) !== null) {
    const start0 = parseInt(match[1], 10);
    const len0 = parseInt(match[2], 10);
    const start1 = parseInt(match[3], 10);
    const len1 = parseInt(match[4], 10);
    const coversFullFile = start0 === 0 && start1 + len1 >= bytes.length - 8;

    const windowStart = Math.max(0, match.index - 400);
    const windowEnd = Math.min(raw.length, match.index + 800);
    const dictSlice = raw.slice(windowStart, windowEnd);

    const subFilterMatch = /\/SubFilter\s*\/([^\s/<>\[\]]+)/.exec(dictSlice);
    const reasonMatch = /\/Reason\s*\(([^)]*)\)/.exec(dictSlice);
    const dateMatch = /\/M\s*\(([^)]*)\)/.exec(dictSlice);

    // Extract hex <...> PKCS#7 CMS block spanning [start0 + len0, start1]
    let cmsHex = '';
    const gapSlice = raw.slice(start0 + len0, Math.min(start1, raw.length));
    const hexMatch = /<([0-9A-Fa-f\s]+)>/.exec(gapSlice);
    if (hexMatch) {
      cmsHex = hexMatch[1].replace(/\s+/g, '').replace(/(00)+$/, '');
    }

    let signerCn: string | undefined;
    let issuerCn: string | undefined;
    let validFrom: string | undefined;
    let validTo: string | undefined;
    let serialNumber: string | undefined;
    let certCount = 0;
    let parsedCms = false;

    if (cmsHex.length > 40) {
      try {
        const derBytes = forge.util.hexToBytes(cmsHex);
        const asn1 = forge.asn1.fromDer(derBytes);
        const p7 = forge.pkcs7.messageFromAsn1(asn1) as { certificates?: forge.pki.Certificate[] };
        const certs = p7.certificates ?? [];
        certCount = certs.length;
        if (certs.length > 0) {
          const leaf = certs[0];
          const cnAttr = leaf.subject.getField('CN') || leaf.subject.getField('O');
          const issuerAttr = leaf.issuer.getField('CN') || leaf.issuer.getField('O');
          signerCn = cnAttr ? String(cnAttr.value) : undefined;
          issuerCn = issuerAttr ? String(issuerAttr.value) : undefined;
          validFrom = leaf.validity.notBefore.toISOString();
          validTo = leaf.validity.notAfter.toISOString();
          serialNumber = leaf.serialNumber;
          parsedCms = true;
        }
      } catch {
        parsedCms = false;
      }
    }

    signatures.push({
      index: idx++,
      subFilter: subFilterMatch ? subFilterMatch[1] : 'adbe.pkcs7.detached',
      byteRange: [start0, len0, start1, len1],
      coversFullFile,
      reason: reasonMatch ? reasonMatch[1] : undefined,
      signingTime: dateMatch ? dateMatch[1] : undefined,
      signerCn,
      issuerCn,
      validFrom,
      validTo,
      serialNumber,
      certificateCount: certCount,
      status: parsedCms ? (coversFullFile ? 'valid-structure' : 'partial-coverage') : 'unparsed-cms',
    });
  }

  return {
    fileSize: bytes.length,
    isPdf: true,
    signatureCount: signatures.length,
    signatures,
  };
}

// ---------------------------------------------------------------------------
// 3. CONVERTERS (DATE, BASE, ROMAN, BASE64, COLOR, CASE, NATO, BINARY, UNICODE, LIST)
// ---------------------------------------------------------------------------

export function parseFlexibleDate(input: string, mode: 'auto' | 'iso' | 'unix-s' | 'unix-ms' | 'objectid'): Date | null {
  const s = input.trim();
  if (!s) return null;
  if (mode === 'unix-s' || (mode === 'auto' && /^-?\d{1,11}$/.test(s))) {
    const d = new Date(Number(s) * 1000);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (mode === 'unix-ms' || (mode === 'auto' && /^-?\d{12,15}$/.test(s))) {
    const d = new Date(Number(s));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (mode === 'objectid' || (mode === 'auto' && /^[0-9a-fA-F]{24}$/.test(s))) {
    const seconds = parseInt(s.slice(0, 8), 16);
    const d = new Date(seconds * 1000);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDateMulti(date: Date) {
  const unixSec = Math.floor(date.getTime() / 1000);
  const mongoObjectId = Math.max(0, unixSec).toString(16).padStart(8, '0') + '0000000000000000';
  return {
    iso8601: date.toISOString(),
    iso9075: date.toISOString().replace('T', ' ').slice(0, 19),
    utcString: date.toUTCString(),
    localString: date.toLocaleString(),
    unixSeconds: String(unixSec),
    unixMillis: String(date.getTime()),
    mongoObjectId,
    excelSerial: (date.getTime() / 86400000 + 25569).toFixed(5),
  };
}

export function parseBigIntInBase(value: string, base: number): bigint {
  const clean = value.trim().replace(/[\s_]/g, '');
  if (!clean) return 0n;
  if (base === 64) {
    const bin = atob(clean);
    let hex = '';
    for (let i = 0; i < bin.length; i++) {
      hex += bin.charCodeAt(i).toString(16).padStart(2, '0');
    }
    return BigInt('0x' + (hex || '0'));
  }
  const negative = clean.startsWith('-');
  const digits = (negative || clean.startsWith('+') ? clean.slice(1) : clean).toLowerCase();
  const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz';
  let acc = 0n;
  const b = BigInt(base);
  for (const ch of digits) {
    const idx = alphabet.indexOf(ch);
    if (idx < 0 || idx >= base) throw new Error(`Invalid digit "${ch}" for base ${base}`);
    acc = acc * b + BigInt(idx);
  }
  return negative ? -acc : acc;
}

export function formatBigIntToBase(num: bigint, base: number): string {
  if (base === 64) {
    let hex = (num < 0n ? -num : num).toString(16);
    if (hex.length % 2 !== 0) hex = '0' + hex;
    let bin = '';
    for (let i = 0; i < hex.length; i += 2) {
      bin += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
    }
    return btoa(bin);
  }
  return num.toString(base).toUpperCase();
}

const ROMAN_PAIRS: [number, string][] = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
  [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
  [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

export function arabicToRoman(num: number): string {
  if (!Number.isInteger(num) || num < 1 || num > 3999) {
    throw new Error('Enter an integer between 1 and 3999');
  }
  let rem = num;
  let out = '';
  for (const [val, sym] of ROMAN_PAIRS) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

export function romanToArabic(roman: string): number {
  const s = roman.trim().toUpperCase();
  if (!/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(s) || !s) {
    throw new Error('Invalid Roman numeral');
  }
  const map: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const cur = map[s[i]];
    const next = map[s[i + 1]] ?? 0;
    total += cur < next ? -cur : cur;
  }
  return total;
}

export function utf8ToBase64(text: string, urlSafe = false): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = btoa(bin);
  return urlSafe ? b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b64;
}

export function base64ToUtf8(b64: string): string {
  let clean = b64.trim().replace(/-/g, '+').replace(/_/g, '/');
  while (clean.length % 4 !== 0) clean += '=';
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

const CSS_COLORS: Record<string, string> = {
  aliceblue: '#f0f8ff', antiquewhite: '#faebd7', aqua: '#00ffff', aquamarine: '#7fffd4',
  black: '#000000', blue: '#0000ff', blueviolet: '#8a2be2', brown: '#a52a2a',
  chartreuse: '#7fff00', coral: '#ff7f50', cornflowerblue: '#6495ed', crimson: '#dc143c',
  cyan: '#00ffff', darkblue: '#00008b', darkgreen: '#006400', darkorange: '#ff8c00',
  deeppink: '#ff1493', dodgerblue: '#1e90ff', firebrick: '#b22222', forestgreen: '#228b22',
  fuchsia: '#ff00ff', gold: '#ffd700', gray: '#808080', green: '#008000',
  hotpink: '#ff69b4', indigo: '#4b0082', ivory: '#fffff0', khaki: '#f0e68c',
  lavender: '#e6e6fa', lime: '#00ff00', magenta: '#ff00ff', maroon: '#800000',
  midnightblue: '#191970', navy: '#000080', olive: '#808000', orange: '#ffa500',
  orangered: '#ff4500', orchid: '#da70d6', pink: '#ffc0cb', plum: '#dda0dd',
  purple: '#800080', rebeccapurple: '#663399', red: '#ff0000', royalblue: '#4169e1',
  salmon: '#fa8072', seagreen: '#2e8b57', silver: '#c0c0c0', skyblue: '#87ceeb',
  slategray: '#708090', snow: '#fffafa', springgreen: '#00ff7f', steelblue: '#4682b4',
  tan: '#d2b48c', teal: '#008080', tomato: '#ff6347', turquoise: '#40e0d0',
  violet: '#ee82ee', wheat: '#f5deb3', white: '#ffffff', yellow: '#ffff00',
};

export interface ColorConversions {
  hex: string;
  hex8: string;
  rgb: string;
  rgba: string;
  hsl: string;
  hwb: string;
  cssName: string;
  r: number;
  g: number;
  b: number;
  a: number;
}

export function parseColorString(input: string): ColorConversions | null {
  const s = input.trim().toLowerCase();
  if (!s) return null;
  let hex = CSS_COLORS[s] ?? s;
  let r = 0; let g = 0; let b = 0; let a = 1;

  if (/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex)) {
    const h = hex.slice(1);
    if (h.length === 3 || h.length === 4) {
      r = parseInt(h[0] + h[0], 16);
      g = parseInt(h[1] + h[1], 16);
      b = parseInt(h[2] + h[2], 16);
      if (h.length === 4) a = parseInt(h[3] + h[3], 16) / 255;
    } else {
      r = parseInt(h.slice(0, 2), 16);
      g = parseInt(h.slice(2, 4), 16);
      b = parseInt(h.slice(4, 6), 16);
      if (h.length === 8) a = parseInt(h.slice(6, 8), 16) / 255;
    }
  } else if (/^rgba?\(/.test(s)) {
    const parts = s.replace(/^rgba?\(|\)$/g, '').split(/[,\s/]+/).filter(Boolean);
    if (parts.length < 3) return null;
    r = Math.max(0, Math.min(255, Math.round(Number(parts[0]))));
    g = Math.max(0, Math.min(255, Math.round(Number(parts[1]))));
    b = Math.max(0, Math.min(255, Math.round(Number(parts[2]))));
    if (parts[3] !== undefined) a = Math.max(0, Math.min(1, Number(parts[3])));
  } else if (/^hsla?\(/.test(s)) {
    const parts = s.replace(/^hsla?\(|\)$/g, '').split(/[,\s/]+/).filter(Boolean);
    if (parts.length < 3) return null;
    const hVal = (((Number(parts[0]) % 360) + 360) % 360) / 360;
    const sVal = Math.max(0, Math.min(100, parseFloat(parts[1]))) / 100;
    const lVal = Math.max(0, Math.min(100, parseFloat(parts[2]))) / 100;
    if (parts[3] !== undefined) a = Math.max(0, Math.min(1, Number(parts[3])));
    if (sVal === 0) {
      r = g = b = Math.round(lVal * 255);
    } else {
      const q = lVal < 0.5 ? lVal * (1 + sVal) : lVal + sVal - lVal * sVal;
      const p = 2 * lVal - q;
      const hue2rgb = (t: number) => {
        const tt = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
        if (tt < 1 / 6) return p + (q - p) * 6 * tt;
        if (tt < 1 / 2) return q;
        if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
        return p;
      };
      r = Math.round(hue2rgb(hVal + 1 / 3) * 255);
      g = Math.round(hue2rgb(hVal) * 255);
      b = Math.round(hue2rgb(hVal - 1 / 3) * 255);
    }
  } else {
    return null;
  }

  if ([r, g, b, a].some((n) => Number.isNaN(n))) return null;
  const toHex2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  const hexOut = `#${toHex2(r)}${toHex2(g)}${toHex2(b)}`;
  const hex8Out = `${hexOut}${toHex2(a * 255)}`;

  const rn = r / 255; const gn = g / 255; const bn = b / 255;
  const max = Math.max(rn, gn, bn); const min = Math.min(rn, gn, bn);
  const d = max - min;
  let hue = 0;
  if (d !== 0) {
    if (max === rn) hue = ((gn - bn) / d) % 6;
    else if (max === gn) hue = (bn - rn) / d + 2;
    else hue = (rn - gn) / d + 4;
    hue = Math.round(hue * 60);
    if (hue < 0) hue += 360;
  }
  const l = (max + min) / 2;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  const whiteness = Math.round(min * 100);
  const blackness = Math.round((1 - max) * 100);
  const foundName = Object.entries(CSS_COLORS).find(([, v]) => v === hexOut)?.[0] ?? 'Custom / Unlisted';

  return {
    hex: hexOut,
    hex8: hex8Out,
    rgb: `rgb(${r}, ${g}, ${b})`,
    rgba: `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(2))})`,
    hsl: `hsl(${hue}, ${Math.round(sat * 100)}%, ${Math.round(l * 100)}%)`,
    hwb: `hwb(${hue} ${whiteness}% ${blackness}%)`,
    cssName: foundName,
    r, g, b, a,
  };
}

function splitWords(text: string): string[] {
  return text
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/[_\-./\\]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function convertAllCases(text: string) {
  const words = splitWords(text);
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  return {
    lowercase: text.toLowerCase(),
    uppercase: text.toUpperCase(),
    camelCase: words.map((w, i) => (i === 0 ? w.toLowerCase() : cap(w))).join(''),
    pascalCase: words.map(cap).join(''),
    snake_case: words.map((w) => w.toLowerCase()).join('_'),
    CONSTANT_CASE: words.map((w) => w.toUpperCase()).join('_'),
    'kebab-case': words.map((w) => w.toLowerCase()).join('-'),
    'dot.case': words.map((w) => w.toLowerCase()).join('.'),
    'path/case': words.map((w) => w.toLowerCase()).join('/'),
    'Title Case': words.map(cap).join(' '),
    'Sentence case': text.trim() ? text.trim().charAt(0).toUpperCase() + text.trim().slice(1).toLowerCase() : '',
    aLtErNaTiNg: Array.from(text).map((c, i) => (i % 2 === 0 ? c.toLowerCase() : c.toUpperCase())).join(''),
  };
}

const NATO_MAP: Record<string, string> = {
  A: 'Alfa', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo', F: 'Foxtrot',
  G: 'Golf', H: 'Hotel', I: 'India', J: 'Juliett', K: 'Kilo', L: 'Lima',
  M: 'Mike', N: 'November', O: 'Oscar', P: 'Papa', Q: 'Quebec', R: 'Romeo',
  S: 'Sierra', T: 'Tango', U: 'Uniform', V: 'Victor', W: 'Whiskey', X: 'X-ray',
  Y: 'Yankee', Z: 'Zulu',
  '0': 'Zero', '1': 'One', '2': 'Two', '3': 'Three', '4': 'Four',
  '5': 'Five', '6': 'Six', '7': 'Seven', '8': 'Eight', '9': 'Nine',
};

const REVERSE_NATO: Record<string, string> = Object.fromEntries(
  Object.entries(NATO_MAP).map(([k, v]) => [v.toLowerCase(), k])
);
REVERSE_NATO['alpha'] = 'A';
REVERSE_NATO['juliet'] = 'J';
REVERSE_NATO['xray'] = 'X';

export function textToNato(text: string): string {
  return Array.from(text.toUpperCase())
    .map((ch) => (ch === ' ' ? '/' : NATO_MAP[ch] ?? ch))
    .join(' ');
}

export function natoToText(nato: string): string {
  return nato
    .trim()
    .split(/\s+/)
    .map((tok) => (tok === '/' ? ' ' : REVERSE_NATO[tok.toLowerCase()] ?? tok))
    .join('');
}

export function textToAsciiBinary(text: string, sep = ' '): string {
  const bytes = new TextEncoder().encode(text);
  return Array.from(bytes).map((b) => b.toString(2).padStart(8, '0')).join(sep);
}

export function asciiBinaryToText(bin: string): string {
  const clean = bin.replace(/[^01]/g, '');
  if (!clean) return '';
  const chunks = clean.match(/.{1,8}/g) ?? [];
  const bytes = new Uint8Array(chunks.map((c) => parseInt(c, 2)));
  return new TextDecoder().decode(bytes);
}

export function textToUnicodeFormats(text: string) {
  const chars = Array.from(text);
  return {
    jsEscaped: chars.map((c) => {
      const cp = c.codePointAt(0) ?? 0;
      return cp <= 0xffff ? `\\u${cp.toString(16).padStart(4, '0')}` : `\\u{${cp.toString(16)}}`;
    }).join(''),
    codePoints: chars.map((c) => `U+${(c.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`).join(' '),
    htmlDecimal: chars.map((c) => `&#${c.codePointAt(0) ?? 0};`).join(''),
    htmlHex: chars.map((c) => `&#x${(c.codePointAt(0) ?? 0).toString(16).toUpperCase()};`).join(''),
  };
}

export function unicodeToText(input: string): string {
  return input
    .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/U\+([0-9a-fA-F]{4,6})/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#x([0-9a-fA-F]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)));
}

export interface ListTransformOptions {
  trimItems: boolean;
  removeEmpty: boolean;
  dedupe: boolean;
  lowercase: boolean;
  uppercase: boolean;
  sortMode: 'none' | 'asc' | 'desc' | 'numeric-asc' | 'length';
  reverse: boolean;
  transposeColumns: boolean;
  prefix: string;
  suffix: string;
  truncateLen: number;
  joinDelimiter: string;
}

export function transformListText(input: string, opts: ListTransformOptions): string {
  const rawLines = input.split(/\r?\n/);

  if (opts.transposeColumns) {
    const grid = rawLines.filter((l) => l.length > 0).map((l) => l.split(/[\t,]+/).map((c) => (opts.trimItems ? c.trim() : c)));
    const maxCols = Math.max(0, ...grid.map((r) => r.length));
    const transposed: string[] = [];
    for (let c = 0; c < maxCols; c++) {
      transposed.push(grid.map((r) => r[c] ?? '').join(opts.joinDelimiter === '\n' ? '\t' : opts.joinDelimiter));
    }
    return transposed.join('\n');
  }

  let items = rawLines.map((l) => (opts.trimItems ? l.trim() : l));
  if (opts.removeEmpty) items = items.filter((l) => l.length > 0);
  if (opts.lowercase) items = items.map((l) => l.toLowerCase());
  if (opts.uppercase) items = items.map((l) => l.toUpperCase());
  if (opts.dedupe) items = Array.from(new Set(items));

  if (opts.sortMode === 'asc') items.sort((a, b) => a.localeCompare(b));
  else if (opts.sortMode === 'desc') items.sort((a, b) => b.localeCompare(a));
  else if (opts.sortMode === 'numeric-asc') items.sort((a, b) => parseFloat(a) - parseFloat(b));
  else if (opts.sortMode === 'length') items.sort((a, b) => a.length - b.length);

  if (opts.reverse) items.reverse();
  if (opts.truncateLen > 0) items = items.map((l) => l.slice(0, opts.truncateLen));
  if (opts.prefix || opts.suffix) items = items.map((l) => `${opts.prefix}${l}${opts.suffix}`);

  return items.join(opts.joinDelimiter || '\n');
}

// ---------------------------------------------------------------------------
// 4. WEB & MARKUP (HTML ENTITIES, OTP, MIME, SLUG, UA, HTTP STATUS, DIFF, SAFELINK)
// ---------------------------------------------------------------------------

export function escapeHtmlEntities(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function unescapeHtmlEntities(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

const BASE32_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32ToBytes(base32: string): Uint8Array {
  const clean = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_CHARS.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function generateRandomBase32Secret(length = 32): string {
  const b = new Uint8Array(length);
  crypto.getRandomValues(b);
  return Array.from(b, (v) => BASE32_CHARS[v % BASE32_CHARS.length]).join('');
}

export function computeTotpCode(
  secretBase32: string,
  digits: 6 | 8 = 6,
  periodSec = 30,
  algorithm: 'SHA1' | 'SHA256' | 'SHA512' = 'SHA1',
  nowMs = Date.now()
): { code: string; remainingSec: number; counter: number; uri: string } {
  const key = base32ToBytes(secretBase32);
  const counter = Math.floor(nowMs / 1000 / periodSec);
  const remainingSec = periodSec - (Math.floor(nowMs / 1000) % periodSec);
  const msg = new Uint8Array(8);
  let tmp = counter;
  for (let i = 7; i >= 0; i--) {
    msg[i] = tmp & 0xff;
    tmp = Math.floor(tmp / 256);
  }
  const fn = algorithm === 'SHA256' ? sha256 : algorithm === 'SHA512' ? sha512 : sha1;
  const digest = hmac(fn, key, msg);
  const offset = digest[digest.length - 1] & 0x0f;
  const binCode =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  const mod = 10 ** digits;
  const code = String(binCode % mod).padStart(digits, '0');
  const cleanSecret = secretBase32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  const uri = `otpauth://totp/FikraLab:dev@fikralab?secret=${cleanSecret}&issuer=FikraLab&algorithm=${algorithm}&digits=${digits}&period=${periodSec}`;
  return { code, remainingSec, counter, uri };
}

export const MIME_TYPE_DB: { ext: string; mime: string; category: string }[] = [
  { ext: '.html', mime: 'text/html', category: 'Web' },
  { ext: '.css', mime: 'text/css', category: 'Web' },
  { ext: '.js', mime: 'text/javascript', category: 'Web' },
  { ext: '.mjs', mime: 'text/javascript', category: 'Web' },
  { ext: '.json', mime: 'application/json', category: 'Data' },
  { ext: '.jsonld', mime: 'application/ld+json', category: 'Data' },
  { ext: '.xml', mime: 'application/xml', category: 'Data' },
  { ext: '.yaml', mime: 'application/yaml', category: 'Data' },
  { ext: '.toml', mime: 'application/toml', category: 'Data' },
  { ext: '.csv', mime: 'text/csv', category: 'Data' },
  { ext: '.txt', mime: 'text/plain', category: 'Text' },
  { ext: '.md', mime: 'text/markdown', category: 'Text' },
  { ext: '.pdf', mime: 'application/pdf', category: 'Document' },
  { ext: '.doc', mime: 'application/msword', category: 'Document' },
  { ext: '.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', category: 'Document' },
  { ext: '.xls', mime: 'application/vnd.ms-excel', category: 'Document' },
  { ext: '.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', category: 'Document' },
  { ext: '.ppt', mime: 'application/vnd.ms-powerpoint', category: 'Document' },
  { ext: '.pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', category: 'Document' },
  { ext: '.png', mime: 'image/png', category: 'Image' },
  { ext: '.jpg', mime: 'image/jpeg', category: 'Image' },
  { ext: '.jpeg', mime: 'image/jpeg', category: 'Image' },
  { ext: '.gif', mime: 'image/gif', category: 'Image' },
  { ext: '.webp', mime: 'image/webp', category: 'Image' },
  { ext: '.svg', mime: 'image/svg+xml', category: 'Image' },
  { ext: '.avif', mime: 'image/avif', category: 'Image' },
  { ext: '.ico', mime: 'image/vnd.microsoft.icon', category: 'Image' },
  { ext: '.mp3', mime: 'audio/mpeg', category: 'Audio' },
  { ext: '.wav', mime: 'audio/wav', category: 'Audio' },
  { ext: '.ogg', mime: 'audio/ogg', category: 'Audio' },
  { ext: '.flac', mime: 'audio/flac', category: 'Audio' },
  { ext: '.mp4', mime: 'video/mp4', category: 'Video' },
  { ext: '.webm', mime: 'video/webm', category: 'Video' },
  { ext: '.mov', mime: 'video/quicktime', category: 'Video' },
  { ext: '.woff', mime: 'font/woff', category: 'Font' },
  { ext: '.woff2', mime: 'font/woff2', category: 'Font' },
  { ext: '.ttf', mime: 'font/ttf', category: 'Font' },
  { ext: '.otf', mime: 'font/otf', category: 'Font' },
  { ext: '.zip', mime: 'application/zip', category: 'Archive' },
  { ext: '.gz', mime: 'application/gzip', category: 'Archive' },
  { ext: '.tar', mime: 'application/x-tar', category: 'Archive' },
  { ext: '.7z', mime: 'application/x-7z-compressed', category: 'Archive' },
  { ext: '.wasm', mime: 'application/wasm', category: 'Binary' },
  { ext: '.bin', mime: 'application/octet-stream', category: 'Binary' },
  { ext: '.sql', mime: 'application/sql', category: 'Data' },
  { ext: '.graphql', mime: 'application/graphql', category: 'API' },
  { ext: '.proto', mime: 'text/x-protobuf', category: 'API' },
  { ext: '.pem', mime: 'application/x-pem-file', category: 'Security' },
  { ext: '.p12', mime: 'application/x-pkcs12', category: 'Security' },
];

export function slugifyText(input: string, separator = '-'): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, separator)
    .replace(new RegExp(`^\\${separator}+|\\${separator}+$`, 'g'), '');
}

export function parseUserAgentString(ua: string) {
  const browser =
    /Edg\/([\d.]+)/.exec(ua) ? { name: 'Microsoft Edge', version: RegExp.$1 } :
    /OPR\/([\d.]+)/.exec(ua) ? { name: 'Opera', version: RegExp.$1 } :
    /Chrome\/([\d.]+)/.exec(ua) ? { name: 'Google Chrome', version: RegExp.$1 } :
    /Firefox\/([\d.]+)/.exec(ua) ? { name: 'Mozilla Firefox', version: RegExp.$1 } :
    /Version\/([\d.]+).*Safari/.exec(ua) ? { name: 'Safari', version: RegExp.$1 } :
    { name: 'Unknown', version: '-' };

  const os =
    /Windows NT 10\.0/.test(ua) ? 'Windows 10 / 11' :
    /Mac OS X ([\d_]+)/.exec(ua) ? `macOS ${RegExp.$1.replace(/_/g, '.')}` :
    /Android ([\d.]+)/.exec(ua) ? `Android ${RegExp.$1}` :
    /iPhone OS ([\d_]+)/.exec(ua) ? `iOS ${RegExp.$1.replace(/_/g, '.')}` :
    /Linux/.test(ua) ? 'Linux' : 'Unknown';

  const engine =
    /AppleWebKit\/([\d.]+)/.exec(ua) ? `WebKit / Blink ${RegExp.$1}` :
    /Gecko\/([\d.]+)/.exec(ua) ? `Gecko ${RegExp.$1}` : 'Unknown';

  const deviceType = /Mobile|iPhone|Android.*Mobile/i.test(ua) ? 'Mobile' : /iPad|Tablet/i.test(ua) ? 'Tablet' : 'Desktop';
  const cpu = /arm64|aarch64/i.test(ua) ? 'ARM64' : /x86_64|win64|wow64|amd64/i.test(ua) ? 'x64' : 'Unknown';

  return { browser: `${browser.name} ${browser.version}`.trim(), os, engine, deviceType, cpu };
}

export const HTTP_STATUS_CODES: { code: number; title: string; group: '1xx' | '2xx' | '3xx' | '4xx' | '5xx'; desc: string }[] = [
  { code: 100, title: 'Continue', group: '1xx', desc: 'Initial part of request received; client should proceed.' },
  { code: 101, title: 'Switching Protocols', group: '1xx', desc: 'Server agrees to upgrade protocol (e.g. WebSocket).' },
  { code: 200, title: 'OK', group: '2xx', desc: 'Standard success response for HTTP requests.' },
  { code: 201, title: 'Created', group: '2xx', desc: 'Request succeeded and created one or more new resources.' },
  { code: 202, title: 'Accepted', group: '2xx', desc: 'Request accepted for async processing; not yet completed.' },
  { code: 204, title: 'No Content', group: '2xx', desc: 'Succeeded with intentionally empty response body.' },
  { code: 206, title: 'Partial Content', group: '2xx', desc: 'Delivering byte-range chunk of the requested resource.' },
  { code: 301, title: 'Moved Permanently', group: '3xx', desc: 'Resource URI changed permanently to Location header.' },
  { code: 302, title: 'Found', group: '3xx', desc: 'Temporary redirect to another URI.' },
  { code: 304, title: 'Not Modified', group: '3xx', desc: 'Cached resource matches ETag/If-Modified-Since; reuse cache.' },
  { code: 307, title: 'Temporary Redirect', group: '3xx', desc: 'Temporary redirect preserving HTTP method and body.' },
  { code: 308, title: 'Permanent Redirect', group: '3xx', desc: 'Permanent redirect preserving HTTP method and body.' },
  { code: 400, title: 'Bad Request', group: '4xx', desc: 'Malformed syntax, invalid parameters, or failed validation.' },
  { code: 401, title: 'Unauthorized', group: '4xx', desc: 'Authentication credentials missing or invalid.' },
  { code: 403, title: 'Forbidden', group: '4xx', desc: 'Authenticated identity lacks permission for this resource.' },
  { code: 404, title: 'Not Found', group: '4xx', desc: 'Target resource does not exist at this endpoint.' },
  { code: 405, title: 'Method Not Allowed', group: '4xx', desc: 'HTTP method is unsupported on this route.' },
  { code: 409, title: 'Conflict', group: '4xx', desc: 'Request conflicts with current resource state or version.' },
  { code: 413, title: 'Content Too Large', group: '4xx', desc: 'Payload exceeds server size limits.' },
  { code: 415, title: 'Unsupported Media Type', group: '4xx', desc: 'Content-Type media format is rejected by server.' },
  { code: 422, title: 'Unprocessable Content', group: '4xx', desc: 'Valid syntax, but semantic validation rules failed.' },
  { code: 429, title: 'Too Many Requests', group: '4xx', desc: 'Rate limit exceeded; honor Retry-After header.' },
  { code: 500, title: 'Internal Server Error', group: '5xx', desc: 'Unhandled exception or server-side failure.' },
  { code: 501, title: 'Not Implemented', group: '5xx', desc: 'Server lacks functionality required to fulfill request.' },
  { code: 502, title: 'Bad Gateway', group: '5xx', desc: 'Invalid response received from upstream server.' },
  { code: 503, title: 'Service Unavailable', group: '5xx', desc: 'Server overloaded or down for maintenance.' },
  { code: 504, title: 'Gateway Timeout', group: '5xx', desc: 'Upstream server failed to respond in time.' },
];

export interface JsonDiffEntry {
  path: string;
  type: 'added' | 'removed' | 'changed' | 'same';
  left?: unknown;
  right?: unknown;
}

export function diffJsonObjects(left: unknown, right: unknown, path = '$'): JsonDiffEntry[] {
  if (Object.is(left, right)) return [];
  if (typeof left !== typeof right || left === null || right === null || Array.isArray(left) !== Array.isArray(right)) {
    return [{ path, type: 'changed', left, right }];
  }
  if (Array.isArray(left) && Array.isArray(right)) {
    const out: JsonDiffEntry[] = [];
    const max = Math.max(left.length, right.length);
    for (let i = 0; i < max; i++) {
      if (i >= left.length) out.push({ path: `${path}[${i}]`, type: 'added', right: right[i] });
      else if (i >= right.length) out.push({ path: `${path}[${i}]`, type: 'removed', left: left[i] });
      else out.push(...diffJsonObjects(left[i], right[i], `${path}[${i}]`));
    }
    return out;
  }
  if (typeof left === 'object' && typeof right === 'object') {
    const lObj = left as Record<string, unknown>;
    const rObj = right as Record<string, unknown>;
    const keys = Array.from(new Set([...Object.keys(lObj), ...Object.keys(rObj)])).sort();
    const out: JsonDiffEntry[] = [];
    for (const k of keys) {
      const childPath = path === '$' ? `$.${k}` : `${path}.${k}`;
      if (!(k in lObj)) out.push({ path: childPath, type: 'added', right: rObj[k] });
      else if (!(k in rObj)) out.push({ path: childPath, type: 'removed', left: lObj[k] });
      else out.push(...diffJsonObjects(lObj[k], rObj[k], childPath));
    }
    return out;
  }
  return [{ path, type: 'changed', left, right }];
}

export function decodeOutlookSafelink(rawUrl: string): { targetUrl: string; params: Record<string, string> } {
  const u = new URL(rawUrl.trim());
  const params: Record<string, string> = {};
  u.searchParams.forEach((v, k) => {
    params[k] = v;
  });
  const encodedTarget = u.searchParams.get('url');
  if (!encodedTarget) {
    throw new Error('No "url=" parameter found in this URL.');
  }
  return { targetUrl: decodeURIComponent(encodedTarget), params };
}

// ---------------------------------------------------------------------------
// 5. DEVOPS, CRON, SQL, CHMOD, DOCKER, IPv4, MAC, IPv6 ULA
// ---------------------------------------------------------------------------

export const GIT_CHEATSHEET: { section: string; command: string; desc: string }[] = [
  { section: 'Setup & Clone', command: 'git init', desc: 'Initialize a new local Git repository' },
  { section: 'Setup & Clone', command: 'git clone <url> --depth 1', desc: 'Shallow clone repository latest commit' },
  { section: 'Stage & Commit', command: 'git status -s', desc: 'Compact working tree status overview' },
  { section: 'Stage & Commit', command: 'git add -p', desc: 'Interactively stage hunks of changes' },
  { section: 'Stage & Commit', command: 'git commit --amend --no-edit', desc: 'Add staged changes to previous commit' },
  { section: 'Branches', command: 'git switch -c <branch>', desc: 'Create and switch to a new branch' },
  { section: 'Branches', command: 'git branch -D <branch>', desc: 'Force-delete a local branch' },
  { section: 'Sync & Rebase', command: 'git fetch --prune', desc: 'Fetch remote updates and prune deleted branches' },
  { section: 'Sync & Rebase', command: 'git rebase -i HEAD~3', desc: 'Interactive squash/reorder last 3 commits' },
  { section: 'Undo & Recover', command: 'git reset --soft HEAD~1', desc: 'Undo last commit keeping files staged' },
  { section: 'Undo & Recover', command: 'git reflog', desc: 'Inspect HEAD history to rescue lost commits' },
  { section: 'Stash', command: 'git stash push -m "wip"', desc: 'Save uncommitted work with a descriptive label' },
  { section: 'Stash', command: 'git stash pop', desc: 'Re-apply and drop latest stashed work' },
  { section: 'Inspect', command: 'git log --oneline --graph --decorate -n 20', desc: 'Visual commit graph for recent commits' },
];

function expandCronField(field: string, min: number, max: number): number[] {
  const vals = new Set<number>();
  for (const part of field.split(',')) {
    const [rangePart, stepPart] = part.split('/');
    const step = stepPart ? Math.max(1, parseInt(stepPart, 10)) : 1;
    let start = min;
    let end = max;
    if (rangePart !== '*') {
      if (rangePart.includes('-')) {
        const [a, b] = rangePart.split('-').map((x) => parseInt(x, 10));
        start = Math.max(min, a);
        end = Math.min(max, b);
      } else {
        start = end = parseInt(rangePart, 10);
      }
    }
    if (Number.isNaN(start) || Number.isNaN(end)) return [];
    for (let v = start; v <= end; v += step) vals.add(v);
  }
  return Array.from(vals).sort((a, b) => a - b);
}

const CRON_ALIASES: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
};

export function parseCronExpression(expr: string, count = 5): {
  valid: boolean;
  normalized: string;
  summary: string;
  nextRuns: string[];
} {
  const trimmed = expr.trim();
  const normalized = CRON_ALIASES[trimmed.toLowerCase()] ?? trimmed;
  const parts = normalized.split(/\s+/);
  if (parts.length !== 5) {
    return { valid: false, normalized, summary: 'Expected 5 cron fields: minute hour day month weekday', nextRuns: [] };
  }
  const [mF, hF, domF, monF, dowF] = parts;
  const mins = expandCronField(mF, 0, 59);
  const hours = expandCronField(hF, 0, 23);
  const doms = expandCronField(domF, 1, 31);
  const mons = expandCronField(monF, 1, 12);
  const dows = expandCronField(dowF, 0, 6);
  if (!mins.length || !hours.length || !doms.length || !mons.length || !dows.length) {
    return { valid: false, normalized, summary: 'Invalid numeric range in cron expression', nextRuns: [] };
  }

  const mSet = new Set(mins);
  const hSet = new Set(hours);
  const domSet = new Set(doms);
  const monSet = new Set(mons);
  const dowSet = new Set(dows);

  const summaryBits: string[] = [];
  if (mF.startsWith('*/')) summaryBits.push(`Every ${mF.slice(2)} minutes`);
  else if (mF === '*') summaryBits.push('Every minute');
  else summaryBits.push(`At minute ${mF}`);
  if (hF !== '*') summaryBits.push(`past hour ${hF}`);
  if (domF !== '*') summaryBits.push(`on day-of-month ${domF}`);
  if (monF !== '*') summaryBits.push(`in month ${monF}`);
  if (dowF !== '*') summaryBits.push(`on weekday ${dowF}`);

  const nextRuns: string[] = [];
  const cursor = new Date();
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);
  let guard = 0;
  while (nextRuns.length < count && guard < 120000) {
    guard++;
    if (
      monSet.has(cursor.getMonth() + 1) &&
      domSet.has(cursor.getDate()) &&
      dowSet.has(cursor.getDay()) &&
      hSet.has(cursor.getHours()) &&
      mSet.has(cursor.getMinutes())
    ) {
      nextRuns.push(cursor.toISOString().replace('T', ' ').slice(0, 16) + ' UTC');
    }
    cursor.setMinutes(cursor.getMinutes() + 1);
  }

  return {
    valid: true,
    normalized,
    summary: summaryBits.join(', '),
    nextRuns,
  };
}

export function convertJsonToCsv(rawJson: string, delimiter = ','): string {
  const parsed = JSON.parse(rawJson);
  const rows: Record<string, unknown>[] = Array.isArray(parsed) ? parsed : [parsed];
  const flatten = (obj: unknown, prefix = '', acc: Record<string, string> = {}): Record<string, string> => {
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        const key = prefix ? `${prefix}.${k}` : k;
        if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, acc);
        else acc[key] = Array.isArray(v) ? JSON.stringify(v) : String(v ?? '');
      }
    } else {
      acc[prefix || 'value'] = String(obj ?? '');
    }
    return acc;
  };
  const flatRows = rows.map((r) => flatten(r));
  const headers = Array.from(new Set(flatRows.flatMap((r) => Object.keys(r))));
  const esc = (s: string) => {
    if (s.includes(delimiter) || s.includes('"') || s.includes('\n')) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  return [
    headers.map(esc).join(delimiter),
    ...flatRows.map((r) => headers.map((h) => esc(r[h] ?? '')).join(delimiter)),
  ].join('\n');
}

export function formatSqlQuery(sql: string, dialect: 'sql' | 'postgresql' | 'mysql' | 'sqlite' | 'tsql'): string {
  return formatSql(sql, { language: dialect, tabWidth: 2, keywordCase: 'upper' });
}

export function convertDockerRunToCompose(cli: string): string {
  const cleaned = cli.replace(/\\\r?\n/g, ' ').trim();
  const tokens: string[] = [];
  const regex = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(cleaned)) !== null) {
    tokens.push(m[1] ?? m[2] ?? m[3]);
  }
  let idx = 0;
  if (tokens[0] === 'docker') idx++;
  if (tokens[idx] === 'run') idx++;

  let name = 'app';
  let image = '';
  const ports: string[] = [];
  const volumes: string[] = [];
  const environment: string[] = [];
  let restart = '';
  const networks: string[] = [];
  const cmdParts: string[] = [];

  for (; idx < tokens.length; idx++) {
    const tok = tokens[idx];
    if (!image) {
      if (tok === '-p' || tok === '--publish') { ports.push(tokens[++idx] ?? ''); continue; }
      if (tok.startsWith('--publish=')) { ports.push(tok.slice(10)); continue; }
      if (tok === '-v' || tok === '--volume') { volumes.push(tokens[++idx] ?? ''); continue; }
      if (tok === '-e' || tok === '--env') { environment.push(tokens[++idx] ?? ''); continue; }
      if (tok === '--name') { name = tokens[++idx] ?? 'app'; continue; }
      if (tok.startsWith('--name=')) { name = tok.slice(7); continue; }
      if (tok === '--restart') { restart = tokens[++idx] ?? 'always'; continue; }
      if (tok.startsWith('--restart=')) { restart = tok.slice(10); continue; }
      if (tok === '--network' || tok === '--net') { networks.push(tokens[++idx] ?? ''); continue; }
      if (tok === '-d' || tok === '--detach' || tok === '--rm' || tok === '-it' || tok === '-i' || tok === '-t') continue;
      if (tok.startsWith('-')) { idx++; continue; }
      image = tok;
    } else {
      cmdParts.push(tok);
    }
  }

  const serviceObj: Record<string, unknown> = { image: image || 'nginx:latest' };
  if (name !== 'app') serviceObj.container_name = name;
  if (restart) serviceObj.restart = restart;
  if (ports.length) serviceObj.ports = ports;
  if (volumes.length) serviceObj.volumes = volumes;
  if (environment.length) serviceObj.environment = environment;
  if (networks.length) serviceObj.networks = networks;
  if (cmdParts.length) serviceObj.command = cmdParts.join(' ');

  const compose: Record<string, unknown> = {
    services: {
      [name.replace(/[^a-zA-Z0-9_-]/g, '_') || 'app']: serviceObj,
    },
  };
  if (networks.length) {
    compose.networks = Object.fromEntries(networks.map((n) => [n, { external: true }]));
  }
  return yaml.dump(compose, { indent: 2, lineWidth: 100 });
}

export function formatXmlText(xml: string, minify = false): string {
  const clean = xml.trim().replace(/>\s+</g, '><');
  if (minify) return clean;
  const tokens = clean.replace(/(>)(<)(\/*)/g, '$1\n$2$3').split('\n');
  let pad = 0;
  return tokens
    .map((line) => {
      let indent = 0;
      if (/.+<\/\w[^>]*>$/.test(line)) indent = 0;
      else if (/^<\/\w/.test(line) && pad > 0) pad -= 1;
      else if (/^<\w([^>]*[^/])?>.*$/.test(line) && !/^<\?/.test(line)) indent = 1;
      const out = '  '.repeat(pad) + line;
      pad += indent;
      return out;
    })
    .join('\n');
}

export function normalizeEmailAddresses(raw: string, collapseGmailDots = true, stripPlusAlias = true): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((e) => e.trim())
    .filter(Boolean)
    .map((email) => {
      const at = email.indexOf('@');
      if (at < 0) return email.toLowerCase();
      let local = email.slice(0, at).toLowerCase();
      const domain = email.slice(at + 1).toLowerCase();
      if (stripPlusAlias) {
        const plus = local.indexOf('+');
        if (plus >= 0) local = local.slice(0, plus);
      }
      if (collapseGmailDots && (domain === 'gmail.com' || domain === 'googlemail.com')) {
        local = local.replace(/\./g, '');
      }
      return `${local}@${domain}`;
    });
}

export function ipv4ToInt(ip: string): number | null {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return null;
  let val = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (n < 0 || n > 255) return null;
    val = (val << 8) | n;
  }
  return val >>> 0;
}

export function intToIpv4(num: number): string {
  const n = num >>> 0;
  return `${(n >>> 24) & 255}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`;
}

export function calculateIpv4Subnet(cidrOrIp: string, overridePrefix?: number) {
  const [ipPart, maskPart] = cidrOrIp.trim().split('/');
  const ipInt = ipv4ToInt(ipPart);
  if (ipInt === null) throw new Error('Invalid IPv4 address');
  const prefix = overridePrefix ?? (maskPart !== undefined ? Number(maskPart) : 24);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    throw new Error('CIDR prefix must be between 0 and 32');
  }
  const maskInt = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const wildcardInt = (~maskInt) >>> 0;
  const networkInt = (ipInt & maskInt) >>> 0;
  const broadcastInt = (networkInt | wildcardInt) >>> 0;
  const totalHosts = 2 ** (32 - prefix);
  const usableHosts = prefix >= 31 ? (prefix === 32 ? 1 : 2) : Math.max(0, totalHosts - 2);
  const firstUsable = prefix >= 31 ? networkInt : (networkInt + 1) >>> 0;
  const lastUsable = prefix >= 31 ? broadcastInt : (broadcastInt - 1) >>> 0;

  return {
    cidr: `${intToIpv4(networkInt)}/${prefix}`,
    networkAddress: intToIpv4(networkInt),
    broadcastAddress: intToIpv4(broadcastInt),
    subnetMask: intToIpv4(maskInt),
    wildcardMask: intToIpv4(wildcardInt),
    firstUsable: intToIpv4(firstUsable),
    lastUsable: intToIpv4(lastUsable),
    totalAddresses: totalHosts,
    usableHosts,
    ipClass: ipInt < 0x80000000 ? 'A' : ipInt < 0xc0000000 ? 'B' : ipInt < 0xe0000000 ? 'C' : ipInt < 0xf0000000 ? 'D (Multicast)' : 'E',
    binaryMask: maskInt.toString(2).padStart(32, '0').replace(/(.{8})/g, '$1.').slice(0, -1),
  };
}

export function convertIpv4Formats(ip: string) {
  const n = ipv4ToInt(ip);
  if (n === null) throw new Error('Invalid IPv4 address');
  const hex = n.toString(16).padStart(8, '0').toUpperCase();
  const octets = ip.trim().split('.').map(Number);
  return {
    dotted: intToIpv4(n),
    decimal: String(n),
    binary: octets.map((o) => o.toString(2).padStart(8, '0')).join('.'),
    hex: `0x${hex}`,
    ipv6Mapped: `::ffff:${hex.slice(0, 4).toLowerCase()}:${hex.slice(4).toLowerCase()}`,
    reverseDns: `${octets.slice().reverse().join('.')}.in-addr.arpa`,
  };
}

export function ipv4RangeToCidrs(startIp: string, endIp: string): { cidrs: string[]; count: number } {
  const parsedStart = ipv4ToInt(startIp);
  const parsedEnd = ipv4ToInt(endIp);
  if (parsedStart === null || parsedEnd === null) throw new Error('Enter valid start and end IPv4 addresses');
  let start: number = Math.min(parsedStart, parsedEnd);
  const end: number = Math.max(parsedStart, parsedEnd);
  const cidrs: string[] = [];
  const totalCount = end - start + 1;
  while (start <= end) {
    let maxSize = 32;
    while (maxSize > 0) {
      const mask: number = (0xffffffff << (32 - (maxSize - 1))) >>> 0;
      const netBase: number = (start & mask) >>> 0;
      if (netBase !== start) break;
      maxSize--;
    }
    const maxDiff = 32 - Math.floor(Math.log2(end - start + 1));
    const prefix = Math.max(maxSize, maxDiff);
    cidrs.push(`${intToIpv4(start)}/${prefix}`);
    const step = 2 ** (32 - prefix);
    if (start + step > 0xffffffff) break;
    start = (start + step) >>> 0;
  }
  return { cidrs, count: totalCount };
}

const MAC_OUI_VENDORS: Record<string, string> = {
  '00:50:56': 'VMware, Inc.',
  '00:0C:29': 'VMware, Inc.',
  '08:00:27': 'Oracle VirtualBox',
  '52:54:00': 'QEMU / KVM Virtual NIC',
  '00:15:5D': 'Microsoft Hyper-V',
  '02:42:AC': 'Docker Container Network',
  'B8:27:EB': 'Raspberry Pi Foundation',
  'DC:A6:32': 'Raspberry Pi Trading Ltd',
  'E4:5F:01': 'Raspberry Pi Trading Ltd',
  '28:CF:E9': 'Apple, Inc.',
  '3C:22:FB': 'Apple, Inc.',
  'F0:18:98': 'Apple, Inc.',
  'A4:83:E7': 'Apple, Inc.',
  '00:1A:11': 'Google, Inc.',
  '3C:5A:B4': 'Google, Inc.',
  'F8:FF:C2': 'Apple, Inc.',
  '00:1B:63': 'Apple, Inc.',
  '00:0E:C6': 'ASIX Electronics',
  'D8:3A:DD': 'Raspberry Pi Trading Ltd',
  '00:E0:4C': 'Realtek Semiconductor',
  'EC:08:6B': 'TP-Link Technologies',
  '18:D6:C7': 'TP-Link Technologies',
  '00:25:90': 'Super Micro Computer',
  '3C:FD:FE': 'Intel Corporate',
  '00:1B:21': 'Intel Corporate',
  'AC:DE:48': 'IEEE Private / Apple',
  'FC:FB:FB': 'Cisco Systems, Inc.',
  '00:1E:13': 'Cisco Systems, Inc.',
  '74:83:C2': 'Ubiquiti Inc.',
  'F0:9F:C2': 'Ubiquiti Inc.',
};

export function lookupMacVendor(mac: string): {
  valid: boolean;
  normalized: string;
  oui: string;
  vendor: string;
  administration: 'Universal (OUI)' | 'Locally Administered';
  cast: 'Unicast' | 'Multicast';
} {
  const hex = mac.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  if (hex.length !== 12) {
    return { valid: false, normalized: '', oui: '', vendor: '', administration: 'Universal (OUI)', cast: 'Unicast' };
  }
  const octets = hex.match(/.{2}/g) as string[];
  const normalized = octets.join(':');
  const oui = octets.slice(0, 3).join(':');
  const firstByte = parseInt(octets[0], 16);
  const isLocal = (firstByte & 0x02) !== 0;
  const isMulticast = (firstByte & 0x01) !== 0;
  return {
    valid: true,
    normalized,
    oui,
    vendor: MAC_OUI_VENDORS[oui] ?? (isLocal ? 'Locally Administered / Randomized MAC' : 'Unlisted IEEE OUI Vendor'),
    administration: isLocal ? 'Locally Administered' : 'Universal (OUI)',
    cast: isMulticast ? 'Multicast' : 'Unicast',
  };
}

export function generateMacAddresses(quantity: number, prefix = '', separator: ':' | '-' | '.' | '' = ':', uppercase = true): string[] {
  const n = Math.max(1, Math.min(50, quantity || 5));
  const cleanPrefix = prefix.replace(/[^0-9a-fA-F]/g, '').slice(0, 10);
  const results: string[] = [];
  for (let i = 0; i < n; i++) {
    const b = new Uint8Array(6);
    crypto.getRandomValues(b);
    b[0] = (b[0] & 0xfe) | 0x02; // unicast locally administered by default
    let hex = Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('');
    if (cleanPrefix) {
      hex = cleanPrefix + hex.slice(cleanPrefix.length);
    }
    hex = uppercase ? hex.toUpperCase() : hex.toLowerCase();
    if (separator === '.') {
      results.push((hex.match(/.{4}/g) ?? []).join('.'));
    } else if (separator) {
      results.push((hex.match(/.{2}/g) ?? []).join(separator));
    } else {
      results.push(hex);
    }
  }
  return results;
}

export function generateIpv6Ula(): {
  prefix: string;
  firstSubnet: string;
  gatewayExample: string;
  rangeEnd: string;
} {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  const g = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
  const prefix = `fd${g[0]}:${g[1]}${g[2]}:${g[3]}${g[4]}::/48`;
  const base = `fd${g[0]}:${g[1]}${g[2]}:${g[3]}${g[4]}`;
  return {
    prefix,
    firstSubnet: `${base}:0001::/64`,
    gatewayExample: `${base}:0001::1`,
    rangeEnd: `${base}:ffff:ffff:ffff:ffff:ffff`,
  };
}

// ---------------------------------------------------------------------------
// 6. SAFE MATH EVALUATOR (RECURSIVE DESCENT, ZERO eval / Function)
// ---------------------------------------------------------------------------

export function evaluateMathSafe(expr: string): number {
  const src = expr.trim();
  if (!src) throw new Error('Enter a mathematical expression');

  const tokens: string[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (/[0-9.]/.test(ch)) {
      let num = '';
      while (i < src.length && /[0-9.eE]/.test(src[i])) {
        num += src[i++];
        if ((num.endsWith('e') || num.endsWith('E')) && (src[i] === '+' || src[i] === '-')) {
          num += src[i++];
        }
      }
      tokens.push(num);
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let id = '';
      while (i < src.length && /[a-zA-Z0-9_]/.test(src[i])) id += src[i++];
      tokens.push(id);
      continue;
    }
    if ('+-*/%^(),'.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    throw new Error(`Unexpected character "${ch}"`);
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  const parseExpr = (): number => {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = next();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = next();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero');
        left /= right;
      } else left %= right;
    }
    return left;
  };

  const parsePower = (): number => {
    const base: number = parseUnary();
    if (peek() === '^') {
      next();
      return Math.pow(base, parsePower());
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek() === '-') { next(); return -parseUnary(); }
    if (peek() === '+') { next(); return parseUnary(); }
    return parsePrimary();
  };

  const FNS: Record<string, (...args: number[]) => number> = {
    sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, round: Math.round,
    floor: Math.floor, ceil: Math.ceil, sin: Math.sin, cos: Math.cos,
    tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
    log: Math.log10, ln: Math.log, log2: Math.log2, exp: Math.exp,
    pow: Math.pow, min: Math.min, max: Math.max,
  };
  const CONSTS: Record<string, number> = {
    pi: Math.PI, PI: Math.PI, e: Math.E, E: Math.E, tau: Math.PI * 2,
  };

  const parsePrimary = (): number => {
    const tok = next();
    if (!tok) throw new Error('Unexpected end of expression');
    if (tok === '(') {
      const v = parseExpr();
      if (next() !== ')') throw new Error('Missing closing parenthesis');
      return v;
    }
    if (/^[0-9.]/.test(tok)) {
      const n = Number(tok);
      if (Number.isNaN(n)) throw new Error(`Invalid number "${tok}"`);
      return n;
    }
    if (tok in CONSTS) return CONSTS[tok];
    if (tok in FNS && peek() === '(') {
      next();
      const args: number[] = [];
      if (peek() !== ')') {
        args.push(parseExpr());
        while (peek() === ',') {
          next();
          args.push(parseExpr());
        }
      }
      if (next() !== ')') throw new Error(`Missing ")" after ${tok}(...)`);
      return FNS[tok](...args);
    }
    throw new Error(`Unknown symbol "${tok}"`);
  };

  const result = parseExpr();
  if (pos < tokens.length) throw new Error(`Unexpected token "${tokens[pos]}"`);
  return result;
}

export function convertTemperatures(value: number, fromUnit: 'K' | 'C' | 'F' | 'R' | 'De' | 'N' | 'Re' | 'Ro') {
  let kelvin = value;
  switch (fromUnit) {
    case 'K': kelvin = value; break;
    case 'C': kelvin = value + 273.15; break;
    case 'F': kelvin = (value + 459.67) * (5 / 9); break;
    case 'R': kelvin = value * (5 / 9); break;
    case 'De': kelvin = 373.15 - value * (2 / 3); break;
    case 'N': kelvin = value * (100 / 33) + 273.15; break;
    case 'Re': kelvin = value * 1.25 + 273.15; break;
    case 'Ro': kelvin = (value - 7.5) * (40 / 21) + 273.15; break;
  }
  const c = kelvin - 273.15;
  const r = (n: number) => Number(n.toFixed(4));
  return {
    K: r(kelvin),
    C: r(c),
    F: r(c * 1.8 + 32),
    R: r(kelvin * 1.8),
    De: r((100 - c) * 1.5),
    N: r(c * 0.33),
    Re: r(c * 0.8),
    Ro: r(c * (21 / 40) + 7.5),
  };
}

// ---------------------------------------------------------------------------
// 7. TEXT, EMOJI, DIFF, ASCII ART, PHONE, IBAN
// ---------------------------------------------------------------------------

const LOREM_WORDS = [
  'lorem', 'ipsum', 'dolor', 'sit', 'amet', 'consectetur', 'adipiscing', 'elit',
  'sed', 'do', 'eiusmod', 'tempor', 'incididunt', 'ut', 'labore', 'et', 'dolore',
  'magna', 'aliqua', 'enim', 'ad', 'minim', 'veniam', 'quis', 'nostrud',
  'exercitation', 'ullamco', 'laboris', 'nisi', 'aliquip', 'ex', 'ea', 'commodo',
  'consequat', 'duis', 'aute', 'irure', 'in', 'reprehenderit', 'voluptate', 'velit',
  'esse', 'cillum', 'fugiat', 'nulla', 'pariatur', 'excepteur', 'sint', 'occaecat',
];

export function generateLoremIpsumText(paragraphs: number, sentencesPerPara: number, wordsPerSentence: number, asHtml = false, startClassic = true): string {
  const paras: string[] = [];
  let cursor = 0;
  const pick = () => {
    const w = LOREM_WORDS[cursor % LOREM_WORDS.length];
    cursor += 3;
    return w;
  };
  for (let p = 0; p < paragraphs; p++) {
    const sentences: string[] = [];
    for (let s = 0; s < sentencesPerPara; s++) {
      if (p === 0 && s === 0 && startClassic) {
        sentences.push('Lorem ipsum dolor sit amet, consectetur adipiscing elit.');
      } else {
        const ws = Array.from({ length: Math.max(4, wordsPerSentence) }, pick);
        ws[0] = ws[0].charAt(0).toUpperCase() + ws[0].slice(1);
        sentences.push(`${ws.join(' ')}.`);
      }
    }
    const text = sentences.join(' ');
    paras.push(asHtml ? `<p>${text}</p>` : text);
  }
  return paras.join('\n\n');
}

export const EMOJI_CATALOG: { emoji: string; name: string; keywords: string }[] = [
  { emoji: '🚀', name: 'Rocket', keywords: 'launch ship deploy space' },
  { emoji: '⚡', name: 'High Voltage', keywords: 'fast power zap energy' },
  { emoji: '🔥', name: 'Fire', keywords: 'hot flame lit' },
  { emoji: '✅', name: 'Check Mark', keywords: 'done ok pass success' },
  { emoji: '❌', name: 'Cross Mark', keywords: 'error fail close' },
  { emoji: '⚠️', name: 'Warning', keywords: 'alert caution hazard' },
  { emoji: '🔒', name: 'Locked', keywords: 'security encrypt key' },
  { emoji: '🔓', name: 'Unlocked', keywords: 'decrypt open security' },
  { emoji: '🔑', name: 'Key', keywords: 'token secret password' },
  { emoji: '🛡️', name: 'Shield', keywords: 'protect security guard' },
  { emoji: '💻', name: 'Laptop', keywords: 'code computer developer' },
  { emoji: '⚙️', name: 'Gear', keywords: 'settings config system' },
  { emoji: '🧪', name: 'Test Tube', keywords: 'test lab experiment' },
  { emoji: '🐛', name: 'Bug', keywords: 'issue debug error' },
  { emoji: '📦', name: 'Package', keywords: 'npm build deploy bundle' },
  { emoji: '📁', name: 'Folder', keywords: 'directory files' },
  { emoji: '📄', name: 'Page', keywords: 'document file pdf' },
  { emoji: '🔍', name: 'Magnifying Glass', keywords: 'search find inspect' },
  { emoji: '🌐', name: 'Globe', keywords: 'web internet network world' },
  { emoji: '📡', name: 'Satellite', keywords: 'api signal broadcast' },
  { emoji: '⏱️', name: 'Stopwatch', keywords: 'time speed timer' },
  { emoji: '📊', name: 'Bar Chart', keywords: 'analytics metrics stats' },
  { emoji: '🎉', name: 'Party Popper', keywords: 'celebrate release' },
  { emoji: '💡', name: 'Light Bulb', keywords: 'idea tip spark' },
  { emoji: '✨', name: 'Sparkles', keywords: 'magic polish clean' },
  { emoji: '🔖', name: 'Bookmark', keywords: 'save tag pin' },
  { emoji: '🧩', name: 'Puzzle', keywords: 'plugin extension module' },
  { emoji: '🐳', name: 'Whale', keywords: 'docker container' },
  { emoji: '🐧', name: 'Penguin', keywords: 'linux server' },
  { emoji: '☕', name: 'Coffee', keywords: 'java break' },
];

export interface TextDiffLine {
  type: 'same' | 'added' | 'removed';
  text: string;
  leftLine?: number;
  rightLine?: number;
}

export function diffTextLines(leftText: string, rightText: string): TextDiffLine[] {
  const a = leftText.split(/\r?\n/);
  const b = rightText.split(/\r?\n/);
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: TextDiffLine[] = [];
  let i = 0; let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ type: 'same', text: a[i], leftLine: i + 1, rightLine: j + 1 });
      i++; j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'removed', text: a[i], leftLine: i + 1 });
      i++;
    } else {
      out.push({ type: 'added', text: b[j], rightLine: j + 1 });
      j++;
    }
  }
  while (i < m) { out.push({ type: 'removed', text: a[i], leftLine: i + 1 }); i++; }
  while (j < n) { out.push({ type: 'added', text: b[j], rightLine: j + 1 }); j++; }
  return out;
}

const ASCII_FONT_5X5: Record<string, string[]> = {
  A: [' ███ ', '█   █', '█████', '█   █', '█   █'],
  B: ['████ ', '█   █', '████ ', '█   █', '████ '],
  C: [' ████', '█    ', '█    ', '█    ', ' ████'],
  D: ['████ ', '█   █', '█   █', '█   █', '████ '],
  E: ['█████', '█    ', '████ ', '█    ', '█████'],
  F: ['█████', '█    ', '████ ', '█    ', '█    '],
  G: [' ████', '█    ', '█  ██', '█   █', ' ████'],
  H: ['█   █', '█   █', '█████', '█   █', '█   █'],
  I: ['█████', '  █  ', '  █  ', '  █  ', '█████'],
  J: ['█████', '   █ ', '   █ ', '█  █ ', ' ██  '],
  K: ['█   █', '█  █ ', '███  ', '█  █ ', '█   █'],
  L: ['█    ', '█    ', '█    ', '█    ', '█████'],
  M: ['█   █', '██ ██', '█ █ █', '█   █', '█   █'],
  N: ['█   █', '██  █', '█ █ █', '█  ██', '█   █'],
  O: [' ███ ', '█   █', '█   █', '█   █', ' ███ '],
  P: ['████ ', '█   █', '████ ', '█    ', '█    '],
  Q: [' ███ ', '█   █', '█ █ █', '█  █ ', ' ██ █'],
  R: ['████ ', '█   █', '████ ', '█  █ ', '█   █'],
  S: [' ████', '█    ', ' ███ ', '    █', '████ '],
  T: ['█████', '  █  ', '  █  ', '  █  ', '  █  '],
  U: ['█   █', '█   █', '█   █', '█   █', ' ███ '],
  V: ['█   █', '█   █', '█   █', ' █ █ ', '  █  '],
  W: ['█   █', '█   █', '█ █ █', '██ ██', '█   █'],
  X: ['█   █', ' █ █ ', '  █  ', ' █ █ ', '█   █'],
  Y: ['█   █', ' █ █ ', '  █  ', '  █  ', '  █  '],
  Z: ['█████', '   █ ', '  █  ', ' █   ', '█████'],
  '0': [' ███ ', '█  ██', '█ █ █', '██  █', ' ███ '],
  '1': ['  █  ', ' ██  ', '  █  ', '  █  ', '█████'],
  '2': ['████ ', '    █', ' ███ ', '█    ', '█████'],
  '3': ['████ ', '    █', ' ███ ', '    █', '████ '],
  '4': ['█   █', '█   █', '█████', '    █', '    █'],
  '5': ['█████', '█    ', '████ ', '    █', '████ '],
  '6': [' ████', '█    ', '████ ', '█   █', ' ███ '],
  '7': ['█████', '   █ ', '  █  ', ' █   ', ' █   '],
  '8': [' ███ ', '█   █', ' ███ ', '█   █', ' ███ '],
  '9': [' ███ ', '█   █', ' ████', '    █', '████ '],
  '-': ['     ', '     ', '█████', '     ', '     '],
  '!': ['  █  ', '  █  ', '  █  ', '     ', '  █  '],
  '.': ['     ', '     ', '     ', '     ', '  █  '],
  ' ': ['   ', '   ', '   ', '   ', '   '],
};

export function renderAsciiArt(text: string, style: 'block' | 'hash' | 'slant' = 'block'): string {
  const chars = Array.from((text || 'FIKRA').toUpperCase().slice(0, 24));
  const rows = ['', '', '', '', ''];
  for (let r = 0; r < 5; r++) {
    const padLeft = style === 'slant' ? ' '.repeat(4 - r) : '';
    const line = chars
      .map((ch) => {
        const glyph = ASCII_FONT_5X5[ch] ?? ASCII_FONT_5X5[' '];
        const raw = glyph[r];
        if (style === 'hash') return raw.replace(/█/g, '#');
        return raw;
      })
      .join('  ');
    rows[r] = padLeft + line;
  }
  return rows.join('\n');
}

const CALLING_CODES: { code: string; country: string; iso: string }[] = [
  { code: '212', country: 'Morocco', iso: 'MA' },
  { code: '1', country: 'United States / Canada', iso: 'US/CA' },
  { code: '33', country: 'France', iso: 'FR' },
  { code: '34', country: 'Spain', iso: 'ES' },
  { code: '44', country: 'United Kingdom', iso: 'GB' },
  { code: '49', country: 'Germany', iso: 'DE' },
  { code: '39', country: 'Italy', iso: 'IT' },
  { code: '31', country: 'Netherlands', iso: 'NL' },
  { code: '32', country: 'Belgium', iso: 'BE' },
  { code: '41', country: 'Switzerland', iso: 'CH' },
  { code: '971', country: 'United Arab Emirates', iso: 'AE' },
  { code: '966', country: 'Saudi Arabia', iso: 'SA' },
  { code: '20', country: 'Egypt', iso: 'EG' },
  { code: '213', country: 'Algeria', iso: 'DZ' },
  { code: '216', country: 'Tunisia', iso: 'TN' },
  { code: '81', country: 'Japan', iso: 'JP' },
  { code: '86', country: 'China', iso: 'CN' },
  { code: '91', country: 'India', iso: 'IN' },
  { code: '55', country: 'Brazil', iso: 'BR' },
  { code: '61', country: 'Australia', iso: 'AU' },
];

export function parsePhoneNumberOffline(raw: string, defaultCallingCode = '212') {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits || digits.length < 6) {
    return { valid: false, e164: '', international: '', national: '', country: 'Unknown', callingCode: '', uri: '' };
  }
  let fullDigits = digits;
  if (!trimmed.startsWith('+') && !digits.startsWith('00')) {
    const noLeadingZero = digits.startsWith('0') ? digits.slice(1) : digits;
    fullDigits = `${defaultCallingCode}${noLeadingZero}`;
  } else if (digits.startsWith('00')) {
    fullDigits = digits.slice(2);
  }
  const sortedCodes = CALLING_CODES.slice().sort((a, b) => b.code.length - a.code.length);
  const matched = sortedCodes.find((c) => fullDigits.startsWith(c.code));
  const code = matched?.code ?? defaultCallingCode;
  const national = fullDigits.slice(code.length);
  const grouped = national.replace(/(\d{3})(?=\d)/g, '$1 ');
  const e164 = `+${fullDigits}`;
  return {
    valid: fullDigits.length >= 8 && fullDigits.length <= 15,
    e164,
    international: `+${code} ${grouped}`.trim(),
    national: national.startsWith('0') ? national : `0${national}`,
    country: matched ? `${matched.country} (${matched.iso})` : `International (+${code})`,
    callingCode: `+${code}`,
    uri: `tel:${e164}`,
  };
}

const IBAN_LENGTHS: Record<string, { country: string; length: number }> = {
  AD: { country: 'Andorra', length: 24 }, AE: { country: 'UAE', length: 23 },
  AT: { country: 'Austria', length: 20 }, BE: { country: 'Belgium', length: 16 },
  CH: { country: 'Switzerland', length: 21 }, DE: { country: 'Germany', length: 22 },
  DK: { country: 'Denmark', length: 18 }, EG: { country: 'Egypt', length: 29 },
  ES: { country: 'Spain', length: 24 }, FI: { country: 'Finland', length: 18 },
  FR: { country: 'France', length: 27 }, GB: { country: 'United Kingdom', length: 22 },
  IE: { country: 'Ireland', length: 22 }, IT: { country: 'Italy', length: 27 },
  LU: { country: 'Luxembourg', length: 20 }, MA: { country: 'Morocco', length: 28 },
  NL: { country: 'Netherlands', length: 18 }, NO: { country: 'Norway', length: 15 },
  PL: { country: 'Poland', length: 28 }, PT: { country: 'Portugal', length: 25 },
  QA: { country: 'Qatar', length: 29 }, SA: { country: 'Saudi Arabia', length: 24 },
  SE: { country: 'Sweden', length: 24 }, TN: { country: 'Tunisia', length: 24 },
  TR: { country: 'Turkey', length: 26 },
};

export function validateAndParseIban(raw: string) {
  const clean = raw.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(clean)) {
    return { valid: false, clean, formatted: '', countryCode: '', countryName: '', checkDigits: '', bban: '', isQrIban: false, reason: 'Invalid IBAN character format' };
  }
  const countryCode = clean.slice(0, 2);
  const checkDigits = clean.slice(2, 4);
  const bban = clean.slice(4);
  const meta = IBAN_LENGTHS[countryCode];
  if (meta && clean.length !== meta.length) {
    return {
      valid: false, clean, formatted: (clean.match(/.{1,4}/g) ?? []).join(' '),
      countryCode, countryName: meta.country, checkDigits, bban,
      isQrIban: false, reason: `Expected ${meta.length} characters for ${meta.country}, got ${clean.length}`,
    };
  }
  const rearranged = bban + countryCode + checkDigits;
  let remainder = 0;
  for (const ch of rearranged) {
    const numStr = ch >= 'A' && ch <= 'Z' ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of numStr) {
      remainder = (remainder * 10 + Number(d)) % 97;
    }
  }
  const valid = remainder === 1;
  const iid = countryCode === 'CH' ? parseInt(bban.slice(0, 5), 10) : -1;
  const isQrIban = countryCode === 'CH' && iid >= 30000 && iid <= 31999;

  return {
    valid,
    clean,
    formatted: (clean.match(/.{1,4}/g) ?? []).join(' '),
    countryCode,
    countryName: meta?.country ?? countryCode,
    checkDigits,
    bban,
    isQrIban,
    reason: valid ? 'Valid ISO 13616 MOD-97-10 checksum' : `Checksum remainder is ${remainder} (expected 1)`,
  };
}
