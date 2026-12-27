import "dotenv/config";
import {
  AuditAction,
  ChannelType,
  ConsentStatus,
  DeviceStatus,
  InstitutionMode,
  InteractionDirection,
  MeetingStatus,
  PipelineStage,
  UserRole,
  type Lead,
  type User,
} from "@prisma/client";
import { prisma } from "../src/lib/prisma";
import {
  encryptPII,
  hashPassword,
  hashPhoneLookup,
  maskEmail,
  maskPhone,
  sha256,
} from "../src/lib/crypto";
import { scrubInlinePII } from "../src/lib/pii-scrubber";
import { writeAuditLog } from "../src/lib/audit";

interface LeadSeedSpec {
  fullName: string;
  age: number;
  guardianConsentVerified?: boolean;
  guardianName?: string | null;
  phone: string;
  email: string;
  programInterest: string;
  campusOrTrack: string;
  sourceChannel: ChannelType;
  stage: PipelineStage;
  ownerKey: "priya" | "arjun" | "vikram";
  slaBreached?: boolean;
  erased?: boolean;
}

const ALL_CHANNELS: ChannelType[] = [
  ChannelType.CALL,
  ChannelType.WHATSAPP,
  ChannelType.SMS,
  ChannelType.EMAIL,
  ChannelType.WEB_CHAT,
  ChannelType.VIDEO,
  ChannelType.WALK_IN,
];

async function main() {
  console.log("Seeding VaultEdu CRM database...");

  // 1. Clear existing tables in dependency-safe order
  await prisma.aiCache.deleteMany();
  await prisma.scheduledMeeting.deleteMany();
  await prisma.interaction.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.lead.deleteMany();
  await prisma.registeredDevice.deleteMany();
  await prisma.officeIpAllowlist.deleteMany();
  await prisma.user.deleteMany();
  await prisma.orgSetting.deleteMany();

  // 2. Org Settings
  await prisma.orgSetting.create({
    data: {
      id: "default",
      institutionName: "VaultEdu Admissions Hub",
      institutionMode: InstitutionMode.EDTECH_200,
      enforceIpLock: true,
      enforceDeviceLock: true,
      slaMinutes: 15,
      anomalyViewThreshold: 15,
      anomalyWindowMinutes: 5,
    },
  });

  // 3. Office IP Allowlist
  await prisma.officeIpAllowlist.createMany({
    data: [
      {
        label: "Localhost IPv4",
        ipOrCidr: "127.0.0.1",
        isActive: true,
        createdBy: "system-seed",
      },
      {
        label: "Localhost IPv6",
        ipOrCidr: "::1",
        isActive: true,
        createdBy: "system-seed",
      },
      {
        label: "Gurgaon Admissions Floor (Primary)",
        ipOrCidr: "103.21.44.0/24",
        isActive: true,
        createdBy: "system-seed",
      },
    ],
  });

  // 4. Users
  const demoPasswordHash = hashPassword("VaultEdu@2026");

  const ananya = await prisma.user.create({
    data: {
      name: "Ananya Deshmukh",
      email: "ananya@vaultedu.in",
      passwordHash: demoPasswordHash,
      role: UserRole.MANAGER,
      specialization: "ALL",
      maxActiveLeads: 100,
    },
  });

  const rohan = await prisma.user.create({
    data: {
      name: "Rohan Kulkarni",
      email: "rohan@vaultedu.in",
      passwordHash: demoPasswordHash,
      role: UserRole.TEAM_LEAD,
      specialization: "ALL",
      maxActiveLeads: 60,
    },
  });

  const priya = await prisma.user.create({
    data: {
      name: "Priya Sharma",
      email: "priya@vaultedu.in",
      passwordHash: demoPasswordHash,
      role: UserRole.COUNSELLOR,
      specialization: "MBA",
      maxActiveLeads: 40,
    },
  });

  const arjun = await prisma.user.create({
    data: {
      name: "Arjun Nair",
      email: "arjun@vaultedu.in",
      passwordHash: demoPasswordHash,
      role: UserRole.COUNSELLOR,
      specialization: "BTech",
      maxActiveLeads: 40,
    },
  });

  const vikram = await prisma.user.create({
    data: {
      name: "Vikram Verma",
      email: "vikram@vaultedu.in",
      passwordHash: demoPasswordHash,
      role: UserRole.COUNSELLOR,
      specialization: "NEET",
      maxActiveLeads: 40,
    },
  });

  const ownerMap = { priya, arjun, vikram };

  // 5. Registered Devices
  const ananyaDevice = await prisma.registeredDevice.create({
    data: {
      userId: ananya.id,
      deviceName: "Mgr-Cabin-MacBookPro (Chrome/macOS)",
      fingerprintHash: sha256("fp-ananya-cabin-01"),
      tokenHash: sha256("tok-ananya-cabin-01"),
      status: DeviceStatus.APPROVED,
      lastIp: "103.21.44.10",
      approvedBy: ananya.id,
    },
  });

  const rohanDevice = await prisma.registeredDevice.create({
    data: {
      userId: rohan.id,
      deviceName: "Floor-1-LeadDesk-02 (Edge/Win11)",
      fingerprintHash: sha256("fp-rohan-desk-02"),
      tokenHash: sha256("tok-rohan-desk-02"),
      status: DeviceStatus.APPROVED,
      lastIp: "103.21.44.12",
      approvedBy: ananya.id,
    },
  });

  const priyaDevice = await prisma.registeredDevice.create({
    data: {
      userId: priya.id,
      deviceName: "Floor-2-Desk-14 (Chrome/Win11)",
      fingerprintHash: sha256("fp-priya-desk-14"),
      tokenHash: sha256("tok-priya-desk-14"),
      status: DeviceStatus.APPROVED,
      lastIp: "103.21.44.14",
      approvedBy: ananya.id,
    },
  });

  // 1 PENDING device for Priya (1-click approval demo)
  await prisma.registeredDevice.create({
    data: {
      userId: priya.id,
      deviceName: "Priya-New-ThinkPad-Desk09",
      fingerprintHash: sha256("fp-priya-thinkpad-09"),
      tokenHash: sha256("tok-priya-thinkpad-09"),
      status: DeviceStatus.PENDING,
      lastIp: "103.21.44.19",
    },
  });

  const arjunDevice = await prisma.registeredDevice.create({
    data: {
      userId: arjun.id,
      deviceName: "Floor-2-Desk-18 (Chrome/Win11)",
      fingerprintHash: sha256("fp-arjun-desk-18"),
      tokenHash: sha256("tok-arjun-desk-18"),
      status: DeviceStatus.APPROVED,
      lastIp: "103.21.44.18",
      approvedBy: ananya.id,
    },
  });

  const vikramDevice = await prisma.registeredDevice.create({
    data: {
      userId: vikram.id,
      deviceName: "Floor-3-Desk-07 (Chrome/Win11)",
      fingerprintHash: sha256("fp-vikram-desk-07"),
      tokenHash: sha256("tok-vikram-desk-07"),
      status: DeviceStatus.APPROVED,
      lastIp: "103.21.44.27",
      approvedBy: ananya.id,
    },
  });

  // 1 REVOKED device
  await prisma.registeredDevice.create({
    data: {
      userId: vikram.id,
      deviceName: "Old-Desk-22-Lost",
      fingerprintHash: sha256("fp-old-desk-22-lost"),
      tokenHash: sha256("tok-old-desk-22-lost"),
      status: DeviceStatus.REVOKED,
      lastIp: "103.21.44.22",
      approvedBy: ananya.id,
      revokedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    },
  });

  // 6. 36 Realistic Indian Higher-Ed Leads
  const leadSpecs: LeadSeedSpec[] = [
    // Priya's top 5 rich-timeline leads
    {
      fullName: "Aarav Mehta",
      age: 22,
      phone: "9876543210",
      email: "aarav.mehta@gmail.com",
      programInterest: "MBA Marketing",
      campusOrTrack: "Gurgaon Campus",
      sourceChannel: ChannelType.WHATSAPP,
      stage: PipelineStage.COUNSELLING,
      ownerKey: "priya",
    },
    {
      fullName: "Diya Reddy",
      age: 23,
      phone: "9820112233",
      email: "diya.reddy@outlook.com",
      programInterest: "MBA Finance",
      campusOrTrack: "Bengaluru Hub",
      sourceChannel: ChannelType.WEB_CHAT,
      stage: PipelineStage.APPLICATION_STARTED,
      ownerKey: "priya",
    },
    {
      fullName: "Kabir Malhotra",
      age: 24,
      phone: "9811223344",
      email: "kabir.malhotra@yahoo.in",
      programInterest: "PGP Data Science",
      campusOrTrack: "Hybrid Online",
      sourceChannel: ChannelType.VIDEO,
      stage: PipelineStage.ENROLLED,
      ownerKey: "priya",
    },
    {
      fullName: "Sneha Iyer",
      age: 21,
      phone: "9845098765",
      email: "sneha.iyer@gmail.com",
      programInterest: "MBA Marketing",
      campusOrTrack: "Pune Campus",
      sourceChannel: ChannelType.CALL,
      stage: PipelineStage.CONNECTED,
      ownerKey: "priya",
    },
    {
      fullName: "Rhea Kapoor",
      age: 20,
      phone: "9765432109",
      email: "rhea.kapoor@gmail.com",
      programInterest: "BBA Honors",
      campusOrTrack: "Gurgaon Campus",
      sourceChannel: ChannelType.WALK_IN,
      stage: PipelineStage.COUNSELLING,
      ownerKey: "priya",
    },

    // SLA-breached NEW_LEADs (4 leads)
    {
      fullName: "Ishaan Verma",
      age: 19,
      phone: "9899001122",
      email: "ishaan.verma@gmail.com",
      programInterest: "B.Tech CSE",
      campusOrTrack: "Noida Campus",
      sourceChannel: ChannelType.WEB_CHAT,
      stage: PipelineStage.NEW_LEAD,
      ownerKey: "arjun",
      slaBreached: true,
    },
    {
      fullName: "Anika Choudhary",
      age: 22,
      phone: "9833445566",
      email: "anika.c@gmail.com",
      programInterest: "MBA Finance",
      campusOrTrack: "Mumbai Hub",
      sourceChannel: ChannelType.WHATSAPP,
      stage: PipelineStage.NEW_LEAD,
      ownerKey: "priya",
      slaBreached: true,
    },
    {
      fullName: "Siddharth Joshi",
      age: 18,
      phone: "9822334455",
      email: "sid.joshi@gmail.com",
      programInterest: "NEET-UG 2027",
      campusOrTrack: "Kota Online Live",
      sourceChannel: ChannelType.SMS,
      stage: PipelineStage.NEW_LEAD,
      ownerKey: "vikram",
      slaBreached: true,
    },
    {
      fullName: "Tanvi Deshpande",
      age: 20,
      phone: "9866778899",
      email: "tanvi.d@gmail.com",
      programInterest: "B.Tech CSE",
      campusOrTrack: "Pune Campus",
      sourceChannel: ChannelType.EMAIL,
      stage: PipelineStage.NEW_LEAD,
      ownerKey: "arjun",
      slaBreached: true,
    },

    // 7 Under-18 Minor Leads (4 unverified guardian consent, 3 verified)
    {
      fullName: "Vihaan Saxena",
      age: 17,
      guardianConsentVerified: false,
      guardianName: null,
      phone: "9911002233",
      email: "vihaan.saxena@gmail.com",
      programInterest: "NEET-UG Dropper Batch",
      campusOrTrack: "Delhi South Center",
      sourceChannel: ChannelType.WHATSAPP,
      stage: PipelineStage.ATTEMPTED,
      ownerKey: "vikram",
    },
    {
      fullName: "Myra Bhatia",
      age: 16,
      guardianConsentVerified: false,
      guardianName: null,
      phone: "9922113344",
      email: "myra.bhatia@gmail.com",
      programInterest: "NEET-UG 2027",
      campusOrTrack: "Jaipur Center",
      sourceChannel: ChannelType.WEB_CHAT,
      stage: PipelineStage.NEW_LEAD,
      ownerKey: "vikram",
    },
    {
      fullName: "Reyansh Kulkarni",
      age: 17,
      guardianConsentVerified: false,
      guardianName: null,
      phone: "9933224455",
      email: "reyansh.k@gmail.com",
      programInterest: "B.Tech CSE",
      campusOrTrack: "Pune Campus",
      sourceChannel: ChannelType.CALL,
      stage: PipelineStage.CONNECTED,
      ownerKey: "arjun",
    },
    {
      fullName: "Aadhya Nair",
      age: 16,
      guardianConsentVerified: false,
      guardianName: null,
      phone: "9944335566",
      email: "aadhya.nair@gmail.com",
      programInterest: "BBA Honors",
      campusOrTrack: "Kochi Hub",
      sourceChannel: ChannelType.SMS,
      stage: PipelineStage.ATTEMPTED,
      ownerKey: "priya",
    },
    {
      fullName: "Kian Chatterjee",
      age: 17,
      guardianConsentVerified: true,
      guardianName: "Subrata Chatterjee (Father)",
      phone: "9955446677",
      email: "kian.chatterjee@gmail.com",
      programInterest: "B.Tech CSE",
      campusOrTrack: "Kolkata Hub",
      sourceChannel: ChannelType.WALK_IN,
      stage: PipelineStage.COUNSELLING,
      ownerKey: "arjun",
    },
    {
      fullName: "Saanvi Agarwal",
      age: 17,
      guardianConsentVerified: true,
      guardianName: "Meera Agarwal (Mother)",
      phone: "9966557788",
      email: "saanvi.agarwal@gmail.com",
      programInterest: "NEET-UG 2027",
      campusOrTrack: "Lucknow Center",
      sourceChannel: ChannelType.VIDEO,
      stage: PipelineStage.APPLICATION_STARTED,
      ownerKey: "vikram",
    },
    {
      fullName: "Arnav Tiwari",
      age: 16,
      guardianConsentVerified: true,
      guardianName: "Prakash Tiwari (Father)",
      phone: "9977668899",
      email: "arnav.tiwari@gmail.com",
      programInterest: "NEET-UG 2027",
      campusOrTrack: "Patna Online Batch",
      sourceChannel: ChannelType.CALL,
      stage: PipelineStage.ENROLLED,
      ownerKey: "vikram",
    },

    // Remaining active leads across Arjun, Priya, Vikram (19 more)
    {
      fullName: "Rohan Sinha",
      age: 19,
      phone: "9810011223",
      email: "rohan.sinha@gmail.com",
      programInterest: "B.Tech CSE",
      campusOrTrack: "Noida Campus",
      sourceChannel: ChannelType.CALL,
      stage: PipelineStage.CONNECTED,
      ownerKey: "arjun",
    },
    {
      fullName: "Meera Krishnan",
      age: 22,
      phone: "9840022334",
      email: "meera.k@gmail.com",
      programInterest: "PGP Data Science",
      campusOrTrack: "Chennai Hub",
      sourceChannel: ChannelType.EMAIL,
      stage: PipelineStage.COUNSELLING,
      ownerKey: "priya",
    },
    {
      fullName: "Devansh Patel",
      age: 20,
      phone: "9825033445",
      email: "devansh.patel@gmail.com",
      programInterest: "BBA Honors",
      campusOrTrack: "Ahmedabad Center",
      sourceChannel: ChannelType.WHATSAPP,
      stage: PipelineStage.APPLICATION_STARTED,
      ownerKey: "priya",
    },
    {
      fullName: "Nisha Bansal",
      age: 23,
      phone: "9815044556",
      email: "nisha.bansal@gmail.com",
      programInterest: "MBA Finance",
      campusOrTrack: "Chandigarh Hub",
      sourceChannel: ChannelType.VIDEO,
      stage: PipelineStage.ENROLLED,
      ownerKey: "priya",
    },
    {
      fullName: "Karanveer Gill",
      age: 19,
      phone: "9872055667",
      email: "karanveer.gill@gmail.com",
      programInterest: "B.Tech CSE",
      campusOrTrack: "Gurgaon Campus",
      sourceChannel: ChannelType.WALK_IN,
      stage: PipelineStage.COUNSELLING,
      ownerKey: "arjun",
    },
    {
      fullName: "Pooja Hegde",
      age: 21,
      phone: "9880066778",
      email: "pooja.hegde@gmail.com",
      programInterest: "PGP Data Science",
      campusOrTrack: "Bengaluru Hub",
      sourceChannel: ChannelType.WEB_CHAT,
      stage: PipelineStage.ATTEMPTED,
      ownerKey: "arjun",
    },
    {
      fullName: "Yashvardhan Rao",
      age: 18,
      phone: "9848077889",
      email: "yash.rao@gmail.com",
      programInterest: "B.Tech CSE",
      campusOrTrack: "Hyderabad Campus",
      sourceChannel: ChannelType.CALL,
      stage: PipelineStage.APPLICATION_STARTED,
      ownerKey: "arjun",
    },
    {
      fullName: "Tanya Sengupta",
      age: 24,
      phone: "9830088990",
      email: "tanya.sengupta@gmail.com",
      programInterest: "MBA Marketing",
      campusOrTrack: "Kolkata Hub",
      sourceChannel: ChannelType.EMAIL,
      stage: PipelineStage.LOST,
      ownerKey: "priya",
    },
    {
      fullName: "Aditya Narayan",
      age: 19,
      phone: "9868099001",
      email: "aditya.narayan@gmail.com",
      programInterest: "B.Tech CSE",
      campusOrTrack: "Noida Campus",
      sourceChannel: ChannelType.SMS,
      stage: PipelineStage.ENROLLED,
      ownerKey: "arjun",
    },
    {
      fullName: "Shruti Menon",
      age: 22,
      phone: "9895011224",
      email: "shruti.menon@gmail.com",
      programInterest: "MBA Finance",
      campusOrTrack: "Bengaluru Hub",
      sourceChannel: ChannelType.WHATSAPP,
      stage: PipelineStage.CONNECTED,
      ownerKey: "priya",
    },
    {
      fullName: "Harshvardhan Singh",
      age: 18,
      phone: "9829022335",
      email: "harsh.singh@gmail.com",
      programInterest: "NEET-UG Dropper Batch",
      campusOrTrack: "Jaipur Center",
      sourceChannel: ChannelType.CALL,
      stage: PipelineStage.COUNSELLING,
      ownerKey: "vikram",
    },
    {
      fullName: "Neha Gupta",
      age: 19,
      phone: "9818033446",
      email: "neha.gupta@gmail.com",
      programInterest: "NEET-UG Dropper Batch",
      campusOrTrack: "Delhi South Center",
      sourceChannel: ChannelType.WHATSAPP,
      stage: PipelineStage.CONNECTED,
      ownerKey: "vikram",
    },
    {
      fullName: "Pranav Mishra",
      age: 18,
      phone: "9839044557",
      email: "pranav.mishra@gmail.com",
      programInterest: "NEET-UG 2027",
      campusOrTrack: "Lucknow Center",
      sourceChannel: ChannelType.WEB_CHAT,
      stage: PipelineStage.ATTEMPTED,
      ownerKey: "vikram",
    },
    {
      fullName: "Kritika Sharma",
      age: 20,
      phone: "9811155668",
      email: "kritika.sharma@gmail.com",
      programInterest: "BBA Honors",
      campusOrTrack: "Gurgaon Campus",
      sourceChannel: ChannelType.WALK_IN,
      stage: PipelineStage.ENROLLED,
      ownerKey: "priya",
    },
    {
      fullName: "Manav Khanna",
      age: 21,
      phone: "9810266779",
      email: "manav.khanna@gmail.com",
      programInterest: "PGP Data Science",
      campusOrTrack: "Hybrid Online",
      sourceChannel: ChannelType.VIDEO,
      stage: PipelineStage.LOST,
      ownerKey: "arjun",
    },
    {
      fullName: "Rituja Pawar",
      age: 19,
      phone: "9820377880",
      email: "rituja.pawar@gmail.com",
      programInterest: "B.Tech CSE",
      campusOrTrack: "Pune Campus",
      sourceChannel: ChannelType.CALL,
      stage: PipelineStage.CONNECTED,
      ownerKey: "arjun",
    },
    {
      fullName: "Omkar Bhosale",
      age: 18,
      phone: "9850488991",
      email: "omkar.bhosale@gmail.com",
      programInterest: "NEET-UG Dropper Batch",
      campusOrTrack: "Pune Campus",
      sourceChannel: ChannelType.SMS,
      stage: PipelineStage.LOST,
      ownerKey: "vikram",
    },
    {
      fullName: "Zoya Khan",
      age: 22,
      phone: "9821599002",
      email: "zoya.khan@gmail.com",
      programInterest: "MBA Marketing",
      campusOrTrack: "Mumbai Hub",
      sourceChannel: ChannelType.EMAIL,
      stage: PipelineStage.APPLICATION_STARTED,
      ownerKey: "priya",
    },
    {
      fullName: "Varun Malhotra",
      age: 19,
      phone: "9812600113",
      email: "varun.m@gmail.com",
      programInterest: "B.Tech CSE",
      campusOrTrack: "Noida Campus",
      sourceChannel: ChannelType.WHATSAPP,
      stage: PipelineStage.COUNSELLING,
      ownerKey: "arjun",
    },

    // 1 Already-Erased DPDP Lead (36th lead)
    {
      fullName: "Erased Principal #DPDP-01",
      age: 21,
      phone: "9000000001",
      email: "erased01@redacted.invalid",
      programInterest: "MBA Marketing",
      campusOrTrack: "Gurgaon Campus",
      sourceChannel: ChannelType.WEB_CHAT,
      stage: PipelineStage.LOST,
      ownerKey: "priya",
      erased: true,
    },
  ];

  const now = new Date();
  const createdLeads: Array<{ lead: Lead; spec: LeadSeedSpec; owner: User }> =
    [];

  for (let i = 0; i < leadSpecs.length; i += 1) {
    const spec = leadSpecs[i];
    const owner = ownerMap[spec.ownerKey];
    const isMinor = spec.age < 18;
    const slaDueAt = spec.slaBreached
      ? new Date(now.getTime() - (20 + (i % 25)) * 60 * 1000)
      : new Date(now.getTime() + 15 * 60 * 1000);

    const firstContactedAt =
      spec.stage === PipelineStage.NEW_LEAD
        ? null
        : new Date(now.getTime() - (2 + (i % 10)) * 60 * 60 * 1000);

    const lead = await prisma.lead.create({
      data: {
        fullName: spec.fullName,
        age: spec.age,
        isMinor,
        guardianConsentVerified: spec.guardianConsentVerified ?? false,
        guardianName: spec.guardianName ?? null,
        phoneEncrypted: spec.erased ? "[ERASED]" : encryptPII(spec.phone),
        phoneMasked: spec.erased ? "[ERASED]" : maskPhone(spec.phone),
        phoneLookupHash: spec.erased
          ? sha256("ERASED-DPDP-01")
          : hashPhoneLookup(spec.phone),
        emailEncrypted: spec.erased ? null : encryptPII(spec.email),
        emailMasked: spec.erased ? "[ERASED]" : maskEmail(spec.email),
        programInterest: spec.programInterest,
        campusOrTrack: spec.campusOrTrack,
        sourceChannel: spec.sourceChannel,
        stage: spec.stage,
        assignedToId: owner.id,
        slaDueAt,
        firstContactedAt,
        nextFollowupAt:
          spec.stage === PipelineStage.ENROLLED || spec.stage === PipelineStage.LOST
            ? null
            : new Date(now.getTime() + (i + 1) * 60 * 60 * 1000),
        consentStatus: spec.erased
          ? ConsentStatus.ERASED
          : ConsentStatus.GRANTED,
        consentTimestamp: new Date(now.getTime() - (i + 1) * 24 * 60 * 60 * 1000),
        consentNoticeVersion: "DPDP-2027-v1.0",
        erasedAt: spec.erased
          ? new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000)
          : null,
      },
    });

    createdLeads.push({ lead, spec, owner });
  }

  // 7. 150+ Multi-Channel Interactions covering all 7 channels + PII scrubbing proof
  const priyaRichMessages: {
    channel: ChannelType;
    direction: InteractionDirection;
    body: string;
    metadata?: Record<string, unknown>;
  }[] = [
    {
      channel: ChannelType.WEB_CHAT,
      direction: InteractionDirection.INBOUND,
      body: "Hi, I am interested in the program. Please call my dad on 9876543210 or email rajesh.mehta@gmail.com about scholarship.",
      metadata: { sourceWidget: "admissions-portal-v2" },
    },
    {
      channel: ChannelType.CALL,
      direction: InteractionDirection.OUTBOUND,
      body: "Spoke with student for 8 mins regarding curriculum, placement stats, and hostel options.",
      metadata: { durationSec: 480, disposition: "INTERESTED" },
    },
    {
      channel: ChannelType.WHATSAPP,
      direction: InteractionDirection.OUTBOUND,
      body: "Shared official brochure PDF and merit scholarship slab details via verified template.",
      metadata: { templateName: "mba_brochure_2027" },
    },
    {
      channel: ChannelType.EMAIL,
      direction: InteractionDirection.OUTBOUND,
      body: "Sent fee structure breakdown and education loan partner list.",
      metadata: { subject: "VaultEdu 2027 Fee & Scholarship Guide" },
    },
    {
      channel: ChannelType.SMS,
      direction: InteractionDirection.OUTBOUND,
      body: "Reminder: Live campus virtual tour starts today at 5:00 PM IST.",
      metadata: { templateId: "DLT-EDU-9912" },
    },
    {
      channel: ChannelType.VIDEO,
      direction: InteractionDirection.OUTBOUND,
      body: "Completed 1-on-1 faculty career counselling session on video room.",
      metadata: { videoRoomId: "room-vault-8841", durationSec: 1200 },
    },
    {
      channel: ChannelType.WALK_IN,
      direction: InteractionDirection.INBOUND,
      body: "Visited Gurgaon admissions kiosk with parents for campus tour and document checklist.",
      metadata: { kioskDesk: "Kiosk-A3" },
    },
  ];

  const piiInboundSamples = [
    "My alternate number is +91 9811223344 and email is parent.mehta@yahoo.co.in, please send fee link.",
    "Here is my Aadhaar 4321 8765 1098 for scholarship verification, or reach me at 9845012345.",
    "Please update my contact to 9899112233 or student.help@outlook.com before the counselling slot.",
  ];

  let totalInteractions = 0;

  for (let i = 0; i < createdLeads.length; i += 1) {
    const { lead, spec, owner } = createdLeads[i];
    if (spec.erased) {
      await prisma.interaction.create({
        data: {
          leadId: lead.id,
          channel: ChannelType.WEB_CHAT,
          direction: InteractionDirection.SYSTEM,
          bodyRedacted: "[DPDP ARTICLE 12 ERASURE COMPLETED — TRANSCRIPT PURGED]",
          piiRedactedCount: 0,
          actorId: ananya.id,
          createdAt: new Date(now.getTime() - 48 * 60 * 60 * 1000),
        },
      });
      totalInteractions += 1;
      continue;
    }

    // Top 5 Priya leads get all 7 channels!
    if (i < 5) {
      for (let j = 0; j < priyaRichMessages.length; j += 1) {
        const msg = priyaRichMessages[j];
        const rawBody =
          i > 0 && j === 0 && i <= 3
            ? piiInboundSamples[i - 1]
            : msg.body;
        const scrubbed = scrubInlinePII(rawBody);
        await prisma.interaction.create({
          data: {
            leadId: lead.id,
            channel: msg.channel,
            direction: msg.direction,
            bodyRedacted: scrubbed.redactedText,
            piiRedactedCount: scrubbed.redactionCount,
            metadata: msg.metadata as object,
            actorId:
              msg.direction === InteractionDirection.INBOUND ? null : owner.id,
            createdAt: new Date(
              now.getTime() - (priyaRichMessages.length - j) * 3 * 60 * 60 * 1000
            ),
          },
        });
        totalInteractions += 1;
      }
      continue;
    }

    // Remaining 30 leads get 4-5 interactions each (~140+ more => 170+ total)
    const countForLead = i % 2 === 0 ? 5 : 4;
    for (let k = 0; k < countForLead; k += 1) {
      const channel = ALL_CHANNELS[(i + k) % ALL_CHANNELS.length];
      const direction =
        k === 0
          ? InteractionDirection.INBOUND
          : InteractionDirection.OUTBOUND;
      const rawBody =
        direction === InteractionDirection.INBOUND
          ? `Student inquired about ${spec.programInterest} (${spec.campusOrTrack}) batch dates and scholarship eligibility.`
          : `Counsellor ${owner.name} followed up via ${channel} regarding ${spec.programInterest} admission steps.`;

      const scrubbed = scrubInlinePII(rawBody);
      await prisma.interaction.create({
        data: {
          leadId: lead.id,
          channel,
          direction,
          bodyRedacted: scrubbed.redactedText,
          piiRedactedCount: scrubbed.redactionCount,
          metadata: { sequence: k + 1 },
          actorId: direction === InteractionDirection.INBOUND ? null : owner.id,
          createdAt: new Date(
            now.getTime() - (countForLead - k) * 4 * 60 * 60 * 1000
          ),
        },
      });
      totalInteractions += 1;
    }
  }

  // 8. Hash-Chained Audit Logs + Pre-Seeded Insider Anomaly
  const baseAuditTime = now.getTime() - 15 * 60 * 1000;

  await writeAuditLog({
    actorId: ananya.id,
    actorEmail: ananya.email,
    action: AuditAction.LOGIN_SUCCESS,
    ipAddress: "103.21.44.10",
    deviceId: ananyaDevice.id,
    details: "Manager zero-trust session established",
    createdAt: new Date(baseAuditTime),
  });

  await writeAuditLog({
    actorId: rohan.id,
    actorEmail: rohan.email,
    action: AuditAction.LOGIN_SUCCESS,
    ipAddress: "103.21.44.12",
    deviceId: rohanDevice.id,
    details: "Team Lead session established",
    createdAt: new Date(baseAuditTime + 10_000),
  });

  await writeAuditLog({
    actorId: priya.id,
    actorEmail: priya.email,
    action: AuditAction.LOGIN_SUCCESS,
    ipAddress: "103.21.44.14",
    deviceId: priyaDevice.id,
    details: "Counsellor session established",
    createdAt: new Date(baseAuditTime + 20_000),
  });

  await writeAuditLog({
    actorId: arjun.id,
    actorEmail: arjun.email,
    action: AuditAction.LOGIN_SUCCESS,
    ipAddress: "103.21.44.18",
    deviceId: arjunDevice.id,
    details: "Counsellor session established",
    createdAt: new Date(baseAuditTime + 30_000),
  });

  await writeAuditLog({
    actorId: priya.id,
    actorEmail: priya.email,
    leadId: createdLeads[0].lead.id,
    action: AuditAction.SEND_COMMUNICATION,
    ipAddress: "103.21.44.14",
    deviceId: priyaDevice.id,
    details: "Sent WhatsApp brochure template to lead",
    createdAt: new Date(baseAuditTime + 40_000),
  });

  // 1 BLOCKED_IP attempt from home IP 49.36.122.18
  await writeAuditLog({
    actorId: vikram.id,
    actorEmail: vikram.email,
    action: AuditAction.BLOCKED_IP,
    ipAddress: "49.36.122.18",
    details: "Login blocked: IP not in OfficeIpAllowlist",
    createdAt: new Date(baseAuditTime + 60_000),
  });

  // 1 BLOCKED_EXPORT attempt
  await writeAuditLog({
    actorId: vikram.id,
    actorEmail: vikram.email,
    action: AuditAction.BLOCKED_EXPORT,
    ipAddress: "103.21.44.27",
    deviceId: vikramDevice.id,
    details: "Attempted bulk CSV export of assigned leads (blocked by Zero-Trust policy)",
    createdAt: new Date(baseAuditTime + 90_000),
  });

  // 18 rapid VIEW_PROFILE logs by vikram@vaultedu.in within the last 3 minutes
  const vikramStart = now.getTime() - 180_000;
  for (let v = 0; v < 18; v += 1) {
    const targetLead = createdLeads[v % createdLeads.length].lead;
    await writeAuditLog({
      actorId: vikram.id,
      actorEmail: vikram.email,
      leadId: targetLead.id,
      action: AuditAction.VIEW_PROFILE,
      ipAddress: "103.21.44.27",
      deviceId: vikramDevice.id,
      details: `Rapid profile inspection #${v + 1}`,
      createdAt: new Date(vikramStart + v * 8_000),
    });
  }

  // 9. Dynamic Scheduled Meetings (relative to Date.now() so "My Schedule" is always fresh)
  const findLeadEntry = (fullName: string) =>
    createdLeads.find((c) => c.spec.fullName === fullName && !c.spec.erased) ??
    createdLeads.find((c) => !c.lead.isMinor && !c.spec.erased) ??
    createdLeads[0];

  const snehaEntry = findLeadEntry("Sneha Iyer");
  const aaravEntry = findLeadEntry("Aarav Mehta");
  const rheaEntry = findLeadEntry("Rhea Kapoor");
  const meeraEntry = findLeadEntry("Meera Krishnan");
  const rohanEntry = findLeadEntry("Rohan Sinha");

  const minuteMs = 60 * 1000;
  const hourMs = 60 * minuteMs;
  const baseNowMs = now.getTime();

  const meetingSeeds = [
    {
      leadId: snehaEntry.lead.id,
      counsellorId: priya.id,
      title: "B.Tech CSE Fee & Scholarship Deep-Dive",
      channel: ChannelType.VIDEO,
      scheduledAt: new Date(baseNowMs + 45 * minuteMs),
      durationMins: 30,
      joinUrl: "https://meet.jit.si/vaultedu-demo-btech-cse",
      location: null,
      notesRedacted:
        "Live video walkthrough covering tuition slabs, scholarship tiers, and hostel options.",
      status: MeetingStatus.SCHEDULED,
    },
    {
      leadId: aaravEntry.lead.id,
      counsellorId: priya.id,
      title: "MBA Marketing ROI & Placement Call",
      channel: ChannelType.CALL,
      scheduledAt: new Date(baseNowMs + 2 * hourMs),
      durationMins: 20,
      joinUrl: null,
      location: null,
      notesRedacted:
        "Discuss 2025 placement median, summer internship partners, and EMI schedule.",
      status: MeetingStatus.SCHEDULED,
    },
    {
      leadId: rheaEntry.lead.id,
      counsellorId: priya.id,
      title: "Parent & Student Campus Tour",
      channel: ChannelType.WALK_IN,
      scheduledAt: new Date(baseNowMs + 4 * hourMs),
      durationMins: 45,
      joinUrl: null,
      location: "Admissions Wing — Desk 3",
      notesRedacted:
        "Guided campus tour with parents covering labs, residence wing, and document checklist.",
      status: MeetingStatus.SCHEDULED,
    },
    {
      leadId: meeraEntry.lead.id,
      counsellorId: priya.id,
      title: "PGP Capstone & Curriculum Walkthrough",
      channel: ChannelType.VIDEO,
      scheduledAt: new Date(baseNowMs + 24 * hourMs),
      durationMins: 30,
      joinUrl: "https://meet.jit.si/vaultedu-demo-pgp-ds",
      location: null,
      notesRedacted:
        "Review GenAI/MLOps capstone tracks, GPU sandbox access, and cohort schedule.",
      status: MeetingStatus.SCHEDULED,
    },
    {
      leadId: rohanEntry.lead.id,
      counsellorId: arjun.id,
      title: "Initial Eligibility Screening",
      channel: ChannelType.CALL,
      scheduledAt: new Date(baseNowMs - 2 * hourMs),
      durationMins: 15,
      joinUrl: null,
      location: null,
      notesRedacted:
        "Completed academic eligibility check and confirmed scholarship exam timeline.",
      status: MeetingStatus.COMPLETED,
    },
  ];

  await prisma.scheduledMeeting.createMany({
    data: meetingSeeds,
  });

  console.log(
    `Seed complete: 5 users, ${createdLeads.length} leads, ${totalInteractions} interactions, ${meetingSeeds.length} scheduled meetings.`
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
