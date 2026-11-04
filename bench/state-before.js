// One snapshot of everything the screens show.
export async function readState(app) {
  const [election, role, totals, summary, units, members] = await Promise.all([
    app.getElection(),
    app.getRole(),
    app.getTotals(),
    app.getSummary(),
    app.listUnits(),
    app.listMembers(),
  ]);
  for (const u of units) u.sheetList = await app.getSheets(u.unit);
  return { election, role, totals, summary, units, members };
}
