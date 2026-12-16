import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CalendarPlus,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  MessageSquare,
  Moon,
  Pencil,
  Phone,
  QrCode,
  Share2,
  Star,
  Sun,
  UserPlus,
  Wifi,
} from 'lucide-react';
import {
  collectSocialLinks,
  generateIcsEventString,
  generateVCardString,
  normalizeQrType,
  validateHttpUrl,
} from '../core/qrEngine';
import type { QrContentFields, QrStudioConfig } from '../core/qrTypes';
import { useTheme } from '../core/theme';
import { SUPPORTED_LANGUAGES, useI18n } from '../i18n';
import { fetchPublicDynamicQr } from '../services/firebase/dataService';
import { BrandLogo } from '../components/BrandLogo';

interface PublicQrLandingScreenProps {
  qrId: string;
  currentUserUid?: string;
  onEditQrInStudio?: (qrId: string) => void;
  onExitPublicQr?: () => void;
}

function downloadTextBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function sanitizeEmail(raw: string): string {
  return raw.trim().replace(/[\s<>]/g, '');
}

function sanitizeTel(raw: string): string {
  return raw.trim().replace(/[^0-9+*#()-]/g, '');
}

function buildMeCardAsVCard(f: QrContentFields): string {
  const fullName = [f.mcFirstName.trim(), f.mcLastName.trim()].filter(Boolean).join(' ') || 'Contact';
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${f.mcLastName.trim()};${f.mcFirstName.trim()};;;`,
    `FN:${fullName}`,
  ];
  if (f.mcPhone.trim()) lines.push(`TEL;TYPE=CELL:${f.mcPhone.trim()}`);
  if (f.mcEmail.trim()) lines.push(`EMAIL;TYPE=INTERNET:${f.mcEmail.trim()}`);
  if (f.mcUrl.trim()) lines.push(`URL:${f.mcUrl.trim()}`);
  if (f.mcAddress.trim()) lines.push(`ADR;TYPE=WORK:;;${f.mcAddress.trim()};;;;`);
  if (f.mcNote.trim()) lines.push(`NOTE:${f.mcNote.trim()}`);
  lines.push('END:VCARD');
  return lines.join('\n');
}

const SOCIAL_BADGE_COLORS: Record<string, string> = {
  facebook: 'bg-blue-600 text-white',
  twitter: 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950',
  youtube: 'bg-red-600 text-white',
  instagram: 'bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 text-white',
  tiktok: 'bg-slate-950 text-white border border-slate-700',
  linkedin: 'bg-sky-700 text-white',
  whatsapp: 'bg-emerald-600 text-white',
  telegram: 'bg-sky-500 text-white',
  discord: 'bg-indigo-600 text-white',
  kick: 'bg-lime-500 text-slate-950',
  twitch: 'bg-purple-600 text-white',
  github: 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950',
  linktree: 'bg-emerald-500 text-slate-950',
  behance: 'bg-blue-600 text-white',
  reddit: 'bg-orange-600 text-white',
  website: 'bg-blue-700 text-white',
  custom: 'bg-amber-500 text-slate-950',
};

const SOCIAL_BADGE_CODES: Record<string, string> = {
  facebook: 'FB',
  twitter: 'X',
  youtube: 'YT',
  instagram: 'IG',
  tiktok: 'TT',
  linkedin: 'IN',
  whatsapp: 'WA',
  telegram: 'TG',
  discord: 'DC',
  kick: 'KK',
  twitch: 'TW',
  github: 'GH',
  linktree: 'LT',
  behance: 'Bē',
  reddit: 'RD',
  website: 'WB',
};

export function PublicQrLandingScreen({
  qrId,
  currentUserUid,
  onEditQrInStudio,
  onExitPublicQr,
}: PublicQrLandingScreenProps) {
  const { t, language, setLanguage } = useI18n();
  const { theme, toggleTheme } = useTheme();

  const [loading, setLoading] = useState(true);
  const [qr, setQr] = useState<QrStudioConfig | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchPublicDynamicQr(qrId)
      .then((res) => {
        if (active) setQr(res);
      })
      .catch(() => {
        if (active) setQr(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [qrId]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const renderContent = (item: QrStudioConfig) => {
    const f = item.fields;
    const normalizedType = normalizeQrType(item.type);

    switch (normalizedType) {
      case 'wifi': {
        const isOpen = f.wifiEncryption === 'nopass';
        return (
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900">
              <span className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                <Wifi className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                  {t.qrStudio.publicView.wifiCardTitle}
                </p>
                <p className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  {f.wifiSsid || 'Wi-Fi'}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t.qrStudio.publicView.networkName}
                  </p>
                  <p className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-100 truncate">
                    {f.wifiSsid || '—'}
                  </p>
                </div>
                {f.wifiSsid && (
                  <button
                    type="button"
                    onClick={() => handleCopy('ssid', f.wifiSsid)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500 transition-colors shrink-0"
                  >
                    {copiedKey === 'ssid' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>{t.qrStudio.publicView.copied}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{t.qrStudio.publicView.copySsid}</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">
                    {t.qrStudio.publicView.securityLabel}
                  </span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {isOpen ? t.qrStudio.publicView.openNetwork : f.wifiEncryption}
                    {f.wifiHidden ? ` · ${t.qrStudio.publicView.hiddenNetworkBadge}` : ''}
                  </span>
                </div>

                {!isOpen && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {t.qrStudio.publicView.passwordLabel}
                    </p>
                    <p className="text-base font-bold font-mono text-slate-900 dark:text-slate-100 break-all bg-white dark:bg-slate-900 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800">
                      {f.wifiPassword || '—'}
                    </p>
                    {f.wifiPassword && (
                      <button
                        type="button"
                        onClick={() => handleCopy('wifiPass', f.wifiPassword)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
                      >
                        {copiedKey === 'wifiPass' ? (
                          <>
                            <Check className="w-4 h-4" />
                            <span>{t.qrStudio.publicView.copied}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            <span>{t.qrStudio.publicView.copyPassword}</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      }

      case 'social': {
        const links = collectSocialLinks(f, item.editableTracking);
        const socialLabelMap: Record<string, string> = {
          facebook: t.qrStudio.fields.socialFacebook,
          twitter: t.qrStudio.fields.socialTwitter,
          youtube: t.qrStudio.fields.socialYoutube,
          instagram: t.qrStudio.fields.socialInstagram,
          tiktok: t.qrStudio.fields.socialTiktok,
          linkedin: t.qrStudio.fields.socialLinkedin,
          whatsapp: t.qrStudio.fields.socialWhatsapp,
          telegram: t.qrStudio.fields.socialTelegram,
          discord: t.qrStudio.fields.socialDiscord,
          kick: t.qrStudio.fields.socialKick,
          twitch: t.qrStudio.fields.socialTwitch,
          github: t.qrStudio.fields.socialGithub,
          linktree: t.qrStudio.fields.socialLinktree,
          behance: t.qrStudio.fields.socialBehance,
          reddit: t.qrStudio.fields.socialReddit,
          website: t.qrStudio.fields.socialWebsite,
        };
        return (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <Share2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>{t.qrStudio.publicView.socialHubTitle}</span>
            </div>
            {links.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
                {t.qrStudio.publicView.notFoundSub}
              </p>
            ) : (
              <div className="space-y-2.5">
                {links.map((entry, idx) => {
                  const safeUrl = validateHttpUrl(entry.url);
                  if (!safeUrl) return null;
                  const displayLabel =
                    entry.platform === 'custom'
                      ? entry.label
                      : socialLabelMap[entry.platform] ?? entry.label;
                  const badgeCode =
                    SOCIAL_BADGE_CODES[entry.platform] ??
                    (displayLabel.trim().slice(0, 2).toUpperCase() || 'LK');
                  return (
                    <a
                      key={`${entry.platform}-${idx}-${safeUrl}`}
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 hover:border-blue-500 dark:hover:border-blue-500 transition-colors group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                            SOCIAL_BADGE_COLORS[entry.platform] ?? 'bg-blue-600 text-white'
                          }`}
                        >
                          {badgeCode}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                            {displayLabel}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono">
                            {safeUrl}
                          </p>
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 shrink-0" />
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        );
      }

      case 'location': {
        const lat = Number.parseFloat(f.locLat) || 33.5731;
        const lng = Number.parseFloat(f.locLng) || -7.5898;
        const gmapsUrl = `https://maps.google.com/?q=${encodeURIComponent(`${lat},${lng}`)}`;
        const osmUrl = `https://www.openstreetmap.org/?mlat=${encodeURIComponent(
          String(lat)
        )}&mlon=${encodeURIComponent(String(lng))}#map=16/${encodeURIComponent(
          String(lat)
        )}/${encodeURIComponent(String(lng))}`;
        return (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                <MapPin className="w-4 h-4 shrink-0" />
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {f.locLabel.trim() || t.qrStudio.types.location}
                </span>
              </div>
              <p className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {lat.toFixed(6)}, {lng.toFixed(6)}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={gmapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                <span>{t.qrStudio.publicView.openInMaps}</span>
              </a>
              <a
                href={osmUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
              >
                <MapPin className="w-4 h-4" />
                <span>{t.qrStudio.publicView.openInOsm}</span>
              </a>
            </div>
          </div>
        );
      }

      case 'vcard':
      case 'mecard': {
        const fullName =
          normalizedType === 'vcard'
            ? [f.vcFirstName, f.vcLastName].filter(Boolean).join(' ')
            : [f.mcFirstName, f.mcLastName].filter(Boolean).join(' ');
        const phone = normalizedType === 'vcard' ? f.vcMobile || f.vcPhone : f.mcPhone;
        const email = normalizedType === 'vcard' ? f.vcEmail : f.mcEmail;
        const website = validateHttpUrl(normalizedType === 'vcard' ? f.vcWebsite : f.mcUrl);
        const vcfContent =
          normalizedType === 'vcard' ? generateVCardString(f) : buildMeCardAsVCard(f);

        return (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
              <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {fullName || item.name}
              </p>
              {normalizedType === 'vcard' && (f.vcJobTitle || f.vcCompany) && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {[f.vcJobTitle, f.vcCompany].filter(Boolean).join(' · ')}
                </p>
              )}
              {phone && (
                <p className="text-xs font-mono text-slate-600 dark:text-slate-300">{phone}</p>
              )}
              {email && (
                <p className="text-xs text-slate-600 dark:text-slate-300 break-all">{email}</p>
              )}
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() =>
                  downloadTextBlob(
                    vcfContent,
                    `${(fullName || 'contact').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.vcf`,
                    'text/vcard;charset=utf-8'
                  )
                }
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                <span>{t.qrStudio.publicView.saveContactVcf}</span>
              </button>

              {phone && (
                <a
                  href={`tel:${sanitizeTel(phone)}`}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  <span>{t.qrStudio.publicView.callNow}</span>
                </a>
              )}

              {website && (
                <a
                  href={website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-xl transition-colors"
                >
                  <Globe className="w-4 h-4" />
                  <span>{t.qrStudio.publicView.openLink}</span>
                </a>
              )}
            </div>
          </div>
        );
      }

      case 'event': {
        return (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
              <p className="text-base font-bold text-slate-900 dark:text-slate-100">
                {f.eventTitle || item.name}
              </p>
              {f.eventLocation && (
                <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>{f.eventLocation}</span>
                </p>
              )}
              {(f.eventStart || f.eventEnd) && (
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {[f.eventStart, f.eventEnd].filter(Boolean).join(' → ')}
                </p>
              )}
              {f.eventDescription && (
                <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap pt-1">
                  {f.eventDescription}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                downloadTextBlob(
                  generateIcsEventString(f),
                  `${(f.eventTitle || 'event').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`,
                  'text/calendar;charset=utf-8'
                )
              }
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>{t.qrStudio.publicView.addToCalendarIcs}</span>
            </button>
          </div>
        );
      }

      case 'email': {
        const cleanEmail = sanitizeEmail(f.emailTo);
        const params = new URLSearchParams();
        if (f.emailSubject.trim()) params.set('subject', f.emailSubject.trim());
        if (f.emailBody.trim()) params.set('body', f.emailBody.trim());
        const mailto = cleanEmail
          ? `mailto:${cleanEmail}${params.toString() ? `?${params.toString()}` : ''}`
          : '';
        return (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-sm">
              <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 break-all">
                {cleanEmail || '—'}
              </p>
              {f.emailSubject && (
                <p className="font-medium text-slate-700 dark:text-slate-200">{f.emailSubject}</p>
              )}
              {f.emailBody && (
                <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{f.emailBody}</p>
              )}
            </div>
            {mailto && (
              <a
                href={mailto}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
              >
                <Mail className="w-4 h-4" />
                <span>{t.qrStudio.publicView.sendEmail}</span>
              </a>
            )}
          </div>
        );
      }

      case 'phone': {
        const tel = sanitizeTel(f.phone);
        return (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center">
              <p className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100">
                {f.phone || '—'}
              </p>
            </div>
            {tel && (
              <a
                href={`tel:${tel}`}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
              >
                <Phone className="w-4 h-4" />
                <span>{t.qrStudio.publicView.callNow}</span>
              </a>
            )}
          </div>
        );
      }

      case 'sms': {
        const tel = sanitizeTel(f.smsPhone);
        const smsHref = tel
          ? `sms:${tel}${f.smsMessage.trim() ? `?body=${encodeURIComponent(f.smsMessage.trim())}` : ''}`
          : '';
        return (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
              <p className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100">
                {f.smsPhone || '—'}
              </p>
              {f.smsMessage && (
                <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                  {f.smsMessage}
                </p>
              )}
            </div>
            {smsHref && (
              <a
                href={smsHref}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
              >
                <MessageSquare className="w-4 h-4" />
                <span>{t.qrStudio.publicView.sendSms}</span>
              </a>
            )}
          </div>
        );
      }

      case 'bitcoin': {
        return (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="uppercase font-semibold text-amber-600 dark:text-amber-400">
                  {f.cryptoCoin}
                </span>
                {f.cryptoAmount && (
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                    {f.cryptoAmount}
                  </span>
                )}
              </div>
              <p className="text-xs font-mono break-all text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                {f.cryptoAddress || '—'}
              </p>
              {(f.cryptoLabel || f.cryptoMessage) && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {[f.cryptoLabel, f.cryptoMessage].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
            {f.cryptoAddress && (
              <button
                type="button"
                onClick={() => handleCopy('wallet', f.cryptoAddress)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
              >
                {copiedKey === 'wallet' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>
                  {copiedKey === 'wallet'
                    ? t.qrStudio.publicView.copied
                    : t.qrStudio.publicView.copyWallet}
                </span>
              </button>
            )}
          </div>
        );
      }

      case 'appstore': {
        const iosUrl = validateHttpUrl(f.appStoreIos);
        const androidUrl = validateHttpUrl(f.appStoreAndroid);
        return (
          <div className="space-y-3">
            {f.appStoreName && (
              <p className="text-base font-bold text-slate-900 dark:text-slate-100">
                {f.appStoreName}
              </p>
            )}
            <div className="flex flex-col gap-2.5">
              {iosUrl && (
                <a
                  href={iosUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 dark:bg-blue-600 hover:opacity-90 rounded-xl transition-opacity"
                >
                  <Download className="w-4 h-4" />
                  <span>{t.qrStudio.publicView.downloadAppIos}</span>
                </a>
              )}
              {androidUrl && (
                <a
                  href={androidUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>{t.qrStudio.publicView.downloadAppAndroid}</span>
                </a>
              )}
            </div>
          </div>
        );
      }

      case 'mp3':
      case 'video':
      case 'pdf':
      case 'gallery': {
        const safeUrl = validateHttpUrl(f.mediaUrl);
        return (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
              <p className="text-base font-bold text-slate-900 dark:text-slate-100">
                {f.mediaTitle || item.name}
              </p>
              {f.mediaArtist && (
                <p className="text-xs text-slate-500 dark:text-slate-400">{f.mediaArtist}</p>
              )}
            </div>
            {safeUrl && (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                <span>{t.qrStudio.publicView.openLink}</span>
              </a>
            )}
          </div>
        );
      }

      case 'rating': {
        const safeUrl = validateHttpUrl(f.ratingTargetUrl);
        return (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 flex items-center gap-3">
              <Star className="w-6 h-6 text-amber-500 shrink-0" />
              <p className="text-base font-bold text-slate-900 dark:text-slate-100">
                {f.ratingBusinessName || item.name}
              </p>
            </div>
            {safeUrl && (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-xl transition-colors"
              >
                <Star className="w-4 h-4" />
                <span>{t.qrStudio.publicView.leaveReview}</span>
              </a>
            )}
          </div>
        );
      }

      case 'feedback': {
        const safeUrl = validateHttpUrl(f.feedbackUrl);
        const cleanEmail = sanitizeEmail(f.feedbackEmail);
        return (
          <div className="space-y-4">
            {f.feedbackPrompt && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  {f.feedbackPrompt}
                </p>
              </div>
            )}
            <div className="flex flex-col gap-2.5">
              {safeUrl && (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>{t.qrStudio.publicView.sendFeedback}</span>
                </a>
              )}
              {cleanEmail && (
                <a
                  href={`mailto:${cleanEmail}`}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
                >
                  <Mail className="w-4 h-4" />
                  <span>{t.qrStudio.publicView.sendEmail}</span>
                </a>
              )}
            </div>
          </div>
        );
      }

      case 'text': {
        return (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
                {f.text}
              </p>
            </div>
            {f.text && (
              <button
                type="button"
                onClick={() => handleCopy('text', f.text)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
              >
                {copiedKey === 'text' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>
                  {copiedKey === 'text'
                    ? t.qrStudio.publicView.copied
                    : t.qrStudio.publicView.copyText}
                </span>
              </button>
            )}
          </div>
        );
      }

      case 'url':
      default: {
        const safeUrl = validateHttpUrl(f.url);
        return (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-mono text-slate-600 dark:text-slate-300 break-all">
                {safeUrl || f.url}
              </p>
            </div>
            {safeUrl && (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                <span>{t.qrStudio.publicView.openLink}</span>
              </a>
            )}
          </div>
        );
      }
    }
  };

  return (
    <div className="min-h-[calc(100vh-var(--window-header-height,0px))] bg-[#FAF9F6] dark:bg-[#090B10] text-slate-900 dark:text-slate-100 flex flex-col justify-between">
      {/* Header */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <BrandLogo variant="wordmark" size="sm" />
          <div className="flex items-center gap-2">
            <select
              aria-label={t.nav.languageLabel}
              value={language}
              onChange={(e) => setLanguage(e.target.value as typeof language)}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.nativeLabel}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t.settings.themeLabel}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Card */}
      <main className="flex-1 flex items-center justify-center p-4 py-8">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg p-5 sm:p-7 space-y-5 text-start">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
              <div className="w-7 h-7 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
              <span>{t.qrStudio.publicView.loading}</span>
            </div>
          ) : !qr ? (
            <div className="py-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {t.qrStudio.publicView.notFoundTitle}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                {t.qrStudio.publicView.notFoundSub}
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="min-w-0 space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">
                    <QrCode className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.qrStudio.types[normalizeQrType(qr.type)]}</span>
                  </span>
                  <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 break-words">
                    {qr.name}
                  </h1>
                </div>
                {qr.updatedAt && (
                  <span className="text-[11px] text-slate-400 font-mono shrink-0">
                    {t.qrStudio.publicView.lastUpdated}: {new Date(qr.updatedAt).toLocaleDateString()}
                  </span>
                )}
              </div>

              {renderContent(qr)}
            </>
          )}

          {(onExitPublicQr || (currentUserUid && qr && qr.ownerId === currentUserUid && onEditQrInStudio)) && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-center gap-3">
              {currentUserUid && qr && qr.ownerId === currentUserUid && onEditQrInStudio && (
                <button
                  type="button"
                  onClick={() => onEditQrInStudio(qr.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{t.qrStudio.dynamic.editDataAction}</span>
                </button>
              )}
              {onExitPublicQr && (
                <button
                  type="button"
                  onClick={onExitPublicQr}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                  <span>{t.qrStudio.publicView.backToStudio}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="py-4 text-center text-xs text-slate-400 dark:text-slate-500">
        {t.qrStudio.publicView.footerTagline}
      </footer>
    </div>
  );
}
