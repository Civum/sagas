import type { ClaimReference, Excerpt } from "@sagas/contracts";

/**
 * Evidence extraction (S9): suggests the dates, places and people named in a
 * claim's text, as claimReference for the contributor to confirm.
 *
 *   findReferences("It opened in 1948 on Mill Road")
 *   // -> date "1948", place "Mill Road", both `status: "suggested"`
 *
 */

// `record` needs the graph to link to, and this only sees text
export type ExtractedKind = Exclude<ClaimReference["kind"], "record">;

interface Pattern {
  kind: ExtractedKind;
  regex: RegExp;
}

// A match before overlaps are settled. Positions are characters in the text.
interface Candidate {
  kind: ExtractedKind;
  start: number;
  end: number;
}

// 1700–2099 -> other four-digit numbers are more likely counts or house numbers
const YEAR = String.raw`(?:1[7-9]\d\d|20\d\d)`;
const MONTH = String.raw`(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan\.?|Feb\.?|Mar\.?|Apr\.?|Jun\.?|Jul\.?|Aug\.?|Sept?\.?|Oct\.?|Nov\.?|Dec\.?)`;
const DAY = String.raw`\d{1,2}(?:st|nd|rd|th)?`; // "3" or "3rd"

// the day and month of a date written in numbers: 1–31 and 1–12, with or without 0
const NUM_DAY = String.raw`(?:0?[1-9]|[12]\d|3[01])`;
const NUM_MONTH = String.raw`(?:0?[1-9]|1[0-2])`;

const DECADE_WORD = String.raw`(?:twenties|thirties|forties|fifties|sixties|seventies|eighties|nineties)`;

// the word that ends a street name
const STREET = String.raw`(?:Street|St\.|Road|Rd\.?|Avenue|Ave\.?|Boulevard|Blvd\.?|Lane|Ln\.?|Drive|Dr\.|Way|Place|Pl\.|Court|Ct\.|Highway|Hwy\.?|Alley|Parkway|Square|Terrace)`;

// one word of a place name: capitalized ("Mill", "Fourth") or numbered ("9th")
const NAME = String.raw`(?:[A-Z][a-z'’]+|\d{1,3}(?:st|nd|rd|th))`;

// a word in front of a date that changes what it says: "around 1950", "until 1958"
const HEDGE = String.raw`(?:around|about|circa|c\.|ca\.|approximately|roughly|before|after|by|until|till|since|early|mid|late)`;

// a word after a date that changes what it says: "1956 or later"
const AFTER_HEDGE = /^\s+or\s+(?:later|earlier|so|after|before)\b/i;
const BEFORE_HEDGE = new RegExp(String.raw`(?<![\w.])${HEDGE}\s+$`, "i");

// a person is only suggested with one of these in front
const TITLE = String.raw`(?:Mr\.?|Mrs\.?|Ms\.?|Miss|Dr\.?|Rev\.?|Fr\.?|Sister|Brother|Aunt|Uncle|Grandma|Grandpa|Grandmother|Grandfather)`;

// one word of a person's name, allowing "O'Neil" and "Smith-Jones"
const PERSON_WORD = String.raw`[A-Z][a-z'’-]+`;

// order does not matter, overlaps are settled afterward, longest first
const PATTERNS: Pattern[] = [
  // "March 3, 1948", "Mar. 3rd 1948"
  {
    kind: "date",
    regex: new RegExp(String.raw`\b${MONTH}\s+${DAY},?\s+${YEAR}\b`, "g"),
  },
  // "3 March 1948"
  {
    kind: "date",
    regex: new RegExp(String.raw`\b${DAY}\s+${MONTH},?\s+${YEAR}\b`, "g"),
  },
  // "March 1948", "March of 1948"
  {
    kind: "date",
    regex: new RegExp(String.raw`\b${MONTH}\s+(?:of\s+)?${YEAR}\b`, "g"),
  },
  // "12.3.2003", "03/12/2003", "12-3-2003"
  {
    kind: "date",
    regex: new RegExp(
      String.raw`(?<![\d./-])(?:${NUM_DAY}([./-])${NUM_MONTH}\1|${NUM_MONTH}([./-])${NUM_DAY}\2)${YEAR}(?![\d]|[./-]\d)`,
      "g",
    ),
  },
  // "2003-03-12", "2003/03/12"
  {
    kind: "date",
    regex: new RegExp(
      String.raw`(?<![\d./-])${YEAR}([./-])${NUM_MONTH}\1${NUM_DAY}(?![\d]|[./-]\d)`,
      "g",
    ),
  },
  // "1940s", "1940's"
  {
    kind: "date",
    regex: new RegExp(String.raw`\b(?:1[7-9]\d0|20\d0)'?s\b`, "g"),
  },
  // "'40s"
  { kind: "date", regex: /(?<![\w'’])['’]\d0s\b/g },
  // "the (early) sixties". Needs "the", since "her sixties" is an age.
  {
    kind: "date",
    regex: new RegExp(
      String.raw`\bthe\s+(?:(?:early|mid|late)[\s-])?${DECADE_WORD}\b`,
      "gi",
    ),
  },
  // a bare year, but not inside a longer number, a price or an ordinal
  {
    kind: "date",
    regex: new RegExp(
      String.raw`(?<![\d.,$#£€])\b${YEAR}\b(?![.,]\d|\d|(?:st|nd|rd|th)\b)`,
      "g",
    ),
  },
  // "the corner of Fourth and Main", as the docs mark it
  {
    kind: "place",
    regex: new RegExp(
      String.raw`\b(?:[Tt]he\s+)?corner of\s+${NAME}(?:\s+${NAME})?\s+and\s+${NAME}(?:\s+${NAME})?`,
      "g",
    ),
  },
  // "Mill Road", "North 9th Street". A leading "The" is trimmed later.
  {
    kind: "place",
    regex: new RegExp(String.raw`\b(?:${NAME}\s+){1,3}${STREET}(?![\w])`, "g"),
  },
  // "Mr. Ferris", "Aunt Rose Delgado"
  {
    kind: "person",
    regex: new RegExp(
      String.raw`\b${TITLE}\s+${PERSON_WORD}(?:\s+${PERSON_WORD})?`,
      "g",
    ),
  },
];

// capitalized words that sit in front of a place name without being part of it
const LEADING_NOT_PART_OF_PLACE = new Set(
  "The A An This That These Those On In At Near Off Along Down Up From To By Past Across Our My His Her Their Its It We They He She I".split(
    " ",
  ),
);

// Extraction ------------------------------------------------------------

// "The Mill Road" -> "Mill Road"
function trimPlace(text: string, place: Candidate): Candidate | undefined {
  const placeText = text.slice(place.start, place.end);
  const words = [...placeText.matchAll(/\S+/g)];

  // the first word that is part of the name, after any "The" or "On"
  const firstNameWord = words.findIndex(
    (word) => !LEADING_NOT_PART_OF_PLACE.has(word[0]),
  );

  const lastWord = words.length - 1;
  if (firstNameWord === -1 || firstNameWord === lastWord) return undefined;

  const start = place.start + (words[firstNameWord]?.index ?? 0);
  return { ...place, start };
}

// "1950" -> "around 1950", "1956" -> "1956 or later"
function widenDate(text: string, date: Candidate): Candidate {
  const before = BEFORE_HEDGE.exec(text.slice(0, date.start));
  const after = AFTER_HEDGE.exec(text.slice(date.end));

  const start = before ? before.index : date.start;
  const end = after ? date.end + after[0].length : date.end;
  return { ...date, start, end };
}

// every match of every pattern, overlaps included
function candidates(text: string): Candidate[] {
  const found: Candidate[] = [];

  for (const { kind, regex } of PATTERNS) {
    for (const match of text.matchAll(regex)) {
      const start = match.index;
      const end = start + match[0].length;
      const candidate: Candidate = { kind, start, end };

      // a place may lose leading words, or be dropped entirely
      if (kind === "place") {
        const place = trimPlace(text, candidate);
        if (place) found.push(place);
        continue;
      }

      // a date keeps the hedge around it
      if (kind === "date") {
        found.push(widenDate(text, candidate));
        continue;
      }

      found.push(candidate);
    }
  }

  return found;
}

// longest wins, so "March 3, 1948" is one date, not a date and a year
function withoutOverlaps(found: Candidate[]): Candidate[] {
  // longest first, and leftmost first when two are the same length
  const longestFirst = [...found].sort((a, b) => {
    const lengthA = a.end - a.start;
    const lengthB = b.end - b.start;
    return lengthB - lengthA || a.start - b.start;
  });
  const kept: Candidate[] = [];

  for (const candidate of longestFirst) {
    // two overlap when each one starts before the other ends
    const isFree = !kept.some(
      (k) => candidate.start < k.end && k.start < candidate.end,
    );
    if (isFree) kept.push(candidate);
  }

  // back into reading order
  kept.sort((a, b) => a.start - b.start);
  return kept;
}

/** References in reading order. Repeated words give one each, and no matches give []. */
export function findReferences(text: string): ClaimReference[] {
  const matches = candidates(text);
  const kept = withoutOverlaps(matches);
  const references: ClaimReference[] = [];

  for (const { kind, start, end } of kept) {
    const excerpt: Excerpt = { start, end, text: text.slice(start, end) };
    references.push({ kind, excerpt, status: "suggested" });
  }

  return references;
}
