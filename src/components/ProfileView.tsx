import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Camera,
  Check,
  ExternalLink,
  Github,
  Globe,
  GraduationCap,
  Linkedin,
  Link2,
  Lock,
  MapPin,
  ShieldCheck,
  Trash2,
  Twitter,
  Upload,
} from 'lucide-react';
import {
  AVAILABILITY_OPTIONS,
  EXPERIENCE_RANGES,
  FOUNDER_LOOKING_FOR,
  INDIA_CITIES,
  INDIA_SECTORS,
  STARTUP_STAGES,
  TICKET_SIZES_INR,
  type PublicProfile,
  type UserRole,
} from '../types';
import { isValidHttpUrl } from '../lib/utils';

interface ProfileViewProps {
  userEmail: string | null;
  profile: PublicProfile | null;
  myPitchCount: number;
  savedCount: number;
  onBack: () => void;
  onOpenAuth: () => void;
  onSave: (updated: Partial<PublicProfile>) => Promise<void>;
}

const MAX_PHOTO_DATA_URL_LENGTH = 90_000;

async function compressAvatarFile(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP image.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image must be under 10 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image.'));
      el.src = objectUrl;
    });

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable in this browser.');

    // Center-crop square
    const minSide = Math.min(img.width, img.height);
    const sx = (img.width - minSide) / 2;
    const sy = (img.height - minSide) / 2;
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

    for (const q of [0.82, 0.72, 0.6, 0.48]) {
      const dataUrl = canvas.toDataURL('image/jpeg', q);
      if (dataUrl.length <= MAX_PHOTO_DATA_URL_LENGTH) {
        return dataUrl;
      }
    }
    throw new Error('Could not compress image small enough. Try a simpler photo.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function ProfileView({
  userEmail,
  profile,
  myPitchCount,
  savedCount,
  onBack,
  onOpenAuth,
  onSave,
}: ProfileViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [photoUrlMode, setPhotoUrlMode] = useState(false);
  const [photoUrlDraft, setPhotoUrlDraft] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [role, setRole] = useState<UserRole>('founder');
  const [city, setCity] = useState<string>('Bengaluru');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');

  const [organization, setOrganization] = useState('');
  const [education, setEducation] = useState('');
  const [experienceYears, setExperienceYears] = useState('');
  const [pastVentures, setPastVentures] = useState('');
  const [languages, setLanguages] = useState('');

  const [availability, setAvailability] = useState('');
  const [lookingFor, setLookingFor] = useState<string[]>([]);
  const [ticketSizeInr, setTicketSizeInr] = useState('');
  const [preferredStages, setPreferredStages] = useState<string[]>([]);
  const [investmentThesis, setInvestmentThesis] = useState('');
  const [skills, setSkills] = useState('');
  const [focusSectors, setFocusSectors] = useState<string[]>([]);

  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [twitterUrl, setTwitterUrl] = useState('');
  const [githubUrl, setGithubUrl] = useState('');

  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setPhotoURL(profile.photoURL || '');
    setRole(profile.role || 'founder');
    setCity(profile.city || 'Bengaluru');
    setHeadline(profile.headline || '');
    setBio(profile.bio || '');
    setOrganization(profile.organization || '');
    setEducation(profile.education || '');
    setExperienceYears(profile.experienceYears || '');
    setPastVentures(profile.pastVentures || '');
    setLanguages(profile.languages || '');
    setAvailability(profile.availability || '');
    setLookingFor(profile.lookingFor || []);
    setTicketSizeInr(profile.ticketSizeInr || '');
    setPreferredStages(profile.preferredStages || []);
    setInvestmentThesis(profile.investmentThesis || '');
    setSkills(profile.skills || '');
    setFocusSectors(profile.focusSectors || []);
    setLinkedinUrl(profile.linkedinUrl || '');
    setWebsiteUrl(profile.websiteUrl || '');
    setTwitterUrl(profile.twitterUrl || '');
    setGithubUrl(profile.githubUrl || '');
    setError('');
    setPhotoError('');
  }, [profile]);

  const completion = useMemo(() => {
    const checks = [
      displayName.trim().length >= 2,
      Boolean(photoURL.trim()),
      headline.trim().length > 0,
      bio.trim().length > 0,
      organization.trim().length > 0,
      linkedinUrl.trim().length > 8,
      focusSectors.length > 0,
      Boolean(experienceYears || education.trim() || availability),
    ];
    const done = checks.filter(Boolean).length;
    return Math.round((done / checks.length) * 100);
  }, [displayName, photoURL, headline, bio, organization, linkedinUrl, focusSectors, experienceYears, education, availability]);

  const isLinked = linkedinUrl.trim().length > 8 && isValidHttpUrl(linkedinUrl.trim());

  if (!userEmail || !profile) {
    return (
      <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-20 text-center">
        <div className="bg-[#16161A] border border-[#F7F3EE]/10 rounded-xl p-10 space-y-4">
          <Lock className="w-8 h-8 text-[#DC4A50] mx-auto" />
          <h1 className="text-2xl font-bold text-[#F7F3EE]">Sign in to manage your profile</h1>
          <p className="text-sm text-[#A19C96] max-w-md mx-auto">
            Create your founder, investor, or collaborator profile to add a photo, link your credibility, and request access to confidential startup vaults.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#202026] text-[#F7F3EE] hover:bg-[#2A2A32] cursor-pointer"
            >
              Back to showcase
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </div>
    );
  }

  function toggleList(
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    value: string,
    max: number
  ) {
    setter(list.includes(value) ? list.filter((item) => item !== value) : list.length < max ? [...list, value] : list);
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError('');
    setUploadingPhoto(true);
    try {
      const compressed = await compressAvatarFile(file);
      setPhotoURL(compressed);
      setPhotoUrlMode(false);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  function handleApplyPhotoUrl() {
    const trimmed = photoUrlDraft.trim();
    if (!trimmed) {
      setPhotoUrlMode(false);
      return;
    }
    if (!trimmed.startsWith('https://') || !isValidHttpUrl(trimmed)) {
      setPhotoError('Please enter a valid https:// image URL.');
      return;
    }
    if (trimmed.length > 500) {
      setPhotoError('Image URL is too long.');
      return;
    }
    setPhotoError('');
    setPhotoURL(trimmed);
    setPhotoUrlDraft('');
    setPhotoUrlMode(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (displayName.trim().length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }

    const urlChecks: Array<[string, string]> = [
      [linkedinUrl, 'LinkedIn / AngelList / Fund URL'],
      [websiteUrl, 'Website / Portfolio URL'],
      [twitterUrl, 'X / Twitter URL'],
      [githubUrl, 'GitHub URL'],
    ];
    for (const [val, label] of urlChecks) {
      if (val.trim() && !isValidHttpUrl(val.trim())) {
        setError(`Enter a valid https:// link for ${label}.`);
        return;
      }
    }

    setSaving(true);
    try {
      await onSave({
        displayName: displayName.trim().slice(0, 80),
        photoURL: photoURL.trim(),
        role,
        city,
        region: 'India',
        headline: headline.trim().slice(0, 140),
        bio: bio.trim().slice(0, 600),
        organization: organization.trim().slice(0, 100),
        education: education.trim().slice(0, 120),
        experienceYears: experienceYears.slice(0, 40),
        pastVentures: pastVentures.trim().slice(0, 400),
        languages: languages.trim().slice(0, 120),
        availability: availability.slice(0, 80),
        lookingFor: role === 'founder' ? lookingFor : [],
        ticketSizeInr: role === 'investor' ? ticketSizeInr : '',
        preferredStages: role === 'investor' ? preferredStages : [],
        investmentThesis: role === 'investor' ? investmentThesis.trim().slice(0, 400) : '',
        skills: role === 'collaborator' ? skills.trim().slice(0, 240) : '',
        focusSectors,
        linkedinUrl: linkedinUrl.trim().slice(0, 300),
        websiteUrl: websiteUrl.trim().slice(0, 300),
        twitterUrl: twitterUrl.trim().slice(0, 300),
        githubUrl: githubUrl.trim().slice(0, 300),
        verificationStatus: linkedinUrl.trim().length > 8 ? 'profile_linked' : 'unverified',
      });
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 2400);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 pb-24">
      {/* Top breadcrumb & header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-8 border-b border-[#F7F3EE]/10">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A19C96] hover:text-[#F7F3EE] mb-3 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to showcase
          </button>
          <h1 className="font-editorial uppercase tracking-[0.02em] text-3xl sm:text-4xl text-[#F7F3EE]">
            Profile &amp; Credibility
          </h1>
          <p className="text-sm text-[#A19C96] mt-1 max-w-2xl">
            Customize how founders and investors see you on pitches and confidential vault requests. Everything below besides your name, role, and city is optional.
          </p>
        </div>
        <div className="text-left sm:text-right shrink-0">
          <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#A19C96]">
            Profile completeness
          </p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#F7F3EE] mt-0.5">
            {completion}%
          </p>
          <div className="w-36 h-1.5 rounded-full bg-[#16161A] border border-[#F7F3EE]/10 overflow-hidden mt-1.5 sm:ml-auto">
            <div
              className="h-full w-full origin-left bg-[#B91C22] transition-transform duration-300 [transition-timing-function:var(--ease-out)]"
              style={{ transform: `scaleX(${Math.max(0.05, completion / 100)})` }}
            />
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Left column: Sticky Live Public Card Preview + Photo Upload */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-5">
          <div className="bg-[#16161A] border border-[#F7F3EE]/12 rounded-xl overflow-hidden">
            {/* Subtle dark crimson top accent band */}
            <div className="h-20 bg-[radial-gradient(ellipse_85%_120%_at_50%_0%,#640C13_0%,#16161A_100%)] border-b border-[#F7F3EE]/[0.06]" />

            <div className="px-6 pb-6 -mt-12">
              {/* Interactive Avatar */}
              <div className="flex items-end justify-between gap-3">
                <div className="relative group">
                  <div className="w-24 h-24 rounded-xl overflow-hidden bg-[#0E0E10] border-2 border-[#F7F3EE]/18 shadow-xl flex items-center justify-center">
                    {photoURL ? (
                      <img
                        src={photoURL}
                        alt={displayName || 'Profile photo'}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="font-display text-2xl font-bold text-[#F7F3EE]">
                        {getInitials(displayName || userEmail)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingPhoto}
                    aria-label="Upload profile photo"
                    className="absolute inset-0 rounded-xl bg-black/60 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#F7F3EE] cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    {uploadingPhoto ? 'Sizing…' : 'Change'}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleFileSelect(e)}
                    className="hidden"
                  />
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.06em] pb-1 ${
                    isLinked ? 'text-[#34D399]' : 'text-[#A19C96]'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {isLinked ? 'Profile Linked' : 'Unverified'}
                </span>
              </div>

              {/* Photo action buttons */}
              <div className="flex flex-wrap items-center gap-2 mt-4">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingPhoto}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#202026] border border-[#F7F3EE]/12 text-[#F7F3EE] hover:bg-[#2A2A32] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingPhoto ? 'Uploading…' : 'Upload photo'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPhotoUrlMode((v) => !v);
                    setPhotoError('');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#A19C96] hover:text-[#F7F3EE] rounded-md hover:bg-[#F7F3EE]/5 cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  URL
                </button>
                {photoURL && (
                  <button
                    type="button"
                    onClick={() => setPhotoURL('')}
                    className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-[#F87171] hover:bg-[#F87171]/10 rounded-md cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>

              {photoUrlMode && (
                <div className="mt-2.5 flex items-center gap-1.5">
                  <input
                    type="url"
                    value={photoUrlDraft}
                    onChange={(e) => setPhotoUrlDraft(e.target.value)}
                    placeholder="https://example.com/avatar.jpg"
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-md bg-[#0E0E10] border border-[#F7F3EE]/14 text-[#F7F3EE] placeholder:text-[#78716C]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyPhotoUrl}
                    className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
              )}

              {photoError && <p className="text-[11px] text-[#F87171] mt-2">{photoError}</p>}

              {/* Live Public Identity Details */}
              <div className="mt-5 pt-5 border-t border-[#F7F3EE]/10 space-y-2.5">
                <div>
                  <h2 className="text-lg font-bold text-[#F7F3EE] truncate">
                    {displayName.trim() || 'Your Name'}
                  </h2>
                  <p className="text-xs text-[#DC4A50] font-mono uppercase tracking-[0.06em] mt-0.5">
                    {role === 'investor'
                      ? 'Investor / Angel'
                      : role === 'collaborator'
                        ? 'Collaborator / Advisor'
                        : 'Founder'}
                  </p>
                </div>

                {headline.trim() && (
                  <p className="text-sm text-[#D6D3CE] leading-snug">{headline.trim()}</p>
                )}

                <div className="space-y-1.5 pt-1 text-xs text-[#A19C96]">
                  <p className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-[#78716C]" />
                    <span>{city}, India</span>
                  </p>
                  {organization.trim() && (
                    <p className="flex items-center gap-2">
                      <Briefcase className="w-3.5 h-3.5 shrink-0 text-[#78716C]" />
                      <span className="truncate">{organization.trim()}</span>
                    </p>
                  )}
                  {education.trim() && (
                    <p className="flex items-center gap-2">
                      <GraduationCap className="w-3.5 h-3.5 shrink-0 text-[#78716C]" />
                      <span className="truncate">{education.trim()}</span>
                    </p>
                  )}
                </div>

                {focusSectors.length > 0 && (
                  <div className="pt-2 flex flex-wrap gap-x-2 gap-y-1 text-[11px] text-[#A19C96]">
                    {focusSectors.map((sec, i) => (
                      <span key={sec}>
                        {i > 0 && <span className="mr-2 text-[#DC4A50]">·</span>}
                        {sec}
                      </span>
                    ))}
                  </div>
                )}

                {/* External link icons */}
                {(linkedinUrl.trim() || websiteUrl.trim() || twitterUrl.trim() || githubUrl.trim()) && (
                  <div className="flex items-center gap-3 pt-2 text-[#A19C96]">
                    {linkedinUrl.trim() && isValidHttpUrl(linkedinUrl.trim()) && (
                      <a
                        href={linkedinUrl.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="LinkedIn"
                        className="hover:text-[#F7F3EE] transition-colors"
                      >
                        <Linkedin className="w-4 h-4" />
                      </a>
                    )}
                    {websiteUrl.trim() && isValidHttpUrl(websiteUrl.trim()) && (
                      <a
                        href={websiteUrl.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Website"
                        className="hover:text-[#F7F3EE] transition-colors"
                      >
                        <Globe className="w-4 h-4" />
                      </a>
                    )}
                    {twitterUrl.trim() && isValidHttpUrl(twitterUrl.trim()) && (
                      <a
                        href={twitterUrl.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="X / Twitter"
                        className="hover:text-[#F7F3EE] transition-colors"
                      >
                        <Twitter className="w-4 h-4" />
                      </a>
                    )}
                    {githubUrl.trim() && isValidHttpUrl(githubUrl.trim()) && (
                      <a
                        href={githubUrl.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="GitHub"
                        className="hover:text-[#F7F3EE] transition-colors"
                      >
                        <Github className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Account Privacy & Activity Snapshot */}
          <div className="bg-[#16161A] border border-[#F7F3EE]/10 rounded-xl p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#A19C96]">Private account email</span>
              <span className="inline-flex items-center gap-1 text-[#78716C]">
                <Lock className="w-3 h-3" /> Hidden
              </span>
            </div>
            <p className="font-mono text-[#D6D3CE] truncate bg-[#0E0E10] px-3 py-2 rounded-md border border-[#F7F3EE]/[0.06]">
              {userEmail}
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#F7F3EE]/10">
              <div>
                <p className="text-[#A19C96]">Your live pitches</p>
                <p className="font-mono text-lg font-semibold text-[#F7F3EE] tabular-nums mt-0.5">
                  {myPitchCount}
                </p>
              </div>
              <div>
                <p className="text-[#A19C96]">Saved watchlist</p>
                <p className="font-mono text-lg font-semibold text-[#F7F3EE] tabular-nums mt-0.5">
                  {savedCount}
                </p>
              </div>
            </div>
          </div>
        </aside>

        {/* Right column: Full Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-8 space-y-6">
          {/* Section 1: Core Identity */}
          <section className="bg-[#16161A] border border-[#F7F3EE]/10 rounded-xl p-6 space-y-5">
            <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[#F7F3EE]/10">
              <h2 className="text-base font-bold text-[#F7F3EE]">1. Core Identity</h2>
              <span className="text-[11px] font-mono text-[#A19C96]">Shown on pitches &amp; requests</span>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                  Display name <span className="text-[#DC4A50]">*</span>
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={80}
                  required
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] focus:border-[#B91C22]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                  India hub / city <span className="text-[#DC4A50]">*</span>
                </label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] focus:border-[#B91C22]"
                >
                  {INDIA_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                Primary role <span className="text-[#DC4A50]">*</span>
              </label>
              <div className="grid sm:grid-cols-3 gap-2.5">
                {(
                  [
                    { id: 'founder', label: 'Founder', desc: 'Pitching & managing vaults' },
                    { id: 'investor', label: 'Investor / Angel', desc: 'Discovering & evaluating deals' },
                    { id: 'collaborator', label: 'Collaborator', desc: 'Co-founder, advisor, operator' },
                  ] as const
                ).map((item) => {
                  const active = role === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setRole(item.id);
                        setAvailability('');
                      }}
                      className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#9E161E]/18 border-[#B91C22] text-[#F7F3EE]'
                          : 'bg-[#0E0E10] border-[#F7F3EE]/10 text-[#A19C96] hover:text-[#F7F3EE] hover:border-[#F7F3EE]/25'
                      }`}
                    >
                      <p className="text-xs font-semibold text-[#F7F3EE]">{item.label}</p>
                      <p className="text-[11px] text-[#A19C96] mt-0.5">{item.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                One-line headline <span className="text-[#78716C] font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                maxLength={140}
                placeholder={
                  role === 'investor'
                    ? 'e.g. Pre-seed angel backing India DPI, Climate & HealthTech'
                    : role === 'collaborator'
                      ? 'e.g. Ex-Razorpay staff engineer advising early FinTech teams'
                      : 'e.g. Building offline-first voice UPI hardware for Bharat kiranas'
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-[#D6D3CE]">
                  Short bio <span className="text-[#78716C] font-normal">(optional)</span>
                </label>
                <span className="font-mono text-[11px] text-[#78716C] tabular-nums">
                  {bio.length} / 600
                </span>
              </div>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={600}
                rows={3}
                placeholder="Share a quick overview of what you're building, backing, or interested in collaborating on."
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
              />
            </div>
          </section>

          {/* Section 2: Role-Specific Optional Questions */}
          <section className="bg-[#16161A] border border-[#F7F3EE]/10 rounded-xl p-6 space-y-5">
            <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[#F7F3EE]/10">
              <h2 className="text-base font-bold text-[#F7F3EE]">
                2.{' '}
                {role === 'investor'
                  ? 'Investor Preferences'
                  : role === 'collaborator'
                    ? 'Skills & Availability'
                    : 'Founder Goals'}
              </h2>
              <span className="text-[11px] font-mono text-[#78716C]">Optional</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                Current status / availability
              </label>
              <select
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] focus:border-[#B91C22]"
              >
                <option value="">Prefer not to say</option>
                {AVAILABILITY_OPTIONS[role].map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            {role === 'founder' && (
              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-2">
                  What are you currently looking for?
                </label>
                <div className="flex flex-wrap gap-2">
                  {FOUNDER_LOOKING_FOR.map((item) => {
                    const active = lookingFor.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleList(lookingFor, setLookingFor, item, 7)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#9E161E]/20 border-[#B91C22] text-[#F7F3EE]'
                            : 'bg-[#0E0E10] border-[#F7F3EE]/10 text-[#A19C96] hover:text-[#F7F3EE]'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {role === 'investor' && (
              <>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                      Typical check size (INR)
                    </label>
                    <select
                      value={ticketSizeInr}
                      onChange={(e) => setTicketSizeInr(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] focus:border-[#B91C22]"
                    >
                      <option value="">Select range</option>
                      {TICKET_SIZES_INR.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                      Preferred stages
                    </label>
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {STARTUP_STAGES.map((st) => {
                        const active = preferredStages.includes(st);
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => toggleList(preferredStages, setPreferredStages, st, 5)}
                            className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#9E161E]/20 border-[#B91C22] text-[#F7F3EE]'
                                : 'bg-[#0E0E10] border-[#F7F3EE]/10 text-[#A19C96] hover:text-[#F7F3EE]'
                            }`}
                          >
                            {st}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                    Investment thesis
                  </label>
                  <textarea
                    value={investmentThesis}
                    onChange={(e) => setInvestmentThesis(e.target.value)}
                    maxLength={400}
                    rows={2}
                    placeholder="e.g. Technical teams solving regulated India problems with clear UPI/enterprise distribution moats."
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
                  />
                </div>
              </>
            )}

            {role === 'collaborator' && (
              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                  Core skills &amp; domain strengths
                </label>
                <input
                  type="text"
                  value={skills}
                  onChange={(e) => setSkills(e.target.value)}
                  maxLength={240}
                  placeholder="e.g. AI/ML, Embedded Hardware, Product Design, Enterprise GTM, Patent / IP Law"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#D6D3CE] mb-2">
                Focus categories <span className="text-[#78716C] font-normal">(up to 5)</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {INDIA_SECTORS.map((sec) => {
                  const active = focusSectors.includes(sec);
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => toggleList(focusSectors, setFocusSectors, sec, 5)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#9E161E]/20 border-[#B91C22] text-[#F7F3EE]'
                          : 'bg-[#0E0E10] border-[#F7F3EE]/10 text-[#A19C96] hover:text-[#F7F3EE]'
                      }`}
                    >
                      {sec}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Section 3: Background & Experience (Optional) */}
          <section className="bg-[#16161A] border border-[#F7F3EE]/10 rounded-xl p-6 space-y-5">
            <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[#F7F3EE]/10">
              <h2 className="text-base font-bold text-[#F7F3EE]">3. Background &amp; Experience</h2>
              <span className="text-[11px] font-mono text-[#78716C]">Optional</span>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                  {role === 'investor' ? 'Fund / Syndicate / Firm' : 'Company / Campus / Lab'}
                </label>
                <input
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  maxLength={100}
                  placeholder={role === 'investor' ? 'e.g. Deccan Angels' : 'e.g. IIT Bombay / Stealth'}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                  Education / Alma mater
                </label>
                <input
                  type="text"
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  maxLength={120}
                  placeholder="e.g. BITS Pilani, IIM Ahmedabad"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                  Years of experience
                </label>
                <select
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] focus:border-[#B91C22]"
                >
                  <option value="">Select range</option>
                  {EXPERIENCE_RANGES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                  Languages spoken
                </label>
                <input
                  type="text"
                  value={languages}
                  onChange={(e) => setLanguages(e.target.value)}
                  maxLength={120}
                  placeholder="e.g. English, Hindi, Tamil, Marathi"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                Past ventures or notable highlights
              </label>
              <textarea
                value={pastVentures}
                onChange={(e) => setPastVentures(e.target.value)}
                maxLength={400}
                rows={2}
                placeholder="e.g. Built a B2B SaaS tool to ₹1.2 Cr ARR, filed 2 hardware patents, or backed 8 early-stage startups."
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
              />
            </div>
          </section>

          {/* Section 4: Credibility & External Links */}
          <section className="bg-[#16161A] border border-[#F7F3EE]/10 rounded-xl p-6 space-y-5">
            <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[#F7F3EE]/10">
              <h2 className="text-base font-bold text-[#F7F3EE]">4. Credibility &amp; Links</h2>
              <span className="text-[11px] font-mono text-[#78716C]">Optional</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                LinkedIn, AngelList, or Fund URL{' '}
                <span className="text-[#34D399] font-normal">(unlocks Profile Linked badge)</span>
              </label>
              <div className="relative">
                <ExternalLink className="w-3.5 h-3.5 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  maxLength={300}
                  placeholder="https://linkedin.com/in/your-profile"
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                  Website / Portfolio
                </label>
                <input
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  maxLength={300}
                  placeholder="https://yoursite.in"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                  X / Twitter
                </label>
                <input
                  type="url"
                  value={twitterUrl}
                  onChange={(e) => setTwitterUrl(e.target.value)}
                  maxLength={300}
                  placeholder="https://x.com/handle"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                  GitHub
                </label>
                <input
                  type="url"
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  maxLength={300}
                  placeholder="https://github.com/handle"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
                />
              </div>
            </div>
          </section>

          {error && (
            <p className="text-xs text-[#F87171] bg-[#F87171]/10 border border-[#F87171]/25 rounded-lg px-4 py-2.5">
              {error}
            </p>
          )}

          {/* Save Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-xs text-[#78716C]">
              Photos are automatically cropped and compressed to save fast.
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onBack}
                className="px-4 py-2.5 text-xs font-medium rounded-lg text-[#A19C96] hover:text-[#F7F3EE] hover:bg-[#F7F3EE]/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-6 py-2.5 text-xs font-bold uppercase tracking-[0.06em] rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {savedFlash ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Saved
                  </>
                ) : saving ? (
                  'Saving…'
                ) : (
                  'Save profile'
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
