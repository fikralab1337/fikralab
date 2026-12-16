export type ImageStudioToolId =
  | 'compress'
  | 'resize'
  | 'crop'
  | 'to-jpg'
  | 'convert-from-jpg'
  | 'photo-editor'
  | 'upscale'
  | 'remove-bg'
  | 'watermark'
  | 'meme'
  | 'rotate'
  | 'html-to-image'
  | 'blur-face'
  | 'social-resizer'
  | 'collage'
  | 'metadata'
  | 'palette';

export type ImageToolCategory =
  | 'all'
  | 'optimize'
  | 'transform'
  | 'create'
  | 'privacy';

export type ImageOutputFormat = string;

export interface ImageInputFile {
  id: string;
  name: string;
  size: number;
  type: string;
  width: number;
  height: number;
  objectUrl: string;
  file?: File;
}

export interface CropRectNormalized {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

export interface RedactRegion {
  id: string;
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
  shape: 'rect' | 'ellipse';
  mode: 'blur' | 'pixelate' | 'solid';
  intensity: number; // 4..60
  color?: string;
}

export interface DrawStroke {
  id: string;
  color: string;
  width: number; // normalized vs canvas min dim (e.g. 4..28 px in 1000px space)
  points: { x: number; y: number }[]; // normalized 0..1
}

export interface TextOverlayLayer {
  id: string;
  text: string;
  x: number; // 0..1
  y: number; // 0..1
  fontSize: number; // 14..120 relative to 1000px width
  color: string;
  strokeColor: string;
  fontFamily: 'impact' | 'sans' | 'serif' | 'mono';
  uppercase: boolean;
}

export type WatermarkAnchor =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | 'tile';

export interface PhotoAdjustments {
  brightness: number; // 50..150 (100 default)
  contrast: number; // 50..150 (100 default)
  saturation: number; // 0..200 (100 default)
  sepia: number; // 0..100
  grayscale: number; // 0..100
  blur: number; // 0..20
  sharpen: number; // 0..100
  vignette: number; // 0..100
  frameWidth: number; // 0..80 px
  frameColor: string;
  cornerRadius: number; // 0..120 px
}

export interface ExifSummary {
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  width: number;
  height: number;
  aspectRatio: string;
  megapixels: string;
  hasExifSegment: boolean;
  cameraMake?: string;
  cameraModel?: string;
  dateTime?: string;
  software?: string;
  hasGpsData?: boolean;
}

export interface PaletteSwatch {
  hex: string;
  rgb: string;
  percent: number;
  textLight: boolean;
}

export type CollageLayoutId = '2x1' | '1x2' | '2x2' | '3x1' | 'bento';

export type SocialPresetId =
  | 'ig-square'
  | 'ig-story'
  | 'yt-thumb'
  | 'linkedin-banner'
  | 'x-post'
  | 'app-icon';

export interface SocialPresetSpec {
  id: SocialPresetId;
  width: number;
  height: number;
  ratioLabel: string;
}

export const SOCIAL_PRESETS: SocialPresetSpec[] = [
  { id: 'ig-square', width: 1080, height: 1080, ratioLabel: '1:1' },
  { id: 'ig-story', width: 1080, height: 1920, ratioLabel: '9:16' },
  { id: 'yt-thumb', width: 1280, height: 720, ratioLabel: '16:9' },
  { id: 'linkedin-banner', width: 1584, height: 396, ratioLabel: '4:1' },
  { id: 'x-post', width: 1600, height: 900, ratioLabel: '16:9' },
  { id: 'app-icon', width: 512, height: 512, ratioLabel: '1:1' },
];

export interface ImageToolMeta {
  id: ImageStudioToolId;
  category: Exclude<ImageToolCategory, 'all'>;
  supportsBatch: boolean;
  isNew?: boolean;
}

export const IMAGE_STUDIO_TOOLS: ImageToolMeta[] = [
  { id: 'compress', category: 'optimize', supportsBatch: true },
  { id: 'resize', category: 'optimize', supportsBatch: true },
  { id: 'crop', category: 'transform', supportsBatch: false },
  { id: 'to-jpg', category: 'optimize', supportsBatch: true },
  { id: 'convert-from-jpg', category: 'optimize', supportsBatch: true },
  { id: 'photo-editor', category: 'create', supportsBatch: false },
  { id: 'upscale', category: 'transform', supportsBatch: true, isNew: true },
  { id: 'remove-bg', category: 'transform', supportsBatch: false, isNew: true },
  { id: 'watermark', category: 'create', supportsBatch: true },
  { id: 'meme', category: 'create', supportsBatch: false },
  { id: 'rotate', category: 'transform', supportsBatch: true },
  { id: 'html-to-image', category: 'create', supportsBatch: false },
  { id: 'blur-face', category: 'privacy', supportsBatch: false, isNew: true },
  { id: 'social-resizer', category: 'optimize', supportsBatch: false, isNew: true },
  { id: 'collage', category: 'create', supportsBatch: false, isNew: true },
  { id: 'metadata', category: 'privacy', supportsBatch: false, isNew: true },
  { id: 'palette', category: 'create', supportsBatch: false, isNew: true },
];
