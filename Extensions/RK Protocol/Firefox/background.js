(function () {
  "use strict";

  const api = typeof browser !== "undefined" ? browser : chrome;
  const gateway = "https://raghuramcoding.github.io/Y/";
  const catalogUrl = gateway + "sites.json";
  let catalogPromise = null;
  let catalogLoadedAt = 0;
  let latestSuggestion = 0;

  api.omnibox.setDefaultSuggestion({
    description: "Open an rk:// or y:// address, or search RK websites"
  });

  function escapeHtml(value) {
    return String(value).replace(/[&<>"]/g, function (character) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;"
      }[character];
    });
  }

  function normalizeAddress(value) {
    const text = value.trim();
    const address = /^rk:\/\//i.test(text) ? text : "rk://" + text;
    let parsed;
    try {
      parsed = new URL(address);
    } catch (error) {
      return null;
    }

    if (parsed.protocol.toLowerCase() !== "rk:" || !parsed.hostname ||
        parsed.username || parsed.password || parsed.search || parsed.hash) {
      return null;
    }

    const host = parsed.hostname.toLowerCase();
    if (!/^[a-z0-9][a-z0-9.-]*$/.test(host)) {
      return null;
    }
    const path = (parsed.pathname || "/").replace(/\/+/g, "/").replace(/\/+$/, "") || "/";
    const normalized = "rk://" + host + path;
    return /^rk:\/\/[a-z0-9][a-z0-9.-]*(?:\/[A-Za-z0-9._~%-]+)*\/?$/.test(normalized)
      ? normalized
      : null;
  }

  function normalizeWebAddress(value) {
    let address = value.trim();
    if (/^y:\/\//i.test(address)) {
      address = "https://" + address.slice(4);
    } else if (/^www:\/\//i.test(address)) {
      address = "https://" + address.slice(6);
    } else if (/^www\./i.test(address)) {
      address = "https://" + address;
    }

    let parsed;
    try {
      parsed = new URL(address);
    } catch (error) {
      return null;
    }

    if (!/^https?:$/.test(parsed.protocol.toLowerCase()) || !parsed.hostname ||
        parsed.username || parsed.password) {
      return null;
    }
    return parsed.href;
  }

  function isWebInput(value) {
    return /^(?:y:\/\/|www:\/\/|www\.|https?:\/\/)/i.test(value);
  }

  function isAddressInput(value) {
    return /^rk:\/\//i.test(value) ||
      (!/\s/.test(value) && value.indexOf("/") !== -1);
  }

  function loadCatalog() {
    if (catalogPromise && (!catalogLoadedAt || Date.now() - catalogLoadedAt < 60000)) {
      return catalogPromise;
    }

    catalogLoadedAt = 0;
    catalogPromise = fetch(catalogUrl, { cache: "no-cache" }).then(function (response) {
      if (!response.ok) {
        throw new Error("The RK catalog returned HTTP " + response.status + ".");
      }
      return response.json();
    }).then(function (catalog) {
      if (!catalog || typeof catalog !== "object" || Array.isArray(catalog)) {
        throw new Error("The RK catalog has an invalid format.");
      }
      catalogLoadedAt = Date.now();
      return catalog;
    }).catch(function (error) {
      catalogPromise = null;
      catalogLoadedAt = 0;
      throw error;
    });
    return catalogPromise;
  }

  function makeSuggestions(query, catalog) {
    const normalizedQuery = query.toLowerCase();
    const terms = normalizedQuery.split(/\s+/).filter(Boolean);
    const matches = Object.entries(catalog).map(function (entry) {
      return { address: entry[0], page: entry[1] };
    }).filter(function (entry) {
      const page = entry.page;
      const searchable = [
        entry.address,
        page.title,
        page.category,
        page.summary
      ].join(" ").toLowerCase();
      return terms.every(function (term) {
        return searchable.includes(term);
      });
    }).sort(function (left, right) {
      return left.page.title.localeCompare(right.page.title);
    }).slice(0, 5).map(function (entry) {
      return {
        content: entry.address,
        description: escapeHtml(entry.page.title) + " <dim>— " +
          escapeHtml(entry.address) + "</dim>"
      };
    });

    matches.push({
      content: query,
      description: "Search RK Network for “" + escapeHtml(query) + "”"
    });
    return matches;
  }

  function gatewayUrl(parameter, value) {
    const url = new URL(gateway);
    url.searchParams.set(parameter, value);
    return url.toString();
  }

  function openInBrowser(url, disposition) {
    api.tabs.query({ active: true, currentWindow: true }).then(function (tabs) {
      if (disposition === "currentTab" && tabs.length > 0) {
        return api.tabs.update(tabs[0].id, { url: url });
      }
      return api.tabs.create({
        url: url,
        active: disposition !== "newBackgroundTab"
      });
    }).catch(function (error) {
      console.error("Could not open the RK page.", error);
    });
  }

  api.omnibox.onInputChanged.addListener(function (text, suggest) {
    const query = text.trim();
    const requestId = ++latestSuggestion;
    if (!query) {
      suggest([]);
      return;
    }

    if (isWebInput(query)) {
      const webAddress = normalizeWebAddress(query);
      suggest([{
        content: webAddress || query,
        description: webAddress
          ? "Open website <match>" + escapeHtml(webAddress) + "</match>"
          : "Enter a valid y://, www://, http://, or https:// address"
      }]);
      return;
    }

    if (isAddressInput(query)) {
      const address = normalizeAddress(query);
      if (address) {
        suggest([{
          content: address,
          description: "Open <match>" + escapeHtml(address) + "</match>"
        }]);
      } else {
        suggest([{
          content: query,
          description: "Enter a valid rk:// address without a query or fragment"
        }]);
      }
      return;
    }

    loadCatalog().then(function (catalog) {
      if (requestId === latestSuggestion) {
        suggest(makeSuggestions(query, catalog));
      }
    }).catch(function (error) {
      console.error("Could not load RK site suggestions.", error);
      if (requestId === latestSuggestion) {
        suggest([{
          content: query,
          description: "RK directory unavailable — press Enter to search the network"
        }]);
      }
    });
  });

  api.omnibox.onInputEntered.addListener(function (text, disposition) {
    const query = text.trim();
    if (isWebInput(query)) {
      const webAddress = normalizeWebAddress(query);
      if (webAddress) {
        openInBrowser(webAddress, disposition);
      }
      return;
    }
    if (isAddressInput(query)) {
      const address = normalizeAddress(query);
      openInBrowser(gatewayUrl("rk", address || query), disposition);
      return;
    }
    openInBrowser(gatewayUrl("q", query), disposition);
  });
}());
