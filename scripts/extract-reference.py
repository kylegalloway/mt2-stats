#!/usr/bin/env python3
"""
Extract card/blessing/covenant/etc. reference data from Monster Train 2's Unity assets.

No external dependencies — pure Python 3.8+ stdlib only.

Usage:
    python3 scripts/extract-reference.py
    python3 scripts/extract-reference.py --data-dir /custom/path/to/Data
    python3 scripts/extract-reference.py --out-dir /custom/output/dir

How it works
────────────
Unity's release builds strip type-tree metadata, so standard asset tools can't
parse the MonoBehaviour objects. Instead, this script exploits the known binary
layout of each ScriptableObject:

  sharedassets0.assets  →  all game ScriptableObjects (cards, blessings, …)

  Per-object binary layout (confirmed by inspection):
    [m_Name string]              ← Unity asset internal name
    [UUID string, 36 chars]      ← runtime ID used in run-history save files
    [4 bytes]                    ← non-string field (int/bool, always 0 for most types)
    [nameKey/EmptyString]        ← localization table key OR "EmptyString-…-v2" placeholder

  resources.assets  →  Unity localization string tables
    Layout per entry: [key string][value string]  (both length-prefixed, 4-byte aligned)
    Keys look like: "CardData_nameKey-{fileId16hex}-{assetGuid32hex}-v{N}"

Terminology (MT2 in-game → internal Unity type → output filename)
──────────────────────────────────────────────────────────────────
  Blessing           →  CollectableRelicData  →  blessings.json
  Covenant           →  CovenantData          →  covenants.json
  Mutator            →  MutatorData           →  mutators.json
  Endless Mutator    →  EndlessMutatorData    →  endless-mutators.json
  Soul               →  SoulData              →  souls.json
  Pyre Artifact      →  PyreArtifactData      →  pyre-artifacts.json
  Card               →  CardData              →  cards.json
  Card Upgrade       →  CardUpgradeData       →  card-upgrades.json
  Enhancer           →  EnhancerData          →  enhancers.json
  Champion/Character →  CharacterData         →  characters.json
  (ClassData is skipped — classes.json is manually maintained)

Localization note on covenants and pyre artifacts
──────────────────────────────────────────────────
  These types store "EmptyString-000…-v2" as their nameKey placeholder and have
  no display name in the localization tables. Their display names are derived by
  cleaning up the m_Name field (e.g. "Covenant02_BattlesNewEnemies" → "Battles
  New Enemies"). Descriptions for covenants appear only in resources.assets keyed
  by the Unity asset GUID, which can't be matched to runtime UUIDs without type-
  tree data; they're left blank.
"""

import argparse
import json
import pathlib
import re
import struct
import sys
from typing import Iterator

# ── Paths ─────────────────────────────────────────────────────────────────────

DEFAULT_DATA_DIR = (
    pathlib.Path.home()
    / "Library/Application Support/Steam/steamapps/common"
    / "Monster Train 2/Monster Train 2.app/Contents/Resources/Data"
)
DEFAULT_OUT_DIR = pathlib.Path(__file__).parent.parent / "packages/server/src/reference"

# ── Patterns ──────────────────────────────────────────────────────────────────

# e.g. "CardData_nameKey-f64aa44cf6ebc55a-ead830009f4594d43b208516cb6b367e-v2"
LOC_KEY_RE = re.compile(
    r"^([A-Za-z]+)_([A-Za-z]+)-([0-9a-f]{16})-([0-9a-f]{32})-v(\d+)$"
)

# "EmptyString-0000000000000000-00000000000000000000000000000000-v2"
EMPTY_KEY_RE = re.compile(r"^EmptyString-0+(-0+){0,1}-v\d+$")

# UUID format: 8-4-4-4-12 lowercase hex, 36 chars total
UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")

# Maps internal Unity type name → output filename (MT2 in-game terminology)
TYPE_TO_FILE: dict[str, str] = {
    "CardData":             "cards",
    "CardUpgradeData":      "card-upgrades",
    "CollectableRelicData": "blessings",        # called "blessings" in MT2 UI
    "CovenantData":         "covenants",
    "MutatorData":          "mutators",
    "EndlessMutatorData":   "endless-mutators",
    "SoulData":             "souls",
    "PyreArtifactData":     "pyre-artifacts",
    "CharacterData":        "characters",
    "EnhancerData":         "enhancers",
    "TfbUnlockRelicData":   "tfb-relics",
    # ClassData is skipped — classes.json is manually maintained
}

# m_Name prefixes that tell us the type when nameKey is EmptyString
# Ordered longest-first so more-specific prefixes match first
_MNAME_TYPE_RULES: list[tuple[str, str]] = [
    ("Covenant",    "CovenantData"),
    ("PyreHeart",   "PyreArtifactData"),
]


# ── Binary helpers ─────────────────────────────────────────────────────────────

def read_string_at(data: bytes, pos: int) -> tuple[str, int]:
    """Read a Unity length-prefixed UTF-8 string at pos. Returns (text, next_pos)."""
    if pos + 4 > len(data):
        raise ValueError("truncated length prefix")
    length = struct.unpack_from("<I", data, pos)[0]
    pos += 4
    if pos + length > len(data):
        raise ValueError(f"string length {length} exceeds file size")
    text = data[pos : pos + length].decode("utf-8", errors="replace")
    pos += length
    pos += (4 - length % 4) % 4  # pad to 4-byte alignment
    return text, pos


def read_string_before(data: bytes, end: int) -> tuple[str, int]:
    """Read the length-prefixed string whose content ends at `end` (exclusive)."""
    for length in range(1, 512):
        padding = (4 - length % 4) % 4
        length_pos = end - length - padding - 4
        if length_pos < 0:
            break
        candidate = struct.unpack_from("<I", data, length_pos)[0]
        if candidate == length:
            text = data[length_pos + 4 : length_pos + 4 + length].decode(
                "utf-8", errors="replace"
            )
            return text, length_pos
    raise ValueError("could not find string before position")


def iter_strings(data: bytes, min_len: int = 3, max_len: int = 2048) -> Iterator[tuple[str, int]]:
    """Yield (string, offset_of_length_prefix) for every plausible length-prefixed string."""
    i = 0
    while i + 4 <= len(data):
        length = struct.unpack_from("<I", data, i)[0]
        if min_len <= length <= max_len:
            end = i + 4 + length
            if end <= len(data):
                raw = data[i + 4 : end]
                if all(0x09 <= b <= 0x7E or b in (0x0A, 0x0D) for b in raw):
                    try:
                        yield raw.decode("utf-8"), i
                    except UnicodeDecodeError:
                        pass
        i += 1


# ── Name helpers ──────────────────────────────────────────────────────────────

def mname_to_display(m_name: str) -> str:
    """Convert an internal m_Name to a human-readable display name.

    Examples:
      "Covenant02_BattlesNewEnemies"  →  "Battles New Enemies"
      "Covenant00_FTUE"               →  "FTUE"
      "PyreHeartLife_ArtifactData"    →  "Pyre Heart Life"
    """
    name = m_name
    # Remove trailing "_ArtifactData", "_UpgradeData", "_Data" type suffixes
    name = re.sub(r"_(ArtifactData|UpgradeData|Data)$", "", name)
    # Remove leading "CovenantNN_" or "Covenant_"
    name = re.sub(r"^Covenant\d*_?", "", name)
    # Expand "PyreHeart" → "Pyre Heart" (add space)
    name = re.sub(r"^PyreHeart", "Pyre Heart ", name)
    # Split at lowercase→uppercase transitions (camelCase) but preserve acronyms
    # e.g. "BattlesNewEnemies" → "Battles New Enemies", "FTUE" stays "FTUE"
    name = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", name)
    # Split on underscores and clean up
    name = name.replace("_", " ").strip()
    # Collapse multiple spaces
    name = re.sub(r"\s+", " ", name)
    return name or m_name


def type_from_mname(m_name: str) -> str | None:
    """Infer the Unity type name from m_Name when nameKey is EmptyString.

    Explicit rules are checked first.  Anything else with a camelCase
    game-identifier pattern is treated as a unit-summon CardData whose
    localization entry is absent (e.g. TrainStewardShield, BloatedWhelp).
    Garbage strings (UUIDs, empty, non-ASCII leads) are rejected.
    """
    for prefix, type_name in _MNAME_TYPE_RULES:
        if m_name.startswith(prefix):
            return type_name
    # Catch-all: capitalized identifier made of letters/digits/underscores.
    # Rejects UUIDs (contain "-"), empty strings, and lowercase-leading junk.
    if re.match(r"^[A-Z][a-zA-Z0-9_]{2,}$", m_name):
        return "CardData"
    return None


# ── Localization extraction ────────────────────────────────────────────────────

def build_loc_table(resources_data: bytes) -> dict[str, str]:
    """
    Parse resources.assets to build {localization_key: display_text}.

    Binary layout per entry:
        [4B length][key bytes][padding][4B length][value bytes][padding]
    """
    table: dict[str, str] = {}

    for key, key_pos in iter_strings(resources_data):
        if not LOC_KEY_RE.match(key):
            continue
        # The display text is the very next length-prefixed string
        try:
            value_pos = key_pos + 4 + len(key) + (4 - len(key) % 4) % 4
            value, _ = read_string_at(resources_data, value_pos)
            # Sanity: value shouldn't itself look like a localization key
            if value and not LOC_KEY_RE.match(value):
                table[key] = value
        except (ValueError, UnicodeDecodeError):
            pass

    return table


def build_loc_index(
    table: dict[str, str],
) -> dict[tuple[str, str], dict[str, str]]:
    """
    Build a secondary index: (type_name, asset_guid_32hex) → {field_name: text}.
    Used to look up description, etc. from nameKey's embedded asset GUID.
    """
    index: dict[tuple[str, str], dict[str, str]] = {}
    for key, text in table.items():
        m = LOC_KEY_RE.match(key)
        if m:
            type_name, field_name, _file_id, asset_guid, _version = m.groups()
            index.setdefault((type_name, asset_guid), {})[field_name] = text
    return index


# ── Game object extraction ─────────────────────────────────────────────────────

def extract_game_objects(
    asset_data: bytes,
    loc_table: dict[str, str],
    loc_index: dict[tuple[str, str], dict[str, str]],
) -> dict[str, list[dict]]:
    """
    Scan sharedassets0.assets binary for game objects and return extracted data.

    Two code paths based on what follows UUID + 4 bytes:

    Path A — proper nameKey (most types):
        nameKey matches LOC_KEY_RE → derive type_name from prefix,
        look up display name and description via loc_table / loc_index.

    Path B — EmptyString placeholder (covenants, most pyre artifacts):
        nameKey matches EMPTY_KEY_RE → infer type_name from m_Name prefix,
        generate display name by cleaning m_Name; description left blank
        (it's stored only by Unity asset GUID, which can't be matched here).
    """
    results: dict[str, list[dict]] = {v: [] for v in TYPE_TO_FILE.values()}
    seen_uuids: set[str] = set()

    i = 0
    while i + 4 <= len(asset_data):
        # ── Locate a UUID ──────────────────────────────────────────────────
        if struct.unpack_from("<I", asset_data, i)[0] != 36:
            i += 1
            continue

        uuid_start = i + 4
        uuid_end   = uuid_start + 36
        if uuid_end > len(asset_data):
            i += 1
            continue

        try:
            uuid_str = asset_data[uuid_start:uuid_end].decode("ascii")
        except UnicodeDecodeError:
            i += 1
            continue

        if not UUID_RE.match(uuid_str):
            i += 1
            continue

        if uuid_str in seen_uuids:
            i += 4
            continue

        # ── Read the field immediately after UUID + 4-byte gap ─────────────
        try:
            namekey_pos = uuid_end + 4
            namekey, _ = read_string_at(asset_data, namekey_pos)
        except ValueError:
            i += 1
            continue

        # ── Determine type and names ───────────────────────────────────────
        type_name:    str | None = None
        asset_guid:   str        = ""
        display_name: str        = ""
        description:  str        = ""

        loc_m = LOC_KEY_RE.match(namekey)
        empty_m = EMPTY_KEY_RE.match(namekey)

        if loc_m:
            # Path A: proper localization key
            type_name, field_name, _file_id, asset_guid, _version = loc_m.groups()

            # Only accept first localization field (name/title, not description)
            if ("Key" not in field_name
                    or field_name.startswith("desc")
                    or field_name.startswith("tooltip")):
                i += 1
                continue

            loc_fields = loc_index.get((type_name, asset_guid), {})
            display_name = (
                loc_table.get(namekey)
                or loc_fields.get("nameKey")
                or loc_fields.get("upgradeTitleKey")
                or ""
            )
            description = (
                loc_fields.get("overrideDescriptionKey")
                or loc_fields.get("descriptionKey")
                or loc_fields.get("upgradeDescriptionKey")
                or ""
            )

        elif empty_m:
            # Path B: EmptyString placeholder — infer type from m_Name
            try:
                m_name, _ = read_string_before(asset_data, i)
            except ValueError:
                i += 1
                continue
            type_name = type_from_mname(m_name)
            if type_name is None:
                i += 1
                continue
            display_name = mname_to_display(m_name)
            # description stays ""

        else:
            i += 1
            continue

        # ── Map type → output file ─────────────────────────────────────────
        output_name = TYPE_TO_FILE.get(type_name)
        if output_name is None:
            i += 1
            continue

        # ── Read m_Name if we haven't already ─────────────────────────────
        if loc_m:
            try:
                m_name, _ = read_string_before(asset_data, i)
            except ValueError:
                m_name = ""

        seen_uuids.add(uuid_str)
        results[output_name].append(
            {
                "id":           uuid_str,
                "internalName": m_name,
                "name":         display_name,
                "description":  description,
            }
        )

        i += 4

    return results


# ── Main ──────────────────────────────────────────────────────────────────────

def main() -> None:
    parser = argparse.ArgumentParser(
        description="Extract MT2 reference data (cards, blessings, covenants, …) from Unity assets"
    )
    parser.add_argument(
        "--data-dir",
        type=pathlib.Path,
        default=DEFAULT_DATA_DIR,
        help="Path to MT2's Data directory (default: Steam macOS install path)",
    )
    parser.add_argument(
        "--out-dir",
        type=pathlib.Path,
        default=DEFAULT_OUT_DIR,
        help="Output directory for JSON files (default: packages/server/src/reference/)",
    )
    args = parser.parse_args()

    if not args.data_dir.exists():
        print(f"ERROR: Data directory not found:\n  {args.data_dir}", file=sys.stderr)
        print("Use --data-dir to point at the game's Data directory.", file=sys.stderr)
        sys.exit(1)

    args.out_dir.mkdir(parents=True, exist_ok=True)

    # ── 1. Localization table from resources.assets ────────────────────────
    resources_path = args.data_dir / "resources.assets"
    if not resources_path.exists():
        print(f"ERROR: {resources_path} not found", file=sys.stderr)
        sys.exit(1)

    print("Reading localization strings from resources.assets …", flush=True)
    resources_data = resources_path.read_bytes()
    loc_table = build_loc_table(resources_data)
    loc_index = build_loc_index(loc_table)
    print(f"  {len(loc_table):,} localization entries across {len(loc_index):,} assets")

    # ── 2. Game objects from sharedassets0.assets ──────────────────────────
    # All game ScriptableObjects are packed into this single file.
    sa0_path = args.data_dir / "sharedassets0.assets"
    if not sa0_path.exists():
        print(f"ERROR: {sa0_path} not found", file=sys.stderr)
        sys.exit(1)

    print("Scanning sharedassets0.assets for game objects …", flush=True)
    asset_data = sa0_path.read_bytes()
    results = extract_game_objects(asset_data, loc_table, loc_index)

    # ── 3. Write JSON output ───────────────────────────────────────────────
    print(f"\nWriting to {args.out_dir}/")
    total = 0
    for output_name, entries in sorted(results.items()):
        if not entries:
            continue
        entries.sort(key=lambda e: (e["name"] or e["internalName"]).lower())
        out_path = args.out_dir / f"{output_name}.json"
        out_path.write_text(json.dumps(entries, indent=2, ensure_ascii=False))
        print(f"  {output_name}.json  ({len(entries)} entries)")
        total += len(entries)

    print(f"\nDone — {total} total entries written.")


if __name__ == "__main__":
    main()
