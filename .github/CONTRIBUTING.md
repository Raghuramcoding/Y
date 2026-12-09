# Contributing RK pages

RK pages are reviewed before they are published. To propose one, open a pull request that adds an entry to `Sites/RK Network/sites.json`.

The easiest way to suggest a site is to use the **Add a site** button in the RK Network browser. It opens a short GitHub form and requires a GitHub account. You can also [submit a site suggestion directly](https://github.com/Raghuramcoding/Y/issues/new?template=new-site.yml). A suggestion is not published automatically; the repository owner reviews it first.

Each entry must use a unique `rk://` address and include a title, category, summary, paragraphs, and links. Link targets must already exist in the catalog or be added in the same pull request. The Pages workflow validates the catalog before deployment.

For a standalone design, add an HTML file in `Sites/RK Network/` and set that page entry's `file` field to the filename. The workflow verifies that the file exists.

Submit only content you have permission to publish. Do not include personal data, credentials, executable scripts, or links to non-RK addresses in the catalog.

The repository owner reviews and merges proposals. A pull request is not published until it is approved and merged to `main`.
