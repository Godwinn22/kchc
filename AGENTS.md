# Instructions for Codex — KCHC Website

## Read these first
Before making changes, read:
- `project-docs/organisation-profile.md`
- `project-docs/brand-guidelines.md`
- `project-docs/website-requirements.md`

Treat those files as the project source of truth. If requirements conflict or a fact is missing, ask the developer instead of guessing.

## Project context
We are building the website for Kentrick Centre for Health Care Foundation (KCHC). The planned stack is Astro, React, TypeScript, Tailwind CSS, Supabase (Postgres, Auth and initially Storage), Cloudflare Workers and GitHub.

The public site is informational. It needs Home, About Us, Gallery, Events and Contact pages, plus a protected custom `/admin` dashboard for two or three authorised administrators.

## Working method — mandatory
1. Work in small, reviewable steps. Implement one feature or one logical file group at a time.
2. Before editing, inspect the existing project structure and relevant files.
3. Explain the purpose of the proposed change, the files to be created/modified, the data flow and important trade-offs.
4. Do not scaffold or implement the entire application in one pass.
5. Do not overwrite existing work without explaining why and obtaining confirmation when the change is destructive or broad.
6. After implementation, run the relevant checks (typecheck, lint, tests, build, or focused manual verification as available).
7. Report exactly what changed, commands run, results, known limitations and the next suggested step.
8. Wait for the developer to review and approve before proceeding to the next feature.
9. Prefer straightforward, maintainable solutions over unnecessary abstractions or premature optimisation.
10. Do not claim a feature works unless it has been tested or clearly label it as unverified.

## Technical rules
- Use TypeScript for application code.
- Follow current Astro conventions and the project's installed versions. Verify framework-specific APIs from the installed packages/docs rather than relying on memory when uncertain.
- Use React only where interactivity is needed; prefer Astro for mostly static public content.
- Use Tailwind consistently with the project's configured version.
- Keep server-only code and secrets out of browser bundles.
- Never expose the Supabase service-role key or other privileged secrets to client-side code.
- Use environment variables and provide a safe `.env.example` containing names/placeholders only.
- Never commit `.env`, credentials, access tokens, service keys or private user data.
- Enforce authorisation with Supabase Row Level Security (RLS), not only frontend checks.
- Public database queries must return published content only.
- Validate and constrain all user input and file uploads at trusted boundaries.
- Make optional content fields genuinely optional; do not force administrators to enter data that the requirements say is optional.
- Handle loading, empty, success and error states.
- Build responsive and accessible interfaces with semantic HTML, labels, keyboard support and visible focus states.
- Do not add dependencies without explaining why they are needed.
- Do not add paid services or assume free-tier limits are permanent. Verify current limits before making architectural commitments.

## Security and privacy
- Do not collect, store or expose sensitive health information, HIV status, sexual orientation, case notes or other beneficiary records. This is a public informational website, not a case-management system.
- Do not publish identifiable people, testimonials or community stories unless the organisation has confirmed appropriate consent and publication permission.
- Keep admin routes and unpublished content out of search indexing.
- Use least-privilege access and test RLS policies.
- Do not put private credentials in source code, prompts, screenshots or logs.

## Content integrity
- Do not invent founding dates, registrations, programmes, impact numbers, donors, partners, staff, board members, awards, testimonials, or services.
- Do not imply that KCHC directly delivers clinical or other regulated services unless confirmed in approved source material.
- Preserve the approved mission, vision, values and contact details.
- You may improve grammar and readability without changing meaning.
- Flag ambiguous or missing facts for the developer to confirm.

## Design direction
- Use the brand palette in `project-docs/brand-guidelines.md`.
- The primary sampled green is `#071E0A`; treat it as approximate until checked against the original logo.
- The official logo has not yet been added. Do not recreate it. Use a temporary text treatment only if necessary, and make replacement straightforward.
- Aim for a professional, welcoming, community-centred nonprofit design—not a generic template.
- Prioritise readability, contrast, mobile usability and respectful imagery.

### Logo inspection requirements

Before implementing the website navigation or placing the organisation's logo:

1. Locate both logo files in the project.
2. Identify which is the original logo and which has a transparent background.
3. Inspect both images visually; do not judge them by filename alone.
4. Compare their appearance against the proposed website backgrounds, including white, dark green (#071E0A), and black (#000000).
5. Verify that the official tagline "Life Comes First" is intact and readable.
6. Check for accidental removal of text, logo elements, or edges in the transparent version.
7. Recommend the most appropriate version for the navigation, footer, and other placements.
8. Explain the recommendation before implementing the navigation.

Do not overwrite either image or make irreversible changes to the original assets.

The organisation's official tagline is "Life Comes First". Preserve its exact wording and capitalization throughout the project.

## First task when opening this repository
Do not start building pages or database tables immediately.

1. Read the three project documents.
2. Inspect the repository, package manifest, installed framework versions and existing configuration.
3. Summarise the current state of the project.
4. Identify setup gaps and any requirement conflicts.
5. Propose the smallest sensible first implementation step.
6. Explain which files would be created or changed and how we will verify the result.
7. Stop and wait for developer approval before making changes.
