# DaewonKim1002.github.io

Personal blog hosted on GitHub Pages.

## 1. Goal

This repo provides two systems:

1. **Local editor (writing)**: write posts locally the way you would on Velog, with Markdown on the left and a live preview on the right. Pasting or dragging an image saves it to `images/` and embeds it in the post immediately.
2. **Public site (reading)**: GitHub Pages builds the posts with Jekyll. The design follows the minimal academic style of [sanghacklee.me](https://www.sanghacklee.me): a dark top bar, a profile and bio, and a post list grouped by year.

## 2. Writing and publishing

```bash
node editor/server.js      # then open http://localhost:3000
```

Node.js is required; there is nothing to install.

| Button | What it does |
| --- | --- |
| **임시저장** (`Cmd/Ctrl + S`) | Saves locally only. New posts go to `_drafts/`, which git ignores. |
| **출간하기** | Moves the post to `_posts/`, then commits the post and its images and pushes. The site updates 1–2 minutes later. |
| **다시 출간하기** | Shown for published posts. Commits and pushes your edits; a title change renames the post. |

- Open an existing post from the bottom-left menu. Its label shows the status: `[임시]` draft, `[수정됨]` saved but not pushed, `[출간됨]` live.
- **Series**: type a series name under the title (existing names autocomplete). Posts in a series are ordered by date. Each one shows a Velog-style series box with the post list and previous/next buttons, and `/series/` lists every series.
- To add an image, paste it (`Cmd/Ctrl + V`) or drag it into the editor. It is saved as `images/YYYY-MM-DD-<random>.png` and is committed only when a post that uses it is published.
- If the push fails (for example, when you are offline), the commit stays local. Clicking 다시 출간하기 pushes it again.
- Math: write `$$ ... $$` in posts and MathJax renders it on the site. The editor preview does not render math.

## 3. Customizing

- `_config.yml`: site title, home bio (`bio`), profile photo (`avatar`), home News list (`news`) and header links (`nav`).
- `assets/main.css`: all site styles. The editor preview uses the same file.

## 4. Layout

```
_config.yml        site settings
_layouts/          default.html (header and footer), post.html
index.html         home page: profile, bio and post list
series.html        series index page
assets/main.css    site styles
_drafts/           drafts (local only, git-ignored)
_posts/            published posts (written by the editor)
images/            images (written by the editor)
editor/            local editor (server.js and index.html); not published
```
