# RK Network

RK Network is an early public-network prototype: it has an `rk://` address bar, a linked page catalog, a link-following crawler, and text search. The first public version is read-only for visitors; pages are added through reviewed GitHub pull requests.

## Publish on GitHub Pages

GitHub Pages can host this public repository at no cost. The repository is public, but Pages must be enabled and the current working-tree changes must be pushed to GitHub before the site can go live.

1. Push the project to the `main` branch of `Raghuramcoding/Y`.
2. In the repository, open **Settings → Pages** and set the build and deployment source to **GitHub Actions**.
3. The included workflow validates the catalog and deploys the static site. Check the **Actions** tab for its result.

The public URL will be [https://raghuramcoding.github.io/Y/](https://raghuramcoding.github.io/Y/). Each RK page gets a shareable URL with its address in the `rk` query parameter. The workflow publishes only the browser assets and catalog, not the command-line or desktop scripts. Remote sites listed in the catalog stay hosted by their owners and are opened directly from their public HTTP(S) URL.

## Moderated page submissions

Visitors can browse and search but cannot publish directly. Anyone can propose a page by opening a pull request that edits `sites.json`; the workflow checks the JSON structure and links. Review submissions before merging. For enforced moderation, enable a branch ruleset requiring a pull request and an approving review on `main`; `.github/CODEOWNERS` requests review from the repository owner.

## Run the browser

In PowerShell, from this folder, run:

```powershell
.\rk.ps1 serve
```

Open [http://localhost:8765/](http://localhost:8765/) in a browser. Keep the PowerShell window open while using the app; press **Ctrl+C** there to stop the local server. The server binds to localhost and serves only the app's four required files.

## Run the desktop app

Run:

```powershell
.\rk.ps1 desktop
```

This opens RK in a standalone app window using Microsoft Edge or Google Chrome, starts a local-only server on an available port, and stops the server when the app window closes. The app uses a temporary browser profile for this run. This desktop shell still uses the installed browser engine; it does not register `rk://` with Windows automatically.

In the RK address bar, `rk://` addresses open in RK, while `y://`, `www://`, `http://`, and `https://` addresses open in a regular browser tab. `y://example.com` is a friendly address alias that opens `https://example.com`; the website connection still uses HTTPS encryption and transport.

To let Windows dispatch raw `rk://`, `www://`, and `y://` links, registration is available as an explicit, per-user opt-in:

```powershell
.\rk.ps1 register
```

After registering, opening an `rk://` link starts the RK desktop app at that address; `y://` opens the matching HTTPS page in your default browser. Registration refuses to overwrite handlers it does not own. Remove RK Network's handlers with `.\rk.ps1 unregister`. Neither command requires administrator access; registration is not performed automatically.

## Try the custom RK rendering engine

Open `rk://lab/engine` from the RK Network browser. This experimental first milestone uses its own small HTML parser, text layout, RK address bar, and navigation history, then paints through Canvas. Its controls and drawing surface still run inside a regular browser; it does not yet include a standalone window or its own low-level graphics stack.

It is not yet a general-purpose or modern-web-compatible browser. CSS stylesheets, JavaScript execution, images, forms, and arbitrary web fetching are not implemented; scripts in page markup are ignored.

## Connect your browser's address bar to RK

Use the extension in [Extensions/RK Protocol](Extensions/RK%20Protocol/README.md) to find and open RK sites from Chrome, Chromium-based browsers, or Firefox. Type `rk` and press **Space** in the address bar, then enter an RK address, search term, or `y://` website address.

## Use the command-line crawler and search

```powershell
.\rk.ps1 crawl
.\rk.ps1 search protocol
.\rk.ps1 search "page publishing"
```

The CLI and browser both read `Sites\RK Network\sites.json`. The crawler starts at `rk://home/`, indexes every reviewed directory entry, and follows RK links. Search includes remote-site titles and summaries without downloading the external page. It ranks title matches above summary matches and page-text matches. The browser builds its index from the published catalog; each CLI command rebuilds its index from the local catalog.

If PowerShell prevents running local scripts, start it with a process-scoped policy override:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\rk.ps1 crawl
```

## Add a page

Use **Add a site** in the RK browser to open the short site-suggestion form (GitHub sign-in required). Suggestions are reviewed before publication. To add a page yourself, open a pull request with an entry in `Sites\RK Network\sites.json`, using a unique `rk://` address as the key. Include a title, category, summary, paragraphs, and links to other RK pages. Every reviewed entry appears in the directory and search; linking it from another page also helps visitors navigate to it.

To give a page its own HTML design hosted by RK, add the HTML file beside the browser files and set its catalog entry's `file` field to that filename. To list a website you already host publicly, set the entry's `siteUrl` to its absolute `https://` or `http://` address instead; its content stays on your host and opens as a full page. An entry may use `file` or `siteUrl`, but not both. Both kinds need reviewed title, summary, searchable text, and RK links in `sites.json`.

## Scope and next steps

- `rk://` is the network's address format; public visitors open its pages through the GitHub Pages HTTPS gateway. `y://` is an HTTPS alias for regular websites, not a replacement for their HTTPS transport. Windows protocol-handler registration remains optional.
- The crawler indexes reviewed catalog metadata, including remote site titles and summaries. It does not fetch arbitrary internet sites or discover peers automatically; add remote sites through the reviewed directory.
- GitHub Pages is static hosting; it does not provide user accounts, live page publishing, or a distributed RK protocol.
- The web app's search index is held in memory; the CLI rebuilds its index for each command.
- The desktop app is a standalone window around the local RK browser, not a new browser engine.

Independent RK servers, distributed discovery, and a published interoperable protocol will be future work.
