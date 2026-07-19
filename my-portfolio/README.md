# Arjit Magar — Portfolio

Personal portfolio site: about, education, experience, projects, skills, a
life-events gallery with photo uploads, and a resume viewer.

Live at whatever domain this ends up deployed to.

## Tech stack

- **Frontend** — plain HTML/CSS/JS, no framework or build step. Custom cursor,
  animated hero canvas, typed-text intro, scroll-reveal, and a light/dark/office
  theme switcher, all hand-rolled.
- **Backend** — [Flask](https://flask.palletsprojects.com/) (`server.py`), serving
  the static site plus a small JSON API for the gallery (list/upload/edit/delete
  photos, backed by flat files under `src/assets/images/gallery/`).
- **Auth** — gallery writes are gated behind a PIN stored in `.env`, checked with
  a constant-time comparison and a basic per-IP lockout after repeated failures.

## Running locally

```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

cp .env.example .env   # then set GALLERY_PIN to something real

python3 server.py      # serves http://localhost:3000
```

## Project structure

```
index.html            Single-page site markup
server.py              Flask app + gallery API
src/css/styles.css      Styles
src/js/main.js          All frontend behavior
src/assets/images/      Static + gallery images
resume/                Resume PDF
```

## Deploying to GitHub Pages

The site is a static page plus one optional dynamic feature (the gallery's
add/edit/delete). All asset links are relative, so it works unmodified from a
user page (`username.github.io`) or a project page (`username.github.io/repo`)
— just push to GitHub and turn on Pages under **Settings → Pages** for the
branch/folder you're serving from.

Pages hosting has no server, so `server.py` never runs there. `main.js`
handles that automatically: it tries the `/api/events` endpoint first, and if
that's unavailable it falls back to reading `src/assets/images/gallery/events.json`
directly and hides the "add a memory" / edit / delete controls. The gallery is
still fully viewable — it just becomes read-only. Run `server.py` locally (or
host it somewhere that can run Python) if you want the live editing back.

## Notes

Built and iterated on with some help from Claude (Anthropic) for the frontend
polish and the gallery backend.
