# RK Protocol Navigator

The extension connects the browser address bar to the public RK Network. It can suggest sites from the RK catalog, open an `rk://` address, or search the RK Network.

## Use it

1. Focus the browser address bar.
2. Type `rk`, then press **Space** (or **Tab**) to enter RK mode.
3. Type a site name, topic, or address, such as `quiet orbit`, `rk://observatory/quiet-orbit`, or `y://example.com`.
4. Choose a suggested site, or press **Enter** to search the RK Network.

The extension reads the public RK catalog to make suggestions. `y://example.com` opens `https://example.com`; `y://` is an address alias, and the website connection still uses HTTPS. `www://` works as a legacy HTTPS alias; ordinary `http://` and `https://` addresses are also accepted. The extension does not crawl the wider WWW.

## Install in Chrome or another Chromium browser

1. Open the browser's extensions page (for Chrome, `chrome://extensions`; for Edge, `edge://extensions`).
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select the `Chrome` folder.

For browsers such as Brave or Vivaldi, use their extensions page and select the same `Chrome` folder.

## Install in Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on…**.
3. Select `manifest.json` from the `Firefox` folder.

Firefox temporary add-ons are removed when the browser closes. Permanent distribution requires signing the extension through Mozilla.

## Browser address-bar limitation

Browsers reserve handling of custom schemes, so the extension uses the `rk` address-bar keyword: type `rk`, press **Space**, then enter the RK or `y://` address. On Windows, the optional `.\rk.ps1 register` command also registers raw `rk://`, `www://`, and `y://` links with the operating system.
