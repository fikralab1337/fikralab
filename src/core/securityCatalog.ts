export type SecurityCategoryId =
  | 'decrypt'
  | 'encrypt'
  | 'hash'
  | 'encode'
  | 'devtools'
  | 'files';

export type SecurityPersonaId =
  | 'everyone'
  | 'developers'
  | 'devops'
  | 'learners'
  | 'students'
  | 'kids'
  | 'geocachers'
  | 'ctf';

export type SecurityWorkbenchKind =
  | 'hash-generator'
  | 'hash-lookup'
  | 'cipher-suite'
  | 'encode-decode'
  | 'ctf-chain'
  | 'pgp-suite'
  | 'jasypt'
  | 'ansible-vault'
  | 'sops'
  | 'pfx-pem'
  | 'cisco-type7'
  | 'jwt-decoder'
  | 'hmac-generator'
  | 'k8s-secrets'
  | 'cert-decoder'
  | 'ssh-fingerprint'
  | 'htpasswd'
  | 'htaccess'
  | 'csv-tools'
  | 'email-headers'
  | 'steganography'
  | 'invisible-chars'
  | 'fix-garbled'
  | 'string-size';

export interface HashAlgorithmDef {
  id: string;
  label: string;
  family: 'SHA-2' | 'SHA-3 & Keccak' | 'BLAKE' | 'Legacy & Alt' | 'Checksums & Non-Crypto' | 'KDF & Password';
  bits: number;
  note: string;
  popular?: boolean;
}

export type CipherBaseAlgorithm =
  | 'AES'
  | 'TripleDES'
  | 'DES'
  | 'Blowfish'
  | 'RC2'
  | 'RC4'
  | 'Rabbit'
  | 'OpenSSL'
  | 'Classic';

export interface CipherVariantDef {
  id: string;
  label: string;
  algorithm: CipherBaseAlgorithm;
  keyBits: number;
  mode: string;
  padding: string;
  engine: 'cryptojs' | 'webcrypto-gcm' | 'blowfish' | 'forge-rc2' | 'openssl' | 'classic';
  description: string;
  popular?: boolean;
}

export interface EncodingDef {
  id: 'base64' | 'url' | 'hex' | 'uuencode' | 'binary' | 'morse' | 'rune';
  label: string;
  shortDesc: string;
  exampleIn: string;
  exampleOut: string;
}

export interface SecurityToolEntry {
  id: string;
  title: string;
  subtitle: string;
  category: SecurityCategoryId;
  workbench: SecurityWorkbenchKind;
  presetId?: string;
  tags: string[];
  personas: SecurityPersonaId[];
  featured?: boolean;
}

export interface PersonaDef {
  id: SecurityPersonaId;
  label: string;
  tagline: string;
  accentBg: string;
  accentText: string;
  borderClass: string;
  recommendedToolIds: string[];
}

// ============================================================================
// 1. 60 HASH & PASSWORD / CHECKSUM ALGORITHMS
// ============================================================================

export const HASH_ALGORITHMS: HashAlgorithmDef[] = [
  // SHA-2 Family (7)
  { id: 'sha256', label: 'SHA-256', family: 'SHA-2', bits: 256, note: 'FIPS 180-4 standard 256-bit digest', popular: true },
  { id: 'sha512', label: 'SHA-512', family: 'SHA-2', bits: 512, note: 'High-strength 64-byte SHA-2 digest', popular: true },
  { id: 'sha224', label: 'SHA-224', family: 'SHA-2', bits: 224, note: 'Truncated 28-byte SHA-256 variant' },
  { id: 'sha384', label: 'SHA-384', family: 'SHA-2', bits: 384, note: 'Truncated 48-byte SHA-512 variant' },
  { id: 'sha512-224', label: 'SHA-512/224', family: 'SHA-2', bits: 224, note: 'Length-extension hardened 224-bit SHA-512' },
  { id: 'sha512-256', label: 'SHA-512/256', family: 'SHA-2', bits: 256, note: 'Length-extension hardened 256-bit SHA-512' },
  { id: 'double-sha256', label: 'Double SHA-256', family: 'SHA-2', bits: 256, note: 'SHA-256(SHA-256(m)) used in Bitcoin blocks' },

  // SHA-3, Keccak & SP 800-185 (16)
  { id: 'sha3-256', label: 'SHA3-256', family: 'SHA-3 & Keccak', bits: 256, note: 'NIST FIPS 202 Keccak sponge (256-bit)', popular: true },
  { id: 'sha3-224', label: 'SHA3-224', family: 'SHA-3 & Keccak', bits: 224, note: 'NIST FIPS 202 Keccak sponge (224-bit)' },
  { id: 'sha3-384', label: 'SHA3-384', family: 'SHA-3 & Keccak', bits: 384, note: 'NIST FIPS 202 Keccak sponge (384-bit)' },
  { id: 'sha3-512', label: 'SHA3-512', family: 'SHA-3 & Keccak', bits: 512, note: 'NIST FIPS 202 Keccak sponge (512-bit)' },
  { id: 'keccak-256', label: 'Keccak-256', family: 'SHA-3 & Keccak', bits: 256, note: 'Original Keccak-256 (Ethereum / Solidity)' },
  { id: 'keccak-224', label: 'Keccak-224', family: 'SHA-3 & Keccak', bits: 224, note: 'Original Keccak sponge (224-bit)' },
  { id: 'keccak-384', label: 'Keccak-384', family: 'SHA-3 & Keccak', bits: 384, note: 'Original Keccak sponge (384-bit)' },
  { id: 'keccak-512', label: 'Keccak-512', family: 'SHA-3 & Keccak', bits: 512, note: 'Original Keccak sponge (512-bit)' },
  { id: 'shake128-128', label: 'SHAKE128 (128-bit)', family: 'SHA-3 & Keccak', bits: 128, note: 'Extendable-output FIPS 202 function (16 B)' },
  { id: 'shake128-256', label: 'SHAKE128 (256-bit)', family: 'SHA-3 & Keccak', bits: 256, note: 'Extendable-output FIPS 202 function (32 B)' },
  { id: 'shake256-256', label: 'SHAKE256 (256-bit)', family: 'SHA-3 & Keccak', bits: 256, note: '256-bit security XOF (32 B output)' },
  { id: 'shake256-512', label: 'SHAKE256 (512-bit)', family: 'SHA-3 & Keccak', bits: 512, note: '256-bit security XOF (64 B output)' },
  { id: 'cshake128', label: 'cSHAKE128', family: 'SHA-3 & Keccak', bits: 256, note: 'NIST SP 800-185 customizable SHAKE128' },
  { id: 'cshake256', label: 'cSHAKE256', family: 'SHA-3 & Keccak', bits: 512, note: 'NIST SP 800-185 customizable SHAKE256' },
  { id: 'turboshake128', label: 'TurboSHAKE128', family: 'SHA-3 & Keccak', bits: 256, note: 'RFC 9861 reduced-round 12-round Keccak XOF' },
  { id: 'turboshake256', label: 'TurboSHAKE256', family: 'SHA-3 & Keccak', bits: 512, note: 'RFC 9861 high-throughput 256-bit Keccak XOF' },

  // BLAKE & KangarooTwelve Family (14)
  { id: 'blake3', label: 'BLAKE3', family: 'BLAKE', bits: 256, note: 'Parallelizable modern Merkle-tree hash', popular: true },
  { id: 'blake2b-512', label: 'BLAKE2b-512', family: 'BLAKE', bits: 512, note: 'RFC 7693 64-bit optimized BLAKE2b' },
  { id: 'blake2b-384', label: 'BLAKE2b-384', family: 'BLAKE', bits: 384, note: 'BLAKE2b truncated to 48 bytes' },
  { id: 'blake2b-256', label: 'BLAKE2b-256', family: 'BLAKE', bits: 256, note: 'BLAKE2b truncated to 32 bytes (libsodium default)' },
  { id: 'blake2b-160', label: 'BLAKE2b-160', family: 'BLAKE', bits: 160, note: 'BLAKE2b truncated to 20 bytes' },
  { id: 'blake2s-256', label: 'BLAKE2s-256', family: 'BLAKE', bits: 256, note: 'RFC 7693 32-bit platform BLAKE2s (32 B)' },
  { id: 'blake2s-160', label: 'BLAKE2s-160', family: 'BLAKE', bits: 160, note: 'BLAKE2s 20-byte digest' },
  { id: 'blake2s-128', label: 'BLAKE2s-128', family: 'BLAKE', bits: 128, note: 'Compact 16-byte BLAKE2s digest' },
  { id: 'blake224', label: 'BLAKE-224', family: 'BLAKE', bits: 224, note: 'Original SHA-3 finalist BLAKE1-224' },
  { id: 'blake256', label: 'BLAKE-256', family: 'BLAKE', bits: 256, note: 'Original SHA-3 finalist BLAKE1-256' },
  { id: 'blake384', label: 'BLAKE-384', family: 'BLAKE', bits: 384, note: 'Original SHA-3 finalist BLAKE1-384' },
  { id: 'blake512', label: 'BLAKE-512', family: 'BLAKE', bits: 512, note: 'Original SHA-3 finalist BLAKE1-512' },
  { id: 'kt128', label: 'KangarooTwelve (KT128)', family: 'BLAKE', bits: 256, note: 'RFC 9861 fast 128-bit security tree XOF' },
  { id: 'kt256', label: 'KangarooTwelve (KT256)', family: 'BLAKE', bits: 512, note: 'RFC 9861 fast 256-bit security tree XOF' },

  // Legacy, Regional & Domain Cryptographic Hashes (9)
  { id: 'md5', label: 'MD5', family: 'Legacy & Alt', bits: 128, note: 'RFC 1321 legacy checksum (weak for security)', popular: true },
  { id: 'sha1', label: 'SHA-1', family: 'Legacy & Alt', bits: 160, note: 'RFC 3174 legacy 160-bit digest (Git / legacy)', popular: true },
  { id: 'ripemd160', label: 'RIPEMD-160', family: 'Legacy & Alt', bits: 160, note: 'European 160-bit hash used in Bitcoin addresses' },
  { id: 'hash160', label: 'HASH160', family: 'Legacy & Alt', bits: 160, note: 'RIPEMD-160(SHA-256(m)) cryptocurrency digest' },
  { id: 'md4', label: 'MD4', family: 'Legacy & Alt', bits: 128, note: 'RFC 1320 predecessor to MD5' },
  { id: 'md2', label: 'MD2', family: 'Legacy & Alt', bits: 128, note: 'RFC 1319 early byte-oriented digest' },
  { id: 'ntlm', label: 'NTLM', family: 'Legacy & Alt', bits: 128, note: 'Windows NT hash = MD4(UTF-16LE)' },
  { id: 'sm3', label: 'SM3', family: 'Legacy & Alt', bits: 256, note: 'OSCCA GM/T 0004-2012 256-bit standard' },
  { id: 'sha1-mysql', label: 'MySQL5 Double SHA-1', family: 'Legacy & Alt', bits: 160, note: '*SHA1(SHA1(m)) uppercase format' },

  // Checksums & Non-Cryptographic Hashes (11)
  { id: 'crc32b', label: 'CRC32b (IEEE 802.3)', family: 'Checksums & Non-Crypto', bits: 32, note: 'Standard ZIP / PNG / Ethernet CRC-32' },
  { id: 'crc32c', label: 'CRC32c (Castagnoli)', family: 'Checksums & Non-Crypto', bits: 32, note: 'Hardware-accelerated SCTP / ext4 / iSCSI CRC' },
  { id: 'adler32', label: 'Adler-32', family: 'Checksums & Non-Crypto', bits: 32, note: 'RFC 1950 zlib fast checksum' },
  { id: 'crc16-ccitt', label: 'CRC-16/CCITT', family: 'Checksums & Non-Crypto', bits: 16, note: '16-bit polynomial 0x1021 telecom checksum' },
  { id: 'crc16-modbus', label: 'CRC-16/MODBUS', family: 'Checksums & Non-Crypto', bits: 16, note: 'Industrial Modbus RTU checksum' },
  { id: 'fnv1-32', label: 'FNV-1 (32-bit)', family: 'Checksums & Non-Crypto', bits: 32, note: 'Fowler-Noll-Vo multiply-then-XOR hash' },
  { id: 'fnv1a-32', label: 'FNV-1a (32-bit)', family: 'Checksums & Non-Crypto', bits: 32, note: 'Fowler-Noll-Vo XOR-then-multiply hash' },
  { id: 'fnv1-64', label: 'FNV-1 (64-bit)', family: 'Checksums & Non-Crypto', bits: 64, note: '64-bit FNV-1 hash' },
  { id: 'fnv1a-64', label: 'FNV-1a (64-bit)', family: 'Checksums & Non-Crypto', bits: 64, note: '64-bit FNV-1a hash' },
  { id: 'murmur3-32', label: 'MurmurHash3 (32-bit)', family: 'Checksums & Non-Crypto', bits: 32, note: 'Fast non-crypto general hash (seed 0)' },
  { id: 'djb2', label: 'DJB2 (Bernstein)', family: 'Checksums & Non-Crypto', bits: 32, note: 'Classic hash = hash*33 + c' },

  // Key Derivation & Password Hash Helpers (3) — brings total to 7+16+14+9+11+3 = 60!
  { id: 'sdbm', label: 'SDBM', family: 'Checksums & Non-Crypto', bits: 32, note: 'Berkeley DB style 32-bit string hash' },
  { id: 'pbkdf2-sha256', label: 'PBKDF2-HMAC-SHA256', family: 'KDF & Password', bits: 256, note: '10,000 iterations with deterministic salt preview' },
  { id: 'scrypt', label: 'scrypt (N=1024,r=8,p=1)', family: 'KDF & Password', bits: 256, note: 'Memory-hard password KDF (RFC 7914)' },
];

// ============================================================================
// 2. 174 CIPHER VARIANTS (ALL EXECUTABLE IN-BROWSER)
// ============================================================================

const CRYPTOJS_MODES = ['CBC', 'CFB', 'CTR', 'OFB', 'ECB'] as const;
const CRYPTOJS_PADDINGS = [
  'Pkcs7',
  'Iso97971',
  'AnsiX923',
  'Iso10126',
  'ZeroPadding',
  'NoPadding',
] as const;

function buildCipherCatalog(): CipherVariantDef[] {
  const list: CipherVariantDef[] = [];

  // 1) AES CryptoJS Matrix: 3 key sizes × 5 modes × 6 paddings = 90
  for (const keyBits of [256, 192, 128] as const) {
    for (const mode of CRYPTOJS_MODES) {
      for (const padding of CRYPTOJS_PADDINGS) {
        const popular =
          (keyBits === 256 && mode === 'CBC' && padding === 'Pkcs7') ||
          (keyBits === 128 && mode === 'CBC' && padding === 'Pkcs7') ||
          (keyBits === 256 && mode === 'CTR' && padding === 'NoPadding');
        list.push({
          id: `aes-${keyBits}-${mode.toLowerCase()}-${padding.toLowerCase()}`,
          label: `AES-${keyBits}-${mode} (${padding})`,
          algorithm: 'AES',
          keyBits,
          mode,
          padding,
          engine: 'cryptojs',
          description: `${keyBits}-bit AES in ${mode} block mode with ${padding} padding`,
          popular,
        });
      }
    }
  }

  // 2) AES-GCM WebCrypto: 3 key sizes = 3 (running subtotal: 93)
  for (const keyBits of [256, 192, 128] as const) {
    list.push({
      id: `aes-${keyBits}-gcm-nopadding`,
      label: `AES-${keyBits}-GCM (Authenticated)`,
      algorithm: 'AES',
      keyBits,
      mode: 'GCM',
      padding: 'AEAD Tag',
      engine: 'webcrypto-gcm',
      description: `Authenticated ${keyBits}-bit AES-GCM with 96-bit IV & integrity tag`,
      popular: keyBits === 256,
    });
  }

  // 3) Triple DES (3DES): 5 modes × 5 paddings = 25 (running subtotal: 118)
  const desPaddings = ['Pkcs7', 'Iso97971', 'AnsiX923', 'Iso10126', 'ZeroPadding'] as const;
  for (const mode of CRYPTOJS_MODES) {
    for (const padding of desPaddings) {
      list.push({
        id: `3des-192-${mode.toLowerCase()}-${padding.toLowerCase()}`,
        label: `TripleDES-${mode} (${padding})`,
        algorithm: 'TripleDES',
        keyBits: 192,
        mode,
        padding,
        engine: 'cryptojs',
        description: `192-bit (3-key) Triple DES in ${mode} mode with ${padding}`,
        popular: mode === 'CBC' && padding === 'Pkcs7',
      });
    }
  }

  // 4) DES (legacy 64/56-bit): 5 modes × 5 paddings = 25 (running subtotal: 143)
  for (const mode of CRYPTOJS_MODES) {
    for (const padding of desPaddings) {
      list.push({
        id: `des-64-${mode.toLowerCase()}-${padding.toLowerCase()}`,
        label: `DES-${mode} (${padding})`,
        algorithm: 'DES',
        keyBits: 64,
        mode,
        padding,
        engine: 'cryptojs',
        description: `Legacy 56-bit DES in ${mode} mode with ${padding}`,
        popular: mode === 'CBC' && padding === 'Pkcs7',
      });
    }
  }

  // 5) Blowfish (Pure TypeScript 16-round Feistel): 5 modes × 2 paddings = 10 (running subtotal: 153)
  for (const mode of ['CBC', 'ECB', 'CFB', 'OFB', 'CTR'] as const) {
    for (const padding of ['Pkcs7', 'ZeroPadding'] as const) {
      list.push({
        id: `blowfish-128-${mode.toLowerCase()}-${padding.toLowerCase()}`,
        label: `Blowfish-${mode} (${padding})`,
        algorithm: 'Blowfish',
        keyBits: 128,
        mode,
        padding,
        engine: 'blowfish',
        description: `64-bit block 16-round Blowfish cipher in ${mode} mode with ${padding}`,
        popular: mode === 'CBC' && padding === 'Pkcs7',
      });
    }
  }

  // 6) RC2 (via node-forge): 2 key sizes × 2 modes = 4 (running subtotal: 157)
  for (const keyBits of [128, 64] as const) {
    for (const mode of ['CBC', 'ECB'] as const) {
      list.push({
        id: `rc2-${keyBits}-${mode.toLowerCase()}`,
        label: `RC2-${keyBits}-${mode}`,
        algorithm: 'RC2',
        keyBits,
        mode,
        padding: 'Pkcs7',
        engine: 'forge-rc2',
        description: `${keyBits}-bit RC2 symmetric block cipher (${mode})`,
      });
    }
  }

  // 7) RC4 Stream Variants: 5 (running subtotal: 162)
  for (const drop of [0, 192, 256, 512, 1024] as const) {
    list.push({
      id: drop === 0 ? 'rc4-stream' : `rc4-drop-${drop}`,
      label: drop === 0 ? 'RC4 (Stream)' : `RC4-Drop-${drop}`,
      algorithm: 'RC4',
      keyBits: 128,
      mode: 'Stream',
      padding: 'None',
      engine: 'cryptojs',
      description:
        drop === 0
          ? 'Classic ARCFOUR stream cipher'
          : `RC4 dropping initial ${drop} keystream bytes`,
    });
  }

  // 8) Rabbit Stream Variants: 2 (running subtotal: 164)
  list.push(
    {
      id: 'rabbit-stream',
      label: 'Rabbit (RFC 4503)',
      algorithm: 'Rabbit',
      keyBits: 128,
      mode: 'Stream',
      padding: 'None',
      engine: 'cryptojs',
      description: 'High-speed eSTREAM Rabbit cipher',
    },
    {
      id: 'rabbit-legacy',
      label: 'Rabbit Legacy',
      algorithm: 'Rabbit',
      keyBits: 128,
      mode: 'Stream',
      padding: 'None',
      engine: 'cryptojs',
      description: 'CryptoJS legacy Rabbit stream compatible mode',
    }
  );

  // 9) OpenSSL & CryptoJS Passphrase Salted (U2FsdGVkX1...): 5 (running subtotal: 169)
  const openSslConfigs = [
    { id: 'openssl-aes-256-cbc', label: 'OpenSSL AES-256-CBC (Salted__)', bits: 256 },
    { id: 'openssl-aes-192-cbc', label: 'OpenSSL AES-192-CBC (Salted__)', bits: 192 },
    { id: 'openssl-aes-128-cbc', label: 'OpenSSL AES-128-CBC (Salted__)', bits: 128 },
    { id: 'openssl-des3-cbc', label: 'OpenSSL TripleDES-CBC (Salted__)', bits: 192 },
    { id: 'openssl-rabbit', label: 'CryptoJS Rabbit (Salted__)', bits: 128 },
  ];
  for (const item of openSslConfigs) {
    list.push({
      id: item.id,
      label: item.label,
      algorithm: 'OpenSSL',
      keyBits: item.bits,
      mode: 'Passphrase EVP',
      padding: 'Pkcs7',
      engine: 'openssl',
      description: 'OpenSSL/CryptoJS Salted__ header with passphrase KDF',
      popular: item.id === 'openssl-aes-256-cbc',
    });
  }

  // 10) Classic & Lightweight Ciphers: 5 (running subtotal: 174 EXACT)
  const classics = [
    { id: 'classic-xor', label: 'XOR Repeating Key', desc: 'Bitwise XOR with Base64/Hex armored output' },
    { id: 'classic-vigenere', label: 'Vigenère Cipher', desc: 'Polyalphabetic substitution cipher using passphrase key' },
    { id: 'classic-caesar', label: 'Caesar Shift (Keyed)', desc: 'Alphabetic rotation by key length or numeric offset' },
    { id: 'classic-atbash', label: 'Atbash Mirror', desc: 'Symmetric A↔Z / a↔z reversible alphabet mirror' },
    { id: 'classic-railfence', label: 'Rail Fence Transposition', desc: 'Zig-zag rail transposition (key = rail count)' },
  ];
  for (const c of classics) {
    list.push({
      id: c.id,
      label: c.label,
      algorithm: 'Classic',
      keyBits: 0,
      mode: 'Classic',
      padding: 'None',
      engine: 'classic',
      description: c.desc,
    });
  }

  return list;
}

export const CIPHER_VARIANTS: CipherVariantDef[] = buildCipherCatalog();

// ============================================================================
// 3. 7 CORE ENCODINGS
// ============================================================================

export const ENCODING_LIST: EncodingDef[] = [
  {
    id: 'base64',
    label: 'Base64',
    shortDesc: 'UTF-8 safe Base64 & Base64URL encoding/decoding',
    exampleIn: 'Hello FikraLab',
    exampleOut: 'SGVsbG8gRmlrcmFMYWI=',
  },
  {
    id: 'url',
    label: 'URL encoding',
    shortDesc: 'Percent-encoding for query strings and URI components',
    exampleIn: 'hello world & more=1',
    exampleOut: 'hello%20world%20%26%20more%3D1',
  },
  {
    id: 'hex',
    label: 'Hex (bin2hex)',
    shortDesc: 'UTF-8 byte stream to lowercase/uppercase hexadecimal',
    exampleIn: 'Hi',
    exampleOut: '4869',
  },
  {
    id: 'uuencode',
    label: 'Uuencode',
    shortDesc: 'Classic Unix-to-Unix 6-bit printable framing',
    exampleIn: 'Cat',
    exampleOut: 'begin 644 data.txt\n#0V%T\n`\nend',
  },
  {
    id: 'binary',
    label: 'Binary translator',
    shortDesc: '01001000 01101001 to UTF-8 text and back',
    exampleIn: 'Hi',
    exampleOut: '01001000 01101001',
  },
  {
    id: 'morse',
    label: 'Morse code',
    shortDesc: 'ITU international Morse dots, dashes & word slashes',
    exampleIn: 'SOS',
    exampleOut: '... --- ...',
  },
  {
    id: 'rune',
    label: 'Rune translator',
    shortDesc: 'Elder Futhark transliteration for puzzles & geocaching',
    exampleIn: 'HELLO',
    exampleOut: 'ᚺᛖᛚᛚᛟ',
  },
];

// ============================================================================
// 4. ALL STRUCTURED TOOLS ACROSS THE 6 CATEGORIES
// ============================================================================

export const SECURITY_TOOLS: SecurityToolEntry[] = [
  // Category 1: Decrypt
  {
    id: 'md5-decrypt',
    title: 'MD5 decrypt',
    subtitle: 'Look a hash up, with an honest answer',
    category: 'decrypt',
    workbench: 'hash-lookup',
    presetId: 'md5',
    tags: ['md5', 'lookup', 'rainbow', 'password', 'verify', 'decrypt'],
    personas: ['everyone', 'learners', 'ctf'],
    featured: true,
  },
  {
    id: 'sha1-decrypt',
    title: 'SHA-1 decrypt',
    subtitle: 'Check a SHA-1 digest against dictionary & candidate verification',
    category: 'decrypt',
    workbench: 'hash-lookup',
    presetId: 'sha1',
    tags: ['sha1', 'lookup', 'rainbow', 'decrypt'],
    personas: ['everyone', 'learners', 'ctf'],
  },
  {
    id: 'hash-decrypter',
    title: 'Hash decrypter',
    subtitle: 'Identify hash type across 60 formats and verify candidate strings',
    category: 'decrypt',
    workbench: 'hash-lookup',
    presetId: 'auto',
    tags: ['hash', 'identifier', 'lookup', 'verify', 'ntlm', 'sha256'],
    personas: ['everyone', 'developers', 'learners', 'ctf'],
  },
  {
    id: 'openssl-cryptojs',
    title: 'OpenSSL & CryptoJS',
    subtitle: 'Encrypt or decrypt Salted__ (U2FsdGVkX1) EVP passphrase payloads',
    category: 'decrypt',
    workbench: 'cipher-suite',
    presetId: 'openssl-aes-256-cbc',
    tags: ['openssl', 'cryptojs', 'salted', 'u2fsdgvkx1', 'passphrase'],
    personas: ['developers', 'devops', 'ctf'],
  },
  {
    id: 'pgp-message',
    title: 'PGP message',
    subtitle: 'Decrypt or encrypt armored -----BEGIN PGP MESSAGE----- blocks',
    category: 'decrypt',
    workbench: 'pgp-suite',
    presetId: 'decrypt',
    tags: ['pgp', 'gpg', 'openpgp', 'armored', 'private key'],
    personas: ['everyone', 'developers', 'devops'],
  },
  {
    id: 'jasypt',
    title: 'Jasypt (Spring Boot)',
    subtitle: 'Decrypt or encrypt ENC(...) Spring Boot properties',
    category: 'decrypt',
    workbench: 'jasypt',
    tags: ['jasypt', 'spring boot', 'enc', 'pbewithmd5anddes', 'config'],
    personas: ['developers', 'devops'],
  },
  {
    id: 'aes-key-iv-decrypt',
    title: 'AES with key & IV',
    subtitle: 'Decrypt Base64 or Hex ciphertext using exact Key & IV bytes',
    category: 'decrypt',
    workbench: 'cipher-suite',
    presetId: 'aes-256-cbc-pkcs7',
    tags: ['aes', 'key', 'iv', 'cbc', 'gcm', 'ctr', 'decrypt'],
    personas: ['developers', 'devops', 'ctf'],
  },
  {
    id: 'triple-des-key-iv',
    title: 'Triple DES with key & IV',
    subtitle: 'Decrypt 3DES payloads with explicit key, IV, and block mode',
    category: 'decrypt',
    workbench: 'cipher-suite',
    presetId: '3des-192-cbc-pkcs7',
    tags: ['3des', 'triple des', 'des', 'key', 'iv'],
    personas: ['developers', 'learners'],
  },
  {
    id: 'ansible-vault',
    title: 'Ansible Vault',
    subtitle: 'Decrypt and inspect $ANSIBLE_VAULT;1.1;AES256 secrets with HMAC check',
    category: 'decrypt',
    workbench: 'ansible-vault',
    tags: ['ansible', 'vault', 'devops', 'yaml', 'aes256'],
    personas: ['devops'],
  },
  {
    id: 'sops-decrypt',
    title: 'SOPS',
    subtitle: 'Parse SOPS ENC[AES256_GCM,...] metadata and decrypt with data key',
    category: 'decrypt',
    workbench: 'sops',
    tags: ['sops', 'mozilla', 'secrets', 'kubernetes', 'aes256_gcm'],
    personas: ['devops', 'developers'],
  },
  {
    id: 'pfx-to-pem',
    title: 'PFX / P12 to PEM',
    subtitle: 'Extract private key, certificate, and CA chain from .pfx/.p12 locally',
    category: 'decrypt',
    workbench: 'pfx-pem',
    tags: ['pfx', 'p12', 'pkcs12', 'pem', 'certificate', 'private key'],
    personas: ['devops', 'developers'],
  },
  {
    id: 'cisco-type7',
    title: 'Cisco Type 7',
    subtitle: 'Decode or encode Cisco IOS Type 7 reversible configuration passwords',
    category: 'decrypt',
    workbench: 'cisco-type7',
    tags: ['cisco', 'type 7', 'ios', 'password', 'router'],
    personas: ['devops', 'ctf', 'learners'],
  },
  {
    id: 'base64-decode',
    title: 'Base64 decode',
    subtitle: 'Decode Base64 and Base64URL text locally in your browser',
    category: 'decrypt',
    workbench: 'encode-decode',
    presetId: 'base64',
    tags: ['base64', 'decode', 'utf8'],
    personas: ['everyone', 'developers', 'ctf'],
  },
  {
    id: 'url-decode',
    title: 'URL decode',
    subtitle: 'Convert percent-encoded URLs and query payloads back to text',
    category: 'decrypt',
    workbench: 'encode-decode',
    presetId: 'url',
    tags: ['url', 'percent', 'decode'],
    personas: ['everyone', 'developers'],
  },
  {
    id: 'ctf-chain',
    title: 'CTF chain decoder',
    subtitle: 'Auto-peel stacked Base64, Hex, URL, Binary, ROT13, and JWT layers',
    category: 'decrypt',
    workbench: 'ctf-chain',
    tags: ['ctf', 'chain', 'multi-layer', 'magic', 'peel', 'cyber'],
    personas: ['ctf', 'learners', 'students', 'geocachers'],
  },

  // Category 2: Encrypt & Keys
  {
    id: 'aes-encrypt',
    title: 'AES encrypt & decrypt',
    subtitle: 'Key, IV and mode, compatible with OpenSSL',
    category: 'encrypt',
    workbench: 'cipher-suite',
    presetId: 'aes-256-cbc-pkcs7',
    tags: ['aes', 'encrypt', 'decrypt', 'cbc', 'gcm', 'key', 'iv'],
    personas: ['everyone', 'developers', 'devops'],
    featured: true,
  },
  {
    id: 'aes-256',
    title: 'AES-256',
    subtitle: 'Authenticated AES-256-GCM & AES-256-CBC text encryption',
    category: 'encrypt',
    workbench: 'cipher-suite',
    presetId: 'aes-256-gcm-nopadding',
    tags: ['aes-256', 'gcm', 'cbc', 'encrypt'],
    personas: ['developers', 'devops', 'learners'],
  },
  {
    id: 'triple-des',
    title: 'Triple DES',
    subtitle: '192-bit 3DES block cipher with CBC, CTR, ECB & padding choices',
    category: 'encrypt',
    workbench: 'cipher-suite',
    presetId: '3des-192-cbc-pkcs7',
    tags: ['triple des', '3des', 'encrypt'],
    personas: ['developers', 'learners'],
  },
  {
    id: 'des-cipher',
    title: 'DES',
    subtitle: 'Legacy 64-bit DES encryption & educational inspection',
    category: 'encrypt',
    workbench: 'cipher-suite',
    presetId: 'des-64-cbc-pkcs7',
    tags: ['des', 'legacy', 'encrypt'],
    personas: ['learners', 'students'],
  },
  {
    id: 'blowfish-cipher',
    title: 'Blowfish',
    subtitle: '16-round Feistel Blowfish cipher in CBC, ECB, CFB, OFB & CTR',
    category: 'encrypt',
    workbench: 'cipher-suite',
    presetId: 'blowfish-128-cbc-pkcs7',
    tags: ['blowfish', 'feistel', 'encrypt'],
    personas: ['developers', 'learners'],
  },
  {
    id: 'pgp-encrypt-decrypt',
    title: 'PGP decrypt & encrypt',
    subtitle: 'Messages and keys, OpenPGP standard',
    category: 'encrypt',
    workbench: 'pgp-suite',
    presetId: 'encrypt',
    tags: ['pgp', 'openpgp', 'gpg', 'encrypt', 'decrypt'],
    personas: ['everyone', 'developers', 'devops'],
    featured: true,
  },
  {
    id: 'pgp-keygen',
    title: 'PGP key generator',
    subtitle: 'Generate Ed25519 or RSA-2048 OpenPGP public/private keypairs locally',
    category: 'encrypt',
    workbench: 'pgp-suite',
    presetId: 'keygen',
    tags: ['pgp', 'keygen', 'ecc', 'rsa', 'keypair'],
    personas: ['developers', 'devops', 'learners'],
  },

  // Category 3: Hash & Passwords
  {
    id: 'sha256-generator',
    title: 'SHA-256',
    subtitle: 'The fingerprint of any text',
    category: 'hash',
    workbench: 'hash-generator',
    presetId: 'sha256',
    tags: ['sha256', 'sha-256', 'hash', 'checksum', 'digest'],
    personas: ['everyone', 'developers', 'devops', 'learners', 'students'],
    featured: true,
  },
  {
    id: 'md5-generator',
    title: 'MD5',
    subtitle: 'Compute MD5 128-bit digest in hex, uppercase, and Base64',
    category: 'hash',
    workbench: 'hash-generator',
    presetId: 'md5',
    tags: ['md5', 'hash', 'fingerprint'],
    personas: ['everyone', 'developers', 'students'],
  },
  {
    id: 'sha512-generator',
    title: 'SHA-512',
    subtitle: '64-byte SHA-2 cryptographic digest in browser memory',
    category: 'hash',
    workbench: 'hash-generator',
    presetId: 'sha512',
    tags: ['sha512', 'sha-512', 'hash'],
    personas: ['developers', 'devops'],
  },
  {
    id: 'sha1-generator',
    title: 'SHA-1',
    subtitle: 'Legacy 160-bit SHA-1 digest used in Git commits and old APIs',
    category: 'hash',
    workbench: 'hash-generator',
    presetId: 'sha1',
    tags: ['sha1', 'sha-1', 'git', 'hash'],
    personas: ['developers', 'students'],
  },
  {
    id: 'sha3-256-generator',
    title: 'SHA3-256',
    subtitle: 'NIST FIPS 202 Keccak sponge 256-bit cryptographic digest',
    category: 'hash',
    workbench: 'hash-generator',
    presetId: 'sha3-256',
    tags: ['sha3', 'keccak', 'fips202'],
    personas: ['developers', 'learners'],
  },
  {
    id: 'crc32b-generator',
    title: 'CRC32b',
    subtitle: 'IEEE 802.3 cyclic redundancy checksum for files & text',
    category: 'hash',
    workbench: 'hash-generator',
    presetId: 'crc32b',
    tags: ['crc32', 'crc32b', 'checksum', 'zip'],
    personas: ['developers', 'devops', 'students'],
  },

  // Category 4: Encode & Convert
  {
    id: 'base64-encode',
    title: 'Base64',
    subtitle: 'Decode and encode, as you type',
    category: 'encode',
    workbench: 'encode-decode',
    presetId: 'base64',
    tags: ['base64', 'encode', 'decode', 'base64url'],
    personas: ['everyone', 'developers', 'devops', 'students', 'ctf'],
    featured: true,
  },
  {
    id: 'url-encoding',
    title: 'URL encoding',
    subtitle: 'Percent-encode parameters or decode encoded query paths',
    category: 'encode',
    workbench: 'encode-decode',
    presetId: 'url',
    tags: ['url', 'urlencode', 'percent', 'uri'],
    personas: ['everyone', 'developers'],
  },
  {
    id: 'hex-bin2hex',
    title: 'Hex (bin2hex)',
    subtitle: 'Convert UTF-8 strings or binary bytes to hex and back',
    category: 'encode',
    workbench: 'encode-decode',
    presetId: 'hex',
    tags: ['hex', 'bin2hex', 'hex2bin', 'bytes'],
    personas: ['developers', 'ctf', 'learners'],
  },
  {
    id: 'uuencode',
    title: 'Uuencode',
    subtitle: 'Unix-to-Unix ASCII framing for text & binary payloads',
    category: 'encode',
    workbench: 'encode-decode',
    presetId: 'uuencode',
    tags: ['uuencode', 'uudecode', 'unix'],
    personas: ['devops', 'ctf', 'learners'],
  },
  {
    id: 'binary-translator',
    title: 'Binary translator',
    subtitle: '01001000 01101001 to text and back',
    category: 'encode',
    workbench: 'encode-decode',
    presetId: 'binary',
    tags: ['binary', '01001000', 'bits', 'ascii', 'utf8'],
    personas: ['everyone', 'students', 'kids', 'learners', 'ctf'],
    featured: true,
  },
  {
    id: 'morse-code',
    title: 'Morse code',
    subtitle: 'Translate dots & dashes with audio beep playback',
    category: 'encode',
    workbench: 'encode-decode',
    presetId: 'morse',
    tags: ['morse', 'dots', 'dashes', 'scouts', 'audio'],
    personas: ['kids', 'geocachers', 'students', 'everyone'],
  },
  {
    id: 'rune-translator',
    title: 'Rune translator',
    subtitle: 'Elder Futhark runes to Latin letters and back for puzzles',
    category: 'encode',
    workbench: 'encode-decode',
    presetId: 'rune',
    tags: ['runes', 'futhark', 'geocaching', 'scouts', 'secret code'],
    personas: ['kids', 'geocachers', 'learners'],
  },

  // Category 5: Developers & DevOps
  {
    id: 'jwt-decoder',
    title: 'JWT decoder',
    subtitle: 'Read a token and verify its signature',
    category: 'devtools',
    workbench: 'jwt-decoder',
    tags: ['jwt', 'token', 'bearer', 'hs256', 'claims', 'exp'],
    personas: ['developers', 'devops', 'ctf'],
    featured: true,
  },
  {
    id: 'hmac-generator',
    title: 'HMAC generator',
    subtitle: 'Compute keyed HMAC signatures with SHA-256, SHA-512, SHA-1, or MD5',
    category: 'devtools',
    workbench: 'hmac-generator',
    tags: ['hmac', 'webhook', 'signature', 'api', 'sha256'],
    personas: ['developers', 'devops'],
  },
  {
    id: 'kubernetes-secrets',
    title: 'Kubernetes secrets',
    subtitle: 'Encode/decode YAML Secret data: Base64 maps to stringData and back',
    category: 'devtools',
    workbench: 'k8s-secrets',
    tags: ['kubernetes', 'k8s', 'secret', 'yaml', 'base64', 'devops'],
    personas: ['devops', 'developers'],
  },
  {
    id: 'certificate-decoder',
    title: 'Certificate decoder',
    subtitle: 'Inspect X.509 PEM certificates: subject, issuer, SANs, expiry, fingerprints',
    category: 'devtools',
    workbench: 'cert-decoder',
    tags: ['x509', 'ssl', 'tls', 'certificate', 'pem', 'asn1'],
    personas: ['devops', 'developers'],
  },
  {
    id: 'ssh-fingerprint',
    title: 'SSH fingerprint',
    subtitle: 'Compute MD5 & SHA256 fingerprints from ssh-ed25519 / ssh-rsa keys',
    category: 'devtools',
    workbench: 'ssh-fingerprint',
    tags: ['ssh', 'ed25519', 'rsa', 'fingerprint', 'authorized_keys'],
    personas: ['devops', 'developers'],
  },
  {
    id: 'htpasswd-generator',
    title: 'htpasswd generator',
    subtitle: 'Create Apache/Nginx basic auth entries ({SHA}, APR1, PBKDF2)',
    category: 'devtools',
    workbench: 'htpasswd',
    tags: ['htpasswd', 'nginx', 'apache', 'basic auth'],
    personas: ['devops', 'developers'],
  },
  {
    id: 'htaccess-tester',
    title: '.htaccess tester',
    subtitle: 'Simulate RewriteCond & RewriteRule regex redirects against test URLs',
    category: 'devtools',
    workbench: 'htaccess',
    tags: ['htaccess', 'apache', 'mod_rewrite', 'redirect', 'regex'],
    personas: ['devops', 'developers'],
  },

  // Category 6: Files & Text
  {
    id: 'csv-tools',
    title: 'CSV tools',
    subtitle: 'Fix, filter and sort exports yourself',
    category: 'files',
    workbench: 'csv-tools',
    tags: ['csv', 'tsv', 'table', 'sort', 'filter', 'json', 'export'],
    personas: ['everyone', 'developers', 'students'],
    featured: true,
  },
  {
    id: 'email-headers',
    title: 'Email header analyzer',
    subtitle: 'Trace Received hops, transit latency, SPF, DKIM & DMARC verdicts',
    category: 'files',
    workbench: 'email-headers',
    tags: ['email', 'spf', 'dkim', 'dmarc', 'phishing', 'headers', 'received'],
    personas: ['devops', 'developers', 'everyone'],
  },
  {
    id: 'image-steganography',
    title: 'Image steganography',
    subtitle: 'Hide or extract secret text messages inside lossless PNG pixels',
    category: 'files',
    workbench: 'steganography',
    tags: ['steganography', 'lsb', 'png', 'hidden', 'ctf', 'geocaching'],
    personas: ['ctf', 'geocachers', 'kids', 'learners'],
  },
  {
    id: 'invisible-characters',
    title: 'Invisible characters',
    subtitle: 'Reveal, inspect, or strip zero-width spaces, BOM, and directional marks',
    category: 'files',
    workbench: 'invisible-chars',
    tags: ['unicode', 'zero-width', 'zwsp', 'bom', 'invisible', 'sanitization'],
    personas: ['developers', 'everyone', 'ctf'],
  },
  {
    id: 'fix-garbled-text',
    title: 'Fix garbled text',
    subtitle: 'Repair UTF-8 / Windows-1252 / Latin-1 mojibake encodings automatically',
    category: 'files',
    workbench: 'fix-garbled',
    tags: ['mojibake', 'garbled', 'utf8', 'latin1', 'cp1252', 'encoding'],
    personas: ['everyone', 'developers', 'students'],
  },
  {
    id: 'string-size',
    title: 'String size calculator',
    subtitle: 'Measure UTF-8 bytes, UTF-16 code units, lines, and Shannon entropy',
    category: 'files',
    workbench: 'string-size',
    tags: ['bytes', 'utf8', 'length', 'entropy', 'shannon', 'characters'],
    personas: ['developers', 'students', 'learners'],
  },
];

// ============================================================================
// 5. 8 STARTING-POINT PERSONAS
// ============================================================================

export const SECURITY_PERSONAS: PersonaDef[] = [
  {
    id: 'everyone',
    label: 'Everyone',
    tagline: 'Can it be decrypted?',
    accentBg: 'bg-amber-600 text-white',
    accentText: 'text-amber-700 dark:text-amber-400',
    borderClass: 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/25',
    recommendedToolIds: ['md5-decrypt', 'aes-encrypt', 'base64-encode', 'sha256-generator', 'csv-tools', 'fix-garbled-text'],
  },
  {
    id: 'developers',
    label: 'Developers',
    tagline: 'Check your code',
    accentBg: 'bg-indigo-600 text-white',
    accentText: 'text-indigo-700 dark:text-indigo-400',
    borderClass: 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/25',
    recommendedToolIds: ['jwt-decoder', 'hmac-generator', 'aes-256', 'jasypt', 'openssl-cryptojs', 'invisible-characters'],
  },
  {
    id: 'devops',
    label: 'DevOps',
    tagline: 'Secrets and certificates',
    accentBg: 'bg-teal-600 text-white',
    accentText: 'text-teal-700 dark:text-teal-400',
    borderClass: 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/25',
    recommendedToolIds: ['kubernetes-secrets', 'certificate-decoder', 'pfx-to-pem', 'ansible-vault', 'sops-decrypt', 'ssh-fingerprint', 'cisco-type7', 'htpasswd-generator', 'htaccess-tester'],
  },
  {
    id: 'learners',
    label: 'Learners',
    tagline: 'See why it works',
    accentBg: 'bg-emerald-600 text-white',
    accentText: 'text-emerald-700 dark:text-emerald-400',
    borderClass: 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/25',
    recommendedToolIds: ['hash-decrypter', 'sha3-256-generator', 'aes-encrypt', 'pgp-keygen', 'string-size'],
  },
  {
    id: 'students',
    label: 'Students & teachers',
    tagline: 'Ready-made lessons',
    accentBg: 'bg-blue-600 text-white',
    accentText: 'text-blue-700 dark:text-blue-400',
    borderClass: 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/25',
    recommendedToolIds: ['binary-translator', 'sha256-generator', 'des-cipher', 'morse-code', 'ctf-chain'],
  },
  {
    id: 'kids',
    label: 'Kids & scouts',
    tagline: 'Secret codes to print',
    accentBg: 'bg-orange-600 text-white',
    accentText: 'text-orange-700 dark:text-orange-400',
    borderClass: 'border-orange-500 bg-orange-50/70 dark:bg-orange-950/25',
    recommendedToolIds: ['morse-code', 'rune-translator', 'binary-translator', 'image-steganography'],
  },
  {
    id: 'geocachers',
    label: 'Geocachers',
    tagline: 'Hints and coordinates',
    accentBg: 'bg-yellow-700 text-white',
    accentText: 'text-yellow-700 dark:text-yellow-400',
    borderClass: 'border-yellow-600 bg-yellow-50/70 dark:bg-yellow-950/25',
    recommendedToolIds: ['rune-translator', 'morse-code', 'image-steganography', 'ctf-chain'],
  },
  {
    id: 'ctf',
    label: 'CTF players',
    tagline: 'Peel every layer',
    accentBg: 'bg-violet-600 text-white',
    accentText: 'text-violet-700 dark:text-violet-400',
    borderClass: 'border-violet-500 bg-violet-50/70 dark:bg-violet-950/25',
    recommendedToolIds: ['ctf-chain', 'image-steganography', 'jwt-decoder', 'hash-decrypter', 'cisco-type7', 'hex-bin2hex'],
  },
];

// ============================================================================
// 6. TOTAL COUNT & FEATURED CARD HELPERS
// ============================================================================

export const TOTAL_CATALOG_COUNT =
  HASH_ALGORITHMS.length + CIPHER_VARIANTS.length + ENCODING_LIST.length + 14; // 60 + 174 + 7 + 14 = 255 real capabilities

export const MOST_USED_TOOL_IDS = [
  'aes-encrypt',
  'md5-decrypt',
  'sha256-generator',
  'base64-encode',
  'jwt-decoder',
  'pgp-encrypt-decrypt',
  'binary-translator',
  'csv-tools',
] as const;

export const CATEGORY_HUB_CARDS: {
  id: SecurityCategoryId;
  title: string;
  subtitle: string;
  footerLinks: { label: string; target: 'category' | 'hashes' | 'ciphers' | 'encodings' | 'devtools' | 'devops' }[];
  previewToolIds: string[];
}[] = [
  {
    id: 'decrypt',
    title: 'Decrypt',
    subtitle: 'Hashes, encrypted text and secrets',
    previewToolIds: ['md5-decrypt', 'sha1-decrypt', 'hash-decrypter', 'openssl-cryptojs', 'pgp-message', 'jasypt'],
    footerLinks: [{ label: 'All decryption tools →', target: 'category' }],
  },
  {
    id: 'encrypt',
    title: 'Encrypt & Keys',
    subtitle: 'Lock text with a secret',
    previewToolIds: ['aes-encrypt', 'aes-256', 'triple-des', 'des-cipher', 'blowfish-cipher', 'pgp-encrypt-decrypt'],
    footerLinks: [{ label: `All ${CIPHER_VARIANTS.length} ciphers →`, target: 'ciphers' }],
  },
  {
    id: 'hash',
    title: 'Hash & Passwords',
    subtitle: 'One-way fingerprints',
    previewToolIds: ['sha256-generator', 'md5-generator', 'sha512-generator', 'sha1-generator', 'sha3-256-generator', 'crc32b-generator'],
    footerLinks: [{ label: `All ${HASH_ALGORITHMS.length} hash algorithms →`, target: 'hashes' }],
  },
  {
    id: 'encode',
    title: 'Encode & Convert',
    subtitle: 'Text in, encoded text out',
    previewToolIds: ['base64-encode', 'url-encoding', 'hex-bin2hex', 'uuencode', 'binary-translator', 'rune-translator'],
    footerLinks: [{ label: `All ${ENCODING_LIST.length} encodings →`, target: 'encodings' }],
  },
  {
    id: 'devtools',
    title: 'Developers & DevOps',
    subtitle: 'Tokens, secrets, certificates',
    previewToolIds: ['jwt-decoder', 'hmac-generator', 'kubernetes-secrets', 'certificate-decoder', 'htpasswd-generator', 'htaccess-tester'],
    footerLinks: [
      { label: 'All developer tools →', target: 'devtools' },
      { label: 'All DevOps tools →', target: 'devops' },
    ],
  },
  {
    id: 'files',
    title: 'Files & text',
    subtitle: 'CSV, email, images, Unicode',
    previewToolIds: ['csv-tools', 'email-headers', 'image-steganography', 'invisible-characters', 'fix-garbled-text', 'string-size'],
    footerLinks: [],
  },
];
