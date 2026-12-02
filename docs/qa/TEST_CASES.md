# BookSpace - Test Cases

Test accounts: alice (owner), bob (friend), dave (other). Use the shared test password.

## US-01 Registration and login

| ID | Type | Steps | Expected result | Result | Bug |
| --- | --- | --- | --- | --- | --- |
| TC-01-01 | Happy path | Open /signup, enter a new name, email and password, then submit the form | Account is created, the feed opens and the name appears in the header | Not run | |
| TC-01-02 | Edge | Open /signup and use an existing email (alice@bookspace.test) | "Email is already registered" message appears, no new account is created | Not run | |
| TC-01-03 | Access | Log in, log out and open /bookshelf manually | Redirect to /login | Not run | |
| TC-01-04 | Negative | Log in with a valid email and wrong password | An error message appears, login fails | Not run | |
| TC-01-05 | Negative | Submit the registration form with empty fields | Form is not submitted and validation messages appear | Not run | |
| TC-01-06 | Negative | Register with an email without @, for example abc | Validation error | Not run | |
| TC-01-07 | Boundary | Register with a password of 1-5 characters | Registration is rejected with a message about minimum password length | Not run | |
| TC-01-08 | Access | Without logging in, open /bookshelf, /friends, /messages, /settings, /profile/edit and /clubs | Each page redirects to /login | Not run | |
| TC-01-09 | Persistence | Log in and refresh the page (F5) | User stays logged in | Not run | |
| TC-01-10 | UI | After login, press the browser Back button from the feed | Login form is not shown to a logged-in user, or the behavior is clear | Not run | |

## US-02 User profile

| ID | Type | Steps | Expected result | Result | Bug |
| --- | --- | --- | --- | --- | --- |
| TC-02-01 | Happy path | Log in as alice, open /profile/edit, change the name and save | New name appears on the profile and in the header | Not run | |
| TC-02-02 | Happy path | Change the bio and save | Bio is updated on /u/alice | Not run | |
| TC-02-03 | Happy path | Upload a JPG or PNG avatar up to 1 MB | Avatar appears on the profile and in the header | Not run | |
| TC-02-04 | Negative | Upload a non-image file (e.g. PDF) or a very large file | An error message appears and the avatar does not change | Not run | |
| TC-02-05 | Negative | Clear the name field and save | A warning or error appears, the name does not become empty | Not run | |
| TC-02-06 | Boundary | Enter a name with 200+ characters and a long bio | Input is limited with a message, or text is displayed without breaking the layout | Not run | |
| TC-02-07 | Access | Log in as dave and open /u/alice | Alice's profile is visible but there is no Edit button | Not run | |
| TC-02-08 | Access | Log in as dave, use two tabs and save changes on /profile/edit | Only Dave's profile changes. Alice's profile stays the same | Not run | |
| TC-02-09 | Security | Enter `<script>alert(1)</script>` as the name and save | Input is displayed as plain text, the script does not run | Not run | |

## US-03 Book search and book details

| ID | Type | Steps | Expected result | Result | Bug |
| --- | --- | --- | --- | --- | --- |
| TC-03-01 | Happy path | Open /search and enter Abai | A list of books appears with titles, authors and covers | Not run | |
| TC-03-02 | Edge | Find a book without a cover (try uncommon book titles) | Default BookSpace cover is displayed | Not run | |
| TC-03-03 | Edge | Search for xqzt | "No books found" message appears | Not run | |
| TC-03-04 | Happy path | Search by author (Tolstoy) | Books by the author are displayed | Not run | |
| TC-03-05 | Negative | Submit an empty search query | No error or blank screen, behavior is clear | Not run | |
| TC-03-06 | Security | Search for `<b>test</b>` and `' OR 1=1 --` | App does not crash and input is not executed as code | Not run | |
| TC-03-07 | Happy path | Open a book from the search results | Book page shows the title, author, cover, description and number of pages | Not run | |
| TC-03-08 | Edge | Search in Russian (Абай) and Kazakh | Results or "No books found" message, no errors | Not run | |
| TC-03-09 | Resilience | Enter several search queries quickly | Results of the last query are displayed | Not run | |

## US-04 Bookshelf

| ID | Type | Steps | Expected result | Result | Bug |
| --- | --- | --- | --- | --- | --- |
| TC-04-01 | Happy path | Open a book, click Add to shelf and select Reading | Book appears in the Reading section on /bookshelf | Not run | |
| TC-04-02 | Edge | Add a book from Want to Read to Reading again | Book status changes without creating a duplicate | Not run | |
| TC-04-03 | Happy path | Change the book status to Read | Book moves to the Read section | Not run | |
| TC-04-04 | Happy path | Remove a book from the shelf | Book is removed and Add to shelf appears again on the book page | Not run | |
| TC-04-05 | Persistence | Add a book, log out and log in again | Book is still on the shelf | Not run | |
| TC-04-06 | Access | Log in as dave and view Alice's shelf on /u/alice | Shelf visibility follows Alice's settings (public / friends / private) | Not run | |

## US-05 Reading progress

| ID | Type | Steps | Expected result | Result | Bug |
| --- | --- | --- | --- | --- | --- |
| TC-05-01 | Happy path | Take a 320-page book in Reading and enter 160 pages | 160 / 320 (50%) is displayed | Not run | |
| TC-05-02 | Boundary | Enter 0 | 0% is displayed or a clear error message appears | Not run | |
| TC-05-03 | Boundary | Enter the total number of pages | Progress is 100% | Not run | |
| TC-05-04 | Negative | Enter more pages than the book has, for example 9999 | Value is rejected or limited to the maximum. Progress does not exceed 100% | Not run | |
| TC-05-05 | Negative | Try -5, abc, an empty value and 1.5 | An error message appears and saved data is not affected | Not run | |
| TC-05-06 | Access | Set visibility to private, then check as bob and dave | Only the owner can see the progress | Not run | |
| TC-05-07 | Access | Set visibility to friends | Alice and Bob can see the progress, Dave cannot | Not run | |

## US-06 Friends

| ID | Type | Steps | Expected result | Result | Bug |
| --- | --- | --- | --- | --- | --- |
| TC-06-01 | Happy path | Log in as dave, open /u/alice and click Add friend | Request is sent and its status is shown | Not run | |
| TC-06-02 | Happy path | Log in as alice and accept the request on /friends | Both users appear in each other's friends list | Not run | |
| TC-06-03 | Happy path | Reject an incoming friend request | Request disappears and users do not become friends | Not run | |
| TC-06-04 | Happy path | Cancel an outgoing friend request | Request is cancelled | Not run | |
| TC-06-05 | Negative | Send another request to the same user | No duplicate request, a clear message appears | Not run | |
| TC-06-06 | Negative | Open your own profile | No Add friend button on your own profile | Not run | |
| TC-06-07 | Edge | Block a user | User is blocked and friend requests between the two users are not possible | Not run | |

## US-07 / US-08 Posts, likes and comments

| ID | Type | Steps | Expected result | Result | Bug |
| --- | --- | --- | --- | --- | --- |
| TC-07-01 | Happy path | Create a post with an attached book | Post appears in the feed with the book title | Not run | |
| TC-07-02 | Negative | Publish an empty post | Post is not published | Not run | |
| TC-07-03 | Access | Set post visibility to friends and check as bob and dave | Bob can see the post, Dave cannot | Not run | |
| TC-07-04 | Access | Set post visibility to private and check as bob | Bob cannot see the post | Not run | |
| TC-07-05 | Boundary | Create a post with 5000+ characters | Text is limited or displayed correctly | Not run | |
| TC-07-06 | Security | Enter `<img src=x onerror=alert(1)>` in a post | Input is displayed as text and the script does not run | Not run | |
| TC-08-01 | Happy path | Like another user's post | Like count increases by 1 | Not run | |
| TC-08-02 | Happy path | Click the like button again | Like is removed and count decreases by 1, no duplicate likes | Not run | |
| TC-08-03 | Happy path | Add a comment | Comment appears under the post | Not run | |
| TC-08-04 | Negative | Submit an empty comment | Comment is not submitted | Not run | |
| TC-08-05 | Persistence | Refresh the page after liking and commenting | Like and comment are saved | Not run | |

## US-09 Reviews and ratings

| ID | Type | Steps | Expected result | Result | Bug |
| --- | --- | --- | --- | --- | --- |
| TC-09-01 | Happy path | Open a book page, give it 4 stars and write a review | Review is visible and average rating is updated | Not run | |
| TC-09-02 | Edge | Write a second review for the same book | New review replaces the old one, no duplicate reviews from the same user | Not run | |
| TC-09-03 | Negative | Submit a review without selecting stars | Review is rejected or a clear message appears | Not run | |
| TC-09-04 | Happy path | Submit two reviews from different users with ratings of 5 and 4 | Average rating is 4.5 | Not run | |

## US-10 Private messages

| ID | Type | Steps | Expected result | Result | Bug |
| --- | --- | --- | --- | --- | --- |
| TC-10-01 | Happy path | Alice sends "Have you read this?" to her friend Bob | Bob sees the message when opening the chat or within about 5 seconds | Not run | |
| TC-10-02 | Access | Log in as alice and open Dave's profile (not a friend) | No Message button | Not run | |
| TC-10-03 | Access | Log in as alice, open /messages and try to start a chat with a non-friend | Chat cannot be started because the user is not in the friends list | Not run | |
| TC-10-04 | Negative | Send an empty message | Message is not sent | Not run | |
| TC-10-05 | Boundary | Send a very long message | Message is displayed correctly | Not run | |
| TC-10-06 | Persistence | Refresh the page | Message history is saved and messages are in the correct time order | Not run | |
| TC-10-07 | Access | Log in as dave and check the chat list | Alice and Bob's chat is not visible | Not run | |

## General checks

| ID | Type | Steps | Expected result | Result | Bug |
| --- | --- | --- | --- | --- | --- |
| TC-X-01 | Charter, Goal 5 | Ask a new user to register, search for a book and add it to the shelf without instructions. Record the time | Completed in less than 10 minutes without help | Not run | |
| TC-X-02 | i18n | Switch between kk, ru and en in the header | All texts and dates change without reloading, selected language is saved | Not run | |
| TC-X-03 | Mobile | Set the screen width to 375 px in DevTools and open the main pages | Bottom navigation is visible, no horizontal scrolling, buttons work | Not run | |
| TC-X-04 | Tablet | Set the screen width to 768 px | Layout is not broken | Not run | |
| TC-X-05 | Browsers | Repeat TC-01-01, TC-03-01 and TC-04-01 in Firefox and Safari / Edge | Same results as in Chrome | Not run | |
| TC-X-06 | Resilience | Disable internet in DevTools (Network, Offline) and try an action | A clear error appears and the app does not freeze | Not run | |
| TC-X-07 | 404 | Open a non-existing address, for example /abracadabra | 404 page is displayed | Not run | |
| TC-X-08 | 404 | Open a non-existing user profile and /books/invalid-id | A clear message appears instead of a blank screen | Not run | |
