export type UserRole = 'founder' | 'investor' | 'collaborator';
export type ProtectionMode = 'approval_only' | 'nda_approval' | 'open';
export type StartupStage = 'Idea' | 'Prototype' | 'MVP' | 'Pre-Seed' | 'Seed';
export type AccessStatus = 'pending' | 'approved' | 'denied' | 'revoked';
export type MilestoneStatus = 'planned' | 'in_progress' | 'completed';
export type CurrencyDisplay = 'INR' | 'USD';
export type AppView = 'showcase' | 'dossier' | 'submit' | 'dashboard' | 'messages' | 'profile' | 'admin';

export const INDIA_SECTORS = [
  'FinTech & DPI',
  'SaaS & AI',
  'Climate & EV',
  'DeepTech & Space',
  'AgriTech',
  'HealthTech',
  'D2C & Consumer',
  'EdTech',
] as const;

export const INDIA_CITIES = [
  'Bengaluru',
  'Mumbai',
  'Delhi NCR',
  'Hyderabad',
  'Pune',
  'Chennai',
  'Kolkata',
  'Ahmedabad',
  'Jaipur',
  'Tier-2 / Campus Hub',
] as const;

export const STARTUP_STAGES: StartupStage[] = ['Idea', 'Prototype', 'MVP', 'Pre-Seed', 'Seed'];

export const TICKET_SIZES_INR = [
  '₹5L – ₹25L (Angel)',
  '₹25L – ₹1Cr (Syndicate)',
  '₹1Cr – ₹4Cr (Pre-Seed VC)',
  '₹4Cr+ (Seed Fund)',
  'Advisory / Sweat Equity',
] as const;

export const EXPERIENCE_RANGES = [
  'Student / Recent Grad',
  '1–3 years',
  '3–7 years',
  '7–12 years',
  '12+ years (Veteran)',
] as const;

export const FOUNDER_LOOKING_FOR = [
  'Pre-Seed Capital',
  'Seed Capital',
  'Technical Co-Founder',
  'GTM / Sales Co-Founder',
  'Domain Advisors',
  'Pilot Customers',
  'Grants / Debt',
] as const;

export const AVAILABILITY_OPTIONS: Record<UserRole, readonly string[]> = {
  founder: [
    'Full-time building',
    'Actively fundraising',
    'Part-time / nights & weekends',
    'Exploring next venture',
  ],
  investor: [
    'Actively deploying',
    'Selective / thematic deals',
    'Co-investing via syndicate',
    'Advising & mentoring founders',
  ],
  collaborator: [
    'Open to co-founder roles',
    'Advisory (2–4 hrs/week)',
    'Fractional / consulting',
    'Early founding engineer / operator',
  ],
};

export interface PublicProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  city: string;
  region: string;
  headline?: string;
  bio?: string;
  organization?: string;
  education?: string;
  experienceYears?: string;
  pastVentures?: string;
  languages?: string;
  availability?: string;
  lookingFor?: string[];
  preferredStages?: string[];
  skills?: string;
  investmentThesis?: string;
  linkedinUrl?: string;
  websiteUrl?: string;
  twitterUrl?: string;
  githubUrl?: string;
  ticketSizeInr?: string;
  focusSectors?: string[];
  verificationStatus: 'profile_linked' | 'unverified';
  updatedAt?: string;
}

export interface AiFactorScore {
  name: string;
  score: number;
  rationale: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface AiEvaluationPublic {
  overallScore: number;
  verdict: string;
  indiaMarketSnapshot: string;
  regulatoryNote: string;
  factors: AiFactorScore[];
  sources: GroundingSource[];
  evaluatedAt: string;
  modelUsed: string;
}

export interface AiPrivateMemo {
  executiveThesis: string;
  strengths: string[];
  keyRisks: string[];
  competitors: string[];
  suggestedMilestones: string[];
}

export interface ScoreHistoryEntry {
  score: number;
  evaluatedAt: string;
  note?: string;
}

export interface StartupTeaser {
  id: string;
  ownerUid: string;
  ownerName: string;
  ownerRole?: string;
  title: string;
  tagline: string;
  coverImage?: string;
  sector: string;
  stage: StartupStage;
  city: string;
  region: string;
  protectionMode: ProtectionMode;
  problemTeaser: string;
  fundingGoalInr: number;
  seeking?: string[];
  bookmarkCount: number;
  milestoneProgress: number;
  milestonesCompleted: number;
  milestonesTotal: number;
  evaluationStatus: 'ready' | 'pending_quota';
  aiScore: number;
  aiEvaluation?: AiEvaluationPublic;
  scoreHistory?: ScoreHistoryEntry[];
  pitchHash?: string;
  originHash: string;
  createdAt: string;
  updatedAt?: string;
  lastEvaluatedAt?: string;
  isSeeded?: boolean;
}

export interface StartupVault {
  ownerUid: string;
  solutionDetails: string;
  uniqueMoat?: string;
  businessModel: string;
  tractionMetrics?: string;
  gtmStrategy?: string;
  deckUrl?: string;
  aiPrivateMemo?: AiPrivateMemo;
  updatedAt?: string;
}

export interface AccessGrant {
  id: string;
  startupId: string;
  startupTitle?: string;
  ownerUid: string;
  requesterUid: string;
  requesterName: string;
  requesterRole: UserRole;
  requesterOrg?: string;
  requesterLinkedin?: string;
  requesterCity?: string;
  verificationStatus?: 'profile_linked' | 'unverified';
  intentNote: string;
  ndaSigned: boolean;
  ndaSignature?: string;
  ndaTermsHash?: string;
  status: AccessStatus;
  createdAt: string;
  reviewedAt?: string;
}

export interface AccessLog {
  id: string;
  startupId: string;
  ownerUid: string;
  actorUid: string;
  actorName: string;
  actorRole?: string;
  action: 'access_requested' | 'nda_signed' | 'access_approved' | 'access_denied' | 'access_revoked' | 'vault_viewed';
  detail?: string;
  createdAt: string;
}

export interface Milestone {
  id: string;
  ownerUid: string;
  title: string;
  targetDate?: string;
  status: MilestoneStatus;
  note?: string;
  createdAt: string;
}

export interface FeedbackItem {
  id: string;
  authorUid: string;
  authorName: string;
  authorRole: UserRole;
  authorOrg?: string;
  rating: number;
  category: 'Market' | 'Product' | 'Business Model' | 'Execution' | 'General';
  comment: string;
  createdAt: string;
}

export interface AiUsageDoc {
  uid: string;
  windowDate: string;
  dailyCount: number;
  totalEvaluations: number;
  lastEvaluatedAt?: string;
  startupCooldowns?: Record<string, string>;
}

export interface ParticipantSnapshot {
  displayName: string;
  role: UserRole;
  city?: string;
  organization?: string;
  photoURL?: string;
}

export interface ConversationThread {
  id: string;
  participantIds: string[];
  participants: Record<string, ParticipantSnapshot>;
  startupId: string;
  startupTitle: string;
  startupStage?: string;
  startupCity?: string;
  startupScore?: number;
  isSampleThread?: boolean;
  lastMessageText?: string;
  lastSenderId?: string;
  lastMessageAt?: string;
  unreadBy?: Record<string, boolean>;
  lastReadAt?: Record<string, string>;
  typingBy?: Record<string, number>;
  blockedBy?: Record<string, boolean>;
  createdAt: string;
}

export interface MessageReplyRef {
  id: string;
  senderName: string;
  snippet: string;
}

export interface ChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  body: string;
  tag?: 'General' | 'Investment Inquiry' | 'Collaboration' | 'Vault Question';
  replyTo?: MessageReplyRef;
  integrityHash?: string;
  deleted?: boolean;
  deletedAt?: string;
  createdAt: string;
}

export interface ToastNotice {
  id: string;
  tone: 'success' | 'info' | 'warning' | 'error';
  message: string;
}

export type AnalyticsEventType =
  | 'page_view'
  | 'dossier_view'
  | 'sector_filter'
  | 'search_query'
  | 'bookmark'
  | 'message_started'
  | 'pitch_submitted'
  | 'signup';

export interface AnalyticsEvent {
  id: string;
  eventType: AnalyticsEventType;
  sessionId: string;
  uid?: string;
  view: Exclude<AppView, 'admin'>;
  label?: string;
  targetId?: string;
  device: 'mobile' | 'tablet' | 'desktop';
  referrer: string;
  dateKey: string;
  createdAt: string;
}

export interface PrivateUserRecord {
  uid: string;
  email: string;
  provider?: string;
  onboardingComplete: boolean;
  createdAt: string;
  updatedAt?: string;
}

