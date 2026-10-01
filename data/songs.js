const songs = [
    /* =====================================================
       K-POP (100 Bài)
    ===================================================== */
    // NMIXX
    { id: 1, genre: "kpop", title: "O.O", artist: "NMIXX", group: "NMIXX", album: "AD MARE", type: "title", rarity: "red", youtube: "https://youtu.be/3GWscde8rM8", spotify: "" },
    { id: 2, genre: "kpop", title: "DICE", artist: "NMIXX", group: "NMIXX", album: "ENTWURF", type: "title", rarity: "red", youtube: "https://youtu.be/p1bjnyDqI9k", spotify: "" },
    { id: 3, genre: "kpop", title: "Love Me Like This", artist: "NMIXX", group: "NMIXX", album: "expérgo", type: "title", rarity: "pink", youtube: "https://youtu.be/EDnwWcFpObo", spotify: "" },
    { id: 4, genre: "kpop", title: "Party O'Clock", artist: "NMIXX", group: "NMIXX", album: "A Midsummer NMIXX's Dream", type: "title", rarity: "pink", youtube: "https://youtu.be/Rd2wppggYxo", spotify: "" },
    { id: 5, genre: "kpop", title: "DASH", artist: "NMIXX", group: "NMIXX", album: "Fe3O4: BREAK", type: "title", rarity: "gold", youtube: "https://youtu.be/7UecFm_bSTU", spotify: "" },
    { id: 6, genre: "kpop", title: "See that?", artist: "NMIXX", group: "NMIXX", album: "Fe3O4: STICK OUT", type: "title", rarity: "red", youtube: "https://youtu.be/_Q8Jskeps9w", spotify: "" },
    { id: 7, genre: "kpop", title: "KNOW ABOUT ME", artist: "NMIXX", group: "NMIXX", album: "Fe3O4: FORWARD", type: "title", rarity: "pink", youtube: "https://youtu.be/aFrQIJ5cbRc", spotify: "" },
    { id: 8, genre: "kpop", title: "Love Is Lonely", artist: "NMIXX", group: "NMIXX", album: "Fe3O4: BREAK", type: "title", rarity: "red", youtube: "https://youtu.be/zhrT1cmQ9zA", spotify: "" },
    { id: 9, genre: "kpop", title: "Young, Dumb, Stupid", artist: "NMIXX", group: "NMIXX", album: "expérgo", type: "title", rarity: "purple", youtube: "https://youtu.be/5eh6Vj_vVg4", spotify: "" },
    { id: 10, genre: "kpop", title: "Soñar (Breaker)", artist: "NMIXX", group: "NMIXX", album: "Fe3O4: BREAK", type: "title", rarity: "gold", youtube: "https://youtu.be/MMtRxcy8PX0", spotify: "" },
    { id: 11, genre: "kpop", title: "Tank", artist: "NMIXX", group: "NMIXX", album: "AD MARE", type: "b-side", rarity: "pink", youtube: "https://youtu.be/kY1zVcDhUSU", spotify: "" },
    { id: 12, genre: "kpop", title: "LOUD", artist: "NMIXX", group: "NMIXX", album: "HEAVY SERENADE", type: "b-side", rarity: "gold", youtube: "https://youtu.be/e7t8JzqVXcs", spotify: "" },
    { id: 13, genre: "kpop", title: "Cool (Your Rainbow)", artist: "NMIXX", group: "NMIXX", album: "ENTWURF", type: "b-side", rarity: "red", youtube: "https://youtu.be/4wKU9oIXnTI", spotify: "" },
    { id: 14, genre: "kpop", title: "Ocean", artist: "NMIXX", group: "NMIXX", album: "Fe3O4: FORWARD", type: "b-side", rarity: "gold", youtube: "https://youtu.be/JLUqbQJswyA", spotify: "" },
    { id: 15, genre: "kpop", title: "Papillon", artist: "NMIXX", group: "NMIXX", album: "Fe3O4: FORWARD", type: "b-side", rarity: "red", youtube: "https://youtu.be/qQhEwaHszKo", spotify: "" },
    { id: 16, genre: "kpop", title: "My Gosh", artist: "NMIXX", group: "NMIXX", album: "expérgo", type: "b-side", rarity: "purple", youtube: "https://youtu.be/4q3JKyLc4xA", spotify: "" },
    { id: 17, genre: "kpop", title: "Phoenix", artist: "NMIXX", group: "NMIXX", album: "Blue Valentine", type: "b-side", rarity: "red", youtube: "https://youtu.be/dgeH9vxwYss", spotify: "" },
    { id: 18, genre: "kpop", title: "Roller Coaster", artist: "NMIXX", group: "NMIXX", album: "A Midsummer NMIXX's Dream", type: "b-side", rarity: "pink", youtube: "https://youtu.be/fqBAzCH4-9g", spotify: "" },
    { id: 19, genre: "kpop", title: "Run For Roses", artist: "NMIXX", group: "NMIXX", album: "Fe3O4: BREAK", type: "b-side", rarity: "red", youtube: "https://youtu.be/h00DpJn_ldM", spotify: "" },
    { id: 20, genre: "kpop", title: "BOOM", artist: "NMIXX", group: "NMIXX", album: "Fe3O4: BREAK", type: "b-side", rarity: "purple", youtube: "https://youtu.be/h-7ag-IkUdE", spotify: "" },

    // (G)I-DLE
    { id: 21, genre: "kpop", title: "LATATA", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I Am", type: "title", rarity: "red", youtube: "https://youtu.be/9mQk7Evt6Vs", spotify: "" },
    { id: 22, genre: "kpop", title: "HANN (Alone)", artist: "(G)I-DLE", group: "(G)I-DLE", album: "HANN", type: "title", rarity: "red", youtube: "https://youtu.be/OKNXn2qCEws", spotify: "" },
    { id: 23, genre: "kpop", title: "Senorita", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I Made", type: "title", rarity: "pink", youtube: "https://youtu.be/2cevbhEqQF4", spotify: "" },
    { id: 24, genre: "kpop", title: "Oh my god", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I Trust", type: "title", rarity: "red", youtube: "https://youtu.be/om3n2ni8luE", spotify: "" },
    { id: 25, genre: "kpop", title: "HWAA", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I Burn", type: "title", rarity: "red", youtube: "https://youtu.be/z3szNvgQxHo", spotify: "" },
    { id: 26, genre: "kpop", title: "TOMBOY", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I NEVER DIE", type: "title", rarity: "gold", youtube: "https://youtu.be/Jh4QFaPmdss", spotify: "" },
    { id: 27, genre: "kpop", title: "Nxde", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I love", type: "title", rarity: "gold", youtube: "https://youtu.be/fCO7f0SmrDc", spotify: "" },
    { id: 28, genre: "kpop", title: "Queencard", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I feel", type: "title", rarity: "gold", youtube: "https://youtu.be/7HDeem-JaSY", spotify: "" },
    { id: 29, genre: "kpop", title: "Super Lady", artist: "(G)I-DLE", group: "(G)I-DLE", album: "2", type: "title", rarity: "red", youtube: "https://youtu.be/6f3RzjXPQwA", spotify: "" },
    { id: 30, genre: "kpop", title: "Klaxon", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I SWAY", type: "title", rarity: "pink", youtube: "https://youtu.be/rTKqSmX9XhQ", spotify: "" },
    { id: 31, genre: "kpop", title: "Maze", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I Am", type: "b-side", rarity: "purple", youtube: "https://youtu.be/klKKrmRY2R8", spotify: "" },
    { id: 32, genre: "kpop", title: "What's in Your House?", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I Am", type: "b-side", rarity: "purple", youtube: "https://youtu.be/ehXwFRCvTa8", spotify: "" },
    { id: 33, genre: "kpop", title: "Put It Straight", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I Made", type: "b-side", rarity: "pink", youtube: "https://youtu.be/SBtF_e6XWnc", spotify: "" },
    { id: 34, genre: "kpop", title: "Maybe", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I Trust", type: "b-side", rarity: "purple", youtube: "https://youtu.be/k8pEDdNUvzI", spotify: "" },
    { id: 35, genre: "kpop", title: "Dahlia", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I Burn", type: "b-side", rarity: "red", youtube: "https://youtu.be/adl0yFg8Ntc", spotify: "" },
    { id: 36, genre: "kpop", title: "Already", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I NEVER DIE", type: "b-side", rarity: "pink", youtube: "https://youtu.be/_2iwrMT2r5s", spotify: "" },
    { id: 37, genre: "kpop", title: "Villain Dies", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I NEVER DIE", type: "b-side", rarity: "pink", youtube: "https://youtu.be/jYkvghyX_mo", spotify: "" },
    { id: 38, genre: "kpop", title: "Escape", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I NEVER DIE", type: "b-side", rarity: "purple", youtube: "https://youtu.be/7UQ7AVKsYvc", spotify: "" },
    { id: 39, genre: "kpop", title: "All Night", artist: "(G)I-DLE", group: "(G)I-DLE", album: "I feel", type: "b-side", rarity: "pink", youtube: "https://youtu.be/iOoeLYqx3yI", spotify: "" },
    { id: 40, genre: "kpop", title: "Fate", artist: "(G)I-DLE", group: "(G)I-DLE", album: "2", type: "b-side", rarity: "gold", youtube: "https://youtu.be/ATK7gAaZTOM", spotify: "" },

    // TWICE
    { id: 41, genre: "kpop", title: "Like OOH-AHH", artist: "TWICE", group: "TWICE", album: "The Story Begins", type: "title", rarity: "red", youtube: "https://youtu.be/904UMBcnaC4", spotify: "" },
    { id: 42, genre: "kpop", title: "CHEER UP", artist: "TWICE", group: "TWICE", album: "Page Two", type: "title", rarity: "gold", youtube: "https://youtu.be/8tgs9Oq-7a4", spotify: "" },
    { id: 43, genre: "kpop", title: "TT", artist: "TWICE", group: "TWICE", album: "TWICEcoaster: LANE 1", type: "title", rarity: "gold", youtube: "https://youtu.be/0kFysgVv9ZQ", spotify: "" },
    { id: 44, genre: "kpop", title: "KNOCK KNOCK", artist: "TWICE", group: "TWICE", album: "TWICEcoaster: LANE 2", type: "title", rarity: "red", youtube: "https://youtu.be/yi_OCnQIL_g", spotify: "" },
    { id: 45, genre: "kpop", title: "SIGNAL", artist: "TWICE", group: "TWICE", album: "Signal", type: "title", rarity: "red", youtube: "https://youtu.be/TRijPlol9D8", spotify: "" },
    { id: 46, genre: "kpop", title: "What is Love?", artist: "TWICE", group: "TWICE", album: "What is Love?", type: "title", rarity: "gold", youtube: "https://youtu.be/8FiRcFUurNE", spotify: "" },
    { id: 47, genre: "kpop", title: "Dance The Night Away", artist: "TWICE", group: "TWICE", album: "Summer Nights", type: "title", rarity: "red", youtube: "https://youtu.be/Fm5iP0S1z9w", spotify: "" },
    { id: 48, genre: "kpop", title: "YES or YES", artist: "TWICE", group: "TWICE", album: "YES or YES", type: "title", rarity: "pink", youtube: "https://youtu.be/mAKsZ26SabQ", spotify: "" },
    { id: 49, genre: "kpop", title: "FANCY", artist: "TWICE", group: "TWICE", album: "FANCY YOU", type: "title", rarity: "gold", youtube: "https://youtu.be/kOHB85vDuow", spotify: "" },
    { id: 50, genre: "kpop", title: "Feel Special", artist: "TWICE", group: "TWICE", album: "Feel Special", type: "title", rarity: "gold", youtube: "https://youtu.be/3ymwOvzhwHs", spotify: "" },
    { id: 51, genre: "kpop", title: "Like a Fool", artist: "TWICE", group: "TWICE", album: "The Story Begins", type: "b-side", rarity: "purple", youtube: "https://youtu.be/DFdjt6ykwTY", spotify: "" },
    { id: 52, genre: "kpop", title: "Touchdown", artist: "TWICE", group: "TWICE", album: "TWICEcoaster: LANE 1", type: "b-side", rarity: "pink", youtube: "https://youtu.be/a2rRdbSRbRM", spotify: "" },
    { id: 53, genre: "kpop", title: "1 to 10", artist: "TWICE", group: "TWICE", album: "TWICEcoaster: LANE 1", type: "b-side", rarity: "purple", youtube: "https://youtu.be/wXlrZpTWKgM", spotify: "" },
    { id: 54, genre: "kpop", title: "Turtle", artist: "TWICE", group: "TWICE", album: "TWICEcoaster: LANE 2", type: "b-side", rarity: "gold", youtube: "https://youtu.be/tVv_C2fYStU", spotify: "" },
    { id: 55, genre: "kpop", title: "WOW", artist: "TWICE", group: "TWICE", album: "TWICEcoaster: LANE 2", type: "b-side", rarity: "pink", youtube: "https://youtu.be/ngpGqFCioUI", spotify: "" },
    { id: 56, genre: "kpop", title: "HO!", artist: "TWICE", group: "TWICE", album: "Summer Nights", type: "b-side", rarity: "pink", youtube: "https://youtu.be/3pcCmShOGes", spotify: "" },
    { id: 57, genre: "kpop", title: "Shot Thru the Heart", artist: "TWICE", group: "TWICE", album: "Summer Nights", type: "b-side", rarity: "purple", youtube: "https://youtu.be/G0Rg1fOn9kk", spotify: "" },
    { id: 58, genre: "kpop", title: "LOVE FOOLISH", artist: "TWICE", group: "TWICE", album: "Feel Special", type: "b-side", rarity: "red", youtube: "https://youtu.be/PeFXRIJXYZo", spotify: "" },
    { id: 59, genre: "kpop", title: "UP NO MORE", artist: "TWICE", group: "TWICE", album: "Eyes wide open", type: "b-side", rarity: "red", youtube: "https://youtu.be/bq8kFdQbrNU", spotify: "" },
    { id: 60, genre: "kpop", title: "ICON", artist: "TWICE", group: "TWICE", album: "Formula of Love", type: "b-side", rarity: "gold", youtube: "https://youtu.be/wfXETdOzYos", spotify: "" },

    // IVE
    { id: 61, genre: "kpop", title: "ELEVEN", artist: "IVE", group: "IVE", album: "ELEVEN", type: "title", rarity: "gold", youtube: "https://youtu.be/--FmExEAsM8", spotify: "" },
    { id: 62, genre: "kpop", title: "LOVE DIVE", artist: "IVE", group: "IVE", album: "LOVE DIVE", type: "title", rarity: "gold", youtube: "https://youtu.be/Y8JFxS1HlDo", spotify: "" },
    { id: 63, genre: "kpop", title: "After LIKE", artist: "IVE", group: "IVE", album: "After LIKE", type: "title", rarity: "gold", youtube: "https://youtu.be/F0B7HDiY-10", spotify: "" },
    { id: 64, genre: "kpop", title: "I AM", artist: "IVE", group: "IVE", album: "I've IVE", type: "title", rarity: "gold", youtube: "https://youtu.be/6ZUIwj3FgUY", spotify: "" },
    { id: 65, genre: "kpop", title: "Baddie", artist: "IVE", group: "IVE", album: "I've Mine", type: "title", rarity: "red", youtube: "https://youtu.be/Da4P2uT4mVc", spotify: "" },
    { id: 66, genre: "kpop", title: "HEYA", artist: "IVE", group: "IVE", album: "IVE SWITCH", type: "title", rarity: "red", youtube: "https://youtu.be/07EzMbVH3QE", spotify: "" },
    { id: 67, genre: "kpop", title: "Accendio", artist: "IVE", group: "IVE", album: "IVE SWITCH", type: "title", rarity: "pink", youtube: "https://youtu.be/PGLx4V680J8", spotify: "" },
    { id: 68, genre: "kpop", title: "REBEL HEART", artist: "IVE", group: "IVE", album: "IVE EMPATHY", type: "title", rarity: "red", youtube: "https://youtu.be/g36q0ZLvygQ", spotify: "" },
    { id: 69, genre: "kpop", title: "ATTITUDE", artist: "IVE", group: "IVE", album: "IVE EMPATHY", type: "title", rarity: "pink", youtube: "https://youtu.be/38xYeot-ciM", spotify: "" },
    { id: 70, genre: "kpop", title: "XOXZ", artist: "IVE", group: "IVE", album: "IVE SECRET", type: "title", rarity: "red", youtube: "https://youtu.be/B1ShLiq3EVc", spotify: "" },
    { id: 71, genre: "kpop", title: "Take It", artist: "IVE", group: "IVE", album: "ELEVEN", type: "b-side", rarity: "purple", youtube: "https://youtu.be/4pjWi5POJvI", spotify: "" },
    { id: 72, genre: "kpop", title: "ROYAL", artist: "IVE", group: "IVE", album: "LOVE DIVE", type: "b-side", rarity: "red", youtube: "https://youtu.be/pXbugSyo0tI", spotify: "" },
    { id: 73, genre: "kpop", title: "My Satisfaction", artist: "IVE", group: "IVE", album: "After LIKE", type: "b-side", rarity: "red", youtube: "https://youtu.be/K_ONXvktaIY", spotify: "" },
    { id: 74, genre: "kpop", title: "Blue Blood", artist: "IVE", group: "IVE", album: "I've IVE", type: "b-side", rarity: "gold", youtube: "https://youtu.be/8ZcfwNisYso", spotify: "" },
    { id: 75, genre: "kpop", title: "Kitsch", artist: "IVE", group: "IVE", album: "I've IVE", type: "b-side", rarity: "red", youtube: "https://youtu.be/pG6iaOMV46I", spotify: "" },
    { id: 76, genre: "kpop", title: "Hypnosis", artist: "IVE", group: "IVE", album: "I've IVE", type: "b-side", rarity: "pink", youtube: "https://youtu.be/27Tvv1JE3QU", spotify: "" },
    { id: 77, genre: "kpop", title: "Holy Moly", artist: "IVE", group: "IVE", album: "I've Mine", type: "b-side", rarity: "pink", youtube: "https://youtu.be/YttVotuZ_Wo", spotify: "" },
    { id: 78, genre: "kpop", title: "Off The Record", artist: "IVE", group: "IVE", album: "I've Mine", type: "b-side", rarity: "red", youtube: "https://youtu.be/_ApV7Lm87cg", spotify: "" },
    { id: 79, genre: "kpop", title: "Either Way", artist: "IVE", group: "IVE", album: "I've Mine", type: "b-side", rarity: "pink", youtube: "https://youtu.be/_Hu4GYtye5U", spotify: "" },
    { id: 80, genre: "kpop", title: "Ice Queen", artist: "IVE", group: "IVE", album: "IVE SWITCH", type: "b-side", rarity: "purple", youtube: "https://youtu.be/dL5nxJHIlgU", spotify: "" },

    // NewJeans
    { id: 81, genre: "kpop", title: "Attention", artist: "NewJeans", group: "NewJeans", album: "New Jeans", type: "title", rarity: "gold", youtube: "https://youtu.be/js1CtxSY38I", spotify: "" },
    { id: 82, genre: "kpop", title: "Hype Boy", artist: "NewJeans", group: "NewJeans", album: "New Jeans", type: "title", rarity: "gold", youtube: "https://youtu.be/11cta61wi0g", spotify: "" },
    { id: 83, genre: "kpop", title: "Cookie", artist: "NewJeans", group: "NewJeans", album: "New Jeans", type: "title", rarity: "red", youtube: "https://youtu.be/VOmIplFAGeg", spotify: "" },
    { id: 84, genre: "kpop", title: "Ditto", artist: "NewJeans", group: "NewJeans", album: "OMG", type: "title", rarity: "gold", youtube: "https://youtu.be/pSUydWEqKwE", spotify: "" },
    { id: 85, genre: "kpop", title: "OMG", artist: "NewJeans", group: "NewJeans", album: "OMG", type: "title", rarity: "gold", youtube: "https://youtu.be/sVTy_wmn5SU", spotify: "" },
    { id: 86, genre: "kpop", title: "Super Shy", artist: "NewJeans", group: "NewJeans", album: "Get Up", type: "title", rarity: "gold", youtube: "https://youtu.be/ArmDp-zijuc", spotify: "" },
    { id: 87, genre: "kpop", title: "ETA", artist: "NewJeans", group: "NewJeans", album: "Get Up", type: "title", rarity: "red", youtube: "https://youtu.be/jOTfBlKSQYY", spotify: "" },
    { id: 88, genre: "kpop", title: "Cool With You", artist: "NewJeans", group: "NewJeans", album: "Get Up", type: "title", rarity: "red", youtube: "https://youtu.be/zsYSSVoQnP4", spotify: "" },
    { id: 89, genre: "kpop", title: "How Sweet", artist: "NewJeans", group: "NewJeans", album: "How Sweet", type: "title", rarity: "red", youtube: "https://youtu.be/Q3K0TOvTOno", spotify: "" },
    { id: 90, genre: "kpop", title: "Supernatural", artist: "NewJeans", group: "NewJeans", album: "Supernatural", type: "title", rarity: "gold", youtube: "https://youtu.be/ZncbtRo7RXs", spotify: "" },
    { id: 91, genre: "kpop", title: "Hurt", artist: "NewJeans", group: "NewJeans", album: "New Jeans", type: "b-side", rarity: "pink", youtube: "https://youtu.be/tVIXY14aJms", spotify: "" },
    { id: 92, genre: "kpop", title: "New Jeans", artist: "NewJeans", group: "NewJeans", album: "New Jeans", type: "b-side", rarity: "purple", youtube: "https://youtu.be/kcelgrGY1h8", spotify: "" },
    { id: 93, genre: "kpop", title: "ASAP", artist: "NewJeans", group: "NewJeans", album: "Get Up", type: "b-side", rarity: "pink", youtube: "https://youtu.be/dJdqn5v4Dkw", spotify: "" },
    { id: 94, genre: "kpop", title: "Get Up", artist: "NewJeans", group: "NewJeans", album: "Get Up", type: "b-side", rarity: "purple", youtube: "https://youtu.be/SXM1q0CTfew", spotify: "" },
    { id: 95, genre: "kpop", title: "Zero", artist: "NewJeans", group: "NewJeans", album: "Get Up", type: "b-side", rarity: "pink", youtube: "https://youtu.be/XIOoqJyx8E4", spotify: "" },
    { id: 96, genre: "kpop", title: "Gods", artist: "NewJeans", group: "NewJeans", album: "GODS", type: "b-side", rarity: "gold", youtube: "https://youtu.be/C3GouGa0noM", spotify: "" },
    { id: 97, genre: "kpop", title: "Right Now", artist: "NewJeans", group: "NewJeans", album: "Supernatural", type: "b-side", rarity: "pink", youtube: "https://youtu.be/m6pTbEz4w3o", spotify: "" },
    { id: 98, genre: "kpop", title: "Bubble Gum", artist: "NewJeans", group: "NewJeans", album: "How Sweet", type: "b-side", rarity: "red", youtube: "https://youtu.be/ft70sAYrFyY", spotify: "" },
    { id: 99, genre: "kpop", title: "Heavy Serenade", artist: "NMIXX", group: "NMIXX", album: "HEAVY SERENADE", type: "title", rarity: "gold", youtube: "https://youtu.be/6Ycn9qZK09I", spotify: "" },
    { id: 100, genre: "kpop", title: "Blue Valentine", artist: "NMIXX", group: "NMIXX", album: "BLUE VALENTINE", type: "title", rarity: "gold", youtube: "https://youtu.be/EmeW6li6bbo", spotify: "" },


    /* =====================================================
   V-POP (50 Bài)
===================================================== */

    { id: 101, genre: "vpop", title: "Waiting For You", artist: "MONO", group: "MONO", album: "22", type: "title", rarity: "gold", youtube: "https://youtu.be/okz5RIZRT0U", spotify: "" },
    { id: 102, genre: "vpop", title: "Anh Nhà Ở Đâu Thế", artist: "AMEE", group: "AMEE", album: "dreAMEE", type: "title", rarity: "gold", youtube: "https://youtu.be/iE52-XXnQqs", spotify: "" },
    { id: 103, genre: "vpop", title: "Nơi Này Có Anh", artist: "Sơn Tùng M-TP", group: "Sơn Tùng M-TP", album: "m-tp M-TP", type: "title", rarity: "gold", youtube: "https://youtu.be/FN7ALfpGxiI", spotify: "" },
    { id: 104, genre: "vpop", title: "Hãy Trao Cho Anh", artist: "Sơn Tùng M-TP", group: "Sơn Tùng M-TP", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/knW7-x7Y7RE", spotify: "" },
    { id: 105, genre: "vpop", title: "Lạc Trôi", artist: "Sơn Tùng M-TP", group: "Sơn Tùng M-TP", album: "m-tp M-TP", type: "title", rarity: "gold", youtube: "https://youtu.be/Llw9Q6akRo4", spotify: "" },
    { id: 106, genre: "vpop", title: "Chúng Ta Không Thuộc Về Nhau", artist: "Sơn Tùng M-TP", group: "Sơn Tùng M-TP", album: "m-tp M-TP", type: "title", rarity: "gold", youtube: "https://youtu.be/qGRU3sRbaYw", spotify: "" },
    { id: 107, genre: "vpop", title: "Muộn Rồi Mà Sao Còn", artist: "Sơn Tùng M-TP", group: "Sơn Tùng M-TP", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/xypzmu5mMPY", spotify: "" },
    { id: 108, genre: "vpop", title: "Có Chắc Yêu Là Đây", artist: "Sơn Tùng M-TP", group: "Sơn Tùng M-TP", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/6t-MjBazs3o", spotify: "" },
    { id: 109, genre: "vpop", title: "Đừng Làm Trái Tim Anh Đau", artist: "Sơn Tùng M-TP", group: "Sơn Tùng M-TP", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/abPmZCZZrFA", spotify: "" },
    { id: 110, genre: "vpop", title: "Buông Đôi Tay Nhau Ra", artist: "Sơn Tùng M-TP", group: "Sơn Tùng M-TP", album: "m-tp M-TP", type: "title", rarity: "red", youtube: "https://youtu.be/LCyo565N_5w", spotify: "" },

    { id: 111, genre: "vpop", title: "Chạy Ngay Đi", artist: "Sơn Tùng M-TP", group: "Sơn Tùng M-TP", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/32sYGCOYJUM", spotify: "" },
    { id: 112, genre: "vpop", title: "Em Của Ngày Hôm Qua", artist: "Sơn Tùng M-TP", group: "Sơn Tùng M-TP", album: "m-tp M-TP", type: "title", rarity: "gold", youtube: "https://youtu.be/5iMx3tlpFeY", spotify: "" },
    { id: 113, genre: "vpop", title: "Chúng Ta Của Hiện Tại", artist: "Sơn Tùng M-TP", group: "Sơn Tùng M-TP", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/psZ1g9fMfeo", spotify: "" },
    { id: 114, genre: "vpop", title: "Chúng Ta Của Tương Lai", artist: "Sơn Tùng M-TP", group: "Sơn Tùng M-TP", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/zoEtcR5EW08", spotify: "" },
    { id: 115, genre: "vpop", title: "Chắc Ai Đó Sẽ Về", artist: "Sơn Tùng M-TP", group: "Sơn Tùng M-TP", album: "m-tp M-TP", type: "title", rarity: "gold", youtube: "https://youtu.be/H-fI_h_pXw8", spotify: "" },
    { id: 116, genre: "vpop", title: "Nắng Ấm Xa Dần", artist: "Sơn Tùng M-TP", group: "Sơn Tùng M-TP", album: "m-tp M-TP", type: "title", rarity: "red", youtube: "https://youtu.be/488ceQWoGGw", spotify: "" },
    { id: 117, genre: "vpop", title: "Âm Thầm Bên Em", artist: "Sơn Tùng M-TP", group: "Sơn Tùng M-TP", album: "m-tp M-TP", type: "title", rarity: "red", youtube: "https://youtu.be/30KI5SuECuc", spotify: "" },
    { id: 118, genre: "vpop", title: "Ấn Nút Nhớ… Thả Giấc Mơ", artist: "Sơn Tùng M-TP", group: "Sơn Tùng M-TP", album: "m-tp M-TP", type: "title", rarity: "red", youtube: "https://youtu.be/2jeqQ6Py-o8", spotify: "" },

    { id: 119, genre: "vpop", title: "Sau Tất Cả", artist: "ERIK", group: "ERIK", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/wHF3Jv6Gk2o", spotify: "" },
    { id: 120, genre: "vpop", title: "Em Không Sai, Chúng Ta Sai", artist: "ERIK", group: "ERIK", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/iwGuiSnr2Qc", spotify: "" },
    { id: 121, genre: "vpop", title: "Bốn Chữ Lắm", artist: "Trúc Nhân", group: "Trúc Nhân", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/i724lraI93s", spotify: "" },
    { id: 122, genre: "vpop", title: "Sáng Mắt Chưa?", artist: "Trúc Nhân", group: "Trúc Nhân", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/rDhx4ejrPPA", spotify: "" },
    { id: 123, genre: "vpop", title: "AIIII Chuyện Cũ Bán Hông?", artist: "Trúc Nhân", group: "Trúc Nhân", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/vPDVFJO17Ps", spotify: "" },
    { id: 124, genre: "vpop", title: "Thật Bất Ngờ", artist: "Trúc Nhân", group: "Trúc Nhân", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/YUAmi7Q2F0Y", spotify: "" },
    { id: 125, genre: "vpop", title: "Lớn Rồi Còn Khóc Nhè", artist: "Trúc Nhân", group: "Trúc Nhân", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/pFSQh_5QE40", spotify: "" },
    { id: 126, genre: "vpop", title: "Có Không Giữ Mất Đừng Tìm", artist: "Trúc Nhân", group: "Trúc Nhân", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/kdVeYgGtO3Q", spotify: "" },
    { id: 127, genre: "vpop", title: "Người Ta Có Thương Mình Đâu", artist: "Trúc Nhân", group: "Trúc Nhân", album: "Single", type: "title", rarity: "pink", youtube: "https://youtu.be/Ya-btLv0WG0", spotify: "" },
    { id: 128, genre: "vpop", title: "Vạn Sự Như Ý", artist: "Trúc Nhân", group: "Trúc Nhân", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/hjYOanJelUs", spotify: "" },

    { id: 129, genre: "vpop", title: "Vợ Người Ta", artist: "Phan Mạnh Quỳnh", group: "Phan Mạnh Quỳnh", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/eyFP5s403jY", spotify: "" },
    { id: 130, genre: "vpop", title: "Hãy Ra Khỏi Người Đó Đi", artist: "Phan Mạnh Quỳnh", group: "Phan Mạnh Quỳnh", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/PXyXzHIZlBo", spotify: "" },
    { id: 131, genre: "vpop", title: "Nhạt", artist: "Phan Mạnh Quỳnh", group: "Phan Mạnh Quỳnh", album: "Single", type: "title", rarity: "pink", youtube: "https://youtu.be/M8U7PR6fQNA", spotify: "" },
    { id: 132, genre: "vpop", title: "Có Chàng Trai Viết Lên Cây", artist: "Phan Mạnh Quỳnh", group: "Phan Mạnh Quỳnh", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/EUEUZDV-in0", spotify: "" },
    { id: 133, genre: "vpop", title: "Sau Lời Từ Khước", artist: "Phan Mạnh Quỳnh", group: "Phan Mạnh Quỳnh", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/mzqvF_rIOx8", spotify: "" },
    { id: 134, genre: "vpop", title: "Khi Người Mình Yêu Khóc", artist: "Phan Mạnh Quỳnh", group: "Phan Mạnh Quỳnh", album: "Single", type: "title", rarity: "pink", youtube: "https://youtu.be/0zMI3X9_hb0", spotify: "" },
    { id: 135, genre: "vpop", title: "Đàn Ông Không Nói", artist: "Phan Mạnh Quỳnh", group: "Phan Mạnh Quỳnh", album: "Single", type: "title", rarity: "pink", youtube: "https://youtu.be/uxCok1PhHr8", spotify: "" },
    { id: 136, genre: "vpop", title: "Tri Kỷ", artist: "Phan Mạnh Quỳnh", group: "Phan Mạnh Quỳnh", album: "Single", type: "title", rarity: "pink", youtube: "https://youtu.be/7K3tW1tWIro", spotify: "" },

    { id: 137, genre: "vpop", title: "Bùa Yêu", artist: "Bích Phương", group: "Bích Phương", album: "Dramatic", type: "title", rarity: "gold", youtube: "https://youtu.be/FkOt19CUC30", spotify: "" },
    { id: 138, genre: "vpop", title: "Bao Giờ Lấy Chồng", artist: "Bích Phương", group: "Bích Phương", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/Hzbr4jMxvBk", spotify: "" },
    { id: 139, genre: "vpop", title: "Tình Yêu Màu Nắng", artist: "Đoàn Thúy Trang ft. BigDaddy", group: "Đoàn Thúy Trang", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/D-6JDufCJ1Y", spotify: "" },
    { id: 140, genre: "vpop", title: "Em Gì Ơi", artist: "K-ICM & Jack", group: "K-ICM & Jack", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/cBClD7jylos", spotify: "" },
    { id: 141, genre: "vpop", title: "Bạc Phận", artist: "K-ICM & Jack", group: "K-ICM & Jack", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/WX7dUj14Z00", spotify: "" },
    { id: 142, genre: "vpop", title: "Sóng Gió", artist: "K-ICM & Jack", group: "K-ICM & Jack", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/j8U06veqxdU", spotify: "" },
    { id: 143, genre: "vpop", title: "Buồn Của Anh", artist: "K-ICM & ĐạtG", group: "K-ICM", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/1-Zee9ZJH7o", spotify: "" },
    { id: 144, genre: "vpop", title: "Thanh Xuân", artist: "Da LAB", group: "Da LAB", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/GgQFO8dL5XQ", spotify: "" },
    { id: 145, genre: "vpop", title: "Gác Lại Âu Lo", artist: "Da LAB ft. Miu Lê", group: "Da LAB", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/ECxVfrwwTp0", spotify: "" },
    { id: 146, genre: "vpop", title: "N-SAO?", artist: "Suboi", group: "Suboi", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/ulECLsjJCKE", spotify: "" },
    { id: 147, genre: "vpop", title: "Yêu 5", artist: "Rhymastic", group: "Rhymastic", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/fRAr0pj0gGE", spotify: "" },
    { id: 148, genre: "vpop", title: "Mượn Rượu Tỏ Tình", artist: "BigDaddy & Emily", group: "BigDaddy & Emily", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/aGUQsb31TEw", spotify: "" },
    { id: 149, genre: "vpop", title: "Người Im Lặng Gặp Người Hay Nói", artist: "HIEUTHUHAI", group: "HIEUTHUHAI", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/8sVtL0o-v7U", spotify: "" },
    { id: 150, genre: "vpop", title: "Túy Âm", artist: "Xesi, Masew, Nhatnguyen", group: "Xesi", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/VIDzyOAmbeo", spotify: "" },

    /* =====================================================
   RAP VIỆT (50 Bài)
===================================================== */

    { id: 151, genre: "rapviet", title: "Ngủ Một Mình", artist: "HIEUTHUHAI, Negav", group: "RAP VIỆT", album: "Ai Cũng Phải Bắt Đầu Từ Đâu Đó", type: "title", rarity: "gold", youtube: "https://youtu.be/pM36Dq77-J8" },
    { id: 152, genre: "rapviet", title: "Không Thể Say", artist: "HIEUTHUHAI", group: "RAP VIỆT", album: "Ai Cũng Phải Bắt Đầu Từ Đâu Đó", type: "title", rarity: "red", youtube: "https://youtu.be/oX632wGz7R8" },
    { id: 153, genre: "rapviet", title: "Mang Tiền Về Cho Mẹ", artist: "Đen, Nguyên Thảo", group: "RAP VIỆT", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/UVbjP5U-Rng" },
    { id: 154, genre: "rapviet", title: "Trốn Tìm", artist: "Đen, MTV Band", group: "RAP VIỆT", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/ws2K-T6jQEA" },
    { id: 155, genre: "rapviet", title: "Bài Này Chill Phết", artist: "Đen, MIN", group: "RAP VIỆT", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/1mE-F8pUXXU" },
    { id: 156, genre: "rapviet", title: "Hai Triệu Năm", artist: "Đen, Biên", group: "RAP VIỆT", album: "Single", type: "title", rarity: "pink", youtube: "https://youtu.be/G2_Jj9mZ6Y8" },
    { id: 157, genre: "rapviet", title: "Chìm Sâu", artist: "MCK, Trung Trần", group: "RAP VIỆT", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/jJ4X4s8oHxE" },
    { id: 158, genre: "rapviet", title: "Tại Vì Sao", artist: "MCK", group: "RAP VIỆT", album: "99%", type: "title", rarity: "red", youtube: "https://youtu.be/XlYyA0BvI68" },
    { id: 159, genre: "rapviet", title: "Anh Đã Ổn Hơn", artist: "MCK", group: "RAP VIỆT", album: "99%", type: "title", rarity: "pink", youtube: "https://youtu.be/x338wz1aHMI" },
    { id: 160, genre: "rapviet", title: "Nếu Lúc Đó", artist: "tlinh, 2pillz", group: "RAP VIỆT", album: "ái", type: "title", rarity: "gold", youtube: "https://youtu.be/2cZ22tX16E4" },
    { id: 161, genre: "rapviet", title: "Gái Độc Thân", artist: "tlinh", group: "RAP VIỆT", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/kFJd7U7vQ3o" },
    { id: 162, genre: "rapviet", title: "Bigcityboi", artist: "Binz, Touliver", group: "RAP VIỆT", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/W8s55WJtqU4" },
    { id: 163, genre: "rapviet", title: "Don't Break My Heart", artist: "Binz, Touliver", group: "RAP VIỆT", album: "Single", type: "title", rarity: "pink", youtube: "https://youtu.be/6E9XfX8Yv9c" },
    { id: 164, genre: "rapviet", title: "Ex's Hate Me", artist: "B Ray, Masew, AMEE", group: "RAP VIỆT", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/95ahbau-rJk" },
    { id: 165, genre: "rapviet", title: "Con Trai Cưng", artist: "B Ray", group: "RAP VIỆT", album: "Single", type: "title", rarity: "pink", youtube: "https://youtu.be/L1XQYm3j3Qo" },
    { id: 166, genre: "rapviet", title: "Người Lạ Ơi", artist: "Karik, Orange, Superbrothers", group: "RAP VIỆT", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/2w2G3f2qXq8" },
    { id: 167, genre: "rapviet", title: "Quan Trọng Là Thần Thái", artist: "Only C, Karik", group: "RAP VIỆT", album: "Single", type: "title", rarity: "purple", youtube: "https://youtu.be/d4JbU5M2Q_4" },
    { id: 168, genre: "rapviet", title: "N-SAO?", artist: "Suboi", group: "RAP VIỆT", album: "No-Ne", type: "title", rarity: "red", youtube: "https://youtu.be/ulECLsjJCKE" },
    { id: 169, genre: "rapviet", title: "Yêu 5", artist: "Rhymastic", group: "RAP VIỆT", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/fRAr0pj0gGE" },
    { id: 170, genre: "rapviet", title: "Nến Và Hoa", artist: "Rhymastic", group: "RAP VIỆT", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/7K9cQx1_uV8" },
    { id: 171, genre: "rapviet", title: "Mượn Rượu Tỏ Tình", artist: "BigDaddy, Emily", group: "RAP VIỆT", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/aGUQsb31TEw" },
    { id: 172, genre: "rapviet", title: "Túy Âm", artist: "Xesi, Masew, Nhật Nguyễn", group: "RAP VIỆT", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/VIDzyOAmbeo" },
    { id: 173, genre: "rapviet", title: "Vaicaunoicokhiennguoithaydoi", artist: "GREY D, tlinh", group: "RAP VIỆT", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/1O_uKOfWnI8" },
    { id: 174, genre: "rapviet", title: "Gác Lại Âu Lo", artist: "Da LAB", group: "RAP VIỆT", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/ECxVfrwwTp0" },
    { id: 175, genre: "rapviet", title: "Chúng Ta Không Thuộc Về Nhau", artist: "Sơn Tùng M-TP", group: "RAP VIỆT", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/qGRU3sRbaYw" },
    { id: 176, genre: "rapviet", title: "Hãy Trao Cho Anh", artist: "Sơn Tùng M-TP, Snoop Dogg", group: "RAP VIỆT", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/knW7-x7Y7RE" },
    { id: 177, genre: "rapviet", title: "Đưa Em Về Nhà", artist: "GREY D, Chillies", group: "RAP VIỆT", album: "Single", type: "title", rarity: "pink", youtube: "https://youtu.be/90089t_Z7yQ" },
    { id: 178, genre: "rapviet", title: "Buồn Của Anh", artist: "K-ICM, Đạt G, Masew", group: "RAP VIỆT", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/1-Zee9ZJH7o" },
    { id: 179, genre: "rapviet", title: "Bạc Phận", artist: "K-ICM, JACK", group: "RAP VIỆT", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/WX7dUj14Z00" },
    { id: 180, genre: "rapviet", title: "Sóng Gió", artist: "K-ICM, JACK", group: "RAP VIỆT", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/j8U06veqxdU" },
    { id: 181, genre: "rapviet", title: "Em Gì Ơi", artist: "K-ICM, JACK", group: "RAP VIỆT", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/cBClD7jylos" },
    { id: 182, genre: "rapviet", title: "Hãy Trao Cho Anh", artist: "Sơn Tùng M-TP, Snoop Dogg", group: "RAP VIỆT", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/knW7-x7Y7RE" },
    { id: 183, genre: "rapviet", title: "Chúng Ta Không Thuộc Về Nhau", artist: "Sơn Tùng M-TP", group: "RAP VIỆT", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/qGRU3sRbaYw" },
    { id: 184, genre: "rapviet", title: "Chạy Ngay Đi", artist: "Sơn Tùng M-TP", group: "RAP VIỆT", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/32sYGCOYJUM" },
    { id: 185, genre: "rapviet", title: "Người Im Lặng Gặp Người Hay Nói", artist: "HIEUTHUHAI", group: "RAP VIỆT", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/8sVtL0o-v7U" },
    { id: 186, genre: "rapviet", title: "Mượn Rượu Tỏ Tình", artist: "BigDaddy, Emily", group: "RAP VIỆT", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/aGUQsb31TEw" },
    { id: 187, genre: "rapviet", title: "N-SAO?", artist: "Suboi", group: "RAP VIỆT", album: "No-Ne", type: "title", rarity: "red", youtube: "https://youtu.be/ulECLsjJCKE" },
    { id: 188, genre: "rapviet", title: "Yêu 5", artist: "Rhymastic", group: "RAP VIỆT", album: "Single", type: "title", rarity: "gold", youtube: "https://youtu.be/fRAr0pj0gGE" },
    { id: 189, genre: "rapviet", title: "Bùa Yêu", artist: "Bích Phương", group: "RAP VIỆT", album: "Dramatic", type: "title", rarity: "red", youtube: "https://youtu.be/FkOt19CUC30" },
    { id: 190, genre: "rapviet", title: "Anh Nhà Ở Đâu Thế", artist: "AMEE, B Ray", group: "RAP VIỆT", album: "dreAMEE", type: "title", rarity: "red", youtube: "https://youtu.be/iE52-XXnQqs" },
    { id: 191, genre: "rapviet", title: "Tình Yêu Màu Nắng", artist: "Đoàn Thúy Trang, BigDaddy", group: "RAP VIỆT", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/D-6JDufCJ1Y" },
    { id: 192, genre: "rapviet", title: "AIIII Chuyện Cũ Bán Hông?", artist: "Trúc Nhân", group: "RAP VIỆT", album: "Single", type: "title", rarity: "pink", youtube: "https://youtu.be/vPDVFJO17Ps" },
    { id: 193, genre: "rapviet", title: "Sáng Mắt Chưa?", artist: "Trúc Nhân", group: "RAP VIỆT", album: "Single", type: "title", rarity: "pink", youtube: "https://youtu.be/rDhx4ejrPPA" },
    { id: 194, genre: "rapviet", title: "Người Ta Có Thương Mình Đâu", artist: "Trúc Nhân", group: "RAP VIỆT", album: "Single", type: "title", rarity: "purple", youtube: "https://youtu.be/Ya-btLv0WG0" },
    { id: 195, genre: "rapviet", title: "Có Không Giữ Mất Đừng Tìm", artist: "Trúc Nhân", group: "RAP VIỆT", album: "Single", type: "title", rarity: "purple", youtube: "https://youtu.be/kdVeYgGtO3Q" },
    { id: 196, genre: "rapviet", title: "Vạn Sự Như Ý", artist: "Trúc Nhân", group: "RAP VIỆT", album: "Single", type: "title", rarity: "pink", youtube: "https://youtu.be/hjYOanJelUs" },
    { id: 197, genre: "rapviet", title: "Khi Người Mình Yêu Khóc", artist: "Phan Mạnh Quỳnh", group: "RAP VIỆT", album: "Single", type: "title", rarity: "purple", youtube: "https://youtu.be/0zMI3X9_hb0" },
    { id: 198, genre: "rapviet", title: "Tri Kỷ", artist: "Phan Mạnh Quỳnh", group: "RAP VIỆT", album: "Single", type: "title", rarity: "purple", youtube: "https://youtu.be/7K3tW1tWIro" },
    { id: 199, genre: "rapviet", title: "Đàn Ông Không Nói", artist: "Phan Mạnh Quỳnh", group: "RAP VIỆT", album: "Single", type: "title", rarity: "purple", youtube: "https://youtu.be/uxCok1PhHr8" },
    { id: 200, genre: "rapviet", title: "Em iu", artist: "Andree Right Hand, Wxrdie, Bình Gold, 2pillz", group: "RAP VIỆT", album: "Single", type: "title", rarity: "red", youtube: "https://youtu.be/p7YGAKeDPkM" },

    /* =====================================================
   US-UK (50 Bài)
===================================================== */

    { id: 201, genre: "usuk", title: "Cruel Summer", artist: "Taylor Swift", group: "Taylor Swift", album: "Lover", type: "title", rarity: "gold", youtube: "https://youtu.be/ic8j13piAhQ", spotify: "" },
    { id: 202, genre: "usuk", title: "Anti-Hero", artist: "Taylor Swift", group: "Taylor Swift", album: "Midnights", type: "title", rarity: "gold", youtube: "https://youtu.be/b1kbLwvqugk", spotify: "" },
    { id: 203, genre: "usuk", title: "Blank Space", artist: "Taylor Swift", group: "Taylor Swift", album: "1989", type: "title", rarity: "gold", youtube: "https://youtu.be/e-ORhEE9VVg", spotify: "" },
    { id: 204, genre: "usuk", title: "Blinding Lights", artist: "The Weeknd", group: "The Weeknd", album: "After Hours", type: "title", rarity: "gold", youtube: "https://youtu.be/4NRXx6U8ABQ", spotify: "" },
    { id: 205, genre: "usuk", title: "Starboy", artist: "The Weeknd ft. Daft Punk", group: "The Weeknd", album: "Starboy", type: "title", rarity: "gold", youtube: "https://youtu.be/34Na4j8HLjc", spotify: "" },
    { id: 206, genre: "usuk", title: "Save Your Tears", artist: "The Weeknd", group: "The Weeknd", album: "After Hours", type: "title", rarity: "gold", youtube: "https://youtu.be/XXYlFuWEuKI", spotify: "" },
    { id: 207, genre: "usuk", title: "Call Out My Name", artist: "The Weeknd", group: "The Weeknd", album: "My Dear Melancholy,", type: "title", rarity: "red", youtube: "https://youtu.be/M4ZoCHID9GI", spotify: "" },
    { id: 208, genre: "usuk", title: "Die For You", artist: "The Weeknd", group: "The Weeknd", album: "Starboy", type: "title", rarity: "red", youtube: "https://youtu.be/uPD0QOGTmMI", spotify: "" },

    { id: 209, genre: "usuk", title: "Levitating", artist: "Dua Lipa", group: "Dua Lipa", album: "Future Nostalgia", type: "title", rarity: "gold", youtube: "https://youtu.be/TUVcZfQe-Kw", spotify: "" },
    { id: 210, genre: "usuk", title: "Don't Start Now", artist: "Dua Lipa", group: "Dua Lipa", album: "Future Nostalgia", type: "title", rarity: "gold", youtube: "https://youtu.be/oygrmJFKYZY", spotify: "" },
    { id: 211, genre: "usuk", title: "New Rules", artist: "Dua Lipa", group: "Dua Lipa", album: "Dua Lipa", type: "title", rarity: "gold", youtube: "https://youtu.be/k2qgadSvNyU", spotify: "" },
    { id: 212, genre: "usuk", title: "Houdini", artist: "Dua Lipa", group: "Dua Lipa", album: "Radical Optimism", type: "title", rarity: "red", youtube: "https://youtu.be/suAR1PYFNYA", spotify: "" },

    { id: 213, genre: "usuk", title: "we can't be friends (wait for your love)", artist: "Ariana Grande", group: "Ariana Grande", album: "eternal sunshine", type: "title", rarity: "gold", youtube: "https://youtu.be/KNtJGQkC-WI", spotify: "" },
    { id: 214, genre: "usuk", title: "7 rings", artist: "Ariana Grande", group: "Ariana Grande", album: "thank u, next", type: "title", rarity: "gold", youtube: "https://youtu.be/QYh6mYIJG2Y", spotify: "" },
    { id: 215, genre: "usuk", title: "Into You", artist: "Ariana Grande", group: "Ariana Grande", album: "Dangerous Woman", type: "title", rarity: "gold", youtube: "https://youtu.be/1ekZevXapUg", spotify: "" },
    { id: 216, genre: "usuk", title: "positions", artist: "Ariana Grande", group: "Ariana Grande", album: "Positions", type: "title", rarity: "red", youtube: "https://youtu.be/tcYodQoapMg", spotify: "" },

    { id: 217, genre: "usuk", title: "Uptown Funk", artist: "Mark Ronson ft. Bruno Mars", group: "Bruno Mars", album: "Uptown Special", type: "title", rarity: "gold", youtube: "https://youtu.be/OPf0YbXqDm0", spotify: "" },
    { id: 218, genre: "usuk", title: "That's What I Like", artist: "Bruno Mars", group: "Bruno Mars", album: "24K Magic", type: "title", rarity: "gold", youtube: "https://youtu.be/PMivT7MJ41M", spotify: "" },
    { id: 219, genre: "usuk", title: "Grenade", artist: "Bruno Mars", group: "Bruno Mars", album: "Doo-Wops & Hooligans", type: "title", rarity: "red", youtube: "https://youtu.be/SR6iYWJxHqs", spotify: "" },
    { id: 220, genre: "usuk", title: "Just the Way You Are", artist: "Bruno Mars", group: "Bruno Mars", album: "Doo-Wops & Hooligans", type: "title", rarity: "gold", youtube: "https://youtu.be/LjhCEhWiKXk", spotify: "" },
    { id: 221, genre: "usuk", title: "Locked Out of Heaven", artist: "Bruno Mars", group: "Bruno Mars", album: "Unorthodox Jukebox", type: "title", rarity: "gold", youtube: "https://youtu.be/e-fA-gBCkj0", spotify: "" },

    { id: 222, genre: "usuk", title: "bad guy", artist: "Billie Eilish", group: "Billie Eilish", album: "WHEN WE ALL FALL ASLEEP, WHERE DO WE GO?", type: "title", rarity: "gold", youtube: "https://youtu.be/DyDfgMOUjCI", spotify: "" },
    { id: 223, genre: "usuk", title: "lovely", artist: "Billie Eilish, Khalid", group: "Billie Eilish", album: "13 Reasons Why", type: "title", rarity: "gold", youtube: "https://youtu.be/V1Pl8CzNzCw", spotify: "" },
    { id: 224, genre: "usuk", title: "Happier Than Ever", artist: "Billie Eilish", group: "Billie Eilish", album: "Happier Than Ever", type: "title", rarity: "red", youtube: "https://youtu.be/5GJWxDKyk3A", spotify: "" },
    { id: 225, genre: "usuk", title: "BIRDS OF A FEATHER", artist: "Billie Eilish", group: "Billie Eilish", album: "HIT ME HARD AND SOFT", type: "title", rarity: "gold", youtube: "https://youtu.be/d5gfp_lNQzc", spotify: "" },

    { id: 226, genre: "usuk", title: "drivers license", artist: "Olivia Rodrigo", group: "Olivia Rodrigo", album: "SOUR", type: "title", rarity: "gold", youtube: "https://youtu.be/ZmDBbnmKpqQ", spotify: "" },
    { id: 227, genre: "usuk", title: "vampire", artist: "Olivia Rodrigo", group: "Olivia Rodrigo", album: "GUTS", type: "title", rarity: "gold", youtube: "https://youtu.be/RlPNh_PBZb4", spotify: "" },
    { id: 228, genre: "usuk", title: "good 4 u", artist: "Olivia Rodrigo", group: "Olivia Rodrigo", album: "SOUR", type: "title", rarity: "gold", youtube: "https://youtu.be/gNi_6U5Pm_o", spotify: "" },
    { id: 229, genre: "usuk", title: "deja vu", artist: "Olivia Rodrigo", group: "Olivia Rodrigo", album: "SOUR", type: "title", rarity: "red", youtube: "https://youtu.be/cii6ruuycQA", spotify: "" },

    { id: 230, genre: "usuk", title: "Shape of You", artist: "Ed Sheeran", group: "Ed Sheeran", album: "÷", type: "title", rarity: "gold", youtube: "https://youtu.be/JGwWNGJdvx8", spotify: "" },
    { id: 231, genre: "usuk", title: "Bad Habits", artist: "Ed Sheeran", group: "Ed Sheeran", album: "=", type: "title", rarity: "red", youtube: "https://youtu.be/orJSJGHjBLI", spotify: "" },
    { id: 232, genre: "usuk", title: "Perfect", artist: "Ed Sheeran", group: "Ed Sheeran", album: "÷", type: "title", rarity: "gold", youtube: "https://youtu.be/2Vv-BfVoq4g", spotify: "" },
    { id: 233, genre: "usuk", title: "Photograph", artist: "Ed Sheeran", group: "Ed Sheeran", album: "x", type: "title", rarity: "gold", youtube: "https://youtu.be/nSDgHBxUbVQ", spotify: "" },

    { id: 234, genre: "usuk", title: "As It Was", artist: "Harry Styles", group: "Harry Styles", album: "Harry's House", type: "title", rarity: "gold", youtube: "https://youtu.be/H5v3kku4y6Q", spotify: "" },
    { id: 235, genre: "usuk", title: "Watermelon Sugar", artist: "Harry Styles", group: "Harry Styles", album: "Fine Line", type: "title", rarity: "gold", youtube: "https://youtu.be/E07s5ZYygMg", spotify: "" },
    { id: 236, genre: "usuk", title: "Sign of the Times", artist: "Harry Styles", group: "Harry Styles", album: "Harry Styles", type: "title", rarity: "red", youtube: "https://youtu.be/qN4ooNx77u0", spotify: "" },

    { id: 237, genre: "usuk", title: "Peaches", artist: "Justin Bieber ft. Daniel Caesar, Giveon", group: "Justin Bieber", album: "Justice", type: "title", rarity: "gold", youtube: "https://youtu.be/tQ0yjYUFKAE", spotify: "" },
    { id: 238, genre: "usuk", title: "Sorry", artist: "Justin Bieber", group: "Justin Bieber", album: "Purpose", type: "title", rarity: "gold", youtube: "https://youtu.be/fRh_vgS2dFE", spotify: "" },
    { id: 239, genre: "usuk", title: "Love Yourself", artist: "Justin Bieber", group: "Justin Bieber", album: "Purpose", type: "title", rarity: "gold", youtube: "https://youtu.be/oyEuk8j8imI", spotify: "" },

    { id: 240, genre: "usuk", title: "Hello", artist: "Adele", group: "Adele", album: "25", type: "title", rarity: "gold", youtube: "https://youtu.be/YQHsXMglC9A", spotify: "" },
    { id: 241, genre: "usuk", title: "Someone Like You", artist: "Adele", group: "Adele", album: "21", type: "title", rarity: "gold", youtube: "https://youtu.be/hLQl3WQQoQ0", spotify: "" },
    { id: 242, genre: "usuk", title: "Rolling in the Deep", artist: "Adele", group: "Adele", album: "21", type: "title", rarity: "gold", youtube: "https://youtu.be/rYEDA3JcQqw", spotify: "" },
    { id: 243, genre: "usuk", title: "Easy On Me", artist: "Adele", group: "Adele", album: "30", type: "title", rarity: "red", youtube: "https://youtu.be/U3ASj1L6_sY", spotify: "" },

    { id: 244, genre: "usuk", title: "Flowers", artist: "Miley Cyrus", group: "Miley Cyrus", album: "Endless Summer Vacation", type: "title", rarity: "gold", youtube: "https://youtu.be/G7KNmW9a75Y", spotify: "" },
    { id: 245, genre: "usuk", title: "Roar", artist: "Katy Perry", group: "Katy Perry", album: "Prism", type: "title", rarity: "gold", youtube: "https://youtu.be/CevxZvSJLk8", spotify: "" },
    { id: 246, genre: "usuk", title: "Shallow", artist: "Lady Gaga, Bradley Cooper", group: "Lady Gaga", album: "A Star Is Born", type: "title", rarity: "gold", youtube: "https://youtu.be/bo_efYhYU2A", spotify: "" },
    { id: 247, genre: "usuk", title: "Sugar", artist: "Maroon 5", group: "Maroon 5", album: "V", type: "title", rarity: "gold", youtube: "https://youtu.be/09R8_2nJtjg", spotify: "" },
    { id: 248, genre: "usuk", title: "Sunflower", artist: "Post Malone, Swae Lee", group: "Post Malone", album: "Spider-Man: Into the Spider-Verse", type: "title", rarity: "gold", youtube: "https://youtu.be/ApXoWvfEYVU", spotify: "" },
    { id: 249, genre: "usuk", title: "Circles", artist: "Post Malone", group: "Post Malone", album: "Hollywood's Bleeding", type: "title", rarity: "gold", youtube: "https://youtu.be/wXhTHyIgQ_U", spotify: "" },
    { id: 250, genre: "usuk", title: "Attention", artist: "Charlie Puth", group: "Charlie Puth", album: "Voicenotes", type: "title", rarity: "red", youtube: "https://youtu.be/nfs8NYg7yQM", spotify: "" }
];

/* =====================================================
   HÀM LẤY ẢNH ĐƯỢC FIX LỖI "THIẾU HTTPS"
===================================================== */
function getYoutubeThumbnail(url) {
    if (!url) return "";
    if (!url.startsWith("http://") && !url.startsWith("https://")) {
        url = "https://" + url;
    }

    let videoId = "";
    try {
        const parsed = new URL(url);
        if (parsed.hostname === "youtu.be") {
            videoId = parsed.pathname.substring(1);
        } else if (parsed.hostname.includes("youtube.com")) {
            videoId = parsed.searchParams.get("v");
            if (!videoId && parsed.pathname.startsWith("/embed/")) {
                videoId = parsed.pathname.split("/embed/")[1];
            }
        }
    } catch (error) { return ""; }
    if (!videoId) return "";

    // Ưu tiên tải ảnh Max Resolution
    return `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`;
}