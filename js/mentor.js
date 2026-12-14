(function () {
  "use strict";

  var S = window.SkillSwapStorage;
  var DB = window.SkillSwapDB;
  var Nav = window.SkillSwapNav;

  var isActionInFlight = false;

  var dom = {
    mentorSummaryNote: document.getElementById("mentor-summary-note"),
    mentorBookingsContainer: document.getElementById("mentor-bookings-container"),
    mentorOffersCount: document.getElementById("mentor-offers-count"),
    mentorOffersList: document.getElementById("mentor-offers-list"),
    createOfferForm: document.getElementById("create-offer-form"),
    offerTitleInput: document.getElementById("offer-title"),
    offerCategoryInput: document.getElementById("offer-category"),
    offerDifficultyInput: document.getElementById("offer-difficulty"),
    offerDurationInput: document.getElementById("offer-duration"),
    offerCostInput: document.getElementById("offer-cost"),
    offerSlotsInputs: document.getElementById("offer-slots-inputs"),
    addSlotBtn: document.getElementById("add-slot-btn"),
    createOfferError: document.getElementById("create-offer-error")
  };

  function clearOfferError() {
    dom.createOfferError.classList.add("hidden");
    dom.createOfferError.textContent = "";
  }

  function addOfferSlotRow(defaultMs) {
    var row = document.createElement("div");
    row.className = "slot-input-row";
    var input = document.createElement("input");
    input.type = "datetime-local";
    input.className = "text-input offer-slot-input";
    input.required = true;
    input.setAttribute("aria-label", "Future session date and time");
    if (typeof defaultMs === "number") {
      input.value = S.toDatetimeLocalValue(defaultMs);
    }

    var removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "btn-link btn-link-danger remove-slot-btn";
    removeBtn.textContent = "Remove";

    row.appendChild(input);
    row.appendChild(removeBtn);
    dom.offerSlotsInputs.appendChild(row);
    updateSlotRemoveButtons();
  }

  function updateSlotRemoveButtons() {
    var buttons = dom.offerSlotsInputs.querySelectorAll(".remove-slot-btn");
    var disableRemove = buttons.length <= 1;
    buttons.forEach(function (btn) {
      btn.disabled = disableRemove;
    });
  }

  function resetCreateOfferSlotRows() {
    dom.offerSlotsInputs.innerHTML = "";
    addOfferSlotRow(Date.now() + 3 * S.HOUR_MS);
  }

  function renderMentorDesk(state) {
    var appState = state || Nav.getState();
    var nowMs = Date.now();
    var mentor = S.findMember(appState, appState.activeMemberId);
    var myOffers = appState.offers.filter(function (o) {
      return o.mentorId === appState.activeMemberId;
    });
    var myOfferIds = {};
    myOffers.forEach(function (o) { myOfferIds[o.id] = true; });

    var mentorBookings = appState.bookings
      .filter(function (b) { return b.mentorId === appState.activeMemberId && myOfferIds[b.offerId]; })
      .slice()
      .sort(function (a, b) { return a.startTimeMs - b.startTimeMs; });

    var completedCount = mentorBookings.filter(function (b) { return b.status === "Completed"; }).length;
    var upcomingCount = mentorBookings.filter(function (b) { return b.status === "Booked"; }).length;
    if (dom.mentorSummaryNote) {
      dom.mentorSummaryNote.textContent =
        (mentor ? mentor.name : "") +
        " · " +
        myOffers.length +
        " offer(s) · " +
        upcomingCount +
        " upcoming · " +
        completedCount +
        " completed";
    }

    if (mentorBookings.length === 0) {
      dom.mentorBookingsContainer.innerHTML =
        '<div class="empty-state">' +
        "<strong>No bookings on your offers yet</strong>" +
        "<p>When other students book your skills, they will appear here in chronological order.</p>" +
        "</div>";
    } else {
      var rows = mentorBookings
        .map(function (b) {
          var learner = S.findMember(appState, b.learnerId);
          var canComplete = b.status === "Booked" && b.startTimeMs <= nowMs;
          var actionCell = "";
          if (b.status === "Booked") {
            if (canComplete) {
              actionCell =
                '<button type="button" class="btn btn-primary btn-sm complete-session-btn" data-booking-id="' +
                S.escapeHtml(b.id) +
                '">Mark Completed</button>';
            } else {
              actionCell =
                '<span class="helper-muted awaiting-start-label" data-booking-id="' +
                S.escapeHtml(b.id) +
                '" title="Completion unlocks at scheduled start time">Awaiting Start</span>';
            }
          } else if (b.status === "Completed") {
            actionCell = '<span class="badge badge-success">Earned +' + b.creditCost + " cr</span>";
          } else {
            actionCell = '<span class="helper-muted">Cancelled</span>';
          }

          return (
            "<tr>" +
            '  <td data-label="Booking ID"><span class="booking-id-tag">' + S.escapeHtml(b.id) + "</span></td>" +
            '  <td data-label="Skill">' + S.escapeHtml(b.skillTitle) + "</td>" +
            '  <td data-label="Learner">' + S.escapeHtml(learner ? learner.name : "") + "</td>" +
            '  <td data-label="Date & Time">' + S.escapeHtml(S.formatDateTime(b.startTimeMs)) + "</td>" +
            '  <td data-label="Credits">' + b.creditCost + " cr</td>" +
            '  <td data-label="Status"><span class="badge ' + S.statusBadgeClass(b.status) + '">' + S.escapeHtml(b.status) + "</span></td>" +
            '  <td data-label="Action">' + actionCell + "</td>" +
            "</tr>"
          );
        })
        .join("");

      dom.mentorBookingsContainer.innerHTML =
        '<div class="table-scroll">' +
        '  <table class="data-table responsive-table">' +
        "    <thead>" +
        "      <tr>" +
        "        <th>Booking ID</th>" +
        "        <th>Skill</th>" +
        "        <th>Learner</th>" +
        "        <th>Date &amp; Time</th>" +
        "        <th>Credits</th>" +
        "        <th>Status</th>" +
        "        <th>Action</th>" +
        "      </tr>" +
        "    </thead>" +
        "    <tbody>" + rows + "</tbody>" +
        "  </table>" +
        "</div>";
    }

    dom.mentorOffersCount.textContent = myOffers.length + " offer(s)";
    if (myOffers.length === 0) {
      dom.mentorOffersList.innerHTML =
        '<div class="empty-state">' +
        "<strong>No offers published yet</strong>" +
        "<p>Create your first offer using the form.</p>" +
        "</div>";
    } else {
      dom.mentorOffersList.innerHTML = myOffers
        .map(function (offer) {
          var avail = S.getAvailableSlots(appState, offer, nowMs);
          var ratingStats = S.getOfferRatingStats(appState, offer.id);
          var ratingLabel =
            ratingStats.count > 0 ? "★ " + ratingStats.average.toFixed(1) + " (" + ratingStats.count + ")" : "Unrated";

          var futureSlots = offer.slots
            .filter(function (s) { return s.startTimeMs > nowMs; })
            .slice()
            .sort(function (a, b) { return a.startTimeMs - b.startTimeMs; });

          var chips =
            futureSlots.length > 0
              ? futureSlots
                  .map(function (s) {
                    return (
                      '<span class="slot-chip ' +
                      (s.bookedByBookingId ? "is-booked" : "") +
                      '">' +
                      S.escapeHtml(S.formatDateTime(s.startTimeMs)) +
                      (s.bookedByBookingId ? " (Booked)" : "") +
                      "</span>"
                    );
                  })
                  .join("")
              : '<span class="helper-muted">No upcoming slots</span>';

          return (
            '<div class="mentor-offer-item">' +
            '  <div class="mentor-offer-head">' +
            "    <strong>" + S.escapeHtml(offer.title) + "</strong>" +
            '    <span class="badge">' + offer.creditCost + " cr · " + offer.duration + " min</span>" +
            "  </div>" +
            '  <div class="helper-muted">' +
            S.escapeHtml(offer.category) + " · " + S.escapeHtml(offer.difficulty) + " · " + S.escapeHtml(ratingLabel) + " · " + avail.length + " slot(s) open" +
            "  </div>" +
            '  <div class="slot-chip-list">' + chips + "</div>" +
            "</div>"
          );
        })
        .join("");
    }
  }

  Nav.init({
    activePage: "mentor",
    onMemberChange: function () {
      clearOfferError();
    },
    onReset: function () {
      clearOfferError();
      resetCreateOfferSlotRows();
    },
    onRender: function (state) {
      renderMentorDesk(state);
    }
  });

  resetCreateOfferSlotRows();
  renderMentorDesk(Nav.getState());

  dom.mentorBookingsContainer.addEventListener("click", function (e) {
    var btn = e.target.closest(".complete-session-btn");
    if (!btn || btn.disabled || isActionInFlight) return;

    isActionInFlight = true;
    btn.disabled = true;
    var appState = Nav.getState();
    DB.completeSession(appState, {
      mentorId: appState.activeMemberId,
      bookingId: btn.getAttribute("data-booking-id")
    })
      .then(function (res) {
        if (res && res.state) {
          Nav.setState(res.state);
        }
        Nav.showFeedback(res && res.ok ? res.message : (res && res.error) || "Completion failed.", !!(res && res.ok));
        Nav.renderHeader();
        renderMentorDesk(Nav.getState());
      })
      .finally(function () {
        isActionInFlight = false;
        btn.disabled = false;
      });
  });

  dom.addSlotBtn.addEventListener("click", function () {
    var count = dom.offerSlotsInputs.querySelectorAll(".offer-slot-input").length;
    addOfferSlotRow(Date.now() + (24 + count) * S.HOUR_MS);
  });

  dom.offerSlotsInputs.addEventListener("click", function (e) {
    var btn = e.target.closest(".remove-slot-btn");
    if (!btn || btn.disabled) return;
    btn.parentElement.remove();
    updateSlotRemoveButtons();
  });

  dom.createOfferForm.addEventListener("submit", function (e) {
    e.preventDefault();
    if (isActionInFlight) return;

    clearOfferError();

    var slotInputs = dom.offerSlotsInputs.querySelectorAll(".offer-slot-input");
    var slotDateTimes = [];
    slotInputs.forEach(function (inp) {
      slotDateTimes.push(inp.value);
    });

    isActionInFlight = true;
    var appState = Nav.getState();
    DB.createOffer(appState, {
      mentorId: appState.activeMemberId,
      title: dom.offerTitleInput.value,
      category: dom.offerCategoryInput.value,
      difficulty: dom.offerDifficultyInput.value,
      duration: dom.offerDurationInput.value,
      creditCost: dom.offerCostInput.value,
      slotDateTimes: slotDateTimes
    })
      .then(function (res) {
        if (!res || !res.ok) {
          var errMsg = (res && res.error) || "Could not publish offer.";
          dom.createOfferError.textContent = errMsg;
          dom.createOfferError.classList.remove("hidden");
          Nav.showFeedback(errMsg, false);
          return;
        }

        if (res.state) {
          Nav.setState(res.state);
        }
        dom.createOfferForm.reset();
        dom.offerDurationInput.value = "60";
        dom.offerCostInput.value = "2";
        resetCreateOfferSlotRows();
        Nav.showFeedback(res.message, true);
        Nav.renderHeader();
        renderMentorDesk(Nav.getState());
      })
      .finally(function () {
        isActionInFlight = false;
      });
  });

  // Unlock eligible Booked sessions in real time without touching Create Offer form inputs
  setInterval(function () {
    var appState = Nav.getState();
    var nowMs = Date.now();
    var awaitingEls = dom.mentorBookingsContainer.querySelectorAll(".awaiting-start-label");
    var needsRefresh = false;
    awaitingEls.forEach(function (el) {
      var booking = S.findBooking(appState, el.getAttribute("data-booking-id"));
      if (booking && booking.status === "Booked" && booking.startTimeMs <= nowMs) {
        needsRefresh = true;
      }
    });
    if (needsRefresh) {
      renderMentorDesk(appState);
    }
  }, 5000);
})();
