# DaewonKim1002.github.io

Personal blog hosted on GitHub Pages.

## 1. Goal

This repo provides two systems:

1. **Local editor (writing)**: write posts locally the way you would on Velog, with Markdown on the left and a live preview on the right. Pasting or dragging an image saves it to `images/` and embeds it in the post immediately.
2. **Public site (reading)**: GitHub Pages builds the posts with Jekyll. The design follows the minimal academic style of [sanghacklee.me](https://www.sanghacklee.me): a dark top bar, a profile and bio, and a post list grouped by year.

## 2. Writing a post

```bash
node editor/server.js      # then open http://localhost:3000
```

Node.js is required; there is nothing to install.

| Action | How |
| --- | --- |
| New post | Choose "새 글" in the bottom-left menu |
| Edit a post | Choose its title in the bottom-left menu |
| Save | Click "저장하기" or press `Cmd/Ctrl + S` |
| Add an image | Paste it (`Cmd/Ctrl + V`) or drag it into the editor |

- A post is saved as `_posts/YYYY-MM-DD-<title-slug>.md`. Changing the title renames the file.
- An image is saved as `images/YYYY-MM-DD-<random>.png` and inserted as `![](/images/...)`.
- Math: write `$$ ... $$` in posts and MathJax renders it on the public site. The editor preview does not render math.

## 3. Publishing

```bash
git add _posts images
git commit -m "post: <title>"
git push
```

GitHub Pages rebuilds the site a minute or two after the push. In the repo, under **Settings → Pages**, set **Source** to *Deploy from a branch* (`main`, `/ (root)`).

## 4. Customizing

- `_config.yml`: site title, home bio (`bio`), profile photo (`avatar`), home News list (`news`) and header links (`nav`).
- `assets/main.css`: all site styles. The editor preview uses the same file.

## 5. Layout

```
_config.yml        site settings
_layouts/          default.html (header and footer), post.html
index.html         home page: profile, bio and post list
assets/main.css    site styles
_posts/            posts (written by the editor)
images/            images (written by the editor)
editor/            local editor (server.js and index.html); not published
```
