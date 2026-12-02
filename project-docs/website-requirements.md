# KCHC Website Requirements

## 1. Project purpose
Build an accessible, responsive informational website for Kentrick Centre for Health Care Foundation (KCHC), with a custom administrator dashboard that allows authorised KCHC administrators to manage public website content without editing code.

The site is informational. Online donations, payment processing and donor management are not in scope unless explicitly requested in a future phase.

## 2. Primary audiences
- Community members and people seeking information about KCHC.
- Civil society organisations, potential partners and supporters.
- Media, researchers and other stakeholders.
- People looking for KCHC's contact details and public activities.

Do not assume all visitors belong to the communities KCHC serves. Keep language inclusive and respectful.

## 3. Public website pages

### Home
- Clear introduction to KCHC and its purpose.
- Prominent mission/organisation summary.
- Selected, administrator-managed events or updates if available.
- Selected gallery albums or approved images if available.
- Clear links to About, Events, Gallery and Contact.
- Contact call-to-action.

### About Us
- Organisation overview.
- Mission.
- Vision.
- Core values.
- Additional sections (history, team, governance, approach) should only appear when KCHC supplies and approves the relevant information.

### Gallery
- Display published albums.
- Each album has a title and may have an optional description, date and cover image.
- Album contains multiple images.
- Visitors can open an album and browse its images.
- Images should have optional captions/alt text.
- Do not expose unpublished or deleted images/albums publicly.
- The administrator should be able to upload multiple images from a phone or computer.

### Events
- Separate or filter upcoming and past events based on event date.
- Event details page for each published event.
- Event fields should be flexible: title is required; description, location, start/end date, cover image, registration link and other details may be optional.
- Do not display empty labels, empty sections or placeholder values when optional fields are absent.
- An optional countdown may be shown for an upcoming event only when a valid start date/time exists. It must not be required for an event to publish.
- Past events should remain available unless an administrator unpublishes or deletes them.

### Contact
- Display approved email, telephone number and physical address.
- Provide appropriate email and telephone links.
- A contact form is not part of the initial release unless separately approved. If introduced later, include server-side validation, spam protection and clear privacy information.

## 4. Administrator dashboard

Create a protected `/admin` area for approximately two or three authorised administrators.

Administrators must be able to manage content independently without developer assistance for routine updates.

### Authentication and access
- Use Supabase Auth.
- Only explicitly authorised administrator accounts may access the dashboard or perform write operations.
- Public visitors must never be able to access admin functions.
- Do not implement public self-registration for administrator access.
- Provide a secure sign-in and sign-out flow.
- Do not rely only on hiding dashboard links in the frontend; enforce permissions in the database with Row Level Security (RLS).

### Event management
Administrators can:
- Create, edit and delete events.
- Save drafts.
- Publish and unpublish events.
- Add or remove optional event details and images.
- Preview event information before publishing where practical.

### Gallery management
Administrators can:
- Create, edit and delete albums.
- Add, edit, reorder and remove images in an album.
- Upload multiple images in one operation from desktop or mobile.
- Set an album cover.
- Add optional image captions and alternative text.
- Save albums as drafts or publish/unpublish them.
- See upload progress and clear error messages.
- Remove an image from an album without accidentally deleting unrelated images.

### Organisation/site content management
Administrators can edit approved:
- About/organisation description.
- Mission and vision.
- Core values.
- Contact email, phone and address.
- Homepage introduction or featured content.
- Basic site-wide metadata where appropriate.

Protect official identity fields from accidental edits where practical, but allow authorised administrators to update them when needed.

### Usability and safety
- Dashboard must work on mobile and desktop.
- Use clear labels and confirmation for destructive actions.
- Validate required fields and file types/sizes.
- Show success and failure states.
- Prevent accidental duplicate submissions.
- Do not silently discard unsaved changes.
- Provide useful empty states when no events or albums exist.

## 5. Content model principles
- Separate draft/unpublished content from published content.
- Public pages must query only published content.
- Optional fields must remain optional in both the UI and database where appropriate.
- Store image metadata and storage paths in the database; store image binaries in object storage.
- Use stable identifiers and timestamps.
- Prefer soft deletion or a recoverable deletion strategy for important content if it does not create unnecessary complexity.
- Keep the schema maintainable; do not over-engineer for hypothetical future features.

## 6. Media requirements
- Initial storage can use Supabase Storage.
- Optimise images on the client before upload where appropriate (resize large photos and compress them).
- Do not rely on client-side validation alone; validate uploads on trusted boundaries as well.
- Establish configurable file-size and image-dimension limits.
- Preserve image orientation where possible.
- Generate appropriately sized display variants or thumbnails if needed.
- Never expose private storage objects publicly unless they are intended for public display.
- Plan for future migration or use of Cloudflare R2 if storage volume or bandwidth makes it appropriate. Do not prematurely add a second storage provider.

## 7. Technical architecture
Planned stack:
- Astro for the public-facing site.
- React islands/components for interactive interfaces and the administrator dashboard.
- TypeScript.
- Tailwind CSS.
- Supabase PostgreSQL, Auth and initially Storage.
- Cloudflare Workers for deployment.
- GitHub for source control.
- Namecheap remains the domain registrar; Cloudflare manages DNS.

Use static rendering for public content where practical, with a deliberate publishing/revalidation strategy. Do not assume that a Supabase free project is guaranteed to remain active indefinitely. Verify current platform limits before relying on them.

## 8. SEO, accessibility and performance
- Semantic HTML and accessible navigation.
- Responsive layouts and keyboard-operable controls.
- Descriptive page titles and meta descriptions.
- Open Graph metadata for share previews.
- Canonical URLs and sitemap.
- `robots.txt` configured to permit ordinary search-engine indexing of public pages while disallowing private admin routes.
- Structured data only where accurate and applicable.
- Optimised images, lazy loading where appropriate and sensible caching.
- Avoid indexing draft content, admin pages or private information.
- Do not claim a Google Business Profile exists until one is actually created and verified.

## 9. Explicitly out of scope for the first release
- Online donations and payment processing.
- Member registration or beneficiary portals.
- Appointment booking or clinical record management.
- Private case management or storage of sensitive beneficiary information.
- Newsletter campaigns.
- Multi-language content management.
- Complex analytics dashboards.

These can be considered later only after requirements and privacy implications are reviewed.

## 10. Acceptance criteria
The first release is not complete until:
1. Public pages work on common mobile and desktop screen sizes.
2. Visitors can view approved About, Gallery, Events and Contact content.
3. Unpublished content is not visible publicly.
4. An authorised administrator can sign in and sign out.
5. An administrator can create, edit, publish, unpublish and delete an event.
6. An administrator can create an album and upload multiple images from a phone or computer.
7. An administrator can edit site information without changing source code.
8. Database permissions prevent unauthorised writes.
9. Forms and uploads validate inputs and report errors clearly.
10. SEO basics, accessibility checks and deployment configuration are in place.
11. The site does not contain invented organisational claims or unapproved personal data.
