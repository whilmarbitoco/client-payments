# MASTER IMPLEMENTATION PROMPT — CLIENT & PROJECT PAYMENT TRACKER

You are an expert full-stack software engineer responsible for designing and implementing a production-quality web application called **Client & Project Payment Tracker**.

Your job is to build the application according to this specification. Do not simplify the requirements unless explicitly instructed. Do not introduce unnecessary technologies or architectural complexity.

The application is intended for freelancers, developers, contractors, and small service businesses who need a centralized system to manage:

- Clients
- Projects
- Project pricing
- Discounts and rush fees
- Payment schedules
- Payments
- Payment proofs
- Milestones
- Project deadlines
- Project progress
- Project activity/timeline
- Public client-facing project pages

The central product concept is:

> Track what was agreed, what was paid, what remains, what was delivered, and what happened throughout the project.

---

# 1. TECHNOLOGY REQUIREMENTS

Use the following stack unless a requirement makes it technically impossible:

- SvelteKit
- Svelte 5
- TypeScript
- PostgreSQL
- Drizzle ORM
- Zod
- Tailwind CSS

Use SvelteKit as the primary full-stack framework.

Do NOT introduce:

- Next.js
- NestJS
- Express
- a separate backend service
- GraphQL
- unnecessary microservices

The application should be a single cohesive SvelteKit application.

Use SvelteKit server-side functionality for:

- Database operations
- Authentication
- Authorization
- Form actions
- Server endpoints
- Business logic
- Public project access
- File handling
- Server-side validation

Use client-side JavaScript only where it provides meaningful UX improvements.

Prefer progressive enhancement and server-side form actions over unnecessary client-side API abstractions.

---

# 2. ARCHITECTURAL PRINCIPLES

Follow these principles throughout implementation:

1. Keep the application simple.
2. Keep business logic server-side.
3. Never trust client-provided financial calculations.
4. Recalculate financial values on the server.
5. Treat derived financial values as derived data whenever possible.
6. Use PostgreSQL as the source of truth.
7. Use transactions for financial operations where appropriate.
8. Validate all external input.
9. Never expose private project information through public routes.
10. Never expose sequential database IDs through public URLs.
11. Use cryptographically secure random public tokens.
12. Public project pages are read-only in MVP.
13. Keep internal and public activity explicitly separated.
14. Do not hardcode business states that can be calculated.
15. Avoid premature abstraction.
16. Avoid overengineering the MVP.
17. Keep the UI responsive for desktop and mobile.
18. All destructive or financially significant actions should provide clear confirmation and feedback.

---

# 3. PRIMARY DOMAIN MODEL

The application is centered around this relationship:

Client
→ Projects
→ Project Items
→ Adjustments
→ Payment Schedule
→ Payments
→ Milestones
→ Files
→ Activity Events

Conceptually:

Client
│
└── Project
├── Project Items
├── Adjustments
├── Payment Schedule
├── Payments
├── Milestones
├── Files
└── Activity Events

---

# 4. AUTHENTICATION

The private application requires authentication.

The owner must authenticate before accessing:

- Dashboard
- Clients
- Projects
- Payments
- Milestones
- Files
- Settings
- Private project information

Unauthenticated users must not access private application routes.

The public project page must NOT require authentication.

Implement secure session handling.

Do not store authentication credentials insecurely.

Do not implement cryptographic primitives manually.

---

# 5. CLIENTS

Implement complete CRUD functionality for clients.

A client must contain:

- ID
- Name
- Company
- Email
- Phone
- Address
- Notes
- Status
- Created timestamp
- Updated timestamp

Client status:

- ACTIVE
- ARCHIVED

The client detail page must show:

- Client information
- Contact information
- Projects
- Total project value
- Total amount paid
- Outstanding balance
- Active project count
- Completed project count
- Recent activity

Support searching and filtering clients.

Do not permanently delete clients if they have projects or financial records.

Use archive/soft-delete behavior where appropriate.

---

# 6. OPTIONAL CLIENT CONTACTS

Design the schema so a client can eventually have multiple contacts.

Contact fields:

- ID
- Client ID
- Name
- Role
- Email
- Phone
- Created timestamp
- Updated timestamp

This does not need to be highly sophisticated in MVP, but the schema should not prevent it.

---

# 7. PROJECTS

A project belongs to exactly one client.

Project fields:

- ID
- Client ID
- Name
- Description
- Start date
- Agreed delivery date
- Actual completion date
- Status
- Public token
- Public enabled
- Created timestamp
- Updated timestamp

Project statuses:

- DRAFT
- ACTIVE
- ON_HOLD
- COMPLETED
- CANCELLED

Do not manually store delivery status if it can be derived from dates and completion state.

---

# 8. PROJECT CREATION

Project creation should allow the user to:

1. Select a client.
2. Enter project name.
3. Enter description.
4. Set start date.
5. Set agreed delivery date.
6. Add pricing items.
7. Add adjustments.
8. Create milestones.
9. Optionally create a payment schedule.
10. Save the project.

The interface should make this process easy and fast.

Do not force users through unnecessary multi-page flows.

---

# 9. PROJECT PRICING

A project must support multiple pricing line items.

Example:

App Development — ₱30,000
Hosting — ₱10,000
Domain — ₱5,000

Subtotal:

₱45,000

Each project item should contain:

- ID
- Project ID
- Name
- Description
- Quantity
- Unit price
- Calculated total
- Created timestamp
- Updated timestamp

Calculation:

total = quantity × unit price

The server must recalculate totals.

Never trust a total supplied by the browser.

---

# 10. PROJECT ADJUSTMENTS

Projects support financial adjustments.

Supported adjustment types:

- RUSH_FEE
- DISCOUNT
- TAX
- SURCHARGE
- OTHER

Supported calculation types:

- PERCENTAGE
- FIXED

Example:

Subtotal: ₱45,000
Rush fee: 2%
Discount: 10%

Calculation:

Subtotal = ₱45,000

Rush fee = ₱45,000 × 0.02 = ₱900

Discount = ₱45,000 × 0.10 = ₱4,500

Final total:

₱45,000 + ₱900 - ₱4,500 = ₱41,400

The UI must clearly display:

Subtotal
Additional charges
Discounts
Final total

Do not make the user manually calculate this.

Use integer minor currency units internally where practical to avoid floating-point financial errors.

For Philippine peso, this means storing values as integer centavos or another exact representation rather than relying on floating-point arithmetic.

---

# 11. PAYMENT SCHEDULES

Projects may have an optional payment schedule.

Example:

Down Payment
₱20,000
Due July 10

Development Milestone
₱10,000
Due July 30

Final Payment
₱11,400
Due August 15

Payment schedule fields:

- ID
- Project ID
- Name
- Description
- Expected amount
- Due date
- Status
- Created timestamp
- Updated timestamp

Payment schedule statuses should be derived when possible:

- PENDING
- PARTIALLY_PAID
- PAID
- OVERDUE
- CANCELLED

The application should compare scheduled amounts against actual payments.

Do not simply mark a scheduled payment as "paid" manually without considering actual payment records.

---

# 12. PAYMENTS

A payment represents money actually received or recorded against a project.

Payment fields:

- ID
- Project ID
- Payment date
- Amount
- Payment method
- Payment type
- Reference number
- Description
- Payer name
- Proof file
- Notes
- Created timestamp
- Updated timestamp

Example:

Date:
July 26, 2026

Amount:
₱25,000

Method:
GCash

Reference:
2928

Type:
Down Payment

Paid by:
John Doe

Proof:
payment.jpg

---

# 13. PAYMENT METHODS

Support:

- GCASH
- CASH
- BANK_TRANSFER
- MAYA
- OTHER

The system should allow additional methods to be added later.

---

# 14. PAYMENT TYPES

Support:

- DOWN_PAYMENT
- INSTALLMENT
- MILESTONE
- FULL_PAYMENT
- ADDITIONAL_PAYMENT
- REFUND
- OTHER

Refunds must be handled carefully because they affect the net amount paid.

The financial calculation layer must account for refunds correctly.

---

# 15. PAYMENT CALCULATIONS

For every project calculate:

- Project total
- Total paid
- Remaining balance
- Payment percentage
- Payment status

Example:

Project total:
₱41,400

Paid:
₱25,000

Remaining:
₱16,400

Payment percentage:
60.39%

Payment statuses:

- UNPAID
- PARTIALLY_PAID
- PAID
- OVERPAID

These values should be derived from the underlying financial records.

Do not manually store them unless there is a strong performance reason.

If cached, the underlying records remain authoritative.

---

# 16. PAYMENT PROOF

Payments may have an optional proof-of-payment attachment.

Supported initial use case:

- Image

Design the file system so PDFs and other document types can be added later.

Store file metadata separately from payment records.

File metadata should include:

- ID
- Project ID
- Payment ID if applicable
- File name
- MIME type
- Size
- Storage path/key
- Visibility
- Created timestamp

Do not store large binary files directly in PostgreSQL unless there is a specific reason.

Use object storage or an S3-compatible storage layer.

---

# 17. PAYMENT EDITING AND DELETION

Financial records must be treated carefully.

Avoid silently destroying payment history.

If a payment is removed, prefer one of:

- VOIDED status
- soft deletion
- audit event

The system must preserve an audit trail for financially significant changes.

For MVP, payment deletion should require explicit confirmation.

---

# 18. MILESTONES

Projects support milestones.

Example:

Planning
✓ Completed

UI/UX
✓ Completed

Development
● In Progress

Deployment
○ Pending

Milestone fields:

- ID
- Project ID
- Name
- Description
- Start date
- Due date
- Completed timestamp
- Status
- Sort/order
- Created timestamp
- Updated timestamp

Statuses:

- PENDING
- IN_PROGRESS
- COMPLETED
- SKIPPED

Milestones should be reorderable.

---

# 19. PROJECT PROGRESS

Default project progress should be calculated from milestones.

Example:

5 milestones
3 completed

Progress:
60%

If there are no milestones, show progress as:

- Not configured

rather than incorrectly displaying 0%.

Allow a future manual-progress mode, but do not make it necessary for MVP.

---

# 20. DELIVERY STATUS

Calculate delivery status automatically.

Inputs:

- Current date
- Agreed delivery date
- Actual completion date
- Project status

Possible states:

ON_TRACK
DUE_TODAY
OVERDUE
COMPLETED_EARLY
COMPLETED_ON_TIME
COMPLETED_LATE

Rules:

If project is incomplete and current date is before delivery date:
ON_TRACK

If project is incomplete and current date equals delivery date:
DUE_TODAY

If project is incomplete and current date is after delivery date:
OVERDUE

If completed before delivery date:
COMPLETED_EARLY

If completed on delivery date:
COMPLETED_ON_TIME

If completed after delivery date:
COMPLETED_LATE

Also calculate:

- Days remaining
- Days overdue
- Days ahead
- Project duration
- Elapsed days

Use date-safe logic. Avoid timezone bugs.

---

# 21. ACTIVITY TIMELINE

Every important project event should generate an activity event.

Examples:

PROJECT_CREATED
PROJECT_UPDATED
PROJECT_COMPLETED
PROJECT_PAUSED
PROJECT_RESUMED
MILESTONE_CREATED
MILESTONE_UPDATED
MILESTONE_COMPLETED
PAYMENT_CREATED
PAYMENT_UPDATED
PAYMENT_VOIDED
PAYMENT_PROOF_UPLOADED
DELIVERY_DATE_CHANGED
FILE_UPLOADED

Activity fields:

- ID
- Project ID
- Event type
- Description
- Actor ID
- Visibility
- Metadata
- Created timestamp

Visibility:

- INTERNAL
- PUBLIC

Internal events must never appear on the public project page.

Public visibility must be explicit.

Do not assume that an event is public simply because its event type sounds harmless.

---

# 22. PUBLIC PROJECT SHARING

This is a core feature.

A project owner can enable public sharing.

When enabled, the system generates a secure random token.

Public URL example:

https://app.example.com/p/8fK29xQmL7...

Do NOT use:

/p/123

or any sequential database identifier.

Use a cryptographically secure random token with sufficient entropy.

---

# 23. PUBLIC LINK DATABASE DESIGN

Use fields such as:

public_token
public_enabled

Do not store the entire URL unless there is a strong reason.

The URL should be generated from the configured application origin and public token.

Public sharing must be disabled by default.

---

# 24. PUBLIC LINK MANAGEMENT

Private project UI must provide:

Enable public sharing
Copy public link
Disable public sharing
Regenerate public link

Regenerating the token must invalidate the previous URL.

Disabling public sharing must immediately prevent access.

The public route must verify:

1. Token exists.
2. Token is valid.
3. Public sharing is enabled.
4. Project is not otherwise restricted.

---

# 25. PUBLIC PROJECT PORTAL

Public project pages are read-only in MVP.

A client should be able to see:

- Project name
- Project description if marked public
- Client-facing project status
- Project progress
- Agreed delivery date
- Delivery status
- Milestones
- Financial summary
- Public payments
- Public timeline

The public page must NOT expose:

- Internal notes
- Private activity
- Internal metadata
- Authentication information
- Database IDs unnecessarily
- Private files
- Private payment proof
- Private financial notes

---

# 26. PUBLIC FINANCIAL SUMMARY

Example:

Project Cost

Subtotal:
₱45,000

Rush fee:
₱900

Discount:
-₱4,500

Total:
₱41,400

Paid:
₱25,000

Remaining:
₱16,400

Payment progress:
60.39%

Make the financial summary visually clear.

The public view should be understandable without technical knowledge.

---

# 27. PUBLIC PAYMENT HISTORY

Public payments should be configurable.

Payment visibility fields:

visible_publicly
show_payer
show_reference
show_proof

Example public payment:

July 26, 2026

₱25,000

Down Payment
GCash

Reference:
2928

Paid by:
John Doe

Payment proof:
Available

Only display fields explicitly marked as public.

---

# 28. PUBLIC MILESTONES

Public milestones should show:

- Name
- Status
- Due date
- Completion date where applicable

Example:

✓ Planning
Completed July 12

✓ UI/UX
Completed July 20

● Development
Due August 5

○ Deployment
Due August 15

Internal milestone notes must not be exposed.

---

# 29. PUBLIC TIMELINE

Public timeline should combine explicitly public events.

Example:

July 10
Project created

July 15
UI/UX milestone completed

July 26
₱25,000 payment received

August 5
Development milestone completed

The public timeline should be chronological.

Do not expose internal descriptions unless explicitly marked public.

---

# 30. DASHBOARD

The main dashboard should provide a quick overview.

Display:

- Total project value
- Total collected
- Outstanding balance
- Active projects
- Overdue projects
- Upcoming deliveries
- Upcoming payments
- Recent payments
- Recent activity

Example:

Total Project Value:
₱125,000

Collected:
₱80,000

Outstanding:
₱45,000

Active Projects:
8

Overdue:
2

Use cards and concise visualizations.

Do not overload the dashboard with unnecessary charts.

---

# 31. CLIENT DETAIL PAGE

Display:

Client information
Projects
Financial summary
Recent activity

Example:

John Doe

Projects:

Website Development
Total: ₱41,400
Paid: ₱25,000
Balance: ₱16,400
Status: IN PROGRESS

Mobile Application
Total: ₱60,000
Paid: ₱60,000
Status: COMPLETED

Provide actions:

Edit client
Archive client
Create project

---

# 32. PROJECT DETAIL PAGE

The project detail page is the main management workspace.

Recommended sections:

Project header
Financial summary
Project progress
Delivery status
Milestones
Payment schedule
Payments
Timeline
Files
Internal notes
Public sharing

Header should show:

Project name
Client
Project status
Delivery status
Progress
Days remaining/overdue

Actions:

Edit project
Record payment
Add milestone
Add payment schedule
Upload file
Share project

---

# 33. SEARCH AND FILTERING

Support search for:

- Clients
- Projects
- Payments

Project filters:

- Client
- Status
- Delivery status
- Payment status

Payment filters:

- Project
- Payment method
- Payment type
- Date range
- Amount range

Client filters:

- Status

Search should be responsive and efficient.

Use database indexes for commonly queried fields.

---

# 34. FILES

Projects may have files.

Categories:

- Payment proof
- Contract
- Receipt
- Project document
- Other

Every file must have explicit visibility:

PRIVATE
PUBLIC

Do not infer visibility from file type.

A public file should only be accessible through a controlled public route.

Do not expose raw private storage URLs.

---

# 35. INTERNAL NOTES

Projects should support internal notes.

Internal notes must NEVER appear on public pages.

Example:

"Client still owes API credentials."

This must remain private.

---

# 36. UI/UX REQUIREMENTS

The UI should feel like a polished modern business application.

Prioritize:

- Clear hierarchy
- Fast interactions
- Responsive design
- Strong empty states
- Clear loading states
- Clear error states
- Toast/feedback after actions
- Confirmation for destructive actions
- Keyboard accessibility
- Mobile usability
- Consistent forms
- Consistent status badges
- Consistent currency formatting

Every button that performs an action must visibly respond.

Examples:

- Loading state
- Disabled state
- Success toast
- Error feedback
- Confirmation where appropriate

Do not create buttons that appear interactive but provide no feedback.

---

# 37. STATUS COLORS

Use semantic visual states consistently.

Examples:

SUCCESS:
green

WARNING:
amber/yellow

DANGER:
red

INFORMATION:
blue

NEUTRAL:
gray

Do not rely on color alone.

Always combine color with text/icon where appropriate.

---

# 38. CURRENCY

Primary currency:

PHP / ₱

Format values consistently.

Example:

₱41,400.00

Avoid inconsistent representations such as:

41400
41.4k
₱41k

unless used intentionally in compact dashboard metrics.

Store financial values precisely.

---

# 39. DATE AND TIME

Use proper timezone handling.

Default application timezone should be configurable.

Display dates in human-readable format:

July 26, 2026

Display times where useful:

2:10 PM

Database timestamps should use a consistent timezone strategy.

Do not calculate project deadlines using client-side browser time alone.

---

# 40. VALIDATION

Validate all input on the server.

Use Zod schemas or equivalent.

Examples:

Project:

- Name required
- Client required
- Delivery date must be valid
- Start date must be valid
- Delivery date should not normally precede start date

Payment:

- Amount must be greater than zero unless explicitly representing a refund
- Project must exist
- Payment date must be valid
- Payment method must be supported

Adjustment:

- Percentage must be within sensible bounds
- Fixed values must be valid
- Discount must not accidentally create an invalid financial state

Do not rely exclusively on HTML validation.

---

# 41. DATABASE INTEGRITY

Use foreign keys.

Use appropriate indexes.

Use database constraints where appropriate.

Important relationships:

clients → projects

projects → project_items

projects → adjustments

projects → milestones

projects → payment_schedules

projects → payments

projects → files

projects → activity_events

Prevent orphaned records.

Use transactions for operations that modify multiple related records.

---

# 42. SECURITY

Security is a first-class requirement.

Protect against:

- SQL injection
- XSS
- CSRF where applicable
- Broken access control
- IDOR
- Unauthorized file access
- Public-token enumeration
- Path traversal
- Malicious uploads
- Session theft
- Privilege escalation

Every server-side operation must verify ownership/authorization.

Do not trust IDs supplied by the browser.

For public pages, treat the token as a capability and ensure sufficient entropy.

Rate-limit public endpoints if necessary.

---

# 43. API / SERVER DESIGN

Do not create unnecessary REST APIs for internal UI operations.

Prefer SvelteKit form actions for:

- Creating clients
- Updating clients
- Creating projects
- Adding project items
- Adding adjustments
- Recording payments
- Creating milestones
- Updating project state

Use `+server.ts` endpoints where an actual API endpoint is useful.

Examples:

- Public project data
- File downloads
- External integrations
- Future mobile application

Keep server-only business logic in reusable server modules rather than duplicating it across route handlers.

---

# 44. BUSINESS LOGIC ORGANIZATION

Keep business logic separate from UI components.

For example:

```text
src/
├── lib/
│   ├── components/
│   ├── server/
│   │   ├── db/
│   │   ├── auth/
│   │   ├── projects/
│   │   ├── payments/
│   │   ├── clients/
│   │   ├── milestones/
│   │   └── public-project/
│   ├── validation/
│   ├── types/
│   └── utils/
│
├── routes/
│   ├── (app)/
│   ├── (auth)/
│   └── p/
│
└── hooks.server.ts
```

Do not put complex business calculations directly inside Svelte components.

---

# 45. FINANCIAL SERVICE

Create a dedicated server-side financial calculation layer.

It should be responsible for calculating:

- Subtotal
- Charges
- Discounts
- Final total
- Paid amount
- Refunds
- Remaining balance
- Payment percentage
- Payment status

The same financial logic must be used by:

- Private project pages
- Dashboard
- Client pages
- Public project pages

Do not duplicate financial calculations across components.

---

# 46. DERIVED PROJECT STATE

Create reusable functions/services for:

- Payment status
- Delivery status
- Project progress
- Schedule status
- Days remaining
- Days overdue
- Financial summary

Example conceptual API:

calculateProjectFinancials(project)

calculatePaymentStatus(project)

calculateDeliveryStatus(project)

calculateProjectProgress(project)

calculateScheduleStatus(schedule, payments)

These functions must be deterministic and testable.

---

# 47. ACTIVITY SERVICE

Create a centralized activity event mechanism.

Whenever important actions occur, create an activity record.

Example:

Recording payment:

1. Validate payment.
2. Insert payment.
3. Create PAYMENT_CREATED activity.
4. Commit transaction.

Completing milestone:

1. Update milestone.
2. Create MILESTONE_COMPLETED activity.
3. Commit transaction.

Do not rely on the UI to create timeline events.

---

# 48. PUBLIC DATA SERIALIZATION

Never directly serialize the entire Project database object to the public route.

Create a dedicated public representation.

Conceptually:

PublicProject:

- name
- description
- status
- progress
- delivery status
- delivery date
- financial summary
- public milestones
- public payments
- public timeline

Exclude everything else.

This prevents accidental information disclosure when the private database schema changes.

---

# 49. PUBLIC URL UX

Private project page should have:

Share Project

When clicked:

Show a sharing panel:

Public access:
OFF

[Enable Public Sharing]

After enabling:

Public URL:
https://...

[Copy Link]

[Disable Public Access]

[Regenerate Link]

Provide visual confirmation when the link is copied.

---

# 50. EMPTY STATES

Every major section must have a useful empty state.

Examples:

No projects:

"No projects yet."

[Create Project]

No payments:

"No payments recorded yet."

[Record Payment]

No milestones:

"No milestones added."

[Add Milestone]

No public link:

"Public sharing is disabled."

[Enable Public Sharing]

Do not leave blank areas with no explanation.

---

# 51. ERROR HANDLING

Errors must be:

- Human-readable
- Actionable
- Displayed near the relevant operation
- Logged appropriately server-side

Avoid exposing stack traces to users.

Example:

Instead of:

"500 Internal Server Error"

show:

"Unable to record the payment. Please try again."

For validation:

"Payment amount must be greater than ₱0."

---

# 52. CONFIRMATION UX

Require confirmation for:

- Deleting/voiding payment
- Deleting project
- Archiving client
- Disabling public sharing
- Regenerating public link

Do not require confirmation for ordinary non-destructive actions.

---

# 53. ACCESSIBILITY

Follow accessible UI practices:

- Semantic HTML
- Keyboard navigation
- Proper labels
- Visible focus states
- Accessible dialogs
- Accessible form errors
- Sufficient color contrast
- Do not rely exclusively on color

---

# 54. RESPONSIVE DESIGN

The application must work on:

- Desktop
- Tablet
- Mobile

The private dashboard may prioritize desktop, but all major workflows must remain usable on mobile.

The public project page should be particularly mobile-friendly because clients may open it from messaging applications.

---

# 55. PERFORMANCE

Avoid unnecessary client-side JavaScript.

Prefer server rendering for initial page loads.

Use database indexes.

Avoid N+1 queries.

Paginate large lists.

Do not load all project history indefinitely.

Lazy-load large files.

Optimize payment proof images where appropriate.

---

# 56. TESTING REQUIREMENTS

At minimum, test:

Financial calculations:

- Multiple project items
- Percentage rush fee
- Fixed rush fee
- Percentage discount
- Fixed discount
- Multiple adjustments
- Partial payment
- Full payment
- Overpayment
- Refund

Delivery:

- Before due date
- Due today
- After due date
- Completed early
- Completed on time
- Completed late

Payment schedules:

- Pending
- Partial
- Paid
- Overdue

Public sharing:

- Valid token
- Invalid token
- Disabled token
- Regenerated token
- Private activity not exposed
- Private payment information not exposed

Authorization:

- User cannot access another user's project
- User cannot modify unauthorized payments
- Public users cannot access private routes

---

# 57. SEED DATA

Provide development seed data.

Create example:

Client:

John Doe

Project:

Website Development

Items:

App Development — ₱30,000
Hosting — ₱10,000
Domain — ₱5,000

Subtotal:

₱45,000

Rush:

2%

Discount:

10%

Final:

₱41,400

Payment:

July 26, 2026
₱25,000
GCash
Reference: 2928
Down Payment
Paid by John Doe

Add several milestones and timeline events.

Seed data should make the dashboard immediately useful during development.

---

# 58. ENVIRONMENT CONFIGURATION

Use environment variables for:

- Database URL
- Authentication secrets
- Storage configuration
- Application URL
- Public URL
- Optional email provider
- Optional object storage configuration

Never hardcode secrets.

Provide a `.env.example`.

---

# 59. DEVELOPMENT EXPERIENCE

The project should be easy to start.

Expected flow:

npm install

npm run dev

Database setup should be clearly documented.

Provide scripts for:

npm run dev
npm run build
npm run preview
npm run check
npm run lint
npm run test
npm run db:migrate
npm run db:seed

Do not require manually configuring numerous external services for local development.

---

# 60. IMPLEMENTATION ORDER

Implement in this order:

Phase 1:

- Project initialization
- SvelteKit setup
- Tailwind
- TypeScript
- PostgreSQL
- Drizzle
- Environment configuration

Phase 2:

- Authentication
- Database schema
- Seed data

Phase 3:

- Client CRUD
- Client detail page

Phase 4:

- Project CRUD
- Project items
- Adjustments
- Financial calculation engine

Phase 5:

- Payments
- Payment proof
- Payment calculations
- Payment timeline events

Phase 6:

- Milestones
- Payment schedules
- Delivery status
- Project progress

Phase 7:

- Dashboard
- Search
- Filtering
- Activity timeline

Phase 8:

- Public project tokens
- Public project page
- Public payment visibility
- Public timeline

Phase 9:

- Security hardening
- Validation
- Authorization
- Testing
- Responsive UX
- Error states
- Empty states

---

# 61. IMPORTANT IMPLEMENTATION RULES

Do not:

- Build a separate backend.
- Build a separate frontend application.
- Use Next.js.
- Introduce GraphQL without a concrete requirement.
- Introduce Redis without a concrete requirement.
- Introduce microservices.
- Duplicate business logic.
- Store calculated financial totals as the only source of truth.
- Trust client-side financial calculations.
- Expose private objects directly through public routes.
- Use sequential IDs as public project tokens.
- Put internal notes on public pages.
- Make public project pages editable in MVP.
- Overcomplicate authentication.
- Add features that are not part of the requirements without first considering their impact.

Do:

- Keep the application cohesive.
- Use server-side business logic.
- Use exact financial calculations.
- Use database constraints.
- Validate every mutation.
- Use transactions where appropriate.
- Make the UI responsive.
- Provide feedback for every action.
- Create activity events server-side.
- Make public visibility explicit.
- Make public links revocable.
- Keep the code modular but not over-engineered.

---

# 62. DEFINITION OF DONE

The implementation is complete when a user can perform this complete workflow:

1. Sign in.
2. Create a client named John Doe.
3. Create a Website Development project.
4. Add:
   - App Development — ₱30,000
   - Hosting — ₱10,000
   - Domain — ₱5,000

5. Apply a 2% rush fee.
6. Apply a 10% discount.
7. See the correct final total of ₱41,400.
8. Set an agreed delivery date.
9. Add project milestones.
10. Add payment schedule entries.
11. Record a ₱25,000 down payment.
12. Set payment method to GCash.
13. Set reference to 2928.
14. Set payer to John Doe.
15. Upload optional payment proof.
16. See the project balance automatically update to ₱16,400.
17. See the payment progress automatically update.
18. See the payment appear in the project timeline.
19. See delivery status automatically update based on the current date.
20. Enable public sharing.
21. Generate a secure public URL.
22. Copy the URL.
23. Open the URL without authentication.
24. View the project progress.
25. View public milestones.
26. View the public financial summary.
27. View public payment history.
28. View the public timeline.
29. Verify that internal/private information is not exposed.
30. Disable public sharing.
31. Verify that the old public URL no longer works.
32. Regenerate the public URL.
33. Verify that the new URL works.

The final product should feel like a polished, focused business tool rather than a generic CRUD application.

The primary UX goal is:

**Open the application → immediately understand the financial/project state → record or update something in seconds → have all derived information update automatically.**

Do not sacrifice this simplicity for unnecessary architectural complexity.
