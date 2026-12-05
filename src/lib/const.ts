import {
  FormDetails,
  PersonalDetails,
  Projects,
  Skills,
  WorkExperience,
} from "@/types";
import { AtSign, Globe, MapPin } from "lucide-react";
import git from "../../public/git.svg";
import html from "../../public/html.svg";
import css from "../../public/css.svg";
import java from "../../public/java.svg";
import javascript from "../../public/javascript.svg";
import nextJS from "../../public/nextJS.svg";
import postgresql from "../../public/postgresql.svg";
import python from "../../public/python.svg";
import react from "../../public/react.svg";
import typescript from "../../public/typescript.svg";

export const RESUME_PATH = "/VamsiKrishna_Resume.pdf";
export const CONTACT_EMAIL = "cvamsik99@gmail.com";

export const MENU_LIST = [
  "Work",
  "Architecture",
  "Open Source",
  "Experience",
  "Capabilities",
  "Impact",
  "Contact",
];

export const WORK_EXPERIENCE: WorkExperience[] = [
  {
    title: "Full Stack Engineer (Independent SaaS venture)",
    description: "Independent healthcare SaaS",
    tech: "React, Vite, TanStack Query, Zod, NestJS, Prisma, PostgreSQL, TypeScript, Jest, Vitest, Playwright, GitHub Actions, Docker",
    duration: "Aug 2025 - Present",
    company: "Docita",
    URL: "https://docita.work",
    details: [
      "Build an independent multi-tenant healthcare SaaS end to end, connecting scheduling, patient records, prescriptions, billing and inventory with React/Vite, NestJS and PostgreSQL.",
      "Connect clinical forms to APIs using React Hook Form, Zod and TanStack Query; handle clinic-timezone conversion, input validation, pending/error states and server-state refresh after writes.",
      "Implement clinic-scoped NestJS, Prisma and PostgreSQL APIs and resource policies, configurable Row-Level Security, patient-field encryption and sensitive-data audit hooks.",
      "Implement PostgreSQL-backed jobs with bounded retries, claim fencing and manual dead-letter replay; connect HMAC-verified payment webhooks, transactional invoice updates and selected outbox events.",
      "Build an internal operational dashboard exposing API latency, error rates, telemetry gaps and queue outcomes; maintain Jest, Vitest and Playwright checks across API, worker and frontend changes."
    ]
  },
  {
    title: "Software Engineer → Senior Software Engineer (Mar 2025)",
    description: "Full Stack Developer",
    tech: "TypeScript, React, Node.js, Express, NestJS, PostgreSQL, GitHub Actions, Jest",
    duration: "Oct 2021 - Jul 2025",
    company: "MAQ Software",
    URL: "https://maqsoftware.com",
    details: [
      "Built recruitment and internal-workflow applications with TypeScript, React and Node.js; centralized service logic and input validation in reusable modules.",
      "Optimized REST API and PostgreSQL access patterns through profiling, indexing, pagination, targeted caching and N+1 removal.",
      "Standardized responsive React and TypeScript forms and reusable components with loading, validation and error states, keyboard interaction and screen-reader support.",
      "Strengthened release checks with GitHub Actions and Jest; mentored engineers through code reviews, debugging and design discussions."
    ]
  },
  {
    title: "Programmer Analyst Trainee",
    description: "Full Stack Developer",
    tech: "Java, Spring Boot, Eureka, Zuul Gateway, JWT, JPA/JDBC, Swagger/OpenAPI",
    duration: "Feb 2021 - Oct 2021",
    company: "Cognizant",
    URL: "https://www.cognizant.com/in/en",
    details: [
      "Built and integrated four Spring Boot services in an e-commerce training platform during a graduate associate programme",
      "Implemented Eureka service discovery, Zuul gateway routing, JWT authorization, REST APIs, Swagger/OpenAPI documentation, and JPA/JDBC persistence"
    ]
  },
];

export const PROJECTS: Projects[] = [
  {
    title: "Docita",
    description: "Independent healthcare SaaS venture — scheduling, patient records, prescriptions, billing, inventory and operational tooling",
    tech: "React, Vite, TypeScript, TanStack Query, Zod, NestJS, PostgreSQL, Prisma",
    gitLink: "",
    URL: "https://docita.work",
  },
  {
    title: "HookLedger",
    description:
      "Self-hosted billing webhook ledger, WebSocket localhost replay tunnel, scheduled entitlement drift auditor, and DLQ alert monitor for Stripe, Razorpay, LemonSqueezy, and Paddle",
    tech: "TypeScript, Node.js, Hono, React, SQLite, PostgreSQL, Docker, WebSockets",
    gitLink: "https://github.com/CVamsi27/hookledger",
    URL: "",
  },
  {
    title: "CheckoutGuard",
    description:
      "Synthetic revenue-path and checkout flow monitor auditing desktop/mobile CTAs, pricing visibility, embedded checkout handoffs, and multi-channel alerts with 2-strike flap protection",
    tech: "TypeScript, Playwright, Hono, React, Node.js, SQLite, PostgreSQL",
    gitLink: "https://github.com/CVamsi27/checkoutguard",
    URL: "",
  },
  {
    title: "RLS Rehearsal",
    description: "Executable PostgreSQL tenant-isolation harness, CLI, and GitHub Action with a control pass that disables RLS to prove the assertion catches leaks",
    tech: "TypeScript, PostgreSQL, Row-Level Security, NestJS, CLI, GitHub Actions, Docker",
    gitLink: "https://github.com/CVamsi27/rls-rehearsal",
    URL: "",
  },
  {
    title: "Retryglass",
    description: "Crash-point sweep for BullMQ workers that distinguishes duplicate vs lost same-job side effects and turns them into reproducible Vitest cases",
    tech: "TypeScript, Node.js, BullMQ, Redis, Vitest, Idempotency",
    gitLink: "https://github.com/CVamsi27/retryglass",
    URL: "",
  },
  {
    title: "Developer Pain Lab",
    description: "Failure-path verification suite uniting Retryglass, Deployproof, Rolloutproof, and Revokeproof around executable failure evidence",
    tech: "TypeScript, PostgreSQL, Node.js, BullMQ, Playwright, Vitest",
    gitLink: "https://github.com/CVamsi27/developer-pain-lab",
    URL: "",
  },
  {
    title: "Senior Full Stack Bible",
    description: "A structured technical study library connecting mechanisms, worked examples, separate revision and practical interview preparation",
    tech: "TypeScript, Python, Jekyll, Cloudflare Pages, Markdown AST, Automated Verification Gates",
    gitLink: "https://github.com/CVamsi27/software-developer-bible",
    URL: "https://study.buildora.work",
  },
  {
    title: "TeamOps",
    description: "Real-time collaboration platform enabling team task management using WebSockets and microservice architecture",
    tech: "Next.js 15, NestJS, TypeScript, PostgreSQL, Prisma ORM",
    gitLink: "https://github.com/CVamsi27/teamops",
    URL: "https://teamops.buildora.work/",
  },
  {
    title: "Super Tic Tac Toe",
    description: "Strategic 9-board Tic Tac Toe with recursive win conditions, Minimax AI, and mobile-optimized touch mechanics",
    tech: "React, Next.js, TypeScript, Tailwind CSS",
    gitLink: "https://github.com/CVamsi27/super-tic-tac-toe",
    URL: "https://super-tic-tac-toe.buildora.work/",
  },
  {
    title: "Digital Library",
    description: "Full-stack bookstore with end-to-end type safety from database to UI — tRPC contracts, Zod validation, and relational queries via Prisma",
    tech: "React, Next.JS, TypeScript, Tailwind, tRPC, Zod, Prisma ORM",
    gitLink: "https://github.com/CVamsi27/digital-library",
    URL: "https://digital-library.buildora.work/",
  },
  {
    title: "Task Manager",
    description: "State-driven Kanban with automated workflow transitions, drag-and-drop mechanics, and full relational persistence via Prisma and PostgreSQL",
    tech: "React, Next.JS, TypeScript, Tailwind, Zod, Prisma ORM",
    gitLink: "https://github.com/CVamsi27/task-manager-1",
    URL: "https://task-manager.buildora.work/",
  },
  {
    title: "Portfolio",
    description: "Editorial engineering portfolio — fluid typography design system, dark/light contrast fidelity, interactive architecture explorers, and technical case studies",
    tech: "React, Next.JS, TypeScript, Tailwind",
    gitLink: "",
    URL: "https://www.buildora.work/",
  },
];

export const FORM_DETAILS: FormDetails[] = [
  {
    name: "name",
    label: "Your Name:",
  },
  {
    name: "email",
    label: "Your Email:",
  },
  {
    name: "message",
    label: "Your Message:",
  },
];

export const PERSONAL_DETAILS: PersonalDetails[] = [
  {
    icon: AtSign,
    value: "cvamsik99@gmail.com",
  },
  {
    icon: MapPin,
    value: "Hyderabad, India · Remote full-stack roles",
  },
  {
    icon: Globe,
    value: "https://www.buildora.work",
  },
];

export const SKILLS: Skills[] = [
  {
    img: html,
    alt: "HTML",
  },
  {
    img: css,
    alt: "CSS",
  },
  {
    img: react,
    alt: "React",
  },
  {
    img: javascript,
    alt: "Javascript",
  },
  {
    img: typescript,
    alt: "Typescript",
  },
  {
    img: git,
    alt: "Git",
  },
  {
    img: nextJS,
    alt: "NextJS",
  },
  {
    img: java,
    alt: "Java",
  },
  {
    img: python,
    alt: "Python",
  },
  {
    img: postgresql,
    alt: "Postgresql",
  },
];

// Multilingual name translations - more maintainable approach
export const NAME_TRANSLATIONS = [
  { vamsi: "Vamsi", krishna: "Krishna", chandaluri: "Chandaluri", language: "English" },
  { vamsi: "వంశీ", krishna: "కృష్ణ", chandaluri: "చందాలూరి", language: "Telugu" },
  { vamsi: "वंशी", krishna: "कृष्ण", chandaluri: "चंडालुरी", language: "Hindi" },
  { vamsi: "வம்சி", krishna: "கிருஷ்ணா", chandaluri: "சண்டாலுரி", language: "Tamil" },
  { vamsi: "ਵੰਸ਼ੀ", krishna: "ਕ੍ਰਿਸ਼ਨਾ", chandaluri: "ਚੰਡਾਲੁਰੀ", language: "Punjabi" },
  { vamsi: "वामसी", krishna: "कृष्ण", chandaluri: "चंडालुरी", language: "Marathi" },
  { vamsi: "વંશી", krishna: "કૃષ્ણ", chandaluri: "ચંડાલુરી", language: "Gujarati" },
  { vamsi: "ವಂಶಿ", krishna: "ಕೃಷ್ಣ", chandaluri: "ಚಂಡಾಲೂರಿ", language: "Kannada" },
  { vamsi: "വംശി", krishna: "കൃഷ്ണ", chandaluri: "ചണ്ഡാലൂരി", language: "Malayalam" },
  { vamsi: "ବଂଶୀ", krishna: "କୃଷ୍ଣ", chandaluri: "ଚାଣ୍ଡାଲୁରୀ", language: "Odia" },
  { vamsi: "বংশী", krishna: "কৃষ্ণ", chandaluri: "চণ্ডালুরী", language: "Bengali" },
  { vamsi: "فامسي", krishna: "كرشنا", chandaluri: "شاندالوري", language: "Arabic" },
  { vamsi: "วามสี", krishna: "กฤษณะ", chandaluri: "ชานดาลูรี", language: "Thai" },
  { vamsi: "វម្សី", krishna: "ក្រឹស្នា", chandaluri: "ចនដាលុរី", language: "Khmer" },
  { vamsi: "ဗမ္ဆီ", krishna: "ကရိစန", chandaluri: "ချန်ဒလူရီ", language: "Burmese" },
  { vamsi: "Вамси", krishna: "Кришна", chandaluri: "Чандалури", language: "Russian" },
  { vamsi: "ቫምሲ", krishna: "ክርሽና", chandaluri: "ቻንዳሉሪ", language: "Amharic" },
  { vamsi: "वम्सी", krishna: "कृष्ण", chandaluri: "चंडालुरी", language: "Nepali" },
  { vamsi: "วำซี", krishna: "ກຣິສ", chandaluri: "ຈານດາລູຣ", language: "Lao" },
  { vamsi: "වංසි", krishna: "ක්‍රිෂ්ණ", chandaluri: "චන්ඩාලුරි", language: "Sinhala" },
  { vamsi: "ヴァムシ", krishna: "クリシュナ", chandaluri: "チャンダルリ", language: "Japanese" },
  { vamsi: "범시", krishna: "크리슈나", chandaluri: "찬달루리", language: "Korean" },
  { vamsi: "瓦姆西", krishna: "克里希纳", chandaluri: "钱达卢里", language: "Chinese (Simplified)" },
  { vamsi: "瓦姆西", krishna: "克里希納", chandaluri: "錢達盧里", language: "Chinese (Traditional)" },
  { vamsi: "ཝམ་སི།", krishna: "ཀེ་རི་སྭྲ་ནི", chandaluri: "ཅན་དཱ་ལུ་རི།", language: "Tibetan" },
  { vamsi: "Вамсі", krishna: "Кришна", chandaluri: "Чандалурі", language: "Ukrainian" },
  { vamsi: "Vamsi", krishna: "Krishna", chandaluri: "Chandaluri", language: "Spanish" },
  { vamsi: "Vamsi", krishna: "Krishna", chandaluri: "Chandaluri", language: "French" },
  { vamsi: "Vamsi", krishna: "Krishna", chandaluri: "Chandaluri", language: "German" },
  { vamsi: "Vamsi", krishna: "Krishna", chandaluri: "Chandaluri", language: "Portuguese" },
  { vamsi: "Vamsi", krishna: "Krishna", chandaluri: "Chandaluri", language: "Italian" },
  { vamsi: "Βάμσι", krishna: "Κρίσνα", chandaluri: "Τσαντάλουρι", language: "Greek" },
  { vamsi: "ვამსი", krishna: "კრიშნა", chandaluri: "ჩანდალური", language: "Georgian" },
  { vamsi: "Վամսի", krishna: "Կրիշնա", chandaluri: "Չանդալուրի", language: "Armenian" },
  { vamsi: "וואמסי", krishna: "קרישנה", chandaluri: "צ'אנדלורי", language: "Hebrew" },
  { vamsi: "وامسی", krishna: "کریشنا", chandaluri: "چاندالوری", language: "Persian" },
  { vamsi: "وامسی", krishna: "کرشنا", chandaluri: "چانڈالوری", language: "Urdu" },
  { vamsi: "Вамси", krishna: "Кришна", chandaluri: "Чандалури", language: "Bulgarian" },
  { vamsi: "Vamsi", krishna: "Krišna", chandaluri: "Čandaluri", language: "Czech" },
  { vamsi: "Vamsi", krishna: "Kryszna", chandaluri: "Czandaluri", language: "Polish" },
];

// Helper functions to extract individual name parts for backward compatibility
export const VAMSI = NAME_TRANSLATIONS.map(({ vamsi, language }) => ({ 
  word: vamsi, 
  language 
}));

export const KRISHNA = NAME_TRANSLATIONS.map(({ krishna, language }) => ({ 
  word: krishna, 
  language 
}));

export const CHANDALURI = NAME_TRANSLATIONS.map(({ chandaluri, language}) => ({ 
  word: chandaluri, 
  language 
}));
