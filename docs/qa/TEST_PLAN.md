# BookSpace - Test Plan (QA)

Author: Mustafa Bekadil (QA). Version 1.0, 02.12.2026.
Based on: TSIS 5 (Project Charter, objective 4 and section 2.8), TSIS 6-7 (user stories, Given / When / Then scenarios).

## 1. Objective

Verify that all Must features (US-01 - US-10) work as described in the user stories, that access rules are enforced, and that there are no critical defects before the final demonstration (Charter, objective 4).

## 2. In scope

US-01 registration and login, US-02 profile, US-03 book search and book page, US-04 bookshelf, US-05 reading progress, US-06 friends, US-07 posts, US-08 likes and comments, US-09 reviews and ratings, US-10 private messages.
Also: access rules (owner / friend / other) and language switching (kk / ru / en).

Should features (US-11 book-themed profile, US-12 book clubs) get only a quick check if time allows.

## 3. Out of scope

Mobile and tablet layout checks (not performed in this run), native mobile apps, AI recommendations, analytics, load and security testing, real-time chat (not in the MVP by the grooming decision), marketplace (R2).

## 4. Types of testing

- Functional: test cases from TEST_CASES.md (happy path, edge cases, negative cases).
- Access checks: three accounts - alice (owner), bob (friend), dave (other). This mitigates the "Authentication and access errors" risk from the Charter (owners: Bekadil + Doszhan).
- Cross-browser: Chrome (main), Firefox, Safari / Edge if available.
- Regression: after each fixed bug, repeat the related test cases.

## 5. Environment and test data

- Run: locally with `npm run dev` (http://localhost:5173) or via a Vercel link if Doszhan deploys the site. Running locally requires a `.env.local` file with the Supabase keys, which come from Doszhan.
- Test accounts (seed), password for all: `Password123!`:
  - alice@bookspace.test - friends with bob and carol
  - bob@bookspace.test - friend of alice
  - carol@bookspace.test - friend of alice
  - dave@bookspace.test - no friends ("other user")
- For registration checks, use new emails such as `qa.test+01@gmail.com`.
- Use two browsers, or a normal window plus an incognito window, to be logged in as two users at the same time.

## 6. Defect handling

- Each bug is a separate GitHub Issue using the `bug_report.md` template (steps, expected and actual result, screenshot, environment).
- Labels: `bug` plus a priority: `critical` / `major` / `minor`.
- Critical: the main flow (register -> search -> add to shelf) cannot be completed, private data is exposed, or data is lost.
- Major: a Must feature does not work in one of its scenarios. Minor: cosmetic issues, texts, translations.
- After a fix, Doszhan closes the Issue, QA re-tests it and leaves a "Verified" comment.

## 7. Entry and exit criteria

Entry: the feature is deployed or runs locally, and the developer has closed the related Issue.
Exit: all test cases for Must features are executed, there are 0 open critical bugs, and major bugs are either fixed or agreed with the PM (Aliya).

## 8. Schedule

| Period | QA work |
| --- | --- |
| Sprint 1 (12-25 Oct) | Test cases for US-01, US-02; access check with two accounts |
| Sprint 2 (26 Oct - 8 Nov) | Test cases for US-03, US-04, US-05, US-09 |
| Sprint 3 (9-22 Nov) | Test cases for US-06, US-07, US-08 |
| Sprint 4 (end of semester) | US-10, full regression, bug reports, help with the usability test (3 users) |

## 9. Reporting

Results are recorded in TEST_CASES.md (Result column: Pass / Fail / Blocked) and in the final `docs/TEST_REPORT.md` with the date, environment and links to Issues.
