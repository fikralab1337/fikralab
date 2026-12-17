export interface ParsedReleaseSection {
  heading?: string;
  items: string[];
}

function cleanMarkdownLine(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\((?:https?:\/\/[^)]+)\)/g, '$1')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Safely parses plain/markdown release notes into plain text headings and bullet items.
 * Never injects raw HTML.
 */
export function parseReleaseNotes(raw?: string): ParsedReleaseSection[] {
  if (!raw || typeof raw !== 'string') return [];

  const normalized = raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/\r\n/g, '\n')
    .trim();
  if (!normalized) return [];

  const sections: ParsedReleaseSection[] = [];
  let currentSection: ParsedReleaseSection = { items: [] };

  for (const rawLine of normalized.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      if (currentSection.heading || currentSection.items.length > 0) {
        sections.push(currentSection);
      }
      currentSection = {
        heading: cleanMarkdownLine(headingMatch[1]),
        items: [],
      };
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      const item = cleanMarkdownLine(bulletMatch[1]);
      if (item) currentSection.items.push(item);
      continue;
    }

    const clean = cleanMarkdownLine(trimmed);
    if (clean) {
      currentSection.items.push(clean);
    }
  }

  if (currentSection.heading || currentSection.items.length > 0) {
    sections.push(currentSection);
  }

  return sections;
}

export function getReleaseNoteSummaryLine(raw?: string): string | null {
  const sections = parseReleaseNotes(raw);
  for (const section of sections) {
    if (section.items.length > 0) {
      return section.items[0];
    }
  }
  return null;
}
