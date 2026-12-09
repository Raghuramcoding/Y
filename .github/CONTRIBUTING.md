# Contributing RK pages

RK pages are reviewed before they are published. To propose one, open a pull request that adds an entry to `Sites/RK Network/sites.json`.

Each entry must use a unique `rk://` address and include a title, category, summary, paragraphs, and links. Link targets must already exist in the catalog or be added in the same pull request. The Pages workflow validates the catalog before deployment.

For a standalone design, add an HTML file in `Sites/RK Network/` and set that page entry's `file` field to the filename. The workflow verifies that the file exists.

Submit only content you have permission to publish. Do not include personal data, credentials, executable scripts, or links to non-RK addresses in the catalog.

The repository owner reviews and merges proposals. A pull request is not published until it is approved and merged to `main`.
