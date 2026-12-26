# Online payment (PayHere) and live classes (Zoom)

Stage 11. Both features switch on only when their settings exist; without them
the site keeps working exactly as before (manual course requests, pasted
meeting links).

> **Not yet tested against the real services.** Everything below is tested with
> signed test messages and a fake Zoom HTTP client (see [Tests](#tests)). Nobody
> has yet made a real PayHere sandbox payment or created a real Zoom meeting
> from this code. Do the [first real test](#first-real-test) before relying on it.

## How a payment works

1. The admin creates a **fee plan** on `/admin/fees` and links it to a course (or a grade + medium).
2. On the course page a student sees one **Pay** button per plan that applies. The manual "ask the academy to arrange payment" request stays as a fallback (bank transfer, cash).
3. The button creates a `PENDING` row in `payments` (`src/modules/billing/payments.ts`) and opens `/student/payments/<order>?pay=1`, which posts a signed form to PayHere (`sandbox.payhere.lk` or `www.payhere.lk`). The amount and plan come from the database, never from the browser.
4. After paying, PayHere sends a server-to-server message to `/api/payhere/notify`. Only that message changes anything:
   - the `md5sig` signature must verify (merchant secret);
   - the order must exist, and the amount and currency must equal what we asked PayHere to charge;
   - on status `2` the payment becomes `SUCCEEDED`, a `subscriptions` row is created, and the student's enrolment becomes `ACTIVE` (source `SUBSCRIPTION`) until the end of the paid period (a one-time plan never ends);
   - paying again before the end adds the next period after the current one;
   - status `-1`/`-2` mark a still-unpaid payment cancelled/failed; `-3` (chargeback) suspends the paid enrolment;
   - every message is stored first in `payment_events` (idempotent: PayHere retries do nothing twice). Card fields are dropped before storing.
5. The return page after PayHere (`/student/payments/<order>`) only reads our database. Coming back from PayHere does not open the course by itself.

Admins see all payments and any rejected message (bad signature, wrong amount, unknown order) at `/admin/payments`.

**Limits (open issues):**
- Each payment buys one period. There is **no automatic monthly charge**: the student pays again each month (PayHere's recurring API is not built). A lapsed enrolment shows the Pay buttons again as "Renew".
- Only the student pays online; a parent cannot pay for a child yet.
- No refunds screen yet (the `refunds` table exists). Refund in the PayHere dashboard and set the payment/enrolment by hand.
- Free-trial days on a plan are ignored by online payment.
- Fee plans must be in LKR.
- PayHere requires an address and city; the academy does not collect them, so "Not provided" is sent. The phone is the guardian's phone from registration.

## How live classes work

- Teachers (and admins) schedule classes at **Teacher > course > Live classes**: title, date and time (Sri Lanka time), length, and either **Create a Zoom meeting** (when Zoom is connected) or **paste a meeting link** (Zoom, Google Meet…, https only).
- Zoom meetings are created, moved and deleted through Zoom's API (`src/modules/live/zoom.ts`, Server-to-Server OAuth). If Zoom refuses, no class is saved and the teacher sees Zoom's message. Waiting room is on.
- Enrolled students are notified when a class is scheduled, moved or cancelled. A teacher cannot double-book themself.
- The public `/timetable` lists upcoming classes **without** links. Students see their courses' classes at `/student/live`. The **Join** button appears 15 minutes before the start; the server re-checks enrolment before releasing the link (`canJoinLiveClass`), and only then redirects to the meeting.
- Joining records attendance as `JOIN_CLICK` (`PRESENT`, or `LATE` if first join is over 10 minutes after the start). This means "clicked join", **not** "stayed for the lesson". Zoom participant reports are not used.
- With `ZOOM_WEBHOOK_SECRET` set, Zoom's `meeting.started` / `meeting.ended` events set a class to Live / Completed (`/api/zoom/webhook`, signature and 5-minute replay window checked). Without it, classes just stay "Scheduled" and drop off the timetable when they end.
- Teachers start Zoom meetings from their own Zoom account/app (the host start link is not stored). The meeting belongs to the Zoom account that owns the S2S app, so that account must be (or be able to host as) the teacher; see open issues.

**Limits (open issues):** recordings and Zoom participant-based attendance are not built; one Zoom user (`me`) hosts every meeting, so two simultaneous classes need a Zoom plan that allows concurrent meetings; teacher/admin screens are English only (as in earlier stages).

## Settings you must create (env vars in Vercel)

| Variable | Where it comes from |
|---|---|
| `PAYHERE_MERCHANT_ID`, `PAYHERE_MERCHANT_SECRET` | PayHere dashboard > Side menu **Integrations** > Add domain/app. Merchant ID is shown at the top right. The secret is the *Merchant Secret* for the domain you add; the domain must be your site's domain. |
| `PAYHERE_SANDBOX` | `true` (default) for the sandbox account, `false` for the live merchant account once PayHere approves the business. |
| `ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET` | Zoom App Marketplace > Develop > Build App > **Server-to-Server OAuth**. Add the meeting create, update and delete scopes (granular names like `meeting:write:meeting:admin`; check Zoom's current list) and activate the app. |
| `ZOOM_WEBHOOK_SECRET` | Same app > Features > **Event Subscriptions**: add endpoint `https://<your site>/api/zoom/webhook`, events *Meeting started* and *Meeting ended*, then copy the *Secret Token*. |

PayHere also needs the site reachable at a public https URL (`BETTER_AUTH_URL`, or Vercel's production URL, is used for the notify and return links).

## First real test

1. Create a PayHere **sandbox** account (sandbox.payhere.lk), add your Vercel domain, set the three PayHere variables with `PAYHERE_SANDBOX=true`, redeploy.
2. Create a fee plan linked to a test course, sign in as a student, press Pay and use a PayHere sandbox test card (listed in PayHere's docs). Confirm `/admin/payments` shows `succeeded` and the course opens.
3. Set the Zoom variables, redeploy, schedule a class a few minutes ahead, check the meeting appears in Zoom and the student's Join button works, then cancel it and check the Zoom meeting is deleted.
4. Only then switch `PAYHERE_SANDBOX=false` with live merchant credentials.

## Database

One migration, `payment_course`: `payments.courseId` (nullable, foreign key to `courses`, set null on delete) so a payment knows which course it opens. All other tables (`plans`, `subscriptions`, `payments`, `payment_events`, `live_classes`, `attendance`) already existed from Stage 2.

## Tests

- `tests/unit/payhere-zoom.test.ts`: PayHere hash and signature checks, status mapping, billing periods, Zoom client against a fake HTTP server, webhook signatures.
- `tests/db/payments.test.ts`: plan matching, pending order, signed success (idempotent, renewal, one-time, chargeback, wrong amount, bad signature, unknown order, card data not stored).
- `tests/db/live-classes.test.ts`: scheduling with a fake Zoom, permissions, overlap, join window and attendance, move/cancel, Zoom events, no link leaks.
- `tests/e2e/payments-live.spec.ts`: checkout form posted to a stand-in for PayHere, forged/underpaid/valid notifications, teacher scheduling, student joining, signed Zoom webhook.
