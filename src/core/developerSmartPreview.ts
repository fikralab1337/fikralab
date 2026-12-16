import type { DevSmartMatch } from './developerCatalog';
import { runCodeTransform } from './developerTransforms';
import {
  calculateIpv4Subnet,
  convertDockerRunToCompose,
  formatSqlQuery,
  lookupMacVendor,
  parseColorString,
  parseCronExpression,
  parseFlexibleDate,
  formatDateMulti,
  decodeOutlookSafelink,
  validateAndParseIban,
} from './developerEngine';
import { decodeJwtToken } from './securityEngine';

export interface SmartQuickPreview {
  title: string;
  preview: string;
  copyValue: string;
}

export interface SmartSamplePreset {
  id: 'json' | 'jwt' | 'docker' | 'sql' | 'svg' | 'cidr';
  label: string;
  value: string;
}

export const SMART_SAMPLES: SmartSamplePreset[] = [
  {
    id: 'json',
    label: 'JSON',
    value: '{\n  "id": 101,\n  "service": "FikraLab API",\n  "offline": true,\n  "tags": ["dev", "crypto"]\n}',
  },
  {
    id: 'jwt',
    label: 'JWT',
    value:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZXYtMTMzNyIsIm5hbWUiOiJGaWtyYUxhYiIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTczNDAwMDAwMH0.signature',
  },
  {
    id: 'docker',
    label: 'Docker',
    value: 'docker run -d --name api -p 8080:3000 -e NODE_ENV=production -v ./data:/app/data node:20-alpine',
  },
  {
    id: 'sql',
    label: 'SQL',
    value: 'select id, email, role from users where active = true order by id desc limit 20;',
  },
  {
    id: 'svg',
    label: 'SVG',
    value: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path stroke-width="2" d="M5 12h14"/></svg>',
  },
  {
    id: 'cidr',
    label: 'CIDR',
    value: '192.168.10.42/24',
  },
];

export function computeSmartQuickPreview(raw: string, match: DevSmartMatch | undefined): SmartQuickPreview | null {
  if (!match) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    if (match.transformId) {
      const out = runCodeTransform(match.transformId, trimmed);
      if (out) {
        return {
          title: match.detail,
          preview: out.length > 900 ? `${out.slice(0, 900)}\n...` : out,
          copyValue: out,
        };
      }
    }

    switch (match.reasonKey) {
      case 'dockerRun': {
        const out = convertDockerRunToCompose(trimmed);
        return { title: 'compose.yaml', preview: out, copyValue: out };
      }
      case 'sql': {
        const out = formatSqlQuery(trimmed, 'postgresql');
        return { title: 'PostgreSQL', preview: out, copyValue: out };
      }
      case 'jwt': {
        const decoded = decodeJwtToken(trimmed);
        const out = JSON.stringify({ header: decoded.header, payload: decoded.payload }, null, 2);
        return { title: `JWT (${decoded.alg})`, preview: out, copyValue: out };
      }
      case 'cidr': {
        const sub = calculateIpv4Subnet(trimmed);
        const out = [
          `Network:   ${sub.networkAddress}`,
          `Broadcast: ${sub.broadcastAddress}`,
          `Netmask:   ${sub.subnetMask}`,
          `Usable:    ${sub.firstUsable} - ${sub.lastUsable} (${sub.usableHosts} hosts)`,
        ].join('\n');
        return { title: 'IPv4 Subnet', preview: out, copyValue: out };
      }
      case 'mac': {
        const info = lookupMacVendor(trimmed);
        if (!info.valid) return null;
        const out = `${info.normalized} | OUI ${info.oui} | ${info.vendor} (${info.administration}, ${info.cast})`;
        return { title: 'IEEE OUI', preview: out, copyValue: info.vendor };
      }
      case 'iban': {
        const iban = validateAndParseIban(trimmed);
        const out = `${iban.valid ? 'VALID' : 'INVALID'} | ${iban.countryName} (${iban.countryCode}) | ${iban.formatted || trimmed}`;
        return { title: 'ISO 13616', preview: out, copyValue: iban.formatted || trimmed };
      }
      case 'cron': {
        const cron = parseCronExpression(trimmed, 3);
        const out = `${cron.summary}\n${cron.nextRuns.join('\n')}`;
        return { title: 'Cron Schedule', preview: out, copyValue: out };
      }
      case 'color': {
        const col = parseColorString(trimmed);
        if (!col) return null;
        const out = `HEX: ${col.hex} | RGB: ${col.rgb} | HSL: ${col.hsl}`;
        return { title: 'Color Formats', preview: out, copyValue: col.hex };
      }
      case 'timestamp': {
        const d = parseFlexibleDate(trimmed, 'auto');
        if (!d) return null;
        const multi = formatDateMulti(d);
        const out = `ISO 8601: ${multi.iso8601}\nUTC:      ${multi.utcString}\nLocal:    ${multi.localString}`;
        return { title: 'Timestamp', preview: out, copyValue: multi.iso8601 };
      }
      case 'safelink': {
        const dec = decodeOutlookSafelink(trimmed);
        return { title: 'Destination URL', preview: dec.targetUrl, copyValue: dec.targetUrl };
      }
      case 'url': {
        const u = new URL(trimmed);
        const out = `Origin: ${u.origin}\nPath:   ${u.pathname}${u.search ? `\nQuery:  ${u.search}` : ''}`;
        return { title: 'Parsed URL', preview: out, copyValue: u.href };
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}
