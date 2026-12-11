# Release notes: next release

| Field | Value |
|-------|-------|
| **Range** | `499f5bf3..b2a250b4` (`main` to `origin/develop`) |
| **Previous release** | `main` at `499f5bf3` (#579, 20 November 2026). Its notes are [`RELEASE_NOTES_2026-11-20.md`](RELEASE_NOTES_2026-11-20.md). |
| **PROD today** | `499f5bf3`, from Deploy PROD run 11 on 20 November. PROD runs exactly what is on `main`. |
| **Pull requests** | 15 (see [Included pull requests](#included-pull-requests)) |
| **Flyway migrations** | 2, both adding nullable columns to `app_user`. The latest becomes `V2026_11_30_1100`. |
| **UAT plan** | The release checks are in [After deploy](#after-deploy), with TC-ONB-022 in [`test-cases/02-ONB.md`](../../test-cases/02-ONB.md) and TC-APP-064 in [`test-cases/03-APP.md`](../../test-cases/03-APP.md). |

## Summary

Students can now read the privacy policy and terms of service they accept at signup, and the
account records when they accepted the policy and which version. A student account nobody has
signed in to for 5 years is deleted, as the policy says, and every sign-in is now recorded so that
rule can work.

Two ways students got stuck applying are fixed: the signup wizard now asks which intake to apply
for when a company has more than one open, and the new application form lists missing profile
details before the student fills it in.

Company admins get a welcome email when they can first sign in. Building Staff accounts can no
longer be created, since the role has no admin access yet.

The rest is fixes and hardening: notification streams no longer count as 500s (the cause of the
critical 5xx alert), the tenant filter warning only fires on real unfiltered reads, signing out
with an expired session no longer freezes the tab, notifications stop polling after the session
ends, and PROD deploys remove old images so the disk stops filling up.

The release has two migrations, a new nightly job, a new email and one API change for signup
clients. Read [Before deploy](#before-deploy) first: the policy promises document deletion that is
switched off on PROD unless a setting is changed.

## New for students

- **Privacy policy and terms of service.** `/privacy` and `/terms` are public pages, readable
  before signing up. Both signup links open them in a new tab without ticking the agreement box,
  and both are in the account menu after sign-in. (#562)
- **Consent is recorded.** Signup cannot be completed without the tick, and the account stores when
  the privacy policy was accepted and its version, `2026-11-30`. Accounts created before this
  release have no record. (#562)
- **Choosing an intake in the signup wizard.** When a company has more than one open intake, the
  wizard asks which one; with one, it is chosen without asking. **Continue to Review** stays
  disabled until a building is picked and every company is ready. Before, the application was
  refused with a 409 and the student could not continue. (#595)
- **Missing profile details first.** `/applications/new` lists the profile details the application
  needs (student number, phone, date of birth, gender, emergency contact name and phone) in place of
  the form. "Complete profile" opens the profile ready to edit and returns to the form after saving.
  (#596)
- **Unused accounts are deleted.** A student account with no sign-in for 5 years is deleted with
  everything in it, the same as Delete Account. A student with an application in progress or a
  room offered, accepted or occupied is kept. Nothing can qualify before 2031. (#585)
- **Signing out after the session expired works.** The tab no longer freezes, and it stops polling
  for notifications from the login page. (#598, #602)

## New for company admins

- **Welcome email.** "Your Admin Account Is Ready" is sent when a company admin is added to a
  company, or created with one in user management. It names the company, the email to sign in
  with and the sign-in link, and says whether they will choose a password at first sign-in. It
  contains no password. A company admin created without a company gets nothing until a company
  adds them. (#568)

## New for platform admins and platform staff

- **Building Staff is no longer offered** when creating a user, and the backend refuses it with
  "Building staff accounts cannot be created yet: the role has no admin access". The role could
  sign in but every admin page failed. Existing Building Staff accounts are untouched. The create
  user dialog now opens on Tenant Admin, with the company optional. (#600)
- The welcome email above goes out when a platform admin adds an admin to a company, or creates
  a Tenant Admin with a company. (#568)

## Fixes and security hardening

| PR | Fix |
|----|-----|
| #589 | A notification stream ending was sent through the security filters again as an `ASYNC` dispatch, refused, logged as `Access Denied` and counted as a 500. That was all 118 of PROD's 5xx in the 14 days to 10 December, and what set off the critical 5xx alert. The `ASYNC` dispatch is now permitted; a request without a token is still refused. |
| #603 | `action=tenantFilterNotApplied` fired on ordinary tenant admin requests (262 of 269 on PROD). It now fires only when a tenant-scoped list or count is read with a tenant in context and no transaction, and names the repository method and the caller. |
| #598 | Notification polling kept running after the session ended (962 403s on PROD in 14 days). It stops once the token is gone, and on a 401. |
| #602 | Signing out with an expired token looped until the browser ran out of stack. An expired token is no longer sent to `/api/auth/logout`. |
| #601 | Tests now prove the tenant filter hides another company's building images, staged allocations, in-app notifications and activity log rows. Test only. |
| #582 | The frontend lockfile clears all 5 critical and 45 high npm advisories (Angular 21.2.26, Material 21.2.14). 23 moderate ones in the Angular CLI and dev server need Angular 22. |
| #583, #597 | A component under the 300-line limit, and the README CI badge. No behaviour change. |

## Operations and deployment

### Flyway migrations

| Migration | Change | PR |
|-----------|--------|----|
| `V2026_11_30_1000__app_user_privacy_policy_consent.sql` | `app_user.privacy_policy_accepted_at TIMESTAMP` and `privacy_policy_version VARCHAR(20)`, both nullable, no backfill | #562 |
| `V2026_11_30_1100__app_user_last_login_at.sql` | `app_user.last_login_at TIMESTAMP`, nullable, set on each successful sign-in from now on | #585 |

Both only add nullable columns, so they are quick and lock `app_user` only briefly.

### Settings and environment

New, all with working defaults, documented in `.env.example`:

| Variable | Default | Meaning |
|----------|---------|---------|
| `ACCOUNT_RETENTION_INACTIVE_YEARS` | `5` | Years without a sign-in before a student account is deleted |
| `ACCOUNT_RETENTION_CRON` | `0 0 4 * * *` | When the sweep runs, in UTC |
| `ACCOUNT_RETENTION_DRY_RUN` | `false` | `true` logs what would be deleted and deletes nothing |

Unlike the document job, the account job acts by default: sign-ins are recorded from this release
and accounts date from 2026, so nothing can be deleted for years.

Existing, and now promised by the privacy policy: `DOCUMENT_RETENTION_DRY_RUN` (default `true`).
See [Before deploy](#before-deploy).

### Jobs, emails and logs

- **New job** `inactiveAccountRetention` in `ScheduledJobRunner`, daily at 04:00 UTC. It logs
  `job=inactiveAccountRetention action=complete deleted=N`, and counts
  `sas.jobs.inactiveAccountRetention.processed` and `.failures`. Deleted accounts are logged by
  user id only. (#585)
- **New email** `admin-welcome.html`, subject "Your Admin Account Is Ready", stored as a
  `WELCOME_EMAIL` notification before sending so the retry job can resend it. (#568)
- **Changed log line.** `action=tenantFilterNotApplied` now carries `method={Repository}.{method}`
  and `caller={Class}.{method}`. Nothing in `tools/` or `docs/` matches on it. (#603)
- **Fewer errors.** `Unable to handle the Spring Security Exception because the response is already
  committed` should stop, and `uri="/error", status="500"` should stop growing. (#589)

### Deploy scripts and repository settings

- **`tools/prod/start.sh`** now runs `tools/deploy/remove-old-images.sh` once the new release is
  ready. It removes backend and frontend images that no container uses, prints `old images:` and
  the disk use, and never fails the deploy. The next Deploy PROD is its first real run. Rolling
  back now pulls the previous images from ECR, which keeps the last 20. (#590)
- **`.github/dependabot.yml`** takes effect once it is on `main`. Dependabot then opens grouped
  weekly npm and Gradle, and monthly Docker and GitHub Actions, pull requests against `develop`.
  Leave **Dependabot security updates** off in the repository settings: they always target `main`.
  (#582)

### API changes

| Endpoint | Change | PR |
|----------|--------|----|
| `POST /api/auth/signup` | **Requires** `"acceptedPrivacyPolicy": true`. Without it: 400 "You must accept the Privacy Policy". The web app and `tools/k6/seed-data/seed.js` send it. | #562 |
| `POST /api/admin/users` | `userRole: "Building_Staff"` is refused with 409 (the handler's status for `IllegalArgumentException`) and "Building staff accounts cannot be created yet: the role has no admin access". | #600 |
| `POST /api/admin/unassigned-admins/{userId}/assign` | Unchanged contract; now sends the welcome email after it commits. | #568 |
| Security | The `ASYNC` dispatcher type is permitted, like `ERROR`. | #589 |

New public frontend routes: `/privacy` and `/terms`. No new backend endpoints.

### Before deploy

1. **Document retention.** The privacy policy says documents are deleted 12 months after a
   student's last application closes. `DocumentRetentionJob` only deletes when
   `DOCUMENT_RETENTION_DRY_RUN=false`, and PROD's value is in SSM. Read the job's latest dry-run
   line on PROD (`job=documentRetention action=dryRun wouldDelete=...`) and
   `docs/BACKUP_AND_RESTORE.md`, then set it to `false` with or before this release.
2. **Signup clients.** If anything other than the web app calls `POST /api/auth/signup`, it must
   send `acceptedPrivacyPolicy: true` from this release.
3. **Terms of service.** The terms in `/terms` were written from what the platform does. Confirm the
   text is final, in particular the account rules (no minimum age), suspension for false documents,
   and the responsibility section.

### After deploy

On NONPROD, which this release reaches when it merges into `main`:

1. **Pages.** Signed out, open `/privacy` and `/terms`. Both load with the company details and the
   contact block. On `/signup`, both links open in a new tab and the box stays unticked.
2. **Consent.** Sign up a new student with the box ticked. Then:
   ```sql
   SELECT email, privacy_policy_version, privacy_policy_accepted_at, last_login_at
   FROM app_user ORDER BY id DESC LIMIT 1;
   ```
   The version is `2026-11-30` and the time is set. Sign in again; `last_login_at` is set.
3. **Intake choice.** Run TC-ONB-022 in `test-cases/02-ONB.md` with a company that has two open
   intakes: the wizard asks for one, and the application is accepted.
4. **Missing profile.** Run TC-APP-064 in `test-cases/03-APP.md`: a student with an incomplete
   profile sees the list before the form, completes the profile and comes back.
5. **Welcome email.** As a platform admin, create a Tenant Admin with a company, and add an
   existing unassigned admin to a company. Each gets "Your Admin Account Is Ready". Building Staff
   is not in the role list.
6. **Sessions.** Sign in, then replace `token` in local storage with an expired one and click
   around: the app goes to `/login` without freezing, and the network tab shows no further
   `/api/notifications` calls.
7. **Logs and metrics.** Browse a few admin pages as a company admin: no `tenantFilterNotApplied`
   line. Open and leave a page with notifications: no `/error` 500 and no `Access Denied` line.
8. **Next morning.** The 04:00 UTC run logs `job=inactiveAccountRetention action=complete deleted=0`.

On PROD, run the "Checks after any deploy" in `docs/PROD_RUNBOOK.md`, and check the Deploy PROD
log shows the `old images:` line with the disk use after cleanup.

### Rollback

This release applies two migrations, so by the runbook's rule ("Rolling back" in
`docs/PROD_RUNBOOK.md`) going back to the previous images needs a database restore with them
(`docs/BACKUP_AND_RESTORE.md`). The NONPROD run for `499f5bf3`, which PROD runs now, is
`44732175019`. Both migrations only add nullable columns, so fixing forward is usually simpler.

Rolling back after the first PROD deploy downloads the previous images from ECR, since #590
removes them from the server.

## Breaking changes and behaviour changes

- `POST /api/auth/signup` without `acceptedPrivacyPolicy: true` is refused. (#562)
- Building Staff accounts cannot be created. (#600)
- Company admins receive an email they did not get before. (#568)
- Student accounts with no sign-in for 5 years are deleted automatically. (#585)
- Dependabot starts opening pull requests against `develop`. (#582)

## Known limitations and open decisions

1. **Terms version.** The account stores the privacy policy version only. The terms share its
   date today; if they change separately, record their version too.
2. **What Building Staff may do** is not decided (#414). If the role is built, staff see their
   whole company.
3. **Wizard refresh.** After a page refresh the student chooses the intake again when a company has
   several. (#595)
4. **Two lists of required profile details**, `missing-profile-details.ts` and
   `ApplicantProfileCheck`, must change together. (#596)
5. **23 moderate npm advisories** remain until Angular 22. (#582)
6. **MFA on the AWS admin user** is still open (#560).
7. **17 components are over the 300-line limit** (#302, being split after this release).

How it was checked: CI on every pull request and on the push to `develop` (backend build and tests
including the integration and PostgreSQL tests, frontend lint and tests, both images). New pages
were checked in a browser against a mocked API. NONPROD is the first run against a real backend
for #562, #595, #596 and #568.

## Included pull requests

In merge order on `develop`.

| PR | Title | Linked issues |
|----|-------|---------------|
| [#582](https://github.com/beezhub/student-accommodation-system/pull/582) | fix(deps): clear frontend advisories and add Dependabot updates for develop | #581 |
| [#583](https://github.com/beezhub/student-accommodation-system/pull/583) | refactor(frontend): bring building-browse component under 300 lines | Refs #302 |
| [#562](https://github.com/beezhub/student-accommodation-system/pull/562) | feat(privacy): publish the privacy policy students accept at signup | Closes #559 |
| [#568](https://github.com/beezhub/student-accommodation-system/pull/568) | feat(email): welcome an admin when they are added to a company | Closes #419 |
| [#585](https://github.com/beezhub/student-accommodation-system/pull/585) | feat(privacy): delete student accounts unused for 5 years | Closes #584 |
| [#589](https://github.com/beezhub/student-accommodation-system/pull/589) | fix(security): let a notification stream end without Access Denied | Closes #587 |
| [#590](https://github.com/beezhub/student-accommodation-system/pull/590) | fix(ops): remove old app images after a PROD deploy | Closes #588 |
| [#595](https://github.com/beezhub/student-accommodation-system/pull/595) | fix(applications): let the signup wizard choose an intake | Closes #591 |
| [#596](https://github.com/beezhub/student-accommodation-system/pull/596) | fix(applications): show missing profile details before the form | Closes #592 |
| [#597](https://github.com/beezhub/student-accommodation-system/pull/597) | docs: point the README CI badge at beezhub | Closes #580 |
| [#601](https://github.com/beezhub/student-accommodation-system/pull/601) | test(tenancy): prove the tenant filter hides four more entities | Closes #586 |
| [#603](https://github.com/beezhub/student-accommodation-system/pull/603) | fix(security): warn only when a tenant read skips the filter | Closes #594 |
| [#600](https://github.com/beezhub/student-accommodation-system/pull/600) | fix(users): stop creating building staff accounts | Closes #414 |
| [#598](https://github.com/beezhub/student-accommodation-system/pull/598) | fix(notifications): stop polling once the session has ended | Closes #593 |
| [#602](https://github.com/beezhub/student-accommodation-system/pull/602) | fix(auth): skip the logout call when the token has expired | Closes #599 |
