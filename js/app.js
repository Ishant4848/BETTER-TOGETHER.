(function (root) {
  "use strict";

  var S = root.SkillSwapStorage;
  if (!S && typeof require === "function") {
    S = require("./storage.js");
  }

  function bookSession(state, params, nowMs, storage) {
    var currentNow = typeof nowMs === "number" ? nowMs : Date.now();
    var learnerId = params && params.learnerId;
    var offerId = params && params.offerId;
    var slotId = params && params.slotId;

    var learner = S.findMember(state, learnerId);
    if (!learner) {
      return { ok: false, error: "Selected learner account does not exist." };
    }

    var offer = S.findOffer(state, offerId);
    if (!offer) {
      return { ok: false, error: "Selected skill offer could not be found." };
    }

    if (offer.mentorId === learnerId) {
      return { ok: false, error: "You cannot book your own skill offer." };
    }

    var slot = offer.slots.find(function (s) { return s.id === slotId; });
    if (!slot) {
      return { ok: false, error: "Please select a valid time slot." };
    }

    var activeBookingForSlot = state.bookings.some(function (b) {
      return b.slotId === slot.id && b.status === "Booked";
    });
    if (slot.bookedByBookingId || activeBookingForSlot) {
      return { ok: false, error: "This time slot has already been booked." };
    }

    if (slot.startTimeMs <= currentNow) {
      return { ok: false, error: "This time slot is in the past and cannot be booked." };
    }

    var activeBookings = S.getActiveBookingsForLearner(state, learnerId);
    if (activeBookings.length >= S.MAX_ACTIVE_BOOKINGS) {
      return {
        ok: false,
        error: "Booking limit reached: you already have " + S.MAX_ACTIVE_BOOKINGS + " active Booked sessions."
      };
    }

    var overlap = S.findOverlappingBooking(state, learnerId, slot.startTimeMs, offer.duration);
    if (overlap) {
      return {
        ok: false,
        error: "Time conflict: this slot overlaps with your booked session \"" + overlap.skillTitle + "\" (" + overlap.id + ")."
      };
    }

    var balance = S.calculateBalance(state, learnerId);
    if (balance < offer.creditCost) {
      return {
        ok: false,
        error: "Insufficient credits: this session costs " + offer.creditCost + " credit(s), but your balance is " + balance + "."
      };
    }

    var bookingId = S.nextId(state, "BK");
    var txId = S.nextId(state, "TX");

    var booking = {
      id: bookingId,
      offerId: offer.id,
      slotId: slot.id,
      skillTitle: offer.title,
      learnerId: learnerId,
      mentorId: offer.mentorId,
      startTimeMs: slot.startTimeMs,
      duration: offer.duration,
      creditCost: offer.creditCost,
      status: "Booked",
      rating: null,
      createdAtMs: currentNow,
      cancelledAtMs: null,
      completedAtMs: null
    };

    var transaction = {
      id: txId,
      memberId: learnerId,
      type: "Booking",
      amount: -offer.creditCost,
      bookingId: bookingId,
      description: "Booked: " + offer.title,
      createdAtMs: currentNow
    };

    slot.bookedByBookingId = bookingId;
    state.bookings.push(booking);
    state.ledger.push(transaction);
    S.saveState(state, storage);

    return {
      ok: true,
      booking: booking,
      transaction: transaction,
      message: "Booking confirmed! Booking ID: " + bookingId + " (" + offer.creditCost + " credit(s) deducted)."
    };
  }

  function cancelSession(state, params, nowMs, storage) {
    var currentNow = typeof nowMs === "number" ? nowMs : Date.now();
    var actorId = params && params.actorId;
    var bookingId = params && params.bookingId;

    var booking = S.findBooking(state, bookingId);
    if (!booking) {
      return { ok: false, error: "Booking could not be found." };
    }

    if (booking.learnerId !== actorId) {
      return { ok: false, error: "Only the learner who booked this session can cancel it." };
    }

    if (booking.status === "Cancelled") {
      return { ok: false, error: "This session has already been cancelled." };
    }

    if (booking.status === "Completed") {
      return { ok: false, error: "Completed sessions cannot be cancelled or refunded." };
    }

    if (booking.status !== "Booked") {
      return { ok: false, error: "Only sessions with status Booked can be cancelled." };
    }

    var alreadyRefunded = state.ledger.some(function (tx) {
      return tx.bookingId === bookingId && tx.type === "Refund";
    });
    if (alreadyRefunded) {
      return { ok: false, error: "A refund has already been recorded for this booking." };
    }

    var refundAmount = S.calculateRefundAmount(booking, currentNow);
    var txId = S.nextId(state, "TX");

    var transaction = {
      id: txId,
      memberId: booking.learnerId,
      type: "Refund",
      amount: refundAmount,
      bookingId: booking.id,
      description: "Refund: " + booking.skillTitle,
      createdAtMs: currentNow
    };

    booking.status = "Cancelled";
    booking.cancelledAtMs = currentNow;

    var offer = S.findOffer(state, booking.offerId);
    if (offer) {
      var slot = offer.slots.find(function (s) { return s.id === booking.slotId; });
      if (slot && slot.bookedByBookingId === booking.id) {
        slot.bookedByBookingId = null;
      }
    }

    state.ledger.push(transaction);
    S.saveState(state, storage);

    return {
      ok: true,
      booking: booking,
      refundAmount: refundAmount,
      transaction: transaction,
      message: "Session " + booking.id + " cancelled. Refund issued: " + refundAmount + " credit(s)."
    };
  }

  function completeSession(state, params, nowMs, storage) {
    var currentNow = typeof nowMs === "number" ? nowMs : Date.now();
    var mentorId = params && params.mentorId;
    var bookingId = params && params.bookingId;

    var booking = S.findBooking(state, bookingId);
    if (!booking) {
      return { ok: false, error: "Booking could not be found." };
    }

    var offer = S.findOffer(state, booking.offerId);
    if (!offer || offer.mentorId !== mentorId || booking.mentorId !== mentorId) {
      return { ok: false, error: "You can only mark your own offered sessions as completed." };
    }

    if (booking.status === "Cancelled") {
      return { ok: false, error: "Cancelled sessions cannot be marked completed." };
    }

    if (booking.status === "Completed") {
      return { ok: false, error: "This session has already been marked completed." };
    }

    if (booking.status !== "Booked") {
      return { ok: false, error: "Only sessions with status Booked can be completed." };
    }

    if (booking.startTimeMs > currentNow) {
      return { ok: false, error: "Cannot complete this session before its scheduled start time." };
    }

    var alreadyCredited = state.ledger.some(function (tx) {
      return tx.bookingId === bookingId && tx.type === "Teaching Earned";
    });
    if (alreadyCredited) {
      return { ok: false, error: "Credits for this session have already been awarded." };
    }

    var txId = S.nextId(state, "TX");
    var transaction = {
      id: txId,
      memberId: mentorId,
      type: "Teaching Earned",
      amount: booking.creditCost,
      bookingId: booking.id,
      description: "Earned teaching: " + booking.skillTitle,
      createdAtMs: currentNow
    };

    booking.status = "Completed";
    booking.completedAtMs = currentNow;
    state.ledger.push(transaction);
    S.saveState(state, storage);

    return {
      ok: true,
      booking: booking,
      earnedAmount: booking.creditCost,
      transaction: transaction,
      message: "Session " + booking.id + " marked Completed! Earned +" + booking.creditCost + " credit(s)."
    };
  }

  function submitRating(state, params, storage) {
    var learnerId = params && params.learnerId;
    var bookingId = params && params.bookingId;
    var rawRating = params && params.rating;

    var booking = S.findBooking(state, bookingId);
    if (!booking) {
      return { ok: false, error: "Booking could not be found." };
    }

    if (booking.learnerId !== learnerId) {
      return { ok: false, error: "Only the learner who attended this session can rate it." };
    }

    if (booking.status !== "Completed") {
      return { ok: false, error: "You can only rate a session after it has been Completed." };
    }

    if (booking.rating !== null) {
      return { ok: false, error: "You have already submitted a rating for this session." };
    }

    var parsedRating = Number(rawRating);
    if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      return { ok: false, error: "Rating must be a whole number from 1 to 5." };
    }

    booking.rating = parsedRating;
    S.saveState(state, storage);

    var ratingStats = S.getOfferRatingStats(state, booking.offerId);
    return {
      ok: true,
      booking: booking,
      ratingStats: ratingStats,
      message: "Thank you! Submitted " + parsedRating + "/5 rating for " + booking.skillTitle + "."
    };
  }

  function parseSlotTimestamp(val) {
    if (typeof val === "number" && Number.isFinite(val)) {
      return val;
    }
    if (typeof val === "string") {
      var trimmed = val.trim();
      if (!trimmed) {
        return NaN;
      }
      var localMatch = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
      if (localMatch) {
        var year = Number(localMatch[1]);
        var month = Number(localMatch[2]);
        var day = Number(localMatch[3]);
        var hour = Number(localMatch[4]);
        var minute = Number(localMatch[5]);
        var second = localMatch[6] ? Number(localMatch[6]) : 0;
        var d = new Date(year, month - 1, day, hour, minute, second, 0);
        if (
          d.getFullYear() === year &&
          d.getMonth() === month - 1 &&
          d.getDate() === day &&
          d.getHours() === hour &&
          d.getMinutes() === minute
        ) {
          return d.getTime();
        }
        return NaN;
      }
      var parsed = Date.parse(trimmed);
      return Number.isFinite(parsed) ? parsed : NaN;
    }
    return NaN;
  }

  function createOffer(state, params, nowMs, storage) {
    var currentNow = typeof nowMs === "number" ? nowMs : Date.now();
    var mentorId = params && params.mentorId;
    var title = typeof (params && params.title) === "string" ? params.title.trim() : "";
    var category = params && params.category;
    var difficulty = params && params.difficulty;
    var duration = Number(params && params.duration);
    var creditCost = Number(params && params.creditCost);
    var rawSlots = Array.isArray(params && params.slotDateTimes) ? params.slotDateTimes : [];

    var mentor = S.findMember(state, mentorId);
    if (!mentor) {
      return { ok: false, error: "Active mentor member could not be found." };
    }

    if (!title || title.length < 3) {
      return { ok: false, error: "Please enter a skill title (at least 3 characters)." };
    }

    if (S.CATEGORIES.indexOf(category) === -1) {
      return { ok: false, error: "Please select a valid category." };
    }

    if (S.DIFFICULTIES.indexOf(difficulty) === -1) {
      return { ok: false, error: "Please select a valid difficulty level." };
    }

    if (S.DURATIONS.indexOf(duration) === -1) {
      return { ok: false, error: "Duration must be 30 or 60 minutes." };
    }

    if (!Number.isInteger(creditCost) || creditCost < 1 || creditCost > 5) {
      return { ok: false, error: "Credit cost must be a whole number between 1 and 5." };
    }

    if (rawSlots.length === 0) {
      return { ok: false, error: "Please add at least one future time slot." };
    }

    var seenTimestamps = {};
    var validSlots = [];
    for (var i = 0; i < rawSlots.length; i += 1) {
      var ts = parseSlotTimestamp(rawSlots[i]);
      if (!Number.isFinite(ts)) {
        return { ok: false, error: "Time slot #" + (i + 1) + " is missing or has an invalid date/time." };
      }
      if (ts <= currentNow) {
        return { ok: false, error: "Time slot #" + (i + 1) + " must be strictly in the future." };
      }
      if (seenTimestamps[ts]) {
        return { ok: false, error: "Duplicate time slots are not allowed on the same offer." };
      }
      seenTimestamps[ts] = true;
      validSlots.push(ts);
    }

    validSlots.sort(function (a, b) { return a - b; });

    var offerId = S.nextId(state, "off");
    var slots = validSlots.map(function (ts) {
      return {
        id: S.nextId(state, "slot"),
        startTimeMs: ts,
        bookedByBookingId: null
      };
    });

    var offer = {
      id: offerId,
      mentorId: mentorId,
      title: title,
      category: category,
      difficulty: difficulty,
      duration: duration,
      creditCost: creditCost,
      createdAtMs: currentNow,
      slots: slots
    };

    state.offers.unshift(offer);
    S.saveState(state, storage);

    return {
      ok: true,
      offer: offer,
      message: "Published \"" + offer.title + "\" with " + slots.length + " future time slot(s)."
    };
  }

  function filterAndSortOffers(state, filters, nowMs) {
    var currentNow = typeof nowMs === "number" ? nowMs : Date.now();
    var search = (filters && filters.search ? String(filters.search) : "").trim().toLowerCase();
    var category = filters && filters.category ? filters.category : "all";
    var difficulty = filters && filters.difficulty ? filters.difficulty : "all";
    var sort = filters && filters.sort ? filters.sort : "default";

    var enriched = state.offers.map(function (offer, idx) {
      var mentor = S.findMember(state, offer.mentorId);
      var mentorName = mentor ? mentor.name : "Unknown Mentor";
      var availableSlots = S.getAvailableSlots(state, offer, currentNow);
      var ratingStats = S.getOfferRatingStats(state, offer.id);
      return {
        offer: offer,
        mentorName: mentorName,
        availableSlots: availableSlots,
        ratingStats: ratingStats,
        originalIndex: idx
      };
    });

    var filtered = enriched.filter(function (item) {
      if (search) {
        var matchesTitle = item.offer.title.toLowerCase().indexOf(search) !== -1;
        var matchesMentor = item.mentorName.toLowerCase().indexOf(search) !== -1;
        if (!matchesTitle && !matchesMentor) {
          return false;
        }
      }
      if (category !== "all" && item.offer.category !== category) {
        return false;
      }
      if (difficulty !== "all" && item.offer.difficulty !== difficulty) {
        return false;
      }
      return true;
    });

    filtered.sort(function (a, b) {
      if (sort === "cost-asc") {
        return a.offer.creditCost - b.offer.creditCost || a.originalIndex - b.originalIndex;
      }
      if (sort === "cost-desc") {
        return b.offer.creditCost - a.offer.creditCost || a.originalIndex - b.originalIndex;
      }
      if (sort === "rating-desc") {
        var ra = a.ratingStats.average === null ? -1 : a.ratingStats.average;
        var rb = b.ratingStats.average === null ? -1 : b.ratingStats.average;
        return rb - ra || b.ratingStats.count - a.ratingStats.count || a.originalIndex - b.originalIndex;
      }
      if (sort === "rating-asc") {
        var rAscA = a.ratingStats.average === null ? 999 : a.ratingStats.average;
        var rAscB = b.ratingStats.average === null ? 999 : b.ratingStats.average;
        return rAscA - rAscB || a.ratingStats.count - b.ratingStats.count || a.originalIndex - b.originalIndex;
      }
      return a.originalIndex - b.originalIndex;
    });

    return filtered;
  }

  var SkillSwapCore = {
    STORAGE_KEY: S.STORAGE_KEY,
    STARTING_CREDITS: S.STARTING_CREDITS,
    MAX_ACTIVE_BOOKINGS: S.MAX_ACTIVE_BOOKINGS,
    TWO_HOURS_MS: S.TWO_HOURS_MS,
    MINUTE_MS: S.MINUTE_MS,
    HOUR_MS: S.HOUR_MS,
    DAY_MS: S.DAY_MS,
    CATEGORIES: S.CATEGORIES,
    DIFFICULTIES: S.DIFFICULTIES,
    DURATIONS: S.DURATIONS,
    buildSeedData: S.buildSeedData,
    loadState: S.loadState,
    saveState: S.saveState,
    resetDemo: S.resetDemo,
    findMember: S.findMember,
    findOffer: S.findOffer,
    findBooking: S.findBooking,
    calculateBalance: S.calculateBalance,
    getOfferRatingStats: S.getOfferRatingStats,
    getAvailableSlots: S.getAvailableSlots,
    getActiveBookingsForLearner: S.getActiveBookingsForLearner,
    findOverlappingBooking: S.findOverlappingBooking,
    calculateRefundAmount: S.calculateRefundAmount,
    bookSession: bookSession,
    cancelSession: cancelSession,
    completeSession: completeSession,
    submitRating: submitRating,
    createOffer: createOffer,
    filterAndSortOffers: filterAndSortOffers
  };

  // ---------------- SQLite API Client with localStorage Fallback ----------------
  var dbConnected = false;

  function canUseHttpApi() {
    return (
      typeof window !== "undefined" &&
      typeof fetch === "function" &&
      (window.location.protocol === "http:" || window.location.protocol === "https:")
    );
  }

  function postApiJson(url, payload) {
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {})
    })
      .then(function (resp) {
        return resp.json().then(function (data) {
          if (data && data.ok && data.state) {
            S.saveState(data.state);
          }
          return data;
        });
      })
      .catch(function () {
        return {
          ok: false,
          error: "Could not reach the database server. Please ensure server.py is running and try again."
        };
      });
  }

  var SkillSwapDB = {
    isConnected: function () {
      return dbConnected;
    },
    fetchState: function () {
      if (!canUseHttpApi()) {
        dbConnected = false;
        return Promise.resolve({ connected: false, state: S.loadState() });
      }
      return fetch("/api/state", { cache: "no-store" })
        .then(function (resp) {
          if (!resp.ok) throw new Error("API unavailable");
          return resp.json();
        })
        .then(function (data) {
          if (data && data.ok && data.state) {
            dbConnected = true;
            S.saveState(data.state);
            return { connected: true, state: data.state };
          }
          throw new Error("Invalid state payload");
        })
        .catch(function () {
          dbConnected = false;
          return { connected: false, state: S.loadState() };
        });
    },
    setActiveMember: function (state, memberId) {
      if (!dbConnected) {
        state.activeMemberId = memberId;
        S.saveState(state);
        return Promise.resolve({ ok: true, state: state });
      }
      return postApiJson("/api/active-member", { memberId: memberId });
    },
    bookSession: function (state, params) {
      if (!dbConnected) {
        var res = bookSession(state, params);
        res.state = state;
        return Promise.resolve(res);
      }
      return postApiJson("/api/bookings", params);
    },
    cancelSession: function (state, params) {
      if (!dbConnected) {
        var res = cancelSession(state, params);
        res.state = state;
        return Promise.resolve(res);
      }
      return postApiJson("/api/bookings/cancel", params);
    },
    completeSession: function (state, params) {
      if (!dbConnected) {
        var res = completeSession(state, params);
        res.state = state;
        return Promise.resolve(res);
      }
      return postApiJson("/api/bookings/complete", params);
    },
    submitRating: function (state, params) {
      if (!dbConnected) {
        var res = submitRating(state, params);
        res.state = state;
        return Promise.resolve(res);
      }
      return postApiJson("/api/bookings/rate", params);
    },
    createOffer: function (state, params) {
      if (!dbConnected) {
        var res = createOffer(state, params);
        res.state = state;
        return Promise.resolve(res);
      }
      return postApiJson("/api/offers", params);
    },
    resetDemo: function () {
      if (!dbConnected) {
        var fresh = S.resetDemo();
        return Promise.resolve({ ok: true, state: fresh, message: "Demo data has been reset to its original state." });
      }
      return postApiJson("/api/reset", {});
    }
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = SkillSwapCore;
  }
  if (root) {
    root.SkillSwapCore = SkillSwapCore;
    root.SkillSwapDB = SkillSwapDB;
  }
})(typeof window !== "undefined" ? window : globalThis);
