import type { FeedbackItem, Milestone, StartupTeaser, StartupVault } from '../types';

export const HERO_IMAGE = '/src/assets/images/hero_india_venture_1796405406364.jpg';

export const COVER_PRESETS = [
  {
    label: 'DeepTech & Lab Hardware',
    url: '/src/assets/images/hero_india_venture_1796405406364.jpg',
  },
  {
    label: 'FinTech & UPI Terminal',
    url: '/src/assets/images/startup_fintech_dpi_1796405404254.jpg',
  },
  {
    label: 'Climate & EV Micro-Grid',
    url: '/src/assets/images/startup_climate_ev_1796405405787.jpg',
  },
  {
    label: 'AgriTech & Autonomous Drone',
    url: '/src/assets/images/startup_agritech_drone_1796405405831.jpg',
  },
  {
    label: 'HealthTech Optical Device',
    url: '/src/assets/images/startup_healthtech_ai_1796405404819.jpg',
  },
  {
    label: 'SpaceTech Propulsion',
    url: '/src/assets/images/startup_spacetech_sat_1796405405836.jpg',
  },
] as const;

export interface SeedBundle {
  teaser: StartupTeaser;
  vault: StartupVault;
  milestones: Milestone[];
  feedback: FeedbackItem[];
}

export const SEEDED_INDIA_STARTUPS: SeedBundle[] = [
  {
    teaser: {
      id: 'seed-voltgrid-blr',
      ownerUid: 'seed_founder_ananya',
      ownerName: 'Ananya Deshmukh',
      ownerRole: 'founder',
      title: 'VoltGrid Bharat',
      tagline: 'Swappable LFP micro-grids for Tier-1 & Tier-2 electric two-wheeler delivery fleets.',
      coverImage: '/src/assets/images/startup_climate_ev_1796405405787.jpg',
      sector: 'Climate & EV',
      stage: 'Pre-Seed',
      city: 'Bengaluru',
      region: 'India',
      protectionMode: 'approval_only',
      problemTeaser:
        'Quick-commerce riders across Indian metros lose 2.5+ earning hours daily waiting at slow chargers, while grid peak tariffs crush fleet operator margins.',
      fundingGoalInr: 18_000_000, // ₹1.8 Cr
      seeking: ['Pre-Seed Investment', 'Grid Partners'],
      bookmarkCount: 42,
      milestoneProgress: 75,
      milestonesCompleted: 3,
      milestonesTotal: 4,
      evaluationStatus: 'ready',
      aiScore: 86,
      aiEvaluation: {
        overallScore: 86,
        verdict: 'High Conviction',
        indiaMarketSnapshot:
          'India EV 2W penetration is accelerating rapidly across logistics corridors, making sub-90-second battery swapping a ₹14,000+ Cr infrastructure opportunity.',
        regulatoryNote:
          'Align with BIS battery safety standards (AIS-156) and state DISCOM EV tariff guidelines.',
        factors: [
          { name: 'Market Opportunity', score: 91, rationale: 'Dense quick-commerce rider fleets in Bengaluru, NCR, and Mumbai create immediate anchor demand.' },
          { name: 'Innovation & Moat', score: 82, rationale: 'Solar-buffered off-peak arbitrage plus thermal telemetry tuned for 45°C Indian summers.' },
          { name: 'Execution Feasibility', score: 84, rationale: 'Modular 12-bay cabinets fit inside existing kirana and dark-store footprints.' },
          { name: 'Timing & Demand', score: 90, rationale: 'Rising petrol costs and platform EV mandates drive strong pull from 3PL operators.' },
          { name: 'Monetization Clarity', score: 83, rationale: 'Predictable per-swap UPI AutoPay subscriptions improve cash conversion.' },
        ],
        sources: [
          { title: 'NITI Aayog — Battery Swapping Policy Framework', uri: 'https://www.niti.gov.in/' },
          { title: 'Bureau of Energy Efficiency — EV Charging India', uri: 'https://beeindia.gov.in/' },
        ],
        evaluatedAt: '2026-11-28T09:15:00.000Z',
        modelUsed: 'gemini-4-hydrogen',
      },
      scoreHistory: [
        { score: 78, evaluatedAt: '2026-09-12T10:00:00.000Z', note: 'Initial prototype pitch' },
        { score: 82, evaluatedAt: '2026-10-22T10:00:00.000Z', note: 'First 4 Indiranagar cabinets live' },
        { score: 86, evaluatedAt: '2026-11-28T09:15:00.000Z', note: 'Pilot LOI with 180 delivery riders' },
      ],
      originHash: '9f4a7c2e8b1d5630a8c4e12f9b3a70d2c5e81f4a6b9d0c2e4f8a1b3c5d7e9012',
      createdAt: '2026-09-12T10:00:00.000Z',
      lastEvaluatedAt: '2026-11-28T09:15:00.000Z',
      isSeeded: true,
    },
    vault: {
      ownerUid: 'seed_founder_ananya',
      solutionDetails:
        'Phase-change liquid-assisted thermal enclosures combined with bidirectional inverter cabinets that charge LFP packs during off-peak DISCOM tariff windows and balance dark-store loads.',
      uniqueMoat:
        'Proprietary BMS state-of-health predictor trained on 140,000+ high-heat charge cycles; reduces pack degradation by 24% compared to standard air-cooled racks.',
      businessModel:
        '₹2,850/month unlimited swap pass via UPI AutoPay for 3PL fleet riders + ₹45/swap pay-as-you-go; dark-store host receives 8% revenue share.',
      tractionMetrics:
        '4 live cabinets in East Bengaluru, 184 active riders, ₹4.9L MRR growing 28% MoM, 99.1% cabinet uptime over 90 days.',
      gtmStrategy:
        'Expand to 25 dark-store hubs across Bengaluru & Hyderabad through signed 3PL fleet aggregator partnerships before entering Pune.',
      aiPrivateMemo: {
        executiveThesis:
          'Strong unit economics potential if cabinet utilization holds above 68%. High-heat thermal longevity is a practical differentiator in Indian urban logistics.',
        strengths: [
          'Live Bengaluru revenue with 180+ recurring fleet riders',
          'Off-peak DISCOM arbitrage directly lowers cost per kWh',
          'Asset-light kirana/dark-store siting avoids high real-estate lease overhead',
        ],
        keyRisks: [
          'CapEx intensity when scaling battery pack inventory past 50 stations',
          'Incumbent competition from Battery Smart and Sun Mobility',
          'AIS-156 recertification delays on hardware revisions',
        ],
        competitors: ['Battery Smart', 'Sun Mobility', 'Yulu Energy', 'Honda e:Swap'],
        suggestedMilestones: [
          'Close NBFC asset-leasing line for 300 battery packs',
          'Hit 72% average daily bay utilization across 10 cabinets',
          'Complete AIS-156 Phase 2 durability certification',
        ],
      },
    },
    milestones: [
      { id: 'm1', ownerUid: 'seed_founder_ananya', title: 'Deploy 4 pilot cabinets in Indiranagar', targetDate: 'Oct 2026', status: 'completed', note: 'Average swap time 54 seconds.', createdAt: '2026-09-14T10:00:00.000Z' },
      { id: 'm2', ownerUid: 'seed_founder_ananya', title: 'Integrate UPI AutoPay rider billing', targetDate: 'Nov 2026', status: 'completed', note: '94% auto-debit retention.', createdAt: '2026-10-05T10:00:00.000Z' },
      { id: 'm3', ownerUid: 'seed_founder_ananya', title: 'Sign 180-rider 3PL fleet LOI', targetDate: 'Nov 2026', status: 'completed', note: 'Signed across two quick-commerce hubs.', createdAt: '2026-11-18T10:00:00.000Z' },
      { id: 'm4', ownerUid: 'seed_founder_ananya', title: 'Secure NBFC debt line for 250 packs', targetDate: 'Feb 2027', status: 'in_progress', note: 'Term sheets under review with 2 lenders.', createdAt: '2026-11-28T10:00:00.000Z' },
    ],
    feedback: [
      { id: 'f1', authorUid: 'seed_inv_rohan', authorName: 'Rohan Malhotra', authorRole: 'investor', authorOrg: 'Deccan Seed Collective', rating: 5, category: 'Business Model', comment: 'Strong rider retention numbers. Securing non-dilutive debt for the battery packs before scaling to Hyderabad is the exact right sequence.', createdAt: '2026-11-30T11:20:00.000Z' },
    ],
  },
  {
    teaser: {
      id: 'seed-setuflow-mum',
      ownerUid: 'seed_founder_kabir',
      ownerName: 'Kabir Mehta',
      ownerRole: 'founder',
      title: 'SetuFlow VoicePay',
      tagline: 'Vernacular voice-verified ONDC & OCEN working-capital terminal for Bharat kiranas.',
      coverImage: '/src/assets/images/startup_fintech_dpi_1796405404254.jpg',
      sector: 'FinTech & DPI',
      stage: 'Seed',
      city: 'Mumbai',
      region: 'India',
      protectionMode: 'nda_approval',
      problemTeaser:
        'Over 12M small merchants accept UPI soundbox payments daily yet still rely on informal 36% APR lenders because they lack digital invoice ledgers.',
      fundingGoalInr: 35_000_000, // ₹3.5 Cr
      seeking: ['Seed Lead', 'NBFC Co-Lender'],
      bookmarkCount: 58,
      milestoneProgress: 67,
      milestonesCompleted: 2,
      milestonesTotal: 3,
      evaluationStatus: 'ready',
      aiScore: 89,
      aiEvaluation: {
        overallScore: 89,
        verdict: 'High Conviction',
        indiaMarketSnapshot:
          'Built directly atop India Stack (UPI + Account Aggregator + OCEN), unlocking a ₹2.4L Cr underserved MSME sachet-credit gap.',
        regulatoryNote:
          'Requires RBI Digital Lending Guidelines (DLG) compliance and Account Aggregator FIU partnership.',
        factors: [
          { name: 'Market Opportunity', score: 94, rationale: 'Massive addressable base of UPI-native SMBs across Tier-2/3 India.' },
          { name: 'Innovation & Moat', score: 86, rationale: '11-language noisy-shop ASR converts spoken khata entries into GST-ready cashflow scores.' },
          { name: 'Execution Feasibility', score: 85, rationale: 'Lightweight edge terminal reduces cloud speech inference costs per store.' },
          { name: 'Timing & Demand', score: 92, rationale: 'RBI Account Aggregator adoption and OCEN sachet credit rails are reaching inflection.' },
          { name: 'Monetization Clarity', score: 88, rationale: 'SaaS subscription plus LSP origination fee on NBFC-disbursed micro-loans.' },
        ],
        sources: [
          { title: 'NPCI — UPI Product Statistics', uri: 'https://www.npci.org.in/' },
          { title: 'Sahamati — Account Aggregator Ecosystem', uri: 'https://sahamati.org.in/' },
        ],
        evaluatedAt: '2026-12-01T08:00:00.000Z',
        modelUsed: 'gemini-4-hydrogen',
      },
      scoreHistory: [
        { score: 84, evaluatedAt: '2026-10-10T08:00:00.000Z', note: 'MVP voice terminal in Nashik' },
        { score: 89, evaluatedAt: '2026-12-01T08:00:00.000Z', note: 'First NBFC LSP partnership signed' },
      ],
      originHash: '3c8e1f04a7d92b6510fe4c8a3b2d6e9f14a5c7b8d9e0f123456789abcdef0123',
      createdAt: '2026-10-10T08:00:00.000Z',
      lastEvaluatedAt: '2026-12-01T08:00:00.000Z',
      isSeeded: true,
    },
    vault: {
      ownerUid: 'seed_founder_kabir',
      solutionDetails:
        'Confidential NDA-protected vernacular acoustic model and cashflow underwriting graph that reconciles voice inventory logs with real-time UPI inflows.',
      uniqueMoat:
        'Quantized Marathi/Hindi/Gujarati/Tamil code-mixed speech model trained on 6,200 hours of authentic retail counter audio.',
      businessModel:
        '₹299/month hardware-as-a-service rental + 1.8% loan service provider (LSP) fee on 14-day revolving inventory credit lines.',
      tractionMetrics:
        '640 active merchants across Thane, Nashik, and Surat; ₹1.9 Cr pilot credit originated with 0.9% 30-DPD.',
      gtmStrategy:
        'Distribute through FMCG wholesale distributors who benefit from instant invoice settlement.',
      aiPrivateMemo: {
        executiveThesis:
          'Category-defining distribution wedge via wholesale FMCG credit loops. NDA vault protects real acoustic dataset moat.',
        strengths: [
          'Sub-1% early delinquency on pilot sachet credit',
          'Code-mixed edge ASR works reliably on noisy 4G shop counters',
          'Distributor-led GTM keeps merchant CAC under ₹650',
        ],
        keyRisks: [
          'Hardware distribution wars with PhonePe & Paytm soundboxes',
          'NBFC regulatory shifts around FLDG / digital lending caps',
          'Working-capital default spikes during regional downturns',
        ],
        competitors: ['Khatabook', 'BharatPe', 'Paytm Soundbox', 'OkCredit'],
        suggestedMilestones: [
          'Onboard 2nd RBI-regulated NBFC lending partner',
          'Cross 2,000 active voice terminals in Maharashtra & Gujarat',
          'Launch automated GST GSTR-1 voice filing add-on',
        ],
      },
    },
    milestones: [
      { id: 'm1', ownerUid: 'seed_founder_kabir', title: 'Ship 500 voice terminals in Nashik & Thane', targetDate: 'Oct 2026', status: 'completed', note: '640 deployed ahead of schedule.', createdAt: '2026-10-12T08:00:00.000Z' },
      { id: 'm2', ownerUid: 'seed_founder_kabir', title: 'Complete NBFC OCEN sandbox & live pilot', targetDate: 'Nov 2026', status: 'completed', note: '₹1.9 Cr disbursed via partner.', createdAt: '2026-11-20T08:00:00.000Z' },
      { id: 'm3', ownerUid: 'seed_founder_kabir', title: 'Expand ASR to Tamil & Telugu dialects', targetDate: 'Mar 2027', status: 'in_progress', note: 'Training corpus 70% annotated.', createdAt: '2026-12-01T08:00:00.000Z' },
    ],
    feedback: [],
  },
  {
    teaser: {
      id: 'seed-khetvision-pun',
      ownerUid: 'seed_founder_vikram',
      ownerName: 'Vikram Kulkarni',
      ownerRole: 'founder',
      title: 'KhetVision Optics',
      tagline: 'Multispectral drone diagnostics detecting grape & sugarcane blight 9 days early.',
      coverImage: '/src/assets/images/startup_agritech_drone_1796405405831.jpg',
      sector: 'AgriTech',
      stage: 'MVP',
      city: 'Pune',
      region: 'India',
      protectionMode: 'open',
      problemTeaser:
        'High-value horticulture farmers in Maharashtra and Karnataka lose up to 28% of export yields to late-detected fungal blight and excessive pesticide spraying.',
      fundingGoalInr: 8_500_000, // ₹85 L
      seeking: ['Angel Check', 'Hardware Co-Founder'],
      bookmarkCount: 27,
      milestoneProgress: 50,
      milestonesCompleted: 2,
      milestonesTotal: 4,
      evaluationStatus: 'ready',
      aiScore: 77,
      aiEvaluation: {
        overallScore: 77,
        verdict: 'Strong Potential',
        indiaMarketSnapshot:
          'India precision horticulture exports exceed ₹30,000 Cr annually; Drone Didi & FPO subsidies dramatically lower rural adoption barriers.',
        regulatoryNote:
          'Requires DGCA Type Certification and UIN registration on DigitalSky for commercial drone ops.',
        factors: [
          { name: 'Market Opportunity', score: 80, rationale: 'Export-grade vineyards and pomegranates can pay ₹450/acre for early disease alerts.' },
          { name: 'Innovation & Moat', score: 79, rationale: 'Low-cost 5-band optical pod cuts hardware cost by 60% vs. imported units.' },
          { name: 'Execution Feasibility', score: 74, rationale: 'Seasonal weather and rural operator training require tight FPO partnerships.' },
          { name: 'Timing & Demand', score: 81, rationale: 'EU MRL pesticide compliance rules push exporters toward precision spraying.' },
          { name: 'Monetization Clarity', score: 71, rationale: 'Per-acre scan fee via FPOs is clear; watch seasonal cashflow lumpiness.' },
        ],
        sources: [
          { title: 'DGCA DigitalSky — Drone Regulations India', uri: 'https://digitalsky.dgca.gov.in/' },
        ],
        evaluatedAt: '2026-11-24T14:30:00.000Z',
        modelUsed: 'gemini-4-hydrogen',
      },
      scoreHistory: [
        { score: 72, evaluatedAt: '2026-10-02T14:30:00.000Z', note: 'Lab camera prototype' },
        { score: 77, evaluatedAt: '2026-11-24T14:30:00.000Z', note: 'Completed 1,200-acre Nashik field trial' },
      ],
      originHash: '7b1d4e9a2c5f80316e9a4b7c2d5e8f1a3b6c9d0e2f4a6b8c0d2e4f6a8b0c1d2e',
      createdAt: '2026-10-02T14:30:00.000Z',
      lastEvaluatedAt: '2026-11-24T14:30:00.000Z',
      isSeeded: true,
    },
    vault: {
      ownerUid: 'seed_founder_vikram',
      solutionDetails:
        'Open-showcase pitch: Clip-on 180g multispectral camera module retrofittable onto existing Indian agricultural spray drones, paired with an offline-first Marathi WhatsApp heat-map bot.',
      uniqueMoat:
        'Annotated dataset of 38,000 downy mildew & powdery mildew canopy frames validated with ICAR-NRCG agronomists.',
      businessModel:
        '₹420/acre/season scan subscription sold through Farmer Producer Organizations (FPOs) and grape export houses.',
      tractionMetrics:
        '1,200 acres scanned across 14 Sangli & Nashik vineyards; 31% reduction in fungicide spend during autumn trial.',
      gtmStrategy:
        'Partner with existing rural drone-as-a-service operators rather than buying our own fleet.',
      aiPrivateMemo: {
        executiveThesis:
          'Smart retrofit play avoids expensive full-airframe manufacturing. Open showcase maximizes FPO advisor discovery.',
        strengths: [
          'Retrofits onto existing Indian-made agricultural drones',
          'Clear ROI for export vineyards facing strict EU residue tests',
          'Offline WhatsApp map delivery fits low-literacy workflows',
        ],
        keyRisks: [
          'Revenue concentration around kharif/rabi horticulture windows',
          'Slow procurement cycles with cooperative societies',
          'Cloudy monsoon flights reduce optical reflectance accuracy',
        ],
        competitors: ['Fasal', 'Cropin', 'Marut Drones', 'Garuda Aerospace'],
        suggestedMilestones: [
          'Convert 3 paid export-house contracts covering 5,000 acres',
          'Recruit embedded vision co-founder',
          'Complete DGCA payload integration checklist',
        ],
      },
    },
    milestones: [
      { id: 'm1', ownerUid: 'seed_founder_vikram', title: 'Build 180g 5-band optical pod v1', targetDate: 'Sep 2026', status: 'completed', note: 'BOM cost ₹28,500 at small batch.', createdAt: '2026-09-20T10:00:00.000Z' },
      { id: 'm2', ownerUid: 'seed_founder_vikram', title: 'Scan 1,000+ vineyard acres in Nashik', targetDate: 'Nov 2026', status: 'completed', note: '1,200 acres validated.', createdAt: '2026-11-15T10:00:00.000Z' },
      { id: 'm3', ownerUid: 'seed_founder_vikram', title: 'Launch automated WhatsApp blight alerts', targetDate: 'Jan 2027', status: 'in_progress', note: 'Testing Marathi voice notes.', createdAt: '2026-11-24T10:00:00.000Z' },
      { id: 'm4', ownerUid: 'seed_founder_vikram', title: 'Sign 5,000-acre FPO season contract', targetDate: 'Apr 2027', status: 'planned', note: 'Negotiating with 2 export co-ops.', createdAt: '2026-11-24T10:00:00.000Z' },
    ],
    feedback: [
      { id: 'f1', authorUid: 'seed_collab_meera', authorName: 'Meera Nair', authorRole: 'collaborator', authorOrg: 'AgriOps Advisory', rating: 4, category: 'Product', comment: 'Retrofitting existing spray drones instead of building a full UAV saves at least ₹1.5 Cr in working capital. Would love to connect on Karnataka coffee estates.', createdAt: '2026-11-26T09:10:00.000Z' },
    ],
  },
  {
    teaser: {
      id: 'seed-netrascan-hyd',
      ownerUid: 'seed_founder_priya',
      ownerName: 'Dr. Priya Reddy',
      ownerRole: 'founder',
      title: 'NetraScan Diagnostics',
      tagline: 'Handheld non-mydriatic retinal camera with offline diabetic retinopathy triage.',
      coverImage: '/src/assets/images/startup_healthtech_ai_1796405404819.jpg',
      sector: 'HealthTech',
      stage: 'Pre-Seed',
      city: 'Hyderabad',
      region: 'India',
      protectionMode: 'approval_only',
      problemTeaser:
        'India has over 101M adults with diabetes but fewer than 1 ophthalmologist per 60,000 people outside metros, causing preventable blindness.',
      fundingGoalInr: 22_000_000, // ₹2.2 Cr
      seeking: ['Pre-Seed Investment', 'Clinical Advisor'],
      bookmarkCount: 39,
      milestoneProgress: 60,
      milestonesCompleted: 3,
      milestonesTotal: 5,
      evaluationStatus: 'ready',
      aiScore: 84,
      aiEvaluation: {
        overallScore: 84,
        verdict: 'High Conviction',
        indiaMarketSnapshot:
          'Diabetic screening mandates across primary health centres (Ayushman Arogya Mandirs) and diagnostic chains create durable B2B/B2G demand.',
        regulatoryNote:
          'Requires CDSCO Class B/C medical device approval and DPDP Act health-data consent flows.',
        factors: [
          { name: 'Market Opportunity', score: 89, rationale: '101M+ diabetic population with massive screening deficit in Tier-2/3 clinics.' },
          { name: 'Innovation & Moat', score: 85, rationale: 'On-device quantized triage runs offline in 1.4s without dilating eye drops.' },
          { name: 'Execution Feasibility', score: 78, rationale: 'Clinical founder pedigree offsets CDSCO regulatory cycle timelines.' },
          { name: 'Timing & Demand', score: 86, rationale: 'ABDM digital health ID integration enables seamless referral tracking.' },
          { name: 'Monetization Clarity', score: 82, rationale: 'Device lease + ₹35/scan diagnostic margin fits high-volume pathology chains.' },
        ],
        sources: [
          { title: 'ICMR-INDIAB National Diabetes Study', uri: 'https://www.icmr.gov.in/' },
          { title: 'CDSCO Medical Device Portal', uri: 'https://cdscomdonline.gov.in/' },
        ],
        evaluatedAt: '2026-11-29T16:40:00.000Z',
        modelUsed: 'gemini-4-hydrogen',
      },
      scoreHistory: [
        { score: 79, evaluatedAt: '2026-09-25T16:40:00.000Z', note: 'Initial bench optics review' },
        { score: 84, evaluatedAt: '2026-11-29T16:40:00.000Z', note: '92.4% sensitivity in Hyderabad hospital study' },
      ],
      originHash: '5e2a9c4d1f7b8063e2a5c8d1f4b7e0a3c6d9f2b5e8a1c4d7f0b3e6a9c2d5f801',
      createdAt: '2026-09-25T16:40:00.000Z',
      lastEvaluatedAt: '2026-11-29T16:40:00.000Z',
      isSeeded: true,
    },
    vault: {
      ownerUid: 'seed_founder_priya',
      solutionDetails:
        'Custom folded-optics NIR handheld fundus camera powered by an edge NPU performing instant 5-grade DR severity scoring integrated with ABDM Health Locker.',
      uniqueMoat:
        'Two filed Indian provisional patents on anti-glare coaxial illumination; retrospective validation across 18,400 South Asian retinal images.',
      businessModel:
        '₹4,500/month zero-down device subscription for diagnostic chains + ₹35/patient AI screening report.',
      tractionMetrics:
        'Completed 600-patient prospective pilot at a Hyderabad eye institute (92.4% sensitivity, 94.1% specificity); LOI with 22 Telangana clinics.',
      gtmStrategy:
        'Target regional diabetology chains and diagnostic labs first for fast cash cycles before bidding on state NHM tenders.',
      aiPrivateMemo: {
        executiveThesis:
          'High-impact clinical product with compelling private-clinic economics and founder domain credibility.',
        strengths: [
          'Strong pilot sensitivity/specificity metrics on Indian patient eyes',
          'Offline inference removes rural clinic connectivity risk',
          'Provisional Indian patents filed on coaxial optics',
        ],
        keyRisks: [
          'CDSCO Class C clinical investigation timelines (9–14 months)',
          'Established player Remidio dominates premium clinic tier',
          'Long receivable cycles if relying on government tenders early',
        ],
        competitors: ['Remidio', 'Forus Health', 'Artelus', 'Topcon'],
        suggestedMilestones: [
          'Submit CDSCO Class B/C dossier',
          'Convert 10 Telangana clinics to paid monthly leases',
          'Complete ISO 13485 manufacturing partner audit',
        ],
      },
    },
    milestones: [
      { id: 'm1', ownerUid: 'seed_founder_priya', title: 'File 2 Indian provisional optical patents', targetDate: 'Aug 2026', status: 'completed', note: 'Filed via Hyderabad IP counsel.', createdAt: '2026-08-18T10:00:00.000Z' },
      { id: 'm2', ownerUid: 'seed_founder_priya', title: '600-patient prospective clinical validation', targetDate: 'Nov 2026', status: 'completed', note: '92.4% sensitivity achieved.', createdAt: '2026-11-12T10:00:00.000Z' },
      { id: 'm3', ownerUid: 'seed_founder_priya', title: 'ABDM Sandbox Milestone 2', targetDate: 'Nov 2026', status: 'completed', note: 'Verified.', createdAt: '2026-11-28T10:00:00.000Z' },
      { id: 'm4', ownerUid: 'seed_founder_priya', title: 'CDSCO regulatory dossier submission', targetDate: 'Feb 2027', status: 'in_progress', note: 'IEC 60601 electrical safety testing.', createdAt: '2026-11-29T10:00:00.000Z' },
      { id: 'm5', ownerUid: 'seed_founder_priya', title: 'First 25 commercial clinic installations', targetDate: 'Jun 2027', status: 'planned', note: 'Telangana & Andhra rollout.', createdAt: '2026-11-29T10:00:00.000Z' },
    ],
    feedback: [],
  },
  {
    teaser: {
      id: 'seed-vyomthrust-che',
      ownerUid: 'seed_founder_arjun',
      ownerName: 'Arjun Subramanian',
      ownerRole: 'founder',
      title: 'VyomThrust Propulsion',
      tagline: 'Iodine-fueled Hall-effect micro-thrusters built for 50–150 kg LEO constellations.',
      coverImage: '/src/assets/images/startup_spacetech_sat_1796405405836.jpg',
      sector: 'DeepTech & Space',
      stage: 'Prototype',
      city: 'Chennai',
      region: 'India',
      protectionMode: 'nda_approval',
      problemTeaser:
        'Xenon propellant costs have surged 4x globally, pricing small satellite startups out of orbital station-keeping and active de-orbiting compliance.',
      fundingGoalInr: 40_000_000, // ₹4 Cr
      seeking: ['DeepTech Seed', 'IN-SPACe Grant'],
      bookmarkCount: 33,
      milestoneProgress: 40,
      milestonesCompleted: 2,
      milestonesTotal: 5,
      evaluationStatus: 'ready',
      aiScore: 81,
      aiEvaluation: {
        overallScore: 81,
        verdict: 'Strong Potential',
        indiaMarketSnapshot:
          'IN-SPACe privatization and rising Indian small-sat launches open a high-margin global export market for low-cost electric propulsion.',
        regulatoryNote:
          'Subject to IN-SPACe authorization and SCOMET dual-use export controls for foreign satellite buyers.',
        factors: [
          { name: 'Market Opportunity', score: 84, rationale: 'Global LEO constellation maintenance & 5-year de-orbit mandates create durable pull.' },
          { name: 'Innovation & Moat', score: 91, rationale: 'Solid iodine storage cuts tank volume by 65% and propellant cost by 85% vs. xenon.' },
          { name: 'Execution Feasibility', score: 71, rationale: 'IIT Madras incubation provides vacuum test access; iodine corrosion demands rigor.' },
          { name: 'Timing & Demand', score: 83, rationale: 'India SpaceTech VC inflows and ISRO PSLV POEM flight opportunities are peaking.' },
          { name: 'Monetization Clarity', score: 76, rationale: 'High-ticket unit sales ($85K–$140K/thruster) with long B2B qualification cycles.' },
        ],
        sources: [
          { title: 'IN-SPACe — Indian Space Promotion & Authorization', uri: 'https://www.inspace.gov.in/' },
        ],
        evaluatedAt: '2026-11-21T12:00:00.000Z',
        modelUsed: 'gemini-4-hydrogen',
      },
      scoreHistory: [
        { score: 81, evaluatedAt: '2026-11-21T12:00:00.000Z', note: 'Vacuum chamber ignition benchmark' },
      ],
      originHash: '1a3c5e7f9b2d4068a1c3e5f7b9d204681a3c5e7f9b2d4068a1c3e5f7b9d20468',
      createdAt: '2026-11-21T12:00:00.000Z',
      lastEvaluatedAt: '2026-11-21T12:00:00.000Z',
      isSeeded: true,
    },
    vault: {
      ownerUid: 'seed_founder_arjun',
      solutionDetails:
        'NDA-protected ceramic-lined cathode assembly resistant to halogen corrosion, delivering 18 mN thrust at 300W bus power using solid sublimating iodine propellant.',
      uniqueMoat:
        'Spun out of Chennai aerospace propulsion research; patent-pending RF neutralizer removes fragile hollow-cathode heaters.',
      businessModel:
        'Direct propulsion subsystem sales (₹80L–₹1.1Cr per flight unit) + telemetry health license.',
      tractionMetrics:
        '120-hour continuous vacuum chamber firing completed; applied for ISRO PSLV POEM orbital demo slot.',
      gtmStrategy:
        'Secure 2 Indian EO constellation partners first, then export to European & ASEAN small-sat integrators.',
      aiPrivateMemo: {
        executiveThesis:
          'Deep technical moat with strong export margin profile; patient DeepTech capital required until orbital heritage.',
        strengths: [
          'Dramatic cost & volume advantage over xenon Hall thrusters',
          '120-hour vacuum firing de-risks core physics',
          'Strong ISRO/IN-SPACe orbital testbed access',
        ],
        keyRisks: [
          '24-month path to flight heritage before large commercial orders',
          'Long-duration iodine corrosion on satellite solar panels',
          'SCOMET export compliance timelines',
        ],
        competitors: ['Bellatrix Aerospace', 'ThrustMe (France)', 'Manastu Space', 'Exotrail'],
        suggestedMilestones: [
          'Complete 500-hour endurance vacuum firing',
          'Lock ISRO PSLV POEM flight qualification slot',
          'Sign paid engineering-model MOU with 1 satellite OEM',
        ],
      },
    },
    milestones: [
      { id: 'm1', ownerUid: 'seed_founder_arjun', title: '120-hr vacuum chamber hot-fire', targetDate: 'Nov 2026', status: 'completed', note: 'Stable plasma plume verified.', createdAt: '2026-11-10T10:00:00.000Z' },
      { id: 'm2', ownerUid: 'seed_founder_arjun', title: 'Submit IN-SPACe seed grant application', targetDate: 'Nov 2026', status: 'completed', note: 'Shortlisted for technical review.', createdAt: '2026-11-19T10:00:00.000Z' },
      { id: 'm3', ownerUid: 'seed_founder_arjun', title: '500-hr cathode corrosion test', targetDate: 'Mar 2027', status: 'in_progress', note: 'Running in partner chamber.', createdAt: '2026-11-21T10:00:00.000Z' },
      { id: 'm4', ownerUid: 'seed_founder_arjun', title: 'Deliver EM unit to satellite OEM', targetDate: 'Jul 2027', status: 'planned', note: 'Pending thermal-vac.', createdAt: '2026-11-21T10:00:00.000Z' },
      { id: 'm5', ownerUid: 'seed_founder_arjun', title: 'PSLV POEM orbital demonstration', targetDate: 'Q4 2027', status: 'planned', note: 'Target flight heritage.', createdAt: '2026-11-21T10:00:00.000Z' },
    ],
    feedback: [],
  },
  {
    teaser: {
      id: 'seed-kavakstack-ncr',
      ownerUid: 'seed_founder_sanya',
      ownerName: 'Sanya Kapoor',
      ownerRole: 'founder',
      title: 'KavakStack DPDP',
      tagline: 'Automated India DPDP Act consent & data-lineage guardrails for B2B SaaS teams.',
      coverImage: '/src/assets/images/hero_india_venture_1796405406364.jpg',
      sector: 'SaaS & AI',
      stage: 'Idea',
      city: 'Delhi NCR',
      region: 'India',
      protectionMode: 'open',
      problemTeaser:
        'Mid-market Indian SaaS, FinTech, and D2C teams face heavy statutory penalties under the DPDP Act yet struggle to map PII scattered across databases and WhatsApp logs.',
      fundingGoalInr: 4_500_000, // ₹45 L
      seeking: ['Pre-Seed Angel', 'Security Co-Founder'],
      bookmarkCount: 19,
      milestoneProgress: 33,
      milestonesCompleted: 1,
      milestonesTotal: 3,
      evaluationStatus: 'ready',
      aiScore: 73,
      aiEvaluation: {
        overallScore: 73,
        verdict: 'Strong Potential',
        indiaMarketSnapshot:
          'India Digital Personal Data Protection (DPDP) Act enforcement drives urgent compliance spend across 50,000+ digital-first enterprises.',
        regulatoryNote:
          'Must stay updated with MeitY DPDP Rules, Consent Manager registration criteria, and RBI data localization norms.',
        factors: [
          { name: 'Market Opportunity', score: 82, rationale: 'Mandatory statutory compliance creates non-discretionary SaaS budgets.' },
          { name: 'Innovation & Moat', score: 68, rationale: 'Developer-first CI/CD PII scanner is helpful; differentiation vs. incumbents needs sharpening.' },
          { name: 'Execution Feasibility', score: 78, rationale: 'Pure software architecture enables capital-efficient MVP build.' },
          { name: 'Timing & Demand', score: 85, rationale: 'DPDP enforcement deadlines make 2026–2027 peak buying window.' },
          { name: 'Monetization Clarity', score: 72, rationale: 'Predictable tiered ARR (₹1.5L–₹8L/yr per mid-market customer).' },
        ],
        sources: [
          { title: 'MeitY — Digital Personal Data Protection Act', uri: 'https://www.meity.gov.in/' },
        ],
        evaluatedAt: '2026-12-02T07:10:00.000Z',
        modelUsed: 'gemini-4-hydrogen',
      },
      scoreHistory: [
        { score: 73, evaluatedAt: '2026-12-02T07:10:00.000Z', note: 'Initial idea evaluation' },
      ],
      originHash: 'c2d4e6f8a0b1c3d5e7f9a2b4c6d8e0f1a3b5c7d9e1f3a5b7c9d1e3f5a7b9c1d3',
      createdAt: '2026-12-02T07:10:00.000Z',
      lastEvaluatedAt: '2026-12-02T07:10:00.000Z',
      isSeeded: true,
    },
    vault: {
      ownerUid: 'seed_founder_sanya',
      solutionDetails:
        'Drop-in SDK and GitHub Action that automatically classifies Indian PII (Aadhaar, PAN, UPI VPA, phone numbers) across Postgres/Mongo/BigQuery and generates multilingual consent receipts in 22 scheduled languages.',
      uniqueMoat:
        'Native regex + lightweight transformer tuned specifically for Indian identifiers and vernacular notice templates.',
      businessModel:
        'Developer tier free; Growth tier ₹18,000/month; Enterprise Consent Manager ₹65,000/month.',
      tractionMetrics:
        '18 design-partner CTO interviews completed in Gurugram & Noida; 4 beta waitlist sign-ups.',
      gtmStrategy:
        'Open-source the Indian PII GitHub Action to drive bottom-up engineering adoption, converting compliance officers on audit readiness.',
      aiPrivateMemo: {
        executiveThesis:
          'Timely regulatory tailwind with low burn requirement. Needs fast design-partner conversions to stand out from Sprinto and Privy.',
        strengths: [
          'Urgent statutory compliance driver in India',
          'Open-source developer wedge keeps early acquisition cheap',
          'High gross margins typical of B2B compliance SaaS',
        ],
        keyRisks: [
          'Crowded compliance space with well-funded players like Sprinto & OneTrust',
          'Idea-stage with no paying customers yet',
          'Potential shifts in MeitY Consent Manager rules',
        ],
        competitors: ['Sprinto', 'Privy (IDfy)', 'Scrut Automation', 'Securiti'],
        suggestedMilestones: [
          'Ship open-source Indian PII scanner on GitHub',
          'Convert 3 Gurugram fintechs to paid pilot contracts',
          'Add 10-language DPDP consent notice generator',
        ],
      },
    },
    milestones: [
      { id: 'm1', ownerUid: 'seed_founder_sanya', title: 'Complete 15+ CTO discovery interviews', targetDate: 'Nov 2026', status: 'completed', note: '18 interviews done.', createdAt: '2026-11-25T07:10:00.000Z' },
      { id: 'm2', ownerUid: 'seed_founder_sanya', title: 'Release OSS Indian PII GitHub Action', targetDate: 'Jan 2027', status: 'in_progress', note: 'PAN/Aadhaar/UPI rules complete.', createdAt: '2026-12-02T07:10:00.000Z' },
      { id: 'm3', ownerUid: 'seed_founder_sanya', title: 'Sign 3 paid design partners', targetDate: 'Mar 2027', status: 'planned', note: 'Targeting D2C & FinTech.', createdAt: '2026-12-02T07:10:00.000Z' },
    ],
    feedback: [],
  },
];

export function getSeedBundle(id: string): SeedBundle | undefined {
  return SEEDED_INDIA_STARTUPS.find((s) => s.teaser.id === id);
}
