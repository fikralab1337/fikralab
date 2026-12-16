import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { jsPDF } from 'jspdf';
import { getDesktopBridge } from './platform';
import type { ResumeDocument, ResumeSectionId } from './resumeTypes';
import type { LanguageCode } from './types';

export interface ResumeSectionLabels {
  contact: string;
  summary: string;
  experience: string;
  education: string;
  projects: string;
  skills: string;
  languages: string;
  certifications: string;
  awards: string;
  volunteering: string;
  publications: string;
  references: string;
  interests: string;
  custom: string;
  present: string;
  coverLetter: string;
  pageWord: string;
  unnamed: string;
  roleFallback: string;
  projectFallback: string;
  degreeFallback: string;
  awardFallback: string;
  volunteerFallback: string;
  publicationFallback: string;
  skillFallback: string;
  emptySummary: string;
  emptyExperience: string;
  emptyProjects: string;
  emptyEducation: string;
  emptySkills: string;
  emptyLanguages: string;
  emptyCertifications: string;
  emptyAwards: string;
  emptyVolunteering: string;
  emptyPublications: string;
  emptyReferences: string;
  emptyInterests: string;
  emptyCustom: string;
  emptyCoverBody: string;
}

export function getResumeSectionLabels(lang: LanguageCode): ResumeSectionLabels {
  switch (lang) {
    case 'fr':
      return {
        contact: 'Coordonnées',
        summary: 'Profil professionnel',
        experience: 'Expérience professionnelle',
        education: 'Formation',
        projects: 'Projets & Réalisations',
        skills: 'Compétences',
        languages: 'Langues',
        certifications: 'Certifications',
        awards: 'Prix & Distinctions',
        volunteering: 'Bénévolat & Engagement',
        publications: 'Publications & Conférences',
        references: 'Références',
        interests: "Centres d'intérêt",
        custom: 'Section complémentaire',
        present: 'Actuel',
        coverLetter: 'Lettre de motivation',
        pageWord: 'Page',
        unnamed: 'Votre nom complet',
        roleFallback: 'Poste',
        projectFallback: 'Projet',
        degreeFallback: 'Diplôme',
        awardFallback: 'Distinction',
        volunteerFallback: 'Bénévole',
        publicationFallback: 'Publication',
        skillFallback: 'Compétence',
        emptySummary: 'Ajoutez une courte introduction de 2 à 3 phrases.',
        emptyExperience: 'Cliquez pour ajouter une expérience',
        emptyProjects: 'Cliquez pour ajouter un projet',
        emptyEducation: 'Cliquez pour ajouter une formation',
        emptySkills: 'Cliquez pour ajouter des compétences',
        emptyLanguages: 'Cliquez pour ajouter des langues',
        emptyCertifications: 'Cliquez pour ajouter des certifications',
        emptyAwards: 'Cliquez pour ajouter des distinctions',
        emptyVolunteering: 'Cliquez pour ajouter un bénévolat',
        emptyPublications: 'Cliquez pour ajouter des publications',
        emptyReferences: 'Cliquez pour ajouter des références',
        emptyInterests: "Cliquez pour ajouter des centres d'intérêt",
        emptyCustom: 'Ajoutez votre contenu personnalisé',
        emptyCoverBody: 'Rédigez le corps de votre lettre de motivation ici...',
      };
    case 'es':
      return {
        contact: 'Contacto',
        summary: 'Perfil profesional',
        experience: 'Experiencia laboral',
        education: 'Educación',
        projects: 'Proyectos clave',
        skills: 'Competencias',
        languages: 'Idiomas',
        certifications: 'Certificaciones',
        awards: 'Premios y Reconocimientos',
        volunteering: 'Voluntariado y Liderazgo',
        publications: 'Publicaciones y Ponencias',
        references: 'Referencias',
        interests: 'Intereses',
        custom: 'Sección adicional',
        present: 'Actualidad',
        coverLetter: 'Carta de presentación',
        pageWord: 'Página',
        unnamed: 'Tu nombre completo',
        roleFallback: 'Puesto',
        projectFallback: 'Proyecto',
        degreeFallback: 'Título',
        awardFallback: 'Premio',
        volunteerFallback: 'Voluntario',
        publicationFallback: 'Publicación',
        skillFallback: 'Competencia',
        emptySummary: 'Añade un breve resumen de 2 a 3 líneas.',
        emptyExperience: 'Haz clic para añadir experiencia laboral',
        emptyProjects: 'Haz clic para añadir proyectos',
        emptyEducation: 'Haz clic para añadir formación',
        emptySkills: 'Haz clic para añadir competencias',
        emptyLanguages: 'Haz clic para añadir idiomas',
        emptyCertifications: 'Haz clic para añadir certificaciones',
        emptyAwards: 'Haz clic para añadir premios',
        emptyVolunteering: 'Haz clic para añadir voluntariado',
        emptyPublications: 'Haz clic para añadir publicaciones',
        emptyReferences: 'Haz clic para añadir referencias',
        emptyInterests: 'Haz clic para añadir intereses',
        emptyCustom: 'Añade detalles personalizados',
        emptyCoverBody: 'Redacta aquí el cuerpo de tu carta de presentación...',
      };
    case 'ar':
      return {
        contact: 'بيانات التواصل',
        summary: 'نبذة مهنية',
        experience: 'الخبرة العملية',
        education: 'التعليم والمؤهلات',
        projects: 'المشاريع والإنجازات',
        skills: 'المهارات',
        languages: 'اللغات',
        certifications: 'الشهادات',
        awards: 'الجوائز والتكريمات',
        volunteering: 'العمل التطوعي والقيادة',
        publications: 'المنشورات والمحاضرات',
        references: 'المعرفون والمراجع',
        interests: 'الاهتمامات',
        custom: 'قسم إضافي',
        present: 'حتى الآن',
        coverLetter: 'خطاب التغطية',
        pageWord: 'صفحة',
        unnamed: 'الاسم الكامل',
        roleFallback: 'المسمى الوظيفي',
        projectFallback: 'مشروع',
        degreeFallback: 'المؤهل العلمي',
        awardFallback: 'جائزة',
        volunteerFallback: 'متطوع',
        publicationFallback: 'منشور',
        skillFallback: 'مهارة',
        emptySummary: 'أضف نبذة مهنية موجزة من سطرين إلى ثلاثة أسطر.',
        emptyExperience: 'انقر لإضافة الخبرة العملية',
        emptyProjects: 'انقر لإضافة المشاريع',
        emptyEducation: 'انقر لإضافة المؤهل الدراسي',
        emptySkills: 'انقر لإضافة المهارات',
        emptyLanguages: 'انقر لإضافة اللغات',
        emptyCertifications: 'انقر لإضافة الشهادات',
        emptyAwards: 'انقر لإضافة الجوائز والتكريمات',
        emptyVolunteering: 'انقر لإضافة العمل التطوعي',
        emptyPublications: 'انقر لإضافة المنشورات',
        emptyReferences: 'انقر لإضافة المراجع',
        emptyInterests: 'انقر لإضافة الاهتمامات',
        emptyCustom: 'أضف تفاصيل القسم المخصص',
        emptyCoverBody: 'اكتب نص خطاب التغطية هنا...',
      };
    default:
      return {
        contact: 'Contact Details',
        summary: 'Professional Summary',
        experience: 'Work Experience',
        education: 'Education',
        projects: 'Projects & Key Work',
        skills: 'Skills',
        languages: 'Languages',
        certifications: 'Certifications',
        awards: 'Awards & Honors',
        volunteering: 'Volunteering & Leadership',
        publications: 'Publications & Talks',
        references: 'References',
        interests: 'Interests',
        custom: 'Additional Section',
        present: 'Present',
        coverLetter: 'Cover Letter',
        pageWord: 'Page',
        unnamed: 'Your full name',
        roleFallback: 'Role',
        projectFallback: 'Project',
        degreeFallback: 'Degree',
        awardFallback: 'Award',
        volunteerFallback: 'Volunteer',
        publicationFallback: 'Publication',
        skillFallback: 'Skill',
        emptySummary: 'Add a concise 2–3 sentence summary.',
        emptyExperience: 'Click to add work experience',
        emptyProjects: 'Click to add projects',
        emptyEducation: 'Click to add education',
        emptySkills: 'Click to add skills',
        emptyLanguages: 'Click to add languages',
        emptyCertifications: 'Click to add certifications',
        emptyAwards: 'Click to add awards',
        emptyVolunteering: 'Click to add volunteering',
        emptyPublications: 'Click to add publications',
        emptyReferences: 'Click to add references',
        emptyInterests: 'Click to add interests',
        emptyCustom: 'Add custom details',
        emptyCoverBody: 'Write your cover letter body here...',
      };
  }
}

function sanitizeFileSlug(resume: ResumeDocument): string {
  const base =
    resume.title.trim() ||
    `${resume.firstName} ${resume.lastName}`.trim() ||
    'fikralab-resume';
  const cleaned = base
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return cleaned || 'fikralab-resume';
}

function normalizeHex(hex: string, fallback = '#1D4ED8'): string {
  const clean = (hex || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean;
  return fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const safe = normalizeHex(hex).slice(1);
  return [
    parseInt(safe.slice(0, 2), 16),
    parseInt(safe.slice(2, 4), 16),
    parseInt(safe.slice(4, 6), 16),
  ];
}

function mixHex(hex: string, whiteWeight = 0.9): string {
  const [r, g, b] = hexToRgb(hex);
  const mr = Math.round(r + (255 - r) * whiteWeight);
  const mg = Math.round(g + (255 - g) * whiteWeight);
  const mb = Math.round(b + (255 - b) * whiteWeight);
  return `#${[mr, mg, mb].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}

function hasArabicScript(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function getContactParts(resume: ResumeDocument): string[] {
  return [
    resume.email.trim(),
    resume.phone.trim(),
    resume.location.trim(),
    resume.linkedin.trim(),
    resume.website.trim(),
  ].filter(Boolean);
}

async function resolvePhotoData(
  rawUrl: string
): Promise<{ dataUrl: string; bytes: Uint8Array; type: 'jpg' | 'png'; img: HTMLImageElement } | null> {
  const url = (rawUrl || '').trim();
  if (!url || typeof Image === 'undefined') return null;

  return await new Promise((resolve) => {
    const img = new Image();
    if (/^https:\/\//i.test(url)) {
      img.crossOrigin = 'anonymous';
    }
    const timer = window.setTimeout(() => resolve(null), 1800);
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const w = 240;
        const h = 240;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        const natW = img.naturalWidth || w;
        const natH = img.naturalHeight || h;
        const side = Math.min(natW, natH);
        const sx = Math.floor((natW - side) / 2);
        const sy = Math.floor((natH - side) / 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        const base64 = dataUrl.split(',')[1] || '';
        const binStr = atob(base64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) {
          bytes[i] = binStr.charCodeAt(i);
        }
        resolve({ dataUrl, bytes, type: 'jpg', img });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// ============================================================================
// WORD (.DOCX) EXPORT
// ============================================================================

export async function exportResumeToDocx(resume: ResumeDocument): Promise<void> {
  const labels = getResumeSectionLabels(resume.documentLanguage);
  const isRtl = resume.documentLanguage === 'ar';
  const accentHex = normalizeHex(resume.accentColor).slice(1);
  const softTintHex = mixHex(resume.accentColor, 0.92).slice(1);
  const fullName = `${resume.firstName} ${resume.lastName}`.trim() || labels.unnamed;
  const compact = Boolean(resume.compactDensity);
  const fontFamily =
    resume.fontStyle === 'serif'
      ? 'Georgia'
      : resume.fontStyle === 'mono'
        ? 'Consolas'
        : 'Calibri';

  const photo =
    resume.showPhoto && resume.photoUrl ? await resolvePhotoData(resume.photoUrl) : null;

  const headingParagraph = (text: string, colorHex = accentHex): Paragraph =>
    new Paragraph({
      bidirectional: isRtl,
      alignment: isRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
      spacing: { before: compact ? 130 : 180, after: compact ? 55 : 80 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 6, color: colorHex },
      },
      children: [
        new TextRun({
          text: isRtl ? text : text.toUpperCase(),
          bold: true,
          size: compact ? 19 : 20,
          color: colorHex,
          font: fontFamily,
        }),
      ],
    });

  const bodyParagraph = (
    text: string,
    opts?: { bold?: boolean; italic?: boolean; size?: number; color?: string; after?: number }
  ): Paragraph =>
    new Paragraph({
      bidirectional: isRtl,
      alignment: isRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
      spacing: { after: opts?.after ?? (compact ? 42 : 60) },
      children: [
        new TextRun({
          text,
          bold: opts?.bold,
          italics: opts?.italic,
          size: opts?.size ?? (compact ? 19 : 20),
          color: opts?.color ?? '1E293B',
          font: fontFamily,
        }),
      ],
    });

  const buildSectionParagraphs = (sectionId: ResumeSectionId, headingColor = accentHex): Paragraph[] => {
    const out: Paragraph[] = [];
    if (sectionId === 'summary' && resume.summary.trim()) {
      out.push(headingParagraph(labels.summary, headingColor));
      for (const line of resume.summary.split('\n').filter((l) => l.trim())) {
        out.push(bodyParagraph(line.trim()));
      }
    } else if (sectionId === 'experience' && resume.experiences.length > 0) {
      out.push(headingParagraph(labels.experience, headingColor));
      for (const exp of resume.experiences) {
        const range = [exp.startDate, exp.current ? labels.present : exp.endDate]
          .filter(Boolean)
          .join(' – ');
        out.push(
          bodyParagraph(exp.role || labels.roleFallback, { bold: true, size: 21, color: '0F172A', after: 20 })
        );
        const subLine = [exp.company, exp.location, range].filter(Boolean).join(' · ');
        if (subLine) {
          out.push(bodyParagraph(subLine, { size: 18, color: '475569', after: 35 }));
        }
        for (const line of (exp.description || '').split('\n').filter((l) => l.trim())) {
          out.push(bodyParagraph(line.trim(), { size: 19, color: '334155', after: 25 }));
        }
      }
    } else if (sectionId === 'projects' && resume.projects.length > 0) {
      out.push(headingParagraph(labels.projects, headingColor));
      for (const prj of resume.projects) {
        out.push(
          bodyParagraph(prj.name || labels.projectFallback, { bold: true, size: 20, color: '0F172A', after: 20 })
        );
        const subLine = [prj.role, prj.date, prj.url].filter(Boolean).join(' · ');
        if (subLine) {
          out.push(bodyParagraph(subLine, { size: 18, color: '475569', after: 30 }));
        }
        for (const line of (prj.description || '').split('\n').filter((l) => l.trim())) {
          out.push(bodyParagraph(line.trim(), { size: 19, color: '334155', after: 25 }));
        }
      }
    } else if (sectionId === 'education' && resume.education.length > 0) {
      out.push(headingParagraph(labels.education, headingColor));
      for (const edu of resume.education) {
        const range = [edu.startDate, edu.endDate].filter(Boolean).join(' – ');
        out.push(
          bodyParagraph(edu.degree || labels.degreeFallback, { bold: true, size: 21, color: '0F172A', after: 20 })
        );
        const subLine = [edu.school, edu.location, range].filter(Boolean).join(' · ');
        if (subLine) {
          out.push(bodyParagraph(subLine, { size: 18, color: '475569', after: 30 }));
        }
        if (edu.details.trim()) {
          out.push(bodyParagraph(edu.details.trim(), { size: 19, color: '334155', after: 45 }));
        }
      }
    } else if (sectionId === 'skills' && resume.skills.length > 0) {
      out.push(headingParagraph(labels.skills, headingColor));
      for (const sk of resume.skills) {
        if (!sk.name.trim()) continue;
        const text = sk.level.trim() ? `• ${sk.name.trim()} — ${sk.level.trim()}` : `• ${sk.name.trim()}`;
        out.push(bodyParagraph(text, { size: 19, after: 28 }));
      }
    } else if (sectionId === 'languages' && resume.languages.length > 0) {
      out.push(headingParagraph(labels.languages, headingColor));
      for (const lg of resume.languages) {
        if (!lg.name.trim()) continue;
        const text = lg.level.trim() ? `• ${lg.name.trim()} — ${lg.level.trim()}` : `• ${lg.name.trim()}`;
        out.push(bodyParagraph(text, { size: 19, after: 28 }));
      }
    } else if (sectionId === 'certifications' && resume.certifications.length > 0) {
      out.push(headingParagraph(labels.certifications, headingColor));
      for (const cert of resume.certifications) {
        if (!cert.name.trim()) continue;
        const line = [cert.name.trim(), cert.issuer.trim(), cert.date.trim()]
          .filter(Boolean)
          .join(' · ');
        out.push(bodyParagraph(`• ${line}`, { size: 19, after: 32 }));
      }
    } else if (sectionId === 'awards' && resume.awards.length > 0) {
      out.push(headingParagraph(labels.awards, headingColor));
      for (const aw of resume.awards) {
        if (!aw.title.trim()) continue;
        out.push(bodyParagraph(aw.title.trim(), { bold: true, size: 19, color: '0F172A', after: 15 }));
        const sub = [aw.issuer.trim(), aw.date.trim()].filter(Boolean).join(' · ');
        if (sub) out.push(bodyParagraph(sub, { size: 18, color: '475569', after: 25 }));
        if (aw.details.trim()) out.push(bodyParagraph(aw.details.trim(), { size: 18, after: 35 }));
      }
    } else if (sectionId === 'volunteering' && resume.volunteering.length > 0) {
      out.push(headingParagraph(labels.volunteering, headingColor));
      for (const vol of resume.volunteering) {
        if (!vol.role.trim() && !vol.organization.trim()) continue;
        const range = [vol.startDate, vol.endDate].filter(Boolean).join(' – ');
        out.push(
          bodyParagraph(vol.role || vol.organization, { bold: true, size: 20, color: '0F172A', after: 15 })
        );
        const sub = [vol.organization, range].filter(Boolean).join(' · ');
        if (sub) out.push(bodyParagraph(sub, { size: 18, color: '475569', after: 25 }));
        if (vol.description.trim()) {
          out.push(bodyParagraph(vol.description.trim(), { size: 19, after: 35 }));
        }
      }
    } else if (sectionId === 'publications' && resume.publications.length > 0) {
      out.push(headingParagraph(labels.publications, headingColor));
      for (const pub of resume.publications) {
        if (!pub.title.trim()) continue;
        out.push(bodyParagraph(pub.title.trim(), { bold: true, size: 19, color: '0F172A', after: 15 }));
        const sub = [pub.publisher.trim(), pub.date.trim(), pub.url.trim()].filter(Boolean).join(' · ');
        if (sub) out.push(bodyParagraph(sub, { size: 18, color: '475569', after: 32 }));
      }
    } else if (sectionId === 'references' && resume.references.length > 0) {
      out.push(headingParagraph(labels.references, headingColor));
      for (const ref of resume.references) {
        if (!ref.name.trim()) continue;
        out.push(bodyParagraph(ref.name.trim(), { bold: true, size: 19, color: '0F172A', after: 15 }));
        const sub = [ref.role.trim(), ref.contact.trim()].filter(Boolean).join(' · ');
        if (sub) out.push(bodyParagraph(sub, { size: 18, color: '475569', after: 32 }));
      }
    } else if (sectionId === 'interests' && resume.interests.length > 0) {
      out.push(headingParagraph(labels.interests, headingColor));
      out.push(bodyParagraph(resume.interests.filter(Boolean).join(' · '), { size: 19 }));
    } else if (
      sectionId === 'custom' &&
      (resume.customSectionTitle.trim() || resume.customSectionBody.trim())
    ) {
      out.push(headingParagraph(resume.customSectionTitle.trim() || labels.custom, headingColor));
      for (const line of resume.customSectionBody.split('\n').filter((l) => l.trim())) {
        out.push(bodyParagraph(line.trim(), { size: 19, after: 32 }));
      }
    }
    return out;
  };

  const docChildren: Array<Paragraph | Table> = [];

  const isDarkBandHeader =
    resume.templateId === 'berlin' ||
    resume.templateId === 'executive' ||
    resume.templateId === 'atelier' ||
    resume.templateId === 'nexus';

  const headerParagraphs: Paragraph[] = [
    new Paragraph({
      bidirectional: isRtl,
      alignment:
        resume.templateId === 'atelier'
          ? AlignmentType.CENTER
          : isRtl
            ? AlignmentType.RIGHT
            : AlignmentType.LEFT,
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: fullName,
          bold: true,
          size: 40,
          color: isDarkBandHeader ? 'FFFFFF' : '0F172A',
          font: fontFamily,
        }),
      ],
    }),
  ];

  if (resume.jobTitle.trim()) {
    headerParagraphs.push(
      new Paragraph({
        bidirectional: isRtl,
        alignment:
          resume.templateId === 'atelier'
            ? AlignmentType.CENTER
            : isRtl
              ? AlignmentType.RIGHT
              : AlignmentType.LEFT,
        spacing: { after: 55 },
        children: [
          new TextRun({
            text: resume.jobTitle.trim(),
            bold: true,
            size: 24,
            color: isDarkBandHeader ? 'E2E8F0' : accentHex,
            font: fontFamily,
          }),
        ],
      })
    );
  }

  if (resume.availabilityEnabled && resume.availabilityText.trim()) {
    headerParagraphs.push(
      new Paragraph({
        bidirectional: isRtl,
        alignment:
          resume.templateId === 'atelier'
            ? AlignmentType.CENTER
            : isRtl
              ? AlignmentType.RIGHT
              : AlignmentType.LEFT,
        spacing: { after: 45 },
        children: [
          new TextRun({
            text: resume.availabilityText.trim(),
            bold: true,
            size: 18,
            color: isDarkBandHeader ? 'BFDBFE' : accentHex,
            font: fontFamily,
          }),
        ],
      })
    );
  }

  const contactLine = getContactParts(resume).join('  |  ');
  if (contactLine) {
    headerParagraphs.push(
      new Paragraph({
        bidirectional: isRtl,
        alignment:
          resume.templateId === 'atelier'
            ? AlignmentType.CENTER
            : isRtl
              ? AlignmentType.RIGHT
              : AlignmentType.LEFT,
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: contactLine,
            size: 18,
            color: isDarkBandHeader ? 'CBD5E1' : '475569',
            font: fontFamily,
          }),
        ],
      })
    );
  }

  const headerCells: TableCell[] = [];
  if (photo) {
    headerCells.push(
      new TableCell({
        width: { size: 18, type: WidthType.PERCENTAGE },
        shading: isDarkBandHeader
          ? { fill: accentHex, type: ShadingType.CLEAR, color: 'auto' }
          : undefined,
        margins: { top: 140, bottom: 140, left: 140, right: 140 },
        borders: {
          top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new ImageRun({
                data: photo.bytes,
                transformation: { width: 82, height: 82 },
                type: photo.type,
              }),
            ],
          }),
        ],
      })
    );
  }

  headerCells.push(
    new TableCell({
      width: { size: photo ? 82 : 100, type: WidthType.PERCENTAGE },
      shading: isDarkBandHeader
        ? { fill: accentHex, type: ShadingType.CLEAR, color: 'auto' }
        : undefined,
      margins: { top: 160, bottom: 160, left: 180, right: 180 },
      borders: {
        top: {
          style: isDarkBandHeader ? BorderStyle.NONE : BorderStyle.SINGLE,
          size: isDarkBandHeader ? 0 : 18,
          color: accentHex,
        },
        bottom: {
          style: isDarkBandHeader ? BorderStyle.NONE : BorderStyle.SINGLE,
          size: isDarkBandHeader ? 0 : 4,
          color: 'CBD5E1',
        },
        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      },
      children: headerParagraphs,
    })
  );

  docChildren.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [new TableRow({ children: headerCells })],
    })
  );

  docChildren.push(new Paragraph({ spacing: { after: 100 } }));

  if (resume.columnMode === '1-col') {
    for (const sec of [...resume.mainColumn, ...resume.sideColumn]) {
      docChildren.push(...buildSectionParagraphs(sec));
    }
  } else {
    const mainParagraphs: Paragraph[] = [];
    for (const sec of resume.mainColumn) {
      mainParagraphs.push(...buildSectionParagraphs(sec));
    }
    if (mainParagraphs.length === 0) mainParagraphs.push(new Paragraph({}));

    const sideParagraphs: Paragraph[] = [];
    for (const sec of resume.sideColumn) {
      sideParagraphs.push(...buildSectionParagraphs(sec));
    }
    if (sideParagraphs.length === 0) sideParagraphs.push(new Paragraph({}));

    const sidebarLeft =
      resume.templateId === 'berlin' ||
      resume.templateId === 'paris' ||
      resume.templateId === 'executive';
    const sideCell = new TableCell({
      width: { size: 33, type: WidthType.PERCENTAGE },
      shading: { fill: softTintHex, type: ShadingType.CLEAR, color: 'auto' },
      margins: { top: 160, bottom: 160, left: 180, right: 180 },
      borders: {
        top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      },
      children: sideParagraphs,
    });

    const mainCell = new TableCell({
      width: { size: 67, type: WidthType.PERCENTAGE },
      margins: { top: 120, bottom: 120, left: 180, right: 180 },
      borders: {
        top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      },
      children: mainParagraphs,
    });

    const orderedCells = sidebarLeft
      ? isRtl
        ? [mainCell, sideCell]
        : [sideCell, mainCell]
      : isRtl
        ? [sideCell, mainCell]
        : [mainCell, sideCell];

    docChildren.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [new TableRow({ children: orderedCells })],
      })
    );
  }

  if (resume.signatureEnabled && resume.signatureNote.trim()) {
    docChildren.push(
      new Paragraph({
        bidirectional: isRtl,
        alignment: isRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
        spacing: { before: 160, after: 40 },
        border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' } },
        children: [
          new TextRun({
            text: resume.signatureNote.trim(),
            italics: true,
            size: 18,
            color: '475569',
            font: fontFamily,
          }),
        ],
      })
    );
  }

  if (resume.coverLetterEnabled) {
    docChildren.push(new Paragraph({ children: [new PageBreak()] }));
    docChildren.push(
      bodyParagraph(fullName, { bold: true, size: 32, color: accentHex, after: 30 })
    );
    if (resume.jobTitle.trim()) {
      docChildren.push(bodyParagraph(resume.jobTitle.trim(), { size: 20, color: '475569', after: 40 }));
    }
    if (contactLine) {
      docChildren.push(bodyParagraph(contactLine, { size: 17, color: '64748B', after: 140 }));
    }
    docChildren.push(headingParagraph(labels.coverLetter));
    if (resume.coverLetter.date) {
      docChildren.push(bodyParagraph(resume.coverLetter.date, { size: 18, color: '64748B', after: 60 }));
    }
    if (resume.coverLetter.recipientName || resume.coverLetter.companyName) {
      const target = [resume.coverLetter.recipientName, resume.coverLetter.companyName]
        .filter(Boolean)
        .join(' — ');
      docChildren.push(bodyParagraph(target, { bold: true, size: 20, after: 80 }));
    }
    if (resume.coverLetter.subject) {
      docChildren.push(
        bodyParagraph(resume.coverLetter.subject, { bold: true, size: 22, color: '0F172A', after: 100 })
      );
    }
    if (resume.coverLetter.opening) {
      docChildren.push(bodyParagraph(resume.coverLetter.opening, { size: 20, after: 80 }));
    }
    for (const para of (resume.coverLetter.body || '').split('\n')) {
      docChildren.push(bodyParagraph(para, { size: 20, after: 80 }));
    }
    if (resume.coverLetter.closing) {
      docChildren.push(bodyParagraph(resume.coverLetter.closing, { size: 20, after: 40 }));
      docChildren.push(bodyParagraph(fullName, { bold: true, size: 21, color: accentHex }));
    }
  }

  const docxDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, bottom: 720, left: 720, right: 720 },
          },
        },
        children: docChildren,
      },
    ],
  });

  const blob = await Packer.toBlob(docxDoc);
  triggerBlobDownload(blob, `${sanitizeFileSlug(resume)}.docx`);
}

// ============================================================================
// HIGH-DPI CANVAS RENDERER (PNG / JPG IMAGE EXPORT)
// ============================================================================

const A4_PX_W = 1240;
const A4_PX_H = 1754;

interface CanvasCursor {
  pages: HTMLCanvasElement[];
  pageIdx: number;
  y: number;
  maxY: number;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const trimmed = para.trimEnd();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function getCanvasFontFamily(resume: ResumeDocument): string {
  if (resume.documentLanguage === 'ar') {
    return '"IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif';
  }
  if (resume.fontStyle === 'serif') {
    return 'Georgia, "Times New Roman", serif';
  }
  if (resume.fontStyle === 'mono') {
    return '"JetBrains Mono", Consolas, monospace';
  }
  return '"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
}

function createFreshCanvasPage(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = A4_PX_W;
  c.height = A4_PX_H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, A4_PX_W, A4_PX_H);
  return c;
}

async function renderResumeCanvases(resume: ResumeDocument): Promise<HTMLCanvasElement[]> {
  const labels = getResumeSectionLabels(resume.documentLanguage);
  const isRtl = resume.documentLanguage === 'ar';
  const accent = normalizeHex(resume.accentColor);
  const softTint = mixHex(accent, 0.91);
  const fontFamily = getCanvasFontFamily(resume);
  const fullName = `${resume.firstName} ${resume.lastName}`.trim() || labels.unnamed;
  const compact = Boolean(resume.compactDensity);
  const densityScale = compact ? 0.88 : 1;
  const photo =
    resume.showPhoto && resume.photoUrl ? await resolvePhotoData(resume.photoUrl) : null;

  const page1 = createFreshCanvasPage();
  const cvPages: HTMLCanvasElement[] = [page1];
  const ctx1 = page1.getContext('2d')!;

  const padX = 76;
  const darkBandHeader =
    resume.templateId === 'berlin' ||
    resume.templateId === 'executive' ||
    resume.templateId === 'atelier' ||
    resume.templateId === 'nexus';
  const isFullColorSidebar = resume.templateId === 'paris';
  const isAtsTemplate = resume.templateId === 'ats-classic' || resume.templateId === 'ats-modern';
  const isHorizon = resume.templateId === 'horizon';

  if (
    resume.templateId === 'forma' ||
    resume.templateId === 'nordic' ||
    resume.templateId === 'ats-modern' ||
    isHorizon
  ) {
    ctx1.fillStyle = accent;
    ctx1.fillRect(0, 0, A4_PX_W, resume.templateId === 'ats-modern' ? 12 : 14);
  }

  let bodyStartY = 265;
  const headerH = isHorizon ? 205 : 228;

  if (darkBandHeader) {
    ctx1.fillStyle = accent;
    ctx1.fillRect(0, 0, A4_PX_W, headerH);
  }

  const sideW = 365;
  const sideOnLeft =
    resume.templateId === 'berlin' ||
    resume.templateId === 'paris' ||
    resume.templateId === 'executive';

  const sideX = isRtl
    ? sideOnLeft
      ? A4_PX_W - sideW
      : 0
    : sideOnLeft
      ? 0
      : A4_PX_W - sideW;

  const paintPageColumnDecor = (c: CanvasRenderingContext2D, startYPos: number) => {
    if (resume.columnMode !== '2-col') return;
    if (isFullColorSidebar) {
      c.fillStyle = accent;
      c.fillRect(sideX, 0, sideW, A4_PX_H);
    } else if (
      resume.templateId === 'berlin' ||
      resume.templateId === 'executive' ||
      resume.templateId === 'nexus'
    ) {
      c.fillStyle = softTint;
      c.fillRect(sideX, startYPos, sideW, A4_PX_H - startYPos);
    } else {
      c.strokeStyle = '#E2E8F0';
      c.lineWidth = 2;
      const dividerX = sideOnLeft !== isRtl ? sideW : A4_PX_W - sideW;
      c.beginPath();
      c.moveTo(dividerX, startYPos + 20);
      c.lineTo(dividerX, A4_PX_H - 92);
      c.stroke();
    }
  };

  paintPageColumnDecor(ctx1, darkBandHeader ? headerH : 224);

  const drawPhoto = (x: number, y: number, r: number) => {
    if (!photo) return;
    ctx1.save();
    ctx1.beginPath();
    ctx1.arc(x + r, y + r, r, 0, Math.PI * 2);
    ctx1.closePath();
    ctx1.clip();
    ctx1.drawImage(photo.img, x, y, r * 2, r * 2);
    ctx1.restore();
    ctx1.strokeStyle = darkBandHeader || isFullColorSidebar ? '#FFFFFF' : accent;
    ctx1.lineWidth = 4;
    ctx1.beginPath();
    ctx1.arc(x + r, y + r, r, 0, Math.PI * 2);
    ctx1.stroke();
  };

  const headerTextStartX =
    isFullColorSidebar
      ? isRtl
        ? A4_PX_W - sideW - 56
        : sideW + 56
      : resume.templateId === 'atelier'
        ? A4_PX_W / 2
        : isRtl
          ? A4_PX_W - padX - (photo ? 165 : 0)
          : padX + (photo ? 165 : 0);

  if (photo && !isAtsTemplate) {
    if (isFullColorSidebar) {
      drawPhoto(sideX + (sideW - 150) / 2, 54, 75);
    } else if (resume.templateId !== 'atelier') {
      const px = isRtl ? A4_PX_W - padX - 134 : padX;
      drawPhoto(px, darkBandHeader ? 44 : 52, 67);
    }
  }

  ctx1.textBaseline = 'top';
  ctx1.textAlign =
    resume.templateId === 'atelier' ? 'center' : isRtl ? 'right' : 'left';
  ctx1.direction = isRtl ? 'rtl' : 'ltr';

  const headerNameColor = darkBandHeader ? '#FFFFFF' : '#0F172A';
  const headerSubColor = darkBandHeader ? '#E2E8F0' : accent;
  const headerMetaColor = darkBandHeader ? '#CBD5E1' : '#475569';

  ctx1.fillStyle = headerNameColor;
  ctx1.font = `700 48px ${fontFamily}`;
  ctx1.fillText(fullName, headerTextStartX, darkBandHeader ? 44 : 48);

  ctx1.fillStyle = headerSubColor;
  ctx1.font = `600 24px ${fontFamily}`;
  if (resume.jobTitle.trim()) {
    ctx1.fillText(resume.jobTitle.trim(), headerTextStartX, darkBandHeader ? 104 : 110);
  }

  if (resume.availabilityEnabled && resume.availabilityText.trim()) {
    ctx1.fillStyle = darkBandHeader ? '#BAE6FD' : accent;
    ctx1.font = `600 17px ${fontFamily}`;
    ctx1.fillText(
      resume.availabilityText.trim(),
      headerTextStartX,
      darkBandHeader ? 138 : 144
    );
  }

  const contacts = getContactParts(resume);
  if (contacts.length > 0 && !isFullColorSidebar) {
    ctx1.fillStyle = headerMetaColor;
    ctx1.font = `500 17.5px ${fontFamily}`;
    const contactStr = contacts.join('   •   ');
    ctx1.fillText(
      contactStr,
      headerTextStartX,
      darkBandHeader ? 172 : 176
    );
  }

  if (!darkBandHeader && !isFullColorSidebar) {
    ctx1.strokeStyle = isAtsTemplate ? accent : '#E2E8F0';
    ctx1.lineWidth = isAtsTemplate ? 3 : 2;
    ctx1.beginPath();
    ctx1.moveTo(padX, 224);
    ctx1.lineTo(A4_PX_W - padX, 224);
    ctx1.stroke();
    bodyStartY = 252;
  } else if (isFullColorSidebar) {
    bodyStartY = 220;
  } else {
    bodyStartY = headerH + 34;
  }

  const drawColumnSections = (
    sectionIds: ResumeSectionId[],
    xStart: number,
    colW: number,
    startY: number,
    darkBg: boolean,
    allowPageBreak: boolean,
    withSignatureAtEnd = false
  ) => {
    const cursor: CanvasCursor = {
      pages: cvPages,
      pageIdx: 0,
      y: startY,
      maxY: A4_PX_H - 96,
    };

    const currentCtx = () => cursor.pages[cursor.pageIdx].getContext('2d')!;

    const ensureSpace = (needed: number) => {
      if (!allowPageBreak || cursor.y + needed <= cursor.maxY) return;
      if (cursor.pageIdx + 1 < cursor.pages.length) {
        cursor.pageIdx += 1;
        cursor.y = 112;
        return;
      }
      const nextCanvas = createFreshCanvasPage();
      cursor.pages.push(nextCanvas);
      cursor.pageIdx = cursor.pages.length - 1;
      const nc = currentCtx();
      nc.fillStyle = accent;
      nc.fillRect(0, 0, A4_PX_W, 10);
      paintPageColumnDecor(nc, 90);
      nc.direction = isRtl ? 'rtl' : 'ltr';
      nc.textBaseline = 'top';
      nc.textAlign = isRtl ? 'right' : 'left';
      nc.fillStyle = '#0F172A';
      nc.font = `700 22px ${fontFamily}`;
      nc.fillText(fullName, isRtl ? A4_PX_W - padX : padX, 34);
      nc.strokeStyle = '#E2E8F0';
      nc.lineWidth = 2;
      nc.beginPath();
      nc.moveTo(padX, 74);
      nc.lineTo(A4_PX_W - padX, 74);
      nc.stroke();
      cursor.y = 104;
    };

    const textOriginX = isRtl ? xStart + colW : xStart;
    const hColor = darkBg ? '#FFFFFF' : isAtsTemplate ? '#0F172A' : accent;
    const titleColor = darkBg ? '#FFFFFF' : '#0F172A';
    const bodyColor = darkBg ? '#E2E8F0' : '#334155';
    const mutedColor = darkBg ? '#CBD5E1' : '#64748B';

    const drawHeading = (label: string) => {
      ensureSpace(64);
      const c = currentCtx();
      c.textAlign = isRtl ? 'right' : 'left';
      c.direction = isRtl ? 'rtl' : 'ltr';
      c.textBaseline = 'top';
      c.fillStyle = hColor;
      c.font = `700 ${Math.round(20 * densityScale)}px ${fontFamily}`;
      c.fillText(isRtl ? label : label.toUpperCase(), textOriginX, cursor.y);
      cursor.y += Math.round(28 * densityScale);
      c.strokeStyle = darkBg ? 'rgba(255,255,255,0.35)' : accent;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(xStart, cursor.y);
      c.lineTo(xStart + colW, cursor.y);
      c.stroke();
      cursor.y += Math.round(15 * densityScale);
    };

    const drawWrapped = (text: string, font: string, color: string, baseLineH: number) => {
      const lineH = Math.round(baseLineH * densityScale);
      const c = currentCtx();
      c.font = font;
      const lines = wrapCanvasText(c, text, colW);
      for (const line of lines) {
        ensureSpace(lineH + 6);
        const cur = currentCtx();
        cur.textAlign = isRtl ? 'right' : 'left';
        cur.direction = isRtl ? 'rtl' : 'ltr';
        cur.textBaseline = 'top';
        cur.fillStyle = color;
        cur.font = font;
        if (line) {
          cur.fillText(line, textOriginX, cursor.y);
        }
        cursor.y += line ? lineH : Math.round(lineH * 0.55);
      }
    };

    if (darkBg && contacts.length > 0) {
      drawHeading(labels.contact);
      for (const part of contacts) {
        drawWrapped(part, `500 18px ${fontFamily}`, bodyColor, 26);
      }
      cursor.y += Math.round(16 * densityScale);
    }

    for (const secId of sectionIds) {
      if (secId === 'summary' && resume.summary.trim()) {
        drawHeading(labels.summary);
        drawWrapped(resume.summary.trim(), `400 19px ${fontFamily}`, bodyColor, 28);
        cursor.y += Math.round(16 * densityScale);
      } else if (secId === 'experience' && resume.experiences.length > 0) {
        drawHeading(labels.experience);
        for (const exp of resume.experiences) {
          ensureSpace(90);
          drawWrapped(exp.role || labels.roleFallback, `700 21px ${fontFamily}`, titleColor, 28);
          const range = [exp.startDate, exp.current ? labels.present : exp.endDate]
            .filter(Boolean)
            .join(' – ');
          const sub = [exp.company, exp.location, range].filter(Boolean).join(' · ');
          if (sub) drawWrapped(sub, `600 17px ${fontFamily}`, mutedColor, 24);
          if (exp.description.trim()) {
            cursor.y += 4;
            drawWrapped(exp.description.trim(), `400 18px ${fontFamily}`, bodyColor, 26);
          }
          cursor.y += Math.round(13 * densityScale);
        }
        cursor.y += Math.round(8 * densityScale);
      } else if (secId === 'projects' && resume.projects.length > 0) {
        drawHeading(labels.projects);
        for (const prj of resume.projects) {
          ensureSpace(80);
          drawWrapped(prj.name || labels.projectFallback, `700 20px ${fontFamily}`, titleColor, 27);
          const sub = [prj.role, prj.date, prj.url].filter(Boolean).join(' · ');
          if (sub) drawWrapped(sub, `600 17px ${fontFamily}`, mutedColor, 24);
          if (prj.description.trim()) {
            drawWrapped(prj.description.trim(), `400 18px ${fontFamily}`, bodyColor, 26);
          }
          cursor.y += Math.round(12 * densityScale);
        }
        cursor.y += Math.round(8 * densityScale);
      } else if (secId === 'education' && resume.education.length > 0) {
        drawHeading(labels.education);
        for (const edu of resume.education) {
          ensureSpace(75);
          drawWrapped(edu.degree || labels.degreeFallback, `700 20px ${fontFamily}`, titleColor, 27);
          const range = [edu.startDate, edu.endDate].filter(Boolean).join(' – ');
          const sub = [edu.school, edu.location, range].filter(Boolean).join(' · ');
          if (sub) drawWrapped(sub, `600 17px ${fontFamily}`, mutedColor, 24);
          if (edu.details.trim()) drawWrapped(edu.details.trim(), `400 18px ${fontFamily}`, bodyColor, 25);
          cursor.y += Math.round(11 * densityScale);
        }
        cursor.y += Math.round(8 * densityScale);
      } else if (secId === 'skills' && resume.skills.length > 0) {
        drawHeading(labels.skills);
        for (const sk of resume.skills) {
          if (!sk.name.trim()) continue;
          const line = sk.level.trim() ? `• ${sk.name.trim()} (${sk.level.trim()})` : `• ${sk.name.trim()}`;
          drawWrapped(line, `500 18px ${fontFamily}`, bodyColor, 26);
        }
        cursor.y += Math.round(14 * densityScale);
      } else if (secId === 'languages' && resume.languages.length > 0) {
        drawHeading(labels.languages);
        for (const lg of resume.languages) {
          if (!lg.name.trim()) continue;
          const line = lg.level.trim() ? `• ${lg.name.trim()} — ${lg.level.trim()}` : `• ${lg.name.trim()}`;
          drawWrapped(line, `500 18px ${fontFamily}`, bodyColor, 26);
        }
        cursor.y += Math.round(14 * densityScale);
      } else if (secId === 'certifications' && resume.certifications.length > 0) {
        drawHeading(labels.certifications);
        for (const cert of resume.certifications) {
          if (!cert.name.trim()) continue;
          const line = [cert.name.trim(), cert.issuer.trim(), cert.date.trim()]
            .filter(Boolean)
            .join(' · ');
          drawWrapped(`• ${line}`, `500 18px ${fontFamily}`, bodyColor, 26);
        }
        cursor.y += Math.round(14 * densityScale);
      } else if (secId === 'awards' && resume.awards.length > 0) {
        drawHeading(labels.awards);
        for (const aw of resume.awards) {
          if (!aw.title.trim()) continue;
          drawWrapped(aw.title.trim(), `700 18.5px ${fontFamily}`, titleColor, 26);
          const sub = [aw.issuer.trim(), aw.date.trim()].filter(Boolean).join(' · ');
          if (sub) drawWrapped(sub, `500 17px ${fontFamily}`, mutedColor, 24);
          if (aw.details.trim()) drawWrapped(aw.details.trim(), `400 17.5px ${fontFamily}`, bodyColor, 24);
          cursor.y += Math.round(8 * densityScale);
        }
        cursor.y += Math.round(10 * densityScale);
      } else if (secId === 'volunteering' && resume.volunteering.length > 0) {
        drawHeading(labels.volunteering);
        for (const vol of resume.volunteering) {
          if (!vol.role.trim() && !vol.organization.trim()) continue;
          const range = [vol.startDate, vol.endDate].filter(Boolean).join(' – ');
          drawWrapped(vol.role || vol.organization, `700 19px ${fontFamily}`, titleColor, 26);
          const sub = [vol.organization, range].filter(Boolean).join(' · ');
          if (sub) drawWrapped(sub, `500 17px ${fontFamily}`, mutedColor, 24);
          if (vol.description.trim()) drawWrapped(vol.description.trim(), `400 18px ${fontFamily}`, bodyColor, 25);
          cursor.y += Math.round(10 * densityScale);
        }
        cursor.y += Math.round(10 * densityScale);
      } else if (secId === 'publications' && resume.publications.length > 0) {
        drawHeading(labels.publications);
        for (const pub of resume.publications) {
          if (!pub.title.trim()) continue;
          drawWrapped(pub.title.trim(), `700 18.5px ${fontFamily}`, titleColor, 26);
          const sub = [pub.publisher.trim(), pub.date.trim(), pub.url.trim()].filter(Boolean).join(' · ');
          if (sub) drawWrapped(sub, `500 17px ${fontFamily}`, mutedColor, 24);
          cursor.y += Math.round(8 * densityScale);
        }
        cursor.y += Math.round(10 * densityScale);
      } else if (secId === 'references' && resume.references.length > 0) {
        drawHeading(labels.references);
        for (const ref of resume.references) {
          if (!ref.name.trim()) continue;
          drawWrapped(ref.name.trim(), `700 18.5px ${fontFamily}`, titleColor, 26);
          const sub = [ref.role.trim(), ref.contact.trim()].filter(Boolean).join(' · ');
          if (sub) drawWrapped(sub, `500 17px ${fontFamily}`, mutedColor, 24);
          cursor.y += Math.round(8 * densityScale);
        }
        cursor.y += Math.round(10 * densityScale);
      } else if (secId === 'interests' && resume.interests.length > 0) {
        drawHeading(labels.interests);
        drawWrapped(resume.interests.filter(Boolean).join(' · '), `400 18px ${fontFamily}`, bodyColor, 26);
        cursor.y += Math.round(14 * densityScale);
      } else if (
        secId === 'custom' &&
        (resume.customSectionTitle.trim() || resume.customSectionBody.trim())
      ) {
        drawHeading(resume.customSectionTitle.trim() || labels.custom);
        if (resume.customSectionBody.trim()) {
          drawWrapped(resume.customSectionBody.trim(), `400 18px ${fontFamily}`, bodyColor, 26);
        }
        cursor.y += Math.round(14 * densityScale);
      }
    }

    if (withSignatureAtEnd && resume.signatureEnabled && resume.signatureNote.trim()) {
      ensureSpace(56);
      cursor.y += 12;
      const c = currentCtx();
      c.strokeStyle = '#CBD5E1';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(xStart, cursor.y);
      c.lineTo(xStart + colW, cursor.y);
      c.stroke();
      cursor.y += 14;
      drawWrapped(resume.signatureNote.trim(), `italic 17px ${fontFamily}`, mutedColor, 24);
    }
  };

  if (resume.columnMode === '1-col') {
    drawColumnSections(
      [...resume.mainColumn, ...resume.sideColumn],
      padX,
      A4_PX_W - padX * 2,
      bodyStartY,
      false,
      true,
      true
    );
  } else {
    const sidePad = 42;
    const sideStartY = isFullColorSidebar ? (photo ? 235 : 64) : bodyStartY;
    drawColumnSections(
      resume.sideColumn,
      sideX + sidePad,
      sideW - sidePad * 2,
      sideStartY,
      isFullColorSidebar,
      true,
      false
    );

    const mainX = sideOnLeft !== isRtl ? sideW + 46 : padX;
    const mainW = A4_PX_W - sideW - padX - 46;
    drawColumnSections(resume.mainColumn, mainX, mainW, bodyStartY, false, true, true);
  }

  if (resume.coverLetterEnabled) {
    const clCanvas = createFreshCanvasPage();
    cvPages.push(clCanvas);
    const c = clCanvas.getContext('2d')!;
    c.fillStyle = accent;
    c.fillRect(0, 0, A4_PX_W, 14);
    c.direction = isRtl ? 'rtl' : 'ltr';
    c.textBaseline = 'top';
    c.textAlign = isRtl ? 'right' : 'left';
    const xOrigin = isRtl ? A4_PX_W - padX : padX;
    const maxW = A4_PX_W - padX * 2;
    let cy = 68;

    c.fillStyle = '#0F172A';
    c.font = `700 40px ${fontFamily}`;
    c.fillText(fullName, xOrigin, cy);
    cy += 52;

    if (resume.jobTitle.trim()) {
      c.fillStyle = accent;
      c.font = `600 22px ${fontFamily}`;
      c.fillText(resume.jobTitle.trim(), xOrigin, cy);
      cy += 36;
    }

    if (contacts.length > 0) {
      c.fillStyle = '#64748B';
      c.font = `500 17px ${fontFamily}`;
      c.fillText(contacts.join('   •   '), xOrigin, cy);
      cy += 38;
    }

    c.strokeStyle = '#E2E8F0';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(padX, cy);
    c.lineTo(A4_PX_W - padX, cy);
    c.stroke();
    cy += 44;

    const writeClBlock = (text: string, font: string, color: string, lineH: number, gapAfter = 18) => {
      if (!text.trim()) return;
      c.font = font;
      c.fillStyle = color;
      const lines = wrapCanvasText(c, text, maxW);
      for (const line of lines) {
        if (cy > A4_PX_H - 96) break;
        if (line) c.fillText(line, xOrigin, cy);
        cy += line ? lineH : Math.round(lineH * 0.6);
      }
      cy += gapAfter;
    };

    if (resume.coverLetter.date) {
      writeClBlock(resume.coverLetter.date, `500 18px ${fontFamily}`, '#64748B', 26, 16);
    }
    const target = [resume.coverLetter.recipientName, resume.coverLetter.companyName]
      .filter(Boolean)
      .join(' — ');
    if (target) {
      writeClBlock(target, `700 20px ${fontFamily}`, '#0F172A', 28, 22);
    }
    if (resume.coverLetter.subject) {
      writeClBlock(resume.coverLetter.subject, `700 24px ${fontFamily}`, accent, 32, 26);
    }
    if (resume.coverLetter.opening) {
      writeClBlock(resume.coverLetter.opening, `500 20px ${fontFamily}`, '#1E293B', 30, 18);
    }
    if (resume.coverLetter.body) {
      writeClBlock(resume.coverLetter.body, `400 20px ${fontFamily}`, '#334155', 32, 28);
    }
    if (resume.coverLetter.closing) {
      writeClBlock(resume.coverLetter.closing, `500 20px ${fontFamily}`, '#1E293B', 30, 8);
      writeClBlock(fullName, `700 22px ${fontFamily}`, accent, 32, 0);
    }
  }

  // Stamp footer page numbers if enabled
  if (resume.showPageNumbers) {
    const total = cvPages.length;
    cvPages.forEach((canvas, idx) => {
      const c = canvas.getContext('2d')!;
      c.direction = isRtl ? 'rtl' : 'ltr';
      c.textBaseline = 'bottom';
      c.fillStyle = '#94A3B8';
      c.font = `600 16px ${fontFamily}`;
      c.textAlign = isRtl ? 'left' : 'right';
      const label = `${labels.pageWord} ${idx + 1} / ${total}`;
      c.fillText(label, isRtl ? padX : A4_PX_W - padX, A4_PX_H - 36);
    });
  }

  return cvPages;
}

export async function exportResumeToImages(
  resume: ResumeDocument,
  format: 'png' | 'jpg'
): Promise<{ pageCount: number }> {
  const canvases = await renderResumeCanvases(resume);
  const slug = sanitizeFileSlug(resume);
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const ext = format === 'png' ? 'png' : 'jpg';

  for (let idx = 0; idx < canvases.length; idx++) {
    const canvas = canvases[idx];
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('CANVAS_EXPORT_FAILED'))),
        mime,
        format === 'jpg' ? 0.94 : undefined
      );
    });
    const suffix = canvases.length > 1 ? `-page-${idx + 1}` : '';
    triggerBlobDownload(blob, `${slug}${suffix}.${ext}`);
    if (idx < canvases.length - 1) {
      await new Promise((r) => window.setTimeout(r, 220));
    }
  }

  return { pageCount: canvases.length };
}

// ============================================================================
// PDF EXPORT (Electron printToPDF / Arabic Print / Vector jsPDF)
// ============================================================================

export async function exportResumeToPdf(
  resume: ResumeDocument
): Promise<{ method: 'electron' | 'jspdf' | 'print'; canceled?: boolean }> {
  const filename = `${sanitizeFileSlug(resume)}.pdf`;
  const bridge = getDesktopBridge();

  if (bridge) {
    const result = await bridge.printToPdf(filename);
    return { method: 'electron', canceled: result.canceled };
  }

  const combinedText = [
    resume.firstName,
    resume.lastName,
    resume.jobTitle,
    resume.summary,
    ...resume.experiences.map((e) => `${e.role} ${e.company} ${e.description}`),
    ...resume.education.map((e) => `${e.degree} ${e.school}`),
    ...resume.projects.map((p) => `${p.name} ${p.description}`),
    ...resume.awards.map((a) => `${a.title} ${a.issuer}`),
    ...resume.volunteering.map((v) => `${v.role} ${v.organization}`),
    ...resume.publications.map((p) => `${p.title} ${p.publisher}`),
    ...resume.references.map((r) => `${r.name} ${r.role}`),
  ].join(' ');

  if (resume.documentLanguage === 'ar' || hasArabicScript(combinedText)) {
    window.print();
    return { method: 'print' };
  }

  const labels = getResumeSectionLabels(resume.documentLanguage);
  const accent = normalizeHex(resume.accentColor);
  const [ar, ag, ab] = hexToRgb(accent);
  const [tr, tg, tb] = hexToRgb(mixHex(accent, 0.91));
  const fullName = `${resume.firstName} ${resume.lastName}`.trim() || labels.unnamed;
  const compact = Boolean(resume.compactDensity);
  const scale = compact ? 0.88 : 1;
  const pdfFont =
    resume.fontStyle === 'serif'
      ? 'times'
      : resume.fontStyle === 'mono'
        ? 'courier'
        : 'helvetica';

  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const padX = 14;
  const darkBandHeader =
    resume.templateId === 'berlin' ||
    resume.templateId === 'executive' ||
    resume.templateId === 'atelier' ||
    resume.templateId === 'nexus';
  const isFullColorSidebar = resume.templateId === 'paris';
  const isAts = resume.templateId === 'ats-classic' || resume.templateId === 'ats-modern';
  const isHorizon = resume.templateId === 'horizon';
  const photo =
    resume.showPhoto && resume.photoUrl && !isAts ? await resolvePhotoData(resume.photoUrl) : null;

  const headerH = isHorizon ? 34 : 38;
  const sideW = 63;
  const sideOnLeft =
    resume.templateId === 'berlin' ||
    resume.templateId === 'paris' ||
    resume.templateId === 'executive';
  const sideX = sideOnLeft ? 0 : pageW - sideW;

  const paintPageDecorPdf = (startYPos: number) => {
    if (resume.columnMode !== '2-col') return;
    if (isFullColorSidebar) {
      doc.setFillColor(ar, ag, ab);
      doc.rect(sideX, 0, sideW, pageH, 'F');
    } else if (
      resume.templateId === 'berlin' ||
      resume.templateId === 'executive' ||
      resume.templateId === 'nexus'
    ) {
      doc.setFillColor(tr, tg, tb);
      doc.rect(sideX, startYPos, sideW, pageH - startYPos, 'F');
    } else {
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.35);
      const divX = sideOnLeft ? sideW : pageW - sideW;
      doc.line(divX, startYPos + 4, divX, pageH - 16);
    }
  };

  if (
    resume.templateId === 'forma' ||
    resume.templateId === 'nordic' ||
    resume.templateId === 'ats-modern' ||
    isHorizon
  ) {
    doc.setFillColor(ar, ag, ab);
    doc.rect(0, 0, pageW, 2.5, 'F');
  }
  if (darkBandHeader) {
    doc.setFillColor(ar, ag, ab);
    doc.rect(0, 0, pageW, headerH, 'F');
  }
  paintPageDecorPdf(darkBandHeader ? headerH : 39);

  if (photo) {
    const px = isFullColorSidebar ? sideX + (sideW - 24) / 2 : padX;
    const py = isFullColorSidebar ? 10 : darkBandHeader ? 7 : 9;
    doc.addImage(photo.dataUrl, 'JPEG', px, py, 24, 24);
  }

  const headerTextX = isFullColorSidebar
    ? sideW + 9
    : resume.templateId === 'atelier'
      ? pageW / 2
      : padX + (photo ? 28 : 0);

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(20);
  doc.setTextColor(darkBandHeader ? 255 : 15, darkBandHeader ? 255 : 23, darkBandHeader ? 255 : 42);
  doc.text(fullName, headerTextX, darkBandHeader ? 13 : 15, {
    align: resume.templateId === 'atelier' ? 'center' : 'left',
  });

  if (resume.jobTitle.trim()) {
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(darkBandHeader ? 226 : ar, darkBandHeader ? 232 : ag, darkBandHeader ? 240 : ab);
    doc.text(resume.jobTitle.trim(), headerTextX, darkBandHeader ? 20 : 21.5, {
      align: resume.templateId === 'atelier' ? 'center' : 'left',
    });
  }

  if (resume.availabilityEnabled && resume.availabilityText.trim()) {
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(8);
    doc.setTextColor(darkBandHeader ? 191 : ar, darkBandHeader ? 219 : ag, darkBandHeader ? 254 : ab);
    doc.text(resume.availabilityText.trim(), headerTextX, darkBandHeader ? 25.5 : 26.5, {
      align: resume.templateId === 'atelier' ? 'center' : 'left',
    });
  }

  const contacts = getContactParts(resume);
  if (contacts.length > 0 && !isFullColorSidebar) {
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(darkBandHeader ? 203 : 71, darkBandHeader ? 213 : 85, darkBandHeader ? 225 : 105);
    const contactStr = contacts.join('   •   ');
    const cLines = doc.splitTextToSize(contactStr, pageW - headerTextX - padX);
    doc.text(cLines.slice(0, 2), headerTextX, darkBandHeader ? 31 : 31.5, {
      align: resume.templateId === 'atelier' ? 'center' : 'left',
    });
  }

  if (!darkBandHeader && !isFullColorSidebar) {
    doc.setDrawColor(isAts ? ar : 226, isAts ? ag : 232, isAts ? ab : 240);
    doc.setLineWidth(isAts ? 0.5 : 0.35);
    doc.line(padX, 39, pageW - padX, 39);
  }

  let bodyStartY = darkBandHeader ? headerH + 7 : 44.5;
  if (isFullColorSidebar) bodyStartY = 36;

  let highestResumePage = 1;

  const renderColumnPdf = (
    sections: ResumeSectionId[],
    x: number,
    w: number,
    startY: number,
    darkBg: boolean,
    withSignatureAtEnd = false
  ) => {
    let pageNum = 1;
    doc.setPage(pageNum);
    let y = startY;
    const maxY = pageH - 18;

    const ensureY = (needed: number) => {
      if (y + needed <= maxY) return;
      pageNum += 1;
      if (pageNum > highestResumePage) {
        doc.addPage();
        highestResumePage = pageNum;
        doc.setPage(pageNum);
        doc.setFillColor(ar, ag, ab);
        doc.rect(0, 0, pageW, 2, 'F');
        paintPageDecorPdf(18);
        doc.setFont(pdfFont, 'bold');
        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        doc.text(fullName, padX, 11);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.3);
        doc.line(padX, 14, pageW - padX, 14);
      } else {
        doc.setPage(pageNum);
      }
      y = 21;
    };

    const drawHead = (label: string) => {
      ensureY(12);
      doc.setFont(pdfFont, 'bold');
      doc.setFontSize(9.2 * scale + 0.5);
      if (darkBg) {
        doc.setTextColor(255, 255, 255);
      } else if (isAts) {
        doc.setTextColor(15, 23, 42);
      } else {
        doc.setTextColor(ar, ag, ab);
      }
      doc.text(label.toUpperCase(), x, y);
      y += 2;
      if (darkBg) {
        doc.setDrawColor(255, 255, 255);
      } else {
        doc.setDrawColor(ar, ag, ab);
      }
      doc.setLineWidth(0.35);
      doc.line(x, y, x + w, y);
      y += 4.5 * scale;
    };

    const drawLines = (
      text: string,
      size: number,
      style: 'normal' | 'bold' | 'italic',
      rgb: [number, number, number],
      lineH: number
    ) => {
      const scaledLH = lineH * scale;
      doc.setFont(pdfFont, style);
      doc.setFontSize(size);
      const lines = doc.splitTextToSize(text, w) as string[];
      for (const line of lines) {
        ensureY(scaledLH + 1);
        doc.setFont(pdfFont, style);
        doc.setFontSize(size);
        doc.setTextColor(rgb[0], rgb[1], rgb[2]);
        doc.text(line, x, y);
        y += scaledLH;
      }
    };

    const titleRgb: [number, number, number] = darkBg ? [255, 255, 255] : [15, 23, 42];
    const bodyRgb: [number, number, number] = darkBg ? [226, 232, 240] : [51, 65, 85];
    const mutedRgb: [number, number, number] = darkBg ? [203, 213, 225] : [100, 116, 139];

    if (darkBg && contacts.length > 0) {
      drawHead(labels.contact);
      for (const cPart of contacts) {
        drawLines(cPart, 8.2, 'normal', bodyRgb, 4);
      }
      y += 3.5 * scale;
    }

    for (const secId of sections) {
      if (secId === 'summary' && resume.summary.trim()) {
        drawHead(labels.summary);
        drawLines(resume.summary.trim(), 9, 'normal', bodyRgb, 4.3);
        y += 4 * scale;
      } else if (secId === 'experience' && resume.experiences.length > 0) {
        drawHead(labels.experience);
        for (const exp of resume.experiences) {
          ensureY(15);
          drawLines(exp.role || labels.roleFallback, 9.5, 'bold', titleRgb, 4.3);
          const range = [exp.startDate, exp.current ? labels.present : exp.endDate]
            .filter(Boolean)
            .join(' – ');
          const sub = [exp.company, exp.location, range].filter(Boolean).join(' · ');
          if (sub) drawLines(sub, 8, 'normal', mutedRgb, 3.8);
          if (exp.description.trim()) {
            drawLines(exp.description.trim(), 8.6, 'normal', bodyRgb, 4.1);
          }
          y += 2.6 * scale;
        }
        y += 2 * scale;
      } else if (secId === 'projects' && resume.projects.length > 0) {
        drawHead(labels.projects);
        for (const prj of resume.projects) {
          ensureY(13);
          drawLines(prj.name || labels.projectFallback, 9.3, 'bold', titleRgb, 4.2);
          const sub = [prj.role, prj.date, prj.url].filter(Boolean).join(' · ');
          if (sub) drawLines(sub, 8, 'normal', mutedRgb, 3.8);
          if (prj.description.trim()) drawLines(prj.description.trim(), 8.5, 'normal', bodyRgb, 4);
          y += 2.4 * scale;
        }
        y += 2 * scale;
      } else if (secId === 'education' && resume.education.length > 0) {
        drawHead(labels.education);
        for (const edu of resume.education) {
          ensureY(12);
          drawLines(edu.degree || labels.degreeFallback, 9.3, 'bold', titleRgb, 4.2);
          const range = [edu.startDate, edu.endDate].filter(Boolean).join(' – ');
          const sub = [edu.school, edu.location, range].filter(Boolean).join(' · ');
          if (sub) drawLines(sub, 8, 'normal', mutedRgb, 3.8);
          if (edu.details.trim()) drawLines(edu.details.trim(), 8.4, 'normal', bodyRgb, 4);
          y += 2.4 * scale;
        }
        y += 2 * scale;
      } else if (secId === 'skills' && resume.skills.length > 0) {
        drawHead(labels.skills);
        for (const sk of resume.skills) {
          if (!sk.name.trim()) continue;
          const line = sk.level.trim() ? `• ${sk.name.trim()} (${sk.level.trim()})` : `• ${sk.name.trim()}`;
          drawLines(line, 8.6, 'normal', bodyRgb, 4.1);
        }
        y += 3.2 * scale;
      } else if (secId === 'languages' && resume.languages.length > 0) {
        drawHead(labels.languages);
        for (const lg of resume.languages) {
          if (!lg.name.trim()) continue;
          const line = lg.level.trim() ? `• ${lg.name.trim()} — ${lg.level.trim()}` : `• ${lg.name.trim()}`;
          drawLines(line, 8.6, 'normal', bodyRgb, 4.1);
        }
        y += 3.2 * scale;
      } else if (secId === 'certifications' && resume.certifications.length > 0) {
        drawHead(labels.certifications);
        for (const cert of resume.certifications) {
          if (!cert.name.trim()) continue;
          const line = [cert.name.trim(), cert.issuer.trim(), cert.date.trim()]
            .filter(Boolean)
            .join(' · ');
          drawLines(`• ${line}`, 8.6, 'normal', bodyRgb, 4.1);
        }
        y += 3.2 * scale;
      } else if (secId === 'awards' && resume.awards.length > 0) {
        drawHead(labels.awards);
        for (const aw of resume.awards) {
          if (!aw.title.trim()) continue;
          drawLines(aw.title.trim(), 8.9, 'bold', titleRgb, 4);
          const sub = [aw.issuer.trim(), aw.date.trim()].filter(Boolean).join(' · ');
          if (sub) drawLines(sub, 8, 'normal', mutedRgb, 3.8);
          if (aw.details.trim()) drawLines(aw.details.trim(), 8.3, 'normal', bodyRgb, 3.9);
          y += 1.8 * scale;
        }
        y += 2 * scale;
      } else if (secId === 'volunteering' && resume.volunteering.length > 0) {
        drawHead(labels.volunteering);
        for (const vol of resume.volunteering) {
          if (!vol.role.trim() && !vol.organization.trim()) continue;
          const range = [vol.startDate, vol.endDate].filter(Boolean).join(' – ');
          drawLines(vol.role || vol.organization, 9, 'bold', titleRgb, 4);
          const sub = [vol.organization, range].filter(Boolean).join(' · ');
          if (sub) drawLines(sub, 8, 'normal', mutedRgb, 3.8);
          if (vol.description.trim()) drawLines(vol.description.trim(), 8.4, 'normal', bodyRgb, 4);
          y += 2 * scale;
        }
        y += 2 * scale;
      } else if (secId === 'publications' && resume.publications.length > 0) {
        drawHead(labels.publications);
        for (const pub of resume.publications) {
          if (!pub.title.trim()) continue;
          drawLines(pub.title.trim(), 8.9, 'bold', titleRgb, 4);
          const sub = [pub.publisher.trim(), pub.date.trim(), pub.url.trim()].filter(Boolean).join(' · ');
          if (sub) drawLines(sub, 8, 'normal', mutedRgb, 3.8);
          y += 1.8 * scale;
        }
        y += 2 * scale;
      } else if (secId === 'references' && resume.references.length > 0) {
        drawHead(labels.references);
        for (const ref of resume.references) {
          if (!ref.name.trim()) continue;
          drawLines(ref.name.trim(), 8.9, 'bold', titleRgb, 4);
          const sub = [ref.role.trim(), ref.contact.trim()].filter(Boolean).join(' · ');
          if (sub) drawLines(sub, 8, 'normal', mutedRgb, 3.8);
          y += 1.8 * scale;
        }
        y += 2 * scale;
      } else if (secId === 'interests' && resume.interests.length > 0) {
        drawHead(labels.interests);
        drawLines(resume.interests.filter(Boolean).join(' · '), 8.6, 'normal', bodyRgb, 4.1);
        y += 3.2 * scale;
      } else if (
        secId === 'custom' &&
        (resume.customSectionTitle.trim() || resume.customSectionBody.trim())
      ) {
        drawHead(resume.customSectionTitle.trim() || labels.custom);
        if (resume.customSectionBody.trim()) {
          drawLines(resume.customSectionBody.trim(), 8.6, 'normal', bodyRgb, 4.1);
        }
        y += 3.2 * scale;
      }
    }

    if (withSignatureAtEnd && resume.signatureEnabled && resume.signatureNote.trim()) {
      ensureY(10);
      y += 3;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.line(x, y, x + w, y);
      y += 4;
      drawLines(resume.signatureNote.trim(), 8.2, 'italic', mutedRgb, 3.9);
    }
  };

  if (resume.columnMode === '1-col') {
    renderColumnPdf(
      [...resume.mainColumn, ...resume.sideColumn],
      padX,
      pageW - padX * 2,
      bodyStartY,
      false,
      true
    );
  } else {
    renderColumnPdf(
      resume.sideColumn,
      sideX + 7,
      sideW - 14,
      isFullColorSidebar ? (photo ? 40 : 12) : bodyStartY,
      isFullColorSidebar,
      false
    );
    const mainX = sideOnLeft ? sideW + 8 : padX;
    const mainW = pageW - sideW - padX - 8;
    renderColumnPdf(resume.mainColumn, mainX, mainW, bodyStartY, false, true);
  }

  doc.setPage(highestResumePage);

  if (resume.coverLetterEnabled) {
    doc.addPage();
    doc.setFillColor(ar, ag, ab);
    doc.rect(0, 0, pageW, 2.5, 'F');

    let cy = 18;
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
    doc.text(fullName, padX, cy);
    cy += 6.5;

    if (resume.jobTitle.trim()) {
      doc.setFont(pdfFont, 'bold');
      doc.setFontSize(10);
      doc.setTextColor(ar, ag, ab);
      doc.text(resume.jobTitle.trim(), padX, cy);
      cy += 5.5;
    }

    if (contacts.length > 0) {
      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(contacts.join('   •   '), padX, cy);
      cy += 6;
    }

    doc.setDrawColor(226, 232, 240);
    doc.line(padX, cy, pageW - padX, cy);
    cy += 10;

    const writeCl = (
      txt: string,
      size: number,
      style: 'normal' | 'bold',
      rgb: [number, number, number],
      gap: number
    ) => {
      if (!txt.trim()) return;
      doc.setFont(pdfFont, style);
      doc.setFontSize(size);
      doc.setTextColor(rgb[0], rgb[1], rgb[2]);
      const lines = doc.splitTextToSize(txt, pageW - padX * 2) as string[];
      for (const l of lines) {
        if (cy > pageH - 18) {
          doc.addPage();
          cy = 18;
        }
        doc.text(l, padX, cy);
        cy += 5;
      }
      cy += gap;
    };

    if (resume.coverLetter.date) writeCl(resume.coverLetter.date, 9, 'normal', [100, 116, 139], 4);
    const target = [resume.coverLetter.recipientName, resume.coverLetter.companyName]
      .filter(Boolean)
      .join(' — ');
    if (target) writeCl(target, 10, 'bold', [15, 23, 42], 5);
    if (resume.coverLetter.subject) writeCl(resume.coverLetter.subject, 11.5, 'bold', [ar, ag, ab], 6);
    if (resume.coverLetter.opening) writeCl(resume.coverLetter.opening, 10, 'normal', [30, 41, 59], 4);
    if (resume.coverLetter.body) writeCl(resume.coverLetter.body, 10, 'normal', [51, 65, 85], 6);
    if (resume.coverLetter.closing) {
      writeCl(resume.coverLetter.closing, 10, 'normal', [30, 41, 59], 2);
      writeCl(fullName, 11, 'bold', [ar, ag, ab], 0);
    }
  }

  if (resume.showPageNumbers) {
    const total = doc.getNumberOfPages();
    for (let p = 1; p <= total; p++) {
      doc.setPage(p);
      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(`${labels.pageWord} ${p} / ${total}`, pageW - padX, pageH - 8, { align: 'right' });
    }
  }

  doc.save(filename);
  return { method: 'jspdf' };
}
