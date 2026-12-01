# Testing

Draft test plan. Record actual results and status when each case is run.

## Test Approach

| Method | Purpose | Execution |
| --- | --- | --- |
| Black box | Check behavior through the UI and API | Browser, Postman, or cURL |
| White box | Exercise isolated pose-engine logic | TypeScript scripts in `scripts/` |

Camera access, lighting, body position, and optional BLE hardware are best checked in a representative setup.

## Test References

The test matrix retains the original specification IDs for functional requirements (FR-01–FR-30), user stories (US-01–US-12), use cases (UC-01–UC-15), business rules (BR-01–BR-18), and nonfunctional requirements (NFR-01–NFR-12).

## Environment and Test Data

| Item | Setup |
| --- | --- |
| Browser | Chrome or Edge for BLE, with optional Firefox and Safari coverage without BLE |
| Device | Laptop with webcam, with optional phone coverage |
| Accounts | Admin, Coach (`C00001`), Client (`U00001`), a suspended test account, and `DEMO-GUEST`. Use the seed or Admin dashboard. |
| Sensor | Optional standard BLE heart rate device |
| Tools | Postman or cURL, DevTools Network and Cookies, Prisma Studio |

## Black Box Test Cases

### Authentication & Sessions

| ID | Scenario | Setup and steps | Expected result | Ref |
| --- | --- | --- | --- | --- |
| TC-AUTH-01 | Valid login | POST /api/login with the correct email and password for an existing account | 200 with `success:true` and HttpOnly `straps_session`. Response omits `password` and `totpSecret`. | US-02 |
| TC-AUTH-02 | Wrong password | POST /api/login for an existing account with an incorrect password | 401, “Invalid email or password” | US-02 |
| TC-AUTH-03 | Unregistered email | POST /api/login with an unknown email | 401 with the same response as TC-AUTH-02 | NFR-02 |
| TC-AUTH-04 | Suspended account | Sign in with the correct password for a suspended account | 403, “Account is suspended” | BR-05 |
| TC-AUTH-05 | Suspended account with wrong password | Attempt sign-in with an incorrect password | 401 without disclosing suspension | NFR-02 |
| TC-AUTH-06 | Email case | Sign in as `user@x.com` when stored as `User@x.com` | Login succeeds | – |
| TC-AUTH-07 | Login rate limit | Exceed 10 failed attempts per email within 10 minutes | 429, “Too many login attempts” | NFR-05 |
| TC-AUTH-08 | Role redirect | Sign in with each role and observe the destination | Admin → /admin/dashboard, Coach → /coach/dashboard, Client → /client | US-02 |
| TC-AUTH-09 | Logout | While signed in, send DELETE /api/login and open /client | Cookie is cleared. /client redirects to / | FR-03 |
| TC-AUTH-10 | API without a cookie | GET /api/menus while signed out | 401 with `success:false` and `error:"Unauthorized"` | NFR-03 |
| TC-AUTH-11 | Invalid or expired session | Check session validation with invalid and expired token fixtures | Protected API returns 401 and pages redirect to / | NFR-01 |
| TC-AUTH-12 | Token purpose validation | Review session validation for token types other than `session` | Only session tokens pass validation | NFR-01 |
| TC-AUTH-13 | Client recap synchronization | Sign in as a Client with a MongoDB session lacking a UserRecap | The recap appears in history | FR-29 |

### Registration & Password Reset

| ID | Scenario | Setup and steps | Expected result | Ref |
| --- | --- | --- | --- | --- |
| TC-REG-01 | Successful registration | Initialize with an unused email and complete verification with the correct OTP | 200, account created and signed in | US-01 |
| TC-REG-02 | Missing required field | POST /api/register/init without `name` | 400 | FR-01 |
| TC-REG-03 | Under minimum age | Use a birth date 10 years ago | 400, “at least 13” | BR-03 |
| TC-REG-04 | Invalid date format | Submit an invalid birth date such as `abc` | 400 | – |
| TC-REG-05 | Duplicate ID | Initialize with an existing `customId` | 409 | BR-02 |
| TC-REG-06 | Duplicate email | Initialize with an existing email | 409 | BR-02 |
| TC-REG-07 | Wrong OTP | Initialize and verify with an incorrect code | 400, “Invalid verification code” | US-01 |
| TC-REG-08 | Expired OTP | Attempt verification more than 10 minutes after initialization | 400, “session expired” | BR-17 |
| TC-REG-09 | Resend invalidates old code | Initialize twice and check both codes | First code is rejected and second is accepted | BR-17 |
| TC-REG-10 | Registration rate limit | Exceed five initialization requests per minute from one IP | 429 | NFR-05 |
| TC-REG-11 | Registration role validation | Review server-side role validation | Only Client and Coach roles should be accepted. This check is pending in code. | BR-01 |
| TC-PWD-01 | Reset for an existing account | POST /api/auth/forgot with an existing email | 200 with `resetToken`. An email OTP is sent. | US-03 |
| TC-PWD-02 | Reset for an unknown account | POST /api/auth/forgot with an unknown email | 200 with the same response shape | NFR-02 |
| TC-PWD-03 | Correct reset code | Request a reset, then POST /api/auth/verify with the correct code | 200 with `updateToken` | US-03 |
| TC-PWD-04 | Wrong reset code | POST /api/auth/verify with an incorrect code | 401, “Invalid code” | US-03 |
| TC-PWD-05 | Expired reset code | Verify more than 15 minutes after requesting a reset | 400, “Reset session invalid or expired” | BR-17 |
| TC-PWD-06 | Password shorter than six characters | POST /api/auth/reset with a valid update token and `12345` | 400 | BR-04 |
| TC-PWD-07 | Reset and sign in | Complete reset, then try the new and old passwords | New password works and old password fails | US-03 |
| TC-PWD-08 | Verification rate limit | Exceed five verification attempts in 10 minutes | 429 | BR-18 |

### Authorization & Role Access

| ID | Scenario | Setup and steps | Expected result | Ref |
| --- | --- | --- | --- | --- |
| TC-ACL-01 | Client opens Admin dashboard | Open /admin/dashboard as Client | Redirect to /client | FR-07 |
| TC-ACL-02 | Client opens Coach dashboard | Open /coach/dashboard as Client | Redirect to /client | FR-07 |
| TC-ACL-03 | Coach opens Admin dashboard | Open /admin/dashboard as Coach | Redirect to /coach/dashboard | FR-07 |
| TC-ACL-04 | Admin opens Coach dashboard | Open /coach/dashboard as Admin | Redirect to /admin/dashboard | FR-07 |
| TC-ACL-05 | Signed-out page access | Open /client while signed out | Redirect to / | FR-07 |
| TC-ACL-06 | Client requests Admin API | Request /api/admin/track as Client | 403 | NFR-03 |
| TC-ACL-07 | Admin suspended during active session | Suspend another test Admin and check their next Admin API request | 401 or 403 when the database status is checked | NFR-03 |
| TC-ACL-08 | Record-level authorization | Review identity and ownership checks in menu handlers | Access should follow session identity and ownership. Code review found incomplete checks. | NFR-03 |

### Admin

| ID | Scenario | Setup and steps | Expected result | Ref |
| --- | --- | --- | --- | --- |
| TC-ADM-01 | View statistics | GET /api/admin/track | 200 with statistics and user list | FR-23 |
| TC-ADM-02 | Create user | POST /api/admin/userrole without a role | 201, defaults to CLIENT | FR-24 |
| TC-ADM-03 | Duplicate email | POST /api/admin/userrole with an existing email | 409, “User already exists” | FR-24 |
| TC-ADM-04 | Short password | POST /api/admin/userrole below the minimum password length | 400 | BR-04 |
| TC-ADM-05 | Invalid role | Submit role `X` | 400, “Invalid role” | BR-01 |
| TC-ADM-06 | Update another user's role | PATCH the user's ID and role | 200 | FR-24 |
| TC-ADM-07 | Suspend user | PATCH status to SUSPENDED | 200. The suspended user cannot sign in. | BR-05 |
| TC-ADM-08 | Self-suspension | PATCH the current Admin account to SUSPENDED | 400, “cannot suspend or demote” | BR-06 |
| TC-ADM-09 | Self-demotion | PATCH the current Admin account to COACH | 400 | BR-06 |
| TC-ADM-10 | Self-deletion | DELETE the current Admin account | 400 | BR-06 |
| TC-ADM-11 | Missing user | DELETE a nonexistent ID | 404 | FR-24 |
| TC-ADM-12 | Empty update | PATCH with only `id` | 400, “Nothing to update” | – |
| TC-ADM-13 | Delete a user with related records | Attempt to delete a test user with menus or recaps | Record the result. Foreign keys may cause a 500. **[PENDING]** | – |
| TC-ADM-14 | Dashboard polling | Leave the tab active, then hide it | Data refreshes periodically and polling stops when hidden | FR-23 |

### Coach–Client & Menus

| ID | Scenario | Setup and steps | Expected result | Ref |
| --- | --- | --- | --- | --- |
| TC-LNK-01 | Link valid Client | POST /api/coach/link-client with valid IDs | 200 and `coachId` is set | UC-05 |
| TC-LNK-02 | Unknown Client ID | Request a link with an unknown Client ID | 404 | UC-05 |
| TC-LNK-03 | Coach assigned as Client | Request a link using a Coach ID as the Client | 400, “belongs to a Coach” | BR-08 |
| TC-LNK-04 | Missing parameter | Request a link with a missing parameter | 400 | UC-05 |
| TC-LNK-05 | Unlink | POST /api/coach/unlink-client | Null `coachId`. Coach menus no longer appear for the Client. | BR-09 |
| TC-MNU-01 | Create shared menu | POST /api/menus without `clientId` | 200 with null `clientId` | US-04 |
| TC-MNU-02 | Create Client-specific menu | Supply `clientId` | Visible to the designated Client only | BR-10 |
| TC-MNU-03 | Create menu with missing identity | Check POST /api/menus without a user identity header | 401 | UC-04 |
| TC-MNU-04 | Blank menu name | Submit a blank name | Saved as “Custom Program” | – |
| TC-MNU-05 | Client without Coach | GET /api/menus for an unassigned Client | Empty list | BR-09 |
| TC-MNU-06 | Client with Coach | GET /api/menus for an assigned Client | Coach's shared menus and menus for that Client | BR-10 |
| TC-MNU-07 | Coach menu list | GET /api/menus as Coach | Only the Coach's own menus | BR-11 |
| TC-MNU-08 | Delete menu | DELETE /api/menus with and without `id` | 200 for a valid ID and 400 when omitted | FR-09 |
| TC-MNU-09 | Exercise list structure | Create three Squat sets | Three entries with `set_index` and `total_sets` | FR-08 |

### Training & Free Style

| ID | Scenario | Setup and steps | Expected result | Ref |
| --- | --- | --- | --- | --- |
| TC-TRN-01 | Camera permitted | Grant camera permission and start a session | Video and landmark overlay appear | FR-11 |
| TC-TRN-02 | Camera denied | Block camera permission and start | Clear error without a crash | FR-11 |
| TC-TRN-03 | Valid Squat reps | Perform five full squats with a Squat menu | Five repetitions counted | FR-11 |
| TC-TRN-04 | Partial movement | Perform a partial squat with ROM below 40° | Count does not increase | FR-11 |
| TC-TRN-05 | Rep too fast or slow | Perform a rep shorter than 0.5 seconds or longer than 12 seconds | Rep is skipped | FR-11 |
| TC-TRN-06 | Body partly out of frame | Move partway out of frame | Visibility feedback appears and the FSM does not advance | FR-12 |
| TC-TRN-07 | Wrong exercise | Select Bicep Curl and perform a squat | Wrong-exercise feedback appears and count does not increase | BR-16 |
| TC-TRN-08 | Incorrect Hammer Curl wrist position | Perform Hammer Curl with the palm facing up | Wrist validation feedback appears | FR-12 |
| TC-TRN-09 | Bicep/Hammer Curl per-side counter | Move one arm | Only that side's counter increases | FR-11 |
| TC-TRN-10 | Form score | Compare movements with good and poor form | Score and quality reflect their thresholds | FR-12 |
| TC-TRN-11 | Set transition and rest | Complete a set in a three-set menu | Rest timer appears and the next set follows | FR-11 |
| TC-TRN-12 | All 16 exercises | Perform three reps of each exercise | Record the observed count for each exercise. **[PENDING]** | FR-11 |
| TC-TRN-13 | BLE heart rate | Pair a supported sensor | BPM appears and is recorded | FR-15 |
| TC-TRN-14 | Browser without Web Bluetooth | Try connecting from a browser without support | Unsupported message appears | FR-15 |
| TC-TRN-15 | Save recap | Complete and save a session | POST /api/recap/session returns 200. Data is stored in MongoDB and PostgreSQL. | FR-16 |
| TC-TRN-16 | MongoDB unavailable | In a test environment, stop MongoDB and save | 500, “MongoDB Failed,” with UI feedback | FR-16 |
| TC-FRE-01 | Build Free Style session | Add rounds and exercises, then set reps and load | The selections persist in state and training can start | FR-14 |
| TC-FRE-02 | Remove last round | Try deleting with one round remaining | Delete control is disabled | FR-14 |
| TC-FRE-03 | Start without rounds | Check Build with zero rounds | Build is disabled | FR-14 |
| TC-FRE-04 | Free Style recap | Save and check `UserRecap.menuId` | Null | BR-14 |

### Rehab (ROM & Gait)

| ID | Scenario | Setup and steps | Expected result | Ref |
| --- | --- | --- | --- | --- |
| TC-ROM-01 | Live joint angle | Open ROM and move an elbow | Current angle updates live | FR-19 |
| TC-ROM-02 | Min/max | Perform full flexion and extension | Minimum and maximum update | FR-19 |
| TC-ROM-03 | Reset | Press Reset | All values return to their initial state | FR-19 |
| TC-ROM-04 | Independent sides | Move one side | Only that side changes | FR-19 |
| TC-ROM-05 | Accuracy against a goniometer | Compare readings with a reference instrument | Record the difference. **[PENDING]** | FR-19 |
| TC-ROM-06 | Save ROM | Start recording, measure ROM, and save | Linked `UserRecap`, `rom_summary`, and `rom_data` are saved | FR-30 |
| TC-GAIT-01 | Side view | Walk across the camera view | Steps, cadence, step length, and speed appear | FR-20 |
| TC-GAIT-02 | Rear view | Walk facing away from the camera | Step width, symmetry, and sway appear | FR-20 |
| TC-GAIT-03 | Step count | Walk 10 steps | Combined left and right count is about 10 | FR-20 |
| TC-GAIT-04 | Switch view | Switch between side and rear | Metrics reset for the new view | FR-20 |
| TC-GAIT-05 | Save Gait | Record until metrics are available and save | Linked `UserRecap`, `gait_summary`, and `gait_data` are saved | FR-30 |

### Live Monitor

| ID | Scenario | Setup and steps | Expected result | Ref |
| --- | --- | --- | --- | --- |
| TC-MON-01 | Standing | Stand in frame | Standing status | FR-21 |
| TC-MON-02 | Sitting | Sit in frame | Sitting status | FR-21 |
| TC-MON-03 | Alarm outside safe zone | Use a recording or pose fixture with more than 70% of landmarks outside a configured zone and fall classification lasting more than 10 seconds | Visual alarm and immediate log. Without a configured zone, fall status can still appear. | FR-21 |
| TC-MON-04 | Periodic log | Keep a pose in view for more than 60 seconds | A new `ActivityLog` is recorded | FR-22 |
| TC-MON-05 | Log without identity | POST /api/logs without the identity header | 401 | FR-22 |
| TC-MON-06 | Poor lighting | Run in low lighting | No crash. Record any unstable classification. **[PENDING]** | NFR-07 |
| TC-MON-07 | False fall detection | Bend down or sit quickly | Record the false detection rate. **[PENDING]** | FR-21 |

### Recap & LLM

| ID | Scenario | Setup and steps | Expected result | Ref |
| --- | --- | --- | --- | --- |
| TC-RCP-01 | Client recap list | GET /api/recap as Client | Only that Client's recaps | FR-17 |
| TC-RCP-02 | Coach recap list | GET /api/recap as Coach | Recaps for linked Clients | FR-17 |
| TC-RCP-03 | Recap details | GET /api/recap/[id] | Summary and duration | FR-17 |
| TC-RCP-04 | Telemetry | Request `?telemetry=true` | Raw data and HR samples | FR-17 |
| TC-RCP-05 | Delete recap | DELETE /api/recap with valid, missing, and unknown IDs | Row and linked MongoDB documents removed for a valid ID. Missing ID returns 400 and unknown ID returns 404. | FR-17 |
| TC-RCP-06 | Chart zoom | Use the zoom controls | 1× to 4× zoom | FR-17 |
| TC-LLM-01 | Generate summary | POST /api/recap/llm | Two paragraphs saved in `sessionSummary` | FR-18 |
| TC-LLM-02 | Missing recap | Use an unknown recap ID | 404 | FR-18 |
| TC-LLM-03 | No exercise data | Use a recap without `exercise_summary` | 404, “No biomechanical data” | FR-18 |
| TC-LLM-04 | LLM timeout | Make the test endpoint unavailable | UI handles the error without freezing. Fetch timeout is 120 seconds. | FR-18 |
| TC-LLM-05 | No HR data | Generate a summary from a session without HR data | Narrative omits the heart rate section | FR-18 |

### Feedback & UI

| ID | Scenario | Setup and steps | Expected result | Ref |
| --- | --- | --- | --- | --- |
| TC-FBK-01 | Submit feedback | POST /api/feedback | 200 and feedback saved | FR-26 |
| TC-FBK-02 | Submit again | Submit a second POST | The existing row is updated | BR-12 |
| TC-FBK-03 | Missing userId on POST | Submit without `userId` | 401 | FR-26 |
| TC-FBK-04 | Missing userId on GET | Request without `userId` | 400 | FR-26 |
| TC-UI-01 | Language switch | Toggle EN and ID | UI text switches language | FR-27 |
| TC-UI-02 | Theme switch | Toggle light and dark themes | Theme changes and contrast remains legible | FR-27 |
| TC-UI-03 | Responsive layout | Set the viewport to 375px | No horizontal scrolling | NFR-08 |
| TC-DEM-01 | Landing page demo | Run the demo while signed out | Demo runs and saves a `DEMO-GUEST` recap | FR-28 |

## White Box (Unit / Scripts)

| Script | Target | Command | Result |
| --- | --- | --- | --- |
| `scripts/test_rehab_core.ts` | `RehabCore` and repetition FSM | `node --import tsx scripts/test_rehab_core.ts` | Checkout `d91a1e1`, December 1, 2026. Seven non-null results and no exceptions. |
| `scripts/test_har_core.ts` | `HARCore` and `XGBoostPredictor` | `node --import tsx scripts/test_har_core.ts` | Checkout `d91a1e1`, December 1, 2026. Four calls completed and every synthetic input produced `Fall Detected`. |
| `scripts/test-llm.js` | LLM endpoint | `MODEL_API_URL=<test-endpoint> node scripts/test-llm.js` | **[PENDING]** |
| `scripts/check_logs.ts`, `scripts/seed_log.ts` | Activity log seed and review | `npx tsx scripts/...` | — |

The two engine scripts use synthetic landmarks and print results. Camera behavior, count correctness, and classification accuracy require representative test data.

Potential unit tests include `calculateAngle`, the `checkRateLimit` window, OTP helpers, `RepFSM.update` with synthetic sequences to cover counting and idle/ROM thresholds, and `normalizeExerciseName`.

## Nonfunctional Testing

| Type | Coverage | Status |
| --- | --- | --- |
| Security | Review the control gaps in [Security](security.md), including record ownership, registration roles, and session access | **[PENDING]** |
| Performance | Pose frame rate on different laptops and phones, and `POST /api/recap/session` payload size. The code warns above 4 MB. | **[PENDING]** |
| Compatibility | Chrome, Edge, Firefox, Safari, Android, and iOS | **[PENDING]** |
| Model accuracy | Standing, Sitting, and Fall confusion matrix | **[PENDING]** |
| Usability | Tests with Coaches and Clients | **[PENDING]** |

## Defect Report Template

| ID | Title | Module | Severity (Critical/Major/Minor) | Steps | Actual result | Expected result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| BUG-001 | | | | | | | Open |
