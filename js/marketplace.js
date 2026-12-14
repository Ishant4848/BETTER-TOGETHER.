(function () {
  "use strict";

  var S = window.SkillSwapStorage;
  var Core = window.SkillSwapCore;
  var DB = window.SkillSwapDB;
  var Nav = window.SkillSwapNav;

  var activeBookingOfferId = null;
  var isActionInFlight = false;

  var dom = {
    searchInput: document.getElementById("search-input"),
    mobileFiltersToggle: document.getElementById("mobile-filters-toggle"),
    filterCollapsible: document.getElementById("filter-collapsible"),
    categoryFilter: document.getElementById("category-filter"),
    difficultyFilter: document.getElementById("difficulty-filter"),
    sortSelect: document.getElementById("sort-select"),
    clearFiltersBtn: document.getElementById("clear-filters-btn"),
    marketplaceCount: document.getElementById("marketplace-count"),
    marketplaceGrid: document.getElementById("marketplace-grid"),
    bookingModal: document.getElementById("booking-modal"),
    bookingModalBody: document.getElementById("booking-modal-body"),
    bookingModalClose: document.getElementById("booking-modal-close"),
    bookingCancelBtn: document.getElementById("booking-cancel-btn"),
    bookingConfirmBtn: document.getElementById("booking-confirm-btn")
  };

  function populateCategories() {
    var currentCat = dom.categoryFilter.value || "all";
    dom.categoryFilter.innerHTML =
      '<option value="all">All Categories</option>' +
      S.CATEGORIES.map(function (c) {
        return '<option value="' + S.escapeHtml(c) + '">' + S.escapeHtml(c) + "</option>";
      }).join("");
    dom.categoryFilter.value = currentCat;
  }

  function renderMarketplace(state) {
    var appState = state || Nav.getState();
    var nowMs = Date.now();
    var items = Core.filterAndSortOffers(
      appState,
      {
        search: dom.searchInput.value,
        category: dom.categoryFilter.value,
        difficulty: dom.difficultyFilter.value,
        sort: dom.sortSelect.value
      },
      nowMs
    );

    dom.marketplaceCount.textContent = "Showing " + items.length + " of " + appState.offers.length + " offers";

    if (items.length === 0) {
      dom.marketplaceGrid.innerHTML =
        '<div class="empty-state">' +
        "<strong>No matching skill offers found</strong>" +
        "<p>Try adjusting your search term, category, or difficulty filter.</p>" +
        "</div>";
      return;
    }

    dom.marketplaceGrid.innerHTML = items
      .map(function (item) {
        var offer = item.offer;
        var availableCount = item.availableSlots.length;
        var isOwnOffer = offer.mentorId === appState.activeMemberId;
        var isFullyBooked = availableCount === 0;
        var ratingText =
          item.ratingStats.count > 0
            ? "★ " + item.ratingStats.average.toFixed(1) + " (" + item.ratingStats.count + ")"
            : "No ratings yet";
        var nextSlotText =
          availableCount > 0
            ? S.formatDateTime(item.availableSlots[0].startTimeMs)
            : "No upcoming slots";

        var statusLabel = isFullyBooked ? "Fully Booked" : isOwnOffer ? "Your Offer" : "Available";
        var statusClass = isFullyBooked ? "badge-danger" : isOwnOffer ? "badge-primary" : "badge-success";

        var btnDisabled = isOwnOffer || isFullyBooked;
        var btnLabel = isFullyBooked ? "Fully Booked" : isOwnOffer ? "Your Offer" : "Book Session";
        var btnClass = btnDisabled ? "btn btn-muted book-offer-btn" : "btn btn-primary book-offer-btn";

        return (
          '<article class="card session-row-card offer-card" data-offer-id="' + S.escapeHtml(offer.id) + '">' +
          '  <div class="session-card-left">' +
          '    <h3 class="offer-title">' + S.escapeHtml(offer.title) + "</h3>" +
          '    <p class="offer-mentor">Mentor: <strong>' + S.escapeHtml(item.mentorName) + "</strong> · " + S.escapeHtml(ratingText) + "</p>" +
          '    <div class="badge-group">' +
          '      <span class="badge">' + S.escapeHtml(offer.category) + "</span>" +
          '      <span class="badge">' + S.escapeHtml(offer.difficulty) + "</span>" +
          "    </div>" +
          "  </div>" +
          '  <div class="session-card-middle">' +
          '    <div class="meta-pair"><span>Next Slot</span><strong>' + S.escapeHtml(nextSlotText) + " (" + availableCount + " open)</strong></div>" +
          '    <div class="meta-pair"><span>Duration</span><strong>' + offer.duration + " min</strong></div>" +
          '    <div class="meta-pair"><span>Cost</span><strong>' + offer.creditCost + " credit" + (offer.creditCost === 1 ? "" : "s") + "</strong></div>" +
          '    <div class="meta-pair"><span>Status</span><span class="badge ' + statusClass + '">' + S.escapeHtml(statusLabel) + "</span></div>" +
          "  </div>" +
          '  <div class="session-card-right">' +
          '    <button type="button" class="' + btnClass + '" data-offer-id="' +
          S.escapeHtml(offer.id) +
          '"' +
          (btnDisabled ? " disabled" : "") +
          ">" +
          S.escapeHtml(btnLabel) +
          "</button>" +
          "  </div>" +
          "</article>"
        );
      })
      .join("");
  }

  function openBookingModal(offerId) {
    var appState = Nav.getState();
    var nowMs = Date.now();
    var offer = S.findOffer(appState, offerId);
    if (!offer) return;
    var mentor = S.findMember(appState, offer.mentorId);
    var availableSlots = S.getAvailableSlots(appState, offer, nowMs);
    var balance = S.calculateBalance(appState, appState.activeMemberId);

    activeBookingOfferId = offer.id;
    dom.bookingConfirmBtn.disabled = availableSlots.length === 0;

    if (availableSlots.length === 0) {
      dom.bookingModalBody.innerHTML =
        "<p><strong>" + S.escapeHtml(offer.title) + "</strong> is currently Fully Booked.</p>";
    } else {
      var slotsHtml = availableSlots
        .map(function (slot, index) {
          var endMs = slot.startTimeMs + offer.duration * S.MINUTE_MS;
          return (
            '<label class="slot-choice">' +
            '  <input type="radio" name="booking-slot-choice" value="' +
            S.escapeHtml(slot.id) +
            '"' +
            (index === 0 ? " checked" : "") +
            ">" +
            "  <span><strong>" +
            S.escapeHtml(S.formatDateTime(slot.startTimeMs)) +
            "</strong> – " +
            S.escapeHtml(S.formatTimeOnly(endMs)) +
            " (" + offer.duration + " min)</span>" +
            "</label>"
          );
        })
        .join("");

      var afterBalance = balance - offer.creditCost;
      dom.bookingModalBody.innerHTML =
        "<p><strong>" + S.escapeHtml(offer.title) + "</strong> with " + S.escapeHtml(mentor ? mentor.name : "") + "</p>" +
        '<p class="helper-muted">Select an available time slot below:</p>' +
        '<div class="slot-choice-list">' + slotsHtml + "</div>" +
        '<div class="booking-summary-box">' +
        "  <div>Session Cost: <strong>" + offer.creditCost + " credit(s)</strong></div>" +
        "  <div>Your Current Balance: <strong>" + balance + " credit(s)</strong></div>" +
        "  <div>Balance After Booking: <strong>" + afterBalance + " credit(s)</strong></div>" +
        "</div>";
    }

    dom.bookingModal.classList.remove("hidden");
  }

  function closeBookingModal() {
    activeBookingOfferId = null;
    if (dom.bookingModal) {
      dom.bookingModal.classList.add("hidden");
    }
  }

  Nav.init({
    activePage: "marketplace",
    onMemberChange: function () {
      closeBookingModal();
    },
    onReset: function () {
      closeBookingModal();
      populateCategories();
    },
    onRender: function (state) {
      renderMarketplace(state);
    }
  });

  populateCategories();
  renderMarketplace(Nav.getState());

  if (dom.mobileFiltersToggle && dom.filterCollapsible) {
    dom.mobileFiltersToggle.addEventListener("click", function () {
      var willOpen = !dom.filterCollapsible.classList.contains("is-open");
      dom.filterCollapsible.classList.toggle("is-open", willOpen);
      dom.mobileFiltersToggle.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });
  }

  dom.searchInput.addEventListener("input", function () { renderMarketplace(); });
  dom.searchInput.addEventListener("search", function () { renderMarketplace(); });
  dom.categoryFilter.addEventListener("change", function () { renderMarketplace(); });
  dom.difficultyFilter.addEventListener("change", function () { renderMarketplace(); });
  dom.sortSelect.addEventListener("change", function () { renderMarketplace(); });
  dom.clearFiltersBtn.addEventListener("click", function () {
    dom.searchInput.value = "";
    dom.categoryFilter.value = "all";
    dom.difficultyFilter.value = "all";
    dom.sortSelect.value = "default";
    renderMarketplace();
  });

  dom.marketplaceGrid.addEventListener("click", function (e) {
    var btn = e.target.closest(".book-offer-btn");
    if (!btn || btn.disabled) return;
    openBookingModal(btn.getAttribute("data-offer-id"));
  });

  dom.bookingModalClose.addEventListener("click", closeBookingModal);
  dom.bookingCancelBtn.addEventListener("click", closeBookingModal);
  dom.bookingConfirmBtn.addEventListener("click", function () {
    if (isActionInFlight || !activeBookingOfferId) return;
    var selected = dom.bookingModalBody.querySelector('input[name="booking-slot-choice"]:checked');
    if (!selected) {
      Nav.showFeedback("Please select an available time slot.", false);
      return;
    }

    isActionInFlight = true;
    dom.bookingConfirmBtn.disabled = true;
    var appState = Nav.getState();
    DB.bookSession(appState, {
      learnerId: appState.activeMemberId,
      offerId: activeBookingOfferId,
      slotId: selected.value
    })
      .then(function (res) {
        if (res && res.state) {
          Nav.setState(res.state);
        }
        closeBookingModal();
        Nav.showFeedback(res && res.ok ? res.message : (res && res.error) || "Booking failed.", !!(res && res.ok));
        Nav.renderHeader();
        renderMarketplace(Nav.getState());
      })
      .finally(function () {
        isActionInFlight = false;
        dom.bookingConfirmBtn.disabled = false;
      });
  });

  dom.bookingModal.addEventListener("click", function (e) {
    if (e.target === dom.bookingModal) closeBookingModal();
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && dom.bookingModal && !dom.bookingModal.classList.contains("hidden")) {
      closeBookingModal();
    }
  });
})();
