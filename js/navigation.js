(function (root) {
  "use strict";

  var S = root.SkillSwapStorage;
  var DB = root.SkillSwapDB;

  var NAV_ITEMS = [
    { key: "marketplace", label: "Marketplace", href: "index.html" },
    { key: "wallet", label: "Wallet", href: "wallet.html" },
    { key: "sessions", label: "My Sessions", href: "sessions.html" },
    { key: "mentor", label: "Mentor Desk", href: "mentor.html" }
  ];

  var sharedState = S.loadState();
  var pendingConfirmAction = null;
  var pageRenderCallback = null;
  var pageResetCallback = null;
  var pageMemberChangeCallback = null;

  var navDom = {
    header: null,
    footer: null,
    memberSelect: null,
    headerBalance: null,
    resetDemoBtn: null,
    mobileNavToggle: null,
    primaryNavList: null,
    feedbackBanner: null,
    feedbackMessage: null,
    feedbackClose: null,
    confirmModal: null,
    confirmModalTitle: null,
    confirmModalBody: null,
    confirmModalClose: null,
    confirmNoBtn: null,
    confirmYesBtn: null
  };

  function renderSharedHeader(activePage) {
    var headerEl = document.getElementById("site-header");
    if (!headerEl) return;

    var activeLabel = "Marketplace";
    var navLinksHtml = NAV_ITEMS.map(function (item) {
      var isActive = item.key === activePage;
      if (isActive) activeLabel = item.label;
      return (
        '<a href="' +
        item.href +
        '" class="nav-tab' +
        (isActive ? " is-active" : "") +
        '" data-page="' +
        item.key +
        '"' +
        (isActive ? ' aria-current="page"' : "") +
        ">" +
        item.label +
        "</a>"
      );
    }).join("");

    headerEl.innerHTML =
      '<div class="container navbar">' +
      '  <a href="index.html" class="navbar-brand" aria-label="BETTER TOGETHER. Home">' +
      '    <span class="brand-logo" aria-hidden="true">' +
      '      <svg viewBox="0 0 32 32" width="28" height="28" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '        <rect x="0.5" y="0.5" width="31" height="31" rx="9" fill="#4A6958" stroke="rgba(242,244,240,0.22)"/>' +
      '        <circle cx="13" cy="16" r="5.5" stroke="#F2F4F0" stroke-width="2"/>' +
      '        <circle cx="19" cy="16" r="5.5" stroke="#A5C9B4" stroke-width="2"/>' +
      '        <circle cx="16" cy="16" r="1.6" fill="#F2F4F0"/>' +
      "      </svg>" +
      "    </span>" +
      '    <span class="brand-title">BETTER TOGETHER<span class="brand-period">.</span></span>' +
      "  </a>" +
      '  <nav class="navbar-nav" aria-label="Primary navigation">' +
      '    <div id="primary-nav-list" class="nav-inner">' +
      navLinksHtml +
      "    </div>" +
      "  </nav>" +
      '  <div class="navbar-controls">' +
      '    <div class="member-switcher">' +
      '      <label for="active-member-select" class="sr-only">Active Member</label>' +
      '      <select id="active-member-select" class="select-input select-compact" aria-label="Switch active demo member"></select>' +
      "    </div>" +
      '    <strong id="header-balance-value" class="balance-pill" aria-live="polite">10 credits</strong>' +
      '    <button type="button" id="reset-demo-btn" class="btn-link btn-link-muted" title="Restore original demo data">Reset</button>' +
      "  </div>" +
      '  <div class="navbar-meta">' +
      '    <span class="roll-badge" id="roll-number-badge">Roll No: 2601040048</span>' +
      '    <button type="button" id="mobile-nav-toggle" class="mobile-menu-btn" aria-expanded="false" aria-controls="primary-nav-list" aria-label="Toggle navigation menu">' +
      '      <span class="hamburger-icon" aria-hidden="true">☰</span>' +
      "    </button>" +
      "  </div>" +
      "</div>" +
      '<div class="mobile-section-strip container">' +
      '  <span class="mobile-current-label">Page: <strong id="mobile-active-section-label">' +
      S.escapeHtml(activeLabel) +
      "</strong></span>" +
      "</div>";
  }

  function renderSharedFooter(isDbConnected) {
    var footerEl = document.getElementById("site-footer");
    if (!footerEl) return;
    var modeLabel = isDbConnected ? "SQLite Database" : "Local Browser Persistence";
    footerEl.innerHTML =
      '<div class="container footer-inner">' +
      "  <span>BETTER TOGETHER. — Peer Skill Exchange (" + modeLabel + ")</span>" +
      "  <span>Roll No: 2601040048</span>" +
      "</div>";
  }

  function renderConfirmModalRoot() {
    var rootEl = document.getElementById("confirm-modal-root");
    if (!rootEl) return;
    rootEl.innerHTML =
      '<div id="confirm-modal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title">' +
      '  <div class="modal-card modal-card-sm">' +
      '    <div class="modal-header">' +
      '      <h3 id="confirm-modal-title">Confirm Action</h3>' +
      '      <button type="button" id="confirm-modal-close" class="modal-close" aria-label="Close confirmation dialog">&times;</button>' +
      "    </div>" +
      '    <div id="confirm-modal-body" class="modal-body"></div>' +
      '    <div class="modal-footer">' +
      '      <button type="button" id="confirm-no-btn" class="btn btn-outline">Keep</button>' +
      '      <button type="button" id="confirm-yes-btn" class="btn btn-danger">Confirm</button>' +
      "    </div>" +
      "  </div>" +
      "</div>";
  }

  function populateMemberSelector() {
    if (!navDom.memberSelect) return;
    navDom.memberSelect.innerHTML = sharedState.members
      .map(function (m) {
        return '<option value="' + S.escapeHtml(m.id) + '">' + S.escapeHtml(m.name) + " (" + S.escapeHtml(m.major) + ")</option>";
      })
      .join("");
    navDom.memberSelect.value = sharedState.activeMemberId;
  }

  function renderHeader() {
    if (navDom.memberSelect) {
      navDom.memberSelect.value = sharedState.activeMemberId;
    }
    if (navDom.headerBalance) {
      var balance = S.calculateBalance(sharedState, sharedState.activeMemberId);
      navDom.headerBalance.textContent = balance + " credit" + (balance === 1 ? "" : "s");
    }
  }

  function setMobileNavOpen(isOpen) {
    if (!navDom.primaryNavList || !navDom.mobileNavToggle) return;
    navDom.primaryNavList.classList.toggle("is-open", isOpen);
    navDom.mobileNavToggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
  }

  function showFeedback(message, isSuccess) {
    if (!navDom.feedbackBanner || !navDom.feedbackMessage) return;
    navDom.feedbackMessage.textContent = message;
    navDom.feedbackBanner.classList.remove("hidden", "is-success", "is-error");
    navDom.feedbackBanner.classList.add(isSuccess ? "is-success" : "is-error");
    navDom.feedbackBanner.setAttribute("role", isSuccess ? "status" : "alert");
  }

  function hideFeedback() {
    if (!navDom.feedbackBanner) return;
    navDom.feedbackBanner.classList.add("hidden");
  }

  function openConfirmModal(options) {
    if (!navDom.confirmModal) return;
    navDom.confirmModalTitle.textContent = options.title;
    navDom.confirmModalBody.innerHTML = options.bodyHtml;
    navDom.confirmYesBtn.textContent = options.confirmLabel || "Confirm";
    navDom.confirmNoBtn.textContent = options.cancelLabel || "Keep";
    pendingConfirmAction = options.onConfirm;
    navDom.confirmModal.classList.remove("hidden");
  }

  function closeConfirmModal() {
    pendingConfirmAction = null;
    if (navDom.confirmModal) {
      navDom.confirmModal.classList.add("hidden");
    }
  }

  function setState(nextState) {
    if (!nextState) return sharedState;
    sharedState = nextState;
    populateMemberSelector();
    renderHeader();
    return sharedState;
  }

  function reloadFromStorage() {
    sharedState = S.loadState();
    populateMemberSelector();
    renderHeader();
    return sharedState;
  }

  function syncWithDatabase() {
    if (!DB || typeof DB.fetchState !== "function") {
      return Promise.resolve(sharedState);
    }
    return DB.fetchState().then(function (res) {
      renderSharedFooter(res.connected);
      if (res && res.state) {
        setState(res.state);
        if (pageRenderCallback) pageRenderCallback(sharedState);
      }
      return sharedState;
    });
  }

  function initNavigation(options) {
    var activePage = (options && options.activePage) || document.body.getAttribute("data-page") || "marketplace";
    pageRenderCallback = options && typeof options.onRender === "function" ? options.onRender : null;
    pageResetCallback = options && typeof options.onReset === "function" ? options.onReset : null;
    pageMemberChangeCallback = options && typeof options.onMemberChange === "function" ? options.onMemberChange : null;

    renderSharedHeader(activePage);
    renderSharedFooter();
    renderConfirmModalRoot();

    navDom.memberSelect = document.getElementById("active-member-select");
    navDom.headerBalance = document.getElementById("header-balance-value");
    navDom.resetDemoBtn = document.getElementById("reset-demo-btn");
    navDom.mobileNavToggle = document.getElementById("mobile-nav-toggle");
    navDom.primaryNavList = document.getElementById("primary-nav-list");
    navDom.feedbackBanner = document.getElementById("feedback-banner");
    navDom.feedbackMessage = document.getElementById("feedback-message");
    navDom.feedbackClose = document.getElementById("feedback-close");
    navDom.confirmModal = document.getElementById("confirm-modal");
    navDom.confirmModalTitle = document.getElementById("confirm-modal-title");
    navDom.confirmModalBody = document.getElementById("confirm-modal-body");
    navDom.confirmModalClose = document.getElementById("confirm-modal-close");
    navDom.confirmNoBtn = document.getElementById("confirm-no-btn");
    navDom.confirmYesBtn = document.getElementById("confirm-yes-btn");

    populateMemberSelector();
    renderHeader();

    if (navDom.memberSelect) {
      navDom.memberSelect.addEventListener("change", function () {
        var nextMemberId = navDom.memberSelect.value;
        var prevMemberId = sharedState.activeMemberId;
        closeConfirmModal();
        hideFeedback();
        if (DB && typeof DB.setActiveMember === "function") {
          DB.setActiveMember(sharedState, nextMemberId).then(function (res) {
            if (res && res.ok && res.state) {
              setState(res.state);
            } else {
              sharedState.activeMemberId = prevMemberId;
              renderHeader();
              showFeedback((res && res.error) || "Could not switch member.", false);
              return;
            }
            if (pageMemberChangeCallback) pageMemberChangeCallback(sharedState);
            if (pageRenderCallback) pageRenderCallback(sharedState);
          });
        } else {
          sharedState.activeMemberId = nextMemberId;
          S.saveState(sharedState);
          renderHeader();
          if (pageMemberChangeCallback) pageMemberChangeCallback(sharedState);
          if (pageRenderCallback) pageRenderCallback(sharedState);
        }
      });
    }

    if (navDom.mobileNavToggle && navDom.primaryNavList) {
      navDom.mobileNavToggle.addEventListener("click", function () {
        var willOpen = !navDom.primaryNavList.classList.contains("is-open");
        setMobileNavOpen(willOpen);
      });
    }

    if (navDom.feedbackClose) {
      navDom.feedbackClose.addEventListener("click", hideFeedback);
    }

    if (navDom.resetDemoBtn) {
      navDom.resetDemoBtn.addEventListener("click", function () {
        openConfirmModal({
          title: "Reset Demo Data?",
          bodyHtml:
            "<p>This will erase your current bookings, offers, ratings, and ledger history and restore the original 5 demo members and 15 offers.</p>",
          confirmLabel: "Reset Demo",
          cancelLabel: "Cancel",
          onConfirm: function () {
            var finishReset = function (res) {
              if (!res || !res.ok) {
                showFeedback((res && res.error) || "Failed to reset demo data.", false);
                return;
              }
              setState(res.state);
              showFeedback(res.message || "Demo data has been reset to its original state.", true);
              if (pageResetCallback) pageResetCallback(sharedState);
              if (pageRenderCallback) pageRenderCallback(sharedState);
            };
            if (DB && typeof DB.resetDemo === "function") {
              DB.resetDemo().then(finishReset);
            } else {
              finishReset({ ok: true, state: S.resetDemo() });
            }
          }
        });
      });
    }

    if (navDom.confirmModalClose) navDom.confirmModalClose.addEventListener("click", closeConfirmModal);
    if (navDom.confirmNoBtn) navDom.confirmNoBtn.addEventListener("click", closeConfirmModal);
    if (navDom.confirmYesBtn) {
      navDom.confirmYesBtn.addEventListener("click", function () {
        var fn = pendingConfirmAction;
        closeConfirmModal();
        if (typeof fn === "function") fn();
      });
    }
    if (navDom.confirmModal) {
      navDom.confirmModal.addEventListener("click", function (e) {
        if (e.target === navDom.confirmModal) closeConfirmModal();
      });
    }

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (navDom.confirmModal && !navDom.confirmModal.classList.contains("hidden")) {
          closeConfirmModal();
        }
        if (navDom.primaryNavList && navDom.primaryNavList.classList.contains("is-open")) {
          setMobileNavOpen(false);
        }
      }
    });

    // Keep state synchronized on browser Back/Forward (bfcache) and cross-tab storage updates
    window.addEventListener("pageshow", function () {
      if (DB && typeof DB.fetchState === "function") {
        syncWithDatabase();
      } else {
        reloadFromStorage();
        if (pageRenderCallback) pageRenderCallback(sharedState);
      }
    });

    window.addEventListener("storage", function (e) {
      if (!e.key || e.key === S.STORAGE_KEY) {
        reloadFromStorage();
        if (pageRenderCallback) pageRenderCallback(sharedState);
      }
    });

    // Hydrate authoritative state from SQLite API when available
    syncWithDatabase();

    return {
      getState: function () { return sharedState; },
      setState: setState,
      reload: reloadFromStorage,
      renderHeader: renderHeader,
      showFeedback: showFeedback,
      hideFeedback: hideFeedback,
      openConfirmModal: openConfirmModal,
      closeConfirmModal: closeConfirmModal
    };
  }

  root.SkillSwapNav = {
    init: initNavigation,
    getState: function () { return sharedState; },
    setState: setState,
    reload: reloadFromStorage,
    renderHeader: renderHeader,
    showFeedback: showFeedback,
    hideFeedback: hideFeedback,
    openConfirmModal: openConfirmModal,
    closeConfirmModal: closeConfirmModal
  };
})(typeof window !== "undefined" ? window : globalThis);
