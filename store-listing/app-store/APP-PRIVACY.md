# App Store Connect → App Privacy answers (PakJobs Daily 1.0.7)

"Do you or your third-party partners collect data from this app?" → **Yes**

| Data type | Collected | Linked to user | Tracking | Purpose |
|---|---|---|---|---|
| Contact Info → Name | Yes (only if the user fills the profile to post or comment) | Yes | No | App Functionality |
| Contact Info → Email Address | Yes (only on login) | Yes | No | App Functionality |
| Contact Info → Phone Number | Yes (optional WhatsApp number on profile / job post) | Yes | No | App Functionality |
| User Content → Other User Content | Yes (job posts, comments, reports) | Yes | No | App Functionality |
| Identifiers → User ID | Yes (Firebase account id) | Yes | No | App Functionality |
| Identifiers → Device ID | Yes (Firebase Analytics app instance id) | No | No | Analytics |
| Usage Data → Product Interaction | Yes (Firebase Analytics events) | No | No | Analytics |
| Diagnostics → Crash Data | Yes (Firebase) | No | No | App Functionality |
| Location | **No** (the user picks the district; no GPS) | – | – | – |
| Photos | **No** (the CV photo never leaves the phone) | – | – | – |

- **Tracking: No.** iPhone ads are off in 1.0.7 (no AdMob iOS units yet), so there is no App Tracking Transparency prompt.
- When iOS ads are added later: add "Identifiers → Device ID / Usage Data → Advertising Data, used for Third-Party Advertising, Tracking: Yes", add the ATT prompt, and update these answers before that build.
- Account deletion: Profile → Account → Delete account (guideline 5.1.1(v)).
