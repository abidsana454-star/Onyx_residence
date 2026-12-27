# Launch checklist (day 126)

## Before
- [ ] Content QA 100 % ticked, CSV saved (`/admin/qa`)
- [ ] Zero critical bugs (`bug-log.md`)
- [ ] Device matrix filled, real browsers included (`device-matrix.md`)
- [ ] Performance report saved from **production** (`performance-report.md`)
- [ ] Admin password changed from the demo one; demo accounts removed
- [ ] `NEXT_PUBLIC_SITE_URL` = the real domain; `robots` allows indexing only on production
- [ ] Prices setting confirmed with the client (`pilot.json` → `showPrices`)
- [ ] Enquiry e-mails reach the client's sales address (send one test lead)
- [ ] WhatsApp number set and tested (`NEXT_PUBLIC_WHATSAPP`)
- [ ] Backups running and **one restore tested** (`production-setup.md` § 7)
- [ ] Uptime monitor and Sentry alerts reach your phone / e-mail

## Launch
- [ ] Deploy the tagged commit (`git tag pilot-v1 && git push --tags`)
- [ ] Open the site on a phone outside the office Wi-Fi
- [ ] Send the link to the client

## After (first 48 h)
- [ ] Check Sentry once a day, check leads arrive
- [ ] Write the retrospective (`retrospective.md`)
