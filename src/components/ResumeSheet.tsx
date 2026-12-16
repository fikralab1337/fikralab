import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Globe, Mail, MapPin, Phone, User } from 'lucide-react';
import { getResumeSectionLabels } from '../core/resumeExport';
import type { ResumeDocument, ResumeSectionId } from '../core/resumeTypes';

export type EditableResumeSection = ResumeSectionId | 'contact' | 'coverLetter';

interface ResumeSheetProps {
  resume: ResumeDocument;
  interactive?: boolean;
  activeSection?: EditableResumeSection | null;
  onSelectSection?: (section: EditableResumeSection) => void;
  id?: string;
  measureMultiPage?: boolean;
  onPageCountChange?: (count: number) => void;
}

interface AtomicBlock {
  key: string;
  section: EditableResumeSection;
  render: (darkBg: boolean) => React.ReactNode;
}

const A4_SAFE_PRINT_PX = 1005;

function getSafeAccent(hex: string): string {
  return /^#[0-9a-fA-F]{6}$/.test((hex || '').trim()) ? hex.trim() : '#1D4ED8';
}

function getSoftTint(hex: string, alpha = 0.08): string {
  const safe = getSafeAccent(hex).slice(1);
  const r = parseInt(safe.slice(0, 2), 16);
  const g = parseInt(safe.slice(2, 4), 16);
  const b = parseInt(safe.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function areIndexGroupsEqual(a: number[][], b: number[][]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].length !== b[i].length) return false;
    for (let j = 0; j < a[i].length; j += 1) {
      if (a[i][j] !== b[i][j]) return false;
    }
  }
  return true;
}

export function ResumeSheet({
  resume,
  interactive = false,
  activeSection = null,
  onSelectSection,
  id = 'resume-print-sheet',
  measureMultiPage = true,
  onPageCountChange,
}: ResumeSheetProps) {
  const isRtl = resume.documentLanguage === 'ar';
  const labels = getResumeSectionLabels(resume.documentLanguage);
  const accent = getSafeAccent(resume.accentColor);
  const fullName = `${resume.firstName} ${resume.lastName}`.trim() || labels.unnamed;
  const initials = `${(resume.firstName || 'F').slice(0, 1)}${(resume.lastName || 'L').slice(0, 1)}`.toUpperCase();
  const compact = Boolean(resume.compactDensity);

  const fontClass =
    resume.fontStyle === 'serif'
      ? 'font-serif'
      : resume.fontStyle === 'mono'
        ? 'font-mono'
        : '';

  const darkHeaderBand =
    resume.templateId === 'berlin' ||
    resume.templateId === 'executive' ||
    resume.templateId === 'atelier' ||
    resume.templateId === 'nexus';
  const fullColorSidebar = resume.templateId === 'paris';
  const tintedSidebar =
    resume.templateId === 'berlin' ||
    resume.templateId === 'executive' ||
    resume.templateId === 'nexus';
  const sidebarOnLeft =
    resume.templateId === 'berlin' ||
    resume.templateId === 'paris' ||
    resume.templateId === 'executive';
  const isAtsClassic = resume.templateId === 'ats-classic';
  const isAtsModern = resume.templateId === 'ats-modern';
  const isHorizon = resume.templateId === 'horizon';
  const isTwoCol = resume.columnMode === '2-col' || fullColorSidebar;

  const contactItems = useMemo(
    () =>
      (
        [
          resume.email.trim()
            ? { icon: <Mail className="w-3.5 h-3.5 shrink-0" />, val: resume.email.trim() }
            : null,
          resume.phone.trim()
            ? { icon: <Phone className="w-3.5 h-3.5 shrink-0" />, val: resume.phone.trim() }
            : null,
          resume.location.trim()
            ? { icon: <MapPin className="w-3.5 h-3.5 shrink-0" />, val: resume.location.trim() }
            : null,
          resume.linkedin.trim()
            ? { icon: <Globe className="w-3.5 h-3.5 shrink-0" />, val: resume.linkedin.trim() }
            : null,
          resume.website.trim()
            ? { icon: <Globe className="w-3.5 h-3.5 shrink-0" />, val: resume.website.trim() }
            : null,
        ].filter(Boolean) as { icon: React.ReactNode; val: string }[]
      ),
    [resume.email, resume.phone, resume.location, resume.linkedin, resume.website]
  );

  const wrapEditable = useCallback(
    (sectionKey: EditableResumeSection, content: React.ReactNode, className = '') => {
      if (!interactive || !onSelectSection) {
        return <div className={className}>{content}</div>;
      }
      const selected = activeSection === sectionKey;
      return (
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelectSection(sectionKey)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectSection(sectionKey);
            }
          }}
          className={`rounded-md transition-all cursor-pointer -mx-2 px-2 py-0.5 ${
            selected
              ? 'ring-2 ring-blue-500/80 bg-blue-50/35'
              : 'hover:ring-1 hover:ring-blue-400/60 hover:bg-blue-50/20'
          } ${className}`}
        >
          {content}
        </div>
      );
    },
    [interactive, onSelectSection, activeSection]
  );

  const renderSectionHeading = useCallback(
    (title: string, darkBg: boolean) => {
      if (isAtsModern && !darkBg) {
        return (
          <h3
            style={{ color: accent, borderColor: accent }}
            className={`${
              compact ? 'text-[10.5px]' : 'text-[11px]'
            } font-bold tracking-wider uppercase border-s-[3px] ps-2 border-b pb-1`}
          >
            {title}
          </h3>
        );
      }
      return (
        <h3
          style={{
            color: darkBg ? '#ffffff' : isAtsClassic ? '#0f172a' : accent,
            borderColor: darkBg ? 'rgba(255,255,255,0.3)' : isAtsClassic ? '#334155' : accent,
          }}
          className={`${
            compact ? 'text-[10.5px]' : 'text-[11px]'
          } font-bold tracking-wider uppercase border-b pb-1`}
        >
          {title}
        </h3>
      );
    },
    [accent, compact, isAtsClassic, isAtsModern]
  );

  // Build atomic unbreakable visual blocks for each column so Page 1 -> Page 2+ splits cleanly
  const buildColumnBlocks = useCallback(
    (sectionIds: ResumeSectionId[], includeSignature: boolean): AtomicBlock[] => {
      const blocks: AtomicBlock[] = [];
      const textBody = compact ? 'text-[11.5px] leading-snug' : 'text-[12px] leading-relaxed';
      const textTitle = compact ? 'text-[12.5px] leading-snug' : 'text-[13px] leading-snug';
      const textSub = compact ? 'text-[11px]' : 'text-[11.5px]';

      const colorPalette = (darkBg: boolean) => ({
        title: darkBg ? 'text-white' : 'text-slate-900',
        sub: darkBg ? 'text-white/80' : 'text-slate-500',
        body: darkBg ? 'text-white/90' : 'text-slate-700',
      });

      for (const sectionId of sectionIds) {
        if (sectionId === 'summary') {
          if (!resume.summary.trim() && !interactive) continue;
          blocks.push({
            key: 'summary',
            section: 'summary',
            render: (darkBg) => {
              const p = colorPalette(darkBg);
              return wrapEditable(
                'summary',
                <section className="space-y-1.5 a4-avoid-break">
                  {renderSectionHeading(labels.summary, darkBg)}
                  <p className={`${textBody} whitespace-pre-line ${p.body}`}>
                    {resume.summary.trim() || labels.emptySummary}
                  </p>
                </section>
              );
            },
          });
        } else if (sectionId === 'experience') {
          if (resume.experiences.length === 0 && !interactive) continue;
          if (resume.experiences.length === 0) {
            blocks.push({
              key: 'experience-empty',
              section: 'experience',
              render: (darkBg) =>
                wrapEditable(
                  'experience',
                  <section className="space-y-1.5">
                    {renderSectionHeading(labels.experience, darkBg)}
                    <p className={`text-xs italic ${colorPalette(darkBg).sub}`}>
                      {labels.emptyExperience}
                    </p>
                  </section>
                ),
            });
          } else {
            resume.experiences.forEach((exp, idx) => {
              const range = [exp.startDate, exp.current ? labels.present : exp.endDate]
                .filter(Boolean)
                .join(' – ');
              blocks.push({
                key: `exp-${exp.id}`,
                section: 'experience',
                render: (darkBg) => {
                  const p = colorPalette(darkBg);
                  return wrapEditable(
                    'experience',
                    <div className="space-y-2 a4-avoid-break">
                      {idx === 0 && renderSectionHeading(labels.experience, darkBg)}
                      <div className="space-y-0.5">
                        <p className={`${textTitle} font-bold ${p.title}`}>{exp.role || labels.roleFallback}</p>
                        <p className={`${textSub} font-medium ${p.sub}`}>
                          {[exp.company, exp.location, range].filter(Boolean).join(' · ')}
                        </p>
                        {exp.description.trim() && (
                          <p className={`${textBody} whitespace-pre-line pt-0.5 ${p.body}`}>
                            {exp.description}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                },
              });
            });
          }
        } else if (sectionId === 'projects') {
          if (resume.projects.length === 0 && !interactive) continue;
          if (resume.projects.length === 0) {
            blocks.push({
              key: 'projects-empty',
              section: 'projects',
              render: (darkBg) =>
                wrapEditable(
                  'projects',
                  <section className="space-y-1.5">
                    {renderSectionHeading(labels.projects, darkBg)}
                    <p className={`text-xs italic ${colorPalette(darkBg).sub}`}>
                      {labels.emptyProjects}
                    </p>
                  </section>
                ),
            });
          } else {
            resume.projects.forEach((prj, idx) => {
              blocks.push({
                key: `prj-${prj.id}`,
                section: 'projects',
                render: (darkBg) => {
                  const p = colorPalette(darkBg);
                  return wrapEditable(
                    'projects',
                    <div className="space-y-2 a4-avoid-break">
                      {idx === 0 && renderSectionHeading(labels.projects, darkBg)}
                      <div className="space-y-0.5">
                        <p className={`${textTitle} font-bold ${p.title}`}>{prj.name || labels.projectFallback}</p>
                        <p className={`${textSub} font-medium ${p.sub}`}>
                          {[prj.role, prj.date, prj.url].filter(Boolean).join(' · ')}
                        </p>
                        {prj.description.trim() && (
                          <p className={`${textBody} whitespace-pre-line pt-0.5 ${p.body}`}>
                            {prj.description}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                },
              });
            });
          }
        } else if (sectionId === 'education') {
          if (resume.education.length === 0 && !interactive) continue;
          if (resume.education.length === 0) {
            blocks.push({
              key: 'education-empty',
              section: 'education',
              render: (darkBg) =>
                wrapEditable(
                  'education',
                  <section className="space-y-1.5">
                    {renderSectionHeading(labels.education, darkBg)}
                    <p className={`text-xs italic ${colorPalette(darkBg).sub}`}>
                      {labels.emptyEducation}
                    </p>
                  </section>
                ),
            });
          } else {
            resume.education.forEach((edu, idx) => {
              const range = [edu.startDate, edu.endDate].filter(Boolean).join(' – ');
              blocks.push({
                key: `edu-${edu.id}`,
                section: 'education',
                render: (darkBg) => {
                  const p = colorPalette(darkBg);
                  return wrapEditable(
                    'education',
                    <div className="space-y-2 a4-avoid-break">
                      {idx === 0 && renderSectionHeading(labels.education, darkBg)}
                      <div className="space-y-0.5">
                        <p className={`${textTitle} font-bold ${p.title}`}>
                          {edu.degree || labels.degreeFallback}
                        </p>
                        <p className={`${textSub} font-medium ${p.sub}`}>
                          {[edu.school, edu.location, range].filter(Boolean).join(' · ')}
                        </p>
                        {edu.details.trim() && (
                          <p className={`${textBody} ${p.body}`}>{edu.details}</p>
                        )}
                      </div>
                    </div>
                  );
                },
              });
            });
          }
        } else if (sectionId === 'skills') {
          if (resume.skills.length === 0 && !interactive) continue;
          blocks.push({
            key: 'skills',
            section: 'skills',
            render: (darkBg) => {
              const p = colorPalette(darkBg);
              return wrapEditable(
                'skills',
                <section className="space-y-1.5 a4-avoid-break">
                  {renderSectionHeading(labels.skills, darkBg)}
                  {resume.skills.length === 0 ? (
                    <p className={`text-xs italic ${p.sub}`}>{labels.emptySkills}</p>
                  ) : (
                    <ul className="space-y-1">
                      {resume.skills.map((sk) => (
                        <li
                          key={sk.id}
                          className={`${textBody} flex items-center justify-between gap-2 ${p.body}`}
                        >
                          <span>• {sk.name || labels.skillFallback}</span>
                          {sk.level && <span className={`text-[10.5px] ${p.sub}`}>{sk.level}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            },
          });
        } else if (sectionId === 'languages') {
          if (resume.languages.length === 0 && !interactive) continue;
          blocks.push({
            key: 'languages',
            section: 'languages',
            render: (darkBg) => {
              const p = colorPalette(darkBg);
              return wrapEditable(
                'languages',
                <section className="space-y-1.5 a4-avoid-break">
                  {renderSectionHeading(labels.languages, darkBg)}
                  {resume.languages.length === 0 ? (
                    <p className={`text-xs italic ${p.sub}`}>{labels.emptyLanguages}</p>
                  ) : (
                    <ul className="space-y-1">
                      {resume.languages.map((lg) => (
                        <li
                          key={lg.id}
                          className={`${textBody} flex items-center justify-between gap-2 ${p.body}`}
                        >
                          <span className="font-medium">{lg.name}</span>
                          {lg.level && <span className={`text-[10.5px] ${p.sub}`}>{lg.level}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            },
          });
        } else if (sectionId === 'certifications') {
          if (resume.certifications.length === 0 && !interactive) continue;
          blocks.push({
            key: 'certifications',
            section: 'certifications',
            render: (darkBg) => {
              const p = colorPalette(darkBg);
              return wrapEditable(
                'certifications',
                <section className="space-y-1.5 a4-avoid-break">
                  {renderSectionHeading(labels.certifications, darkBg)}
                  {resume.certifications.length === 0 ? (
                    <p className={`text-xs italic ${p.sub}`}>{labels.emptyCertifications}</p>
                  ) : (
                    <div className="space-y-1.5">
                      {resume.certifications.map((cert) => (
                        <div key={cert.id} className={textBody}>
                          <p className={`font-semibold ${p.title}`}>{cert.name}</p>
                          <p className={`text-[10.5px] ${p.sub}`}>
                            {[cert.issuer, cert.date].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            },
          });
        } else if (sectionId === 'awards') {
          if (resume.awards.length === 0 && !interactive) continue;
          if (resume.awards.length === 0) {
            blocks.push({
              key: 'awards-empty',
              section: 'awards',
              render: (darkBg) =>
                wrapEditable(
                  'awards',
                  <section className="space-y-1.5">
                    {renderSectionHeading(labels.awards, darkBg)}
                    <p className={`text-xs italic ${colorPalette(darkBg).sub}`}>
                      {labels.emptyAwards}
                    </p>
                  </section>
                ),
            });
          } else {
            resume.awards.forEach((aw, idx) => {
              blocks.push({
                key: `aw-${aw.id}`,
                section: 'awards',
                render: (darkBg) => {
                  const p = colorPalette(darkBg);
                  return wrapEditable(
                    'awards',
                    <div className="space-y-1.5 a4-avoid-break">
                      {idx === 0 && renderSectionHeading(labels.awards, darkBg)}
                      <div>
                        <p className={`${textTitle} font-semibold ${p.title}`}>
                          {aw.title || labels.awardFallback}
                        </p>
                        <p className={`${textSub} ${p.sub}`}>
                          {[aw.issuer, aw.date].filter(Boolean).join(' · ')}
                        </p>
                        {aw.details.trim() && <p className={`${textBody} ${p.body}`}>{aw.details}</p>}
                      </div>
                    </div>
                  );
                },
              });
            });
          }
        } else if (sectionId === 'volunteering') {
          if (resume.volunteering.length === 0 && !interactive) continue;
          if (resume.volunteering.length === 0) {
            blocks.push({
              key: 'volunteering-empty',
              section: 'volunteering',
              render: (darkBg) =>
                wrapEditable(
                  'volunteering',
                  <section className="space-y-1.5">
                    {renderSectionHeading(labels.volunteering, darkBg)}
                    <p className={`text-xs italic ${colorPalette(darkBg).sub}`}>
                      {labels.emptyVolunteering}
                    </p>
                  </section>
                ),
            });
          } else {
            resume.volunteering.forEach((vol, idx) => {
              const range = [vol.startDate, vol.endDate].filter(Boolean).join(' – ');
              blocks.push({
                key: `vol-${vol.id}`,
                section: 'volunteering',
                render: (darkBg) => {
                  const p = colorPalette(darkBg);
                  return wrapEditable(
                    'volunteering',
                    <div className="space-y-1.5 a4-avoid-break">
                      {idx === 0 && renderSectionHeading(labels.volunteering, darkBg)}
                      <div className="space-y-0.5">
                        <p className={`${textTitle} font-bold ${p.title}`}>
                          {vol.role || vol.organization || labels.volunteerFallback}
                        </p>
                        <p className={`${textSub} ${p.sub}`}>
                          {[vol.organization, range].filter(Boolean).join(' · ')}
                        </p>
                        {vol.description.trim() && (
                          <p className={`${textBody} whitespace-pre-line ${p.body}`}>
                            {vol.description}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                },
              });
            });
          }
        } else if (sectionId === 'publications') {
          if (resume.publications.length === 0 && !interactive) continue;
          if (resume.publications.length === 0) {
            blocks.push({
              key: 'publications-empty',
              section: 'publications',
              render: (darkBg) =>
                wrapEditable(
                  'publications',
                  <section className="space-y-1.5">
                    {renderSectionHeading(labels.publications, darkBg)}
                    <p className={`text-xs italic ${colorPalette(darkBg).sub}`}>
                      {labels.emptyPublications}
                    </p>
                  </section>
                ),
            });
          } else {
            resume.publications.forEach((pub, idx) => {
              blocks.push({
                key: `pub-${pub.id}`,
                section: 'publications',
                render: (darkBg) => {
                  const p = colorPalette(darkBg);
                  return wrapEditable(
                    'publications',
                    <div className="space-y-1.5 a4-avoid-break">
                      {idx === 0 && renderSectionHeading(labels.publications, darkBg)}
                      <div>
                        <p className={`${textTitle} font-semibold ${p.title}`}>
                          {pub.title || labels.publicationFallback}
                        </p>
                        <p className={`${textSub} ${p.sub}`}>
                          {[pub.publisher, pub.date, pub.url].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    </div>
                  );
                },
              });
            });
          }
        } else if (sectionId === 'references') {
          if (resume.references.length === 0 && !interactive) continue;
          blocks.push({
            key: 'references',
            section: 'references',
            render: (darkBg) => {
              const p = colorPalette(darkBg);
              return wrapEditable(
                'references',
                <section className="space-y-1.5 a4-avoid-break">
                  {renderSectionHeading(labels.references, darkBg)}
                  {resume.references.length === 0 ? (
                    <p className={`text-xs italic ${p.sub}`}>{labels.emptyReferences}</p>
                  ) : (
                    <div className="space-y-2">
                      {resume.references.map((ref) => (
                        <div key={ref.id} className={textBody}>
                          <p className={`font-semibold ${p.title}`}>{ref.name}</p>
                          <p className={`text-[10.5px] ${p.sub}`}>
                            {[ref.role, ref.contact].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            },
          });
        } else if (sectionId === 'interests') {
          if (resume.interests.length === 0 && !interactive) continue;
          blocks.push({
            key: 'interests',
            section: 'interests',
            render: (darkBg) => {
              const p = colorPalette(darkBg);
              return wrapEditable(
                'interests',
                <section className="space-y-1.5 a4-avoid-break">
                  {renderSectionHeading(labels.interests, darkBg)}
                  <p className={`${textBody} ${p.body}`}>
                    {resume.interests.filter(Boolean).join(' · ') || labels.emptyInterests}
                  </p>
                </section>
              );
            },
          });
        } else if (sectionId === 'custom') {
          if (!resume.customSectionTitle.trim() && !resume.customSectionBody.trim() && !interactive) {
            continue;
          }
          blocks.push({
            key: 'custom',
            section: 'custom',
            render: (darkBg) => {
              const p = colorPalette(darkBg);
              return wrapEditable(
                'custom',
                <section className="space-y-1.5 a4-avoid-break">
                  {renderSectionHeading(resume.customSectionTitle.trim() || labels.custom, darkBg)}
                  <p className={`${textBody} whitespace-pre-line ${p.body}`}>
                    {resume.customSectionBody.trim() || labels.emptyCustom}
                  </p>
                </section>
              );
            },
          });
        }
      }

      if (includeSignature && resume.signatureEnabled && resume.signatureNote.trim()) {
        blocks.push({
          key: 'signature-note',
          section: 'contact',
          render: (darkBg) => {
            const p = colorPalette(darkBg);
            return (
              <div className="pt-3 mt-2 border-t border-slate-200 a4-avoid-break">
                <p className={`text-[11px] italic ${p.sub}`}>{resume.signatureNote.trim()}</p>
              </div>
            );
          },
        });
      }

      return blocks;
    },
    [
      compact,
      interactive,
      labels,
      renderSectionHeading,
      resume.awards,
      resume.certifications,
      resume.customSectionBody,
      resume.customSectionTitle,
      resume.education,
      resume.experiences,
      resume.interests,
      resume.languages,
      resume.projects,
      resume.publications,
      resume.references,
      resume.signatureEnabled,
      resume.signatureNote,
      resume.skills,
      resume.summary,
      resume.volunteering,
      wrapEditable,
    ]
  );

  const mainBlocks = useMemo(
    () =>
      buildColumnBlocks(
        isTwoCol ? resume.mainColumn : [...resume.mainColumn, ...resume.sideColumn],
        true
      ),
    [buildColumnBlocks, isTwoCol, resume.mainColumn, resume.sideColumn]
  );

  const sideBlocks = useMemo(
    () => (isTwoCol ? buildColumnBlocks(resume.sideColumn, false) : []),
    [buildColumnBlocks, isTwoCol, resume.sideColumn]
  );

  const renderPhotoAvatar = (sizeClass = 'w-20 h-20') => {
    if (!resume.showPhoto) return null;
    if (resume.photoUrl) {
      return (
        <img
          src={resume.photoUrl}
          alt={fullName}
          className={`${sizeClass} rounded-full object-cover border-2 shrink-0`}
          style={{ borderColor: darkHeaderBand || fullColorSidebar ? '#ffffff' : accent }}
        />
      );
    }
    return (
      <div
        className={`${sizeClass} rounded-full border-2 flex items-center justify-center shrink-0 ${
          darkHeaderBand || fullColorSidebar
            ? 'bg-white/15 border-white/60 text-white'
            : 'bg-slate-100 border-slate-300 text-slate-400'
        }`}
      >
        <User className="w-7 h-7" />
      </div>
    );
  };

  const renderFullHeader = () => {
    if (fullColorSidebar) return null;

    if (isHorizon) {
      return (
        <header className="px-9 py-6 shrink-0 border-b border-slate-200">
          {wrapEditable(
            'contact',
            <div className="flex items-start justify-between gap-6">
              <div className="flex items-center gap-4 min-w-0 flex-1">
                {renderPhotoAvatar('w-16 h-16')}
                <div className="space-y-1 min-w-0">
                  <h1 className="text-[28px] font-bold leading-tight tracking-tight text-slate-900">
                    {fullName}
                  </h1>
                  {resume.jobTitle.trim() && (
                    <p style={{ color: accent }} className="text-[14px] font-semibold">
                      {resume.jobTitle}
                    </p>
                  )}
                  {resume.availabilityEnabled && resume.availabilityText.trim() && (
                    <p
                      style={{ color: accent, borderColor: accent }}
                      className="inline-block text-[10.5px] font-semibold border-s-2 ps-2 mt-0.5"
                    >
                      {resume.availabilityText.trim()}
                    </p>
                  )}
                </div>
              </div>
              {contactItems.length > 0 && (
                <div className="text-end space-y-1 text-[11px] text-slate-600 shrink-0 max-w-[230px]">
                  {contactItems.map((c, idx) => (
                    <div key={idx} className="flex items-center justify-end gap-1.5">
                      <span className="truncate">{c.val}</span>
                      <span style={{ color: accent }}>{c.icon}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </header>
      );
    }

    return (
      <header
        style={darkHeaderBand ? { backgroundColor: accent } : undefined}
        className={`px-9 ${compact ? 'py-5' : 'py-6.5'} shrink-0 ${
          darkHeaderBand ? 'text-white' : isAtsClassic || isAtsModern ? 'border-b-2' : 'border-b border-slate-200'
        }`}
      >
        {wrapEditable(
          'contact',
          <div
            className={
              resume.templateId === 'atelier'
                ? 'flex flex-col items-center text-center gap-2'
                : 'flex items-center gap-5'
            }
          >
            {resume.templateId === 'atelier' && !resume.showPhoto && (
              <div className="w-10 h-10 rounded-lg border border-white/40 bg-white/10 flex items-center justify-center text-xs font-bold tracking-wider text-white">
                {initials}
              </div>
            )}

            {resume.templateId !== 'atelier' && renderPhotoAvatar('w-20 h-20')}

            <div className="min-w-0 flex-1 space-y-1">
              <h1
                className={`text-[28px] font-bold leading-tight tracking-tight ${
                  darkHeaderBand ? 'text-white' : 'text-slate-900'
                }`}
              >
                {fullName}
              </h1>
              {resume.jobTitle.trim() && (
                <p
                  style={!darkHeaderBand ? { color: isAtsClassic ? '#334155' : accent } : undefined}
                  className={`text-[14px] font-semibold ${
                    darkHeaderBand ? 'text-white/90' : ''
                  }`}
                >
                  {resume.jobTitle}
                </p>
              )}

              {resume.availabilityEnabled && resume.availabilityText.trim() && (
                <p
                  style={{
                    color: darkHeaderBand ? '#E0F2FE' : accent,
                    borderColor: darkHeaderBand ? 'rgba(255,255,255,0.45)' : accent,
                  }}
                  className="inline-block text-[10.5px] font-semibold border-s-2 ps-2"
                >
                  {resume.availabilityText.trim()}
                </p>
              )}

              {contactItems.length > 0 && (
                <div
                  className={`flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[11px] ${
                    resume.templateId === 'atelier' ? 'justify-center' : ''
                  } ${darkHeaderBand ? 'text-white/85' : 'text-slate-600'}`}
                >
                  {contactItems.map((c, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1.5">
                      {c.icon}
                      <span>{c.val}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </header>
    );
  };

  const renderContinuationHeader = () => (
    <header className="px-9 pt-5 pb-3 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
      <div className="min-w-0">
        <span className="text-[14px] font-bold text-slate-900">{fullName}</span>
        {resume.jobTitle.trim() && (
          <span style={{ color: accent }} className="text-[12px] font-medium ms-2.5">
            {resume.jobTitle.trim()}
          </span>
        )}
      </div>
      {resume.email.trim() && (
        <span className="text-[11px] text-slate-500 truncate">{resume.email.trim()}</span>
      )}
    </header>
  );

  // Off-screen measurement refs
  const headerProbeRef = useRef<HTMLDivElement | null>(null);
  const contProbeRef = useRef<HTMLDivElement | null>(null);
  const parisSideTopRef = useRef<HTMLDivElement | null>(null);
  const parisMainTopRef = useRef<HTMLDivElement | null>(null);
  const mainBlockRefs = useRef<(HTMLDivElement | null)[]>([]);
  const sideBlockRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [mainPageGroups, setMainPageGroups] = useState<number[][]>(() => [
    mainBlocks.map((_, i) => i),
  ]);
  const [sidePageGroups, setSidePageGroups] = useState<number[][]>(() => [
    sideBlocks.map((_, i) => i),
  ]);

  useLayoutEffect(() => {
    if (!measureMultiPage) {
      const m = [mainBlocks.map((_, i) => i)];
      const s = [sideBlocks.map((_, i) => i)];
      setMainPageGroups((prev) => (areIndexGroupsEqual(prev, m) ? prev : m));
      setSidePageGroups((prev) => (areIndexGroupsEqual(prev, s) ? prev : s));
      return;
    }

    const footerReserve = resume.showPageNumbers ? 36 : 16;
    const verticalPad = compact ? 38 : 48;
    const contH = contProbeRef.current?.getBoundingClientRect().height || 44;

    const fullHeaderH = fullColorSidebar
      ? parisMainTopRef.current?.getBoundingClientRect().height || 72
      : headerProbeRef.current?.getBoundingClientRect().height || 132;
    const sideTopH = fullColorSidebar
      ? parisSideTopRef.current?.getBoundingClientRect().height || 200
      : fullHeaderH;

    const pageOneMainAvail = Math.max(240, A4_SAFE_PRINT_PX - fullHeaderH - verticalPad - footerReserve);
    const pageOneSideAvail = Math.max(240, A4_SAFE_PRINT_PX - sideTopH - verticalPad - footerReserve);
    const contAvail = Math.max(240, A4_SAFE_PRINT_PX - contH - verticalPad - footerReserve);

    const paginateBlocks = (
      count: number,
      refs: (HTMLDivElement | null)[],
      firstAvail: number,
      nextAvail: number,
      itemGap: number
    ): number[][] => {
      if (count === 0) return [[]];
      const pagesOut: number[][] = [];
      let curPage: number[] = [];
      let used = 0;

      for (let i = 0; i < count; i += 1) {
        const el = refs[i];
        const h = el?.getBoundingClientRect().height || 40;
        const limit = pagesOut.length === 0 ? firstAvail : nextAvail;
        const added = curPage.length === 0 ? h : h + itemGap;

        if (curPage.length > 0 && used + added > limit) {
          pagesOut.push(curPage);
          curPage = [i];
          used = h;
        } else {
          curPage.push(i);
          used += added;
        }
      }
      if (curPage.length > 0) pagesOut.push(curPage);
      return pagesOut.length > 0 ? pagesOut : [[]];
    };

    const blockGap = compact ? 10 : 14;
    const nextMain = paginateBlocks(
      mainBlocks.length,
      mainBlockRefs.current,
      pageOneMainAvail,
      contAvail,
      blockGap
    );
    const nextSide = isTwoCol
      ? paginateBlocks(
          sideBlocks.length,
          sideBlockRefs.current,
          pageOneSideAvail,
          contAvail,
          blockGap
        )
      : [[]];

    setMainPageGroups((prev) => (areIndexGroupsEqual(prev, nextMain) ? prev : nextMain));
    setSidePageGroups((prev) => (areIndexGroupsEqual(prev, nextSide) ? prev : nextSide));
  }, [
    measureMultiPage,
    mainBlocks,
    sideBlocks,
    isTwoCol,
    fullColorSidebar,
    compact,
    resume.showPageNumbers,
    resume.templateId,
    resume.fontStyle,
    resume.documentLanguage,
    resume.availabilityEnabled,
    resume.availabilityText,
    resume.showPhoto,
    resume.photoUrl,
    contactItems.length,
  ]);

  const resumePageCount = Math.max(mainPageGroups.length, isTwoCol ? sidePageGroups.length : 1, 1);
  const totalPagesCount = resumePageCount + (resume.coverLetterEnabled ? 1 : 0);

  useLayoutEffect(() => {
    onPageCountChange?.(totalPagesCount);
  }, [totalPagesCount, onPageCountChange]);

  const gapClass = compact ? 'space-y-2.5' : 'space-y-3.5';
  const bodyPadClass = compact ? 'py-5' : 'py-6';

  return (
    <div id={id} dir={isRtl ? 'rtl' : 'ltr'} className={`print-sheet-wrapper space-y-6 relative ${fontClass}`}>
      {/* HIDDEN OFF-SCREEN A4 MEASUREMENT PROBE */}
      {measureMultiPage && (
        <div
          aria-hidden="true"
          className="fixed -left-[99999px] top-0 w-[210mm] opacity-0 pointer-events-none select-none overflow-hidden"
        >
          <div ref={headerProbeRef}>{renderFullHeader()}</div>
          <div ref={contProbeRef}>{renderContinuationHeader()}</div>

          {!isTwoCol ? (
            <div className="px-9">
              <div className={gapClass}>
                {mainBlocks.map((blk, i) => (
                  <div
                    key={`probe-m-${blk.key}`}
                    ref={(el) => {
                      mainBlockRefs.current[i] = el;
                    }}
                  >
                    {blk.render(false)}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-12">
              <div className="col-span-4 px-6">
                {fullColorSidebar && (
                  <div ref={parisSideTopRef} className="space-y-4 pb-4">
                    <div className="flex justify-center">{renderPhotoAvatar('w-24 h-24')}</div>
                    <div className="space-y-2">
                      <h3 className="text-[11px] font-bold tracking-wider uppercase border-b pb-1">
                        {labels.contact}
                      </h3>
                      <div className="space-y-1.5 text-[11.5px]">
                        {contactItems.map((c, idx) => (
                          <div key={idx} className="flex items-start gap-2 break-all">
                            <span className="mt-0.5 shrink-0">{c.icon}</span>
                            <span>{c.val}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                <div className={gapClass}>
                  {sideBlocks.map((blk, i) => (
                    <div
                      key={`probe-s-${blk.key}`}
                      ref={(el) => {
                        sideBlockRefs.current[i] = el;
                      }}
                    >
                      {blk.render(fullColorSidebar)}
                    </div>
                  ))}
                </div>
              </div>

              <div className="col-span-8 px-8">
                {fullColorSidebar && (
                  <div ref={parisMainTopRef} className="pb-4 border-b border-slate-200 space-y-1 mb-4">
                    <h1 className="text-[28px] font-bold leading-tight tracking-tight">{fullName}</h1>
                    {resume.jobTitle.trim() && (
                      <p className="text-[14px] font-semibold">{resume.jobTitle}</p>
                    )}
                    {resume.availabilityEnabled && resume.availabilityText.trim() && (
                      <p className="text-[10.5px] font-semibold">{resume.availabilityText.trim()}</p>
                    )}
                  </div>
                )}
                <div className={gapClass}>
                  {mainBlocks.map((blk, i) => (
                    <div
                      key={`probe-m2-${blk.key}`}
                      ref={(el) => {
                        mainBlockRefs.current[i] = el;
                      }}
                    >
                      {blk.render(false)}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* RENDER DISCRETE MULTI-PAGE A4 SHEETS */}
      {Array.from({ length: resumePageCount }).map((_, pageIdx) => {
        const isFirstPage = pageIdx === 0;
        const isLastOverallPage = pageIdx === resumePageCount - 1 && !resume.coverLetterEnabled;
        const pageMainIndices = mainPageGroups[pageIdx] ?? [];
        const pageSideIndices = sidePageGroups[pageIdx] ?? [];

        return (
          <article
            key={`resume-page-${pageIdx}`}
            className={`a4-page-sheet bg-white text-slate-900 border border-slate-200 shadow-sm w-[210mm] min-h-[297mm] mx-auto overflow-hidden flex flex-col text-start ${
              !isLastOverallPage ? 'a4-page-break' : ''
            }`}
          >
            {/* Top Accent Stripe */}
            {(resume.templateId === 'forma' ||
              resume.templateId === 'nordic' ||
              resume.templateId === 'ats-modern' ||
              isHorizon) && (
              <div className="h-1.5 w-full shrink-0" style={{ backgroundColor: accent }} />
            )}

            {/* Header (Full on Page 1, Compact Continuation on Page 2+) */}
            {isFirstPage ? renderFullHeader() : renderContinuationHeader()}

            {/* Page Body */}
            {!isTwoCol ? (
              <div className={`flex-1 px-9 ${bodyPadClass} ${gapClass}`}>
                {pageMainIndices.map((blkIdx) => {
                  const blk = mainBlocks[blkIdx];
                  return blk ? <div key={blk.key}>{blk.render(false)}</div> : null;
                })}
              </div>
            ) : (
              <div className="flex-1 grid grid-cols-12">
                <aside
                  style={
                    fullColorSidebar
                      ? { backgroundColor: accent }
                      : tintedSidebar
                        ? { backgroundColor: getSoftTint(accent, 0.08) }
                        : undefined
                  }
                  className={`col-span-4 px-6 ${bodyPadClass} ${gapClass} ${
                    sidebarOnLeft ? 'order-1' : 'order-2'
                  } ${
                    !fullColorSidebar && !tintedSidebar
                      ? sidebarOnLeft
                        ? 'border-e border-slate-200'
                        : 'border-s border-slate-200'
                      : ''
                  }`}
                >
                  {isFirstPage && fullColorSidebar && (
                    <div className="space-y-4">
                      <div className="flex justify-center">{renderPhotoAvatar('w-24 h-24')}</div>
                      {wrapEditable(
                        'contact',
                        <div className="space-y-2 text-white">
                          <h3 className="text-[11px] font-bold tracking-wider uppercase border-b border-white/30 pb-1">
                            {labels.contact}
                          </h3>
                          <div className="space-y-1.5 text-[11px] text-white/90">
                            {contactItems.map((c, idx) => (
                              <div key={idx} className="flex items-start gap-2 break-all">
                                <span className="mt-0.5 shrink-0">{c.icon}</span>
                                <span>{c.val}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {pageSideIndices.map((blkIdx) => {
                    const blk = sideBlocks[blkIdx];
                    return blk ? <div key={blk.key}>{blk.render(fullColorSidebar)}</div> : null;
                  })}
                </aside>

                <div
                  className={`col-span-8 px-8 ${bodyPadClass} ${gapClass} ${
                    sidebarOnLeft ? 'order-2' : 'order-1'
                  }`}
                >
                  {isFirstPage &&
                    fullColorSidebar &&
                    wrapEditable(
                      'contact',
                      <div className="pb-3.5 border-b border-slate-200 space-y-1">
                        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-slate-900">
                          {fullName}
                        </h1>
                        {resume.jobTitle.trim() && (
                          <p style={{ color: accent }} className="text-[14px] font-semibold">
                            {resume.jobTitle}
                          </p>
                        )}
                        {resume.availabilityEnabled && resume.availabilityText.trim() && (
                          <p
                            style={{ color: accent, borderColor: accent }}
                            className="inline-block text-[10.5px] font-semibold border-s-2 ps-2"
                          >
                            {resume.availabilityText.trim()}
                          </p>
                        )}
                      </div>
                    )}

                  {pageMainIndices.map((blkIdx) => {
                    const blk = mainBlocks[blkIdx];
                    return blk ? <div key={blk.key}>{blk.render(false)}</div> : null;
                  })}
                </div>
              </div>
            )}

            {/* Page Number Footer */}
            {resume.showPageNumbers && (
              <footer className="px-9 py-2.5 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400 shrink-0">
                <span className="truncate">{fullName}</span>
                <span className="font-mono tabular-nums">
                  {labels.pageWord} {pageIdx + 1} / {totalPagesCount}
                </span>
              </footer>
            )}
          </article>
        );
      })}

      {/* FINAL OPTIONAL MATCHING COVER LETTER A4 PAGE */}
      {resume.coverLetterEnabled && (
        <article className="a4-page-sheet bg-white text-slate-900 border border-slate-200 shadow-sm w-[210mm] min-h-[297mm] mx-auto overflow-hidden flex flex-col text-start">
          <div className="h-1.5 w-full shrink-0" style={{ backgroundColor: accent }} />
          <div className="px-10 py-9 flex-1 flex flex-col justify-between gap-8">
            <div className="space-y-7">
              <header className="pb-5 border-b border-slate-200 space-y-1.5">
                <h2 className="text-[24px] font-bold text-slate-900">{fullName}</h2>
                {resume.jobTitle.trim() && (
                  <p style={{ color: accent }} className="text-[13.5px] font-semibold">
                    {resume.jobTitle}
                  </p>
                )}
                {contactItems.length > 0 && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-500">
                    {contactItems.map((c, idx) => (
                      <span key={idx} className="inline-flex items-center gap-1.5">
                        {c.icon}
                        <span>{c.val}</span>
                      </span>
                    ))}
                  </div>
                )}
              </header>

              {wrapEditable(
                'coverLetter',
                <div className="space-y-5 text-[13px] leading-relaxed text-slate-700">
                  <div className="flex items-start justify-between gap-4 text-[12px] text-slate-500">
                    <div>
                      {(resume.coverLetter.recipientName || resume.coverLetter.companyName) && (
                        <p className="font-semibold text-slate-900">
                          {[resume.coverLetter.recipientName, resume.coverLetter.companyName]
                            .filter(Boolean)
                            .join(' — ')}
                        </p>
                      )}
                    </div>
                    {resume.coverLetter.date && (
                      <span className="font-mono tabular-nums">{resume.coverLetter.date}</span>
                    )}
                  </div>

                  {resume.coverLetter.subject && (
                    <h3 style={{ color: accent }} className="text-[15px] font-bold">
                      {resume.coverLetter.subject}
                    </h3>
                  )}

                  {resume.coverLetter.opening && (
                    <p className="font-medium text-slate-900">{resume.coverLetter.opening}</p>
                  )}

                  <div className="whitespace-pre-line space-y-3">
                    {resume.coverLetter.body || labels.emptyCoverBody}
                  </div>

                  {resume.coverLetter.closing && (
                    <div className="pt-4 space-y-1">
                      <p className="text-slate-700">{resume.coverLetter.closing}</p>
                      <p style={{ color: accent }} className="font-bold text-[14px]">
                        {fullName}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            <footer className="pt-4 border-t border-slate-100 flex items-center justify-between text-[10.5px] text-slate-400">
              <span>{labels.coverLetter}</span>
              <span className="font-mono tabular-nums">
                {resume.showPageNumbers
                  ? `${labels.pageWord} ${totalPagesCount} / ${totalPagesCount}`
                  : fullName}
              </span>
            </footer>
          </div>
        </article>
      )}
    </div>
  );
}
