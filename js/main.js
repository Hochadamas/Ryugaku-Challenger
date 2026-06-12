let currentLanguage = "ja";
let translations = null;
let currentPresentationSlide = 0;
let presentationInterval = null;

/* =========================
   HELPERS
========================= */
const byId = (id) => document.getElementById(id);

const getCurrentLang = () => {
  if (["ja", "en", "fr"].includes(currentLanguage)) return currentLanguage;
  const fromAttr = document.documentElement.getAttribute("lang");
  if (["ja", "en", "fr"].includes(fromAttr)) return fromAttr;
  return "en";
};

// Récupère une valeur imbriquée
const getNestedValue = (obj, path) =>
  path.replace(/^nav(?=\.|$)/, "header_nav").split(".").reduce((acc, key) => acc?.[key], obj);

const setText = (el, text) => {
  if (el && text !== undefined) el.textContent = text;
};

const setImage = (el, src, alt) => {
  if (!el || !src) return;
  el.src = src;
  if (alt !== undefined) el.alt = alt;
};

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildRegexFromPhrases = (phrases, flags = "g") =>
  new RegExp(`(${phrases.map(escapeRegExp).join("|")})`, flags);

const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const escapeAttribute = (value = "") =>
  escapeHtml(value).replace(/"/g, "&quot;").replace(/\n/g, "&#10;");

/* =========================
   HIGHLIGHT HELPERS
========================= */
const highlightTextWithRegex = (text, regex) => {
  if (!text) return "";
  return text.replace(regex, '<span class="highlight-violet">$1</span>');
};

const highlightTextSkippingExisting = (text, regex) => {
  if (!text) return "";
  return text
    .split(/(<span class=\"highlight-violet\">.*?<\/span>)/g)
    .map((part) =>
      part.startsWith('<span class="highlight-violet">')
        ? part
        : part.replace(regex, '<span class="highlight-violet">$1</span>')
    )
    .join("");
};

const createCityHallHighlighter = () => {
  let tenshutsuDone = false;
  return (text) => {
    if (!text) return "";
    return text
      .replace(/転出届(\s*[（(][^)）]*[)）])?/g, (match, paren) => {
        if (tenshutsuDone) return match;
        tenshutsuDone = true;
        const tail = paren ?? "";
        return `<span class="highlight-violet">転出届</span>${tail}`;
      })
      .replace(/2週間/g, '<span class="highlight-violet">2週間</span>')
      .replace(/アルバイト/g, '<span class="highlight-violet">アルバイト</span>')
      .replace(
        /travailler à temps partiel/gi,
        '<span class="highlight-violet">travailler à temps partiel</span>'
      )
      .replace(/work part-?time/gi, '<span class="highlight-violet">work part-time</span>')
      .replace(/part-?time work/gi, '<span class="highlight-violet">part-time work</span>')
      .replace(/\b2\s*weeks\b/gi, '<span class="highlight-violet">2 weeks</span>')
      .replace(/\btwo\s*weeks\b/gi, '<span class="highlight-violet">two weeks</span>')
      .replace(/\b2\s*semaines\b/gi, '<span class="highlight-violet">2 semaines</span>')
      .replace(/\bdeux\s*semaines\b/gi, '<span class="highlight-violet">deux semaines</span>');
  };
};

const highlightBankText = (text) => {
  if (!text) return "";
  const re =
    /((?:inf(?:\u00e9|e)rieur(?:e)?\s*(?:\u00e0|a)\s*(?:6|six)\s*mois)|(?:under\s*(?:6|six)\s*months?)|(?:less\s*than\s*(?:6|six)\s*months?)|(?:\u0036(?:\u30f6|\u304b)\u6708\s*\u672a\u6e80)|(?:\u516d(?:\u30f6|\u304b)\u6708\s*\u672a\u6e80)|(?:6\s*mois|six\s*mois|6\s*months?|six\s*months?)|(?:\u0036(?:\u30f6|\u304b)\u6708|\u516d(?:\u30f6|\u304b)\u6708)|(?:often\s*not\s*possible)|(?:higher\s*level\s*of\s*Japanese)|(?:MUFG)|(?:\u65e5\u672c\u8a9e\u529b)|(?:1\u5e74\u306e\u30d3\u30b6))/gi;
  return highlightTextSkippingExisting(text, re);
};

const highlightResidenceText = (text, lang) => {
  if (!text) return "";
  const phrases = translations?.highlights?.residence_card?.[lang] || [];
  if (!phrases.length) return text;
  const re = buildRegexFromPhrases(phrases, "gi");
  return highlightTextWithRegex(text, re);
};

const highlightInElement = (element, regex) => {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, null);
  const textNodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (!parent) continue;
    if (parent.closest(".housing-tip, .housing-warning")) continue;
    if (node.nodeValue && regex.test(node.nodeValue)) {
      textNodes.push(node);
    }
  }

  textNodes.forEach((node) => {
    const text = node.nodeValue;
    const frag = document.createDocumentFragment();
    let lastIndex = 0;
    text.replace(regex, (match, _group, offset) => {
      const before = text.slice(lastIndex, offset);
      if (before) frag.appendChild(document.createTextNode(before));
      const span = document.createElement("span");
      span.className = "highlight-violet";
      span.textContent = match;
      frag.appendChild(span);
      lastIndex = offset + match.length;
      return match;
    });
    const after = text.slice(lastIndex);
    if (after) frag.appendChild(document.createTextNode(after));
    node.parentNode.replaceChild(frag, node);
  });
};

const applyChapter1Highlights = (phrasesBySection, lang) => {
  const normalized = getHighlightPhrases("chapter1", lang) || phrasesBySection || {};
  const section1Phrases = normalized?.section1 || [];
  const section2Phrases = normalized?.section2 || [];
  if (!section1Phrases.length && !section2Phrases.length) return;
  const section1 = document.getElementById("section-content-1");
  const section2 = document.getElementById("section-content-2");

  if (section1 && section1Phrases.length) {
    const re1 = buildRegexFromPhrases(section1Phrases);
    section1
      .querySelectorAll(
        ".housing-description, .housing-detail-text, .housing-description-text, .housing-detail-item"
      )
      .forEach((el) => {
        highlightInElement(el, re1);
      });
  }

  if (section2 && section2Phrases.length) {
    const re2 = buildRegexFromPhrases(section2Phrases);
    section2
      .querySelectorAll(
        ".housing-description, .housing-detail-text, .housing-description-text, .housing-detail-item"
      )
      .forEach((el) => {
        highlightInElement(el, re2);
      });
  }
};

// Highlight phrases are now loaded from JSON files (translations.highlights)
// Helper to get highlight phrases for a specific chapter
const getHighlightPhrases = (chapterKey, lang) => {
  if (!translations?.highlights?.[chapterKey]) return [];
  const data = translations.highlights[chapterKey];
  // Handle different data structures
  if (Array.isArray(data)) return data;
  if (data[lang]) return data[lang];
  // For chapter1 which has section1/section2
  if (chapterKey === 'chapter1') {
    return { section1: data.section1 || [], section2: data.section2 || [] };
  }
  return [];
};

const applyChapter3Highlights = (phrasesByLang, lang) => {
  const phrases = getHighlightPhrases("chapter3", lang) || phrasesByLang?.[lang] || [];
  if (!phrases.length) return;
  const section0 = document.getElementById("section-content-0");
  if (!section0) return;

  const re = buildRegexFromPhrases(phrases, "gi");
  section0
    .querySelectorAll(
      ".housing-description, .housing-detail-text, .housing-description-text, .housing-detail-item"
    )
    .forEach((el) => {
      highlightInElement(el, re);
    });
};

const applyChapter4Highlights = (phrasesByLang, lang) => {
  const phrases = getHighlightPhrases("chapter4", lang) || phrasesByLang?.[lang] || [];
  if (!phrases.length) return;
  const re = buildRegexFromPhrases(phrases, "gi");
  ["section-content-0", "section-content-1"].forEach((id) => {
    const section = document.getElementById(id);
    if (!section) return;
    section
      .querySelectorAll(
        ".housing-description, .housing-detail-text, .housing-description-text, .housing-detail-item"
      )
      .forEach((el) => {
        highlightInElement(el, re);
      });
  });
};

const applyChapter5Highlights = (phrasesByLang, lang) => {
  const phrases = getHighlightPhrases("chapter5", lang) || phrasesByLang?.[lang] || [];
  if (!phrases.length) return;
  const re = buildRegexFromPhrases(phrases, "gi");
  ["section-content-0", "section-content-1"].forEach((id) => {
    const section = document.getElementById(id);
    if (!section) return;
    section
      .querySelectorAll(
        ".housing-description, .housing-detail-text, .housing-description-text, .housing-detail-item"
      )
      .forEach((el) => {
        if (
          el.closest(
            ".chapter5-medical-main, .chapter5-vocabulary-main, .chapter5-mini-grid, .chapter5-mini-card, .pros-section, .cons-section"
          )
        ) {
          return;
        }
        highlightInElement(el, re);
      });
  });
};

/* =========================
   LANGUAGE
========================= */
const langToFile = (lang) => `json/${lang.toUpperCase()}.json`;

const createWarningSpan = (text, { leadingSpace = false } = {}) =>
  text
    ? `${leadingSpace ? " " : ""}<span class="housing-warning" data-warning="${escapeAttribute(text)}"></span>`
    : "";

function toggleLanguageMenu() {
  byId("langDropdown")?.classList.toggle("show");
}

function changeLanguage(lang) {
  const url = new URL(window.location.href);
  url.searchParams.set("lang", lang);
  window.history.replaceState({}, "", url.toString());
  loadLanguage(lang);
  byId("langDropdown")?.classList.remove("show");
}

async function loadLanguage(lang) {
  try {
    const response = await fetch(langToFile(lang));
    if (!response.ok) throw new Error(`Failed to load ${lang}`);

    translations = await response.json();
    currentLanguage = lang;

    localStorage.setItem("preferredLanguage", lang);
    document.documentElement.setAttribute("lang", lang);

    updateLangUI();
    applyTranslations();

    if (isChapterPage()) renderChapterContent();
  } catch (e) {
    console.error("Language load error:", e);
  }
}

function updateLangUI() {
  const langEl = byId("current-lang");
  const flagEl = byId("current-flag");

  setText(langEl, translations?.ui?.language_labels?.[currentLanguage]);
  setImage(flagEl, translations?.ui?.language_flags?.[currentLanguage]);
}

/* =========================
   TRANSLATIONS
========================= */
function applyTranslations() {
  if (!translations) return;

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const value = getNestedValue(translations, el.getAttribute("data-i18n"));
    setText(el, value);
  });

  document.querySelectorAll("a[data-i18n-href]").forEach((el) => {
    const value = getNestedValue(translations, el.getAttribute("data-i18n-href"));
    if (value !== undefined) el.setAttribute("href", value);
  });

  applySeoHeadContent();
  injectHreflangLinks();
  renderContactPageContent();
  renderPrivacyPageContent();
  renderCookieBannerContent();

  renderChapters();
  renderLinks();
  updateVisitorCount();
  propagateLangOnInternalLinks();
}

function applySeoHeadContent() {
  if (!translations) return;

  if (isPrivacyPage()) {
    const title = translations.privacy_page?.title;
    const description = translations.privacy_page?.meta_description;

    if (title) {
      document.title = title;
    } else {
      document.title = translations.index?.title ?? document.title;
    }

    const privacyMeta = document.querySelector('meta[name="description"]');
    if (privacyMeta) {
      privacyMeta.setAttribute("content", description ?? translations.index?.site_description ?? "");
    }
    return;
  }

  const chapterNum = isChapterPage() ? getCurrentChapterNumber() : null;
  const headKey = chapterNum
    ? `chapter${chapterNum}`
    : isContactPage()
      ? "contact"
      : "index";
  const headEntry = translations.head_content?.[0]?.[headKey];

  if (headEntry?.title) {
    document.title = headEntry.title;
  } else {
    document.title = translations.index?.title ?? document.title;
  }

  const meta = document.querySelector('meta[name="description"]');
  if (!meta) return;
  const description = headEntry?.meta_description ?? translations.index?.site_description ?? "";
  meta.setAttribute("content", description);
}

function injectHreflangLinks() {
  const supportedLangs = ["en", "fr", "ja"];
  const head = document.head;
  if (!head) return;

  head.querySelectorAll('link[rel="alternate"][data-seo-hreflang="1"]').forEach((el) => el.remove());

  const buildHref = (lang) => {
    const url = new URL(window.location.href);
    url.searchParams.set("lang", lang);
    return url.toString();
  };

  supportedLangs.forEach((lang) => {
    const link = document.createElement("link");
    link.rel = "alternate";
    link.hreflang = lang;
    link.href = buildHref(lang);
    link.setAttribute("data-seo-hreflang", "1");
    head.appendChild(link);
  });

  const defaultLink = document.createElement("link");
  defaultLink.rel = "alternate";
  defaultLink.hreflang = "x-default";
  defaultLink.href = buildHref("en");
  defaultLink.setAttribute("data-seo-hreflang", "1");
  head.appendChild(defaultLink);
}

async function updateVisitorCount() {
  const el = byId("visitor-count");
  if (!el || !translations) return;

  const label = getNestedValue(translations, "index.visitor_count.label");
  const api = getNestedValue(translations, "index.visitor_count.api");

  console.log("Visitor API:", api); // ← debug ici

  const setDisplay = (count) => {
    const value = count ?? "—";
    el.textContent = label ? `${label} : ${value}` : `${value}`;
  };

  setDisplay("—");
  if (!api) return;

  try {
    const response = await fetch(api);
    if (!response.ok) throw new Error("Visitor count API error");
    const data = await response.json();
    const count = Number.isFinite(data?.value) ? data.value : null;
    setDisplay(count ?? "—");
  } catch (_err) {
    setDisplay("—");
  }
}


/* =========================
   RENDER CONTENT
========================= */
function renderChapters() {
  const container = byId("chapters-container");
  if (!container || !translations?.chapters) return;

  container.innerHTML = translations.chapters
    .map(
      (ch, i) => `
      <a class="chapter-card" href="${withLangParam(`chapter${i + 1}.html`)}">
        <div class="chapter-icon" data-label="${ch.number}">
          <img src="${ch.image}" alt="${ch.title}">
        </div>
        <div class="chapter-title">${ch.title}</div>
      </a>
    `
    )
    .join("");
}

function renderLinks() {
  const grid = byId("linksGrid");
  if (!grid || !translations?.links?.items) return;

  grid.innerHTML = translations.links.items
    .map(
      (item) => `
      <a class="link-card" href="${item.url}" target="_blank" rel="noopener noreferrer">
        <div class="link-icon">
          <img src="images/links/${item.icon}" alt="${item.title}">
        </div>
        <h3 class="link-title">${item.title}</h3>
        <p class="link-description">${item.description ?? item.category ?? ""}</p>
      </a>
    `
    )
    .join("");
}

/* =========================
   CHAPTER PAGE
========================= */
const isChapterPage = () => window.location.pathname.includes("chapter");
const normalizePathname = () => window.location.pathname.toLowerCase().replace(/\/+$/, "");
const matchesStandalonePage = (slug) => {
  const path = normalizePathname();
  return path.endsWith(`/${slug}`) || path.endsWith(`/${slug}.html`);
};

const isContactPage = () =>
  matchesStandalonePage("contact") ||
  (document.body?.classList.contains("contact-page") && !document.body?.classList.contains("privacy-page"));
const isPrivacyPage = () => document.body?.classList.contains("privacy-page") || matchesStandalonePage("privacy");

const getCurrentChapterNumber = () => {
  const match = window.location.pathname.match(/chapter(\d+)/);
  return match ? parseInt(match[1], 10) : 1;
};

const bindNoInlineHandlers = () => {
  const langToggle = document.querySelector(".language-selector .lang-button:not([onclick])");
  if (langToggle && !langToggle.dataset.boundClick) {
    langToggle.addEventListener("click", toggleLanguageMenu);
    langToggle.dataset.boundClick = "1";
  }

  document.querySelectorAll(".language-selector .lang-item[data-lang]:not([onclick])").forEach((btn) => {
    if (btn.dataset.boundClick) return;
    btn.addEventListener("click", () => changeLanguage(btn.dataset.lang));
    btn.dataset.boundClick = "1";
  });

  document.querySelectorAll(".links-carousel .carousel-btn[data-scroll]:not([onclick])").forEach((btn) => {
    if (btn.dataset.boundClick) return;
    btn.addEventListener("click", () => scrollLinks(btn.dataset.scroll));
    btn.dataset.boundClick = "1";
  });
};

const renderContactPageContent = () => {
  if (!isContactPage() || !translations) return;

  const descriptionEl = byId("contact-info-description");
  const linksEl = byId("contact-links-list");
  const reviewLink = document.querySelector(
    '#chapters .chapter-feedback-link[data-i18n="feedback.0.Feedback"]'
  );
  if (!descriptionEl || !linksEl) return;

  const contactData = translations.contact_page?.contact || {};
  descriptionEl.textContent = contactData.contact_info_description || "";

  const links = contactData.contact_links || {};
  const rows = [
    { label: links.email_label, url: links.email_url },
    { label: links.tiktok_label, url: links.tiktok_url },
    { label: links.instagram_label, url: links.instagram_url },
  ].filter((item) => item.label && item.url);

  linksEl.innerHTML = rows
    .map(
      (item) => `
        <a class="chapter-feedback-link" href="${item.url}" target="_blank" rel="noopener noreferrer">${item.label}</a>
      `
    )
    .join("");

  const reviewUrl = getNestedValue(translations, "feedback.0.feedback_link");
  if (reviewLink && reviewUrl) {
    reviewLink.href = reviewUrl;
    reviewLink.target = "_blank";
    reviewLink.rel = "noopener noreferrer";
  }
};

const injectCookieBanner = () => {
  if (byId("cookie-consent-banner")) return;
  const banner = document.createElement("div");
  banner.id = "cookie-consent-banner";
  banner.className = "cookie-consent-banner";
  banner.setAttribute("role", "dialog");
  banner.setAttribute("aria-live", "polite");
  banner.innerHTML = `
    <p id="cookie-consent-title" class="cookie-consent-title"></p>
    <p id="cookie-consent-text" class="cookie-consent-text"></p>
    <button id="cookie-consent-accept" class="cookie-consent-accept" type="button"></button>
  `;
  document.body.appendChild(banner);
};

const renderCookieBannerContent = () => {
  if (!translations) return;

  setText(byId("cookie-consent-title"), translations.privacy_page?.privacy_sections?.cookies_title);
  setText(byId("cookie-consent-text"), translations.privacy_page?.privacy_sections?.cookies_content);

  const banner = byId("cookie-consent-banner");
  if (banner && translations?.ui?.cookie_aria_label) {
    const lang = getActiveLanguage();
    banner.setAttribute("aria-label", translations.ui.cookie_aria_label[lang] || translations.ui.cookie_aria_label.en);
  }
  const lang = getActiveLanguage();
  setText(byId("cookie-consent-accept"), translations?.ui?.cookie_accept_label?.[lang] || "Accept");
};

const renderPrivacyPageContent = () => {
  if (!isPrivacyPage() || !translations) return;

  const descriptionEl = byId("privacy-contact-description");
  const linksEl = byId("privacy-contact-links");
  if (!descriptionEl || !linksEl) return;

  const contactContent = translations.privacy_page?.privacy_sections?.contact_content;
  if (typeof contactContent === "string") {
    descriptionEl.textContent = contactContent;
    linksEl.replaceChildren();
    return;
  }

  const description = contactContent?.description;
  descriptionEl.textContent = description || "";

  const links = contactContent?.contact_links || {};
  const rows = [
    { label: links.email_label, url: links.email_url },
    { label: links.tiktok_label, url: links.tiktok_url },
    { label: links.instagram_label, url: links.instagram_url },
  ].filter((item) => item.label && item.url);

  linksEl.replaceChildren();
  rows.forEach((item) => {
    const link = document.createElement("a");
    link.className = "chapter-feedback-link";
    link.href = item.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = item.label;
    linksEl.appendChild(link);
  });
};

const hasCookieConsent = () => localStorage.getItem("cookieConsent") === "accepted";

const initCookieConsentBanner = () => {
  injectCookieBanner();
  const banner = byId("cookie-consent-banner");
  const acceptBtn = byId("cookie-consent-accept");
  if (!banner || !acceptBtn) return;

  if (hasCookieConsent()) {
    banner.classList.remove("show");
    return;
  }

  banner.classList.add("show");
  if (acceptBtn.dataset.boundClick) return;

  acceptBtn.addEventListener("click", () => {
    localStorage.setItem("cookieConsent", "accepted");
    banner.classList.remove("show");
    injectChapterAds();
  });
  acceptBtn.dataset.boundClick = "1";
};

const getActiveLanguage = () => {
  const langFromQuery = new URLSearchParams(window.location.search).get("lang");
  if (["ja", "en", "fr"].includes(langFromQuery)) return langFromQuery;
  if (["ja", "en", "fr"].includes(currentLanguage)) return currentLanguage;
  return "en";
};

const withLangParam = (href) => {
  if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href)) return href;
  const trimmedHref = href.trim();
  if (!trimmedHref || /^(?:[a-z][a-z\d+\-.]*:)?\/\//i.test(trimmedHref)) return href;
  try {
    const url = new URL(trimmedHref, window.location.href);
    if (url.origin !== window.location.origin) return href;
    url.searchParams.set("lang", getActiveLanguage());
    return `${url.pathname}${url.search}${url.hash}`;
  } catch (_err) {
    return href;
  }
};

const propagateLangOnInternalLinks = () => {
  document.querySelectorAll("a[href]").forEach((anchor) => {
    const href = anchor.getAttribute("href");
    if (!href) return;
    const updated = withLangParam(href);
    if (updated && updated !== href) {
      anchor.setAttribute("href", updated);
    }
  });
};

const renderChapterEndingCard = (chapterNum) => {
  const mainContent = document.querySelector(".container-chapter .main-content-area");
  if (!mainContent || !translations || !Number.isFinite(chapterNum)) return;

  mainContent.querySelectorAll(".chapter-ending-wrap").forEach((node) => node.remove());

  const imageSrc = getNestedValue(translations, `thankyou_chapter.chapter${chapterNum}`);
  const feedbackEntry = Array.isArray(translations.feedback) ? translations.feedback[0] : translations.feedback;
  const feedbackUrl = feedbackEntry?.feedback_link || "";
  const feedbackText = feedbackEntry?.Feedback || "";

  if (!imageSrc && !feedbackUrl) return;

  const chapterTitle = translations.chapters?.[chapterNum - 1]?.title || "";
  const imageAlt = chapterTitle ? `${chapterTitle}` : "";

  const wrap = document.createElement("div");
  wrap.className = "chapter-ending-wrap";
  wrap.innerHTML = `
    ${
      imageSrc
        ? `
      <div class="chapter-ending-card">
        <img src="${escapeAttribute(imageSrc)}" alt="${escapeAttribute(imageAlt)}">
      </div>
    `
        : ""
    }
    ${
      feedbackUrl && feedbackText
        ? `
      <a class="chapter-feedback-link" href="${escapeAttribute(feedbackUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(feedbackText)}</a>
    `
        : ""
    }
  `;

  const navBlocks = mainContent.querySelectorAll(".chapter-navigation");
  const lastNav = navBlocks.length ? navBlocks[navBlocks.length - 1] : null;
  if (lastNav) {
    mainContent.insertBefore(wrap, lastNav);
  } else {
    mainContent.appendChild(wrap);
  }
};

function renderChapterContent() {
  const chapterNum = getCurrentChapterNumber();
  const chapterRenderers = {
    1: renderChapter1Content,
    2: renderChapter2Content,
    3: renderChapter3Content,
    4: renderChapter4Content,
    5: renderChapter5Content,
  };
  const renderer = chapterRenderers[chapterNum];
  if (renderer) {
    renderer();
    return;
  }
}

const renderChapter = (chapterNum, data, renderContentFn, applyHighlightsFn = null) => {
  if (!translations || !data) return;

  const titleEl = byId("current-chapter-title");
  if (titleEl && translations.chapters?.[chapterNum - 1]) {
    const meta = translations.chapters[chapterNum - 1];
    setText(titleEl, `${meta.number} : ${meta.title}`);
  }

  renderChapterDropdown();

  const indexTitle = byId("index-title");
  if (indexTitle) setText(indexTitle, translations.chapter1?.index_name || "");

  const indexList = byId("index-list");
  if (indexList && Array.isArray(data.index)) {
    indexList.innerHTML = data.index
      .map((label, i) => `<li><a href="#section-${i}">${label}</a></li>`)
      .join("");
  }

  data.index?.forEach((title, i) => {
    const sectionTitle = byId(`section-title-${i}`);
    if (sectionTitle) sectionTitle.textContent = title;
  });

  renderContentFn(data);

  if (applyHighlightsFn) applyHighlightsFn();

  chapterNavigationLayout();
  renderChapterEndingCard(chapterNum);
};

function renderChapter1Content() {
  const applyHighlights = () => applyChapter1Highlights(translations?.highlights?.chapter1 || {}, getCurrentLang());
  renderChapter(1, translations?.chapter1, (data) => {
    if (!data) return;

  if (data.transportation) {
    const section0Image = byId("section-image-0");
    if (data.transportation.img) {
      setImage(section0Image, data.transportation.img, data.transportation.title || "");
    }

    const section0Content = byId("section-content-0");
    if (section0Content) {
      const desc = data.transportation.description || "";
      const blocks = desc.split(/\n\s*\n/).filter(Boolean);
      const descriptionHtml = blocks
        .map((block) => `<p class="housing-description-text">${block.replace(/\n/g, "<br>")}</p>`)
        .join("");
      const warnings = Array.isArray(data.transportation.warnings)
        ? data.transportation.warnings
            .map((warning) => createWarningSpan(warning))
            .join("")
        : "";
      const warningHtml = warnings ? `<div class="housing-warning-block">${warnings}</div>` : "";

      section0Content.innerHTML = `
        <div class="housing-description">
          ${descriptionHtml}
          ${warningHtml}
        </div>
      `;
    }

    chapterNavigationLayout();
    renderChapterEndingCard(chapterNum);
    return;
  }

  /* =========================
     SECTION 0: Housing Types
  ========================= */
  const section0Image = byId("section-image-0");
  if (data.housing_types?.[0]?.img) {
    setImage(section0Image, data.housing_types[0].img, data.housing_types[0].type || "");
  }

  const section0Content = byId("section-content-0");
  if (section0Content && data.housing_types) {
    let html = "";

    data.housing_types.forEach((housing) => {
      html += `
        <div style="margin-top:2rem;">
          <h3 class="housing-type-title">${housing.type}</h3>

          ${housing.subtitle ? `<div class="housing-subtitle-container"><div class="housing-subtitle">${housing.subtitle}</div></div>` : ""}

          <div class="housing-description">
            ${housing.description}${housing.tip ? `<span class="housing-tip" data-tip="${housing.tip}"></span>` : ""}
          </div>

          <div class="proscons-container">
            <button class="proscons-toggle" onclick="toggleProsCons(this)">
              <span>${translations.chapter1.proscons[0]}</span>
              <span class="proscons-arrow">▼</span>
            </button>

            <div class="proscons-content">
              <div class="proscons-grid">
                <div class="pros-section">
                  <h4>${translations.chapter1.pros?.[0] ?? ""}</h4>
                  <ul>${housing.pros.map(p => `<li>${p}</li>`).join("")}</ul>
                </div>
                <div class="cons-section">
                  <h4>${translations.chapter1.cons?.[0] ?? ""}</h4>
                  <ul>${housing.cons.map(c => `<li>${c}</li>`).join("")}</ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    });

    section0Content.innerHTML = html;
  }

  /* =========================
     SECTION 1: Smart Housing
  ========================= */
  const section1Image = byId("section-image-1");
  if (data.smart_housing?.img) setImage(section1Image, data.smart_housing.img);

  const section1Content = byId("section-content-1");
  if (section1Content && data.smart_housing) {
    let html = `
      <div class="housing-description">
        ${data.smart_housing.description}${data.smart_housing.tip ? `<span class="housing-tip" data-tip="${data.smart_housing.tip}"></span>` : ""}
      </div>
    `;

    if (data.smart_housing.details) {
      data.smart_housing.details.forEach(detail => {
        html += `
          <div class="housing-detail">
            <h4 class="housing-detail-title">${detail.title}</h4>
            <p class="housing-detail-text">
              ${detail.content}${detail.tip ? `<span class="housing-tip" data-tip="${detail.tip}"></span>` : ""}
            </p>
          </div>
        `;
      });
    }

    section1Content.innerHTML = html;
  }

  /* =========================
     SECTION 2: Contract Points
  ========================= */
  const section2Image = byId("section-image-2");
  if (data.contract_points?.img) setImage(section2Image, data.contract_points.img);

  const section2Content = byId("section-content-2");
  if (section2Content && data.contract_points) {
    let html = `
      <div class="housing-description">
        ${data.contract_points.description}
      </div>
    `;

    if (data.contract_points.details) {
      data.contract_points.details.forEach((detail) => {
        const items = detail.items ?? [];
        const lastIndex = items.length - 1;
        const itemsHtml = items.length
          ? `
              <ul class="housing-detail-list">
                ${items
                  .map((item, index) => {
                    const tipHtml =
                      detail.tip && index === lastIndex
                        ? `<span class="housing-tip" data-tip="${detail.tip}"></span>`
                        : "";
                    const warningHtml =
                      detail.warning && index === lastIndex
                        ? createWarningSpan(detail.warning)
                        : "";
                    return `<li class="housing-detail-item">${item}${tipHtml}${warningHtml}</li>`;
                  })
                  .join("")}
              </ul>
            `
          : "";

        html += `
          <div class="housing-detail">
            <h4 class="housing-detail-title">${detail.title}</h4>
            ${detail.content ? `<p class="housing-detail-text">${detail.content}</p>` : ""}
            ${itemsHtml}
          </div>
        `;
      });
    }

    section2Content.innerHTML = html;
  }
  }, applyHighlights);
}

function renderChapter5Content() {
  const applyHighlights = () => applyChapter5Highlights(translations?.highlights?.chapter5 || {}, getCurrentLang());
  renderChapter(5, translations?.chapter5, (data) => {
    if (!data) return;

    const hospital = data.go_to_hospital || {};
    const pharmacy = data.pharmacy || {};

    const section0Image = byId("section-image-0");
    if (hospital.img) {
    setImage(section0Image, hospital.img, hospital.title || "");
  }

  const toMultilineHtml = (text = "") => text.replace(/\n/g, "<br>");

  const renderMiniCard = (contentHtml, extraClass = "") => `
    <article class="chapter5-mini-card${extraClass ? ` ${extraClass}` : ""}">
      ${contentHtml}
    </article>
  `;

  const section0Content = byId("section-content-0");
  if (section0Content) {
    section0Content.classList.add("chapter4-section-content");
    const healthSystemHtml = hospital.health_system
      ? `
        <div class="housing-detail">
          <h4 class="housing-detail-title">${hospital.health_system.title || ""}</h4>
          <p class="housing-detail-text">${toMultilineHtml(hospital.health_system.description || "")}</p>
        </div>
      `
      : "";

    const departments = hospital.medical_departments?.list || [];
    const medicalDepartmentsHtml = hospital.medical_departments
      ? `
        <div class="housing-detail chapter5-medical-main">
          <h4 class="housing-detail-title">${hospital.medical_departments.title || ""}</h4>
          <div class="chapter5-mini-grid">
            ${departments
              .map((department) =>
                renderMiniCard(
                  `
                    <h5 class="chapter5-mini-card-title">${department.department || ""}</h5>
                    <p class="chapter5-mini-card-text">${department.description || ""}</p>
                    <p class="chapter5-mini-card-text">${department.concern || ""}</p>
                  `
                )
              )
              .join("")}
          </div>
        </div>
      `
      : "";

    const appointmentHtml = hospital.appointment
      ? `
        <div class="housing-detail">
          <h4 class="housing-detail-title">${hospital.appointment.title || ""}</h4>
          <p class="housing-detail-text">${toMultilineHtml(hospital.appointment.description || "")}</p>
        </div>
      `
      : "";

    const firstVisitWarningText = hospital.first_visit?.warning || "";
    const firstVisitWarning = firstVisitWarningText
      ? createWarningSpan(firstVisitWarningText, { leadingSpace: true })
      : "";
    const lang = getCurrentLang();
    const firstVisitWarningAnchor = translations?.chapter5?.warning_anchor?.[lang] || "";
    const firstVisitItemsTitle = translations?.chapter5?.items_title?.[lang] || "";
    const parseFirstVisitDescription = (text = "") => {
      const normalized = String(text).replace(/\r\n/g, "\n");
      const lines = normalized.split("\n");
      const titleRegex = new RegExp(`^\\s*${escapeRegExp(firstVisitItemsTitle)}\\s*[:：]?\\s*$`);
      const titleIndex = lines.findIndex((line) => titleRegex.test(line));

      if (titleIndex === -1) {
        return { mainText: normalized, itemsTitle: firstVisitItemsTitle, items: [] };
      }

      const mainText = lines
        .slice(0, titleIndex)
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trimEnd();
      const items = lines
        .slice(titleIndex + 1)
        .map((line) => line.trim())
        .filter((line) => /^\s*-\s+/.test(line))
        .map((line) => line.replace(/^\s*-\s+/, ""));

      return { mainText, itemsTitle: firstVisitItemsTitle, items };
    };
    const insertFirstVisitWarning = (text = "") => {
      if (!firstVisitWarning) return text;
      if (!text.includes(firstVisitWarningAnchor)) return `${text}${firstVisitWarning}`;
      return text.replace(firstVisitWarningAnchor, `${firstVisitWarningAnchor}${firstVisitWarning}`);
    };
    const firstVisitParsed = parseFirstVisitDescription(hospital.first_visit?.description || "");
    const firstVisitHtml = hospital.first_visit
      ? `
        <div class="housing-detail">
          <h4 class="housing-detail-title">${hospital.first_visit.title || ""}</h4>
          <p class="housing-detail-text">${toMultilineHtml(insertFirstVisitWarning(firstVisitParsed.mainText))}</p>
          ${
            firstVisitParsed.items.length
              ? `
                <div class="pros-section bank-account-benefits">
                  <h4>${firstVisitParsed.itemsTitle}</h4>
                  <ul>
                    ${firstVisitParsed.items.map((item) => `<li>${item}</li>`).join("")}
                  </ul>
                </div>
              `
              : ""
          }
        </div>
      `
      : "";

    const vocabulary = hospital.vocabulary || {};
    const vocabularyGroups = [
      { itemsKey: "general_pain", titleKey: "general_pain_title" },
      { itemsKey: "body_parts", titleKey: "body_parts_title" },
      { itemsKey: "pain_expressions", titleKey: "pain_expressions_title" },
    ];
    const vocabularyHtml = vocabulary.title
      ? `
        <div class="housing-detail chapter5-vocabulary-main">
          <h4 class="housing-detail-title">${vocabulary.title || ""}</h4>
          ${vocabulary.introduction ? `<p class="housing-detail-text">${toMultilineHtml(vocabulary.introduction)}</p>` : ""}
          <div class="chapter5-vocabulary-grid">
            ${vocabularyGroups
              .map(({ itemsKey, titleKey }) => {
                const groupItems = Array.isArray(vocabulary[itemsKey]) ? vocabulary[itemsKey] : [];
                if (!groupItems.length) return "";
                return `
                  <div class="housing-detail chapter5-vocabulary-group">
                    <h5 class="housing-detail-title">${vocabulary[titleKey] || ""}</h5>
                    <div class="chapter5-mini-grid">
                      ${groupItems
                        .map((item) => renderMiniCard(`<p class="chapter5-mini-card-text chapter5-vocab-text">${item}</p>`, "chapter5-vocab-card"))
                        .join("")}
                    </div>
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      `
      : "";

    section0Content.innerHTML = `${healthSystemHtml}${medicalDepartmentsHtml}${appointmentHtml}${firstVisitHtml}${vocabularyHtml}`;
  }

  const section1Image = byId("section-image-1");
  if (pharmacy.img) {
    setImage(section1Image, pharmacy.img, pharmacy.title || "");
  }

  const section1Content = byId("section-content-1");
  if (section1Content) {
    const pharmacyText = [pharmacy.description, pharmacy.description_2].filter(Boolean).join("\n\n");
    section1Content.innerHTML = `
      <div class="housing-detail">
        ${pharmacy.title ? `<h4 class="housing-detail-title">${pharmacy.title}</h4>` : ""}
        <p class="housing-detail-text">${toMultilineHtml(pharmacyText)}</p>
      </div>
    `;
  }
  }, applyHighlights);
}

function renderChapter4Content() {
  renderChapter(4, translations?.chapter4, (data) => {
    if (!data) return;

    const lang = getCurrentLang();
    const resolveSection = (...candidates) => {
    for (const key of candidates) {
      if (!key) continue;
      const value = getNestedValue(data, key);
      if (value) return value;
    }
    return null;
  };

  const renderDescriptionBlocks = (text) => {
    if (!text) return "";
    const orangeListTitles = translations?.chapter4?.list_titles?.[lang] || [];
    return text
      .split(/\n\s*\n/)
      .filter(Boolean)
      .map((block) => {
        const lines = block.split("\n");
        const chunks = [];
        let currentType = null;
        let buffer = [];

        const flush = () => {
          if (!buffer.length || !currentType) return;
          chunks.push({ type: currentType, lines: [...buffer] });
          buffer = [];
        };

        lines.forEach((line) => {
          const isListLine = /^\s*-\s+/.test(line);
          const type = isListLine ? "list" : "text";
          const value = isListLine ? line.replace(/^\s*-\s+/, "") : line;

          if (currentType !== type) {
            flush();
            currentType = type;
          }
          buffer.push(value);
        });
        flush();

        let html = "";
        for (let i = 0; i < chunks.length; i += 1) {
          const chunk = chunks[i];

          if (chunk.type === "text") {
            const heading = chunk.lines.length === 1 ? chunk.lines[0].trim() : "";
            const nextChunk = chunks[i + 1];
            let matchedHeading = orangeListTitles.find((title) => heading === title) || "";
            let headingPrefix = "";

            if (!matchedHeading && nextChunk?.type === "list" && chunk.lines.length) {
              const lastLine = chunk.lines[chunk.lines.length - 1].trim();
              matchedHeading = orangeListTitles.find((title) => lastLine.endsWith(title)) || "";
              if (matchedHeading) {
                headingPrefix = lastLine.slice(0, lastLine.length - matchedHeading.length).trim();
              }
            }

            if (matchedHeading && nextChunk?.type === "list") {
              if (headingPrefix) {
                const prefixLines = [...chunk.lines];
                prefixLines[prefixLines.length - 1] = headingPrefix;
                html += `<p class="housing-detail-text">${prefixLines.join("\n").replace(/\n/g, "<br>")}</p>`;
              }
              html += `
                <div class="cons-section chapter4-orange-list">
                  <h4>${matchedHeading}</h4>
                  <ul>
                    ${nextChunk.lines.map((item) => `<li>${item}</li>`).join("")}
                  </ul>
                </div>
              `;
              i += 1;
              continue;
            }

            html += `<p class="housing-detail-text">${chunk.lines.join("\n").replace(/\n/g, "<br>")}</p>`;
            continue;
          }

          html += `
            <ul class="housing-detail-list" style="margin:0;padding-left:1.5rem;list-style:disc;">
              ${chunk.lines
                .map(
                  (item) =>
                    `<li class="housing-detail-item" style="margin-bottom:0.5rem;line-height:1.6;color:#000;">${item}</li>`
                )
                .join("")}
            </ul>
          `;
        }

        return html;
      })
      .join("");
  };

  const schoolLife = resolveSection("school_life");
  const teacherRelations = resolveSection("teacher_relations", "school_life.relations_with_teachers");
  const classRules = resolveSection("class_rules", "school_life.class_rules");
  const exams = resolveSection("exams", "school_life.exams");
  const partTimeWork = resolveSection("part_time_work", "part_time_job");
  const examsWarningTarget = translations?.chapter4?.exams_warning_target?.[lang] || "";
  const partTimeWarningTarget = translations?.chapter4?.parttime_warning_target?.[lang] || "";

  const section0Title = byId("section-title-0");
  if (section0Title) section0Title.textContent = data.index?.[0] || "";
  const section1Title = byId("section-title-1");
  if (section1Title) section1Title.textContent = data.index?.[1] || "";

  const section0Image = byId("section-image-0");
  if (section0Image && schoolLife?.img) {
    setImage(section0Image, schoolLife.img, schoolLife.title || "");
  }

  const section0Content = byId("section-content-0");
  if (section0Content) {
    section0Content.classList.add("chapter4-section-content");
    section0Content.innerHTML = `
      ${schoolLife ? `
      ${renderDescriptionBlocks(schoolLife.description || "")}
      ` : ""}
      ${teacherRelations ? `
      <div class="housing-detail">
        <h4 class="housing-detail-title">${teacherRelations.title || ""}</h4>
        ${renderDescriptionBlocks(teacherRelations.description || "")}
      </div>
      ` : ""}
      ${classRules ? `
      <div class="housing-detail">
        <h4 class="housing-detail-title">${classRules.title || ""}</h4>
        ${renderDescriptionBlocks(classRules.description || "")}
      </div>
      ` : ""}
      ${exams ? `
      <div class="housing-detail">
        <h4 class="housing-detail-title">${exams.title || ""}</h4>
        ${exams.introduction ? `<p class="housing-detail-text">${exams.introduction.replace(/\n/g, "<br>")}</p>` : ""}
        ${(() => {
          const descriptionHtml = renderDescriptionBlocks(exams.description || "");
          if (!exams.warning || !descriptionHtml.includes(examsWarningTarget)) {
            return descriptionHtml;
          }
          return descriptionHtml.replace(
            examsWarningTarget,
            `${examsWarningTarget}${createWarningSpan(exams.warning, { leadingSpace: true })}`
          );
        })()}
      </div>
      ` : ""}
    `;
  }

  const section1Image = byId("section-image-1");
  if (section1Image && partTimeWork?.img) {
    setImage(section1Image, partTimeWork.img, partTimeWork.title || "");
  }

  const section1Content = byId("section-content-1");
  if (section1Content && partTimeWork) {
    const descriptionHtml = renderDescriptionBlocks(partTimeWork.description || "");
    if (!partTimeWork.warning || !descriptionHtml.includes(partTimeWarningTarget)) {
      section1Content.innerHTML = `${descriptionHtml}`;
    } else {
      section1Content.innerHTML = descriptionHtml.replace(
        partTimeWarningTarget,
        `${partTimeWarningTarget}${createWarningSpan(partTimeWork.warning, { leadingSpace: true })}`
      );
    }
  }
  }, () => applyChapter4Highlights(translations?.highlights?.chapter4 || {}, getCurrentLang()));
}

function renderChapter3Content() {
  renderChapter(3, translations?.chapter3, (data) => {
    if (!data) return;

  const renderRegisterCard = (text) => {
    if (!text) return "";
    const lines = text.split("\n").filter((line) => line.trim().length > 0);
    const listLines = lines.filter((line) => /^\s*-\s+/.test(line));
    const headerLines = lines.filter((line) => !/^\s*-\s+/.test(line));

    if (listLines.length > 0 && headerLines.length >= 1) {
      const header = headerLines.join(" ").trim();
      const items = listLines.map((line) => line.replace(/^\s*-\s+/, "").trim());
      return `
        <div class="pros-section bank-account-benefits" style="padding:0.7rem 1rem 0.45rem;width:fit-content;max-width:700px;display:inline-block;align-self:flex-start;height:auto;min-height:0;white-space:normal;">
          <h4 style="margin:0 0 0.45rem 0;font-weight:700;justify-content:flex-start;text-align:left;">${header}</h4>
          <ul style="margin:0;padding:0;">
            ${items.map((item) => `<li style="padding:0.32rem 0 0.32rem 1.6rem;text-align:left;">${item}</li>`).join("")}
          </ul>
        </div>
      `;
    }

    return `<p class="housing-description-text">${text.replace(/\n/g, "<br>")}</p>`;
  };

  const section0Image = byId("section-image-0");
  if (section0Image && data.transportation?.img) {
    section0Image.src = data.transportation.img;
    section0Image.alt = data.transportation.title || "";
  }

  const section0Content = byId("section-content-0");
  if (section0Content && data.transportation) {
    const desc = data.transportation.description || "";
    const blocks = desc.split(/\n\s*\n/).filter(Boolean);
    const descriptionHtml = blocks
      .map((block) => `<p class="housing-description-text">${block.replace(/\n/g, "<br>")}</p>`)
      .join("");
    const registerHtml = renderRegisterCard(data.transportation.description_register || "");
    const warnings = Array.isArray(data.transportation.warnings) ? data.transportation.warnings : [];
    const firstWarning = warnings[warnings.length - 1] || "";
    const secondWarning = warnings[1] || "";
    const wayLines = (data.transportation.description_way || "").split("\n");
    const wayTextLines = [];
    const wayItems = [];
    let bulletIndex = 0;

    wayLines.forEach((line) => {
      if (!/^\s*-\s+/.test(line)) {
        wayTextLines.push(line);
        return;
      }

      const itemText = line.replace(/^\s*-\s+/, "");
      bulletIndex += 1;
      const warningText = bulletIndex === 2 ? firstWarning : bulletIndex === 3 ? secondWarning : "";
      const warningSpan = createWarningSpan(warningText, { leadingSpace: true });
      wayItems.push(
        `<li class="housing-detail-item" style="margin-bottom:0.5rem;line-height:1.6;color:#000;">${itemText}${warningSpan}</li>`
      );
    });

    const wayTextHtml = wayTextLines.join("\n");
    const wayListHtml = wayItems.length
      ? `
      <ul class="housing-detail-list" style="margin:0;padding-left:1.5rem;list-style:disc;">
        ${wayItems.join("")}
      </ul>
      `
      : "";
    const wayHtml = data.transportation.description_way
      ? `
      <div class="housing-detail" style="margin-top:1.5rem;background:#ffffff;border:1px solid rgba(0,0,0,.08);border-radius:10px;box-shadow:0 4px 10px rgba(0,0,0,.08);padding:1rem 1.2rem;">
        <p class="housing-detail-text" style="font-family:'Zen Maru Gothic', 'Yu Gothic', 'YuGothic', sans-serif;font-size:0.95rem;line-height:1.7;color:#000;margin:0 0 1.2rem 0;white-space:pre-line;">${wayTextHtml}</p>
        ${wayListHtml}
      </div>
      `
      : "";
    const warningHtml = "";

    section0Content.innerHTML = `
      <section>
        ${descriptionHtml}
        ${registerHtml}
        ${wayHtml}
        ${warningHtml}
      </section>
    `;
  }

  const section1Image = byId("section-image-1");
  if (section1Image && data.daily_rules?.img) {
    section1Image.src = data.daily_rules.img;
    section1Image.alt = data.daily_rules.title || "";
  }

  const section1Content = byId("section-content-1");
  if (section1Content && data.daily_rules) {
    const dailyRulesPhrases = getHighlightPhrases('chapter3_daily_rules', getCurrentLang()) || [];
    const dailyRulesRegex = dailyRulesPhrases.length
      ? buildRegexFromPhrases(dailyRulesPhrases, "gi")
      : null;
    const desc = data.daily_rules.description || "";
    const descBlocks = desc.split(/\n\s*\n/).filter(Boolean);
    const descriptionParts = [];
    descBlocks.forEach((block) => {
      const lines = block.split("\n");
      const textLines = [];
      const items = [];
      lines.forEach((line) => {
        if (/^\s*-\s+/.test(line)) {
          items.push(line.replace(/^\s*-\s+/, ""));
        } else {
          textLines.push(line);
        }
      });

      if (items.length) {
        const leadLines = textLines.slice(0, -1);
        const titleLine = textLines[textLines.length - 1] || "";
        const textHtml = leadLines.length
          ? `<p class="housing-description-text">${leadLines
              .map((line) => (dailyRulesRegex ? highlightTextWithRegex(line, dailyRulesRegex) : line))
              .join("<br>")}</p>`
          : "";
        const listHtml = `
          <div class="pros-section bank-account-benefits" style="padding:0.7rem 1rem 0.45rem;width:fit-content;max-width:700px;display:inline-block;align-self:flex-start;height:auto;min-height:0;white-space:normal;">
            ${titleLine ? `<h4 style="margin:0 0 0.45rem 0;font-weight:700;justify-content:flex-start;text-align:left;">${titleLine}</h4>` : ""}
            <ul style="margin:0;padding:0;">
              ${items.map((item) => `<li style="padding:0.32rem 0 0.32rem 1.6rem;text-align:left;">${item}</li>`).join("")}
            </ul>
          </div>
        `;
        descriptionParts.push(`${textHtml}${listHtml}`);
        return;
      }

      descriptionParts.push(
        `<p class="housing-description-text">${
          dailyRulesRegex ? highlightTextWithRegex(block, dailyRulesRegex).replace(/\n/g, "<br>") : block.replace(/\n/g, "<br>")
        }</p>`
      );
    });
    const descriptionHtml = descriptionParts.join("");

    const garbageLines = (data.daily_rules.garbage?.description || "").split("\n");
    const garbageTextLines = [];
    const garbageItems = [];
    const garbagePostListTextLines = [];
    let listStarted = false;
    garbageLines.forEach((line) => {
      if (/^\s*-\s+/.test(line)) {
        listStarted = true;
        garbageItems.push(line.replace(/^\s*-\s+/, ""));
        return;
      }
      if (listStarted) {
        garbagePostListTextLines.push(line);
        return;
      }
      garbageTextLines.push(line);
    });

    const warningSpan = createWarningSpan(data.daily_rules.garbage?.warning || "", { leadingSpace: true });
    const garbageTextHtml = garbageTextLines.length
      ? `<p class="housing-detail-text">${garbageTextLines.join("\n")}${garbageItems.length ? "" : warningSpan}</p>`
      : "";
    const garbageListHtml = garbageItems.length
      ? `
        <ul class="housing-detail-list" style="margin:0;padding-left:1.5rem;list-style:disc;">
          ${garbageItems
            .map((item, index) => {
              const warningHtml = index === garbageItems.length - 1 ? warningSpan : "";
              return `<li class="housing-detail-item" style="margin-bottom:0.5rem;line-height:1.6;color:#000;">${item}${warningHtml}</li>`;
            })
            .join("")}
        </ul>
      `
      : "";
    const garbagePostListTextHtml = garbagePostListTextLines.length
      ? `<p class="housing-detail-text">${garbagePostListTextLines.join("\n")}</p>`
      : "";
    const garbageHtml = data.daily_rules.garbage
      ? `
        <div class="housing-detail">
          <h4 class="housing-detail-title">${data.daily_rules.garbage.title || ""}</h4>
          ${garbageTextHtml}
          ${garbageListHtml}
          ${garbagePostListTextHtml}
        </div>
      `
      : "";

    section1Content.innerHTML = `
      ${descriptionHtml}
      ${garbageHtml}
    `;
  }

  const section2Image = byId("section-image-2");
  if (section2Image && data.smartphone?.img) {
    setImage(section2Image, data.smartphone.img, data.smartphone.title || "");
  }

  const section2Content = byId("section-content-2");
  if (section2Content && data.smartphone) {
    const phoneContract = data.smartphone.phone_contract;
    const usefulApps = data.smartphone.useful_apps || data.useful_apps;
    const smartphoneHighlightPhrases = getHighlightPhrases('chapter3_smartphone', getCurrentLang()) || [];
    const smartphoneHighlightRegex = smartphoneHighlightPhrases.length
      ? buildRegexFromPhrases(smartphoneHighlightPhrases, "gi")
      : null;
    const warningTarget = translations?.chapter3?.smartphone_warning_target?.[smartphoneLang] || "";
    let warningInserted = false;
    const phoneContractHtml = phoneContract
      ? (() => {
          const descriptionBlocks = (phoneContract.description || "").split(/\n\s*\n/).filter(Boolean);
          const descriptionHtml = descriptionBlocks
            .map((block) => {
              const lines = block.split("\n");
              const textLines = [];
              const items = [];

              lines.forEach((line) => {
                if (/^\s*-\s+/.test(line)) {
                  items.push(line.replace(/^\s*-\s+/, ""));
                } else {
                  textLines.push(line);
                }
              });

              const textHtml = textLines.length
                ? `<p class="housing-detail-text">${textLines
                    .map((line) => {
                      if (!warningInserted && warningTarget && line.includes(warningTarget) && phoneContract.warning) {
                        warningInserted = true;
                        line = `${line}${createWarningSpan(phoneContract.warning, { leadingSpace: true })}`;
                      }
                      return smartphoneHighlightRegex
                        ? highlightTextSkippingExisting(line, smartphoneHighlightRegex)
                        : line;
                    })
                    .join("\n")
                    .replace(/\n/g, "<br>")}</p>`
                : "";
              const listHtml = items.length
                ? `
                  <ul class="housing-detail-list" style="margin:0;padding-left:1.5rem;list-style:disc;">
                    ${items
                      .map(
                        (item) =>
                          `<li class="housing-detail-item" style="margin-bottom:0.5rem;line-height:1.6;color:#000;">${
                            smartphoneHighlightRegex
                              ? highlightTextSkippingExisting(item, smartphoneHighlightRegex)
                              : item
                          }</li>`
                      )
                      .join("")}
                  </ul>
                `
                : "";

              return `${textHtml}${listHtml}`;
            })
            .join("");

          return `
            <div class="housing-detail">
              ${phoneContract.title ? `<h4 class="housing-detail-title">${phoneContract.title}</h4>` : ""}
              ${descriptionHtml}
            </div>
          `;
        })()
      : "";

    const usefulAppsHtml = usefulApps
      ? (() => {
          const data = { category: usefulApps.useful_apps_category || {} };
          const orderedCategories = [
            "communication",
            "transport",
            "jobs",
            "language",
            "housing",
            "administrative",
            "printing",
            "media",
            "payment",
            "delivery",
            "buy_cheap",
          ];
          const categoriesHtml = orderedCategories
            .map((key) => {
              const apps = Array.isArray(usefulApps[key]) ? usefulApps[key] : [];
              if (!apps.length) return "";
              const categoryTitle =
                key === "delivery" && data.category.Delivery
                  ? data.category.Delivery
                  : data.category[key] || key;
              const appsHtml = apps
                .map((app) => {
                  const description = app.description || "";
                  const safeName = app.name || "";
                  const imageHtml = app.img
                    ? `<img class="useful-app-icon" src="${app.img}" alt="${safeName}">`
                    : `<div class="useful-app-icon useful-app-icon-fallback" aria-hidden="true"></div>`;
                  let actionHtml = "";
                  if (typeof app.url === "string" && app.url) {
                    actionHtml = `<a class="useful-app-get" href="${app.url}" target="_blank" rel="noopener noreferrer">${usefulApps.get || ""}</a>`;
                  } else if (app.url && typeof app.url === "object") {
                    const ios = app.url.url_ios || "";
                    const android = app.url.url_android || "";
                    actionHtml = `<button type="button" class="useful-app-get useful-app-get-multi" data-url-ios="${ios}" data-url-android="${android}">${usefulApps.get || ""}</button>`;
                  }

                  return `
                    <article class="useful-app-row">
                      <div class="useful-app-media">${imageHtml}</div>
                      <div class="useful-app-text">
                        <h5 class="useful-app-name">${safeName}</h5>
                        <p class="useful-app-description">
                          <span class="useful-app-description-text">${description}</span>
                        </p>
                      </div>
                      <div class="useful-app-action">${actionHtml}</div>
                    </article>
                  `;
                })
                .join("");

              return `
                <div class="housing-detail useful-app-category-card">
                  <h4 class="housing-detail-title">${categoryTitle}</h4>
                  <div class="useful-app-list">${appsHtml}</div>
                </div>
              `;
            })
            .filter(Boolean)
            .join("");

          return `
            <div class="housing-detail useful-apps-main">
              <h4 class="housing-detail-title">${usefulApps.title || ""}</h4>
              <div class="useful-apps-grid">
                ${categoriesHtml}
              </div>
            </div>
          `;
        })()
      : "";

    section2Content.innerHTML = `${phoneContractHtml}${usefulAppsHtml}`;
    section2Content.querySelectorAll(".useful-app-get-multi").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ios = btn.getAttribute("data-url-ios");
        const android = btn.getAttribute("data-url-android");
        if (ios) window.open(ios, "_blank", "noopener,noreferrer");
        if (android) window.open(android, "_blank", "noopener,noreferrer");
      });
    });
    section2Content.querySelectorAll(".useful-app-description").forEach((descriptionEl) => {
      const textEl = descriptionEl.querySelector(".useful-app-description-text");
      if (!textEl) return;
      const fullText = textEl.textContent || "";
      requestAnimationFrame(() => {
        const existingEllipsis = descriptionEl.querySelector(".useful-app-ellipsis");
        if (existingEllipsis) existingEllipsis.remove();
        textEl.textContent = fullText;
        if (textEl.scrollWidth <= textEl.clientWidth) return;

        const ellipsis = document.createElement("span");
        ellipsis.className = "housing-warning useful-app-ellipsis";
        ellipsis.setAttribute("data-warning", fullText);
        descriptionEl.appendChild(ellipsis);

        const chars = Array.from(fullText);
        let low = 0;
        let high = chars.length;
        while (low < high) {
          const mid = Math.ceil((low + high) / 2);
          textEl.textContent = chars.slice(0, mid).join("");
          if (textEl.scrollWidth <= textEl.clientWidth) {
            low = mid;
          } else {
            high = mid - 1;
          }
        }

        let cut = Math.max(0, low);
        textEl.textContent = chars.slice(0, cut).join("").trimEnd();
        while (cut > 0 && textEl.scrollWidth > textEl.clientWidth) {
          cut -= 1;
          textEl.textContent = chars.slice(0, cut).join("").trimEnd();
        }
      });
    });
  }
  }, () => applyChapter3Highlights(translations?.highlights?.chapter3 || {}, getCurrentLang()));
}

function renderChapter2Content() {
  renderChapter(2, translations?.chapter2, (data) => {
    if (!data) return;

  const section0Image = byId("section-image-0");
  if (section0Image && data.city_hall_procedures?.img) {
    section0Image.src = data.city_hall_procedures.img;
    section0Image.alt = data.city_hall_procedures.title || "";
  }

  const section0Content = byId("section-content-0");
  if (section0Content && data.city_hall_procedures) {
    const highlightImportant = createCityHallHighlighter();

    const paragraphs = (data.city_hall_procedures.description || "")
      .split(/\n\s*\n/)
      .filter(Boolean);

    let warningInserted = false;
    const headerHtml = data.city_hall_procedures.move_in_out_title
      ? `<h4 class="housing-detail-title">${data.city_hall_procedures.move_in_out_title}</h4>`
      : "";
    const descriptionHtml = paragraphs
      .map((p, idx) => {
        let content = highlightImportant(p);
        if (
          !warningInserted &&
          data.city_hall_procedures.warning &&
          /assurance santé|health insurance/i.test(p)
        ) {
          warningInserted = true;
          content += createWarningSpan(data.city_hall_procedures.warning, { leadingSpace: true });
        }
        if (!warningInserted && data.city_hall_procedures.warning && idx === paragraphs.length - 1) {
          warningInserted = true;
          content += createWarningSpan(data.city_hall_procedures.warning, { leadingSpace: true });
        }
        return `<p class="housing-description-text">${content}</p>`;
      })
      .join("");

    section0Content.innerHTML = `
      <div class="housing-description">${headerHtml}${descriptionHtml}</div>
      ${data.my_number_card ? `
      <div class="housing-detail">
        <h4 class="housing-detail-title">${data.my_number_card.title}</h4>
        <p class="housing-detail-text">${highlightImportant(data.my_number_card.description || "")}</p>
      </div>
      ` : ""}
    `;
  }

  const section1Image = byId("section-image-1");
  if (section1Image && data.bank_account?.img) {
    section1Image.src = data.bank_account.img;
    section1Image.alt = data.bank_account.title || "";
  }

  const section1Content = byId("section-content-1");
  if (section1Content && data.bank_account) {
    const highlightBank = (text) => highlightBankText(text);
    const renderBankDescription = (text) => {
      if (!text) return "";
      text = text
        .replace(/Il s’agit souvent d’un élément indispensable, voire obligatoire selon votre établissement\.\s*/g, "")
        .replace(/As you can see, a bank account is often essential, and in some cases required by your school\.\s*/g, "")
        .replace(/学校によっては、口座開設が必須となる場合もあります。\s*/g, "");
      const blocks = text.split(/\n\s*\n/).filter(Boolean);
      return blocks
        .map((block) => {
          const lines = block.split(/\n/).filter((line) => line.trim().length > 0);
          const listLines = lines.filter((line) => /^\s*-\s+/.test(line));
          const headerLines = lines.filter((line) => !/^\s*-\s+/.test(line));

          if (listLines.length > 0 && headerLines.length === 1 && listLines.length === lines.length - 1) {
            const header = headerLines[0];
            const items = listLines.map((line) => line.replace(/^\s*-\s+/, "").trim());
            return `
              <div class="pros-section bank-account-benefits">
                <h4>${highlightBank(header)}</h4>
                <ul>
                  ${items.map((item) => `<li>${highlightBank(item)}</li>`).join("")}
                </ul>
              </div>
            `;
          }

          return `<p class="housing-description-text">${highlightBank(block)}</p>`;
        })
        .join("");
    };
    section1Content.innerHTML = `
      <div class="housing-description">${renderBankDescription(data.bank_account.description || "")}</div>
      ${data.bank_account.where_to_open ? `
      <div class="housing-detail">
        <p class="housing-detail-text">${highlightBank(data.bank_account.where_to_open)}</p>
      </div>
      ` : ""}
    `;
  }

  const section2Image = byId("section-image-2");
  if (section2Image && data.residence_card?.img) {
    section2Image.src = data.residence_card.img;
    section2Image.alt = data.residence_card.title || "";
  }

  const section2Content = byId("section-content-2");
  if (section2Content && data.residence_card) {
    const renewalTitle = data.residence_card.title_renewal || "";
    const statusTitle = data.residence_card.title_status_change || "";
    const lang = getCurrentLang();
    const warningText = translations?.chapter2?.visa_warning?.[lang] || "";
    const warningSpan = createWarningSpan(warningText, { leadingSpace: true });
    const highlightResidence = (text) => highlightResidenceText(text, lang);
    const renderRenewalContent = (text) => {
      if (!text) return "";
      const blocks = text.split(/\n\s*\n/).filter(Boolean);
      let factorsInserted = false;
      const headerExpected = translations?.chapter2?.renewal_header?.[lang] || "";

      return blocks
        .map((block) => {
          const lines = block.split(/\n/).filter((line) => line.trim().length > 0);
          const listLines = lines.filter((line) => /^\s*-\s+/.test(line));
          const headerLines = lines.filter((line) => !/^\s*-\s+/.test(line));

          if (
            !factorsInserted &&
            listLines.length > 0 &&
            headerLines.length === 1 &&
            headerLines[0].trim() === headerExpected
          ) {
            factorsInserted = true;
            const header = headerLines[0].trim();
            const items = listLines.map((line) =>
              highlightResidence(line.replace(/^\s*-\s+/, "").trim())
            );
            return `
              <div
                class="pros-section bank-account-benefits"
                style="padding:0.7rem 1rem 0.45rem;width:fit-content;max-width:700px;display:inline-block;align-self:flex-start;height:auto;min-height:0;white-space:normal;margin:0 0 0.9rem 0;"
              >
                <h4 style="margin:0 0 0.45rem 0;font-weight:700;justify-content:flex-start;text-align:left;">${header}</h4>
                <ul>
                  ${items
                    .map(
                      (item) =>
                        `<li style="padding:0.32rem 0 0.32rem 1.6rem;text-align:left;">${item}</li>`
                    )
                    .join("")}
                </ul>
              </div>
            `;
          }

          return `<p class="housing-description-text">${highlightResidence(block)}</p>`;
        })
        .join("");
    };
    const insertWarningAfterSentence = (text, employerDocSentence) => {
      if (!text) return highlightResidence(text);
      const sentenceEndings = ["est une option.", "is an available option.", "ビザを利用できます。"];
      let targetStart = -1;
      let targetEnding = "";

      for (const ending of sentenceEndings) {
        const idx = text.indexOf(ending);
        if (idx !== -1 && (targetStart === -1 || idx < targetStart)) {
          targetStart = idx;
          targetEnding = ending;
        }
      }

      if (targetStart !== -1) {
        const sentenceEnd = targetStart + targetEnding.length;
        let sentenceStart = 0;
        for (let i = targetStart - 1; i >= 0; i--) {
          const char = text[i];
          if (char === "." || char === "!" || char === "?" || char === "。") {
            sentenceStart = i + 1;
            break;
          }
        }
        while (sentenceStart < targetStart && /\s/.test(text[sentenceStart])) {
          sentenceStart++;
        }
        const before = text.slice(0, sentenceStart);
        const sentence = text.slice(sentenceStart, sentenceEnd);
        const after = text.slice(sentenceEnd);
        return `${highlightResidence(before)}<span>${highlightResidence(sentence)}</span>${warningSpan}${highlightResidence(after)}`;
      }

      if (!employerDocSentence || !text.includes(employerDocSentence)) {
        return `${highlightResidence(text)}${warningSpan}`;
      }
      const parts = text.split(employerDocSentence);
      return `${highlightResidence(parts[0] + employerDocSentence)}${warningSpan}${highlightResidence(parts.slice(1).join(employerDocSentence))}`;
    };

    const employerDocSentence = translations?.chapter2?.status_change_employer_doc?.[lang] || "";

    section2Content.innerHTML = `
      <div class="housing-detail">
        <h4 class="housing-detail-title">${renewalTitle}</h4>
        <div class="housing-description">${renderRenewalContent(data.residence_card.description || "")}</div>
      </div>
      ${data.residence_card.status_change ? `
      <div class="housing-detail">
        <h4 class="housing-detail-title">${statusTitle}</h4>
        <p class="housing-detail-text">${insertWarningAfterSentence(
          data.residence_card.status_change || "",
          employerDocSentence
        )}</p>
      </div>
      ` : ""}
    `;

    const narratorPhrase = translations?.chapter2?.narrator_intro?.[lang];
    if (narratorPhrase) {
      const narratorRegex = buildRegexFromPhrases([narratorPhrase], "i");
      highlightInElement(section2Content, narratorRegex);
    }
  }
  });
}

function chapterNavigationLayout() {
  const chapterNum = getCurrentChapterNumber();
  const totalChapters = translations?.chapters?.length || 5;

  const setNavButton = (btn, isVisible, href) => {
    if (!btn) return;
    btn.style.visibility = isVisible ? "visible" : "hidden";
    if (isVisible && href) btn.href = withLangParam(href);
  };

  // Récupérer tous les boutons avec data-i18n-nav et appliquer les textes du JSON
  document.querySelectorAll("[data-i18n-nav]").forEach((btn) => {
    const key = btn.getAttribute("data-i18n-nav");
    const text = translations?.[key]?.[0];
    if (text) setText(btn, text);
  });

  // Boutons du haut
  const prevBtn = byId("prev-chapter-btn");
  const nextBtn = byId("next-chapter-btn");

  // Boutons du bas
  const prevBtnBottom = byId("prev-chapter-btn-bottom");
  const nextBtnBottom = byId("next-chapter-btn-bottom");

  // Mettre à jour la visibilité du bouton précédent
  const prevHref = `chapter${chapterNum - 1}.html`;
  [prevBtn, prevBtnBottom].forEach((btn) => {
    setNavButton(btn, chapterNum > 1, prevHref);
  });

  // Mettre à jour la visibilité du bouton suivant
  const nextHref = `chapter${chapterNum + 1}.html`;
  [nextBtn, nextBtnBottom].forEach((btn) => {
    setNavButton(btn, chapterNum < totalChapters, nextHref);
  });
}

/* =========================
   UI INTERACTIONS
========================= */
function toggleProsCons(button) {
  button.classList.toggle("active");
  const content = button.nextElementSibling;
  content.classList.toggle("active");
  const container = button.closest(".proscons-container");
  const target = container?.querySelector(".proscons-content") ?? content;
  if (target) {
    setTimeout(() => {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
  }
}

function toggleChapterMenu() {
  const dd = byId("chapterDropdown");
  const btn = byId("current-chapter-button");

  dd?.classList.toggle("show");
  if (btn) btn.setAttribute("aria-expanded", dd?.classList.contains("show"));
}

function renderChapterDropdown() {
  const dropdown = byId("chapterDropdown");
  if (!dropdown || !translations?.chapters) return;

  dropdown.innerHTML = translations.chapters
    .map(
      (ch, i) =>
        `<a href="${withLangParam(`chapter${i + 1}.html`)}" class="chapter-item">
          <span>${ch.number}</span> - <span>${ch.title}</span>
        </a>`
    )
    .join("");
}

/* =========================
   CAROUSEL
========================= */
const getCarouselElements = () => ({
  slides: document.querySelectorAll(".presentation-slide"),
  indicators: document.querySelectorAll(".presentation-indicators .indicator"),
});

const updateCarousel = () => {
  const { slides, indicators } = getCarouselElements();
  if (!slides.length) return;

  slides.forEach((s, i) =>
    s.classList.toggle("active", i === currentPresentationSlide)
  );
  indicators.forEach((ind, i) =>
    ind.classList.toggle("active", i === currentPresentationSlide)
  );
};

function startPresentationCarousel() {
  const { slides } = getCarouselElements();
  if (!slides.length) return;

  if (presentationInterval) clearInterval(presentationInterval);
  presentationInterval = setInterval(() => {
    currentPresentationSlide = (currentPresentationSlide + 1) % slides.length;
    updateCarousel();
  }, 4000);
}

function setPresentationSlide(index) {
  currentPresentationSlide = index;
  updateCarousel();
  startPresentationCarousel();
}

function changePresentationSlide(direction) {
  const { slides } = getCarouselElements();
  currentPresentationSlide =
    (currentPresentationSlide + direction + slides.length) % slides.length;
  updateCarousel();
  startPresentationCarousel();
}

/* =========================
   LINKS SCROLL
========================= */
function scrollLinks(direction) {
  byId("linksGrid")?.scrollBy({
    left: direction === "left" ? -150 : 150,
    behavior: "smooth",
  });
}

/* =========================
   FOOTER LOGO SCROLL
========================= */
function initFooterLogoScroll() {
  const footerLogoLink = document.querySelector(".footer-logo a");
  if (!footerLogoLink) return;

  footerLogoLink.addEventListener("click", (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

function injectChapterAds() {
  if (!isChapterPage()) return;
  if (!hasCookieConsent()) return;

  const container = document.querySelector(".container-chapter");
  const mainContent = container?.querySelector(".main-content-area");
  if (!container || !mainContent) return;

  if (!container.querySelector(".chapter-ad-vertical")) {
    const verticalAd = document.createElement("div");
    verticalAd.className = "chapter-ad-vertical";
    verticalAd.innerHTML = "<!-- Google AdSense Code Will Be Inserted Here -->";
    mainContent.insertAdjacentElement("afterend", verticalAd);
  }

  if (!document.querySelector(".chapter-ad-horizontal")) {
    const horizontalAd = document.createElement("div");
    horizontalAd.className = "chapter-ad-horizontal";
    horizontalAd.innerHTML = "<!-- Google AdSense Code Will Be Inserted Here -->";
    container.insertAdjacentElement("afterend", horizontalAd);
  }
}

/* =========================
   CLOSE DROPDOWNS
========================= */
document.addEventListener("click", (e) => {
  const closeDropdown = (selector, dropdownId, btnId) => {
    const container = document.querySelector(selector);
    const dropdown = byId(dropdownId);

    if (dropdown && container && !container.contains(e.target)) {
      dropdown.classList.remove("show");
      if (btnId) byId(btnId)?.setAttribute("aria-expanded", "false");
    }
  };

  closeDropdown(".language-selector", "langDropdown");
  closeDropdown(".chapter-title-center", "chapterDropdown", "current-chapter-button");
});

/* =========================
   INIT
========================= */
document.addEventListener("DOMContentLoaded", async () => {
  bindNoInlineHandlers();
  injectCookieBanner();
  injectChapterAds();

  const langFromQuery = new URLSearchParams(window.location.search).get("lang");
  const initialLanguage = ["ja", "en", "fr"].includes(langFromQuery) ? langFromQuery : "en";
  await loadLanguage(initialLanguage);
  initCookieConsentBanner();

  if (!isChapterPage()) {
    startPresentationCarousel();
  }

  initFooterLogoScroll();
});
