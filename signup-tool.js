/* ============================================================================
   KidSwaps — signup wizard
   /signup  ·  mount #ks-signup  ·  stamp [ks-signup] build <sha>

   Six static Webflow forms live inside #ks-signup, one per price, each with
   data-ms-price:add HARDCODED in the Designer. This script NEVER writes a
   price attribute at runtime. It shows the one form matching her plan.

   The inline gate in /signup's head box holds #ks-signup at display:none
   until this file sets data-ks-signup-ready="1". Script never arrives ->
   the form stays hidden. FAIL UGLY, NEVER FAIL OPEN.

   NOTHING OUTSIDE THE COPY BLOCK WRITES MEMBER-FACING TEXT.
   ========================================================================= */

(function () {
  'use strict';

  /* ---- build stamp -------------------------------------------------------
     Lifted verbatim from browse-tool.js / dashboard-tool.js. Parsed from the
     script's OWN src so it cannot go stale. try/catch: a stamp failure must
     never break the page it is stamping. AFTER ANY PIN BUMP, COUNT THE STAMPS.
  */
  try {
    var _s = document.currentScript && document.currentScript.src || '';
    var _m = _s.match(/scripts@([0-9a-f]+)\//);
    console.log('[ks-signup] build ' + (_m ? _m[1] : 'unknown'));
  } catch (e) {}


  /* =========================================================================
     CONFIG
     ====================================================================== */

  /* TERMS_VERSION bumps with this build. It carries BOTH owed copy
     ⚠⚠ S64 OVERRIDE, HERS: the plan CARDS now read "$45/month" and the value
     line drops its tail ("Up to $150 value"). The swaps line keeps "per
     month". This overrides the S56 always-per-month rule FOR THE CARDS ONLY —
     the consent sentence still says "per month" and must not be touched,
     because it is TERMS_VERSION'd and a change means a new row generation.
     corrections at once: "a month" -> "per month", and "when my first whole
     credit lands" -> "when I have my first whole credit". One bump, not two. */
  var TERMS_VERSION = '2026-07-21';

  /* S465: THE INVITE PATH'S OWN TERMS VERSION. Its consent sentence is the pack
     line minus the pack fee, a different sentence, so it gets its own version
     and the trial and pack rows stay exactly as they were. termsVersion() picks. */
  var TERMS_VERSION_INVITE = '2026-10-13';

  var CONSENT_TYPE  = 'arl_auto_renew';   /* BYTE-IDENTICAL across both writers
                                             (browser + S1) or the unique index
                                             on (memberstack_id, consent_type,
                                             terms_version) stops collapsing
                                             the two rows into one. */

  var CANCEL_URL    = '/terms-of-service';
  /* S72: the general assent line's two destinations. TERMS_URL happens to
     equal CANCEL_URL today; they are separate names because they answer
     different questions and either could move. */
  var PRIVACY_URL   = '/privacy-policy';
  var TERMS_URL     = '/terms-of-service';
  var IPIFY_URL     = 'https://api.ipify.org?format=json';

  /* The check-only address endpoint. Unauthenticated because at step 4 there
     is no member and no token. IT WRITES NOTHING — it takes an address and
     returns one of: ok | corrected | flagged | not_found | unavailable.
     ⚠ NOT BUILT YET. Until it exists every call fails and falls through to
     'unavailable', which proceeds. FAIL-OPEN IS CORRECT HERE: the check must
     never cost her a signup, and it never blocks her even when it works. */
  var ADDR_CHECK_URL = 'https://ajsobivqxexcniwifxzz.supabase.co/functions/v1/address-check';

  /* The Supabase ANON key. PUBLIC-SAFE (it is the anon role, ~208 chars, and
     it already ships inside dashboard-tool.js on a public CDN). NEVER put a
     service_role or sk_ key here. Every table this reaches is RLS-sealed and
     the real identity check is x-ms-token. */
  var ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFqc29iaXZxeGV4Y25pd2lmeHp6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYzNzI4MjIsImV4cCI6MjA5MTk0ODgyMn0.IFtzADITLHrEhnc8oHfjzyulcxWySp0o3s6v8XTZ5VM';

  var MOUNT_ID      = 'ks-signup';
  var READY_ATTR    = 'data-ks-signup-ready';

  /* THE POST-STRIPE HANDOFF KEY. Written at step 5 beside ks_consent_pending,
     read on the next load of /signup. See the stash in syncHidden() and the
     call site in resumeEnd(). */
  var END_KEY       = 'ks_end_pending';

  /* ---- S465: REFER A FRIEND (core 1B item 25) ------------------------------
     An invite arrives as ?invite=CODE, or from the browser's memory (localStorage
     INVITE_KEY, {code, at}) for INVITE_DAYS. The home page banner will write the
     same key; this page writes it too when it sees ?invite=. check_invite_code is
     open to the website and answers {valid, first_name} only. A bad code is
     forgotten; a check that fails or is slow falls back to the normal wizard and
     KEEPS the memory for next time. */
  var INVITE_KEY  = 'ks_invite';
  var INVITE_DAYS = 60;
  var INVITE_WAIT = 3000;   /* ms the page waits behind its loading cover */
  /* Nov 27 (walk9): with an envelope code in play the cover waits longer, since a
     slow code check let the invite path take over and the code was dropped. Kept
     under the head box's stuck line. */
  var CODE_WAIT = 5000;
  var CHECK_INVITE_URL = 'https://ajsobivqxexcniwifxzz.supabase.co/rest/v1/rpc/check_invite_code';

  /* ---- ENVELOPE SIGN-UP CODE (core 1B item 24, step c) -------------------
     A code arrives as ?code=CODE, or from the browser's memory, localStorage
     CODE_KEY as {code, at}, kept CODE_DAYS. /start writes the same key and the
     same shape (start.js); change both together. check_signup_code answers only
     'good', 'used', 'expired' or 'unknown'. Only a good code is remembered; a bad
     one is forgotten; no answer keeps the memory and leaves the code in the box.
     A good code rides the Memberstack custom field signup-code (Hide from
     Pre-built UI ON); S2 redeems it after payment (step d).
     ⚠ A CODE NEVER BLOCKS SIGNUP. Step 1 stays (hers S486).
     CODE PLUS INVITE LINK (hers Nov 27): a good code decides the page (step 1,
     the normal plans, S.path never 'invite'). The invite is kept apart in
     S.codeInvite, NOT S.invite (which would switch the whole wizard to the
     invite path), and rides invite-code. A bad code falls back to the normal
     invite path. */
  var CODE_KEY  = 'ks_signup_code';
  var CODE_DAYS = 365;
  var CHECK_CODE_URL = 'https://ajsobivqxexcniwifxzz.supabase.co/rest/v1/rpc/check_signup_code';

  /* ONE PLANS CONSTANT. Step 2's cards, the disclosure interpolation and the
     form selection ALL read from here. A price lives in exactly one place.
     ⚠ PRICE IDs ARE PASTED, NEVER TYPED. Pack prices carry `the-` after
     prc_; trial prices do not. That difference is what a hand-typed ID loses. */
  var PLANS = {

    /* ---- send-bag-first path: the four 60-day-trial prices ---- */
    'basics-trial': {
      slug:    'basics-trial',
      cls:     'clothing',
      formId:  'ks-form-basics-trial',
      price:   'prc_basics-monthly-60-day-trial-i4801al',
      path:    'send',
      name:    'The Basics',
      monthly: 30,
      swaps:   'Up to 6 clothing swaps per month',
      pitch:   'Start here if you\u2019re swapping for one kid.',
      value:   'Up to $210 value/month',   /* S393: matches /pricing */
      pack:    null
    },
    'toychest-trial': {
      slug:    'toychest-trial',
      cls:     'toy',
      formId:  'ks-form-toychest-trial',
      price:   'prc_toy-chest-monthly-60-day-trial-3b6704ox',
      path:    'send',
      name:    'The Toy Chest',
      monthly: 45,
      swaps:   'Up to 5 toy swaps per month',
      pitch:   'Keep toys moving so they never pile up.',
      value:   'Up to $150 value/month',   /* S393: matches /pricing */
      pack:    null
    },
    'wardrobe-trial': {
      slug:    'wardrobe-trial',
      cls:     'clothing',
      formId:  'ks-form-wardrobe-trial',
      price:   'prc_full-wardrobe-monthly-60-day-trial-bd6604eg',
      path:    'send',
      name:    'The Full Wardrobe',
      monthly: 45,
      swaps:   'Up to 10 clothing swaps per month',
      pitch:   'For more than one kid, a fast grower, or a toddler with taste.',
      value:   'Up to $350 value/month',   /* S393: matches /pricing */
      pack:    null
    },
    'everything-trial': {
      slug:    'everything-trial',
      cls:     'both',
      formId:  'ks-form-everything-trial',
      price:   'prc_everything-bag-monthly-60-day-trial-dg3t01b8',
      path:    'send',
      name:    'The Everything Bag',
      monthly: 70,
      swaps:   'Up to 10 clothing and 3 toy swaps per month',   /* ⚠ NEEDS-CONFIRM */
      pitch:   'For families who want variety.',
      value:   'Up to $440 value/month',   /* S393: matches /pricing */
      pack:    null
    },

    /* ---- shop-first path: the two pack prices, charged at signup ----
       ⚠ ONLY TWO PLANS EXIST HERE. Full Wardrobe and Everything Bag are
       unreachable for someone starting with a pack. RULED AS-IS. */
    'basics-pack': {
      slug:      'basics-pack',
      cls:       'clothing',
      formId:    'ks-form-basics-pack',
      price:     'prc_the-basics-clothing-starter-pack-zv5r0e59',
      path:      'shop',
      name:      'The Basics',
      monthly:   30,
      titleTop:  'The Basics',
      titleSub:  'with a Clothing Starter Pack',
      swaps:     'Up to 6 clothing swaps per month',
      pitch:     'Start here if you\u2019re swapping for one kid.',
      value:     'Up to $210 value/month',   /* S393: matches /pricing */
      pack: {
        name:    'Clothing Starter Pack',
        amount:  75,
        count:   6,
        credits: '6 clothing credits',
        klass:   'clothing'
      }
    },
    'toychest-pack': {
      slug:      'toychest-pack',
      cls:       'toy',
      formId:    'ks-form-toychest-pack',
      price:     'prc_the-toy-chest-toy-starter-pack-0k2c0abs',
      path:      'shop',
      name:      'The Toy Chest',
      monthly:   45,
      titleTop:  'The Toy Chest',
      titleSub:  'with a Toy Starter Pack',
      swaps:     'Up to 5 toy swaps per month',
      pitch:     'Keep toys moving so they never pile up.',
      value:     'Up to $150 value/month',   /* S393: matches /pricing */
      pack: {
        name:    'Toy Starter Pack',
        amount:  85,
        count:   5,
        credits: '5 toy credits',
        klass:   'toy'
      }
    },

    /* ---- S465 invite path: the four plain monthly prices, charged at signup.
       Her 3 credits end the free period, like a pack. NO starter packs here.
       ⚠ PASTED from 6D (read live S463), never typed. */
    'basics-invite': {
      slug:    'basics-invite',
      cls:     'clothing',
      formId:  'ks-form-basics-invite',
      price:   'prc_the-basics-582i0ayp',
      path:    'invite',
      name:    'The Basics',
      monthly: 30,
      swaps:   'Up to 6 clothing swaps per month',
      pitch:   'Start here if you\u2019re swapping for one kid.',
      value:   'Up to $210 value/month',
      pack:    null,
      invite:  { pill: '+3 clothing credits', credits: '3 clothing credits' }
    },
    'toychest-invite': {
      slug:    'toychest-invite',
      cls:     'toy',
      formId:  'ks-form-toychest-invite',
      price:   'prc_the-toy-chest-monthly-572c0eh6',
      path:    'invite',
      name:    'The Toy Chest',
      monthly: 45,
      swaps:   'Up to 5 toy swaps per month',
      pitch:   'Keep toys moving so they never pile up.',
      value:   'Up to $150 value/month',
      pack:    null,
      invite:  { pill: '+3 toy credits', credits: '3 toy credits' }
    },
    'wardrobe-invite': {
      slug:    'wardrobe-invite',
      cls:     'clothing',
      formId:  'ks-form-wardrobe-invite',
      price:   'prc_the-full-wardrobe-monthly-xx2a0eib',
      path:    'invite',
      name:    'The Full Wardrobe',
      monthly: 45,
      swaps:   'Up to 10 clothing swaps per month',
      pitch:   'For more than one kid, a fast grower, or a toddler with taste.',
      value:   'Up to $350 value/month',
      pack:    null,
      invite:  { pill: '+3 clothing credits', credits: '3 clothing credits' }
    },
    'everything-invite': {
      slug:    'everything-invite',
      cls:     'both',
      formId:  'ks-form-everything-invite',
      price:   'prc_the-everything-bag-monthly-nu2b0esy',
      path:    'invite',
      name:    'The Everything Bag',
      monthly: 70,
      swaps:   'Up to 10 clothing and 3 toy swaps per month',
      pitch:   'For families who want variety.',
      value:   'Up to $440 value/month',
      pack:    null,
      /* S465 CLAUDE'S WORDING for the step 5 row, hers to change. */
      invite:  { pill: '+2 clothing, +1 toy credit', credits: '2 clothing credits and 1 toy credit' }
    }
  };

  var PLAN_ORDER = {
    /* Dec 8, HERS (canvas GtBRJJua2dc6s917hRvWEb): Basics, Toy Chest, Full Wardrobe,
       Everything Bag. Short cards pair on a phone, and the computer row climbs. */
    send: ['basics-trial', 'toychest-trial', 'wardrobe-trial', 'everything-trial'],
    shop: ['basics-pack', 'toychest-pack'],
    /* S465: board 7's order. */
    invite: ['basics-invite', 'toychest-invite', 'wardrobe-invite', 'everything-invite']
  };

  /* The seven hidden consent fields. Script-built <input type="hidden"
     data-ms-member="KEY"> appended to the ACTIVE form at the moment she ticks
     and clicks. Memberstack reads INPUT VALUES at submit; it BINDS THE FORM at
     load. That is why fields can be injected and the form cannot.
     ⚠ S1's consent route filters on arl-consented = true. NO FIELD -> NO FILTER
     MATCH -> NO consent_log ROW -> AND NOTHING ERRORS. */
  var ARL_FIELDS = [
    'arl-consented',
    'arl-consented-at',
    'arl-disclosure-text',
    'arl-plan-price',
    'arl-terms-version',
    'arl-user-agent',
    'arl-ip'
  ];

  /* The five shipping fields, script-built hidden inputs on the active form.
     S1 reads exactly these off member.created. Hyphenated keys. */
  var SHIP_FIELDS = {
    line1: 'shipping-street',
    line2: 'shipping-apartment-or-unit',
    city:  'shipping-city',
    state: 'shipping-state',
    zip:   'shipping-zip'
  };


  /* =========================================================================
     COPY  —  every member-facing string lives here and nowhere else.
     JENNIE APPROVES ALL MEMBER-FACING COPY. Strings marked ⚠ NEEDS-COPY are
     placeholders and MUST NOT SHIP.
     ⚠ Curly apostrophes are written as \u2019 escapes, matching browse-tool.js.
     No em-dashes anywhere in member copy.
     ====================================================================== */

  var COPY = {

    /* ---- step 1 ---- APPROVED */
    s1: {
      /* S385 HER RULING: the welcome line came off step 1. "This isnt the place
         for so glad youre here." The question is the heading now. */
      head: 'How would you like to start?',
      sub:  'Either option is right.',
      /* HERS Nov 27: the emojis came off both cards (S385's cue retired). */
      cardA: {
        /* S386 HER WORDING (approved S385): the coral top says what she wants,
           the white half underneath says what happens next. */
        title: 'I want to send my items first',
        /* S386 HER WORDING: true on this path only (billing waits for the
           first whole credit); the shop path charges today.
           S469 HERS: an ink pill under the heading, so the parentheses went. */
        note:  'no charge today',
        sub:   'Send me my first empty swap bag, and I\u2019ll send you my kids\u2019 outgrown items'
      },
      cardB: {
        title: 'I want to shop first',
        /* S386 HER WORDING: one "first", not two. */
        sub:   'Send me my first empty swap bag with my order'
      }
    },

    /* ---- step 1 WITH AN ENVELOPE CODE ---- Dec 16, HERS (mockup approved,
       canvas "Signup step 1 with an envelope code", Option A): she already holds
       the bag, so one card shows, picked, and a slim outlined button under it
       swaps to the other path. "I'd rather send my items first" is Claude's. */
    s1code: {
      head: 'You\u2019ve got your first swap bag',
      sub:  'Fill it with your kids\u2019 outgrown items and send it back. Every item we accept earns a credit.',
      cardA: {
        title: 'Fill my bag and send it back',
        note:  'no charge today',
        sub:   'Use the bag from my envelope. I\u2019ll send in my kids\u2019 outgrown items.'
      },
      cardB: {
        title: 'I want to shop first',
        sub:   'Start shopping now, and send back the bag from my envelope whenever it\u2019s full'
      },
      toShop: 'I\u2019d rather shop first',
      toSend: 'I\u2019d rather send my items first'
    },

    /* ---- step 2 ---- APPROVED */
    s2: {
      head:    'Pick your plan',
      subSend: 'Nothing is charged today. Billing doesn\u2019t start until you have your first whole credit. Cancel whenever you want from your dashboard.',
      subShop: '1 credit = 1 essentials item',
      /* ⚠ APPROVED VERBATIM S72, HERS. Sits UNDER the credit-unit line, on the
         SHOP-FIRST path only. ⚠⚠ IT PROMISES THE CREDITS ARE ALREADY HERS AND
         NOTHING HAS EVER OBSERVED THAT HAPPENING — see #PACK-CREDITS-OBSERVED.
         Ruled in by her: the promise is true the moment the build is finished,
         and to a member "as soon as I joined" IS immediately. Do not soften it,
         and do not let a handoff describe it as proven. */
      subShopB: 'Your credits are added to your bank immediately, so you can start shopping right away.',
      badge: 'Best of both worlds',
      includesHead: 'Every plan includes',
      includes: [
        /* S385 HER WORDING, LOCKED. */
        'One free round-trip shipping per month',
        'Every item hand checked (no stains, holes or missing labels)',
        /* S393 HER RULING: matches /pricing. "never expire" is off every page. */
        'Swaps reset each month, but credits roll over'
      ],
      /* S393 HER WORDING: shop-first only, under the two pack cards. */
      packNote: 'Starter packs come with these two plans.'
    },

    /* ---- step 3 ---- APPROVED Session 63.
       ⚠ THE TYPO NUDGE IS NOT OPTIONAL. On a passwordless system a mistyped
       address is an account she can never enter and an inbox we can never
       reach. The same blur also runs the already-registered check. */
    s3: {
      head: 'Your details',
      sub:  'We\u2019ll send a six digit code to sign you in. No password to remember.',
      labelFirst: 'First name',
      labelLast:  'Last name',
      labelEmail: 'Email address',
      typoNudge:  function (suggested) {
        return 'Did you mean ' + suggested + '?';       /* the address itself is tappable */
      },
      registered:     'You already have an account with this email.',
      registeredLink: 'Sign me in'
    },

    /* ---- step 4 ---- heads APPROVED. Field labels + errors reused verbatim
       from the shipped dashboard address form (§ADDR). The three ADDR_ASK
       QUESTIONS are reused VERBATIM from #ADDR-VERIFY, same content, second
       surface — DO NOT REDRAFT THEM.
       ⚠ ONLY THE BUTTONS CHANGED, RULED Session 63: "Save anyway" became
       "Use it anyway" and "or save it as is" became "or use it as is",
       because at step 4 there is no account yet and nothing saves. */
    s4: {
      headShop: 'Where should we send your first order?',
      headSend: 'Where should we send your swap bag?',
      labelLine1: 'Street address',
      labelLine2: 'Apartment, suite, etc. (optional)',
      labelCity:  'City',
      labelState: 'State',
      labelZip:   'ZIP',
      errMissing: 'We need a street, city, state and ZIP to mail your bag.',
      errState:   'State needs to be two letters, like CA.',
      ask: {
        corrected: {
          text: 'We found a slightly different version of your address. Which one should we use?',
          yes:  'Use this one',
          no:   'Keep what I typed'
        },
        flagged: {
          text: 'The postal service has a note on this address. It may still be fine to mail to.',
          yes:  'Use it anyway',
          no:   'Let me edit it'
        },
        not_found: {
          text: 'We couldn\u2019t find this address. That can happen with newer homes. Check it over, or use it as is.',
          yes:  'Use it anyway',
          no:   'Let me edit it'
        }
      }
    },

    /* ---- step 5 ---- consent APPROVED, with both owed corrections applied.
       ⚠⚠ THESE STRINGS ARE STORED VERBATIM IN arl-disclosure-text AND IN
       consent_log. They are the EVIDENCE, not just the page.
       ⚠⚠ "How to cancel" IS INSIDE THE SENTENCE, RULED Session 63 — so the
       stored disclosure itself carries the cancellation reference, which is
       what §17602(a)(8)(E) asks for. The renderer linkifies that trailing
       phrase to CANCEL_URL. DO NOT LIFT IT OUT INTO A SEPARATE LINK. */
    s5: {
      head: 'Everything look right?',   /* S394 HERS, replaces "One last look" (read as negative) */
      headline: function (p) {
        return 'You\u2019re signing up for ' + p.name + ' at $' + p.monthly + ' per month.';
      },
      /* S202: CLAUDE'S WORD, REVERSIBLE - one string. */
      editEmail: 'Edit',
      /* S394 HERS: the three detail rows get a label on the left, like the price rows. */
      rowName: 'Name',
      rowEmail: 'Email',
      rowShip: 'Ship to',
      dueTodayLabel: 'Due today',                      /* line kept, NO NUMBER until the CPA rules */
      consentTrial: function (p) {
        return 'I understand my KidSwaps membership renews automatically at $' + p.monthly +
               ' per month until I cancel. I won\u2019t be charged today, billing starts when I have my ' +
               'first whole credit. If I haven\u2019t earned one within 60 days, my card is released and ' +
               'I\u2019m never charged. I can cancel anytime from my dashboard, effective at the end of ' +
               'the period I\u2019ve paid for. ' + COPY.s5.cancelLink;
      },
      consentPack: function (p) {
        return 'I understand my KidSwaps membership renews automatically at $' + p.monthly +
               ' per month until I cancel. My plan begins today, so I\u2019m charged my first month ' +
               'and a one time $' + p.pack.amount + ' credit pack fee now. I can cancel anytime from ' +
               'my dashboard, effective at the end of the period I\u2019ve paid for. ' + COPY.s5.cancelLink;
      },
      /* S465, board 8: the pack line minus the pack fee. ⚠ TERMS_VERSION_INVITE.
         Stored verbatim in arl-disclosure-text and consent_log, like the others. */
      consentInvite: function (p) {
        return 'I understand my KidSwaps membership renews automatically at $' + p.monthly +
               ' per month until I cancel. My plan begins today, so I\u2019m charged my first ' +
               'month now. I can cancel anytime from my dashboard, effective at the end of the ' +
               'period I\u2019ve paid for. ' + COPY.s5.cancelLink;
      },
      cancelLink: 'How to cancel',
      /* ⚠⚠ APPROVED VERBATIM S74. DO NOT REDRAFT. Rendered at step 5, its
         own line, outside the ARL sentence. */
      preframe: 'Stripe handles your card next. The date on their page is how '
              + 'long we hold it. Nothing is charged until your first whole credit.',

      /* ⚠⚠ S72: the general Privacy/Terms assent, which is SEPARATE from the
         ARL checkbox above it (§2) and had never come across into the wizard.
         LIFTED VERBATIM off the published old signup block. DO NOT REDRAFT.
         Held in parts only so the two links can sit inside the sentence; it
         reassembles to the approved string exactly. */
      assent: {
        pre:     'By creating an account you agree to KidSwaps\u2019 ',
        privacy: 'Privacy Policy',
        mid:     ' and ',
        terms:   'Terms of Service',
        post:    '.'
      },
      /* ⚠ INHERITED FROM THE OLD INJECTOR, NEVER APPROVED. Stiff for the house
         voice. Shipping it unchanged rather than redrafting it. */
      errConsent: 'Please confirm you understand your membership renews automatically before continuing.',
      /* S437, HERS. Shown when Create is tapped and Cloudflare's robot check
         (Turnstile, run by Memberstack inside the form) has no answer yet. */
      errRobot: 'We couldn\u2019t finish a quick security check in this browser. Wait a few seconds and tap Create my account again. If it keeps happening, try a different browser or turn off your browser add-ons, or email me at jennie@kidswaps.com.',
      /* ⚠ SUPERSEDES the spring ruling "Agree & Continue to Payment Setup".
         That label was written when payment came next. In the wizard it does
         not — the code step comes next, then Stripe. RULED Session 63. */
      createLabel: 'Create my account'
    },

    /* ---- step 6 ---- APPROVED Session 63.
       ⚠ THE EMAIL IS SAID OUT LOUD ON PURPOSE. This is the last moment she can
       catch a typo before she is locked out of an account she cannot enter
       (passwordless: no password fallback, #EMAIL-CHANGE). */
    s6: {
      head:    'Check your email',
      sub:     function (email) {
        return 'We sent a six digit code to ' + email + '. It\u2019s good for 10 minutes.';
      },
      label:   'Six digit code',
      resend:  'Send a new code',
      /* S202, HERS, VERBATIM: it says START AGAIN and never "fix it". The
         Memberstack member already exists on the address she typed and there
         is no confirm-the-new-address primitive (#EMAIL-CHANGE), so the only
         recovery is a fresh signup. DO NOT REWORD IT INTO A PROMISE. */
      startAgain: 'Wrong email? Start again.',
      resent:  'Sent. Give it a minute.',
      submitLabel: 'Confirm my code',
      errCode: 'That code didn\u2019t work. Check it over, or send a new one.'
    },

    /* ---- chrome ---- APPROVED Session 63.
       ⚠ Back is available on steps 2 to 5 and GONE at step 6 — once the
       account exists and the code is sent, Back is meaningless. */
    nav: {
      back:     'Back',
      next:     'Continue',
      /* S455, hers: these render again, in the browser-back warning (steps 2
         to 5 use tapOut, step 6 uses tapOut6, where the account already exists
         so "start again" would not be true). See armBackWarning(). */
      tapOut:   'Leave without finishing? You\u2019ll lose what you\u2019ve filled in so far and will need to start again.',
      tapOut6:  'Leave without finishing? Your account isn\u2019t ready until you enter the code we just emailed you.',
      tapStay:  'Keep going',
      tapLeave: 'Leave',
      /* Dec 8, HERS, APPROVED ON A MOCKUP: the help line at the very bottom of
         steps 1 to 5. Three pieces around the two links; the words read as one
         sentence. */
      helpA:    'Confused how it works? You can learn more on our ',
      helpFaq:  'FAQ page',
      helpB:    ', or email me at ',
      helpMail: 'jennie@kidswaps.com',
      helpC:    ' with any specific questions.'
    },

    /* ---- S465 REFER A FRIEND ---- APPROVED S462/S464 (boards 7 to 9 of
       https://claude.ai/artifact/8SRLeBEmQt8grUxypP5Lgc). Wording Claude's,
       approved by her. The share message is not on this page. */
    inv: {
      /* Board 7: the line on every step, 2 to 6. The first sentence is bold. */
      lineA: function (name) { return 'You\u2019re joining with ' + name + '\u2019s invite.'; },
      lineB: 'Your 3 credits land in your bank the moment you finish.',
      /* S465 HERS (she picked it): the line under step 2's heading on this path. */
      s2Sub: 'Your 3 credits match the plan you pick.',
      /* Board 8: the step 5 row. */
      row:   function (name) { return name + '\u2019s invite'; },
      free:  'Free',
      /* Board 8: replaces the send-first Stripe line on this path. */
      preframe: 'Stripe handles your card next. Your first month is charged today, '
              + 'and your 3 credits are waiting when you\u2019re back.',
      /* Board 9: step 1, only when no invite link was used. Optional.
         S469 HERS, approved word for word: heading, lead, and the two timing
         lines (each opens with its green label). */
      boxLabel: 'I have a personal invitation',   /* Dec 16 HERS (was 'Personal invitation') */
      boxLead:  'Enter the email of the person who invited you, and you\u2019ll both get 3 credits.',
      boxShopL: 'Shopping first?',
      boxShop:  'Your 3 credits will be added to your bank right away.',
      boxSendL: 'Sending first?',
      boxSend:  'Your 3 credits will be added when your first bag is processed.',
      /* Dec 4, HERS (mockup approved): the email-box path gets the same line on steps 2 on,
         showing the email she typed (no name until the box is matched after payment), and
         a step 5 row. The second sentence is her approved timing line for her path. */
      boxLineA: function (em) { return 'Invited by ' + em + '.'; },
      boxRow:   'Invited by'
    },

    /* ---- ENVELOPE CODE ON STEP 1 ---- mockup v2 approved Nov 27
       (signup-step1-code-mockup-v2.png); she edits the wording once it's built.
       The answers are /start's TEXT words verbatim (start.js v5). */
    code: {
      attachedA: function (c) { return 'Your code ' + c + ' is attached.'; },
      attachedB: 'Your code tells us the bag inside is yours.',
      saved:     'Your code is saved on this device, so feel free to look around first.',   /* Claude's draft, hers Dec 3 */
      change:    'Change',
      ask:       'Have a code from your envelope?',
      holder:    'Enter your code',
      button:    'Check',
      checking:  'Checking\u2026',
      noAnswer:  'We couldn\u2019t check your code just now. Try again in a moment.',
      unknown:   'We couldn\u2019t find that one. Check it against the label on the front of your envelope.',
      usedA:     'This code\u2019s already been used.',
      usedB:     'If you signed up with it, ',
      usedLink:  'log in',
      usedC:     ' to see your dashboard.',
      expired:   'This code has expired. Codes last one year. You can still pick a plan and start swapping.'
    },

    /* ---- generic failure ---- APPROVED Session 63.
       The dashboard's failure line with "save" taken out, because nothing
       saves during signup. */
    errGeneric: 'That didn\u2019t go through. Try again, or email us.'
  };

  /* =========================================================================
     STATE. Dec 3, HERS ("it should feel as seamless as possible for her"),
     replacing the old memory-only rule: her answers are kept as a DRAFT in
     sessionStorage (this browser tab only, 6 hours) so she can look around the
     site and come back to where she was. See DRAFT below. Never the consent
     tick, never the code or invite (they keep their own memory).
     ====================================================================== */

  var S = {
    step:      1,
    path:      null,    /* 'send' | 'shop' */
    plan:      null,    /* slug into PLANS */
    first:     '',
    last:      '',
    email:     '',
    addr:      { line1: '', line2: '', city: '', state: '', zip: '' },
    addrCode:  null,    /* ok | corrected | flagged | not_found | unavailable */
    addrSugg:  null,    /* Shippo's suggestion, when there is one */
    consent:   false,
    ip:        '',      /* best-effort, non-fatal */
    busy:      false,   /* IN-FLIGHT GUARD. Her rule, from the grading Save buttons. */
    dirty:     false,   /* has she typed anything yet -> drives the tap-out warning */
    codeSent:  false,
    invite:    null,    /* S465: {code, first} once check_invite_code says valid */
    inviteEmail: '',    /* S465: step 1's box, never checked while she types */
    code:      null,    /* envelope code: the cleaned code once check_signup_code says good */
    codeInvite: null,   /* {code, first}: a good invite link beside a good code (rides invite-code only) */
    codeOpen:  false,   /* the "Have a code" field is open */
    codeTyped: '',      /* what sits in that field */
    codeMsg:   ''       /* '' | unknown | used | expired | noAnswer */
  };

  var MAX_STEP = 6;


  /* =========================================================================
     MACHINERY
     ====================================================================== */

  var root, shell, body, formSlot, after, nav, backBtn, nextBtn, dots, topbar, help;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls)  n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }

  function plan() { return S.plan ? PLANS[S.plan] : null; }

  /* S465: which consent sentence and which terms version this plan carries. */
  function disclosureFor(p) {
    if (p.invite) return COPY.s5.consentInvite(p);
    return p.pack ? COPY.s5.consentPack(p) : COPY.s5.consentTrial(p);
  }
  function termsVersion(p) { return (p && p.invite) ? TERMS_VERSION_INVITE : TERMS_VERSION; }

  /* ONE EVENT PER STEP, FROM DAY ONE. Step drop-off cannot be reconstructed
     later — same shape as #ANALYTICS-CLOCK. Fire-and-forget; never throws. */
  function track(name, extra) {
    try {
      var payload = { step: S.step, path: S.path, plan: S.plan };
      if (extra) for (var k in extra) payload[k] = extra[k];
      if (window.dataLayer && window.dataLayer.push) {
        window.dataLayer.push({ event: 'ks_signup_' + name, ks: payload });
      }
      console.log('[ks-signup] ' + name, payload);
    } catch (e) {}
  }

  /* Every form-scoped lookup goes through here. All six forms share
     id="Email-2" and id="Password-2", so a document-level id lookup would
     silently return the FIRST form's input. NEVER QUERY BY ID. */
  function activeForm() {
    return S.plan ? document.getElementById(PLANS[S.plan].formId) : null;
  }
  function inForm(sel) {
    var f = activeForm();
    return f ? f.querySelector(sel) : null;
  }

  var SEL = {
    email:  'input[data-ms-member="email"]',
    code:   'input[data-ms-member="token"]',   /* named Password-2 by inheritance.
                                                  IT IS NOT A PASSWORD. */
    submit: 'input[type="submit"]',
    codeWrap: '[data-ms-passwordless="step-2"]'
  };


  /* ---- DRAFT (Dec 3, hers) ----------------------------------------------
     Steps 1 to 5 are saved as she goes and on the way out of the page, and put
     back when she returns to /signup in the same tab. Cleared the moment her
     account exists (step 6) and when she comes back from Stripe. */
  var DRAFT_KEY = 'ks_signup_draft', DRAFT_HOURS = 6;
  function saveDraft() {
    try {
      if (S.step >= 6 || S.leaving) return;
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({
        at: Date.now(), step: S.step, path: S.path, plan: S.plan,
        first: S.first, last: S.last, email: S.email,
        addr: S.addr, addrCode: S.addrCode, inviteEmail: S.inviteEmail
      }));
    } catch (e) {}
  }
  function dropDraft() { try { sessionStorage.removeItem(DRAFT_KEY); } catch (e) {} }
  function restoreDraft() {
    var d = null;
    try { d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) { d = null; }
    if (!d || !d.at || Date.now() - d.at > DRAFT_HOURS * 3600000) { dropDraft(); return; }
    if (S.path) return;                                   /* an invite link already decided the page */
    if (d.path === 'invite') return;                      /* only a live invite link starts that path */
    if (d.path !== 'send' && d.path !== 'shop') return;
    var pl = d.plan && PLANS[d.plan] ? d.plan : null;
    S.path = d.path;
    S.plan = pl;
    S.first = d.first || ''; S.last = d.last || ''; S.email = d.email || '';
    if (d.addr) S.addr = { line1: d.addr.line1 || '', line2: d.addr.line2 || '', city: d.addr.city || '',
                           state: d.addr.state || '', zip: d.addr.zip || '' };
    S.addrCode = d.addrCode || null;
    S.inviteEmail = d.inviteEmail || '';
    var st = Math.min(Number(d.step) || 1, 5);
    if (!pl && st > 2) st = 2;                            /* no plan yet: back to picking one */
    S.step = st;
    S.dirty = true;
    track('draft_restored', { to: st });
  }

  /* ---- navigation -------------------------------------------------------- */

  function go(n) {
    if (n < 1 || n > MAX_STEP) return;
    S.step = n;
    if (n >= 6) dropDraft(); else saveDraft();
    guardHistory();
    render();
    foldFit();   /* belt: the observer covers this too, but not if it is absent */
    track('step_view');
    /* ⚠⚠ S74 FAULT, FIXED HERE. This line used to read shell.scrollTop = 0,
       which is THE CARD'S INTERNAL SCROLL AND NOT THE WINDOW'S. Nothing
       scrolled the page on a step change, so advancing from a tall step to a
       short one left the window where it was and the card landed mid-page,
       which reads exactly like a broken load. Seen on step 6.
       ⚠ THE GLOBAL HEADER IS ON THIS PAGE SINCE S71, so the offset has to
       clear it or the top of the card hides underneath. .w-nav is Webflow's
       navbar class; if it is absent the offset is 0 and this still works.
       ⚠ render() runs on FIRST PAINT, go() does not - so this never fires on
       page load and cannot yank a fresh visitor down the page. */
    try {
      var hdr = document.querySelector('.w-nav');
      var off = hdr ? hdr.getBoundingClientRect().height : 0;
      var rm  = window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)');
      var y   = shell.getBoundingClientRect().top + window.pageYOffset - off - 14;
      window.scrollTo({ top: y < 0 ? 0 : y,
                        behavior: (rm && rm.matches) ? 'auto' : 'smooth' });
    } catch (e) {}
  }

  /* ---- the fold ----------------------------------------------------------
     S72, hers: the steps are different heights, so the footer walked up and
     down the page as she advanced.
     ⚠ THE MIN-HEIGHT GOES ON THE SECTION, NEVER ON THE CARD. A fixed card
     leaves short steps with dead space inside a white box; a fixed section
     holds the footer still and lets the card keep its natural height, centred.
     It is a SELF-TUNING HIGH-WATER MARK — no magic number to go stale across
     widths, and if this code never runs the page behaves exactly as it does
     today. Growing only is also what stops the ResizeObserver looping. */
  var FOLD_MAX = 0;

  function foldCard() { return shell && shell.querySelector('.ks-wz-card'); }

  function foldFit() {
    var card = foldCard();
    if (!card) return;
    var cs   = getComputedStyle(shell);
    var need = card.offsetHeight +
               (parseFloat(cs.paddingTop) || 0) +
               (parseFloat(cs.paddingBottom) || 0);
    /* S186: THE VIEWPORT FLOOR, hers. Without it the section was only ever as
       tall as its own card, so on a desktop the page rendered half empty and
       the footer arrived at the halfway mark - measured 406 + 64 + 64 = 534
       exactly, in an 1167px viewport.
       ⚠ IT MEASURES THE HEADER RATHER THAN HARDCODING A FRACTION, so there is
       no magic number to go stale across widths: the section fills to the
       bottom of the first screen and no further.
       ⚠ IT IS A FLOOR, NOT A REPLACEMENT. The card still wins whenever it is
       taller, which is the phone case, so nothing below 600px changes and the
       high-water mark keeps doing its own job.
       ⚠ DOCUMENT OFFSET, NEVER A BARE rect.top - foldFit runs from a
       ResizeObserver and can fire after a scroll, where rect.top alone would
       shrink the floor as the page moved.
       ⚠ THIS DOES NOT REVERSE THE S71 no-min-height:100vh RULING. That one is
       about the CARD, which lost its border and shadow at full height. The
       card stays content-height here. */
    var shellTop = shell.getBoundingClientRect().top + (window.pageYOffset || 0);
    var floor    = (window.innerHeight || 0) - shellTop;
    if (floor > need) need = floor;
    if (need > FOLD_MAX + 1) {
      FOLD_MAX = need;
      shell.style.minHeight = Math.ceil(FOLD_MAX) + 'px';
    }
  }

  /* A resize can make every card SHORTER (phone -> desktop), and a high-water
     mark cannot shrink on its own. Reset, then re-measure. */
  function foldReset() {
    FOLD_MAX = 0;
    if (shell) shell.style.minHeight = '';
    foldFit();
  }

  function foldWatch() {
    var card = foldCard();
    /* The observer catches EVERY height change, not just step changes — the
       address ask opening, an error line appearing, a late webfont. */
    if (card && window.ResizeObserver) {
      try { new ResizeObserver(foldFit).observe(card); } catch (e) {}
    }
    var t;
    window.addEventListener('resize', function () {
      clearTimeout(t);
      t = setTimeout(foldReset, 150);
    });
  }

  function back() {
    /* Back lives on steps 2 to 5 and is GONE at step 6. Once the account
       exists and the code is sent, Back is meaningless. */
    if (S.step <= 1 || S.step >= 6) return;
    /* S465: on the invite path step 1 doesn't exist. */
    if (S.invite && S.step <= 2) return;
    go(S.step - 1);
  }

  /* ---- the in-flight guard ----------------------------------------------
     Her rule, and the precedent is hers: the grading Save buttons carry the
     same guard because a double-tap would phantom-credit a real member.
     Here a double-tap on Create would fire two signups. */
  function lock(btn, label) {
    if (S.busy) return false;
    S.busy = true;
    if (btn) { btn.disabled = true; if (label) btn.value = btn.textContent = label; }
    return true;
  }
  function unlock(btn, label) {
    S.busy = false;
    if (btn) { btn.disabled = false; if (label) btn.value = btn.textContent = label; }
  }


  /* ---- leaving ----------------------------------------------------------
     ONE exit now. The refresh dialog is the BROWSER'S and its wording is not
     ours to write (ruled). The tap-out dialog was OURS and was retired in S71
     with the overlay it belonged to. */

  function armRefreshWarning() {
    window.addEventListener('beforeunload', function (e) {
      if (S.leaving || !S.dirty || S.step >= 6) return;
      e.preventDefault();
      e.returnValue = '';          /* the browser supplies its own generic text */
    });
  }

  /* ---- the browser's Back button (S455, hers; ruled S218) ----------------
     From step 2 on, the browser's own Back (and the iPhone's swipe back) is
     caught: she stays on the page and gets her warning. ONE extra history
     entry is added the first time she leaves step 1; when Back pops it, it is
     put straight back and the warning shows. Keep going just closes it. Leave
     goes back past both entries. Step 1 never warns. In-wizard Back is not
     involved; it never touches history. */
  function guardHistory() {
    if (S.guarded || S.leaving || S.step < 2) return;   /* Dec 3: one entry, any step from 2 */
    if (!window.history || typeof history.pushState !== 'function') return;
    try { history.pushState({ ksGuard: 1 }, '', window.location.href); S.guarded = true; } catch (e) {}
  }
  function armBackWarning() {
    if (!window.history || typeof history.pushState !== 'function') return;
    window.addEventListener('popstate', function () {
      if (!S.guarded || S.leaving) return;
      S.guarded = false;
      if (!S.step || S.step < 2) { S.leaving = true; history.back(); return; }
      /* Dec 3, hers: before Create my account nothing is lost, so the browser's
         Back simply goes one step back (her answers stay). Step 6 keeps the
         warning: her account exists but isn't finished. */
      if (S.step < 6) { go(S.step - 1); return; }
      guardHistory();
      leaveAsk();
    });
  }
  function leaveAsk() {
    if (document.querySelector('.ks-wz-leave')) return;
    var scrim = el('div', 'ks-wz-leave');
    var card = el('div', 'ks-wz-leave-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.appendChild(el('p', 'ks-wz-leave-text', S.step >= 6 ? COPY.nav.tapOut6 : COPY.nav.tapOut));
    var row = el('div', 'ks-wz-leave-row');
    var stay = el('button', 'ks-wz-btn ks-wz-btn-primary', COPY.nav.tapStay);
    var bye = el('button', 'ks-wz-btn ks-wz-btn-ghost', COPY.nav.tapLeave);
    stay.type = bye.type = 'button';
    function close() {
      document.removeEventListener('keydown', onKey);
      if (scrim.parentNode) scrim.parentNode.removeChild(scrim);
    }
    function onKey(e) { if (e.key === 'Escape') { close(); track('leave_ask', { choice: 'stay' }); } }
    stay.addEventListener('click', function () { close(); track('leave_ask', { choice: 'stay' }); });
    bye.addEventListener('click', function () {
      track('leave_ask', { choice: 'leave' });
      S.leaving = true;
      close();
      try { history.go(-2); } catch (e) {}
      /* Opened /signup directly, with nothing behind it: go home instead.
         pagehide cancels this if the Back above actually left the page. */
      var t = setTimeout(function () { window.location.href = '/'; }, 700);
      window.addEventListener('pagehide', function () { clearTimeout(t); });
    });
    document.addEventListener('keydown', onKey);
    row.appendChild(stay);
    row.appendChild(bye);
    card.appendChild(row);
    scrim.appendChild(card);
    document.body.appendChild(scrim);
    try { stay.focus(); } catch (e) {}
  }

  /* ---- already signed in (S455, hers) ------------------------------------
     A member who is already logged in has no business on /signup: send her to
     /dashboard (paused and cancelled members find their Resume or Reactivate
     button there). Reads the session cookie directly as well, so it does not
     depend on Memberstack's own script having loaded first. A stale cookie is
     harmless: /dashboard sends her on to /login. Runs only after resumeEnd()
     has had its turn. */
  function signedInAway() {
    var has = !!memberToken();
    if (!has) { try { has = /(?:^|;\s*)_ms-mid=/.test(document.cookie); } catch (e) {} }
    if (!has) return false;
    track('signed_in_redirect');
    try { window.location.replace('/dashboard'); }
    catch (e) { window.location.href = '/dashboard'; }
    return true;
  }

  /* S71: confirmLeave() REMOVED with the close X — it was that button's only
     caller, and in the page flow there is no backdrop to tap out of. */


  /* ---- the shell ---------------------------------------------------------
     Built once. Steps 1, 2 and 4 render into .ks-wz-body. Steps 3, 5 and 6
     need real Memberstack-bound markup, so the ACTIVE FORM is moved into
     .ks-wz-formslot and its own three elements are shown or hidden per step.
     ⚠⚠ THE FORM IS MOVED, NEVER REBUILT. appendChild relocates the live node
     with its Memberstack binding intact. Memberstack binds at LOAD; the
     element object does not change when it moves. THIS IS UNOBSERVED ON THIS
     PROJECT — watch the console for a re-bind line on the first real run. */

  /* Dec 8, HERS: the sticky row on phones sits under the site header. The
     header is sticky and shrinks on scroll, so its bottom edge is measured on
     load, scroll, resize and when its shrink animation ends. No header: 0. */
  function stickTop() {
    try {
      var hdr = document.querySelector('.site-header');
      var raf = 0;
      var set = function () {
        raf = 0;
        var b = hdr ? Math.max(0, Math.round(hdr.getBoundingClientRect().bottom)) : 0;
        if (shell) shell.style.setProperty('--ks-hdr-h', b + 'px');
      };
      var ask = function () { if (!raf) raf = requestAnimationFrame(set); };
      set();
      window.addEventListener('scroll', ask, { passive: true });
      window.addEventListener('resize', ask);
      if (hdr) hdr.addEventListener('transitionend', ask);
    } catch (e) {}
  }

  function buildShell() {
    shell = el('div', 'ks-wz');
    var card = el('div', 'ks-wz-card');

    /* S71: NO CLOSE X. The wizard is in the page flow, so there is nothing to
       close, and there is no ruled destination to send her to. Recoverable at
       @3696638 along with confirmLeave(). */

    body     = el('div', 'ks-wz-body');
    formSlot = el('div', 'ks-wz-formslot');
    /* S393: a row UNDER the form. Step 6's two links live here now, below
       Confirm my code. render() empties it on every step. */
    after    = el('div', 'ks-wz-after');
    dots     = el('div', 'ks-wz-dots');

    nav      = el('div', 'ks-wz-nav');
    backBtn  = el('button', 'ks-wz-btn ks-wz-btn-ghost', COPY.nav.back);
    nextBtn  = el('button', 'ks-wz-btn ks-wz-btn-primary', COPY.nav.next);
    backBtn.type = nextBtn.type = 'button';
    backBtn.addEventListener('click', back);
    nav.appendChild(nextBtn);

    /* ⚠⚠ RULED S74: BACK SITS TOP RIGHT, beside the dots. The bottom nav
       row now carries Continue alone (it already had margin-left:auto, so it
       stays right-aligned on its own). backBtn is the SAME ELEMENT and the
       SAME click handler - only its parent changed, so paintNav's
       'steps 2-5 only' line keeps working untouched. */
    topbar = el('div', 'ks-wz-top');
    topbar.appendChild(dots);
    topbar.appendChild(backBtn);

    card.appendChild(topbar);
    card.appendChild(body);
    card.appendChild(formSlot);
    card.appendChild(after);
    card.appendChild(nav);

    /* Dec 8, HERS: the help line, the very last thing in the card. Built once;
       render() shows it on steps 1 to 5 and hides it at 6. The FAQ opens in a
       new tab so she keeps her place (her answers are saved anyway). */
    help = el('p', 'ks-wz-help');
    help.appendChild(document.createTextNode(COPY.nav.helpA));
    var helpFaq = el('a', 'ks-wz-help-link', COPY.nav.helpFaq);
    helpFaq.href = '/faq';
    helpFaq.target = '_blank';
    helpFaq.rel = 'noopener';
    help.appendChild(helpFaq);
    help.appendChild(document.createTextNode(COPY.nav.helpB));
    var helpMail = el('a', 'ks-wz-help-link', COPY.nav.helpMail);
    helpMail.href = 'mailto:' + COPY.nav.helpMail;
    help.appendChild(helpMail);
    help.appendChild(document.createTextNode(COPY.nav.helpC));
    card.appendChild(help);

    /* S393 FAULT, FIXED HERE (Walk 2): ENTER IN THE STEP 3 EMAIL BOX SUBMITTED
       MEMBERSTACK'S REAL FORM. It sent a code and showed Memberstack's own code
       box at step 3, BEFORE the auto-renew consent at step 5. Every Enter
       burned a send. A form submit is now only allowed on steps 5 and 6 (the
       two real submits). Anywhere else it is stopped here, at the window, in
       the capture phase, so neither Memberstack nor Webflow ever sees it.
       On step 3, Enter does what Continue does. */
    window.addEventListener('submit', function (e) {
      if (!root || !e.target || !root.contains(e.target)) return;
      if (S.step === 5 || S.step === 6) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (S.step === 3 && nextBtn && nextBtn.style.display !== 'none' && !nextBtn.disabled) nextBtn.click();
    }, true);
    shell.appendChild(card);

    /* The shell goes FIRST inside the mount, ahead of the six form-blocks. */
    root.insertBefore(shell, root.firstChild);
  }

  /* Hide all six form-blocks; move the chosen one into the slot. */
  function mountForm() {
    var forms = root.querySelectorAll('form[data-ks-form]');
    for (var i = 0; i < forms.length; i++) {
      var wrap = forms[i].closest('.w-form') || forms[i].parentNode;
      wrap.style.display = 'none';
    }
    var f = activeForm();
    if (!f) return;
    var w = f.closest('.w-form') || f.parentNode;
    if (w.parentNode !== formSlot) formSlot.appendChild(w);
    w.style.display = '';
  }

  /* Steps 3, 5 and 6 each want a different subset of the form's own three
     elements. Nothing is REMOVED — the email input must keep its value all
     the way to submit. Hide, never detach. */
  function formView(mode) {
    var email = inForm(SEL.email);
    var code  = inForm(SEL.code);
    var sub   = inForm(SEL.submit);
    var cw    = inForm(SEL.codeWrap);
    var ew    = email && (email.closest('.field-wrapper') || email.parentNode);

    if (ew) ew.style.display = (mode === 'details') ? '' : 'none';
    if (cw) cw.style.display = (mode === 'code')    ? '' : 'none';
    if (sub) {
      sub.style.display = (mode === 'create' || mode === 'code') ? '' : 'none';
      if (mode === 'create') sub.value = COPY.s5.createLabel;
      /* S69: the account was already made at step 5, so Memberstack's
         inherited "Create my account" was a lie on the code screen. */
      if (mode === 'code')   sub.value = COPY.s6.submitLabel;
    }
    if (code) {
      code.setAttribute('autocomplete', 'one-time-code');
      code.setAttribute('inputmode', 'numeric');
    }
    if (email) {
      email.setAttribute('autocomplete', 'email');
      email.setAttribute('inputmode', 'email');
    }
  }


  /* ---- progress ---------------------------------------------------------- */

  function paintDots() {
    clear(dots);
    /* MAX_STEP + 1: the last dot is Stripe, which this wizard does not own.
       It never lights. It is there so six screens do not promise "done". */
    for (var i = 1; i <= MAX_STEP + 1; i++) {
      var d = el('span', 'ks-wz-dot' + (i === S.step ? ' is-on' : (i < S.step ? ' is-done' : '')));
      dots.appendChild(d);
    }
  }

  function paintNav(opts) {
    opts = opts || {};
    backBtn.style.display = (S.step >= (S.invite ? 3 : 2) && S.step <= 5) ? '' : 'none';
    nextBtn.style.display = opts.hideNext ? 'none' : '';
    nextBtn.textContent   = opts.nextLabel || COPY.nav.next;
    nextBtn.disabled      = !!opts.nextDisabled;
    nextBtn.onclick       = opts.onNext || null;
  }


  /* =========================================================================
     STEPS
     ====================================================================== */

  function render() {
    clear(body);
    if (after) clear(after);
    /* S200, HER RULING: steps 3, 4 and 5 sit on a coloured ground with white
       text and no white card. Blue on 3 and 5, green on 4. ONE attribute, set
       in the one place that runs on first paint AND on every go().
       DO NOT move this into go() - go() does not fire on page load. */
    if (shell) {
      var g = (S.step === 3 || S.step === 5) ? 'blue'
            : (S.step === 4) ? 'green' : '';
      if (g) shell.setAttribute('data-ground', g);
      else   shell.removeAttribute('data-ground');
      /* Dec 8: the step 2 grid's CSS hangs off these two. Nothing else reads them. */
      shell.setAttribute('data-step', String(S.step));
      shell.setAttribute('data-path', S.path || '');
    }
    paintDots();
    if (help) help.style.display = (S.step >= 1 && S.step <= 5) ? '' : 'none';   /* Dec 8 */
    /* S465: the invite line sits first on every step from 2 on. */
    if (S.invite && S.step >= 2) inviteLine();
    else if (S.codeInvite && S.step >= 2) codeInviteLine();   /* Dec 15 */
    else if (!S.codeInvite && S.inviteEmail && S.step >= 2) inviteBoxLine();   /* Dec 4 */
    if (S.step === 1) return step1();
    if (S.step === 2) return step2();
    if (S.step === 3) return step3();
    if (S.step === 4) return step4();
    if (S.step === 5) return step5();
    if (S.step === 6) return step6();
  }

  /* S465, board 7: coin, bold first sentence, the rest. */
  function inviteLine() {
    var box = el('div', 'ks-wz-invite');
    var coin = el('span', 'ks-wz-invite-coin', '+');
    coin.setAttribute('aria-hidden', 'true');
    box.appendChild(coin);
    var t = el('div', 'ks-wz-invite-t');
    t.appendChild(el('strong', null, COPY.inv.lineA(S.invite.first)));
    t.appendChild(document.createTextNode(' ' + COPY.inv.lineB));
    box.appendChild(t);
    body.appendChild(box);
  }

  /* Dec 15, HERS ("they should match"): a code signup with an invite link shows
     the invite on every step after 1, like the box path: her approved
     "You're joining with [name]'s invite." and the timing line for her path.
     Undo: delete this function, its line in render() and its step 5 row. */
  function codeInviteLine() {
    var box = el('div', 'ks-wz-invite');
    var coin = el('span', 'ks-wz-invite-coin', '+');
    coin.setAttribute('aria-hidden', 'true');
    box.appendChild(coin);
    var t = el('div', 'ks-wz-invite-t');
    t.appendChild(el('strong', null, COPY.inv.lineA(S.codeInvite.first)));
    t.appendChild(document.createTextNode(' ' + (S.path === 'shop' ? COPY.inv.boxShop : COPY.inv.boxSend)));
    box.appendChild(t);
    body.appendChild(box);
  }

  /* Dec 4, HERS: the email-box path's reminder, the same coin line. */
  function inviteBoxLine() {
    var box = el('div', 'ks-wz-invite');
    var coin = el('span', 'ks-wz-invite-coin', '+');
    coin.setAttribute('aria-hidden', 'true');
    box.appendChild(coin);
    var t = el('div', 'ks-wz-invite-t');
    t.appendChild(el('strong', null, COPY.inv.boxLineA(S.inviteEmail)));
    t.appendChild(document.createTextNode(' ' + (S.path === 'shop' ? COPY.inv.boxShop : COPY.inv.boxSend)));
    box.appendChild(t);
    body.appendChild(box);
  }

  function head(h, sub) {
    body.appendChild(el('h2', 'ks-wz-h', h));
    if (sub) body.appendChild(el('p', 'ks-wz-sub', sub));
  }


  /* ---- step 1: the envelope code (core 1B item 24, step c) ---------------- */

  /* HERS Nov 27 (Claude's suggestion, she agreed): only one of step 1's two
     links is open at a time. Each box leaves its closer here for the other.
     Closing never empties a box: a typed invite email still rides. */
  var closeCodeAsk = null, closeInviteBox = null;

  function showCode(c) { return c.length === 6 ? c.slice(0, 3) + '-' + c.slice(3) : c; }

  function codeAttached() {
    var box = el('div', 'ks-wz-code');
    var t = el('p', 'ks-wz-code-t');
    t.appendChild(document.createTextNode(COPY.code.attachedA(showCode(S.code)) + ' '));
    var ch = el('button', 'ks-wz-code-change', COPY.code.change);
    ch.type = 'button';
    ch.addEventListener('click', function () {
      /* Change: the code comes off and the field opens with it inside. */
      S.codeTyped = showCode(S.code);
      S.code = null;
      S.codeOpen = true;
      S.codeMsg = '';
      forgetCode();
      track('code_change');
      render();
      try { document.getElementById('ks-wz-code-input').focus(); } catch (e) {}
    });
    t.appendChild(ch);
    box.appendChild(t);
    box.appendChild(el('p', 'ks-wz-code-s', COPY.code.attachedB));
    box.appendChild(el('p', 'ks-wz-code-s', COPY.code.saved));
    body.appendChild(box);
  }

  function codeAsk() {
    var wrap = el('div', 'ks-wz-codeask' + (S.codeOpen ? ' is-open' : ''));
    var tog = el('button', 'ks-wz-codeask-tog', COPY.code.ask);
    tog.type = 'button';
    tog.setAttribute('aria-expanded', S.codeOpen ? 'true' : 'false');
    tog.setAttribute('aria-controls', 'ks-wz-codeask-p');
    wrap.appendChild(tog);

    /* ⚠ A DIV, NOT A FORM: the window submit guard in buildShell stops every
       form submit on step 1. Enter in the box presses Check instead. */
    var panel = el('div', 'ks-wz-codeask-p');
    panel.id = 'ks-wz-codeask-p';
    panel.hidden = !S.codeOpen;
    var row = el('div', 'ks-wz-codeask-row');
    var inp = el('input', 'ks-wz-input ks-wz-codeask-input');
    inp.id = 'ks-wz-code-input';
    inp.type = 'text';
    inp.placeholder = COPY.code.holder;
    inp.setAttribute('aria-label', COPY.code.ask);
    inp.setAttribute('autocomplete', 'off');
    inp.setAttribute('autocapitalize', 'characters');
    inp.setAttribute('spellcheck', 'false');
    inp.setAttribute('maxlength', '14');
    inp.value = S.codeTyped;
    inp.addEventListener('input', function () { S.codeTyped = inp.value; });
    var btn = el('button', 'ks-wz-codeask-btn', COPY.code.button);
    btn.type = 'button';
    row.appendChild(inp);
    row.appendChild(btn);
    panel.appendChild(row);
    var note = el('p', 'ks-wz-codeask-note');
    note.setAttribute('aria-live', 'polite');
    paintCodeMsg(note);
    panel.appendChild(note);
    wrap.appendChild(panel);

    function setCodeOpen(open) {
      S.codeOpen = open;
      wrap.classList.toggle('is-open', open);
      tog.setAttribute('aria-expanded', open ? 'true' : 'false');
      panel.hidden = !open;
    }
    closeCodeAsk = function () { setCodeOpen(false); };
    tog.addEventListener('click', function () {
      setCodeOpen(!S.codeOpen);
      if (S.codeOpen) {
        if (closeInviteBox) closeInviteBox();
        try { inp.focus(); } catch (e) {}
      }
    });

    inp.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); btn.click(); }
    });
    btn.addEventListener('click', function () {
      if (btn.disabled) return;   /* in-flight guard */
      var c = cleanCode(inp.value).slice(0, 12);
      if (!c) { try { inp.focus(); } catch (e) {} return; }
      btn.disabled = true;
      btn.textContent = COPY.code.checking;
      S.codeMsg = '';
      paintCodeMsg(note);
      checkCode(c, function (ans) {
        track('code_check', { answer: ans || 'none' });
        if (ans === 'good') {
          S.code = c; S.codeOpen = false; S.codeTyped = ''; S.codeMsg = '';
          rememberCode(c);
          S.dirty = true;
          render();
          return;
        }
        if (ans) forgetCode();
        S.codeMsg = ans || 'noAnswer';
        btn.disabled = false;
        btn.textContent = COPY.code.button;
        paintCodeMsg(note);
      });
    });
    body.appendChild(wrap);
  }

  /* /start's words for each answer. A bad code never blocks: the cards still work. */
  function paintCodeMsg(note) {
    clear(note);
    var m = S.codeMsg;
    if (!m) return;
    if (m === 'used') {
      note.appendChild(document.createTextNode(COPY.code.usedA + ' ' + COPY.code.usedB));
      var a = el('a', 'ks-wz-codeask-a', COPY.code.usedLink);
      a.href = '/login';
      note.appendChild(a);
      note.appendChild(document.createTextNode(COPY.code.usedC));
      return;
    }
    note.textContent = m === 'unknown' ? COPY.code.unknown
                     : m === 'expired' ? COPY.code.expired
                     : COPY.code.noAnswer;
  }

  /* Code plus invite link: her approved lines in the invite box's place. */
  function codeInviteLines() {
    var ib = el('div', 'ks-wz-ibox is-open ks-wz-ibox--joined');
    var panel = el('div', 'ks-wz-ibox-p');
    panel.appendChild(el('p', 'ks-wz-ibox-lead', COPY.inv.lineA(S.codeInvite.first)));
    [[COPY.inv.boxShopL, COPY.inv.boxShop], [COPY.inv.boxSendL, COPY.inv.boxSend]].forEach(function (ln) {
      var p = el('p', 'ks-wz-ibox-h');
      p.appendChild(el('strong', null, ln[0]));
      p.appendChild(document.createTextNode(' ' + ln[1]));
      panel.appendChild(p);
    });
    ib.appendChild(panel);
    body.appendChild(ib);
  }


  /* ---- step 1: how do you want to start ---------------------------------- */

  function step1() {
    closeCodeAsk = null; closeInviteBox = null;
    formSlot.style.display = 'none';
    /* Dec 16, HERS: with a good envelope code, ONE card shows, already picked
       (send first unless she chose shop first), and a slim outlined button
       under it swaps paths. Without a code nothing here changes. */
    var oneCard = !!S.code;
    if (oneCard && !S.path) S.path = 'send';
    var C1 = oneCard ? COPY.s1code : COPY.s1;
    head(C1.head, C1.sub);

    /* Envelope code, mockup v2: a quiet cream line above the cards. */
    if (S.code) codeAttached();

    var wrap = el('div', 'ks-wz-forks' + (S.path ? ' has-pick' : ''));
    [['send', C1.cardA], ['shop', C1.cardB]].filter(function (pair) {
      return !oneCard || pair[0] === S.path;
    }).forEach(function (pair) {
      var pathKey = pair[0], c = pair[1];
      var b = el('button', 'ks-wz-fork ks-wz-fork--' + pathKey +
                (S.path === pathKey ? ' is-on' : ''));
      b.type = 'button';
      /* S386 HER PICK, OPTION C: a split card. Coral top (what she
         wants, the check), white half underneath (what happens next). Both
         halves sit inside the one button, so the whole card is the tap. */
      var top = el('span', 'ks-wz-fork-top');
      var txt = el('span', 'ks-wz-fork-txt');
      var t = el('span', 'ks-wz-fork-t', c.title);
      txt.appendChild(t);
      /* S469 HERS: the note is an ink pill on its own line under the heading. */
      if (c.note) txt.appendChild(el('span', 'ks-wz-fork-n', c.note));
      top.appendChild(txt);
      top.appendChild(el('span', 'ks-wz-fork-check'));
      b.appendChild(top);
      b.appendChild(el('span', 'ks-wz-fork-s', c.sub));
      b.addEventListener('click', function () {
        /* S469 HERS (replaces the S393 auto-advance): a tap only PICKS the
           card. Its check fills and the other dims, and Continue carries her
           on, so the invite box under the cards can't be skipped by a tap. */
        /* Changing path invalidates a plan chosen on the other path. */
        if (S.path !== pathKey) { S.path = pathKey; S.plan = null; }
        S.dirty = true;
        track('path_pick', { picked: pathKey });
        [].forEach.call(wrap.querySelectorAll('.ks-wz-fork'), function (f) { f.classList.remove('is-on'); });
        b.classList.add('is-on');
        wrap.classList.add('has-pick');
        nextBtn.disabled = false;
      });
      wrap.appendChild(b);
    });
    body.appendChild(wrap);

    /* Dec 16, HERS: the other path, as a slim button outlined in its own colour. */
    if (oneCard) {
      var other = S.path === 'send' ? 'shop' : 'send';
      var sw = el('button', 'ks-wz-swap ks-wz-swap--' + other);
      sw.type = 'button';
      sw.appendChild(el('span', null, other === 'shop' ? C1.toShop : C1.toSend));
      var arr = el('span', 'ks-wz-swap-arrow', '\u2192');
      arr.setAttribute('aria-hidden', 'true');
      sw.appendChild(arr);
      sw.addEventListener('click', function () {
        S.path = other; S.plan = null; S.dirty = true;
        track('path_pick', { picked: other, via: 'swap' });
        render();
      });
      body.appendChild(sw);
    }

    /* Envelope code, mockup v2: no code = a small navy link under the cards. */
    if (!S.code) codeAsk();

    /* Code plus invite link (hers Nov 27): the Personal invitation box gives way
       to her approved lines. Never lineB ("land the moment you finish"), which
       is untrue for send first. */
    if (S.codeInvite) codeInviteLines();

    /* S465, board 9, HERS S465: UNDER the two cards (asked and kept). Only when
       no invite link was used. Optional, never checked while she types (that
       would tell her who's a member); S2 matches it after payment.
       S469 HERS: cream box, green border, closed to one row until tapped.
       It starts OPEN when an email is already in it (she came Back). Closing
       only hides it: the email stays in S.inviteEmail and still rides. */
    if (!S.invite && !S.codeInvite) {
      var ib = el('div', 'ks-wz-ibox');
      var tog = el('button', 'ks-wz-ibox-tog');
      tog.type = 'button';
      tog.appendChild(el('span', 'ks-wz-ibox-l', COPY.inv.boxLabel));
      var chev = el('span', 'ks-wz-ibox-chev');
      chev.setAttribute('aria-hidden', 'true');
      tog.appendChild(chev);
      var panel = el('div', 'ks-wz-ibox-p');
      panel.id = 'ks-wz-ibox-p';
      tog.setAttribute('aria-controls', panel.id);
      var lead = el('label', 'ks-wz-ibox-lead', COPY.inv.boxLead);
      lead.setAttribute('for', 'ks-wz-invite-email');
      var ibi = el('input', 'ks-wz-input');
      ibi.type = 'email';
      ibi.id = 'ks-wz-invite-email';
      ibi.setAttribute('autocomplete', 'off');
      ibi.setAttribute('inputmode', 'email');
      ibi.setAttribute('autocapitalize', 'off');
      ibi.setAttribute('spellcheck', 'false');
      ibi.value = S.inviteEmail;
      ibi.addEventListener('input', function () { S.inviteEmail = ibi.value.trim(); if (S.inviteEmail) S.dirty = true; });
      panel.appendChild(lead);
      panel.appendChild(ibi);
      [[COPY.inv.boxShopL, COPY.inv.boxShop], [COPY.inv.boxSendL, COPY.inv.boxSend]].forEach(function (ln) {
        var p = el('p', 'ks-wz-ibox-h');
        p.appendChild(el('strong', null, ln[0]));
        p.appendChild(document.createTextNode(' ' + ln[1]));
        panel.appendChild(p);
      });
      function setOpen(open) {
        ib.classList.toggle('is-open', open);
        tog.setAttribute('aria-expanded', open ? 'true' : 'false');
        panel.hidden = !open;
      }
      setOpen(!!S.inviteEmail && !S.codeOpen);   /* the code box wins if both would open */
      closeInviteBox = function () { setOpen(false); };
      tog.addEventListener('click', function () {
        var open = !ib.classList.contains('is-open');
        setOpen(open);
        if (open) {
          if (closeCodeAsk) closeCodeAsk();
          try { ibi.focus(); } catch (e) {}
        }
      });
      ib.appendChild(tog);
      ib.appendChild(panel);
      body.appendChild(ib);
    }

    /* S469: Continue is the only way on from step 1, faded until a card is picked. */
    paintNav({ nextDisabled: !S.path, onNext: function () { if (S.path) go(2); } });
  }


  /* ---- step 2: pick your plan -------------------------------------------- */

  function planCard(p) {
    var b = el('button', 'ks-wz-plan ks-wz-plan--' + (p.cls || 'clothing') +
                     ((p.slug || '').indexOf('wardrobe') === 0 ? ' ks-wz-plan--gold' : '') +
                     (S.plan === p.slug ? ' is-on' : ''));
    b.type = 'button';

    var top = el('div', 'ks-wz-plan-top');
    var title = el('div', 'ks-wz-plan-title');
    if (p.pack) {
      /* Pack card title splits onto two lines, and the card reads as a
         RECEIPT: each charge sits beside what it buys. */
      title.appendChild(el('span', 'ks-wz-plan-title-a', p.titleTop));
      title.appendChild(el('span', 'ks-wz-plan-title-b', p.titleSub));
    } else {
      title.appendChild(el('span', 'ks-wz-plan-title-a', p.name));
    }
    /* Price sits TOP RIGHT on every card, no exceptions. */
    var price = el('div', 'ks-wz-plan-price', '$' + p.monthly + '/month');
    top.appendChild(title);
    top.appendChild(price);
    b.appendChild(top);

    var lines = el('div', 'ks-wz-plan-lines');
    if (p.pack) {
      var creditRow = el('div', 'ks-wz-plan-row');
      creditRow.appendChild(el('span', 'ks-wz-plan-credits', p.pack.credits));
      creditRow.appendChild(el('span', 'ks-wz-plan-once', 'plus $' + p.pack.amount + ' once'));
      lines.appendChild(creditRow);
    }
    if (p.invite) lines.appendChild(el('span', 'ks-wz-plan-gift', p.invite.pill));   /* S465 board 7 */
    lines.appendChild(el('div', 'ks-wz-plan-swaps', p.swaps));
    lines.appendChild(el('div', 'ks-wz-plan-pitch', p.pitch));
    lines.appendChild(el('div', 'ks-wz-plan-value', p.value));   /* upright - S196 */
    b.appendChild(lines);
    /* always built, shown by CSS only when this card is the pick */
    if ((p.slug || '').indexOf('everything') === 0) {
      b.appendChild(el('span', 'ks-wz-plan-badge', COPY.s2.badge));
      /* S70: the light sweep. Its OWN layer, so its overflow clip can never
         reach the badge the way the card's old clip did. */
      b.appendChild(el('span', 'ks-wz-plan-shine'));
    }
    b.appendChild(el('span', 'ks-wz-plan-check'));

    b.addEventListener('click', function () {
      S.plan = p.slug;
      S.dirty = true;
      track('plan_pick', { picked: p.slug });
      render();
    });
    return b;
  }

  function step2() {
    formSlot.style.display = 'none';
    /* TWO subs on the shop-first path, ONE on send-first. head() takes a single
       sub and EVERY other step calls it, so the shop branch builds its own pair
       here rather than changing head()'s signature. --lead only closes the gap
       between the two lines; it carries no colour and no size. */
    if (S.path === 'invite') {
      /* S465: her own sub here (the send line would be false on this path). */
      head(COPY.s2.head, COPY.inv.s2Sub);
    } else if (S.path === 'shop') {
      head(COPY.s2.head);
      body.appendChild(el('p', 'ks-wz-sub ks-wz-sub--lead', COPY.s2.subShop));
      body.appendChild(el('p', 'ks-wz-sub', COPY.s2.subShopB));
    } else {
      head(COPY.s2.head, COPY.s2.subSend);
    }

    /* ⚠⚠ RULED S74, HERS, AND IT IS A KNOWING REVERSAL OF S69 - NOT A
       CORRECTION. S69 put this block ABOVE the cards on purpose: sitting
       below them it read like a fifth option and a skippable afterthought.
       She was shown that reasoning and moved it back down anyway. DO NOT
       'RESTORE' IT TO THE TOP. Its divider moved with it - .ks-wz-includes
       now carries a border-TOP, so the line sits between the cards and the
       list instead of hanging under nothing. */
    /* Dec 15, HERS: The Basics is picked when step 2 opens with nothing chosen,
       on every path (it is first in each PLAN_ORDER list). "Most will begin with
       the basics, and i dont want to confuse them." A saved or tapped pick wins.
       Undo: delete this line. */
    if (!S.plan && PLAN_ORDER[S.path] && PLANS[PLAN_ORDER[S.path][0]]) S.plan = PLAN_ORDER[S.path][0];
    var list = el('div', 'ks-wz-plans' + (S.plan ? ' has-pick' : ''));
    PLAN_ORDER[S.path].forEach(function (slug) {
      list.appendChild(planCard(PLANS[slug]));
    });
    body.appendChild(list);
    if (S.path === 'shop') body.appendChild(el('p', 'ks-wz-plans-note', COPY.s2.packNote));

    var inc = el('div', 'ks-wz-includes');
    inc.appendChild(el('div', 'ks-wz-includes-h', COPY.s2.includesHead));
    var ul = el('ul', 'ks-wz-includes-list');
    COPY.s2.includes.forEach(function (t) { ul.appendChild(el('li', null, t)); });
    inc.appendChild(ul);
    body.appendChild(inc);

    paintNav({
      nextDisabled: !S.plan,
      onNext: function () { if (S.plan) go(3); }
    });
  }


  /* ---- shared field builder ---------------------------------------------- */

  var STATES = ('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN ' +
                'MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA ' +
                'WV WI WY').split(' ');

  function field(label, key, get, set, opts) {
    opts = opts || {};
    var wrap = el('div', 'ks-wz-field');
    var id   = 'ks-wz-' + key;
    var lab  = el('label', 'ks-wz-label', label);
    lab.setAttribute('for', id);

    var input;
    if (opts.select) {
      input = el('select', 'ks-wz-input');
      input.appendChild(el('option', null, ''));
      STATES.forEach(function (s) {
        var o = el('option', null, s);
        o.value = s;
        input.appendChild(o);
      });
    } else {
      input = el('input', 'ks-wz-input');
      input.type = opts.type || 'text';
      if (opts.autocomplete) {
        input.setAttribute('autocomplete', opts.autocomplete);
        /* ⚠⚠ RULED S74, HERS: ADDRESS CASING IS FIXED AT ENTRY, NOT AFTER.
           The phone capitalises AS SHE TYPES and she can override it.
           ⚠ S437, HERS, SUPERSEDES "NONE AT SAVE": tidyAddr() now fixes the
           street and city when she taps Next, but ONLY an all-lowercase or
           all-capitals field, and BEFORE step 5, so step 5 still shows exactly
           what is saved. The S74 reasoning below still holds for anything she
           typed with her own capitals, which is never touched.
           ⚠ REASONING, so it is not re-litigated: any automatic capitalising
           breaks Mc, Mac, O', hyphens and directionals. If it happens as she
           types she SEES it and fixes it; afterwards she never knows. And the
           confirmation screen's job is letting her catch her own typo, which
           showing exactly what will be stored serves and prettifying defeats.
           ⚠ DRIVEN OFF THE AUTOCOMPLETE TOKEN so no address field can be
           missed and no NON-address field can be caught by accident. Name
           fields are deliberately NOT included - she ruled address. */
        if (/^address-line|^address-level2$/.test(opts.autocomplete)) {
          input.setAttribute('autocapitalize', 'words');
        }
      }
      if (opts.inputmode)    input.setAttribute('inputmode', opts.inputmode);
      if (opts.maxlength)    input.setAttribute('maxlength', opts.maxlength);
    }
    input.id = id;
    input.value = get() || '';
    input.addEventListener('input', function () { set(input.value); S.dirty = true; });
    if (opts.onBlur) input.addEventListener('blur', function () { opts.onBlur(input, wrap); });

    wrap.appendChild(lab);
    wrap.appendChild(input);
    return wrap;
  }

  function note(parent, cls, text) {
    var n = parent.querySelector('.' + cls);
    if (!n) { n = el('div', cls); parent.appendChild(n); }
    n.textContent = text || '';
    n.style.display = text ? '' : 'none';
    return n;
  }


  /* ---- the hidden-field sync --------------------------------------------
     ONE PLACE, ONE MOMENT. Every data-ms-member value the wizard collects is
     written into the ACTIVE FORM immediately before submit. Memberstack reads
     INPUT VALUES at submit and BINDS THE FORM at load, which is exactly why
     these can be injected and the form itself cannot.
     ⚠ THIS IS THE CONSENT GATE. If it does not run, S1's consent route filter
     never matches, no consent_log row is written, AND NOTHING ERRORS. */

  function putHidden(form, key, value) {
    var n = form.querySelector('input[data-ms-member="' + key + '"]');
    if (!n) {
      n = el('input');
      n.type = 'hidden';
      n.setAttribute('data-ms-member', key);
      form.appendChild(n);
    }
    n.value = value == null ? '' : String(value);
  }

  function syncHidden() {
    var f = activeForm();
    var p = plan();
    if (!f || !p) return false;

    putHidden(f, 'first-name', S.first);
    putHidden(f, 'last-name',  S.last);

    putHidden(f, SHIP_FIELDS.line1, S.addr.line1);
    putHidden(f, SHIP_FIELDS.line2, S.addr.line2);
    putHidden(f, SHIP_FIELDS.city,  S.addr.city);
    putHidden(f, SHIP_FIELDS.state, S.addr.state);
    putHidden(f, SHIP_FIELDS.zip,   S.addr.zip);

    var disclosure = disclosureFor(p);

    putHidden(f, 'arl-consented',        S.consent ? 'true' : 'false');
    putHidden(f, 'arl-consented-at',     new Date().toISOString());
    putHidden(f, 'arl-disclosure-text',  disclosure);
    putHidden(f, 'arl-plan-price',       p.price);
    putHidden(f, 'arl-terms-version',    termsVersion(p));
    putHidden(f, 'arl-user-agent',       navigator.userAgent || '');
    putHidden(f, 'arl-ip',               S.ip);   /* may be empty. NON-FATAL. */

    /* S465 REFER A FRIEND. Memberstack custom fields invite-code and invite-email
       (made S464, Hide from Pre-built UI ON). S2 reads them off customFields and
       runs record_referral after payment. Always written, empty when unused, so
       a stale value from an earlier attempt in this tab can't ride along. */
    putHidden(f, 'invite-code',  S.invite ? S.invite.code : (S.codeInvite ? S.codeInvite.code : ''));
    putHidden(f, 'invite-email', (S.invite || S.codeInvite) ? '' : S.inviteEmail);

    /* Envelope code (1B item 24): the Memberstack custom field signup-code
       (made Nov 27, Hide from Pre-built UI ON). S2 redeems it after payment.
       Always written, empty when unused, like the two above. */
    putHidden(f, 'signup-code',  S.code || '');

    /* consent-return.js runs site-wide and writes the row on whatever page she
       lands on after Stripe. THE WIZARD MUST KEEP DOING THIS until that script
       is deliberately retired (§EM 0.1). */
    try {
      sessionStorage.setItem('ks_consent_pending', JSON.stringify({
        consent_type:    CONSENT_TYPE,
        terms_version:   termsVersion(p),
        disclosure_text: disclosure,
        plan_id:         p.price,       /* ⚠ ONE-SLOT QUIRK: S1 points BOTH
                                           plan_id and price_id at the single
                                           arl-plan-price field, so plan_id has
                                           been receiving a PRICE ID since the
                                           day it shipped. Carried deliberately.
                                           Fix it on purpose or not at all. */
        price_id:        p.price,
        email:           S.email,
        source:          'signup_wizard',
        ip:              S.ip,
        user_agent:      navigator.userAgent || ''
      }));
    } catch (e) {}

    /* ---- THE END-STATE HANDOFF ------------------------------------------
       A SIBLING OF THE STASH ABOVE, WRITTEN AT THE SAME MOMENT AND FOR THE
       SAME REASON: the wizard cannot survive the Stripe round trip, so
       anything the return page needs has to be left behind here. THIS IS THE
       ONLY MOMENT WE OWN - step 6's submit belongs to Memberstack and there
       is no hook of ours between the code and Stripe.

       ⚠⚠ THIS IS NOT THE sessionStorage THE `S` OBJECT FORBIDS, AND A FUTURE
       SESSION WILL THINK IT IS. The rule at `S` protects the RULED refresh /
       tap-out behaviour MID-WIZARD: a refresh at step 3 must lose her answers,
       deliberately. This writes nothing the wizard reads while it is running.
       It is a one-shot handoff to the page she lands on AFTER she has left.
       Different job, opposite direction. DO NOT CORRECT IT BACK.

       ⚠ THE SLUG, NOT THE COUNT. PLANS is the one place a pack size lives.
       Stashing the number would put a second copy of it in storage and let
       the two drift. */
    try {
      sessionStorage.setItem(END_KEY, JSON.stringify({ plan: p.slug }));
    } catch (e) {}

    return true;
  }


  /* ---- step 3: your details ---------------------------------------------- */

  var COMMON_DOMAINS = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com',
                        'icloud.com', 'aol.com', 'comcast.net', 'me.com', 'live.com'];

  function editDistance(a, b) {
    var m = a.length, n = b.length, prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1,
                          prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      for (j = 0; j <= n; j++) prev[j] = cur[j];
    }
    return prev[n];
  }

  function suggestEmail(v) {
    var at = v.lastIndexOf('@');
    if (at < 1) return null;
    var local = v.slice(0, at), dom = v.slice(at + 1).toLowerCase();
    if (!dom) return null;
    for (var i = 0; i < COMMON_DOMAINS.length; i++) {
      var d = COMMON_DOMAINS[i];
      if (dom === d) return null;                       /* already right */
      if (editDistance(dom, d) <= 2) return local + '@' + d;
    }
    return null;
  }

  function emailLooksValid(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); }

  function step3() {
    formSlot.style.display = '';
    mountForm();
    formView('details');
    head(COPY.s3.head, COPY.s3.sub);

    body.appendChild(field(COPY.s3.labelFirst, 'first',
      function () { return S.first; }, function (v) { S.first = v.trim(); },
      { autocomplete: 'given-name' }));

    body.appendChild(field(COPY.s3.labelLast, 'last',
      function () { return S.last; }, function (v) { S.last = v.trim(); },
      { autocomplete: 'family-name' }));

    /* The EMAIL input is the form's own bound field, sitting in the slot below.
       It is never rebuilt and never mirrored. */
    var emailInput = inForm(SEL.email);
    /* ⚠ S64: COPY.s3.labelEmail existed and was never applied, so
       Memberstack's own "Email" was on screen instead of the approved
       "Email address". Approved copy, applied. Not a rewrite. */
    if (emailInput && emailInput.parentNode) {
      var eLab = emailInput.parentNode.querySelector('label');
      if (eLab) eLab.textContent = COPY.s3.labelEmail;
      /* ⚠⚠ DO NOT TOUCH THE IDs TO FIX THIS. All six forms share
         id="Email-2", so the label's for= resolves to the FIRST form's input
         - a tap focuses nothing, or something hidden. Renumbering the ids is
         the obvious fix and it is NOT worth the risk on the money path:
         Memberstack binds on data-ms-member rather than on id, but this is
         the one form that takes the signup.
         ⚠⚠ THE DOC'S CLAIM THAT "THE SCRIPT RENUMBERS AT INIT" IS FALSE.
         Grep found no such code, S81.
         So: name the input for screen readers, and let the label focus it
         directly instead of relying on for=. */
      emailInput.setAttribute('aria-label', COPY.s3.labelEmail);
      if (eLab) {
        eLab.addEventListener('click', function (ev) {
          ev.preventDefault();
          emailInput.focus();
        });
      }
    }
    var hint = el('div', 'ks-wz-hint');
    /* S186: THE HINT GOES UNDER THE EMAIL FIELD, NOT INTO THE CARD BODY. It
       used to be appended here, while the email input arrives later inside the
       moved Memberstack form - so the nudge rendered BETWEEN the last name
       field and the "Email address" label, above the field it is talking about.
       ⚠⚠ THE FORM IS A LIVE NODE AND IS NEVER REBUILT (mountForm only moves it
       once), so a hint inserted into it SURVIVES A STEP CHANGE. Without the
       sweep below, coming back to step 3 from step 4 stacks a second copy, and
       a third, silently.
       ✅ It also hides for free: formView() hides this wrapper on steps 5 and 6. */
    var eWrap = emailInput && (emailInput.closest('.field-wrapper') || emailInput.parentNode);
    if (eWrap) {
      var stale = eWrap.querySelectorAll('.ks-wz-hint');
      for (var si = 0; si < stale.length; si++) {
        if (stale[si].parentNode) stale[si].parentNode.removeChild(stale[si]);
      }
      eWrap.appendChild(hint);
    } else {
      body.appendChild(hint);
    }

    if (emailInput) {
      emailInput.value = S.email || emailInput.value || '';
      emailInput.oninput = function () { S.email = emailInput.value.trim(); S.dirty = true; };
      emailInput.onblur  = function () {
        clear(hint);
        var v = S.email;
        if (!v) return;
        var sugg = suggestEmail(v);
        if (sugg) {
          var line = el('div', 'ks-wz-nudge');
          var b = el('button', 'ks-wz-nudge-btn', COPY.s3.typoNudge(sugg));
          b.type = 'button';
          b.addEventListener('click', function () {
            S.email = sugg;
            emailInput.value = sugg;
            clear(hint);
            track('email_typo_fixed');
          });
          line.appendChild(b);
          hint.appendChild(line);
          track('email_typo_shown');
        }
        /* ⚠⚠ THE ALREADY-REGISTERED CHECK IS NOT WIRED, ON PURPOSE.
           Memberstack exposes no "does this email exist" call. The only ways to
           find out both SEND AN EMAIL, and #PASSWORDLESS-CODE-DELIVERY is
           already unreliable. The copy exists (COPY.s3.registered) and this is
           where it renders. DO NOT INVENT A MECHANISM THAT BURNS SENDS. */
      };
    }

    paintNav({
      onNext: function () {
        var ok = S.first.trim() && S.last.trim() && emailLooksValid(S.email);
        if (!ok) { note(body, 'ks-wz-err', COPY.errGeneric); return; }
        go(4);
      }
    });
  }


  /* ---- step 4: where should we send it ----------------------------------- */

  function step4() {
    formSlot.style.display = 'none';
    head(S.path === 'send' ? COPY.s4.headSend : COPY.s4.headShop);   /* S465: invite shops first */

    /* ⚠ GOOGLE PLACES AUTOCOMPLETE MOUNTS ON THIS FIELD when the key exists.
       It sits IN FRONT of the check, never instead of it — autocomplete only
       helps someone who taps the dropdown. RULED. */
    var line1 = field(COPY.s4.labelLine1, 'line1',
      function () { return S.addr.line1; }, function (v) { S.addr.line1 = v; },
      { autocomplete: 'address-line1' });
    line1.querySelector('input').id = 'address-autocomplete';
    body.appendChild(line1);

    body.appendChild(field(COPY.s4.labelLine2, 'line2',
      function () { return S.addr.line2; }, function (v) { S.addr.line2 = v; },
      { autocomplete: 'address-line2' }));
    body.appendChild(field(COPY.s4.labelCity, 'city',
      function () { return S.addr.city; }, function (v) { S.addr.city = v; },
      { autocomplete: 'address-level2' }));
    body.appendChild(field(COPY.s4.labelState, 'state',
      function () { return S.addr.state; }, function (v) { S.addr.state = v; },
      { select: true, autocomplete: 'address-level1' }));
    body.appendChild(field(COPY.s4.labelZip, 'zip',
      function () { return S.addr.zip; }, function (v) { S.addr.zip = v; },
      { inputmode: 'numeric', maxlength: 5, autocomplete: 'postal-code' }));

    var ask = el('div', 'ks-wz-ask');
    body.appendChild(ask);

    paintNav({ onNext: function () { checkAddress(ask); } });
  }

  /* ---- S437: TIDY THE CITY AND STREET AT THE SOURCE ----------------------
     Hers S437. Whatever is saved here is what step 5, checkout, the thank-you
     sheet and the Order Confirmation email print, so it is tidied ONCE, here.
     Only a field typed ALL lowercase or ALL capitals is changed ("san diego",
     "SAN DIEGO" -> "San Diego"). If she used capitals herself ("McFarland")
     it is left exactly as typed. Directions (N, NW...) and PO stay capitals.
     line2 (her unit) is never touched. */
  function tidyCase(v) {
    v = String(v || '').replace(/\s+/g, ' ').trim();
    if (!/[a-z]/i.test(v)) return v;
    if (v !== v.toLowerCase() && v !== v.toUpperCase()) return v;
    return v.toLowerCase().replace(/[a-z][a-z']*/g, function (w) {
      if (/^(n|s|e|w|ne|nw|se|sw|po)$/.test(w)) return w.toUpperCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).replace(/(\d)([A-Z])([a-z]+)/g, function (m, d, c, rest) {
      return d + c.toLowerCase() + rest;   /* "1St" back to "1st" */
    });
  }
  function tidyAddr() {
    S.addr.line1 = tidyCase(S.addr.line1);
    S.addr.city  = tidyCase(S.addr.city);
  }

  function addrComplete() {
    var a = S.addr;
    return a.line1.trim() && a.city.trim() && a.state.trim() && a.zip.trim();
  }

  function checkAddress(ask) {
    clear(ask);
    if (!addrComplete()) { note(body, 'ks-wz-err', COPY.s4.errMissing); return; }
    if (!/^[A-Za-z]{2}$/.test(S.addr.state)) { note(body, 'ks-wz-err', COPY.s4.errState); return; }
    note(body, 'ks-wz-err', '');
    tidyAddr();

    if (!lock(nextBtn)) return;

    /* 5-SECOND TIMEOUT, THEN PROCEED. A slow checker must never cost her a
       signup. Anything that is not a clear verdict is treated as unavailable. */
    var done = false;
    var timer = setTimeout(function () {
      if (done) return;
      done = true; unlock(nextBtn, COPY.nav.next);
      S.addrCode = 'unavailable';
      track('addr_check', { code: 'timeout' });
      go(5);
    }, 5000);

    fetch(ADDR_CHECK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        line1: S.addr.line1, line2: S.addr.line2,
        city: S.addr.city, state: S.addr.state, zip: S.addr.zip
      })
    })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (done) return;
        done = true; clearTimeout(timer); unlock(nextBtn, COPY.nav.next);
        S.addrCode = (j && j.code) || 'unavailable';
        S.addrSugg = (j && j.suggestion) || null;
        track('addr_check', { code: S.addrCode });
        if (S.addrCode === 'ok' || S.addrCode === 'unavailable') { go(5); return; }
        renderAsk(ask);
      })
      .catch(function () {
        if (done) return;
        done = true; clearTimeout(timer); unlock(nextBtn, COPY.nav.next);
        S.addrCode = 'unavailable';
        track('addr_check', { code: 'error' });
        go(5);
      });
  }

  /* NOTHING IS EVER A HARD BLOCK, INCLUDING not_found. A brand new house USPS
     has not catalogued yet would otherwise strand her permanently. She is
     ASKED, and every variant has a way through AND a way back. */
  function renderAsk(ask) {
    clear(ask);
    var v = COPY.s4.ask[S.addrCode];
    if (!v) { go(5); return; }

    /* ⚠⚠ HIDE Continue WHILE THE ASK IS OPEN - HER RULING S201, off a real
       render. Continue and "Use this one" are BOTH coral primaries sitting
       inches apart doing different jobs, which is the fifth-coral-job cost
       arriving on a real screen. Continue is also REDUNDANT here: both ask
       buttons already resolve the step, and pressing Continue merely re-runs
       the whole check. ⚠ IT MUST BE RESTORED ON THE EDIT PATH BELOW - on
       flagged/not_found the "no" button clears the ask and leaves her on the
       fields, and without the restore she would be stranded with no way on. */
    nextBtn.style.display = 'none';

    ask.appendChild(el('p', 'ks-wz-ask-text', v.text));

    if (S.addrCode === 'corrected' && S.addrSugg) {
      /* SHOW THE WHOLE SUGGESTED ADDRESS, not just the changed word —
         accepting re-derives every field, so showing her one word means
         agreeing to things she never saw. */
      var s = S.addrSugg;
      var lines = [s.line1, s.line2, (s.city || '') + ', ' + (s.state || '') + ' ' + (s.zip || '')];
      var boxS = el('div', 'ks-wz-ask-addr');
      lines.forEach(function (t) { if (t && t.trim() !== ',') boxS.appendChild(el('div', null, t)); });
      ask.appendChild(boxS);
    }

    var row = el('div', 'ks-wz-ask-row');
    var yes = el('button', 'ks-wz-btn ks-wz-btn-primary', v.yes);
    var no  = el('button', 'ks-wz-btn ks-wz-btn-ghost', v.no);
    yes.type = no.type = 'button';

    yes.addEventListener('click', function () {
      if (S.addrCode === 'corrected' && S.addrSugg) {
        /* ⚠⚠ line2 IS NEVER TOUCHED BY A CORRECTION. Shippo cannot see the
           unit and does not return it. ACCEPTING MUST NEVER SILENTLY ERASE
           HER APARTMENT NUMBER. */
        var keep = S.addr.line2;
        S.addr.line1 = S.addrSugg.line1 || S.addr.line1;
        S.addr.city  = S.addrSugg.city  || S.addr.city;
        S.addr.state = S.addrSugg.state || S.addr.state;
        S.addr.zip   = (S.addrSugg.zip || S.addr.zip).slice(0, 5);
        S.addr.line2 = keep;
        tidyAddr();
      }
      track('addr_ask', { code: S.addrCode, choice: 'accept' });
      go(5);
    });

    no.addEventListener('click', function () {
      track('addr_ask', { code: S.addrCode, choice: 'edit' });
      if (S.addrCode === 'corrected') { go(5); return; }   /* keep what she typed */
      clear(ask);                                          /* back to the fields */
      nextBtn.style.display = '';                          /* ⚠ or she is stranded */
    });

    row.appendChild(yes); row.appendChild(no);
    ask.appendChild(row);
  }


  /* ---- step 5: one last look, the disclosure, and Create -----------------
     ⚠⚠ THE PRICE, THE CHECKBOX AND THE CREATE BUTTON STAY ON ONE STEP.
     §17602(a)(1) anchors proximity to the request for consent. Do not split
     them across screens. */

  function step5() {
    formSlot.style.display = '';
    mountForm();
    formView('create');

    var p = plan();
    head(COPY.s5.head);
    body.appendChild(el('p', 'ks-wz-headline', COPY.s5.headline(p)));

    var sum = el('div', 'ks-wz-summary');
    /* S421 HERS, option B (mockup https://claude.ai/artifact/9xX873A1WwmY3cbDrU4HBW):
       the plan row is the plan name ONLY. It used to read "The Basics with a Clothing
       Starter Pack" beside $30, so the $75 row below read like a repeat. The pack row
       now carries what it buys (p.pack.credits, e.g. "6 clothing credits") as a small
       grey line under its name. The headline and the consent sentence are unchanged. */
    sum.appendChild(sumRow(p.name, '$' + p.monthly + ' per month'));
    if (p.pack) {
      var packRow = sumRow(p.pack.name, '$' + p.pack.amount + ' once');
      packRow.firstChild.appendChild(el('span', 'ks-wz-sum-sub', p.pack.credits));
      sum.appendChild(packRow);
    }
    if (p.invite && S.invite) {   /* S465 board 8 */
      var invRow = sumRow(COPY.inv.row(S.invite.first), COPY.inv.free);
      invRow.firstChild.appendChild(el('span', 'ks-wz-sum-sub', p.invite.credits));
      sum.appendChild(invRow);
    }
    /* ⚠ RULED S74: one value per row. See .ks-wz-sum-a. */
    /* S394 HERS: SUPERSEDES S74's one-value-per-row. Label left, detail right, so the
       right side is never empty. The value side wraps (a long email or address breaks
       onto a second line instead of overflowing on a phone). */
    if (!S.invite && !S.codeInvite && S.inviteEmail) sum.appendChild(infoRow(COPY.inv.boxRow, S.inviteEmail));   /* Dec 4 */
    if (S.codeInvite) sum.appendChild(infoRow(COPY.inv.boxRow, S.codeInvite.first));   /* Dec 15 */
    sum.appendChild(infoRow(COPY.s5.rowName, S.first + ' ' + S.last));
    /* S202: THE EMAIL ROW CARRIES AN EDIT - HER RULING, #SIGNUP-EMAIL-DEADEND.
       ⚠⚠ THIS SCREEN IS THE LAST FREE MOMENT. The account is created HERE, on
       Create, so a mistyped email is fixable on this screen and NOT fixable one
       step later. It sends her to step 3 and she walks forward normally; step 4's
       address check simply re-runs, which is correct and costs nothing (a US
       Shippo validation is free), and if she already accepted a suggestion the
       corrected address is in S.addr so the re-check comes back clean.
       ⚠ EMAIL ONLY, HER RULING. The address was typed one screen back and now has
       a real check behind it, and a wrong name is cosmetic. Email is the one
       IRREVERSIBLE field on this screen. Do not add Edit to the other rows.
       ⚠ It is built inline rather than through sumRow() because that helper's
       second slot is a span, and this one has to be a real control. */
    var eRow = infoRow(COPY.s5.rowEmail, S.email);
    var eEdit = el('button', 'ks-wz-link', COPY.s5.editEmail);
    eEdit.type = 'button';
    eEdit.addEventListener('click', function () { go(3); });
    eRow.lastChild.appendChild(eEdit);   /* Edit sits after the email, inside the value side */
    sum.appendChild(eRow);
    sum.appendChild(infoRow(COPY.s5.rowShip, addrOneLine()));
    /* ⚠⚠ RULED S69: THE DUE TODAY ROW IS HIDDEN ENTIRELY until the CPA
       rules on taxability. It read as broken with an empty value, and a
       stated total is a promise we may not be able to keep — so show
       NEITHER. COPY.s5.dueTodayLabel is kept in the COPY block so the
       string is ready the moment the number is; this is the only place
       it rendered. Re-add this one line to bring the row back. */
    body.appendChild(sum);

    /* THE GATE. The checkbox and the Create wiring are built together, in one
       function, so that no code means no button. */
    var gate = el('label', 'ks-wz-consent');
    var box  = el('input', 'ks-wz-consent-box');
    box.type = 'checkbox';
    box.checked = S.consent;
    box.addEventListener('change', function () {
      S.consent = box.checked;
      S.dirty = true;
      note(body, 'ks-wz-err', '');
      lockSync();
    });

    var text = el('span', 'ks-wz-consent-text');
    var full = disclosureFor(p);
    var tail = COPY.s5.cancelLink;
    text.appendChild(document.createTextNode(full.slice(0, full.length - tail.length)));
    var a = el('a', 'ks-wz-consent-link', tail);
    a.href = CANCEL_URL;
    a.target = '_blank';
    a.rel = 'noopener';
    text.appendChild(a);

    gate.appendChild(box);
    gate.appendChild(text);
    body.appendChild(gate);

    /* ⚠⚠ S72: THE GENERAL ASSENT LINE. §2 says the "you agree to our Privacy
       Policy and Terms" line is SEPARATE from the ARL checkbox and that BOTH
       must survive the rebuild. It did not — the wizard has never carried it.
       It sits BELOW the affirmed sentence and ABOVE Create, which is in the
       form slot directly beneath this body. */
    var assent = el('p', 'ks-wz-assent');
    assent.appendChild(document.createTextNode(COPY.s5.assent.pre));
    assent.appendChild(legalLink(COPY.s5.assent.privacy, PRIVACY_URL));
    assent.appendChild(document.createTextNode(COPY.s5.assent.mid));
    assent.appendChild(legalLink(COPY.s5.assent.terms, TERMS_URL));
    assent.appendChild(document.createTextNode(COPY.s5.assent.post));
    body.appendChild(assent);

    /* ⚠⚠ APPROVED VERBATIM S74, HERS - she picked this of three. DO NOT
       REDRAFT. It exists because STRIPE'S HOSTED PAGE SAYS '60 days free'
       and that contradicts the sentence she affirms one screen earlier. The
       heading is DERIVED from the price's trial, is in no Stripe setting,
       and everything Stripe does allow is set at Checkout Session creation,
       which MEMBERSTACK owns. So saying it FIRST, here, is the whole fix.
       ⚠⚠ IT SITS OUTSIDE THE ARL SENTENCE. Nothing versioned is touched.
       ⚠ §17602(a)(1) proximity: the price, the checkbox and Create stay on
       one step. This line sits BETWEEN the consent text and Create, so it is
       the only thing separating them - keep it to one line. */
    /* S393 HER RULING: SEND-FIRST ONLY. On the shop path she is charged today,
       so "Nothing is charged until your first whole credit" contradicted the
       checkbox right above it. Wording untouched. */
    if (S.path === 'send') body.appendChild(el('p', 'ks-wz-preframe', COPY.s5.preframe));
    else if (S.path === 'invite') body.appendChild(el('p', 'ks-wz-preframe', COPY.inv.preframe));   /* S465 */

    var sub = inForm(SEL.submit);

    /* ⚠ LOOK ONLY. The block below is the real guard and is untouched. This
       just stops the button painting live while the box is empty. */
    function lockSync() {
      if (!sub) return;
      var base = sub.className.replace(/\s*is-locked/g, '');
      sub.className = S.consent ? base : (base + ' is-locked');
    }
    lockSync();

    paintNav({ hideNext: true });

    if (sub) {
      sub.onclick = function (ev) {
        if (!S.consent) {
          ev.preventDefault();
          note(body, 'ks-wz-err', COPY.s5.errConsent);
          track('consent_blocked');
          return false;
        }
        if (S.busy) { ev.preventDefault(); return false; }
        /* S437: THE ROBOT CHECK. Memberstack runs Cloudflare Turnstile inside
           the form and quietly refuses the signup when it has failed (error
           600010, seen S394 in Chrome with add-ons): no code, no message, a
           dead button. Its answer is a hidden input, cf-turnstile-response
           (read S437: one input, filled, ~770 characters, button enabled).
           EMPTY = not passed: stop, say so, and ask Cloudflare to run it again
           so the next tap can work. MISSING = Memberstack changed how it works:
           carry on exactly as before, never block on a guess.
           ⚠ If a failed check ever DISABLES the button, this click never fires;
           not seen (the S437 read had it enabled). */
        var af = activeForm();
        var ts = (af && af.querySelector('[name="cf-turnstile-response"]')) ||
                 document.querySelector('#ks-signup [name="cf-turnstile-response"]');
        if (ts && !ts.value) {
          ev.preventDefault();
          note(body, 'ks-wz-err', COPY.s5.errRobot);
          track('robot_check_blocked');
          try { if (window.turnstile && window.turnstile.reset) window.turnstile.reset(); } catch (e) {}
          return false;
        }
        if (!syncHidden()) { ev.preventDefault(); note(body, 'ks-wz-err', COPY.errGeneric); return false; }
        S.busy = true;
        S.codeSent = true;
        track('create_submit');
        /* Memberstack owns the submit from here: it sends the code and reveals
           its own step-2. We follow it to step 6. */
        setTimeout(function () { S.busy = false; go(6); }, 400);
        return true;
      };
    }
  }

  function legalLink(label, href) {
    var a = el('a', 'ks-wz-assent-link', label);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener';
    return a;
  }

  function sumRow(a, b) {
    var r = el('div', 'ks-wz-sum-row');
    r.appendChild(el('span', 'ks-wz-sum-a', a));
    r.appendChild(el('span', 'ks-wz-sum-b', b));
    return r;
  }
  /* S394: a labelled detail row. Label muted on the left, the detail itself on the right. */
  function infoRow(label, value) {
    var r = el('div', 'ks-wz-sum-row');
    r.appendChild(el('span', 'ks-wz-sum-k', label));
    r.appendChild(el('span', 'ks-wz-sum-v', value));
    return r;
  }

  function addrOneLine() {
    var a = S.addr;
    return [a.line1, a.line2, a.city, a.state + ' ' + a.zip]
      .filter(function (x) { return x && x.trim(); }).join(', ');
  }


  /* ---- step 6: the six digit code ---------------------------------------- */

  function step6() {
    formSlot.style.display = '';
    mountForm();
    formView('code');
    head(COPY.s6.head, COPY.s6.sub(S.email));

    var cw = inForm(SEL.codeWrap);
    if (cw) {
      var lab = cw.querySelector('label');
      if (lab) lab.textContent = COPY.s6.label;
    }

    var again = el('button', 'ks-wz-link', COPY.s6.resend);
    again.type = 'button';
    var said = el('div', 'ks-wz-hint');
    again.addEventListener('click', function () {
      if (!lock(again)) return;
      track('code_resend');
      try {
        window.$memberstackDom.sendMemberSignupPasswordlessEmail({ email: S.email })
          .then(function () { said.textContent = COPY.s6.resent; })
          .catch(function () { said.textContent = COPY.errGeneric; })
          .then(function () { unlock(again, COPY.s6.resend); });
      } catch (e) {
        said.textContent = COPY.errGeneric;
        unlock(again, COPY.s6.resend);
      }
      /* ⚠⚠ #PASSWORDLESS-CODE-DELIVERY: Memberstack returns success:true for
         codes it does not send. A resolved promise here is NOT evidence that
         an email arrived. STEP 6 SHIPS BUILT, NOT PROVEN. */
    });
    /* S393 HER RULING: both links sit UNDER Confirm my code, one row. */
    var row = el('div', 'ks-wz-links');
    row.appendChild(again);
    after.appendChild(row);
    after.appendChild(said);

    /* S202: THE WAY OUT OF A MISTYPED EMAIL - HERS, #SIGNUP-EMAIL-DEADEND.
       ⚠⚠ IT SITS UNDER "Send a new code" ON PURPOSE. That button is the only
       other control on this screen and on a wrong address it makes things WORSE -
       it fires a second code at an inbox she does not own. This is the other
       answer, and it belongs immediately beneath it. It is also below the confirm
       button, so somebody merely waiting on a slow code is not invited to bail.
       ⚠ The screen already prints the address (COPY.s6.sub), so the evidence and
       the escape are in the same place.
       ⚠⚠⚠ A PLAIN RELOAD IS THE WHOLE MECHANISM. DO NOT ADD A removeItem HERE.
       resumeEnd() is gated on a member token, and an abandon-at-step-6 member has
       no confirmed code, so no session, so no token - it falls through to a fresh
       step 1 by itself. Clearing END_KEY would instead drop a REAL finished member
       onto step 1 when she refreshes her welcome screen, which is the exact failure
       resumeEnd's own comment forbids.
       ⚠⚠ ks_consent_pending IS LEFT ALONE TOO. She really did affirm the
       disclosure and the member really does exist, so the row should be written -
       a member with no consent row is the §17603 shape.
       ⚠ pathname, not reload(), so any query string (forceRefetch) is dropped and
       she gets a clean /signup. */
    var over = el('button', 'ks-wz-link', COPY.s6.startAgain);
    over.type = 'button';
    over.addEventListener('click', function () {
      track('email_start_over');
      try { window.location.href = window.location.pathname; }
      catch (e) { window.location.reload(); }
    });
    row.appendChild(over);   /* S393: beside Send a new code, still below the confirm button. */

    paintNav({ hideNext: true });   /* Back is gone: the account now exists. */
  }


  /* ---- the end states ---------------------------------------------------
     THESE RENDER AFTER STRIPE, ON THE NEXT LOAD OF /signup, off the END_KEY
     stash written at step 5. resumeEnd() below is the call site.

     ⚠⚠ NOTHING ROUTES HERE YET, AND THAT IS DELIBERATE. Memberstack still
     sends her to /verify-email (§5 REDIRECT CONFIG), so this whole path is
     INERT on the live site. The trigger ships BEFORE the redirect moves,
     never after: a member landing on /signup with no call site would be shown
     step 1 and invited to sign up again, seconds after signing up.

     ⚠⚠⚠ DO NOT MOVE THE REDIRECT UNTIL THE BANK READ SHIPS (§NEXT 2c).
     The stash is written at step 5 - BEFORE the code step and BEFORE payment.
     So a member who reaches step 5 and abandons at step 6 has a stash sitting
     in her tab, and once /signup is the post-Stripe destination she can be
     told she is in without having paid. THE BANK READ IS WHAT CLOSES THAT,
     AND IT CLOSES IT STRUCTURALLY: no confirmed code means no member session,
     no token, no answer from member-state, and nothing for this screen to
     say. A timestamp or an expiry does NOT close it. */

  /* ⚠⚠ THE BANK READ IS A GATE, NOT A SOURCE. It answers exactly one
     question: does this browser hold a real member session? THE NUMBER ON
     SCREEN STILL COMES FROM PLANS. DO NOT RENDER THE BANK TOTAL.
     ⚠⚠ getMemberCookie() RETURNS A BARE STRING (§3). Destructuring it is
     a TypeError, which is why this is a typeof check, not a property read. */
  function memberToken() {
    try {
      var d = window.$memberstackDom;
      if (!d || typeof d.getMemberCookie !== 'function') return null;
      var t = d.getMemberCookie();
      return (typeof t === 'string' && t) ? t : null;
    } catch (e) { return null; }
  }

  /* THE CALL SITE. Returns true when it has painted, so boot() knows not to
     render a step on top of it. */

  function resumeEnd() {
    var raw, p;
    try { raw = sessionStorage.getItem(END_KEY); } catch (e) { return false; }
    if (!raw) return false;

    try { p = PLANS[(JSON.parse(raw) || {}).plan]; } catch (e) { return false; }
    if (!p) return false;   /* unknown or stale slug: fall through to the
                               wizard rather than paint a screen with a hole
                               in it. */

    /* ⚠ THE KEY IS NOT CLEARED, ON PURPOSE. Clearing on read means a refresh
       of the end screen drops her onto STEP 1 of a wizard she has just
       finished - the exact failure the build order exists to avoid. The stash
       dies with the tab, which is the right lifetime. DO NOT ADD removeItem. */

    /* ⚠ THE STATE OBJECT IS SET BEFORE PAINTING SO THE EVENT CARRIES THE
       PLAN. resumeEnd paints straight from the stash and never runs through
       the wizard, so without these two lines end_state fires with plan:null
       and path:null - the single most valuable event in the flow, unable to
       say which plan converted. §2 rules one event per step from day one
       because this cannot be reconstructed later. Found S77 by reading a
       real payload. CLAUDE'S CALL, REVERSIBLE - not a ruling of hers. */
    /* ⚠⚠ THE TOKEN GATE. THIS IS THE HOLE 2c EXISTS TO CLOSE, AND IT
       CLOSES IT STRUCTURALLY. The stash is written at STEP 5 - before the
       code step and before payment - so a member who reaches step 5 and
       abandons at step 6 has a stash sitting in her tab. The moment /signup
       becomes the post-Stripe destination she would be told her membership
       has started without having paid. No confirmed code means no member
       session, means no token, means nothing for this screen to say: fall
       through to the wizard instead. A TIMESTAMP OR AN EXPIRY DOES NOT CLOSE
       THIS.
       ⚠ SCREEN A IS GATED TOO, on the token alone. It says nothing about
       credits so it needs no bank data, but an abandon-at-step-6 member must
       not be told her bag is on its way either.
       ⚠⚠ THE CHECK IS SYNCHRONOUS, AND THAT IS WHAT KEEPS resumeEnd's
       CONTRACT INTACT: it still returns true or false before boot() decides
       whether to draw a step. ONLY THE CREDIT CLAUSE IS ALLOWED TO ARRIVE
       LATE. DO NOT MAKE THIS FUNCTION ASYNC. */
    if (!memberToken()) return false;

    S.plan = p.slug;
    S.path = p.path;

    /* ⚠⚠ S393 HER RULING: THE /signup WELCOME SCREENS ARE RETIRED. Every plan's
       Memberstack "On Signup / On Purchase" redirect now reads dashboard, and the
       dashboard greets a new member itself ("Welcome to KidSwaps, <name>." plus What
       happens next), with her REAL credit count. This stays as a SAFETY NET: a paid,
       logged-in member who still lands here with the stash (an old redirect, a stale
       tab) is sent on to the dashboard instead of being shown step 1 again.
       The token gate above still decides, so an unpaid abandon-at-step-6 is never sent.
       endState() and COPY.endA / endB were deleted S455 (the wording is kept in the core). */
    track('end_redirect');
    try { window.location.replace('/dashboard'); }
    catch (e) { window.location.href = '/dashboard'; }
    return true;
  }


  /* =========================================================================
     CSS  —  SELF-INJECTED, same discipline as closet-tool.js / browse-tool.js.
     The whole surface is ONE VERSIONED ARTIFACT and a rollback is a pin bump.
     There is NO Webflow custom-code box for this and there must not be.

     ⚠ ZERO NEW HEXES. Every colour below is one of the eight brand values or
     one of the three surface values.
       ink #1E1A19 · coral #E54F25 · green #309359 · blue #28498D
       cream #EEEFE3 · muted #75736E · paper #FFFFFF
       line #C9C7BC (ghost border + card shadow)
     ⚠ NO OPACITY FOR COLOUR. Every grey is a solid hex. Opacity for motion is
     fine (the card's entrance).
     ⚠ S64 RULING: the lightened corals #F7E4D9 and #F0C9B5 and the old page
     base #F2F1EB are GONE. Selection is full coral, every tint is cream.
     Do not reintroduce a lightened brand colour.
     ⚠ QUICKSAND EVERYWHERE EXCEPT .ks-wz-h, which is Instrument Serif at
     weight 400. S64: the serif had been arriving BY ACCIDENT from Webflow's
     h2 styling, at weight 600 the browser was faking. Now it is deliberate.
     ⚠ 16px MINIMUM ON EVERY INPUT or Safari zooms in and does not zoom back.
     ====================================================================== */

  function ensureCss() {
    if (document.getElementById('ks-wz-css')) return;
    var s = document.createElement('style');
    s.id = 'ks-wz-css';
    s.textContent = [
      '#' + MOUNT_ID + '{font-family:Quicksand,system-ui,-apple-system,sans-serif;}',

      /* ---- overlay + card ---- */
      /* S71: IN THE PAGE FLOW, NOT AN OVERLAY. Ruled by Jennie: the global
         header and footer STAY on /signup and the wizard sits centred between
         them. Until S71 this was position:fixed with an opaque cream sheet at
         z-index 9000, which had been covering the global header since the file
         shipped. Do not restore the overlay. */
      /* S72: box-sizing is LOAD-BEARING for the fold. foldFit() sets
         min-height to card + padding, which is a BORDER-box figure. Under
         content-box the same number would add the padding a second time and
         the section would sit one padding too tall. */
      '.ks-wz{position:static;background:transparent;box-sizing:border-box;',
        'display:flex;align-items:center;justify-content:center;',
        'padding:64px 16px;}',

      /* S71: the six Memberstack form-blocks live in the page flow. mountForm()
         hides them, but only once a form is needed, so on step 1 they would all
         be visible under the wizard. Hidden structurally here instead. The
         chosen form ESCAPES this selector when it is moved into .ks-wz-formslot,
         because it is no longer a child of the mount. */
      '#' + MOUNT_ID + ' > .w-form{display:none;}',
      '.ks-wz-card{position:relative;width:100%;max-width:560px;background:#FFFFFF;',
        'border:1px solid #EEEFE3;border-radius:18px;padding:32px 28px 26px;',
        'box-shadow:0 10px 30px -12px #C9C7BC;',
        'animation:ks-wz-in 240ms ease-out both;}',
      '@keyframes ks-wz-in{from{transform:translateY(8px);opacity:0}to{transform:none;opacity:1}}',
      '@media (prefers-reduced-motion:reduce){.ks-wz-card{animation:none}}',
      /* S71: no min-height:100vh. In the flow that made a full-screen card sit
         inside the page; the card is content-height now and keeps its border,
         radius and shadow at every width. */
      '@media (max-width:600px){.ks-wz{padding:28px 12px 40px;}',
        '.ks-wz-card{max-width:none;padding:26px 20px 32px;}',
        '.ks-wz-h{font-size:35px;}}',

      /* ---- progress ---- */
      '.ks-wz-dots{display:flex;gap:6px;margin:6px 0 28px;}',
      '.ks-wz-dot{width:26px;height:3px;border-radius:2px;background:#EEEFE3;}',
      '.ks-wz-dot.is-done{background:#E54F25;}',
      '.ks-wz-dot.is-on{background:#E54F25;}',

      /* ---- type ---- */
      '.ks-wz-h{font-family:"Instrument Serif",Georgia,serif;font-size:41px;',
        'font-weight:400;color:#1E1A19;margin:0 0 12px;line-height:1.15;}',
      '.ks-wz-sub{font-size:15px;color:#75736E;margin:0 0 28px;line-height:1.5;}',
      /* Two stacked subs on shop-first: the first sits tight above the second. */
      '.ks-wz-sub--lead{margin-bottom:6px;}',
      '.ks-wz-headline{font-size:16px;font-weight:600;color:#1E1A19;margin:0 0 16px;}',
      /* The step 5 pre-frame line. Secondary weight and muted grey: it is
         context for the NEXT screen, and it must not compete with the ARL
         sentence above it, which is the one she actually agrees to. */
      '.ks-wz-preframe{font-size:13px;color:inherit;line-height:1.5;margin:14px 0 0;}'   /* S393: grey was unreadable on the coloured card */,
      '.ks-wz-body-text{font-size:16px;color:#1E1A19;line-height:1.6;margin:0 0 22px;}',

      /* ---- the fork (step 1) ---- */
      '.ks-wz-forks{display:flex;flex-direction:column;gap:12px;}',
      /* S386: the split card. The button is the white card with a coral
         outline; the coral top is its own span (.ks-wz-fork-top). */
      '.ks-wz-fork{display:flex;flex-direction:column;align-items:stretch;width:100%;text-align:left;cursor:pointer;',
        'border:2px solid #E54F25;border-radius:14px;padding:0;overflow:hidden;',
        'font-family:inherit;position:relative;',
        'transition:transform .15s ease,box-shadow .15s ease;}',
      /* HER RULING S80: the two forks get the SAME hover the four plan
         cards got in S70. Depth only, no colour change, so it cannot
         fight the fills or the has-pick dimming. Gated on (hover:hover)
         so it can never stick on a phone. */
      '@media (hover:hover){',
        '.ks-wz-fork:hover{transform:translateY(-2px);',
          'box-shadow:0 6px 16px rgba(30,26,25,.16);}}',
      '@media (prefers-reduced-motion:reduce){.ks-wz-fork{transition:none}}',
      /* ⚠⚠ RULED S69. THE FORK CARDS ARE FILLED WITH PINK — THE RESERVED
         ACCENT, NOW PLACED. Both forks share pink because it brands them as
         the two ways in, not two packages; the words tell them apart, not
         colour. Pink #F491A9 is light, so text is ink. Package colours
         (blue/green/yellow) stay OFF the forks so a fork never implies a
         plan, and coral stays off because it is the CTA colour. Selection is
         the SAME ink-ring + check language as the plan cards, so the whole
         wizard teaches ONE selection signal. Resting border is 2px
         transparent (above) so the ring never resizes the box on tap. */
      /* RULED S69: the two forks take DIFFERENT colours so they stop reading
         as twins. S70 HER RULING: Send = CORAL #E54F25 (white text), Shop =
         blue #28498D (white text). Pink #F491A9 is UNUSED again - it was
         'the reserved accent, placed' and it is unplaced once more. Borders
         removed; selection is the check + dim, same as the plan cards. */
      '.ks-wz-fork--send{background:#FFFFFF;color:#1E1A19;}',
      /* ⚠⚠ S196: INK, NOT BLUE - and it exists to VACATE blue for the plan
         cards. The freed gold could not come here (this fork leads to BOTH
         pack plans, so a clothing colour would say something false) and
         green means toys. Ink carries weight without carrying meaning.
         ⚠ IT STAYS A SOLID FILL. Step 1's own sub line says "Either option
         is right"; an outline against a solid would rank the two paths. */
      /* S385 HER RULING: BOTH FORKS CORAL. "the black shop first option looks
         like its wrong, lets make them both coral." The S196 ink above is
         retired; the two paths are told apart by their words. */
      /* S386: the coral moved to .ks-wz-fork-top; the card itself is white. */
      '.ks-wz-fork--shop{background:#FFFFFF;color:#1E1A19;}',
      '.ks-wz-fork-top{display:flex;align-items:center;gap:14px;position:relative;',
        'background:#E54F25;color:#FFFFFF;padding:16px 46px 16px 18px;}',
      /* S469 HERS: the shop-first top is her blue; send-first stays coral. */
      '.ks-wz-fork--shop .ks-wz-fork-top{background:#28498D;}',
      /* S469: each card's outline matches its own top (the shop card was ringed in coral). */
      '.ks-wz-fork--shop{border-color:#28498D;}',
      '.ks-wz-forks.has-pick .ks-wz-fork:not(.is-on){opacity:.5;}',
      '.ks-wz-fork-txt{display:block;flex:1 1 auto;min-width:0;}',
      '.ks-wz-fork-t{display:block;font-size:17px;font-weight:600;color:#FFFFFF;}',
      /* S386: kept whole, so on a phone it drops to the next line in one piece. */
      /* S469 HERS: an ink pill on its own line under the heading. */
      '.ks-wz-fork-n{display:inline-block;margin-top:6px;background:#1E1A19;color:#EDECE0;',
        'border-radius:999px;padding:3px 11px;font-size:14px;font-weight:500;white-space:nowrap;}',
      '.ks-wz-fork-s{display:block;font-size:14px;font-weight:500;color:#1E1A19;line-height:1.45;padding:12px 18px 14px;}',
      /* the drawn check, inheriting ink so it matches the fork text */
      /* S393 HER RULING, OPTION A: a white ring with an ARROW always shows,
         so the card reads as tap-me. Picked = filled white, the arrow gives
         way to an ink check. The plan cards keep a plain ring: they do not
         move on by themselves, so an arrow there would say something false. */
      '.ks-wz-fork-check{display:block;position:absolute;right:16px;top:50%;margin-top:-12px;',
        'width:24px;height:24px;box-sizing:border-box;border:2px solid #FFFFFF;border-radius:50%;}',
      '.ks-wz-fork.is-on .ks-wz-fork-check{background:#FFFFFF;}',
      '.ks-wz-fork-check::after{content:"";position:absolute;left:7px;top:3px;display:none;',
        'width:5px;height:10px;border:solid #1E1A19;border-width:0 2px 2px 0;',
        'transform:rotate(45deg);}',
      '.ks-wz-fork.is-on .ks-wz-fork-check::after{display:block;}',
      /* S469: the S393 arrow inside the ring is gone. A tap no longer moves
         on (Continue does), so the ring is plain, like the plan cards. */

      /* ---- plan cards (step 2) ---- */
      '.ks-wz-plans{display:flex;flex-direction:column;gap:12px;}',
      /* NO overflow:hidden ON THIS RULE. It clipped the floating
         'Best of both' badge (top:-11px) dead along the card's top edge:
         11px of a 28px pill, measured live S70. The --both sheen pseudos
         now round themselves with border-radius:inherit, which is the only
         job the clip was doing. DO NOT RESTORE IT. */
      '.ks-wz-plan{display:block;width:100%;text-align:left;cursor:pointer;',
        'border:0;border-radius:14px;',
        'padding:16px 18px;',
        'font-family:inherit;position:relative;',
        'transition:transform .15s ease,box-shadow .15s ease;}',
      /* S70 HER RULING: a subtle hover on all four plan cards. Gated on
         (hover:hover) so it can NEVER stick on a phone, and cancelled
         under prefers-reduced-motion. Depth only, no colour change, so
         it cannot fight the card fills or the has-pick dimming. */
      '@media (hover:hover){',
        '.ks-wz-plan:hover{transform:translateY(-2px);',
          'box-shadow:0 6px 16px rgba(30,26,25,.16);}',
        '.ks-wz-plan--both:hover{box-shadow:0 10px 26px rgba(30,26,25,.28);}}',
      '@media (prefers-reduced-motion:reduce){.ks-wz-plan{transition:none}}',
      /* ⚠⚠ RULED S69. COLOUR IS PACKAGE IDENTITY, NOT what-is-in-the-bag.
         The whole card is filled with its package colour and a member learns
         it once. Packages use BLUE / GREEN / YELLOW only; CORAL/RED IS HELD
         FOR THE CTAs (Continue, Create) AND NEVER APPEARS ON A CARD; PINK is
         reserved as an accent, not yet placed. This SUPERSEDES S68 Option B
         (cream selected card, white unselected) and the S69 8px left rule —
         both are gone. Text flips per fill for contrast: ink on the light
         yellow, white on the darker green and blue. Everything Bag is the
         only two-class plan, so its fill is the blue+green split. */
      /* ⚠⚠ RULED S69 (revised): COLOUR = WHAT IS IN THE BAG, not package.
         Clothing YELLOW, toys GREEN. So BOTH clothing plans (Basics, Full
         Wardrobe) are yellow — told apart by name and price, not colour —
         and the Everything Bag is the yellow+green split because it is both.
         This freed BLUE, which now joins pink on the fork step. Approved
         hexes only; the earlier #3A2905 / plum text were INVENTED and are
         corrected to ink #1E1A19 here. */
      /* ⚠⚠ RULED S74, HERS: ALL THREE GOLDS BECOME ONE GOLD - the Full
         Wardrobe gradient. She did not like Basics and Full Wardrobe sitting
         side by side in two slightly different golds. THIS RETIRES #EDA920 AS
         A PLAN-CARD FILL. It stays a brand colour; it is just not a card any
         more. NO NEW HEXES - these are the same three she okayed in S69.
         ⚠ --clothing AND --gold ARE ONE RULE ON PURPOSE, so the gold gradient
         string exists in one place here rather than two that can drift. The
         JS still adds ks-wz-plan--gold to the Full Wardrobe card (planCard);
         left alone deliberately, so the seam survives if they are ever split
         again. THE OTHER COPY OF THIS GRADIENT IS THE EVERYTHING BAG'S
         background-image. Change one, change both.
         ⚠ The shop-first Basics pack card is cls:'clothing', so it follows
         this rule for free. Both clothing cards change together. */
      /* S196 HER RULING: FLAT BLUE #28498D, WHITE TEXT. The gold is retired
         from the cards entirely. FLAT, NOT A GRADIENT - gold needed the
         light-to-dark sheen because a flat gold reads as yellow; blue has no
         such problem, so a gradient here would only rank the two clothing
         plans against each other, which is the same move as the badge S56
         cut. White on #28498D measures 8.65, AA at normal size.
         ⚠⚠ THE OTHER COPY OF THIS FILL IS THE EVERYTHING BAG'S
         background-image. Change one, change both. */
      '.ks-wz-plan--clothing,.ks-wz-plan--gold{',
        'background:#28498D;',
        'color:#FFFFFF;}',
   /* ⚠⚠ RULED S73, HERS: ANY GREEN BACKGROUND TAKES WHITE TEXT. The S69
         green could not carry it — white measured 1.80 / 2.74 / 3.86 against
         its stops #8AD0A6 / #4FAE7A / #309359, failing AA at every one, which
         is exactly why S69 flipped this card to ink. SO THE GREEN GOT DARKER
         RATHER THAN THE TEXT GOING WHITE ON THE OLD GREEN: white now reads
         4.95 / 6.12 / 7.94, AA at every stop. Her own words are the reason
         this shape works — white renders great "as long as it is over the
         darker shade of the green gradient."
         ⚠ THREE NEW HEXES, ADDED WITH HER OKAY, exactly as the Full Wardrobe
         golds were: #2A7F4C #256F43 #1F5C38. Brand green #309359 tops out at
         3.86 against white and STRUCTURALLY CANNOT carry white body text, so
         there was no way to do this inside the existing eight.
         ⚠⚠ THIS NO LONGER MATCHES THE EVERYTHING BAG'S GREEN ::before AND
         THAT IS DELIBERATE. Do not resync them; see the --both block. */
      '.ks-wz-plan--toy{background:linear-gradient(160deg,#2A7F4C 0%,#256F43 40%,#1F5C38 100%);color:#FFFFFF;}',
      /* ⚠ EVERYTHING BAG TEXT IS INK, not white: white on the yellow half
         fails contrast, ink on the yellow half is perfect and on green is
         acceptable for large/bold text. Ink is the least-bad single choice
         for a two-colour fill. Watch this one on the render. */
      /* ⚠⚠ RETIRED S196 - HISTORY ONLY. THE GOLD IS OFF THE CARDS AND THESE
         THREE HEXES ARE LIVE NOWHERE IN THIS FILE. Kept because the REASONING
         is what made flat blue available: gold had to be a gradient, blue does
         not, so a blue gradient would be decoration rather than legibility.
         ⚠⚠ RULED S69, AND WHY THAT GRADIENT EXISTED AT ALL: gold
         reads as GOLD only as a light-to-dark sheen. A flat gold always reads
         as yellow on screen, which is why reaching for a different flat hex
         will not fix it. Her pick, and the three hexes #F7DE8A #E0B838
         #A67C0A were added with her explicit okay. Ink passes AA-normal even
         at the dark end #A67C0A (4.53).
         ⚠ THE --gold RULE ITSELF MOVED UP (S74) and now shares one
         declaration with --clothing. THERE IS NO SEPARATE --gold RULE ANY
         MORE. Do not re-add one. */
      /* ⚠⚠ RULED S74, HERS, AND IT SUPERSEDES THE ENTIRE S69/S73 SPLIT-CARD
         MODEL: THE EVERYTHING BAG IS A GOLD CARD WITH A SHORT DARK-GREEN BAND
         ACROSS THE TOP. Not a left/right split. ALL TEXT SITS ON GOLD, IN INK,
         AND NOTHING CROSSES A FILL BOUNDARY - which is the whole point of the
         shape, not a side effect of it.
         ⚠⚠ THIS KILLS THE OLD 'THE EVERYTHING BAG IS THE ONE EXCLUSION / DO
         NOT RESYNC THE GREENS' RULE. That exclusion existed ONLY because text
         spanned both fills, so darkening the green would have wrecked the ink
         lines running onto the gold. Nothing spans anything now, so BOTH
         GREENS ARE THE SAME DARK GRADIENT as --toy and are meant to stay so.
         ⚠⚠ WHY THE PROPORTION IS RIGHT, so it is not re-opened as taste: the
         plan is TEN clothing swaps against THREE toy ones. The set now reads
         no green = no toys · all green = only toys · a band of green = some
         toys. The amount of green is the amount of toy. A half-and-half card
         always overstated the toy side.
         ⚠ TWO BACKGROUND LAYERS ON THE ELEMENT ITSELF, NOT PSEUDOS. The old
         ::before / ::after split layers are GONE. background-repeat:no-repeat
         IS LOAD-BEARING - the band layer is sized 100% 34px, so without it the
         band tiles all the way down the card.
         ⚠ isolation:isolate STAYS even though the -z pseudos are gone. The
         shine sits at z-index 2 and the badge at 3, and the card only makes
         its own stacking context on hover (transform); isolate is what keeps
         that consistent at rest.
         ⚠⚠ THE GOLD MUST MATCH .ks-wz-plan--clothing EXACTLY AND THE GREEN
         MUST MATCH .ks-wz-plan--toy EXACTLY. Two copies of each gradient live
         in this file and this is one of them. Change one, change both. */
      /* ⚠⚠⚠ S196: THIS color: IS THE SECOND HARDCODED INK ON THIS CARD AND
         IT SETS EVERY LINE ON IT. Left at ink it would have shipped black on
         navy - perfect in the Designer, unreadable on the page. The lower
         fill is now blue, so white is correct here and on the green band. */
      '.ks-wz-plan--both{color:#FFFFFF;isolation:isolate;',
        'background-image:linear-gradient(160deg,#2A7F4C 0%,#256F43 40%,#1F5C38 100%),',
          'linear-gradient(#28498D,#28498D);',
        'background-size:100% 34px,100% 100%;',
        'background-position:left top,left top;',
        'background-repeat:no-repeat;}',
      /* ⚠⚠ THE PRICE IS WHITE AGAIN AS OF S196, AND THAT IS THE THIRD TIME
         THIS ONE LINE HAS TURNED OVER. White was right on the green half
         (S69, S73); ink was right once the price sat on GOLD (S74), where
         white measured 1.33 / 1.89 / 3.81 and failed at every stop. The gold
         is now GONE and the fill under this price is #28498D, where white
         reads 8.65. So it inherits white with every other line on the card.
         ▶ THE S74 COMMENT THAT STOOD HERE SAID "DO NOT RESTORE THE WHITE"
         AND WAS TRUE FOR AS LONG AS THE CARD WAS GOLD. It is kept in this
         note rather than deleted, because the RULE it encodes still holds:
         THE PRICE FOLLOWS THE FILL, and whoever changes the fill next owes
         this line a contrast reading before they ship. */
      /* RULED S69: recommended-tier emphasis. S70 HER RULING: the extra top
         separation is REMOVED so all four cards sit an equal 12px apart and
         the shadow alone carries the emphasis. The rgbas in this file are
         functional depth or tint only, never a brand colour. */
      /* ⚠ 62px, NOT S70's 52px: the band is 34px and the enlarged badge
         reaches ~49px down the card. This is the clearance for both. */
      '.ks-wz-plan--both{padding-top:62px;',
        'box-shadow:0 6px 18px rgba(30,26,25,.22);}',
      /* S70 HER RULING: the Everything Bag title is bigger. Weight stays
         600 - the standing type rule caps Quicksand at 600 and 700 would
         risk faux-bold. The size step is doing the work. */
      /* S196 HER RULING: EDITORIAL LARGE, 34/22 base with this card keeping
         its S70 step up. THE SIZE DOES ALL THE WORK - Instrument Serif is
         loaded at 400 only, so a heavier weight would be faked. */
      '.ks-wz-plan--both .ks-wz-plan-title-a{font-size:38px;}',
      /* ⚠ RULED S69: BORDERS REMOVED. Selection is the drawn check plus
         the dimming of the others — no ring, no outline. With no border in
         any state the box never resizes on tap, so no-jump holds for free. */
      '.ks-wz-plans.has-pick .ks-wz-plan:not(.is-on){opacity:.5;}',
      /* The check is DRAWN, not a glyph, and inherits the card's text colour
         so it is ink on yellow and white on green/blue. */
      /* S393 HER RULING: the same EMPTY RING as step 1, always showing.
         Picked = filled white, ink check, plus an ink outline round the card.
         outline, not border, so the box never resizes on tap. */
      '.ks-wz-plan-check{display:block;position:absolute;right:16px;bottom:14px;',
        'width:24px;height:24px;box-sizing:border-box;border:2px solid currentColor;border-radius:50%;}',
      '.ks-wz-plan.is-on .ks-wz-plan-check{background:#FFFFFF;border-color:#FFFFFF;}',
      '.ks-wz-plan-check::after{content:"";position:absolute;left:7px;top:3px;display:none;',
        'width:5px;height:10px;border:solid #1E1A19;border-width:0 2px 2px 0;',
        'transform:rotate(45deg);}',
      '.ks-wz-plan.is-on .ks-wz-plan-check::after{display:block;}',
      '.ks-wz-plan.is-on{outline:3px solid #1E1A19;outline-offset:2px;}',
      '.ks-wz-plans-note{font-size:14px;color:#75736E;line-height:1.5;margin:10px 0 0;}',
      '.ks-wz-plan-top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;}',
      /* ⚠⚠ S196: WEIGHT 400, NOT 600, AND THE SIZE DOES THE WORK. Instrument
         Serif is loaded at 400 ONLY - read live off /signup's document.fonts
         - so anything heavier is FAKED by the browser. Same reason .ks-wz-h
         is pinned at 400. DO NOT REACH FOR A WEIGHT HERE.
         ✅ THE ITALIC ON title-b IS A REAL FACE, NOT A SYNTHESISED ONE:
         Instrument Serif italic 400 is loaded on this page, confirmed in the
         same read. That is what makes this line safe and the value chip's
         Quicksand italic unsafe. */
      '.ks-wz-plan-title-a{display:block;font-family:"Instrument Serif",Georgia,serif;',
        'font-size:34px;font-weight:400;line-height:1.05;color:inherit;}',
      '.ks-wz-plan-title-b{display:block;font-family:"Instrument Serif",Georgia,serif;',
        'font-style:italic;font-size:22px;font-weight:400;color:inherit;',
        'opacity:.82;margin-top:2px;}',
      /* price sits TOP RIGHT on every card, no exceptions */
      '.ks-wz-plan-price{flex:0 0 auto;font-size:14px;font-weight:600;color:inherit;',
        'text-align:right;white-space:nowrap;}',
      '.ks-wz-plan-lines{margin-top:10px;padding-right:36px;}',
      /* ⚠⚠ RULED S74: the badge is ENLARGED and STRADDLES THE JOIN between
         the green band and the gold - half on each. THIS IS NOT THE S70 BUG
         COMING BACK. S70's clipping was the badge against the CARD'S OUTER
         EDGE under overflow:hidden, and that clip is gone and stays gone (see
         .ks-wz-plans). THIS join is INSIDE the card, so there is nothing there
         that can clip it. Same-looking picture, different problem.
         ⚠ THE BAND IS 34px AND THE BADGE SITS AT top:19px. Those two numbers
         are what makes it straddle. Move one and re-check the other.
         ⚠ left:18px keeps it flush with the card's own left padding and with
         the title beneath it (the S70 alignment, kept).
         ⚠ ONLY THE EVERYTHING BAG EVER RENDERS A BADGE - planCard appends it
         for the 'everything' slug only - so this rule is left unscoped. A
         second badged card would inherit this size. */
      /* ⚠⚠ S196 HER RULING: AMBER PILL, INK TEXT, A DRAWN STAR INSIDE IT,
         SPINNING, reading "Best of both worlds". It REPLACES the coral pill
         that stood here, which also takes this page back from FIVE coral
         jobs to four (the S56 ceiling).
         ⚠ MEASURED, NOT EYEBALLED: ink on amber 8.54 - amber can only ever
         be a fill with DARK text (white on it reads 2.02, cream 1.74). The
         pill itself reads 4.28 on the blue and 3.93 on the green band, both
         over the 3.0 bar for a graphical mark.
         ⚠⚠ THE STAR IS A CLIP-PATH, NEVER A TEXT GLYPH. A character depends
         on whatever font is available and renders differently on a phone.
         ⚠ CSS ONLY, NO JS: the rule that draws the star also places it, so
         if the animation never runs the star is still there, sitting still.
         Failure lands on "no movement", never on "no star".
         ⚠ currentColor is deliberate - one ink source for text and star. */
      '.ks-wz-plan-badge{position:absolute;top:19px;left:18px;z-index:3;',
        'display:inline-flex;align-items:center;gap:7px;',
        'background:#E5AD43;color:#1E1A19;font-size:13px;font-weight:600;',
        'letter-spacing:.04em;padding:7px 17px;border-radius:999px;',
        'box-shadow:0 2px 6px rgba(30,26,25,.18);}',
      '.ks-wz-plan-badge::before{content:"";flex:0 0 auto;width:14px;height:14px;',
        'background:currentColor;',
        'clip-path:polygon(50% 0%,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%);',
        'animation:ks-wz-star 14s linear infinite;}',
      '@keyframes ks-wz-star{to{transform:rotate(360deg)}}',
      '@media (prefers-reduced-motion:reduce){.ks-wz-plan-badge::before{animation:none}}',
      /* S70 HER RULING: the Everything Bag catches the light when it is
         hovered on desktop or picked on a phone. pointer-events:none so it
         can never eat a tap; ONE pass, never a loop; gone entirely under
         prefers-reduced-motion. The badge sits at z-index 3, above it. */
      '.ks-wz-plan-shine{position:absolute;inset:0;border-radius:inherit;',
        'overflow:hidden;pointer-events:none;z-index:2;}',
      '.ks-wz-plan-shine::after{content:"";position:absolute;top:-20%;bottom:-20%;',
        'width:38%;left:-60%;transform:skewX(-14deg);',
        'background:linear-gradient(100deg,rgba(255,255,255,0) 0%,',
          'rgba(255,255,255,.42) 50%,rgba(255,255,255,0) 100%);}',
      '@keyframes ks-wz-shine{from{left:-60%}to{left:130%}}',
      '.ks-wz-plan--both.is-on .ks-wz-plan-shine::after{animation:ks-wz-shine .9s ease-out 1;}',
      '@media (hover:hover){',
        '.ks-wz-plan--both:hover .ks-wz-plan-shine::after{animation:ks-wz-shine .9s ease-out 1;}}',
      '@media (prefers-reduced-motion:reduce){.ks-wz-plan-shine{display:none}}',
      /* ⚠⚠ S196 HER RULING: BOTH CHARGES SHARE ONE RIGHT MARGIN. The price
         sits in .ks-wz-plan-top, which has no right padding, while this row
         lives inside .ks-wz-plan-lines and its padding-right:26px was
         stopping "plus $75 once" 26px short of the price above it. The
         negative margin pulls THIS ROW ONLY back to the card's own padding
         edge, so the text lines keep their clearance and the two charges
         line up. Only pack cards render a row, so nothing else can move. */
      '.ks-wz-plan-row{display:flex;justify-content:space-between;align-items:baseline;gap:10px;',
        'margin-right:-26px;}',
      /* ⚠⚠ S196 HER RULING: THE THREE QUICKSAND LINES CARRY THREE DISTINCT
         WEIGHTS - 700 / 500 / 400 - because none of them can be italic
         (Quicksand is roman-only, read live off /signup). The italic is the
         serif sub-line's job and cannot be borrowed down here.
         ⚠⚠⚠ 700 BREAKS THIS FILE'S OWN "cap Quicksand at 600" NOTE, AND THE
         REASON THAT NOTE GAVE IS FALSIFIED: it says 700 risks a faux-bold,
         but document.fonts on the live page lists Quicksand normal 700 as a
         LOADED FACE. 700 here is real, not synthesised. The cap survives as a
         TASTE rule if she wants it; it is no longer a technical one. */
      '.ks-wz-plan-credits{font-size:15px;font-weight:700;color:inherit;}',
      '.ks-wz-plan-once{font-size:14px;font-weight:500;color:inherit;opacity:.85;white-space:nowrap;}',
      '.ks-wz-plan-swaps{font-size:14px;font-weight:500;color:inherit;margin-top:4px;}',
      /* APPROVED S78, BUILT S80. One pitch line per plan, UNDER the swaps
         line and ABOVE the value chip. color:inherit is load-bearing - it
         takes the card's own text colour, so it is ink on the golds and
         white on the dark green without a second rule. DO NOT hardcode a
         colour here or it repeats the value-chip trap. */
      '.ks-wz-plan-pitch{font-size:13px;font-weight:400;color:inherit;',
        'margin-top:4px;line-height:1.4;}',
      /* ⚠ RULED S69: value becomes a CREAM chip (approved #EEEFE3, ink
         text) so it reads on every card colour. Copy UNCHANGED ('Up to
         $X value') per her locked-copy rule — dropping 'Up to' is a copy
         decision, not built. */
      /* ⚠ S196: EVERY CARD IS A DARK FILL NOW, so the chip is white on a
         white tint on all four and the --toy override that used to do this
         is deleted rather than left inert.
         ⚠⚠ IT IS UPRIGHT AND MUST STAY UPRIGHT - HER RULING S196. Quicksand
         is a roman-only family (read live off /signup: normal 300-700 and no
         italic at any weight), so font-style:italic here would be a browser
         SYNTHESISED slant, which distorts a geometric font's rounds. The
         tinted pill is what separates this line; it does not need a lean. */
   '.ks-wz-plan-value{display:inline-block;font-size:12px;font-weight:600;color:#FFFFFF;',
        'background:rgba(255,255,255,.18);padding:3px 9px;border-radius:999px;margin-top:8px;}',
      /* ⚠⚠ S73: THE CHIP HARDCODES INK AND DOES NOT INHERIT, so the darkened
         green card would have kept BLACK TEXT ON A DARK TINT — unreadable,
         and invisible to anyone auditing only the card's own color rule. On
         green it flips to white on a light tint. The rgba is a tint of the
         fill underneath, which is one of the three jobs rgba is allowed. */
      /* the .ks-wz-plan--toy .ks-wz-plan-value override was DELETED S196 -
         the base rule now says exactly what it said, on every card. */

      /* ⚠ RULED S69: benefits FRAME the choice up top — no filled box,
         a divider under them, text larger (15px) and bolder (600).
         S70 HER OVERRIDE: the heading and the checks are now CORAL
         #E54F25. That reverses the S69 'coral is held for the CTAs and
         never appears elsewhere' rule - coral now does two jobs on this
         screen. Green still means only toys, which was the real point of
         moving the checks off green in the first place. */
      '.ks-wz-includes{margin:20px 0 0;padding:18px 0 0;border-top:1px solid #C9C7BC;}',
      '.ks-wz-includes-h{font-size:13px;font-weight:600;color:#E54F25;',
        'text-transform:uppercase;letter-spacing:.05em;margin-bottom:12px;}',
      '.ks-wz-includes-list{list-style:none;margin:0;padding:0;}',
      '.ks-wz-includes-list li{position:relative;padding-left:26px;font-size:15px;',
        'font-weight:600;color:#1E1A19;line-height:1.5;margin-bottom:9px;}',
      '.ks-wz-includes-list li:last-child{margin-bottom:0;}',
      '.ks-wz-includes-list li::before{content:"";position:absolute;left:3px;top:6px;',
        'width:11px;height:6px;border-left:2.5px solid #E54F25;border-bottom:2.5px solid #E54F25;',
        'transform:rotate(-45deg);}',

      /* ---- fields ---- */
      '.ks-wz-field{margin-bottom:14px;}',
      '.ks-wz-label{display:block;font-size:13px;font-weight:600;color:#1E1A19;margin-bottom:5px;}',
      '.ks-wz-input{display:block;width:100%;box-sizing:border-box;font-family:inherit;',
        'font-size:16px;color:#1E1A19;background:#FFFFFF;border:1px solid #EEEFE3;',
        'border-radius:10px;padding:12px 12px;}',
      '.ks-wz-input:focus{outline:none;border-color:#E54F25;}',
      '.ks-wz-hint{margin:-4px 0 12px;}',
      /* S186: THE NUDGE IS A MESSAGE, NOT A STRAY LINK. Her ask, "i almost
         missed it myself" - and on a passwordless system a missed typo is an
         account nobody can enter and an inbox nobody can reach.
         ⚠ IT CAME OFF #28498D, WHICH IS THE SHOP-FIRST FORK COLOUR. Colour
         means something in this flow, and a blue nudge on the details step was
         pointing at a path it has nothing to do with. It takes ink instead of
         coral ON PURPOSE: coral already does four jobs here and a fifth ends
         the rule. The prominence comes from the box, not from a new hex. */
      '.ks-wz-nudge{margin-top:8px;background:#EEEFE3;border:1px solid #C9C7BC;',
        'border-radius:10px;padding:10px 12px;}',
      '.ks-wz-nudge-btn{background:none;border:0;padding:0;cursor:pointer;font-family:inherit;',
        'text-align:left;font-size:15px;font-weight:700;color:#1E1A19;text-decoration:underline;}',
      '.ks-wz-err{font-size:14px;color:#1E1A19;font-weight:600;margin:10px 0 0;}',
      '.ks-wz-link{background:none;border:0;padding:0;cursor:pointer;font-family:inherit;',
        'font-size:14px;font-weight:600;color:#1E1A19;text-decoration:underline;margin-top:14px;}',

      /* the form's own three elements, inherited from Webflow, normalised */
      '.ks-wz-formslot .w-form{margin:0;}',
      '.ks-wz-formslot label{display:block;font-size:13px;font-weight:600;color:#1E1A19;',
        'margin-bottom:5px;font-family:inherit;}',
      '.ks-wz-formslot input[type="text"],.ks-wz-formslot input[type="email"]{',
        'display:block;width:100%;box-sizing:border-box;height:auto;font-family:inherit;',
        'font-size:16px;color:#1E1A19;background:#FFFFFF;border:1px solid #EEEFE3;',
        'border-radius:10px;padding:12px 12px;margin-bottom:14px;}',
      '.ks-wz-formslot input[type="text"]:focus,.ks-wz-formslot input[type="email"]:focus{',
        'outline:none;border-color:#E54F25;}',
      '.ks-wz-formslot input[type="submit"]{display:block;width:100%;cursor:pointer;',
        'font-family:inherit;font-size:16px;font-weight:600;color:#FFFFFF;background:#E54F25;',
        'border:1px solid #E54F25;border-radius:999px;padding:14px 20px;margin-top:18px;}',
      /* ⚠ S64: the consent guard was always correct; the button just PAINTED
         live because nothing styled a locked form submit. Look only. */
      '.ks-wz-formslot input[type="submit"].is-locked{background:#EEEFE3;',
        'border-color:#EEEFE3;color:#75736E;cursor:default;}',
      /* ⚠ S64: Memberstack's own component copy rode in with the form-move —
         an H1, an intro P and a field disclaimer, baked into all six forms in
         Webflow at S62. Hidden here so the Designer stays untouched. */
      '.ks-wz-formslot form h1,.ks-wz-formslot form h2,.ks-wz-formslot form h3,',
        '.ks-wz-formslot form p{display:none !important;}',
      /* S69: Memberstack's field disclaimer ("We'll email you a code to
         safely sign up.") is a DIV.disclaimer, so the h1/h2/h3/p rule
         above never caught it. READ LIVE off all six forms first: one
         .disclaimer per form, identical shape, nothing else inside a
         moved form wears the class. SCOPED — this is NOT a widening of
         the deliberately broad rule above. */
      '.ks-wz-formslot form .disclaimer{display:none !important;}',

      /* ---- the address question ---- */
      '.ks-wz-ask{margin-top:16px;}',
      /* S455: the browser-back warning. Sits over the page, in front of the header. */
      '.ks-wz-leave{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(30,26,25,.45);}',
      '.ks-wz-leave-card{background:#FFFFFF;border-radius:16px;max-width:420px;width:100%;padding:24px;box-shadow:0 12px 40px rgba(30,26,25,.25);font-family:Quicksand,system-ui,-apple-system,sans-serif;}',
      '.ks-wz-leave-text{font-size:16px;line-height:1.5;color:#1E1A19;margin:0 0 18px;}',
      '.ks-wz-leave-row{display:flex;gap:10px;flex-wrap:wrap;}',
      '.ks-wz-ask-text{font-size:15px;color:#1E1A19;line-height:1.5;margin:0 0 12px;}',
      '.ks-wz-ask-addr{background:#EEEFE3;border-radius:10px;padding:12px 14px;',
        'font-size:15px;color:#1E1A19;line-height:1.5;margin-bottom:12px;}',
      '.ks-wz-ask-row{display:flex;gap:10px;flex-wrap:wrap;}',

      /* ---- step 5 ---- */
      '.ks-wz-summary{background:#EEEFE3;border-radius:14px;padding:18px 18px;margin-bottom:28px;}',
      '.ks-wz-sum-row{display:flex;justify-content:space-between;gap:12px;',
        'font-size:14px;color:#1E1A19;padding:6px 0;line-height:1.45;}',
      '.ks-wz-sum-row+.ks-wz-sum-row{border-top:1px solid #FFFFFF;}',
      '.ks-wz-sum-b{color:#75736E;text-align:right;white-space:nowrap;}',
      /* S394: labelled detail rows (Name / Email / Ship to). */
      '.ks-wz-sum-k{color:#75736E;white-space:nowrap;}',
      '.ks-wz-sum-v{min-width:0;text-align:right;overflow-wrap:anywhere;}',
      '.ks-wz-sum-v .ks-wz-link{margin-left:10px;}',
      /* S202: .ks-wz-link carries margin-top:14px for the two stacked links on
         step 6. Inside a summary row that margin drops the Edit out of line, so
         it is killed here. TWO CLASSES, (0,2,0), so it beats the bare rule on
         specificity and NOT on source order. Placed with its siblings, never
         appended - the end of this block is inside a media query. */
      '.ks-wz-sum-row .ks-wz-link{margin-top:0;}',
      '.ks-wz-consent{display:flex;gap:10px;align-items:flex-start;cursor:pointer;',
        'background:#EEEFE3;border:1px solid #EEEFE3;border-left:3px solid #E54F25;',
        'border-radius:14px;padding:18px 18px;}',
      '.ks-wz-consent-box{flex:0 0 auto;width:18px;height:18px;margin:2px 0 0;',
        'accent-color:#309359;cursor:pointer;}',
      '.ks-wz-consent-text{font-size:15px;color:#1E1A19;line-height:1.55;}',
      /* ⚠⚠ RULED S74, HERS: BOLD, NO UNDERLINE. Nothing in ARL requires an
         underline, and weight is a NON-COLOUR cue, so this still satisfies
         the accessibility rule against signalling a link with colour alone.
         The surrounding .ks-wz-consent-text sets no weight, so 600 here is a
         real contrast against it. THE WORDS DO NOT CHANGE - NO TERMS_VERSION
         BUMP. ⚠ 600 is the cap on purpose: Quicksand faux-bolds above it. */
      '.ks-wz-consent-link{color:#1E1A19;font-weight:600;text-decoration:none;}',

      /* S72: the assent line is genuinely secondary text and takes NO
         meaning-bearing colour — muted grey only. Under the affirmed ARL
         sentence, which stays 15px ink because it is the one she agrees to. */
      '.ks-wz-assent{margin:14px 0 0;font-size:13px;line-height:1.55;color:#75736E;}',
      '.ks-wz-assent-link{color:#75736E;text-decoration:underline;}',

      /* ---- nav + buttons ---- */
      '.ks-wz-nav{display:flex;gap:10px;align-items:center;margin-top:28px;}',
      /* ⚠⚠ RULED S74, HERS: BACK MOVES TO THE TOP RIGHT, beside the progress
         dots. It is no longer in the bottom nav row with Continue.
         ⚠ THE STEPS 2-5 / GONE AT 6 RULE IS UNTOUCHED. paintNav still owns
         backBtn.style.display and that line did not change - the button only
         moved house. Do not re-implement the hide rule up here.
         ⚠ The dots' old bottom margin moved onto this row, so the spacing
         under the header is unchanged. */
      '.ks-wz-top{display:flex;align-items:center;justify-content:space-between;',
        'gap:12px;margin:6px 0 28px;}',
      '.ks-wz-top .ks-wz-dots{margin:0;}',
      '.ks-wz-top .ks-wz-btn{padding:7px 14px;font-size:14px;flex:0 0 auto;}',
      /* S186: BACK WAS BEING MISSED, HERS - "i've even missed it a few times
         and accidentally clicked back in the browser which makes me start over
         again." That is the S55 accepted cost arriving in practice: browser
         back leaves /signup entirely now that the wizard is IN THE PAGE FLOW
         rather than an overlay, and the S59 ruling keeps wizard state out of
         sessionStorage, so the trip back is a fresh step 1.
         ⚠ THIS IS THE CHEAP HALF ONLY. It makes the real Back easier to find;
         it does NOT make the browser's Back safe. The two candidate fixes for
         that - intercepting history, or persisting state - are both already on
         record as deliberately deferred (S55, S59). HERS TO RULE, NOT A BUILD.
         ⚠⚠ THE ARROW IS A PSEUDO-ELEMENT SO THE APPROVED "Back" STRING IS NOT
         TOUCHED, and it is written \u2190 in the escape style this file uses for
         every non-ASCII character in output.
         ⚠⚠ THIS RULE MUST STAY BELOW '.ks-wz-top .ks-wz-btn'. Both are (0,2,0),
         so SOURCE ORDER is the only thing deciding the padding. Move it above
         and the bigger tap target silently stops applying.
         ⚠ SCOPED TO .ks-wz-top ON PURPOSE - .ks-wz-btn-ghost is also worn by
         the confirm dialog's "no" button, which must not grow an arrow.
         ⚠ Ink border rather than coral: coral already does four jobs on this
         page and a fifth ends the rule, and Back must not compete with
         Continue. It stays TOP RIGHT - the S74 ruling is untouched. */
      /* S200, HERS: BACK IS A CORAL PILL WITH WHITE TEXT ON **EVERY** STEP,
         not only the coloured ones. It KNOWINGLY REVERSES S186's ink Back and
         takes coral past the four §2 jobs as a fifth. She was shown both and
         ruled anyway. DO NOT "CORRECT" IT BACK TO INK.
         ⚠ STILL SCOPED TO .ks-wz-top - .ks-wz-btn-ghost is also worn by the
         confirm dialog's "no" button, which must not grow a fill or an arrow.
         ⚠ AND IT MUST STAY BELOW '.ks-wz-top .ks-wz-btn': both are (0,2,0), so
         source order alone decides the padding (§STATE). */
      '.ks-wz-top .ks-wz-btn-ghost{background:#E54F25;border-color:#E54F25;',
        'color:#FFFFFF;font-weight:600;padding:9px 16px;}',
      '.ks-wz-top .ks-wz-btn-ghost::before{content:"\u2190";margin-right:6px;font-weight:400;}',
      /* ⚠ RULED S74: the name and the email STOP SHARING A ROW - the name
         wrapped to two lines beside the email and read as broken. They are
         now one value per row, which is the shape the address row already
         used. overflow-wrap lets a long email break rather than overflow. */
      '.ks-wz-sum-a{min-width:0;overflow-wrap:anywhere;}',
      '.ks-wz-sum-sub{display:block;font-size:13px;color:#75736E;margin-top:2px;}',   /* S421 */
      /* ⚠ RULED S74: step 6 gets intentional styling. The code field is
         MEMBERSTACK'S OWN INPUT inside the moved form, reached through the
         same seam the script uses (SEL.codeWrap). This is the ONE change in
         this commit that is a proposal rather than a ruling - look at it.
         ⚠ It is CSS only. Nothing about the binding is touched. */
      '.ks-wz-formslot [data-ms-passwordless="step-2"] input{',
        'font-size:24px;font-weight:600;letter-spacing:.32em;text-align:center;',
        'font-family:inherit;color:#1E1A19;}',
      '.ks-wz-btn{font-family:inherit;font-size:16px;font-weight:600;cursor:pointer;',
        'border-radius:999px;padding:13px 22px;border:1px solid transparent;}',
      '.ks-wz-btn-primary{background:#E54F25;border-color:#E54F25;color:#FFFFFF;',
        'margin-left:auto;text-decoration:none;display:inline-block;text-align:center;',
        'transition:transform .15s ease,box-shadow .15s ease;}',
      /* S70 HER RULING: white text and a hover on the primary button. The
         hover is gated on :not([disabled]) so the LIVE button answers and
         the dead one does not - on desktop that is the only cue a member
         gets that a plan is still needed. Depth only, NO darker coral: a
         hover hex would be an invented colour. */
      '@media (hover:hover){',
        '.ks-wz-btn-primary:not([disabled]):hover{transform:translateY(-1px);',
          'box-shadow:0 5px 14px rgba(229,79,37,.34);}}',
      /* S70 HER RULING: the primary button keeps full coral even when
         disabled. WARNING, NOT A DEFECT: it now LOOKS tappable while
         nothing is picked. The disabled attribute is still set, so a tap
         does nothing at all. */
      /* HER RULING S80: the primary button now LOOKS dead when it is dead.
         It was full coral while disabled, so on a phone - which has no
         hover - nothing said a plan was still needed. Same cream/line/muted
         treatment as the step 5 .is-locked submit. All three are palette
         hexes; no new colour, and no JS change - [disabled] is already set. */
      '.ks-wz-btn-primary[disabled]{background:#EEEFE3;border-color:#C9C7BC;',
        'color:#75736E;cursor:default;}',
      '.ks-wz-btn-ghost{background:transparent;border-color:#C9C7BC;color:#1E1A19;}',
      '.ks-wz-btn-quiet{background:transparent;border-color:transparent;color:#75736E;}',

      /* S71: the tap-out confirm CSS was deleted with its markup. An inert rule
         sitting beside working ones is the CSS version of a comment that lies. */

      /* ---- focus, everywhere, visible ---- */
      '#' + MOUNT_ID + ' :focus-visible{outline:2px solid #28498D;outline-offset:2px;}',

      /* ==== S200: THE COLOURED GROUND, STEPS 3, 4 AND 5 - HER RULING ========
         render() sets data-ground on the section: blue on 3 and 5, green on 4.
         The card KEEPS ITS ELEMENT and only loses its fill - foldFit() measures
         card.offsetHeight, so deleting it would take the fold with it.
         MEASURED: white on #28498D 8.65, white on #256F43 6.12 (her own S73
         figure for that stop), cream #EEEFE3 7.45 / 5.27.
         NO NEW HEXES. Every tint here is rgba white over the ground, which is
         the device .ks-wz-plan-value already uses on the plan cards, and which
         S2 permits as "a tint of the colour already under it".
         THE GREEN IS FLAT #256F43, the middle stop of the S73 gradient -
         CLAUDE'S CALL on the S196 flat-not-gradient reasoning, REVERSIBLE.
         DO NOT SET padding OR max-width IN THIS BLOCK. These rules are (0,2,0)
         and would beat the @media (max-width:600px) card rule AT EVERY WIDTH -
         the trap this doc already records from the grading layout pass. */
      /* S200 FIX, HERS: THE COLOUR IS ON THE **CARD**, NOT THE SECTION. First
         build put it on .ks-wz and the whole viewport went blue edge to edge.
         The card keeps its radius and its shadow and loses only its border. */
      '[data-ground] .ks-wz-card{border-color:transparent;}',
      '[data-ground="blue"] .ks-wz-card{background:#28498D;}',
      '[data-ground="green"] .ks-wz-card{background:#256F43;}',
      '[data-ground] .ks-wz-h,[data-ground] .ks-wz-headline,',
        '[data-ground] .ks-wz-label,[data-ground] .ks-wz-formslot label,',
        '[data-ground] .ks-wz-err,[data-ground] .ks-wz-ask-text,',
        '[data-ground] .ks-wz-sum-a,[data-ground] .ks-wz-link{color:#FFFFFF;}',
      '[data-ground] .ks-wz-sub,[data-ground] .ks-wz-assent,',
        '[data-ground] .ks-wz-assent-link,[data-ground] .ks-wz-preframe,',   /* S437: the Stripe line matches the agree line */
        '[data-ground] .ks-wz-btn-quiet{color:#EEEFE3;}',
      '[data-ground] .ks-wz-sum-b{color:rgba(255,255,255,.72);}',
      '[data-ground] .ks-wz-sum-sub{color:rgba(255,255,255,.72);}',   /* S421 */
      '[data-ground] .ks-wz-sum-k{color:rgba(255,255,255,.72);}',
      '[data-ground] .ks-wz-sum-v{color:#FFFFFF;}',
      /* ⚠⚠⚠ THE STATE RULES MUST BE RESTATED HERE OR THE TINT EATS THEM.
         '[data-ground] .ks-wz-dot' is (0,2,0) and so are '.ks-wz-dot.is-done'
         and '.is-on' - a tie is decided by SOURCE ORDER, and this block is
         appended at the end, so the first build silently turned EVERY dot
         uniform on the three coloured steps and the progress marker stopped
         progressing. SHE CAUGHT IT ON A REAL RENDER. Add a rule up here, ask
         what it ties with. */
      '[data-ground] .ks-wz-dot{background:rgba(255,255,255,.28);}',
      '[data-ground] .ks-wz-dot.is-done,[data-ground] .ks-wz-dot.is-on{',
        'background:#E54F25;}',
      /* BACK IS CORAL-FILLED WITH WHITE TEXT ON THE COLOURED STEPS - HER
         RULING S200, TAKEN WITH THE NUMBERS. It KNOWINGLY REVERSES S186, which
         put Back in INK precisely to avoid being a fifth coral job, and it
         takes this page past the four §2 names as a fifth. She was shown both
         and ruled anyway. DO NOT "CORRECT" IT BACK TO INK OR TO WHITE.
         Coral as TEXT on these grounds is illegible - 2.26 on the blue and
         1.60 on the green - so the fill plus white text is the only version of
         her ruling that reads. White on coral is 3.83, what Continue carries.
         ⚠ Back and Continue now share a fill and are separated only by size
         and position: 14px top-left against 16px bottom-right.
         SCOPED TO .ks-wz-top like the rule it overrides, so the confirm
         dialog's ghost button is untouched - it must not grow an arrow or a
         fill. The ::before arrow inherits currentColor and follows for free. */
      /* The [data-ground] Back override is GONE, not left inert: Back is coral
         on every step now, from the base rule above (§0, inert rules are
         deleted rather than left in). */
      /* Step 5: the summary loses its cream fill so the CONSENT BLOCK IS THE
         ONLY FILLED THING ON THE SCREEN. That is the point of the change, not
         a side effect - S17602 wants a clear and conspicuous disclosure.
         Its white hairlines were drawn for a cream fill and shout on colour. */
      '[data-ground] .ks-wz-summary{background:transparent;padding-left:0;',
        'padding-right:0;}',
      '[data-ground] .ks-wz-sum-row+.ks-wz-sum-row{border-top-color:rgba(255,255,255,.22);}',
      '[data-ground] .ks-wz-consent{border-radius:0;}',
      /* S200 FIX, HERS: THE CODE BLOCK. Memberstack's step-2 wrapper carries a
         pale Webflow fill, and the white-text sweep turned its label WHITE ON
         LIGHT GREY - unreadable, seen on her screenshot. The wrapper goes
         transparent so the block matches everything else on the card.
         The input keeps its own ink colour, set two rules above, so it does
         NOT inherit the white. */
      /* S393 HER RULING: the grey panel goes on the white card too, so the
         label and the box sit on the same left edge as the text above. */
      '.ks-wz-formslot [data-ms-passwordless="step-2"]{background:transparent;border:0;padding:0;}',
      '.ks-wz-formslot [data-ms-passwordless="step-2"] input{border:1px solid #D9D6CC;border-radius:12px;}',
      '.ks-wz-links{display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px 20px;margin-top:18px;}',
      '.ks-wz-after:empty{display:none;}',
      '[data-ground] .ks-wz-formslot [data-ms-passwordless="step-2"]{',
        'background:transparent;border:0;padding:0;color:#FFFFFF;}',
      /* THE WHITE RING ON THE CORAL BUTTON WAS BUILT AND SHE REJECTED IT ON
         SIGHT - S200. RULES DELETED, NOT LEFT INERT. The measured softness it
         was answering is real and ACCEPTED KNOWINGLY: coral reads 2.26 on the
         blue and 1.60 on the green against a 3.0 bar for a shape edge. Do not
         reintroduce a ring, and do not "correct" the fill. */
      /* THE DEAD BUTTON MUST NOT OUT-SHOUT THE LIVE ONE. Both dead states are a
         cream #EEEFE3 pill, which reads 7.45 on blue against the live coral at
         2.26 - so on step 5 the LOCKED Create button would be the loudest thing
         on screen and would get QUIETER the moment she ticks the box. It does
         not happen today because a cream pill on a white card is nearly
         invisible. Transparent with a white outline instead. */
      '[data-ground] .ks-wz-btn-primary[disabled],',
        '[data-ground] .ks-wz-formslot input[type="submit"].is-locked{',
        'background:transparent;border-color:rgba(255,255,255,.45);',
        'color:#EEEFE3;box-shadow:none;}',
      /* THE FOCUS RING IS BLUE #28498D AND WOULD VANISH ON THE BLUE GROUND.
         The rule it overrides carries an ID, so this one needs the ID too. */
      /* ==== S201: THE STEP-4 ADDRESS ASK, HER RULINGS OFF THE FIRST RENDER ====
         This block is the FIRST TIME these elements have ever been styled for a
         coloured card, because address-check did not exist until S201 and
         nothing could make them paint.
         ⚠ EVERY RULE HERE IS SCOPED UNDER [data-ground]. Step 4 is always the
         green card today, but scoping keeps them from firing if a step ever
         loses its ground - a white-on-white box is exactly what this pass
         exists to end. */
      /* THE SUGGESTED ADDRESS IS THE THING SHE IS BEING ASKED TO AGREE TO, so
         it is the loudest element in the block. Cream #EEEFE3 was drawn for a
         white card and reads as a bright slab on green. A DARK OVERLAY IS NOT
         A NEW HEX - it is rgba black over the ground, the tint device S2
         permits and .ks-wz-plan-value already uses. */
      '[data-ground] .ks-wz-ask-addr{background:rgba(0,0,0,.18);color:#FFFFFF;',
        'font-size:20px;font-weight:600;line-height:1.4;padding:14px 16px;}',
      /* "Keep what I typed" was ink text on a #C9C7BC border - near invisible
         on green. WHITE FILL WITH INK TEXT, NOT CORAL: there are already two
         coral buttons on this screen and a third would say nothing.
         ⚠⚠ SCOPED TO .ks-wz-ask-row DELIBERATELY. .ks-wz-btn-ghost is worn by
         THREE different buttons - Back (coral, .ks-wz-top), the confirm
         dialog's "no" (plain, must never gain a fill), and this one. Widen
         this selector and one of the other two changes silently. */
      '[data-ground] .ks-wz-ask-row .ks-wz-btn-ghost{background:#FFFFFF;',
        'border-color:#FFFFFF;color:#1E1A19;}',
      /* ⚠⚠⚠ THE ASK ROW'S TWO BUTTONS SPLIT ACROSS TWO LINES, ONE RIGHT AND
         ONE LEFT, AND IT WAS NOT A WRAP PROBLEM. `.ks-wz-btn-primary` carries
         margin-left:auto so that CONTINUE pushes to the right of the nav row.
         In the ask row that same margin shoves "Use this one" right while the
         ghost, which has no auto margin, stays left. A MARGIN DOING A JOB FROM
         A DIFFERENT CONTEXT. Killed here only, so the nav row is untouched.
         ⚠ NOT scoped to [data-ground]: this is structural, not a colour
         question, and it would look equally wrong on any card. */
      '.ks-wz-ask-row .ks-wz-btn-primary{margin-left:0;}',
      /* ⚠⚠ THE PALE YELLOW ON AN AUTOFILLED FIELD IS **SAFARI'S**, NOT A
         COLOUR OF OURS - it is the -webkit-autofill highlight, and it paints
         OVER any background the CSS sets, which is why only the autofilled
         field went yellow while its neighbours stayed white. There is no
         approved shade to substitute: the field should not be yellow at all.
         ⚠ background-color CANNOT BEAT IT. The only thing that reliably
         covers it is a huge INSET box-shadow, plus -webkit-text-fill-color,
         which the autofill styling also overrides.
         ⚠ SCOPED TO THE MOUNT so nothing else on the site is touched. The same
         yellow is on record on /login's email field, and that page carries its
         own head CSS - THIS DOES NOT FIX IT THERE. */
      '#' + MOUNT_ID + ' input:-webkit-autofill,',
        '#' + MOUNT_ID + ' input:-webkit-autofill:hover,',
        '#' + MOUNT_ID + ' input:-webkit-autofill:focus,',
        '#' + MOUNT_ID + ' select:-webkit-autofill{',
        '-webkit-box-shadow:0 0 0 1000px #FFFFFF inset;',
        '-webkit-text-fill-color:#1E1A19;caret-color:#1E1A19;}',
      '#' + MOUNT_ID + ' [data-ground] :focus-visible{outline-color:#FFFFFF;}',
      /* ==== S465 REFER A FRIEND (boards 7 to 9) ====
         Cream #EEEFE3 not the board's #F2F1EB (retired here S64). The gold
         #EDA920 is her amber for marks. Ink text on cream reads on every ground. */
      '.ks-wz-invite{display:flex;gap:10px;align-items:center;background:#EEEFE3;color:#1E1A19;',
        'border-radius:12px;padding:12px 14px;margin:0 0 16px;font-size:14px;line-height:1.4;}',
      '.ks-wz-invite-coin{flex:0 0 30px;width:30px;height:30px;border-radius:50%;background:#EDA920;',
        'color:#FFFFFF;font-size:22px;font-weight:700;line-height:30px;text-align:center;}',
      '.ks-wz-invite-t{flex:1;min-width:0;}',
      '.ks-wz-invite-t strong{font-weight:700;overflow-wrap:anywhere;}',
      /* Dec 4, HERS: on the blue and green steps the line is a darker shade of that ground,
         white text, so it doesn't shout. Both invite paths. */
      '[data-ground] .ks-wz-invite{background:rgba(0,0,0,0.2);color:#FFFFFF;}',
      '.ks-wz-plan-gift{display:inline-block;align-self:flex-start;background:#EDA920;color:#1E1A19;',
        'border-radius:999px;padding:4px 10px;font-size:12px;font-weight:700;margin-bottom:6px;}',
      /* S469 HERS: cream box, green border and highlights, three text weights
         (green serif heading, ink lead, small grey timing lines). */
      '.ks-wz-ibox{margin-top:20px;background:#EDECE0;border:2px solid #256F43;border-radius:14px;}',
      '.ks-wz-ibox-tog{display:flex;align-items:center;justify-content:space-between;gap:12px;',
        'width:100%;background:transparent;border:0;padding:14px 16px;cursor:pointer;',
        'font-family:inherit;text-align:left;border-radius:12px;}',
      '.ks-wz-ibox-l{font-family:"Instrument Serif",Georgia,serif;font-size:26px;font-weight:400;',
        'line-height:1.1;color:#256F43;}',
      '.ks-wz-ibox-chev{flex:0 0 auto;width:10px;height:10px;margin-top:-5px;',
        'border:solid #256F43;border-width:0 2px 2px 0;transform:rotate(45deg);transition:transform .2s ease;}',
      '.ks-wz-ibox.is-open .ks-wz-ibox-chev{transform:rotate(-135deg);margin-top:5px;}',
      '@media (prefers-reduced-motion:reduce){.ks-wz-ibox-chev{transition:none}}',
      '.ks-wz-ibox-p{padding:0 16px 16px;}',
      '.ks-wz-ibox-p[hidden]{display:none;}',
      '.ks-wz-ibox-lead{display:block;font-size:15px;font-weight:600;line-height:1.45;color:#1E1A19;margin:0 0 10px;}',
      '.ks-wz-ibox .ks-wz-input{border-color:#256F43;background:#FFFFFF;}',
      '.ks-wz-ibox-h{font-size:13px;line-height:1.45;color:#75736E;margin:10px 0 0;}',
      '.ks-wz-ibox-h + .ks-wz-ibox-h{margin-top:4px;}',
      '.ks-wz-ibox-h strong{color:#256F43;font-weight:600;}',
      /* S469: inside the green box the focus ring is green, not the site-wide blue. */
      '#' + MOUNT_ID + ' .ks-wz-ibox :focus-visible{outline-color:#256F43;}',
      /* ==== ENVELOPE CODE ON STEP 1 (1B item 24 c, mockup v2 Nov 27) ==== */
      '.ks-wz-ibox--joined{padding-top:16px;}',
      '.ks-wz-code{background:#EDECE0;border-radius:12px;padding:12px 16px;margin:0 0 16px;color:#1E1A19;}',
      '.ks-wz-code-t{margin:0;font-size:15px;font-weight:600;line-height:1.45;}',
      '.ks-wz-code-s{margin:4px 0 0;font-size:13px;line-height:1.45;color:#75736E;}',
      '.ks-wz-code-change,.ks-wz-codeask-tog{background:none;border:0;padding:0;cursor:pointer;font-family:inherit;',
        'color:#1C4A91;font-weight:700;text-decoration:underline;text-underline-offset:2px;}',
      '.ks-wz-code-change{font-size:14px;}',
      '.ks-wz-codeask{margin-top:16px;}',
      '.ks-wz-codeask-tog{font-size:15px;text-align:left;}',
      '.ks-wz-codeask-p{margin-top:10px;}',
      '.ks-wz-codeask-p[hidden]{display:none;}',
      '.ks-wz-codeask-row{display:flex;gap:8px;align-items:stretch;}',
      '.ks-wz-codeask-row .ks-wz-codeask-input{flex:1 1 auto;min-width:0;width:auto;text-transform:uppercase;border-color:#C9C7BC;}',
      '.ks-wz-codeask-btn{flex:0 0 auto;border:0;border-radius:10px;padding:0 18px;cursor:pointer;',
        'font-family:inherit;font-size:16px;font-weight:700;background:#1C4A91;color:#FFFFFF;}',
      '.ks-wz-codeask-btn[disabled]{opacity:.6;cursor:default;}',
      '.ks-wz-codeask-note{margin:8px 0 0;font-size:14px;line-height:1.45;color:#1E1A19;}',
      '.ks-wz-codeask-note:empty{display:none;}',
      '.ks-wz-codeask-a{color:#1C4A91;font-weight:700;}',
      '#' + MOUNT_ID + ' .ks-wz-codeask :focus-visible,#' + MOUNT_ID + ' .ks-wz-code :focus-visible{outline-color:#1C4A91;}',
      /* ==== HERS Nov 27, seen live ====
         (1) "no charge today" is a darker coral, not ink: her coral hover #B23D22,
             a solid colour (never a brand colour faded with opacity).
         (2) "Personal invitation" drops its cream box and green border and reads
             like "Have a code from your envelope?": navy, bold, no underline, a
             little larger. Both links match. Appended here, the S469 rules above
             are left as they were. The code-plus-invite box (--joined) keeps the
             cream box. */
      '.ks-wz-fork-n{background:#B23D22;color:#FFFFFF;}',
      '.ks-wz-codeask-tog{font-size:17px;text-decoration:none;}',
      '.ks-wz-ibox:not(.ks-wz-ibox--joined){margin-top:12px;background:transparent;border:0;border-radius:0;}',
      '.ks-wz-ibox:not(.ks-wz-ibox--joined) .ks-wz-ibox-tog{display:inline-block;width:auto;padding:0;border-radius:0;}',
      '.ks-wz-ibox:not(.ks-wz-ibox--joined) .ks-wz-ibox-l{font-family:inherit;font-size:17px;font-weight:700;line-height:1.4;color:#1C4A91;}',
      '.ks-wz-ibox:not(.ks-wz-ibox--joined) .ks-wz-ibox-chev{display:none;}',
      '.ks-wz-ibox:not(.ks-wz-ibox--joined) .ks-wz-ibox-p{padding:10px 0 0;}',
      '#' + MOUNT_ID + ' .ks-wz-ibox:not(.ks-wz-ibox--joined) :focus-visible{outline-color:#1C4A91;}',
      '.ks-wz-ibox--joined{background:#EDECE0;border:2px solid #256F43;border-radius:14px;}',
      '.ks-wz-ibox--joined .ks-wz-ibox-p{padding:0 16px 16px;}',
      /* ==== Dec 8, HERS: STEP 2 PLAN GRID (canvas GtBRJJua2dc6s917hRvWEb, approved Dec 8) ====
         Phones: two across (2x2 send first, two packs side by side). Computers (900px+):
         the card widens to 1080 on step 2 only, four across lined up at the bottom and
         climbing like a ladder; shop first is two cards capped at 320px, centred.
         Inside a card: name (serif), price, a thin line, semibold bullets, the pitch last,
         indented and lighter. Instrument Serif only on the names (hers Dec 8).
         ⚠ Everything here is scoped to [data-step="2"], set in render(). Undo: delete
         this block, the two setAttribute lines, and put PLAN_ORDER.send back. */
      '.ks-wz[data-step="2"] .ks-wz-dots{justify-content:center;}',
      '.ks-wz[data-step="2"] .ks-wz-h,.ks-wz[data-step="2"] .ks-wz-sub{text-align:center;}',
      '.ks-wz[data-step="2"] .ks-wz-sub{margin-left:auto;margin-right:auto;max-width:720px;}',
      '.ks-wz[data-step="2"] .ks-wz-plans{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-items:stretch;}',
      '.ks-wz[data-step="2"] .ks-wz-plan{display:flex;flex-direction:column;gap:10px;padding:16px 14px 44px;box-sizing:border-box;}',
      '.ks-wz[data-step="2"] .ks-wz-plan--both{padding-top:54px;background-size:100% 28px,100% 100%;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-top{flex-direction:column;justify-content:flex-start;gap:4px;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-title-a,.ks-wz[data-step="2"] .ks-wz-plan--both .ks-wz-plan-title-a{font-size:25px;line-height:1.02;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-title-b{font-size:17px;line-height:1.15;opacity:1;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-price{text-align:left;font-size:14px;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-lines{display:flex;flex-direction:column;gap:7px;margin:0;padding:12px 0 0;border-top:1px solid rgba(255,255,255,.28);}',
      '.ks-wz[data-step="2"] .ks-wz-plan-row,.ks-wz[data-step="2"] .ks-wz-plan-swaps,.ks-wz[data-step="2"] .ks-wz-plan-value{position:relative;display:block;margin:0;padding:0 0 0 12px;font-size:13px;font-weight:600;line-height:1.35;color:inherit;background:none;border-radius:0;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-row::before,.ks-wz[data-step="2"] .ks-wz-plan-swaps::before,.ks-wz[data-step="2"] .ks-wz-plan-value::before{content:"";position:absolute;left:0;top:7px;width:5px;height:5px;border-radius:50%;background:rgba(255,255,255,.8);}',
      '.ks-wz[data-step="2"] .ks-wz-plan-gift{order:0;margin:0;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-row{order:1;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-swaps{order:2;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-value{order:3;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-credits{font-size:inherit;font-weight:600;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-once{font-size:inherit;font-weight:400;opacity:.8;white-space:normal;margin-left:.3em;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-pitch{order:4;margin:0;padding-left:12px;font-size:12.5px;font-weight:400;line-height:1.4;opacity:.75;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-badge{top:15px;left:10px;gap:4px;font-size:10.5px;font-weight:700;letter-spacing:0;padding:4px 8px;white-space:nowrap;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-badge::before{width:10px;height:10px;}',
      '.ks-wz[data-step="2"] .ks-wz-plans-note{text-align:center;}',
      '.ks-wz[data-step="2"] .ks-wz-includes-list li{font-weight:400;}',
      '@media (min-width:900px){',
      '.ks-wz[data-step="2"] .ks-wz-card{max-width:1080px;padding:36px 40px 40px;}',
      '.ks-wz[data-step="2"] .ks-wz-plans{grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;align-items:end;}',
      '.ks-wz[data-step="2"][data-path="shop"] .ks-wz-plans{grid-template-columns:repeat(2,minmax(0,320px));justify-content:center;gap:20px;align-items:stretch;}',
      '.ks-wz[data-step="2"] .ks-wz-plan{padding:18px 20px 42px;}',
      '.ks-wz[data-step="2"] .ks-wz-plan--both{padding-top:60px;background-size:100% 34px,100% 100%;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-title-a,.ks-wz[data-step="2"] .ks-wz-plan--both .ks-wz-plan-title-a{font-size:30px;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-title-b{font-size:21px;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-price{font-size:15px;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-row,.ks-wz[data-step="2"] .ks-wz-plan-swaps,.ks-wz[data-step="2"] .ks-wz-plan-value{font-size:14px;padding-left:13px;line-height:1.38;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-row::before,.ks-wz[data-step="2"] .ks-wz-plan-swaps::before,.ks-wz[data-step="2"] .ks-wz-plan-value::before{top:8px;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-lines{gap:8px;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-pitch{padding-left:13px;font-size:13.5px;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-badge{top:19px;left:18px;gap:5px;font-size:12px;padding:5px 11px;}',
      '.ks-wz[data-step="2"] .ks-wz-plan-badge::before{width:11px;height:11px;}',
      '.ks-wz[data-step="2"] .ks-wz-plan:nth-child(1){min-height:246px;}',
      '.ks-wz[data-step="2"] .ks-wz-plan:nth-child(2){min-height:270px;}',
      '.ks-wz[data-step="2"] .ks-wz-plan:nth-child(3){min-height:294px;}',
      '.ks-wz[data-step="2"] .ks-wz-plan:nth-child(4){min-height:318px;}',
      '.ks-wz[data-step="2"][data-path="invite"] .ks-wz-plan:nth-child(1){min-height:276px;}',
      '.ks-wz[data-step="2"][data-path="invite"] .ks-wz-plan:nth-child(2){min-height:300px;}',
      '.ks-wz[data-step="2"][data-path="invite"] .ks-wz-plan:nth-child(3){min-height:324px;}',
      '.ks-wz[data-step="2"][data-path="invite"] .ks-wz-plan:nth-child(4){min-height:348px;}',
      '.ks-wz[data-step="2"][data-path="shop"] .ks-wz-plan{min-height:0;}',
      '.ks-wz[data-step="2"] .ks-wz-includes{margin-top:22px;border-top:0;background:#F2F1EB;border-radius:14px;padding:20px 28px 22px;text-align:center;}',
      '.ks-wz[data-step="2"] .ks-wz-includes-h{margin-bottom:14px;letter-spacing:.1em;}',
      '.ks-wz[data-step="2"] .ks-wz-includes-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;}',
      '.ks-wz[data-step="2"] .ks-wz-includes-list li{justify-self:center;max-width:230px;margin:0;padding:26px 0 0;text-wrap:balance;}',
      '.ks-wz[data-step="2"] .ks-wz-includes-list li::before{left:50%;top:4px;transform:translateX(-50%) rotate(-45deg);}',
      '}',
      /* ==== Dec 8 (second), HERS, APPROVED ON A MOCKUP ====
         (a) "Every plan includes" on step 2, every width: Instrument Serif 30px
         (under the 41px heading), normal capitals, ink. Undo: delete line (a).
         (b) The help line at the bottom of steps 1 to 5: grey 15px, links navy
         bold. On the blue and green grounds (steps 3 to 5) it turns white with
         white underlined links, like the invite line. The # id beats Webflow's
         All Links tag style. Undo: delete the (b) lines, the help element in
         buildShell(), the one line in render() and the five help strings. */
      '.ks-wz[data-step="2"] .ks-wz-includes-h{font-family:"Instrument Serif",Georgia,serif;font-size:30px;font-weight:400;color:#1E1A19;text-transform:none;letter-spacing:0;line-height:1.15;margin-bottom:14px;}',
      '.ks-wz-help{margin:22px 0 0;text-align:center;font-size:15px;line-height:1.5;color:#75736E;}',
      '#' + MOUNT_ID + ' .ks-wz-help-link{color:#1C4A91;font-weight:700;text-decoration:none;}',
      '[data-ground] .ks-wz-help{color:#FFFFFF;}',
      '#' + MOUNT_ID + ' [data-ground] .ks-wz-help-link{color:#FFFFFF;text-decoration:underline;}',
      /* Dec 8 (third), HERS: (c) no cream panel behind "Every plan includes" on
         computers (phones never had one); (d) the help line sits left-aligned on
         phones, to match the list above it, and stays centred on computers.
         Undo: delete these two lines. */
      '@media (min-width:900px){.ks-wz[data-step="2"] .ks-wz-includes{background:none;border-radius:0;padding:0;}}',
      '@media (max-width:899px){.ks-wz-help{text-align:left;}}',
      /* Dec 8 (fourth), HERS: (e) the help line 2px smaller (15 to 13px).
         (f) PHONES: the dots-and-Back row sticks to the top while she scrolls,
         sitting just under the site header (which is sticky too and changes
         height as it shrinks, so stickTop() measures it and writes
         --ks-hdr-h). The row takes the card's own colour on every step and
         stretches to the card's edges so cards slide under it cleanly.
         Undo: delete these lines, stickTop() and its one call in boot. */
      '.ks-wz-help{font-size:13px;}',
      '@media (max-width:600px){',
        '.ks-wz-top{position:sticky;top:var(--ks-hdr-h,0px);z-index:5;background:#FFFFFF;',
          'margin:-10px -20px 18px;padding:10px 20px;}',
        '[data-ground="blue"] .ks-wz-top{background:#28498D;}',
        '[data-ground="green"] .ks-wz-top{background:#256F43;}',
      '}',
      /* Dec 16, HERS (envelope code step 1, Option A):
         (1) the other path is a slim button outlined in its own colour, with an arrow;
         (2) the invitation link sits a little further down, on its own;
         (3) no underlines on step 1's links (Change, log in): bold navy only;
         (4) the cream code box runs edge to edge across the card, square corners.
         Undo: delete these lines (and the s1code / oneCard pieces in step1()). */
      '.ks-wz-swap{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;',
        'margin-top:12px;background:#FFFFFF;border:2px solid #28498D;border-radius:14px;padding:13px 18px;',
        'font-family:inherit;font-size:16px;font-weight:700;color:#28498D;text-align:left;cursor:pointer;}',
      '.ks-wz-swap--send{border-color:#E54F25;color:#E54F25;}',
      '.ks-wz-swap-arrow{flex:0 0 auto;}',
      '.ks-wz-swap + .ks-wz-ibox:not(.ks-wz-ibox--joined),.ks-wz-swap + .ks-wz-ibox--joined{margin-top:24px;}',
      '.ks-wz-code-change,.ks-wz-codeask-a{text-decoration:none;}',
      '.ks-wz-code{margin:0 -28px 16px;border-radius:0;padding:14px 28px;}',
      '@media (max-width:600px){.ks-wz-code{margin:0 -20px 16px;padding:14px 20px;}}'
    ].join('');
    document.head.appendChild(s);
  }


  /* =========================================================================
     BOOT
     ====================================================================== */

  function boot() {
    root = document.getElementById(MOUNT_ID);
    if (!root) return;                     /* not /signup. Nothing to do. */

    ensureCss();
    buildShell();
    stickTop();   /* Dec 8: phones' sticky dots-and-Back row */
    foldWatch();
    /* Dec 3, hers: no refresh warning before Create my account (her answers are
       saved), and step 6 never had one. armRefreshWarning stays unused. */
    armBackWarning();
    window.addEventListener('pagehide', saveDraft);

    /* Best-effort IP, fired early so it is usually in hand before submit.
       NON-FATAL BY DESIGN — if it is blocked or slow the field stays empty
       and everything else still writes. Do not gate submit on it. */
    try {
      fetch(IPIFY_URL).then(function (r) { return r.json(); })
        .then(function (j) { S.ip = (j && j.ip) || ''; })
        .catch(function () {});
    } catch (e) {}

    /* THE HANDOFF IS CHECKED BEFORE THE WIZARD PAINTS. Coming back from
       Stripe there is no step to render. */
    if (resumeEnd()) { dropDraft(); ready(); return; }
    if (signedInAway()) return;

    /* S465: an invite is checked BEFORE the first paint, behind the existing
       loading cover (the head box keeps #ks-signup hidden until READY_ATTR), so
       step 1 never flashes and vanishes. At most INVITE_WAIT, then the normal
       wizard. */
    /* Envelope code (1B item 24): checked beside the invite, behind the same
       cover and inside the same INVITE_WAIT. Both answers are applied together
       in settle(), because a good code changes what a good invite does. */
    var code = readInvite();
    var sc = readCode();
    if (!code && !sc) { start(); return; }
    var done = false, resInv, resCode, waiting = (code ? 1 : 0) + (sc ? 1 : 0);
    function settle() {
      if (done) return;
      done = true;
      clearTimeout(t);
      if (sc) {
        if (resCode === 'good') {
          S.code = sc;
          rememberCode(sc);
          track('code_valid');
        } else {
          /* bad: forgotten, the field opens with /start's words. No answer: the
             memory is kept and the field opens with the code in it. */
          if (resCode) forgetCode();
          S.codeOpen = true;
          S.codeTyped = showCode(sc);
          S.codeMsg = resCode || 'noAnswer';
          track('code_invalid', { answer: resCode || 'none' });
        }
      }
      if (code) {
        if (resInv && resInv.valid === true) {
          var inv = { code: code, first: resInv.first_name || 'Your friend' };
          if (S.code || (sc && !resCode)) {
            /* a good code decides the page; the invite only rides. Nov 27 (walk9):
               the same when the code hasn't answered yet, so a slow check can never
               send her down the invite path and drop the code. She stays on step 1
               with the code box open and a Check button. Only a code that answered
               bad (used, expired, unknown) falls back to the invite path. */
            S.codeInvite = inv;
            track('invite_with_code');
          } else {
            S.invite = inv;
            S.path = 'invite';
            S.step = 2;
            track('invite_valid');
          }
        } else if (resInv && resInv.valid === false) {
          forgetInvite();
          track('invite_invalid');
        }
      }
      start();
    }
    function one() { waiting -= 1; if (waiting <= 0) settle(); }
    var t = setTimeout(settle, sc ? CODE_WAIT : INVITE_WAIT);
    if (code) checkInvite(code, function (res) { resInv = res; one(); });
    if (sc) checkCode(sc, function (ans) { resCode = ans; one(); });
  }

  function start() {
    restoreDraft();
    if (S.step >= 2) guardHistory();
    render();
    track('open');
    ready();
  }

  /* LAST LINE of every route. Only now does the gate lift. */
  function ready() {
    document.documentElement.setAttribute(READY_ATTR, '1');
  }

  /* S465: the code, from the link first (and remembered), else from memory if
     it's under INVITE_DAYS old. Upper case, letters and digits only. */
  function cleanCode(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20); }
  function readInvite() {
    var code = '';
    try { code = cleanCode(new URLSearchParams(window.location.search).get('invite')); } catch (e) {}
    if (code) {
      try { localStorage.setItem(INVITE_KEY, JSON.stringify({ code: code, at: Date.now() })); } catch (e) {}
      return code;
    }
    try {
      var m = JSON.parse(localStorage.getItem(INVITE_KEY) || 'null');
      if (m && m.code && m.at && (Date.now() - m.at) < INVITE_DAYS * 864e5) return cleanCode(m.code);
    } catch (e) {}
    return '';
  }
  function forgetInvite() { try { localStorage.removeItem(INVITE_KEY); } catch (e) {} }

  /* Envelope code: ?code= first, else memory under CODE_DAYS old. Unlike the
     invite, a code from the link is remembered only once it checks good
     (start.js does the same). Up to 12 characters, as start.js. */
  function readCode() {
    var c = '';
    try { c = cleanCode(new URLSearchParams(window.location.search).get('code')).slice(0, 12); } catch (e) {}
    if (c) return c;
    try {
      var m = JSON.parse(localStorage.getItem(CODE_KEY) || 'null');
      if (m && m.code && m.at && (Date.now() - m.at) < CODE_DAYS * 864e5) return cleanCode(m.code).slice(0, 12);
    } catch (e) {}
    return '';
  }
  function rememberCode(c) { try { localStorage.setItem(CODE_KEY, JSON.stringify({ code: c, at: Date.now() })); } catch (e) {} }
  function forgetCode() { try { localStorage.removeItem(CODE_KEY); } catch (e) {} }
  /* Answers 'good' | 'used' | 'expired' | 'unknown', or null on any failure. */
  function checkCode(c, cb) {
    var settled = false;
    function fin(v) { if (settled) return; settled = true; cb(v); }
    setTimeout(function () { fin(null); }, 8000);
    try {
      fetch(CHECK_CODE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': ANON, 'Authorization': 'Bearer ' + ANON },
        body: JSON.stringify({ p_code: c })
      }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { fin(j === 'good' || j === 'used' || j === 'expired' || j === 'unknown' ? j : null); })
        .catch(function () { fin(null); });
    } catch (e) { fin(null); }
  }
  /* Answers the parsed reply, or null on any failure (null keeps the memory). */
  function checkInvite(code, cb) {
    try {
      fetch(CHECK_INVITE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': ANON, 'Authorization': 'Bearer ' + ANON },
        body: JSON.stringify({ p_code: code })
      }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { cb(j && typeof j === 'object' ? j : null); })
        .catch(function () { cb(null); });
    } catch (e) { cb(null); }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

})();
