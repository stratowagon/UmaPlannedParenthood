#!/usr/bin/env python3
"""
generate_data.py — Generate data.js from Uma Musume master.mdb

Extracts race definitions and lookup tables from the game's SQLite database
and writes a single data.js file for the Uma Affinity Race Victory Tracker.

Usage:
    python generate_data.py [path_to_master.mdb]

Default path (Windows):
    %APPDATA%\\LocalLow\\Cygames\\umamusume\\master\\master.mdb

Output:
    data.js in the same directory as this script
"""

import sqlite3
import json
import sys
import os

# ── Default master.mdb location ──
# Windows has no env var for LocalLow, so we derive it from LOCALAPPDATA (Local) + "Low"
_LOCAL = os.environ.get("LOCALAPPDATA", "")
DEFAULT_PATH = os.path.join(
    _LOCAL + "Low" if _LOCAL else "",
    "Cygames", "umamusume", "master", "master.mdb"
)

MONTHS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
          'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

GRADE_MAP = {100: 'G1', 200: 'G2', 300: 'G3'}
GROUND_MAP = {1: 'turf', 2: 'dirt'}

# race_permission → which career years the race appears in
#   1 = Junior (Year 1), 2 = Classic (Year 2), 3 = Classic+Senior, 4 = Senior (Year 3)
PERM_YEARS = {1: [1], 2: [2], 3: [2, 3], 4: [3]}

# Normalize race names for consistency with the app
# (DB sometimes uses variant names or different quote chars)
RACE_NAME_NORMALIZE = {
    "Tokyo Yushun (Japanese Derby)": "Japanese Derby",
    # Curly quotes → straight quotes
}


def normalize_race_name(name):
    """Normalize race name for consistent matching."""
    if name in RACE_NAME_NORMALIZE:
        return RACE_NAME_NORMALIZE[name]
    # Replace curly quotes with straight quotes
    return name.replace('\u2019', "'").replace('\u2018', "'")


def distance_category(meters):
    if meters <= 1400:
        return 'short'
    elif meters <= 1800:
        return 'mile'
    elif meters <= 2400:
        return 'medium'
    else:
        return 'long'


def extract_races(cur):
    """Extract G1/G2/G3 race definitions with timing info."""
    cur.execute("""
        SELECT smp.id        AS program_id,
               smp.month,
               smp.half,
               smp.race_permission,
               td.text        AS race_name,
               r.grade,
               cs.distance    AS meters,
               cs.ground
        FROM single_mode_program smp
        JOIN race_instance ri   ON ri.id = smp.race_instance_id
        JOIN race r             ON r.id  = ri.race_id
        JOIN text_data td       ON td.category = 28
                                AND td."index"  = smp.race_instance_id
        JOIN race_course_set cs ON cs.id = r.course_set
        WHERE r.grade IN (100, 200, 300)
        ORDER BY smp.month, smp.half, td.text
    """)

    # Collect all year appearances per race name
    race_info = {}   # name → {grade, surface, distance, meters, month, half, years: set}
    for row in cur.fetchall():
        pid, month, half, perm, name, grade, meters, ground = row
        name = normalize_race_name(name)
        years = PERM_YEARS.get(perm, [])

        if name not in race_info:
            race_info[name] = {
                'grade': GRADE_MAP[grade],
                'surface': GROUND_MAP[ground],
                'distance': distance_category(meters),
                'meters': meters,
                'month': month,
                'half': half,
                'years': set()
            }
        race_info[name]['years'].update(years)

    # Build the RACES array — one entry per (name, year) pair
    races = []
    for name, info in race_info.items():
        for year in sorted(info['years']):
            half_str = 'Early' if info['half'] == 1 else 'Late'
            timing = f"Year {year}, {half_str} {MONTHS[info['month']]}"
            races.append({
                'name': name,
                'grade': info['grade'],
                'surface': info['surface'],
                'distance': info['distance'],
                'meters': info['meters'],
                'timing': timing,
            })

    return races


def extract_race_lookup(cur):
    """Build program_id → English race name for G1/G2/G3 races."""
    cur.execute("""
        SELECT smp.id AS program_id,
               td.text AS race_name,
               r.grade
        FROM single_mode_program smp
        JOIN race_instance ri ON ri.id = smp.race_instance_id
        JOIN race r           ON r.id  = ri.race_id
        JOIN text_data td     ON td.category = 28
                              AND td."index"  = smp.race_instance_id
        WHERE r.grade IN (100, 200, 300)
    """)

    lookup = {}
    for pid, name, grade in cur.fetchall():
        if name:
            lookup[pid] = normalize_race_name(name)
    return lookup


def extract_card_lookup(cur):
    """Build card_id → {name, subtitle} for character identification."""
    cur.execute("""
        SELECT cd.id        AS card_id,
               cd.chara_id,
               tn.text      AS name_en,
               ts.text      AS subtitle_en
        FROM card_data cd
        LEFT JOIN text_data tn ON tn.category = 6
                               AND tn."index"  = cd.chara_id
        LEFT JOIN text_data ts ON ts.category = 5
                               AND ts."index"  = cd.id
    """)

    lookup = {}
    for card_id, chara_id, name, subtitle in cur.fetchall():
        lookup[card_id] = {
            'name': name or f'Unknown#{chara_id}',
            'subtitle': subtitle or ''
        }
    return lookup


def main():
    # Resolve master.mdb path
    if len(sys.argv) > 1:
        mdb_path = sys.argv[1]
    else:
        mdb_path = DEFAULT_PATH

    # Expand environment variables on Windows
    mdb_path = os.path.expandvars(mdb_path)

    if not os.path.isfile(mdb_path):
        print(f"Error: master.mdb not found at: {mdb_path}")
        print(f"\nUsage: python {os.path.basename(__file__)} [path_to_master.mdb]")
        print(f"Default: {DEFAULT_PATH}")
        sys.exit(1)

    print(f"Reading: {mdb_path}")
    print(f"  Size: {os.path.getsize(mdb_path) / 1024 / 1024:.1f} MB")

    conn = sqlite3.connect(mdb_path)
    cur = conn.cursor()

    # Extract data
    races = extract_races(cur)
    race_lookup = extract_race_lookup(cur)
    card_lookup = extract_card_lookup(cur)
    conn.close()

    # Stats
    grades = {}
    for r in races:
        grades[r['grade']] = grades.get(r['grade'], 0) + 1
    unique_names = len(set(r['name'] for r in races))

    print(f"\nExtracted:")
    print(f"  Races: {len(races)} entries ({unique_names} unique)")
    for g in ('G1', 'G2', 'G3'):
        print(f"    {g}: {grades.get(g, 0)}")
    print(f"  Race lookup: {len(race_lookup)} program_id mappings")
    print(f"  Card lookup: {len(card_lookup)} character cards")

    # Write data.js
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data.js')

    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated by generate_data.py from master.mdb\n')
        f.write('// Re-run the script after game updates to refresh this file.\n\n')
        f.write('const RACES = ')
        json.dump(races, f, separators=(',', ':'), ensure_ascii=False)
        f.write(';\n\n')
        f.write('const RACE_LOOKUP = ')
        json.dump({str(k): v for k, v in race_lookup.items()},
                  f, separators=(',', ':'), ensure_ascii=False)
        f.write(';\n\n')
        f.write('const CARD_LOOKUP = ')
        json.dump({str(k): v for k, v in card_lookup.items()},
                  f, separators=(',', ':'), ensure_ascii=False)
        f.write(';\n')

    size_kb = os.path.getsize(out_path) / 1024
    print(f"\nWrote: {out_path} ({size_kb:.1f} KB)")


if __name__ == '__main__':
    main()
