// One snapshot of everything the screens show, in a fixed number of reads
// however many units there are: the unit list and every sheet each come from
// one range scan, instead of a scan per unit.
export async function readState(app) {
  const [election, role, totals, summary, units, members, sheets] =
    await Promise.all([
      app.getElection(),
      app.getRole(),
      app.getTotals(),
      app.getSummary(),
      app.listUnits(),
      app.listMembers(),
      app.listAllSheets(),
    ]);

  // units come back sorted by code; each sheet finds its unit by binary
  // search. Not a merge: "sheets/A-1-2/" sorts before "sheets/A-1/" because
  // "-" < "/", while "units/A-1" sorts before "units/A-1-2"
  for (const u of units) u.sheetList = [];
  for (const sheet of sheets) {
    const i = find(units, sheet.unit);
    if (i !== -1) units[i].sheetList.push(sheet);
  }
  return { election, role, totals, summary, units, members };
}

function find(units, code) {
  let lo = 0;
  let hi = units.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const c = units[mid].unit;
    if (c === code) return mid;
    if (c < code) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}
