import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, Menu, Shield, User, X } from 'lucide-react';
import type { AppView, PublicProfile } from '../types';

interface TopBarProps {
  view: AppView;
  onNavigate: (view: AppView) => void;
  userEmail: string | null;
  isAdmin?: boolean;
  profile: PublicProfile | null;
  unreadMessages: number;
  pendingVaultRequests: number;
  onOpenAuth: () => void;
  onOpenProfile: () => void;
  onOpenAdmin?: () => void;
  onSignOut: () => void;
  scrollProgressRef: React.RefObject<HTMLDivElement | null>;
}

export function TopBar({
  view,
  onNavigate,
  userEmail,
  isAdmin = false,
  profile,
  unreadMessages,
  pendingVaultRequests,
  onOpenAuth,
  onOpenProfile,
  onOpenAdmin,
  onSignOut,
  scrollProgressRef,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const navBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ x: number; w: number; ready: boolean }>({
    x: 0,
    w: 0,
    ready: false,
  });

  useEffect(() => {
    setAvatarFailed(false);
  }, [profile?.photoURL]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const navItems: Array<{ id: AppView; label: string; count?: number }> = [
    { id: 'showcase', label: 'Showcase' },
    { id: 'dashboard', label: 'Dashboard', count: pendingVaultRequests },
    { id: 'messages', label: 'Messages', count: unreadMessages },
    { id: 'submit', label: 'Submit Idea' },
  ];

  const activeNav =
    view === 'dossier' ? 'showcase' : view === 'profile' || view === 'admin' ? '' : view;

  // Measure active nav link for GPU-composited sliding indicator (Spatial consistency)
  useEffect(() => {
    const update = () => {
      const btn = navBtnRefs.current[activeNav];
      const nav = navRef.current;
      if (!btn || !nav) {
        setIndicator((prev) => (prev.ready ? { ...prev, ready: false } : prev));
        return;
      }
      const bRect = btn.getBoundingClientRect();
      const nRect = nav.getBoundingClientRect();
      setIndicator({ x: bRect.left - nRect.left, w: bRect.width, ready: true });
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [activeNav, pendingVaultRequests, unreadMessages]);

  return (
    <header className="vp-glass-header sticky top-0 z-40">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => {
            onNavigate('showcase');
            setMobileOpen(false);
          }}
          className="font-display text-xl font-bold tracking-tight text-[#F7F3EE] hover:text-[#DC4A50] transition-colors whitespace-nowrap shrink-0 cursor-pointer uppercase"
        >
          VenturePulse
        </button>

        {/* Zone 2: 4 concise single-line nav links with smooth sliding indicator */}
        <nav
          ref={navRef}
          className="relative hidden md:flex items-center gap-7 text-xs font-semibold uppercase tracking-[0.06em] h-full"
          aria-label="Primary navigation"
        >
          {navItems.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  navBtnRefs.current[item.id] = el;
                }}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive ? 'text-[#F7F3EE]' : 'text-[#A8A29E] hover:text-[#F7F3EE]'
                }`}
              >
                <span>{item.label}</span>
                {item.count ? (
                  <span className="ml-1.5 font-mono text-[11px] tabular-nums text-[#DC4A50]">
                    ({item.count})
                  </span>
                ) : null}
              </button>
            );
          })}
          {indicator.ready && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-0 bottom-0 h-[2px] w-full origin-left bg-[#9E161E] transition-transform duration-220 [transition-timing-function:var(--ease-out)]"
              style={{
                transform: `translateX(${indicator.x}px) scaleX(${indicator.w / Math.max(1, navRef.current?.offsetWidth || 1)})`,
              }}
            />
          )}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-2 shrink-0">
          {userEmail ? (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="inline-flex items-center gap-2 pl-2 pr-3 py-1.5 text-xs font-semibold rounded-md bg-[#16161A] border border-[#F7F3EE]/12 text-[#F7F3EE] hover:bg-[#202026] transition-colors whitespace-nowrap shrink-0 max-w-[210px] cursor-pointer"
              >
                <span className="w-6 h-6 rounded overflow-hidden bg-[#9E161E]/35 border border-[#F7F3EE]/15 flex items-center justify-center text-[10px] font-bold text-[#F7F3EE] shrink-0">
                  {profile?.photoURL && !avatarFailed ? (
                    <img
                      src={profile.photoURL}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    (profile?.displayName || userEmail).slice(0, 2).toUpperCase()
                  )}
                </span>
                <span className="truncate">{profile?.displayName || userEmail.split('@')[0]}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#A19C96] shrink-0 transition-transform duration-150 [transition-timing-function:var(--ease-out)] ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {menuOpen && (
                <div className="vp-popover-tr absolute right-0 mt-2 w-60 bg-[#141418]/95 border border-[#F7F3EE]/14 rounded-lg py-1.5 z-50">
                  <div className="px-3.5 py-2.5 border-b border-[#F7F3EE]/10 flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-md overflow-hidden bg-[#9E161E]/35 border border-[#F7F3EE]/15 flex items-center justify-center text-xs font-bold text-[#F7F3EE] shrink-0">
                      {profile?.photoURL && !avatarFailed ? (
                        <img
                          src={profile.photoURL}
                          alt=""
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarFailed(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        (profile?.displayName || userEmail).slice(0, 2).toUpperCase()
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F7F3EE] truncate">
                        {profile?.displayName || 'Member'}
                      </p>
                      <p className="text-[11px] text-[#A19C96] capitalize truncate">
                        {profile?.role || 'founder'} · {profile?.city || 'India'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenProfile();
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#E5E0D8] hover:bg-[#F7F3EE]/5 hover:text-[#F7F3EE] text-left"
                  >
                    <User className="w-3.5 h-3.5" />
                    Profile &amp; credibility
                  </button>
                  {isAdmin && onOpenAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenAdmin();
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#DC4A50] hover:bg-[#F7F3EE]/5 text-left font-medium"
                    >
                      <Shield className="w-3.5 h-3.5" />
                      Admin Console
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onSignOut();
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#FF6B6B] hover:bg-[#F7F3EE]/5 text-left"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 text-xs font-bold uppercase tracking-[0.05em] rounded-md bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle menu"
            className="md:hidden p-2 rounded-md text-[#A8A29E] hover:text-[#F7F3EE] hover:bg-[#F7F3EE]/5"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Nav Drawer */}
      {mobileOpen && (
        <nav className="md:hidden px-4 pb-3 pt-1 border-t border-[#F7F3EE]/10 bg-[#0E0E10] flex items-center gap-4 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                setMobileOpen(false);
              }}
              className={`py-2 text-xs font-semibold uppercase tracking-[0.04em] whitespace-nowrap shrink-0 ${
                activeNav === item.id ? 'text-[#DC4A50]' : 'text-[#A8A29E]'
              }`}
            >
              {item.label}
              {item.count ? ` (${item.count})` : ''}
            </button>
          ))}
        </nav>
      )}

      {/* GSAP ScrollTrigger progress line */}
      <div className="h-[2px] w-full bg-transparent overflow-hidden">
        <div
          ref={scrollProgressRef}
          className="h-full w-full origin-left bg-[#9E161E]"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>
    </header>
  );
}
