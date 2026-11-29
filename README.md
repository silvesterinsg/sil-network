# Network Quest

A gamified networking app. This page holds **no client data**. Your contacts, history and policies live in your own Google Sheet and sync there. Photos go to a private Drive folder.

## One-time setup
1. Create a Google Sheet. Open **Extensions > Apps Script**, paste `apps-script/Code.gs`, and replace `YOUR_SECRET_KEY` with a long random key.
2. **Deploy > New deployment > Web app**. Execute as **Me**, access **Anyone**. Copy the web app link.
3. Open the page, paste the link and key once. They are saved on that device only.

Never put the key or the link in this repo. Do not store full policy numbers in the app.
