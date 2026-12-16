import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRightLeft,
  Award,
  BookOpen,
  Briefcase,
  CalendarCheck2,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileCheck2,
  FileImage,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderGit2,
  FolderOpen,
  Globe,
  GraduationCap,
  HandHeart,
  Hash,
  Heart,
  Image as ImageIcon,
  Languages,
  LayoutTemplate,
  ListChecks,
  Mail,
  Minimize2,
  Palette,
  PenTool,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Trophy,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { validateHttpsUrl } from '../core/documentMedia';
import { generateId } from '../core/quoteUtils';
import {
  exportResumeToDocx,
  exportResumeToImages,
  exportResumeToPdf,
} from '../core/resumeExport';
import {
  compressResumePhotoToDataUrl,
  createResumeFromTemplate,
  deleteUserResume,
  duplicateUserResume,
  isResumeAutosaveNoticeHidden,
  loadUserResumes,
  upsertUserResume,
} from '../core/resumeStorage';
import {
  RESUME_ACCENT_SWATCHES,
  RESUME_TEMPLATES,
  type ResumeColumnMode,
  type ResumeDocument,
  type ResumeFontStyle,
  type ResumeSectionId,
  type ResumeStyleTag,
  type ResumeTemplateId,
} from '../core/resumeTypes';
import type { LanguageCode, UserProfile } from '../core/types';
import { useI18n } from '../i18n';
import { SUPPORTED_LANGUAGES } from '../i18n/types';
import { ResumeSheet, type EditableResumeSection } from '../components/ResumeSheet';

interface ResumeBuilderScreenProps {
  user: UserProfile;
  visitKey?: number;
  onOpenSettings?: () => void;
}

const ALL_SECTION_IDS: ResumeSectionId[] = [
  'summary',
  'experience',
  'projects',
  'education',
  'skills',
  'languages',
  'certifications',
  'awards',
  'volunteering',
  'publications',
  'references',
  'interests',
  'custom',
];

const A4_PX_WIDTH = 794;
const A4_PX_HEIGHT = 1123;

function ScaledResumeFrame({
  children,
  pageCount = 1,
}: {
  children: React.ReactNode;
  pageCount?: number;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.85);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) {
        setScale(Math.min(1, w / A4_PX_WIDTH));
      }
    };
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const totalHeightPx =
    (A4_PX_HEIGHT * pageCount + (pageCount > 1 ? (pageCount - 1) * 24 : 0)) * scale;

  return (
    <div ref={hostRef} className="w-full relative overflow-hidden" style={{ height: `${totalHeightPx}px` }}>
      <div
        className="origin-top-left rtl:origin-top-right"
        style={{
          width: `${A4_PX_WIDTH}px`,
          transform: `scale(${scale})`,
        }}
      >
        {children}
      </div>
    </div>
  );
}

function formatSavedTimestamp(iso: string, lang: LanguageCode): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(lang, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return iso.slice(0, 10);
  }
}

export function ResumeBuilderScreen({ user, visitKey = 0, onOpenSettings }: ResumeBuilderScreenProps) {
  const { t, language } = useI18n();

  const [resumes, setResumes] = useState<ResumeDocument[]>(() => loadUserResumes(user.uid));
  const [activeId, setActiveId] = useState<string | null>(() => {
    const initial = loadUserResumes(user.uid);
    return initial[0]?.id ?? null;
  });

  // Always land on "Choose a template to start" when opening Resume Studio
  const [chooserMode, setChooserMode] = useState<'create' | 'switch' | null>('create');
  const [hasOpenedInVisit, setHasOpenedInVisit] = useState(false);

  const [chooserFirstName, setChooserFirstName] = useState(
    () => user.displayName?.split(' ')[0] || ''
  );
  const [chooserLastName, setChooserLastName] = useState(
    () => user.displayName?.split(' ').slice(1).join(' ') || ''
  );
  const [chooserAccent, setChooserAccent] = useState<string>('');
  const [chooserStyleFilter, setChooserStyleFilter] = useState<'all' | ResumeStyleTag>('all');
  const [chooserColFilter, setChooserColFilter] = useState<'all' | '1-col' | '2-col'>('all');
  const [chooserPhotoFilter, setChooserPhotoFilter] = useState<'all' | 'photo' | 'no-photo'>('all');

  const [myResumesOpen, setMyResumesOpen] = useState(false);
  const [resumeSearch, setResumeSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [studioTab, setStudioTab] = useState<'layout' | 'design'>('layout');
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [editingSection, setEditingSection] = useState<EditableResumeSection | null>(null);
  const [addMenuCol, setAddMenuCol] = useState<'main' | 'side' | null>(null);
  const [previewPageCount, setPreviewPageCount] = useState<number>(1);

  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'docx' | 'pdf' | 'png' | 'jpg' | null>(
    null
  );
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [autosaveState, setAutosaveState] = useState<'idle' | 'saving' | 'saved'>('saved');
  const [autosaveToastOpen, setAutosaveToastOpen] = useState(false);
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [newSkillText, setNewSkillText] = useState('');
  const [newSkillLevel, setNewSkillLevel] = useState('');
  const [newLangName, setNewLangName] = useState('');
  const [newLangLevel, setNewLangLevel] = useState('');
  const [newInterest, setNewInterest] = useState('');

  const downloadRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSaveRef = useRef<{ uid: string; doc: ResumeDocument } | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastVisitKeyRef = useRef<number>(visitKey);

  const activeResume = useMemo(
    () => resumes.find((r) => r.id === activeId) ?? resumes[0] ?? null,
    [resumes, activeId]
  );

  const flushAutosave = (silent = false) => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    if (!pending) return;
    pendingSaveRef.current = null;
    const savedList = upsertUserResume(pending.uid, pending.doc);
    if (pending.uid === user.uid) {
      setResumes(savedList);
    }
    setAutosaveState('saved');

    if (!silent && !isResumeAutosaveNoticeHidden(pending.uid)) {
      setAutosaveToastOpen(true);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setAutosaveToastOpen(false);
        toastTimerRef.current = null;
      }, 3200);
    }
  };

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (pendingSaveRef.current) {
        const pending = pendingSaveRef.current;
        pendingSaveRef.current = null;
        upsertUserResume(pending.uid, pending.doc);
      }
    };
  }, []);

  useEffect(() => {
    flushAutosave(true);
    const loaded = loadUserResumes(user.uid);
    setResumes(loaded);
    setChooserMode('create');
    setHasOpenedInVisit(false);
    setEditingSection(null);
    setMyResumesOpen(false);
    if (loaded.length === 0) {
      setActiveId(null);
    } else if (!loaded.some((r) => r.id === activeId)) {
      setActiveId(loaded[0].id);
    }
  }, [user.uid]);

  useEffect(() => {
    if (visitKey === lastVisitKeyRef.current) return;
    lastVisitKeyRef.current = visitKey;
    flushAutosave(true);
    setChooserMode('create');
    setHasOpenedInVisit(false);
    setEditingSection(null);
    setMyResumesOpen(false);
    setAddMenuCol(null);
    setDownloadMenuOpen(false);
  }, [visitKey]);

  useEffect(() => {
    if (!downloadMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (downloadRef.current && !downloadRef.current.contains(e.target as Node)) {
        setDownloadMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [downloadMenuOpen]);

  const showTempNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  };

  const updateActiveResume = (updater: (current: ResumeDocument) => ResumeDocument) => {
    if (!activeResume) return;
    const updated: ResumeDocument = {
      ...updater(activeResume),
      updatedAt: new Date().toISOString(),
    };
    setResumes((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    pendingSaveRef.current = { uid: user.uid, doc: updated };
    setAutosaveState('saving');

    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    autosaveTimerRef.current = window.setTimeout(() => {
      flushAutosave(false);
    }, 600);
  };

  const handleChooseTemplate = (templateId: ResumeTemplateId) => {
    flushAutosave(true);
    const meta = RESUME_TEMPLATES.find((tpl) => tpl.id === templateId) ?? RESUME_TEMPLATES[0];
    const resolvedAccent = chooserAccent || meta.defaultAccent;
    const resolvedPhoto =
      chooserPhotoFilter === 'photo'
        ? true
        : chooserPhotoFilter === 'no-photo'
          ? false
          : meta.recommendedWithPhoto;

    if (chooserMode === 'switch' && activeResume) {
      const switched: ResumeDocument = {
        ...activeResume,
        templateId,
        accentColor: chooserAccent || activeResume.accentColor || meta.defaultAccent,
        columnMode: meta.defaultColumns,
        updatedAt: new Date().toISOString(),
      };
      const savedList = upsertUserResume(user.uid, switched);
      setResumes(savedList);
      setHasOpenedInVisit(true);
      setChooserMode(null);
      if (!isResumeAutosaveNoticeHidden(user.uid)) {
        setAutosaveToastOpen(true);
        if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = window.setTimeout(() => setAutosaveToastOpen(false), 3200);
      }
      return;
    }

    const fresh = createResumeFromTemplate({
      ownerId: user.uid,
      templateId,
      language,
      firstName: chooserFirstName,
      lastName: chooserLastName,
      email: user.email,
      accentColor: resolvedAccent,
      showPhoto: resolvedPhoto,
      existingCount: resumes.length,
    });
    const nextList = upsertUserResume(user.uid, fresh);
    setResumes(nextList);
    setActiveId(fresh.id);
    setEditingSection(null);
    setHasOpenedInVisit(true);
    setChooserMode(null);
    setAutosaveState('saved');
    if (!isResumeAutosaveNoticeHidden(user.uid)) {
      setAutosaveToastOpen(true);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setAutosaveToastOpen(false), 3200);
    }
  };

  const handleDuplicateResume = (target: ResumeDocument) => {
    flushAutosave(true);
    const { nextList, copy } = duplicateUserResume(user.uid, target);
    setResumes(nextList);
    setActiveId(copy.id);
    setHasOpenedInVisit(true);
    setChooserMode(null);
    setMyResumesOpen(false);
  };

  const handleDeleteResume = (id: string) => {
    flushAutosave(true);
    const nextList = deleteUserResume(user.uid, id);
    setResumes(nextList);
    setConfirmDeleteId(null);
    if (nextList.length === 0) {
      setActiveId(null);
      setHasOpenedInVisit(false);
      setChooserMode('create');
      setMyResumesOpen(false);
    } else if (activeId === id) {
      setActiveId(nextList[0].id);
    }
  };

  const handleExport = async (format: 'docx' | 'pdf' | 'png' | 'jpg') => {
    flushAutosave(true);
    const targetDoc =
      resumes.find((r) => r.id === activeId) ?? resumes[0] ?? activeResume;
    if (!targetDoc) return;
    setDownloadMenuOpen(false);
    setExportingFormat(format);
    try {
      if (format === 'docx') {
        await exportResumeToDocx(targetDoc);
        showTempNotice('success', t.resume.exportSuccess);
      } else if (format === 'pdf') {
        const res = await exportResumeToPdf(targetDoc);
        if (!res.canceled) {
          showTempNotice('success', t.resume.exportSuccess);
        }
      } else {
        await exportResumeToImages(targetDoc, format);
        showTempNotice('success', t.resume.exportSuccess);
      }
    } catch {
      showTempNotice('error', t.resume.exportError);
    } finally {
      setExportingFormat(null);
    }
  };

  const handlePhotoUpload = async (file: File) => {
    try {
      const dataUrl = await compressResumePhotoToDataUrl(file);
      updateActiveResume((cur) => ({ ...cur, photoUrl: dataUrl, showPhoto: true }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      showTempNotice(
        'error',
        msg === 'PHOTO_TOO_LARGE' ? t.resume.photoTooLarge : t.resume.photoInvalidType
      );
    }
  };

  const handleApplyPhotoUrl = () => {
    const valid = validateHttpsUrl(photoUrlInput, 2048);
    if (!valid) {
      showTempNotice('error', t.quote.fields.logoInvalidUrl);
      return;
    }
    updateActiveResume((cur) => ({ ...cur, photoUrl: valid, showPhoto: true }));
    setPhotoUrlInput('');
  };

  const sectionLabelMap: Record<EditableResumeSection, string> = {
    contact: t.resume.sections.contact,
    summary: t.resume.sections.summary,
    experience: t.resume.sections.experience,
    projects: t.resume.sections.projects,
    education: t.resume.sections.education,
    skills: t.resume.sections.skills,
    languages: t.resume.sections.languages,
    certifications: t.resume.sections.certifications,
    awards: t.resume.sections.awards,
    volunteering: t.resume.sections.volunteering,
    publications: t.resume.sections.publications,
    references: t.resume.sections.references,
    interests: t.resume.sections.interests,
    custom: t.resume.sections.custom,
    coverLetter: t.resume.sections.coverLetter,
  };

  const sectionIconMap: Record<EditableResumeSection, React.ReactNode> = {
    contact: <User className="w-4 h-4 shrink-0" />,
    summary: <FileText className="w-4 h-4 shrink-0" />,
    experience: <Briefcase className="w-4 h-4 shrink-0" />,
    projects: <FolderGit2 className="w-4 h-4 shrink-0" />,
    education: <GraduationCap className="w-4 h-4 shrink-0" />,
    skills: <ListChecks className="w-4 h-4 shrink-0" />,
    languages: <Languages className="w-4 h-4 shrink-0" />,
    certifications: <Award className="w-4 h-4 shrink-0" />,
    awards: <Trophy className="w-4 h-4 shrink-0" />,
    volunteering: <HandHeart className="w-4 h-4 shrink-0" />,
    publications: <BookOpen className="w-4 h-4 shrink-0" />,
    references: <Users className="w-4 h-4 shrink-0" />,
    interests: <Heart className="w-4 h-4 shrink-0" />,
    custom: <SlidersHorizontal className="w-4 h-4 shrink-0" />,
    coverLetter: <Mail className="w-4 h-4 shrink-0" />,
  };

  const filteredTemplates = RESUME_TEMPLATES.filter((tpl) => {
    if (chooserStyleFilter !== 'all' && tpl.styleTag !== chooserStyleFilter) return false;
    if (chooserColFilter !== 'all' && tpl.defaultColumns !== chooserColFilter) return false;
    if (chooserPhotoFilter === 'photo' && !tpl.recommendedWithPhoto) return false;
    if (chooserPhotoFilter === 'no-photo' && tpl.recommendedWithPhoto) return false;
    return true;
  });

  const filteredResumes = resumes.filter((r) => {
    const q = resumeSearch.trim().toLowerCase();
    if (!q) return true;
    return `${r.title} ${r.firstName} ${r.lastName} ${r.jobTitle}`.toLowerCase().includes(q);
  });

  const sortedSavedResumes = useMemo(
    () =>
      [...resumes].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      ),
    [resumes]
  );

  const myResumesModal = (
    <AnimatePresence>
      {myResumesOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMyResumesOpen(false)}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            aria-hidden="true"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.16 }}
            className="relative z-10 w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-2xl text-start"
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {t.resume.myResumes}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.resume.savedLocally}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMyResumesOpen(false)}
                aria-label={t.common.close}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
              <input
                type="search"
                value={resumeSearch}
                onChange={(e) => setResumeSearch(e.target.value)}
                placeholder={t.common.search}
                className="w-full ps-9 pe-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="max-h-[55vh] overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
              {filteredResumes.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {t.resume.noResumesTitle}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.resume.noResumesSub}
                  </p>
                </div>
              ) : (
                filteredResumes.map((item) => {
                  const isCur = !chooserMode && item.id === activeResume?.id;
                  const tplName =
                    RESUME_TEMPLATES.find((tpl) => tpl.id === item.templateId)?.name ||
                    item.templateId;
                  return (
                    <div
                      key={item.id}
                      className={`px-4 py-3 flex items-center justify-between gap-3 ${
                        isCur ? 'bg-blue-50/60 dark:bg-blue-950/30' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          flushAutosave(true);
                          setActiveId(item.id);
                          setEditingSection(null);
                          setHasOpenedInVisit(true);
                          setChooserMode(null);
                          setMyResumesOpen(false);
                        }}
                        className="min-w-0 flex-1 text-start"
                      >
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.title || t.resume.untitledResume}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {[item.firstName, item.lastName].filter(Boolean).join(' ')}
                          {item.jobTitle ? ` · ${item.jobTitle}` : ''}
                          {' · '}
                          <span className="font-medium">{tplName}</span>
                          {item.updatedAt
                            ? ` · ${formatSavedTimestamp(item.updatedAt, language)}`
                            : ''}
                        </p>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDuplicateResume(item)}
                          title={t.resume.duplicate}
                          aria-label={t.resume.duplicate}
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                        >
                          <Copy className="w-4 h-4" />
                        </button>

                        {confirmDeleteId === item.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteResume(item.id)}
                              className="px-2 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded"
                            >
                              {t.common.delete}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded"
                            >
                              {t.common.cancel}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            title={t.resume.deleteResume}
                            aria-label={t.resume.deleteResume}
                            className="p-1.5 text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  const greenAutosaveNotification = (
    <AnimatePresence>
      {autosaveToastOpen && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.96 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="no-print fixed bottom-20 md:bottom-6 end-4 sm:end-6 z-50 max-w-sm w-[calc(100vw-2rem)] sm:w-auto"
        >
          <div className="bg-emerald-700 text-white border border-emerald-500/80 shadow-xl rounded-xl p-3.5 flex items-start gap-3 text-start">
            <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <Check className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs sm:text-sm font-semibold text-white leading-snug">
                {t.resume.autosavedTitle}
              </p>
              <p className="text-[11px] text-emerald-100 leading-snug">
                {t.resume.autosavedSubtitle}
              </p>
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={() => {
                    setAutosaveToastOpen(false);
                    flushAutosave(true);
                    onOpenSettings();
                  }}
                  className="mt-1 inline-block text-[11px] font-semibold text-white/95 hover:text-white underline underline-offset-2"
                >
                  {t.resume.hideNoticeInSettings}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setAutosaveToastOpen(false)}
              aria-label={t.common.close}
              className="p-1 text-emerald-100 hover:text-white rounded-md shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  // ============================================================================
  // VIEW 1: TEMPLATE CHOOSER ("Choose a template to start")
  // ============================================================================
  if (chooserMode || !activeResume) {
    const showBackToEditor =
      resumes.length > 0 &&
      Boolean(activeResume) &&
      (chooserMode === 'switch' || hasOpenedInVisit);

    return (
      <div className="space-y-6 text-start">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {t.resume.templateChooserTitle}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {t.resume.templateChooserSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {resumes.length > 0 && (
              <button
                type="button"
                onClick={() => setMyResumesOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <FolderOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>{t.resume.myResumes}</span>
                <span className="font-mono tabular-nums text-[11px] opacity-75">
                  ({resumes.length})
                </span>
              </button>
            )}

            {showBackToEditor && (
              <button
                type="button"
                onClick={() => setChooserMode(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                <span>{t.resume.backToEditor}</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick Saved Profile Resumes Strip */}
        {resumes.length > 0 && chooserMode === 'create' && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.resume.savedInProfileTitle}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.resume.savedInProfileSub}
                </p>
              </div>
              {resumes.length > 3 && (
                <button
                  type="button"
                  onClick={() => setMyResumesOpen(true)}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  {t.resume.viewAllResumes} ({resumes.length})
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {sortedSavedResumes.slice(0, 3).map((item) => {
                const tplMeta = RESUME_TEMPLATES.find((tpl) => tpl.id === item.templateId);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveId(item.id);
                      setEditingSection(null);
                      setHasOpenedInVisit(true);
                      setChooserMode(null);
                    }}
                    className="group text-start p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-blue-500/70 hover:bg-blue-50/30 dark:hover:bg-blue-950/20 transition-all flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        style={{ backgroundColor: item.accentColor || '#1D4ED8' }}
                        className="w-2 h-9 rounded-full shrink-0"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.title || t.resume.untitledResume}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {tplMeta?.name || item.templateId}
                          {item.updatedAt
                            ? ` · ${t.resume.updatedLabel} ${formatSavedTimestamp(item.updatedAt, language)}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 transition-transform whitespace-nowrap shrink-0">
                      {t.resume.continueEditing}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Filter & Personalization Strip */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center gap-3">
            <input
              type="text"
              value={chooserFirstName}
              onChange={(e) => setChooserFirstName(e.target.value)}
              placeholder={t.resume.firstNamePlaceholder}
              className="w-full lg:w-44 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <input
              type="text"
              value={chooserLastName}
              onChange={(e) => setChooserLastName(e.target.value)}
              placeholder={t.resume.lastNamePlaceholder}
              className="w-full lg:w-44 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />

            {/* Color Swatches */}
            <div className="sm:col-span-2 lg:col-span-1 flex flex-wrap items-center gap-1.5 lg:px-2 py-1 lg:border-s lg:border-slate-200 lg:dark:border-slate-800">
              <button
                type="button"
                onClick={() => setChooserAccent('')}
                title={t.resume.filterAll}
                className={`w-6 h-6 rounded-full border flex items-center justify-center text-[10px] font-bold ${
                  chooserAccent === ''
                    ? 'border-blue-600 ring-2 ring-blue-500/30 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    : 'border-slate-300 dark:border-slate-700 text-slate-400'
                }`}
              >
                ×
              </button>
              {RESUME_ACCENT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setChooserAccent(hex)}
                  aria-label={hex}
                  style={{ backgroundColor: hex }}
                  className={`w-6 h-6 rounded-full border-2 transition-transform ${
                    chooserAccent === hex
                      ? 'scale-110 border-white ring-2 ring-blue-600'
                      : 'border-white/60 dark:border-slate-900 hover:scale-105'
                  }`}
                />
              ))}
              <input
                type="color"
                value={chooserAccent || '#1D4ED8'}
                onChange={(e) => setChooserAccent(e.target.value)}
                title={t.resume.customColor}
                className="w-6 h-6 rounded-full overflow-hidden border border-slate-300 dark:border-slate-700 bg-transparent p-0"
              />
            </div>
          </div>

          {/* Layout, Style & Photo Filter Controls */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
            <div className="inline-flex flex-wrap rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: t.resume.filterStyleAll },
                  { id: 'ats', label: t.resume.filterAts },
                  { id: 'modern', label: t.resume.filterModern },
                  { id: 'sidebar', label: t.resume.filterSidebar },
                  { id: 'minimal', label: t.resume.filterMinimal },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setChooserStyleFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                    chooserStyleFilter === opt.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: t.resume.filterAll },
                  { id: '2-col', label: t.resume.filterTwoCol },
                  { id: '1-col', label: t.resume.filterOneCol },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setChooserColFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                    chooserColFilter === opt.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: t.resume.filterAll },
                  { id: 'photo', label: t.resume.filterPhoto },
                  { id: 'no-photo', label: t.resume.filterNoPhoto },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setChooserPhotoFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                    chooserPhotoFilter === opt.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live Template Grid */}
        {filteredTemplates.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {t.resume.noTemplatesMatch}
            </p>
            <button
              type="button"
              onClick={() => {
                setChooserStyleFilter('all');
                setChooserColFilter('all');
                setChooserPhotoFilter('all');
                setChooserAccent('');
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
            >
              {t.resume.resetFilters}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredTemplates.map((tpl) => {
              const previewDoc = createResumeFromTemplate({
                ownerId: user.uid,
                templateId: tpl.id,
                language,
                firstName: chooserFirstName,
                lastName: chooserLastName,
                email: user.email,
                accentColor: chooserAccent || tpl.defaultAccent,
                showPhoto:
                  chooserPhotoFilter === 'photo'
                    ? true
                    : chooserPhotoFilter === 'no-photo'
                      ? false
                      : tpl.recommendedWithPhoto,
              });
              const isActiveTemplate =
                chooserMode === 'switch' && activeResume?.templateId === tpl.id;

              return (
                <div
                  key={tpl.id}
                  className={`group bg-white dark:bg-slate-900 border rounded-xl overflow-hidden flex flex-col transition-all ${
                    isActiveTemplate
                      ? 'border-blue-600 ring-2 ring-blue-500/20'
                      : 'border-slate-200 dark:border-slate-800 hover:border-blue-500/70'
                  }`}
                >
                  <div className="p-3 bg-slate-100/80 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800">
                    <div className="rounded-lg overflow-hidden shadow-xs pointer-events-none select-none">
                      <ScaledResumeFrame pageCount={1}>
                        <ResumeSheet
                          resume={previewDoc}
                          interactive={false}
                          measureMultiPage={false}
                          id={`tpl-preview-${tpl.id}`}
                        />
                      </ScaledResumeFrame>
                    </div>
                  </div>

                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {tpl.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {tpl.defaultColumns === '2-col' ? t.resume.twoColumns : t.resume.oneColumn}
                        {tpl.isAtsRecommended && (
                          <span className="ms-1.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                            · {t.resume.atsBadge}
                          </span>
                        )}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleChooseTemplate(tpl.id)}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      {t.resume.selectTemplate}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {myResumesModal}
        {greenAutosaveNotification}
      </div>
    );
  }

  // ============================================================================
  // LAYOUT HELPERS FOR STUDIO LEFT PANEL
  // ============================================================================
  const activeTemplateMeta =
    RESUME_TEMPLATES.find((tpl) => tpl.id === activeResume.templateId) ?? RESUME_TEMPLATES[0];

  const moveSection = (col: 'main' | 'side', index: number, delta: -1 | 1) => {
    updateActiveResume((cur) => {
      const list = [...(col === 'main' ? cur.mainColumn : cur.sideColumn)];
      const nextIdx = index + delta;
      if (nextIdx < 0 || nextIdx >= list.length) return cur;
      [list[index], list[nextIdx]] = [list[nextIdx], list[index]];
      return col === 'main' ? { ...cur, mainColumn: list } : { ...cur, sideColumn: list };
    });
  };

  const transferSection = (fromCol: 'main' | 'side', sectionId: ResumeSectionId) => {
    updateActiveResume((cur) => {
      const fromList = (fromCol === 'main' ? cur.mainColumn : cur.sideColumn).filter(
        (id) => id !== sectionId
      );
      const toList = [...(fromCol === 'main' ? cur.sideColumn : cur.mainColumn), sectionId];
      return fromCol === 'main'
        ? { ...cur, mainColumn: fromList, sideColumn: toList }
        : { ...cur, mainColumn: toList, sideColumn: fromList };
    });
  };

  const removeSection = (col: 'main' | 'side', sectionId: ResumeSectionId) => {
    updateActiveResume((cur) => {
      if (col === 'main') {
        return { ...cur, mainColumn: cur.mainColumn.filter((id) => id !== sectionId) };
      }
      return { ...cur, sideColumn: cur.sideColumn.filter((id) => id !== sectionId) };
    });
  };

  const unusedSections = ALL_SECTION_IDS.filter(
    (id) => !activeResume.mainColumn.includes(id) && !activeResume.sideColumn.includes(id)
  );

  const addSectionToColumn = (col: 'main' | 'side', sectionId: ResumeSectionId) => {
    updateActiveResume((cur) =>
      col === 'main'
        ? { ...cur, mainColumn: [...cur.mainColumn, sectionId] }
        : { ...cur, sideColumn: [...cur.sideColumn, sectionId] }
    );
    setAddMenuCol(null);
    setEditingSection(sectionId);
  };

  const renderSectionRow = (col: 'main' | 'side', secId: ResumeSectionId, idx: number, total: number) => (
    <div
      key={secId}
      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-blue-400/70 transition-colors"
    >
      <button
        type="button"
        onClick={() => setEditingSection(secId)}
        className="flex items-center gap-2.5 min-w-0 flex-1 text-start text-xs font-medium text-slate-800 dark:text-slate-200"
      >
        <span className="text-slate-400">{sectionIconMap[secId]}</span>
        <span className="truncate">{sectionLabelMap[secId]}</span>
      </button>

      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => moveSection(col, idx, -1)}
          disabled={idx === 0}
          aria-label="Move up"
          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 rounded"
        >
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => moveSection(col, idx, 1)}
          disabled={idx === total - 1}
          aria-label="Move down"
          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 rounded"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
        {activeResume.columnMode === '2-col' && (
          <button
            type="button"
            onClick={() => transferSection(col, secId)}
            title={col === 'main' ? t.resume.moveToSide : t.resume.moveToMain}
            aria-label={col === 'main' ? t.resume.moveToSide : t.resume.moveToMain}
            className="p-1 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 rounded"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setEditingSection(secId)}
          aria-label={t.common.edit}
          className="p-1 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 rounded"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => removeSection(col, secId)}
          aria-label={t.common.delete}
          className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  // ============================================================================
  // FOCUSED SECTION EDITOR PANEL
  // ============================================================================
  const renderFocusedEditor = () => {
    if (!editingSection) return null;

    return (
      <div className="space-y-4 text-start">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setEditingSection(null)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
            <span>{t.resume.backToLayout}</span>
          </button>
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            {sectionIconMap[editingSection]}
            <span>{sectionLabelMap[editingSection]}</span>
          </span>
        </div>

        {/* CONTACT & PHOTO EDITOR */}
        {editingSection === 'contact' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t.resume.fields.firstName}
                </label>
                <input
                  type="text"
                  value={activeResume.firstName}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({ ...cur, firstName: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t.resume.fields.lastName}
                </label>
                <input
                  type="text"
                  value={activeResume.lastName}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({ ...cur, lastName: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {t.resume.fields.jobTitle}
              </label>
              <input
                type="text"
                value={activeResume.jobTitle}
                onChange={(e) =>
                  updateActiveResume((cur) => ({ ...cur, jobTitle: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t.resume.fields.email}
                </label>
                <input
                  type="email"
                  value={activeResume.email}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({ ...cur, email: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t.resume.fields.phone}
                </label>
                <input
                  type="tel"
                  value={activeResume.phone}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({ ...cur, phone: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {t.resume.fields.location}
              </label>
              <input
                type="text"
                value={activeResume.location}
                onChange={(e) =>
                  updateActiveResume((cur) => ({ ...cur, location: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t.resume.fields.linkedin}
                </label>
                <input
                  type="text"
                  value={activeResume.linkedin}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({ ...cur, linkedin: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t.resume.fields.website}
                </label>
                <input
                  type="text"
                  value={activeResume.website}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({ ...cur, website: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
            </div>

            {/* Profile Photo */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                <span>{t.resume.showPhoto}</span>
                <input
                  type="checkbox"
                  checked={activeResume.showPhoto}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({ ...cur, showPhoto: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
              </label>

              {activeResume.showPhoto && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handlePhotoUpload(file);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{t.resume.uploadPhoto}</span>
                    </button>
                    {activeResume.photoUrl && (
                      <button
                        type="button"
                        onClick={() => updateActiveResume((cur) => ({ ...cur, photoUrl: '' }))}
                        className="px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                      >
                        {t.resume.removePhoto}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="url"
                      value={photoUrlInput}
                      onChange={(e) => setPhotoUrlInput(e.target.value)}
                      placeholder={t.resume.photoUrlPlaceholder}
                      className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={handleApplyPhotoUrl}
                      className="px-2.5 py-1.5 text-xs font-medium text-white bg-slate-800 dark:bg-blue-600 rounded-lg"
                    >
                      {t.common.save}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* SUMMARY EDITOR */}
        {editingSection === 'summary' && (
          <div className="space-y-2">
            <textarea
              rows={6}
              value={activeResume.summary}
              onChange={(e) => updateActiveResume((cur) => ({ ...cur, summary: e.target.value }))}
              placeholder={t.resume.fields.summaryPlaceholder}
              className="w-full px-3 py-2 text-xs leading-relaxed bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
          </div>
        )}

        {/* WORK EXPERIENCE EDITOR */}
        {editingSection === 'experience' && (
          <div className="space-y-3">
            {activeResume.experiences.map((exp, idx) => (
              <div
                key={exp.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-500">#{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        experiences: cur.experiences.filter((x) => x.id !== exp.id),
                      }))
                    }
                    className="p-1 text-slate-400 hover:text-red-600 rounded"
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <input
                  type="text"
                  value={exp.role}
                  placeholder={t.resume.fields.role}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      experiences: cur.experiences.map((x) =>
                        x.id === exp.id ? { ...x, role: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={exp.company}
                    placeholder={t.resume.fields.company}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        experiences: cur.experiences.map((x) =>
                          x.id === exp.id ? { ...x, company: e.target.value } : x
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                  <input
                    type="text"
                    value={exp.location}
                    placeholder={t.resume.fields.location}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        experiences: cur.experiences.map((x) =>
                          x.id === exp.id ? { ...x, location: e.target.value } : x
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 items-center">
                  <input
                    type="text"
                    value={exp.startDate}
                    placeholder={t.resume.fields.startDate}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        experiences: cur.experiences.map((x) =>
                          x.id === exp.id ? { ...x, startDate: e.target.value } : x
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                  <input
                    type="text"
                    disabled={exp.current}
                    value={exp.current ? '' : exp.endDate}
                    placeholder={t.resume.fields.endDate}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        experiences: cur.experiences.map((x) =>
                          x.id === exp.id ? { ...x, endDate: e.target.value } : x
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md disabled:opacity-50"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={exp.current}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        experiences: cur.experiences.map((x) =>
                          x.id === exp.id ? { ...x, current: e.target.checked } : x
                        ),
                      }))
                    }
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>{t.resume.fields.currentRole}</span>
                </label>

                <textarea
                  rows={4}
                  value={exp.description}
                  placeholder={t.resume.fields.description}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      experiences: cur.experiences.map((x) =>
                        x.id === exp.id ? { ...x, description: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs leading-relaxed bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                updateActiveResume((cur) => ({
                  ...cur,
                  experiences: [
                    ...cur.experiences,
                    {
                      id: generateId('exp'),
                      role: '',
                      company: '',
                      location: '',
                      startDate: '',
                      endDate: '',
                      current: false,
                      description: '',
                    },
                  ],
                }))
              }
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-dashed border-blue-400/70 hover:bg-blue-50/60 dark:hover:bg-blue-950/30 rounded-lg transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.resume.fields.addExperience}</span>
            </button>
          </div>
        )}

        {/* EDUCATION EDITOR */}
        {editingSection === 'education' && (
          <div className="space-y-3">
            {activeResume.education.map((edu, idx) => (
              <div
                key={edu.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-500">#{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        education: cur.education.filter((x) => x.id !== edu.id),
                      }))
                    }
                    className="p-1 text-slate-400 hover:text-red-600 rounded"
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <input
                  type="text"
                  value={edu.degree}
                  placeholder={t.resume.fields.degree}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      education: cur.education.map((x) =>
                        x.id === edu.id ? { ...x, degree: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={edu.school}
                    placeholder={t.resume.fields.school}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        education: cur.education.map((x) =>
                          x.id === edu.id ? { ...x, school: e.target.value } : x
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                  <input
                    type="text"
                    value={edu.location}
                    placeholder={t.resume.fields.location}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        education: cur.education.map((x) =>
                          x.id === edu.id ? { ...x, location: e.target.value } : x
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={edu.startDate}
                    placeholder={t.resume.fields.startDate}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        education: cur.education.map((x) =>
                          x.id === edu.id ? { ...x, startDate: e.target.value } : x
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                  <input
                    type="text"
                    value={edu.endDate}
                    placeholder={t.resume.fields.endDate}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        education: cur.education.map((x) =>
                          x.id === edu.id ? { ...x, endDate: e.target.value } : x
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                </div>

                <input
                  type="text"
                  value={edu.details}
                  placeholder={t.resume.fields.details}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      education: cur.education.map((x) =>
                        x.id === edu.id ? { ...x, details: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                updateActiveResume((cur) => ({
                  ...cur,
                  education: [
                    ...cur.education,
                    {
                      id: generateId('edu'),
                      degree: '',
                      school: '',
                      location: '',
                      startDate: '',
                      endDate: '',
                      details: '',
                    },
                  ],
                }))
              }
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-dashed border-blue-400/70 hover:bg-blue-50/60 dark:hover:bg-blue-950/30 rounded-lg transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.resume.fields.addEducation}</span>
            </button>
          </div>
        )}

        {/* SKILLS EDITOR */}
        {editingSection === 'skills' && (
          <div className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newSkillText.trim()) return;
                updateActiveResume((cur) => ({
                  ...cur,
                  skills: [
                    ...cur.skills,
                    { id: generateId('sk'), name: newSkillText.trim(), level: newSkillLevel.trim() },
                  ],
                }));
                setNewSkillText('');
                setNewSkillLevel('');
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={newSkillText}
                onChange={(e) => setNewSkillText(e.target.value)}
                placeholder={t.resume.fields.skillName}
                className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
              <input
                type="text"
                value={newSkillLevel}
                onChange={(e) => setNewSkillLevel(e.target.value)}
                placeholder={t.resume.fields.skillLevel}
                className="w-24 px-2 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            <div className="space-y-1.5">
              {activeResume.skills.map((sk) => (
                <div
                  key={sk.id}
                  className="flex items-center gap-1.5 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60"
                >
                  <input
                    type="text"
                    value={sk.name}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        skills: cur.skills.map((x) =>
                          x.id === sk.id ? { ...x, name: e.target.value } : x
                        ),
                      }))
                    }
                    className="flex-1 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded"
                  />
                  <input
                    type="text"
                    value={sk.level}
                    placeholder={t.resume.fields.skillLevel}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        skills: cur.skills.map((x) =>
                          x.id === sk.id ? { ...x, level: e.target.value } : x
                        ),
                      }))
                    }
                    className="w-20 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        skills: cur.skills.filter((x) => x.id !== sk.id),
                      }))
                    }
                    className="p-1 text-slate-400 hover:text-red-600 rounded"
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* LANGUAGES EDITOR */}
        {editingSection === 'languages' && (
          <div className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newLangName.trim()) return;
                updateActiveResume((cur) => ({
                  ...cur,
                  languages: [
                    ...cur.languages,
                    { id: generateId('lg'), name: newLangName.trim(), level: newLangLevel.trim() },
                  ],
                }));
                setNewLangName('');
                setNewLangLevel('');
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={newLangName}
                onChange={(e) => setNewLangName(e.target.value)}
                placeholder={t.resume.fields.languageName}
                className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
              <input
                type="text"
                value={newLangLevel}
                onChange={(e) => setNewLangLevel(e.target.value)}
                placeholder={t.resume.fields.languageLevel}
                className="w-28 px-2 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            <div className="space-y-1.5">
              {activeResume.languages.map((lg) => (
                <div
                  key={lg.id}
                  className="flex items-center gap-1.5 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60"
                >
                  <input
                    type="text"
                    value={lg.name}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        languages: cur.languages.map((x) =>
                          x.id === lg.id ? { ...x, name: e.target.value } : x
                        ),
                      }))
                    }
                    className="flex-1 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded"
                  />
                  <input
                    type="text"
                    value={lg.level}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        languages: cur.languages.map((x) =>
                          x.id === lg.id ? { ...x, level: e.target.value } : x
                        ),
                      }))
                    }
                    className="w-24 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        languages: cur.languages.filter((x) => x.id !== lg.id),
                      }))
                    }
                    className="p-1 text-slate-400 hover:text-red-600 rounded"
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CERTIFICATIONS EDITOR */}
        {editingSection === 'certifications' && (
          <div className="space-y-3">
            {activeResume.certifications.map((cert) => (
              <div
                key={cert.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2"
              >
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        certifications: cur.certifications.filter((c) => c.id !== cert.id),
                      }))
                    }
                    className="p-1 text-slate-400 hover:text-red-600 rounded"
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={cert.name}
                  placeholder={t.resume.fields.certName}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      certifications: cur.certifications.map((c) =>
                        c.id === cert.id ? { ...c, name: e.target.value } : c
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={cert.issuer}
                    placeholder={t.resume.fields.certIssuer}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        certifications: cur.certifications.map((c) =>
                          c.id === cert.id ? { ...c, issuer: e.target.value } : c
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                  <input
                    type="text"
                    value={cert.date}
                    placeholder={t.resume.fields.certDate}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        certifications: cur.certifications.map((c) =>
                          c.id === cert.id ? { ...c, date: e.target.value } : c
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                updateActiveResume((cur) => ({
                  ...cur,
                  certifications: [
                    ...cur.certifications,
                    { id: generateId('cert'), name: '', issuer: '', date: '' },
                  ],
                }))
              }
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-dashed border-blue-400/70 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.resume.fields.addCertification}</span>
            </button>
          </div>
        )}

        {/* INTERESTS EDITOR */}
        {editingSection === 'interests' && (
          <div className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newInterest.trim()) return;
                updateActiveResume((cur) => ({
                  ...cur,
                  interests: [...cur.interests, newInterest.trim()],
                }));
                setNewInterest('');
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={newInterest}
                onChange={(e) => setNewInterest(e.target.value)}
                placeholder={t.resume.fields.interestPlaceholder}
                className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                {t.resume.fields.addInterest}
              </button>
            </form>

            <div className="flex flex-wrap gap-1.5">
              {activeResume.interests.map((item, idx) => (
                <span
                  key={`${item}-${idx}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <span>{item}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        interests: cur.interests.filter((_, i) => i !== idx),
                      }))
                    }
                    className="text-slate-400 hover:text-red-600"
                    aria-label={t.common.delete}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* PROJECTS EDITOR */}
        {editingSection === 'projects' && (
          <div className="space-y-3">
            {activeResume.projects.map((prj, idx) => (
              <div
                key={prj.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-500">#{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        projects: cur.projects.filter((x) => x.id !== prj.id),
                      }))
                    }
                    className="p-1 text-slate-400 hover:text-red-600 rounded"
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={prj.name}
                  placeholder={t.resume.fields.projectName}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      projects: cur.projects.map((x) =>
                        x.id === prj.id ? { ...x, name: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={prj.role}
                    placeholder={t.resume.fields.projectRole}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        projects: cur.projects.map((x) =>
                          x.id === prj.id ? { ...x, role: e.target.value } : x
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                  <input
                    type="text"
                    value={prj.date}
                    placeholder={t.resume.fields.projectDate}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        projects: cur.projects.map((x) =>
                          x.id === prj.id ? { ...x, date: e.target.value } : x
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                </div>
                <input
                  type="text"
                  value={prj.url}
                  placeholder={t.resume.fields.projectUrl}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      projects: cur.projects.map((x) =>
                        x.id === prj.id ? { ...x, url: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <textarea
                  rows={3}
                  value={prj.description}
                  placeholder={t.resume.fields.description}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      projects: cur.projects.map((x) =>
                        x.id === prj.id ? { ...x, description: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs leading-relaxed bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                updateActiveResume((cur) => ({
                  ...cur,
                  projects: [
                    ...cur.projects,
                    { id: generateId('prj'), name: '', role: '', date: '', url: '', description: '' },
                  ],
                }))
              }
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-dashed border-blue-400/70 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.resume.fields.addProject}</span>
            </button>
          </div>
        )}

        {/* AWARDS EDITOR */}
        {editingSection === 'awards' && (
          <div className="space-y-3">
            {activeResume.awards.map((aw) => (
              <div
                key={aw.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2"
              >
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        awards: cur.awards.filter((x) => x.id !== aw.id),
                      }))
                    }
                    className="p-1 text-slate-400 hover:text-red-600 rounded"
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={aw.title}
                  placeholder={t.resume.fields.awardTitle}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      awards: cur.awards.map((x) =>
                        x.id === aw.id ? { ...x, title: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={aw.issuer}
                    placeholder={t.resume.fields.awardIssuer}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        awards: cur.awards.map((x) =>
                          x.id === aw.id ? { ...x, issuer: e.target.value } : x
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                  <input
                    type="text"
                    value={aw.date}
                    placeholder={t.resume.fields.awardDate}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        awards: cur.awards.map((x) =>
                          x.id === aw.id ? { ...x, date: e.target.value } : x
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                </div>
                <input
                  type="text"
                  value={aw.details}
                  placeholder={t.resume.fields.details}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      awards: cur.awards.map((x) =>
                        x.id === aw.id ? { ...x, details: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                updateActiveResume((cur) => ({
                  ...cur,
                  awards: [
                    ...cur.awards,
                    { id: generateId('aw'), title: '', issuer: '', date: '', details: '' },
                  ],
                }))
              }
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-dashed border-blue-400/70 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.resume.fields.addAward}</span>
            </button>
          </div>
        )}

        {/* VOLUNTEERING EDITOR */}
        {editingSection === 'volunteering' && (
          <div className="space-y-3">
            {activeResume.volunteering.map((vol) => (
              <div
                key={vol.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2"
              >
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        volunteering: cur.volunteering.filter((x) => x.id !== vol.id),
                      }))
                    }
                    className="p-1 text-slate-400 hover:text-red-600 rounded"
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={vol.role}
                  placeholder={t.resume.fields.volunteerRole}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      volunteering: cur.volunteering.map((x) =>
                        x.id === vol.id ? { ...x, role: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <input
                  type="text"
                  value={vol.organization}
                  placeholder={t.resume.fields.volunteerOrg}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      volunteering: cur.volunteering.map((x) =>
                        x.id === vol.id ? { ...x, organization: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={vol.startDate}
                    placeholder={t.resume.fields.startDate}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        volunteering: cur.volunteering.map((x) =>
                          x.id === vol.id ? { ...x, startDate: e.target.value } : x
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                  <input
                    type="text"
                    value={vol.endDate}
                    placeholder={t.resume.fields.endDate}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        volunteering: cur.volunteering.map((x) =>
                          x.id === vol.id ? { ...x, endDate: e.target.value } : x
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                </div>
                <textarea
                  rows={3}
                  value={vol.description}
                  placeholder={t.resume.fields.description}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      volunteering: cur.volunteering.map((x) =>
                        x.id === vol.id ? { ...x, description: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                updateActiveResume((cur) => ({
                  ...cur,
                  volunteering: [
                    ...cur.volunteering,
                    { id: generateId('vol'), role: '', organization: '', startDate: '', endDate: '', description: '' },
                  ],
                }))
              }
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-dashed border-blue-400/70 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.resume.fields.addVolunteering}</span>
            </button>
          </div>
        )}

        {/* PUBLICATIONS EDITOR */}
        {editingSection === 'publications' && (
          <div className="space-y-3">
            {activeResume.publications.map((pub) => (
              <div
                key={pub.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2"
              >
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        publications: cur.publications.filter((x) => x.id !== pub.id),
                      }))
                    }
                    className="p-1 text-slate-400 hover:text-red-600 rounded"
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={pub.title}
                  placeholder={t.resume.fields.pubTitle}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      publications: cur.publications.map((x) =>
                        x.id === pub.id ? { ...x, title: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={pub.publisher}
                    placeholder={t.resume.fields.pubPublisher}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        publications: cur.publications.map((x) =>
                          x.id === pub.id ? { ...x, publisher: e.target.value } : x
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                  <input
                    type="text"
                    value={pub.date}
                    placeholder={t.resume.fields.pubDate}
                    onChange={(e) =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        publications: cur.publications.map((x) =>
                          x.id === pub.id ? { ...x, date: e.target.value } : x
                        ),
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                </div>
                <input
                  type="text"
                  value={pub.url}
                  placeholder={t.resume.fields.pubUrl}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      publications: cur.publications.map((x) =>
                        x.id === pub.id ? { ...x, url: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                updateActiveResume((cur) => ({
                  ...cur,
                  publications: [
                    ...cur.publications,
                    { id: generateId('pub'), title: '', publisher: '', date: '', url: '' },
                  ],
                }))
              }
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-dashed border-blue-400/70 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.resume.fields.addPublication}</span>
            </button>
          </div>
        )}

        {/* REFERENCES EDITOR */}
        {editingSection === 'references' && (
          <div className="space-y-3">
            {activeResume.references.map((ref) => (
              <div
                key={ref.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2"
              >
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveResume((cur) => ({
                        ...cur,
                        references: cur.references.filter((x) => x.id !== ref.id),
                      }))
                    }
                    className="p-1 text-slate-400 hover:text-red-600 rounded"
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={ref.name}
                  placeholder={t.resume.fields.refName}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      references: cur.references.map((x) =>
                        x.id === ref.id ? { ...x, name: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <input
                  type="text"
                  value={ref.role}
                  placeholder={t.resume.fields.refRole}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      references: cur.references.map((x) =>
                        x.id === ref.id ? { ...x, role: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <input
                  type="text"
                  value={ref.contact}
                  placeholder={t.resume.fields.refContact}
                  onChange={(e) =>
                    updateActiveResume((cur) => ({
                      ...cur,
                      references: cur.references.map((x) =>
                        x.id === ref.id ? { ...x, contact: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                updateActiveResume((cur) => ({
                  ...cur,
                  references: [
                    ...cur.references,
                    { id: generateId('ref'), name: '', role: '', contact: '' },
                  ],
                }))
              }
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-dashed border-blue-400/70 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.resume.fields.addReference}</span>
            </button>
          </div>
        )}

        {/* CUSTOM SECTION EDITOR */}
        {editingSection === 'custom' && (
          <div className="space-y-3">
            <input
              type="text"
              value={activeResume.customSectionTitle}
              placeholder={t.resume.fields.customTitle}
              onChange={(e) =>
                updateActiveResume((cur) => ({ ...cur, customSectionTitle: e.target.value }))
              }
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
            <textarea
              rows={6}
              value={activeResume.customSectionBody}
              placeholder={t.resume.fields.customBody}
              onChange={(e) =>
                updateActiveResume((cur) => ({ ...cur, customSectionBody: e.target.value }))
              }
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
          </div>
        )}

        {/* COVER LETTER EDITOR */}
        {editingSection === 'coverLetter' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={activeResume.coverLetter.recipientName}
                placeholder={t.resume.fields.recipientName}
                onChange={(e) =>
                  updateActiveResume((cur) => ({
                    ...cur,
                    coverLetter: { ...cur.coverLetter, recipientName: e.target.value },
                  }))
                }
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
              <input
                type="text"
                value={activeResume.coverLetter.companyName}
                placeholder={t.resume.fields.companyName}
                onChange={(e) =>
                  updateActiveResume((cur) => ({
                    ...cur,
                    coverLetter: { ...cur.coverLetter, companyName: e.target.value },
                  }))
                }
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={activeResume.coverLetter.subject}
                placeholder={t.resume.fields.subject}
                onChange={(e) =>
                  updateActiveResume((cur) => ({
                    ...cur,
                    coverLetter: { ...cur.coverLetter, subject: e.target.value },
                  }))
                }
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
              <input
                type="date"
                value={activeResume.coverLetter.date}
                onChange={(e) =>
                  updateActiveResume((cur) => ({
                    ...cur,
                    coverLetter: { ...cur.coverLetter, date: e.target.value },
                  }))
                }
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>

            <input
              type="text"
              value={activeResume.coverLetter.opening}
              placeholder={t.resume.fields.opening}
              onChange={(e) =>
                updateActiveResume((cur) => ({
                  ...cur,
                  coverLetter: { ...cur.coverLetter, opening: e.target.value },
                }))
              }
              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />

            <textarea
              rows={7}
              value={activeResume.coverLetter.body}
              placeholder={t.resume.fields.body}
              onChange={(e) =>
                updateActiveResume((cur) => ({
                  ...cur,
                  coverLetter: { ...cur.coverLetter, body: e.target.value },
                }))
              }
              className="w-full px-2.5 py-1.5 text-xs leading-relaxed bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />

            <input
              type="text"
              value={activeResume.coverLetter.closing}
              placeholder={t.resume.fields.closing}
              onChange={(e) =>
                updateActiveResume((cur) => ({
                  ...cur,
                  coverLetter: { ...cur.coverLetter, closing: e.target.value },
                }))
              }
              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
          </div>
        )}
      </div>
    );
  };

  // ============================================================================
  // VIEW 2: STUDIO WORKSPACE (INSPIRED BY SCREENSHOT 2)
  // ============================================================================
  return (
    <div className="space-y-4">
      {/* Studio Top Bar */}
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              flushAutosave(true);
              setMyResumesOpen(true);
            }}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>{t.resume.myResumes}</span>
            <span className="font-mono tabular-nums text-[11px] opacity-75">({resumes.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              flushAutosave(true);
              setChooserMode('create');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-lg transition-colors whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>{t.resume.newResume}</span>
          </button>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block mx-1" />

          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
            <input
              type="text"
              value={activeResume.title}
              onChange={(e) => updateActiveResume((cur) => ({ ...cur, title: e.target.value }))}
              aria-label={t.resume.untitledResume}
              className="w-36 sm:w-52 px-2 py-1 text-sm font-semibold text-slate-900 dark:text-slate-100 bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-blue-600 rounded-md focus:outline-none truncate"
            />
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {autosaveState === 'saving' ? (
                <>
                  <RefreshCw className="w-3 h-3 animate-spin text-blue-600 dark:text-blue-400 shrink-0" />
                  <span className="hidden sm:inline">{t.resume.autosaving}</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="hidden md:inline text-emerald-700 dark:text-emerald-400">
                    {t.resume.savedToProfileBadge}
                  </span>
                </>
              )}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {notice && (
            <span
              className={`hidden md:inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-md ${
                notice.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
              }`}
            >
              {notice.type === 'success' && <Check className="w-3.5 h-3.5" />}
              <span>{notice.text}</span>
            </span>
          )}

          {/* Print Button */}
          <button
            type="button"
            onClick={() => void handleExport('pdf')}
            title={t.resume.print}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t.resume.print}</span>
          </button>

          {/* Multi-Format Download Dropdown (Word / PDF / PNG / JPG) */}
          <div ref={downloadRef} className="relative">
            <button
              type="button"
              disabled={Boolean(exportingFormat)}
              aria-busy={Boolean(exportingFormat)}
              onClick={() => setDownloadMenuOpen((prev) => !prev)}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {exportingFormat ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{exportingFormat ? t.resume.downloading : t.resume.download}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-80" />
            </button>

            <AnimatePresence>
              {downloadMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={{ duration: 0.14 }}
                  className="absolute end-0 top-full mt-2 w-56 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-1.5 z-40"
                >
                  <button
                    type="button"
                    onClick={() => void handleExport('pdf')}
                    className="w-full px-3 py-2 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-start"
                  >
                    <FileCheck2 className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                    <span>{t.resume.downloadPdf}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExport('docx')}
                    className="w-full px-3 py-2 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-start"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>{t.resume.downloadWord}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExport('png')}
                    className="w-full px-3 py-2 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-start"
                  >
                    <FileImage className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>{t.resume.downloadPng}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExport('jpg')}
                    className="w-full px-3 py-2 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-start"
                  >
                    <ImageIcon className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>{t.resume.downloadJpg}</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Export Notice on smaller screens */}
      {notice && (
        <div
          className={`no-print md:hidden flex items-center gap-2 text-xs font-medium px-3.5 py-2 rounded-lg border ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/50 dark:border-emerald-900 dark:text-emerald-300'
              : 'bg-red-50 border-red-200 text-red-700 dark:bg-red-950/50 dark:border-red-900 dark:text-red-300'
          }`}
        >
          {notice.type === 'success' && <Check className="w-3.5 h-3.5 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Tablet / Mobile Edit-Preview Switcher */}
      <div className="no-print lg:hidden inline-flex p-1 rounded-xl bg-slate-200/80 dark:bg-slate-800 w-full">
        <button
          type="button"
          onClick={() => setMobilePane('edit')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors ${
            mobilePane === 'edit'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {t.resume.editMode}
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('preview')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors ${
            mobilePane === 'preview'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {t.resume.previewMode}
        </button>
      </div>

      {/* Split Workspace: Left Control Card + Right A4 Live Preview */}
      <div className="no-print flex flex-col lg:flex-row items-start gap-6">
        {/* LEFT CONTROL PANEL */}
        <aside
          className={`w-full lg:w-[370px] xl:w-[400px] shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4 ${
            mobilePane === 'preview' ? 'hidden lg:block' : 'block'
          }`}
        >
          {editingSection ? (
            renderFocusedEditor()
          ) : (
            <>
              {/* Active Template Card */}
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    style={{ backgroundColor: activeResume.accentColor }}
                    className="w-8 h-10 rounded-md shrink-0 flex items-center justify-center text-white text-[10px] font-bold"
                  >
                    A4
                  </div>
                  <div className="min-w-0 text-start">
                    <p className="text-[10px] font-bold tracking-wider uppercase text-slate-400">
                      {t.resume.activeTemplate}
                    </p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {activeTemplateMeta.name}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    flushAutosave(true);
                    setChooserMode('switch');
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors shrink-0 whitespace-nowrap"
                >
                  <ArrowRightLeft className="w-3 h-3" />
                  <span>{t.resume.changeTemplate}</span>
                </button>
              </div>

              {/* Layout / Design Tabs */}
              <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setStudioTab('layout')}
                  className={`py-2 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors ${
                    studioTab === 'layout'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <LayoutTemplate className="w-3.5 h-3.5" />
                  <span>{t.resume.layoutTab}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStudioTab('design')}
                  className={`py-2 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors ${
                    studioTab === 'design'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span>{t.resume.designTab}</span>
                </button>
              </div>

              {studioTab === 'layout' ? (
                <div className="space-y-4 text-start">
                  {/* Main Column */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold tracking-wider uppercase text-slate-400">
                        {t.resume.mainColumn}
                      </span>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setAddMenuCol(addMenuCol === 'main' ? null : 'main')}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{t.resume.addSection}</span>
                        </button>

                        {addMenuCol === 'main' && (
                          <div className="absolute end-0 top-full mt-1 w-48 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg p-1 z-30">
                            {unusedSections.length === 0 ? (
                              <p className="px-2.5 py-1.5 text-xs text-slate-500">
                                {t.resume.allSectionsAdded}
                              </p>
                            ) : (
                              unusedSections.map((secId) => (
                                <button
                                  key={secId}
                                  type="button"
                                  onClick={() => addSectionToColumn('main', secId)}
                                  className="w-full px-2.5 py-1.5 text-xs font-medium text-start text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded flex items-center gap-2"
                                >
                                  {sectionIconMap[secId]}
                                  <span>{sectionLabelMap[secId]}</span>
                                </button>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Contact Details always quick editable */}
                    <button
                      type="button"
                      onClick={() => setEditingSection('contact')}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-blue-400/70 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
                    >
                      <span className="flex items-center gap-2.5">
                        <User className="w-4 h-4 text-slate-400" />
                        <span>{t.resume.sections.contact}</span>
                      </span>
                      <Pencil className="w-3.5 h-3.5 text-slate-400" />
                    </button>

                    <div className="space-y-1.5">
                      {activeResume.mainColumn.map((secId, idx) =>
                        renderSectionRow('main', secId, idx, activeResume.mainColumn.length)
                      )}
                    </div>
                  </div>

                  {/* Side Column */}
                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold tracking-wider uppercase text-slate-400">
                        {t.resume.sideColumn}
                      </span>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setAddMenuCol(addMenuCol === 'side' ? null : 'side')}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{t.resume.addSection}</span>
                        </button>

                        {addMenuCol === 'side' && (
                          <div className="absolute end-0 top-full mt-1 w-48 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg p-1 z-30">
                            {unusedSections.length === 0 ? (
                              <p className="px-2.5 py-1.5 text-xs text-slate-500">
                                {t.resume.allSectionsAdded}
                              </p>
                            ) : (
                              unusedSections.map((secId) => (
                                <button
                                  key={secId}
                                  type="button"
                                  onClick={() => addSectionToColumn('side', secId)}
                                  className="w-full px-2.5 py-1.5 text-xs font-medium text-start text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded flex items-center gap-2"
                                >
                                  {sectionIconMap[secId]}
                                  <span>{sectionLabelMap[secId]}</span>
                                </button>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      {activeResume.sideColumn.map((secId, idx) =>
                        renderSectionRow('side', secId, idx, activeResume.sideColumn.length)
                      )}
                    </div>
                  </div>

                  {/* Add-ons: Cover Letter, Availability, Page Numbers, Compact Spacing, Signature */}
                  <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <p className="text-[11px] font-bold tracking-wider uppercase text-slate-400">
                      {t.resume.addOns}
                    </p>

                    {/* 1. Cover Letter */}
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {t.resume.coverLetterTitle}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {t.resume.coverLetterSubtitle}
                            </p>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={activeResume.coverLetterEnabled}
                          onChange={(e) =>
                            updateActiveResume((cur) => ({
                              ...cur,
                              coverLetterEnabled: e.target.checked,
                            }))
                          }
                          aria-label={t.resume.coverLetterTitle}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                        />
                      </div>

                      {activeResume.coverLetterEnabled && (
                        <button
                          type="button"
                          onClick={() => setEditingSection('coverLetter')}
                          className="w-full py-1.5 px-3 text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-lg transition-colors"
                        >
                          {t.resume.editCoverLetter}
                        </button>
                      )}
                    </div>

                    {/* 2. Availability Status */}
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CalendarCheck2 className="w-4 h-4 text-slate-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {t.resume.availabilityTitle}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {t.resume.availabilitySubtitle}
                            </p>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={activeResume.availabilityEnabled}
                          onChange={(e) =>
                            updateActiveResume((cur) => ({
                              ...cur,
                              availabilityEnabled: e.target.checked,
                            }))
                          }
                          aria-label={t.resume.availabilityTitle}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                        />
                      </div>

                      {activeResume.availabilityEnabled && (
                        <input
                          type="text"
                          value={activeResume.availabilityText}
                          onChange={(e) =>
                            updateActiveResume((cur) => ({
                              ...cur,
                              availabilityText: e.target.value,
                            }))
                          }
                          placeholder={t.resume.availabilityPlaceholder}
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                        />
                      )}
                    </div>

                    {/* 3. Page Numbers */}
                    <label className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-3 cursor-pointer">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Hash className="w-4 h-4 text-slate-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {t.resume.pageNumbersTitle}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {t.resume.pageNumbersSubtitle}
                          </p>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={activeResume.showPageNumbers}
                        onChange={(e) =>
                          updateActiveResume((cur) => ({
                            ...cur,
                            showPageNumbers: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                    </label>

                    {/* 4. Compact A4 Density */}
                    <label className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-3 cursor-pointer">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Minimize2 className="w-4 h-4 text-slate-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {t.resume.compactDensityTitle}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {t.resume.compactDensitySubtitle}
                          </p>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={activeResume.compactDensity}
                        onChange={(e) =>
                          updateActiveResume((cur) => ({
                            ...cur,
                            compactDensity: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                    </label>

                    {/* 5. Declaration & Signature */}
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PenTool className="w-4 h-4 text-slate-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {t.resume.signatureTitle}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {t.resume.signatureSubtitle}
                            </p>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={activeResume.signatureEnabled}
                          onChange={(e) =>
                            updateActiveResume((cur) => ({
                              ...cur,
                              signatureEnabled: e.target.checked,
                            }))
                          }
                          aria-label={t.resume.signatureTitle}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                        />
                      </div>

                      {activeResume.signatureEnabled && (
                        <input
                          type="text"
                          value={activeResume.signatureNote}
                          onChange={(e) =>
                            updateActiveResume((cur) => ({
                              ...cur,
                              signatureNote: e.target.value,
                            }))
                          }
                          placeholder={t.resume.signaturePlaceholder}
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                        />
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/60 rounded-lg p-3">
                    {t.resume.clickToEditHint}
                  </p>
                </div>
              ) : (
                /* DESIGN TAB */
                <div className="space-y-4 text-start">
                  {/* Accent Color */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.resume.accentColor}
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {RESUME_ACCENT_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() =>
                            updateActiveResume((cur) => ({ ...cur, accentColor: hex }))
                          }
                          style={{ backgroundColor: hex }}
                          aria-label={hex}
                          className={`w-7 h-7 rounded-full border-2 transition-transform ${
                            activeResume.accentColor.toLowerCase() === hex.toLowerCase()
                              ? 'scale-110 border-white ring-2 ring-blue-600'
                              : 'border-white/70 dark:border-slate-800 hover:scale-105'
                          }`}
                        />
                      ))}
                      <input
                        type="color"
                        value={activeResume.accentColor}
                        onChange={(e) =>
                          updateActiveResume((cur) => ({ ...cur, accentColor: e.target.value }))
                        }
                        title={t.resume.customColor}
                        className="w-7 h-7 rounded-full border border-slate-300 dark:border-slate-700 bg-transparent p-0"
                      />
                    </div>
                  </div>

                  {/* Column Mode */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.resume.columnsLabel}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: '2-col', label: t.resume.twoColumns },
                          { id: '1-col', label: t.resume.oneColumn },
                        ] as { id: ResumeColumnMode; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateActiveResume((cur) => ({ ...cur, columnMode: opt.id }))
                          }
                          className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors ${
                            activeResume.columnMode === opt.id
                              ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                              : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Typography */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.resume.typography}
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'sans', label: t.resume.fontSans },
                          { id: 'serif', label: t.resume.fontSerif },
                          { id: 'mono', label: t.resume.fontMono },
                        ] as { id: ResumeFontStyle; label: string }[]
                      ).map((font) => (
                        <button
                          key={font.id}
                          type="button"
                          onClick={() =>
                            updateActiveResume((cur) => ({ ...cur, fontStyle: font.id }))
                          }
                          className={`py-2 px-2 text-xs font-medium rounded-lg border transition-colors truncate ${
                            activeResume.fontStyle === font.id
                              ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                              : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {font.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Document Language */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-slate-400" />
                      <span>{t.resume.documentLanguage}</span>
                    </label>
                    <select
                      value={activeResume.documentLanguage}
                      onChange={(e) =>
                        updateActiveResume((cur) => ({
                          ...cur,
                          documentLanguage: e.target.value as LanguageCode,
                        }))
                      }
                      className="w-full px-3 py-2 text-xs font-medium bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    >
                      {SUPPORTED_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.nativeLabel}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Profile Photo Toggle */}
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span>{t.resume.showPhoto}</span>
                      <input
                        type="checkbox"
                        checked={activeResume.showPhoto}
                        onChange={(e) =>
                          updateActiveResume((cur) => ({ ...cur, showPhoto: e.target.checked }))
                        }
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                    </label>
                  </div>
                </div>
              )}
            </>
          )}
        </aside>

        {/* RIGHT LIVE A4 RESUME CANVAS */}
        <section
          className={`flex-1 min-w-0 w-full ${
            mobilePane === 'edit' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="bg-slate-200/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-6 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
              <span className="font-mono tabular-nums">
                {previewPageCount} × A4
              </span>
              <span className="truncate">{activeTemplateMeta.name}</span>
            </div>
            <ScaledResumeFrame pageCount={previewPageCount}>
              <ResumeSheet
                resume={activeResume}
                interactive
                activeSection={editingSection}
                onPageCountChange={setPreviewPageCount}
                onSelectSection={(sec) => {
                  setEditingSection(sec);
                  setMobilePane('edit');
                }}
              />
            </ScaledResumeFrame>
          </div>
        </section>
      </div>

      {/* PRINT-ONLY UNSCALED A4 SHEET FOR CRISP PDF/PRINT */}
      <div className="hidden print:block">
        <ResumeSheet resume={activeResume} interactive={false} id="resume-print-sheet-export" />
      </div>

      {myResumesModal}
      {greenAutosaveNotification}
    </div>
  );
}
