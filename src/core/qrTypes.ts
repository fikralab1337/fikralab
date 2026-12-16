export type QrContentType =
  | 'url'
  | 'text'
  | 'email'
  | 'phone'
  | 'sms'
  | 'vcard'
  | 'mecard'
  | 'location'
  | 'facebook'
  | 'twitter'
  | 'youtube'
  | 'wifi'
  | 'event'
  | 'bitcoin'
  | 'mp3'
  | 'video'
  | 'pdf'
  | 'social'
  | 'appstore'
  | 'gallery'
  | 'rating'
  | 'feedback';

export const PRIMARY_QR_TYPES: QrContentType[] = [
  'url',
  'text',
  'email',
  'phone',
  'sms',
  'vcard',
  'mecard',
  'location',
  'social',
  'wifi',
  'event',
  'bitcoin',
];

export const MORE_QR_TYPES: QrContentType[] = [
  'mp3',
  'video',
  'pdf',
  'appstore',
  'gallery',
  'rating',
  'feedback',
];

export type QrBodyShape =
  | 'square'
  | 'dots'
  | 'rounded'
  | 'extra-rounded'
  | 'classy'
  | 'classy-rounded'
  | 'diamond';

export type QrEyeFrameShape =
  | 'square'
  | 'rounded'
  | 'circle'
  | 'extra-rounded'
  | 'leaf';

export type QrEyeBallShape = 'square' | 'rounded' | 'circle' | 'diamond';

export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H';

export interface QrColorConfig {
  mode: 'single' | 'gradient';
  foregroundColor: string;
  gradientColor2: string;
  gradientType: 'linear' | 'radial';
  gradientAngle: number;
  backgroundColor: string;
  transparentBg: boolean;
  customEyeColor: boolean;
  eyeFrameColor: string;
  eyeBallColor: string;
}

export interface QrLogoConfig {
  src: string;
  presetId: string | null;
  removeBackground: boolean;
  sizePercent: number;
}

export interface QrDesignConfig {
  bodyShape: QrBodyShape;
  eyeFrameShape: QrEyeFrameShape;
  eyeBallShape: QrEyeBallShape;
  margin: number;
  errorCorrection: QrErrorCorrection;
}

export interface CustomSocialLink {
  id: string;
  label: string;
  url: string;
}

export interface QrContentFields {
  // URL
  url: string;
  // Text
  text: string;
  // Email
  emailTo: string;
  emailSubject: string;
  emailBody: string;
  // Phone
  phone: string;
  // SMS
  smsPhone: string;
  smsMessage: string;
  // vCard
  vcFirstName: string;
  vcLastName: string;
  vcMobile: string;
  vcPhone: string;
  vcFax: string;
  vcEmail: string;
  vcCompany: string;
  vcJobTitle: string;
  vcStreet: string;
  vcCity: string;
  vcZip: string;
  vcState: string;
  vcCountry: string;
  vcWebsite: string;
  // MeCard
  mcFirstName: string;
  mcLastName: string;
  mcPhone: string;
  mcEmail: string;
  mcUrl: string;
  mcAddress: string;
  mcNote: string;
  // Location
  locLat: string;
  locLng: string;
  locLabel: string;
  locOutputMode: 'maps' | 'geo';
  // Unified Social Media & Custom Links
  facebookUrl: string;
  twitterMode: 'profile' | 'tweet';
  twitterUsername: string;
  twitterTweet: string;
  youtubeUrl: string;
  socialInstagram: string;
  socialTiktok: string;
  socialLinkedin: string;
  socialWebsite: string;
  socialWhatsapp: string;
  socialTelegram: string;
  socialDiscord: string;
  socialKick: string;
  socialTwitch: string;
  socialGithub: string;
  socialLinktree: string;
  socialBehance: string;
  socialReddit: string;
  socialCustomLinks: CustomSocialLink[];
  // WiFi
  wifiSsid: string;
  wifiPassword: string;
  wifiEncryption: 'WPA' | 'WEP' | 'nopass';
  wifiHidden: boolean;
  // Event
  eventTitle: string;
  eventLocation: string;
  eventStart: string;
  eventEnd: string;
  eventDescription: string;
  // Bitcoin / Crypto
  cryptoCoin: 'bitcoin' | 'bitcoincash' | 'ethereum' | 'litecoin';
  cryptoAddress: string;
  cryptoAmount: string;
  cryptoLabel: string;
  cryptoMessage: string;
  // Media & More types
  mediaTitle: string;
  mediaArtist: string;
  mediaUrl: string;
  mediaFileName: string;
  appStoreIos: string;
  appStoreAndroid: string;
  appStoreName: string;
  ratingTargetUrl: string;
  ratingBusinessName: string;
  feedbackEmail: string;
  feedbackUrl: string;
  feedbackPrompt: string;
  // Tracking / Editability metadata
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
}

export interface QrStudioConfig {
  id: string;
  ownerId?: string;
  name: string;
  type: QrContentType;
  isDynamic: boolean;
  active: boolean;
  dynamicBaseUrl?: string;
  editableTracking: boolean;
  fields: QrContentFields;
  colors: QrColorConfig;
  logo: QrLogoConfig;
  design: QrDesignConfig;
  sizePx: number;
  createdAt?: string;
  updatedAt: string;
}

export interface QrTemplatePreset {
  id: string;
  name: string;
  description: string;
  recommendedType?: QrContentType;
  colors: QrColorConfig;
  design: QrDesignConfig;
  logoPresetId?: string | null;
}

export interface QrLogoPreset {
  id: string;
  label: string;
  color: string;
  svgInner: string;
}
