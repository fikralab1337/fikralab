export type FormatGroupId =
  | 'archive'
  | 'audio'
  | 'cad'
  | 'document'
  | 'ebook'
  | 'font'
  | 'image'
  | 'presentation'
  | 'spreadsheet'
  | 'vector'
  | 'video';

export interface FormatGroup {
  id: FormatGroupId;
  formats: string[];
}

export const FORMAT_GROUPS: FormatGroup[] = [
  {
    id: 'archive',
    formats: [
      'zip', '7z', 'tar', 'tar.gz', 'tgz', 'gz', 'bz2', 'xz',
      'rar', 'cab', 'iso', 'jar', 'tar.bz2', 'tar.xz', 'lz', 'lzma',
      'lzo', 'deb', 'rpm', 'cpio', 'arj', 'ace', 'z', 'tbz2',
    ],
  },
  {
    id: 'audio',
    formats: [
      'aac', 'ac3', 'aif', 'aifc', 'aiff', 'amr', 'au', 'caf',
      'dss', 'flac', 'm4a', 'm4b', 'mp3', 'oga', 'opus', 'voc',
      'wav', 'weba', 'wma',
    ],
  },
  {
    id: 'cad',
    formats: ['dwg', 'dxf'],
  },
  {
    id: 'document',
    formats: [
      'pdf', 'docx', 'doc', 'html', 'md', 'txt', 'rtf', 'odt',
      'tex', 'rst', 'pages', 'docm', 'dot', 'dotx', 'abw', 'djvu',
      'hwp', 'lwp', 'sdw', 'wpd', 'wps', 'zabw',
    ],
  },
  {
    id: 'ebook',
    formats: [
      'epub', 'mobi', 'azw', 'azw3', 'azw4', 'fb2', 'cbz', 'cbr',
      'cbc', 'chm', 'htm', 'htmlz', 'lit', 'lrf', 'pdb', 'pml',
      'prc', 'rb', 'snb', 'tcr', 'txtz',
    ],
  },
  {
    id: 'font',
    formats: ['woff2', 'woff', 'ttf', 'otf', 'eot', 'pfb', 'pfm'],
  },
  {
    id: 'image',
    formats: [
      'png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'ico', 'bmp',
      'tiff', 'tif', 'tga', 'psd', 'ppm', 'pgm', 'pbm', 'pnm',
      'pam', 'xbm', 'cur', 'jfif', 'jpe', 'jfi', 'jif', 'mng',
    ],
  },
  {
    id: 'presentation',
    formats: [
      'pptx', 'ppt', 'odp', 'key', 'ppsx', 'pps', 'pptm',
      'potx', 'pot', 'dps', 'sda', 'sdd',
    ],
  },
  {
    id: 'spreadsheet',
    formats: ['csv', 'xlsx', 'xls', 'ods', 'numbers', 'xlsm', 'et', 'sdc'],
  },
  {
    id: 'vector',
    formats: [
      'svg', 'svgz', 'eps', 'ps', 'ai', 'cdr', 'emf', 'wmf',
      'cgm', 'vsd', 'sk', 'sk1',
    ],
  },
  {
    id: 'video',
    formats: [
      'mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'ogv', '3gp',
      '3g2', '3gpp', 'asf', 'cavs', 'dv', 'dvr', 'f4v', 'flv',
      'm2ts', 'mod', 'mpeg', 'mpg', 'mts', 'mxf', 'rm', 'rmvb',
      'swf', 'ts', 'vob', 'wmv', 'wtv',
    ],
  },
];

export const IMAGE_ONLY_FORMATS = new Set(
  FORMAT_GROUPS.find((g) => g.id === 'image')?.formats ?? []
);

export const ALL_SUPPORTED_FORMAT_NAMES: string[] = Array.from(
  new Set(FORMAT_GROUPS.flatMap((g) => g.formats))
);

export const ARCHIVE_FORMATS = new Set([
  'zip', 'tar', 'tar.gz', 'tgz', 'gz', 'cbz', 'jar',
  '7z', 'rar', 'tar.bz2', 'tar.xz', 'cab', 'iso', 'bz2', 'xz',
]);

export function findGroupForFormat(format: string): FormatGroupId {
  const clean = format.toLowerCase().trim();
  for (const g of FORMAT_GROUPS) {
    if (g.formats.includes(clean)) return g.id;
  }
  return 'image';
}

export function getFormatExtension(format: string): string {
  const clean = format.toLowerCase().trim();
  if (clean === 'jpeg') return 'jpg';
  return clean;
}
