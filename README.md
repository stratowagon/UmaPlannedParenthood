# UmaPlannedParenthood

## Overview

Plan your Uma parents by creating a checklist of races to maximize affinity with grandparents and potential partners.

---

## Features

- Save/Load lists of parents victories in browser.
- Export/Import all saved parents to a file for porting to another device/browser.
- Import veteran data.json created by UmaExtractor to auto-fill victory lists.

---

## How to Use

**Scoring mode** Default mode is the current Global race affinity system, where all shared G1/G2/G3 victories add +1 affinity.
Future mode is also available, because at some point the system is going to change to only count G1 races at +3 each.

**Parent/Partner Panels**
1. Select all races that your first parent has won.  Races of the same name in different years do not stack, but are still included in the list to make it easier to find them in chronological order.  Duplicate races have their checkmark states linked together for simplicity.

2. Give your parent a descriptive name and save it for future use.  Identical names will overwrite.

3. Repeat 1 and 2 for your second parent and optionally a partner you are planning to use.

4. The bottom panel will show all races you can win to increase affinity and by how much.  You can use the aptitude filters to grey out races that won't fit your new Uma's aptitudes (but they will not be hidden and can still be checked).

5. Start your new Uma's career and check off victories as you go.  The total bonus affinity will be tallied for you.  There is a simple reset button for doing multiple runs.

**Load button** This lets you load any parent that you have saved.  They are stored in browser storage, so they will be remembered between sessions, but not between different devices/browsers.  To port your saved Umas somewhere else, you can use the Import/Export buttons.

**Veteran Data** You can optionally import all of your current veteran Umas by using UmaExtractor (https://github.com/xancia/UmaExtractor/).  Follow the directions there to save a data.json file, and then you can load it in this app.

Veterans are stored in a separate list from parents that you have named and saved yourself, because they won't have distinctive names available.  This is why you load them with a different button than the saved Umas.  They also will not be exported, but once you load them into the panel you can give them a custom name and save them to your regular parent list.

The veteran Uma list will show them by character name, nickname (for alternate versions) and their rating to try to make them as distinct as possible, but there is a chance you could have more than one of the same character with the same rating.

**Updating Data** The character lookup tables may become out of date as new characters are released.  You can run generate_data.py to create a new data.js file from the game's master.mdb file.  This is only necessary for new character names/nicknames as the game is updated.

