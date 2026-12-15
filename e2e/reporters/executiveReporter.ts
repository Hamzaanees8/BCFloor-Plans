import fs from 'fs';
import path from 'path';
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestResult,
} from '@playwright/test/reporter';

interface ExecutiveReporterOptions {
  outputFile?: string;
  title?: string;
  subtitle?: string;
}

interface CapturedScreenshot {
  name: string;
  dataUri: string;
}

interface QaDiagnostics {
  consoleErrors: string[];
  pageErrors: string[];
  failedApiCalls: string[];
  apiTransactions: Array<{
    method: string;
    url: string;
    status: number;
    summary: string;
  }>;
}

interface CapturedCase {
  caseId: string;
  area: string;
  role: string;
  title: string;
  summary: string;
  preconditions: string;
  expectedResult: string;
  status: 'passed' | 'failed' | 'skipped' | 'timedOut' | 'interrupted';
  hasWarnings: boolean;
  durationMs: number;
  steps: Array<{ title: string; status: 'passed' | 'failed' }>;
  screenshots: CapturedScreenshot[];
  diagnostics?: QaDiagnostics;
  tracePath?: string;
  errorMessage?: string;
}

interface BusinessMetadata {
  preconditions: string;
  expectedResult: string;
}

const BUSINESS_DETAILS: Record<string, BusinessMetadata> = {
  'UI-01': {
    preconditions:
      'Open the public Agent Book-Now link while signed out. At least one appointment should already be booked for the photographer (Victor Alpha) 5 days from today.',
    expectedResult:
      'Guest signs in seamlessly on Step 2, existing booked slots are blocked from selection, an open slot can be selected, and the order submits with confirmation.',
  },
  'UI-02': {
    preconditions:
      'Signed in as an Agent. Creating a new order for a 2,000 sq. ft. Downtown Vancouver home with two services (HDR Photos + Floor Plan).',
    expectedResult:
      'Both services receive valid, non-overlapping time slots on the Schedule calendar and the multi-service order submits successfully.',
  },
  'UI-03': {
    preconditions:
      'Signed in as an Agent. Selecting a 60-minute service (HDR Photos) on a day that has existing bookings and short gaps.',
    expectedResult:
      'The Agent cannot override duration rules; Schedule Override is hidden and only full-duration available slots can be selected.',
  },
  'UI-04': {
    preconditions:
      'Signed in as an Agent. Floor Plan service configured at 45 mins base for 1,500 sq. ft. + 30 mins per additional 1,000 sq. ft.; property size entered as 3,500 sq. ft.',
    expectedResult:
      'System automatically calculates 105 minutes on the Schedule step and reserves a 105-minute afternoon appointment block.',
  },
  'UI-05': {
    preconditions:
      'Signed in as an Agent. Photographer has an active booking, a recurring break, and a private Google Calendar event on their schedule.',
    expectedResult:
      'Private event titles, break labels, travel labels, and Admin override switches stay completely hidden; unavailable periods appear generically as Booked.',
  },
  'UI-06': {
    preconditions:
      'Signed in as an Agent. Property is in Downtown Vancouver; vendor Vanessa Beta is restricted to a Surrey service-area polygon.',
    expectedResult:
      'Vanessa Beta is excluded from the Agent vendor list and Schedule Override is unavailable.',
  },
  'UI-07': {
    preconditions:
      'Signed in as Admin. Property is in Downtown Vancouver; out-of-area vendor Vanessa Beta is initially hidden.',
    expectedResult:
      'Enabling Schedule Override unlocks Vanessa Beta in the vendor dropdown and allows the Admin to submit the booking.',
  },
  'UI-08': {
    preconditions:
      'Compare both Admin and Agent views on a date that already has a confirmed booking.',
    expectedResult:
      'Admin sees the red trim (×) button on booked blocks to adjust or shorten slots; Agents never see the trim button.',
  },
  'UI-09': {
    preconditions:
      'Signed in as Admin. Selecting a 60-minute service for a photographer.',
    expectedResult:
      'Admin can select as little as a single 15-minute slot without being blocked by the full-duration requirement.',
  },
  'UI-10': {
    preconditions:
      'Signed in as Admin. Day has an existing 10:00–11:00 AM appointment at a different property, creating yellow Travel Adjustment buffer blocks next to the booking.',
    expectedResult:
      'Admin sees the Travel Adjustment buffer blocks and receives an override confirmation prompt when selecting a slot inside the buffer.',
  },
  'UI-11': {
    preconditions:
      'Signed in as Admin. Portal setting allows booking through lunch; photographer has a recurring 12:00–1:00 PM lunch break.',
    expectedResult:
      'Admin sees Vendor Break blocks on the Schedule calendar and can select a slot over lunch when needed.',
  },
  'UI-12': {
    preconditions:
      'Signed in as Admin. An existing order exists with an appointment date in the past (5 days ago).',
    expectedResult:
      'Admin can open the past order in Edit mode and adjust its Schedule tab without being locked out.',
  },
  'UI-13': {
    preconditions:
      'Signed in as Admin on the main Calendar view with at least one scheduled booking.',
    expectedResult:
      'Right-clicking a booking opens Edit Time & Duration; entering an end time earlier than start time is blocked with a validation error.',
  },
  'UI-14': {
    preconditions:
      'Signed in as Admin or Agent on Property -> Services -> Schedule.',
    expectedResult:
      'Services and categories load consistently without duplicates, enabling smooth progression into booking.',
  },
  'UI-15': {
    preconditions:
      'Simulated slow internet connection on the Schedule step while selecting an available time slot.',
    expectedResult:
      'Double-clicking an available slot does not duplicate appointment blocks or corrupt the selected time duration.',
  },
  'UI-16': {
    preconditions:
      'A previously booked 2:00–3:00 PM appointment 5 days from today has been cancelled.',
    expectedResult:
      'Cancelled slot is released immediately and no longer blocks new bookings during that time window.',
  },
  'UI-17': {
    preconditions:
      'Two Agents open the same date and photographer simultaneously; Agent A completes and submits the first slot before Agent B submits the exact same slot.',
    expectedResult:
      'Agent A succeeds cleanly, while Agent B’s duplicate submission is rejected by conflict protection instead of double-booking.',
  },
  'UI-18': {
    preconditions:
      'Photographer has a confirmed 10:00–11:00 AM shoot at one Vancouver property; Agent books a second Vancouver property on the same day.',
    expectedResult:
      'Schedule calendar calculates travel time between the two properties and blocks insufficient adjacent buffer slots.',
  },
  'UI-19': {
    preconditions:
      'Two properties share the same street name ("100 Robson St") but are in different cities (Vancouver vs. Burnaby).',
    expectedResult:
      'System treats them as separate addresses and applies proper travel-buffer checks rather than merging them into one property.',
  },
  'UI-20': {
    preconditions:
      'Selected service is configured with travel not required (e.g., Virtual Staging).',
    expectedResult:
      'No time slot is required on Schedule; selecting a vendor allows immediate progression and clean order submission.',
  },
  'UI-21': {
    preconditions:
      'Signed in as Agent creating a Vancouver listing.',
    expectedResult:
      'Vendor travel distances load accurately without missing-location or map errors.',
  },
  'UI-22': {
    preconditions:
      'Photographer Charlie has no saved home/starting address in his profile; Schedule Override is enabled to inspect all vendors.',
    expectedResult:
      'Selecting Charlie on Schedule does not trigger invalid map requests or console crashes.',
  },
  'UI-23': {
    preconditions:
      'Agent types and switches the property address multiple times on Step 1 before advancing to Services and Schedule.',
    expectedResult:
      'Availability calculation uses the latest confirmed address cleanly without stalling.',
  },
  'UI-24': {
    preconditions:
      'Signed in as Admin visiting Vendor Billing.',
    expectedResult:
      'Vendor mileage and billing tables load cleanly without Google Maps element-limit errors.',
  },
  'UI-25': {
    preconditions:
      'Photographer has a one-time break scheduled 5 days from today (3:30–4:30 PM); checking availability 6 days from today.',
    expectedResult:
      'The one-time break only blocks its own date and does not block 3:30 PM on the following day.',
  },
  'UI-26': {
    preconditions:
      'Photographer has a multi-day time-off block scheduled 10 to 12 days from today.',
    expectedResult:
      'Month view displays the multi-day time-off clearly across the scheduled days without visual glitches.',
  },
  'UI-27': {
    preconditions:
      'Signed in as Admin using a Pacific Time browser on the main Calendar screen.',
    expectedResult:
      'Opening Add Time Off, choosing Victor Alpha, and saving 3:00–4:00 PM saves cleanly with no timezone shift.',
  },
  'UI-28': {
    preconditions:
      'Photographer Victor Alpha works Monday–Friday (Saturday/Sunday off) with a daily 12:00–1:00 PM lunch break.',
    expectedResult:
      'Weekly calendar displays recurring lunch breaks only on working days and not on days off.',
  },
  'UI-29': {
    preconditions:
      'Signed in as Admin on Weekly Calendar while Victor Alpha has both breaks and an external Google Calendar event.',
    expectedResult:
      'Turning "Show Breaks" OFF hides internal breaks while keeping external Google Calendar appointments visible and properly labeled.',
  },
  'UI-30': {
    preconditions:
      'Signed in as Admin on Weekly Calendar with existing scheduled appointments.',
    expectedResult:
      'Right-clicking an appointment opens Quick Reassign / Swap with both Reassign vendor dropdown and Swap tab functional.',
  },
  'UI-31': {
    preconditions:
      'Signed in as Admin in Pacific Time (America/Vancouver) with an upcoming appointment scheduled later today.',
    expectedResult:
      'Opening Quick Reassign / Swap does not falsely mark today’s upcoming appointment as being in the past.',
  },
  'UI-32': {
    preconditions:
      'Admin is viewing from Eastern Time (America/Toronto) while booking a Vancouver property.',
    expectedResult:
      'Vancouver availability slots appear in the property’s local schedule without shifting out of business hours.',
  },
  'UI-33': {
    preconditions:
      'Signed in as Admin on Schedule for a day where the photographer has an external private Google Calendar appointment; Admin turns ON Schedule Override.',
    expectedResult:
      'By business policy, external private Google Calendar events remain protected and cannot be clicked or overridden even with Schedule Override ON.',
  },
  'UI-34': {
    preconditions:
      'Signed in as Agent; "Allow appointments to book through lunch time" is turned OFF in Portal Settings; 3,500 sq. ft. Floor Plan requires 105 minutes.',
    expectedResult:
      'Pre-lunch gaps shorter than 105 minutes cannot be booked by Agents (either hidden or marked grey Unavailable); full afternoon slots remain bookable.',
  },
  'UI-35': {
    preconditions:
      'Admin is located in Eastern Time (America/Toronto) booking a Vancouver property with cutoff/same-day rules configured.',
    expectedResult:
      'Same-day availability and cutoff timing follow Vancouver (Pacific Time), not the browser’s Toronto clock.',
  },
  'UI-36': {
    preconditions:
      'Signed in as Agent booking a Twilight Shoot 7 days from today for a Vancouver property.',
    expectedResult:
      'System computes the sunset twilight window for that date and lets the Agent select a valid twilight slot and submit the order.',
  },
  'UI-37': {
    preconditions:
      'Signed in as Admin opening an active upcoming order in Edit mode without moving it onto another vendor’s booking.',
    expectedResult:
      'Saving the edited order succeeds without falsely triggering a conflict against its own existing appointment slot.',
  },
  'UI-38': {
    preconditions:
      'A newly created booking 9 days from today is cancelled before checking availability again for the same date and photographer.',
    expectedResult:
      'Cancelling the order immediately releases its slot back to available so a new order can book that date.',
  },
  'UI-39': {
    preconditions:
      'Signed in as Admin on Weekly Calendar viewing next week’s confirmed booking (e.g., 10:00–11:00 AM).',
    expectedResult:
      'Selecting an alternate vendor in Quick Reassign and confirming sends the reassignment cleanly and completes without errors.',
  },
  'UI-40': {
    preconditions:
      'Photographer has an all-day private Google Calendar event blocked 8 days from today.',
    expectedResult:
      'Day 8 shows the all-day external block as unbookable, while Day 9 stays completely open with no date-boundary bleed.',
  },
  'UI-41': {
    preconditions:
      'Photographer Victor Alpha has an existing 9:00–10:00 AM shoot at 100 Robson St; new property is 55 minutes away by Google Maps.',
    expectedResult:
      'Full 60-minute rounded travel buffer blocks 10:00–10:45 AM for Agents (eliminating the old 30-min bug) and labels those slots as Travel Adjustment (60m) for Admins.',
  },
  'UI-42': {
    preconditions:
      'Photographer has a 3:00–4:00 PM booking 42 minutes away (45-min rounded buffer); Agent schedules a 60-minute service before it.',
    expectedResult:
      '1:15–2:15 PM (leaving 45 mins) remains bookable, while 1:30–2:30 PM (only 30 mins before 3:00 PM) is automatically blocked.',
  },
  'UI-43': {
    preconditions:
      'Photographer finishes a 9:00–10:00 AM shoot at 100 Robson St; compare rebooking at 100 Robson St vs. a nearby property 10 minutes away.',
    expectedResult:
      'Same-property booking opens 10:00 AM immediately (0m buffer), whereas a nearby 10-minute drive enforces a 15-minute minimum buffer starting at 10:15 AM.',
  },
  'UI-44': {
    preconditions:
      'Agent adds two services (HDR Photos + Floor Plan) on the same order for one property and schedules Victor Alpha back-to-back.',
    expectedResult:
      'Second service books immediately after the first with 0-min travel buffer and submits accurate home and same-property travel metrics with order confirmation.',
  },
  'UI-45': {
    preconditions:
      'Clean workday with no morning bookings; photographer lives 28 minutes from the property.',
    expectedResult:
      'Morning 9:00 AM slot remains available for booking without being pushed back by the home commute.',
  },
  'UI-46': {
    preconditions:
      'Photographer max commute limit is 120 minutes and driving distance from home is 145 minutes.',
    expectedResult:
      'Agents see zero bookable slots for the over-commute photographer on that date, while Admins still retain full scheduling flexibility.',
  },
  'UI-47': {
    preconditions:
      'Photographer has a 9:00–10:00 AM Google Calendar event in Burnaby (26m away -> 30m buffer) and a duplicate synced Order #99999 entry at 2:00 PM.',
    expectedResult:
      '10:00–10:30 AM shows a 30-min travel buffer from Burnaby, while the synced Order #99999 summary is deduplicated so 2:00 PM stays available.',
  },
  'UI-48': {
    preconditions:
      'Photographer has a 2:00–3:00 PM private Google Calendar event with no address saved.',
    expectedResult:
      'System applies a conservative 60-minute safety buffer both before (1:00–2:00 PM) and after (3:00–4:00 PM) the event.',
  },
  'UI-49': {
    preconditions:
      'Recommend Best Time is switched ON while an upcoming shoot exists 12 minutes away inside the next 7 days.',
    expectedResult:
      'Best Nearby Times lists the 10:15 AM clustered slot; clicking it jumps directly to that future date and selects the appointment.',
  },
  'UI-50': {
    preconditions:
      'No nearby shoots exist in Days 1–7, while a nearby shoot exists in Days 8–14.',
    expectedResult:
      'Initial 7-day scan shows Search Days 8–14 button; clicking it reveals week-2 recommendations and selects the slot in one click.',
  },
  'UI-51': {
    preconditions:
      'Booking Twilight Shoot on a day where a cross-town shoot (55m drive -> 60m buffer) ends 15 minutes before the sunset window.',
    expectedResult:
      'Early sunset slots requiring impossible cross-town travel are blocked with a 60m travel adjustment.',
  },
  'UI-52': {
    preconditions:
      'Agent enables Recommend Best Time on a Twilight Shoot when Day A has a mid-day shoot and Day B has a nearby late-afternoon shoot ending before sunset.',
    expectedResult:
      'Mid-day Day A slots are excluded, Day B sunset slot is recommended and selected, and order submission succeeds cleanly.',
  },
  'UI-53': {
    preconditions:
      'Compare Schedule screen with Recommend Best Time enabled for Admin vs. Agent.',
    expectedResult:
      'Admin sees color legend, drive minutes, and adjacent booking details; Agent sees a clean, simple calendar with zero internal clutter.',
  },
  'UI-54': {
    preconditions:
      'Google Maps Distance Matrix returns an OVER_QUERY_LIMIT failure while a 9:00–10:00 AM shoot exists at another property.',
    expectedResult:
      'Scheduler applies a conservative 30-minute fallback buffer gracefully without crashing and notifies Admin via a fallback banner.',
  },
  'UI-55': {
    preconditions:
      'Photographer has consecutive-only booking rule enabled and an existing 9:00–10:00 AM shoot 22 minutes away (30m buffer).',
    expectedResult:
      'Calendar restricts post-booking start strictly to 10:30 AM instead of offering unrelated afternoon slots.',
  },
  'UI-56': {
    preconditions:
      'Agent enables Recommend Best Time, picks a suggested future date, toggles off, switches date, and replaces the appointment.',
    expectedResult:
      'Previous selection clears cleanly with zero orphaned 15-minute slots and exact 60-minute total duration preserved.',
  },
};

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function humanizeBusinessText(input: string): string {
  if (!input) return '';
  let text = String(input);

  // Convert relative seeded date shorthand like "future seeded T+5 booking", "seeded T+5", "T+5", "T-5"
  text = text.replace(/\bfuture seeded T\+(\d+) booking\b/gi, 'upcoming booking ($1 days from today)');
  text = text.replace(/\bseeded T\+(\d+)\b/gi, 'scheduled test date ($1 days from today)');
  text = text.replace(/\bT\+(\d+)\b/g, '$1 days from today');
  text = text.replace(/\bT-(\d+)\b/g, '$1 days ago');

  // Replace raw API endpoint verbs/paths with readable business actions
  text = text.replace(/\bsubmits POST \/api\/orders\/slots\/\{uuid\}\/reassign\b/gi, 'submits the vendor reassignment');
  text = text.replace(/\bsaves to POST \/api\/vendor-breaks\/add\b/gi, 'saves the new vendor break');
  text = text.replace(/\bPOST \/api\/orders\/slots\/\{uuid\}\/reassign\b/gi, 'the vendor reassignment');
  text = text.replace(/\bPOST \/api\/orders\/\{uuid\}\/cancel\b/gi, 'order cancellation');
  text = text.replace(/\bPOST \/api\/orders\/\{uuid\}\b/gi, 'saving the order');
  text = text.replace(/\bPOST \/api\/orders\b/gi, 'order submission');
  text = text.replace(/\bGET \/api\/order-slots\b/gi, 'calendar availability');
  text = text.replace(/\bGET \/api\/orders\b/gi, 'order list');
  text = text.replace(/\/api\/vendor-breaks\/add/gi, 'the Save Break action');
  text = text.replace(/\/api\/[a-z0-9\-_/{}*]+/gi, 'the server');

  // Replace technical test/UI jargon with client-friendly terms
  text = text.replace(/\bHTTP 200\/201\b/gi, 'order confirmation');
  text = text.replace(/\bHTTP 409\/422\b/gi, 'conflict protection');
  text = text.replace(/\b409\/422 conflict\b/gi, 'booking conflict error');
  text = text.replace(/\bHTTP \d{3}\b/gi, 'response');
  text = text.replace(/\bFullCalendar\b/gi, 'booking calendar');
  text = text.replace(/\bOneDayCalendar\b/gi, 'Schedule calendar');
  text = text.replace(/\bBigCalendar\b/gi, 'Main calendar');
  text = text.replace(/\ballow_booking_through_lunch\s*=\s*false\b/gi, '"Allow booking through lunch" disabled');
  text = text.replace(/\ballow_booking_through_lunch\b/gi, '"Allow booking through lunch" setting');
  text = text.replace(/\bis_travel_required\s*=\s*false\b/gi, 'travel not required');
  text = text.replace(/\bschedule_override\b/gi, 'Schedule Override');
  text = text.replace(/\b\(?\\?isEdit=true\)?/gi, '(Edit Order screen)');
  text = text.replace(/\bmocked\b/gi, 'simulated');
  text = text.replace(/\bseeded\b/gi, 'test');
  text = text.replace(/\b\.rbc-event\b/gi, 'calendar appointment');
  text = text.replace(/\bslot-available\b/gi, 'available time slot');
  text = text.replace(/\bslot-selected\b/gi, 'selected time slot');
  text = text.replace(/\bslot-external-event\b/gi, 'external calendar event');
  text = text.replace(/\bslot-unavailable\b/gi, 'Unavailable');
  text = text.replace(/\bslot-travel-adjustment\b/gi, 'travel adjustment block');
  text = text.replace(/\bbuffer_minutes\b/gi, 'travel buffer minutes');
  text = text.replace(/\bcommute_minutes\b/gi, 'max commute limit');
  text = text.replace(/\bpointer-events-none\b/gi, 'locked / disabled');
  text = text.replace(/\bGoogle MAX_ELEMENTS_EXCEEDED errors\b/gi, 'Google Maps distance limit errors');
  text = text.replace(/\b"undefined,undefined" map requests\b/gi, 'broken map location lookups');
  text = text.replace(/\bvia API\b/gi, '');
  text = text.replace(/\s{2,}/g, ' ').trim();

  return text;
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function getAnnotation(test: TestCase, type: string, fallback = ''): string {
  const found = test.annotations.find((a) => a.type === type);
  return found?.description?.trim() || fallback;
}

export default class ExecutiveReporter implements Reporter {
  private options: Required<ExecutiveReporterOptions>;
  private cases: CapturedCase[] = [];
  private startTime = Date.now();
  private baseUrl = '';

  constructor(options: ExecutiveReporterOptions = {}) {
    this.options = {
      outputFile: options.outputFile || 'e2e-reports/client-summary.html',
      title: options.title || 'Booking & Scheduling — Client QA Verification Report',
      subtitle:
        options.subtitle ||
        'Step-by-step verification summary of booking workflows, scheduling rules, and conflict protections',
    };
  }

  onBegin(config: FullConfig, _suite: Suite): void {
    this.startTime = Date.now();
    this.baseUrl =
      (config.projects[0]?.use?.baseURL as string) ||
      process.env.E2E_BASE_URL ||
      'http://localhost:3000';
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const parentGroup = test.parent?.title || 'General Verification';
    const caseId = getAnnotation(test, 'caseId', '');
    const area = getAnnotation(test, 'area', parentGroup);
    const role = getAnnotation(test, 'role', 'All Users');
    const rawSummary = getAnnotation(test, 'summary', '');
    const meta = BUSINESS_DETAILS[caseId];

    const steps: Array<{ title: string; status: 'passed' | 'failed' }> = [];
    for (const step of result.steps) {
      if (step.category === 'test.step') {
        steps.push({
          title: humanizeBusinessText(step.title),
          status: step.error ? 'failed' : 'passed',
        });
      }
    }

    const screenshots: CapturedScreenshot[] = [];
    let diagnostics: QaDiagnostics | undefined;
    let tracePath: string | undefined;

    for (const att of result.attachments) {
      if (att.name === 'qa-diagnostics.json') {
        try {
          const raw = att.body
            ? att.body.toString('utf-8')
            : att.path && fs.existsSync(att.path)
            ? fs.readFileSync(att.path, 'utf-8')
            : '';
          if (raw) diagnostics = JSON.parse(raw) as QaDiagnostics;
        } catch {
          // ignore invalid JSON
        }
        continue;
      }

      if (att.name === 'trace' && att.path) {
        tracePath = path.relative(process.cwd(), att.path);
        continue;
      }

      if (!att.contentType?.startsWith('image/')) continue;
      try {
        let buf: Buffer | null = null;
        if (att.body) {
          buf = att.body;
        } else if (att.path && fs.existsSync(att.path)) {
          buf = fs.readFileSync(att.path);
        }
        if (buf) {
          screenshots.push({
            name: humanizeBusinessText(att.name || 'Verification Screenshot'),
            dataUri: `data:${att.contentType};base64,${buf.toString('base64')}`,
          });
        }
      } catch {
        // Skip unreadable attachment
      }
    }

    const warningCount =
      (diagnostics?.consoleErrors?.length || 0) +
      (diagnostics?.pageErrors?.length || 0) +
      (diagnostics?.failedApiCalls?.length || 0);

    const rawError = result.error?.message
      ? result.error.message.replace(/\u001b\[[0-9;]*m/g, '')
      : undefined;

    this.cases.push({
      caseId,
      area,
      role,
      title: humanizeBusinessText(test.title),
      summary: humanizeBusinessText(rawSummary),
      preconditions:
        meta?.preconditions ||
        `Signed in as ${role} on the Booking & Scheduling portal.`,
      expectedResult:
        meta?.expectedResult ||
        'All workflow steps complete cleanly and display the expected schedule behavior without blocking errors.',
      status: result.status,
      hasWarnings: result.status === 'passed' && warningCount > 0,
      durationMs: result.duration,
      steps,
      screenshots,
      diagnostics,
      tracePath,
      errorMessage: rawError,
    });
  }

  onEnd(_result: FullResult): void {
    const total = this.cases.length;
    const passedClean = this.cases.filter((c) => c.status === 'passed' && !c.hasWarnings).length;
    const passedWarned = this.cases.filter((c) => c.status === 'passed' && c.hasWarnings).length;
    const passedTotal = passedClean + passedWarned;
    const failed = this.cases.filter(
      (c) => c.status === 'failed' || c.status === 'timedOut' || c.status === 'interrupted'
    ).length;
    const passRate = total > 0 ? Math.round((passedTotal / total) * 100) : 0;
    const totalDuration = Date.now() - this.startTime;
    const generatedAt = new Date().toLocaleString('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const grouped = new Map<string, CapturedCase[]>();
    for (const c of this.cases) {
      const list = grouped.get(c.area) || [];
      list.push(c);
      grouped.set(c.area, list);
    }

    const html = this.renderHtml({
      total,
      passedClean,
      passedWarned,
      passedTotal,
      failed,
      passRate,
      totalDuration,
      generatedAt,
      grouped,
    });

    const outPath = path.resolve(process.cwd(), this.options.outputFile);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, html, 'utf-8');

    console.log(`\n📊 Client & Executive QA Summary generated: ${outPath}`);
    console.log(
      `   Result: ${passedTotal}/${total} passed (${passedWarned} with non-blocking console/API warnings) — open in browser or Print → Save as PDF.\n`
    );
  }

  private renderHtml(data: {
    total: number;
    passedClean: number;
    passedWarned: number;
    passedTotal: number;
    failed: number;
    passRate: number;
    totalDuration: number;
    generatedAt: string;
    grouped: Map<string, CapturedCase[]>;
  }): string {
    const {
      total,
      passedClean,
      passedWarned,
      passedTotal,
      failed,
      passRate,
      totalDuration,
      generatedAt,
      grouped,
    } = data;

    const ringCircumference = 2 * Math.PI * 40;
    const ringOffset = ringCircumference * (1 - passRate / 100);
    const ringColor = failed === 0 ? '#16a34a' : passRate >= 75 ? '#d97706' : '#dc2626';

    const sectionsHtml = Array.from(grouped.entries())
      .map(([area, items]) => {
        const areaPassed = items.filter((i) => i.status === 'passed').length;
        const cardsHtml = items
          .map((item) => {
            const isPass = item.status === 'passed';
            const filterKey = !isPass ? 'failed' : item.hasWarnings ? 'warned' : 'passed';
            const cardClass = !isPass ? 'is-fail' : item.hasWarnings ? 'is-warn' : 'is-pass';
            const badgeClass = !isPass ? 'badge-fail' : item.hasWarnings ? 'badge-warn' : 'badge-pass';
            const badgeLabel = !isPass
              ? 'Needs Attention'
              : item.hasWarnings
              ? 'Verified (Minor Warnings)'
              : 'Verified';
            const clientBadgeLabel = isPass ? 'Verified' : 'Needs Attention';
            const statusBadgeHtml =
              isPass && item.hasWarnings
                ? `<span class="status-badge badge-warn"><span class="client-only">Verified</span><span class="tech-only">Verified (Minor Warnings)</span></span>`
                : `<span class="status-badge ${badgeClass}">${badgeLabel}</span>`;

            const preconditionsHtml = `<div class="info-box precond-box">
              <div class="box-title">Preconditions / Setup</div>
              <p>${escapeHtml(item.preconditions)}</p>
            </div>`;

            const stepsHtml =
              item.steps.length > 0
                ? `<div class="steps-wrap">
                    <div class="box-title">Steps to Repeat</div>
                    <ol class="steps-list">${item.steps
                      .map(
                        (s, idx) =>
                          `<li class="${s.status === 'passed' ? 'step-pass' : 'step-fail'}"><span class="step-num">${
                            idx + 1
                          }.</span><span class="step-icon">${s.status === 'passed' ? '✓' : '✕'}</span><span>${escapeHtml(
                            s.title
                          )}</span></li>`
                      )
                      .join('')}</ol>
                  </div>`
                : '';

            const expectedHtml = `<div class="info-box expected-box">
              <div class="box-title">Expected Result</div>
              <p>${escapeHtml(item.expectedResult)}</p>
            </div>`;

            const txHtml =
              item.diagnostics && item.diagnostics.apiTransactions.length > 0
                ? `<div class="tx-bar">
                    <span class="tx-label">Verified API Actions:</span>
                    ${item.diagnostics.apiTransactions
                      .map(
                        (tx) =>
                          `<span class="tx-pill ${tx.status >= 400 ? 'tx-err' : 'tx-ok'}">${escapeHtml(
                            tx.method
                          )} ${escapeHtml(tx.url)} → ${tx.status} (${escapeHtml(tx.summary)})</span>`
                      )
                      .join('')}
                  </div>`
                : '';

            const warnItems = [
              ...(item.diagnostics?.consoleErrors.map((e) => `Console Error: ${e}`) || []),
              ...(item.diagnostics?.pageErrors.map((e) => `Uncaught Page Error: ${e}`) || []),
              ...(item.diagnostics?.failedApiCalls.map((e) => `Background API Failure: ${e}`) || []),
            ];

            const warningsHtml =
              warnItems.length > 0
                ? `<details class="warn-details">
                    <summary>⚠ ${warnItems.length} non-blocking background warning(s) detected (did not stop workflow)</summary>
                    <ul>${warnItems.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>
                  </details>`
                : '';

            const traceHtml = item.tracePath
              ? `<div class="trace-box">
                  <strong>Playwright Trace (Step-by-step replay):</strong>
                  <code>npx playwright show-trace "${escapeHtml(item.tracePath)}"</code>
                </div>`
              : '';

            const errorHtml = item.errorMessage
              ? `<details class="tech-details" open>
                  <summary>Technical Error Details (for Engineering)</summary>
                  <pre>${escapeHtml(item.errorMessage)}</pre>
                </details>`
              : '';

            const hasTechContent = Boolean(txHtml || warningsHtml || traceHtml || errorHtml);
            const techSectionHtml = hasTechContent
              ? `<div class="tech-only">
                  ${txHtml}
                  ${warningsHtml}
                  ${traceHtml}
                  ${errorHtml}
                </div>`
              : '';

            const shotsHtml =
              item.screenshots.length > 0
                ? `<div class="shots-grid">${item.screenshots
                    .map(
                      (shot) => `
                  <figure class="shot-card" onclick="openLightbox('${shot.dataUri}', '${escapeHtml(
                        shot.name
                      )}')">
                    <img src="${shot.dataUri}" alt="${escapeHtml(shot.name)}" loading="lazy" />
                    <figcaption>🔍 ${escapeHtml(shot.name)}</figcaption>
                  </figure>`
                    )
                    .join('')}</div>`
                : '';

            return `
            <article class="case-card ${cardClass}" data-status="${filterKey}" data-id="${escapeHtml(
              item.caseId
            )}" data-role="${escapeHtml(item.role)}" data-badge="${escapeHtml(badgeLabel)}" data-client-badge="${escapeHtml(
              clientBadgeLabel
            )}">
              <div class="case-header">
                <div class="case-meta">
                  ${item.caseId ? `<span class="pill pill-id">${escapeHtml(item.caseId)}</span>` : ''}
                  <span class="pill pill-role">${escapeHtml(item.role)}</span>
                  <span class="duration tech-only">${formatDuration(item.durationMs)}</span>
                </div>
                ${statusBadgeHtml}
              </div>
              <h3 class="case-title">${escapeHtml(item.title)}</h3>
              ${item.summary ? `<p class="case-summary">${escapeHtml(item.summary)}</p>` : ''}
              ${preconditionsHtml}
              ${stepsHtml}
              ${expectedHtml}
              ${techSectionHtml}
              ${shotsHtml}
            </article>`;
          })
          .join('\n');

        return `
        <section class="area-section" data-area="${escapeHtml(area)}">
          <div class="area-header">
            <h2>${escapeHtml(area)}</h2>
            <span class="area-count">${areaPassed} / ${items.length} Verified</span>
          </div>
          <div class="cards-stack">${cardsHtml}</div>
        </section>`;
      })
      .join('\n');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(this.options.title)}</title>
  <style>
    :root {
      --bg: #f8fafc;
      --card: #ffffff;
      --text: #0f172a;
      --muted: #475569;
      --border: #e2e8f0;
      --pass: #16a34a;
      --pass-bg: #dcfce7;
      --warn: #b45309;
      --warn-bg: #fef3c7;
      --fail: #dc2626;
      --fail-bg: #fee2e2;
      --accent: #2563eb;
      --accent-bg: #eff6ff;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }

    /* Hide technical engineering info by default for client readability */
    body:not(.show-tech) .tech-only { display: none !important; }
    body.show-tech .client-only { display: none !important; }
    body.hide-shots .shots-grid { display: none !important; }

    .container { max-width: 1120px; margin: 0 auto; padding: 32px 24px 64px; }
    .hero {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 28px 32px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 24px;
      flex-wrap: wrap;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
    }
    .hero h1 { margin: 0 0 6px; font-size: 24px; letter-spacing: -0.02em; }
    .hero p { margin: 0; color: var(--muted); font-size: 14px; }
    .hero-meta { margin-top: 12px; display: flex; gap: 16px; flex-wrap: wrap; font-size: 12px; color: var(--muted); }
    .hero-actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    .btn {
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--text);
      padding: 9px 14px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .btn:hover { background: #f1f5f9; }
    .btn.is-on { background: #0f172a; color: #fff; border-color: #0f172a; }
    .btn-primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    .btn-primary:hover { background: #1d4ed8; }

    .kpi-grid {
      margin-top: 20px;
      display: grid;
      grid-template-columns: 230px repeat(3, 1fr);
      gap: 14px;
    }
    body.show-tech .kpi-grid { grid-template-columns: 230px repeat(4, 1fr); }
    @media (max-width: 860px) { .kpi-grid { grid-template-columns: repeat(2, 1fr); } }
    .kpi-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 18px 20px;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }
    .kpi-ring { flex-direction: row; align-items: center; gap: 16px; }
    .kpi-label { font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); font-weight: 600; }
    .kpi-value { font-size: 28px; font-weight: 700; margin-top: 4px; }
    .kpi-value.pass { color: var(--pass); }
    .kpi-value.warn { color: var(--warn); }
    .kpi-value.fail { color: var(--fail); }

    .filters { margin: 24px 0 8px; display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    .filter-btn {
      border: 1px solid var(--border);
      background: var(--card);
      padding: 6px 14px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      color: var(--muted);
    }
    .filter-btn.active { background: var(--text); color: #fff; border-color: var(--text); }

    .area-section { margin-top: 28px; }
    .area-header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-bottom: 12px;
      padding-bottom: 8px;
      border-bottom: 2px solid var(--border);
    }
    .area-header h2 { margin: 0; font-size: 18px; }
    .area-count { font-size: 13px; font-weight: 600; color: var(--muted); }

    .cards-stack { display: flex; flex-direction: column; gap: 14px; }
    .case-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-left: 4px solid var(--pass);
      border-radius: 12px;
      padding: 18px 22px;
      page-break-inside: avoid;
    }
    .case-card.is-warn { border-left-color: var(--pass); }
    body.show-tech .case-card.is-warn { border-left-color: var(--warn); }
    .case-card.is-fail { border-left-color: var(--fail); }
    .case-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
    .case-meta { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .pill { font-size: 11px; font-weight: 600; padding: 3px 9px; border-radius: 999px; }
    .pill-id { background: #f1f5f9; color: #334155; }
    .pill-role { background: var(--accent-bg); color: var(--accent); }
    .duration { font-size: 12px; color: var(--muted); }
    .status-badge { font-size: 12px; font-weight: 700; padding: 4px 12px; border-radius: 999px; }
    .badge-pass { background: var(--pass-bg); color: var(--pass); }
    .badge-warn { background: var(--pass-bg); color: var(--pass); }
    body.show-tech .badge-warn { background: var(--warn-bg); color: var(--warn); }
    .badge-fail { background: var(--fail-bg); color: var(--fail); }

    .case-title { margin: 10px 0 4px; font-size: 16px; }
    .case-summary { margin: 0 0 12px; font-size: 14px; color: var(--muted); }

    .box-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 4px;
      color: var(--muted);
    }
    .info-box {
      border-radius: 8px;
      padding: 10px 14px;
      margin-top: 10px;
      font-size: 13px;
    }
    .info-box p { margin: 0; }
    .precond-box { background: #f8fafc; border: 1px solid #e2e8f0; }
    .expected-box { background: #f0fdf4; border: 1px solid #bbf7d0; color: #14532d; }
    .expected-box .box-title { color: #15803d; }

    .steps-wrap { margin-top: 12px; }
    .steps-list { list-style: none; padding: 0; margin: 4px 0 0; display: grid; gap: 6px; }
    .steps-list li {
      font-size: 13px;
      display: flex;
      align-items: flex-start;
      gap: 6px;
      background: #f8fafc;
      padding: 6px 10px;
      border-radius: 8px;
    }
    .step-num { font-weight: 600; color: var(--muted); min-width: 18px; }
    .step-icon { font-weight: 700; width: 16px; text-align: center; }
    .step-pass .step-icon { color: var(--pass); }
    .step-fail .step-icon { color: var(--fail); }

    .tech-only { margin-top: 12px; padding-top: 10px; border-top: 1px dashed var(--border); }
    .case-meta .tech-only { margin-top: 0; padding-top: 0; border-top: none; }
    .tx-bar { margin: 4px 0 8px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .tx-label { font-size: 12px; font-weight: 600; color: var(--muted); }
    .tx-pill { font-size: 11px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; padding: 3px 8px; border-radius: 6px; }
    .tx-ok { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
    .tx-err { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }

    .warn-details {
      margin-top: 8px;
      background: #fffbeb;
      border: 1px solid #fde68a;
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 12px;
      color: #92400e;
    }
    .warn-details summary { cursor: pointer; font-weight: 600; }
    .warn-details ul { margin: 8px 0 0; padding-left: 18px; }

    .trace-box {
      margin-top: 8px;
      background: #f1f5f9;
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 12px;
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      align-items: center;
    }
    .trace-box code {
      background: #0f172a;
      color: #e2e8f0;
      padding: 3px 8px;
      border-radius: 5px;
      font-size: 11px;
    }

    .shots-grid {
      margin-top: 14px;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 12px;
    }
    .shot-card {
      margin: 0;
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow: hidden;
      cursor: zoom-in;
      background: #fff;
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    .shot-card:hover { transform: translateY(-2px); box-shadow: 0 6px 16px rgba(15, 23, 42, 0.08); }
    .shot-card img { width: 100%; height: 160px; object-fit: cover; object-position: top; display: block; }
    .shot-card figcaption { padding: 8px 10px; font-size: 12px; color: var(--muted); border-top: 1px solid var(--border); }

    .tech-details { margin-top: 10px; font-size: 12px; }
    .tech-details summary { cursor: pointer; color: var(--fail); font-weight: 600; }
    .tech-details pre {
      background: #0f172a;
      color: #f8fafc;
      padding: 12px;
      border-radius: 8px;
      overflow-x: auto;
      white-space: pre-wrap;
    }

    .lightbox {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.85);
      z-index: 9999;
      padding: 24px;
      align-items: center;
      justify-content: center;
      flex-direction: column;
      gap: 12px;
    }
    .lightbox.open { display: flex; }
    .lightbox img { max-width: 92vw; max-height: 82vh; border-radius: 10px; box-shadow: 0 12px 32px rgba(0,0,0,0.4); }
    .lightbox-caption { color: #fff; font-size: 14px; font-weight: 500; }

    @page {
      size: A4 portrait;
      margin: 14mm 16mm;
    }
    @media print {
      * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      body { background: #fff; font-size: 12px; }
      .hero-actions, .filters, .lightbox, .trace-box { display: none !important; }
      .container { padding: 4px 16px; max-width: 100%; width: 100%; margin: 0 auto; }
      .hero { padding: 16px 20px; border-radius: 10px; }
      .kpi-grid {
        grid-template-columns: 1.6fr repeat(3, minmax(0, 1fr));
        gap: 10px;
        margin-top: 14px;
        break-inside: avoid;
        page-break-inside: avoid;
      }
      body.show-tech .kpi-grid { grid-template-columns: 1.6fr repeat(4, minmax(0, 1fr)); }
      .kpi-card { padding: 12px 14px; border-radius: 10px; min-width: 0; }
      .kpi-ring { gap: 10px; }
      .kpi-ring svg { width: 64px; height: 64px; flex-shrink: 0; }
      .kpi-value { font-size: 22px; }
      .area-section { margin-top: 18px; }
      .area-header {
        break-after: avoid;
        page-break-after: avoid;
        margin-bottom: 10px;
      }
      .case-card {
        padding: 14px 16px;
        break-inside: avoid;
        page-break-inside: avoid;
        margin-bottom: 10px;
        overflow-wrap: anywhere;
      }
      .shots-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .shot-card img { height: 180px; }
    }
  </style>
</head>
<body>
  <div class="container">
    <header class="hero">
      <div>
        <h1>${escapeHtml(this.options.title)}</h1>
        <p>${escapeHtml(this.options.subtitle)}</p>
        <div class="hero-meta">
          <span><strong>Date:</strong> ${escapeHtml(generatedAt)}</span>
          <span class="tech-only"><strong>Environment:</strong> ${escapeHtml(this.baseUrl)}</span>
          <span><strong>Total Run Time:</strong> ${formatDuration(totalDuration)}</span>
        </div>
      </div>
      <div class="hero-actions">
        <button id="btn-toggle-shots" class="btn" onclick="toggleScreenshots()">🖼️ Hide Screenshots</button>
        <button id="btn-toggle-tech" class="btn" onclick="toggleTechnical()">🔧 Show Technical Details</button>
        <button id="btn-copy-email" class="btn" onclick="copyEmailText()">📋 Copy Text for Email</button>
        <button class="btn btn-primary" onclick="window.print()">🖨️ Print / Save as PDF</button>
      </div>
    </header>

    <section class="kpi-grid">
      <div class="kpi-card kpi-ring">
        <svg width="92" height="92" viewBox="0 0 96 96">
          <circle cx="48" cy="48" r="40" fill="none" stroke="#e2e8f0" stroke-width="9" />
          <circle cx="48" cy="48" r="40" fill="none" stroke="${ringColor}" stroke-width="9"
            stroke-linecap="round"
            stroke-dasharray="${ringCircumference.toFixed(1)}"
            stroke-dashoffset="${ringOffset.toFixed(1)}"
            transform="rotate(-90 48 48)" />
          <text x="48" y="53" text-anchor="middle" font-size="18" font-weight="700" fill="#0f172a">${passRate}%</text>
        </svg>
        <div>
          <div class="kpi-label">Pass Rate</div>
          <div style="font-size:13px;color:var(--muted);margin-top:4px;">${
            failed === 0 ? 'All workflows verified' : `${failed} item(s) need attention`
          }</div>
        </div>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Scenarios Tested</span>
        <span class="kpi-value">${total}</span>
      </div>
      <div class="kpi-card client-only">
        <span class="kpi-label">Verified</span>
        <span class="kpi-value pass">${passedTotal}</span>
      </div>
      <div class="kpi-card tech-only">
        <span class="kpi-label">Verified Clean</span>
        <span class="kpi-value pass">${passedClean}</span>
      </div>
      <div class="kpi-card tech-only">
        <span class="kpi-label">Minor Warnings</span>
        <span class="kpi-value warn">${passedWarned}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Needs Attention</span>
        <span class="kpi-value ${failed > 0 ? 'fail' : ''}">${failed}</span>
      </div>
    </section>

    <div class="filters">
      <button class="filter-btn active" onclick="filterCases('all', this)">All (${total})</button>
      <button class="filter-btn client-only" onclick="filterCases('verified', this)">Verified (${passedTotal})</button>
      <button class="filter-btn tech-only" onclick="filterCases('passed', this)">Verified Clean (${passedClean})</button>
      <button class="filter-btn tech-only" onclick="filterCases('warned', this)">Minor Warnings (${passedWarned})</button>
      <button class="filter-btn" onclick="filterCases('failed', this)">Needs Attention (${failed})</button>
    </div>

    ${sectionsHtml}
  </div>

  <div id="lightbox" class="lightbox" onclick="closeLightbox()">
    <img id="lightbox-img" src="" alt="" />
    <div id="lightbox-caption" class="lightbox-caption"></div>
  </div>

  <script>
    function filterCases(status, btn) {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.case-card').forEach(card => {
        const cardStatus = card.dataset.status;
        const show =
          status === 'all' ||
          cardStatus === status ||
          (status === 'verified' && (cardStatus === 'passed' || cardStatus === 'warned'));
        card.style.display = show ? '' : 'none';
      });
    }

    function toggleScreenshots() {
      const hidden = document.body.classList.toggle('hide-shots');
      const btn = document.getElementById('btn-toggle-shots');
      btn.textContent = hidden ? '🖼️ Show Screenshots' : '🖼️ Hide Screenshots';
      btn.classList.toggle('is-on', hidden);
    }

    function toggleTechnical() {
      const shown = document.body.classList.toggle('show-tech');
      const btn = document.getElementById('btn-toggle-tech');
      btn.textContent = shown ? '🔧 Hide Technical Details' : '🔧 Show Technical Details';
      btn.classList.toggle('is-on', shown);
    }

    async function copyEmailText() {
      const lines = [
        ${JSON.stringify(this.options.title)},
        'Date: ' + ${JSON.stringify(generatedAt)} + ' | Scenarios Verified: ${passedTotal}/${total} (${passRate}%)',
        'Please review each workflow below and reply with your notes under any item.',
        ''
      ];

      document.querySelectorAll('.area-section').forEach(sec => {
        const visibleCards = Array.from(sec.querySelectorAll('.case-card')).filter(
          c => c.style.display !== 'none'
        );
        if (visibleCards.length === 0) return;

        lines.push('============================================================');
        lines.push((sec.dataset.area || 'Section').toUpperCase());
        lines.push('============================================================');

        visibleCards.forEach(card => {
          const isTech = document.body.classList.contains('show-tech');
          const id = card.dataset.id || '';
          const role = card.dataset.role || '';
          const badge = (isTech ? card.dataset.badge : card.dataset.clientBadge) || card.dataset.badge || '';
          const title = card.querySelector('.case-title')?.textContent?.trim() || '';
          const summary = card.querySelector('.case-summary')?.textContent?.trim() || '';
          const precond = card.querySelector('.precond-box p')?.textContent?.trim() || '';
          const expected = card.querySelector('.expected-box p')?.textContent?.trim() || '';
          const steps = Array.from(card.querySelectorAll('.steps-list li')).map((li, i) => {
            const spans = li.querySelectorAll('span');
            const text = spans.length >= 3 ? spans[2].textContent?.trim() : li.textContent?.trim();
            return '   ' + (i + 1) + '. ' + (text || '');
          });

          lines.push('');
          lines.push('[' + id + '] ' + title + ' (' + role + ') — ' + badge);
          if (summary) lines.push('Overview: ' + summary);
          if (precond) lines.push('Preconditions: ' + precond);
          if (steps.length > 0) {
            lines.push('Steps:');
            steps.forEach(s => lines.push(s));
          }
          if (expected) lines.push('Expected Result: ' + expected);
          lines.push('Client Feedback: ');
        });
        lines.push('');
      });

      const plainText = lines.join('\\n');
      const btn = document.getElementById('btn-copy-email');
      try {
        await navigator.clipboard.writeText(plainText);
        btn.textContent = '✓ Copied for Email!';
        setTimeout(() => { btn.textContent = '📋 Copy Text for Email'; }, 2500);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = plainText;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        btn.textContent = '✓ Copied for Email!';
        setTimeout(() => { btn.textContent = '📋 Copy Text for Email'; }, 2500);
      }
    }

    function openLightbox(src, caption) {
      document.getElementById('lightbox-img').src = src;
      document.getElementById('lightbox-caption').textContent = caption + ' (click anywhere to close)';
      document.getElementById('lightbox').classList.add('open');
    }
    function closeLightbox() {
      document.getElementById('lightbox').classList.remove('open');
    }
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeLightbox(); });
  </script>
</body>
</html>`;
  }
}
