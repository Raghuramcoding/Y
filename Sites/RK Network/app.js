(function () {
  "use strict";

  let pages = null;
  const addressForm = document.getElementById("address-form");
  const addressInput = document.getElementById("address-input");
  const searchForm = document.getElementById("search-form");
  const searchInput = document.getElementById("search-input");
  const directoryView = document.getElementById("directory-view");
  const directoryButton = document.getElementById("directory-button");
  const directorySearch = document.getElementById("directory-search");
  const directoryCount = document.getElementById("directory-count");
  const directoryList = document.getElementById("directory-list");
  const pageView = document.getElementById("page-view");
  const searchView = document.getElementById("search-view");
  const notFoundView = document.getElementById("not-found-view");
  const statusMessage = document.getElementById("status-message");
  const indexCount = document.getElementById("index-count");
  const backButton = document.getElementById("back-button");
  const forwardButton = document.getElementById("forward-button");
  const crawlButton = document.getElementById("crawl-button");
  const historyStack = [];
  let historyPosition = -1;
  let searchIndex = new Map();
  let currentAddress = "rk://home/";
  let currentSearchQuery = null;
  let isCrawling = false;

  function setStatus(message) {
    statusMessage.textContent = message;
  }

  function normalizeAddress(value) {
    let address = value.trim();
    if (!address) {
      throw new Error("Enter an RK address.");
    }
    if (!/^rk:\/\//i.test(address)) {
      address = "rk://" + address;
    }

    let parsed;
    try {
      parsed = new URL(address);
    } catch (error) {
      throw new Error("That address is not valid. Try rk://home/.");
    }

    if (parsed.protocol.toLowerCase() !== "rk:" || !parsed.hostname || parsed.username || parsed.password) {
      throw new Error("RK addresses must use the rk:// scheme.");
    }
    if (parsed.search || parsed.hash) {
      throw new Error("RK addresses in this preview do not use query strings or fragments.");
    }

    const host = parsed.hostname.toLowerCase();
    const path = (parsed.pathname || "/").replace(/\/+/g, "/").replace(/\/+$/, "") || "/";
    return "rk://" + host + path;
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

  function updateNavigationButtons() {
    backButton.disabled = historyPosition <= 0;
    forwardButton.disabled = historyPosition >= historyStack.length - 1;
  }

  function hideViews() {
    directoryView.hidden = true;
    pageView.hidden = true;
    searchView.hidden = true;
    notFoundView.hidden = true;
  }

  function renderDirectory(query) {
    if (!pages) {
      setStatus("Loading the RK page catalog…");
      return;
    }

    const filter = query.trim().toLowerCase();
    const terms = filter.split(/\s+/).filter(Boolean);
    const entries = Object.entries(pages).map(function (entry) {
      return { address: entry[0], page: entry[1] };
    }).filter(function (entry) {
      const searchable = [
        entry.address,
        entry.page.title,
        entry.page.category,
        entry.page.summary
      ].join(" ").toLowerCase();
      return terms.every(function (term) {
        return searchable.includes(term);
      });
    }).sort(function (left, right) {
      return left.page.title.localeCompare(right.page.title);
    });

    hideViews();
    directoryView.hidden = false;
    directoryList.replaceChildren();
    const total = Object.keys(pages).length;
    directoryCount.textContent = entries.length + " of " + total +
      (total === 1 ? " website" : " websites");

    if (entries.length === 0) {
      const empty = document.createElement("p");
      empty.className = "not-found-copy";
      empty.textContent = "No websites match that filter. Try another word or add a site.";
      directoryList.appendChild(empty);
    }

    entries.forEach(function (entry) {
      const card = document.createElement("article");
      card.className = "directory-card";
      const category = document.createElement("p");
      category.className = "eyebrow";
      category.textContent = entry.page.category;
      const link = makeInternalLink(entry.page.title, entry.address, "directory-title");
      const address = document.createElement("p");
      address.className = "page-address";
      address.textContent = entry.address;
      const summary = document.createElement("p");
      summary.className = "directory-summary";
      summary.textContent = entry.page.summary;
      card.append(category, link, address, summary);
      directoryList.appendChild(card);
    });

    setStatus("Showing " + entries.length + " of " + total + " websites");
  }

  function makeInternalLink(label, address, className) {
    const link = document.createElement("a");
    link.href = "#";
    link.dataset.rkHref = address;
    link.textContent = label;
    if (className) {
      link.className = className;
    }
    return link;
  }

  function renderPage(address) {
    hideViews();
    const page = pages[address];
    if (!page) {
      notFoundView.hidden = false;
      notFoundView.replaceChildren();

      const label = document.createElement("p");
      label.className = "eyebrow";
      label.textContent = "PAGE NOT FOUND";
      const title = document.createElement("h1");
      title.textContent = "This RK address isn't in the local network.";
      const explanation = document.createElement("p");
      explanation.className = "not-found-copy";
      explanation.textContent = "The browser can only open addresses listed in the published RK directory.";
      const homeLink = makeInternalLink("Return to RK home", "rk://home/", "text-link");

      notFoundView.append(label, title, explanation, homeLink);
      setStatus("Address not found");
      return;
    }

    pageView.hidden = false;
    pageView.replaceChildren();

    if (page.siteUrl) {
      let siteUrl;
      try {
        siteUrl = new URL(page.siteUrl);
      } catch (error) {
        pageView.textContent = "This RK address has an invalid remote website URL.";
        setStatus("Invalid remote website URL");
        return;
      }
      if (!/^https?:$/.test(siteUrl.protocol) || !siteUrl.hostname || siteUrl.username || siteUrl.password) {
        pageView.textContent = "Remote RK websites must use a public HTTP or HTTPS address.";
        setStatus("Invalid remote website URL");
        return;
      }
      window.location.replace(siteUrl.href);
      return;
    }

    if (page.file) {
      if (!/^[A-Za-z0-9._-]+\.html$/.test(page.file)) {
        pageView.textContent = "This RK address has an invalid standalone HTML filename.";
        setStatus("Invalid standalone HTML filename");
        return;
      }

      const target = new URL(page.file, window.location.href);
      target.searchParams.set("rk", address);
      window.location.replace(target.href);
      return;
    }

    const header = document.createElement("div");
    header.className = "page-heading";
    const category = document.createElement("p");
    category.className = "eyebrow";
    category.textContent = page.category;
    const title = document.createElement("h1");
    title.textContent = page.title;
    const summary = document.createElement("p");
    summary.className = "page-summary";
    summary.textContent = page.summary;
    const addressLine = document.createElement("p");
    addressLine.className = "page-address";
    addressLine.textContent = address;
    header.append(category, title, summary, addressLine);

    const body = document.createElement("div");
    body.className = "page-body";
    page.paragraphs.forEach(function (text) {
      const paragraph = document.createElement("p");
      paragraph.textContent = text;
      body.appendChild(paragraph);
    });

    const linksSection = document.createElement("section");
    linksSection.className = "related-links";
    const linksHeading = document.createElement("h2");
    linksHeading.textContent = "KEEP EXPLORING";
    const linksList = document.createElement("div");
    linksList.className = "link-list";
    page.links.forEach(function (item) {
      const link = makeInternalLink(item.label, item.url, "network-link");
      const arrow = document.createElement("span");
      arrow.className = "link-arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "↗";
      link.appendChild(arrow);
      linksList.appendChild(link);
    });
    linksSection.append(linksHeading, linksList);
    pageView.append(header, body, linksSection);
    setStatus("Viewing " + address);
  }

  function navigate(value, addHistory) {
    const rawAddress = value.trim();
    if (/^(?:y:\/\/|www:\/\/|www\.|https?:\/\/)/i.test(rawAddress)) {
      const webAddress = normalizeWebAddress(rawAddress);
      if (!webAddress) {
        setStatus("Enter a valid y://, www://, http://, or https:// address.");
        addressInput.setAttribute("aria-invalid", "true");
        return;
      }

      addressInput.removeAttribute("aria-invalid");
      const webWindow = window.open(webAddress, "_blank");
      if (webWindow) {
        webWindow.opener = null;
        setStatus("Opened " + webAddress + " in a new tab");
      } else {
        setStatus("The browser blocked the new tab. Allow pop-ups to open this website.");
      }
      return;
    }

    if (!pages) {
      setStatus("Loading the RK page catalog…");
      return;
    }

    let address;
    try {
      address = normalizeAddress(value);
    } catch (error) {
      setStatus(error.message);
      addressInput.setAttribute("aria-invalid", "true");
      return;
    }
    addressInput.removeAttribute("aria-invalid");
    currentAddress = address;
    currentSearchQuery = null;
    addressInput.value = address;
    window.history.replaceState(window.history.state, "", "?rk=" + encodeURIComponent(address));
    if (addHistory) {
      historyStack.splice(historyPosition + 1);
      historyStack.push(address);
      historyPosition = historyStack.length - 1;
    }
    updateNavigationButtons();
    renderPage(address);
  }

  function tokenize(text) {
    return text.toLowerCase().match(/[a-z0-9]+/g) || [];
  }

  function countMatches(text, terms) {
    const words = tokenize(text);
    return terms.reduce(function (score, term) {
      return score + words.filter(function (word) {
        return word === term;
      }).length;
    }, 0);
  }

  function crawlNetwork() {
    if (!pages || isCrawling) {
      return;
    }
    isCrawling = true;
    crawlButton.disabled = true;
    setStatus("Crawling the RK network…");

    window.setTimeout(function () {
      const queue = ["rk://home/"].concat(Object.keys(pages).filter(function (address) {
        return address !== "rk://home/";
      }));
      const visited = new Set();
      const nextIndex = new Map();
      let brokenLinks = 0;

      while (queue.length > 0 && visited.size < 100) {
        const address = queue.shift();
        if (visited.has(address)) {
          continue;
        }
        visited.add(address);

        const page = pages[address];
        if (!page) {
          continue;
        }

        nextIndex.set(address, {
          title: page.title,
          summary: page.summary,
          text: page.paragraphs.join(" ")
        });

        page.links.forEach(function (link) {
          let target;
          try {
            target = normalizeAddress(link.url);
          } catch (error) {
            brokenLinks += 1;
            return;
          }
          if (!pages[target]) {
            brokenLinks += 1;
          } else if (!visited.has(target)) {
            queue.push(target);
          }
        });
      }

      searchIndex = nextIndex;
      indexCount.textContent = String(searchIndex.size);
      const linkNotice = brokenLinks ? " · " + brokenLinks + " broken links skipped" : "";
      setStatus("Crawl complete · " + searchIndex.size + " pages indexed" + linkNotice);
      isCrawling = false;
      crawlButton.disabled = false;
    }, 0);
  }

  function renderSearch(query) {
    currentSearchQuery = query;
    window.history.replaceState(window.history.state, "", "?q=" + encodeURIComponent(query));
    const terms = tokenize(query);
    hideViews();
    searchView.hidden = false;
    searchView.replaceChildren();

    const eyebrow = document.createElement("p");
    eyebrow.className = "eyebrow";
    eyebrow.textContent = "RK SEARCH";
    const heading = document.createElement("h1");
    heading.textContent = "Results for “" + query + "”";
    searchView.append(eyebrow, heading);

    if (terms.length === 0) {
      const emptyQuery = document.createElement("p");
      emptyQuery.className = "not-found-copy";
      emptyQuery.textContent = "Enter one or more words to search the RK index.";
      searchView.appendChild(emptyQuery);
      return;
    }

    const results = Array.from(searchIndex.entries()).map(function (entry) {
      const address = entry[0];
      const page = entry[1];
      const score = countMatches(page.title, terms) * 5 +
        countMatches(page.summary, terms) * 3 +
        countMatches(page.text, terms);
      return { address: address, page: page, score: score };
    }).filter(function (result) {
      return result.score > 0;
    }).sort(function (left, right) {
      return right.score - left.score || left.page.title.localeCompare(right.page.title);
    });

    const resultCount = document.createElement("p");
    resultCount.className = "result-count";
    resultCount.textContent = results.length + (results.length === 1 ? " page found" : " pages found");
    searchView.appendChild(resultCount);

    if (results.length === 0) {
      const noResults = document.createElement("p");
      noResults.className = "not-found-copy";
      noResults.textContent = "No indexed pages matched. Try another query or crawl the network again.";
      searchView.appendChild(noResults);
    }

    results.forEach(function (result) {
      const item = document.createElement("article");
      item.className = "search-result";
      const link = makeInternalLink(result.page.title, result.address, "result-title");
      const address = document.createElement("p");
      address.className = "page-address";
      address.textContent = result.address;
      const snippet = document.createElement("p");
      snippet.className = "result-snippet";
      snippet.textContent = result.page.summary;
      item.append(link, address, snippet);
      searchView.appendChild(item);
    });

    setStatus(results.length + " search results");
  }

  addressForm.addEventListener("submit", function (event) {
    event.preventDefault();
    navigate(addressInput.value, true);
  });

  searchForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!pages) {
      setStatus("Loading the RK page catalog…");
      return;
    }
    if (searchIndex.size === 0) {
      crawlNetwork();
      window.setTimeout(function () {
        renderSearch(searchInput.value.trim());
      }, 0);
    } else {
      renderSearch(searchInput.value.trim());
    }
  });

  directoryButton.addEventListener("click", function () {
    renderDirectory(directorySearch.value);
  });

  directorySearch.addEventListener("input", function () {
    renderDirectory(directorySearch.value);
  });

  document.addEventListener("click", function (event) {
    const link = event.target.closest("[data-rk-href]");
    if (!link) {
      return;
    }
    event.preventDefault();
    navigate(link.dataset.rkHref, true);
  });

  backButton.addEventListener("click", function () {
    if (historyPosition > 0) {
      historyPosition -= 1;
      navigate(historyStack[historyPosition], false);
    }
  });

  forwardButton.addEventListener("click", function () {
    if (historyPosition < historyStack.length - 1) {
      historyPosition += 1;
      navigate(historyStack[historyPosition], false);
    }
  });

  document.getElementById("home-button").addEventListener("click", function (event) {
    event.preventDefault();
    navigate("rk://home/", true);
  });

  document.getElementById("reload-button").addEventListener("click", function () {
    if (currentSearchQuery !== null) {
      window.location.reload();
      return;
    }
    navigate(currentAddress, false);
  });

  crawlButton.addEventListener("click", crawlNetwork);
  setStatus("Loading the RK page catalog…");

  async function start() {
    try {
      const response = await fetch("sites.json", { cache: "no-store" });
      if (!response.ok) {
        throw new Error("The page catalog returned HTTP " + response.status + ".");
      }

      const catalog = await response.json();
      if (!catalog || typeof catalog !== "object" || Array.isArray(catalog) || !catalog["rk://home/"]) {
        throw new Error("The page catalog is missing the RK home page.");
      }

      pages = catalog;
      const parameters = new URLSearchParams(window.location.search);
      const requestedAddress = parameters.get("rk");
      const requestedQuery = parameters.get("q");
      if (requestedQuery) {
        searchInput.value = requestedQuery;
        navigate("rk://home/", true);
        window.history.replaceState(window.history.state, "", "?q=" + encodeURIComponent(requestedQuery));
        crawlNetwork();
        window.setTimeout(function () {
          renderSearch(requestedQuery);
        }, 0);
      } else {
        navigate(requestedAddress || "rk://home/", true);
        crawlNetwork();
      }
    } catch (error) {
      hideViews();
      pageView.hidden = false;
      pageView.textContent = "Could not load the RK page catalog. Start the local server with .\\rk.ps1 serve. " + error.message;
      setStatus("Catalog load failed");
    }
  }

  start();
}());
