export interface PiiScrubResult {
  redactedText: string;
  redactionCount: number;
  redactedTypes: string[];
}

// Explicit +91 prefixed Indian mobile numbers (matched before Aadhaar so +91XXXXXXXXXX is not treated as 12-digit Aadhaar)
const PLUS_91_PHONE_REGEX =
  /(?<!\w)\+91[\s.-]?[6-9]\d(?:[\s.-]?\d){8}(?!\d)/g;

// 12-digit Aadhaar numbers: XXXX XXXX XXXX, XXXX-XXXX-XXXX, or 12 consecutive digits
const AADHAAR_REGEX = /(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)/g;

// Standard email addresses
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

// Remaining Indian mobile numbers (optional 91 or 0 prefix, or bare 10-digit starting with 6-9)
const INDIAN_PHONE_REGEX =
  /(?<!\d)(?:(?:91|0)[\s.-]?)?[6-9]\d(?:[\s.-]?\d){8}(?!\d)/g;

/**
 * Deterministically detects and redacts Indian mobile numbers, email addresses,
 * and 12-digit Aadhaar numbers from free-text interaction bodies.
 */
export function scrubInlinePII(text: string): PiiScrubResult {
  let redactionCount = 0;
  const redactedTypesSet = new Set<string>();

  const applyRedaction = (
    input: string,
    regex: RegExp,
    replacement: string,
    typeLabel: string
  ): string => {
    return input.replace(regex, () => {
      redactionCount += 1;
      redactedTypesSet.add(typeLabel);
      return replacement;
    });
  };

  let redactedText = text;
  redactedText = applyRedaction(
    redactedText,
    PLUS_91_PHONE_REGEX,
    "[REDACTED-PHONE]",
    "PHONE"
  );
  redactedText = applyRedaction(
    redactedText,
    AADHAAR_REGEX,
    "[REDACTED-AADHAAR]",
    "AADHAAR"
  );
  redactedText = applyRedaction(
    redactedText,
    EMAIL_REGEX,
    "[REDACTED-EMAIL]",
    "EMAIL"
  );
  redactedText = applyRedaction(
    redactedText,
    INDIAN_PHONE_REGEX,
    "[REDACTED-PHONE]",
    "PHONE"
  );

  return {
    redactedText,
    redactionCount,
    redactedTypes: Array.from(redactedTypesSet),
  };
}
