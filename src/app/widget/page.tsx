"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Award,
  Bell,
  BellOff,
  BellRing,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Flame,
  GraduationCap,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MailCheck,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Video,
  X,
  Zap,
} from "lucide-react";
import { VideoRoomModal } from "@/components/cockpit/VideoRoomModal";
import type {
  MeetingChannel,
  WidgetUpcomingMeeting,
} from "@/components/cockpit/types";

const SESSION_STORAGE_KEY = "vaultedu_portal_session_v3";

interface WidgetMessage {
  id: string;
  channel: string;
  direction: "INBOUND" | "OUTBOUND" | "SYSTEM";
  bodyRedacted: string;
  piiRedactedCount: number;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  actor?: { name: string; role: string } | null;
}

interface StoredPortalSession {
  widgetToken: string;
  leadId: string;
  fullName: string;
  phoneMasked: string;
  emailMasked: string | null;
  assignedCounsellorName: string;
  programInterest: string;
  allowLiveEmail: boolean;
  emailDeliveryMode?: string;
  hasStudentAccount?: boolean;
  lastActivity?: string | null;
  isExistingLead?: boolean;
}

interface FloatingAlert {
  id: string;
  kind: "VIDEO_HANDOFF" | "MEETING_SCHEDULED" | "MEETING_REMINDER" | "CHAT_REPLY";
  title: string;
  body: string;
  joinUrl?: string;
  roomId?: string;
}

interface ProgramCardDef {
  name: string;
  badge: string;
  metaLine: string;
  duration: string;
  annualFee: string;
  highlight: string;
  tuitionBreakdown: string[];
  scholarshipNote: string;
  placementStats: string;
  topRecruiters: string;
}

const PROGRAMS: ProgramCardDef[] = [
  {
    name: "B.Tech CSE",
    badge: "Flagship",
    metaLine: "4 Yrs • ₹2.4L/yr • 96% Placement",
    duration: "4 Years (8 Semesters)",
    annualFee: "₹2,40,000 / year",
    highlight: "96% Placement • AI & Cloud Track",
    tuitionBreakdown: [
      "Tuition Fee: ₹1,05,000 / semester",
      "Lab & Cloud Compute Access: ₹15,000 / semester",
      "Hostel & Dining (Optional): ₹96,000 / year (Non-AC) • ₹1,32,000 / year (AC)",
    ],
    scholarshipNote:
      "Up to 50% tuition waiver for 90%+ Class XII PCM or JEE Main 95+ percentile.",
    placementStats: "Median ₹11.4 LPA • Highest ₹48 LPA • 96% Placed (2025 Batch)",
    topRecruiters: "Microsoft, Atlassian, Razorpay, Infosys Digital, TCS Prime",
  },
  {
    name: "MBA Marketing",
    badge: "High ROI",
    metaLine: "2 Yrs • ₹4.8L/yr • Avg ₹14.2 LPA",
    duration: "2 Years (6 Trimesters)",
    annualFee: "₹4,80,000 / year",
    highlight: "Avg ₹14.2 LPA • Live Brand Labs",
    tuitionBreakdown: [
      "Tuition & Case Packs: ₹1,45,000 / trimester",
      "Industry Immersion & Analytics Suite: ₹15,000 / trimester",
      "Residence (Optional): ₹1,20,000 / year (Single/Twin AC)",
    ],
    scholarshipNote:
      "Merit grants up to ₹2.5L for CAT/XAT 85+ percentile or strong work experience.",
    placementStats: "Avg ₹14.2 LPA • Highest ₹29.5 LPA • 100% Summer Internships",
    topRecruiters: "HUL, Swiggy, Deloitte, Zomato, Asian Paints, ICICI",
  },
  {
    name: "BBA Honors",
    badge: "Global",
    metaLine: "3 Yrs • ₹1.8L/yr • Global Immersion",
    duration: "3 Years (6 Semesters)",
    annualFee: "₹1,80,000 / year",
    highlight: "Global Immersion • Startup Studio",
    tuitionBreakdown: [
      "Tuition Fee: ₹80,000 / semester",
      "Leadership & Exchange Prep: ₹10,000 / semester",
      "Hostel & Dining (Optional): ₹92,000 / year",
    ],
    scholarshipNote:
      "25%–40% Early Merit Scholarship for 85%+ Class XII aggregate across streams.",
    placementStats: "Avg ₹6.8 LPA • 28 International Partner Universities",
    topRecruiters: "EY GDS, KPMG, Amazon Ops, Nykaa, HDFC Bank",
  },
  {
    name: "NEET-UG 2027 Foundation",
    badge: "Medical",
    metaLine: "1 Yr • ₹1.2L/yr • Top-500 Mentors",
    duration: "1 Year Intensive",
    annualFee: "₹1,20,000 / year",
    highlight: "Top-500 Mentors • Weekly Mock Tests",
    tuitionBreakdown: [
      "Classroom + Digital Hybrid Coaching: ₹98,000 / year",
      "Test Series & AI Error Analytics: ₹22,000 / year",
      "Guardian Progress Reports: Included (DPDP Rule 10 Verified)",
    ],
    scholarshipNote:
      "Up to 75% Nova National Aptitude Grant based on scholarship diagnostic test.",
    placementStats: "412 Selections in Govt Medical Colleges (Last 3 Cycles)",
    topRecruiters: "AIIMS, MAMC, AFMC, KGMU & State Govt Medical Mentors",
  },
  {
    name: "PGP Data Science",
    badge: "Career",
    metaLine: "11 Mos • ₹3.2L/yr • Live Capstone",
    duration: "11 Months (Hybrid)",
    annualFee: "₹3,20,000 total",
    highlight: "Live Capstone • GenAI & MLOps",
    tuitionBreakdown: [
      "Program Tuition: ₹2,70,000 (0% EMI from ₹14,500/mo)",
      "GPU Sandbox & Capstone Mentorship: ₹50,000",
      "Career Accelerator & Mock Interviews: Included",
    ],
    scholarshipNote:
      "₹40,000 Women-in-Tech & Early Cohort Fee Waiver available till May 15.",
    placementStats: "Avg Hike 68% • Avg ₹15.8 LPA • 180+ Hiring Partners",
    topRecruiters: "Fractal, Mu Sigma, Tiger Analytics, PhonePe, Flipkart",
  },
];

const DROPDOWN_PROGRAMS = [
  ...PROGRAMS.map((p) => p.name),
  "MBA Finance",
];

interface ActivityChipDef {
  event: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  summary: string;
  bullets: string[];
}

const ACTIVITY_CHIPS: ActivityChipDef[] = [
  {
    event: "Check Merit Scholarship Eligibility",
    label: "Check Merit Scholarship Eligibility",
    icon: Award,
    title: "2026–27 Merit Scholarship Slabs",
    summary:
      "Scholarships are automatically applied to Semester 1 tuition after document verification.",
    bullets: [
      "95%+ Aggregate / 95+ Percentile: 50% Tuition Waiver",
      "90%–94.9% Aggregate / 85+ Percentile: 35% Tuition Waiver",
      "85%–89.9% Aggregate / Sports & Defence Quota: 20% Tuition Waiver",
    ],
  },
  {
    event: "Explore Hostel & Campus Life",
    label: "Explore Hostel & Campus Life",
    icon: Building2,
    title: "Nova Residential Campus Overview",
    summary:
      "42-acre smart campus with 24×7 Wi-Fi, biometric security, innovation makerspace, and sports complex.",
    bullets: [
      "Twin AC Rooms: ₹1.32L/yr (meals + laundry included)",
      "Twin Non-AC Rooms: ₹96k/yr with common study lounges",
      "45+ student clubs, incubation centre & hospital tie-up",
    ],
  },
  {
    event: "Request Live Video Campus Tour",
    label: "Request Live Video Campus Tour",
    icon: Video,
    title: "Live 1-on-1 Video Campus Tour",
    summary:
      "Your counsellor has received this priority request and can start an encrypted Jitsi video room directly in the chat panel.",
    bullets: [
      "Walk through CSE AI Labs, Design Studios & Hostels live",
      "Ask fee, EMI & placement questions directly to Admissions",
      "Zero Zoom downloads — opens directly inside this portal",
    ],
  },
];

function formatIst(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}

function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}

function playNotificationChime() {
  try {
    if (typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(523.25, now); // C5
    gain1.gain.setValueAtTime(0.001, now);
    gain1.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.24);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(659.25, now + 0.13); // E5
    gain2.gain.setValueAtTime(0.001, now + 0.13);
    gain2.gain.exponentialRampToValueAtTime(0.09, now + 0.16);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.13);
    osc2.stop(now + 0.45);

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Autoplay or audio hardware errors are safely ignored
  }
}

function renderWidgetBody(text: string) {
  const parts = text.split(
    /(\[REDACTED-PHONE\]|\[REDACTED-EMAIL\]|\[REDACTED-AADHAAR\])/g
  );
  return parts.map((part, idx) => {
    if (
      part === "[REDACTED-PHONE]" ||
      part === "[REDACTED-EMAIL]" ||
      part === "[REDACTED-AADHAAR]"
    ) {
      return (
        <span
          key={idx}
          className="inline-flex items-center gap-1 mx-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300 font-mono text-[10px] font-semibold"
        >
          <ShieldAlert className="w-3 h-3" />
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function channelBadgeStyle(ch: MeetingChannel): {
  cls: string;
  label: string;
} {
  if (ch === "VIDEO") {
    return {
      cls: "bg-indigo-100 text-indigo-800 border-indigo-200",
      label: "VIDEO",
    };
  }
  if (ch === "CALL") {
    return {
      cls: "bg-emerald-100 text-emerald-800 border-emerald-200",
      label: "CALL",
    };
  }
  return {
    cls: "bg-amber-100 text-amber-800 border-amber-200",
    label: "WALK-IN",
  };
}

export default function PublicWidgetPage() {
  // Intake / Auth tabs
  const [authTab, setAuthTab] = useState<"signup" | "login">("signup");

  // Sign-up form state
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("21");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [programInterest, setProgramInterest] = useState(PROGRAMS[0].name);
  const [initialMessage, setInitialMessage] = useState(
    "Hi, I would like to know about fees, scholarships, and upcoming counselling slots."
  );
  const [consentGranted, setConsentGranted] = useState(true);
  const [pendingActivity, setPendingActivity] = useState<string | null>(null);
  const [quickFillEmailHint, setQuickFillEmailHint] = useState(false);

  // Returning student login state
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [starting, setStarting] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Authenticated portal session
  const [session, setSession] = useState<StoredPortalSession | null>(null);
  const [messages, setMessages] = useState<WidgetMessage[]>([]);
  const [upcomingMeetings, setUpcomingMeetings] = useState<
    WidgetUpcomingMeeting[]
  >([]);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  // Program drawers & activity info cards
  const [expandedBrochure, setExpandedBrochure] = useState<string | null>(null);
  const [activeInfoChip, setActiveInfoChip] = useState<string | null>(null);
  const [activityBusy, setActivityBusy] = useState<string | null>(null);
  const [activityBanner, setActivityBanner] = useState<string | null>(null);

  // Notification & OS Pop-Up engine
  const [notifPermission, setNotifPermission] = useState<
    "default" | "granted" | "denied" | "unsupported"
  >("default");
  const [floatingAlerts, setFloatingAlerts] = useState<FloatingAlert[]>([]);

  const [videoModal, setVideoModal] = useState<{
    open: boolean;
    joinUrl: string;
    roomId: string;
  }>({ open: false, joinUrl: "", roomId: "" });

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const quickFillCountRef = useRef(0);
  const intakeSectionRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const seenOutboundIdsRef = useRef<Set<string>>(new Set());
  const hasInitializedSeenRef = useRef(false);
  const sessionRef = useRef<StoredPortalSession | null>(null);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const dismissFloatingAlert = useCallback((id: string) => {
    setFloatingAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const pushFloatingAlert = useCallback(
    (alert: Omit<FloatingAlert, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setFloatingAlerts((prev) => [...prev.slice(-2), { ...alert, id }]);
      setTimeout(() => {
        dismissFloatingAlert(id);
      }, 9000);
    },
    [dismissFloatingAlert]
  );

  // Check browser Notification permission
  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifPermission("unsupported");
      return;
    }
    setNotifPermission(Notification.permission);
  }, []);

  const persistSession = useCallback((next: StoredPortalSession | null) => {
    setSession(next);
    try {
      if (next) {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
      } else {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, []);

  const seedSeenOutbound = useCallback((list: WidgetMessage[]) => {
    const nextSet = new Set<string>();
    for (const m of list) {
      if (m.direction === "OUTBOUND") {
        nextSet.add(m.id);
      }
    }
    seenOutboundIdsRef.current = nextSet;
    hasInitializedSeenRef.current = true;
  }, []);

  // Hydrate persisted student session on reload
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredPortalSession;
      if (parsed && typeof parsed.widgetToken === "string" && parsed.widgetToken) {
        hasInitializedSeenRef.current = false;
        seenOutboundIdsRef.current = new Set();
        setSession(parsed);
        setProgramInterest(parsed.programInterest || PROGRAMS[0].name);
      }
    } catch {
      // Ignore corrupted session
    }
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const sendPresencePing = useCallback(
    async (token: string, offline: boolean, keepalive = false) => {
      try {
        await fetch("/api/public/widget/ping", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-widget-token": token,
          },
          body: JSON.stringify(offline ? { offline: true } : {}),
          keepalive,
        });
      } catch {
        // Ignore transient ping errors
      }
    },
    []
  );

  // Presence Heartbeat (every 10s while visible + offline ping on unload)
  useEffect(() => {
    const token = session?.widgetToken;
    if (!token) return;

    if (document.visibilityState === "visible") {
      void sendPresencePing(token, false);
    }

    const pingInterval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void sendPresencePing(token, false);
      }
    }, 10_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void sendPresencePing(token, false);
      }
    };

    const handleUnload = () => {
      void sendPresencePing(token, true, true);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handleUnload);
    window.addEventListener("beforeunload", handleUnload);

    return () => {
      clearInterval(pingInterval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handleUnload);
      window.removeEventListener("beforeunload", handleUnload);
    };
  }, [session?.widgetToken, sendPresencePing]);

  const notifyNewOutbound = useCallback(
    (msg: WidgetMessage, counsellorName: string) => {
      const meta = (msg.metadata ?? {}) as Record<string, unknown>;
      const type = typeof meta.type === "string" ? meta.type : "";
      const joinUrl =
        typeof meta.joinUrl === "string" && meta.joinUrl.length > 0
          ? meta.joinUrl
          : undefined;
      const roomId =
        typeof meta.videoRoomId === "string"
          ? meta.videoRoomId
          : "vaultedu-live-room";
      const meetingTitle =
        typeof meta.title === "string" ? meta.title : "Counselling Session";
      const scheduledAt =
        typeof meta.scheduledAt === "string" ? meta.scheduledAt : null;
      const istStr = scheduledAt ? formatIst(scheduledAt) : "Check your portal";

      let alertKind: FloatingAlert["kind"] = "CHAT_REPLY";
      let title = `New Message from ${counsellorName}`;
      let body =
        msg.bodyRedacted.length > 120
          ? `${msg.bodyRedacted.slice(0, 117)}...`
          : msg.bodyRedacted;

      if (type === "VIDEO_HANDOFF" && joinUrl) {
        alertKind = "VIDEO_HANDOFF";
        title = "Incoming Video Counselling Call — VaultEdu";
        body =
          "Your counsellor started a live Video Room. Click to join now!";
      } else if (type === "MEETING_SCHEDULED") {
        alertKind = "MEETING_SCHEDULED";
        title = "Counselling Session Scheduled";
        body = `${meetingTitle} • ${istStr} IST`;
      } else if (type === "MEETING_REMINDER") {
        alertKind = "MEETING_REMINDER";
        title = "Counselling Session Reminder";
        body = `${meetingTitle} • ${istStr} IST`;
      }

      playNotificationChime();
      pushFloatingAlert({
        kind: alertKind,
        title,
        body,
        joinUrl,
        roomId,
      });

      if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        try {
          const osNotif = new Notification(title, {
            body,
            tag: `vaultedu-${msg.id}`,
          });
          osNotif.onclick = () => {
            window.focus();
            if (joinUrl) {
              setVideoModal({ open: true, joinUrl, roomId });
            }
            osNotif.close();
          };
        } catch {
          // Some browsers block Notification constructor in restricted contexts
        }
      }
    },
    [pushFloatingAlert]
  );

  // Live 2.5s Polling for messages + upcoming meetings + pop-up detection
  useEffect(() => {
    const token = session?.widgetToken;
    if (!token) return;
    let cancelled = false;

    const pollMessages = async () => {
      try {
        const res = await fetch("/api/public/widget/messages", {
          headers: { "x-widget-token": token },
          cache: "no-store",
        });
        if (cancelled) return;
        if (res.status === 401) {
          persistSession(null);
          setMessages([]);
          setUpcomingMeetings([]);
          hasInitializedSeenRef.current = false;
          seenOutboundIdsRef.current = new Set();
          setError("Your portal session expired. Please sign in again.");
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        const incomingMessages: WidgetMessage[] = Array.isArray(data.messages)
          ? data.messages
          : [];
        const incomingMeetings: WidgetUpcomingMeeting[] = Array.isArray(
          data.upcomingMeetings
        )
          ? data.upcomingMeetings
          : [];

        setMessages(incomingMessages);
        setUpcomingMeetings(incomingMeetings);

        if (!hasInitializedSeenRef.current) {
          seedSeenOutbound(incomingMessages);
          return;
        }

        const counsellorName =
          sessionRef.current?.assignedCounsellorName ?? "Admissions Counsellor";
        for (const msg of incomingMessages) {
          if (
            msg.direction === "OUTBOUND" &&
            !seenOutboundIdsRef.current.has(msg.id)
          ) {
            seenOutboundIdsRef.current.add(msg.id);
            notifyNewOutbound(msg, counsellorName);
          }
        }
      } catch {
        // Ignore transient poll errors
      }
    };

    void pollMessages();
    const timer = setInterval(() => {
      void pollMessages();
    }, 2500);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [session?.widgetToken, notifyNewOutbound, persistSession, seedSeenOutbound]);

  async function handleRequestNotificationPermission() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifPermission("unsupported");
      return;
    }
    if (Notification.permission === "granted") {
      setNotifPermission("granted");
      pushFloatingAlert({
        kind: "CHAT_REPLY",
        title: "Desktop Pop-Up Alerts Active",
        body: "You will get instant OS alerts for counsellor replies, video calls, and meeting reminders.",
      });
      return;
    }
    if (Notification.permission === "denied") {
      setNotifPermission("denied");
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
      if (result === "granted") {
        playNotificationChime();
        new Notification("VaultEdu Alerts Enabled", {
          body: "You'll receive live notifications when your counsellor replies or starts a video room.",
        });
      }
    } catch {
      // Ignore permission dialog errors
    }
  }

  function focusIntakeWithActivity(program: string, activity: string) {
    setAuthTab("signup");
    setProgramInterest(program);
    setPendingActivity(activity);
    setActivityBanner(
      `Quick sign-up below to complete: "${activity}" & connect live with your counsellor.`
    );
    intakeSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
    setTimeout(() => {
      nameInputRef.current?.focus();
    }, 280);
  }

  function handleQuickFillDemoStudent() {
    quickFillCountRef.current += 1;
    const suffix =
      quickFillCountRef.current === 1
        ? ""
        : ` ${Math.floor(10 + Math.random() * 90)}`;
    const randomTail = String(Math.floor(10000 + Math.random() * 90000));
    const selectedProgram = programInterest || PROGRAMS[0].name;

    setFullName(`Aarav Demo${suffix}`);
    setAge("21");
    setPhone(`98765${randomTail}`);
    setPassword("Student@2026");
    setProgramInterest(selectedProgram);
    setInitialMessage(
      `Hi, please share the ${selectedProgram} scholarship slabs and hostel fees.`
    );
    setConsentGranted(true);
    setError(null);
    setQuickFillEmailHint(true);

    setTimeout(() => {
      emailInputRef.current?.focus();
    }, 40);
  }

  async function fireStudentActivity(
    activityEvent: string,
    opts?: { expandBrochureFor?: string; infoChipEvent?: string }
  ) {
    if (!session) return;
    setActivityBusy(activityEvent);
    try {
      const res = await fetch("/api/public/widget/activity", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-widget-token": session.widgetToken,
        },
        body: JSON.stringify({
          activityEvent,
          logToTimeline: true,
        }),
      });
      if (res.ok) {
        const updated: StoredPortalSession = {
          ...session,
          lastActivity: activityEvent,
        };
        persistSession(updated);
        if (opts?.expandBrochureFor) {
          setExpandedBrochure(opts.expandBrochureFor);
        }
        if (opts?.infoChipEvent) {
          setActiveInfoChip(opts.infoChipEvent);
        }
        setActivityBanner(
          `Shared live with ${session.assignedCounsellorName}: "${activityEvent}"`
        );
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setActivityBusy(null);
    }
  }

  function handleBrochureClick(programName: string) {
    const eventText = `Downloaded ${programName} Fee Brochure`;
    if (!session) {
      setExpandedBrochure(programName);
      focusIntakeWithActivity(programName, eventText);
      return;
    }
    void fireStudentActivity(eventText, { expandBrochureFor: programName });
  }

  function handlePriorityEnquiryClick(programName: string) {
    const eventText = `Raised Priority Admissions Enquiry for ${programName}`;
    if (!session) {
      focusIntakeWithActivity(programName, eventText);
      return;
    }
    void fireStudentActivity(eventText);
  }

  function handleActivityChipClick(chip: ActivityChipDef) {
    if (!session) {
      setActiveInfoChip(chip.event);
      focusIntakeWithActivity(programInterest, chip.event);
      return;
    }
    void fireStudentActivity(chip.event, { infoChipEvent: chip.event });
  }

  async function handleStartChat(e: React.FormEvent) {
    e.preventDefault();
    setStarting(true);
    setError(null);

    try {
      const payload = {
        fullName: fullName.trim(),
        age: Number(age) || 20,
        phone: phone.trim(),
        email: email.trim() || undefined,
        password: password.trim().length > 0 ? password.trim() : undefined,
        activityEvent: pendingActivity ?? undefined,
        programInterest,
        initialMessage: initialMessage.trim() || undefined,
        consentGranted,
      };

      const res = await fetch("/api/public/widget/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message ?? "Could not start admissions session.");
        return;
      }

      const initialMsgs: WidgetMessage[] = Array.isArray(data.messages)
        ? data.messages
        : [];
      seedSeenOutbound(initialMsgs);

      const newSession: StoredPortalSession = {
        widgetToken: data.widgetToken,
        leadId: data.leadId,
        fullName: data.fullName,
        phoneMasked: data.phoneMasked,
        emailMasked: data.emailMasked ?? null,
        assignedCounsellorName: data.assignedCounsellorName,
        programInterest: data.programInterest ?? programInterest,
        allowLiveEmail: Boolean(data.allowLiveEmail),
        emailDeliveryMode: data.emailDeliveryMode,
        hasStudentAccount: Boolean(data.hasStudentAccount),
        lastActivity: data.lastActivity ?? pendingActivity,
        isExistingLead: Boolean(data.isExistingLead),
      };

      persistSession(newSession);
      setMessages(initialMsgs);
      setUpcomingMeetings(
        Array.isArray(data.upcomingMeetings) ? data.upcomingMeetings : []
      );
      if (pendingActivity) {
        setActivityBanner(
          `Connected live with ${newSession.assignedCounsellorName} — "${pendingActivity}" flagged!`
        );
      }
      setPendingActivity(null);
      setQuickFillEmailHint(false);
      setPassword("");
    } catch {
      setError("Network error while starting admissions portal session.");
    } finally {
      setStarting(false);
    }
  }

  async function handleReturningLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoggingIn(true);
    setError(null);

    try {
      const res = await fetch("/api/public/widget/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: loginIdentifier.trim(),
          password: loginPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message ?? "Invalid email/mobile or password.");
        return;
      }

      const restoredMsgs: WidgetMessage[] = Array.isArray(data.messages)
        ? data.messages
        : [];
      seedSeenOutbound(restoredMsgs);

      const restoredSession: StoredPortalSession = {
        widgetToken: data.widgetToken,
        leadId: data.leadId,
        fullName: data.fullName,
        phoneMasked: data.phoneMasked,
        emailMasked: data.emailMasked ?? null,
        assignedCounsellorName: data.assignedCounsellorName,
        programInterest: data.programInterest ?? programInterest,
        allowLiveEmail: Boolean(data.allowLiveEmail),
        hasStudentAccount: true,
        lastActivity: "Returned to Admissions Portal (Authenticated Login)",
        isExistingLead: true,
      };

      persistSession(restoredSession);
      setMessages(restoredMsgs);
      setUpcomingMeetings(
        Array.isArray(data.upcomingMeetings) ? data.upcomingMeetings : []
      );
      setLoginPassword("");
      setActivityBanner(
        `Welcome back, ${restoredSession.fullName}! You're live with ${restoredSession.assignedCounsellorName}.`
      );
    } catch {
      setError("Network error while signing into student portal.");
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!session || !replyText.trim()) return;
    setSendingReply(true);
    try {
      const res = await fetch("/api/public/widget/message", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-widget-token": session.widgetToken,
        },
        body: JSON.stringify({ body: replyText.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === data.message.id)
            ? prev
            : [...prev, data.message]
        );
        setReplyText("");
      }
    } finally {
      setSendingReply(false);
    }
  }

  async function handleSignOut() {
    if (session?.widgetToken) {
      await sendPresencePing(session.widgetToken, true);
    }
    persistSession(null);
    setMessages([]);
    setUpcomingMeetings([]);
    setReplyText("");
    setError(null);
    setPendingActivity(null);
    setQuickFillEmailHint(false);
    setActivityBanner(null);
    hasInitializedSeenRef.current = false;
    seenOutboundIdsRef.current = new Set();
  }

  const activeChipObj = ACTIVITY_CHIPS.find((c) => c.event === activeInfoChip);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Floating Top-Right Notification Toasts */}
      {floatingAlerts.length > 0 && (
        <div className="fixed top-20 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)]">
          {floatingAlerts.map((alert) => {
            const isVideo = alert.kind === "VIDEO_HANDOFF";
            const isMeeting =
              alert.kind === "MEETING_SCHEDULED" ||
              alert.kind === "MEETING_REMINDER";
            return (
              <div
                key={alert.id}
                className={`rounded-2xl border-2 p-4 shadow-2xl transition-all ${
                  isVideo
                    ? "border-rose-400 bg-rose-50 text-rose-950"
                    : isMeeting
                      ? "border-indigo-400 bg-indigo-50 text-indigo-950"
                      : "border-emerald-400 bg-white text-slate-900"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={`p-1.5 rounded-lg shrink-0 ${
                        isVideo
                          ? "bg-rose-600 text-white"
                          : isMeeting
                            ? "bg-indigo-600 text-white"
                            : "bg-emerald-600 text-white"
                      }`}
                    >
                      {isVideo ? (
                        <Video className="w-4 h-4" />
                      ) : isMeeting ? (
                        <CalendarClock className="w-4 h-4" />
                      ) : (
                        <BellRing className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold leading-snug">
                        {alert.title}
                      </p>
                      <p className="text-[11px] opacity-85 mt-0.5 leading-relaxed">
                        {alert.body}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => dismissFloatingAlert(alert.id)}
                    className="p-0.5 rounded opacity-60 hover:opacity-100 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {alert.joinUrl && (
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setVideoModal({
                          open: true,
                          joinUrl: alert.joinUrl!,
                          roomId: alert.roomId ?? "vaultedu-live-room",
                        });
                        dismissFloatingAlert(alert.id);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-3 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      <Video className="w-3.5 h-3.5" />
                      Join Video Now
                    </button>
                    <a
                      href={alert.joinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-700"
                    >
                      ↗
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Top Portal Header Bar */}
      <header className="sticky top-0 z-30 bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-950 text-white border-b border-slate-800 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-600 flex items-center justify-center shadow-lg shrink-0">
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold tracking-tight truncate">
                Nova Institute of Technology &amp; Management
              </h1>
              <p className="text-[11px] text-cyan-200/90 flex items-center gap-1.5 flex-wrap">
                <span>Admissions 2026–27 Open</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                  <ShieldCheck className="w-3 h-3" />
                  Powered by VaultEdu Zero-Trust
                </span>
              </p>
            </div>
          </div>

          {session ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 px-3 py-1 text-[11px] font-semibold text-emerald-200">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Online • Assigned Counsellor:{" "}
                <strong className="text-white">
                  {session.assignedCounsellorName}
                </strong>
              </span>

              {notifPermission !== "unsupported" && (
                <button
                  type="button"
                  onClick={() => void handleRequestNotificationPermission()}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                    notifPermission === "granted"
                      ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/25"
                      : notifPermission === "denied"
                        ? "bg-slate-800 border-slate-600 text-slate-300"
                        : "bg-amber-500/20 border-amber-400/60 text-amber-200 hover:bg-amber-500/30"
                  }`}
                >
                  {notifPermission === "granted" ? (
                    <BellRing className="w-3.5 h-3.5" />
                  ) : notifPermission === "denied" ? (
                    <BellOff className="w-3.5 h-3.5" />
                  ) : (
                    <Bell className="w-3.5 h-3.5" />
                  )}
                  {notifPermission === "granted"
                    ? "Pop-Up Alerts Active"
                    : notifPermission === "denied"
                      ? "Alerts Blocked in Browser"
                      : "Enable Pop-Up Alerts"}
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/90 hover:bg-slate-700 px-3 py-1 text-[11px] font-semibold text-slate-200 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out / New Student
              </button>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2 text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/15 px-2.5 py-1">
                <Lock className="w-3 h-3 text-emerald-400" />
                AES-256-GCM Masked Privacy
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Live Status / Activity Banner */}
      {activityBanner && (
        <div className="bg-emerald-50 border-b border-emerald-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-2 text-xs text-emerald-900 font-medium">
            <span className="inline-flex items-center gap-2">
              <Zap className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              {activityBanner}
            </span>
            <button
              type="button"
              onClick={() => setActivityBanner(null)}
              className="text-emerald-700 hover:text-emerald-950 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main 2-Column Portal Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN — Program Explorer, Activity Chips & Scheduled Sessions */}
        <div className="lg:col-span-7 space-y-6">
          {/* Student's Upcoming Scheduled Sessions (shown whenever upcomingMeetings.length > 0) */}
          {session && upcomingMeetings.length > 0 && (
            <section className="rounded-2xl border-2 border-indigo-200 bg-white shadow-sm overflow-hidden">
              <div className="bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3 flex items-center justify-between text-white">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4" />
                  <h2 className="text-sm font-bold">
                    My Scheduled Counselling Sessions ({upcomingMeetings.length})
                  </h2>
                </div>
                <span className="text-[11px] text-indigo-100 font-mono">
                  IST (Asia/Kolkata)
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {upcomingMeetings.map((mtg) => {
                  const chStyle = channelBadgeStyle(mtg.channel);
                  return (
                    <div
                      key={mtg.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${chStyle.cls}`}
                          >
                            {chStyle.label}
                          </span>
                          <span className="text-xs font-bold text-slate-900">
                            {mtg.title}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                              mtg.status === "COMPLETED"
                                ? "bg-slate-100 text-slate-600"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            }`}
                          >
                            {mtg.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-semibold text-indigo-700">
                            {formatIst(mtg.scheduledAt)} IST
                          </span>
                          <span>•</span>
                          <span>{mtg.durationMins} mins</span>
                          <span>•</span>
                          <span>
                            with{" "}
                            {mtg.counsellor?.name ??
                              session.assignedCounsellorName}
                          </span>
                        </p>
                        {mtg.location && (
                          <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {mtg.location}
                          </p>
                        )}
                      </div>

                      {mtg.joinUrl && mtg.status !== "COMPLETED" && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setVideoModal({
                                open: true,
                                joinUrl: mtg.joinUrl!,
                                roomId: `session-${mtg.id.slice(-6)}`,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                          >
                            <Video className="w-3.5 h-3.5" />
                            Join Live Video Room ↗
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Hero Intro */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                <Sparkles className="w-3 h-3" />
                Live Interactive Prospectus • Phase-1 Merit Window
              </div>
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                Explore Programs, Fees &amp; Scholarships
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed max-w-xl">
                Download fee brochures or raise a priority enquiry to connect
                instantly with a dedicated admissions counsellor — your real
                phone &amp; email stay AES-256-GCM masked to staff.
              </p>
            </div>
          </div>

          {/* 5 Interactive Program Cards */}
          <section className="space-y-3">
            {PROGRAMS.map((prog) => {
              const isExpanded = expandedBrochure === prog.name;
              const brochureEvent = `Downloaded ${prog.name} Fee Brochure`;
              const enquiryEvent = `Raised Priority Admissions Enquiry for ${prog.name}`;
              return (
                <article
                  key={prog.name}
                  className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden hover:border-indigo-300 transition-colors"
                >
                  <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-slate-900">
                          {prog.name}
                        </h3>
                        <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-bold text-indigo-700 uppercase tracking-wide">
                          {prog.badge}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-700">
                        {prog.metaLine}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {prog.duration} • {prog.highlight}
                      </p>
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={activityBusy === brochureEvent}
                        onClick={() => handleBrochureClick(prog.name)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {activityBusy === brochureEvent ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                        ) : (
                          <Download className="w-3.5 h-3.5 text-indigo-600" />
                        )}
                        Download Fee Brochure
                      </button>

                      <button
                        type="button"
                        disabled={activityBusy === enquiryEvent}
                        onClick={() => handlePriorityEnquiryClick(prog.name)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3 py-2 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {activityBusy === enquiryEvent ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Flame className="w-3.5 h-3.5 text-amber-300" />
                        )}
                        Raise Priority Enquiry
                      </button>
                    </div>
                  </div>

                  {/* Inline Fee Breakdown & Placement Preview Drawer */}
                  {isExpanded && (
                    <div className="border-t border-indigo-100 bg-gradient-to-br from-indigo-50/60 via-white to-emerald-50/40 px-4 sm:px-5 py-4 space-y-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-indigo-900">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          {prog.name} — Fee Breakdown &amp; Placement Preview
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpandedBrochure(null)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          Hide
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-1.5">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Fee Schedule ({prog.annualFee})
                          </p>
                          <ul className="space-y-1 text-slate-700 leading-relaxed">
                            {prog.tuitionBreakdown.map((line) => (
                              <li key={line}>• {line}</li>
                            ))}
                          </ul>
                        </div>

                        <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-1.5">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Scholarships &amp; Outcomes
                          </p>
                          <p className="text-emerald-800 font-medium leading-relaxed">
                            {prog.scholarshipNote}
                          </p>
                          <p className="text-slate-800 font-semibold pt-1">
                            {prog.placementStats}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Top Recruiters: {prog.topRecruiters}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {!isExpanded && session && (
                    <div className="border-t border-slate-100 px-4 sm:px-5 py-1.5 bg-slate-50/70 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setExpandedBrochure(prog.name)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-800 cursor-pointer"
                      >
                        View Fee Drawer
                        <ChevronDown className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </section>

          {/* 3 High-Intent Student Activity Chips */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-500" />
                High-Intent Quick Actions
              </h3>
              <span className="text-[11px] text-slate-500">
                {session
                  ? "Signals live intent to your counsellor"
                  : "Sign in to notify a counsellor live"}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {ACTIVITY_CHIPS.map((chip) => {
                const Icon = chip.icon;
                const active = activeInfoChip === chip.event;
                return (
                  <button
                    key={chip.event}
                    type="button"
                    disabled={activityBusy === chip.event}
                    onClick={() => handleActivityChipClick(chip)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer disabled:opacity-60 ${
                      active
                        ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                        : "bg-slate-50 hover:bg-indigo-50 text-slate-800 border-slate-200 hover:border-indigo-300"
                    }`}
                  >
                    {activityBusy === chip.event ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Icon className="w-3.5 h-3.5 text-indigo-500" />
                    )}
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {activeChipObj && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-indigo-950">
                      {activeChipObj.title}
                    </h4>
                    <p className="text-indigo-800/90 mt-0.5 leading-relaxed">
                      {activeChipObj.summary}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveInfoChip(null)}
                    className="p-0.5 text-indigo-500 hover:text-indigo-900 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <ul className="space-y-1 text-slate-700 pt-1">
                  {activeChipObj.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN — Docked Live Counsellor Chat & Intake/Login Card */}
        <div
          ref={intakeSectionRef}
          className="lg:col-span-5 lg:sticky lg:top-24"
        >
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden flex flex-col min-h-[600px] lg:h-[calc(100vh-8rem)] max-h-[780px]">
            {/* Docked Card Header */}
            <div className="bg-slate-950 text-white px-5 py-3.5 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-cyan-500/20 text-cyan-300 shrink-0">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold truncate">
                    {session
                      ? `Live Chat • ${session.assignedCounsellorName}`
                      : "Live Admissions Desk"}
                  </h2>
                  <p className="text-[11px] text-slate-400 truncate">
                    {session
                      ? `${session.fullName} • ${session.phoneMasked}${session.emailMasked ? ` • ${session.emailMasked}` : ""}`
                      : "DPDP-2027-v1.0 Encrypted Student Intake"}
                  </p>
                </div>
              </div>

              {session && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-mono text-emerald-300 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  2.5s Live
                </span>
              )}
            </div>

            {!session ? (
              <div className="flex-1 flex flex-col min-h-0">
                {/* 2-Tab Switcher: New Enquiry / Sign Up | Returning Student Login */}
                <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 p-1.5 gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab("signup");
                      setError(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors cursor-pointer ${
                      authTab === "signup"
                        ? "bg-white text-indigo-700 shadow-xs border border-slate-200"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    New Enquiry / Sign Up
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab("login");
                      setError(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors cursor-pointer ${
                      authTab === "login"
                        ? "bg-white text-indigo-700 shadow-xs border border-slate-200"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Returning Student Login
                  </button>
                </div>

                {authTab === "signup" ? (
                  <form
                    onSubmit={handleStartChat}
                    className="flex-1 overflow-y-auto p-5 space-y-3 text-xs"
                  >
                    {error && (
                      <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">
                        {error}
                      </div>
                    )}

                    {pendingActivity && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 flex items-start justify-between gap-2 text-amber-900">
                        <span className="font-medium leading-snug">
                          ⚡ Queued Action: <strong>{pendingActivity}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setPendingActivity(null)}
                          className="text-amber-700 hover:text-amber-950 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">
                          Full Name
                        </label>
                        <input
                          ref={nameInputRef}
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="e.g. Riya Sharma"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Age
                        </label>
                        <input
                          type="number"
                          min={14}
                          max={80}
                          required
                          value={age}
                          onChange={(e) => setAge(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        10-Digit Mobile Number
                      </label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="98XXXXXXXX"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Real Email{" "}
                        <span className="font-normal text-slate-500">
                          (Optional — receive real email replies &amp; .ics
                          calendar invites)
                        </span>
                      </label>
                      <input
                        ref={emailInputRef}
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="student@gmail.com"
                        className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none transition-all ${
                          quickFillEmailHint
                            ? "border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-200 focus:border-emerald-600"
                            : "border-slate-300 focus:border-indigo-500"
                        }`}
                      />
                      {quickFillEmailHint && (
                        <p className="mt-1 text-[11px] font-medium text-emerald-700">
                          Optional: enter your own Gmail to test live email +
                          .ics calendar invite!
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Portal Password{" "}
                        <span className="font-normal text-slate-500">
                          (Optional — set password to log back in anytime)
                        </span>
                      </label>
                      <input
                        type="password"
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 6 characters (optional)"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Program Interest
                      </label>
                      <select
                        value={programInterest}
                        onChange={(e) => setProgramInterest(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-indigo-500 focus:outline-none"
                      >
                        {DROPDOWN_PROGRAMS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                        <label className="font-semibold text-slate-700">
                          Your Message{" "}
                          <span className="font-normal text-slate-500">
                            (Optional)
                          </span>
                        </label>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleQuickFillDemoStudent}
                            className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3" />
                            Quick-Fill Demo Student
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setInitialMessage(
                                "Hi, please call me on 9876543210, email me at demo.student@gmail.com, my Aadhaar is 1234 5678 9012 for scholarship check!"
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700 cursor-pointer"
                          >
                            <ShieldAlert className="w-3 h-3" />
                            Fill PII Redaction Test Message
                          </button>
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        value={initialMessage}
                        onChange={(e) => setInitialMessage(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <label className="flex items-start gap-2 text-slate-600 cursor-pointer pt-0.5">
                      <input
                        type="checkbox"
                        required
                        checked={consentGranted}
                        onChange={(e) => setConsentGranted(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span className="leading-snug">
                        I consent to VaultEdu processing my admissions query
                        under DPDP Act 2027 (raw phone &amp; email stay masked
                        to staff).
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={starting}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-60 cursor-pointer"
                    >
                      {starting && <Loader2 className="w-4 h-4 animate-spin" />}
                      Connect Live with Admissions Counsellor
                    </button>
                  </form>
                ) : (
                  <form
                    onSubmit={handleReturningLogin}
                    className="flex-1 overflow-y-auto p-5 space-y-4 text-xs"
                  >
                    <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3.5 text-indigo-900 space-y-1">
                      <p className="font-bold">Welcome Back!</p>
                      <p className="text-[11px] leading-relaxed text-indigo-800">
                        Sign in with your registered email or 10-digit mobile
                        and password to restore your full chat history, upcoming
                        sessions, and go live as a Warm Lead.
                      </p>
                    </div>

                    {error && (
                      <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">
                        {error}
                      </div>
                    )}

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Registered Email or 10-Digit Mobile
                      </label>
                      <input
                        type="text"
                        required
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        placeholder="e.g. student@gmail.com or 98XXXXXXXX"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Password
                      </label>
                      <input
                        type="password"
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your portal password"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loggingIn}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-indigo-700 py-2.5 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
                    >
                      {loggingIn && (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      )}
                      Sign In &amp; Resume Live Chat
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <>
                {/* Live Session Info Pills */}
                <div className="px-4 py-2 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center gap-1.5 shrink-0">
                  {session.emailDeliveryMode === "LIVE_SMTP_GMAIL" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 text-[10px] font-bold text-emerald-900">
                      <MailCheck className="w-3 h-3" />
                      Real confirmation email sent to your inbox (address stays
                      masked to staff)
                    </span>
                  )}
                  {session.allowLiveEmail &&
                    session.emailDeliveryMode !== "LIVE_SMTP_GMAIL" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-800">
                        <MailCheck className="w-3 h-3" />
                        Email &amp; .ics Invites Enabled (Masked)
                      </span>
                    )}
                  {session.lastActivity && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-medium text-amber-900 max-w-full truncate">
                      <Zap className="w-3 h-3 shrink-0 text-amber-600" />
                      <span className="truncate">{session.lastActivity}</span>
                    </span>
                  )}
                </div>

                {/* Live Chat Feed */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
                  {session.isExistingLead && (
                    <div className="rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 text-[11px] text-indigo-800 font-medium text-center">
                      Welcome back! Your conversation &amp; scheduled sessions
                      are synced live.
                    </div>
                  )}

                  {messages.length === 0 && (
                    <div className="py-10 text-center text-xs text-slate-400">
                      Connected! Send a message below or download a fee brochure
                      on the left.
                    </div>
                  )}

                  {messages.map((msg) => {
                    const isStudent = msg.direction === "INBOUND";
                    const meta = (msg.metadata ?? {}) as Record<
                      string,
                      unknown
                    >;
                    const type =
                      typeof meta.type === "string" ? meta.type : "";
                    const isVideoHandoff =
                      type === "VIDEO_HANDOFF" &&
                      typeof meta.joinUrl === "string" &&
                      meta.joinUrl.length > 0;
                    const isMeetingCard =
                      type === "MEETING_SCHEDULED" ||
                      type === "MEETING_REMINDER";
                    const isActivity =
                      type === "PORTAL_ACTIVITY" ||
                      msg.bodyRedacted.startsWith("[Portal Activity]");

                    if (isVideoHandoff) {
                      const joinUrl = String(meta.joinUrl);
                      const videoRoomId =
                        typeof meta.videoRoomId === "string"
                          ? meta.videoRoomId
                          : "ephemeral-room";
                      return (
                        <div key={msg.id} className="flex justify-start">
                          <div className="max-w-[92%] rounded-2xl border-2 border-rose-300 bg-gradient-to-br from-rose-50 via-white to-indigo-50 p-4 shadow-md space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 text-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                                <Video className="w-3 h-3" />
                                Live Video Invite
                              </span>
                              <span className="text-[10px] font-mono text-slate-500">
                                {videoRoomId}
                              </span>
                            </div>

                            <p className="text-xs text-slate-800 leading-relaxed font-medium">
                              {msg.bodyRedacted}
                            </p>

                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setVideoModal({
                                    open: true,
                                    joinUrl,
                                    roomId: videoRoomId,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                              >
                                <Video className="w-3.5 h-3.5" />
                                Join Live Video Counselling Room ↗
                              </button>

                              <a
                                href={joinUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-2 text-[11px] font-semibold text-slate-700"
                              >
                                Open in New Tab
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>

                            <p className="text-[10px] text-slate-400">
                              {msg.actor?.name ?? "Admissions Counsellor"} •{" "}
                              {formatShortTime(msg.createdAt)}
                            </p>
                          </div>
                        </div>
                      );
                    }

                    if (isMeetingCard) {
                      const mtgTitle =
                        typeof meta.title === "string"
                          ? meta.title
                          : "Counselling Session";
                      const mtgChannel =
                        typeof meta.meetingChannel === "string"
                          ? (meta.meetingChannel as MeetingChannel)
                          : "CALL";
                      const mtgWhen =
                        typeof meta.scheduledAt === "string"
                          ? formatIst(meta.scheduledAt)
                          : null;
                      const mtgDur =
                        typeof meta.durationMins === "number"
                          ? meta.durationMins
                          : 30;
                      const mtgJoinUrl =
                        typeof meta.joinUrl === "string" && meta.joinUrl
                          ? meta.joinUrl
                          : null;
                      const mtgLocation =
                        typeof meta.location === "string" && meta.location
                          ? meta.location
                          : null;
                      const isReminder = type === "MEETING_REMINDER";

                      return (
                        <div key={msg.id} className="flex justify-start">
                          <div className="max-w-[92%] rounded-2xl border-2 border-indigo-300 bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-4 shadow-md space-y-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 text-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                                <CalendarClock className="w-3 h-3" />
                                {isReminder
                                  ? "Session Reminder"
                                  : "Meeting Scheduled"}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-white border border-indigo-200 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                                {mtgChannel === "VIDEO" && (
                                  <Video className="w-3 h-3" />
                                )}
                                {mtgChannel === "CALL" && (
                                  <Phone className="w-3 h-3" />
                                )}
                                {mtgChannel === "WALK_IN" && (
                                  <MapPin className="w-3 h-3" />
                                )}
                                {mtgChannel} • {mtgDur}m
                              </span>
                            </div>

                            <p className="text-xs font-bold text-slate-900">
                              {mtgTitle}
                            </p>

                            {mtgWhen && (
                              <p className="text-xs font-semibold text-indigo-700">
                                {mtgWhen} IST
                              </p>
                            )}

                            {mtgLocation && (
                              <p className="text-[11px] text-slate-600 flex items-center gap-1">
                                <MapPin className="w-3 h-3" />
                                {mtgLocation}
                              </p>
                            )}

                            <p className="text-[11px] text-slate-600 leading-relaxed">
                              {msg.bodyRedacted}
                            </p>

                            {mtgJoinUrl && (
                              <div className="pt-1 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setVideoModal({
                                      open: true,
                                      joinUrl: mtgJoinUrl,
                                      roomId:
                                        typeof meta.meetingId === "string"
                                          ? `mtg-${meta.meetingId.slice(-6)}`
                                          : "vaultedu-session",
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                                >
                                  <Video className="w-3.5 h-3.5" />
                                  Join Video Room ↗
                                </button>
                                <a
                                  href={mtgJoinUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700"
                                >
                                  New Tab
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </div>
                            )}

                            <p className="text-[10px] text-slate-400">
                              {msg.actor?.name ?? "Admissions Counsellor"} •{" "}
                              {formatShortTime(msg.createdAt)}
                            </p>
                          </div>
                        </div>
                      );
                    }

                    if (isActivity) {
                      const cleanLabel = msg.bodyRedacted.replace(
                        /^\[Portal Activity\]\s*/i,
                        ""
                      );
                      return (
                        <div key={msg.id} className="flex justify-center">
                          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-medium text-amber-900 shadow-2xs">
                            <Zap className="w-3 h-3 text-amber-600 shrink-0" />
                            <span>{cleanLabel}</span>
                            <span className="text-[10px] text-amber-700/70 font-mono">
                              {formatShortTime(msg.createdAt)}
                            </span>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={msg.id}
                        className={`flex ${
                          isStudent ? "justify-end" : "justify-start"
                        }`}
                      >
                        <div
                          className={`max-w-[84%] rounded-2xl px-3.5 py-2.5 text-xs shadow-xs ${
                            isStudent
                              ? "bg-indigo-600 text-white"
                              : "bg-white border border-slate-200 text-slate-800"
                          }`}
                        >
                          <p className="leading-relaxed whitespace-pre-wrap">
                            {renderWidgetBody(msg.bodyRedacted)}
                          </p>
                          <p
                            className={`text-[10px] mt-1 ${
                              isStudent ? "text-indigo-200" : "text-slate-400"
                            }`}
                          >
                            {isStudent
                              ? "You"
                              : msg.actor?.name ?? "Admissions Counsellor"}{" "}
                            • {formatShortTime(msg.createdAt)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>

                {/* Chat Reply Composer */}
                <form
                  onSubmit={handleSendReply}
                  className="p-3 border-t border-slate-200 bg-white flex gap-2 shrink-0"
                >
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Reply to counsellor (inline phone/email/Aadhaar auto-scrubbed)..."
                    className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !replyText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {sendingReply ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    Send
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </main>

      <VideoRoomModal
        open={videoModal.open}
        studentName={session?.fullName ?? "Student"}
        joinUrl={videoModal.joinUrl}
        roomId={videoModal.roomId}
        onClose={() => setVideoModal({ open: false, joinUrl: "", roomId: "" })}
      />
    </div>
  );
}
