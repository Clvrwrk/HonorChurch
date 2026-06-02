/**
 * GoHighLevel Custom Field IDs and Option Values
 * Location: Honor Church (CyALeAwHJ8XOZYa39Hbf)
 * Last synced: 2026-03-22
 */

export const GHL_LOCATION_ID = 'CyALeAwHJ8XOZYa39Hbf';

// ─── Custom Field IDs ─────────────────────────────────────────────────────────
export const GHL_FIELDS = {
  // Contact / Identity
  CHURCH_NAME:            'a9V21rHTv7dpyMqLufvT', // TEXT
  GIVEN_NAME:             'ZtZzuofDKFIOLLmQ5Pbo', // TEXT
  GENDER:                 'oXJzZiO9U0mYaQ4jsKTL', // SINGLE_OPTIONS
  MARITAL_STATUS:         'WsnLfThYyh6CIFT8jebt', // SINGLE_OPTIONS
  GENERATION:             'O9hjW7dQv4myKn21uhqL', // SINGLE_OPTIONS
  AGE_CLASSIFICATION:     'dgu07LdQZL5567lBofbj', // SINGLE_OPTIONS
  CURRENT_AGE:            'l3arItS668g10aqO2jBr', // NUMERICAL
  GRADE:                  'xWTBr1QsKKNkx2nF9j6s', // SINGLE_OPTIONS

  // Visit / Attendance
  FIRST_VISIT_DATE:       's10rkPpmF2Lu3NNcvuBy', // DATE
  ATTENDANCE_STATUS:      'Q7mBr6PWul9d2HEkD0Vr', // SINGLE_OPTIONS → Pending | Present | No-Show
  SUNDAY_CONFIRMATION:    'vrLpQb5Tr4Tykyju94lT', // SINGLE_OPTIONS → Pending | Confirmed | Declined
  NO_SHOW_COUNT:          'RSNO683W1Ju28qZyhIFm', // NUMERICAL
  NEXT_SCHEDULED_DATE:    'xx5jf9RSqKRUkgu80LCt', // DATE

  // Ministry & Engagement
  MINISTRY_INVOLVEMENT:   'Q6QSFMV8khnkIz1soORW', // MULTIPLE_OPTIONS
  ENGAGEMENT_LEVEL:       'TSmV4Q8ZIq9Dl4ScYUs6', // MULTIPLE_OPTIONS
  VOLUNTEER:              'YEPYN3OwFh2AKSx18pF8', // RADIO

  // Children / Family
  IS_CHILD:               'RPG4Odqahq7GaJQctsnb', // RADIO
  IS_ADULT:               'Va9KRNUPTvbKVo3QGKJR', // RADIO
  PC_CHILD:               'wmeV11D9uPPeTAgRUym6', // RADIO
  SCHOOL_NAME:            'yHkuOtd8Yb932rsBsMP1', // TEXT
  HOUSEHOLD_ID:           'uucUDeVIsnN3y4REF75k', // TEXT
  HOUSEHOLD_NAME:         'vL8M4tUImlnrqiD8xMZw', // TEXT

  // Health / Accessibility
  DIETARY_PREFERENCE:     'R4GG1pmPJJPSUaVduFq2', // MULTIPLE_OPTIONS
  PHYSICAL_MOBILITY:      'uxzbz6mzRAXezmOOuJgK', // MULTIPLE_OPTIONS
  CAREGIVER_NEEDS:        'ekgTsNv3TvexjgYpNo8b', // MULTIPLE_OPTIONS
  MEDICAL_NOTE:           'bZndUTNzP05aHyUd4G1F', // LARGE_TEXT

  // Spiritual
  BAPTIZED:               'h9hv9QG5qD3eivJpGYUj', // RADIO
  BAPTISM_DATE:           'iS9fFcUD7oq75GekAijJ', // DATE

  // Source / CRM
  VISIT_SOURCE:           'VK65dEBnBdyRVnNRFwVC', // TEXT
  CONNECTION_INTEREST:    '8YhjwPsSlrj6Mtq5KYC0', // TEXT
  PRAYER_REQUEST:         'OJjYUKeCtoclMyEb0bGg', // LARGE_TEXT
  CARE_NOTES:             'Z6eDsA28HaKGJ0yW0qSH', // LARGE_TEXT

  // Planning Center
  PC_PERSON_ID:           'lXlDBsnn1Fd4G6DFRAp9', // TEXT
} as const;

// ─── Option Values for SINGLE_OPTIONS / MULTIPLE_OPTIONS fields ───────────────

export const GENDER_OPTIONS = ['Male', 'Female'] as const;

export const MARITAL_STATUS_OPTIONS = ['Married', 'Single', 'Divorced', 'Widowed'] as const;

export const GENERATION_OPTIONS = [
  'Silent Gen 1928-1945',
  'Boomer 1946-1964',
  'Gen X 1965-1980',
  'Millennial (Y) 1981-1996',
  'Gen Z 1997-2012',
  'Gen Alpha 2013-2025+',
] as const;

export const AGE_CLASSIFICATION_OPTIONS = [
  'Infant 0-2',
  'Child 3-10',
  'Youth 11-13',
  'Teen 14-17',
  'Young Adult 18-29',
  'Adult 30-64',
  'Senior 65+',
] as const;

export const ATTENDANCE_STATUS_OPTIONS = ['Pending', 'Present', 'No-Show'] as const;

export const SUNDAY_CONFIRMATION_OPTIONS = ['Pending', 'Confirmed', 'Declined'] as const;

export const GRADE_OPTIONS = [
  'Kindergarten', 'First Grade', 'Second Grade', 'Third Grade',
  'Fourth Grade', 'Fifth Grade', 'Sixth Grade', 'Seventh Grade',
  'Eighth Grade', 'Ninth Grade', 'Tenth Grade', 'Eleventh Grade',
  'Twelfth Grade', 'College Freshman', 'College Sophmore',
  'College Junior', 'College Senior', 'Post Graduate', 'Doctorate',
] as const;

export const MINISTRY_INVOLVEMENT_OPTIONS = [
  'Kids', 'Youth', 'Tech', 'Worship', 'Hospitality', 'Missions', 'Leadership', 'Staff',
] as const;

export const ENGAGEMENT_LEVEL_OPTIONS = [
  'Attendee', 'Member', 'Volunteer', 'Leader', 'Staff',
] as const;

export const DIETARY_PREFERENCE_OPTIONS = [
  'Vegetarian', 'Gluten-Fee (GF)', 'Vegan', 'Dairy-Free / Lactose-Intolerant',
  'Nut-Free', 'Keto / Low-Carb', 'Halal', 'Pescetarian', 'Kosher',
  'Plant-Forward / Flexitarian',
] as const;

// ─── Service Times ─────────────────────────────────────────────────────────────
export const SERVICE_TIMES = [
  { value: '9:00 AM', label: 'Morning Service — 9:00 AM' },
  { value: '11:00 AM', label: 'Main Service — 11:00 AM' },
] as const;

// ─── Ministry Auto-Assignment ──────────────────────────────────────────────────
export function getMinistryForAge(age: number): string {
  if (age < 2)  return 'Nursery (0-23 months)';
  if (age <= 4) return 'Preschool (2-4 years)';
  if (age <= 10) return 'Elementary (K-5th grade)';
  if (age <= 13) return 'Middle School (6-8th grade)';
  if (age <= 18) return 'High School (9-12th grade)';
  return 'Adult Ministry';
}

export function getGeneration(birthYear: number): string {
  if (birthYear >= 1928 && birthYear <= 1945) return 'Silent Gen 1928-1945';
  if (birthYear >= 1946 && birthYear <= 1964) return 'Boomer 1946-1964';
  if (birthYear >= 1965 && birthYear <= 1980) return 'Gen X 1965-1980';
  if (birthYear >= 1981 && birthYear <= 1996) return 'Millennial (Y) 1981-1996';
  if (birthYear >= 1997 && birthYear <= 2012) return 'Gen Z 1997-2012';
  return 'Gen Alpha 2013-2025+';
}

export function getAgeClassification(age: number): string {
  if (age <= 2)  return 'Infant 0-2';
  if (age <= 10) return 'Child 3-10';
  if (age <= 13) return 'Youth 11-13';
  if (age <= 17) return 'Teen 14-17';
  if (age <= 29) return 'Young Adult 18-29';
  if (age <= 64) return 'Adult 30-64';
  return 'Senior 65+';
}

// ─── VIP Form Tags ─────────────────────────────────────────────────────────────
export const VIP_TAGS = {
  NEW_GUEST: 'new-guest',
  PLAN_YOUR_VISIT: 'plan-your-visit',
  HAS_CHILDREN: 'has-children',
  FIRST_TIME: 'first-time-visitor',
  RETURNING: 'returning-visitor',
  VIP_REGISTERED: 'vip-registered',
} as const;
