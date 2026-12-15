# The Design Connection Take Off: GitHub Pages version

This is a static copy of the Take Off app (v14) that runs on GitHub Pages without ChatGPT or Claude.
Everything runs in the browser: takeoff sections, PDF calibration and measuring, plan reading and the workbook download.

Saving works like this:

- **Without GitHub connected:** takeoffs save in the browser you're using (same as before).
- **With GitHub connected:** takeoffs save as files in a **private** repo of yours, so you can open them on any device. Every save is a commit, so you get revision history.
  - Takeoffs are stored as `takeoffs/<id>.json`.
  - Plan PDFs are stored as `plans/<project>/<plan>.pdf`.
- **Download backup / Restore backup:** saves a JSON file with all your takeoffs, or loads one. Plan PDFs aren't included.

The old ChatGPT login, username accounts and admin ledger have been removed. They depended on ChatGPT's servers.

## One-time setup (about 10 minutes)

You'll make two repos. The app repo is public and holds only the app code, no project data. The data repo is private and holds your takeoffs.

### 1. Put the app on GitHub Pages

1. On github.com, click **+ → New repository**. Name it `takeoff`, set it to **Public**, and click **Create repository**.
2. This folder has more than 100 files, which is more than GitHub's web uploader accepts at once, so use **GitHub Desktop** (free, desktop.github.com):
   - Choose **File → Clone repository**, then pick `takeoff`.
   - Open the cloned folder and copy **everything in this folder** into it, including the hidden `.nojekyll` file.
   - In GitHub Desktop, type a summary such as "Add app," then click **Commit to main** and **Push origin**.
3. In the repo on github.com, go to **Settings → Pages**. Under **Source**, choose **Deploy from a branch**, set the branch to **main** and the folder to **/ (root)**, and click **Save**.
4. After a minute or two the app is live at `https://YOUR-USERNAME.github.io/takeoff/`.

### 2. Make the private data repo

1. Click **+ → New repository**. Name it `takeoff-data`, set it to **Private**, and check **Add a README file**.
2. Click **Create repository**.

### 3. Make an access token limited to that one repo

1. Go to **Settings** (your profile) → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Fill in the token settings:
   - **Name:** Take Off app
   - **Expiration:** your choice (for example, 1 year)
   - **Repository access:** **Only select repositories**, then pick `takeoff-data`
   - **Permissions → Repository permissions → Contents:** **Read and write**
3. Click **Generate token** and copy it. GitHub shows it only once.

### 4. Connect the app

1. Open the app and click **Connect GitHub** in the sidebar.
2. Enter your username, `takeoff-data` and the token.
3. Click **Upload browser takeoffs** to copy anything already saved in that browser into GitHub.

Do this once on each device. The token is kept only in that browser.

## Notes

- **Two devices editing the same takeoff:** the app never overwrites the other device's work. Your edits are kept as a "(conflict copy)."
- **Limits:** GitHub allows 5,000 requests an hour, far more than this app uses. Keep each plan PDF under about 40 MB.
- **If the token expires or is revoked:** the sidebar shows "Reconnect GitHub to sync." Make a new token and connect again. Nothing is lost.
- **Updating the app later:** replace the files in the `takeoff` repo and push. Your data repo isn't touched.
