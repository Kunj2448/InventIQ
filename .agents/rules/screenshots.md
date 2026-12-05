---
trigger: always_on
---

# Screenshot Storage Rule

Whenever browser verification screenshots are captured in this project:
1. Delete all previous screenshot files inside `screenshots/inventiq-2.0/` before saving the new ones.
2. Copy the newly captured screenshots into `screenshots/inventiq-2.0/` using clear, numbered filenames (e.g., `01-login.png`, `02-admin-dashboard-light.png`).
3. Always report the `screenshots/inventiq-2.0` folder path to the user.
