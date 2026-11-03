# countersign: the experience

## Direction

- **Product.** Polling-unit agents photograph the EC8A result sheet and sign it. A unit only counts once a rival party's agent signs the same figures, and everyone watches the same totals.
- **Character.** Exact, sober, quietly defiant.
- **World.** Polling-unit paper: carbon-copy result sheets, rubber stamps, blue ballpoint, the green of the flag.
- **Moments.** The result sheet itself, drawn as paper with each agreeing party's seal stamped onto it. And the tally: one stacked bar of corroborated votes.
- **Signature.** The seal. A small round ink stamp with the party's initials. It only appears where a party has countersigned, so a unit with two seals is a unit that counts.

Neutrals are graphite, as Apple's system grays. The accent is ink green `#0B7A4B`, which also means corroborated. Disputed is stamp red `#C2412D`, pending is carbon amber `#A36A00`. Type is SF Pro with tabular figures. Icons are SF Symbols. Controls float on Liquid Glass over content, and the tab bar is the native iOS one.

## Who uses it

| Person | What they need | Role |
|---|---|---|
| Polling-unit agent | Photograph the sheet, enter the figures, send it, see if a rival agreed | Agent |
| Party situation room | Register its own agents, watch where its numbers are disputed | Desk |
| Observer group | Start the election, add the party desks | Convener |
| Journalist, voter | Watch totals, open any unit and see the photos behind it | Observer |

## Flow

1. **Welcome.** Three pages: every sheet is signed; a unit counts when rivals agree; totals nobody can edit. Each page shows the sheet with seals landing on it.
2. **Choose.** Join as an agent or desk, watch an election, or start one.
3. **Join.** Scan the election QR or paste its key. States: connecting to peers, found, not found.
4. **Your key.** The device makes its key and shows it as a QR card for a desk to scan. Waits, then reveals the role: "LP agent · Ada Okafor".
5. **Results** (tab). Totals, unit counts, the stacked bar, then units with filters. Opening a unit shows every sheet, who signed what, and the seals.
6. **Capture** (tab, agents). Viewfinder with a sheet guide → review → figures (unit code, one row per party, a check against total votes cast) → sign and send. States: signing, sent, saved offline, refused.
7. **My sheets** (tab, agents). What I sent and whether a rival has countersigned.
8. **Members** (tab, desks and convener). Agents and desks, add by scanning a key.
9. **You** (tab). Key, role, election, peers, and a list of demo states for review.

## States every screen handles

Loading (first sync), empty (no sheets yet), live, offline (no peers reachable, writes are queued), error (a write was refused, with the reason), and success.
