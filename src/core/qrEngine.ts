import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import type {
  QrBodyShape,
  QrColorConfig,
  QrContentFields,
  QrContentType,
  QrDesignConfig,
  QrEyeBallShape,
  QrEyeFrameShape,
  QrLogoConfig,
  QrLogoPreset,
  QrStudioConfig,
  QrTemplatePreset,
} from './qrTypes';

const FALLBACK_PUBLIC_ORIGIN = 'https://fikralab-1337-cross-platform.web.app';

export function createQrId(): string {
  const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
  let slug = '';
  for (let i = 0; i < 10; i++) {
    slug += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `qr_${slug}`;
}

export function getDynamicQrBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location) {
    const origin = window.location.origin;
    if (origin.startsWith('http://') || origin.startsWith('https://')) {
      return origin.replace(/\/$/, '');
    }
  }
  return FALLBACK_PUBLIC_ORIGIN;
}

export function buildDynamicQrUrl(qrId: string, baseUrl?: string): string {
  const cleanBase = (baseUrl || getDynamicQrBaseUrl()).replace(/\/$/, '');
  return `${cleanBase}/?qr=${encodeURIComponent(qrId)}`;
}

export function validateHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate =
    trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : trimmed.includes('.') && !trimmed.includes(' ')
        ? `https://${trimmed}`
        : '';
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export const QR_LOGO_PRESETS: QrLogoPreset[] = [
  {
    id: 'fikralab',
    label: 'FikraLab',
    color: '#F59E0B',
    svgInner:
      '<rect x="4" y="4" width="40" height="40" rx="10" fill="#0F172A"/><path d="M15 15h18v5H21v4h10v5H21v9h-6V15z" fill="#F59E0B"/>',
  },
  {
    id: 'link',
    label: 'Link',
    color: '#2563EB',
    svgInner:
      '<rect x="4" y="4" width="40" height="40" rx="10" fill="#2563EB"/><path d="M20 28a5 5 0 0 1-3.54-8.54l4-4a5 5 0 0 1 7.08 7.08l-1.5 1.5M28 20a5 5 0 0 1 3.54 8.54l-4 4a5 5 0 0 1-7.08-7.08l1.5-1.5" fill="none" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round"/>',
  },
  {
    id: 'wifi',
    label: 'Wi-Fi',
    color: '#0EA5E9',
    svgInner:
      '<rect x="4" y="4" width="40" height="40" rx="10" fill="#0EA5E9"/><path d="M12 20a17 17 0 0 1 24 0M16.5 25a11 11 0 0 1 15 0M21 30a5 5 0 0 1 6 0" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="34.5" r="2.2" fill="#FFFFFF"/>',
  },
  {
    id: 'mail',
    label: 'Email',
    color: '#1D4ED8',
    svgInner:
      '<rect x="4" y="4" width="40" height="40" rx="10" fill="#1D4ED8"/><rect x="12" y="15" width="24" height="18" rx="3" fill="none" stroke="#FFFFFF" stroke-width="2.8"/><path d="M13 17l11 8 11-8" fill="none" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  {
    id: 'phone',
    label: 'Phone',
    color: '#16A34A',
    svgInner:
      '<rect x="4" y="4" width="40" height="40" rx="10" fill="#16A34A"/><path d="M18 14h3l1.5 4-2 2a13 13 0 0 0 7.5 7.5l2-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 16 16.2 2 2 0 0 1 18 14z" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linejoin="round"/>',
  },
  {
    id: 'vcard',
    label: 'Contact',
    color: '#334155',
    svgInner:
      '<rect x="4" y="4" width="40" height="40" rx="10" fill="#334155"/><circle cx="24" cy="19" r="4.5" fill="#FFFFFF"/><path d="M15 33c1.5-4.5 5-6.5 9-6.5s7.5 2 9 6.5" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>',
  },
  {
    id: 'location',
    label: 'Map Pin',
    color: '#DC2626',
    svgInner:
      '<rect x="4" y="4" width="40" height="40" rx="10" fill="#DC2626"/><path d="M24 12a8 8 0 0 0-8 8c0 6 8 15 8 15s8-9 8-15a8 8 0 0 0-8-8z" fill="none" stroke="#FFFFFF" stroke-width="2.8"/><circle cx="24" cy="20" r="2.6" fill="#FFFFFF"/>',
  },
  {
    id: 'youtube',
    label: 'Video',
    color: '#EF4444',
    svgInner:
      '<rect x="4" y="4" width="40" height="40" rx="10" fill="#EF4444"/><polygon points="20,16 33,24 20,32" fill="#FFFFFF"/>',
  },
  {
    id: 'music',
    label: 'Audio',
    color: '#7C3AED',
    svgInner:
      '<rect x="4" y="4" width="40" height="40" rx="10" fill="#7C3AED"/><path d="M20 31V17l13-3v14" fill="none" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="17" cy="31" r="3" fill="#FFFFFF"/><circle cx="30" cy="28" r="3" fill="#FFFFFF"/>',
  },
  {
    id: 'pdf',
    label: 'PDF',
    color: '#B91C1C',
    svgInner:
      '<rect x="4" y="4" width="40" height="40" rx="10" fill="#B91C1C"/><path d="M16 12h11l6 6v18H16z" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linejoin="round"/><text x="24" y="31" font-family="sans-serif" font-weight="bold" font-size="8" text-anchor="middle" fill="#FFFFFF">PDF</text>',
  },
  {
    id: 'bitcoin',
    label: 'Crypto',
    color: '#D97706',
    svgInner:
      '<rect x="4" y="4" width="40" height="40" rx="10" fill="#D97706"/><text x="24" y="31" font-family="sans-serif" font-weight="bold" font-size="20" text-anchor="middle" fill="#FFFFFF">₿</text>',
  },
  {
    id: 'star',
    label: 'Rating',
    color: '#EAB308',
    svgInner:
      '<rect x="4" y="4" width="40" height="40" rx="10" fill="#0F172A"/><polygon points="24,12 27.6,19.4 35.8,20.6 29.9,26.3 31.3,34.5 24,30.6 16.7,34.5 18.1,26.3 12.2,20.6 20.4,19.4" fill="#F59E0B"/>',
  },
];

export function presetToDataUrl(preset: QrLogoPreset): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="96" height="96">${preset.svgInner}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const QR_TEMPLATES: QrTemplatePreset[] = [
  {
    id: 'fikralab-amber',
    name: 'FikraLab Slate & Amber',
    description: 'Signature deep slate modules with warm amber finder eyes.',
    colors: {
      mode: 'single',
      foregroundColor: '#0F172A',
      gradientColor2: '#1E293B',
      gradientType: 'linear',
      gradientAngle: 45,
      backgroundColor: '#FFFFFF',
      transparentBg: false,
      customEyeColor: true,
      eyeFrameColor: '#D97706',
      eyeBallColor: '#0F172A',
    },
    design: {
      bodyShape: 'rounded',
      eyeFrameShape: 'extra-rounded',
      eyeBallShape: 'rounded',
      margin: 2,
      errorCorrection: 'H',
    },
    logoPresetId: 'fikralab',
  },
  {
    id: 'classic-monochrome',
    name: 'Classic Monochrome',
    description: 'High-contrast pure black & white crisp vector squares.',
    colors: {
      mode: 'single',
      foregroundColor: '#000000',
      gradientColor2: '#000000',
      gradientType: 'linear',
      gradientAngle: 0,
      backgroundColor: '#FFFFFF',
      transparentBg: false,
      customEyeColor: false,
      eyeFrameColor: '#000000',
      eyeBallColor: '#000000',
    },
    design: {
      bodyShape: 'square',
      eyeFrameShape: 'square',
      eyeBallShape: 'square',
      margin: 2,
      errorCorrection: 'M',
    },
    logoPresetId: null,
  },
  {
    id: 'cobalt-gradient',
    name: 'Cobalt Workspace',
    description: 'Royal blue to deep navy linear gradient with circular dots.',
    colors: {
      mode: 'gradient',
      foregroundColor: '#1D4ED8',
      gradientColor2: '#0F172A',
      gradientType: 'linear',
      gradientAngle: 135,
      backgroundColor: '#FFFFFF',
      transparentBg: false,
      customEyeColor: true,
      eyeFrameColor: '#1D4ED8',
      eyeBallColor: '#2563EB',
    },
    design: {
      bodyShape: 'dots',
      eyeFrameShape: 'circle',
      eyeBallShape: 'circle',
      margin: 2,
      errorCorrection: 'M',
    },
    logoPresetId: null,
  },
  {
    id: 'editorial-classy',
    name: 'Editorial Classy',
    description: 'Connected classy modules with leaf finder frames for print.',
    colors: {
      mode: 'single',
      foregroundColor: '#1E293B',
      gradientColor2: '#334155',
      gradientType: 'linear',
      gradientAngle: 45,
      backgroundColor: '#FAF9F6',
      transparentBg: false,
      customEyeColor: true,
      eyeFrameColor: '#0F172A',
      eyeBallColor: '#B45309',
    },
    design: {
      bodyShape: 'classy-rounded',
      eyeFrameShape: 'leaf',
      eyeBallShape: 'rounded',
      margin: 2,
      errorCorrection: 'Q',
    },
    logoPresetId: null,
  },
  {
    id: 'wifi-connect',
    name: 'Guest Wi-Fi Card',
    description: 'Sky-blue gradient tailored for office & studio Wi-Fi signs.',
    recommendedType: 'wifi',
    colors: {
      mode: 'gradient',
      foregroundColor: '#0284C7',
      gradientColor2: '#0F172A',
      gradientType: 'linear',
      gradientAngle: 90,
      backgroundColor: '#FFFFFF',
      transparentBg: false,
      customEyeColor: false,
      eyeFrameColor: '#0284C7',
      eyeBallColor: '#0F172A',
    },
    design: {
      bodyShape: 'rounded',
      eyeFrameShape: 'rounded',
      eyeBallShape: 'circle',
      margin: 2,
      errorCorrection: 'H',
    },
    logoPresetId: 'wifi',
  },
  {
    id: 'obsidian-night',
    name: 'Obsidian Dark',
    description: 'Warm amber & crisp off-white inverted dark badge.',
    colors: {
      mode: 'gradient',
      foregroundColor: '#F59E0B',
      gradientColor2: '#FDE68A',
      gradientType: 'linear',
      gradientAngle: 45,
      backgroundColor: '#090B10',
      transparentBg: false,
      customEyeColor: true,
      eyeFrameColor: '#FBBF24',
      eyeBallColor: '#FFFFFF',
    },
    design: {
      bodyShape: 'extra-rounded',
      eyeFrameShape: 'extra-rounded',
      eyeBallShape: 'diamond',
      margin: 3,
      errorCorrection: 'M',
    },
    logoPresetId: null,
  },
  {
    id: 'emerald-diamond',
    name: 'Emerald Diamond',
    description: 'Radial forest-emerald gradient with precision diamond matrix.',
    colors: {
      mode: 'gradient',
      foregroundColor: '#047857',
      gradientColor2: '#064E3B',
      gradientType: 'radial',
      gradientAngle: 0,
      backgroundColor: '#FFFFFF',
      transparentBg: false,
      customEyeColor: true,
      eyeFrameColor: '#065F46',
      eyeBallColor: '#10B981',
    },
    design: {
      bodyShape: 'diamond',
      eyeFrameShape: 'rounded',
      eyeBallShape: 'diamond',
      margin: 2,
      errorCorrection: 'M',
    },
    logoPresetId: null,
  },
  {
    id: 'executive-vcard',
    name: 'Executive vCard',
    description: 'Clean navy slate design ready for business cards & badges.',
    recommendedType: 'vcard',
    colors: {
      mode: 'single',
      foregroundColor: '#0F172A',
      gradientColor2: '#1E293B',
      gradientType: 'linear',
      gradientAngle: 0,
      backgroundColor: '#FFFFFF',
      transparentBg: false,
      customEyeColor: true,
      eyeFrameColor: '#2563EB',
      eyeBallColor: '#0F172A',
    },
    design: {
      bodyShape: 'classy',
      eyeFrameShape: 'rounded',
      eyeBallShape: 'square',
      margin: 2,
      errorCorrection: 'H',
    },
    logoPresetId: 'vcard',
  },
];

export function createDefaultQrFields(): QrContentFields {
  return {
    url: 'https://fikralab.com',
    text: 'Hello from FikraLab QR Code Studio',
    emailTo: '',
    emailSubject: '',
    emailBody: '',
    phone: '',
    smsPhone: '',
    smsMessage: '',
    vcFirstName: '',
    vcLastName: '',
    vcMobile: '',
    vcPhone: '',
    vcFax: '',
    vcEmail: '',
    vcCompany: '',
    vcJobTitle: '',
    vcStreet: '',
    vcCity: '',
    vcZip: '',
    vcState: '',
    vcCountry: '',
    vcWebsite: '',
    mcFirstName: '',
    mcLastName: '',
    mcPhone: '',
    mcEmail: '',
    mcUrl: '',
    mcAddress: '',
    mcNote: '',
    locLat: '33.5731',
    locLng: '-7.5898',
    locLabel: '',
    locOutputMode: 'maps',
    facebookUrl: '',
    twitterMode: 'profile',
    twitterUsername: '',
    twitterTweet: '',
    youtubeUrl: '',
    socialInstagram: '',
    socialTiktok: '',
    socialLinkedin: '',
    socialWebsite: '',
    socialWhatsapp: '',
    socialTelegram: '',
    socialDiscord: '',
    socialKick: '',
    socialTwitch: '',
    socialGithub: '',
    socialLinktree: '',
    socialBehance: '',
    socialReddit: '',
    socialCustomLinks: [],
    wifiSsid: '',
    wifiPassword: '',
    wifiEncryption: 'WPA',
    wifiHidden: false,
    eventTitle: '',
    eventLocation: '',
    eventStart: '',
    eventEnd: '',
    eventDescription: '',
    cryptoCoin: 'bitcoin',
    cryptoAddress: '',
    cryptoAmount: '',
    cryptoLabel: '',
    cryptoMessage: '',
    mediaTitle: '',
    mediaArtist: '',
    mediaUrl: 'https://',
    mediaFileName: '',
    appStoreIos: '',
    appStoreAndroid: '',
    appStoreName: '',
    ratingTargetUrl: 'https://',
    ratingBusinessName: '',
    feedbackEmail: '',
    feedbackUrl: '',
    feedbackPrompt: '',
    utmSource: 'qr_code',
    utmMedium: 'print',
    utmCampaign: '',
  };
}

export function createDefaultQrConfig(): QrStudioConfig {
  return {
    id: createQrId(),
    name: '',
    type: 'url',
    isDynamic: false,
    active: true,
    dynamicBaseUrl: getDynamicQrBaseUrl(),
    editableTracking: false,
    fields: createDefaultQrFields(),
    colors: {
      mode: 'single',
      foregroundColor: '#0F172A',
      gradientColor2: '#2563EB',
      gradientType: 'linear',
      gradientAngle: 135,
      backgroundColor: '#FFFFFF',
      transparentBg: false,
      customEyeColor: false,
      eyeFrameColor: '#0F172A',
      eyeBallColor: '#2563EB',
    },
    logo: {
      src: '',
      presetId: null,
      removeBackground: true,
      sizePercent: 22,
    },
    design: {
      bodyShape: 'square',
      eyeFrameShape: 'square',
      eyeBallShape: 'square',
      margin: 2,
      errorCorrection: 'M',
    },
    sizePx: 1000,
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeQrType(raw: QrContentType): QrContentType {
  if (raw === 'facebook' || raw === 'twitter' || raw === 'youtube') {
    return 'social';
  }
  return raw;
}

function appendUtm(rawUrl: string, f: QrContentFields, enabled: boolean): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (!enabled) return trimmed;
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (f.utmSource.trim()) parsed.searchParams.set('utm_source', f.utmSource.trim());
    if (f.utmMedium.trim()) parsed.searchParams.set('utm_medium', f.utmMedium.trim());
    if (f.utmCampaign.trim()) parsed.searchParams.set('utm_campaign', f.utmCampaign.trim());
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

function escapeWifi(val: string): string {
  return val.replace(/([\\;,:"'])/g, '\\$1');
}

function escapeMeCard(val: string): string {
  return val.replace(/([\\;,:])/g, '\\$1');
}

function formatIcsDate(raw: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.replace(/[-:]/g, '');
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(
    d.getUTCHours()
  )}${pad(d.getUTCMinutes())}00Z`;
}

export type SocialPlatformId =
  | 'facebook'
  | 'twitter'
  | 'youtube'
  | 'instagram'
  | 'tiktok'
  | 'linkedin'
  | 'whatsapp'
  | 'website'
  | 'telegram'
  | 'discord'
  | 'kick'
  | 'twitch'
  | 'github'
  | 'linktree'
  | 'behance'
  | 'reddit'
  | 'custom';

export interface SocialLinkEntry {
  platform: SocialPlatformId;
  label: string;
  url: string;
}

function normalizeHandleUrl(raw: string, base: string): string {
  const t = raw.trim();
  if (!t) return '';
  if (
    t.startsWith('http://') ||
    t.startsWith('https://') ||
    t.startsWith('www.') ||
    t.includes('/')
  ) {
    return validateHttpUrl(t) ?? '';
  }
  const cleanHandle = t.replace(/^@/, '');
  return `${base}${encodeURIComponent(cleanHandle)}`;
}

export function collectSocialLinks(
  fields: QrContentFields,
  editableTracking = false
): SocialLinkEntry[] {
  const entries: SocialLinkEntry[] = [];

  const fb = validateHttpUrl(fields.facebookUrl);
  if (fb) {
    entries.push({
      platform: 'facebook',
      label: 'Facebook',
      url: appendUtm(fb, fields, editableTracking),
    });
  }

  if (fields.twitterMode === 'tweet' && fields.twitterTweet.trim()) {
    entries.push({
      platform: 'twitter',
      label: 'X / Twitter',
      url: `https://twitter.com/intent/tweet?text=${encodeURIComponent(fields.twitterTweet.trim())}`,
    });
  } else if (fields.twitterUsername.trim()) {
    const twUrl = normalizeHandleUrl(fields.twitterUsername, 'https://x.com/');
    if (twUrl) {
      entries.push({
        platform: 'twitter',
        label: 'X / Twitter',
        url: appendUtm(twUrl, fields, editableTracking),
      });
    }
  }

  const yt = validateHttpUrl(fields.youtubeUrl);
  if (yt) {
    entries.push({
      platform: 'youtube',
      label: 'YouTube',
      url: appendUtm(yt, fields, editableTracking),
    });
  }

  if (fields.socialInstagram.trim()) {
    const ig = normalizeHandleUrl(fields.socialInstagram, 'https://instagram.com/');
    if (ig) {
      entries.push({
        platform: 'instagram',
        label: 'Instagram',
        url: appendUtm(ig, fields, editableTracking),
      });
    }
  }

  if (fields.socialTiktok.trim()) {
    const ttRaw = fields.socialTiktok.trim();
    const ttUrl =
      ttRaw.startsWith('http://') || ttRaw.startsWith('https://') || ttRaw.includes('/')
        ? validateHttpUrl(ttRaw) ?? ''
        : `https://www.tiktok.com/@${encodeURIComponent(ttRaw.replace(/^@/, ''))}`;
    if (ttUrl) {
      entries.push({
        platform: 'tiktok',
        label: 'TikTok',
        url: appendUtm(ttUrl, fields, editableTracking),
      });
    }
  }

  const li = validateHttpUrl(fields.socialLinkedin);
  if (li) {
    entries.push({
      platform: 'linkedin',
      label: 'LinkedIn',
      url: appendUtm(li, fields, editableTracking),
    });
  }

  if (fields.socialWhatsapp.trim()) {
    const waDigits = fields.socialWhatsapp.trim().replace(/[^0-9]/g, '');
    if (waDigits) {
      entries.push({
        platform: 'whatsapp',
        label: 'WhatsApp',
        url: `https://wa.me/${waDigits}`,
      });
    }
  }

  if (fields.socialTelegram?.trim()) {
    const tg = normalizeHandleUrl(fields.socialTelegram, 'https://t.me/');
    if (tg) {
      entries.push({
        platform: 'telegram',
        label: 'Telegram',
        url: appendUtm(tg, fields, editableTracking),
      });
    }
  }

  if (fields.socialDiscord?.trim()) {
    const dcRaw = fields.socialDiscord.trim();
    const dc =
      dcRaw.startsWith('http://') ||
      dcRaw.startsWith('https://') ||
      dcRaw.startsWith('www.') ||
      dcRaw.includes('/') ||
      dcRaw.includes('.')
        ? validateHttpUrl(dcRaw) ?? ''
        : `https://discord.gg/${encodeURIComponent(dcRaw)}`;
    if (dc) {
      entries.push({
        platform: 'discord',
        label: 'Discord',
        url: appendUtm(dc, fields, editableTracking),
      });
    }
  }

  if (fields.socialKick?.trim()) {
    const kickUrl = normalizeHandleUrl(fields.socialKick, 'https://kick.com/');
    if (kickUrl) {
      entries.push({
        platform: 'kick',
        label: 'Kick',
        url: appendUtm(kickUrl, fields, editableTracking),
      });
    }
  }

  if (fields.socialTwitch?.trim()) {
    const twitchUrl = normalizeHandleUrl(fields.socialTwitch, 'https://www.twitch.tv/');
    if (twitchUrl) {
      entries.push({
        platform: 'twitch',
        label: 'Twitch',
        url: appendUtm(twitchUrl, fields, editableTracking),
      });
    }
  }

  if (fields.socialGithub?.trim()) {
    const ghUrl = normalizeHandleUrl(fields.socialGithub, 'https://github.com/');
    if (ghUrl) {
      entries.push({
        platform: 'github',
        label: 'GitHub',
        url: appendUtm(ghUrl, fields, editableTracking),
      });
    }
  }

  if (fields.socialLinktree?.trim()) {
    const ltUrl = normalizeHandleUrl(fields.socialLinktree, 'https://linktr.ee/');
    if (ltUrl) {
      entries.push({
        platform: 'linktree',
        label: 'Linktree',
        url: appendUtm(ltUrl, fields, editableTracking),
      });
    }
  }

  if (fields.socialBehance?.trim()) {
    const beUrl = normalizeHandleUrl(fields.socialBehance, 'https://www.behance.net/');
    if (beUrl) {
      entries.push({
        platform: 'behance',
        label: 'Behance',
        url: appendUtm(beUrl, fields, editableTracking),
      });
    }
  }

  if (fields.socialReddit?.trim()) {
    const rdRaw = fields.socialReddit.trim();
    let rdUrl = '';
    if (rdRaw.startsWith('http://') || rdRaw.startsWith('https://') || rdRaw.startsWith('www.')) {
      rdUrl = validateHttpUrl(rdRaw) ?? '';
    } else if (/^\/?(r|u)\//i.test(rdRaw)) {
      rdUrl = `https://www.reddit.com/${rdRaw.replace(/^\/+/, '')}`;
    } else if (rdRaw.includes('.')) {
      rdUrl = validateHttpUrl(rdRaw) ?? '';
    } else {
      rdUrl = `https://www.reddit.com/u/${encodeURIComponent(rdRaw.replace(/^@/, ''))}`;
    }
    if (rdUrl) {
      entries.push({
        platform: 'reddit',
        label: 'Reddit',
        url: appendUtm(rdUrl, fields, editableTracking),
      });
    }
  }

  const web = validateHttpUrl(fields.socialWebsite);
  if (web) {
    entries.push({
      platform: 'website',
      label: 'Website',
      url: appendUtm(web, fields, editableTracking),
    });
  }

  if (Array.isArray(fields.socialCustomLinks)) {
    for (const item of fields.socialCustomLinks) {
      if (!item || typeof item !== 'object') continue;
      const safeUrl = validateHttpUrl(String(item.url ?? ''));
      if (!safeUrl) continue;
      const cleanLabel = String(item.label ?? '').trim() || 'Custom Link';
      entries.push({
        platform: 'custom',
        label: cleanLabel,
        url: appendUtm(safeUrl, fields, editableTracking),
      });
    }
  }

  return entries;
}

export function generateVCardString(fields: QrContentFields): string {
  const first = fields.vcFirstName.trim();
  const last = fields.vcLastName.trim();
  const fullName = [first, last].filter(Boolean).join(' ') || 'Contact';
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${last};${first};;;`,
    `FN:${fullName}`,
  ];
  if (fields.vcCompany.trim()) lines.push(`ORG:${fields.vcCompany.trim()}`);
  if (fields.vcJobTitle.trim()) lines.push(`TITLE:${fields.vcJobTitle.trim()}`);
  if (fields.vcMobile.trim()) lines.push(`TEL;TYPE=CELL:${fields.vcMobile.trim()}`);
  if (fields.vcPhone.trim()) lines.push(`TEL;TYPE=WORK,VOICE:${fields.vcPhone.trim()}`);
  if (fields.vcFax.trim()) lines.push(`TEL;TYPE=FAX:${fields.vcFax.trim()}`);
  if (fields.vcEmail.trim()) lines.push(`EMAIL;TYPE=INTERNET:${fields.vcEmail.trim()}`);
  if (
    fields.vcStreet.trim() ||
    fields.vcCity.trim() ||
    fields.vcState.trim() ||
    fields.vcZip.trim() ||
    fields.vcCountry.trim()
  ) {
    lines.push(
      `ADR;TYPE=WORK:;;${fields.vcStreet.trim()};${fields.vcCity.trim()};${fields.vcState.trim()};${fields.vcZip.trim()};${fields.vcCountry.trim()}`
    );
  }
  if (fields.vcWebsite.trim()) lines.push(`URL:${fields.vcWebsite.trim()}`);
  lines.push('END:VCARD');
  return lines.join('\n');
}

export function generateIcsEventString(fields: QrContentFields): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT'];
  lines.push(`SUMMARY:${fields.eventTitle.trim() || 'Event'}`);
  if (fields.eventLocation.trim()) lines.push(`LOCATION:${fields.eventLocation.trim()}`);
  if (fields.eventStart) lines.push(`DTSTART:${formatIcsDate(fields.eventStart)}`);
  if (fields.eventEnd) lines.push(`DTEND:${formatIcsDate(fields.eventEnd)}`);
  if (fields.eventDescription.trim()) lines.push(`DESCRIPTION:${fields.eventDescription.trim()}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\n');
}

export function buildQrPayload(
  type: QrContentType,
  fields: QrContentFields,
  editableTracking = false
): string {
  switch (type) {
    case 'url': {
      return appendUtm(fields.url || 'https://fikralab.com', fields, editableTracking);
    }
    case 'text': {
      return fields.text.trim() || 'FikraLab QR Code';
    }
    case 'email': {
      const to = fields.emailTo.trim();
      if (!to) return 'mailto:hello@example.com';
      const params = new URLSearchParams();
      if (fields.emailSubject.trim()) params.set('subject', fields.emailSubject.trim());
      if (fields.emailBody.trim()) params.set('body', fields.emailBody.trim());
      const qs = params.toString();
      return `mailto:${to}${qs ? `?${qs}` : ''}`;
    }
    case 'phone': {
      const tel = fields.phone.trim();
      return `tel:${tel || '+10000000000'}`;
    }
    case 'sms': {
      const num = fields.smsPhone.trim();
      const msg = fields.smsMessage.trim();
      return `SMSTO:${num || '+10000000000'}:${msg}`;
    }
    case 'vcard': {
      return generateVCardString(fields);
    }
    case 'mecard': {
      const nameParts = [fields.mcLastName.trim(), fields.mcFirstName.trim()].filter(Boolean).join(',');
      const parts = [`MECARD:N:${escapeMeCard(nameParts || 'Contact')};`];
      if (fields.mcPhone.trim()) parts.push(`TEL:${escapeMeCard(fields.mcPhone.trim())};`);
      if (fields.mcEmail.trim()) parts.push(`EMAIL:${escapeMeCard(fields.mcEmail.trim())};`);
      if (fields.mcUrl.trim()) parts.push(`URL:${escapeMeCard(fields.mcUrl.trim())};`);
      if (fields.mcAddress.trim()) parts.push(`ADR:${escapeMeCard(fields.mcAddress.trim())};`);
      if (fields.mcNote.trim()) parts.push(`NOTE:${escapeMeCard(fields.mcNote.trim())};`);
      parts.push(';');
      return parts.join('');
    }
    case 'location': {
      const lat = fields.locLat.trim() || '33.5731';
      const lng = fields.locLng.trim() || '-7.5898';
      const q = fields.locLabel.trim();
      if (fields.locOutputMode === 'geo') {
        return q ? `geo:${lat},${lng}?q=${encodeURIComponent(q)}` : `geo:${lat},${lng}`;
      }
      return `https://maps.google.com/?q=${encodeURIComponent(`${lat},${lng}`)}`;
    }
    case 'facebook': {
      const raw = fields.facebookUrl.trim() || 'https://facebook.com';
      return appendUtm(raw, fields, editableTracking);
    }
    case 'twitter': {
      if (fields.twitterMode === 'tweet') {
        const text = encodeURIComponent(fields.twitterTweet.trim() || 'Hello!');
        return `https://twitter.com/intent/tweet?text=${text}`;
      }
      const handle = fields.twitterUsername.trim().replace(/^@/, '') || 'fikralab';
      return appendUtm(`https://x.com/${handle}`, fields, editableTracking);
    }
    case 'youtube': {
      const raw = fields.youtubeUrl.trim() || 'https://youtube.com';
      return appendUtm(raw, fields, editableTracking);
    }
    case 'wifi': {
      const ssid = escapeWifi(fields.wifiSsid.trim() || 'Network');
      const pass = fields.wifiEncryption === 'nopass' ? '' : escapeWifi(fields.wifiPassword);
      const hidden = fields.wifiHidden ? 'true' : 'false';
      return `WIFI:T:${fields.wifiEncryption};S:${ssid};P:${pass};H:${hidden};;`;
    }
    case 'event': {
      const lines = ['BEGIN:VEVENT'];
      lines.push(`SUMMARY:${fields.eventTitle.trim() || 'Event'}`);
      if (fields.eventLocation.trim()) lines.push(`LOCATION:${fields.eventLocation.trim()}`);
      if (fields.eventStart) lines.push(`DTSTART:${formatIcsDate(fields.eventStart)}`);
      if (fields.eventEnd) lines.push(`DTEND:${formatIcsDate(fields.eventEnd)}`);
      if (fields.eventDescription.trim()) lines.push(`DESCRIPTION:${fields.eventDescription.trim()}`);
      lines.push('END:VEVENT');
      return lines.join('\n');
    }
    case 'bitcoin': {
      const addr = fields.cryptoAddress.trim() || '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa';
      const params = new URLSearchParams();
      if (fields.cryptoAmount.trim()) params.set('amount', fields.cryptoAmount.trim());
      if (fields.cryptoLabel.trim()) params.set('label', fields.cryptoLabel.trim());
      if (fields.cryptoMessage.trim()) params.set('message', fields.cryptoMessage.trim());
      const qs = params.toString();
      return `${fields.cryptoCoin}:${addr}${qs ? `?${qs}` : ''}`;
    }
    case 'mp3':
    case 'video':
    case 'pdf':
    case 'gallery': {
      const url = fields.mediaUrl.trim();
      if (url && url !== 'https://') {
        return appendUtm(url, fields, editableTracking);
      }
      const label = fields.mediaTitle.trim() || fields.mediaFileName.trim() || type.toUpperCase();
      return `${type.toUpperCase()}: ${label}`;
    }
    case 'social': {
      const links = collectSocialLinks(fields, editableTracking);
      if (links.length === 1) return links[0].url;
      if (links.length > 1) return links.map((l) => `${l.label}: ${l.url}`).join('\n');
      return 'https://fikralab.com';
    }
    case 'appstore': {
      const primary = fields.appStoreIos.trim() || fields.appStoreAndroid.trim();
      if (primary) return appendUtm(primary, fields, editableTracking);
      return fields.appStoreName.trim() || 'https://apps.apple.com';
    }
    case 'rating': {
      if (fields.ratingTargetUrl.trim() && fields.ratingTargetUrl.trim() !== 'https://') {
        return appendUtm(fields.ratingTargetUrl.trim(), fields, editableTracking);
      }
      return fields.ratingBusinessName.trim()
        ? `Rate ${fields.ratingBusinessName.trim()}`
        : 'https://fikralab.com';
    }
    case 'feedback': {
      if (fields.feedbackUrl.trim()) {
        return appendUtm(fields.feedbackUrl.trim(), fields, editableTracking);
      }
      if (fields.feedbackEmail.trim()) {
        const subject = encodeURIComponent(fields.feedbackPrompt.trim() || 'Customer Feedback');
        return `mailto:${fields.feedbackEmail.trim()}?subject=${subject}`;
      }
      return fields.feedbackPrompt.trim() || 'Customer Feedback';
    }
    default:
      return 'https://fikralab.com';
  }
}

export function buildQrMatrixPayload(config: QrStudioConfig): string {
  if (config.isDynamic) {
    return buildDynamicQrUrl(config.id, config.dynamicBaseUrl);
  }
  return buildQrPayload(config.type, config.fields, config.editableTracking);
}

export interface QrMatrixData {
  size: number;
  get: (row: number, col: number) => boolean;
}

export function generateQrMatrix(
  payload: string,
  design: QrDesignConfig,
  hasLogo: boolean
): QrMatrixData {
  const safeText = payload.trim() || 'https://fikralab.com';
  const ecc = hasLogo ? 'H' : design.errorCorrection;
  const created = QRCode.create(safeText, {
    errorCorrectionLevel: ecc,
  });
  const size = created.modules.size;
  const data = created.modules.data;
  return {
    size,
    get: (row: number, col: number) => {
      if (row < 0 || col < 0 || row >= size || col >= size) return false;
      return Boolean(data[row * size + col]);
    },
  };
}

function isFinderCell(row: number, col: number, size: number): boolean {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= size - 7;
  const inBottomLeft = row >= size - 7 && col < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function isBehindLogo(
  row: number,
  col: number,
  size: number,
  logo: QrLogoConfig
): boolean {
  if (!logo.src || !logo.removeBackground) return false;
  const ratio = Math.min(0.32, Math.max(0.14, logo.sizePercent / 100));
  const boxModules = size * ratio + 1.2;
  const half = boxModules / 2;
  const center = size / 2;
  const cx = col + 0.5;
  const cy = row + 0.5;
  return Math.abs(cx - center) < half && Math.abs(cy - center) < half;
}

function bodyModulePath(
  x: number,
  y: number,
  shape: QrBodyShape,
  hasTop: boolean,
  hasRight: boolean,
  hasBottom: boolean,
  hasLeft: boolean
): string {
  switch (shape) {
    case 'dots': {
      const r = 0.41;
      const cx = x + 0.5;
      const cy = y + 0.5;
      return `M${cx - r},${cy}a${r},${r} 0 1,0 ${r * 2},0a${r},${r} 0 1,0 -${r * 2},0Z`;
    }
    case 'diamond': {
      const cx = x + 0.5;
      const cy = y + 0.5;
      return `M${cx},${y + 0.04}L${x + 0.96},${cy}L${cx},${y + 0.96}L${x + 0.04},${cy}Z`;
    }
    case 'rounded': {
      return roundedRectPath(x + 0.05, y + 0.05, 0.9, 0.9, 0.24, 0.24, 0.24, 0.24);
    }
    case 'extra-rounded': {
      const rTL = !hasTop && !hasLeft ? 0.44 : 0.05;
      const rTR = !hasTop && !hasRight ? 0.44 : 0.05;
      const rBR = !hasBottom && !hasRight ? 0.44 : 0.05;
      const rBL = !hasBottom && !hasLeft ? 0.44 : 0.05;
      return roundedRectPath(x, y, 1, 1, rTL, rTR, rBR, rBL);
    }
    case 'classy': {
      const rTL = !hasTop && !hasLeft ? 0.42 : 0;
      const rBR = !hasBottom && !hasRight ? 0.42 : 0;
      return roundedRectPath(x, y, 1, 1, rTL, 0, rBR, 0);
    }
    case 'classy-rounded': {
      const rTL = !hasTop && !hasLeft ? 0.45 : 0.12;
      const rTR = !hasTop && !hasRight ? 0.22 : 0;
      const rBR = !hasBottom && !hasRight ? 0.45 : 0.12;
      const rBL = !hasBottom && !hasLeft ? 0.22 : 0;
      return roundedRectPath(x, y, 1, 1, rTL, rTR, rBR, rBL);
    }
    case 'square':
    default: {
      return `M${x},${y}h1v1h-1Z`;
    }
  }
}

function roundedRectPath(
  x: number,
  y: number,
  w: number,
  h: number,
  rTL: number,
  rTR: number,
  rBR: number,
  rBL: number
): string {
  const tl = Math.min(rTL, w / 2, h / 2);
  const tr = Math.min(rTR, w / 2, h / 2);
  const br = Math.min(rBR, w / 2, h / 2);
  const bl = Math.min(rBL, w / 2, h / 2);

  return [
    `M${(x + tl).toFixed(3)},${y.toFixed(3)}`,
    `H${(x + w - tr).toFixed(3)}`,
    tr > 0 ? `A${tr.toFixed(3)},${tr.toFixed(3)} 0 0 1 ${(x + w).toFixed(3)},${(y + tr).toFixed(3)}` : '',
    `V${(y + h - br).toFixed(3)}`,
    br > 0 ? `A${br.toFixed(3)},${br.toFixed(3)} 0 0 1 ${(x + w - br).toFixed(3)},${(y + h).toFixed(3)}` : '',
    `H${(x + bl).toFixed(3)}`,
    bl > 0 ? `A${bl.toFixed(3)},${bl.toFixed(3)} 0 0 1 ${x.toFixed(3)},${(y + h - bl).toFixed(3)}` : '',
    `V${(y + tl).toFixed(3)}`,
    tl > 0 ? `A${tl.toFixed(3)},${tl.toFixed(3)} 0 0 1 ${(x + tl).toFixed(3)},${y.toFixed(3)}` : '',
    'Z',
  ]
    .filter(Boolean)
    .join('');
}

function eyeFramePath(ox: number, oy: number, shape: QrEyeFrameShape): string {
  if (shape === 'circle') {
    const cx = ox + 3.5;
    const cy = oy + 3.5;
    const rOut = 3.5;
    const rIn = 2.5;
    return [
      `M${cx - rOut},${cy}a${rOut},${rOut} 0 1,0 ${rOut * 2},0a${rOut},${rOut} 0 1,0 -${rOut * 2},0Z`,
      `M${cx - rIn},${cy}a${rIn},${rIn} 0 1,0 ${rIn * 2},0a${rIn},${rIn} 0 1,0 -${rIn * 2},0Z`,
    ].join('');
  }
  let rOut = 0;
  let rIn = 0;
  let rTLOut = 0;
  let rTROut = 0;
  let rBROut = 0;
  let rBLOut = 0;
  let rTLIn = 0;
  let rTRIn = 0;
  let rBRIn = 0;
  let rBLIn = 0;

  if (shape === 'rounded') {
    rOut = 1.4;
    rIn = 0.85;
  } else if (shape === 'extra-rounded') {
    rOut = 2.2;
    rIn = 1.45;
  } else if (shape === 'leaf') {
    rTLOut = 2.4;
    rBROut = 2.4;
    rTROut = 0.4;
    rBLOut = 0.4;
    rTLIn = 1.5;
    rBRIn = 1.5;
    rTRIn = 0.2;
    rBLIn = 0.2;
  }

  const outer =
    shape === 'leaf'
      ? roundedRectPath(ox, oy, 7, 7, rTLOut, rTROut, rBROut, rBLOut)
      : roundedRectPath(ox, oy, 7, 7, rOut, rOut, rOut, rOut);
  const inner =
    shape === 'leaf'
      ? roundedRectPath(ox + 1, oy + 1, 5, 5, rTLIn, rTRIn, rBRIn, rBLIn)
      : roundedRectPath(ox + 1, oy + 1, 5, 5, rIn, rIn, rIn, rIn);

  return `${outer}${inner}`;
}

function eyeBallPath(ox: number, oy: number, shape: QrEyeBallShape): string {
  const x = ox + 2;
  const y = oy + 2;
  switch (shape) {
    case 'circle': {
      const cx = x + 1.5;
      const cy = y + 1.5;
      const r = 1.5;
      return `M${cx - r},${cy}a${r},${r} 0 1,0 ${r * 2},0a${r},${r} 0 1,0 -${r * 2},0Z`;
    }
    case 'diamond': {
      const cx = x + 1.5;
      const cy = y + 1.5;
      return `M${cx},${y}L${x + 3},${cy}L${cx},${y + 3}L${x},${cy}Z`;
    }
    case 'rounded': {
      return roundedRectPath(x, y, 3, 3, 0.85, 0.85, 0.85, 0.85);
    }
    case 'square':
    default: {
      return `M${x},${y}h3v3h-3Z`;
    }
  }
}

function buildGradientDef(colors: QrColorConfig, gradId: string): string {
  if (colors.mode !== 'gradient') return '';
  if (colors.gradientType === 'radial') {
    return `<radialGradient id="${gradId}" cx="50%" cy="50%" r="65%"><stop offset="0%" stop-color="${colors.foregroundColor}"/><stop offset="100%" stop-color="${colors.gradientColor2}"/></radialGradient>`;
  }
  const rad = ((colors.gradientAngle % 360) * Math.PI) / 180;
  const x1 = (50 - Math.cos(rad) * 50).toFixed(1);
  const y1 = (50 - Math.sin(rad) * 50).toFixed(1);
  const x2 = (50 + Math.cos(rad) * 50).toFixed(1);
  const y2 = (50 + Math.sin(rad) * 50).toFixed(1);
  return `<linearGradient id="${gradId}" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%"><stop offset="0%" stop-color="${colors.foregroundColor}"/><stop offset="100%" stop-color="${colors.gradientColor2}"/></linearGradient>`;
}

export interface QrRenderModel {
  totalUnits: number;
  gradId: string;
  gradientCoords: { x1: string; y1: string; x2: string; y2: string };
  bodyPathD: string;
  framesD: string;
  ballsD: string;
  bodyFill: string;
  frameFill: string;
  ballFill: string;
  logoBox: {
    src: string;
    x: number;
    y: number;
    size: number;
    padBg: boolean;
  } | null;
}

export function computeQrRenderModel(config: QrStudioConfig): QrRenderModel {
  const payload = buildQrMatrixPayload(config);
  const hasLogo = Boolean(config.logo.src);
  const matrix = generateQrMatrix(payload, config.design, hasLogo);
  const size = matrix.size;
  const margin = Math.max(0, Math.min(6, config.design.margin));
  const totalUnits = size + margin * 2;

  const gradId = `qr_grad_${config.id.replace(/[^a-zA-Z0-9_-]/g, '') || 'default'}`;
  const rad = ((config.colors.gradientAngle % 360) * Math.PI) / 180;
  const gradientCoords = {
    x1: `${(50 - Math.cos(rad) * 50).toFixed(1)}%`,
    y1: `${(50 - Math.sin(rad) * 50).toFixed(1)}%`,
    x2: `${(50 + Math.cos(rad) * 50).toFixed(1)}%`,
    y2: `${(50 + Math.sin(rad) * 50).toFixed(1)}%`,
  };

  const bodyFill =
    config.colors.mode === 'gradient' ? `url(#${gradId})` : config.colors.foregroundColor;
  const frameFill = config.colors.customEyeColor ? config.colors.eyeFrameColor : bodyFill;
  const ballFill = config.colors.customEyeColor ? config.colors.eyeBallColor : bodyFill;

  let bodyPathD = '';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isFinderCell(r, c, size)) continue;
      if (!matrix.get(r, c)) continue;
      if (isBehindLogo(r, c, size, config.logo)) continue;

      const hasTop =
        r > 0 &&
        !isFinderCell(r - 1, c, size) &&
        matrix.get(r - 1, c) &&
        !isBehindLogo(r - 1, c, size, config.logo);
      const hasRight =
        c < size - 1 &&
        !isFinderCell(r, c + 1, size) &&
        matrix.get(r, c + 1) &&
        !isBehindLogo(r, c + 1, size, config.logo);
      const hasBottom =
        r < size - 1 &&
        !isFinderCell(r + 1, c, size) &&
        matrix.get(r + 1, c) &&
        !isBehindLogo(r + 1, c, size, config.logo);
      const hasLeft =
        c > 0 &&
        !isFinderCell(r, c - 1, size) &&
        matrix.get(r, c - 1) &&
        !isBehindLogo(r, c - 1, size, config.logo);

      bodyPathD += bodyModulePath(
        c + margin,
        r + margin,
        config.design.bodyShape,
        hasTop,
        hasRight,
        hasBottom,
        hasLeft
      );
    }
  }

  const eyeOrigins: [number, number][] = [
    [margin, margin],
    [margin + size - 7, margin],
    [margin, margin + size - 7],
  ];

  const framesD = eyeOrigins
    .map(([ox, oy]) => eyeFramePath(ox, oy, config.design.eyeFrameShape))
    .join('');
  const ballsD = eyeOrigins
    .map(([ox, oy]) => eyeBallPath(ox, oy, config.design.eyeBallShape))
    .join('');

  let logoBox: QrRenderModel['logoBox'] = null;
  if (config.logo.src) {
    const ratio = Math.min(0.32, Math.max(0.14, config.logo.sizePercent / 100));
    const logoSize = size * ratio;
    const logoX = totalUnits / 2 - logoSize / 2;
    const logoY = totalUnits / 2 - logoSize / 2;
    logoBox = {
      src: config.logo.src,
      x: logoX,
      y: logoY,
      size: logoSize,
      padBg: config.logo.removeBackground && !config.colors.transparentBg,
    };
  }

  return {
    totalUnits,
    gradId,
    gradientCoords,
    bodyPathD,
    framesD,
    ballsD,
    bodyFill,
    frameFill,
    ballFill,
    logoBox,
  };
}

export function buildQrSvgString(config: QrStudioConfig, outputSizePx?: number): string {
  const model = computeQrRenderModel(config);
  const px = outputSizePx ?? config.sizePx ?? 1000;
  const gradDef = buildGradientDef(config.colors, model.gradId);

  const bgRect = config.colors.transparentBg
    ? ''
    : `<rect x="0" y="0" width="${model.totalUnits}" height="${model.totalUnits}" fill="${config.colors.backgroundColor}"/>`;

  let logoMarkup = '';
  if (model.logoBox) {
    const { src, x, y, size: logoSize, padBg } = model.logoBox;
    const safeSrc = src.replace(/"/g, '&quot;');
    const padRect = padBg
      ? `<rect x="${(x - 0.35).toFixed(3)}" y="${(y - 0.35).toFixed(3)}" width="${(
          logoSize + 0.7
        ).toFixed(3)}" height="${(logoSize + 0.7).toFixed(3)}" rx="${(logoSize * 0.16).toFixed(
          3
        )}" fill="${config.colors.backgroundColor}"/>`
      : '';
    logoMarkup = `${padRect}<image href="${safeSrc}" x="${x.toFixed(3)}" y="${y.toFixed(
      3
    )}" width="${logoSize.toFixed(3)}" height="${logoSize.toFixed(
      3
    )}" preserveAspectRatio="xMidYMid meet"/>`;
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${model.totalUnits} ${model.totalUnits}" width="${px}" height="${px}" shape-rendering="geometricPrecision">`,
    gradDef ? `<defs>${gradDef}</defs>` : '',
    bgRect,
    `<path d="${model.bodyPathD}" fill="${model.bodyFill}"/>`,
    `<path d="${model.framesD}" fill="${model.frameFill}" fill-rule="evenodd"/>`,
    `<path d="${model.ballsD}" fill="${model.ballFill}"/>`,
    logoMarkup,
    `</svg>`,
  ]
    .filter(Boolean)
    .join('');
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportQrSvg(config: QrStudioConfig): void {
  const svgString = buildQrSvgString(config, config.sizePx);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `fikralab-qr-${config.type}.svg`);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to render QR image'));
    img.src = src;
  });
}

export async function exportQrPng(config: QrStudioConfig): Promise<void> {
  const px = Math.max(200, Math.min(2400, config.sizePx || 1000));
  const noLogoConfig: QrStudioConfig = {
    ...config,
    logo: { ...config.logo, src: '' },
  };
  const svgStr = buildQrSvgString(noLogoConfig, px);
  const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;
  const qrImg = await loadImageElement(svgUrl);

  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.drawImage(qrImg, 0, 0, px, px);

  if (config.logo.src) {
    const payload = buildQrMatrixPayload(config);
    const matrix = generateQrMatrix(payload, config.design, true);
    const margin = Math.max(0, Math.min(6, config.design.margin));
    const totalUnits = matrix.size + margin * 2;
    const ratio = Math.min(0.32, Math.max(0.14, config.logo.sizePercent / 100));
    const logoUnits = matrix.size * ratio;
    const logoPx = (logoUnits / totalUnits) * px;
    const offsetPx = (px - logoPx) / 2;

    const maskedSvg = buildQrSvgWithoutImageTag(config, px);
    const maskedImg = await loadImageElement(
      `data:image/svg+xml;charset=utf-8,${encodeURIComponent(maskedSvg)}`
    );
    ctx.clearRect(0, 0, px, px);
    ctx.drawImage(maskedImg, 0, 0, px, px);

    if (config.logo.removeBackground && !config.colors.transparentBg) {
      const pad = (0.35 / totalUnits) * px;
      ctx.fillStyle = config.colors.backgroundColor;
      const r = logoPx * 0.16;
      const bx = offsetPx - pad;
      const by = offsetPx - pad;
      const bw = logoPx + pad * 2;
      const bh = logoPx + pad * 2;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, r);
      ctx.fill();
    }

    const logoImg = await loadImageElement(config.logo.src);
    ctx.drawImage(logoImg, offsetPx, offsetPx, logoPx, logoPx);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))),
      'image/png',
      1.0
    );
  });
  triggerDownload(blob, `fikralab-qr-${config.type}-${px}px.png`);
}

function buildQrSvgWithoutImageTag(config: QrStudioConfig, px: number): string {
  const full = buildQrSvgString(config, px);
  return full.replace(/<image\b[^>]*\/>/g, '');
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return [15, 23, 42];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export async function exportQrPdf(config: QrStudioConfig): Promise<void> {
  const payload = buildQrMatrixPayload(config);
  const hasLogo = Boolean(config.logo.src);
  const matrix = generateQrMatrix(payload, config.design, hasLogo);
  const size = matrix.size;
  const margin = Math.max(0, Math.min(6, config.design.margin));
  const totalUnits = size + margin * 2;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [140, 140],
  });

  const pageSizeMm = 140;
  const unitMm = pageSizeMm / totalUnits;

  if (!config.colors.transparentBg) {
    const [br, bg, bb] = hexToRgb(config.colors.backgroundColor);
    doc.setFillColor(br, bg, bb);
    doc.rect(0, 0, pageSizeMm, pageSizeMm, 'F');
  }

  const [fr, fg, fb] = hexToRgb(config.colors.foregroundColor);
  const [efr, efg, efb] = config.colors.customEyeColor
    ? hexToRgb(config.colors.eyeFrameColor)
    : [fr, fg, fb];
  const [ebr, ebg, ebb] = config.colors.customEyeColor
    ? hexToRgb(config.colors.eyeBallColor)
    : [fr, fg, fb];

  doc.setFillColor(fr, fg, fb);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isFinderCell(r, c, size)) continue;
      if (!matrix.get(r, c)) continue;
      if (isBehindLogo(r, c, size, config.logo)) continue;

      const x = (c + margin) * unitMm;
      const y = (r + margin) * unitMm;

      if (config.design.bodyShape === 'dots') {
        doc.circle(x + unitMm * 0.5, y + unitMm * 0.5, unitMm * 0.41, 'F');
      } else if (config.design.bodyShape === 'rounded' || config.design.bodyShape === 'extra-rounded') {
        doc.roundedRect(x + unitMm * 0.04, y + unitMm * 0.04, unitMm * 0.92, unitMm * 0.92, unitMm * 0.24, unitMm * 0.24, 'F');
      } else {
        doc.rect(x, y, unitMm + 0.02, unitMm + 0.02, 'F');
      }
    }
  }

  const origins: [number, number][] = [
    [margin, margin],
    [margin + size - 7, margin],
    [margin, margin + size - 7],
  ];

  for (const [ox, oy] of origins) {
    doc.setFillColor(efr, efg, efb);
    if (config.design.eyeFrameShape === 'circle') {
      doc.circle((ox + 3.5) * unitMm, (oy + 3.5) * unitMm, 3.5 * unitMm, 'F');
      const [cr, cg, cb] = config.colors.transparentBg
        ? [255, 255, 255]
        : hexToRgb(config.colors.backgroundColor);
      doc.setFillColor(cr, cg, cb);
      doc.circle((ox + 3.5) * unitMm, (oy + 3.5) * unitMm, 2.5 * unitMm, 'F');
    } else {
      const rRad =
        config.design.eyeFrameShape === 'square'
          ? 0
          : config.design.eyeFrameShape === 'extra-rounded'
            ? 1.8 * unitMm
            : 1.0 * unitMm;
      doc.roundedRect(ox * unitMm, oy * unitMm, 7 * unitMm, 7 * unitMm, rRad, rRad, 'F');
      const [cr, cg, cb] = config.colors.transparentBg
        ? [255, 255, 255]
        : hexToRgb(config.colors.backgroundColor);
      doc.setFillColor(cr, cg, cb);
      doc.roundedRect((ox + 1) * unitMm, (oy + 1) * unitMm, 5 * unitMm, 5 * unitMm, rRad * 0.65, rRad * 0.65, 'F');
    }

    doc.setFillColor(ebr, ebg, ebb);
    if (config.design.eyeBallShape === 'circle') {
      doc.circle((ox + 3.5) * unitMm, (oy + 3.5) * unitMm, 1.5 * unitMm, 'F');
    } else if (config.design.eyeBallShape === 'rounded') {
      doc.roundedRect((ox + 2) * unitMm, (oy + 2) * unitMm, 3 * unitMm, 3 * unitMm, 0.7 * unitMm, 0.7 * unitMm, 'F');
    } else {
      doc.rect((ox + 2) * unitMm, (oy + 2) * unitMm, 3 * unitMm, 3 * unitMm, 'F');
    }
  }

  if (config.logo.src) {
    try {
      const logoImg = await loadImageElement(config.logo.src);
      const canvas = document.createElement('canvas');
      canvas.width = 300;
      canvas.height = 300;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(logoImg, 0, 0, 300, 300);
        const pngData = canvas.toDataURL('image/png');
        const ratio = Math.min(0.32, Math.max(0.14, config.logo.sizePercent / 100));
        const logoMm = size * ratio * unitMm;
        const pos = (pageSizeMm - logoMm) / 2;
        doc.addImage(pngData, 'PNG', pos, pos, logoMm, logoMm);
      }
    } catch {
      // Ignore logo raster errors in PDF
    }
  }

  doc.save(`fikralab-qr-${config.type}.pdf`);
}

export function exportQrEps(config: QrStudioConfig): void {
  const payload = buildQrMatrixPayload(config);
  const hasLogo = Boolean(config.logo.src);
  const matrix = generateQrMatrix(payload, config.design, hasLogo);
  const size = matrix.size;
  const margin = Math.max(0, Math.min(6, config.design.margin));
  const totalUnits = size + margin * 2;
  const boxPt = 500;
  const unit = boxPt / totalUnits;

  const toPsRgb = (hex: string) => {
    const [r, g, b] = hexToRgb(hex);
    return `${(r / 255).toFixed(4)} ${(g / 255).toFixed(4)} ${(b / 255).toFixed(4)}`;
  };

  const lines: string[] = [
    '%!PS-Adobe-3.0 EPSF-3.0',
    `%%BoundingBox: 0 0 ${boxPt} ${boxPt}`,
    '%%Title: FikraLab QR Code Studio Export',
    '%%Creator: FikraLab',
    '%%EndComments',
  ];

  if (!config.colors.transparentBg) {
    lines.push(`${toPsRgb(config.colors.backgroundColor)} setrgbcolor`);
    lines.push(`0 0 ${boxPt} ${boxPt} rectfill`);
  }

  lines.push(`${toPsRgb(config.colors.foregroundColor)} setrgbcolor`);

  const psY = (rowY: number, h: number) => boxPt - (rowY + h) * unit;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isFinderCell(r, c, size)) continue;
      if (!matrix.get(r, c)) continue;
      if (isBehindLogo(r, c, size, config.logo)) continue;
      const x = (c + margin) * unit;
      const y = psY(r + margin, 1);
      if (config.design.bodyShape === 'dots') {
        const cx = x + unit * 0.5;
        const cy = y + unit * 0.5;
        lines.push(`newpath ${cx.toFixed(2)} ${cy.toFixed(2)} ${(unit * 0.41).toFixed(2)} 0 360 arc fill`);
      } else {
        lines.push(`${x.toFixed(2)} ${y.toFixed(2)} ${(unit + 0.1).toFixed(2)} ${(unit + 0.1).toFixed(2)} rectfill`);
      }
    }
  }

  const origins: [number, number][] = [
    [margin, margin],
    [margin + size - 7, margin],
    [margin, margin + size - 7],
  ];

  const frameColor = config.colors.customEyeColor
    ? config.colors.eyeFrameColor
    : config.colors.foregroundColor;
  const ballColor = config.colors.customEyeColor
    ? config.colors.eyeBallColor
    : config.colors.foregroundColor;

  for (const [ox, oy] of origins) {
    lines.push(`${toPsRgb(frameColor)} setrgbcolor`);
    const fx = ox * unit;
    const fy = psY(oy, 7);
    const u = unit;
    lines.push(`${fx.toFixed(2)} ${(fy + 6 * u).toFixed(2)} ${(7 * u).toFixed(2)} ${u.toFixed(2)} rectfill`);
    lines.push(`${fx.toFixed(2)} ${fy.toFixed(2)} ${(7 * u).toFixed(2)} ${u.toFixed(2)} rectfill`);
    lines.push(`${fx.toFixed(2)} ${(fy + u).toFixed(2)} ${u.toFixed(2)} ${(5 * u).toFixed(2)} rectfill`);
    lines.push(`${(fx + 6 * u).toFixed(2)} ${(fy + u).toFixed(2)} ${u.toFixed(2)} ${(5 * u).toFixed(2)} rectfill`);

    lines.push(`${toPsRgb(ballColor)} setrgbcolor`);
    lines.push(`${((ox + 2) * u).toFixed(2)} ${psY(oy + 2, 3).toFixed(2)} ${(3 * u).toFixed(2)} ${(3 * u).toFixed(2)} rectfill`);
  }

  lines.push('%%EOF');
  const blob = new Blob([lines.join('\n')], { type: 'application/postscript' });
  triggerDownload(blob, `fikralab-qr-${config.type}.eps`);
}
