import { getUtf8ByteLength, isSafePersistedLogoUrl, validateHttpsUrl } from './documentMedia';
import { generateId } from './quoteUtils';
import {
  RESUME_TEMPLATES,
  type ResumeDocument,
  type ResumeTemplateId,
} from './resumeTypes';
import type { LanguageCode } from './types';

const STORAGE_KEY_PREFIX = 'fikralab.resumes.v1.';
const AUTOSAVE_NOTICE_HIDDEN_PREFIX = 'fikralab.resume.hideAutosaveNotice.v1.';
const MAX_LOCAL_RESUMES = 40;

const PHOTO_INPUT_MAX_BYTES = 15 * 1024 * 1024;
const PHOTO_DATA_MAX_BYTES = 180 * 1024;

type ResumeVaultMirror = (uid: string, resumes: ResumeDocument[]) => void;
let resumeVaultMirror: ResumeVaultMirror | null = null;

export function setResumeVaultMirror(mirror: ResumeVaultMirror | null): void {
  resumeVaultMirror = mirror;
}

export function isResumeAutosaveNoticeHidden(uid: string): boolean {
  if (!uid || typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(`${AUTOSAVE_NOTICE_HIDDEN_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

export function setResumeAutosaveNoticeHidden(uid: string, hidden: boolean): void {
  if (!uid || typeof localStorage === 'undefined') return;
  try {
    if (hidden) {
      localStorage.setItem(`${AUTOSAVE_NOTICE_HIDDEN_PREFIX}${uid}`, '1');
    } else {
      localStorage.removeItem(`${AUTOSAVE_NOTICE_HIDDEN_PREFIX}${uid}`);
    }
  } catch {
    // ignore storage write errors
  }
}

interface LocaleResumeSeed {
  untitled: string;
  jobTitle: string;
  summary: string;
  expRole: string;
  expCompany: string;
  expLocation: string;
  expDesc: string;
  eduDegree: string;
  eduSchool: string;
  eduLocation: string;
  eduDetails: string;
  projectName: string;
  projectRole: string;
  projectDesc: string;
  skills: string[];
  languages: { name: string; level: string }[];
  availabilityDefault: string;
  signatureDefault: string;
  coverSubject: string;
  coverOpening: string;
  coverBody: string;
  coverClosing: string;
}

const RESUME_SEEDS: Record<LanguageCode, LocaleResumeSeed> = {
  en: {
    untitled: 'Untitled Resume',
    jobTitle: 'Product & Operations Specialist',
    summary:
      'Results-driven professional with a track record of delivering clean workflows, cross-functional execution, and measurable client outcomes.',
    expRole: 'Operations Lead',
    expCompany: 'Atlas Studio',
    expLocation: 'Casablanca',
    expDesc:
      '• Led end-to-end delivery for 18+ commercial projects on schedule.\n• Standardized client quoting and reporting, reducing turnaround time by 35%.\n• Coordinated multi-disciplinary teams across design, product, and finance.',
    eduDegree: 'Bachelor in Business & Technology',
    eduSchool: 'University of Management',
    eduLocation: 'Rabat',
    eduDetails: 'Graduated with honors · Focus on digital operations',
    projectName: 'Billing & Operations Portal',
    projectRole: 'Product Lead',
    projectDesc: 'Designed automated multi-currency quoting & invoicing pipeline cutting cycle time by 40%.',
    skills: ['Project Management', 'Client Relations', 'Financial Modeling', 'Process Optimization'],
    languages: [
      { name: 'English', level: 'Fluent' },
      { name: 'French', level: 'Professional' },
    ],
    availabilityDefault: 'Available immediately · Open to hybrid/remote',
    signatureDefault: 'References available upon request',
    coverSubject: 'Application for Open Role',
    coverOpening: 'Dear Hiring Manager,',
    coverBody:
      'I am writing to express my strong interest in joining your team. Over the past several years, I have combined structured operational execution with clear client communication to deliver consistent results.\n\nI would welcome the opportunity to discuss how my experience can contribute directly to your upcoming goals.',
    coverClosing: 'Sincerely,',
  },
  fr: {
    untitled: 'CV sans titre',
    jobTitle: 'Chef de Projet & Opérations',
    summary:
      'Professionnel rigoureux orienté résultats, spécialisé dans la coordination de projets, la relation client et l’optimisation des processus métier.',
    expRole: 'Responsable Opérations',
    expCompany: 'Atlas Studio',
    expLocation: 'Casablanca',
    expDesc:
      '• Piloté la livraison complète de plus de 18 projets clients dans le respect des délais.\n• Standardisé les devis et le suivi financier, réduisant les délais de traitement de 35 %.\n• Coordonné des équipes transverses entre produit, design et facturation.',
    eduDegree: 'Licence en Management & Systèmes d’Information',
    eduSchool: 'Université Hassan II',
    eduLocation: 'Casablanca',
    eduDetails: 'Mention Bien · Spécialisation gestion de projet',
    projectName: 'Portail Devis & Opérations',
    projectRole: 'Chef de Projet',
    projectDesc: 'Conception d’un flux automatisé devis-facture multi-devises réduisant les délais de 40 %.',
    skills: ['Gestion de projet', 'Relation client', 'Analyse financière', 'Optimisation métier'],
    languages: [
      { name: 'Français', level: 'Courant' },
      { name: 'Anglais', level: 'Professionnel' },
    ],
    availabilityDefault: 'Disponible immédiatement · Mobilité nationale',
    signatureDefault: 'Références disponibles sur demande',
    coverSubject: 'Candidature au poste proposé',
    coverOpening: 'Madame, Monsieur,',
    coverBody:
      'Je vous soumets ma candidature afin de rejoindre votre équipe. Mon parcours m’a permis de conjuguer pilotage opérationnel structuré et accompagnement client exigeant.\n\nJe serais ravi d’échanger avec vous sur la manière dont mes compétences peuvent soutenir vos projets.',
    coverClosing: 'Cordialement,',
  },
  es: {
    untitled: 'Currículum sin título',
    jobTitle: 'Especialista de Operaciones y Producto',
    summary:
      'Profesional orientado a resultados con sólida experiencia en coordinación de proyectos, atención al cliente y mejora continua de procesos.',
    expRole: 'Responsable de Operaciones',
    expCompany: 'Atlas Studio',
    expLocation: 'Madrid',
    expDesc:
      '• Lideró la entrega integral de más de 18 proyectos comerciales cumpliendo plazos.\n• Estandarizó presupuestos e informes, reduciendo los tiempos de respuesta en un 35 %.\n• Coordinó equipos multidisciplinares de diseño, producto y finanzas.',
    eduDegree: 'Grado en Administración y Tecnología',
    eduSchool: 'Universidad Complutense',
    eduLocation: 'Madrid',
    eduDetails: 'Mención destacada · Enfoque en operaciones digitales',
    projectName: 'Portal de Presupuestos y Operaciones',
    projectRole: 'Líder de Producto',
    projectDesc: 'Implementación de flujo automatizado multidivisa reduciendo tiempos un 40 %.',
    skills: ['Gestión de proyectos', 'Atención al cliente', 'Análisis financiero', 'Optimización'],
    languages: [
      { name: 'Español', level: 'Nativo' },
      { name: 'Inglés', level: 'Profesional' },
    ],
    availabilityDefault: 'Disponibilidad inmediata · Híbrido o remoto',
    signatureDefault: 'Referencias disponibles bajo petición',
    coverSubject: 'Candidatura al puesto',
    coverOpening: 'Estimado/a responsable de selección,',
    coverBody:
      'Me pongo en contacto con usted para presentar mi candidatura. A lo largo de mi trayectoria he combinado ejecución operativa estructurada con comunicación clara orientada al cliente.\n\nEstaré encantado de conversar sobre cómo puedo aportar valor a su equipo.',
    coverClosing: 'Atentamente,',
  },
  ar: {
    untitled: 'سيرة ذاتية بدون عنوان',
    jobTitle: 'أخصائي العمليات وإدارة المشاريع',
    summary:
      'متخصص في إدارة المشاريع وتنسيق العمليات التجارية بخبرة عملية في تحسين الأداء وتقديم نتائج دقيقة للعملاء.',
    expRole: 'قائد العمليات',
    expCompany: 'أطلس ستوديو',
    expLocation: 'الدار البيضاء',
    expDesc:
      '• قيادة تنفيذ أكثر من 18 مشروعاً تجارياً وفق الجدول الزمني المحدد.\n• توحيد إجراءات عروض الأسعار والفوترة مما قلل وقت الإنجاز بنسبة 35%.\n• تنسيق العمل بين فرق التصميم والمنتج والمالية.',
    eduDegree: 'إجازة في إدارة الأعمال والتقنية',
    eduSchool: 'جامعة الإدارة والتكنولوجيا',
    eduLocation: 'الرباط',
    eduDetails: 'تخرج بمرتبة الشرف · تخصص العمليات الرقمية',
    projectName: 'منصة العروض والفوترة',
    projectRole: 'مدير المنتج',
    projectDesc: 'تطوير مسار آلي لإعداد عروض الأسعار والفواتير متعددة العملات.',
    skills: ['إدارة المشاريع', 'علاقات العملاء', 'التحليل المالي', 'تطوير الإجراءات'],
    languages: [
      { name: 'العربية', level: 'اللغة الأم' },
      { name: 'الفرنسية', level: 'إتقان مهني' },
    ],
    availabilityDefault: 'متاح للعمل فوراً · حضوري أو عن بعد',
    signatureDefault: 'المراجع متاحة عند الطلب',
    coverSubject: 'طلب الترشح لوظيفة',
    coverOpening: 'السيدة / السيد مسؤول التوظيف المحترم،',
    coverBody:
      'يسعدني التقدم بطلبي للانضمام إلى فريقكم. خلال مسيرتي المهنية جمعت بين التخطيط الدقيق للعمليات والتواصل الفعال مع العملاء لتحقيق أهداف قابلة للقياس.\n\nأتطلع لمناقشة كيف يمكن لخبراتي دعم مشاريعكم القادمة.',
    coverClosing: 'مع خالص التقدير،',
  },
};

export function createResumeFromTemplate(params: {
  ownerId: string;
  templateId: ResumeTemplateId;
  language: LanguageCode;
  firstName?: string;
  lastName?: string;
  email?: string;
  accentColor?: string;
  showPhoto?: boolean;
  existingCount?: number;
}): ResumeDocument {
  const templateMeta =
    RESUME_TEMPLATES.find((tpl) => tpl.id === params.templateId) ?? RESUME_TEMPLATES[0];
  const seed = RESUME_SEEDS[params.language] ?? RESUME_SEEDS.en;
  const now = new Date().toISOString();
  const countSuffix =
    params.existingCount && params.existingCount > 0 ? ` (${params.existingCount + 1})` : '';

  const first = (params.firstName ?? '').trim();
  const last = (params.lastName ?? '').trim();
  const displayTitle = first || last ? `${first} ${last}`.trim() : `${seed.untitled}${countSuffix}`;

  return {
    id: generateId('cv'),
    ownerId: params.ownerId,
    title: displayTitle,
    templateId: templateMeta.id,
    accentColor: params.accentColor || templateMeta.defaultAccent,
    fontStyle: templateMeta.id === 'atelier' || templateMeta.id === 'ats-classic' ? 'serif' : 'sans',
    columnMode: templateMeta.defaultColumns,
    showPhoto:
      typeof params.showPhoto === 'boolean' ? params.showPhoto : templateMeta.recommendedWithPhoto,
    photoUrl: '',
    documentLanguage: params.language,
    firstName:
      first ||
      (params.language === 'fr'
        ? 'Prénom'
        : params.language === 'es'
          ? 'Nombre'
          : params.language === 'ar'
            ? 'الاسم'
            : 'Your'),
    lastName:
      last ||
      (params.language === 'fr'
        ? 'Nom'
        : params.language === 'es'
          ? 'Apellido'
          : params.language === 'ar'
            ? 'اللقب'
            : 'Name'),
    jobTitle: seed.jobTitle,
    email: params.email || 'contact@example.com',
    phone: '+212 6 00 00 00 00',
    location: seed.expLocation,
    website: '',
    linkedin: 'linkedin.com/in/profile',
    summary: seed.summary,
    experiences: [
      {
        id: generateId('exp'),
        role: seed.expRole,
        company: seed.expCompany,
        location: seed.expLocation,
        startDate: '2022-01',
        endDate: '',
        current: true,
        description: seed.expDesc,
      },
    ],
    education: [
      {
        id: generateId('edu'),
        degree: seed.eduDegree,
        school: seed.eduSchool,
        location: seed.eduLocation,
        startDate: '2018',
        endDate: '2021',
        details: seed.eduDetails,
      },
    ],
    projects: [
      {
        id: generateId('prj'),
        name: seed.projectName,
        role: seed.projectRole,
        date: '2024',
        url: '',
        description: seed.projectDesc,
      },
    ],
    skills: seed.skills.map((name) => ({
      id: generateId('sk'),
      name,
      level: '',
    })),
    languages: seed.languages.map((lang) => ({
      id: generateId('lg'),
      name: lang.name,
      level: lang.level,
    })),
    certifications: [],
    awards: [],
    volunteering: [],
    publications: [],
    references: [],
    interests: [],
    customSectionTitle: '',
    customSectionBody: '',
    mainColumn: ['summary', 'experience', 'projects', 'education'],
    sideColumn: ['skills', 'languages'],
    coverLetterEnabled: false,
    coverLetter: {
      recipientName: '',
      companyName: '',
      subject: seed.coverSubject,
      date: now.slice(0, 10),
      opening: seed.coverOpening,
      body: seed.coverBody,
      closing: seed.coverClosing,
    },
    showPageNumbers: true,
    availabilityEnabled: false,
    availabilityText: seed.availabilityDefault,
    compactDensity: false,
    signatureEnabled: false,
    signatureNote: seed.signatureDefault,
    createdAt: now,
    updatedAt: now,
  };
}

function sortResumesDesc(items: ResumeDocument[]): ResumeDocument[] {
  return [...items].sort((a, b) => {
    const ta = new Date(a.updatedAt || a.createdAt || 0).getTime();
    const tb = new Date(b.updatedAt || b.createdAt || 0).getTime();
    return tb - ta;
  });
}

function normalizeLoadedResume(raw: Partial<ResumeDocument> & { id: string }): ResumeDocument {
  const lang = raw.documentLanguage ?? 'en';
  const seed = RESUME_SEEDS[lang] ?? RESUME_SEEDS.en;
  const now = new Date().toISOString();
  return {
    id: raw.id,
    ownerId: raw.ownerId ?? '',
    title: raw.title ?? seed.untitled,
    templateId: raw.templateId ?? 'forma',
    accentColor: raw.accentColor ?? '#1D4ED8',
    fontStyle: raw.fontStyle ?? 'sans',
    columnMode: raw.columnMode ?? '2-col',
    showPhoto: Boolean(raw.showPhoto),
    photoUrl: raw.photoUrl ?? '',
    documentLanguage: lang,
    firstName: raw.firstName ?? '',
    lastName: raw.lastName ?? '',
    jobTitle: raw.jobTitle ?? '',
    email: raw.email ?? '',
    phone: raw.phone ?? '',
    location: raw.location ?? '',
    website: raw.website ?? '',
    linkedin: raw.linkedin ?? '',
    summary: raw.summary ?? '',
    experiences: Array.isArray(raw.experiences) ? raw.experiences : [],
    education: Array.isArray(raw.education) ? raw.education : [],
    projects: Array.isArray(raw.projects) ? raw.projects : [],
    skills: Array.isArray(raw.skills) ? raw.skills : [],
    languages: Array.isArray(raw.languages) ? raw.languages : [],
    certifications: Array.isArray(raw.certifications) ? raw.certifications : [],
    awards: Array.isArray(raw.awards) ? raw.awards : [],
    volunteering: Array.isArray(raw.volunteering) ? raw.volunteering : [],
    publications: Array.isArray(raw.publications) ? raw.publications : [],
    references: Array.isArray(raw.references) ? raw.references : [],
    interests: Array.isArray(raw.interests) ? raw.interests : [],
    customSectionTitle: raw.customSectionTitle ?? '',
    customSectionBody: raw.customSectionBody ?? '',
    mainColumn: Array.isArray(raw.mainColumn) ? raw.mainColumn : ['summary', 'experience', 'education'],
    sideColumn: Array.isArray(raw.sideColumn) ? raw.sideColumn : ['skills', 'languages'],
    coverLetterEnabled: Boolean(raw.coverLetterEnabled),
    coverLetter: raw.coverLetter ?? {
      recipientName: '',
      companyName: '',
      subject: seed.coverSubject,
      date: now.slice(0, 10),
      opening: seed.coverOpening,
      body: seed.coverBody,
      closing: seed.coverClosing,
    },
    showPageNumbers: raw.showPageNumbers ?? true,
    availabilityEnabled: Boolean(raw.availabilityEnabled),
    availabilityText: raw.availabilityText ?? seed.availabilityDefault,
    compactDensity: Boolean(raw.compactDensity),
    signatureEnabled: Boolean(raw.signatureEnabled),
    signatureNote: raw.signatureNote ?? seed.signatureDefault,
    createdAt: raw.createdAt ?? now,
    updatedAt: raw.updatedAt ?? now,
  };
}

function sanitizeResumeForStorage(doc: ResumeDocument): ResumeDocument {
  const rawPhoto = (doc.photoUrl ?? '').trim();
  const safePhoto =
    rawPhoto && !rawPhoto.startsWith('blob:') && isSafePersistedLogoUrl(rawPhoto)
      ? rawPhoto
      : validateHttpsUrl(rawPhoto, 2048) ?? '';

  return {
    ...doc,
    photoUrl: safePhoto,
    updatedAt: new Date().toISOString(),
  };
}

export function loadUserResumes(uid: string): ResumeDocument[] {
  if (!uid || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortResumesDesc(
      parsed.filter((item) => item && typeof item.id === 'string').map(normalizeLoadedResume)
    );
  } catch {
    return [];
  }
}

export function replaceUserResumesSilent(uid: string, resumes: ResumeDocument[]): ResumeDocument[] {
  if (!uid || typeof localStorage === 'undefined') return resumes;
  const normalized = sortResumesDesc(
    resumes.filter((item) => item && typeof item.id === 'string').map(normalizeLoadedResume)
  ).slice(0, MAX_LOCAL_RESUMES);
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${uid}`, JSON.stringify(normalized));
  } catch {
    // ignore quota errors
  }
  return normalized;
}

export function saveUserResumes(uid: string, resumes: ResumeDocument[]): ResumeDocument[] {
  if (!uid || typeof localStorage === 'undefined') return resumes;
  const cleaned = sortResumesDesc(resumes)
    .slice(0, MAX_LOCAL_RESUMES)
    .map((item) => sanitizeResumeForStorage(item));
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${uid}`, JSON.stringify(cleaned));
  } catch {
    // ignore quota errors
  }
  resumeVaultMirror?.(uid, cleaned);
  return cleaned;
}

export function upsertUserResume(uid: string, resume: ResumeDocument): ResumeDocument[] {
  const existing = loadUserResumes(uid);
  const sanitized = sanitizeResumeForStorage(resume);
  const next = existing.some((r) => r.id === sanitized.id)
    ? existing.map((r) => (r.id === sanitized.id ? sanitized : r))
    : [sanitized, ...existing];
  return saveUserResumes(uid, next);
}

export function deleteUserResume(uid: string, resumeId: string): ResumeDocument[] {
  const existing = loadUserResumes(uid);
  return saveUserResumes(
    uid,
    existing.filter((r) => r.id !== resumeId)
  );
}

export function duplicateUserResume(uid: string, source: ResumeDocument): {
  nextList: ResumeDocument[];
  copy: ResumeDocument;
} {
  const now = new Date().toISOString();
  const copy: ResumeDocument = {
    ...structuredClone(source),
    id: generateId('cv'),
    title: `${source.title} (Copy)`,
    createdAt: now,
    updatedAt: now,
  };
  const nextList = upsertUserResume(uid, copy);
  return { nextList, copy };
}

export async function compressResumePhotoToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name)) {
    throw new Error('INVALID_IMAGE_TYPE');
  }
  if (file.size > PHOTO_INPUT_MAX_BYTES) {
    throw new Error('PHOTO_TOO_LARGE');
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const el = new Image();
    el.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(el);
    };
    el.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('INVALID_IMAGE_TYPE'));
    };
    el.src = objectUrl;
  });

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) throw new Error('INVALID_IMAGE_TYPE');

  const size = Math.min(360, Math.max(srcW, srcH));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');

  const minSide = Math.min(srcW, srcH);
  const sx = Math.floor((srcW - minSide) / 2);
  const sy = Math.floor((srcH - minSide) / 2);

  let target = size;
  for (let step = 0; step < 5; step++) {
    canvas.width = target;
    canvas.height = target;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, target, target);
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, target, target);

    for (const quality of [0.86, 0.72, 0.56]) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (getUtf8ByteLength(dataUrl) <= PHOTO_DATA_MAX_BYTES) {
        return dataUrl;
      }
    }
    target = Math.max(96, Math.round(target * 0.72));
  }

  throw new Error('PHOTO_TOO_LARGE');
}
