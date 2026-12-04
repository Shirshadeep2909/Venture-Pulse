import React, { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { INDIA_CITIES, INDIA_SECTORS, TICKET_SIZES_INR, type PublicProfile, type UserRole } from '../types';
import { isValidHttpUrl } from '../lib/utils';

interface ProfileModalProps {
  open: boolean;
  profile: PublicProfile | null;
  onClose: () => void;
  onSave: (updated: Partial<PublicProfile>) => Promise<void>;
}

export function ProfileModal({ open, profile, onClose, onSave }: ProfileModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('founder');
  const [city, setCity] = useState<string>('Bengaluru');
  const [organization, setOrganization] = useState('');
  const [headline, setHeadline] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [ticketSizeInr, setTicketSizeInr] = useState('');
  const [bio, setBio] = useState('');
  const [focusSectors, setFocusSectors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (profile && open) {
      setDisplayName(profile.displayName || '');
      setRole(profile.role || 'founder');
      setCity(profile.city || 'Bengaluru');
      setOrganization(profile.organization || '');
      setHeadline(profile.headline || '');
      setLinkedinUrl(profile.linkedinUrl || '');
      setTicketSizeInr(profile.ticketSizeInr || '');
      setBio(profile.bio || '');
      setFocusSectors(profile.focusSectors || []);
      setError('');
    }
  }, [profile, open]);

  if (!open || !profile) return null;

  function toggleSector(sector: string) {
    setFocusSectors((prev) =>
      prev.includes(sector) ? prev.filter((s) => s !== sector) : prev.length < 5 ? [...prev, sector] : prev
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (displayName.trim().length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }
    if (linkedinUrl.trim() && !isValidHttpUrl(linkedinUrl)) {
      setError('Enter a valid https:// LinkedIn, AngelList, or website URL.');
      return;
    }

    setSaving(true);
    try {
      const hasCredibilityLink = linkedinUrl.trim().length > 8;
      await onSave({
        displayName: displayName.trim().slice(0, 80),
        role,
        city,
        region: 'India',
        organization: organization.trim().slice(0, 100),
        headline: headline.trim().slice(0, 140),
        linkedinUrl: linkedinUrl.trim().slice(0, 300),
        ticketSizeInr: role === 'investor' ? ticketSizeInr : '',
        bio: bio.trim().slice(0, 600),
        focusSectors,
        verificationStatus: hasCredibilityLink ? 'profile_linked' : 'unverified',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="vp-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="vp-modal relative w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#16161A] border border-white/10 rounded-xl p-6 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close profile settings"
          className="absolute top-4 right-4 p-2 text-[#A19C96] hover:text-[#F7F3EE] rounded-lg hover:bg-white/5"
        >
          <X className="w-4 h-4" />
        </button>

        <h2 id="profile-modal-title" className="text-xl font-bold text-[#F7F3EE]">
          Profile &amp; Credibility
        </h2>
        <p className="text-sm text-[#A19C96] mt-1 mb-5">
          Your role and external link appear on vault access requests so founders can verify who is asking to inspect confidential pitches. Private email is never shared publicly.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#D6D3CE] mb-1">Display name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={80}
                required
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D6D3CE] mb-1">Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
              >
                <option value="founder">Founder</option>
                <option value="investor">Investor / Angel</option>
                <option value="collaborator">Collaborator / Advisor</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#D6D3CE] mb-1">India hub / city</label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
              >
                {INDIA_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                {role === 'investor' ? 'Fund / Syndicate / Firm' : 'Company / Campus / Lab'}
              </label>
              <input
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                maxLength={100}
                placeholder={role === 'investor' ? 'e.g. Deccan Angels' : 'e.g. IIT Bombay / Stealth'}
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE] placeholder:text-[#78716C]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
              LinkedIn, AngelList, or Fund URL <span className="text-[#34D399]">(enables Profile Linked status)</span>
            </label>
            <input
              type="url"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              maxLength={300}
              placeholder="https://linkedin.com/in/your-profile"
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE] placeholder:text-[#78716C]"
            />
          </div>

          {role === 'investor' && (
            <div>
              <label className="block text-xs font-medium text-[#D6D3CE] mb-1">Typical check size (INR)</label>
              <select
                value={ticketSizeInr}
                onChange={(e) => setTicketSizeInr(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
              >
                <option value="">Select range</option>
                {TICKET_SIZES_INR.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#D6D3CE] mb-1">One-line headline</label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              maxLength={140}
              placeholder="e.g. Backing pre-seed DPI & Climate hardware across India"
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE] placeholder:text-[#78716C]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
              Focus sectors (up to 5)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {INDIA_SECTORS.map((sec) => {
                const active = focusSectors.includes(sec);
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => toggleSector(sec)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#9E161E]/15 border-[#B91C22] text-[#DC4A50]'
                        : 'bg-[#0E0E10] border-white/10 text-[#A19C96] hover:text-[#F7F3EE]'
                    }`}
                  >
                    {sec}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#D6D3CE] mb-1">Short bio</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={600}
              rows={2}
              placeholder="Brief background or what you're looking to build or fund."
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE] placeholder:text-[#78716C]"
            />
          </div>

          <div className="flex items-center gap-2 text-xs text-[#A19C96] bg-[#0E0E10] px-3 py-2 rounded-lg border border-white/5">
            <ShieldCheck className="w-4 h-4 text-[#34D399] shrink-0" />
            <span>
              Status:{' '}
              <strong className="text-[#F7F3EE]">
                {linkedinUrl.trim().length > 8 ? 'Profile Linked' : 'Unverified Member'}
              </strong>{' '}
              (add a LinkedIn/fund URL to help founders trust your requests).
            </span>
          </div>

          {error && <p className="text-xs text-[#F87171]">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#A19C96] hover:text-[#F7F3EE]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] transition-colors disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
