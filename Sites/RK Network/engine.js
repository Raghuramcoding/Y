(function () {
  "use strict";

  const VOID_ELEMENTS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
  const BLOCK_ELEMENTS = new Set(["article", "aside", "blockquote", "div", "h1", "h2", "h3", "h4", "h5", "h6", "header", "li", "main", "nav", "ol", "p", "section", "ul"]);
  const SAFE_COLORS = new Set(["black", "white", "gray", "grey", "red", "green", "blue", "orange", "purple", "navy", "teal"]);
  const canvas = document.getElementById("page-canvas");
  const addressInput = document.getElementById("engine-address");
  const status = document.getElementById("engine-status");
  const backButton = document.getElementById("engine-back");
  const forwardButton = document.getElementById("engine-forward");
  const form = document.getElementById("engine-address-form");
  let catalog = null;
  let historyEntries = [];
  let historyIndex = -1;
  let hitTargets = [];
  let lastMarkup = "";

  function decodeEntities(text) {
    return text.replace(/&(#(?:x[0-9a-f]+|[0-9]+)|amp|lt|gt|quot|apos|nbsp);/gi, function (match, entity) {
      const lower = entity.toLowerCase();
      if (lower === "amp") return "&";
      if (lower === "lt") return "<";
      if (lower === "gt") return ">";
      if (lower === "quot") return "\"";
      if (lower === "apos") return "'";
      if (lower === "nbsp") return "\u00a0";
      if (lower.indexOf("#x") === 0 || lower.indexOf("#") === 0) {
        const radix = lower.indexOf("#x") === 0 ? 16 : 10;
        const digits = lower.indexOf("#x") === 0 ? lower.slice(2) : lower.slice(1);
        const codePoint = parseInt(digits, radix);
        if (Number.isInteger(codePoint) && codePoint > 0 && codePoint <= 0x10ffff && !(codePoint >= 0xd800 && codePoint <= 0xdfff)) {
          return String.fromCodePoint(codePoint);
        }
      }
      return match;
    });
  }

  function findTagEnd(source, start) {
    let quote = "";
    for (let index = start; index < source.length; index += 1) {
      const character = source[index];
      if (quote) {
        if (character === quote) quote = "";
      } else if (character === "\"" || character === "'") {
        quote = character;
      } else if (character === ">") {
        return index;
      }
    }
    return -1;
  }

  function parseAttributes(source) {
    const attributes = Object.create(null);
    const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    let match;
    while ((match = pattern.exec(source))) {
      const name = match[1].toLowerCase();
      if (Object.prototype.hasOwnProperty.call(attributes, name)) continue;
      const value = match[2] !== undefined ? match[2] : match[3] !== undefined ? match[3] : match[4] !== undefined ? match[4] : "";
      attributes[name] = decodeEntities(value);
    }
    return attributes;
  }

  function parseHtml(source) {
    const root = { type: "document", children: [] };
    const stack = [root];
    let cursor = 0;

    function appendText(text) {
      if (text) stack[stack.length - 1].children.push({ type: "text", value: decodeEntities(text), children: [] });
    }

    while (cursor < source.length) {
      if (source.slice(cursor, cursor + 4) === "<!--") {
        const endComment = source.indexOf("-->", cursor + 4);
        cursor = endComment < 0 ? source.length : endComment + 3;
        continue;
      }

      if (source.slice(cursor, cursor + 2) === "<!" || source.slice(cursor, cursor + 2) === "<?") {
        const declarationEnd = findTagEnd(source, cursor + 2);
        cursor = declarationEnd < 0 ? source.length : declarationEnd + 1;
        continue;
      }

      if (source[cursor] !== "<") {
        const nextTag = source.indexOf("<", cursor);
        const endText = nextTag < 0 ? source.length : nextTag;
        appendText(source.slice(cursor, endText));
        cursor = endText;
        continue;
      }

      const tagEnd = findTagEnd(source, cursor + 1);
      if (tagEnd < 0) {
        appendText(source.slice(cursor));
        break;
      }

      const token = source.slice(cursor + 1, tagEnd);
      const closing = /^\s*\/\s*([a-z][a-z0-9:-]*)/i.exec(token);
      if (closing) {
        const tagName = closing[1].toLowerCase();
        for (let index = stack.length - 1; index > 0; index -= 1) {
          if (stack[index].tagName === tagName) {
            stack.length = index;
            break;
          }
        }
        cursor = tagEnd + 1;
        continue;
      }

      const opening = /^\s*([a-z][a-z0-9:-]*)\b([\s\S]*)$/i.exec(token);
      if (!opening) {
        appendText("<");
        cursor += 1;
        continue;
      }

      const tagName = opening[1].toLowerCase();
      const attributes = parseAttributes(opening[2].replace(/\/\s*$/, ""));
      const parent = stack[stack.length - 1];
      if ((tagName === "p" || tagName === "li") && parent.tagName === tagName) stack.pop();

      const node = { type: "element", tagName: tagName, attributes: attributes, children: [] };
      stack[stack.length - 1].children.push(node);
      if (!VOID_ELEMENTS.has(tagName) && !/\/\s*$/.test(opening[2])) stack.push(node);
      cursor = tagEnd + 1;
    }

    return root;
  }

  function escapeHtml(text) {
    return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function getPageMarkup(address, page) {
    const paragraphs = Array.isArray(page.paragraphs) ? page.paragraphs : [];
    const links = Array.isArray(page.links) ? page.links : [];
    const paragraphMarkup = paragraphs.map(function (text) {
      return "<p>" + escapeHtml(text) + "</p>";
    }).join("");
    const linkMarkup = links.map(function (link) {
      return "<li><a href=\"" + escapeHtml(link.url) + "\">" + escapeHtml(link.label) + "</a></li>";
    }).join("");
    return "<article><small>" + escapeHtml(page.category || "RK NETWORK") + "</small><h1>" + escapeHtml(page.title || address) + "</h1><p>" + escapeHtml(page.summary || "") + "</p><p><code>" + escapeHtml(address) + "</code></p>" + paragraphMarkup + "<nav><h2>Keep exploring</h2><ul>" + linkMarkup + "</ul></nav></article>";
  }

  function parseInlineStyle(source) {
    const declarations = Object.create(null);
    source.split(";").forEach(function (declaration) {
      const separator = declaration.indexOf(":");
      if (separator <= 0) return;
      declarations[declaration.slice(0, separator).trim().toLowerCase()] = declaration.slice(separator + 1).trim();
    });
    return declarations;
  }

  function safeColor(value, fallback) {
    const color = String(value || "").trim().toLowerCase();
    if (/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(color) || SAFE_COLORS.has(color)) return color;
    return fallback;
  }

  function styleFor(node, parentStyle) {
    const style = {
      color: parentStyle.color,
      size: parentStyle.size,
      weight: parentStyle.weight,
      italic: parentStyle.italic,
      underline: parentStyle.underline,
      align: parentStyle.align,
      family: parentStyle.family
    };
    const tag = node.tagName;
    if (/^h[1-6]$/.test(tag)) {
      style.size = [34, 26, 21, 18, 16, 15][Number(tag[1]) - 1];
      style.weight = 700;
    } else if (tag === "small") {
      style.size = 12;
      style.color = "#53645b";
    } else if (tag === "strong" || tag === "b") {
      style.weight = 700;
    } else if (tag === "em" || tag === "i") {
      style.italic = true;
    } else if (tag === "u") {
      style.underline = true;
    } else if (tag === "a") {
      style.color = "#176ea5";
      style.underline = true;
    } else if (tag === "code" || tag === "pre") {
      style.family = "Consolas, monospace";
      style.size = 14;
    }

    const declarations = parseInlineStyle(node.attributes.style || "");
    if (declarations.color) style.color = safeColor(declarations.color, style.color);
    if (declarations["font-size"]) {
      const size = parseFloat(declarations["font-size"]);
      if (Number.isFinite(size)) style.size = Math.min(48, Math.max(10, size));
    }
    if (declarations["font-weight"] === "bold" || Number(declarations["font-weight"]) >= 600) style.weight = 700;
    if (declarations["font-style"] === "italic") style.italic = true;
    if (declarations["text-decoration"] && declarations["text-decoration"].indexOf("underline") >= 0) style.underline = true;
    if (declarations["text-align"] === "center" || declarations["text-align"] === "right") style.align = declarations["text-align"];
    return style;
  }

  function fontFor(style) {
    return (style.italic ? "italic " : "") + style.weight + " " + style.size + "px " + style.family;
  }

  function collectInline(node, inheritedStyle, inheritedLink, runs) {
    if (node.type === "text") {
      runs.push({ text: node.value, style: inheritedStyle, link: inheritedLink });
      return;
    }
    if (node.type !== "element" || node.tagName === "script" || node.tagName === "style") return;
    const style = styleFor(node, inheritedStyle);
    const link = node.tagName === "a" ? node.attributes.href || "" : inheritedLink;
    node.children.forEach(function (child) {
      collectInline(child, style, link, runs);
    });
  }

  function buildLayout(root, width, measureContext) {
    const baseStyle = { color: "#28352e", size: 16, weight: 400, italic: false, underline: false, align: "left", family: "Arial, sans-serif" };
    const commands = [];
    let y = 44;
    const left = 44;
    const contentWidth = Math.max(220, width - left * 2);

    function textBlock(runs, style, topGap, bottomGap) {
      y += topGap;
      let line = [];
      let lineWidth = 0;
      let lineSize = style.size;

      function emitLine() {
        if (!line.length) return;
        const lineHeight = Math.max(24, lineSize * 1.55);
        let x = left;
        if (style.align === "center") x += Math.max(0, (contentWidth - lineWidth) / 2);
        if (style.align === "right") x += Math.max(0, contentWidth - lineWidth);
        commands.push({ pieces: line, y: y, height: lineHeight, x: x });
        y += lineHeight;
        line = [];
        lineWidth = 0;
        lineSize = style.size;
      }

      runs.forEach(function (run) {
        const normalized = run.text.replace(/\s+/g, " ");
        const words = normalized.split(" ").filter(Boolean);
        words.forEach(function (word) {
          measureContext.font = fontFor(run.style);
          const spacer = line.length ? measureContext.measureText(" ").width : 0;
          const wordWidth = measureContext.measureText(word).width;
          if (line.length && lineWidth + spacer + wordWidth > contentWidth) emitLine();
          const actualSpacer = line.length ? measureContext.measureText(" ").width : 0;
          line.push({ text: word, style: run.style, link: run.link, width: measureContext.measureText(word).width, spacer: actualSpacer });
          lineWidth += actualSpacer + wordWidth;
          lineSize = Math.max(lineSize, run.style.size);
        });
      });

      emitLine();
      y += bottomGap;
    }

    function renderNode(node, inheritedStyle) {
      if (node.type === "text") {
        if (node.value.trim()) textBlock([{ text: node.value, style: inheritedStyle, link: "" }], inheritedStyle, 0, 10);
        return;
      }
      if (node.type !== "element" || node.tagName === "script" || node.tagName === "style") return;
      const tag = node.tagName;
      const style = styleFor(node, inheritedStyle);

      if (tag === "ul" || tag === "ol") {
        y += 4;
        node.children.forEach(function (child) {
          if (child.type === "element" && child.tagName === "li") renderNode(child, style);
        });
        y += 8;
        return;
      }

      if (BLOCK_ELEMENTS.has(tag)) {
        const heading = /^h[1-6]$/.test(tag);
        const listItem = tag === "li";
        const topGap = heading ? (tag === "h1" ? 16 : 12) : listItem ? 3 : 0;
        const bottomGap = heading ? 7 : tag === "p" ? 13 : listItem ? 5 : 0;
        const runs = [];
        if (listItem) runs.push({ text: "• ", style: style, link: "" });
        node.children.forEach(function (child) {
          if (child.type === "element" && BLOCK_ELEMENTS.has(child.tagName)) {
            if (runs.length) textBlock(runs.splice(0), style, topGap, bottomGap);
            renderNode(child, style);
          } else {
            collectInline(child, style, "", runs);
          }
        });
        if (runs.length) textBlock(runs, style, topGap, bottomGap);
        else if (!node.children.length) y += topGap + bottomGap;
        return;
      }

      node.children.forEach(function (child) {
        renderNode(child, style);
      });
    }

    const article = findElement(root, "article");
    if (article) {
      article.children.forEach(function (child) {
        renderNode(child, baseStyle);
      });
    } else {
      root.children.forEach(function (child) {
        renderNode(child, baseStyle);
      });
    }

    return { commands: commands, height: Math.max(440, Math.ceil(y + 40)) };
  }

  function findElement(root, name) {
    if (root.type === "element" && root.tagName === name) return root;
    for (let index = 0; index < root.children.length; index += 1) {
      const found = findElement(root.children[index], name);
      if (found) return found;
    }
    return null;
  }

  function paint(markup) {
    lastMarkup = markup;
    const width = Math.max(320, canvas.clientWidth || 700);
    const pixelRatio = Math.max(1, window.devicePixelRatio || 1);
    const measureCanvas = document.createElement("canvas");
    const measureContext = measureCanvas.getContext("2d");
    const root = parseHtml(markup);
    const layout = buildLayout(root, width, measureContext);
    canvas.width = Math.floor(width * pixelRatio);
    canvas.height = Math.floor(layout.height * pixelRatio);
    canvas.style.height = layout.height + "px";
    const context = canvas.getContext("2d");
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.fillStyle = "#fbfaf6";
    context.fillRect(0, 0, width, layout.height);
    hitTargets = [];

    layout.commands.forEach(function (command) {
      let x = command.x;
      command.pieces.forEach(function (piece) {
        x += piece.spacer;
        context.font = fontFor(piece.style);
        context.fillStyle = piece.style.color;
        context.fillText(piece.text, x, command.y);
        if (piece.style.underline) {
          context.fillRect(x, command.y + piece.style.size + 2, piece.width, 1);
        }
        if (piece.link) hitTargets.push({ x: x, y: command.y, width: piece.width, height: command.height, address: piece.link });
        x += piece.width;
      });
    });
  }

  function normalizeAddress(value) {
    let address = value.trim();
    if (!address) throw new Error("Enter an RK address.");
    if (!/^rk:\/\//i.test(address)) address = "rk://" + address;
    const match = /^rk:\/\/([a-z0-9][a-z0-9.-]*)(\/[^?#]*)?$/i.exec(address);
    if (!match) throw new Error("This engine milestone accepts RK addresses only.");
    const host = match[1].toLowerCase();
    const path = (match[2] || "/").replace(/\/+/g, "/").replace(/\/+$/, "") || "/";
    return "rk://" + host + path;
  }

  function normalizeWebAddress(value) {
    let address = value.trim();
    if (/^y:\/\//i.test(address)) {
      address = "https://" + address.slice(4);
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

  function makeMarkup(address) {
    const page = catalog[address];
    if (page) return getPageMarkup(address, page);
    return "<article><small>RK ENGINE</small><h1>Page not found</h1><p>The RK catalog has no page at <code>" + escapeHtml(address) + "</code>.</p><p>Try rk://home/ or choose a link in a page.</p></article>";
  }

  function updateHistoryControls() {
    backButton.disabled = historyIndex <= 0;
    forwardButton.disabled = historyIndex < 0 || historyIndex >= historyEntries.length - 1;
  }

  function showAddress(address) {
    addressInput.value = address;
    const markup = makeMarkup(address);
    paint(markup);
    const page = catalog[address];
    status.textContent = page ? "Rendered " + address + " · " + Object.keys(catalog).length + " RK pages available" : "No catalog page at " + address;
    updateHistoryControls();
    const pageUrl = new URL(window.location.href);
    pageUrl.searchParams.set("rk", address);
    window.history.replaceState(null, "", pageUrl.href);
  }

  function navigate(value, addHistory) {
    const rawAddress = value.trim();
    if (/^y:\/\//i.test(rawAddress)) {
      const webAddress = normalizeWebAddress(rawAddress);
      if (!webAddress) {
        status.textContent = "Enter a valid y:// website address.";
        return;
      }
      const webWindow = window.open(webAddress, "_blank");
      if (webWindow) {
        webWindow.opener = null;
        status.textContent = "Opened " + webAddress + " in a new tab";
      } else {
        status.textContent = "The browser blocked the new tab. Allow pop-ups to open this website.";
      }
      return;
    }

    let address;
    try {
      address = normalizeAddress(value);
    } catch (error) {
      status.textContent = error.message;
      return;
    }

    const page = catalog && catalog[address];
    if (page && page.siteUrl) {
      let siteUrl;
      try {
        siteUrl = new URL(page.siteUrl);
      } catch (error) {
        status.textContent = "This RK address has an invalid remote website URL.";
        return;
      }
      if (!/^https?:$/.test(siteUrl.protocol) || !siteUrl.hostname || siteUrl.username || siteUrl.password) {
        status.textContent = "Remote RK websites must use a public HTTP or HTTPS address.";
        return;
      }
      window.location.assign(siteUrl.href);
      return;
    }

    if (addHistory) {
      historyEntries = historyEntries.slice(0, historyIndex + 1);
      historyEntries.push(address);
      historyIndex = historyEntries.length - 1;
    }
    showAddress(address);
  }

  function moveHistory(delta) {
    const nextIndex = historyIndex + delta;
    if (nextIndex < 0 || nextIndex >= historyEntries.length) return;
    historyIndex = nextIndex;
    showAddress(historyEntries[historyIndex]);
  }

  function loadCatalog() {
    fetch("sites.json", { cache: "no-store" }).then(function (response) {
      if (!response.ok) throw new Error("Could not load the RK catalog (HTTP " + response.status + ").");
      return response.json();
    }).then(function (pages) {
      if (!pages || typeof pages !== "object" || !pages["rk://home/"]) throw new Error("The RK catalog is missing rk://home/.");
      catalog = pages;
      const requested = new URLSearchParams(window.location.search).get("rk") || "rk://home/";
      navigate(requested, true);
    }).catch(function (error) {
      status.textContent = error.message;
      paint("<article><small>RK ENGINE</small><h1>Could not start</h1><p>" + escapeHtml(error.message) + "</p></article>");
    });
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    navigate(addressInput.value, true);
  });
  backButton.addEventListener("click", function () {
    moveHistory(-1);
  });
  forwardButton.addEventListener("click", function () {
    moveHistory(1);
  });
  canvas.addEventListener("click", function (event) {
    const bounds = canvas.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    const target = hitTargets.find(function (item) {
      return x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + item.height;
    });
    if (target) navigate(target.address, true);
  });
  canvas.addEventListener("mousemove", function (event) {
    const bounds = canvas.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    canvas.style.cursor = hitTargets.some(function (item) {
      return x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + item.height;
    }) ? "pointer" : "default";
  });
  window.addEventListener("resize", function () {
    if (lastMarkup) paint(lastMarkup);
  });

  window.RKEngine = Object.freeze({ parseHtml: parseHtml, normalizeAddress: normalizeAddress, normalizeWebAddress: normalizeWebAddress });
  loadCatalog();
}());
