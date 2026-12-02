# BookSpace QA Test Plan

Author: Mustafa Bekadil (QA)
Version: 1.0
Date: 02.12.2026

Based on TSIS 5 (Charter, Goal 4, Section 2.8) and TSIS 6-7 (User Stories).

## 1. Goal

The goal of testing is to make sure that all Must features work according to the user stories. I also need to check access permissions and make sure there are no critical bugs before the final demonstration.

## 2. Scope

Testing covers registration, login, user profile, book search, book details, bookshelf, reading progress, friends, posts, likes, comments, reviews, ratings and private messages (US-01 to US-10).

I will also check access permissions for different users, mobile layout at 375 px and language switching between Kazakh, Russian and English.

Profile themes and book clubs (US-11 and US-12) will be tested if there is enough time.

## 3. Out of scope

Native mobile applications, AI recommendations, analytics, load testing, security testing and marketplace are not included in this test plan. Real-time chat is also excluded because it is not part of our MVP.

## 4. Testing approach

Functional testing will be done using the test cases from TEST_CASES.md. It includes positive, negative and boundary cases.

For access testing, I will use three accounts: alice as the owner, bob as a friend and dave as another user. This is related to the authentication and access risk mentioned in our Charter.

Chrome will be the main browser for testing. I will also check Firefox, Edge or Safari if available.

Mobile and tablet layouts will be checked at 375 px and 768 px using browser DevTools. After each bug fix, I will repeat the related test cases.

## 5. Test environment

The application can be started locally using npm run dev at http://localhost:5173. If Doszhan deploys the project, testing can also be done online.

For local testing, I need the .env.local file with Supabase keys from Doszhan.

Test accounts:

alice@bookspace.test

bob@bookspace.test

carol@bookspace.test

dave@bookspace.test

Alice is friends with Bob and Carol. Dave has no friends. All test accounts use the same test password.

For registration testing, I will use new email addresses. To test interactions between users, I will use two browsers or an incognito window.

## 6. Bug reporting

Each bug will be reported as a separate GitHub Issue using the bug_report.md template. The report will include reproduction steps, expected result, actual result, screenshot and testing environment.

Critical bugs are problems that block the main user flow, cause data loss or expose private information.

Major bugs are problems where a Must feature does not work in a certain scenario.

Minor bugs are mostly related to design, text and translations.

After Doszhan fixes a bug, I will test it again and leave a Verified comment if the problem is solved.

## 7. Testing criteria

Testing starts when the feature works locally or is deployed and the developer closes the related Issue.

Testing is considered completed when all Must features are tested, there are no open critical bugs and all major bugs are fixed or accepted by our PM, Aliya.

## 8. Schedule

Sprint 1 (12-25 October): US-01, US-02 and access testing.

Sprint 2 (26 October - 8 November): US-03, US-04, US-05 and US-09.

Sprint 3 (9-22 November): US-06, US-07 and US-08.

Sprint 4 (end of semester): US-10, regression testing, bug reporting and usability testing with three participants.

## 9. Test results

All results will be recorded in TEST_CASES.md as Pass, Fail or Blocked.

The final report will be added to docs/TEST_REPORT.md with the testing date, environment, results and links to GitHub Issues.
