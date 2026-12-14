# همراه استومی (ostomy companion)

Persian, right-to-left app for colorectal cancer patients with a stoma, to catch fluid loss early
(hypotension, shock, AKI, CKD). Intended for hospitals in Oman and Dubai.

## Open it
Double-click `index.html`. No installation and no internet are needed.

Both logins are a demo: type any phone number and the 5-digit code appears on screen.

## Where things are
| File | Content |
|---|---|
| `js/core.js` | storage, alert rules, garden stages, charts, sample patients |
| `js/patient.js` | home, daily record, alarm, report, education, garden, prescription |
| `js/lessons.js` | education lessons; add videos here |
| `js/doctor.js` | doctor panel |
| `js/main.js` | login and navigation |

## Add a video
Put the file in a `videos` folder, then set `video: 'videos/name.mp4'` on the lesson in `js/lessons.js`.

## Alert rules (need clinical approval)
Last 24 hours, ileostomy: more than 800 mL is yellow, 2000 mL or more is red (both editable per patient).
Danger symptoms, blood or black output, or dizziness with high output or dark urine are red.

## Before real patients
- Real login (SMS) and a server with a database. Today data stays in one browser, so a doctor
  only sees patients who used the same device.
- Alarms reach the patient only while the app is open; the doctor is not notified.
- Privacy and regulatory review for patient data in Oman and the UAE.
- Clinical review of every warning, threshold and lesson text.
