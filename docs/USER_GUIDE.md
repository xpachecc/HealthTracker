# Daily Health — User guide
Updated: 2026-12-24 (specs 001–007 · expanded as features ship)

Daily Health is a private journal for your meals, symptoms and recovery. It is not a medical device and doesn't
give medical advice. Everything you log stays on your phone.

## Install it on your home screen
Installing keeps the app working offline and makes it less likely that your phone clears its data.
- **iPhone (Safari):** open the app's address, tap **Share**, then **Add to Home Screen**.
- **Android (Chrome):** open the app's address, tap the **⋮** menu, then **Install app** (or **Add to Home screen**).

After the first visit the app opens without internet.

## Moving from the old address
The app was called HealthTracker and lived at a `github.io` address. It now lives at
`daily-health.journal-sync-test.workers.dev`. Your entries don't move by themselves, because a browser keeps them
separately for each address.
1. In the old app, open **More → Your data** and tap **Export backup (JSON)**. Save the file. Finish or discard any
   half-filled form first, because drafts aren't in the backup.
2. Open the new address in Safari or Chrome and add it to your Home Screen.
3. Open **Daily Health** from its new icon. Do this before restoring: on iPhone, the installed app and Safari keep
   separate entries.
4. Tap **Restore from a backup** on the Welcome screen and pick the file. It's named `healthtracker-backup-<date>.json`.
5. Compare a few days in **Journal** in both apps. Then use only the new one, and keep the old one until you're sure.

If you add something in the old app later, export again and restore that file in the new app with **Combine with what's
here**.

## First-time setup
The first time you open the app it shows a short welcome, then five quick steps. Every step has **Skip for now**,
so you can finish setup later — skipping everything takes 7 taps. **Back** takes you to the previous step with your
answers filled in, and if you leave halfway, the app reopens at the next step with what you already entered.
1. **About your surgery:** procedure (LAR, Colectomy, APR, Whipple, Hysterectomy or Other with its name), surgery date
   and hospital discharge date. The surgery date can't be later than today, and the discharge date is usually on or
   after the surgery date.
2. **Ostomy:** No, Colostomy or Ileostomy. With an ostomy you can say whether it's temporary and add a planned
   reversal date. With an ostomy, check-ins ask about ostomy output instead of bowel movements.
3. **Diet stage:** pick the stage your care team has you on now and the date it started (**Since**, today by
   default). **About ▾** on a row shows what the stage means. If a stage is already saved (for example after you go
   **Back**), the step shows it and **Next** just continues.
4. **Foods to watch:** allergies, intolerances and preferences. Tap **+ Add**, then a suggestion (Lactose, Gluten,
   Spicy food, …) or type your own. Tap ✕ on a chip to remove it. Each list holds up to 50 entries.
5. **Your care team:** name, role and phone for up to 20 people. **Finish** (or **Skip for now**) completes setup.

The last screen shows your day counts, your diet stage if you set one, and a reminder that your data lives only on this phone. The app also asks the
browser to keep its storage, so the phone is less likely to clear it.

## Diet stages
Your care team decides your diet stage; the app only keeps the record. There are seven stages, from ① NPO (nothing by
mouth) to ⑦ Regular, and you can move to any stage, in any direction.
- **Diet stage guide:** **More → Diet stage guide** lists all seven stages with a description, key foods and purpose,
  then three general tips. This is general guidance — follow your care team's instructions.
- **Your current stage:** Today's header shows it (e.g. "⑤ Soft foods"). Tap it to open **Progress → Stage**, which
  shows how long you've been on it ("Since Oct 18 · 6 days") and **About this stage**. If you haven't set a stage, the
  header shows **Set diet stage**, and the Stage screen has **Set stage**.
- **Changing stage:** tap **Change stage**, pick the new stage, check **Starting** (today by default) and add a note if
  you like, then **Save** — four taps from Today. A message with **Undo** appears for at least 10 seconds.
- **Backdating:** pick an earlier **Starting** date to record when the change really happened (the stage then starts at
  the beginning of that day). The date can't be later than today, or earlier than the day your current stage began —
  for that, the app points you to **Edit history**.
- **History:** the Stage screen lists every period, newest first, with its dates, length and note. Going back to a stage
  you had before adds a new period; earlier ones stay as they were.
- **Fixing a mistake:** tap a period to change its start date or note — the period before it moves with it so there
  are no gaps. **Delete** removes a period (the one before it takes over its time) and shows **Undo**. Your only
  period can't be deleted; use **Change stage** instead.

## Log a meal or drink
Tap **+** (Add), then **Meal** or **Drink**. The time is now and the meal type follows the time of day (Breakfast
05:00–10:29, Lunch 10:30–14:29, Snack 14:30–16:59, Dinner 17:00–20:59, otherwise Snack); change either in the header.
**Drink** opens "Log drink", shows only drinks under Recent, and counts new items toward your fluids.
- **Add foods:** tap a **Recent** or **Favorites ★** chip — the item gets the preparation, amount, unit, brand and
  "how much you ate" you used last time. Or type in **Search or add a food**; if nothing matches, tap
  **+ Add "…" as a new food**. A food you typed isn't saved anywhere until you save the meal.
- **Fastest paths:** a recent food is 4 taps (Add → Meal → chip → Save). **Repeat yesterday's lunch** in the Add sheet
  (shown when you logged that meal type yesterday) is 3 taps, and so is **⋯ → Log again** on a meal in Today.
- **Each item:** tap it to open its details: preparation (As is, Raw, Boiled, Steamed, Baked, Fried, Grilled, Pureed,
  Other — Other asks you to describe it), amount (− / +, quick amounts ¼ ½ 1 1½ 2, or type "1/2" or "1.5"), unit (your
  4 most used, **More** for all 11), and how much you ate (¼ ½ ¾ All, or leave it empty). **More details** has brand,
  protein g, fiber g (if you saved them on the food, the app shows "≈ 12 g from your saved food" — nothing is saved
  unless you type a number), **Counts toward fluids**, and **Add to favorites**. A new food starts as **As is**, so
  change it if you cooked it another way.
- **Stage and food notes:** if a food isn't typical for the diet stage you were on at that time, or matches something
  you listed under Foods to watch, a short note appears under the item ("Not typical for the Full liquid stage. …
  You can still save — it's kept as a note."). Notes never stop you from saving. Without a diet stage, the form shows
  **Set your diet stage to get stage notes**. Saved notes appear on the meal, as "ⓘ 1 note" on Today, and in
  **Notes & prompts** (the "2 notes" link beside **Entries** on Today); opening a note or its meal marks it read.
- **Drafts:** a meal you started is kept as you type. If you leave or the app closes, opening Add → Meal again asks
  "Continue your meal from 12:38 PM?". **Cancel** asks whether to keep the draft or discard it.
- **If saving fails:** "Couldn't save just now. Your meal is kept as a draft — try Save again."
- **Today:** tiles show **Meals today** (drinks not counted) and **Fluids** with "from N drinks"; tap Fluids to see each
  drink — items without a volume (for example an ice pop with no "Volume per unit") say "not counted toward fluids".
  Below, today's meals are listed newest first; tap one to see its details (with the stage you were on then), or use
  **⋯** to Edit, Log again or Delete (with **Undo**).

## Log a symptom
Tap **+** (Add), then **Symptom** — or on a meal in Today, tap **⋯ → Log symptom after this** (that meal is already
chosen, so it's symptom → strength → **Save**).
- **When:** Now, 30 min ago (**30 min**), 1 h ago (**1 h**), or **Earlier…** to pick a time.
- **After which meal?** Meals and drinks from the last 6 hours are listed newest first ("Lunch · 12:40 PM · 1 h 15 min
  ago" and what you had). None is chosen for you; tap every meal it might have followed. **Earlier meal…** shows older
  meals by day (with a date picker, no time limit); if the meal isn't logged yet, **+ Log that meal** opens the meal
  form and brings you back with it chosen — what you entered for the symptom is kept. If it has nothing to do with
  food, tap **Not food-related**. You need to choose a meal or Not food-related before you can save — there is no
  "not sure".
- **What are you feeling?** Tap one or more symptoms from Stomach & digestion, Bowel, Pain & surgical site and Whole
  body, or your own under **Yours**. **+ Add symptom** adds a new one (name and group); if the name matches a symptom
  that already exists, that one is chosen instead. Several symptoms are saved together as one entry.
- **How strong?** 0 = Barely there to 10 = Worst. With several symptoms, **Set severity for each** gives each its own.
- **Where?** appears for Belly pain, Incision pain and Bleeding (Stoma is listed when ostomy tracking is on).
  **How many times?** appears for Vomiting.
- **When did it start?** shows "About 1 h 15 min after Lunch" from the most recent meal you chose; tap **Change** to
  type the minutes. **More details → How long?**: Still going, <30 min, 30–60 min, 1–3 h, 3 h+ or Custom.
- After **Save** you're back on Today with "Symptom saved." Today lists your symptoms ("Bloating · 4/10 · after
  Lunch"); tap one to edit the whole entry, or **⋯ → Delete** (with **Undo**). A meal's details list the symptoms
  logged after it. If a meal you linked is deleted later, the symptom keeps the link and shows "Meal deleted"; the
  deleted meal no longer counts in your food observations.
- A half-entered symptom is kept as a draft, like meals.

## Care notes
Some entries — bleeding, pain at 8/10 or more, fever, or vomiting 3 or more times in 24 hours — show a short, calm
note at the top of Today after you save, for example "Noted: bleeding. Consider mentioning it to your care team." It
never blocks anything, isn't a diagnosis, and has no call button. Several at once appear in one note. **Dismiss note**
(✕) or **Details** marks it read; until then it stays at the top of Today. Each note is kept under **Notes & prompts**;
its details show your care team's names, roles and phone numbers as plain text (or a link to add them). A note is shown
once per kind per day, and entries you backfill for more than 2 days ago don't show one.

## Daily check-in
Tap **Check in** on Today's "How are you today?" card, or **+** (Add) → **Check-in**. Everything is optional and
**saves as you go** — you don't need to press anything; **Done** just takes you back. Closing the app mid-way keeps
what you entered.
- **How you feel:** Overall, Energy, Pain, Mood and Appetite, each 0–10. Nothing is filled in for you; **Clear**
  removes an answer. The quickest check-in is the five scales and **Done**.
- **Sleep:** hours (−/+ by half an hour, or type to the quarter hour) and Poor · Fair · Good · Very good. **Same as
  last (7.5 h)** copies your most recent hours from the past week. Tap a chosen quality again to clear it.
- **Bowel** (if you don't have an ostomy): bowel movements today, **Stool type (most typical today)** from 7 plain
  descriptions (hidden when you enter 0 movements), and **Passed gas?** Yes / No — tap your answer again to clear it.
- **Ostomy output** (if you have an ostomy): times the bag was emptied, Watery · Thick liquid · Paste-like · Formed,
  an optional volume in your fluid unit, and **Passed gas?**. If both tracking sections are switched on in Preferences
  (for example around a reversal), both show.
- **Body:** weight (kg or lb; your last weight is shown as a hint, never filled in) and temperature (°C or °F). A value
  that looks out of range shows "Check the value" and isn't saved.
- **Fluids:** "900 ml from 5 drinks" is added up from the drinks you logged. **Edit** sets your own total for the
  day (shown as "edited", with the automatic figure next to it); **Reset to auto** goes back. Drinks logged without an
  amount are listed as "not counted (no volume)". Today's Fluids tile shows the same total.
- **Notes:** up to 2,000 characters.
- Sections you filled in before show as a one-line summary ("Sleep · 7.5 h · Good ✎"); tap to change them.
- When you tap **Done** (or leave the screen), a temperature of 38.0 °C / 100.4 °F or more, pain at 8/10 or more, no
  bowel movement and no gas on 3 check-ins in a row, or (with an ostomy) no output and no gas, shows the same calm
  care note as for symptoms (see **Care notes**). One note per kind per day, whether it came from a symptom or a
  check-in.
- **Past days:** open the day in **Journal** and tap **Check in**, or **Edit** if you already checked in that day. Future
  days can't be filled in, and nothing mentions days you skipped.

## Journal
**Journal** lists the days that have entries, newest first, with Today at the top. Each day shows how many meals, drinks
and symptoms you logged, whether you checked in, and your diet stage.
- Tap a day to see everything you logged on it. Each entry opens and has the same **⋯** menu as on Today.
- **Another day** opens any day up to today, even one without entries. **Show earlier days** goes further back.
- **To add something you forgot,** open the day and tap **Add to this day** or the green **+**. The menu's title names the
  day ("Add to Fri, Oct 23"). The form starts on that day at the current clock time, so change the time if you need to.
  Saving brings you back to the day.
- **Log again** always makes a new entry for now, even from a past day. The app then says "Saved to today."

## Your symptoms list
**More → Your symptoms list** shows every symptom by group. **Hide** removes a symptom from the choices when you log
(past entries keep showing it) and **Show** brings it back. Symptoms you added can be **renamed** (past entries show
the new name) or **deleted** if no entry ever used them; otherwise they stay and you can hide them.

## Foods & your status
**Progress → Foods** lists the foods you've added, eaten or given a status. Filter by **All, Tolerated, Caution,
Avoid for now, Not tried**, sort by **Recently eaten, Most eaten, A–Z, Status, Most symptoms after**, and turn on **Show hidden foods** or
**Include built-in foods** (the app's starter list of foods by diet stage).
- **Your status** on a food is always your choice: tap a status and it's saved straight away, with **Undo**. The app
  never sets it for you.
- **What you've logged** shows how many times you ate the food, when last, how many of those times you linked a
  symptom to it ("Symptoms linked to it: 2 of 9 times"), and the same counts by diet stage. With fewer than 3 times it
  says it's too few to see a pattern. These are observations from your own entries, not medical advice.
- **Edit** a food to change its name, brand, category, tags, defaults, protein/fiber per unit, whether it counts as a
  drink, its **Volume per unit (ml)** (for pieces, servings, bites or sips — so drinks like ice pops count toward
  fluids) and **Usually introduced at** (the stage used for notes; built-in foods show "From built-in guide"). Two
  foods can't share the same name and brand. A food you never used can be deleted (with **Undo**); otherwise you can
  **Hide from recents and search**. Typing a hidden food's exact name brings it back.

### See which foods are followed by symptoms
Each food in **Progress → Foods** shows "Eaten 9 · symptoms after 2": how many meals you ate it in, and how many of
those meals you linked a symptom to when you logged it. A meal counts once even if you linked several symptoms to it.
Symptoms you marked **Not food-related** never count, and nothing is counted just because of timing — only the meals
you picked. Foods you haven't eaten yet (or only logged at 0 % eaten) show "Not eaten yet"; with fewer than 3 times
the row adds "too few to see a pattern". Choose **Sort → Most symptoms after** to put the foods most often followed by
symptoms first. These are observations from your own entries, not causes — worth discussing with your care team.

## Day counters
Today's header shows "Day 12 since surgery · Day 7 at home". Surgery day and discharge day are Day 0. A counter only
appears when you've entered its date (and the date isn't in the future). You can hide either counter in Preferences.

## Gentle reminders on Today
If you skipped your surgery date or care team, Today shows one small card at a time ("Add your surgery date to see
day counts."). **Add** takes you to the right screen; **Dismiss** hides that card for good. When a planned ostomy
reversal date has passed, a card asks whether you'd like to update your profile — the app never changes it for you.

## Your profile
**More → Your profile** shows a summary (e.g. "LAR · surgery Oct 12 · no ostomy"). Open it to change your surgery,
ostomy and foods-to-watch details on one page, then tap **Save profile**. Clearing a field removes it. If you leave
with unsaved changes, the app offers to continue them next time. After an ostomy reversal, change Ostomy to No: the
app tells you that check-ins will now ask about bowel movements, and your past entries stay as they are.

## Care team
**More → Care team** lists the people you added. Tap **+ Add person** to add someone, **Edit** to change details,
**Move up** / **Move down** to reorder, and **Delete** to remove — a message with **Undo** lets you bring them back.
Phone numbers are shown as plain text you can select and copy.

## Preferences
**More → Preferences**
- **Units:** weight (kg or lb), temperature (°C or °F) and fluids (ml or fl oz). The app picks a default from your
  phone's region. Changing units only changes how values are shown; your saved entries stay as they are.
- **Theme:** System (follows your phone), Light or Dark. The moon or sun at the top of the main screens also switches
  between light and dark. To follow your phone again, choose System here. The person icon beside it opens your profile,
  preferences, care team, and data.
- **Linking symptoms to meals:** how far back meals are suggested when you log a symptom — 4 h, 6 h (default), 8 h or
  12 h. It only changes the suggestions; symptoms you already linked and your food observations stay as they are.
- **Day counter shows:** untick "Days since surgery" or "Days at home" to hide that counter.
- **Tracking sections:** turn Bowel movements or Ostomy output on or off. The app picks these from your ostomy
  answer; your choice here wins. Turning a section off hides it from check-ins — entries you already logged stay and
  are still exported.

## Back up, restore, delete
**More → Your data.** Everything is stored only on this phone, so a backup file is the only way to keep your
journal if the phone is lost, replaced or reset. Exported files contain your health information in readable form —
share them only with people you trust.

- **Export backup (JSON)** makes a complete copy, `healthtracker-backup-<date>.json`, and opens your phone's share or
  save options. This is the file you restore from. "Last backup" (here and on More) shows when you last saved one; it
  doesn't change if you close the share sheet without saving.
- **Export spreadsheet (CSV)** makes `healthtracker-export-<date>.zip` for you or your care team: a `README.txt` with
  your surgery summary, care team and an explanation of each column, and one spreadsheet file per kind of entry
  (meals one row per food or drink, symptoms, check-ins, stages, foods, notes). Deleted entries are left out. It can't
  be restored and doesn't count as a backup.
- **Restore from a backup file** lets you pick a backup. Before anything changes you see what's in it — export date,
  number of meals, symptoms, check-ins and more, and the dates covered — and choose:
  - **Replace everything on this phone** (default): the phone ends up exactly like the backup. Unsaved drafts are
    discarded.
  - **Combine with what's here (newer version of each entry wins)**: entries from both are kept; when the same entry
    is in both, the more recently changed one is kept. Restoring the same file again shows "Nothing new to add."
  - **Save a backup of current data first** (on by default) saves a backup file of what's on the phone before
    restoring. If you cancel that, nothing is changed.
  A file that isn't a Daily Health backup, comes from a newer version of the app, or has damaged entries is refused,
  and nothing is changed. After a restore you land on Today with "Restored. …".
- **Undo last restore (<date>)** puts your data back the way it was before the last restore. The app keeps a safety
  copy of your data before every restore (the two most recent safety copies are kept, including ones taken before app
  updates); the Undo row goes away when that copy has been replaced.
- On a new phone, tap **Restore from a backup** on the Welcome screen. It replaces everything (there's nothing to
  keep yet) and takes you to Today, or to setup if the backup has no profile.
- **Delete all my data** removes every entry, your profile, settings and your AI key from this phone. It can't be
  undone, so you can tap **Export backup first**. Type `DELETE` and tap **Delete permanently**; the app returns to
  Welcome and still works offline. If Daily Health is open in another tab or window, the app tells you to close it
  first and deletes nothing. In the rare case another tab opens just as you delete, the app says your data will be
  deleted as soon as that tab is closed — closing it finishes the deletion.

Everything here works offline.

## Updates
The app never restarts by itself. When a new version is ready, **More** shows "An update is ready." Tap
**Restart app** when it suits you — anything you were typing is kept as a draft.

## If something goes wrong
- "Your data is safe. Export a copy." means an update couldn't finish. Tap **Export copy** to save a backup file of
  your entries before doing anything else.
- "A newer version is open. Reload to continue." means the app is open in another tab or window with a newer version.
  Tap **Reload**.
