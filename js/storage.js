(function (root) {
  "use strict";

  var STORAGE_KEY = "skillswap_state_v1";
  var STARTING_CREDITS = 10;
  var MAX_ACTIVE_BOOKINGS = 3;
  var TWO_HOURS_MS = 2 * 60 * 60 * 1000;
  var MINUTE_MS = 60 * 1000;
  var HOUR_MS = 60 * MINUTE_MS;
  var DAY_MS = 24 * HOUR_MS;

  var CATEGORIES = [
    "Programming",
    "Design",
    "Math & Science",
    "Languages",
    "Career & Productivity",
    "Music & Media"
  ];

  var DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"];
  var DURATIONS = [30, 60];

  function buildSeedData(nowMs) {
    var baseNow = typeof nowMs === "number" ? nowMs : Date.now();
    var roundedNow = Math.ceil(baseNow / (5 * MINUTE_MS)) * (5 * MINUTE_MS);

    var members = [
      { id: "mem_1", name: "Maya Lin", major: "Computer Science", startingCredits: STARTING_CREDITS },
      { id: "mem_2", name: "Liam O'Connor", major: "Product Design", startingCredits: STARTING_CREDITS },
      { id: "mem_3", name: "Priya Nair", major: "Applied Mathematics", startingCredits: STARTING_CREDITS },
      { id: "mem_4", name: "Mateo Silva", major: "Economics & Media", startingCredits: STARTING_CREDITS },
      { id: "mem_5", name: "Hana Sato", major: "Linguistics & Data", startingCredits: STARTING_CREDITS }
    ];

    function futureSlot(id, offsetMs) {
      return {
        id: id,
        startTimeMs: roundedNow + offsetMs,
        bookedByBookingId: null
      };
    }

    function pastBookedSlot(id, offsetMs, bookingId) {
      return {
        id: id,
        startTimeMs: roundedNow + offsetMs,
        bookedByBookingId: bookingId
      };
    }

    var offers = [
      {
        id: "off_1",
        mentorId: "mem_1",
        title: "Python Debugging & Problem Solving",
        category: "Programming",
        difficulty: "Beginner",
        duration: 60,
        creditCost: 3,
        createdAtMs: roundedNow - 5 * DAY_MS,
        slots: [
          pastBookedSlot("slot_901", -2 * DAY_MS, "BK-1004"),
          futureSlot("slot_101", 50 * MINUTE_MS),
          futureSlot("slot_102", 1 * DAY_MS + 2 * HOUR_MS),
          futureSlot("slot_103", 3 * DAY_MS + 4 * HOUR_MS)
        ]
      },
      {
        id: "off_2",
        mentorId: "mem_1",
        title: "SQL Queries & Relational Schemas",
        category: "Programming",
        difficulty: "Intermediate",
        duration: 60,
        creditCost: 4,
        createdAtMs: roundedNow - 4 * DAY_MS,
        slots: [
          futureSlot("slot_104", 4 * HOUR_MS),
          futureSlot("slot_105", 2 * DAY_MS + 1 * HOUR_MS),
          futureSlot("slot_106", 5 * DAY_MS)
        ]
      },
      {
        id: "off_3",
        mentorId: "mem_1",
        title: "Git Branching & Merge Workflows",
        category: "Programming",
        difficulty: "Beginner",
        duration: 30,
        creditCost: 2,
        createdAtMs: roundedNow - 4 * DAY_MS,
        slots: [
          futureSlot("slot_107", 70 * MINUTE_MS),
          futureSlot("slot_108", 1 * DAY_MS + 5 * HOUR_MS),
          futureSlot("slot_109", 4 * DAY_MS + 2 * HOUR_MS)
        ]
      },
      {
        id: "off_4",
        mentorId: "mem_2",
        title: "Figma Wireframing Basics",
        category: "Design",
        difficulty: "Beginner",
        duration: 60,
        creditCost: 2,
        createdAtMs: roundedNow - 5 * DAY_MS,
        slots: [
          futureSlot("slot_110", 55 * MINUTE_MS),
          futureSlot("slot_111", 1 * DAY_MS + 2 * HOUR_MS),
          futureSlot("slot_112", 3 * DAY_MS + 1 * HOUR_MS)
        ]
      },
      {
        id: "off_5",
        mentorId: "mem_2",
        title: "Responsive CSS Grid & Flexbox",
        category: "Design",
        difficulty: "Intermediate",
        duration: 60,
        creditCost: 3,
        createdAtMs: roundedNow - 5 * DAY_MS,
        slots: [
          pastBookedSlot("slot_902", -3 * DAY_MS, "BK-1001"),
          futureSlot("slot_113", 6 * HOUR_MS),
          futureSlot("slot_114", 2 * DAY_MS + 3 * HOUR_MS),
          futureSlot("slot_115", 6 * DAY_MS)
        ]
      },
      {
        id: "off_6",
        mentorId: "mem_2",
        title: "UI Typography & Hierarchy Audit",
        category: "Design",
        difficulty: "Advanced",
        duration: 30,
        creditCost: 4,
        createdAtMs: roundedNow - 3 * DAY_MS,
        slots: [
          futureSlot("slot_116", 8 * HOUR_MS),
          futureSlot("slot_117", 2 * DAY_MS + 5 * HOUR_MS),
          futureSlot("slot_118", 4 * DAY_MS + 6 * HOUR_MS)
        ]
      },
      {
        id: "off_7",
        mentorId: "mem_3",
        title: "Linear Algebra Matrix Intuition",
        category: "Math & Science",
        difficulty: "Intermediate",
        duration: 60,
        creditCost: 3,
        createdAtMs: roundedNow - 5 * DAY_MS,
        slots: [
          pastBookedSlot("slot_903", -2 * DAY_MS - 3 * HOUR_MS, "BK-1002"),
          futureSlot("slot_119", 55 * MINUTE_MS),
          futureSlot("slot_120", 1 * DAY_MS + 6 * HOUR_MS),
          futureSlot("slot_121", 4 * DAY_MS)
        ]
      },
      {
        id: "off_8",
        mentorId: "mem_3",
        title: "Probability & Bayes Theorem Prep",
        category: "Math & Science",
        difficulty: "Beginner",
        duration: 30,
        creditCost: 2,
        createdAtMs: roundedNow - 4 * DAY_MS,
        slots: [
          futureSlot("slot_122", 75 * MINUTE_MS),
          futureSlot("slot_123", 1 * DAY_MS + 2 * HOUR_MS),
          futureSlot("slot_124", 5 * DAY_MS + 3 * HOUR_MS)
        ]
      },
      {
        id: "off_9",
        mentorId: "mem_3",
        title: "Calculus Optimization Walkthrough",
        category: "Math & Science",
        difficulty: "Advanced",
        duration: 60,
        creditCost: 5,
        createdAtMs: roundedNow - 3 * DAY_MS,
        slots: [
          futureSlot("slot_125", 10 * HOUR_MS),
          futureSlot("slot_126", 3 * DAY_MS + 2 * HOUR_MS),
          futureSlot("slot_127", 6 * DAY_MS + 1 * HOUR_MS)
        ]
      },
      {
        id: "off_10",
        mentorId: "mem_4",
        title: "Technical Resume & Portfolio Review",
        category: "Career & Productivity",
        difficulty: "Beginner",
        duration: 30,
        creditCost: 1,
        createdAtMs: roundedNow - 4 * DAY_MS,
        slots: [
          futureSlot("slot_128", 45 * MINUTE_MS),
          futureSlot("slot_129", 1 * DAY_MS + 3 * HOUR_MS),
          futureSlot("slot_130", 3 * DAY_MS + 5 * HOUR_MS)
        ]
      },
      {
        id: "off_11",
        mentorId: "mem_4",
        title: "Mock Behavioral Interview Practice",
        category: "Career & Productivity",
        difficulty: "Intermediate",
        duration: 60,
        creditCost: 3,
        createdAtMs: roundedNow - 5 * DAY_MS,
        slots: [
          pastBookedSlot("slot_904", -1 * DAY_MS - 4 * HOUR_MS, "BK-1003"),
          futureSlot("slot_131", 5 * HOUR_MS),
          futureSlot("slot_132", 2 * DAY_MS + 4 * HOUR_MS),
          futureSlot("slot_133", 5 * DAY_MS + 2 * HOUR_MS)
        ]
      },
      {
        id: "off_12",
        mentorId: "mem_4",
        title: "Podcast Audio Cleanup & Editing",
        category: "Music & Media",
        difficulty: "Intermediate",
        duration: 60,
        creditCost: 4,
        createdAtMs: roundedNow - 3 * DAY_MS,
        slots: [
          futureSlot("slot_134", 7 * HOUR_MS),
          futureSlot("slot_135", 2 * DAY_MS + 6 * HOUR_MS),
          futureSlot("slot_136", 4 * DAY_MS + 5 * HOUR_MS)
        ]
      },
      {
        id: "off_13",
        mentorId: "mem_5",
        title: "Conversational Japanese Basics",
        category: "Languages",
        difficulty: "Beginner",
        duration: 30,
        creditCost: 2,
        createdAtMs: roundedNow - 4 * DAY_MS,
        slots: [
          futureSlot("slot_137", 60 * MINUTE_MS),
          futureSlot("slot_138", 1 * DAY_MS + 7 * HOUR_MS),
          futureSlot("slot_139", 4 * DAY_MS + 3 * HOUR_MS)
        ]
      },
      {
        id: "off_14",
        mentorId: "mem_5",
        title: "Academic Essay Structure & Clarity",
        category: "Languages",
        difficulty: "Intermediate",
        duration: 60,
        creditCost: 3,
        createdAtMs: roundedNow - 3 * DAY_MS,
        slots: [
          futureSlot("slot_140", 9 * HOUR_MS),
          futureSlot("slot_141", 3 * DAY_MS + 3 * HOUR_MS),
          futureSlot("slot_142", 5 * DAY_MS + 4 * HOUR_MS)
        ]
      },
      {
        id: "off_15",
        mentorId: "mem_5",
        title: "Data Storytelling with Charts",
        category: "Career & Productivity",
        difficulty: "Advanced",
        duration: 30,
        creditCost: 5,
        createdAtMs: roundedNow - 2 * DAY_MS,
        slots: [
          futureSlot("slot_143", 12 * HOUR_MS),
          futureSlot("slot_144", 3 * DAY_MS + 6 * HOUR_MS),
          futureSlot("slot_145", 6 * DAY_MS + 3 * HOUR_MS)
        ]
      }
    ];

    var bookings = [
      {
        id: "BK-1001",
        offerId: "off_5",
        slotId: "slot_902",
        skillTitle: "Responsive CSS Grid & Flexbox",
        learnerId: "mem_1",
        mentorId: "mem_2",
        startTimeMs: roundedNow - 3 * DAY_MS,
        duration: 60,
        creditCost: 3,
        status: "Completed",
        rating: 5,
        createdAtMs: roundedNow - 4 * DAY_MS,
        cancelledAtMs: null,
        completedAtMs: roundedNow - 3 * DAY_MS + HOUR_MS
      },
      {
        id: "BK-1002",
        offerId: "off_7",
        slotId: "slot_903",
        skillTitle: "Linear Algebra Matrix Intuition",
        learnerId: "mem_2",
        mentorId: "mem_3",
        startTimeMs: roundedNow - 2 * DAY_MS - 3 * HOUR_MS,
        duration: 60,
        creditCost: 3,
        status: "Completed",
        rating: 4,
        createdAtMs: roundedNow - 3 * DAY_MS,
        cancelledAtMs: null,
        completedAtMs: roundedNow - 2 * DAY_MS - 2 * HOUR_MS
      },
      {
        id: "BK-1003",
        offerId: "off_11",
        slotId: "slot_904",
        skillTitle: "Mock Behavioral Interview Practice",
        learnerId: "mem_3",
        mentorId: "mem_4",
        startTimeMs: roundedNow - 1 * DAY_MS - 4 * HOUR_MS,
        duration: 60,
        creditCost: 3,
        status: "Completed",
        rating: 5,
        createdAtMs: roundedNow - 2 * DAY_MS,
        cancelledAtMs: null,
        completedAtMs: roundedNow - 1 * DAY_MS - 3 * HOUR_MS
      },
      {
        id: "BK-1004",
        offerId: "off_1",
        slotId: "slot_901",
        skillTitle: "Python Debugging & Problem Solving",
        learnerId: "mem_4",
        mentorId: "mem_1",
        startTimeMs: roundedNow - 2 * DAY_MS,
        duration: 60,
        creditCost: 3,
        status: "Completed",
        rating: 4,
        createdAtMs: roundedNow - 3 * DAY_MS,
        cancelledAtMs: null,
        completedAtMs: roundedNow - 2 * DAY_MS + HOUR_MS
      }
    ];

    var ledger = [
      {
        id: "TX-2001",
        memberId: "mem_1",
        type: "Booking",
        amount: -3,
        bookingId: "BK-1001",
        description: "Booked: Responsive CSS Grid & Flexbox",
        createdAtMs: roundedNow - 4 * DAY_MS
      },
      {
        id: "TX-2002",
        memberId: "mem_2",
        type: "Teaching Earned",
        amount: 3,
        bookingId: "BK-1001",
        description: "Earned teaching: Responsive CSS Grid & Flexbox",
        createdAtMs: roundedNow - 3 * DAY_MS + HOUR_MS
      },
      {
        id: "TX-2003",
        memberId: "mem_2",
        type: "Booking",
        amount: -3,
        bookingId: "BK-1002",
        description: "Booked: Linear Algebra Matrix Intuition",
        createdAtMs: roundedNow - 3 * DAY_MS
      },
      {
        id: "TX-2004",
        memberId: "mem_3",
        type: "Teaching Earned",
        amount: 3,
        bookingId: "BK-1002",
        description: "Earned teaching: Linear Algebra Matrix Intuition",
        createdAtMs: roundedNow - 2 * DAY_MS - 2 * HOUR_MS
      },
      {
        id: "TX-2005",
        memberId: "mem_3",
        type: "Booking",
        amount: -3,
        bookingId: "BK-1003",
        description: "Booked: Mock Behavioral Interview Practice",
        createdAtMs: roundedNow - 2 * DAY_MS
      },
      {
        id: "TX-2006",
        memberId: "mem_4",
        type: "Teaching Earned",
        amount: 3,
        bookingId: "BK-1003",
        description: "Earned teaching: Mock Behavioral Interview Practice",
        createdAtMs: roundedNow - 1 * DAY_MS - 3 * HOUR_MS
      },
      {
        id: "TX-2007",
        memberId: "mem_4",
        type: "Booking",
        amount: -3,
        bookingId: "BK-1004",
        description: "Booked: Python Debugging & Problem Solving",
        createdAtMs: roundedNow - 3 * DAY_MS
      },
      {
        id: "TX-2008",
        memberId: "mem_1",
        type: "Teaching Earned",
        amount: 3,
        bookingId: "BK-1004",
        description: "Earned teaching: Python Debugging & Problem Solving",
        createdAtMs: roundedNow - 2 * DAY_MS + HOUR_MS
      }
    ];

    return {
      version: 1,
      activeMemberId: "mem_1",
      idCounter: 3000,
      members: members,
      offers: offers,
      bookings: bookings,
      ledger: ledger
    };
  }

  function getDefaultStorage() {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage;
      }
    } catch (e) {
      return null;
    }
    return null;
  }

  function saveState(state, storage) {
    var store = storage !== undefined ? storage : getDefaultStorage();
    if (!store) {
      return false;
    }
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  function isValidStateShape(parsed) {
    return (
      parsed &&
      typeof parsed === "object" &&
      Array.isArray(parsed.members) &&
      parsed.members.length >= 5 &&
      Array.isArray(parsed.offers) &&
      Array.isArray(parsed.bookings) &&
      Array.isArray(parsed.ledger)
    );
  }

  function loadState(storage, nowMs) {
    var store = storage !== undefined ? storage : getDefaultStorage();
    if (store) {
      try {
        var raw = store.getItem(STORAGE_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (isValidStateShape(parsed)) {
            if (!parsed.members.some(function (m) { return m.id === parsed.activeMemberId; })) {
              parsed.activeMemberId = parsed.members[0].id;
            }
            return parsed;
          }
        }
      } catch (e) {
        // Fall through to seed on corrupted JSON
      }
    }
    var fresh = buildSeedData(nowMs);
    saveState(fresh, store);
    return fresh;
  }

  function resetDemo(storage, nowMs) {
    var store = storage !== undefined ? storage : getDefaultStorage();
    var fresh = buildSeedData(nowMs);
    saveState(fresh, store);
    return fresh;
  }

  function nextId(state, prefix) {
    if (typeof state.idCounter !== "number" || state.idCounter < 3000) {
      state.idCounter = 3000;
    }
    state.idCounter += 1;
    var candidate = prefix + "-" + state.idCounter;
    var exists =
      state.bookings.some(function (b) { return b.id === candidate; }) ||
      state.ledger.some(function (t) { return t.id === candidate; }) ||
      state.offers.some(function (o) {
        return o.id === candidate || o.slots.some(function (s) { return s.id === candidate; });
      });
    while (exists) {
      state.idCounter += 1;
      candidate = prefix + "-" + state.idCounter;
      exists =
        state.bookings.some(function (b) { return b.id === candidate; }) ||
        state.ledger.some(function (t) { return t.id === candidate; }) ||
        state.offers.some(function (o) {
          return o.id === candidate || o.slots.some(function (s) { return s.id === candidate; });
        });
    }
    return candidate;
  }

  function findMember(state, memberId) {
    return state.members.find(function (m) { return m.id === memberId; }) || null;
  }

  function findOffer(state, offerId) {
    return state.offers.find(function (o) { return o.id === offerId; }) || null;
  }

  function findBooking(state, bookingId) {
    return state.bookings.find(function (b) { return b.id === bookingId; }) || null;
  }

  function calculateBalance(state, memberId) {
    var member = findMember(state, memberId);
    var base = member && typeof member.startingCredits === "number" ? member.startingCredits : STARTING_CREDITS;
    var ledgerSum = state.ledger.reduce(function (sum, tx) {
      if (tx.memberId === memberId) {
        return sum + Number(tx.amount);
      }
      return sum;
    }, 0);
    return base + ledgerSum;
  }

  function getOfferRatingStats(state, offerId) {
    var ratings = state.bookings.filter(function (b) {
      return (
        b.offerId === offerId &&
        b.status === "Completed" &&
        typeof b.rating === "number" &&
        Number.isInteger(b.rating) &&
        b.rating >= 1 &&
        b.rating <= 5
      );
    });
    if (ratings.length === 0) {
      return { average: null, count: 0 };
    }
    var total = ratings.reduce(function (acc, b) { return acc + b.rating; }, 0);
    return {
      average: Number((total / ratings.length).toFixed(2)),
      count: ratings.length
    };
  }

  function isSlotAvailable(state, slot, nowMs) {
    var currentNow = typeof nowMs === "number" ? nowMs : Date.now();
    if (!slot || slot.bookedByBookingId) {
      return false;
    }
    if (slot.startTimeMs <= currentNow) {
      return false;
    }
    var activeBookingOnSlot = state.bookings.some(function (b) {
      return b.slotId === slot.id && b.status === "Booked";
    });
    return !activeBookingOnSlot;
  }

  function getAvailableSlots(state, offer, nowMs) {
    var currentNow = typeof nowMs === "number" ? nowMs : Date.now();
    return offer.slots
      .filter(function (slot) { return isSlotAvailable(state, slot, currentNow); })
      .slice()
      .sort(function (a, b) { return a.startTimeMs - b.startTimeMs; });
  }

  function getActiveBookingsForLearner(state, learnerId) {
    return state.bookings.filter(function (b) {
      return b.learnerId === learnerId && b.status === "Booked";
    });
  }

  function findOverlappingBooking(state, learnerId, startTimeMs, durationMinutes) {
    var newStart = startTimeMs;
    var newEnd = startTimeMs + durationMinutes * MINUTE_MS;
    var active = getActiveBookingsForLearner(state, learnerId);
    for (var i = 0; i < active.length; i += 1) {
      var existing = active[i];
      var existingStart = existing.startTimeMs;
      var existingEnd = existing.startTimeMs + existing.duration * MINUTE_MS;
      if (newStart < existingEnd && existingStart < newEnd) {
        return existing;
      }
    }
    return null;
  }

  function calculateRefundAmount(booking, nowMs) {
    var currentNow = typeof nowMs === "number" ? nowMs : Date.now();
    var msUntilStart = booking.startTimeMs - currentNow;
    if (msUntilStart >= TWO_HOURS_MS) {
      return booking.creditCost;
    }
    return Math.floor(booking.creditCost * 0.5);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDateTime(ms) {
    return new Date(ms).toLocaleString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function formatTimeOnly(ms) {
    return new Date(ms).toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function toDatetimeLocalValue(ms) {
    var d = new Date(ms);
    var pad = function (n) { return String(n).padStart(2, "0"); };
    return (
      d.getFullYear() +
      "-" +
      pad(d.getMonth() + 1) +
      "-" +
      pad(d.getDate()) +
      "T" +
      pad(d.getHours()) +
      ":" +
      pad(d.getMinutes())
    );
  }

  function statusBadgeClass(status) {
    if (status === "Booked") return "badge-primary";
    if (status === "Completed") return "badge-success";
    return "badge-danger";
  }

  var SkillSwapStorage = {
    STORAGE_KEY: STORAGE_KEY,
    STARTING_CREDITS: STARTING_CREDITS,
    MAX_ACTIVE_BOOKINGS: MAX_ACTIVE_BOOKINGS,
    TWO_HOURS_MS: TWO_HOURS_MS,
    MINUTE_MS: MINUTE_MS,
    HOUR_MS: HOUR_MS,
    DAY_MS: DAY_MS,
    CATEGORIES: CATEGORIES,
    DIFFICULTIES: DIFFICULTIES,
    DURATIONS: DURATIONS,
    buildSeedData: buildSeedData,
    loadState: loadState,
    saveState: saveState,
    resetDemo: resetDemo,
    nextId: nextId,
    findMember: findMember,
    findOffer: findOffer,
    findBooking: findBooking,
    calculateBalance: calculateBalance,
    getOfferRatingStats: getOfferRatingStats,
    isSlotAvailable: isSlotAvailable,
    getAvailableSlots: getAvailableSlots,
    getActiveBookingsForLearner: getActiveBookingsForLearner,
    findOverlappingBooking: findOverlappingBooking,
    calculateRefundAmount: calculateRefundAmount,
    escapeHtml: escapeHtml,
    formatDateTime: formatDateTime,
    formatTimeOnly: formatTimeOnly,
    toDatetimeLocalValue: toDatetimeLocalValue,
    statusBadgeClass: statusBadgeClass
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = SkillSwapStorage;
  }
  if (root) {
    root.SkillSwapStorage = SkillSwapStorage;
  }
})(typeof window !== "undefined" ? window : globalThis);
