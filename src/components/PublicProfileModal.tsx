import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  Briefcase,
  ExternalLink,
  Github,
  Globe,
  GraduationCap,
  Languages,
  Linkedin,
  MapPin,
  ShieldCheck,
  Twitter,
  X,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { isValidHttpUrl } from '../lib/utils';
import type { PublicProfile, UserRole } from '../types';

export interface ProfileLookupRequest {
  uid: string;
  fallbackName?: string;
  fallbackRole?: UserRole;
  fallbackCity?: string;
  fallbackOrg?: string;
  fallbackPhoto?: string;
  fallbackLinkedin?: string;
  isSeeded?: boolean;
}

interface PublicProfileModalProps {
  request: ProfileLookupRequest | null;
  onClose: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function safeExternalUrl(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed || !isValidHttpUrl(trimmed)) return null;
  return trimmed;
}

export function PublicProfileModal({ request, onClose }: PublicProfileModalProps) {
  const [loading, setLoading] = useState(false);
  const [loadedProfile, setLoadedProfile] = useState<PublicProfile | null>(null);

  useEffect(() => {
    if (!request) {
      setLoadedProfile(null);
      return;
    }
    if (request.isSeeded || request.uid.startsWith('seed_')) {
      setLoadedProfile(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    getDoc(doc(db, 'publicProfiles', request.uid))
      .then((snap) => {
        if (!cancelled) {
          setLoadedProfile(snap.exists() ? (snap.data() as PublicProfile) : null);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadedProfile(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [request]);

  if (!request) return null;

  const displayName = loadedProfile?.displayName || request.fallbackName || 'VenturePulse Member';
  const role = loadedProfile?.role || request.fallbackRole || 'founder';
  const city = loadedProfile?.city || request.fallbackCity || 'India';
  const region = loadedProfile?.region || 'India';
  const photoURL = loadedProfile?.photoURL || request.fallbackPhoto || '';
  const organization = loadedProfile?.organization || request.fallbackOrg || '';
  const linkedin = safeExternalUrl(loadedProfile?.linkedinUrl || request.fallbackLinkedin);
  const website = safeExternalUrl(loadedProfile?.websiteUrl);
  const twitter = safeExternalUrl(loadedProfile?.twitterUrl);
  const github = safeExternalUrl(loadedProfile?.githubUrl);
  const verified = loadedProfile?.verificationStatus === 'profile_linked' || Boolean(linkedin);

  return (
    <div
      className="vp-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="public-profile-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="vp-modal relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#16161A] border border-[#F7F3EE]/12 rounded-xl p-6 space-y-5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close profile dialog"
          className="absolute top-4 right-4 p-2 text-[#A19C96] hover:text-[#F7F3EE] rounded-lg hover:bg-white/5 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Identity Header */}
        <div className="flex items-start gap-4 pr-8">
          <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#9E161E]/35 border border-[#F7F3EE]/15 flex items-center justify-center text-lg font-bold text-[#F7F3EE] shrink-0">
            {photoURL ? (
              <img src={photoURL} alt={displayName} className="w-full h-full object-cover" />
            ) : (
              getInitials(displayName)
            )}
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="public-profile-modal-title"
                className="text-xl font-bold text-[#F7F3EE] truncate"
              >
                {displayName}
              </h2>
              {verified && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#34D399]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Verified
                </span>
              )}
            </div>

            <p className="text-xs text-[#DC4A50] font-semibold uppercase tracking-[0.06em]">
              {role}
              {organization ? ` · ${organization}` : ''}
            </p>

            <p className="inline-flex items-center gap-1 text-xs text-[#A19C96]">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              {city}, {region}
              {loadedProfile?.experienceYears ? ` · ${loadedProfile.experienceYears}` : ''}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-6 text-xs text-[#A19C96] flex items-center gap-2">
            <div className="w-3.5 h-3.5 border-2 border-[#B91C22] border-t-transparent rounded-full vp-spinner" />
            Loading full member profile…
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            {loadedProfile?.headline && (
              <p className="text-sm font-medium text-[#E5E0D8] leading-relaxed">
                {loadedProfile.headline}
              </p>
            )}

            {loadedProfile?.bio && (
              <p className="text-xs text-[#C7C2BC] leading-relaxed whitespace-pre-line bg-[#0E0E10] border border-[#F7F3EE]/[0.07] rounded-lg p-3.5">
                {loadedProfile.bio}
              </p>
            )}

            {/* Metadata Grid */}
            {(loadedProfile?.education ||
              loadedProfile?.languages ||
              loadedProfile?.availability ||
              loadedProfile?.ticketSizeInr) && (
              <div className="grid sm:grid-cols-2 gap-3 pt-1">
                {loadedProfile.education && (
                  <div className="p-3 rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/[0.06] space-y-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-[#A19C96]">
                      <GraduationCap className="w-3.5 h-3.5 text-[#DC4A50]" />
                      Education
                    </span>
                    <p className="text-[#F7F3EE] font-medium">{loadedProfile.education}</p>
                  </div>
                )}
                {loadedProfile.availability && (
                  <div className="p-3 rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/[0.06] space-y-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-[#A19C96]">
                      <Briefcase className="w-3.5 h-3.5 text-[#34D399]" />
                      Availability
                    </span>
                    <p className="text-[#F7F3EE] font-medium">{loadedProfile.availability}</p>
                  </div>
                )}
                {loadedProfile.languages && (
                  <div className="p-3 rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/[0.06] space-y-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-[#A19C96]">
                      <Languages className="w-3.5 h-3.5 text-[#A19C96]" />
                      Languages
                    </span>
                    <p className="text-[#F7F3EE] font-medium">{loadedProfile.languages}</p>
                  </div>
                )}
                {loadedProfile.ticketSizeInr && (
                  <div className="p-3 rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/[0.06] space-y-1">
                    <span className="text-[11px] text-[#A19C96]">Typical Ticket Size</span>
                    <p className="text-[#34D399] font-mono font-semibold">
                      {loadedProfile.ticketSizeInr}
                    </p>
                  </div>
                )}
              </div>
            )}

            {loadedProfile?.investmentThesis && (
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A19C96]">
                  Investment Thesis
                </p>
                <p className="text-xs text-[#D6D3CE] leading-relaxed">
                  {loadedProfile.investmentThesis}
                </p>
              </div>
            )}

            {loadedProfile?.pastVentures && (
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A19C96]">
                  Past Ventures &amp; Track Record
                </p>
                <p className="text-xs text-[#D6D3CE] leading-relaxed">
                  {loadedProfile.pastVentures}
                </p>
              </div>
            )}

            {loadedProfile?.skills && (
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A19C96]">
                  Core Skills
                </p>
                <p className="text-xs text-[#D6D3CE]">{loadedProfile.skills}</p>
              </div>
            )}

            {loadedProfile?.focusSectors && loadedProfile.focusSectors.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A19C96]">
                  Focus Sectors
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {loadedProfile.focusSectors.map((sec) => (
                    <span
                      key={sec}
                      className="px-2.5 py-1 rounded bg-[#0E0E10] border border-[#F7F3EE]/10 text-[11px] text-[#E5E0D8]"
                    >
                      {sec}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {loadedProfile?.lookingFor && loadedProfile.lookingFor.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A19C96]">
                  Looking For
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {loadedProfile.lookingFor.map((item) => (
                    <span
                      key={item}
                      className="px-2.5 py-1 rounded bg-[#9E161E]/15 border border-[#DC4A50]/25 text-[11px] text-[#F7F3EE]"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Credibility Links */}
            {(linkedin || website || twitter || github) && (
              <div className="pt-3 border-t border-[#F7F3EE]/10 flex flex-wrap gap-2">
                {linkedin && (
                  <a
                    href={linkedin}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] hover:border-[#DC4A50]"
                  >
                    <Linkedin className="w-3.5 h-3.5 text-[#DC4A50]" />
                    LinkedIn
                    <ExternalLink className="w-3 h-3 text-[#A19C96]" />
                  </a>
                )}
                {website && (
                  <a
                    href={website}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] hover:border-[#DC4A50]"
                  >
                    <Globe className="w-3.5 h-3.5 text-[#34D399]" />
                    Website
                    <ExternalLink className="w-3 h-3 text-[#A19C96]" />
                  </a>
                )}
                {twitter && (
                  <a
                    href={twitter}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] hover:border-[#DC4A50]"
                  >
                    <Twitter className="w-3.5 h-3.5" />
                    X / Twitter
                    <ExternalLink className="w-3 h-3 text-[#A19C96]" />
                  </a>
                )}
                {github && (
                  <a
                    href={github}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] hover:border-[#DC4A50]"
                  >
                    <Github className="w-3.5 h-3.5" />
                    GitHub
                    <ExternalLink className="w-3 h-3 text-[#A19C96]" />
                  </a>
                )}
              </div>
            )}

            {!loadedProfile && !request.isSeeded && (
              <p className="text-[11px] text-[#78716C] pt-2 border-t border-[#F7F3EE]/10">
                This member hasn&apos;t added extended bio fields yet.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
