/*
 * One-time bulk importer for Boundary / Naupada Challengers.
 *
 * Run only on the hosted app page while signed into the admin browser:
 * 1. Open https://0xhackshat.github.io/NC-Cricket-Analytics/
 * 2. Open DevTools Console, paste this entire file, and press Enter.
 * 3. Paste match IDs or CricHeroes scorecard URLs, one per line.
 *
 * This file is standalone and is not loaded by the app. It uses the app's
 * existing normalize() function and Apps Script fetch/upsert endpoints.
 */
(async function bulkImportNaupadaMatchesOnce() {
  'use strict';

  const TARGET_TEAM_ID = '3058764';
  const TOKEN_KEY = 'boundary.importToken';
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const appUrl = window.BOUNDARY_CONFIG && window.BOUNDARY_CONFIG.appsScriptUrl;
  const token = localStorage.getItem(TOKEN_KEY);

  if (!appUrl) throw new Error('The hosted page has no Apps Script URL in config.js.');
  if (!token) throw new Error('Admin token not found. Save it in Setup on this browser, then run the script again.');
  if (typeof normalize !== 'function') throw new Error('Could not find the app scorecard normalizer. Reload the hosted page and retry.');

  const pasted = window.prompt('Paste match IDs or CricHeroes scorecard URLs, one per line:');
  if (pasted === null) return;

  function matchIdFrom(line) {
    const value = line.trim();
    if (/^\d+$/.test(value)) return value;
    let url;
    try { url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`); }
    catch (_) { throw new Error(`Invalid ID or URL: ${value}`); }
    for (const key of ['matchId', 'match_id', 'matchid', 'id']) {
      const id = url.searchParams.get(key);
      if (id && /^\d+$/.test(id)) return id;
    }
    const parts = url.pathname.split('/').filter(Boolean);
    for (let i = 0; i < parts.length - 1; i++) {
      if (/^(scorecard|match|matches)$/i.test(parts[i]) && /^\d+$/.test(parts[i + 1])) return parts[i + 1];
    }
    const numbers = parts.filter(part => /^\d+$/.test(part));
    if (numbers.length) return numbers[numbers.length - 1];
    throw new Error(`Could not find a match ID in: ${value}`);
  }

  const lines = pasted.split(/[\s,;]+/).map(s => s.trim()).filter(Boolean);
  const ids = [...new Set(lines.map(matchIdFrom))];
  if (!ids.length) { window.alert('No match IDs were provided.'); return; }
  if (!window.confirm(`Import ${ids.length} unique matches sequentially to Google Sheets?\n\nOnly Naupada Challengers matches will be accepted. Existing match IDs will be updated.`)) return;

  const failures = [];
  let saved = 0;
  console.info(`Starting one-time import of ${ids.length} matches. Keep this tab open.`);

  for (let index = 0; index < ids.length; index++) {
    const id = ids[index];
    try {
      const query = new URLSearchParams({ action: 'fetchCricHeroes', matchId: id, token });
      const fetched = await fetch(`${appUrl}?${query}`);
      const result = await fetched.json();
      if (!fetched.ok || !result.ok) throw new Error(result.error || `Fetch failed (HTTP ${fetched.status}).`);

      const match = normalize(result.data);
      if (String(match.teamId) !== TARGET_TEAM_ID) throw new Error('This match does not include Naupada Challengers.');

      const written = await fetch(appUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'upsertMatch', token, match })
      });
      const writeResult = await written.json();
      if (!written.ok || !writeResult.ok) throw new Error(writeResult.error || `Sheet write failed (HTTP ${written.status}).`);

      saved++;
      console.info(`[${index + 1}/${ids.length}] Saved match ${id}`);
    } catch (error) {
      failures.push({ id, reason: error.message || String(error) });
      console.error(`[${index + 1}/${ids.length}] Failed match ${id}: ${error.message || error}`);
    }
    if (index < ids.length - 1) await delay(1200);
  }

  const summary = `Bulk import finished.\nSaved or updated: ${saved}/${ids.length}.\nFailed: ${failures.length}.`;
  console.info(summary);
  if (failures.length) console.table(failures);
  window.alert(failures.length
    ? `${summary}\nFailed IDs and reasons are listed in the DevTools Console.`
    : `${summary}\nReload the page to see the complete archive.`);
})().catch(error => {
  console.error('Bulk import stopped:', error);
  window.alert(`Bulk import stopped: ${error.message || error}`);
});
