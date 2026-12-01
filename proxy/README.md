# PakJobs Daily - Careerjet proxy

One Vercel function: `GET /api/jobs?keywords=&location=&page=` returns Careerjet's v4 JSON.

Deploy (once, from this folder):

    npx vercel login                       # shahidjabbarpk@gmail.com
    npx vercel link --yes --project pakjobs-daily-proxy
    npx vercel env add CAREERJET_API_KEY production   # paste the key from the Careerjet publisher account
    npx vercel deploy --prod

Without the key the function answers `{ "type": "OFF" }` and the app simply hides the web-jobs section.

## Fixed-IP relay

Careerjet only answers API calls from the server IPs declared on the website's "Server IP addresses" tab.
Vercel has no fixed IP, so `api/jobs.js` calls a relay with a fixed IP. Since 2026-12-02 it is the shared
Careerjet relay (Khaleej Rozgar + PakJobs + UK Jobs) on an AWS EC2 in Mumbai, Elastic IP `15.207.9.65`,
published by Caddy at https://cj.15.207.9.65.sslip.io (setup: `khaleej-rozgar/relay/`). `15.207.9.65` is
declared for pakjobs-daily.vercel.app in Careerjet. The old marketing-bot EC2 relay (18.139.102.249) is gone.
When the Oracle Always Free VM is ready, change `API` here and the declared IP in Careerjet.
