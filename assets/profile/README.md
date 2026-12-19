# Default participant avatars

64 AI-generated portraits of fictional adult Taiwanese / East Asian women, created for this game. These are synthetic portraits, not photographs of real people.

- `avatar-01.webp`–`avatar-16.webp`: styling for adults aged 20–24.
- `avatar-25.webp`–`avatar-40.webp`: styling for adults aged 25–29.
- `avatar-49.webp`–`avatar-64.webp`: styling for adults aged 30–35.
- `avatar-73.webp`–`avatar-88.webp`: styling for adults aged 36–40.

Each is a 320 × 320 WebP image. Age ranges describe generation prompts, not verified ages of real people. Source artwork was generated as four 4 × 4 portrait sheets, then extracted into individual assets.

New participants are drawn without replacement using weights: each of the 64 numbered portraits has weight 1, and each of the four international characters has weight 1/4. Initial total weight is 65. Each draw removes the selected character and recalculates the remaining weights. A batch can include multiple distinct international characters (up to all four; up to 64 participants per batch). Existing/imported participants retain their saved avatar. Players can replace any assigned portrait using the existing upload and crop controls.

Numbered IDs are 01–16, 25–40, 49–64, and 73–88 (64 characters total); the gaps are unused. Renumbering: old 01–16 → 01–16, 17–32 → 25–40, 33–48 → 49–64, 49–64 → 73–88. Portraits and full-body images share the same ID. Game age groups remain 18–24, 25–31, 32–38, and 39–45 respectively. Saved files from before this renumbering use the old IDs and must have their numbered avatar paths remapped before import; IDs alone cannot distinguish old and new saves.

## 國際角色

[外國角色頭身對照表（常態 4 位、hidden 4 位）](../foreign/README.md)
