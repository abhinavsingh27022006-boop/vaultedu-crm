import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import type { ChannelType, InteractionDirection, PipelineStage } from "@prisma/client";
import { scrubInlinePII } from "@/lib/pii-scrubber";

export const GEMINI_MODEL_ID = "gemini-3.5-flash-lite";
const GEMINI_TIMEOUT_MS = 8000;

export const MINOR_PRIORITY_SIGNAL =
  "SLA-ONLY (DPDP Rule 10: Behavioral Profiling Disabled for <18)";

export interface AiAssistBrief {
  targetProgram: string;
  keyBlocker: string;
  recommendedNextStep: string;
}

export interface PiiStrippedProof {
  rawNameRemoved: boolean;
  rawContactRemoved: boolean;
  payloadPreview: string;
}

export interface AiAssistResult {
  brief: AiAssistBrief;
  draftEn: string;
  draftHinglish: string;
  prioritySignal: string;
  minorSafeguardActive: boolean;
  source: "gemini-live" | "deterministic-fallback";
  model: string;
  piiStrippedProof: PiiStrippedProof;
}

export interface GenerateAssistInput {
  programInterest: string;
  campusOrTrack: string;
  stage: PipelineStage;
  sourceChannel: ChannelType;
  isMinor: boolean;
  guardianConsentVerified: boolean;
  fullNameToStrip: string;
  guardianNameToStrip?: string | null;
  interactions: Array<{
    channel: ChannelType;
    direction: InteractionDirection;
    bodyRedacted: string;
    createdAt: Date;
  }>;
}

const aiJsonSchema = z.object({
  brief: z.object({
    targetProgram: z.string().min(1).max(300),
    keyBlocker: z.string().min(1).max(300),
    recommendedNextStep: z.string().min(1).max(300),
  }),
  draftEn: z.string().min(1).max(1200),
  draftHinglish: z.string().min(1).max(1200),
  prioritySignal: z.string().min(1).max(200).optional(),
});

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildNameTokens(fullName: string | null | undefined): string[] {
  if (!fullName) return [];
  const trimmed = fullName.trim();
  if (!trimmed) return [];

  const tokens = new Set<string>();
  if (trimmed.length >= 3) {
    tokens.add(trimmed);
  }
  const words = trimmed
    .split(/[\s(),./-]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3);

  for (const word of words) {
    tokens.add(word);
  }

  return Array.from(tokens).sort((a, b) => b.length - a.length);
}

function stripIdentityAndPii(
  text: string,
  studentName: string,
  guardianName?: string | null
): string {
  let cleaned = text;

  for (const token of buildNameTokens(studentName)) {
    const regex = new RegExp(`\\b${escapeRegExp(token)}\\b`, "gi");
    cleaned = cleaned.replace(regex, "[STUDENT]");
  }

  if (guardianName) {
    for (const token of buildNameTokens(guardianName)) {
      const regex = new RegExp(`\\b${escapeRegExp(token)}\\b`, "gi");
      cleaned = cleaned.replace(regex, "[GUARDIAN]");
    }
  }

  return scrubInlinePII(cleaned).redactedText;
}

function buildSanitizedPrompt(input: GenerateAssistInput): string {
  const sanitizedHistory =
    input.interactions.length === 0
      ? ["(No prior interaction messages logged yet.)"]
      : input.interactions.map((item, idx) => {
          const safeBody = stripIdentityAndPii(
            item.bodyRedacted,
            input.fullNameToStrip,
            input.guardianNameToStrip
          )
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 280);
          return `${idx + 1}. [${item.channel} / ${item.direction}] ${safeBody}`;
        });

  const rawPrompt = [
    `Admissions Record (Zero-PII Tokenized):`,
    `Student Token: [STUDENT]`,
    `Age Category: ${input.isMinor ? "MINOR (<18 — DPDP Rule 10 Active)" : "ADULT (18+)"}`,
    `Guardian Verification: ${
      input.isMinor
        ? input.guardianConsentVerified
          ? "Verified"
          : "Pending Parent/Guardian Verification"
        : "Not Applicable"
    }`,
    `Program Interest: ${input.programInterest}`,
    `Campus/Track: ${input.campusOrTrack}`,
    `Source Channel: ${input.sourceChannel}`,
    `Current Stage: ${input.stage}`,
    `Recent Sanitized Timeline:`,
    ...sanitizedHistory,
  ].join("\n");

  return stripIdentityAndPii(
    rawPrompt,
    input.fullNameToStrip,
    input.guardianNameToStrip
  );
}

function buildDeterministicFallback(
  input: GenerateAssistInput,
  piiStrippedProof: PiiStrippedProof
): AiAssistResult {
  const latest =
    input.interactions.length > 0
      ? input.interactions[input.interactions.length - 1]
      : null;

  const latestSafeSnippet = latest
    ? stripIdentityAndPii(
        latest.bodyRedacted,
        input.fullNameToStrip,
        input.guardianNameToStrip
      )
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120)
    : "";

  let keyBlocker = `Awaiting confirmation on fees, scholarship slabs, and next counselling slot (${input.stage}).`;
  const lowerCombined = input.interactions
    .map((i) => i.bodyRedacted.toLowerCase())
    .join(" ");

  if (input.isMinor && !input.guardianConsentVerified) {
    keyBlocker =
      "DPDP Rule 10 gate active: remote outreach requires verified parent/guardian consent before progressing.";
  } else if (lowerCombined.includes("fee") || lowerCombined.includes("scholarship") || lowerCombined.includes("loan")) {
    keyBlocker =
      "Prospective inquiry raised fee structure, scholarship eligibility, or financing clarification.";
  } else if (input.stage === "NEW_LEAD" || input.stage === "ATTEMPTED") {
    keyBlocker =
      "Initial discovery conversation is pending to lock counselling goals and document readiness.";
  } else if (input.stage === "APPLICATION_STARTED") {
    keyBlocker =
      "Application started but awaiting final submission & document checklist review.";
  } else if (latestSafeSnippet) {
    keyBlocker = `Latest ${latest?.channel ?? "UPDATE"} context: "${latestSafeSnippet}"`;
  }

  let recommendedNextStep = `Follow up via ${
    input.isMinor && !input.guardianConsentVerified ? "Walk-In desk" : "WhatsApp or masked call"
  } with the ${input.programInterest} (${input.campusOrTrack}) fee & counselling schedule.`;

  if (input.stage === "APPLICATION_STARTED") {
    recommendedNextStep =
      "Share Step-2 document checklist and offer a 10-minute review slot before the scholarship window closes.";
  } else if (input.stage === "ENROLLED") {
    recommendedNextStep =
      "Send orientation welcome details and confirm batch onboarding checklist.";
  } else if (input.isMinor && !input.guardianConsentVerified) {
    recommendedNextStep =
      "Invite parent/guardian to complete DPDP Rule 10 verification prior to sending any remote counselling details.";
  }

  const draftEn = input.isMinor
    ? `Hello! Thank you for your interest in ${input.programInterest} (${input.campusOrTrack}). With parent/guardian participation, we would be happy to walk your family through the official curriculum, schedule, and scholarship criteria. Please let us know a convenient time to connect with a parent/guardian present.`
    : `Hi! Following up regarding your interest in ${input.programInterest} (${input.campusOrTrack}). I can share the updated fee structure, merit scholarship slabs, and available 1-on-1 counselling slots today. Would you prefer a quick 10-minute call or the details right here?`;

  const draftHinglish = input.isMinor
    ? `Namaste! ${input.programInterest} (${input.campusOrTrack}) ke liye aapki inquiry mili. Parent/guardian ke saath hum aapko complete curriculum, batch schedule aur scholarship criteria explain kar sakte hain. Please bataiye aapke family ke liye kaun sa time convenient rahega.`
    : `Hi! Aapki ${input.programInterest} (${input.campusOrTrack}) inquiry ke follow-up mein message kar rahe hain. Main updated fee structure, merit scholarship slabs aur 1-on-1 counselling slots share kar sakta/sakti hoon — kya aap aaj 10-min call ya WhatsApp details prefer karenge?`;

  let prioritySignal = "MEDIUM INTENT — Follow up within 6 hrs";
  if (input.isMinor) {
    prioritySignal = MINOR_PRIORITY_SIGNAL;
  } else if (
    input.stage === "APPLICATION_STARTED" ||
    input.stage === "COUNSELLING"
  ) {
    prioritySignal = "HIGH INTENT — Follow up within 2 hrs";
  } else if (input.stage === "NEW_LEAD") {
    prioritySignal = "SLA PRIORITY — Initiate first contact within 15 mins";
  } else if (input.stage === "ENROLLED") {
    prioritySignal = "ONBOARDING — Maintain welcome touchpoint";
  } else if (input.stage === "LOST") {
    prioritySignal = "RE-ENGAGEMENT — Low-touch follow-up optional";
  }

  return {
    brief: {
      targetProgram: `${input.programInterest} — ${input.campusOrTrack}`,
      keyBlocker: stripIdentityAndPii(
        keyBlocker,
        input.fullNameToStrip,
        input.guardianNameToStrip
      ),
      recommendedNextStep: stripIdentityAndPii(
        recommendedNextStep,
        input.fullNameToStrip,
        input.guardianNameToStrip
      ),
    },
    draftEn: stripIdentityAndPii(
      draftEn,
      input.fullNameToStrip,
      input.guardianNameToStrip
    ),
    draftHinglish: stripIdentityAndPii(
      draftHinglish,
      input.fullNameToStrip,
      input.guardianNameToStrip
    ),
    prioritySignal,
    minorSafeguardActive: input.isMinor,
    source: "deterministic-fallback",
    model: GEMINI_MODEL_ID,
    piiStrippedProof,
  };
}

function parseJsonResponse(rawText: string): unknown {
  const trimmed = rawText.trim();
  const withoutFence = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(withoutFence);
}

/**
 * Generates a zero-PII counsellor catch-up brief & EN/Hinglish follow-up drafts
 * using Gemini 3.5 Flash-Lite (`@google/genai`), with DPDP Rule 10 minor safeguards
 * and deterministic local fallback on timeout/rate-limit/missing key.
 */
export async function generateCounsellorAssist(
  input: GenerateAssistInput
): Promise<AiAssistResult> {
  const sanitizedPrompt = buildSanitizedPrompt(input);
  const piiStrippedProof: PiiStrippedProof = {
    rawNameRemoved: true,
    rawContactRemoved: true,
    payloadPreview: sanitizedPrompt.replace(/\s+/g, " ").trim().slice(0, 140),
  };

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return buildDeterministicFallback(input, piiStrippedProof);
  }

  const systemInstruction = input.isMinor
    ? [
        "You are a factual admissions workflow assistant for VaultEdu CRM in India.",
        "DPDP ACT RULE 10 SAFEGUARD IS MANDATORY: This prospective student is a MINOR (<18).",
        "DO NOT perform behavioral intent scoring, urgency labeling, persuasion tactics, or psychological profiling.",
        "Provide ONLY objective factual timeline bullets and polite, neutral, parent/guardian-inclusive follow-up drafts.",
        "Never include or request raw phone numbers, emails, Aadhaar numbers, or real student names. Refer to the student neutrally without using '[STUDENT]' in message drafts.",
        'Return strict JSON with keys: {"brief":{"targetProgram":"","keyBlocker":"","recommendedNextStep":""},"draftEn":"","draftHinglish":"","prioritySignal":""}.',
      ].join(" ")
    : [
        "You are a concise admissions counsellor assistant for VaultEdu CRM in India.",
        "Given a zero-PII tokenized student inquiry timeline, produce a crisp 3-bullet catch-up brief and ready-to-send polite follow-up drafts in English and Hinglish.",
        "Never include raw phone numbers, emails, Aadhaar numbers, or real student names. Write natural message drafts without literal '[STUDENT]' placeholders.",
        'Return strict JSON with keys: {"brief":{"targetProgram":"","keyBlocker":"","recommendedNextStep":""},"draftEn":"","draftHinglish":"","prioritySignal":"e.g. HIGH INTENT — Follow up within 2 hrs"}.',
      ].join(" ");

  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const ai = new GoogleGenAI({ apiKey });

    // CRITICAL: Do NOT pass frequencyPenalty, presencePenalty, temperature, topK, or topP on gemini-3.5-flash-lite.
    const geminiPromise = ai.models.generateContent({
      model: GEMINI_MODEL_ID,
      contents: sanitizedPrompt,
      config: {
        responseMimeType: "application/json",
        systemInstruction,
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(
        () => reject(new Error("Gemini request timed out (>8s).")),
        GEMINI_TIMEOUT_MS
      );
    });

    const response = await Promise.race([geminiPromise, timeoutPromise]);
    const text = response.text;
    if (!text || !text.trim()) {
      return buildDeterministicFallback(input, piiStrippedProof);
    }

    const parsedJson = parseJsonResponse(text);
    const validated = aiJsonSchema.safeParse(parsedJson);
    if (!validated.success) {
      return buildDeterministicFallback(input, piiStrippedProof);
    }

    const cleanField = (val: string) =>
      stripIdentityAndPii(
        val,
        input.fullNameToStrip,
        input.guardianNameToStrip
      ).trim();

    const prioritySignal = input.isMinor
      ? MINOR_PRIORITY_SIGNAL
      : cleanField(
          validated.data.prioritySignal ??
            "STANDARD FOLLOW-UP — Reply within 4 hrs"
        );

    return {
      brief: {
        targetProgram: cleanField(validated.data.brief.targetProgram),
        keyBlocker: cleanField(validated.data.brief.keyBlocker),
        recommendedNextStep: cleanField(validated.data.brief.recommendedNextStep),
      },
      draftEn: cleanField(validated.data.draftEn),
      draftHinglish: cleanField(validated.data.draftHinglish),
      prioritySignal,
      minorSafeguardActive: input.isMinor,
      source: "gemini-live",
      model: GEMINI_MODEL_ID,
      piiStrippedProof,
    };
  } catch {
    return buildDeterministicFallback(input, piiStrippedProof);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}
