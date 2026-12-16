export type DevCategoryId =
  | 'transforms'
  | 'crypto'
  | 'converters'
  | 'web'
  | 'media'
  | 'devops'
  | 'math'
  | 'text';

export type TransformSourceGroup =
  | 'svg'
  | 'html'
  | 'json'
  | 'json-schema'
  | 'css'
  | 'javascript'
  | 'graphql'
  | 'jsonld'
  | 'typescript'
  | 'flow'
  | 'others';

export type TransformId =
  // SVG
  | 'svg-to-jsx'
  | 'svg-to-react-native'
  // HTML
  | 'html-to-jsx'
  | 'html-to-pug'
  // JSON
  | 'json-to-bigquery'
  | 'json-to-flow'
  | 'json-to-go-bson'
  | 'json-to-go-struct'
  | 'json-to-graphql'
  | 'json-to-io-ts'
  | 'json-to-java'
  | 'json-to-jsdoc'
  | 'json-to-json-schema'
  | 'json-to-kotlin'
  | 'json-to-mobx'
  | 'json-to-mongoose'
  | 'json-to-mysql'
  | 'json-to-proptypes'
  | 'json-to-rust-serde'
  | 'json-to-sarcastic'
  | 'json-to-scala'
  | 'json-to-toml'
  | 'json-to-typescript'
  | 'json-to-yaml'
  | 'json-to-zod'
  // JSON Schema
  | 'json-schema-to-openapi'
  | 'json-schema-to-protobuf'
  | 'json-schema-to-ts'
  | 'json-schema-to-zod'
  // CSS
  | 'css-to-js'
  | 'css-to-tailwind'
  | 'css-to-template-literal'
  // JavaScript
  | 'js-to-json'
  | 'js-to-ts'
  // GraphQL
  | 'graphql-to-components'
  | 'graphql-to-flow'
  | 'graphql-to-fragment-matcher'
  | 'graphql-to-introspection'
  | 'graphql-to-java'
  | 'graphql-to-resolvers'
  | 'graphql-to-ast'
  | 'graphql-to-typescript'
  | 'graphql-to-ts-mongodb'
  // JSON-LD
  | 'jsonld-to-compacted'
  | 'jsonld-to-expanded'
  | 'jsonld-to-flattened'
  | 'jsonld-to-framed'
  | 'jsonld-to-nquads'
  | 'jsonld-to-normalized'
  // TypeScript
  | 'ts-to-flow'
  | 'ts-to-json-schema'
  | 'ts-to-js'
  | 'ts-to-dts'
  | 'ts-to-zod'
  // Flow
  | 'flow-to-js'
  | 'flow-to-ts'
  | 'flow-to-dts'
  // Others
  | 'cadence-to-go'
  | 'markdown-to-html'
  | 'toml-to-json'
  | 'toml-to-yaml'
  | 'xml-to-json'
  | 'yaml-to-json'
  | 'yaml-to-toml';

export interface CodeTransformDef {
  id: TransformId;
  group: TransformSourceGroup;
  sourceLabel: string;
  targetLabel: string;
  title: string;
  inputLang: string;
  outputLang: string;
  outputExt: string;
  sampleInput: string;
  sampleAux?: string;
}

export type DevToolId =
  // Transform studio hub + shortcut tools
  | 'code-transforms'
  | 'json-to-yaml'
  | 'json-to-toml'
  | 'yaml-to-json'
  | 'yaml-to-toml'
  | 'toml-to-json'
  | 'toml-to-yaml'
  | 'xml-to-json'
  | 'json-to-xml'
  | 'markdown-to-html'
  // Crypto & Security
  | 'token-generator'
  | 'hash-text'
  | 'bcrypt'
  | 'uuid-generator'
  | 'ulid-generator'
  | 'encrypt-decrypt'
  | 'bip39-generator'
  | 'hmac-generator'
  | 'rsa-keygen'
  | 'password-strength'
  | 'pdf-signature-checker'
  // Converters
  | 'datetime-converter'
  | 'integer-base-converter'
  | 'roman-numeral-converter'
  | 'base64-string'
  | 'base64-file'
  | 'color-converter'
  | 'case-converter'
  | 'nato-alphabet'
  | 'text-to-binary'
  | 'text-to-unicode'
  | 'list-converter'
  // Web & Markup
  | 'url-encoder'
  | 'html-entities'
  | 'url-parser'
  | 'device-info'
  | 'basic-auth'
  | 'open-graph-meta'
  | 'otp-generator'
  | 'mime-types'
  | 'jwt-parser'
  | 'keycode-info'
  | 'slugify'
  | 'html-wysiwyg'
  | 'user-agent-parser'
  | 'http-status-codes'
  | 'json-diff'
  | 'outlook-safelink'
  // Media & QR
  | 'qr-code-generator'
  | 'wifi-qr-generator'
  | 'svg-placeholder'
  | 'camera-recorder'
  // Development & DevOps
  | 'git-cheatsheet'
  | 'random-port'
  | 'crontab-generator'
  | 'json-prettify'
  | 'json-minify'
  | 'json-to-csv'
  | 'sql-prettify'
  | 'chmod-calculator'
  | 'docker-run-compose'
  | 'xml-formatter'
  | 'yaml-formatter'
  // Network
  | 'email-normalizer'
  | 'regex-tester'
  | 'regex-cheatsheet'
  | 'ipv4-subnet'
  | 'ipv4-converter'
  | 'ipv4-range-expander'
  | 'mac-lookup'
  | 'mac-generator'
  | 'ipv6-ula-generator'
  // Math & Measurement
  | 'math-evaluator'
  | 'eta-calculator'
  | 'percentage-calculator'
  | 'chronometer'
  | 'temperature-converter'
  | 'benchmark-builder'
  // Text, Data & Parsing
  | 'lorem-ipsum'
  | 'text-statistics'
  | 'emoji-picker'
  | 'string-obfuscator'
  | 'text-diff'
  | 'numeronym-generator'
  | 'ascii-art'
  | 'phone-parser'
  | 'iban-validator';

export interface DevToolEntry {
  id: DevToolId;
  category: DevCategoryId;
  title: string;
  subtitle: string;
  tags: string[];
  transformPresetId?: TransformId;
  featured?: boolean;
}

const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon-shield">
  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  <circle cx="12" cy="11" r="3" />
</svg>`;

const SAMPLE_HTML = `<section id="hero" class="card p-6" style="background-color: #0f172a; border-radius: 12px;">
  <label for="api-key" class="text-sm font-bold">API Key</label>
  <input id="api-key" type="text" readonly placeholder="Paste key..." />
  <button type="button" onclick="copyKey()">Copy</button>
</section>`;

const SAMPLE_JSON = `{
  "id": 1042,
  "name": "FikraLab Workspace",
  "active": true,
  "monthlyPrice": 29.99,
  "owner": {
    "email": "studio@fikralab.dev",
    "verified": true
  },
  "tags": ["offline", "privacy", "typescript"]
}`;

const SAMPLE_JSON_SCHEMA = `{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "InvoicePayload",
  "type": "object",
  "required": ["id", "amount", "currency"],
  "properties": {
    "id": { "type": "string" },
    "amount": { "type": "number" },
    "currency": { "type": "string", "enum": ["MAD", "USD", "EUR"] },
    "paid": { "type": "boolean" },
    "items": {
      "type": "array",
      "items": { "type": "string" }
    }
  }
}`;

const SAMPLE_CSS = `.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 24px;
  background-color: #ffffff;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 600;
  color: #0f172a;
}`;

const SAMPLE_JS = `const config = {
  appName: 'FikraLab',
  version: 2,
  offline: true,
  tags: ['tools', 'crypto'],
  limits: {
    maxMb: 50,
    retries: 3
  }
};`;

const SAMPLE_JS_TYPED = `export function calculateInvoiceTotal(subtotal, taxRate, discount) {
  const safeSub = Number(subtotal) || 0;
  const tax = safeSub * (Number(taxRate) || 0.2);
  return safeSub + tax - (Number(discount) || 0);
}

const invoice = {
  id: 'INV-2026-01',
  total: 1200,
  paid: false
};`;

const SAMPLE_GRAPHQL = `scalar DateTime

enum InvoiceStatus {
  DRAFT
  SENT
  PAID
}

type Client {
  id: ID!
  name: String!
  email: String
}

type Invoice {
  id: ID!
  number: String!
  amount: Float!
  status: InvoiceStatus!
  client: Client!
  tags: [String!]!
  createdAt: DateTime
}`;

const SAMPLE_JSONLD = `{
  "@context": {
    "name": "https://schema.org/name",
    "url": { "@id": "https://schema.org/url", "@type": "@id" },
    "creator": "https://schema.org/creator"
  },
  "@id": "https://fikralab.dev/tools/dev-studio",
  "@type": "https://schema.org/SoftwareApplication",
  "name": "FikraLab Developer Studio",
  "url": "https://fikralab.dev",
  "creator": "FikraLab"
}`;

const SAMPLE_TS = `export interface UserAccount {
  readonly id: string;
  email: string;
  role: 'admin' | 'member';
  quota?: number;
}

export type AuthResult = {
  ok: boolean;
  token?: string;
};

export function greetUser(user: UserAccount, uppercase: boolean = false): string {
  const label: string = \`\${user.email} (\${user.role})\`;
  return uppercase ? label.toUpperCase() : label;
}`;

const SAMPLE_FLOW = `// @flow
export type ProjectConfig = {
  +id: string,
  title: string,
  +retries?: number,
};

export function formatLabel(cfg: ProjectConfig, prefix: string): string {
  return prefix + ': ' + cfg.title;
}`;

const SAMPLE_CADENCE = `access(all) contract InvoiceRegistry {
  access(all) struct Receipt {
    access(all) let id: UInt64
    access(all) let payer: Address
    access(all) let amount: UFix64
    access(all) let settled: Bool
  }

  access(all) resource Vault {
    access(all) var balance: UFix64
  }
}`;

const SAMPLE_MD = `# FikraLab Developer Studio

Convert **Markdown**, inspect schemas, and generate production code **100% offline**.

- Zero cloud uploads
- Instant live preview
- Print directly as PDF

\`\`\`ts
const ready: boolean = true;
\`\`\`
`;

const SAMPLE_TOML = `title = "FikraLab Config"

[server]
host = "127.0.0.1"
port = 3000
offline = true

[database]
ports = [5432, 5433]
enabled = true`;

const SAMPLE_YAML = `title: FikraLab Config
server:
  host: 127.0.0.1
  port: 3000
  offline: true
tags:
  - typescript
  - offline`;

const SAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<workspace name="FikraLab">
  <service id="1" enabled="true">
    <title>Developer Studio</title>
    <port>3000</port>
  </service>
</workspace>`;

export const TRANSFORM_GROUP_LABELS: Record<TransformSourceGroup, string> = {
  svg: 'SVG',
  html: 'HTML',
  json: 'JSON',
  'json-schema': 'JSON Schema',
  css: 'CSS',
  javascript: 'JavaScript',
  graphql: 'GraphQL',
  jsonld: 'JSON-LD',
  typescript: 'TypeScript',
  flow: 'Flow',
  others: 'Others',
};

export const CODE_TRANSFORMS: CodeTransformDef[] = [
  // SVG
  { id: 'svg-to-jsx', group: 'svg', sourceLabel: 'SVG', targetLabel: 'JSX', title: 'SVG to JSX', inputLang: 'xml', outputLang: 'jsx', outputExt: 'jsx', sampleInput: SAMPLE_SVG },
  { id: 'svg-to-react-native', group: 'svg', sourceLabel: 'SVG', targetLabel: 'React Native', title: 'SVG to React Native', inputLang: 'xml', outputLang: 'tsx', outputExt: 'tsx', sampleInput: SAMPLE_SVG },

  // HTML
  { id: 'html-to-jsx', group: 'html', sourceLabel: 'HTML', targetLabel: 'JSX', title: 'HTML to JSX', inputLang: 'html', outputLang: 'jsx', outputExt: 'jsx', sampleInput: SAMPLE_HTML },
  { id: 'html-to-pug', group: 'html', sourceLabel: 'HTML', targetLabel: 'Pug', title: 'HTML to Pug', inputLang: 'html', outputLang: 'pug', outputExt: 'pug', sampleInput: SAMPLE_HTML },

  // JSON
  { id: 'json-to-bigquery', group: 'json', sourceLabel: 'JSON', targetLabel: 'BigQuery Schema', title: 'JSON to BigQuery Schema', inputLang: 'json', outputLang: 'json', outputExt: 'json', sampleInput: SAMPLE_JSON },
  { id: 'json-to-flow', group: 'json', sourceLabel: 'JSON', targetLabel: 'Flow', title: 'JSON to Flow', inputLang: 'json', outputLang: 'flow', outputExt: 'js', sampleInput: SAMPLE_JSON },
  { id: 'json-to-go-bson', group: 'json', sourceLabel: 'JSON', targetLabel: 'Go Bson', title: 'JSON to Go Bson', inputLang: 'json', outputLang: 'go', outputExt: 'go', sampleInput: SAMPLE_JSON },
  { id: 'json-to-go-struct', group: 'json', sourceLabel: 'JSON', targetLabel: 'Go Struct', title: 'JSON to Go Struct', inputLang: 'json', outputLang: 'go', outputExt: 'go', sampleInput: SAMPLE_JSON },
  { id: 'json-to-graphql', group: 'json', sourceLabel: 'JSON', targetLabel: 'GraphQL', title: 'JSON to GraphQL', inputLang: 'json', outputLang: 'graphql', outputExt: 'graphql', sampleInput: SAMPLE_JSON },
  { id: 'json-to-io-ts', group: 'json', sourceLabel: 'JSON', targetLabel: 'io-ts', title: 'JSON to io-ts', inputLang: 'json', outputLang: 'typescript', outputExt: 'ts', sampleInput: SAMPLE_JSON },
  { id: 'json-to-java', group: 'json', sourceLabel: 'JSON', targetLabel: 'Java', title: 'JSON to Java', inputLang: 'json', outputLang: 'java', outputExt: 'java', sampleInput: SAMPLE_JSON },
  { id: 'json-to-jsdoc', group: 'json', sourceLabel: 'JSON', targetLabel: 'JSDoc', title: 'JSON to JSDoc', inputLang: 'json', outputLang: 'javascript', outputExt: 'js', sampleInput: SAMPLE_JSON },
  { id: 'json-to-json-schema', group: 'json', sourceLabel: 'JSON', targetLabel: 'JSON Schema', title: 'JSON to JSON Schema', inputLang: 'json', outputLang: 'json', outputExt: 'schema.json', sampleInput: SAMPLE_JSON },
  { id: 'json-to-kotlin', group: 'json', sourceLabel: 'JSON', targetLabel: 'Kotlin', title: 'JSON to Kotlin', inputLang: 'json', outputLang: 'kotlin', outputExt: 'kt', sampleInput: SAMPLE_JSON },
  { id: 'json-to-mobx', group: 'json', sourceLabel: 'JSON', targetLabel: 'MobX-State-Tree Model', title: 'JSON to MobX-State-Tree', inputLang: 'json', outputLang: 'typescript', outputExt: 'ts', sampleInput: SAMPLE_JSON },
  { id: 'json-to-mongoose', group: 'json', sourceLabel: 'JSON', targetLabel: 'Mongoose Schema', title: 'JSON to Mongoose Schema', inputLang: 'json', outputLang: 'javascript', outputExt: 'js', sampleInput: SAMPLE_JSON },
  { id: 'json-to-mysql', group: 'json', sourceLabel: 'JSON', targetLabel: 'MySQL', title: 'JSON to MySQL', inputLang: 'json', outputLang: 'sql', outputExt: 'sql', sampleInput: SAMPLE_JSON },
  { id: 'json-to-proptypes', group: 'json', sourceLabel: 'JSON', targetLabel: 'React PropTypes', title: 'JSON to React PropTypes', inputLang: 'json', outputLang: 'javascript', outputExt: 'js', sampleInput: SAMPLE_JSON },
  { id: 'json-to-rust-serde', group: 'json', sourceLabel: 'JSON', targetLabel: 'Rust Serde', title: 'JSON to Rust Serde', inputLang: 'json', outputLang: 'rust', outputExt: 'rs', sampleInput: SAMPLE_JSON },
  { id: 'json-to-sarcastic', group: 'json', sourceLabel: 'JSON', targetLabel: 'Sarcastic', title: 'JSON to Sarcastic', inputLang: 'json', outputLang: 'javascript', outputExt: 'js', sampleInput: SAMPLE_JSON },
  { id: 'json-to-scala', group: 'json', sourceLabel: 'JSON', targetLabel: 'Scala Case Class', title: 'JSON to Scala Case Class', inputLang: 'json', outputLang: 'scala', outputExt: 'scala', sampleInput: SAMPLE_JSON },
  { id: 'json-to-toml', group: 'json', sourceLabel: 'JSON', targetLabel: 'TOML', title: 'JSON to TOML', inputLang: 'json', outputLang: 'toml', outputExt: 'toml', sampleInput: SAMPLE_JSON },
  { id: 'json-to-typescript', group: 'json', sourceLabel: 'JSON', targetLabel: 'TypeScript', title: 'JSON to TypeScript', inputLang: 'json', outputLang: 'typescript', outputExt: 'ts', sampleInput: SAMPLE_JSON },
  { id: 'json-to-yaml', group: 'json', sourceLabel: 'JSON', targetLabel: 'YAML', title: 'JSON to YAML', inputLang: 'json', outputLang: 'yaml', outputExt: 'yaml', sampleInput: SAMPLE_JSON },
  { id: 'json-to-zod', group: 'json', sourceLabel: 'JSON', targetLabel: 'Zod Schema', title: 'JSON to Zod Schema', inputLang: 'json', outputLang: 'typescript', outputExt: 'ts', sampleInput: SAMPLE_JSON },

  // JSON Schema
  { id: 'json-schema-to-openapi', group: 'json-schema', sourceLabel: 'JSON Schema', targetLabel: 'OpenAPI Schema', title: 'JSON Schema to OpenAPI Schema', inputLang: 'json', outputLang: 'yaml', outputExt: 'yaml', sampleInput: SAMPLE_JSON_SCHEMA },
  { id: 'json-schema-to-protobuf', group: 'json-schema', sourceLabel: 'JSON Schema', targetLabel: 'Protobuf', title: 'JSON Schema to Protobuf', inputLang: 'json', outputLang: 'protobuf', outputExt: 'proto', sampleInput: SAMPLE_JSON_SCHEMA },
  { id: 'json-schema-to-ts', group: 'json-schema', sourceLabel: 'JSON Schema', targetLabel: 'TypeScript', title: 'JSON Schema to TypeScript', inputLang: 'json', outputLang: 'typescript', outputExt: 'ts', sampleInput: SAMPLE_JSON_SCHEMA },
  { id: 'json-schema-to-zod', group: 'json-schema', sourceLabel: 'JSON Schema', targetLabel: 'Zod Schema', title: 'JSON Schema to Zod Schema', inputLang: 'json', outputLang: 'typescript', outputExt: 'ts', sampleInput: SAMPLE_JSON_SCHEMA },

  // CSS
  { id: 'css-to-js', group: 'css', sourceLabel: 'CSS', targetLabel: 'JS Objects', title: 'CSS to JS Objects', inputLang: 'css', outputLang: 'javascript', outputExt: 'js', sampleInput: SAMPLE_CSS },
  { id: 'css-to-tailwind', group: 'css', sourceLabel: 'CSS', targetLabel: 'TailwindCSS', title: 'CSS to TailwindCSS', inputLang: 'css', outputLang: 'html', outputExt: 'txt', sampleInput: SAMPLE_CSS },
  { id: 'css-to-template-literal', group: 'css', sourceLabel: 'CSS', targetLabel: 'template literal', title: 'CSS to Template Literal', inputLang: 'css', outputLang: 'javascript', outputExt: 'js', sampleInput: SAMPLE_CSS },

  // JavaScript
  { id: 'js-to-json', group: 'javascript', sourceLabel: 'JavaScript', targetLabel: 'JSON', title: 'JavaScript to JSON', inputLang: 'javascript', outputLang: 'json', outputExt: 'json', sampleInput: SAMPLE_JS },
  { id: 'js-to-ts', group: 'javascript', sourceLabel: 'JavaScript', targetLabel: 'TypeScript', title: 'JavaScript to TypeScript', inputLang: 'javascript', outputLang: 'typescript', outputExt: 'ts', sampleInput: SAMPLE_JS_TYPED },

  // GraphQL
  { id: 'graphql-to-components', group: 'graphql', sourceLabel: 'GraphQL', targetLabel: 'Components', title: 'GraphQL to Components', inputLang: 'graphql', outputLang: 'tsx', outputExt: 'tsx', sampleInput: SAMPLE_GRAPHQL },
  { id: 'graphql-to-flow', group: 'graphql', sourceLabel: 'GraphQL', targetLabel: 'Flow', title: 'GraphQL to Flow', inputLang: 'graphql', outputLang: 'flow', outputExt: 'js', sampleInput: SAMPLE_GRAPHQL },
  { id: 'graphql-to-fragment-matcher', group: 'graphql', sourceLabel: 'GraphQL', targetLabel: 'Fragment Matcher', title: 'GraphQL to Fragment Matcher', inputLang: 'graphql', outputLang: 'json', outputExt: 'json', sampleInput: SAMPLE_GRAPHQL },
  { id: 'graphql-to-introspection', group: 'graphql', sourceLabel: 'GraphQL', targetLabel: 'Introspection JSON', title: 'GraphQL to Introspection JSON', inputLang: 'graphql', outputLang: 'json', outputExt: 'json', sampleInput: SAMPLE_GRAPHQL },
  { id: 'graphql-to-java', group: 'graphql', sourceLabel: 'GraphQL', targetLabel: 'JAVA', title: 'GraphQL to JAVA', inputLang: 'graphql', outputLang: 'java', outputExt: 'java', sampleInput: SAMPLE_GRAPHQL },
  { id: 'graphql-to-resolvers', group: 'graphql', sourceLabel: 'GraphQL', targetLabel: 'Resolvers Signature', title: 'GraphQL to Resolvers Signature', inputLang: 'graphql', outputLang: 'typescript', outputExt: 'ts', sampleInput: SAMPLE_GRAPHQL },
  { id: 'graphql-to-ast', group: 'graphql', sourceLabel: 'GraphQL', targetLabel: 'Schema AST', title: 'GraphQL to Schema AST', inputLang: 'graphql', outputLang: 'json', outputExt: 'json', sampleInput: SAMPLE_GRAPHQL },
  { id: 'graphql-to-typescript', group: 'graphql', sourceLabel: 'GraphQL', targetLabel: 'TypeScript', title: 'GraphQL to TypeScript', inputLang: 'graphql', outputLang: 'typescript', outputExt: 'ts', sampleInput: SAMPLE_GRAPHQL },
  { id: 'graphql-to-ts-mongodb', group: 'graphql', sourceLabel: 'GraphQL', targetLabel: 'TypeScript MongoDB', title: 'GraphQL to TypeScript MongoDB', inputLang: 'graphql', outputLang: 'typescript', outputExt: 'ts', sampleInput: SAMPLE_GRAPHQL },

  // JSON-LD
  { id: 'jsonld-to-compacted', group: 'jsonld', sourceLabel: 'JSON-LD', targetLabel: 'Compacted', title: 'JSON-LD to Compacted', inputLang: 'json', outputLang: 'json', outputExt: 'jsonld', sampleInput: SAMPLE_JSONLD },
  { id: 'jsonld-to-expanded', group: 'jsonld', sourceLabel: 'JSON-LD', targetLabel: 'Expanded', title: 'JSON-LD to Expanded', inputLang: 'json', outputLang: 'json', outputExt: 'jsonld', sampleInput: SAMPLE_JSONLD },
  { id: 'jsonld-to-flattened', group: 'jsonld', sourceLabel: 'JSON-LD', targetLabel: 'Flattened', title: 'JSON-LD to Flattened', inputLang: 'json', outputLang: 'json', outputExt: 'jsonld', sampleInput: SAMPLE_JSONLD },
  { id: 'jsonld-to-framed', group: 'jsonld', sourceLabel: 'JSON-LD', targetLabel: 'Framed', title: 'JSON-LD to Framed', inputLang: 'json', outputLang: 'json', outputExt: 'jsonld', sampleInput: SAMPLE_JSONLD },
  { id: 'jsonld-to-nquads', group: 'jsonld', sourceLabel: 'JSON-LD', targetLabel: 'N-Quads', title: 'JSON-LD to N-Quads', inputLang: 'json', outputLang: 'text', outputExt: 'nq', sampleInput: SAMPLE_JSONLD },
  { id: 'jsonld-to-normalized', group: 'jsonld', sourceLabel: 'JSON-LD', targetLabel: 'Normalized', title: 'JSON-LD to Normalized', inputLang: 'json', outputLang: 'text', outputExt: 'nq', sampleInput: SAMPLE_JSONLD },

  // TypeScript
  { id: 'ts-to-flow', group: 'typescript', sourceLabel: 'TypeScript', targetLabel: 'Flow', title: 'TypeScript to Flow', inputLang: 'typescript', outputLang: 'flow', outputExt: 'js', sampleInput: SAMPLE_TS },
  { id: 'ts-to-json-schema', group: 'typescript', sourceLabel: 'TypeScript', targetLabel: 'JSON Schema', title: 'TypeScript to JSON Schema', inputLang: 'typescript', outputLang: 'json', outputExt: 'schema.json', sampleInput: SAMPLE_TS },
  { id: 'ts-to-js', group: 'typescript', sourceLabel: 'TypeScript', targetLabel: 'plain JavaScript', title: 'TypeScript to plain JavaScript', inputLang: 'typescript', outputLang: 'javascript', outputExt: 'js', sampleInput: SAMPLE_TS },
  { id: 'ts-to-dts', group: 'typescript', sourceLabel: 'TypeScript', targetLabel: 'TypeScript Declaration', title: 'TypeScript to TypeScript Declaration', inputLang: 'typescript', outputLang: 'typescript', outputExt: 'd.ts', sampleInput: SAMPLE_TS },
  { id: 'ts-to-zod', group: 'typescript', sourceLabel: 'TypeScript', targetLabel: 'Zod Schema', title: 'TypeScript to Zod Schema', inputLang: 'typescript', outputLang: 'typescript', outputExt: 'ts', sampleInput: SAMPLE_TS },

  // Flow
  { id: 'flow-to-js', group: 'flow', sourceLabel: 'Flow', targetLabel: 'plain JavaScript', title: 'Flow to plain JavaScript', inputLang: 'flow', outputLang: 'javascript', outputExt: 'js', sampleInput: SAMPLE_FLOW },
  { id: 'flow-to-ts', group: 'flow', sourceLabel: 'Flow', targetLabel: 'TypeScript', title: 'Flow to TypeScript', inputLang: 'flow', outputLang: 'typescript', outputExt: 'ts', sampleInput: SAMPLE_FLOW },
  { id: 'flow-to-dts', group: 'flow', sourceLabel: 'Flow', targetLabel: 'TypeScript Declaration', title: 'Flow to TypeScript Declaration', inputLang: 'flow', outputLang: 'typescript', outputExt: 'd.ts', sampleInput: SAMPLE_FLOW },

  // Others
  { id: 'cadence-to-go', group: 'others', sourceLabel: 'Cadence', targetLabel: 'Go', title: 'Cadence to Go', inputLang: 'cadence', outputLang: 'go', outputExt: 'go', sampleInput: SAMPLE_CADENCE },
  { id: 'markdown-to-html', group: 'others', sourceLabel: 'Markdown', targetLabel: 'HTML', title: 'Markdown to HTML', inputLang: 'markdown', outputLang: 'html', outputExt: 'html', sampleInput: SAMPLE_MD },
  { id: 'toml-to-json', group: 'others', sourceLabel: 'TOML', targetLabel: 'JSON', title: 'TOML to JSON', inputLang: 'toml', outputLang: 'json', outputExt: 'json', sampleInput: SAMPLE_TOML },
  { id: 'toml-to-yaml', group: 'others', sourceLabel: 'TOML', targetLabel: 'YAML', title: 'TOML to YAML', inputLang: 'toml', outputLang: 'yaml', outputExt: 'yaml', sampleInput: SAMPLE_TOML },
  { id: 'xml-to-json', group: 'others', sourceLabel: 'XML', targetLabel: 'JSON', title: 'XML to JSON', inputLang: 'xml', outputLang: 'json', outputExt: 'json', sampleInput: SAMPLE_XML },
  { id: 'yaml-to-json', group: 'others', sourceLabel: 'YAML', targetLabel: 'JSON', title: 'YAML to JSON', inputLang: 'yaml', outputLang: 'json', outputExt: 'json', sampleInput: SAMPLE_YAML },
  { id: 'yaml-to-toml', group: 'others', sourceLabel: 'YAML', targetLabel: 'TOML', title: 'YAML to TOML', inputLang: 'yaml', outputLang: 'toml', outputExt: 'toml', sampleInput: SAMPLE_YAML },
];

export const DEV_TOOLS: DevToolEntry[] = [
  // Transforms Hub + Direct Shortcuts
  {
    id: 'code-transforms',
    category: 'transforms',
    title: 'Polyglot Code & Schema Studio',
    subtitle: '64 transforms across JSON, TypeScript, GraphQL, SVG, HTML, CSS, JSON Schema, JSON-LD, Flow, YAML & TOML',
    tags: ['transform', 'svg', 'jsx', 'react native', 'pug', 'bigquery', 'zod', 'rust', 'go', 'kotlin', 'scala', 'graphql', 'json-ld', 'protobuf', 'openapi', 'tailwind', 'flow', 'cadence'],
    transformPresetId: 'json-to-typescript',
    featured: true,
  },
  { id: 'json-to-yaml', category: 'converters', title: 'JSON to YAML converter', subtitle: 'Convert JSON into clean YAML live in your browser', tags: ['json', 'yaml', 'convert'], transformPresetId: 'json-to-yaml' },
  { id: 'json-to-toml', category: 'converters', title: 'JSON to TOML', subtitle: 'Parse and convert JSON objects into TOML config', tags: ['json', 'toml'], transformPresetId: 'json-to-toml' },
  { id: 'yaml-to-json', category: 'converters', title: 'YAML to JSON converter', subtitle: 'Convert YAML documents to formatted JSON live', tags: ['yaml', 'json'], transformPresetId: 'yaml-to-json' },
  { id: 'yaml-to-toml', category: 'converters', title: 'YAML to TOML', subtitle: 'Parse and convert YAML straight to TOML', tags: ['yaml', 'toml'], transformPresetId: 'yaml-to-toml' },
  { id: 'toml-to-json', category: 'converters', title: 'TOML to JSON', subtitle: 'Parse TOML manifests and output structured JSON', tags: ['toml', 'json'], transformPresetId: 'toml-to-json' },
  { id: 'toml-to-yaml', category: 'converters', title: 'TOML to YAML', subtitle: 'Convert Cargo/TOML configuration to YAML', tags: ['toml', 'yaml'], transformPresetId: 'toml-to-yaml' },
  { id: 'xml-to-json', category: 'converters', title: 'XML to JSON', subtitle: 'Transform XML documents and attributes into JSON', tags: ['xml', 'json'], transformPresetId: 'xml-to-json' },
  { id: 'json-to-xml', category: 'converters', title: 'JSON to XML', subtitle: 'Serialize JSON structures into well-formed XML', tags: ['json', 'xml'] },
  { id: 'markdown-to-html', category: 'web', title: 'Markdown to HTML', subtitle: 'Convert Markdown to HTML with live preview and Print to PDF', tags: ['markdown', 'html', 'pdf', 'print'], transformPresetId: 'markdown-to-html', featured: true },

  // Crypto & Security
  { id: 'token-generator', category: 'crypto', title: 'Token generator', subtitle: 'Generate random strings with uppercase, lowercase, numbers & symbols', tags: ['token', 'random', 'password', 'api key'] },
  { id: 'hash-text', category: 'crypto', title: 'Hash text', subtitle: 'Hash strings with MD5, SHA1, SHA256, SHA224, SHA512, SHA384, SHA3, RIPEMD160', tags: ['hash', 'md5', 'sha1', 'sha256', 'sha512', 'sha3', 'ripemd160'] },
  { id: 'bcrypt', category: 'crypto', title: 'Bcrypt', subtitle: 'Hash and verify strings using Bcrypt Blowfish cost rounds', tags: ['bcrypt', 'password', 'hash', 'compare'] },
  { id: 'uuid-generator', category: 'crypto', title: 'UUIDs generator', subtitle: 'Generate 128-bit v4 random, v1 timestamp & nil UUID batches', tags: ['uuid', 'guid', 'v4', 'v1'] },
  { id: 'ulid-generator', category: 'crypto', title: 'ULID generator', subtitle: 'Generate & decode sortable Crockford Base32 ULIDs', tags: ['ulid', 'id', 'sortable'] },
  { id: 'encrypt-decrypt', category: 'crypto', title: 'Encrypt / decrypt text', subtitle: 'Encrypt & decrypt text with AES, TripleDES, Rabbit, or RC4', tags: ['aes', 'tripledes', 'rabbit', 'rc4', 'encrypt', 'decrypt'] },
  { id: 'bip39-generator', category: 'crypto', title: 'BIP39 passphrase generator', subtitle: 'Generate mnemonics or convert between BIP39 phrase & entropy hex', tags: ['bip39', 'mnemonic', 'wallet', 'seed'] },
  { id: 'hmac-generator', category: 'crypto', title: 'HMAC generator', subtitle: 'Compute keyed HMAC authentication tags across SHA & MD5 hashes', tags: ['hmac', 'signature', 'api'] },
  { id: 'rsa-keygen', category: 'crypto', title: 'RSA key pair generator', subtitle: 'Generate RSA private & public PEM keypairs locally', tags: ['rsa', 'pem', 'keypair', 'public', 'private'] },
  { id: 'password-strength', category: 'crypto', title: 'Password strength analyser', subtitle: 'Estimate entropy bits, charset, crack time & weak patterns offline', tags: ['password', 'strength', 'entropy', 'crack time'] },
  { id: 'pdf-signature-checker', category: 'crypto', title: 'PDF signature checker', subtitle: 'Inspect embedded PDF digital signatures, ByteRange & PKCS#7 certificates', tags: ['pdf', 'signature', 'pkcs7', 'verify'] },

  // Converters
  { id: 'datetime-converter', category: 'converters', title: 'Date-time converter', subtitle: 'Convert dates between ISO, UTC, Unix ms/sec, RFC 2822 & ObjectId', tags: ['date', 'time', 'unix', 'timestamp', 'iso'] },
  { id: 'integer-base-converter', category: 'converters', title: 'Integer base converter', subtitle: 'Convert BigInt values across Binary, Octal, Decimal, Hex, Base64 & Base 2–36', tags: ['base', 'binary', 'hex', 'octal', 'decimal'] },
  { id: 'roman-numeral-converter', category: 'converters', title: 'Roman numeral converter', subtitle: 'Convert integers (1–3999) to Roman numerals and back', tags: ['roman', 'numeral', 'convert'] },
  { id: 'base64-string', category: 'converters', title: 'Base64 string encoder/decoder', subtitle: 'Encode and decode UTF-8 & URL-safe Base64 strings', tags: ['base64', 'encode', 'decode'] },
  { id: 'base64-file', category: 'converters', title: 'Base64 file converter', subtitle: 'Convert any file or image into Base64 / Data URI and restore files', tags: ['base64', 'file', 'image', 'data uri'] },
  { id: 'color-converter', category: 'converters', title: 'Color converter', subtitle: 'Convert HEX, RGB, HSL, HWB, and CSS color names with live picker', tags: ['color', 'hex', 'rgb', 'hsl', 'css'] },
  { id: 'case-converter', category: 'converters', title: 'Case converter', subtitle: 'Transform text between camelCase, PascalCase, snake_case, kebab-case & more', tags: ['case', 'camel', 'snake', 'kebab', 'pascal'] },
  { id: 'nato-alphabet', category: 'converters', title: 'Text to NATO alphabet', subtitle: 'Convert text into NATO phonetic radio spelling and back', tags: ['nato', 'phonetic', 'alpha', 'bravo'] },
  { id: 'text-to-binary', category: 'converters', title: 'Text to ASCII binary', subtitle: 'Translate UTF-8 text to 8-bit ASCII binary and back', tags: ['ascii', 'binary', '01'] },
  { id: 'text-to-unicode', category: 'converters', title: 'Text to Unicode', subtitle: 'Convert text to \\uXXXX, U+XXXX & HTML numeric entities', tags: ['unicode', 'utf16', 'codepoint'] },
  { id: 'list-converter', category: 'converters', title: 'List converter', subtitle: 'Sort, dedupe, transpose columns, trim, lowercase & add prefix/suffix', tags: ['list', 'sort', 'transpose', 'dedupe', 'prefix'] },

  // Web & Markup
  { id: 'url-encoder', category: 'web', title: 'Encode/decode URL strings', subtitle: 'Percent-encode parameters or decode URL-formatted text', tags: ['url', 'percent', 'encode', 'decode'] },
  { id: 'html-entities', category: 'web', title: 'Escape HTML entities', subtitle: 'Escape or unescape <, >, &, " and \' HTML entities safely', tags: ['html', 'entities', 'escape', 'unescape'] },
  { id: 'url-parser', category: 'web', title: 'URL parser', subtitle: 'Inspect protocol, origin, host, port, username, password & query params', tags: ['url', 'parser', 'query', 'params'] },
  { id: 'device-info', category: 'web', title: 'Device information', subtitle: 'Inspect viewport, pixel ratio, CPU threads, timezone & user agent', tags: ['device', 'screen', 'dpr', 'browser'] },
  { id: 'basic-auth', category: 'web', title: 'Basic auth generator', subtitle: 'Create or decode HTTP Authorization: Basic base64 headers', tags: ['basic auth', 'header', 'http'] },
  { id: 'open-graph-meta', category: 'web', title: 'Open graph meta generator', subtitle: 'Build OpenGraph & Twitter card HTML meta tags with live preview', tags: ['opengraph', 'seo', 'meta', 'social'] },
  { id: 'otp-generator', category: 'web', title: 'OTP code generator', subtitle: 'Generate & verify RFC 6238 TOTP MFA codes with live countdown', tags: ['otp', 'totp', '2fa', 'mfa', 'authenticator'] },
  { id: 'mime-types', category: 'web', title: 'MIME types', subtitle: 'Convert file extensions to MIME types and back across 120+ formats', tags: ['mime', 'content-type', 'extension'] },
  { id: 'jwt-parser', category: 'web', title: 'JWT parser', subtitle: 'Decode JWT header, payload, timestamps & verify HMAC signature', tags: ['jwt', 'token', 'bearer'] },
  { id: 'keycode-info', category: 'web', title: 'Keycode info', subtitle: 'Press any key to inspect key, code, keyCode, location & modifiers', tags: ['keycode', 'keyboard', 'event'] },
  { id: 'slugify', category: 'web', title: 'Slugify string', subtitle: 'Create clean URL, filename, and ID slugs from any string', tags: ['slug', 'url', 'seo', 'filename'] },
  { id: 'html-wysiwyg', category: 'web', title: 'HTML WYSIWYG editor', subtitle: 'Rich visual editor producing clean semantic HTML source live', tags: ['html', 'wysiwyg', 'editor', 'rich text'] },
  { id: 'user-agent-parser', category: 'web', title: 'User-agent parser', subtitle: 'Detect browser, rendering engine, OS, CPU & device model', tags: ['user-agent', 'browser', 'os', 'parser'] },
  { id: 'http-status-codes', category: 'web', title: 'HTTP status codes', subtitle: 'Searchable reference of all 1xx–5xx HTTP status codes & meanings', tags: ['http', 'status', '200', '404', '500'] },
  { id: 'json-diff', category: 'web', title: 'JSON diff', subtitle: 'Compare two JSON objects and highlight added, removed & changed paths', tags: ['json', 'diff', 'compare'], featured: true },
  { id: 'outlook-safelink', category: 'web', title: 'Outlook Safelink decoder', subtitle: 'Extract the clean destination URL from Microsoft SafeLinks', tags: ['outlook', 'safelink', 'microsoft', 'url'] },

  // Media & QR
  { id: 'qr-code-generator', category: 'media', title: 'QR Code generator', subtitle: 'Generate custom colored QR codes for URLs/text and export PNG or SVG', tags: ['qr', 'url', 'png', 'svg'] },
  { id: 'wifi-qr-generator', category: 'media', title: 'WiFi QR Code generator', subtitle: 'Create scannable WiFi QR codes with SSID, encryption & hidden toggle', tags: ['wifi', 'qr', 'ssid', 'password'] },
  { id: 'svg-placeholder', category: 'media', title: 'SVG placeholder generator', subtitle: 'Generate crisp custom-sized SVG placeholder graphics & Data URIs', tags: ['svg', 'placeholder', 'image'] },
  { id: 'camera-recorder', category: 'media', title: 'Camera recorder', subtitle: 'Capture snapshots or record video directly from your webcam locally', tags: ['camera', 'webcam', 'video', 'photo'] },

  // Development & DevOps
  { id: 'git-cheatsheet', category: 'devops', title: 'Git cheatsheet', subtitle: 'Searchable Git commands for branching, rebasing, stashing & undoing', tags: ['git', 'cheatsheet', 'commands'] },
  { id: 'random-port', category: 'devops', title: 'Random port generator', subtitle: 'Generate random registered/ephemeral ports outside 0–1023', tags: ['port', 'tcp', 'udp', 'random'] },
  { id: 'crontab-generator', category: 'devops', title: 'Crontab generator', subtitle: 'Build cron schedules, inspect plain-English meaning & next run times', tags: ['cron', 'crontab', 'schedule'], featured: true },
  { id: 'json-prettify', category: 'devops', title: 'JSON prettify and format', subtitle: 'Format JSON with custom indentation and optional sorted keys', tags: ['json', 'prettify', 'format'], featured: true },
  { id: 'json-minify', category: 'devops', title: 'JSON minify', subtitle: 'Compact JSON to a single line removing extra whitespace', tags: ['json', 'minify', 'compress'] },
  { id: 'json-to-csv', category: 'devops', title: 'JSON to CSV', subtitle: 'Convert JSON arrays to CSV with automatic nested header detection', tags: ['json', 'csv', 'export'] },
  { id: 'sql-prettify', category: 'devops', title: 'SQL prettify and format', subtitle: 'Format SQL queries across PostgreSQL, MySQL, SQLite & T-SQL', tags: ['sql', 'format', 'postgres', 'mysql'], featured: true },
  { id: 'chmod-calculator', category: 'devops', title: 'Chmod calculator', subtitle: 'Compute octal 755, symbolic -rwxr-xr-x & chmod commands visually', tags: ['chmod', 'linux', 'permissions'] },
  { id: 'docker-run-compose', category: 'devops', title: 'Docker run to Docker compose', subtitle: 'Convert docker run CLI flags into clean compose.yaml manifests', tags: ['docker', 'compose', 'yaml', 'container'], featured: true },
  { id: 'xml-formatter', category: 'devops', title: 'XML formatter', subtitle: 'Prettify or minify XML payloads with indentation control', tags: ['xml', 'format', 'minify'] },
  { id: 'yaml-formatter', category: 'devops', title: 'YAML prettify and format', subtitle: 'Format & normalize YAML indentation and sort keys cleanly', tags: ['yaml', 'format', 'prettify'] },

  // Network
  { id: 'email-normalizer', category: 'devops', title: 'Email normalizer', subtitle: 'Normalize and deduplicate email addresses (+tags, casing, Gmail dots)', tags: ['email', 'normalize', 'dedupe'] },
  { id: 'regex-tester', category: 'devops', title: 'Regex Tester', subtitle: 'Test regular expressions with match highlights, groups & replace', tags: ['regex', 'regexp', 'test', 'match'], featured: true },
  { id: 'regex-cheatsheet', category: 'devops', title: 'Regex cheatsheet', subtitle: 'JavaScript regex syntax reference with 1-click live test links', tags: ['regex', 'cheatsheet', 'patterns'] },
  { id: 'ipv4-subnet', category: 'devops', title: 'IPv4 subnet calculator', subtitle: 'Calculate network, broadcast, usable range, mask & binary from CIDR', tags: ['ipv4', 'cidr', 'subnet', 'netmask'] },
  { id: 'ipv4-converter', category: 'devops', title: 'IPv4 address converter', subtitle: 'Convert IPv4 to decimal integer, binary, hex, IPv6-mapped & rDNS', tags: ['ipv4', 'ip', 'binary', 'hex', 'ipv6'] },
  { id: 'ipv4-range-expander', category: 'devops', title: 'IPv4 range expander', subtitle: 'Compute exact minimal CIDR blocks covering a start–end IP range', tags: ['ipv4', 'cidr', 'range'] },
  { id: 'mac-lookup', category: 'devops', title: 'MAC address lookup', subtitle: 'Identify IEEE OUI device vendor & NIC type offline from MAC address', tags: ['mac', 'oui', 'vendor', 'network'] },
  { id: 'mac-generator', category: 'devops', title: 'MAC address generator', subtitle: 'Generate batches of MAC addresses with custom prefix & casing', tags: ['mac', 'generator', 'address'] },
  { id: 'ipv6-ula-generator', category: 'devops', title: 'IPv6 ULA generator', subtitle: 'Generate RFC 4193 fd00::/8 local non-routable IPv6 prefixes', tags: ['ipv6', 'ula', 'rfc4193'] },

  // Math & Measurement
  { id: 'math-evaluator', category: 'math', title: 'Math evaluator', subtitle: 'Evaluate math expressions safely (sqrt, trig, log, powers, constants)', tags: ['math', 'calculator', 'expression'] },
  { id: 'eta-calculator', category: 'math', title: 'ETA calculator', subtitle: 'Calculate estimated download/transfer completion duration & time', tags: ['eta', 'download', 'time', 'speed'] },
  { id: 'percentage-calculator', category: 'math', title: 'Percentage calculator', subtitle: 'Solve X% of Y, ratio percentage & percentage increase/decrease', tags: ['percent', 'percentage', 'math'] },
  { id: 'chronometer', category: 'math', title: 'Chronometer', subtitle: 'High-precision stopwatch with split lap intervals and delta tracking', tags: ['chronometer', 'stopwatch', 'timer', 'laps'] },
  { id: 'temperature-converter', category: 'math', title: 'Temperature converter', subtitle: 'Convert live across Kelvin, Celsius, Fahrenheit, Rankine, Delisle & more', tags: ['temperature', 'celsius', 'fahrenheit', 'kelvin'] },
  { id: 'benchmark-builder', category: 'math', title: 'Benchmark builder', subtitle: 'Compare execution timings with mean, median, std-dev & speedup ratios', tags: ['benchmark', 'performance', 'compare'] },

  // Text, Data & Parsing
  { id: 'lorem-ipsum', category: 'text', title: 'Lorem ipsum generator', subtitle: 'Generate custom paragraphs, sentences, or words with HTML option', tags: ['lorem', 'placeholder', 'text'] },
  { id: 'text-statistics', category: 'text', title: 'Text statistics', subtitle: 'Count chars, words, lines, paragraphs, reading time & UTF-8 bytes', tags: ['text', 'stats', 'word count', 'bytes'] },
  { id: 'emoji-picker', category: 'text', title: 'Emoji picker', subtitle: 'Search & copy emojis along with Unicode, UTF-16 & HTML codepoints', tags: ['emoji', 'unicode', 'picker'] },
  { id: 'string-obfuscator', category: 'text', title: 'String obfuscator', subtitle: 'Safely mask tokens, keys, or IBANs while keeping prefix/suffix hints', tags: ['obfuscate', 'mask', 'secret'] },
  { id: 'text-diff', category: 'text', title: 'Text diff', subtitle: 'Line-by-line comparison between two texts with clear change markers', tags: ['diff', 'compare', 'text'] },
  { id: 'numeronym-generator', category: 'text', title: 'Numeronym generator', subtitle: 'Create i18n-style numeronyms or expand edge-letter abbreviations', tags: ['numeronym', 'i18n', 'abbreviation'] },
  { id: 'ascii-art', category: 'text', title: 'ASCII Art Text Generator', subtitle: 'Render multi-style ASCII banner art fonts offline', tags: ['ascii', 'art', 'banner', 'figlet'] },
  { id: 'phone-parser', category: 'text', title: 'Phone parser and formatter', subtitle: 'Parse & format international phone numbers (E.164, national, tel:)', tags: ['phone', 'e164', 'country code', 'format'] },
  { id: 'iban-validator', category: 'text', title: 'IBAN validator and parser', subtitle: 'Validate ISO 13616 MOD-97 checksums & extract bank/BBAN structure', tags: ['iban', 'bank', 'mod97', 'validator'], featured: true },
];

export const DEV_CATEGORIES: { id: DevCategoryId | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'transforms', label: 'Code & Schema Transforms' },
  { id: 'crypto', label: 'Crypto & Tokens' },
  { id: 'converters', label: 'Converters' },
  { id: 'web', label: 'Web & Markup' },
  { id: 'devops', label: 'DevOps, Git & Network' },
  { id: 'media', label: 'QR, SVG & Media' },
  { id: 'math', label: 'Math & Timers' },
  { id: 'text', label: 'Text & Parsing' },
];

export interface DevSmartMatch {
  toolId: DevToolId;
  transformId?: TransformId;
  reasonKey:
    | 'svg'
    | 'html'
    | 'jsonSchema'
    | 'jsonLd'
    | 'json'
    | 'graphql'
    | 'css'
    | 'typescript'
    | 'yaml'
    | 'toml'
    | 'xml'
    | 'markdown'
    | 'dockerRun'
    | 'cron'
    | 'jwt'
    | 'safelink'
    | 'url'
    | 'cidr'
    | 'mac'
    | 'iban'
    | 'color'
    | 'sql'
    | 'bcrypt'
    | 'timestamp';
  detail: string;
}

export function detectDeveloperInput(raw: string): DevSmartMatch[] {
  const trimmed = raw.trim();
  if (trimmed.length < 2) return [];
  const matches: DevSmartMatch[] = [];

  if (/^<svg[\s>]/i.test(trimmed) && /<\/svg>/i.test(trimmed)) {
    matches.push({ toolId: 'code-transforms', transformId: 'svg-to-jsx', reasonKey: 'svg', detail: 'SVG Markup' });
  }
  if (/^docker\s+run\b/i.test(trimmed)) {
    matches.push({ toolId: 'docker-run-compose', reasonKey: 'dockerRun', detail: 'docker run CLI' });
  }
  if (/^[a-z0-9-]+:\/\/[^/\s]*safelinks\.protection\.outlook\.com/i.test(trimmed)) {
    matches.push({ toolId: 'outlook-safelink', reasonKey: 'safelink', detail: 'Outlook SafeLink' });
  } else if (/^https?:\/\/\S+$/i.test(trimmed)) {
    matches.push({ toolId: 'url-parser', reasonKey: 'url', detail: 'HTTP(S) URL' });
  }
  if (/^eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(trimmed)) {
    matches.push({ toolId: 'jwt-parser', reasonKey: 'jwt', detail: 'JWT Token' });
  }
  if (/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(trimmed)) {
    matches.push({ toolId: 'bcrypt', reasonKey: 'bcrypt', detail: 'Bcrypt Hash' });
  }
  if (/^(\d{1,3}\.){3}\d{1,3}\/([0-9]|[12][0-9]|3[0-2])$/.test(trimmed)) {
    matches.push({ toolId: 'ipv4-subnet', reasonKey: 'cidr', detail: 'IPv4 CIDR' });
  }
  if (/^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/.test(trimmed)) {
    matches.push({ toolId: 'mac-lookup', reasonKey: 'mac', detail: 'MAC-48' });
  }
  if (/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(trimmed.replace(/\s+/g, '').toUpperCase())) {
    matches.push({ toolId: 'iban-validator', reasonKey: 'iban', detail: 'IBAN' });
  }
  if (/^(@(annually|yearly|monthly|weekly|daily|hourly|reboot)|(([\d*,-/]+)\s+){4}[\d*,-/]+)$/.test(trimmed)) {
    matches.push({ toolId: 'crontab-generator', reasonKey: 'cron', detail: 'Cron Schedule' });
  }
  if (/^(#[0-9a-fA-F]{3,8}|rgb\(|rgba\(|hsl\(|hsla\()/i.test(trimmed)) {
    matches.push({ toolId: 'color-converter', reasonKey: 'color', detail: 'CSS Color' });
  }
  if (/^\d{10}(\d{3})?$/.test(trimmed) && Number(trimmed) > 946684800) {
    matches.push({ toolId: 'datetime-converter', reasonKey: 'timestamp', detail: trimmed.length === 13 ? 'Unix ms' : 'Unix sec' });
  }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        if ('@context' in parsed || '@type' in parsed) {
          matches.push({ toolId: 'code-transforms', transformId: 'jsonld-to-expanded', reasonKey: 'jsonLd', detail: 'JSON-LD' });
        } else if ('$schema' in parsed || ('properties' in parsed && parsed.type === 'object')) {
          matches.push({ toolId: 'code-transforms', transformId: 'json-schema-to-ts', reasonKey: 'jsonSchema', detail: 'JSON Schema' });
        } else {
          matches.push({ toolId: 'code-transforms', transformId: 'json-to-typescript', reasonKey: 'json', detail: 'JSON' });
        }
      } else {
        matches.push({ toolId: 'json-prettify', reasonKey: 'json', detail: 'JSON Array' });
      }
    } catch { /* not valid json */ }
  }

  if (/\b(type|input|enum|interface|union)\s+[A-Z]\w*[\s{]/.test(trimmed) && !/\bexport\s+interface\b/.test(trimmed)) {
    matches.push({ toolId: 'code-transforms', transformId: 'graphql-to-typescript', reasonKey: 'graphql', detail: 'GraphQL SDL' });
  }
  if (/\b(interface|type)\s+[A-Z]\w*\s*[={]/.test(trimmed) && /:\s*(string|number|boolean|unknown)/.test(trimmed)) {
    matches.push({ toolId: 'code-transforms', transformId: 'ts-to-zod', reasonKey: 'typescript', detail: 'TypeScript' });
  }
  if (/^<\w+[\s\S]*<\/\w+>$/m.test(trimmed) && !/^<svg/i.test(trimmed)) {
    if (trimmed.startsWith('<?xml') || (!/<(div|span|section|button|input|p|h1)\b/i.test(trimmed))) {
      matches.push({ toolId: 'code-transforms', transformId: 'xml-to-json', reasonKey: 'xml', detail: 'XML' });
    } else {
      matches.push({ toolId: 'code-transforms', transformId: 'html-to-jsx', reasonKey: 'html', detail: 'HTML' });
    }
  }
  if (/[.#]?\w[\w-]*\s*\{[^}]*:\s*[^};]+;/.test(trimmed) && !trimmed.startsWith('{')) {
    matches.push({ toolId: 'code-transforms', transformId: 'css-to-tailwind', reasonKey: 'css', detail: 'CSS' });
  }
  if (/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|WITH)\b/i.test(trimmed)) {
    matches.push({ toolId: 'sql-prettify', reasonKey: 'sql', detail: 'SQL Query' });
  }
  if (/^\[[a-zA-Z0-9_.-]+\]\s*$/m.test(trimmed) && /=/.test(trimmed)) {
    matches.push({ toolId: 'code-transforms', transformId: 'toml-to-json', reasonKey: 'toml', detail: 'TOML' });
  } else if (/^[a-zA-Z0-9_-]+:\s+.+$/m.test(trimmed) && !trimmed.startsWith('{') && !/^https?:/i.test(trimmed)) {
    matches.push({ toolId: 'code-transforms', transformId: 'yaml-to-json', reasonKey: 'yaml', detail: 'YAML' });
  }
  if (/^#{1,3}\s+.+/m.test(trimmed) && trimmed.includes('\n')) {
    matches.push({ toolId: 'code-transforms', transformId: 'markdown-to-html', reasonKey: 'markdown', detail: 'Markdown' });
  }

  const seen = new Set<string>();
  return matches.filter((m) => {
    const k = `${m.toolId}:${m.transformId ?? ''}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 4);
}
