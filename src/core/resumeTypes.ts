import type { LanguageCode } from './types';

export type ResumeTemplateId =
  | 'forma'
  | 'berlin'
  | 'paris'
  | 'executive'
  | 'atelier'
  | 'nordic'
  | 'ats-classic'
  | 'ats-modern'
  | 'nexus'
  | 'horizon';

export type ResumeColumnMode = '1-col' | '2-col';
export type ResumeFontStyle = 'sans' | 'serif' | 'mono';

export type ResumeSectionId =
  | 'summary'
  | 'experience'
  | 'education'
  | 'projects'
  | 'skills'
  | 'languages'
  | 'certifications'
  | 'awards'
  | 'volunteering'
  | 'publications'
  | 'references'
  | 'interests'
  | 'custom';

export interface ResumeExperienceItem {
  id: string;
  role: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  current: boolean;
  description: string;
}

export interface ResumeEducationItem {
  id: string;
  degree: string;
  school: string;
  location: string;
  startDate: string;
  endDate: string;
  details: string;
}

export interface ResumeProjectItem {
  id: string;
  name: string;
  role: string;
  date: string;
  url: string;
  description: string;
}

export interface ResumeAwardItem {
  id: string;
  title: string;
  issuer: string;
  date: string;
  details: string;
}

export interface ResumeVolunteeringItem {
  id: string;
  role: string;
  organization: string;
  startDate: string;
  endDate: string;
  description: string;
}

export interface ResumePublicationItem {
  id: string;
  title: string;
  publisher: string;
  date: string;
  url: string;
}

export interface ResumeReferenceItem {
  id: string;
  name: string;
  role: string;
  contact: string;
}

export interface ResumeSkillItem {
  id: string;
  name: string;
  level: string;
}

export interface ResumeLanguageItem {
  id: string;
  name: string;
  level: string;
}

export interface ResumeCertificationItem {
  id: string;
  name: string;
  issuer: string;
  date: string;
}

export interface ResumeCoverLetter {
  recipientName: string;
  companyName: string;
  subject: string;
  date: string;
  opening: string;
  body: string;
  closing: string;
}

export interface ResumeDocument {
  id: string;
  ownerId: string;
  title: string;
  templateId: ResumeTemplateId;
  accentColor: string;
  fontStyle: ResumeFontStyle;
  columnMode: ResumeColumnMode;
  showPhoto: boolean;
  photoUrl: string;
  documentLanguage: LanguageCode;
  firstName: string;
  lastName: string;
  jobTitle: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  linkedin: string;
  summary: string;
  experiences: ResumeExperienceItem[];
  education: ResumeEducationItem[];
  projects: ResumeProjectItem[];
  skills: ResumeSkillItem[];
  languages: ResumeLanguageItem[];
  certifications: ResumeCertificationItem[];
  awards: ResumeAwardItem[];
  volunteering: ResumeVolunteeringItem[];
  publications: ResumePublicationItem[];
  references: ResumeReferenceItem[];
  interests: string[];
  customSectionTitle: string;
  customSectionBody: string;
  mainColumn: ResumeSectionId[];
  sideColumn: ResumeSectionId[];
  coverLetterEnabled: boolean;
  coverLetter: ResumeCoverLetter;
  showPageNumbers: boolean;
  availabilityEnabled: boolean;
  availabilityText: string;
  compactDensity: boolean;
  signatureEnabled: boolean;
  signatureNote: string;
  createdAt: string;
  updatedAt: string;
}

export type ResumeStyleTag = 'ats' | 'modern' | 'sidebar' | 'executive' | 'minimal';

export interface ResumeTemplateMeta {
  id: ResumeTemplateId;
  name: string;
  defaultAccent: string;
  defaultColumns: ResumeColumnMode;
  recommendedWithPhoto: boolean;
  styleTag: ResumeStyleTag;
  isAtsRecommended?: boolean;
}

export const RESUME_TEMPLATES: ResumeTemplateMeta[] = [
  {
    id: 'ats-classic',
    name: 'ATS Classic',
    defaultAccent: '#0F172A',
    defaultColumns: '1-col',
    recommendedWithPhoto: false,
    styleTag: 'ats',
    isAtsRecommended: true,
  },
  {
    id: 'ats-modern',
    name: 'ATS Modern',
    defaultAccent: '#1D4ED8',
    defaultColumns: '1-col',
    recommendedWithPhoto: false,
    styleTag: 'ats',
    isAtsRecommended: true,
  },
  {
    id: 'forma',
    name: 'Forma',
    defaultAccent: '#1D4ED8',
    defaultColumns: '2-col',
    recommendedWithPhoto: false,
    styleTag: 'modern',
    isAtsRecommended: true,
  },
  {
    id: 'nexus',
    name: 'Nexus Modern',
    defaultAccent: '#0D9488',
    defaultColumns: '2-col',
    recommendedWithPhoto: true,
    styleTag: 'modern',
  },
  {
    id: 'berlin',
    name: 'Berlin',
    defaultAccent: '#334155',
    defaultColumns: '2-col',
    recommendedWithPhoto: true,
    styleTag: 'sidebar',
  },
  {
    id: 'paris',
    name: 'Paris',
    defaultAccent: '#0F766E',
    defaultColumns: '2-col',
    recommendedWithPhoto: true,
    styleTag: 'sidebar',
  },
  {
    id: 'executive',
    name: 'Executive',
    defaultAccent: '#1E3A5F',
    defaultColumns: '2-col',
    recommendedWithPhoto: true,
    styleTag: 'executive',
  },
  {
    id: 'atelier',
    name: 'Atelier',
    defaultAccent: '#334155',
    defaultColumns: '2-col',
    recommendedWithPhoto: false,
    styleTag: 'executive',
  },
  {
    id: 'horizon',
    name: 'Horizon Split',
    defaultAccent: '#B45309',
    defaultColumns: '2-col',
    recommendedWithPhoto: false,
    styleTag: 'minimal',
  },
  {
    id: 'nordic',
    name: 'Nordic',
    defaultAccent: '#0F766E',
    defaultColumns: '1-col',
    recommendedWithPhoto: true,
    styleTag: 'minimal',
    isAtsRecommended: true,
  },
];

export const RESUME_ACCENT_SWATCHES = [
  '#0F172A',
  '#1D4ED8',
  '#334155',
  '#0F766E',
  '#881337',
  '#B45309',
] as const;
