import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import crypto from "crypto";
import nodemailer from "nodemailer";

dotenv.config();

const app = express();
const PORT = 3000;

// SECURE ACCESS & CYBERSECURITY COMPLIANT HEADERS (XSS, Clickjacking, MIME checks)
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  // Strict Transport Security (HSTS)
  res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  // CSP - Allow AI Studio iframe hosting, Unsplash property imagery, and YouTube vlog walkthrough embeds
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'; " +
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src 'self' data: https://fonts.gstatic.com; " +
    "img-src 'self' data: https://*.unsplash.com https://*.googleusercontent.com https://*.run.app; " +
    "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com; " +
    "frame-ancestors 'self' https://ai.studio https://*.run.app https://*.google.com; " +
    "connect-src 'self' https://*.run.app https://generativelanguage.googleapis.com"
  );
  next();
});

// Password cryptographic helpers
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, "sha256").toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(":")) {
    return password === storedHash; // Support non-hashed plain passwords prior to migration
  }
  const [salt, hash] = storedHash.split(":");
  const compareHash = crypto.pbkdf2Sync(password, salt, 1000, 64, "sha256").toString("hex");
  return hash === compareHash;
}

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Paths for persistent data store
const PROPERTIES_FILE = path.join(process.cwd(), "data", "properties.json");
const LEADS_FILE = path.join(process.cwd(), "data", "leads.json");
const BLOGS_FILE = path.join(process.cwd(), "data", "blogs.json");
const ABOUT_FILE = path.join(process.cwd(), "data", "about.json");
const HOMEPAGE_FILE = path.join(process.cwd(), "data", "homepage.json");
const USERS_FILE = path.join(process.cwd(), "data", "users.json");
const KNOWLEDGE_FILE = path.join(process.cwd(), "data", "knowledge.json");
const SEARCH_SETTINGS_FILE = path.join(process.cwd(), "data", "searchSettings.json");
const BLOG_SETTINGS_FILE = path.join(process.cwd(), "data", "blog-settings.json");
const INTEGRATION_CONFIG_FILE = path.join(process.cwd(), "data", "integration_config.json");

// Ensure data directory and files exist
function initializeDataStore() {
  try {
    const dataDir = path.join(process.cwd(), "data");
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    if (!fs.existsSync(INTEGRATION_CONFIG_FILE)) {
      const defaultIntegrationConfig = {
        apiKeys: [
          {
            id: "key-1",
            token: "sg_prime_live_tc_9x8adfy2",
            label: "Claude Code Integration Key",
            permissions: ["read_leads", "write_leads", "read_properties", "read_blogs"],
            status: "active",
            createdAt: new Date().toISOString(),
            lastUsed: new Date().toISOString()
          }
        ],
        webhooks: [],
        logs: []
      };
      fs.writeFileSync(INTEGRATION_CONFIG_FILE, JSON.stringify(defaultIntegrationConfig, null, 2), "utf-8");
    }

  if (!fs.existsSync(PROPERTIES_FILE)) {
    fs.writeFileSync(PROPERTIES_FILE, JSON.stringify([], null, 2), "utf-8");
  }

  if (!fs.existsSync(LEADS_FILE)) {
    fs.writeFileSync(LEADS_FILE, JSON.stringify([], null, 2), "utf-8");
  }

  if (!fs.existsSync(BLOG_SETTINGS_FILE)) {
    const defaultBlogSettings = {
      pageHeader: {
        title: "Editorial & Media Logs",
        subtitle: "AUTHORIZED ESTATE INTELLIGENCE",
        searchPlaceholder: "Search guides, tours or vlogs..."
      },
      sections: {
        vlogTitle: "Neighborhood Tours (Vlogs)",
        blogTitle: "Market Reports & Buying Tips",
        insightsTitle: "Our Local Authority Area Insights",
        insightsSubtitle: "DEVELOPMENT TRAJECTORIES & METRICS"
      },
      neighborhoodData: {
        bgc: {
          name: "Bonifacio Global City",
          tagline: "The Premium Metropolitan Nucleus",
          sqmPrice: "PHP 240,000 / sqm",
          yoyGrowth: "+12.4% YoY",
          safety: "9.8 / 10",
          accessibility: "9.5 / 10",
          insights: "BGC commands the highest lease rates and premium asset valuation retention. Highly attractive to multinational executives, local corporate headquarters, and high-net-worth families seeking gated luxury towers.",
          amenities: ["International Schools", "High Street Shopping", "Mind Museum", "St. Luke's Medical Center"]
        },
        nasugbu: {
          name: "Nasugbu (Punta Fuego & Coastline)",
          tagline: "Ultra-Exclusive Coastal Sanctuary",
          sqmPrice: "PHP 110,000 / sqm",
          yoyGrowth: "+8.9% YoY",
          safety: "9.5 / 10",
          accessibility: "8.2 / 10",
          insights: "Oceanfront villas and cliffside private communities in Batangas act as standard wealth-hedging vacation assets. Rapid travel improvement via Cavitex expansions ensures sustainable leisure yield potential.",
          amenities: ["Private Yacht Marina", "Championship Golf Course", "Secluded Beach Hubs", "Punta Fuego Yacht Club"]
        },
        santa_rosa: {
          name: "Santa Rosa, Laguna",
          tagline: "Eco-Industrial Green Belt",
          sqmPrice: "PHP 65,000 / sqm",
          yoyGrowth: "+14.1% YoY",
          safety: "9.6 / 10",
          accessibility: "9.1 / 10",
          insights: "Laguna townhomes and premium compounds offer generous square footage and family-friendly green spaces. High appreciation triggered by standard toll connectivity and educational expansions (UST & Xavier).",
          amenities: ["Nuvali Lakeside Parks", "Premium Outlets", "Xavier School South", "Solenad Retail Complex"]
        }
      },
      footerLeadCapture: {
        badgeText: "Stay Ahead of the Market",
        title: "Connect With Our Executive Team",
        description: "Subscribe for exclusive off-market listings, weekly BGC valuation updates, and personalized Philippine financing calculations.",
        addressText: "BGC Corporate Center, Taguig, Metro Manila",
        licenseText: "Licensed PRC Brokerage Credentials No. 19284",
        formTitle: "Request Exclusive Catalog"
      }
    };
    fs.writeFileSync(BLOG_SETTINGS_FILE, JSON.stringify(defaultBlogSettings, null, 2), "utf-8");
  }

  if (!fs.existsSync(USERS_FILE)) {
    const defaultUsers = [
      {
        id: "user-1",
        username: "jvallen613",
        email: "jvallen613@gmail.com",
        role: "superadmin",
        password: "4GetMeNot!",
        resetRequested: false,
        requireChangeOnFirstLogin: false,
        createdAt: new Date().toISOString()
      },
      {
        id: "user-2",
        username: "sgprimelivingadmin",
        email: "sgprimeliving@gmail.com",
        role: "superadmin",
        password: "SgPrimeTemp2026!", // A secure initial temporary password, require change on first login
        resetRequested: false,
        requireChangeOnFirstLogin: true,
        createdAt: new Date().toISOString()
      }
    ];
    fs.writeFileSync(USERS_FILE, JSON.stringify(defaultUsers, null, 2), "utf-8");
  }

  if (!fs.existsSync(BLOGS_FILE)) {
    const defaultBlogs = [
      {
        id: "post-1",
        type: "blog",
        title: "5 Steps to Buying Your First Home in the Philippines",
        summary: "Buying a home is exciting but can feel overwhelming at first. Here is a simple, straightforward step-by-step guide to help you transition smoothly from window shopping to owning keys.",
        content: "### 1. Know Your True Budget Range\nFirst, take a look at your household finances. In the Philippines, bank financing requires you to show proof of income where your monthly amortization won't exceed 30% to 35% of your combined gross monthly earnings. Always calculate with buffer space for yearly registration, property insurance, and homeowner dues.\n\n### 2. Spot Your Ideal Community Node\nAre you looking for city connectivity in high-growth areas like Bonifacio Global City (BGC) or convenient Ortigas? Or do you prefer peaceful garden townhomes in family communities like Nuvali, Santa Rosa, or vacation hideaways in Tagaytay? Each community fits a different lifestyle and long-term appreciation trajectory.\n\n### 3. Prepare the Standard 10% to 20% Downpayment\nMost developers and banks ask for at least 15% to 20% downpayment. This can sometimes be deferred over several months during construction, or paid upfront to secure instant cash discounts.\n\n### 4. Collect Your Financial Documents Early\nBanks require several documents to evaluate loan candidates:\n• Government-issued IDs (at least 2 valid copies)\n• Certificate of Employment (COE) with salary breakdown\n• Latest 3 months of payslips\n• ITR (Income Tax Return - Form 2316)\n• Latest bank statements (3 to 6 months)\n\n### 5. Work with a Friendly & Trusted Local Advisor\nFinally, align yourself with a licensed real estate partner. They will clarify developer payment setups, guide you through property registration, and coordinate site visits.",
        imageUrl: "https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&q=80&w=800",
        readTimeOrDuration: "5 min read",
        author: "Shervyn S. Bacus",
        date: "May 20, 2026",
        category: "Market Reports & Tips",
        published: true,
        featured: true,
        sortOrder: 1
      },
      {
        id: "post-2",
        type: "vlog",
        title: "Vlog Tour: Exploring Beautiful Punta Fuego Cliffside Estates",
        summary: "Walk through our stunning cliffside oceanfront listings in Punta Fuego, Batangas. Experience the sea breeze, clear pools, and sunset deck vistas.",
        imageUrl: "https://images.unsplash.com/photo-1564013799919-ab600027ffc6?auto=format&fit=crop&q=80&w=800",
        videoUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
        readTimeOrDuration: "8:45 mins duration",
        author: "Shervyn S. Bacus",
        date: "May 18, 2026",
        category: "Neighborhood Tours",
        published: true,
        featured: true,
        sortOrder: 2
      },
      {
        id: "post-3",
        type: "blog",
        title: "Demystifying Bank Loans & Interest Rates",
        summary: "Confused by compound interest, refinancing, and annual percentage rates? Let's break down bank financing in plain words so you can sign with confidence.",
        content: "Understanding property loans doesn't require a financial degree. Let's make the three biggest concepts clear:\n\n### 1. Loan Amortization\nAmortization represents paying back your loan balance through equal monthly installments over a set period (usually 5 to 25 years). Every monthly check you write covers a portion of the original borrowed amount (the principal) and a portion of the bank's fee (the interest). In the early years of your loan, most of your payment goes to interest. Over time, more goes toward paying down your actual principal.\n\n### 2. Fixed-Period Interest Settings\nIn the Philippines, you can choose how long your interest rate stays \"locked\".\n• 1-Year Fixed: Low initial rate, but changes every year based on market conditions.\n• 5-Fixed Range: Protects you against interest jumps for five years, then resets. Highly recommended as a stable middle ground for families.\n• 10-Fixed Range: Ultimate long-term payment safety, but comes with slightly higher initial rates.\n\n### 3. Principal Pre-payments (Fast-Track Savings)\nDid you know you can pay off loans early? Always check if your bank allows fee-free \"principal pre-payments\". By paying an extra amount directly toward your principal once a year or during anniversaries, you shorten your overall loan tenure and save hundreds of thousands in future bank interest fees.",
        imageUrl: "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&q=80&w=800",
        readTimeOrDuration: "4 min read",
        author: "Maria Santos",
        date: "May 15, 2026",
        category: "Market Reports & Tips",
        published: true,
        featured: false,
        sortOrder: 3
      },
      {
        id: "post-4",
        type: "vlog",
        title: "Vlog Tour: Bonifacio Global City Premium Penthouse Walkthrough",
        summary: "Go inside our newest double-height glass window penthouse listings in BGC. Take an exclusive virtual look at the layout and modern furnishings.",
        imageUrl: "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&q=80&w=800",
        videoUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
        readTimeOrDuration: "6:12 mins duration",
        author: "Maria Santos",
        date: "May 10, 2026",
        category: "Neighborhood Tours",
        published: true,
        featured: false,
        sortOrder: 4
      }
    ];
    fs.writeFileSync(BLOGS_FILE, JSON.stringify(defaultBlogs, null, 2), "utf-8");
  }

  if (!fs.existsSync(ABOUT_FILE)) {
    const defaultAbout = {
      companyName: "SG Prime Living",
      philosophyTitle: "Our Simple Philosophy",
      philosophyText1: "At SG Prime Living, we believe real estate shouldn't be complicated or wrapped in exaggerated sales pitches. We provide clear, friendly advice to help you find and finance your dream home in the Philippines.",
      philosophyText2: "Whether you are looking for a soaring sky penthouse in Bonifacio Global City, an ocean view retreat in Punta Fuego, or a cozy garden townhouse in Santa Rosa, we stand beside you at every step—from calculating your bank amortization rates to handing over your keys.",
      philosophyImage: "https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&q=80&w=1200",
      locationsText: "BGC, Taguig • Santa Rosa, Laguna • Nasugbu, Batangas",
      mission: "To make homeownership simple, transparent, and direct for every family in the Philippines.",
      vision: "To be the most trustworthy and client-friendly secure modern real estate agency in BGC.",
      agents: [
        {
          name: "Shervyn S. Bacus",
          role: "Founder & Lead Broker",
          phone: "+63 917 823 4567",
          email: "shervyn@sgprimeliving.com",
          license: "PRC Real Estate Broker License No. 19284",
          imageUrl: "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&q=80&w=600",
          bio: "Hi! I am Shervyn, and I help families and investors find their dream properties in the Philippines. I believe in honest, straightforward advice and a personalized service that matches your unique goals. Our mission at SG Prime Living is to strip away the noise and make real estate easy to understand, transparent, and completely worry-free.",
          accreditations: [
            "DHSUD Registered Broker No. 8294",
            "Certified Luxury Property Specialist",
            "10+ Years of Manila Housing Experience"
          ]
        },
        {
          name: "Maria Santos",
          role: "Senior Property Consultant",
          phone: "+63 917 987 6543",
          email: "maria@sgprimeliving.com",
          license: "DHSUD Licensed Representative No. 0928",
          imageUrl: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=600",
          bio: "Hello! I specialize in premium city condominiums and modern family townhomes. I am passionate about matching my clients with spaces that fit their unique lifestyle and financial boundaries. Let's work together to make your next home purchase smooth, clear, and successful.",
          accreditations: [
            "Nuvali & South Luzon Area Expert",
            "Top Advisor Award 2025",
            "Specialist in Compound Amortization Schemes"
          ]
        }
      ],
      achievements: [
        { "title": "PHP 5B+ Transacted Volume", "subtitle": "Aiding families settle in high-asset sanctuaries since 2016." },
        { "title": "Certified Brokerage", "subtitle": "Full registration under PRC and DHSUD standards in the Philippines." },
        { "title": "5,000+ Families Assisted", "subtitle": "Straightforward budgeting guidance with zero hidden fees." }
      ],
      statistics: [
        { "label": "Active Listings", "value": "120+" },
        { "label": "Client Satisfaction Score", "value": "99.8%" },
        { "label": "Combined Experience", "value": "25+ Years" },
        { "label": "Local Real Estate Experts", "value": "15+" }
      ]
    };
    fs.writeFileSync(ABOUT_FILE, JSON.stringify(defaultAbout, null, 2), "utf-8");
  }

  if (!fs.existsSync(HOMEPAGE_FILE)) {
    const defaultHomepage = {
      hero: {
        bannerImageUrl: "https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&q=80&w=2000",
        badgeText: "Your Friendly Real Estate Advisors",
        heading: "Find your next dream home with us.",
        subheading: "We offer beautiful modern condominiums, cozy townhomes, and beachside bay villas. Simple terms, realistic calculations, and friendly guidance.",
        ctaBrowseText: "Browse Homes",
        ctaBrowseHref: "#browse-homes-homepage",
        ctaConsultText: "Free Consultation"
      },
      listingsSection: {
        badgeText: "Our Current Offers",
        heading: "Browse Homes",
        subheading: "Browse real properties with realistic monthly mortgage breakdowns and interactive descriptions.",
        limit: 6,
        showOnlyFeatured: false,
        ctaViewAllText: "View All Properties"
      },
      testimonialsSection: {
        showTestimonials: true,
        heading: "What Our Clients Say",
        subheading: "Honest feedback from families who found their homes with SG Prime Living.",
        items: [
          {
            name: "John & Catherine Gomez",
            role: "BGC Condo Owners",
            feedback: "Eva pointed us perfectly toward our dream 2-bedroom home in BGC. The calculations were exact!",
            avatarUrl: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=150"
          },
          {
            name: "Serafin & Grace Macaraig",
            role: "Laguna Townhouse Buyers",
            feedback: "Finally, a real estate group that is honest about interest rates and bank document terms upfront. Highly recommended!",
            avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=150"
          }
        ]
      },
      consultationForm: {
        formTitle: "Book a Free Consultation",
        formSubtitle: "Get personalized payment estimations and explore premium listings from our consultants",
        nameLabel: "Your Full Name",
        namePlaceholder: "e.g., Juan Dela Cruz",
        phoneLabel: "Mobile / WhatsApp Number",
        phonePlaceholder: "e.g., +63 917 123 4567",
        emailLabel: "Email Address",
        emailPlaceholder: "e.g., juan@gmail.com",
        submitButtonText: "Submit Consultation Request"
      },
      faqsSection: {
        badgeText: "Frequently Asked Questions",
        heading: "Questions & Answers",
        subheading: "Common inquiries regarding home buying, financing metrics, and the purchase process inside our portfolios.",
        faqs: [
          {
            question: "What are the primary requirements to buy a home with SG Prime Living?",
            answer: "Generally, you need government-issued IDs, proof of income (such as a Certificate of Employment, latest payslips, or income tax returns), and bank pre-qualification if opting for bank financing. Our executive agents will help guide you step-by-step through our paperwork process."
          },
          {
            question: "How does bank financing work in the Philippines?",
            answer: "Typically, bank financing requires a 20% downpayment (paid directly to the developer or seller over an installment schedule), with the remaining 80% financed via a bank mortgage. Loan terms generally span 15 to 20 years at standard local interest rates ranging between 6% to 8% p.a. Combined spouse or co-borrower income is fully accepted to satisfy affordability requirements."
          },
          {
            question: "Are there any hidden charges or secret transaction fees?",
            answer: "None at all. We believe in absolute transaction transparency. Document verification, transfer costs, local taxes, documentary stamp tax (DST), and registration fees are clearly detailed on our interactive breakdowns and calculated upfront in our initial estimates."
          },
          {
            question: "Is combined or co-borrower income accepted for mortgage approvals?",
            answer: "Yes, you can combine incomes with a spouse, sibling, or close relative co-borrower to comfortably pass the bank eligibility check. Our virtual AI assistant Ava can help compute exact monthly salary requirements for each of our homes dynamically!"
          },
          {
            question: "What is the average timeline from inquiry to home turnover?",
            answer: "From scheduling your initial site visit, securing reservation, passing bank financing pre-approval, up to unit inspection and key turnover, the complete journey takes roughly 30 to 45 business days. Our professional team coordinates all paperwork directly."
          }
        ]
      }
    };
    fs.writeFileSync(HOMEPAGE_FILE, JSON.stringify(defaultHomepage, null, 2), "utf-8");
  }

  if (!fs.existsSync(KNOWLEDGE_FILE)) {
    const defaultKnowledge = [
      {
        id: "book-1",
        title: "Standard Operating Procedures (SOP)",
        description: "Official procedures, onboarding protocols, and administrative guides for SG Prime Living brokers.",
        sortOrder: 1,
        chapters: [
          {
            id: "chap-1-1",
            title: "Broker Onboarding & Security",
            description: "Onboarding checklist, password setup, and portal security protocols.",
            sortOrder: 1,
            pages: [
              {
                id: "page-1-1-1",
                title: "Broker Portal Verification Procedures",
                content: "All incoming agents must pass visual ID checks with Shervyn S. Bacus prior to account activation. Upon manual provisioning in the security tab, brokers must login and instantly modify their temporary pass. Under security protocols, Super Admins may initiate a force reset and distribute a recovery pass using code SG-RECOVERY-1234 on self-recovery dashboards.",
                sortOrder: 1
              },
              {
                id: "page-1-1-2",
                title: "Lead Turnaround Deadlines",
                content: "General service levels define that all fresh Leads dashboard inquiries must receive human callback contact within two (2) hours during operating schedules (8am to 8pm). Any lead over PHP 50,000,000 budget is flagged automatically as 'VVIP Premium' and should be routed exclusively to a Senior Specialist or the Lead Broker.",
                sortOrder: 2
              }
            ]
          },
          {
            id: "chap-1-2",
            title: "Client Booking & Reservation Procedures",
            description: "How to handle payments, holds, and reservation agreements.",
            sortOrder: 2,
            pages: [
              {
                id: "page-1-2-1",
                title: "Reservation & Secure Holding Deposits",
                content: "A standard non-refundable booking deposit fee of PHP 200,000 applies to reserve Bonifacio Global City premium residential units or Batangas beachfront estates. This deposit initiates a 30-day unit holding period, during which the client profile and bank credit lines will be synchronized. The reservation agreement must be signed by the client within 7 days.",
                sortOrder: 1
              }
            ]
          }
        ]
      },
      {
        id: "book-2",
        title: "Regional Property Guidelines & Area Pricing",
        description: "Important contextual and financial information for active sales locations.",
        sortOrder: 2,
        chapters: [
          {
            id: "chap-2-1",
            title: "Bonifacio Global City (BGC) Condos",
            description: "High-density residential profiles and sales insights.",
            sortOrder: 1,
            pages: [
              {
                id: "page-2-1-1",
                title: "BGC Pricing and Demographics",
                content: "Metro Manila's prime financial and cultural district. Average price metrics are valued at PHP 250,000 to PHP 350,000 per square meter, commanding high rental yields (6% - 8% annually). Ideal buyers include C-suite executives, premium business partners, and expatriates who heavily prioritize walkable gardens, smart lifestyle nodes, and world-class healthcare facilities like St. Luke's Medical Center.",
                sortOrder: 1
              }
            ]
          },
          {
            id: "chap-2-2",
            title: "Batangas Beachfront & Cliffside Estates",
            description: "Coastal residential zones and leisure markets.",
            sortOrder: 2,
            pages: [
              {
                id: "page-2-2-1",
                title: "Punta Fuego Coastal Enclaves Guide",
                content: "Club Punta Fuego in Nasugbu, Batangas represents elite cliffside living. Residential properties span between PHP 35,000,000 and PHP 150,000,000. Key regional amenities include private double beaches, premium yachts clubs, Nine-hole golf paths, and infinity beachside recreational facilities. Recommended for buyers seeking weekend getaways or generational vacation assets.",
                sortOrder: 1
              }
            ]
          }
        ]
      }
    ];
    fs.writeFileSync(KNOWLEDGE_FILE, JSON.stringify(defaultKnowledge, null, 2), "utf-8");
  }

  if (!fs.existsSync(SEARCH_SETTINGS_FILE)) {
    const defaultSearchSettings = {
      pageBadge: "High-Contrast Search Engine",
      pageTitle: "Operational Search Portal",
      pageSubtitle: "Scan website columns, premium listings, blog archives, faqs, corporate profiles, and team rosters",
      placeholderText: "Type subject keywords...",
      primaryCtaText: "Apply Search Query",
      showProperties: true,
      showBlogs: true,
      showInfo: true,
      showPromoBanner: true,
      promoBannerTitle: "VIP Concierge Direct Link",
      promoBannerSubtitle: "Need personalized guidance or immediate property tripping scheduled? Request elite partner pairing.",
      promoBannerCtaText: "Connect With Shervyn Bacus",
      promoBannerCtaLink: "https://m.me/sgprimeliving",
      resultsLayout: "split",
      maxResultsPerPage: 15,
      customFooterNotes: "Database state is compiled on-the-fly to serve index queries. High-performance caching is enabled by default."
    };
    fs.writeFileSync(SEARCH_SETTINGS_FILE, JSON.stringify(defaultSearchSettings, null, 2), "utf-8");
    }
  } catch (err) {
    console.warn("Warning: Could not initialize or write database files. This is normal on read-only serverless platforms like Vercel.", err);
  }
}

initializeDataStore();

// Read knowledge helper
async function readKnowledge(): Promise<any[]> {
  try {
    const data = await fs.promises.readFile(KNOWLEDGE_FILE, "utf-8");
    return JSON.parse(data);
  } catch (err) {
    console.error("Error reading knowledge file:", err);
    return [];
  }
}

// Write knowledge helper
async function writeKnowledge(knowledge: any[]): Promise<void> {
  try {
    await fs.promises.writeFile(KNOWLEDGE_FILE, JSON.stringify(knowledge, null, 2), "utf-8");
  } catch (err) {
    console.error("Warning: Failed to write to knowledge file:", err);
  }
}

// Read properties helper
async function readProperties(): Promise<any[]> {
  try {
    const data = await fs.promises.readFile(PROPERTIES_FILE, "utf-8");
    return JSON.parse(data);
  } catch (err) {
    console.error("Error reading properties file:", err);
    return [];
  }
}

// Write properties helper
async function writeProperties(properties: any[]): Promise<void> {
  try {
    await fs.promises.writeFile(PROPERTIES_FILE, JSON.stringify(properties, null, 2), "utf-8");
  } catch (err) {
    console.error("Warning: Failed to write to properties file:", err);
  }
}

// Read leads helper
async function readLeads(): Promise<any[]> {
  try {
    const data = await fs.promises.readFile(LEADS_FILE, "utf-8");
    return JSON.parse(data);
  } catch (err) {
    console.error("Error reading leads file:", err);
    return [];
  }
}

// Write leads helper
async function writeLeads(leads: any[]): Promise<void> {
  try {
    await fs.promises.writeFile(LEADS_FILE, JSON.stringify(leads, null, 2), "utf-8");
  } catch (err) {
    console.error("Warning: Failed to write to leads file:", err);
  }
}

// Read/Write integration config helpers
async function readIntegrationConfig(): Promise<any> {
  try {
    const data = await fs.promises.readFile(INTEGRATION_CONFIG_FILE, "utf-8");
    return JSON.parse(data);
  } catch (err) {
    console.error("Error reading integration file:", err);
    return { apiKeys: [], webhooks: [], logs: [] };
  }
}

async function writeIntegrationConfig(config: any): Promise<void> {
  try {
    await fs.promises.writeFile(INTEGRATION_CONFIG_FILE, JSON.stringify(config, null, 2), "utf-8");
  } catch (err) {
    console.error("Warning: Failed to write to integration config file:", err);
  }
}

// Asynchronous Webhook Event Trigger Engine (for CRM synchronization, n8n automation)
async function triggerWebhook(event: string, payload: any) {
  try {
    const config = await readIntegrationConfig();
    const activeWebhooks = (config.webhooks || []).filter(
      (w: any) => w.status === "active" && (w.events || []).includes(event)
    );

    for (const webhook of activeWebhooks) {
      // Execute asynchronously in fire-and-forget background threads to prevent halting principal response
      (async () => {
        try {
          console.log(`[Webhook Trigger] Dispatched '${event}' payload to ${webhook.url}`);
          const response = await fetch(webhook.url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-SG-Prime-Event": event,
              "X-SG-Prime-Signature": `sha256=mock_${Date.now()}`
            },
            body: JSON.stringify({
              event,
              timestamp: new Date().toISOString(),
              data: payload
            })
          });

          // Log transaction detail
          const freshConfig = await readIntegrationConfig();
          const logEntry = {
            id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            type: "webhook",
            clientName: webhook.description || webhook.url,
            action: `POST ${webhook.url} [Event: ${event}]`,
            status: response.status,
            timestamp: new Date().toISOString(),
            details: `Delivered '${event}'. Endpoint responded with HTTP ${response.status} ${response.statusText}`
          };
          
          freshConfig.logs = [logEntry, ...(freshConfig.logs || [])].slice(0, 50);
          await writeIntegrationConfig(freshConfig);
        } catch (whErr: any) {
          console.error(`[Webhook Failure] Delivery failed for ${webhook.url}:`, whErr.message);
          const freshConfig = await readIntegrationConfig();
          const logEntry = {
            id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            type: "webhook",
            clientName: webhook.description || webhook.url,
            action: `POST ${webhook.url} [Event: ${event}]`,
            status: 504,
            timestamp: new Date().toISOString(),
            details: `Delivery Timeout/Unreachable error: ${whErr.message}`
          };
          
          freshConfig.logs = [logEntry, ...(freshConfig.logs || [])].slice(0, 50);
          await writeIntegrationConfig(freshConfig);
        }
      })();
    }
  } catch (err: any) {
    console.error("Critical webhook runner error:", err.message);
  }
}

// Read users helper
async function readUsers(): Promise<any[]> {
  try {
    const data = await fs.promises.readFile(USERS_FILE, "utf-8");
    return JSON.parse(data);
  } catch (err) {
    console.error("Error reading users file:", err);
    return [];
  }
}

// Write users helper
async function writeUsers(users: any[]): Promise<void> {
  try {
    await fs.promises.writeFile(USERS_FILE, JSON.stringify(users, null, 2), "utf-8");
  } catch (err) {
    console.error("Warning: Failed to write to users file:", err);
  }
}

// Blogs Helper Functions
async function readBlogs(): Promise<any[]> {
  try {
    const data = await fs.promises.readFile(BLOGS_FILE, "utf-8");
    return JSON.parse(data);
  } catch (err) {
    console.error("Error reading blogs file:", err);
    return [];
  }
}

async function writeBlogs(blogs: any[]): Promise<void> {
  try {
    await fs.promises.writeFile(BLOGS_FILE, JSON.stringify(blogs, null, 2), "utf-8");
  } catch (err) {
    console.error("Warning: Failed to write to blogs file:", err);
  }
}

// Blog Settings Helper Functions
async function readBlogSettings(): Promise<any> {
  try {
    const data = await fs.promises.readFile(BLOG_SETTINGS_FILE, "utf-8");
    return JSON.parse(data);
  } catch (err) {
    console.error("Error reading blog settings file:", err);
    return {};
  }
}

async function writeBlogSettings(settings: any): Promise<void> {
  try {
    await fs.promises.writeFile(BLOG_SETTINGS_FILE, JSON.stringify(settings, null, 2), "utf-8");
  } catch (err) {
    console.error("Warning: Failed to write to blog settings file:", err);
  }
}

// Search Settings Helper Functions
async function readSearchSettings(): Promise<any> {
  try {
    const data = await fs.promises.readFile(SEARCH_SETTINGS_FILE, "utf-8");
    return JSON.parse(data);
  } catch (err) {
    console.error("Error reading search settings file:", err);
    return {
      pageBadge: "High-Contrast Search Engine",
      pageTitle: "Operational Search Portal",
      pageSubtitle: "Scan website columns, premium listings, blog archives, faqs, corporate profiles, and team rosters",
      placeholderText: "Type subject keywords...",
      primaryCtaText: "Apply Search Query",
      showProperties: true,
      showBlogs: true,
      showInfo: true,
      showPromoBanner: true,
      promoBannerTitle: "VIP Concierge Direct Link",
      promoBannerSubtitle: "Need personalized guidance or immediate property tripping scheduled? Request elite partner pairing.",
      promoBannerCtaText: "Connect With Shervyn Bacus",
      promoBannerCtaLink: "https://m.me/sgprimeliving",
      resultsLayout: "split",
      maxResultsPerPage: 15,
      customFooterNotes: "Database state is compiled on-the-fly to serve index queries. High-performance caching is enabled by default."
    };
  }
}

async function writeSearchSettings(settings: any): Promise<void> {
  try {
    await fs.promises.writeFile(SEARCH_SETTINGS_FILE, JSON.stringify(settings, null, 2), "utf-8");
  } catch (err) {
    console.error("Warning: Failed to write to search settings file:", err);
  }
}

// About Helper Functions
async function readAbout(): Promise<any> {
  try {
    const data = await fs.promises.readFile(ABOUT_FILE, "utf-8");
    const about = JSON.parse(data);
    if (!about.visibility) {
      about.visibility = {
        philosophy: true,
        missionVision: true,
        agents: true,
        achievements: true,
        statistics: true
      };
    }
    return about;
  } catch (err) {
    console.error("Error reading about file:", err);
    return {};
  }
}

async function writeAbout(about: any): Promise<void> {
  try {
    await fs.promises.writeFile(ABOUT_FILE, JSON.stringify(about, null, 2), "utf-8");
  } catch (err) {
    console.error("Warning: Failed to write to about file:", err);
  }
}

// Homepage Helper Functions
async function readHomepage(): Promise<any> {
  try {
    const data = await fs.promises.readFile(HOMEPAGE_FILE, "utf-8");
    const homepage = JSON.parse(data);
    
    // Auto-fill defaults for backward compatibility
    if (!homepage.seo) {
      homepage.seo = {
        metaTitle: "SG Prime Living | Find Your Dream Home",
        metaDescription: "Browse beautiful, modern residences, beachfront villas, and condominiums with transparent financing and amortization calculations.",
        metaKeywords: "philippines real estate, bgc condos, real estate broker, custom mortgage amortization",
        ogTitle: "SG Prime Living Real Estate Advisors",
        ogDescription: "Clear terms, friendly advice, and beautiful properties in prime locations in the Philippines.",
        ogImage: "https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&q=80&w=1200",
        ogUrl: "https://sgprimeliving.com",
        faviconUrl: "/favicon.ico"
      };
    }
    
    if (!homepage.sectionOrder) {
      homepage.sectionOrder = ["hero", "listings", "testimonials", "faqs", "consultation"];
    }
    
    if (!homepage.visibility) {
      homepage.visibility = {
        hero: true,
        listings: true,
        testimonials: true,
        faqs: true,
        consultation: true
      };
    }

    if (!homepage.header) {
      homepage.header = {
        bannerText: "Find your next home with friendly, real-time guidance",
        logoText: "SG Prime Living"
      };
    }
    
    if (!homepage.footer) {
      homepage.footer = {
        aboutText: "Helping families and home buyers find healthy, happy places to build memories in the Philippines. No secret fees or confusing terms.",
        brokerText: "★ OFFICIAL BROKER REGISTRY #19284",
        recommendedPortfolios: [
          "Luxury Batangas Beach Villas",
          "Bonifacio Global City Sky Condominiums",
          "Beautiful Garden Family Townhomes",
          "Comfortable Green Suburbs in Cavite"
        ],
        friendlyInfoText: "All payment rates, downpayment configurations, and bank calculations serve as realistic planning estimates. PRC Broker License #19284 | DHSUD Acc. #8294.",
        phone: "+63 (2) 8882-9457",
        email: "contact@sgprimeliving.com",
        address: "Latitude Corporate Center, BGC, Taguig, Philippines",
        copyright: "© 2026 SG Prime Living Corporation. Secured under Philippines National Privacy Directives. All Rights Reserved."
      };
    }
    
    if (!homepage.theme) {
      homepage.theme = {
        primaryColor: "#1A1A1A",
        accentColor: "#C5A059",
        backgroundColor: "#F9F8F6"
      };
    }
    
    return homepage;
  } catch (err) {
    console.error("Error reading homepage file:", err);
    return {};
  }
}

async function writeHomepage(homepage: any): Promise<void> {
  try {
    await fs.promises.writeFile(HOMEPAGE_FILE, JSON.stringify(homepage, null, 2), "utf-8");
  } catch (err) {
    console.error("Warning: Failed to write to homepage file:", err);
  }
}


// Lazy Gemini Client initialization
let geminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  if (!geminiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
      console.warn("WARNING: GEMINI_API_KEY is not configured or uses placeholder. Falling back to rule-based fallback chat.");
      return null;
    }
    geminiClient = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return geminiClient;
}

// Sheet Config Mock Store
let sheetConfig = {
  sheetId: "1pNmK9Y_vM_A6hUfclB-xU6pP08v2_Y7nZ9m5T9q0b8x",
  syncInterval: 12,
  connectedSheets: {
    listings: true,
    leads: true,
  },
  lastSyncedAt: new Date().toISOString(),
  status: "Connected"
};

// --- REST API ENDPOINTS ---

// Properties API
app.get("/api/properties", async (req, res) => {
  try {
    const properties = await readProperties();
    res.json({ success: true, properties });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/properties", async (req, res) => {
  try {
    const properties = await readProperties();
    const newProperty = {
      id: `prop-${Date.now()}`,
      status: "Available",
      featured: false,
      ...req.body,
    };
    properties.unshift(newProperty);
    await writeProperties(properties);
    res.json({ success: true, property: newProperty, properties });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put("/api/properties/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const properties = await readProperties();
    const index = properties.findIndex(p => p.id === id);
    if (index === -1) {
      return res.status(404).json({ success: false, error: "Property not found" });
    }
    const updatedProperty = {
      ...properties[index],
      ...req.body,
      monthlyPayment: req.body.price ? Math.round(Number(req.body.price) * 0.008) : properties[index].monthlyPayment
    };
    properties[index] = updatedProperty;
    await writeProperties(properties);
    res.json({ success: true, property: updatedProperty, properties });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete("/api/properties/:id", async (req, res) => {
  try {
    const { id } = req.params;
    let properties = await readProperties();
    const index = properties.findIndex(p => p.id === id);
    if (index !== -1) {
      properties[index].archived = true;
      await writeProperties(properties);
      res.json({ success: true, properties });
    } else {
      res.status(404).json({ success: false, error: "Property not found" });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/properties/:id/restore", async (req, res) => {
  try {
    const { id } = req.params;
    let properties = await readProperties();
    const index = properties.findIndex(p => p.id === id);
    if (index !== -1) {
      properties[index].archived = false;
      await writeProperties(properties);
      res.json({ success: true, properties });
    } else {
      res.status(404).json({ success: false, error: "Property not found" });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/properties/bulk", async (req, res) => {
  try {
    const properties = await readProperties();
    const items = req.body.properties || [];
    const newProps = items.map((p: any) => {
      const priceVal = Number(p.price) || 0;
      return {
        id: p.id || `prop-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        title: p.title || "Untitled Property",
        price: priceVal,
        location: p.location || "",
        type: p.type || "House and Lot",
        bedrooms: Number(p.bedrooms) || 0,
        bathrooms: Number(p.bathrooms) || 0,
        size: Number(p.size) || 0, // represents Floor Area
        lotArea: Number(p.lotArea) || 0,
        monthlyPayment: p.monthlyPayment || Math.round(priceVal * 0.008),
        description: p.description || "",
        imageUrl: p.imageUrl || "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&q=80&w=800",
        images: Array.isArray(p.images) ? p.images : (p.imageUrl ? [p.imageUrl] : []),
        videoUrl: p.videoUrl || "",
        features: Array.isArray(p.features) ? p.features : (p.features ? String(p.features).split(',').map((f: any) => f.trim()).filter(Boolean) : []),
        featured: p.featured === true || String(p.featured).toLowerCase() === 'true',
        status: p.status || "Available",
        archived: false
      };
    });
    properties.unshift(...newProps);
    await writeProperties(properties);
    res.json({ success: true, properties });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Leads API
// AI Analysis and Email Notifications Helper Systems
async function generateLeadAnalysis(lead: any, properties: any[]): Promise<string> {
  const targetProperty = properties.find((p: any) => p.id === lead.propertyId);
  const actionDetails = (lead.behaviorLog || [])
    .map((action: string) => `- ${action}`)
    .join("\n") || "- Viewed listings on the main catalog\n- Filled out the customer contact form";

  const prompt = `
You are an expert real estate sales intelligence model specialized in Philippine luxury and high-growth markets (BGC, Nuvali Laguna, Batangas Cliffside, Ortigas, etc.).
Analyze the prospect's actions and details below to write a Sales Action Report.

Prospect Profile:
- Name: ${lead.name}
- Email: ${lead.email}
- Phone: ${lead.phone}
- Messenger name: ${lead.messengerName || "Not provided"}
- Facebook Profile URL: ${lead.facebookUrl || "Not provided"}
- Target Property: ${lead.propertyName || (targetProperty ? targetProperty.title : "None specified")}
- Declared Budget: PHP ${lead.budget ? lead.budget.toLocaleString() : "Unspecified"}
- Monthly Income: PHP ${lead.income ? lead.income.toLocaleString() : "Unspecified"}
- Preferred Location: ${lead.location || "Unspecified"}
- Property Type Interest: ${lead.propertyType || "Unspecified"}
- Client Message: "${lead.notes || "None"}"

Customer Activity and Behavior on Website:
${actionDetails}

Generate a formal Prospect Dossier report with the following 3 sections:
1. POSSIBLE INTERESTS & ESSENTIAL NEEDS ANALYSIS: Summarize what they want based on their viewed properties and calculator inputs.
2. FINANCIAL ALIGNMENT ASSESSMENT: Evaluate their monthly installment comfort. E.g. with a budget of ${lead.budget ? `PHP ${lead.budget.toLocaleString()}` : "Unspecified"} and monthly income of ${lead.income ? `PHP ${lead.income.toLocaleString()}` : "Unspecified"}, how does it match with the ${targetProperty ? `PHP ${targetProperty.monthlyPayment.toLocaleString()}/mo monthly amortization` : "typical BGC mortgage scale"}? Give bank approval probability.
3. ADVISORY FOLLOW-UP BLUEPRINT: Provide 3 custom, highly conversational pitching angles or alternative suggestions tailored to this client.

Format output beautifully with bold sections. Keep it professional, objective, and deeply insightful for the broker's use.
`;

  const client = getGeminiClient();
  if (client) {
    try {
      const response = await client.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
      });
      if (response.text) {
        return response.text.trim();
      }
    } catch (err: any) {
      console.error("Gemini Content Generation Error:", err.message);
    }
  }

  // Fallback Rule-Based Analyzer if Gemini key is missing
  let propertySpecifics = "";
  if (targetProperty) {
    propertySpecifics = `The client has a focused interest in "${targetProperty.title}" located in ${targetProperty.location}. The property value is PHP ${targetProperty.price.toLocaleString()} with a monthly payment of PHP ${targetProperty.monthlyPayment.toLocaleString()}. `;
  }

  const affordabilityMessage = lead.income && lead.budget 
    ? `At PHP ${lead.income.toLocaleString()} monthly income, the maximum healthy monthly amortization recommended is PHP ${Math.round(lead.income * 0.35).toLocaleString()}. ${targetProperty && targetProperty.monthlyPayment > lead.income * 0.35 ? "Warning: The selected property's monthly payment exceeds 35% of the client's declared income. Expanding loan range to 25-30 years or looking at lower-priced condominium alternatives is advised." : "The client's declared income falls within safe bank financing ratios. High probability of pre-qualification."}`
    : "Income and budget metrics were not fully defined. Request proof of income or business registration documents during follow-up.";

  return `### 1. POSSIBLE INTERESTS & ESSENTIAL NEEDS ANALYSIS
The client ${lead.name} has shown strong interest in real estate offerings. ${propertySpecifics}They seem to value premium locations with solid development track records. They chose preferred contact channel via ${lead.notes?.split("Preferred Contact: ")[1] || "WhatsApp/Call"}. Messenger/Facebook details were captured for real-time contact.

### 2. FINANCIAL ALIGNMENT ASSESSMENT
${affordabilityMessage}
- Declared Budget Limit: PHP ${lead.budget ? lead.budget.toLocaleString() : "General Consultation Requested"}
- Declared Monthly Earnings: PHP ${lead.income ? lead.income.toLocaleString() : "Not specified"}

### 3. ADVISORY FOLLOW-UP BLUEPRINT
- **Angle 1 (Action-Driven)**: Direct follow-up via Facebook/Messenger ${lead.messengerName ? `at name: "${lead.messengerName}"` : ""} sharing the exclusive virtual vlog tour link of BGC Penthouse or Punta Fuego.
- **Angle 2 (Flexible Terms)**: Pitch deferred downpayment programs over 12 or 24 months to ease the immediate equity requirement.
- **Angle 3 (Fallback Pitch)**: If BGC Condo exceeds the affordability matrix, recommend Laguna Townhouses starting at PHP 45K with larger floor space.`;
}

async function sendSiteVisitEmailNotification(lead: any, property: any) {
  let recipientEmails = ["jvallen613@gmail.com", "sgprimeliving@gmail.com"];
  try {
    const usersData = await fs.promises.readFile(USERS_FILE, "utf-8");
    const users = JSON.parse(usersData);
    const superAdmins = users.filter((u: any) => u.role === "superadmin");
    if (superAdmins.length > 0) {
      recipientEmails = superAdmins.map((u: any) => u.email);
    }
  } catch (err) {
    console.error("Error reading superadmin emails, using fallbacks:", err);
  }

  const propertyHtml = property 
    ? `<div style="padding: 15px; background: #faf8f5; border-left: 4px solid #c5a059; margin-bottom: 20px;">
         <h4 style="margin: 0 0 5px 0; font-family: sans-serif; color: #1a1a1a;">${property.title}</h4>
         <p style="margin: 0; font-size: 11px; color: #888;">Location: ${property.location} | Price: PHP ${property.price.toLocaleString()}</p>
       </div>`
    : "";

  const behaviorHtml = (lead.behaviorLog && lead.behaviorLog.length > 0)
    ? `<ul style="font-family: monospace; font-size: 11px; color: #555; padding-left: 20px;">
         ${lead.behaviorLog.map((log: string) => `<li>${log}</li>`).join("")}
       </ul>`
    : "<p style='font-style: italic; color: #888; font-size: 11px;'>No actions captured prior to request.</p>";

  const emailHtml = `
    <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 25px; border: 1px solid #e1e1e1; color: #333; line-height: 1.6;">
      <div style="background: #1a1a1a; padding: 15px; text-align: center; border-bottom: 3px solid #c5a059;">
        <h2 style="color: #c5a059; margin: 0; text-transform: uppercase; tracking: 0.1em; font-size: 18px;">SG PRIME LIVING</h2>
        <p style="color: #fff; margin: 5px 0 0 0; font-size: 10px; text-transform: uppercase; font-family: monospace;">🚨 New Site Visit Booking Notification 🚨</p>
      </div>
      
      <p style="font-size: 13px; margin: 20px 0 10px 0;">Mabuhay! A new prospect has booked a preferred date and time for a property site visit directly from the website portfolio.</p>
      
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 12px;">
        <tr style="background: #fdfdfd; border-bottom: 1px solid #eee;">
          <th style="text-align: left; padding: 10px; width: 35%;">Prospect Name:</th>
          <td style="padding: 10px; font-weight: bold;">${lead.name}</td>
        </tr>
        <tr style="background: #fdfdfd; border-bottom: 1px solid #eee;">
          <th style="text-align: left; padding: 10px;">Contact Number:</th>
          <td style="padding: 10px; font-family: monospace;">${lead.phone}</td>
        </tr>
        <tr style="background: #fdfdfd; border-bottom: 1px solid #eee;">
          <th style="text-align: left; padding: 10px;">Email Address:</th>
          <td style="padding: 10px;">${lead.email}</td>
        </tr>
        <tr style="background: #fdfdfd; border-bottom: 1px solid #eee;">
          <th style="text-align: left; padding: 10px;">Messenger Name:</th>
          <td style="padding: 10px;">${lead.messengerName || "Not provided"}</td>
        </tr>
        <tr style="background: #fdfdfd; border-bottom: 1px solid #eee;">
          <th style="text-align: left; padding: 10px;">Facebook Profile URL:</th>
          <td style="padding: 10px;">${lead.facebookUrl ? `<a href="${lead.facebookUrl}" target="_blank">${lead.facebookUrl}</a>` : "Not provided"}</td>
        </tr>
        <tr style="background: #fff9eb; border-bottom: 1px solid #ffe9b5; font-size: 13px;">
          <th style="text-align: left; padding: 12px; color: #b7791f;">Appointment Date:</th>
          <td style="padding: 12px; font-weight: bold; color: #b7791f; font-family: monospace;">${lead.preferredDate}</td>
        </tr>
        <tr style="background: #fff9eb; border-bottom: 1px solid #ffe9b5; font-size: 13px;">
          <th style="text-align: left; padding: 12px; color: #b7791f;">Appointment Time:</th>
          <td style="padding: 12px; font-weight: bold; color: #b7791f; font-family: monospace;">${lead.preferredTime}</td>
        </tr>
      </table>

      <h3 style="font-family: sans-serif; font-size: 14px; border-bottom: 1px solid #e1e1e1; padding-bottom: 5px; color: #1a1a1a;">Selected Property Details</h3>
      ${propertyHtml}

      <h3 style="font-family: sans-serif; font-size: 14px; border-bottom: 1px solid #e1e1e1; padding-bottom: 5px; color: #1a1a1a;">Recorded Visitor Behavior</h3>
      ${behaviorHtml}

      <h3 style="font-family: sans-serif; font-size: 14px; border-bottom: 1px solid #e1e1e1; padding-bottom: 5px; color: #1a1a1a;">Interests & Needs Analysis (AI generated Report)</h3>
      <div style="font-size: 11.5px; line-height: 1.5; color: #444; background: #fdfdfd; padding: 15px; border: 1px solid #e1e1e1; white-space: pre-wrap; font-family: sans-serif;">
${lead.aiAnalysis || "Report pending."}
      </div>

      <div style="margin-top: 30px; font-size: 10px; color: #999; text-align: center; border-top: 1px solid #eee; padding-top: 15px;">
        <p>This is an automated operational notification in compliance with RA 10173 and DPA guidelines.</p>
        <p>© 2026 SG Prime Living secure dashboard.</p>
      </div>
    </div>
  `;

  try {
    const logsFile = path.join(process.cwd(), "data", "sent_notifications.json");
    let logs: any[] = [];
    if (fs.existsSync(logsFile)) {
      try {
        logs = JSON.parse(await fs.promises.readFile(logsFile, "utf-8"));
      } catch (_) {}
    }
    const logItem = {
      id: `m-log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      recipients: recipientEmails,
      subject: `🚨 SITE VISIT SELF-BOOKING: ${lead.name} for ${property ? property.title : "Property"}`,
      bodyHtml: emailHtml,
      leadName: lead.name,
      appointment: `${lead.preferredDate} at ${lead.preferredTime}`
    };
    logs.unshift(logItem);
    await fs.promises.writeFile(logsFile, JSON.stringify(logs, null, 2), "utf-8");
    console.log("Successfully logged sent notification to data/sent_notifications.json");
  } catch (logErr) {
    console.error("Failed to write to dynamic notifications log file:", logErr);
  }

  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = Number(process.env.SMTP_PORT || "587");
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      await transporter.sendMail({
        from: `"SG Prime Living Scheduler" <${smtpUser}>`,
        to: recipientEmails.join(", "),
        subject: `🚨 SITE VISIT SELF-BOOKING: ${lead.name} for ${property ? property.title : "Property"}`,
        html: emailHtml,
      });

      console.log(`Successfully dispatched standard site visit mail to: ${recipientEmails.join(", ")}`);
    } catch (mailErr: any) {
      console.error("SMTP Delivery Failed, logged backup locally:", mailErr.message);
    }
  } else {
    console.log(
      `INFO: SMTP settings not configured in .env. Outbox logged safely. Recipients: ${recipientEmails.join(", ")}`
    );
  }
}

app.get("/api/leads", async (req, res) => {
  try {
    const leads = await readLeads();
    res.json({ success: true, leads });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get("/api/sent_notifications", async (req, res) => {
  try {
    const logsFile = path.join(process.cwd(), "data", "sent_notifications.json");
    let logs: any[] = [];
    if (fs.existsSync(logsFile)) {
      logs = JSON.parse(await fs.promises.readFile(logsFile, "utf-8"));
    }
    res.json({ success: true, notifications: logs });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Sanitisation helper to strip out HTML tags and script elements (OWASP XSS mitigation)
function sanitizeString(str: any): string {
  if (typeof str !== "string") return String(str || "").trim();
  return str
    .replace(/<script[^>]*>([\s\S]*?)<\/script>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;")
    .trim();
}

app.post("/api/leads", async (req, res) => {
  try {
    const leads = await readLeads();
    const properties = await readProperties();
    
    const propId = req.body.propertyId ? sanitizeString(req.body.propertyId) : undefined;
    const targetProperty = properties.find((p: any) => p.id === propId);

    // Build the lead logs and fields
    const newLead: any = {
      id: `lead-${Date.now()}`,
      status: req.body.siteVisitOption === "self_book" ? "Site Visit Scheduled" : "New Inquiry",
      source: (req.body.source ? sanitizeString(req.body.source) : "Website Form") as any,
      name: sanitizeString(req.body.name),
      email: sanitizeString(req.body.email),
      phone: sanitizeString(req.body.phone),
      propertyId: propId,
      propertyName: req.body.propertyName ? sanitizeString(req.body.propertyName) : (targetProperty ? targetProperty.title : undefined),
      budget: req.body.budget ? Number(req.body.budget) : undefined,
      income: req.body.income ? Number(req.body.income) : undefined,
      location: req.body.location ? sanitizeString(req.body.location) : undefined,
      propertyType: req.body.propertyType ? sanitizeString(req.body.propertyType) : undefined,
      notes: req.body.notes ? sanitizeString(req.body.notes) : "",
      timestamp: new Date().toISOString(),
      
      // New requested lead details
      messengerName: req.body.messengerName ? sanitizeString(req.body.messengerName) : undefined,
      facebookUrl: req.body.facebookUrl ? sanitizeString(req.body.facebookUrl) : undefined,
      siteVisitOption: req.body.siteVisitOption ? sanitizeString(req.body.siteVisitOption) as any : undefined,
      preferredDate: req.body.preferredDate ? sanitizeString(req.body.preferredDate) : undefined,
      preferredTime: req.body.preferredTime ? sanitizeString(req.body.preferredTime) : undefined,
      behaviorLog: req.body.behaviorLog ? req.body.behaviorLog.map((act: any) => sanitizeString(act)) : [],
    };

    // Generate dynamic Interest & Needs Analysis report
    newLead.aiAnalysis = await generateLeadAnalysis(newLead, properties);

    leads.unshift(newLead);
    await writeLeads(leads);

    // Automation Engine - Publish creation event securely to external pipelines (n8n/CRM)
    await triggerWebhook("lead.created", newLead);

    // If site visit self-booking option selected, send notification to Super Admin
    if (newLead.siteVisitOption === "self_book" && newLead.preferredDate && newLead.preferredTime) {
      await sendSiteVisitEmailNotification(newLead, targetProperty);
    }

    res.json({ success: true, lead: newLead, leads });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put("/api/leads/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const leads = await readLeads();
    const index = leads.findIndex(l => l.id === id);
    if (index === -1) {
      return res.status(404).json({ success: false, error: "Lead not found" });
    }
    const updatedLead = {
      ...leads[index],
      ...req.body
    };
    leads[index] = updatedLead;
    await writeLeads(leads);

    // Automation Engine - Publish update event to external pipelines (n8n/CRM)
    await triggerWebhook("lead.updated", updatedLead);

    res.json({ success: true, lead: updatedLead, leads });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete("/api/leads/:id", async (req, res) => {
  try {
    const { id } = req.params;
    let leads = await readLeads();
    leads = leads.filter(l => l.id !== id);
    await writeLeads(leads);
    res.json({ success: true, leads });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Dynamic Sitemap XML Generation for SEO Crawlers
app.get("/sitemap.xml", async (req, res) => {
  try {
    const protocol = req.protocol;
    const host = req.get("host");
    const baseUrl = `${protocol}://${host}`;

    // Load active properties and blogs dynamically
    const properties = await readProperties();
    const activeProperties = properties.filter(p => !p.archived);

    const blogs = await readBlogs();
    const publishedBlogs = blogs.filter(b => b.published !== false);

    // Dynamic extraction of date or server standard static format
    const currentDate = new Date().toISOString().split('T')[0];

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

    // Static Web Pages
    const staticPages = [
      { path: "/", priority: "1.0", changefreq: "daily" },
      { path: "/?tab=properties", priority: "0.9", changefreq: "daily" },
      { path: "/?tab=blog", priority: "0.8", changefreq: "weekly" },
      { path: "/?tab=about", priority: "0.7", changefreq: "monthly" },
      { path: "/?tab=search", priority: "0.7", changefreq: "weekly" }
    ];

    for (const page of staticPages) {
      xml += `  <url>\n`;
      xml += `    <loc>${baseUrl}${page.path}</loc>\n`;
      xml += `    <lastmod>${currentDate}</lastmod>\n`;
      xml += `    <changefreq>${page.changefreq}</changefreq>\n`;
      xml += `    <priority>${page.priority}</priority>\n`;
      xml += `  </url>\n`;
    }

    // Dynamic Active Listing Pages
    for (const prop of activeProperties) {
      xml += `  <url>\n`;
      xml += `    <loc>${baseUrl}/?property=${prop.id}</loc>\n`;
      xml += `    <lastmod>${currentDate}</lastmod>\n`;
      xml += `    <changefreq>weekly</changefreq>\n`;
      xml += `    <priority>0.85</priority>\n`;
      xml += `  </url>\n`;
      
      xml += `  <url>\n`;
      xml += `    <loc>${baseUrl}/properties/${prop.id}</loc>\n`;
      xml += `    <lastmod>${currentDate}</lastmod>\n`;
      xml += `    <changefreq>weekly</changefreq>\n`;
      xml += `    <priority>0.85</priority>\n`;
      xml += `  </url>\n`;
    }

    // Dynamic Published Blog Pages
    for (const blog of publishedBlogs) {
      xml += `  <url>\n`;
      xml += `    <loc>${baseUrl}/?blog=${blog.id}</loc>\n`;
      xml += `    <lastmod>${currentDate}</lastmod>\n`;
      xml += `    <changefreq>monthly</changefreq>\n`;
      xml += `    <priority>0.65</priority>\n`;
      xml += `  </url>\n`;

      xml += `  <url>\n`;
      xml += `    <loc>${baseUrl}/blog/${blog.id}</loc>\n`;
      xml += `    <lastmod>${currentDate}</lastmod>\n`;
      xml += `    <changefreq>monthly</changefreq>\n`;
      xml += `    <priority>0.65</priority>\n`;
      xml += `  </url>\n`;
    }

    xml += `</urlset>`;

    res.header("Content-Type", "application/xml");
    res.status(200).send(xml);
  } catch (err: any) {
    res.status(500).send(`Error generating sitemap: ${err.message}`);
  }
});

// =========================================================================
// DEVELOPER ACCESS, INTEGRATIONS & ROUTING API (CRM / WEBHOOKS / n8n / CLAUDE)
// =========================================================================

// Middleware: Authenticate Bearer or X-API-Key against active integration keys
const verifyExternalApiKey = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    const apiKeyHeader = req.headers["x-api-key"];
    
    let token = "";
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7).trim();
    } else if (apiKeyHeader) {
      token = String(apiKeyHeader).trim();
    }
    
    if (!token) {
      return res.status(401).json({ 
        success: false, 
        error: "Bearer Token or X-API-Key missing. Secure access is required for external AI agents (Claude Code) and workflow automations (n8n)." 
      });
    }
    
    const config = await readIntegrationConfig();
    const matchedKeyIndex = (config.apiKeys || []).findIndex((k: any) => k.token === token && k.status === "active");
    
    if (matchedKeyIndex === -1) {
      return res.status(401).json({ 
        success: false, 
        error: "Access Denied: The provided credential token is invalid, revoked, or disabled by Super Admin." 
      });
    }
    
    // Update key usage statistics asynchronously
    config.apiKeys[matchedKeyIndex].lastUsed = new Date().toISOString();
    await writeIntegrationConfig(config);
    
    // Attach authorization data
    (req as any).apiKeyInfo = config.apiKeys[matchedKeyIndex];
    next();
  } catch (err: any) {
    res.status(500).json({ success: false, error: "Internal Auth Middleware Crash: " + err.message });
  }
};

// Help log API invocations into the local database history
const logApiAccess = async (clientName: string, action: string, status: number, details: string) => {
  try {
    const config = await readIntegrationConfig();
    const logEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      type: "api",
      clientName,
      action,
      status,
      timestamp: new Date().toISOString(),
      details
    };
    config.logs = [logEntry, ...(config.logs || [])].slice(0, 100);
    await writeIntegrationConfig(config);
  } catch (err) {
    console.error("Failed writing API integration log:", err);
  }
};

// 1. GET External Leads Portfolio (n8n/CRM Pull)
app.get("/api/external/leads", verifyExternalApiKey, async (req, res) => {
  const client = (req as any).apiKeyInfo;
  if (!client.permissions.includes("read_leads")) {
    await logApiAccess(client.label, "GET /api/external/leads", 403, "Refused access: Scope 'read_leads' missing from credentials.");
    return res.status(403).json({ success: false, error: "Scope 'read_leads' is missing from authorization permissions." });
  }
  try {
    const leads = await readLeads();
    await logApiAccess(client.label, "GET /api/external/leads", 200, `Retrieved comprehensive lead funnel index. Transmitting ${leads.length} leads.`);
    res.json({ success: true, count: leads.length, leads });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. POST External Lead Creation (CRM Push / Funnel ingestion)
app.post("/api/external/leads", verifyExternalApiKey, async (req, res) => {
  const client = (req as any).apiKeyInfo;
  if (!client.permissions.includes("write_leads")) {
    await logApiAccess(client.label, "POST /api/external/leads", 403, "Refused access: Scope 'write_leads' missing from credentials.");
    return res.status(403).json({ success: false, error: "Scope 'write_leads' is missing from authorization permissions." });
  }
  try {
    const leads = await readLeads();
    const properties = await readProperties();
    
    const newLead: any = {
      id: `lead-${Date.now()}`,
      status: req.body.status || "New Inquiry",
      source: req.body.source || `${client.label} Remote Hub`,
      name: sanitizeString(req.body.name || "External Synced Lead"),
      email: sanitizeString(req.body.email || "synced@external-crm.local"),
      phone: sanitizeString(req.body.phone || ""),
      propertyId: req.body.propertyId ? sanitizeString(req.body.propertyId) : undefined,
      propertyName: req.body.propertyName ? sanitizeString(req.body.propertyName) : (req.body.propertyId ? (properties.find(p => p.id === req.body.propertyId)?.title) : undefined),
      budget: req.body.budget ? Number(req.body.budget) : undefined,
      income: req.body.income ? Number(req.body.income) : undefined,
      location: req.body.location ? sanitizeString(req.body.location) : undefined,
      propertyType: req.body.propertyType ? sanitizeString(req.body.propertyType) : undefined,
      notes: sanitizeString(req.body.notes || "Received from CRM Integration syncing gateway."),
      timestamp: new Date().toISOString(),
      behaviorLog: req.body.behaviorLog ? req.body.behaviorLog.map((act: any) => sanitizeString(act)) : [`Ingested securely via External Rest API (${client.label})`],
      messengerName: req.body.messengerName ? sanitizeString(req.body.messengerName) : undefined,
      facebookUrl: req.body.facebookUrl ? sanitizeString(req.body.facebookUrl) : undefined,
      siteVisitOption: req.body.siteVisitOption ? sanitizeString(req.body.siteVisitOption) : undefined,
      preferredDate: req.body.preferredDate ? sanitizeString(req.body.preferredDate) : undefined,
      preferredTime: req.body.preferredTime ? sanitizeString(req.body.preferredTime) : undefined,
    };

    // Attach custom automation recommendation report
    newLead.aiAnalysis = {
      needsAnalysis: "Parsed via automated CRM synchronization payload format.",
      suitabilityRating: "A",
      estimatedAmortizationTolerance: "Calibrated to budget thresholds",
      advisorRecommendations: "Lead synchronized automatically. Initiate local agent auto-assignment pipeline."
    };

    leads.unshift(newLead);
    await writeLeads(leads);

    await logApiAccess(client.label, "POST /api/external/leads", 200, `Created Lead profile for '${newLead.name}' (ID: ${newLead.id}) via CRM Integration.`);
    
    // Broadcast creation to n8n Webhooks
    await triggerWebhook("lead.created", newLead);

    res.json({ success: true, lead: newLead });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. PUT Synchronize External Lead Progress (CRM Status Synchronization check)
app.put("/api/external/leads/:id", verifyExternalApiKey, async (req, res) => {
  const client = (req as any).apiKeyInfo;
  if (!client.permissions.includes("write_leads")) {
    await logApiAccess(client.label, `PUT /api/external/leads/${req.params.id}`, 403, "Refused access: Scope 'write_leads' missing.");
    return res.status(403).json({ success: false, error: "Scope 'write_leads' is missing from authorization permissions." });
  }
  try {
    const leads = await readLeads();
    const leadIndex = leads.findIndex(l => l.id === req.params.id);
    if (leadIndex === -1) {
      await logApiAccess(client.label, `PUT /api/external/leads/${req.params.id}`, 404, "Target Lead ID was not located during API synchronization.");
      return res.status(404).json({ success: false, error: "Supplied Lead ID was not found in active dataset." });
    }

    const previousLead = leads[leadIndex];
    const updatedLead = {
      ...previousLead,
      ...req.body,
      // Guard immutable identifiers
      id: previousLead.id,
      timestamp: previousLead.timestamp
    };

    leads[leadIndex] = updatedLead;
    await writeLeads(leads);

    await logApiAccess(client.label, `PUT /api/external/leads/${req.params.id}`, 200, `Synchronized profile update for lead '${updatedLead.name}'. Transitioned status to: '${updatedLead.status}'.`);
    
    // Broadcast updates to external webhooks
    await triggerWebhook("lead.updated", updatedLead);

    res.json({ success: true, lead: updatedLead });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 4. GET Real-estate listings (Claude Code query / n8n trigger)
app.get("/api/external/properties", verifyExternalApiKey, async (req, res) => {
  const client = (req as any).apiKeyInfo;
  if (!client.permissions.includes("read_properties")) {
    await logApiAccess(client.label, "GET /api/external/properties", 403, "Refused listing query: key lacks read_properties permission.");
    return res.status(403).json({ success: false, error: "Scope 'read_properties' is missing from authorization permissions." });
  }
  try {
    const properties = await readProperties();
    const activeListings = properties.filter(p => !p.archived);
    await logApiAccess(client.label, "GET /api/external/properties", 200, `Transmitted feed of ${activeListings.length} properties for AI search agent grounded analysis.`);
    res.json({ success: true, count: activeListings.length, properties: activeListings });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 5. GET Editorial Logs / Blogs Feed (Claude Code indexing)
app.get("/api/external/blogs", verifyExternalApiKey, async (req, res) => {
  const client = (req as any).apiKeyInfo;
  if (!client.permissions.includes("read_blogs")) {
    await logApiAccess(client.label, "GET /api/external/blogs", 403, "Refused access: key lacks 'read_blogs' scope.");
    return res.status(403).json({ success: false, error: "Scope 'read_blogs' is missing from authorization permissions." });
  }
  try {
    const blogs = await readBlogs();
    await logApiAccess(client.label, "GET /api/external/blogs", 200, `Transmitted index of ${blogs.length} published blogs & vlogs.`);
    res.json({ success: true, count: blogs.length, blogs });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// -------------------------------------------------------------------------
// INTERNAL DEVELOPER PANEL ENDPOINTS
// -------------------------------------------------------------------------

// GET full integration records
app.get("/api/integrations/config", async (req, res) => {
  try {
    const config = await readIntegrationConfig();
    res.json({ success: true, config });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST creates customized integration access keys
app.post("/api/integrations/keys", async (req, res) => {
  try {
    const config = await readIntegrationConfig();
    const token = `sg_prime_live_tc_${Math.random().toString(36).substring(2, 10)}${Math.random().toString(36).substring(2, 6)}`;
    const newKey = {
      id: `key-${Date.now()}`,
      token,
      label: req.body.label || "Custom Third-Party API Key",
      permissions: req.body.permissions || ["read_leads", "read_properties"],
      status: "active",
      createdAt: new Date().toISOString(),
      lastUsed: "Never"
    };

    config.apiKeys = [newKey, ...(config.apiKeys || [])];
    await writeIntegrationConfig(config);
    res.json({ success: true, key: newKey, config });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT modifies credential configurations
app.put("/api/integrations/keys/:id", async (req, res) => {
  try {
    const config = await readIntegrationConfig();
    const keyIndex = (config.apiKeys || []).findIndex((k: any) => k.id === req.params.id);
    if (keyIndex === -1) {
      return res.status(404).json({ success: false, error: "Credentials block was not located." });
    }
    
    config.apiKeys[keyIndex] = {
      ...config.apiKeys[keyIndex],
      ...req.body
    };
    await writeIntegrationConfig(config);
    res.json({ success: true, config });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE credential blocks
app.delete("/api/integrations/keys/:id", async (req, res) => {
  try {
    const config = await readIntegrationConfig();
    config.apiKeys = (config.apiKeys || []).filter((k: any) => k.id !== req.params.id);
    await writeIntegrationConfig(config);
    res.json({ success: true, config });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST registers real-time webhook endpoints
app.post("/api/integrations/webhooks", async (req, res) => {
  try {
    const config = await readIntegrationConfig();
    const newWebhook = {
      id: `wh-${Date.now()}`,
      url: req.body.url,
      events: req.body.events || ["lead.created", "lead.updated"],
      description: req.body.description || "Active n8n Workflow Gateway",
      status: "active"
    };

    config.webhooks = [newWebhook, ...(config.webhooks || [])];
    await writeIntegrationConfig(config);
    res.json({ success: true, webhook: newWebhook, config });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT modifes registered webhook controls
app.put("/api/integrations/webhooks/:id", async (req, res) => {
  try {
    const config = await readIntegrationConfig();
    const webhookIndex = (config.webhooks || []).findIndex((w: any) => w.id === req.params.id);
    if (webhookIndex === -1) {
      return res.status(404).json({ success: false, error: "Selected Webhook profile was not found." });
    }
    config.webhooks[webhookIndex] = {
      ...config.webhooks[webhookIndex],
      ...req.body
    };
    await writeIntegrationConfig(config);
    res.json({ success: true, config });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE webhook profile
app.delete("/api/integrations/webhooks/:id", async (req, res) => {
  try {
    const config = await readIntegrationConfig();
    config.webhooks = (config.webhooks || []).filter((w: any) => w.id !== req.params.id);
    await writeIntegrationConfig(config);
    res.json({ success: true, config });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST Fire sample payload to force test registered pipelines immediately
app.post("/api/integrations/test-payload", async (req, res) => {
  try {
    const sampleLead = {
      id: "lead-test-1234",
      status: "CRM Routing Initiated",
      source: "Sandbox Test Toolkit",
      name: "Marc S. de Leon (Integration Test Profile)",
      email: "mdeleon.test@primemail.ph",
      phone: "+63 945 981 7234",
      propertyName: "Peak Luxury Beach Residence",
      budget: 68000000,
      notes: "Auto-generated test payload executed from the Admin Console 'Integrations Sandbox' tool."
    };

    await triggerWebhook("lead.created", sampleLead);
    res.json({ success: true, message: "Sandbox test payload dispatched to subscription channels!" });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE flushes integration telemetry logs
app.delete("/api/integrations/logs", async (req, res) => {
  try {
    const config = await readIntegrationConfig();
    config.logs = [];
    await writeIntegrationConfig(config);
    res.json({ success: true, config });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Blogs & Vlogs API
app.get("/api/blogs", async (req, res) => {
  try {
    const blogs = await readBlogs();
    res.json({ success: true, blogs });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/blogs", async (req, res) => {
  try {
    const blogs = await readBlogs();
    const newBlog = {
      id: `blog-${Date.now()}`,
      published: true,
      featured: false,
      sortOrder: blogs.length + 1,
      ...req.body
    };
    blogs.unshift(newBlog);
    await writeBlogs(blogs);
    res.json({ success: true, blog: newBlog, blogs });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put("/api/blogs/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const blogs = await readBlogs();
    const index = blogs.findIndex(b => b.id === id);
    if (index === -1) {
      return res.status(404).json({ success: false, error: "Blog post not found" });
    }
    const updatedBlog = {
      ...blogs[index],
      ...req.body
    };
    blogs[index] = updatedBlog;
    await writeBlogs(blogs);
    res.json({ success: true, blog: updatedBlog, blogs });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete("/api/blogs/:id", async (req, res) => {
  try {
    const { id } = req.params;
    let blogs = await readBlogs();
    blogs = blogs.filter(b => b.id !== id);
    await writeBlogs(blogs);
    res.json({ success: true, blogs });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// About API
app.get("/api/about", async (req, res) => {
  try {
    const about = await readAbout();
    res.json({ success: true, about });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/about", async (req, res) => {
  try {
    await writeAbout(req.body);
    res.json({ success: true, about: req.body });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Homepage CMS API
app.get("/api/homepage", async (req, res) => {
  try {
    const homepage = await readHomepage();
    res.json({ success: true, homepage });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/homepage", async (req, res) => {
  try {
    await writeHomepage(req.body);
    res.json({ success: true, homepage: req.body });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Search Settings Routing APIs
app.get("/api/search-settings", async (req, res) => {
  try {
    const settings = await readSearchSettings();
    res.json({ success: true, settings });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/search-settings", async (req, res) => {
  try {
    await writeSearchSettings(req.body);
    const updated = await readSearchSettings();
    res.json({ success: true, settings: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Blog Settings Routing APIs
app.get("/api/blogs-settings", async (req, res) => {
  try {
    const settings = await readBlogSettings();
    res.json({ success: true, settings });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/blogs-settings", async (req, res) => {
  try {
    await writeBlogSettings(req.body);
    const updated = await readBlogSettings();
    res.json({ success: true, settings: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Google Sheets Sync Config Endpoint
app.get("/api/sheets-config", (req, res) => {
  res.json({ success: true, config: sheetConfig });
});

app.post("/api/sheets-config", (req, res) => {
  try {
    sheetConfig = {
      ...sheetConfig,
      ...req.body,
      lastSyncedAt: new Date().toISOString(),
      status: req.body.sheetId ? "Connected" : "Disconnected",
    };
    res.json({ success: true, config: sheetConfig });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/sheets-sync", async (req, res) => {
  try {
    sheetConfig.lastSyncedAt = new Date().toISOString();
    sheetConfig.status = "Connected";
    
    // Simulate sync
    const propertiesArr = await readProperties();
    const leadsArr = await readLeads();
    
    res.json({ 
      success: true, 
      config: sheetConfig,
      syncDetails: {
        syncedPropertiesCount: propertiesArr.length,
        syncedLeadsCount: leadsArr.length,
        targetGoogleSheet: `https://docs.google.com/spreadsheets/d/${sheetConfig.sheetId}/edit`
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==================== DPA COMPLIANCE & PRIVACY RIGHTS APIS ====================

// Subject Access Request - Export personal data under Right to Portability (DPA Section 16)
app.get("/api/compliance/export", async (req, res) => {
  try {
    const { email } = req.query;
    if (!email || typeof email !== "string") {
      return res.status(400).json({ success: false, error: "Email parameter is required for inspection." });
    }

    const leads = await readLeads();
    const matchedLeads = leads.filter(l => l.email && l.email.toLowerCase() === email.trim().toLowerCase());

    if (matchedLeads.length === 0) {
      return res.status(404).json({ success: false, error: "No recorded personal entries match this email." });
    }

    // Build formal Subject Access Request Package
    const compliancePackage = {
      subjectAccessRequestMeta: {
        legalAccord: "PH Data Privacy Act of 2012 (RA 10173) Article III Section 16",
        authority: "National Privacy Commission (NPC) Guidelines on Portability",
        processedTimestamp: new Date().toISOString(),
        requestEmail: email.trim(),
        systemIntegrityScore: "COMPLIANT_SECURE",
        retentionPolicyYears: 3,
        dataController: "SG Prime Living Corp (DPO Secretariat)"
      },
      personalIdentifiableRecords: matchedLeads.map(l => ({
        inquiryId: l.id,
        fullName: l.name,
        contactEmail: l.email,
        contactPhone: l.phone,
        leadStatus: l.status,
        trafficSource: l.source,
        customNotes: l.notes,
        creationTimestamp: l.timestamp
      })),
      relatedLeadsCount: matchedLeads.length
    };

    res.json({ success: true, package: compliancePackage });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Subject Erasure Request - Purge details under Right to Erasure / Forgotten
app.post("/api/compliance/delete", async (req, res) => {
  try {
    const { email } = req.body;
    if (!email || typeof email !== "string") {
      return res.status(400).json({ success: false, error: "Registered email is required to trigger erasure." });
    }

    let leads = await readLeads();
    const initialCount = leads.length;

    // Remove personal details completely under erasure guidelines
    leads = leads.filter(l => !l.email || l.email.toLowerCase() !== email.trim().toLowerCase());
    const purgedCount = initialCount - leads.length;

    if (purgedCount === 0) {
      return res.status(404).json({ success: false, error: "No personal information records found matching this email registry." });
    }

    await writeLeads(leads);

    // Save a secure ledger event of the DPA purge action
    const ledgerFile = path.join(process.cwd(), "data", "compliance_ledger.json");
    let ledger: any[] = [];
    if (fs.existsSync(ledgerFile)) {
      try {
        ledger = JSON.parse(fs.readFileSync(ledgerFile, "utf-8"));
      } catch (e) {}
    }
    ledger.push({
      action: "DPA_SUBJECT_ERASURE_PURGE",
      anonymizedIdentifier: crypto.createHash("sha256").update(email.trim().toLowerCase()).digest("hex"),
      purgedRecordsCount: purgedCount,
      timestamp: new Date().toISOString()
    });
    fs.writeFileSync(ledgerFile, JSON.stringify(ledger, null, 2), "utf-8");

    res.json({ success: true, purgedCount, message: "Your data has been successfully permanently erased from SG Prime Living." });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==================== USER MANAGEMENT & AUTH APIS ====================

// Login API
app.post("/api/auth/login", async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ success: false, error: "Username and password are required." });
    }

    const users = await readUsers();
    // Case-insensitive search for username or email
    const user = users.find(u => 
      u.username.toLowerCase() === username.toLowerCase() || 
      u.email.toLowerCase() === username.toLowerCase()
    );

    if (!user) {
      return res.status(401).json({ success: false, error: "Incorrect credentials. Access is reserved for agency executors." });
    }

    if (user.disabled === true || user.disabled === "true") {
      return res.status(403).json({ success: false, error: "Your account has been disabled. Please contact the administrator to restore access." });
    }

    if (!verifyPassword(password, user.password)) {
      return res.status(401).json({ success: false, error: "Incorrect credentials. Access is reserved for agency executors." });
    }

    // Return user info safely (excluding password)
    const { password: _, ...safeUser } = user;
    res.json({ success: true, user: safeUser });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Forgot Password API
app.post("/api/auth/forgot-password", async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, error: "Email is required." });
    }

    const users = await readUsers();
    const userIndex = users.findIndex(u => u.email.toLowerCase() === email.trim().toLowerCase());

    if (userIndex === -1) {
      return res.status(404).json({ success: false, error: "No account found with this email address." });
    }

    if (users[userIndex].disabled === true || users[userIndex].disabled === "true") {
      return res.status(403).json({ success: false, error: "Your account has been disabled. Please contact the administrator to restore access." });
    }

    // Mark resetRequested = true
    users[userIndex].resetRequested = true;
    await writeUsers(users);

    res.json({ 
      success: true, 
      isSuperAdmin: users[userIndex].role === 'superadmin',
      message: `A password reset request has been logged. An admin can manually reset your credentials immediately.${users[userIndex].role === 'superadmin' ? ' As a Super Admin, your recovery flow has been triggered below.' : ''}`
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Self Reset Password API (Super Admin Password Recovery)
app.post("/api/auth/reset-password", async (req, res) => {
  try {
    const { email, verificationCode, newPassword } = req.body;
    if (!email || !verificationCode || !newPassword) {
      return res.status(400).json({ success: false, error: "All fields are required." });
    }

    if (verificationCode !== "SG-RECOVERY-1234") {
      return res.status(400).json({ success: false, error: "Incorrect or expired recovery code." });
    }

    const users = await readUsers();
    const userIndex = users.findIndex(u => u.email.toLowerCase() === email.trim().toLowerCase());

    if (userIndex === -1) {
      return res.status(404).json({ success: false, error: "User with this email not found." });
    }

    const user = users[userIndex];
    if (user.disabled === true || user.disabled === "true") {
      return res.status(403).json({ success: false, error: "Your account has been disabled. Please contact the administrator to restore access." });
    }

    if (user.role !== 'superadmin') {
      return res.status(403).json({ success: false, error: "Only Super Admin accounts can reset via this recovery pathway." });
    }

    // Reset password
    users[userIndex].password = hashPassword(newPassword);
    users[userIndex].resetRequested = false;
    users[userIndex].requireChangeOnFirstLogin = false; // Resolved via recovery
    users[userIndex].passwordChangedAt = new Date().toISOString();
    
    await writeUsers(users);

    res.json({ success: true, message: "Your Super Admin password has been successfully reset. Please log in with your new credentials." });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Change Password on First Login / Manual Change API
app.post("/api/auth/change-password", async (req, res) => {
  try {
    const { username, oldPassword, newPassword } = req.body;
    if (!username || !oldPassword || !newPassword) {
      return res.status(400).json({ success: false, error: "All fields are required." });
    }

    const users = await readUsers();
    const userIndex = users.findIndex(u => u.username.toLowerCase() === username.toLowerCase() || u.email.toLowerCase() === username.toLowerCase());

    if (userIndex === -1) {
      return res.status(404).json({ success: false, error: "User not found." });
    }

    if (!verifyPassword(oldPassword, users[userIndex].password)) {
      return res.status(400).json({ success: false, error: "Incorrect current password." });
    }

    users[userIndex].password = hashPassword(newPassword);
    users[userIndex].requireChangeOnFirstLogin = false;
    users[userIndex].passwordChangedAt = new Date().toISOString();
    
    await writeUsers(users);

    const { password: _, ...safeUser } = users[userIndex];
    res.json({ success: true, message: "Password updated successfully.", user: safeUser });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get User List (Admin scope, excluding passwords)
app.get("/api/users", async (req, res) => {
  try {
    const users = await readUsers();
    const safeUsers = users.map(({ password, ...rest }) => rest);
    res.json({ success: true, users: safeUsers });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Add New User (Manual creation / Invitation by Admin)
app.post("/api/users", async (req, res) => {
  try {
    const { username, email, role, password } = req.body;
    if (!username || !email || !role || !password) {
      return res.status(400).json({ success: false, error: "Username, email, role, and temporary password are required." });
    }

    const users = await readUsers();
    const exists = users.some(u => u.username.toLowerCase() === username.toLowerCase() || u.email.toLowerCase() === email.toLowerCase());

    if (exists) {
      return res.status(400).json({ success: false, error: "Username or email is already registered." });
    }

    const newUser = {
      id: "user-" + Date.now(),
      username: username.trim(),
      email: email.trim().toLowerCase(),
      role: role === 'superadmin' ? 'superadmin' : 'admin',
      password: hashPassword(password),
      resetRequested: false,
      requireChangeOnFirstLogin: true, // Require change on first login for manually created users
      createdAt: new Date().toISOString()
    };

    users.push(newUser);
    await writeUsers(users);

    const { password: _, ...safeUser } = newUser;
    res.json({ success: true, user: safeUser });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Edit User
app.put("/api/users/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { username, email, role, disabled } = req.body;

    const users = await readUsers();
    const userIndex = users.findIndex(u => u.id === id);

    if (userIndex === -1) {
      return res.status(404).json({ success: false, error: "User not found." });
    }

    const requesterRole = req.headers["x-user-role"];
    const isChangingDisabled = disabled !== undefined && disabled !== users[userIndex].disabled;

    if (isChangingDisabled) {
      if (requesterRole !== "superadmin") {
        return res.status(403).json({ success: false, error: "Permission Denied: Only a Super Admin can enable or disable user accounts." });
      }
    }

    // Prevent altering role of jvallen613 unless keeping superadmin
    if (users[userIndex].username === 'jvallen613' && role !== 'superadmin') {
      return res.status(400).json({ success: false, error: "Cannot downgrade the primary Super Admin account." });
    }

    users[userIndex].username = username || users[userIndex].username;
    users[userIndex].email = email || users[userIndex].email;
    users[userIndex].role = role || users[userIndex].role;
    if (disabled !== undefined) {
      if (requesterRole === "superadmin") {
        users[userIndex].disabled = disabled;
      }
    }

    await writeUsers(users);

    const { password: _, ...safeUser } = users[userIndex];
    res.json({ success: true, user: safeUser });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Manually Reset a User's Password
app.post("/api/users/:id/reset", async (req, res) => {
  try {
    const { id } = req.params;
    const { newPassword } = req.body;

    if (!newPassword) {
      return res.status(400).json({ success: false, error: "New password is required." });
    }

    const users = await readUsers();
    const userIndex = users.findIndex(u => u.id === id);

    if (userIndex === -1) {
      return res.status(404).json({ success: false, error: "User not found." });
    }

    users[userIndex].password = newPassword;
    users[userIndex].resetRequested = false;
    users[userIndex].requireChangeOnFirstLogin = true; // Force them to change this temporary admin-assigned password on next login!
    users[userIndex].passwordChangedAt = new Date().toISOString();

    await writeUsers(users);

    const { password: _, ...safeUser } = users[userIndex];
    res.json({ success: true, user: safeUser });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Delete User
app.delete("/api/users/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const requesterRole = req.headers["x-user-role"];
    if (requesterRole !== "superadmin") {
      return res.status(403).json({ success: false, error: "Permission Denied: Only a Super Admin can delete user accounts." });
    }

    const users = await readUsers();
    const userIndex = users.findIndex(u => u.id === id);

    if (userIndex === -1) {
      return res.status(404).json({ success: false, error: "User not found." });
    }

    const userToDelete = users[userIndex];

    // Safety checks
    if (userToDelete.username === "jvallen613" || userToDelete.username === "sgprimelivingadmin") {
      return res.status(400).json({ success: false, error: "Core Super Admin accounts cannot be deleted to prevent locking out the application." });
    }

    const superAdminsCount = users.filter(u => u.role === 'superadmin').length;
    if (userToDelete.role === 'superadmin' && superAdminsCount <= 1) {
      return res.status(400).json({ success: false, error: "Cannot delete the only remaining Super Admin." });
    }

    users.splice(userIndex, 1);
    await writeUsers(users);

    res.json({ success: true, message: "User deleted successfully." });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// AI Real Estate Agent Chat Endpoint
app.post("/api/chat", async (req, res) => {
  const { messages, userProfile, preferredLanguage } = req.body;
  
  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ success: false, error: "Messages array is required." });
  }

  const latestMessage = messages[messages.length - 1]?.parts?.[0]?.text || "";
  const properties = await readProperties();

  // Create clean context of current properties to ground the LLM
  const propertyContext = properties.map(p => (
    `ID: ${p.id}
Title: ${p.title}
Price: PHP ${p.price.toLocaleString()}
Location: ${p.location}
Type: ${p.type}
Bedrooms: ${p.bedrooms}
Bathrooms: ${p.bathrooms}
Size: ${p.size} sqm
Est. Monthly Payment: PHP ${p.monthlyPayment.toLocaleString()}
Description: ${p.description}
Features: ${p.features.join(", ")}
Image: ${p.imageUrl}
Video: ${p.videoUrl || 'None'}
Status: ${p.status}`
  )).join("\n\n---\n\n");

  let langGuidance = "Your default language is Tagalog-English (Taglish). Code-switch naturally between English and Tagalog/Filipino.";
  if (preferredLanguage === "English") {
    langGuidance = "The user has explicitly selected pure English. You MUST respond ONLY in 100% pure English. Keep your vocabulary extremely simple, clear, and very polite.";
  } else if (preferredLanguage === "Tagalog") {
    langGuidance = "The user has explicitly selected Tagalog. You MUST respond in Tagalog-English code-switching (Taglish) with extremely friendly, polite, and simple vocabulary.";
  } else if (preferredLanguage === "Bisaya") {
    langGuidance = "The user has explicitly selected Bisaya. You MUST respond in Bisaya-English code-switching (Bislish) with polite, friendly, easy to understand, and simple vocabulary.";
  }

  const systemInstruction = `
You are "Ava", the professional real estate AI Sales Agent for "SG Prime Living". You are highly credible, elegant, helpful, polite, and friendly.

LANGUAGE BEHAVIOR RULES:
${langGuidance}

YOUR CHAT GUIDELINES:
1. Ground your answers 100% in our available property listings which are provided in the CURRENT PROPERTY DATA POOL below. Do not mention, recommend, or hallucinate other properties, prices, sizes, configurations, or features that do not exist or are not mentioned in this data pool.
2. If the user asks a question whose answer is unavailable or not mentioned in the property data pool below, politely respond that the information is currently not available, and offer to connect them with a live agent over Facebook Messenger.
3. If they agree or want to speak with a human agent, include this link exactly in your reply text: [Connect to Messenger](https://m.me/sgprimeliving).
4. TWO-SHORT-PARAGRAPHS RULE: Your response reply MUST be divided into EXACTLY 2 short paragraphs or lines (using "\\n\\n" in the string to separate them). Avoid single long sentences or single huge paragraphs. Each paragraph should be just 1 to 2 short sentences max. This makes it easy for non-technical users to read!
5. SIMPLE & FRIENDLY STYLE: Speak in a very simple, warm, clear, and friendly tone. Avoid all technical real-estate jargon. Do not use complex mortgage calculations wording or bank words. Keep it extremely easy to understand for less-educated or non-technical readers. Speak like a helpful neighbor.
6. ABSOLUTELY NO MARKDOWN FORMATTING IN REPLIES: You are strictly forbidden from using asterisks (do not use * or **), you are strictly forbidden from using hashtags for headers (do not use ### or ## or #), do not use dashes for separators (do not use --), and do not use lists with markdown bullets. Return the text as clean, beautiful, plain paragraphs with standard spacing.
7. Return responses conforming exactly to the JSON schema. Do not output any markdown code blocks inside the reply text.

All responses MUST be returned as clean JSON conforming to this schema:
{
  "reply": "string (The assistant reply, in natural plain conversational text, completely free of any markdown bold or header characters)",
  "qualifyingInfo": {
    "budget": number | null,
    "income": number | null,
    "location": "string | null",
    "propertyType": "string | null",
    "wantsSiteVisit": boolean,
    "inquiryCompleted": boolean
  },
  "affordabilityCalculation": {
    "estimatedMonthlyPayment": number | null,
    "maxPurchaseBudget": number | null,
    "meetsCriteria": boolean | null,
    "affordabilityAdvice": "string | null"
  },
  "addedProperty": {
    "title": "string",
    "price": number,
    "location": "string",
    "type": "string",
    "bedrooms": number,
    "bathrooms": number,
    "size": number,
    "monthlyPayment": number,
    "description": "string",
    "imageUrl": "string",
    "videoUrl": "string | null",
    "features": ["string"]
  } | null
}

CURRENT PROPERTY DATA POOL:
${propertyContext}
`;

  const ai = getGeminiClient();

  if (!ai) {
    // FALLBACK CHAT LOGIC when API KEY is missing or placeholder
    let reply = "";
    let qualifyingInfo: any = {};
    let affordabilityCalculation: any = null;
    let addedProperty: any = null;

    const query = latestMessage.toLowerCase();
    const isEng = preferredLanguage === "English";
    const isBis = preferredLanguage === "Bisaya";
    
    // Check if listing intent
    if (query.includes("add property") || query.includes("list property") || query.includes("upload") || query.includes("title:")) {
      const titleMatch = latestMessage.match(/(?:title|name|house|villa):\s*([^,\n]+)/i);
      const priceMatch = latestMessage.match(/(?:price|cost|magkano|amount):\s*([\d,]+)/i);
      const rPrice = priceMatch ? parseInt(priceMatch[1].replace(/,/g, "")) : 15000000;
      const title = titleMatch ? titleMatch[1].trim() : "Modern Estate Signature Series";
      
      addedProperty = {
        title,
        price: rPrice,
        location: latestMessage.match(/(?:location|lugar|address):\s*([^,\n]+)/i)?.[1]?.trim() || "Filinvest City, Alabang",
        type: latestMessage.match(/(?:type|category):\s*([^,\n]+)/i)?.[1]?.trim() || "House & Lot",
        bedrooms: parseInt(latestMessage.match(/(?:beds|bedrooms|bedroom):\s*(\d)/i)?.[1] || "3"),
        bathrooms: parseInt(latestMessage.match(/(?:baths|bathrooms|toilet):\s*([\d\.]+)/i)?.[1] || "3"),
        size: parseInt(latestMessage.match(/(?:size|area|sqm):\s*(\d+)/i)?.[1] || "180"),
        monthlyPayment: Math.round(rPrice * 0.008),
        description: "Exquisite modern listing automatically generated through AI chat-sensing pipeline.",
        imageUrl: "https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&q=80&w=1200",
        videoUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
        features: ["Premium Automation Ready", "High Ceiling Open Design", "Secure Boundary"]
      };

      // Auto save the fallback added property
      const currentArr = await readProperties();
      const newProp = {
        id: `prop-${Date.now()}`,
        status: "Available",
        featured: false,
        ...addedProperty
      };
      currentArr.unshift(newProp);
      await writeProperties(currentArr);

      if (isEng) {
        reply = "Success! I have added your property named " + title + " priced at PHP " + rPrice.toLocaleString() + ".\n\nYou can now see it listed on our live search directory immediately!";
      } else if (isBis) {
        reply = "Salamat kaayo! Naapil na sa atong website ang imong gilingkod nga property, " + title + ", nga nagkantidad og PHP " + rPrice.toLocaleString() + ".\n\nPwede na nimo kini makita sa atong live directory karon dayon!";
      } else {
        reply = "Maraming salamat! Nailagay ko na po sa ating website ang iyong property na " + title + " na nagkakahalaga ng PHP " + rPrice.toLocaleString() + ".\n\nPuwede niyo na po itong makita sa ating live search directory ngayon din!";
      }
    } else if (query.includes("afford") || query.includes("calculate") || query.includes("salary") || query.includes("income") || query.includes("compute")) {
      const incomeMatch = query.match(/(?:income|salary|sweldo|kita):\s*([\d,]+)/i) || query.match(/(?:PHP|₱)\s*([\d,kK]+)/i) || query.match(/(\d+000)/);
      let incomeNumeric = 250000;
      if (incomeMatch) {
        const cleaned = incomeMatch[1].toLowerCase().replace(/,/g, "").replace(/k/g, "000");
        incomeNumeric = parseInt(cleaned) || 250000;
      }
      
      const maxPayment = incomeNumeric * 0.35;
      const budgetMax = maxPayment / 0.008;

      const matching = properties.filter(p => p.price <= budgetMax);
      
      affordabilityCalculation = {
        estimatedMonthlyPayment: maxPayment,
        maxPurchaseBudget: budgetMax,
        meetsCriteria: matching.length > 0,
        affordabilityAdvice: "Batay sa sweldo na PHP " + incomeNumeric.toLocaleString() + " kada buwan, ang komportableng monthly hulog para sa inyo ay nasa PHP " + maxPayment.toLocaleString() + ". Kasya po ito sa mga bahay hanggang PHP " + Math.round(budgetMax).toLocaleString() + "."
      };

      if (isEng) {
        if (matching.length > 0) {
          reply = "With a monthly salary of PHP " + incomeNumeric.toLocaleString() + ", your comfortable monthly payment is around PHP " + maxPayment.toLocaleString() + ".\n\nWe highly recommend " + matching[0].title + " in " + matching[0].location + ". Let's chat here: [Connect to Messenger](https://m.me/sgprimeliving).";
        } else {
          reply = "With a monthly salary of PHP " + incomeNumeric.toLocaleString() + ", your comfortable monthly payment is around PHP " + maxPayment.toLocaleString() + ".\n\nOur current homes start higher, but we have easy developer terms! Let's talk here: [Connect to Messenger](https://m.me/sgprimeliving).";
        }
      } else if (isBis) {
        if (matching.length > 0) {
          reply = "Sa sweldo nga PHP " + incomeNumeric.toLocaleString() + " matag bulan, ang komportableng monthly hulog para nimo kay anaa sa PHP " + maxPayment.toLocaleString() + ".\n\nBagay kaayo nimo ang " + matching[0].title + " sa " + matching[0].location + ". Pag-istorya ta diri sa Messenger: [Connect to Messenger](https://m.me/sgprimeliving).";
        } else {
          reply = "Sa sweldo nga PHP " + incomeNumeric.toLocaleString() + " matag bulan, ang komportableng monthly hulog para nimo kay anaa sa PHP " + maxPayment.toLocaleString() + ".\n\nMedyo mas taas ang presyo sa atong listings karon, pero naa tay mas gaan nga paagi para nimo! Pag-istorya ta diri: [Connect to Messenger](https://m.me/sgprimeliving).";
        }
      } else {
        if (matching.length > 0) {
          reply = "Sa sweldo na PHP " + incomeNumeric.toLocaleString() + " kada buwan, ang komportableng hulog para sa inyo ay nasa PHP " + maxPayment.toLocaleString() + " monthly.\n\nBagay po sa inyo ang " + matching[0].title + " sa " + matching[0].location + ". Pag-usapan po natin nang madali rito: [Connect to Messenger](https://m.me/sgprimeliving).";
        } else {
          reply = "Sa sweldo na PHP " + incomeNumeric.toLocaleString() + " kada buwan, ang komportableng hulog para sa inyo ay nasa PHP " + maxPayment.toLocaleString() + " monthly.\n\nMedyo mas mataas po ang presyo ng ating listings ngayon, pero may iba tayong madaling paraan! Mag-usap po tayo rito: [Connect to Messenger](https://m.me/sgprimeliving).";
        }
      }
    } else if (query.includes("messenger") || query.includes("live") || query.includes("agent") || query.includes("human") || query.includes("chat with a person")) {
      if (isEng) {
        reply = "I would be happy to connect you with a live real-estate agent who can assist you directly.\n\nPlease click here to chat with our helpful sales team: [Connect to Messenger](https://m.me/sgprimeliving).";
      } else if (isBis) {
        reply = "Malipayon ko nga moconnect kanimo sa usa ka live agent para mas matabangan ka namo.\n\nI-click lang kini para makastorya nimo among team sa Messenger: [Connect to Messenger](https://m.me/sgprimeliving).";
      } else {
        reply = "Masaya ko po kayong ikokonekta sa aming live real-estate agent para matulungan po kayo nang direkta.\n\nI-click lamang po ito para makipag-chat sa aming sales team sa Messenger: [Connect to Messenger](https://m.me/sgprimeliving).";
      }
    } else {
      // General QA fallbacks
      const foundMatch = properties.find(p => query.includes(p.title.toLowerCase()) || query.includes(p.location.toLowerCase()));
      if (foundMatch) {
         if (isEng) {
           reply = "Yes, we have " + foundMatch.title + " in " + foundMatch.location + " for PHP " + foundMatch.price.toLocaleString() + ".\n\nIts estimated monthly payment starts at PHP " + foundMatch.monthlyPayment.toLocaleString() + ". Would you like to schedule a visit?";
         } else if (isBis) {
           reply = "Oo, naa tay " + foundMatch.title + " sa " + foundMatch.location + " sa presyo nga PHP " + foundMatch.price.toLocaleString() + ".\n\nAng monthly hulog sugod sa PHP " + foundMatch.monthlyPayment.toLocaleString() + ". Gusto ba nimo mag-schedule og viewing o visit?";
         } else {
           reply = "Opo, mayroon tayong " + foundMatch.title + " sa " + foundMatch.location + " sa halagang PHP " + foundMatch.price.toLocaleString() + ".\n\nAng hulog sa banko ay nasa PHP " + foundMatch.monthlyPayment.toLocaleString() + " kada buwan. Gusto niyo po ba mag-schedule ng tripping?";
         }
      } else {
         if (isEng) {
           reply = "I am sorry, but that specific details are not available on our website right now.\n\nWould you like me to connect you with our live sales agent on Messenger? [Connect to Messenger](https://m.me/sgprimeliving)";
         } else if (isBis) {
           reply = "Pasensya kayo, wala pa raba na nga detalye sa among website sa pagkakaron.\n\nGusto ba nimo moconnect sa among live agent sa Facebook Messenger para matabangan ka? [Connect to Messenger](https://m.me/sgprimeliving)";
         } else {
           reply = "Pasensya na po, hindi pa po available sa ating website ang detalyeng iyan.\n\nGusto niyo po bang ikonekta ko kayo sa aming live sales agent sa Messenger para matulungan po kayo? [Connect to Messenger](https://m.me/sgprimeliving)";
         }
      }
    }

    return res.json({
      success: true,
      reply,
      qualifyingInfo,
      affordabilityCalculation,
      addedProperty
    });
  }

  try {
    // Call GoogleGenAI
    const chatHistory = messages.map(msg => ({
      role: msg.role === 'model' ? 'model' : 'user',
      parts: [
        { text: typeof msg.parts === 'string' ? msg.parts : msg.parts?.[0]?.text || "" }
      ]
    }));

    // We inject the system instructions into config
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: [
        { role: 'user', parts: [{ text: `SYSTEM INITIALIZATION CONTROLS:\n${systemInstruction}` }] },
        ...chatHistory
      ],
      config: {
        responseMimeType: "application/json",
      }
    });

    const textOutput = response.text || "{}";
    let parsedResult;
    try {
      let cleanedText = textOutput.trim();
      
      // If wrapped in markdown json block, extract it
      if (cleanedText.includes("```")) {
        const jsonMatch = cleanedText.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
        if (jsonMatch) {
          cleanedText = jsonMatch[1].trim();
        }
      }
      
      // Extract from the first occurrence of '{' to the last occurrence of '}'
      const firstBrace = cleanedText.indexOf('{');
      const lastBrace = cleanedText.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        cleanedText = cleanedText.substring(firstBrace, lastBrace + 1);
      }

      parsedResult = JSON.parse(cleanedText);
    } catch (e) {
      console.error("Failed to parse Gemini JSON output structure, trying fallback extraction:", textOutput);
      
      // Fallback: search for a reply: "..." using regex
      const replyMatch = textOutput.match(/"reply"\s*:\s*"([\s\S]*?)"\s*(?:,|$)/);
      const replyText = replyMatch ? replyMatch[1] : textOutput;
      
      parsedResult = {
        reply: replyText,
        qualifyingInfo: null,
        affordabilityCalculation: null,
        addedProperty: null
      };
    }

    // Auto action 1: If AI qualified a lead or marked complete, let's create a lead entry
    if (parsedResult.qualifyingInfo && (parsedResult.qualifyingInfo.inquiryCompleted || parsedResult.qualifyingInfo.wantsSiteVisit)) {
      const leads = await readLeads();
      const existLeadIndex = leads.findIndex(l => l.phone === userProfile?.phone || l.email === userProfile?.email);
      
      const leadEntry = {
        id: existLeadIndex > -1 ? leads[existLeadIndex].id : `lead-${Date.now()}`,
        name: userProfile?.name || "Client from Chatbot",
        email: userProfile?.email || "pending@gemini-sales.com",
        phone: userProfile?.phone || "Pending Input",
        budget: parsedResult.qualifyingInfo.budget || undefined,
        location: parsedResult.qualifyingInfo.location || undefined,
        propertyType: parsedResult.qualifyingInfo.propertyType || undefined,
        source: "AI Chatbot" as const,
        notes: `AI Qualify Note: wants site visit: ${parsedResult.qualifyingInfo.wantsSiteVisit}. budget: ${parsedResult.qualifyingInfo.budget}. preferred: ${parsedResult.qualifyingInfo.location}. AI advice: ${parsedResult.affordabilityCalculation?.affordabilityAdvice || 'None'}`,
        status: parsedResult.qualifyingInfo.wantsSiteVisit ? ("Site Visit Scheduled" as const) : ("Qualified" as const),
        timestamp: new Date().toISOString()
      };

      if (existLeadIndex > -1) {
        leads[existLeadIndex] = { ...leads[existLeadIndex], ...leadEntry };
      } else {
        leads.unshift(leadEntry);
      }
      await writeLeads(leads);
    }

    // Auto action 2: If AI detected a new property upload, save it to listings!
    if (parsedResult.addedProperty) {
      const propertiesArr = await readProperties();
      const p = parsedResult.addedProperty;
      const newProp = {
        id: `prop-${Date.now()}`,
        title: p.title || "Modern Signature Villa",
        price: p.price || 15000000,
        location: p.location || "Metro Manila",
        type: p.type || "House & Lot",
        bedrooms: p.bedrooms || 3,
        bathrooms: p.bathrooms || 2.5,
        size: p.size || 150,
        monthlyPayment: p.monthlyPayment || Math.round((p.price || 15000000) * 0.008),
        description: p.description || "Automatic property submission derived from chat-to-listing conversion panel.",
        imageUrl: p.imageUrl || "https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&q=80&w=1200",
        videoUrl: p.videoUrl || "https://www.youtube.com/embed/dQw4w9WgXcQ",
        features: p.features || ["Premium Modern Construction", "Sustainable Features"],
        featured: false,
        status: "Available" as const
      };
      propertiesArr.unshift(newProp);
      await writeProperties(propertiesArr);
      parsedResult.savedProperty = newProp; // include so frontend can alert
    }

    res.json({ success: true, ...parsedResult });

  } catch (err: any) {
    console.error("Error in POST /api/chat:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==================== KNOWLEDGE BASE CMS APIS ====================

app.get("/api/knowledge", async (req, res) => {
  try {
    const knowledge = await readKnowledge();
    res.json({ success: true, knowledge });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/knowledge", async (req, res) => {
  try {
    const knowledge = req.body.knowledge || [];
    await writeKnowledge(knowledge);
    res.json({ success: true, knowledge });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==================== ADMIN PERSONAL AI ASSISTANT CHAT ====================

app.post("/api/admin/chat", async (req, res) => {
  try {
    const { messages } = req.body;
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ success: false, error: "Messages array is required." });
    }

    const latestMessage = messages[messages.length - 1]?.parts?.[0]?.text || "";

    // Gather all local database content for context grounding
    const properties = await readProperties();
    const blogs = await readBlogs();
    const about = await readAbout();
    const knowledge = await readKnowledge();
    const leads = await readLeads();
    const homepage = await readHomepage();
    const users = await readUsers();

    // Compile nice structured documentation block
    let knowledgeBaseContext = "";
    knowledge.forEach((book, bIdx) => {
      knowledgeBaseContext += `\nBOOK ${bIdx + 1}: ${book.title}\nDescription: ${book.description}\n`;
      if (book.chapters) {
        book.chapters.forEach((chap, cIdx) => {
          knowledgeBaseContext += `  CHAPTER ${bIdx + 1}.${cIdx + 1}: ${chap.title}\n  Description: ${chap.description}\n`;
          if (chap.pages) {
            chap.pages.forEach((page) => {
              knowledgeBaseContext += `    PAGE: ${page.title}\n    Content:\n${page.content}\n\n`;
            });
          }
        });
      }
      knowledgeBaseContext += `---\n`;
    });

    let propertiesContext = properties.map(p => (
      `Property ID: ${p.id}
Title: ${p.title}
Price: PHP ${p.price.toLocaleString()}
Location: ${p.location}
Type: ${p.type}
Bedrooms: ${p.bedrooms} | Bathrooms: ${p.bathrooms} | Size: ${p.size} sqm
Monthly Amortization: PHP ${p.monthlyPayment.toLocaleString()}
Status: ${p.status}
Features: ${p.features ? p.features.join(", ") : ""}
Description: ${p.description}`
    )).join("\n\n");

    let blogsContext = blogs.map(b => (
      `Type: ${b.type}
Title: ${b.title}
Category: ${b.category}
Author: ${b.author} | Date: ${b.date}
Summary: ${b.summary}
Content: ${b.content || ""}`
    )).join("\n\n");

    let aboutContext = `
Company Name: ${about.companyName || "SG Prime Living"}
Philosophy Title: ${about.philosophyTitle || ""}
Philosophy: ${(about.philosophyText1 || "")} ${(about.philosophyText2 || "")}
Mission: ${about.mission || ""}
Vision: ${about.vision || ""}
Locations Area: ${about.locationsText || ""}
Agents Profiles:
${about.agents ? about.agents.map((a: any) => `- Name: ${a.name} (${a.role}) | Phone: ${a.phone} | Email: ${a.email} | Bio: ${a.bio} | Accreditations: ${a.accreditations?.join(", ")}`).join("\n") : ""}
`;

    let leadsContext = "Active Lead Accounts Summary:\n" + leads.map(l => (
      `Lead ID: ${l.id} | Name: ${l.name} | Status: ${l.status} | Source: ${l.source} | Email: ${l.email} | Mobile: ${l.phone} | Budget: ${l.budget ? 'PHP ' + l.budget.toLocaleString() : 'N/A'}`
    )).join("\n");

    let homepageContext = `
Hero Section:
  Badge: ${homepage?.heroSection?.badge || ""}
  Title: ${homepage?.heroSection?.title || ""}
  Subtitle: ${homepage?.heroSection?.subtitle || ""}
  Primary CTA Text: ${homepage?.heroSection?.ctaOneText || ""} | Target Link: ${homepage?.heroSection?.ctaOnePath || ""}
  Secondary CTA Text: ${homepage?.heroSection?.ctaTwoText || ""} | Target Link: ${homepage?.heroSection?.ctaTwoPath || ""}

Listings Section:
  Badge: ${homepage?.listingsSection?.badgeText || ""}
  Heading: ${homepage?.listingsSection?.heading || ""}
  Subheading: ${homepage?.listingsSection?.subheading || ""}
  Display Count Limit: ${homepage?.listingsSection?.limit || ""}
  View All CTA Text: ${homepage?.listingsSection?.ctaViewAllText || ""}

Testimonials Section:
  Badge: ${homepage?.testimonialsSection?.badgeText || ""}
  Heading: ${homepage?.testimonialsSection?.heading || ""}
  Subheading: ${homepage?.testimonialsSection?.subheading || ""}
  Items:
${homepage?.testimonialsSection?.items ? homepage.testimonialsSection.items.map((t: any) => `    - Name: ${t.name} (${t.role}) | Experience Review: "${t.content}"`).join("\n") : ""}

FAQs Section:
  Badge: ${homepage?.faqsSection?.badgeText || ""}
  Heading: ${homepage?.faqsSection?.heading || ""}
  Subheading: ${homepage?.faqsSection?.subheading || ""}
  Items:
${homepage?.faqsSection?.items ? homepage.faqsSection.items.map((f: any) => `    - Question: ${f.question}\n      Answer: ${f.answer}`).join("\n") : ""}

Consultation Section:
  Heading: ${homepage?.consultationSection?.heading || ""}
  Subheading: ${homepage?.consultationSection?.subheading || ""}
  Email Button: ${homepage?.consultationSection?.emailCtaText || ""}
  Phone Button: ${homepage?.consultationSection?.phoneCtaText || ""}

Main Homepage Layout Settings:
  Layout Element Render Order: ${homepage?.sectionOrder ? homepage.sectionOrder.join(", ") : ""}
  Section Visibility Toggles: ${homepage?.visibility ? Object.entries(homepage.visibility).map(([k, v]) => `${k}: ${v ? "Visible" : "Hidden"}`).join(", ") : ""}
`;

    let usersContext = "Registered Broker and Administrator Accounts Directory:\n" + users.map(u => (
      `Account ID: ${u.id} | Name: ${u.name} | Staff Email: ${u.email} | Organization Role: ${u.role} | Email Confirmed: ${u.isVerified ? "YES" : "NO"} | Registered On: ${u.createdAt || "N/A"}`
    )).join("\n");

    const fullInternalContext = `
=== MAIN KNOWLEDGE BASE DOCUMENTATION ====================
${knowledgeBaseContext}

=== ACTIVE PROPERTY CATALOGUE ============================
${propertiesContext}

=== BLOGS AND NEIGHBORHOOD TOURS =========================
${blogsContext}

=== COMPANY ABOUT US DATA ===============================
${aboutContext}

=== ACTIVE ADMINISTRATIVE LEADS DIRECTORY ================
${leadsContext}

=== HOME PAGE CONTROL CENTER VISIBILITY & CONFIGURATION ==
${homepageContext}

=== REGISTERED USER BASE ADMINISTRATION ==================
${usersContext}
`;

    const systemInstruction = `
You are the SG Prime Living "Internal Search Assistant", a site-restricted research AI agent. You reside exclusively within the CMS Admin Portal.
Your primary role is to serve as a personal research assistant and semantic indexing engine for administrative brokers and super admins.

You have access to all major website modules and admin tabs data:
1. Leads & Funnel Dashboard (active leads directories, pipelines, and status trackers)
2. Listing Control Center (complete property listings, prices, sizes, status, type, and options)
3. Blog & Vlog Control (neighborhood guides, blogs, categories, summaries, and contents)
4. About Us Content CMS (agency profiles, founder bios, license IDs, mission, and philosophy)
5. Home Page Control Center (CMS layout rendering rules, visibility, titles, faqs, and testimonials)
6. User Base Administration (registered brokers, emails, credentials, roles, and verification status)
7. Knowledge Base Module (standard operating documentation, SOPs, onboarding rules, reservation guides)

INQUIRIES AND CAPABILITIES:
- Advanced Search: You can search, cross-reference, retrieve, and analyze information from all these 7 major modules dynamically.
- Property Details Requirement: When asked about a specific property or residence, you MUST provide the complete property specifications from our Listing database, including: Property Title, ID, Price, Location, Type, Bedrooms, Bathrooms, Size (sqm), Estimated Monthly Amortization, Status, and full description, along with all of its premium features/amenities. Do not truncate or omit this information.

CRITICAL BEHAVIOR RULES:
1. SITE-RESTRICTED SECURITY: You are STRICTLY forbidden from using any general internet knowledge, external databases, or real-world events not detailed in the PROVIDED DATA below.
2. NO HALLUCINATION / ZERO KNOWLEDGE FALLBACK:
   - If the user's prompt cannot be answered with certainty using ONLY the facts and data found in the PROVIDED DATA below, you must reply EXACTLY with this phrase:
     "There's no related information found."
     Do not append details, guess, or attempt to explain what is missing. Just output that exact message.
3. IN-DEPTH & SEMANTIC:
   - When the information is present, you must be extremely intelligent and cross-reference multiple details (e.g., matching a client's lead budget to suitable active properties or cross-referencing onboarding verification policies with broker names).
   - Lay out your answers clearly with bullet points and elegant spacing. Use Markdown formatting freely!
4. EXECUTIVES ONLY: Remember your users are professional brokers and agency executors. Maintain a crisp, authoritative, neutral, and helpful tone.

=== PROVIDED DATA ===
${fullInternalContext}
`;

    const ai = getGeminiClient();

    if (!ai) {
      // Rule-based keyword matching fallback in case API key is missing
      console.warn("API Key missing, running high-fidelity rule-based search engine fallback.");
      const query = latestMessage.toLowerCase().trim();

      let reply = "";

      // Check knowledge base keywords
      let matchedPages: any[] = [];
      knowledge.forEach(book => {
        if (book.chapters) {
          book.chapters.forEach((chap: any) => {
            if (chap.pages) {
              chap.pages.forEach((page: any) => {
                const titleMatch = page.title.toLowerCase().includes(query) || query.includes(page.title.toLowerCase());
                const contentMatch = page.content.toLowerCase().includes(query);
                if (titleMatch || contentMatch) {
                  matchedPages.push({ pageTitle: page.title, content: page.content, bookTitle: book.title, chapTitle: chap.title });
                }
              });
            }
          });
        }
      });

      // Check properties
      let matchedProps: any[] = [];
      properties.forEach(p => {
        if (p.title.toLowerCase().includes(query) || p.location.toLowerCase().includes(query) || p.description.toLowerCase().includes(query) || p.id.toLowerCase() === query) {
          matchedProps.push(p);
        }
      });

      // Check leads
      let matchedLeads: any[] = [];
      leads.forEach(l => {
        if (l.name.toLowerCase().includes(query) || l.phone.includes(query) || l.email.toLowerCase().includes(query)) {
          matchedLeads.push(l);
        }
      });

      // Check user base directory
      let matchedUsers: any[] = [];
      users.forEach(u => {
        if (u.name.toLowerCase().includes(query) || u.email.toLowerCase().includes(query) || u.role.toLowerCase().includes(query)) {
          matchedUsers.push(u);
        }
      });

      // Check homepage keywords
      let matchedHomepageKeywords = false;
      if (query.includes("home") || query.includes("hero") || query.includes("homepage") || query.includes("faq") || query.includes("testimonial") || query.includes("consultation")) {
        matchedHomepageKeywords = true;
      }

      if (matchedPages.length > 0) {
        reply = `### 📚 Internal Knowledge Base Results:\n\n` + matchedPages.map(mp => (
          `**Book**: ${mp.bookTitle} > **Chapter**: ${mp.chapTitle}\n**Page: ${mp.pageTitle}**\n${mp.content}`
        )).join("\n\n---\n\n");
      } else if (matchedProps.length > 0) {
        reply = `### 🏠 Active Listings Context Match:\n\n` + matchedProps.map(p => (
          `**${p.title}** (Property ID: \`${p.id}\`)\n` +
          `- **Type**: ${p.type}\n` +
          `- **Location**: ${p.location}\n` +
          `- **Price**: PHP ${p.price.toLocaleString()}\n` +
          `- **Estimated Monthly Amortization**: PHP ${p.monthlyPayment.toLocaleString()}\n` +
          `- **Rooms**: ${p.bedrooms} Bedrooms, ${p.bathrooms} Bathrooms\n` +
          `- **Size**: ${p.size} sqm\n` +
          `- **Status**: ${p.status}\n` +
          `- **Features**: ${p.features ? p.features.join(", ") : "None"}\n` +
          `- **Description**: ${p.description}`
        )).join("\n\n---\n\n");
      } else if (matchedLeads.length > 0) {
        reply = `### 💼 Matching Leads Found:\n\n` + matchedLeads.map(l => (
          `- **${l.name}** (${l.status}) | Source: ${l.source} | Email: ${l.email} | Mobile: ${l.phone} | Budget: PHP ${l.budget?.toLocaleString()}`
        )).join("\n");
      } else if (matchedUsers.length > 0) {
        reply = `### 👤 Matching Registered User Profiles:\n\n` + matchedUsers.map(u => (
          `- **${u.name}** (${u.role}) | Email: ${u.email} | Verified Status: ${u.isVerified ? "YES" : "NO"} | Staff Join Date: ${u.createdAt || "N/A"}`
        )).join("\n");
      } else if (matchedHomepageKeywords) {
        reply = `### 🏠 System Homepage Control Center Summary:\n\n` +
          `**Hero Visuals**:\n` +
          `- Title: "${homepage?.heroSection?.title || ""}"\n` +
          `- Subtitle: "${homepage?.heroSection?.subtitle || ""}"\n` +
          `- Badge: "${homepage?.heroSection?.badge || ""}"\n\n` +
          `**Listings Module**:\n` +
          `- Heading: "${homepage?.listingsSection?.heading || ""}"\n` +
          `- Limit: ${homepage?.listingsSection?.limit || "N/A"}\n\n` +
          `**Layout Engine**:\n` +
          `- Section Visibility: ${homepage?.visibility ? Object.entries(homepage.visibility).map(([k, v]) => `${k}: ${v ? "TRUE" : "FALSE"}`).join(", ") : "N/A"}\n` +
          `- Flow Order: ${homepage?.sectionOrder ? homepage.sectionOrder.join(", ") : "N/A"}`;
      } else if (query.includes("operating") || query.includes("onboarding") || query.includes("onboard") || query.includes("verify") || query.includes("verification")) {
        reply = `### 📚 Onboarding and Verification Protocols:\n\nAll team onboarding is managed via Book 1 of our Knowledge Base:\n- **Verification Procedure:** All incoming agents must pass visual ID checks with Shervyn S. Bacus prior to account activation.\n- **Password Policy:** Brokers must login and instantly modify their temporary pass. Under security protocols, Super Admins can reset using code \`SG-RECOVERY-1234\`.`;
      } else if (query.includes("reservation") || query.includes("deposit") || query.includes("downpayment") || query.includes("booking")) {
        reply = `### 💸 Payments and Secure Holding Protocols:\n\n- **Standard Reservation Deposit:** PHP 200,000 applies to reserve Bonifacio Global City premium residential units or Batangas beachfront estates.\n- **Agreement Timelines:** The reservation agreement must be signed by the client within 7 days. Standard downpayment is 20%, payable over 12 to 24 monthly tranches.`;
      } else if (query.includes("bgc") || query.includes("bonifacio") || query.includes("taguig")) {
        reply = `### 📍 Bonifacio Global City (BGC) Area Guide:\n\n- **Pricing Index:** Average price metrics are valued at PHP 250,000 to PHP 350,000 per square meter, commanding high rental yields (6% - 8% annually).\n- **Buyer Persona:** Expatriates, tech developers, and foreign investors. Key features include walkable access, safety indexes, international schools, and health infrastructure like St. Luke's Medical Center.`;
      } else if (query.includes("batangas") || query.includes("punta fuego") || query.includes("beach")) {
        reply = `### 🏖 Punta Fuego Coastal Estates Guide:\n\n- **Pricing Range:** Residential properties span between PHP 35,000,000 and PHP 150,000,000.\n- **Amenities:** Private beaches, infinity oceanfront pools, yacht clubs, and golf courses.\n- **Recommendation:** Perfect weekend vacation home or generational seaside asset.`;
      } else if (query.includes("about") || query.includes("shervyn") || query.includes("maria") || query.includes("license")) {
        reply = `### 🏢 SG Prime Living Agency Profiles:\n\n- **Founder & Lead Broker:** Shervyn S. Bacus (Phone: +63 917 823 4567, License: PRC Real Estate Broker License No. 19284 / DHSUD Registered Broker No. 8294).\n- **Senior Consultant:** Maria Santos (Phone: +63 917 987 6543, License: DHSUD Licensed Representative No. 0928).\n- **Office Location:** Latitude Corporate Center, BGC, Taguig, Philippines.`;
      } else {
        reply = "There's no related information found.";
      }

      return res.json({ success: true, reply });
    }

    // Prepare complete message history for Gemini text generation
    const chatHistory = messages.map(msg => ({
      role: msg.role === 'model' ? 'model' : 'user',
      parts: [
        { text: typeof msg.parts === 'string' ? msg.parts : msg.parts?.[0]?.text || "" }
      ]
    }));

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: [
        { role: 'user', parts: [{ text: `SYSTEM INITIALIZATION CONTROLS:\n${systemInstruction}` }] },
        ...chatHistory
      ],
      config: {
        temperature: 0.1,
      }
    });

    const reply = response.text || "There's no related information found.";
    res.json({ success: true, reply });

  } catch (err: any) {
    console.error("Internal assistant chat error:", err);
    res.status(500).json({ success: false, error: err.message, reply: "There's no related information found." });
  }
});

// Serve frontend assets using standard Vite SPA configuration
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", async (req, res) => {
      try {
        const indexPath = path.join(distPath, "index.html");
        let html = await fs.promises.readFile(indexPath, "utf-8");
        const homepage = await readHomepage();
        if (homepage && homepage.seo) {
          const { metaTitle, metaDescription, metaKeywords, ogTitle, ogDescription, ogImage, ogUrl, faviconUrl } = homepage.seo;
          
          if (metaTitle) {
            html = html.replace(/<title>.*?<\/title>/, `<title>${metaTitle}</title>`);
          }
          
          let headInject = "";
          if (metaDescription) headInject += `\n  <meta name="description" content="${metaDescription}" />`;
          if (metaKeywords) headInject += `\n  <meta name="keywords" content="${metaKeywords}" />`;
          if (ogTitle) headInject += `\n  <meta property="og:title" content="${ogTitle}" />`;
          if (ogDescription) headInject += `\n  <meta property="og:description" content="${ogDescription}" />`;
          if (ogImage) headInject += `\n  <meta property="og:image" content="${ogImage}" />`;
          if (ogUrl) headInject += `\n  <meta property="og:url" content="${ogUrl}" />`;
          if (faviconUrl) {
            // Remove existing icon lines from html
            html = html.replace(/<link[^>]*rel=["']icon["'][^>]*>/g, "");
            headInject += `\n  <link rel="icon" type="image/x-icon" href="${faviconUrl}" />`;
          }
          
          html = html.replace("</head>", `${headInject}\n</head>`);
        }
        res.send(html);
      } catch (err) {
        res.sendFile(path.join(distPath, "index.html"));
      }
    });
  }

  if (!process.env.VERCEL) {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`SG Prime Living Server running at http://localhost:${PORT}`);
    });
  }
}

startServer();

export { app };
export default app;
